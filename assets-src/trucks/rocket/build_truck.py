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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.15
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.19,.32),('body','Paint_Body',.23,.48),('art','Art',.04,.54),('steel','Steel',.51,.49),('dark','DarkMetal',.4,.54),('hub','Hub',.29,.42),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','d8e3ea',.85,.22);mat('in','Interior','393437',0,.68)
    mat('glass','Glass','72acbf',.14,.26)
    mat('head','Lamp_Head','ffeece',.31,.23,tex=True,em=.045);mat('brake','Lamp_Brake','de1811',.25,.25,em=.24)
    mat('reverse','Lamp_Reverse','e5eef9',.15,.24,em=.22);mat('blink','Lamp_Indicator','ff8906',.17,.29,em=.26)
    mat('black','Tassel','14131a',0,.9);mat('orange','Garland','ff6804',0,.77)
    mats['tyre']=mats['mud']=mats['rubber']
    for i in range(6):layout['dial'+str(i)]=[1024+161/2+i*168.5-53,1175,106,106]
    layout['hub']=layout['0']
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
            if k in ('chrome','brake','blink','black','in','orange','glass','reverse','hub') or k.isdigit():u=v=.5
            pad=13 if k in ('cab','body','wood','floor','steel','dark','rubber','mud','tyre') else 2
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
                    patch(a+b*.5*(s*axes[j]+t*axes[h]),2*s*t*l[i],b*(s*axes[j]-t*axes[h]),k,False)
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
            v0,v1=0,1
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
def medal(c,u,v,rx,ry,k,n=24):
    ring=[(cos(tau*i/n),sin(tau*i/n)) for i in range(n)]
    M.face([V(c)+u*(a*rx)+v*(b*ry) for a,b in ring],k,[(.5+.49*a,.5+.49*b) for a,b in ring])
def bell(x,y,z,h):
    # strung brass beads and flared skirts
    p=V((x,y,z-h))
    rod(p,p+Z*h,.006,'steel',4,cap=False)
    for i in range(1,4):
        q=p+h*i*.24*Z
        rod(q-.014*Z,q+.014*Z,.012,'1' if i%2 else 'hub',4,.006,False)
    lathe(p,Z,[(-.086,.047),(-.071,.036),(-.022,.027),(0,.012)],7,'1',caps=True)
    rod(p-Z*.099,p-Z*.08,.012,'dark',5)
def bud(p,w,h,k):
    p=V(p)
    lathe(p,Z,[(0,w*.5),(h*.37,w),(h*.94,.004)],6,k,smooth=False)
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
    rod(p+a*(w+.048),p+a*(w+.06),.068,'1',12)
    medal(p+a*(w+.061),s*Y,Z,.064,.064,'sun',16)
    lathe(p,a,[(sidewall-.005,.32),(sidewall+.001,.327),(sidewall-.001,.335)],n,'rubber')
    lathe(p,a,[(sidewall-.002,.42),(sidewall,.432),(sidewall-.007,.438)],n,'rubber')
    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(8):
        q=u*cos(j*pi/4)+v*sin(j*pi/4)
        c=p+q*.124+a*(w-.018)
        rod(c,c+a*.029,.019,'chrome',6)
        c=p+q*.193+a*(w-.056)
        rod(c,c+a*.011,.032,'dark',8)
def wheels():
    # Handed offsets and rims baked in. The game overwrites each quaternion.
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.55,1.95]):
            p=V((s*(.92 if i else 1.02),y,.52))
            Mesh('Wheel_'+['F','R1'][i]+L,p)
            if not i:tire(p,s,False)
            else:
                tire(p+s*.165*X,s,True)
                a=s*X;c=p-.165*a
                lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
                for j in range(28):
                    R=rot(tau*j/28+asin(.046/.52),'X')
                    box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R)
                rod(c-.135*a,c+.135*a,.29,'dark',16)
            M.finish()


def body():
    Mesh('TipperBody',(0,3.35,1.15))
    box((0,1.35,1.29),(2.36,4.8,.12),'body',.006,True,finish={(2,1):'floor'})
    box((0,-1.04,2.1),(2.267,.08,1.5),'body',.004,True,finish={(1,1):'floor',(2,-1):None})
    for x in [-.88,-.32,.32,.88]:box((x,-1.093,2.09),(.092,.035,1.47),'body',.01,True)
    for y in [-.91,-.58,.05,.69,1.26,1.95,2.65,3.35,3.64]:
        box((0,y,1.194),(2.29 if y<1.1 or y>2.61 else 1.14,.091,.07),'dark')
    for s in [-1,1]:
        box((s*.44,1.27,1.167),(.143,4.60,.124),'dark',.009)
        rod((s*.32,3.35,1.15),(s*.591,3.35,1.15),.076,'steel',12)
        rod((s*.59,3.35,1.15),(s*.603,3.35,1.15),.041,'hub',8)
        side(-s,-1.13,1.35,2.1,4.70,1.5,'floor',True)
        for y,t in [(-1.08,-1),(3.70,1)]:front(s*1.178,y,2.1,.096,1.50,'body',t,True)
        for z,h in [(1.351,.173),(2.793,.114)]:
            box((s*1.192,1.31,z),(.124,4.78,h),'body',.008,True,finish={(0,-s):None})
            if z<2:side(s,1.255,1.31,z-.066,4.747,.021,'1',True)
            for i in range(6):
                side(s,1.256,1.31+(i-2.5)*.78,z,.69,.058,'lace' if z>2 else 'chip',True)
        for i,k in enumerate(('chukar','pearl','patti','valley','sher','vase')):
            y=-.64+.78*i
            side(s,1.185,y,2.083,.714,1.324,k,True)
            for z in [1.451,2.723]:
                box((s*1.197,y,z),(.036,.699,.032),'1',.006,True,finish={(0,-s):None})
        for i in range(7):
            y=-1.03+.78*i
            box((s*1.208,y,2.088),(.085,.098,1.307),'wood',.012,True,finish={(0,-s):None,(2,-1):None,(2,1):None})
            patch((s*1.252,y,2.08),Z*1.047,-s*Y*.051,'tape',True)
            for z in [1.506,2.659]:
                rod((s*1.25,y,z),(s*1.259,y,z),.026,'1',6)
        for j in range(30):
            y=-.952+j*.156
            p=V((s*1.191,y,2.848))
            bud(p,.055,.129,['4','0','1','2'][j%4])
            if j%2==0 and (y<1.29 or y>2.62):bell(s*1.21,y,1.269,.197+.067*(j%4==0))
        box((s*1.186,3.734,2.789),(.104,.119,.109),'body',.009)
        rod((s*1.111,3.78,2.82),(s*1.243,3.78,2.82),.05,'steel',10)
    bed=M.finish()
    Mesh('Tailgate',(0,3.78,2.82))
    box((0,3.73,2.1),(2.258,.06,1.50),'body',.004,True,finish={(1,-1):'floor'})
    front(0,3.762,2.102,1.95,1.041,'tail',1,True)
    for z in [1.454,2.742]:
        box((0,3.772,z),(2.26,.042,.163),'wood',.009,True)
        front(0,3.795,z,2.18,.119,'lace',1,True)
    for z in [1.569,2.636]:box((0,3.777,z),(1.974,.042,.035),'1',.006,True)
    for s in [-1,1]:
        box((s*1.046,3.777,2.091),(.108,.042,1.108),'wood',.007,True)
        patch((s*1.046,3.8,2.094),Z*.952,X*.079,'vine',True)
        rod((s*.754,3.78,2.82),(s*1.112,3.78,2.82),.034,'dark',10)
        for x in [.841]:rod((s*(x-.066),3.78,2.82),(s*(x+.066),3.78,2.82),.05,'steel',10)
        box((s*1.076,3.795,1.502),(.063,.035,.256),'steel',.005)
        rod((s*.982,3.82,1.413),(s*1.139,3.82,1.413),.031,'dark')
        for x in [.348,.688]:
            front(s*x,3.762,1.359,.284,.019,'1',1)
    gate=M.finish(bed)
    Mesh('Ram',(0,-.58,.57))
    for z,h,r,k in [(0,.28,.129,'hub'),(.28,.18,.105,'steel'),(.46,.16,.077,'chrome'),(.025,.022,.14,'dark'),(.259,.025,.137,'steel'),(.445,.022,.114,'dark')]:
        rod((0,-.58,.57+z),(0,-.58,.57+z+h),r,k,14)
    return bed,gate,M.finish()


def chassis():
    Mesh('Chassis')
    for y in [-3.38,-1.37,.75,1.95,2.94,3.35]:
        box((0,y,.95),(.83,.123,.18),'dark')
    for y,ax,r in [(-2.55,.883,.045),(1.95,.655,.075)]:
        rod((-ax,y,.52),(ax,y,.52),r,'dark',12)
    rod((-.55,-2.55,.52),(.55,-2.55,.52),.08,'steel',10)
    lathe((0,1.95,.52),Y,[(-.23,.103),(-.08,.21),(.094,.21),(.167,.143)],14,'dark',caps=True)
    lathe((.163,-2.364,.667),Y,[(-.23,.171),(.091,.168),(.225,.089)],10,'dark',caps=True)
    rod((.163,-2.36,.664),(.228,.188,.614),.056,'steel')
    rod((.228,.188,.614),(0,1.778,.52),.061,'steel')
    rod((-.46,-.58,.57),(.46,-.58,.57),.066,'dark',12)
    box((0,-2.737,.953),(.847,1.362,.634),'dark',.06)
    for s in [-1,1]:
        box((s*.44,-.038,.976),(.154,6.9,.252),'dark',.01)
        box((s*.46,-.132,.866),(.167,6.679,.046),'dark')
        box((s*.41,-.58,.726),(.094,.132,.447),'dark',.015)
        box((s*.437,3.35,1.069),(.224,.205,.176),'dark',.012)
        for y in [-2.55,1.95]:
            for j in range(4):
                box((s*.433,y,.635+j*.033),(.088,.66+j*.15,.031),'dark')
            for t in [-1,1]:
                beam((s*.433,y+t*.503,.71),(s*.434,y+t*.587,.899),.10,.089,'dark')
        # folded rear fenders, flexible rubber skirts, stays
        box((s*.918,1.95,1.235),(.647,.898,.02),'dark',.005)
        for t in [-1,1]:
            y=1.95+t*.439
            beam((s*.918,y,1.234),(s*.918,y+t*.209,.819),.644,.035,'dark',.005)
            rod((s*.46,y+t*.151,.936),(s*1.218,y+t*.151,.936),.023,'steel')
            beam((s*1.211,y+t*.4,1.235),(s*1.211,y+t*.19,.852),.035,.031,'steel')
        for y,h,z in [(2.608,.65,.512),(1.30,.286,.687),(-1.89,.659,.535)]:
            box((s*.931,y,z),(.602,.031,h),'mud',.007)
            box((s*.931,y+.019,z+h*.42),(.604,.018,.058),'dark')
        box((s*.864,3.24,.99),(.071,.101,.275),'dark')

        front(s*.931,2.626,.298,.55,.093,'chip',1)
        for z in [.517,.827,1.12]:
            box((s*1.008,-1.56,z),(.445,.545,.068),'dark',.013)
            side(s,1.232,-1.56,z,.509,.046,'chip')
            for x in [1.09,1.177]:box((s*x,-1.56,z+.037),(.038,.518,.01),'steel')
        box((s*.814,-1.56,.871),(.063,.565,.77),'steel',.009)
        for y in [-1.841,-1.277]:box((s*.983,y,.882),(.389,.049,.75),'cab',.009)
        # rolled bead on a continuous swept fender
        path=[(-3.481,.791),(-3.477,.952),(-3.432,1.106),(-3.339,1.218),(-3.224,1.256),(-3.09,1.25),(-2.96,1.235)]
        path+=[(-2.55+.688*sin(a),.677+.621*cos(a)) for a in [radians(i) for i in range(-32,94,8)]]
        path+=[(-1.862,.49)]
        layers=[(.53,.018),(.863,.045),(1.128,.033),(1.197,.014),(1.229,-.019),(1.233,-.064),(1.214,-.085),(1.195,-.076),(1.177,-.028),(.885,-.012),(.53,-.028)]
        rows=[]
        for i,(y,z) in enumerate(path):
            a,b=path[max(i-1,0)],path[min(i+1,len(path)-1)]
            n=V((0,a[1]-b[1],b[0]-a[0])).normalized()
            rows.append([V((s*x,y,z))+n*h for x,h in layers])
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            for j in range(len(a)):
                k=(j+1)%len(a)
                M.face([a[j],a[k],b[k],b[j]][::s],'cab' if j!=5 else '1',[(j/11,i/len(rows)),((j+1)/11,i/len(rows)),((j+1)/11,(i+1)/len(rows)),(j/11,(i+1)/len(rows))],True)
        for row,t in [(rows[0],-s),(rows[-1],s)]:
            M.face(row[::t],'cab',[(.5,.5)]*len(row))

        box((s*.844,-3.298,.923),(.606,.36,.367),'cab',.072,True)
        box((s*.699,-3.162,.903),(.265,.229,.341),'dark',.034)
        # formed returns at the headlight pods and wheel arch stays
        box((s*1.106,-3.301,.952),(.17,.302,.409),'cab',.068,True)
        for y in [1.406,2.494]:
            rod((s*.863,y,.956),(s*1.207,y,.956),.033,'dark',8)
        side(s,.848,-1.56,.675,.455,.203,'vine')
        side(s,.848,-1.56,.977,.455,.201,'vine')
    # strapped tank and filler
    lathe((.866,-.035,.76),Y,[(-1.106,.208),(-1.08,.261),(-1.033,.285),(1.033,.285),(1.08,.261),(1.106,.208)],22,'steel',caps=True)
    for y in [-.831,.684]:
        lathe((.866,y,.76),Y,[(-.035,.279),(-.032,.296),(.032,.296),(.035,.279)],20,'dark')
        box((.8,y,.476),(.59,.085,.051),'dark',.008)
        box((.56,y,.727),(.08,.085,.512),'steel')
        box((1.163,y,.765),(.032,.082,.099),'steel',.007)
        rod((1.174,y,.771),(1.193,y,.771),.024,'dark',6)
    rod((1.01,-.622,.95),(1.074,-.622,1.066),.059,'steel',12)
    rod((1.074,-.622,1.066),(1.091,-.622,1.09),.074,'dark',12)
    box((-.84,-.628,.807),(.58,.974,.548),'dark',.026)
    box((-.84,-.628,1.077),(.602,1,.054),'steel',.01)
    side(-1,1.132,-.627,.787,.744,.334,'door')
    for y in [-1.05,-.209]:box((-1.148,y,.801),(.031,.049,.55),'steel')
    for z in [.626,.967]:
        rod((-.835,-.082,z),(-.835,.953,z),.157,'dark',16)
        for y in [.065,.749]:rod((-.835,y,z),(-.835,y+.051,z),.168,'steel',16)
    rod((-.535,.262,.55),(-.535,3.19,.817),.052,'dark',10)
    rod((-.535,3.19,.817),(-.75,3.514,.74),.058,'steel',10)
    lip=V((-.75,3.72,.74))
    lathe(lip,Y,[(-.21,.059),(-.028,.059),(-.019,.067),(0,.067),(0,.052),(-.18,.052)],14,'steel')
    rod(lip-.19*Y,lip-.17*Y,.054,'black')
    empty('Exhaust',lip)
    for x in [-.942,.942]:
        box((x,3.359,1.021),(.245,.158,.115),'steel',.013)
        beam((x,3.36,1.02),(x,3.613,.589),.086,.079,'steel',.008)
    box((0,3.349,1.002),(2.29,.087,.127),'dark',.01)
    box((0,3.51,.902),(.203,.361,.159),'steel',.013)
    lathe((0,3.717,.91),Z,[(.021*sin(i*tau/6),.074+.021*cos(i*tau/6)) for i in range(6)],14,'steel',True)
    box((0,3.679,.617),(1.324,.141,.269),'dark',.023,True)
    front(0,3.752,.618,.63,.139,'plate',1)
    for s in [-1,1]:
        beam((s*.443,3.26,.995),(s*.443,3.68,.61),.115,.113,'dark',.009)
        # Drop the beam under the tailpipe, with a separate reversing lamp.
        box((s*.752,3.679,.566),(.209,.133,.177),'dark',.014)
        box((s*1.018,3.679,.617),(.356,.141,.269),'dark',.022,True)
        box((s*.995,3.754,.62),(.301,.037,.181),'rubber',.014)
        box((s*.754,3.749,.59),(.167,.039,.127),'rubber',.009)
        for j,k in enumerate(['reverse','brake','blink']):
            box((s*(.92+(j-1)*.148 if j else .754),3.785,.62 if j else .59),(.129,.037,.138 if j else .101),k,.012)
        front(s*.499,3.753,.618,.279,.102,'tape',1)
    M.finish()

def tassel(p,h):
    p=V(p)
    rod(p,p-Z*h*.3,.008,'black',5)
    rod(p-Z*h*.24,p-Z*h*.36,.03,'0',7)
    rod(p-Z*h*.36,p-Z*h,.029,'black',8,.072)
    for j in range(9):
        q=X*cos(tau*j/9)+Y*sin(tau*j/9)
        rod(p-Z*h*.34+q*.018,p-Z*h*(1+.1*sin(j*3))+q*.084,.011,'black',4,.006,False)
def lens(x,y,z,r):
    n=20
    pts=[(cos(j*tau/n),sin(j*tau/n)) for j in range(n)]
    M.face([(x+a*r,y,z+b*r) for a,b in pts],'head',[(.5+a*.5,.5+b*.5) for a,b in pts])

def bumper():
    Mesh('Bumper',(0,-3.617,.621))
    box((0,-3.591,.623),(2.48,.224,.302),'chrome',.044,True)
    for z in [.5,.746]:
        box((0,-3.703,z),(2.368,.034,.029),'steel',.006,True)
    box((0,-3.717,.623),(.712,.066,.19),'dark',.012,True)
    front(0,-3.752,.623,.681,.151,'plate',-1,True)
    for s in [-1,1]:
        box((s*.774,-3.707,.626),(.705,.034,.173),'1',.011,True)
        front(s*.774,-3.727,.626,.67,.147,'vine',-1,True)
        for i in range(5):
            x=s*(.504+i*.135)
            rod((x,-3.727,.626),(x,-3.741,.626),.019,'chrome',6)
        for i in range(6):
            x=s*(.435+i*.135)
            for z in [.574,.678]:
                u=V((x,-3.728,z))
                pts=[u-X*.019,u-Z*.016,u+X*.019,u+Z*.016]
                for j in range(4):M.face([pts[j-1],pts[j],u-Y*.014],'1')
        for x in [.389,1.165]:
            rod((s*x,-3.696,.624),(s*x,-3.73,.624),.029,'1',6)
        for j in range(7):bell(s*(.369+j*.13),-3.655,.475,.126+.042*sin(j*pi/6))
        box((s*.437,-3.447,.795),(.19,.215,.223),'dark',.012)
    M.finish()

eye=V((-.50,-1.60,2.36))
hub=V((-.50,-2.32,1.90))
angle=.83

def bonnet():
    rings=[]
    for y,w,h in [(-3.53,.477,1.603),(-3.518,.521,1.65),(-3.487,.57,1.686),(-3.429,.608,1.713),(-3.347,.628,1.728),(-3.148,.646,1.756),(-2.932,.674,1.781),(-2.71,.696,1.805)]:
        h+=.137-.08*(y+3.53)
        half=[(w,1.18),(w,h-.279)]+[(w-.225+.225*cos(a),h-.279+.251*sin(a)) for a in [i*pi/14 for i in range(1,8)]]+[(w*.368,h-.009)]
        rings.append([V((x,y,z)) for x,z in [(-x,z) for x,z in half]+[(0,h)]+half[::-1]])
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(20):
            M.face([a[j],a[j+1],b[j+1],b[j]],'cab',[(u/20,v/7) for u,v in [(j,i),(j+1,i),(j+1,i+1),(j,i+1)]],True)
    for i in range(1,19):
        a,b=rings[0][i:i+2]
        pts=[V((a.x,a.y,1.18)),V((b.x,b.y,1.18)),b,a]
        M.face(pts,'cab',[(p.x+.5,(p.z-1.18)*1.65) for p in pts])
    box((0,-3.102,.997),(1.086,.864,.546),'cab',.052,True)
    box((0,-3.388,1.103),(1.194,.281,.58),'cab',.077,True)
    rod((0,-3.417,1.842),(0,-2.713,1.885),.012,'chrome')
    rod((0,-3.391,1.825),(0,-3.391,1.864),.057,'steel',16)
    rod((0,-3.391,1.861),(0,-3.391,1.875),.048,'chrome',16)
    medal((0,-3.391,1.876),X,Y,.044,.044,'sun',16)
    # Radiator surround with paired sawtooth trim
    box((0,-3.54,1.281),(.927,.111,.879),'1',.046,True)
    box((0,-3.587,1.28),(.853,.058,.793),'rubber',.025,True)
    for j in range(-7,8):
        x=j*.052
        box((x,-3.621,1.28),(.024,.024,.745),'chrome' if j%2 else 'steel',.005,True,finish={(1,1):None})
    for t in [-1,1]:
        for j in range(8):
            x=(j-4)*.099;z=1.28+t*.309
            rod((x,-3.641,z),(x+.0495,-3.641,z-t*.046),.009,'1',5,cap=False)
            rod((x+.0495,-3.641,z-t*.046),(x+.099,-3.641,z),.009,'1',5,cap=False)
    for s in [-1,1]:
        box((s*.567,-2.919,1.205),(.069,.451,.216),'dark',.009)
        for i in range(6):
            box((s*(.631+i*.0084),-3.289+.077*i,1.443+i*.009),(.031,.034,.185),'1',.008,R=rot(-.246,'X'),finish={(0,-s):None})
        for x,y in [(.614,-3.369),(.683,-2.81)]:
            box((s*x,y,1.411),(.038,.046,.175),'steel',.007)
            box((s*(x+.023),y,1.459),(.019,.059,.05),'dark',.006)
        rod((s*.625,-3.363,1.571),(s*.689,-2.755,1.631),.009,'chrome',6)
        p=V((s*.93,-3.462,1.12))
        lathe(p,-Y,[(-.288,.109),(-.21,.177),(-.116,.21),(-.049,.206),(.013,.184)],24,'cab',caps=True)
        lathe(p,-Y,[(.009,.184),(.03,.183),(.054,.168),(.054,.151)],24,'chrome')
        rod(p-Y*.05,p-Y*.061,.152,'dark',20)
        lens(p.x,p.y-.063,p.z,.144)
        rod((p.x,-3.471,.88),(p.x,-3.527,.88),.065,'chrome',14)
        rod((p.x,-3.508,.88),(p.x,-3.545,.88),.05,'blink',14)

def crown():
    # Wall built up in scalloped slices, with layered carved mouldings
    ridge=[(0,4.447),(.109,4.405),(.205,4.329),(.284,4.219),(.373,4.166),(.463,4.169),(.551,4.262),(.675,4.307),(.765,4.269),(.847,4.174),(.931,4.032),(1.017,3.984),(1.104,4.002),(1.202,4.101),(1.25,4.075)]
    ridge=[(-x,z) for x,z in ridge[:0:-1]]+ridge
    for i,((x,z),(u,h)) in enumerate(zip(ridge,ridge[1:])):
        for j in range(6):
            for y,s,k in [(-2.726,1,'6'),(-2.608,-1,'wood')]:
                pts=[(l,y,2.912+(q-2.912)*a/6) for l,q,a in [(x,z,j),(u,h,j),(u,h,j+1),(x,z,j+1)]]
                M.face(pts[::s],k,[((l+1.26)/2.52,(q-2.91)/1.55) for l,y,q in pts[::s]])
        M.face([(x,-2.726,z),(u,-2.726,h),(u,-2.608,h),(x,-2.608,z)],'wood')
        for y,d,r,k in [(-2.729,0,.043,'1'),(-2.747,.095,.037,'hub'),(-2.767,.152,.015,'2')]:
            rod((x,y,z-d),(u,y,h-d),r,k,7)
        medal(((x+u)/2,-2.786,(z+h)/2-.093),X,Z,.031,.03,'chrome',8)
    # Reverse of the prow, seen above an empty bed
    for x,r,z in [(-.861,.193,3.622),(0,.456,3.668),(.861,.193,3.622)]:
        lathe((x,-2.612,z),Y,[(0,r),(.021,r),(.024,r-.017)],28,'1')
        medal((x,-2.59,z),-X,Z,r-.014,r-.014,'sun',28)
    for j in [1,4,7,10,14,18,21,24,27]:
        x,z=ridge[j]
        bud((x,-2.661,z-.016),.065,.194 if not x else .145,'1' if j%2==0 else '0')
    for s in [-1,1]:
        side(s,1.25,-2.667,3.493,.118,1.164,'wood',True)
        rod((s*1.207,-2.685,3.98),(s*1.207,-2.685,4.411),.009,'chrome',6)
        for z,k in [(4.399,'0'),(4.26,'1')]:
            pts=[(s*1.207,-2.685,z),(s*.997,-2.735,z-.079),(s*1.207,-2.685,z-.121)]
            M.face(pts,k);M.face(pts[::-1],k)
        # diminishing carved cheeks and braces
        path=[(-2.628,3.931),(-2.403,3.747),(-2.224,3.559),(-1.918,3.381),(-1.677,3.316),(-1.448,3.295),(-1.203,3.196)]
        for i,((a,z),(b,h)) in enumerate(zip(path,path[1:])):
            for x,t in [(1.209,s),(1.12,-s)]:
                pts=[(s*x,a,2.931),(s*x,b,2.931),(s*x,b,h),(s*x,a,z)]
                M.face(pts[::t],'wood',[((y+2.65)/1.5,q-2.93) for _,y,q in pts[::t]])
            M.face([(s*1.21,a,z),(s*1.21,b,h),(s*1.12,b,h),(s*1.12,a,z)][::s],'wood')
            rod((s*1.206,a,z),(s*1.206,b,h),.025,'1',7)
        front(s*1.165,-1.203,3.064,.09,.265,'wood',1)
        side(s,1.21,-1.917,3.024,1.379,.136,'vine',True)
        for y,z,r in [(-2.357,3.388,.229),(-1.992,3.274,.138),(-1.707,3.196,.089),(-1.452,3.189,.076)]:
            rod((s*1.204,y,z),(s*1.232,y,z),r,'1',16)
            medal((s*1.234,y,z),s*Y,Z,r*.94,r*.94,'sun')
        beam((s*.592,-2.602,4.035),(s*.861,-1.287,2.94),.074,.071,'wood',.008)
        rod((s*1.211,-2.738,2.944),(s*1.211,-2.738,4.07),.037,'1',8)
        for z in [3.239,4.023]:
            front(s*.77,-2.729,z,.818,.122,'vine',-1,True)
    box((0,-2.719,3.041),(2.446,.151,.305),'wood',.019,True)
    front(0,-2.798,3.043,2.415,.274,'sign',-1,True)
    for x,z,w,h,k in [(0,3.698,.498,.542,'lake'),(-.843,3.621,.322,.328,'sun'),(.843,3.621,.322,.328,'sun')]:
        # raised egg-shaped frames and mirrored studs
        for j in range(40):
            a=j*tau/40;b=a+tau/40
            def p(t,q,y):return (x+w*q*cos(t),y,z+h*q*sin(t))
            for (q,y,c),(r,v,_) in zip([(1.059,-2.727,'wood'),(1.051,-2.784,'1'),(1,-2.812,'hub')],[(1.051,-2.784,0),(1,-2.812,0),(.979,-2.801,0)]):
                M.face([p(a,q,y),p(b,q,y),p(b,r,v),p(a,r,v)],c,smooth=True)
            if j%2==0:medal(p(a,1.022,-2.807),X,Z,.013,.013,'chrome',6)
        medal((x,-2.803,z),X,Z,w*.984,h*.984,k,40)
    box((0,-1.925,2.964),(2.46,1.473,.082),'wood',.016,True)
    box((0,-2.732,2.882),(2.507,.2,.079),'wood',.012,True)
    front(0,-2.834,2.881,2.47,.056,'chip',-1,True)


def cabin():
    Mesh('Cab')
    bonnet()
    box((0,-1.958,1.295),(2.357,1.568,.11),'cab',.017,True)
    box((0,-1.225,2.083),(2.372,.096,1.51),'cab',.015,True,finish={(1,-1):'cloth'})
    box((0,-2.687,1.615),(2.358,.146,.574),'cab',.029,True)
    box((0,-2.706,1.886),(2.39,.157,.086),'wood',.016,True)
    front(0,-2.787,1.888,2.336,.066,'lace',-1,True)
    box((0,-2.692,2.766),(2.402,.129,.184),'cab',.022,True)
    box((0,-1.966,2.874),(2.428,1.606,.134),'cab',.044,True)
    for x in [-1.014,-.512,0,.512,1.014]:
        box((x,-1.165,2.053),(.076,.04,1.379),'cab',.012,True,finish={(1,-1):None})
    for z in [1.392,2.743]:
        box((0,-1.154,z),(2.269,.041,.057),'steel',.009,True)
    box((0,-1.145,2.512),(1.94,.025,.169),'wood',.009,True,finish={(1,-1):None})
    front(0,-1.131,2.512,1.891,.14,'lace',1,True)
    for x in [-1.074,0,1.074]:
        box((x,-2.719,2.291),(.057,.062,.759),'rubber',.009,True)
        box((x,-2.753,2.293),(.023,.015,.737),'chrome',.005)
    for z in [1.944,2.666]:box((0,-2.716,z),(2.193,.071,.046),'rubber',.008,True)
    crown()
    for s in [-1,1]:
        box((s*1.139,-2.675,2.318),(.12,.154,.937),'cab',.022,True)
        box((s*1.138,-1.348,2.093),(.117,.332,1.469),'cab',.018,True)
        box((s*1.172,-1.902,1.308),(.085,1.393,.116),'cab',.015,True)
        box((s*1.205,-1.295,2.144),(.045,.161,1.42),'wood',.011,True)
        patch((s*1.229,-1.295,2.124),Z*1.304,-s*Y*.126,'lace',True)
        for z in [1.447,1.85,2.749]:
            rod((s*1.225,-1.287,z),(s*1.248,-1.287,z),.026,'1',6)
        front(s*.915,-2.763,1.602,.437,.463,'door',-1,True)
        for z in [1.438,1.785]:
            box((s*1.084,-2.783,z),(.059,.061,.054),'1',.007)
        rod((s*1.084,-2.804,1.438),(s*1.084,-2.804,1.785),.011,'chrome')
        rod((s*.861,-2.762,1.948),(s*.861,-2.806,1.948),.022,'dark')
        rod((s*.861,-2.791,1.948),(s*.462,-2.789,2.039),.012,'dark')
        rod((s*.131,-2.779,2.084),(s*.79,-2.779,1.998),.014,'rubber')
    inside()
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        Mesh('Door_'+L,(s*1.197,-2.604,1.832))
        box((s*1.154,-2.056,1.635),(.103,1.08,.561),'wood',.015,True,finish={(0,-s):'cloth'})
        side(s,1.207,-2.058,1.628,.648,.462,'door',True)
        for y in [-2.453,-1.663]:
            patch((s*1.207,y,1.628),Z*.458,-s*Y*.128,'chip',True)
            box((s*1.211,y,1.635),(.022,.037,.069),'1',.005)
        box((s*1.153,-2.056,2.733),(.105,1.08,.151),'wood',.012,True)
        side(s,1.207,-2.056,2.731,1.044,.111,'vine',True)
        for y in [-2.546,-1.566]:
            box((s*1.156,y,2.287),(.105,.101,.75),'wood',.012,True)
            box((s*1.214,y,2.287),(.023,.038,.74),'hub',.006,True)
        for z in [1.937,2.646]:box((s*1.155,-2.056,z),(.086,.89,.048),'rubber',.008,True)
        for y in [-2.482,-1.63]:box((s*1.154,y,2.293),(.084,.039,.692),'rubber',.007,True)
        for z in [1.385,1.878,1.925,2.663]:
            box((s*1.21,-2.056,z),(.023,1.058,.028),'1' if z!=1.925 else 'chrome',.005,True)
        for y in [-2.546,-1.566]:
            for z in [1.436,1.61,1.796,2.011,2.578]:
                rod((s*1.205,y,z),(s*1.231,y,z),.017,'1',6)
        box((s*1.225,-1.721,1.815),(.057,.183,.039),'chrome',.008)
        for z in [1.467,1.786]:box((s*1.226,-2.599,z),(.047,.077,.092),'steel',.007)
        box((s*1.057,-1.968,1.647),(.097,.441,.071),'wood',.017)
        M.finish()
        Mesh('Mirror_'+L,(s*1.191,-2.664,2.22))
        for z in (2.001,2.553):
            rod((s*1.171,-2.664,z),(s*1.49,-2.715,z),.015,'steel')
        rod((s*1.49,-2.715,1.981),(s*1.49,-2.715,2.564),.018,'dark')
        box((s*1.49,-2.715,2.276),(.244,.111,.443),'cab',.032)
        front(s*1.49,-2.657,2.276,.202,.398,'chrome',1)
        medal((s*1.49,-2.773,2.274),X,Z,.09,.11,'sun')
        tassel((s*1.49,-2.715,1.994),.327)
        M.finish()
        empty('Lamp_H'+L,(s*.93,-3.55,1.12));empty('Lamp_T'+L,(s*.92,3.81,.62))
    Mesh('Glass')
    for s in [-1,1]:
        front(s*.537,-2.72,2.295,1.073,.725,'glass')
        side(s,1.156,-2.056,2.291,.866,.719,'glass')
    M.finish()
def inside():
    box((0,-2.583,1.679),(2.195,.095,.334),'wood',.019)
    box((0,-2.566,1.842),(2.193,.205,.074),'in',.024)
    box((0,-1.961,2.807),(2.22,1.374,.037),'cloth')
    box((0,-1.959,1.356),(2.21,1.367,.019),'rubber')
    box((0,-2.604,2.712),(2.217,.072,.15),'cloth',.011)
    front(0,-2.561,2.718,2.184,.111,'lace',1)
    for i in range(18):
        x=(i-8.5)*.121
        medal((x,-2.557,2.718),-X,Z,.018,.026,'chrome',8)
    for x in [-1.032,0,1.032]:
        rod((x,-2.586,2.61),(x,-2.586,2.658),.015,'1',6)
    for i in range(39):
        x=(i-19)*.055
        z=2.636-.139*abs(sin(i*pi/19))
        lathe((x,-2.586,z),Z,[(-.04,.012),(-.004,.045),(.022,.037),(.042,.008)],6,['orange','1','0','orange','3'][i%5],smooth=False)
    for x in [-1.032,0,1.032]:tassel((x,-2.583,2.637),.225)
    for x in [-.50,.50]:
        box((x,-1.668,1.442),(.464,.427,.156),'dark',.021)
        box((x,-1.656,1.566),(.63,.547,.136),'cloth',.057)
        box((x,-1.399,1.959),(.622,.144,.723),'cloth',.051,R=rot(-.093,'X'))
        box((x,-1.364,2.393),(.377,.14,.219),'cloth',.053)
    for x in (-.68,-.506,-.338):
        beam((x,-2.409,1.586),(x,-2.317,1.431),.03,.024,'dark')
        box((x,-2.311,1.45),(.09,.035,.092),'rubber',.007,R=rot(-.44,'X'))
    box((0,-1.846,1.437),(.344,1.114,.181),'in',.031)
    rod((0,-2.079,1.522),(.021,-1.901,1.856),.016,'steel')
    rod((0,-2.079,1.526),(.007,-2.032,1.623),.073,'rubber',8,.029)
    lathe((.021,-1.901,1.856),Z,[(-.04,.025),(-.02,.043),(.02,.043),(.04,.024)],12,'wood',caps=True)
    box((-.5,-2.565,1.93),(.935,.152,.214),'rubber',.023)
    box((-.5,-2.488,1.93),(.911,.018,.176),'wood',.008)
    for z in [1.852,2.01]:front(-.5,-2.477,z,.89,.007,'1',1)

    # Separate chrome bezels, speedometer and tachometer on the driver's centreline
    for i,(dx,r) in enumerate([(.071,.06),(.396,.043),(.294,.043),(-.294,.043),(-.396,.043),(-.071,.06)]):
        x=-.5+dx;c=V((x,-2.478,1.946))
        lathe(c,Y,[(0,r+.006),(.011,r+.004),(.013,r),(.009,r-.002)],18,'steel')
        pts=[(cos(j*tau/18),sin(j*tau/18)) for j in range(18)]
        M.face([c+.011*Y-a*r*X+b*r*Z for a,b in pts],'dial'+str(i),[(.5+.5*a,.5+.5*b) for a,b in pts])
    for dx in [-.194,.194]:
        for z in [1.889,1.985]:rod((-.5+dx,-2.477,z),(-.5+dx,-2.464,z),.006,'chrome',6)
    # Fascia edging and cabinet catch
    box((.47,-2.499,1.849),(1.121,.034,.019),'steel',.006)
    box((.532,-2.518,1.689),(.563,.041,.234),'cloth',.016)
    box((.535,-2.488,1.749),(.111,.027,.032),'steel',.007)
    front(.539,-2.495,1.619,.483,.052,'lace',1)
    for x in [-1.009,.026,.955]:
        box((x,-2.484,1.778),(.153,.05,.098),'rubber',.012)
        for j in range(4):box((x,-2.456,1.75+.019*j),(.118,.014,.007),'steel')
    for i in range(6):
        x=-.094+i*.05
        box((x,-2.491,1.661),(.04,.049,.067),'dark',.005)
        front(x,-2.465,1.678,.023,.009,str(i%3),1)
    for x in [-.064,.034,.131]:
        rod((x,-2.506,1.569),(x,-2.459,1.569),.038,'steel',12)
        rod((x,-2.459,1.569),(x,-2.430,1.569),.031,'rubber',12)
    for x in [-.064,.034,.131]:
        box((x,-2.428,1.578),(.003,.005,.021),'3')
    for x in [.268,.795]:
        for z in [1.599,1.776]:rod((x,-2.499,z),(x,-2.489,z),.01,'1',6)
    front(.528,-2.461,1.839,.614,.056,'vine',1)
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.442,hub,.052,'dark',14)
    c0=hub-axis*.09
    for s in [-1,1]:
        rod(c0,c0+V((.283*s,.032,.027)),.012,'hub')
        rod(c0+V((.237*s,.027,.023)),c0+V((.314*s,.039,.031)),.021,'rubber')
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.022*sin(i*tau/8),.206+.022*cos(i*tau/8)) for i in range(8)],36,'wood',True)
    for t in [.19,pi-.19,pi*.5]:
        beam(pt(0,0),pt(.206*cos(t),.206*sin(t)),.044,.032,'dark',.006)
    rod(pt(0,0,-.054),pt(0,0,.028),.069,'rubber',16)
    rod(pt(0,0,.026),pt(0,0,.035),.058,'steel',16)
    rod(pt(0,0,.035),pt(0,0,.042),.052,'in',20)
    medal(pt(0,0,.043),R@X,R@Y,.039,.039,'sun',20)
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
    scene.cycles.samples=int(args[1]) if len(args)>1 else (1 if mode=='draft' else 6)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=65 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.61,.765,.955,1)
    bg.inputs[1].default_value=.82
    bpy.ops.object.light_add(type='AREA',location=(0,-1.556,2.741))
    fill=bpy.context.object;fill.data.shape='DISK';fill.data.size=1.31;fill.data.energy=24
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
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.13,.185,.235,1);m.use_nodes=True
    m.node_tree.nodes['Principled BSDF'].inputs[0].default_value=m.diffuse_color
    floor.data.materials.append(m)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=2.7;sun.data.angle=.22;sun.data.color=(1,.899,.777)
    bpy.ops.object.light_add(type='AREA',location=(-3,2,6))
    rim=bpy.context.object;rim.data.shape='RECTANGLE';rim.data.size=4.6;rim.data.size_y=1.25
    rim.data.color=(.78,.883,1)
    bpy.ops.object.light_add(type='AREA')
    key=bpy.context.object;key.data.shape='DISK';key.data.size=5.25
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.6,-11.24,3.94),(0,-.74,2.019),44),
        ('rear34',(-7.4,10.7,5.36),(0,.466,1.918),40),
        ('side_left',(15,0,2.4),(0,0,2.26),51),
        ('front',(0,-12.75,2.41),(0,-3.02,2.26),39),
        ('rear',(0,12.67,2.45),(0,3.2,1.938),43),
        ('cab_inside',eye,(-.244,-2.96,2.014),14.3),
        ('cab_game',(-.5,-2.85,2.35),(-.5,-3.85,2.35-tan(radians(14))),18/(tan(radians(32))*16/9)),
        ('tipped',(9.448,9.821,5.934),(0,1.29,2.37),34)]
    for name,p,t,lens in shots:
        if args[2:] and name not in args[2:]:continue
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.58,1.19))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.62
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        key.location=(p[0]*.47+2.8,p[1]*.49-1.5,5.14)
        key.rotation_euler=(V((0,-.77,1.45))-key.location).to_track_quat('-Z','Y').to_euler()
        key.data.energy=0 if name.startswith('cab') else 219
        rim.location=(4.25 if p[0]<0 else -4.25,4.51 if p[1]<0 else -4.51,6.48)
        rim.rotation_euler=(V((0,0,1.75))-rim.location).to_track_quat('-Z','Y').to_euler()
        rim.data.energy=0 if name.startswith('cab') else 940
        fill.data.energy=35 if name=='cab_inside' else 4
        scene.view_settings.exposure=.88 if name=='cab_inside' else .035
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
            view.view_location=(0,-.33,2.06)
            view.view_rotation=V((-7.4,10.3,-3.45)).to_track_quat('-Z','Y')
            view.view_distance=11
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'truck.blend'))
if mode!='model':render(b,g,r)
