"""Rebuild with blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py
Optional arguments after -- are draft [samples], model, or render [samples].
Only the default mode also regenerates the complete texture from paint.py.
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
if mode=='all' or not Path('layout.json').exists() or not Path('signwork.jpg').exists():
    local=Path('C:/Users/USER/AppData/Local/Programs/Python/Python310/python.exe')
    subprocess.run([str(local) if local.exists() else 'python','paint.py'],check=True)
layout=json.load(open('layout.json'))
panels=json.load(open('decals.json'))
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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.42
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.26,.285),('body','Paint_Body',.26,.39),('art','Art',.18,.32),('steel','Steel',.69,.37),('dark','DarkMetal',.4,.54),('hub','Hub',.8,.24),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','e5edf3',.96,.118);mat('in','Interior','2b1d19',0,.68)
    mat('glass','Glass','1b3543',.43,.14)
    mat('head','Lamp_Head','ffeece',.31,.23,tex=True,em=.045);mat('brake','Lamp_Brake','de1811',.25,.25,em=.11)
    mat('reverse','Lamp_Reverse','e5eef9',.15,.24,em=.10);mat('blink','Lamp_Indicator','ff8906',.17,.29,em=.12)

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
            self.uv.extend(((a+2+u*(w-4))/2048,1-(b+h-2-v*(h-4))/2048))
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
    # centre, width vector to screen right, height vector
    p,u,v=V(p),V(u),V(v)
    n,m=[ceil(i.length/.25) if grid else 1 for i in [u,v]]
    for i in range(n):
        for j in range(m):
            uv=[((i+a)/n,(j+b)/m) for a,b in ((0,0),(1,0),(1,1),(0,1))]
            M.face([p+(a-.5)*u+(b-.5)*v for a,b in uv],k,[(1-a if flip else a,b) for a,b in uv])
def front(x,y,z,w,h,k,s=-1,grid=False,flip=False):patch((x,y,z),-s*w*X,h*Z,k,grid,flip)
def side(s,x,y,z,w,h,k,grid=False):patch((s*x,y,z),s*w*Y,h*Z,k,grid)
def decal(p,u,v,k,flip=False):
    # The gold borders and mesh edges share the same double-size atlas coordinates.
    # Keep each strip short enough for the game's panel deformation.
    p=V(p)
    _,_,w,h=layout[k]
    rows=panels[k]
    n=ceil(v.length/.25)
    def sample(row,i):
        x,top,bottom=row
        a=(x-4)/(2*w-8)
        b=1-(top+(bottom-top)*i/n-4)/(2*h-8)
        return p+(.5-a if flip else a-.5)*u+(b-.5)*v,(a,b)
    for left,right in zip(rows,rows[1:]):
        for i in range(n):
            corners=[sample(left,i+1),sample(right,i+1),sample(right,i),sample(left,i)]
            if flip:corners.reverse()
            pts,uv=zip(*corners)
            M.face(pts,k,uv)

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
            if coat is None:pass
            elif i==0:patch(c,2*s*l[1],2*l[2],coat,g)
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
            M.face([b[j],b[f],c[f],c[j]],k,[(j/n,0),((j+1)/n,0),((j+1)/n,1),(j/n,1)],smooth)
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
    lathe(p,a,[(-w,.287),(-w,.405),(.025-w,.48),(.05-w,.498),(w-.05,.498),(w-.016,.47),(w,.42),(w,.34),(w-.009,.284)],n,'rubber',True)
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
    # Each wheel has ten actual openings with a rolled lip and recessed brake drum.
    lathe(p,a,[(-w,.289),(w,.289),(w+.01,.303),(w+.021,.291),(w+.02,.263),(w-.042,.238)],20,'chrome')
    lathe(p,a,[(w-.042,.145),(w-.011,.131),(w+.036,.103),(w+.055,.088)],20,'hub')
    rod(p-a*w,p+a*(w-.09),.27,'dark',20)
    rod(p+a*(w+.052),p+a*(w+.06),.088,'chrome',20)
    lathe(p,a,[(sidewall-.002,.42),(sidewall,.432),(sidewall-.007,.438)],n,'rubber')
    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(10):
        q=u*cos(j*pi/5)+v*sin(j*pi/5)
        t=a.cross(q)
        c=p+q*.124+a*(w-.012)
        lathe(c,a,[(.002,.02),(.042,.02),(.049,.014)],6,'chrome',caps=True,smooth=False)
        o=p+a*(w-.042)
        rim=[o+r*(q*cos(l*pi/10)+t*sin(l*pi/10)) for r,l in [
            (.238,0),(.238,1),(.19,1),(.145,1),(.145,0),(.145,-1),(.19,-1),(.238,-1)]]
        c=o+q*.192
        for i in range(8):
            def ring(h,r):return c+(q*cos(h*pi/4)+t*sin(h*pi/4))*r
            M.face([rim[i-1],rim[i],ring(i,.039),ring(i-1,.039)],'hub')
            M.face([ring(i-1,.039),ring(i,.039),ring(i,.033)-a*.009,ring(i-1,.033)-a*.009],'chrome',smooth=True)
def wheels():
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-3.4,1.28,2.65]):
            p=V((s*(.92 if i else 1.02),y,.52))
            name='Wheel_'+['F','R1','R2'][i]+L
            if i==2:
                ob=ob.copy();ob.name=name;ob.location=p;scene.collection.objects.link(ob);parts.append(ob)
            else:
                Mesh(name,p)
                if not i:tire(p,s,False)
                else:
                    tire(p+s*.165*X,s,True)
                    a=s*X;c=p-.165*a
                    lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
                    for j in range(28):
                        R=rot(tau*j/28+asin(.046/.52),'X')
                        box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R,finish={(2,-1):None})
                    rod(c-.135*a,c+.135*a,.29,'dark',16)
                ob=M.finish()


pin=V((0,-.24,.56))
def body():
    Mesh('TipperBody',(0,3.35,1.15))
    box((0,1.398,1.295),(2.356,4.712,.11),'body',.009,True,finish={(2,1):'floor'})
    box((0,-.936,1.97),(2.36,.072,1.26),'body',.006,True,finish={(1,1):'floor'})
    box((0,-.937,2.617),(2.405,.093,.062),'hub',.009)
    box((0,-.977,1.98),(1.96,.01,.99),'body',.004)
    for y in [-.81,-.24,.419,1.2,2.04,2.84,3.35]:
        box((0,y,1.193),(1.132,.09,.095),'steel')
    for s in (-1,1):
        box((s*1.156,1.431,1.896),(.052,4.714,1.108),'body',.006,True,finish={(0,-s):'floor'})
        for z,h,k in [(1.334,.157,'body'),(2.403,.094,'hub')]:
            box((s*1.191,1.417,z),(.115,4.782,h),k,.012,True,finish={(0,-s):None})
        box((s*.455,1.376,1.186),(.146,4.612,.112),'dark',.009)
        box((s*1.204,1.411,1.267),(.082,4.753,.037),'steel',.006)
        for y in [-.878,1.405,3.688]:
            box((s*1.209,y,1.879),(.078,.137,.982),'body',.013,True)
            box((s*1.248,y,1.886),(.005,.055,.789),'body',g=True,finish={(0,-s):None})
            for z in (1.465,2.3):rod((s*1.245,y,z),(s*1.256,y,z),.021,'hub',6)
            box((s*1.213,y,1.421),(.082,.182,.068),'steel',.007)
        for i in range(8):
            y=-.517+i*.551
            box((s*1.25,y,1.342),(.004,.248,.037),'reverse' if i%2 else 'brake')
        for y in [-.872,1.405,3.692]:
            box((s*1.251,y,1.333),(.01,.091,.05),'blink' if y<3 else 'brake',.004)
        rod((s*.378,3.35,1.15),(s*.579,3.35,1.15),.081,'hub',12)
        box((s*1.153,-.951,2.482),(.096,.083,.238),'body',.011)
        rod((s*1.083,3.78,2.42),(s*1.245,3.78,2.42),.061,'steel',12)
        box((s*1.188,3.723,2.378),(.094,.126,.121),'steel',.009)
    bed=M.finish()
    Mesh('Tailgate',(0,3.78,2.42))
    box((0,3.733,1.898),(2.259,.066,1.104),'body',.007,True,finish={(1,-1):'floor'})
    for z in [1.426,2.365]:
        box((0,3.798,z),(2.249,.068,.132),'body' if z<2 else 'hub',.011,True)
    for s in [-1,1]:
        for x in (.418,1.055):
            box((s*x,3.8,1.896),(.114,.074,.848),'body',.011,True)
            for z in (1.55,2.24):rod((s*x,3.832,z),(s*x,3.844,z),.022,'steel',6)
        rod((s*.819,3.78,2.42),(s*1.112,3.78,2.42),.054,'dark',12)
        rod((s*.856,3.78,2.42),(s*1.006,3.78,2.42),.074,'steel',12)
        box((s*.929,3.813,2.304),(.107,.047,.19),'steel',.008)
        box((s*1.055,3.848,1.478),(.078,.048,.248),'steel',.006)
        rod((s*.966,3.865,1.391),(s*1.143,3.865,1.391),.038,'dark')
    for j in range(6):
        front((j-2.5)*.303,3.834,1.428,.29,.052,'brake' if j%2 else 'reverse',1)
    gate=M.finish(bed)
    Mesh('Ram',pin)
    lathe(pin,Z,[(0,.127),(.05,.147),(.379,.147),(.408,.152),(.446,.152),(.456,.116)],16,'body',caps=True)
    rod(pin+.454*Z,pin+.684*Z,.103,'chrome',16)
    for z in [.07,.39,.576]:
        rod(pin+z*Z,pin+(z+.037)*Z,.161 if z<.45 else .117,'steel',16)
    return bed,gate,M.finish()

def chassis():
    Mesh('Chassis')
    for s in (-1,1):
        box((s*.417,-.326,.98),(.157,7.722,.277),'dark',.009)
        for y in (-3.4,1.28,2.65):
            if s==1:
                ax=.886 if y<0 else .63
                rod((-ax,y,.52),(ax,y,.52),.062 if y<0 else .078,'dark',10)
                if y<0:rod((-.556,y,.52),(.556,y,.52),.085,'steel',10)
                else:rod((0,y-.149,.52),(0,y+.148,.52),.209,'dark',12)
            for j in range(3):box((s*.422,y,.69+j*.035),(.097,.82+j*.12,.032),'steel')
            for t in (-1,1):beam((s*.422,y+.397*t,.751),(s*.422,y+.5*t,.94),.087,.08,'dark')
        # Quarter guards with rolled bright edges
        for y,t in [(1.28,-1),(2.65,1)]:
            for i in range(7):
                a=.32+i*.187
                R=rot(-a*t,'X')
                c=V((s*.921,y,.7))+R@Z*.548
                box(c,(.65,.108,.024),'steel',R=R)
                box(c+s*.317*X,(.017,.11,.046),'chrome',R=R)
            yy=y+t*.554
            box((s*.922,yy,.493),(.615,.026,.666),'rubber',.008)
            box((s*.922,yy+t*.017,.216),(.592,.014,.061),'chrome',.004)
            box((s*.876,yy,.804),(.692,.058,.084),'steel')
            beam((s*.487,yy,.976),(s*.722,yy,.805),.059,.059,'dark')
            for x in (.674,.924,1.173):rod((s*x,yy+t*.03,.804),(s*x,yy+t*.039,.804),.015,'chrome',6)
        box((s*.466,3.35,1.065),(.21,.234,.192),'dark',.019)
        box((s*.425,3.528,.85),(.114,.138,.443),'steel',.01)
        # Saddle tanks, band clamps, running board and diamond plate tool chest
        c=V((s*.882,-.624,.747))
        lathe(c,Y,[(-.968,.263),(-.959,.291),(-.924,.326),(-.878,.337),(.878,.337),(.924,.326),(.959,.291),(.968,.263)],24,'chrome',caps=True)
        for y in (-1.377,-.99,-.234,.124):
            for h,r,k in [(.039,.346,'rubber'),(.026,.352,'hub')]:
                rod((s*.882,y-h,.747),(s*.882,y+h,.747),r,k,20,cap=False)
            box((s*.54,y,.748),(.133,.075,.52),'steel')
        rod((s*1.076,-.515,.957),(s*1.106,-.515,1.055),.073,'steel',12)
        rod((s*1.105,-.515,1.05),(s*1.115,-.515,1.073),.084,'chrome',12)
        box((s*1.091,-.624,.401),(.291,1.914,.085),'hub',.016,finish={(2,1):'tread'})
        for y in (-1.369,.116):
            box((s*.806,y,.387),(.591,.075,.07),'dark')
            box((s*.529,y,.628),(.067,.073,.504),'dark')
        for j in range(6):side(s,1.239,-1.425+j*.321,.401,.075,.035,'blink')
        box((s*.875,-2.16,.746),(.586,1.028,.696),'steel',.042,finish={(0,s):'tread'})
        for h in (.432,.732,1.039):
            box((s*1.121,-2.16,h),(.25,1.048,.072),'chrome',.012,finish={(2,1):'tread'})
        for y in (-2.608,-1.712):box((s*1.169,y,.737),(.035,.037,.523),'chrome')
        box((s*1.174,-2.16,.9),(.018,.17,.063),'rubber',.007)
        box((s*1.19,-2.16,.91),(.016,.122,.025),'hub')
        box((s*.537,-2.165,.854),(.152,.706,.349),'dark')
        box((s*.941,-2.775,.643),(.595,.036,.701),'rubber')
    for s in (-1,1):
        # Air reservoirs and retaining bands ahead of the rear bogie
        p=V((s*.618,.511,.755))
        rod(p,p+s*.546*X,.129,'steel',16)
        for x in (.084,.436):rod(p+s*x*X,p+s*(x+.039)*X,.134,'dark',14,cap=False)
        box((s*.554,.511,.918),(.177,.135,.247),'dark')
    for y in [-4.019,-2.114,.384,1.96,3.395]:box((0,y,.973),(.83,.111,.161),'dark')
    rod((.26,-2.347,.635),(.256,.076,.596),.064,'steel')
    rod((.256,.076,.596),(0,1.262,.52),.064,'steel')
    rod((0,1.28,.52),(0,2.65,.52),.081,'steel')
    rod((-.412,pin.y,pin.z),(.417,pin.y,pin.z),.085,'dark')
    for s in (-1,1):box((s*.363,pin.y,.732),(.083,.184,.483),'dark')
    box((0,3.554,.688),(2.368,.152,.299),'steel',.023)
    box((0,3.624,.691),(2.286,.057,.221),'rubber',.023)
    front(0,3.655,.693,.476,.191,'plate',1)
    for s in (-1,1):
        for j,k in enumerate(['reverse','brake','brake','blink']):
            c=V((s*(.448+j*.198),3.652,.693))
            rod(c,c+.032*Y,.093,'chrome',14)
            rod(c+.03*Y,c+.054*Y,.077,k,14,.066)
    M.finish()

def bumper():
    Mesh('Bumper',(0,-4.262,.553))
    box((0,-4.304,.537),(2.498,.272,.511),'chrome',.044,True)
    box((0,-4.44,.627),(.532,.034,.226),'steel',.012)
    front(0,-4.46,.626,.493,.198,'plate',-1,True)
    for i in range(-6,7):
        p=V((.182*i,-4.439,.383))
        rod(p,p-.016*Y,.055,'rubber',12)
        rod(p-.014*Y,p-.032*Y,.047,'chrome',12)
        rod(p-.03*Y,p-.048*Y,.036,'blink',12,.031)
    for s in (-1,1):
        for x in (.45,1.094):
            rod((s*x,-4.439,.688),(s*x,-4.458,.688),.021,'hub',6)
    M.finish()

def hood():
    # Broad rolled shoulders with a shallow central ridge, tapered at radiator.
    for s in (-1,1):
        rows=[]
        for j in range(8):
            t=j/7;y=-4.215+1.533*t;w=.615+.123*t;z=1.994+.043*t
            rows.append([(s*x,y,h) for x,h in [
                (0,z+.016),(.024,z+.002),(.229,z),(.446,z-.003),(w-.092,z-.008),
                (w-.037,z-.024),(w-.009,z-.059),(w,z-.094),(w,1.71),(w,1.525),(w,1.279),
                (.534,1.233),(.534,1.031),(.534,.808),(0,.808)]])
        for j in range(7):
            for i in range(len(rows[0])-1):
                k='cab' if i<11 else 'dark'
                idx=[(j,i),(j+1,i),(j+1,i+1),(j,i+1)]
                M.face([rows[q][r] for q,r in idx][::-s],k,[(q/7,1-r/14) for q,r in idx][::-s],1<i<10)
        for j,D in [(0,-1),(7,1)]:
            pts=rows[j][::s*D]
            M.face(pts,'cab',[(abs(x),z/2.1) for x,y,z in pts])
        # Under-hood apron closes the seam beside the headlamp shelf
        box((s*.589,-3.947,1.178),(.139,.481,.257),'cab',.015,True)
        # Pinstripes follow the taper
        decal((s*.6788,-3.448,1.636),s*Y*1.496+X*.12,Z*.332,'scroll',flip=s<0)
        for y in [-3.998,-3.104]:
            x=.62+.08*(y+4.215)
            box((s*x,y,1.443),(.038,.081,.164),'rubber',.009)
            box((s*(x+.02),y,1.462),(.025,.049,.117),'chrome',.006)
        # Wheel arch: radially swept crowned fender and rolled return lip
        path=[(-4.224,1.072,-.08,.997),(-4.082,1.085,-.025,.999),(-3.956,1.084,-.026,.999),(-3.856,1.09,-.152,.988)]
        for j in range(22):
            a=-.74+j*2.28/21
            path.append((-3.4+.564*sin(a),.7+.564*cos(a),sin(a),cos(a)))
        path.extend([(-2.82,.57,1,.12),(-2.775,.414,1,.21)])
        section=[(.532,-.002),(.54,.087),(.741,.114),(.937,.12),(1.113,.109),(1.18,.092),(1.219,.067),(1.235,.031),(1.235,.009),(1.218,-.004),(1.185,.012),(.94,.014),(.722,.01)]
        for i in range(len(path)-1):
            for j in range(len(section)):
                def pt(a,b):
                    y,z,dy,dz=path[a];x,h=section[b%len(section)]
                    return (x*s,y+h*dy,z+h*dz)
                ids=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)][::-s]
                M.face([pt(a,b) for a,b in ids],'cab' if j<10 else 'dark',[(a/(len(path)-1),b/len(section)) for a,b in ids],True)
        for a,d in [(0,-1),(len(path)-1,1)]:
            ids=list(range(len(section)))[::s*d]
            M.face([pt(a,b) for b in ids],'cab',[(section[b][0]/1.25,(section[b][1]+.01)*6) for b in ids])
        box((s*.898,-4.093,.946),(.665,.267,.393),'cab',.056,True)
        box((s*.91,-4.22,.986),(.604,.13,.291),'chrome',.044,True)
        box((s*.91,-4.286,.99),(.536,.023,.215),'rubber',.009)
        for x in (.783,1.037):
            box((s*x,-4.301,.991),(.244,.034,.172),'chrome',.016)
            front(s*x,-4.32,.992,.212,.139,'head')
        box((s*1.22,-4.115,.988),(.035,.151,.091),'blink',.013)
        # Air cans, intake bell, clips
        p=V((s*.929,-2.875,1.743))
        lathe(p,Z,[(-.396,.113),(-.372,.154),(-.328,.168),(.232,.168),(.289,.152),(.304,.149)],20,'chrome',caps=True)
        for h in (-.291,.106,.226):
            rod(p+h*Z,p+(h+.032)*Z,.176,'steel',20,cap=False)
        rod(p+.23*Z,p+.357*Z,.171,'grate',20,cap=False)
        lathe(p,Z,[(.351,.182),(.381,.177),(.401,.139),(.412,.066)],20,'chrome',caps=True)
        for h in (-.241,.121):
            rod(p+h*Z,p+h*Z-X*(s*.261),.059,'dark')
        for z in (1.408,1.631,1.855):
            box((s*1.098,-2.871,z),(.017,.056,.075),'steel',.004)
            rod((s*1.104,-2.871,z),(s*1.113,-2.871,z),.009,'chrome',6)
    # Deep set radiator with closely spaced bright fins
    box((0,-4.228,1.399),(1.212,.183,1.278),'chrome',.064,True)
    box((0,-4.318,1.394),(1.079,.032,1.123),'rubber',.015,True,finish={(1,-1):'mesh'})
    for i in range(-14,15):
        x=i*.035
        box((x,-4.339,1.394),(.009,.012,1.082),'hub' if i%2 else 'chrome',0,True,finish={(1,1):None,(2,-1):None,(2,1):None})
    # Polished beading defines the inset next to the grille
    for z in (.828,1.96):
        rod((-.53,-4.333,z),(.53,-4.333,z),.012,'chrome')
    for x in (-.55,.55):
        rod((x,-4.329,.842),(x,-4.329,1.943),.011,'chrome')
        for z in (.887,1.39,1.91):rod((x,-4.316,z),(x,-4.33,z),.011,'steel',6)
    rod((0,-4.021,2.012),(0,-2.718,2.049),.008,'chrome')


def stacks(s):
    p=V((s*1.12,-1.468,1.016))
    rod(p-.376*s*X,p,.087,'steel',12)
    lathe(p,Z,[(-.084,.069),(-.043,.087),(.135,.087),(1.366,.087),(1.419,.071)],16,'chrome')
    for j in range(5):
        h=.14+.229*j
        rod(p+h*Z,p+(h+.23)*Z,.106,'grate',20,cap=False)
    for h in [.128,.482,.925,1.284]:
        rod(p+h*Z,p+(h+.032)*Z,.114,'chrome',20,cap=False)
        rod(p+h*Z,p+h*Z-X*s*.154,.022,'steel')
    # angled double-wall cut with dark bore
    for j in range(20):
        def pt(i,k):
            t=tau*i/20;r=[.072,.072,.061,.061][k]
            return p+V((r*cos(t),r*sin(t),[1.37,2.495-.049*sin(t),2.495-.049*sin(t),2.275][k]))
        for k in range(3):
            M.face([pt(j,k),pt(j+1,k),pt(j+1,k+1),pt(j,k+1)],'chrome' if k<2 else 'rubber',smooth=k!=1)
    rod(p+Z*2.266,p+Z*2.277,.061,'rubber',16)

def cabin():
    Mesh('Cab')
    hood()
    box((0,-2.074,1.159),(2.058,1.273,.139),'cab',.024,True)
    box((0,-2.67,1.61),(2.051,.152,.826),'cab',.038,True)
    box((0,-2.097,2.782),(2.122,1.202,.152),'cab',.059,True)
    box((0,-2.088,2.752),(2.129,1.219,.036),'hub',.012)
    box((0,-2.617,2.689),(2.045,.132,.101),'cab',.019,True)
    # two-piece split glass, seating channels, exterior visor
    for z,y in [(2.021,-2.727),(2.65,-2.629)]:box((0,y,z),(1.959,.06,.048),'rubber',.007)
    beam((0,-2.725,2.022),(0,-2.627,2.656),.045,.061,'rubber')
    rod((0,-2.757,2.02),(0,-2.659,2.657),.01,'chrome')
    box((0,-2.842,2.689),(2.15,.448,.051),'chrome',.017,True,R=rot(.31,'X'))
    box((0,-3.048,2.592),(2.156,.044,.10),'chrome',.014,True,R=rot(-.29,'X'))
    for x in [-.871,-.26,0,.26,.871]:
        p=V((x,-2.515,2.865))
        box(p,(.101,.24,.041),'chrome',.015)
        lathe(p+Y*.019,-Y,[(-.077,.013),(.039,.041),(.114,.041),(.149,.031),(.162,.021)],10,'blink',caps=True)
    # Sleeper with raised cap and inset side lights
    box((0,-1.063,2.034),(2.095,.122,1.854),'cab',.039,True)
    box((0,-1.338,1.153),(2.064,.626,.131),'cab',.018,True)
    box((0,-1.309,2.99),(2.092,.62,.141),'cab',.057,True)
    box((0,-1.609,2.895),(2.073,.191,.196),'cab',.041,True,R=rot(-.459,'X'))
    # Sleeper rear panel with narrow standing seams, visible with the bed up
    for x in (-.943,-.548,.548,.943):
        box((x,-.998,2.031),(.038,.022,1.679),'cab',.006,True,finish={(1,-1):None})
    for z in (1.248,2.839):
        box((0,-.997,z),(1.961,.021,.041),'hub',.005,True,finish={(1,-1):None})
    for s in (-1,1):
        for i in range(5):
            box((s*.762,-.997,2.181+i*.086),(.311,.02,.043),'dark',.005)
    box((0,-1.143,1.946),(1.941,.044,1.404),'cloth',.018)
    box((0,-1.402,1.434),(1.874,.552,.189),'in',.054)
    for s in [-1,1]:
        stacks(s)
        rod((s*1.025,-2.652,2.642),(s*1.139,-2.652,2.642),.018,'chrome')
        rod((s*1.134,-2.652,2.625),(s*1.134,-2.652,2.738),.016,'dark')
        rod((s*1.134,-2.652,2.737),(s*1.139,-2.611,3.655),.005,'steel',5,.0025)
        beam((s*.974,-2.68,1.985),(s*.974,-2.63,2.74),.12,.149,'cab',.015)
        # The inner jamb follows the straight edge of the door below the raked pillar.
        box((s*.984,-2.593,2.341),(.086,.084,.759),'cab',.009,True)
        box((s*.951,-2.561,2.336),(.031,.041,.758),'rubber',.005)
        beam((s*.923,-2.725,2.004),(s*.923,-2.627,2.679),.048,.057,'rubber')
        box((s*.981,-2.633,1.601),(.107,.17,.784),'cab',.015,True)
        box((s*.989,-1.622,1.992),(.109,.13,1.562),'cab',.014,True)
        box((s*.993,-1.331,1.848),(.103,.609,1.477),'cab',.021,True)
        box((s*.996,-1.318,2.938),(.099,.554,.128),'cab',.019)
        for y in (-1.584,-1.088):box((s*.994,y,2.735),(.103,.123,.38),'cab',.015)
        for z in [2.586,2.876]:box((s*1.006,-1.327,z),(.078,.406,.044),'rubber',.01)
        for y in (-1.522,-1.147):box((s*1.006,y,2.731),(.078,.041,.322),'rubber',.011)
        decal((s*1.0495,-1.323,2.298),s*.553*Y,.116*Z,'waist')
        box((s*1.047,-1.29,1.725),(.023,.435,.84),'rubber',.01,True)
        box((s*1.058,-1.29,1.725),(.023,.412,.817),'cab',.009,True)
        box((s*1.078,-1.191,1.884),(.026,.065,.184),'chrome',.012)
        for z in [1.174,1.241]:
            box((s*1.04,-1.852,z),(.03,1.534,.024),'chrome',.006)
        # wipers & horns
        rod((s*.876,-2.804,2.005),(s*.572,-2.748,2.104),.013,'dark')
        rod((s*.212,-2.733,2.134),(s*.843,-2.754,2.074),.014,'rubber')
        rod((s*.877,-2.713,2.006),(s*.877,-2.804,2.006),.024,'dark')
        p=V((s*.619,-2.432,2.962))
        rod(p+.575*Y,p,.029,'chrome',12,.044)
        lathe(p,-Y,[(0,.044),(.095,.059),(.169,.096),(.19,.096),(.181,.084),(.082,.044)],16,'chrome',caps=True)
        rod(p-.083*Y,p-.095*Y,.05,'rubber',14)
        for h in (.022,.497):box(p+h*Y-Z*.056,(.046,.064,.109),'steel',.004)
    inside()
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        Mesh('Door_'+L,(s*1.025,-2.554,1.795))
        box((s*.994,-2.121,1.61),(.092,.871,.784),'cab',.019,True,finish={(0,-s):'in'})
        decal((s*1.042,-2.121,1.584),s*.802*Y,.614*Z,'door')
        box((s*.994,-2.121,2.688),(.09,.871,.084),'cab',.014,True)
        for y in [-2.519,-1.721]:
            box((s*.994,y,2.32),(.088,.075,.679),'cab',.013,True)
        for z in (2.011,2.633):
            box((s*.994,-2.121,z),(.07,.746,.042),'rubber',.006)
        for y in (-2.47,-1.774):
            box((s*.994,y,2.32),(.07,.038,.617),'rubber')
        rod((s*.995,-2.346,2.024),(s*.995,-2.346,2.614),.014,'chrome')
        box((s*1.048,-1.819,1.91),(.028,.179,.066),'rubber',.009)
        box((s*1.068,-1.819,1.919),(.031,.168,.033),'chrome',.009)
        for z in (1.343,1.88):rod((s*1.036,-2.553,z),(s*1.036,-2.553,z+.086),.019,'chrome')
        box((s*.937,-2.121,1.612),(.039,.821,.693),'in',.018,finish={(0,-s):'cloth'})
        box((s*.876,-2.05,1.674),(.105,.469,.077),'in',.014)
        box((s*.895,-2.272,1.82),(.06,.129,.041),'chrome',.008)
        M.finish()
        Mesh('Mirror_'+L,(s*1.026,-2.582,2.265))
        for z,h in [(1.942,2.029),(2.663,2.564)]:
            rod((s*1.009,-2.591,z),(s*1.401,-2.74,h),.015,'chrome')
            rod((s*1.175,-2.654,z*.58+h*.42),(s*1.394,-2.739,2.295),.009,'steel')
        rod((s*1.398,-2.74,2.015),(s*1.398,-2.74,2.597),.019,'chrome')
        box((s*1.421,-2.739,2.315),(.217,.103,.448),'chrome',.039)
        box((s*1.421,-2.691,2.315),(.19,.026,.407),'rubber',.012)
        front(s*1.421,-2.676,2.315,.169,.382,'chrome',1)


        M.finish()
        empty('Lamp_H'+L,(s*.91,-4.328,.992));empty('Lamp_T'+L,(s*.746,3.71,.693))
    empty('Exhaust',(1.12,-1.468,3.515))
    Mesh('Glass')
    for s in [-1,1]:
        patch((s*.462,-2.676,2.337),X*.919,Z*.628+Y*.097,'glass')
        side(s,1.002,-2.121,2.322,.704,.621,'glass')
        side(s,1.005,-1.335,2.728,.381,.302,'glass')
    M.finish()


eye=V((.52,-1.917,2.39))
hub=V((.52,-2.185,1.872))
angle=.854
def inside():
    # Ribbed black mats, contrast binding and defrost slots
    box((0,-2.087,1.235),(1.932,1.118,.021),'rubber')
    for s in (-1,1):
        for j in range(8):
            box((s*(.294+.063*j),-2.295,1.246),(.021,.453,.007),'dark')
        box((s*.502,-2.597,2.025),(.588,.067,.006),'rubber')
        for j in range(3):
            box((s*.502,-2.62+j*.022,2.029),(.56,.005,.005),'dark')
        rod((s*.932,-2.394,1.965),(s*.032,-2.394,1.965),.005,'wood',6)
    box((0,-2.549,1.74),(1.914,.259,.514),'in',.043)
    box((0,-2.415,1.79),(1.833,.052,.335),'wood',.018)
    box((0,-2.545,1.99),(1.895,.298,.068),'in',.024)
    for x in (-.52,.52):
        box((x,-1.908,1.506),(.548,.544,.169),'cloth',.059)
        box((x,-1.653,1.884),(.568,.168,.842),'cloth',.062,R=rot(-.126,'X'))
        box((x,-1.577,2.367),(.356,.174,.247),'in',.055)
        box((x,-1.913,1.336),(.45,.414,.225),'in',.014)
        box((x,-2.547,2.687),(.683,.064,.141),'in',.021,R=rot(.23,'X'))
    box((0,-2.098,2.708),(1.937,1.102,.045),'cloth')
    box((0,-1.379,2.908),(1.925,.522,.03),'cloth')
    for x in [.357,.524,.675]:
        beam((x,-2.589,1.571),(x,-2.37,1.322),.035,.032,'dark')
        box((x,-2.37,1.328),(.101,.033,.103),'rubber',.009,R=rot(-.349,'X'))
    box((0,-2.097,1.327),(.389,.866,.212),'in',.042)
    rod((.006,-2.211,1.397),(.015,-2.039,1.92),.019,'chrome')
    rod((.006,-2.211,1.397),(.009,-2.162,1.536),.103,'rubber',10,.043)
    lathe((.015,-2.039,1.92),Z,[(-.046,.023),(-.019,.048),(.025,.049),(.039,.036)],14,'wood',caps=True)
    rod((.015,-2.039,1.956),(.015,-2.039,1.963),.035,'chrome',14)
    for i in (-1,0,1):box((.015+i*.016,-2.039,1.964),(.003,.044,.003),'in')
    box((.015,-2.039,1.964),(.034,.003,.003),'in')
    for j,(x,z,r) in enumerate([(.632,1.843,.101),(.408,1.843,.101),(.807,1.884,.055),(.807,1.747,.055),(.236,1.884,.055),(.236,1.747,.055),(.091,1.884,.055),(.091,1.747,.055)]):
        p=V((x,-2.389,z))
        lathe(p,Y,[(0,r),(.016,r),(.024,r*.91),(.017,r*.85)],24,'chrome')
        pts=[(cos(tau*i/24),sin(tau*i/24)) for i in range(24)]
        M.face([p+Y*.017+r*.872*(-X*a+Z*b) for a,b in pts],'dial'+str(j),[(.5+a*.5,.5+b*.5) for a,b in pts])
    for x in (.228,.315,.402,.489,.576,.663,.75):
        box((x,-2.38,1.667),(.062,.026,.033),'rubber',.005)
        front(x,-2.365,1.667,.039,.011,'brake' if x==.315 else 'hub',1)
    for x,k in ((.069,'brake'),(.168,'blink')):
        rod((x,-2.423,1.575),(x,-2.35,1.575),.016,'chrome',10)
        rod((x,-2.35,1.575),(x,-2.314,1.575),.039,k,8,.034)
    for x in [-.77,-.553,-.314]:
        box((x,-2.382,1.872),(.183,.035,.102),'rubber',.011)
        for i in range(4):box((x,-2.359,1.841+.02*i),(.161,.011,.007),'steel')
    for i in range(8):
        x=-.403+i*.046
        box((x,-2.383,1.713),(.035,.059,.074),'rubber',.005)
        front(x,-2.35,1.73,.022,.009,'blink' if i in (0,4) else 'hub',1)
    for i in range(3):
        x=-.669+i*.097
        rod((x,-2.389,1.728),(x,-2.331,1.728),.039,'chrome',14)
        rod((x,-2.331,1.728),(x,-2.32,1.728),.033,'rubber',14)
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.46,hub,.052,'dark',16)
    for s in [-1,1]:
        c0=hub-axis*.095
        rod(c0,c0+V((s*.269,.036,-.014)),.012,'in')
        rod(c0+V((s*.207,.03,-.012)),c0+V((s*.278,.04,-.015)),.021,'rubber')
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.014*sin(i*tau/8),.23+.014*cos(i*tau/8)) for i in range(8)],40,'wood',True)
    for t in [.07,pi-.07,pi*.5]:
        for w in [-.014,.014]:
            rod(pt(0,0),pt(.229*cos(t)+w*sin(t),.229*sin(t)-w*cos(t)),.009,'chrome')
    rod(pt(0,0,-.054),pt(0,0,.028),.072,'chrome',20)
    rod(pt(0,0,.027),pt(0,0,.04),.059,'rubber',20)
    rod(pt(0,0,.04),pt(0,0,.044),.033,'chrome',18)
    rod(pt(0,0,.044),pt(0,0,.046),.028,'wood',18)
    for j in range(6):
        d=pt(.044*cos(j*pi/3),.044*sin(j*pi/3),.04)
        rod(d,d+R@Z*.003,.005,'chrome',6)
    M.finish()

def create():
    setup()
    wheels();b,g,r=body();chassis();bumper();cabin();steering()
    bpy.context.view_layer.update()
    print('Total',sum(len(o.data.loop_triangles) for o in parts),flush=True)
    return b,g,r

def export():
    path=str(root/'truck.glb')
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (3 if mode=='draft' else 10)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=55 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.61,.765,.955,1)
    bg.inputs[1].default_value=.65
    bpy.ops.object.light_add(type='AREA',location=(0,-2.05,2.595))
    fill=bpy.context.object;fill.data.shape='DISK';fill.data.size=1.31;fill.data.energy=24
    fill.data.color=(1,.891,.767)
    fill.rotation_euler=V((0,-.854,-1)).to_track_quat('-Z','Y').to_euler()
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    # Soft outdoor cyclorama, kept out of the saved asset and both exports.
    geom=bpy.data.meshes.new('Sweep')
    rings=[(13,-.002)]+[(13+7*sin(pi*i/32),6.998-7*cos(pi*i/32)) for i in range(1,17)]+[(20,46)]
    pts=[(r*cos(j*tau/64),r*sin(j*tau/64),h) for r,h in rings for j in range(64)]
    fs=[list(range(64))]+[(i*64+j,i*64+64+j,i*64+64+(j+1)%64,i*64+(j+1)%64) for i in range(len(rings)-1) for j in range(64)]
    geom.from_pydata(pts,[],fs)
    for f in geom.polygons:f.use_smooth=True
    floor=bpy.data.objects.new('Sweep',geom);scene.collection.objects.link(floor)
    floor.visible_shadow=False
    floor.visible_glossy=False
    # A cool sky with a darker horizon and warm ground beneath it for polished metal.
    nt=scene.world.node_tree
    geom=nt.nodes.new('ShaderNodeNewGeometry')
    sep=nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geom.outputs['Incoming'],sep.inputs[0])
    mpr=nt.nodes.new('ShaderNodeMapRange')
    mpr.inputs[1].default_value=-1
    nt.links.new(sep.outputs[2],mpr.inputs[0])
    sky=nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(mpr.outputs[0],sky.inputs[0])
    ramp=sky.color_ramp
    ramp.elements.remove(ramp.elements[1])
    for i,(z,rgb) in enumerate([(-1,(.28,.46,.77)),(-.31,(.54,.85,1.37)),(-.12,(2.8,3.1,3.55)),(-.064,(.09,.19,.28)),(-.03,(.036,.052,.071)),(.045,(.014,.021,.035)),(.138,(.42,.37,.26)),(.20,(.35,.32,.29)),(.35,(.109,.101,.091)),(1,(.49,.453,.411))]):
        e=ramp.elements.new((1+z)/2) if i else ramp.elements[0]
        e.color=(*rgb,1)
    # Reflections of bright banks of cloud separated by sections of open sky
    hr=nt.nodes.new('ShaderNodeMapRange')
    hr.inputs[1].default_value=-1
    nt.links.new(sep.outputs[0],hr.inputs[0])
    banks=nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(hr.outputs[0],banks.inputs[0])
    ramp=banks.color_ramp
    ramp.elements.remove(ramp.elements[1])
    for i,(x,k) in enumerate([(0,.22),(.08,1),(.135,.14),(.164,1.68),(.226,.19),(.287,.28),(.33,1.18),(.419,1.51),(.52,.52),(.613,.38),(.66,1.76),(.738,.25),(.76,.12),(.831,1.62),(.897,.14),(.947,1.21),(1,.51)]):
        e=ramp.elements.new(x) if i else ramp.elements[0]
        e.color=(k,k,k,1)
    mix=nt.nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
    nt.links.new(sky.outputs[0],mix.inputs[1])
    nt.links.new(banks.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=.99
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.13,.148,.177,1);floor.data.materials.append(m)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.5;sun.data.angle=.22;sun.data.color=(1,.899,.777)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.392,-12.33,2.298),(0,-1.026,1.618),55),
        ('rear34',(-7.4,10.7,4.797),(0,.392,1.383),45),
        ('side_left',(12,-.33,2.373),(0,-.33,1.714),42),
        ('front',(0,-12.38,2.334),(0,-3.432,1.675),42),
        ('rear',(0,11.67,2.43),(0,3.2,1.655),46),
        ('cab_inside',eye,(.315,-2.994,1.711),12.35),
        ('tipped',(10.948,8.321,5.034),(0,.47,2.679),33)]
    for name,p,t,lens in shots:
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.24,1.244))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.684
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=28 if name=='cab_inside' else 12
        scene.view_settings.exposure=.91 if name=='cab_inside' else -.28
        scene.render.filepath=str(root/'renders'/(name+'.png'))
        bpy.ops.render.render(write_still=True)


b,g,r=create()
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


