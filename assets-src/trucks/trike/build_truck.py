"""Blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py
Optional arguments after -- : model (no renders), draft [samples], render [samples].
"""
import bpy,os,sys,json,math,subprocess
from math import *
from mathutils import Vector as V,Matrix
from pathlib import Path
root=Path(__file__).resolve().parent
os.chdir(root)
sys.path.insert(0,str(root))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[0] if args else 'all'
if mode in ('all','model') or not Path('signwork.jpg').exists() or not Path('layout.json').exists() or Path('paint.py').stat().st_mtime>Path('signwork.jpg').stat().st_mtime:
    local=Path('C:/Users/USER/AppData/Local/Programs/Python/Python310/python.exe')
    subprocess.run([str(local) if local.exists() else 'python','paint.py'],check=True)
layout=json.load(open('layout.json'))
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1));O=V((0,0,0))
def rot(a,axis):return Matrix.Rotation(a,3,axis)
def linear(n):return (n/255)**2.2
def color(h):return tuple(linear(int(h[i:i+2],16)) for i in (0,2,4))+(1,)
def setup():
    global mats,scene,truck,parts
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    img=bpy.data.images.load(str(root/'signwork.jpg'))
    img.pack()
    mats={};parts=[]
    def mat(k,name,h='ffffff',metal=0,rough=.5,tex=False,em=0):
        m=bpy.data.materials.new(name);mats[k]=m
        m.use_nodes=True
        n=m.node_tree;bs=n.nodes.get('Principled BSDF')
        for key,val in [('Base Color',color(h)),('Roughness',rough),('Metallic',metal)]:
            bs.inputs[key].default_value=val
        if em:bs.inputs['Emission Color'].default_value=color(h);bs.inputs['Emission Strength'].default_value=em
        if tex:
            t=n.nodes.new('ShaderNodeTexImage');t.image=img;t.location=(-490,300)
            n.links.new(t.outputs[0],bs.inputs[0])
        if k=='glass':
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.31
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.17,.31),('body','Paint_Body',.19,.365),('art','Art',.04,.54),('steel','Steel',.53,.392),('dark','DarkMetal',.34,.47),('hub','Hub',.39,.34),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','d8e3ea',.85,.22);mat('in','Interior','393437',0,.68)
    mat('glass','Glass','2c576d',.41,.13)
    mat('head','Lamp_Head','ffeece',.31,.23,tex=True,em=.045);mat('brake','Lamp_Brake','de1811',.25,.25,em=.24)
    mat('reverse','Lamp_Reverse','e5eef9',.15,.24,em=.22);mat('blink','Lamp_Indicator','ff8906',.17,.29,em=.26)
    mat('black','Tassel','14131a',0,.9);mat('orange','Garland','ff6804',0,.77)
    mats['tyre']=mats['mud']=mats['rubber']
    layout['head']=layout['lens']
    truck=empty('Truck',O,None)
def empty(name,pos,parent=True):
    ob=bpy.data.objects.new(name,None);scene.collection.objects.link(ob);ob.location=pos
    if parent:ob.parent=truck
    ob.empty_display_size=.085
    return ob
class Mesh:
    def __init__(self,name,origin=O,rotation=None):
        global M
        self.name=name;self.o=V(origin);self.R=rotation or Matrix.Identity(3)
        self.v=[];self.f=[];self.uv=[];self.ids=[];self.mats=[];self.smooth=[]
        self.cache={};self.bevels=[];M=self
    def face(self,p,k,uv=None,smooth=False):
        a,b,w,h=layout.get(k,layout['dark'])
        mat=mats[k] if k in mats else mats['art']
        if mat not in self.mats:self.mats.append(mat)
        self.ids.append(self.mats.index(mat));self.smooth.append(smooth)
        inds=[]
        for q in p:
            key=tuple(round(i,6) for i in q)
            if key not in self.cache:self.cache[key]=len(self.v);self.v.append(self.R.transposed()@(V(q)-self.o))
            inds.append(self.cache[key])
        self.f.append(inds)
        for u,v in uv or [(0,0),(1,0),(1,1),(0,1)][:len(p)]:
            pad=12 if k in ('cab','body') else min(4,w*.2)
            self.uv.extend(((a+pad+u*(w-2*pad))/2048,1-(b+h-pad-v*(h-2*pad))/2048))
    def finish(self,parent=None):
        me=bpy.data.meshes.new(self.name)
        me.from_pydata(self.v,[],self.f);me.update()
        for m in self.mats:me.materials.append(m)
        me.polygons.foreach_set('material_index',self.ids)
        me.polygons.foreach_set('use_smooth',self.smooth)
        me.uv_layers.new().data.foreach_set('uv',self.uv)
        # Weight the planar faces above the narrow chamfer strips for clean highlights.
        if self.bevels:
            normals=[(0,0,0)]*len(me.loops)
            for start,end,c,d,R in self.bevels:
                for idx in range(start,end):
                    face=me.polygons[idx];face.use_smooth=True
                    for li in face.loop_indices:
                        p=R.transposed()@(self.v[me.loops[li].vertex_index]-c)
                        j=min(range(3),key=lambda i:abs(abs(p[i])-d[i]*.5))
                        n=V((0,0,0));n[j]=1 if p[j]>0 else -1
                        normals[li]=R@n
            me.normals_split_custom_set(normals)
        me.validate()
        ob=bpy.data.objects.new(self.name,me);scene.collection.objects.link(ob)
        ob.parent=parent or truck;ob.location=self.o-(parent.location if parent else O)
        ob.rotation_euler=self.R.to_euler()
        parts.append(ob)
        print(self.name,len(me.loop_triangles),flush=True)
        return ob

def patch(p,u,v,k,grid=False,flip=False):
    if k is None:return
    # centre, width vector to screen right, height vector
    p,u,v=V(p),V(u),V(v)
    n,m=[ceil(i.length/.251) if grid else 1 for i in [u,v]]
    for i in range(n):
        for j in range(m):
            uv=[((i+a)/n,(j+b)/m) for a,b in ((0,0),(1,0),(1,1),(0,1))]
            M.face([p+(a-.5)*u+(b-.5)*v for a,b in uv],k,[(1-a if flip else a,b) for a,b in uv])
def front(x,y,z,w,h,k,s=-1,grid=False,flip=False):patch((x,y,z),-s*w*X,h*Z,k,grid,flip)
def side(s,x,y,z,w,h,k,grid=False):patch((s*x,y,z),s*w*Y,h*Z,k,grid)
def box(p,d,k,b=0,g=False,R=None,finish=None):
    start=len(M.f)
    p=V(p);d=V(d);R=R or Matrix.Identity(3)
    b=min(b,min(d)*.45)
    axes=[R@a for a in [X,Y,Z]]
    l=[axes[i]*(d[i]*.5-b) for i in range(3)]
    for i in range(3):
        j,h=(i+1)%3,(i+2)%3
        for s in [-1,1]:
            c=p+axes[i]*(s*d[i]*.5)
            coat=finish.get((i,s),k) if finish else k
            if i==0:patch(c,2*s*l[1],2*l[2],coat,g)
            elif i==1:patch(c,-2*s*l[0],2*l[2],coat,g)
            else:patch(c,2*s*l[0],2*l[1],coat,g)
            if b:
                for t in [-1,1]:
                    a=p+s*l[j]+t*l[h]
                    patch(a+b*.5*(s*axes[j]+t*axes[h]),2*s*t*l[i],b*(s*axes[j]-t*axes[h]),k,g)
                    if i==0:
                        for r in [-1,1]:
                            c=a+r*l[i]
                            pts=[c+r*b*axes[i],c+s*b*axes[j],c+t*b*axes[h]]
                            M.face(pts[::r*s*t],k)
    if b:M.bevels.append((start,len(M.f),M.R.transposed()@(p-M.o),d,M.R.transposed()@R))
def lathe(p,axis,profile,n,k,closed=False,caps=False,smooth=True):
    p=V(p);a=V(axis).normalized();u=(Y if abs(a.x)>.9 else X);v=a.cross(u).normalized();u=v.cross(a)
    dirs=[u*cos(t*tau/n)+v*sin(t*tau/n) for t in range(n)]
    rings=[[p+a*z+q*r for q in dirs] for z,r in profile]
    for i in range(len(rings)-1+closed):
        b,c=rings[i],rings[(i+1)%len(rings)]
        for j in range(n):
            f=(j+1)%n
            v0,v1=i/len(profile),(i+1)/len(profile)
            if k=='tyre':
                # Carry one continuous dusty band across the tread shoulders.
                bands=[.9,.52,.33,.20,.09,.26,.43,.69,.9,.9]
                v0,v1=bands[i:i+2]
            M.face([b[j],b[f],c[f],c[j]],k,[(j/n,v0),((j+1)/n,v0),((j+1)/n,v1),(j/n,v1)],smooth)
    if caps:
        for ring,s in [(rings[0],-1),(rings[-1],1)]:
            M.face(ring[::s],k,[(.5+.49*cos(t*tau/n),.5+.49*sin(t*tau/n)) for t in list(range(n))[::s]])
def rod(a,b,r,k,n=8,r2=None,cap=True):
    v=V(b)-V(a)
    lathe(a,v,[(0,r),(v.length,r2 or r)],n,k,caps=cap)
def beam(a,b,w,h,k,bv=0):
    v=V(b)-V(a)
    box((V(a)+V(b))/2,(w,h,v.length),k,bv,R=v.to_track_quat('Z','Y').to_matrix())
def tire(p,s,rear):
    a=X*s
    u=Y;v=a.cross(u);p=V(p)
    w=.135 if rear else .145
    n=28
    lathe(p,a,[(-w,.287),(-w,.405),(.025-w,.48),(.05-w,.498),(w-.05,.498),(w-.016,.47),(w,.42),(w,.34),(w-.009,.284)],n,'tyre',True)
    for i in range(n):
        for j in [-1,0,1]:
            t=tau*(i+.33*abs(j))/n-atan2(.042,.519)
            q=u*cos(t)+v*sin(t);l=a.cross(q)
            hh=.033
            pts=[p+a*(j*.071+x*hh)+q*.519+l*(y*.042+x*j*.012) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
            # a cross l is -q
            for point in pts:
                delta=point-p
                perp=delta-a*delta.dot(a)
                point+=perp.normalized()*(.52-perp.length)
            pts.reverse();M.face(pts,'rubber')
            for h in range(4):
                c,e=pts[h-1],pts[h];M.face([c,c-.03*q,e-.03*q,e],'rubber')
    sidewall=w
    if rear:w-=.031
    lathe(p,a,[(-w,.29),(w,.29),(w+.01,.303),(w+.021,.291),(w+.02,.263),(w-.057,.226),(w-.067,.159),(w-.02,.139)],n,'steel',caps=True)
    lathe(p,a,[(w-.049,.147),(w-.017,.152),(w,.119),(w+.041,.102),(w+.051,.088)],16,'hub',caps=True)
    rod(p+a*(w+.048),p+a*(w+.06),.062,'steel',12)
    lathe(p,a,[(sidewall-.005,.32),(sidewall+.001,.327),(sidewall-.001,.335)],n,'rubber')
    lathe(p,a,[(sidewall-.002,.42),(sidewall,.432),(sidewall-.007,.438)],n,'rubber')
    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(8):
        q=u*cos(j*pi/4)+v*sin(j*pi/4)
        c=p+q*.124+a*(w-.012)
        rod(c,c+a*.033,.021,'cab',6)
        c=p+q*.193+a*(w-.056)
        rod(c,c+a*.011,.032,'dark',8)

def wheels():
    p=V((0,-2.4,.52))
    Mesh('Wheel_F',p)
    tire(p,1,False)
    # Inboard drum is exposed on a single wheel.
    lathe(p,-X,[(.141,.28),(.155,.27),(.159,.205),(.17,.158),(.18,.108)],24,'hub',caps=True)
    for i in range(8):
        q=p+.222*(Y*sin(i*pi/4)+Z*cos(i*pi/4))-.156*X
        rod(q,q-X*.006,.032,'dark')
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        p=V((s*.99,2.15,.52))
        Mesh('Wheel_R1'+L,p)
        tire(p+s*.165*X,s,True)
        a=s*X;c=p-.165*a
        lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
        for j in range(28):
            R=rot(tau*j/28+asin(.046/.52),'X')
            box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R)
        rod(c-.135*a,c+.135*a,.29,'dark',16)
        M.finish()


def body():
    Mesh('TipperBody',(0,3.20,1.15))
    box((0,1.49,1.312),(2.34,4.12,.076),'body',.005,True,finish={(2,1):'floor'})
    box((0,-.535,1.80),(2.27,.07,.90),'body',.004,True,finish={(1,1):'floor',(2,-1):None})
    # Protective headboard with bent top corners
    for x in [-1.07,-.53,0,.53,1.07]:
        box((x,-.591,1.81),(.066,.049,.92),'body',.008,True)
        rod((x,-.595,2.22),(x,-.595,2.45 if abs(x)<1 else 2.35),.024,'steel')
    for z,w in [(2.25,2.41),(2.354,2.14),(2.45,1.94)]:
        rod((-w/2,-.595,z),(w/2,-.595,z),.035 if z==2.25 else .024,'body' if z==2.25 else 'steel',12)
    for y in [-.49,.18,.83,1.41,2.12,2.87,3.19,3.48]:
        box((0,y,1.234),(2.30 if abs(y-2.15)>.64 else 1.19,.091,.08),'dark',.007)
    for s in [-1,1]:
        last=V((s*.97,-.595,2.45))
        for i in range(1,7):
            t=i*pi/12;q=V((s*(.97+.1*sin(t)),-.595,2.35+.1*cos(t)))
            rod(last,q,.024,'steel',8,cap=False);last=q
        box((s*.445,1.51,1.154),(.138,3.99,.122),'dark',.01)
        rod((s*.319,3.2,1.15),(s*.582,3.2,1.15),.077,'steel',12)
        rod((s*.58,3.2,1.15),(s*.60,3.2,1.15),.045,'hub',8)
        box((s*1.154,1.505,1.8),(.048,4.15,.90),'body',.005,True,finish={(0,-s):'floor'})
        for z,h in [(1.333,.126),(2.22,.067)]:
            box((s*(1.179 if z<2 else 1.194),1.515,z),(.087 if z<2 else .113,4.182,h),'body',.012,True,finish={(0,-s):None})
        # Each pressing tapers back into the skin at its toes.
        for i in range(7):
            y=1.515+(i-3)*.602
            profile=[(-.069,1.177),(-.05,1.189),(-.038,1.216),(.038,1.216),(.05,1.189),(.069,1.177)]
            for j,((a,x),(b,u)) in enumerate(zip(profile,profile[1:])):
                patch((s*(x+u)/2,y+(a+b)/2,1.79),V((s*(u-x),b-a,0))*s,Z*.797,'body',True)
            for z in [1.435,2.142]:
                rod((s*1.214,y,z),(s*1.225,y,z),.015,'steel',6)
            if i%2:
                box((s*1.232,y,1.364),(.047,.076,.182),'steel',.007)
                rod((s*1.227,y-.128,1.28),(s*1.227,y+.128,1.28),.026,'dark',10)
                for off in [-.087,.087]:
                    rod((s*1.226,y+off-.035,1.28),(s*1.226,y+off+.035,1.28),.034,'steel')
        for y in [-.512,3.54]:
            box((s*1.201,y,1.792),(.087,.115,.81),'body',.012,True)
            box((s*1.223,y,1.873),(.044,.13,.162),'dark',.006)
            rod((s*1.241,y,1.75),(s*1.241,y,1.982),.018,'chrome')
            rod((s*1.241,y,1.95),(s*1.241,y+(.116 if y<0 else -.116),1.95),.015,'steel')
        box((s*1.231,1.515,1.798),(.035,2.735,.552),'dark',.009,True,finish={(0,s):'sidesign'})
        # Folded rim guides and sideboard locking cleats
        for y in (-.281,.923,2.127,3.301):
            box((s*1.235,y,2.215),(.041,.092,.093),'body',.006)
            rod((s*1.242,y,2.215),(s*1.259,y,2.215),.018,'steel',6)
            for off in (-.067,.067):
                box((s*1.207,y+off,1.326),(.06,.032,.094),'body',.005)
        for y in [-.098,.722,2.312,3.128]:
            box((s*1.226,y,1.342),(.011,.138,.036),'blink',.004)
    bed=M.finish()
    Mesh('Tailgate',(0,3.63,2.22))
    box((0,3.573,1.80),(2.254,.046,.9),'body',.005,True,finish={(1,-1):'floor'})
    for z,h in [(1.392,.088),(2.213,.08)]:
        box((0,3.612,z),(2.254,.05,h),'body',.008,True)
    box((0,3.608,1.802),(1.886,.032,.656),'dark',.009,True,finish={(1,1):'tail'})
    for s in [-1,1]:
        box((s*1.034,3.614,1.805),(.101,.046,.743),'body',.008,True)
        rod((s*.785,3.615,2.22),(s*1.234,3.615,2.22),.026,'dark',10)
        for x in [.891,1.178]:
            rod((s*(x-.06),3.615,2.22),(s*(x+.06),3.615,2.22),.035,'steel',10)
        for z in [1.489,2.113]:
            box((s*1.034,3.636,z),(.12,.016,.128),'steel',.006)
            rod((s*1.034,3.644,z),(s*1.034,3.65,z),.021,'dark',6)
        front(s*.593,3.638,1.393,.52,.042,'tape',1)
    gate=M.finish(bed)
    Mesh('Ram',(0,-.08,.57))
    for z,h,r,k in [(0,.305,.116,'hub'),(.305,.211,.092,'steel'),(.516,.188,.068,'chrome'),(.026,.024,.13,'dark'),(.276,.033,.128,'steel'),(.49,.026,.107,'dark')]:
        rod((0,-.08,.57+z),(0,-.08,.57+z+h),r,k,16)
    return bed,gate,M.finish()


def arch(x,y,w,r,lo,hi,k):
    rows=[]
    for i in range(21):
        t=radians(lo+(hi-lo)*i/20)
        q=Z*cos(t)+Y*sin(t)
        h=w/2
        rows.append([V((x+dx,y,.70))+q*rad for dx,rad in [(-h,r-.028),(-h,r-.006),(-h+.012,r),(h-.012,r),(h,r-.006),(h,r-.028),(h-.012,r-.021),(-h+.012,r-.021)]])
    for i,(a,b) in enumerate(zip(rows,rows[1:])):
        for j in range(8):
            u=(j+1)%8
            M.face([a[j],a[u],b[u],b[j]],k if j<5 else 'dark',[(0,i/20),(1,i/20),(1,(i+1)/20),(0,(i+1)/20)],True)
    for a,s in [(rows[0],-1),(rows[-1],1)]:M.face(a[::s],k,[(.5,.5)]*8)

def chassis():
    Mesh('Chassis')
    for y in [-1.64,-.88,.28,1.35,2.74,3.25]:
        box((0,y,.957),(.83,.105,.194),'dark')
    for s in [-1,1]:
        box((s*.443,.796,.99),(.129,5.10,.199),'dark',.012)
        box((s*.443,.796,.901),(.16,5.10,.036),'steel')
        box((s*.443,-.08,.733),(.09,.128,.436),'dark',.012)
        box((s*.443,3.2,1.057),(.19,.215,.165),'steel',.012)
    rod((-.478,-.08,.57),(.478,-.08,.57),.065,'dark',12)
    rod((-.774,2.15,.52),(.774,2.15,.52),.082,'dark',12)
    lathe((0,2.15,.52),Y,[(-.23,.103),(-.08,.21),(.094,.21),(.167,.143)],16,'dark',caps=True)
    rod((.215,-1.58,.64),(.26,.348,.589),.061,'steel')
    rod((.26,.348,.589),(0,1.978,.52),.057,'steel')
    box((0,-1.317,.777),(.731,.715,.357),'dark',.044)
    # Front axle, leading links, twin spring-over-damper struts
    rod((-.313,-2.4,.52),(.313,-2.4,.52),.044,'steel',12)
    arch(0,-2.4,.409,.582,-83,66,'body')
    for s in [-1,1]:
        a=V((s*.267,-2.40,.52));b=V((s*.468,-2.225,.573))
        beam(a,b,.082,.075,'dark',.01)
        for q in [a,b]:
            rod(q-X*.055,q+X*.055,.059,'steel',10)
            rod(q+s*X*.054,q+s*X*.073,.034,'dark',6)
        c=V((s*.462,-2.21,1.269))
        rod(b,c,.049,'dark',10)
        rod(b,b+.298*Z,.062,'steel',10)
        beam(c,(s*.495,-1.656,1.003),.094,.122,'dark',.011)
        d=V((s*.329,-2.345,.568));e=V((s*.383,-2.296,1.168))
        rod(d,e,.032,'chrome',10)
        for t in [.085,.85]:
            rod(d.lerp(e,t),d.lerp(e,t+.054),.074,'dark',12)
        coil=[]
        for j in range(61):
            t=tau*j/10
            q=d.lerp(e,.14+.71*j/60)+.057*(X*cos(t)+Y*sin(t))
            coil.append([q+.012*(Z*sin(i*tau/5)+(X*cos(t)+Y*sin(t))*cos(i*tau/5)) for i in range(5)])
        for a1,b1 in zip(coil,coil[1:]):
            for j in range(5):M.face([a1[j-1],b1[j-1],b1[j],a1[j]],'body',smooth=True)
        rod((s*.19,-2.62,1.241),c,.018,'steel')
        # Laminated springs and shackles
        for j in range(5):
            l=.315+j*.082
            for t in [-1,1]:
                beam((s*.462,2.15,.617+.024*j),(s*.462,2.15+t*l,.617+.024*j+.23*l*l),.091,.022,'steel' if j%2 else 'dark')
        for t in [-1,1]:
            y=2.15+t*.638
            beam((s*.461,y,.794),(s*.461,y+t*.056,.953),.12,.087,'dark',.006)
            rod((s*.539,y,.805),(s*.381,y,.805),.033,'steel',10)
            rod((s*.464,2.15+t*.105,.472),(s*.464,2.15+t*.105,.751),.016,'steel')
        arch(s*.987,2.15,.663,.561,-96,96,'body')
        for t in [-1,1]:
            y=2.15+t*.547
            rod((s*.435,y,.831),(s*1.302,y,.831),.022,'steel')
            box((s*.987,y,.831),(.602,.04,.068),'dark')
            h=.51 if t>0 else .366
            box((s*.987,y+t*.019,.728-h*.5),(.637,.033,h),'mud',.009)
            box((s*.987,y+t*.039,.692),(.625,.021,.052),'steel')
            if t>0:
                front(s*.987,y+.037,.311,.565,.119,'flap',1)
                for x in [.746,.982,1.224]:
                    rod((s*x,y+.05,.694),(s*x,y+.062,.694),.015,'dark',6)
        # Entry steps
        box((s*.811,-1.61,.724),(.267,.837,.069),'dark',.017)
        for j in range(3):box((s*(.822+.047*j),-1.61,.758),(.021,.773,.011),'steel')
        for y in [-1.918,-1.302]:
            box((s*.661,y,.70),(.448,.064,.058),'steel',.005)
            rod((s*.519,y,.701),(s*.519,y,.945),.029,'dark')
        box((s*.939,-1.61,.72),(.021,.781,.028),'steel',.005)
        for y in [-1.918,-1.302]:
            beam((s*.914,y,.703),(s*.663,y,.613),.043,.058,'dark',.006)
            beam((s*.663,y,.613),(s*.578,y,.831),.043,.058,'steel',.006)
    # Spun tank with double bead seams, straps and filler
    c=V((.882,.411,.775))
    lathe(c,Y,[(-1.014,.169),(-.99,.219),(-.951,.259),(-.895,.274),(.895,.274),(.951,.259),(.99,.219),(1.014,.169)],26,'hub',caps=True)
    for t in [-1,1]:
        y=.411+t*.602
        box((.821,y,.484),(.646,.078,.063),'dark',.009)
        box((.561,y,.731),(.082,.086,.514),'steel')
        lathe((.882,y,.775),Y,[(-.043,.271),(-.037,.29),(.037,.29),(.043,.271)],24,'dark')
        lathe((.882,.411+.879*t,.775),Y,[(-.01,.273),(0,.28),(.01,.273)],24,'steel')
        box((1.171,y,.75),(.026,.093,.085),'steel',.007)
        rod((1.18,y,.75),(1.203,y,.75),.019,'dark',6)
    rod((1.013,-.041,.961),(1.075,-.041,1.067),.058,'steel',12)
    rod((1.075,-.041,1.067),(1.086,-.041,1.086),.071,'dark',12)
    for t in (-1,1):
        p=c+Y*t*1.013
        lathe(p,t*Y,[(0,.16),(.008,.143),(.01,.132),(.002,.119)],24,'steel')
        rod(p,p+t*Y*.012,.037,'steel',6)
    box((-.846,.411,.802),(.614,1.897,.54),'dark',.033)
    for y in [-.044,.866]:
        box((-.76,y,1.085),(.577,.081,.14),'steel',.006)
        box((-1.158,y,.804),(.039,.885,.444),'steel',.009)
        box((-1.178,y,.804),(.018,.854,.418),'dark',.008)
        box((-1.191,y,.905),(.024,.177,.074),'steel',.006)
        rod((-1.203,y-.067,.905),(-1.203,y+.067,.905),.013,'rubber')
        side(-1,1.189,y,.73,.464,.091,'tape')
        for t in [-1,1]:
            box((-1.197,y+.302*t,.608),(.027,.107,.044),'steel')
    # Underslung spare on a centre stud
    c=V((0,2.989,.727))
    lathe(c,Z,[(-.136,.279),(-.136,.436),(-.089,.505),(.089,.505),(.136,.436),(.136,.279)],26,'tyre',True)
    for j in range(30):
        R=rot(j*tau/30,'Z')
        box(c+R@(.506*Y),(.08,.028,.192),'rubber',R=R)
    rod(c-.11*Z,c+.114*Z,.29,'steel',20)
    rod(c-.153*Z,c+.231*Z,.061,'dark',10)
    rod((-.558,.04,.563),(-.559,2.933,.789),.041,'steel',12)
    rod((-.559,2.933,.789),(-.75,3.57,.74),.047,'dark',12)
    lip=V((-.75,3.57,.74));direction=V((-.191,.637,-.049)).normalized()
    lathe(lip,direction,[(-.023,.048),(-.002,.051),(.002,.042)],14,'steel')
    rod(lip,lip+direction*.001,.041,'black',16)
    empty('Exhaust',lip)
    box((0,3.321,1.002),(2.319,.084,.132),'dark',.009)
    box((0,3.411,.971),(.214,.213,.134),'steel',.018)
    lathe((0,3.551,.971),Z,[(.023*sin(i*tau/6),.078+.023*cos(i*tau/6)) for i in range(6)],16,'steel',True)
    for s in [-1,1]:
        box((s*.544,3.389,.817),(.081,.102,.578),'dark',.009,R=rot(.37,'X'))
        for x in (.385,.775,1.083):
            rod((s*x,3.358,1.003),(s*x,3.379,1.003),.022,'steel',6)
        rod((s*.695,3.345,.962),(s*1.057,3.524,.621),.027,'steel')
        box((s*.433,3.356,.997),(.206,.031,.095),'dark',.007)
    box((0,3.528,.582),(2.389,.143,.199),'dark',.023,True)
    front(0,3.601,.601,.594,.128,'plate',1)
    for s in [-1,1]:
        for x in [.643,1.18]:
            rod((s*x,3.591,.603),(s*x,3.611,.603),.012,'chrome',6)
        box((s*.922,3.606,.612),(.479,.046,.167),'rubber',.014)
        for x,w,k in [(.766,.107,'reverse'),(.92,.173,'brake'),(1.08,.102,'blink')]:
            box((s*x,3.632,.617),(w,.036,.122),k,.012)
        front(s*.492,3.601,.607,.308,.106,'tape',1,flip=s<0)
    M.finish()

def lens(x,y,z,r):
    n=20
    pts=[(cos(j*tau/n),sin(j*tau/n)) for j in range(n)]
    M.face([(x+a*r,y,z+b*r) for a,b in pts],'head',[(.5+a*.5,.5+b*.5) for a,b in pts])

eye=V((-.30,-1.35,2.32))
hub=V((-.30,-2.10,1.82))
angle=.61
def bumper():
    Mesh('Bumper',(0,-3.25,.788))
    box((0,-3.161,.917),(.585,.051,.138),'dark',.012,True)
    front(0,-3.188,.917,.554,.117,'plate',grid=True)
    rod((-.561,-3.268,.774),(.561,-3.268,.774),.032,'chrome',12)
    for s in [-1,1]:
        box((s*.216,-3.127,.917),(.048,.105,.067),'dark',.006)
        rod((s*.26,-3.186,.917),(s*.26,-3.193,.917),.008,'steel',6)
        rod((s*.558,-3.268,.709),(s*.558,-3.268,.938),.024,'chrome',12)
        rod((s*.433,-3.263,.775),(s*.434,-3.017,.864),.029,'steel')
        rod((s*.558,-3.268,.774),(s*.698,-3.016,.82),.028,'chrome')
        rod((s*.698,-3.016,.82),(s*.667,-2.808,.88),.028,'chrome')
        box((s*.345,-3.267,.776),(.066,.065,.099),'rubber',.013)
    M.finish()
def strips(rows,k,cyclic=False,smooth=True):
    for i,(a,b) in enumerate(zip(rows,rows[1:])):
        n=len(a)-1+cyclic
        for j in range(n):
            l=(j+1)%len(a)
            M.face([a[j],a[l],b[l],b[j]],k[i] if type(k)==list else k,
                [(u/n,v/(len(rows)-1)) for u,v in [(j,i),(j+1,i),(j+1,i+1),(j,i+1)]],smooth)
def nose():
    rows=[]
    # Front crown, quarter-round shoulders and tapered cheeks
    for z,y,w,r,bow in [
        (.808,-3.013,.663,.25,.039),(.829,-3.079,.717,.26,.039),(.862,-3.108,.741,.26,.04),
        (.927,-3.124,.753,.26,.04),(1.08,-3.128,.764,.268,.04),(1.25,-3.123,.767,.264,.043),
        (1.39,-3.093,.763,.26,.048),(1.423,-3.081,.762,.26,.048),(1.437,-3.079,.762,.26,.048),
        (1.49,-3.053,.759,.258,.048),(1.506,-3.048,.758,.258,.048),(1.571,-2.997,.753,.244,.053),
        (1.678,-2.866,.741,.219,.065),(1.76,-2.714,.733,.196,.076),(1.814,-2.60,.726,.151,.088)]:
        half=[V(((w-r)*j/4,y+bow*(j/4)**2,z)) for j in range(5)]
        for j in range(1,7):
            t=j*pi/12
            half.append(V((w-r+r*sin(t),y+bow+r*(1-cos(t)),z)))
        end=half[-1]
        for j in range(1,5):
            half.append(end.lerp(V((.782,-2.206,z)),j/4))
        rows.append([V((-q.x,q.y,q.z)) for q in half[:0:-1]]+half)
    strips(rows,['cab','body']+['cab']*5+['1','3','1']+['cab']*4)
    # Return the sill and close both ends of the outer lower nose skin.
    for s in [-1,1]:
        for lo,hi in zip(rows[:6],rows[1:7]):
            a,b=lo[14+14*s],hi[14+14*s]
            M.face([a,a-s*.084*X,b-s*.084*X,b][::s],'cab')
        base=rows[-1]
        edge=[base[14+i*s] for i in range(7,15)]
        inner=[V((s*.666,q.y,1.781)) for q in edge]
        strips([edge[::s],inner[::s]],'cab')
    # Belly pan with open centre tunnel
    for s in [-1,1]:
        for i in range(4,14):
            a,b=[rows[0][14+s*j] for j in [i,i+1]]
            c=V((s*.439,b.y,b.z));e=V((s*.439,a.y,a.z))
            M.face([a,b,c,e][::-s],'dark')
    box((0,-3.028,.823),(.909,.177,.031),'dark',.006)
    box((0,-2.717,1.38),(1.071,.454,.177),'dark',.026)
    for s in [-1,1]:
        q=V((s*.499,-3.125,1.206))
        lathe(q,-Y,[(-.246,.144),(-.161,.174),(-.034,.174),(-.009,.165),(.001,.16)],28,'cab',caps=True)
        lathe(q,-Y,[(0,.162),(.016,.161),(.026,.149)],28,'rubber')
        lathe(q,-Y,[(.015,.158),(.033,.162),(.051,.151),(.052,.137),(.039,.13)],28,'chrome')
        lens(q.x,-3.169,q.z,.135)
        q=V((s*.461,-3.098,.978))
        rod(q+.072*Y,q-.036*Y,.062,'rubber',16)
        rod(q-.036*Y,q-.052*Y,.057,'chrome',16)
        lathe(q,-Y,[(.051,.05),(.067,.049),(.082,.04),(.088,.022)],16,'blink',caps=True)
        rod((s*.74,-2.776,1.35),(s*.777,-2.776,1.35),.041,'chrome',10)
        rod((s*.775,-2.776,1.35),(s*.791,-2.776,1.35),.035,'blink',12)
    # Five rolled intake slots. Each uses one continuous chrome lip.
    for i in range(5):
        z=1.054+.068*i
        w=.332+.027*i
        y=-3.136+.009*(i/4)**2
        box((0,y,z),(w+.047,.037,.053),'rubber',.015,True)
        box((0,y-.018,z+.016),(w+.036,.029,.018),'chrome',.007,True)
    for s in [-1,1]:
        # Swept brightwork on the bonnet shoulders
        line=[row[14+s*3] for row in rows[10:]]
        for a,b in zip(line,line[1:]):
            rod(a,b,.009,'chrome',8,cap=False)
        for q in [line[0],line[-1]]:
            rod(q-.008*Y,q+.008*Y,.01,'chrome')
def cap():
    # Roll-formed roof with rain gutter, liner and softly domed crown.
    rows=[]
    for z,w,ya,yb,r in [(2.543,.783,-2.469,-.732,.15),(2.56,.806,-2.502,-.71,.158),
                        (2.581,.825,-2.53,-.699,.175),(2.606,.822,-2.523,-.696,.17),
                        (2.677,.809,-2.507,-.701,.17),(2.737,.778,-2.476,-.727,.169),
                        (2.775,.709,-2.411,-.798,.142),(2.79,.601,-2.301,-.907,.10)]:
        row=[]
        for s,t,a in [(1,-1,-pi/2),(1,1,0),(-1,1,pi/2),(-1,-1,pi)]:
            x=s*(w-r);y=(ya if t<0 else yb)-t*r
            for j in range(5):
                ang=a+j*pi/8
                row.append(V((x+r*cos(ang),y+r*sin(ang),z)))
            for j in range(1,7):
                q=row[-1].copy()
                if s==-t:q.y=(ya+yb)/2+s*(j/7-.5)*(yb-ya-2*r)
                else:q.x=-2*x*(j/7-.5)
                row.append(q)
        rows.append(row)
    strips(rows,['rubber','chrome']+['body']*5,True)
    for row,s,k in [(rows[0],-1,'3'),(rows[-1],1,'body')]:
        z=row[0].z;ctr=V((0,-1.597,z))
        rings=[[ctr+(q-ctr)*u/4+Z*((1-u/4)*.045 if s>0 else 0) for q in row] for u in range(4,0,-1)]
        strips([a[::s] for a in rings],k,True)
        M.face(rings[-1][::s],k,[(.5+q.x*.55,.5+(q.y+1.6)*.5) for q in rings[-1][::s]],True)
    box((0,-2.406,2.855),(1.241,.078,.246),'dark',.019,True,finish={(1,-1):'sign'})
    for s in [-1,1]:
        box((s*.456,-2.341,2.773),(.051,.147,.123),'steel',.007)
        rod((s*.689,-2.161,2.734),(s*.689,-2.161,2.772),.052,'dark',12)
        lathe((s*.689,-2.161,2.772),Z,[(0,.042),(.04,.042),(.06,.032),(.066,.019)],12,'blink',caps=True)


def wind(u,v):
    return V((u*(.677-.02*v),-2.599+.166*v+.112*u*u,1.807+.762*v))
def cabin():
    Mesh('Cab')
    nose()
    cap()
    # Screen surround
    for j in [0,1]:
        for y,h,w,k in [(0,.057,.062,'cab'),(-.024,.034,.041,'rubber')]:
            rows=[]
            for l in [-1,1]:
                rows.append([wind(i/8,j+l*h/.762)+Y*y for i in range(-8,9)])
            strips(rows,k)
        for i in range(-8,8):
            a,b=[wind(u/8,j) for u in [i,i+1]]
            rod(a,b,.044,'rubber',8,cap=False)
    # Rear bulkhead with glazed lookout
    box((0,-.789,1.458),(1.551,.105,1.25),'cab',.023,True)
    box((0,-.789,2.514),(1.551,.105,.14),'cab',.017,True)
    for z in [2.082,2.444]:box((0,-.79,z),(.88,.087,.042),'rubber',.008)
    box((0,-1.318,1.026),(1.561,1.085,.377),'cab',.041,True)
    for s in (-1,1):
        box((s*.614,-2.023,1.025),(.333,.423,.385),'cab',.024,True)
        box((s*.614,-2.058,1.232),(.335,.527,.071),'cab',.012,True)
    box((0,-2.143,1.337),(.92,.764,.073),'dark',.019,True)
    box((0,-1.383,1.224),(1.421,.885,.083),'cab',.018,True)
    box((0,-2.408,1.579),(1.424,.168,.486),'cab',.025,True)
    box((0,-2.527,1.774),(1.32,.141,.08),'cab',.013,True)
    for s in [-1,1]:
        box((s*.598,-.789,2.268),(.371,.105,.436),'cab',.023,True)
        box((s*.421,-.792,2.266),(.036,.081,.386),'rubber',.006)
        box((s*.734,-.883,1.865),(.107,.289,1.41),'cab',.016,True)
        box((s*.743,-2.262,1.865),(.094,.143,1.406),'cab',.012,True)
        box((s*.746,-1.604,1.173),(.107,1.203,.128),'cab',.012,True)
        box((s*.746,-1.604,2.531),(.107,1.203,.056),'cab',.012,True)
        # Curved fillet below the base of the pillar.
        box((s*.701,-2.421,1.804),(.069,.119,.065),'cab',.019)
        # Raked pillars blend into front quarter
        a,b=wind(s,0),wind(s,1)
        beam(a,b,.10,.095,'cab',.014)
        rod(a-X*s*.036,b-X*s*.036,.026,'rubber')
        rows=[]
        for i in range(5):
            v=i/4
            p=wind(s,v)
            rows.append([p,p+V((s*.065,.071,0)),V((s*.778,-2.249,p.z))][::s])
        strips(rows,'cab')
        strips([[q-X*s*.041 for q in row[::-1]] for row in rows],'cab')
        for z,h,k in [(1.46,.053,'3'),(1.428,.012,'1'),(1.495,.012,'1'),(.872,.032,'body')]:
            side(s,.792,-2.252,z,.112,h,k)
            side(s,.789,-.913,z,.227,h,k)
        box((s*.782,-1.506,.857),(.03,1.403,.031),'body',.006,True)
        for j in range(4):
            box((s*.791,-.889,1.643+j*.062),(.025,.168,.027),'dark',.006)
        rod((s*.791,-.949,1.962),(s*.791,-.949,2.418),.016,'chrome')
    for x in (-.615,-.306,0,.306,.615):
        box((x,-.729,1.548),(.047,.032,.949),'cab',.008,True)
    for z in (1.034,2.008,2.508):
        box((0,-.722,z),(1.433,.032,.062),'cab',.006,True)
    # Single wiper, kept behind the game camera
    a=wind(.59,.034)-.032*Y
    b=wind(-.13,.159)-.046*Y
    rod(a+.049*Y,a-.014*Y,.028,'dark',10)
    rod(a,b,.013,'dark')
    for i in range(8):
        def blade(t):return wind(-.679+t*.137,.103+t*.014)-.021*Y
        rod(blade(i),blade(i+1),.014,'rubber',6,cap=False)
    rod(b,blade(4),.018,'steel')
    inside()
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        Mesh('Door_'+L,(s*.792,-2.196,1.597))
        box((s*.751,-1.61,1.543),(.098,1.161,.603),'cab',.021,True)
        box((s*.75,-1.61,2.48),(.09,1.162,.072),'cab',.011,True)
        for y in [-2.154,-1.066]:
            box((s*.75,y,2.138),(.093,.073,.651),'cab',.011,True)
        for y in [-2.111,-1.109]:
            box((s*.755,y,2.142),(.072,.04,.617),'rubber',.008)
        for z in [1.846,2.438]:
            box((s*.755,-1.61,z),(.078,1.035,.042),'rubber',.007)
        for z,h,k in [(1.46,.053,'3'),(1.428,.012,'1'),(1.495,.012,'1')]:
            side(s,.802,-1.61,z,1.125,h,k,True)
        for z in [1.298,1.807]:
            box((s*.801,-1.608,z),(.012,1.076,.016),'chrome',.004,True)
        box((s*.809,-1.238,1.726),(.026,.203,.072),'rubber',.012)
        box((s*.835,-1.238,1.729),(.05,.17,.032),'chrome',.009)
        for z in [1.344,1.749]:
            box((s*.8,-2.182,z),(.034,.082,.083),'dark',.007)
            rod((s*.823,-2.195,z-.052),(s*.823,-2.195,z+.052),.018,'steel')
        for y in [-1.111,-2.118]:
            for z in [1.347,1.772]:
                rod((s*.798,y,z),(s*.809,y,z),.012,'steel',6)
        box((s*.687,-1.617,1.54),(.043,1.037,.461),'cloth',.019)
        for z in [1.343,1.738]:
            rod((s*.663,-2.086,z),(s*.663,-1.154,z),.009,'5')
        box((s*.63,-1.521,1.606),(.094,.409,.071),'rubber',.017)
        rod((s*.663,-1.964,1.565),(s*.613,-1.964,1.565),.032,'steel',12)
        rod((s*.613,-1.964,1.565),(s*.613,-1.867,1.503),.014,'chrome')
        rod((s*.613,-1.867,1.503),(s*.581,-1.867,1.503),.029,'rubber')
        M.finish()
        Mesh('Mirror_'+L,(s*.763,-2.279,2.139))
        for z in (1.946,2.373):
            rod((s*.745,-2.279,z),(s*1.053,-2.392,z),.016,'dark')
            rod((s*.771,-2.279,z),(s*.812,-2.295,z),.029,'steel')
        rod((s*1.053,-2.392,1.918),(s*1.053,-2.392,2.4),.014,'steel')
        box((s*1.053,-2.392,2.16),(.212,.099,.396),'rubber',.037)
        box((s*1.053,-2.437,2.16),(.17,.044,.338),'dark',.019)
        box((s*1.053,-2.341,2.16),(.164,.021,.337),'chrome',.009)
        M.finish()
        empty('Lamp_H'+L,(s*.50,-3.20,1.2));empty('Lamp_T'+L,(s*.92,3.66,.62))
    Mesh('Glass')
    strips([[wind(.95*i/8,.05+.90*j/3) for i in range(-8,9)] for j in range(4)],'glass')
    for s in [-1,1]:side(s,.756,-1.61,2.143,1.003,.578,'glass')
    front(0,-.785,2.265,.828,.353,'glass',1)
    M.finish()


def inside():
    box((0,-1.422,1.267),(1.37,.819,.019),'rubber')
    box((0,-1.219,1.371),(1.27,.499,.191),'dark',.021)
    box((0,-1.237,1.507),(1.325,.532,.145),'cloth',.054)
    box((0,-.961,1.86),(1.324,.184,.661),'cloth',.064,R=rot(-.12,'X'))
    # Ribbed mats, gaiter and inset shift pattern
    for i in range(10):
        box((-.52+.043*i,-1.966,1.377),(.019,.344,.014),'rubber',.003)
    c=V((.084,-1.779,1.78))
    rod(c-.002*Z,c+.002*Z,.027,'dark',16)
    for i in [-1,0,1]:
        rod(c+.012*i*X-.014*Y+.003*Z,c+.012*i*X+.014*Y+.003*Z,.0015,'3',5)
    rod(c-.012*X+.003*Z,c+.012*X+.003*Z,.0015,'3',5)
    for s in [-1,1]:
        box((s*.591,-1.252,1.545),(.135,.49,.109),'5',.044)
        rod((s*.64,-1.992,2.542),(s*.64,-1.431,2.542),.014,'steel')
    for x in [-.494,-.336,-.188]:
        beam((x,-2.295,1.474),(x,-2.108,1.389),.033,.024,'dark')
        box((x,-2.108,1.407),(.098,.031,.086),'rubber',.007,R=rot(-.478,'X'))
    box((.063,-1.904,1.312),(.222,.57,.107),'rubber',.024)
    rod((.063,-1.973,1.34),(.084,-1.779,1.74),.014,'chrome')
    for j in range(4):
        p=V((.063,-1.973+j*.017,1.363+j*.035))
        rod(p,p+Z*.042,.076-j*.014,'rubber',10,.05-j*.012)
    lathe((.084,-1.779,1.74),Z,[(-.044,.023),(-.019,.045),(.025,.045),(.039,.032)],14,'5',caps=True)
    box((0,-2.334,1.674),(1.39,.182,.303),'cab',.028,True)
    box((0,-2.341,1.818),(1.401,.246,.063),'rubber',.021,True)
    box((0,-2.24,1.798),(1.339,.03,.018),'chrome',.006)
    # Slotted demister, leather grab strap and small dash pulls
    for x in (.323,-.536):
        for j in range(4):
            box((x,-2.394+.023*j,1.851),(.276 if x>0 else .137,.012,.006),'dark')
    for x in [.139,.458]:
        box((x,-2.196,1.8),(.034,.096,.041),'chrome',.006)
    rod((.132,-2.153,1.8),(.467,-2.153,1.8),.016,'5',10)
    for x in [.503,.577]:
        rod((x,-2.249,1.59),(x,-2.199,1.59),.027,'chrome',12)
        rod((x,-2.203,1.59),(x,-2.181,1.59),.021,'rubber',12)
        front(x,-2.18,1.599,.005,.012,'3',1)
    # Single deep-dished instrument and cast mounting saddle
    c=V((-.30,-2.279,2.065))
    box((-.30,-2.346,1.901),(.249,.167,.205),'cab',.037)
    lathe(c,Y,[(-.171,.093),(-.117,.136),(-.074,.149),(.008,.145),(.015,.136)],32,'rubber',caps=True)
    lathe(c,Y,[(.013,.139),(.025,.136),(.027,.123),(.016,.119)],32,'chrome')
    pts=[(cos(j*tau/32),sin(j*tau/32)) for j in range(32)]
    M.face([c+.019*Y-a*.123*X+b*.123*Z for a,b in pts],'dial',[(.5+.5*a,.5+.5*b) for a,b in pts])
    for x in [-.566,-.037,.524]:
        box((x,-2.235,1.699),(.146,.052,.097),'rubber',.012)
        for j in range(4):box((x,-2.205,1.672+.019*j),(.116,.013,.006),'steel')
    box((.273,-2.237,1.66),(.295,.052,.186),'dark',.013)
    front(.273,-2.209,1.638,.269,.056,'trim',1)
    box((.273,-2.204,1.723),(.094,.023,.024),'chrome',.006)
    for i in range(3):
        x=-.067+i*.066
        box((x,-2.217,1.577),(.045,.052,.081),'dark',.007)
        front(x,-2.189,1.591,.025,.012,str(i),1)
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.379,hub,.046,'dark',14)
    c0=hub-axis*.09
    for s in [-1,1]:
        rod(c0,c0+V((.213*s,.032,.027)),.012,'steel')
        rod(c0+V((.207*s,.027,.023)),c0+V((.272*s,.039,.031)),.018,'rubber')
    rod((0,-2.333,2.575),(0,-2.291,2.449),.016,'dark')
    box((0,-2.296,2.451),(.302,.056,.106),'rubber',.021)
    front(0,-2.266,2.451,.268,.078,'chrome',1)
    for i in range(19):
        p=V(((i-9)*.013,-2.297,2.419-.151*sin(i*pi/18)))
        k=['orange','1','orange','0','3'][i%5]
        lathe(p,Z,[(-.017,.009),(0,.019),(.017,.009)],6,k,caps=True,smooth=False)
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.022*sin(i*tau/8),.206+.022*cos(i*tau/8)) for i in range(8)],36,'rubber',True)
    for t in [.19,pi-.19,pi*.5]:
        beam(pt(0,0),pt(.206*cos(t),.206*sin(t)),.044,.032,'dark',.006)
    rod(pt(0,0,-.054),pt(0,0,.028),.082,'rubber',16)
    rod(pt(0,0,.026),pt(0,0,.035),.063,'steel',16)
    rod(pt(0,0,.035),pt(0,0,.042),.055,'in',20)
    lathe(hub,R@Z,[(.041,.036),(.047,.036),(.048,.032),(.043,.031)],24,'chrome')
    rod(pt(0,0,.042),pt(0,0,.046),.032,'5',24)
    for t in (.19,pi-.19,pi*.5):
        beam(pt(.071*cos(t),.071*sin(t),.016),pt(.174*cos(t),.174*sin(t),.016),.019,.012,'steel')
    for j in range(6):
        d=pt(.046*cos(j*pi/3),.046*sin(j*pi/3),.042)
        rod(d,d+R@Z*.003,.004,'steel',6)
    for i in [-1,1]:
        for j in range(2):
            t=.45*i+j*.081*i
            rod(pt(.206*sin(t),-.206*cos(t)),pt(.206*sin(t+.039),-.206*cos(t+.039)),.023,'5',10)
    M.finish()
def export():
    path=str(root/'truck.glb')
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (1 if mode=='draft' else 10)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=50 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.65,.783,.977,1)
    bg.inputs[1].default_value=.65
    bpy.ops.object.light_add(type='AREA',location=(0,-1.556,2.496))
    fill=bpy.context.object;fill.data.shape='DISK';fill.data.size=1.10;fill.data.energy=24
    fill.data.color=(1,.891,.767)
    fill.rotation_euler=V((0,-.854,-1)).to_track_quat('-Z','Y').to_euler()
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    # Soft outdoor cyclorama, kept out of the saved asset and export.
    geom=bpy.data.meshes.new('Sweep')
    rings=[(13,-.002)]+[(13+7*sin(pi*i/32),6.998-7*cos(pi*i/32)) for i in range(1,17)]+[(20,46)]
    pts=[(r*cos(j*tau/64),r*sin(j*tau/64),h) for r,h in rings for j in range(64)]
    fs=[list(range(64))]+[(i*64+j,i*64+64+j,i*64+64+(j+1)%64,i*64+(j+1)%64) for i in range(len(rings)-1) for j in range(64)]
    geom.from_pydata(pts,[],fs)
    for f in geom.polygons:f.use_smooth=True
    floor=bpy.data.objects.new('Sweep',geom);scene.collection.objects.link(floor)
    floor.visible_shadow=False
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.235,.256,.261,1);floor.data.materials.append(m)
    m.use_nodes=True
    m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.17,.219,.262,1)
    for pos,power,size in [((4,-4,6),284,5.8),((-3,3,5),235,4.7)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        area=bpy.context.object
        area.data.energy=power;area.data.shape='RECTANGLE'
        area.data.size=size;area.data.size_y=2.4
        area.rotation_euler=(V((0,0,1.4))-V(pos)).to_track_quat('-Z','Y').to_euler()
    # Temporary lane markers give depth cues in the unobstructed game view.
    marks=[]
    for i in range(4):
        for x in [-1.69,1.69]:
            bpy.ops.mesh.primitive_plane_add(size=1,location=(x,-4.8-i*2.17,0))
            mark=bpy.context.object;marks.append(mark)
            mark.scale=(.108,1.24,1);mark.data.materials.append(mats['reverse'])
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.5;sun.data.angle=.22;sun.data.color=(1,.899,.777)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(7.81,-10.24,3.81),(0,-.41,1.35),48),
        ('rear34',(-7.4,10.7,4.797),(0,.466,1.29),49),
        ('side_left',(12,.15,1.762),(0,.15,1.48),51),
        ('front',(0,-10.94,2.25),(0,-3.432,1.46),46),
        ('rear',(0,10.66,2.47),(0,3.2,1.391),47),
        ('cab_inside',eye,(-.106,-2.96,1.692),15.5),
        ('cab_game',(-.30,-2.62,2.3),(-.30,-3.62,2.3-tan(radians(14))),10.125/tan(radians(32))),
        ('tipped',(9.448,9.821,5.934),(0,.776,2.27),37)]
    for name,p,t,lens in shots:
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.08,1.274))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.704
        for obj in marks:obj.hide_render=name!='cab_game'
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=13 if name=='cab_inside' else 4
        scene.view_settings.exposure=.54 if name=='cab_inside' else -.18
        scene.render.filepath=str(root/'renders'/(name+'.png'))
        bpy.ops.render.render(write_still=True)

setup()
wheels()
b,g,r=body()
chassis()
bumper()
cabin()
steering()
bpy.context.view_layer.update()
# The cab clears every elevation in the full tipping interval. For each
# vertex take the minimum of its Y arc over endpoints and stationary point.
def bed_clearance():
    limit=max((o.matrix_world@v.co).y for o in parts if o.name in ('Cab','Door_L','Door_R','Glass') for v in o.data.vertices)
    gap=10
    for v in b.data.vertices:
        y,z=v.co.y,v.co.z
        for a in [0,radians(50),max(0,min(radians(50),atan2(-z,-y)))]:
            gap=min(gap,b.location.y+y*cos(a)+z*sin(a)-limit)
    assert gap>0
    print('Cab to bed clearance along Y (m)',round(gap,4),flush=True)
bed_clearance()
print('Total',sum(len(o.data.loop_triangles) for o in scene.objects if o.type=='MESH'),flush=True)
if mode!='render':
    export()
    bpy.context.preferences.filepaths.save_version=0
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='TEXTURE'
            view=space.region_3d
            view.view_location=(0,-.33,1.46)
            view.view_rotation=V((-7.4,10.3,-3.45)).to_track_quat('-Z','Y')
            view.view_distance=11
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'truck.blend'))
if mode!='model':render(b,g,r)
