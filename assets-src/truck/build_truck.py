"""Blender -b -t 10 --factory-startup --python-exit-code 1 -P build_truck.py
Options following -- : draft [samples] | model | render [samples] | paint | traffic [samples] | low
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
if not Path('layout.json').exists() or mode=='paint':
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
    img=bpy.data.images.load(str(root/('traffic.jpg' if low else 'signwork.jpg')))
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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.22
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.14,.39),('body','Paint_Body',.23,.48),('art','Art',.04,.54),('steel','Steel',.51,.49),('dark','DarkMetal',.4,.54),('hub','Hub',.29,.42),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','d8e3ea',.85,.22);mat('in','Interior','393437',0,.68)
    mat('glass','Glass','488d9c',.33,.12)
    mat('head','Lamp_Head','ffeece',.31,.23,tex=True,em=.045);mat('brake','Lamp_Brake','de1811',.25,.25,em=.24)
    mat('reverse','Lamp_Reverse','e5eef9',.15,.24,em=.22);mat('blink','Lamp_Indicator','ff8906',.17,.29,em=.26)
    mat('black','Tassel','14131a',0,.9);mat('orange','Garland','ff6804',0,.77)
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
    n,m=[ceil(i.length/.265) if grid and not low else 1 for i in [u,v]]
    for i in range(n):
        for j in range(m):
            uv=[((i+a)/n,(j+b)/m) for a,b in ((0,0),(1,0),(1,1),(0,1))]
            M.face([p+(a-.5)*u+(b-.5)*v for a,b in uv],k,[(1-a if flip else a,b) for a,b in uv])
def front(x,y,z,w,h,k,s=-1,grid=False,flip=False):patch((x,y,z),-s*w*X,h*Z,k,grid,flip)
def side(s,x,y,z,w,h,k,grid=False):patch((s*x,y,z),s*w*Y,h*Z,k,grid)
def box(p,d,k,b=0,g=False,R=None,finish=None):
    start=len(M.f)
    p=V(p);d=V(d);R=R or Matrix.Identity(3)
    b=0 if low else min(b,min(d)*.45)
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
def tire(p,s,rear,spare=False):
    a=X*s if not spare else Z
    u=Y if not spare else X;v=a.cross(u);p=V(p)
    w=.135 if rear else .145
    if low:
        lathe(p,a,[(-w,.485),(.052-w,.52),(w-.052,.52),(w,.454)],16,'rubber',caps=True)
        c=p+w*a
        rod(c,c+.009*a,.307,'steel',16)
        pts=[(cos(j*pi/8),sin(j*pi/8)) for j in range(16)]
        M.face([c+.011*a+.307*(x*u+y*v) for x,y in pts],'dish',[(.5+x*.5,.5+y*.5) for x,y in pts])
        rod(c+.012*a,c+.028*a,.092,'hub',10)
        rod(c+.028*a,c+.03*a,.057,'steel',8)
        return
    n=28 if not spare else 18
    lathe(p,a,[(-w,.287),(-w,.405),(.025-w,.48),(.05-w,.498),(w-.05,.498),(w-.016,.47),(w,.42),(w,.34),(w-.009,.284)],n,'rubber',True)
    for i in range(n):
        for j in [-1,0,1]:
            t=tau*(i+.33*abs(j))/n-atan2(.042,.519)
            q=u*cos(t)+v*sin(t);l=a.cross(q)
            if spare and j:continue
            hh=.033 if not spare else .101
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
    if rear and not spare:w-=.031
    lathe(p,a,[(-w,.29),(w,.29),(w+.01,.303),(w+.021,.291),(w+.02,.263),(w-.057,.226),(w-.067,.159),(w-.02,.139)],n,'steel',caps=True)
    lathe(p,a,[(w-.049,.147),(w-.017,.152),(w,.119),(w+.041,.102),(w+.051,.088)],16,'hub',caps=True)
    if spare:return
    rod(p+a*(w+.048),p+a*(w+.06),.062,'steel',12)
    lathe(p,a,[(sidewall-.002,.42),(sidewall,.432),(sidewall-.007,.438)],n,'rubber')
    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(8):
        q=u*cos(j*pi/4)+v*sin(j*pi/4)
        c=p+q*.124+a*(w-.018)
        rod(c,c+a*.029,.019,'chrome',6)
        c=p+q*.193+a*(w-.056)
        rod(c,c+a*.011,.032,'dark',8)
def wheels():
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.6,1.28,2.65]):
            p=V((s*(.92 if i else 1.02),y,.52))
            name='Wheel_'+['F','R1','R2'][i]+L
            if i==2:
                ob=ob.copy();ob.name=name;ob.location=p;scene.collection.objects.link(ob);parts.append(ob)
            else:
                Mesh(name,p)
                if not i:tire(p,s,False)
                else:
                    tire(p+s*.165*X,s,True)
                    if low:rod(p-.30*s*X,p-.03*s*X,.52,'rubber',16)
                    else:
                        a=s*X;c=p-.165*a
                        lathe(c,a,[(-.135,.28),(-.135,.43),(-.084,.499),(.084,.499),(.135,.43),(.135,.28)],28,'rubber',True)
                        for j in range(28):
                            R=rot(tau*j/28+asin(.046/.52),'X')
                            box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R)
                        rod(c-.135*a,c+.135*a,.29,'dark',16)
                ob=M.finish()


def body():
    Mesh('TipperBody',(0,3.35,1.15))
    box((0,1.20,1.292),(2.345,5.11,.116),'body',.013,True,finish={(2,1):'floor'})
    box((0,-1.344,1.894),(2.34,.088,1.112),'body',.005,True,finish={(1,1):'floor'})
    # headboard and rock shield
    front(0,-1.297,2.868,1.74,.57,'permit',1,True)
    box((0,-1.346,2.86),(2.38,.09,.84),'body',.016,True)
    box((0,-1.95,3.267),(2.47,1.33,.078),'body',.014,True)
    box((0,-2.59,3.32),(2.48,.083,.168),'body',.014)
    front(0,-2.634,3.32,2.37,.102,'tape')
    for s in (-1,1):
        box((s*1.154,1.20,1.868),(.048,5.088,1.164),'body',.006,True,finish={(0,-s):'floor'})
        for z,h in [(1.334,.162),(2.386,.128)]:
            box((s*1.193,1.198,z),(.112,5.205,h),'body',.012,True)
        box((s*.48,1.196,1.188),(.156,5.08,.1),'dark',.008)
        for j,k in enumerate(['lotus','bird','hills','bird','lotus']):
            y=j-.80
            side(s,1.18,y,1.87,.872,.847,k,True)
            side(s,1.25,y,1.33,.815,.057,'tape')
            if not low:
                if s==1:box((0,y,1.19),((1.126 if j>=2 else 2.284),.084,.09),'steel',.008)
                for z in (1.444,2.295):box((s*1.191,y,z),(.028,.88,.023),'5')
        for j in range(6):
            y=j-1.3
            box((s*1.21,y,1.87),(.076,.111,.97),'body',.012,True)
            if not low:
                box((s*1.249,y,1.87),(.001,.028,.785),'2')
                for z in (1.46,2.28):rod((s*1.244,y,z),(s*1.25,y,z),.023,'steel',6)
        box((s*.996,-1.277,2.86),(.105,.053,.756),'body',.012)
        box((s*1.18,-1.346,2.863),(.127,.15,.824),'body',.015)
        box((s*1.18,-1.943,3.226),(.127,1.294,.13),'body',.013)
        beam((s*1.18,-1.33,2.65),(s*1.18,-1.87,3.208),.106,.093,'body')
        rod((s*.38,3.35,1.15),(s*.592,3.35,1.15),.084,'steel',12)
        if not low:
            box((s*.8,-1.405,2.3),(.11,.09,1.83),'body',.012)
            for j in range(3):
                box((s*1.2,-1.245,2.59+.207*j),(.046,.23,.041),'steel')
            rod((s*1.2,-1.151,2.575),(s*1.2,-1.151,3.028),.022,'steel')
            for y in (-2.385,-2.053,-1.721):
                box((s*.585,y,3.311),(1.161,.044,.035),'body',.005)
    body=M.finish()
    Mesh('Tailgate',(0,3.78,2.42))
    box((0,3.74,1.898),(2.266,.08,1.103),'body',.006,True,finish={(1,-1):'floor'})
    front(0,3.782,1.91,2.065,.752,'tail',1,True)
    for z in [1.421,2.37]:box((0,3.791,z),(2.304,.074,.135),'body',.013,True)
    front(0,3.83,1.42,2.075,.05,'tape',1)
    for s in [-1,1]:
        box((s*1.087,3.8,1.903),(.116,.08,.966),'body',.01,True)
        rod((s*.739,3.78,2.42),(s*1.22,3.78,2.42),.061,'dark',10)
        if not low:
            for x in (.835,1.115):rod((s*(x-.05),3.78,2.42),(s*(x+.05),3.78,2.42),.076,'steel',10)
            box((s*1.086,3.844,1.477),(.071,.06,.27),'steel',.007)
            rod((s*1.014,3.88,1.368),(s*1.15,3.88,1.368),.04,'dark')
    gate=M.finish(body)
    Mesh('Ram',(0,-.89,.57))
    rod((0,-.89,.57),(0,-.89,1.052),.151,'hub',12)
    rod((0,-.89,1.052),(0,-.89,1.26),.113,'chrome',12)
    if not low:
        for z in (.615,.991,1.145):rod((0,-.89,z),(0,-.89,z+.044),.155 if z<1.1 else .122,'steel',16)
    ram=M.finish()
    return body,gate,ram
def chassis():
    Mesh('Chassis')
    for s in [-1,1]:
        box((s*.423,-.112,.975),(.157,7.36,.277),'dark',.009)
        for y in [-2.6,1.28,2.65]:
            if s==1:
                ax=.886 if y<0 else .63
                rod((-ax,y,.52),(ax,y,.52),.037 if y<0 else .075,'dark',10)
                if y<0:rod((-.556,y,.52),(.556,y,.52),.086,'steel',10)
            if not low:
                for j in range(3):
                    box((s*.422,y,.69+j*.035),(.097,.82+j*.12,.033),'steel')
                for t in (-1,1):beam((s*.422,y+.397*t,.751),(s*.422,y+.5*t,.94),.087,.08,'dark')
        box((s*.927,1.964,1.231),(.645,2.51,.012),'dark',.004)
        for y,t in [(.71,-1),(3.22,1)]:
            beam((s*.927,y,1.23),(s*.927,y+t*.12,.804),.643,.04,'steel')
            box((s*.926,y+t*.127,.515),(.612,.036,.606),'rubber')
            front(s*.925,y+t*.147,.31,.529,.069,'lace',t)
        # steerable axle, full bump height
        box((s*.907,-2.6,1.251),(.663,1.155,.048),'dark',.009)
        box((s*.932,-1.998,.791),(.613,.04,.914),'rubber')
        if not low:
            for y in [-1.679,.45]:
                box((s*1.029,y,.734),(.071,.081,.771),'dark')
                box((s*.772,y,1.088),(.592,.087,.062),'dark')
            box((s*.867,3.434,.807),(.071,.083,.555),'dark')
            box((s*.468,3.35,1.091),(.21,.234,.174),'dark',.019)
        for z in [.41,.645]:
            box((s*1.108,-.62,z),(.084,2.43,.105),'steel',.012)
            side(s,1.152,-.62,z,2.297,.046,'tape')
    for y in [-3.608,-1.622,.364,1.965,3.378]:box((0,y,.969),(.83,.098,.161),'dark')
    if low:
        for s in (-1,1):
            box((s*.428,3.528,.858),(.108,.099,.396),'steel')
            for y in [-1.679,.45]:
                box((s*1.029,y,.734),(.071,.081,.771),'dark')
                box((s*.772,y,1.088),(.592,.087,.062),'dark')
        tire((0,.259,.288),1,True,True)
        for z in (.577,.912):rod((-.821,-.592,z),(-.821,.318,z),.163,'steel',10)
        box((.839,.026,.767),(.345,.43,.571),'4')
    if not low:
        for y in [1.28,2.65]:
            rod((0,y-.146,.52),(0,y+.146,.52),.198,'dark',12)
        rod((.255,-2.29,.637),(.255,-.109,.606),.063,'steel')
        rod((.255,-.109,.606),(0,1.26,.52),.064,'steel')
        rod((0,1.28,.52),(0,2.65,.52),.081,'steel')
        rod((-.304,-.89,.57),(.502,-.89,.57),.094,'dark')
        box((-.36,-.89,.741),(.088,.138,.49),'dark')
        tire((0,.259,.288),1,True,True)
    for x in (-.34,.34):
        box((x,.259,.129),(.056,.858,.042),'steel')
        for y in (-.17,.688):rod((x,y,.129),(x,y,.91),.018,'dark',6)
    box((.826,.026,.47),(.445,.485,.054),'dark')
    box((.61,.026,.778),(.054,.485,.654),'dark')
    box((.79,-1.016,.794),(.523,1.308,.64),'steel',.072)
    box((-.798,-1.227,.826),(.561,.925,.526),'dark',.037)
    if not low:
        for y in (-1.411,-.646):
            box((.79,y,.794),(.537,.069,.654),'dark',.014)
            box((-.797,y-.174,.871),(.567,.073,.455),'steel')
        rod((.919,-1.122,1.111),(.919,-1.122,1.175),.075,'dark',12)
        for z in (.577,.912):rod((-.821,-.592,z),(-.821,.318,z),.163,'steel',14)
        box((.839,.026,.767),(.345,.43,.571),'4',.041)
        for t in (-1,1):
            beam((1.016,-.12,.767+t*.194),(1.016,.172,.767-t*.194),.034,.035,'4')
        box((.84,.027,1.079),(.068,.24,.069),'4',.012)
        rod((.846,-.138,1.022),(.846,-.138,1.101),.048,'0')
    rod((-.298,2.663,.82),(-.319,3.683,.873),.066,'dark',12)
    if not low:
        rod((-.319,3.682,.873),(-.319,3.698,.873),.056,'black',12)
        for y in (-.144,.192):
            box((1.018,y,.774),(.024,.039,.611),'dark',.005)
            box((.825,y,1.062),(.425,.038,.023),'dark')
        for s in [-1,1]:
            box((s*.876,3.316,.766),(.514,.033,.066),'steel')
            box((s*.976,2.029,1.174),(.54,.077,.102),'dark',.01)
            for y in (.704,2.021,3.207):
                box((s*.859,y,1.16),(.692,.056,.082),'dark',.005)
            box((s*.428,3.528,.858),(.108,.099,.396),'steel',.01)
        rod((-.521,3.546,1.031),(.521,3.546,1.031),.078,'dark')
        lathe((0,3.67,.938),Z,[(.018*sin(i*tau/6),.088+.018*cos(i*tau/6)) for i in range(6)],12,'steel',True)
        box((0,3.559,.957),(.246,.152,.123),'steel',.012)
    box((0,3.576,.618),(2.366,.154,.291),'dark',.028)
    front(0,3.655,.639,.653,.135,'plate',1)
    for s in [-1,1]:
        box((s*.927,3.667,.639),(.442,.066,.176),'rubber',.014)
        for j,k in enumerate(['reverse','brake','blink']):
            box((s*(.801+j*.127),3.709,.64),(.11,.034,.123),k,.01)
        front(s*.524,3.656,.627,.341,.104,'stop',1)
    M.finish()
    empty('Exhaust',(-.319,3.698,.873))


def tassel(p,h):
    p=V(p)
    rod(p,p-Z*h*.3,.008,'black',5)
    rod(p-Z*h*.24,p-Z*h*.36,.03,'0',7)
    rod(p-Z*h*.36,p-Z*h,.029,'black',8,.072)
    if not low:
        for j in range(9):
            q=X*cos(tau*j/9)+Y*sin(tau*j/9)
            rod(p-Z*h*.34+q*.018,p-Z*h*(1+.1*sin(j*3))+q*.084,.011,'black',4,.006,False)
def lens(x,y,z,r):
    n=10 if low else 20
    pts=[(cos(j*tau/n),sin(j*tau/n)) for j in range(n)]
    M.face([(x+a*r,y,z+b*r) for a,b in pts],'head',[(.5+a*.5,.5+b*.5) for a,b in pts])
def bumper():
    Mesh('Bumper',(0,-3.943,.689))
    box((0,-3.94,.664),(2.483,.244,.362),'dark',.04,True)
    for z in [.495,.836]:box((0,-4.034,z),(2.372,.084,.046),'steel',.01,True)
    front(0,-4.065,.666,.618,.129,'plate',-1,True)
    for s in [-1,1]:
        front(s*.588,-4.066,.563,.448,.066,'tape')
        box((s*.99,-4.056,.661),(.36,.056,.242),'rubber',.021)
        for r,y,k in [(.107,-4.099,'chrome'),(.082,-4.116,'steel')]:
            rod((s*.99,-4.073,.661),(s*.99,y,.661),r,k,12)
        lens(s*.99,-4.117,.661,.082)
        tassel((s*1.13,-4.033,.53),.358)
        if not low:
            for x in [.45,.735]:rod((s*x,-4.064,.71),(s*x,-4.085,.71),.028,'steel',6)
    if not low:
        rod((0,-4.028,.514),(0,-4.028,.262),.007,'black')
        lathe((0,-4.028,.342),Z,[(-.05,.018),(-.015,.049),(.024,.048),(.056,.013)],9,'1',caps=True)
        for j in range(7):
            a=(0,-4.028,.449-j*.016)
            rod(a,((.111-j*.005)*(-1)**j,-4.064,.39-j*.023),.014,'4',6,.004)
    M.finish()
def cabin():
    Mesh('Cab')
    for x in [-.87,-.43,0,.43,.87]:
        box((x,-1.49,2.039),(.07,.046,1.254),'cab',.009)
    for z in [1.414,2.675]:box((0,-1.48,z),(2.214,.042,.072),'cab',.009)
    box((0,-2.679,1.311),(2.389,2.416,.073),'dark',.013,True)
    box((0,-1.55,2.097),(2.375,.11,1.646),'cab',.023,True)
    box((0,-2.678,2.91),(2.431,2.428,.132),'cab',.048,True)
    box((0,-2.678,2.855),(2.459,2.445,.041),'dark',.012,True)
    box((0,-3.861,1.379),(2.404,.178,1.096),'cab',.043,True)
    box((0,-3.887,2.769),(2.4,.156,.185),'cab',.024,True)
    box((0,-3.978,2.856),(2.415,.15,.243),'body',.018,True)
    front(0,-4.055,2.852,2.36,.223,'sign',-1,True)
    # windscreen mullion, raised chrome rubber surround
    beam((0,-3.922,1.895),(0,-3.827,2.72),.052,.067,'rubber')
    for z,y in [(1.922,-3.928),(2.683,-3.841)]:box((0,y,z),(2.3,.069,.043),'rubber',.007)
    box((0,-3.958,1.218),(1.61,.061,.724),'dark',.03,True)
    for t in (-1,1):box((t*.76,-4.008,1.229),(.025,.032,.611),'chrome',.005)
    box((0,-3.987,1.23),(1.536,.039,.625),'rubber',.012,True)
    if not low:
        for j in range(17):
            box(((j-8)*.086,-4.009,1.231),(.011,.017,.587),'dark')
        for x in (-.713,.713):
            for z in (.945,1.517):
                rod((x,-4.006,z),(x,-4.027,z),.016,'chrome',6)
    for j in range(6 if not low else 4):
        z=.98+j*(.099 if not low else .156)
        box((0,-4.018,z),(1.448,.037,.032),'steel' if j%2 else 'chrome',.006)
    front(0,-3.952,1.826,2.229,.081,'lace',-1,True)
    for s in [-1,1]:
        beam((s*1.133,-3.881,1.854),(s*1.133,-3.787,2.811),.131,.177,'cab',.018)
        beam((s*1.068,-3.922,1.906),(s*1.068,-3.831,2.706),.048,.064,'rubber')
        box((s*1.143,-1.821,2.07),(.138,.529,1.561),'cab',.021,True)
        for z in (1.894,2.753):
            box((s*1.163,-3.639,z),(.096,.31,.144),'cab',.01)
            box((s*1.163,-3.608,1.976 if z<2 else 2.664),(.073,.246,.044),'rubber')
        box((s*1.164,-3.731,2.333),(.094,.114,.821),'cab',.009)
        box((s*1.164,-3.669,2.32),(.073,.042,.696),'rubber')
        box((s*1.143,-3.677,1.378),(.138,.38,1.09),'cab',.018,True)
        for t in (-1,1):
            beam((s*1.187,-2.6+.484*t,1.258),(s*1.187,-2.6+.587*t,1.074),.083,.07,'dark')
        box((s*1.127,-3.363,1.059),(.168,.276,.425),'cab',.014)
        box((s*1.147,-1.845,1.071),(.135,.343,.456),'cab',.014)
        side(s,1.215,-1.819,1.628,.423,.167,'lace')
        side(s,1.214,-1.813,2.447,.385,.428,'bird')
        for z in [.469,.737]:
            box((s*1.041,-3.555,z),(.389,.605,.067),'steel',.012)
            if not low:
                for j in range(4):box((s*1.172,-3.76+j*.133,z+.039),(.124,.042,.016),'rubber')
        box((s*1.203,-3.519,.841),(.062,.65,.04),'0',.008)
        box((s*.886,-3.55,.872),(.076,.558,.85),'dark')
        box((s*.987,-3.958,1.218),(.371,.064,.696),'dark',.035,True)
        for z in [1.144,1.411]:
            for r,y,k in [(.134,-4.009,'chrome'),(.115,-4.02,'rubber'),(.101,-4.039,'steel')]:
                rod((s*.986,-3.988,z),(s*.986,y,z),r,k,16 if not low else 8)
            lens(s*.986,-4.04,z,.101)
        box((s*.983,-4.002,.954),(.268,.046,.085),'blink',.012)
        front(s*.605,-3.955,1.68,.695,.189,'eye',flip=s>0,grid=True)
        if low:
            for x in [.419,.628]:
                rod((x*s,-3.21,3.068),(x*s,-3.78,3.068),.03,'chrome',6)
                rod((x*s,-3.78,3.068),(x*s,-3.94,3.068),.03,'chrome',8,.085)
                rod((x*s,-3.94,3.068),(x*s,-3.945,3.068),.073,'black',8)
                box((x*s,-3.552,3.001),(.035,.048,.108),'dark')
            rod((s*.876,-3.977,1.91),(s*.506,-3.972,2.04),.014,'dark',5)
            rod((s*.244,-3.966,2.086),(s*.782,-3.978,1.993),.012,'rubber')
            for j in range(5):box((s*1.215,-1.818,1.957+.059*j),(.022,.316,.029),'dark')
        if not low:
            for j in range(5):
                box((s*1.215,-1.818,1.957+.059*j),(.022,.316,.029),'dark',.006)
            box((s*1.212,-3.696,1.099),(.031,.192,.078),'blink',.009)
            for x in [.419,.628]:
                rod((x*s,-3.21,3.068),(x*s,-3.78,3.068),.03,'chrome',10)
                lathe((x*s,-3.78,3.068),-Y,[(0,.03),(.087,.048),(.165,.094),(.179,.094),(.164,.083),(.098,.034)],14,'chrome',caps=True)
                rod((x*s,-3.898,3.068),(x*s,-3.932,3.068),.071,'black',12)
                box((x*s,-3.552,3.001),(.035,.048,.108),'dark')
            a=(s*.876,-3.977,1.91);b=(s*.506,-3.972,2.04)
            rod(a,b,.014,'dark')
            rod((s*.244,-3.966,2.086),(s*.782,-3.978,1.993),.012,'rubber')
        box((s*.974,-3.866,3.007),(.166,.117,.076),'blink',.017)
    if not low:
        for s in (-1,1):
            # Cab grab rail, roof gutter and protective grille below the windshield
            for z in (1.408,1.872):
                rod((s*1.201,-3.55,z),(s*1.242,-3.55,z),.022,'dark')
            rod((s*1.235,-3.55,1.394),(s*1.235,-3.55,1.887),.014,'chrome')
            box((s*1.219,-2.717,2.862),(.031,2.268,.014),'steel')
            for x in (.125,.185,.245):box((x*s,-3.963,1.675),(.034,.026,.099),'dark',.009,R=rot(.32*s,'Y'))
            rod((s*.877,-3.904,1.928),(s*.877,-3.993,1.928),.026,'dark')
    # draped marigolds
    for j in range(45 if not low else 23):
        t=j/(44 if not low else 22)
        p=V(((t-.5)*2.12,-3.935,2.704-.151*abs(sin(t*2*pi))))
        r=.043 if not low else .054
        k=['orange','1','orange','0','orange'][j%5]
        if low:box(p,(.097,.081,.091),k)
        else:
            lathe(p,Z,[(-r,.014),(-r*.39,r),(r*.33,r*1.05),(r,.015)],7,k,caps=True,smooth=False)
            for i in range(3):
                q=p+V((cos(j+i*2.094)*.028,-.023,sin(j+i*2.094)*.032))
                rod(q-Y*.012,q+Y*.019,.017,k,5,.023)
    inside()
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        Mesh('Door_'+L,(s*1.184,-3.475,1.816))
        box((s*1.164,-2.786,1.579),(.099,1.392,.631),'cab',.019,True)

        for z,y,w in [(1.894,-2.785,1.383),(2.753,-2.785,1.383)]:
            box((s*1.163,y,z),(.094,w,.144),'cab',.013,True)
        for y in [-3.442,-2.145]:
            box((s*1.164,y,2.342),(.094,.082,.822),'cab',.012,True)
        for z in [1.976,2.664]:
            box((s*1.163,-2.807,z),(.073,1.214,.044),'rubber')
        for y in [-3.386,-2.2]:
            box((s*1.164,y,2.32),(.073,.042,.69),'rubber')
        side(s,1.216,-2.796,1.562,.759,.255,'permit',True)
        side(s,1.216,-2.785,1.347,1.325,.096,'lace',True)
        side(s,1.217,-2.783,1.711,1.33,.013,'3',True)
        side(s,1.216,-2.783,1.748,1.33,.036,'0',True)
        box((s*1.224,-2.288,1.821),(.043,.188,.052),'dark',.009)
        if not low:
            box((s*1.106,-2.801,1.596),(.031,1.281,.485),'in',.012)
            box((s*1.062,-2.707,1.652),(.085,.469,.077),'rubber',.014)
            for z in [1.396,1.747]:box((s*1.218,-3.478,z),(.043,.075,.084),'steel',.008)
        M.finish()
        Mesh('Mirror_'+L,(s*1.186,-3.748,2.622))
        for z in (2.106,2.621):
            rod((s*1.17,-3.73,z),(s*1.424,-3.896,z),.021,'dark')
        rod((s*1.424,-3.896,2.09),(s*1.424,-3.896,2.641),.022,'dark')
        box((s*1.419,-3.87,2.37),(.25,.128,.489),'rubber',.043)
        front(s*1.419,-3.804,2.37,.204,.411,'chrome',1)
        tassel((s*1.422,-3.887,2.119),.383)
        M.finish()
        empty('Lamp_H'+L,(s*.986,-4.055,1.411));empty('Lamp_T'+L,(s*.928,3.731,.64))
    Mesh('Glass')
    patch((0,-3.87,2.307),X*2.14,Z*.768+Y*.089,'glass')
    for s in [-1,1]:side(s,1.171,-2.937,2.324,1.467,.693,'glass')
    M.finish()


eye=V((-.587,-2.432,2.367))
hub=V((-.59,-2.999,1.815))
angle=.66
def inside():
    box((0,-3.568,1.699),(2.219,.435,.34),'in',.047)
    for x in [-.59,.59]:
        box((x,-2.449,1.566),(.59,.563,.24),'cloth',.062)
        box((x,-2.167,1.95),(.586,.176,.842),'cloth',.067,R=rot(-.122,'X'))
        if not low:
            box((x,-2.115,2.414),(.384,.182,.247),'rubber',.061)
            box((x,-2.45,1.407),(.458,.461,.177),'in',.016)
            box((x,-3.625,2.767),(.632,.062,.187),'in',.024,R=rot(.31,'X'))
    if low:return
    box((0,-2.731,2.821),(2.249,2.188,.044),'in')
    box((0,-1.617,2.023),(2.211,.046,1.3),'in')
    for s in [-1,1]:
        rod((s*.884,-3.611,2.787),(s*.884,-3.611,2.823),.014,'steel')
        box((s*1.057,-3.806,2.74),(.151,.195,.118),'in',.02)
    for x in (-.745,-.566,-.415):
        beam((x,-3.656,1.59),(x,-3.388,1.442),.035,.032,'dark')
        box((x,-3.383,1.448),(.101,.033,.103),'rubber',.009,R=rot(-.349,'X'))
    box((0,-2.707,1.507),(.509,1.118,.284),'in',.049)
    rod((0,-2.972,1.613),(.046,-2.714,1.997),.022,'steel')
    rod((0,-2.972,1.613),(.012,-2.891,1.737),.095,'rubber',8,.052)
    lathe((.046,-2.708,2.009),Z,[(-.046,.023),(-.019,.048),(.025,.049),(.039,.036)],14,'rubber',caps=True)
    rod((.046,-2.708,2.047),(.046,-2.708,2.052),.035,'steel',14)
    for i in (-1,0,1):
        box((.046+i*.016,-2.708,2.053),(.003,.044,.003),'in')
    box((.046,-2.708,2.053),(.034,.003,.003),'in')
    box((-.586,-3.462,1.965),(.799,.317,.269),'rubber',.041)
    front(-.586,-3.301,1.994,.706,.138,'dash',1)
    front(.394,-3.348,1.849,.526,.039,'lace',1)
    front(-.585,-3.299,2.077,.641,.008,'1',1)
    for j in (-1,1):
        box((-.585+j*.373,-3.3,1.971),(.021,.03,.209),'steel',.005)
    box((.639,-3.309,1.702),(.105,.039,.028),'steel',.006)
    box((.638,-3.338,1.671),(.599,.036,.199),'dark',.011)
    for x in [-1.014,.023,.983]:
        box((x,-3.338,1.805),(.147,.05,.095),'rubber',.01)
        for j in range(4):box((x,-3.306,1.776+.019*j),(.128,.014,.007),'steel')
    for i in range(7):
        box((-.108+i*.052,-3.331,1.709),(.042,.049,.059),'dark',.006)
        front(-.108+i*.052,-3.304,1.717,.024,.011,str(i%3),1)
    for x in [-.104,.024,.152]:
        rod((x,-3.357,1.609),(x,-3.31,1.609),.046,'steel',14)
        rod((x,-3.309,1.609),(x,-3.279,1.609),.04,'rubber',14)
        box((x,-3.278,1.627),(.005,.005,.026),'3')
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.531,hub,.062,'dark',14)
    c0=hub-axis*.096
    rod(c0,c0+V((.294,.036,-.014)),.012,'in')
    rod(c0+V((.248,.03,-.012)),c0+V((.317,.04,-.015)),.022,'rubber')
    rod(c0,c0+V((-.267,.015,.026)),.014,'in')
    rod(c0+V((-.212,.012,.021)),c0+V((-.286,.016,.028)),.021,'rubber')
    # dash fan
    c=V((.204,-3.476,2.097))
    rod(c-.246*Z,c,.019,'steel')
    rod(c-.086*Y,c+.044*Y,.043,'dark',12)
    for i in range(5):
        q=X*cos(i*tau/5)+Z*sin(i*tau/5)
        rod(c,c+q*.116,.018,'2',7,.039)
    for r in [.072,.117,.146]:
        lathe(c,Y,[(-.023,r),(.036,r),(.036,r-.006),(-.023,r-.006)],19,'steel',True)
    for i in range(12):rod(c+.045*Y,c+.036*Y+.146*(X*cos(i*pi/6)+Z*sin(i*pi/6)),.003,'steel',4)
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.022*sin(i*tau/8),.242+.022*cos(i*tau/8)) for i in range(8)],36 if not low else 12,'rubber',True)
    for t in [.19,pi-.19,pi*.5]:
        beam(pt(0,0),pt(.24*cos(t),.24*sin(t)),.044,.032,'dark',.006)
    rod(pt(0,0,-.054),pt(0,0,.028),.082,'rubber',16)
    rod(pt(0,0,.026),pt(0,0,.035),.063,'steel',16)
    if not low:
        rod(pt(0,0,.035),pt(0,0,.042),.055,'in',20)
        for t in (.19,pi-.19,pi*.5):
            beam(pt(.071*cos(t),.071*sin(t),.016),pt(.174*cos(t),.174*sin(t),.016),.019,.012,'steel')
        for j in range(6):
            d=pt(.046*cos(j*pi/3),.046*sin(j*pi/3),.042)
            rod(d,d+R@Z*.003,.004,'steel',6)
        for i in [-1,1]:
            for j in range(2):
                t=.45*i+j*.081*i
                rod(pt(.241*sin(t),-.241*cos(t)),pt(.241*sin(t+.039),-.241*cos(t+.039)),.023,'5',10)
    M.finish()
def create(is_low):
    global low
    low=is_low;setup()
    wheels();b,g,r=body();chassis();bumper();cabin();steering()
    bpy.context.view_layer.update()
    if low:
        bpy.ops.object.select_all(action='DESELECT')
        for ob in parts:ob.select_set(True)
        bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
        ob=parts[0];ob.name='TruckLow';ob.data.name='TruckLow';ob.parent=None
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        for o in list(scene.objects):
            if o!=ob:bpy.data.objects.remove(o,do_unlink=True)
    print('Total',sum(len(o.data.loop_triangles) for o in scene.objects if o.type=='MESH'),flush=True)
    return b,g,r
def export():
    path=str(root/('truck_low.glb' if low else 'truck.glb'))
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (1 if mode=='draft' else 5)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=55 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.61,.765,.955,1)
    bg.inputs[1].default_value=.65
    bpy.ops.object.light_add(type='AREA',location=(0,-2.626,2.741))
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
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.235,.256,.261,1);floor.data.materials.append(m)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.5;sun.data.angle=.22;sun.data.color=(1,.899,.777)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(7.42,-10.849,4.471),(0,-.85,1.389),43),
        ('rear34',(-7.4,10.7,4.797),(0,.466,1.27),43),
        ('side_left',(12,-.08,1.858),(0,-.08,1.66),43),
        ('front',(0,-11.45,2.334),(0,-3.432,1.677),39),
        ('rear',(0,11.67,2.65),(0,3.2,1.582),44),
        ('cab_inside',eye,(-.225,-3.927,1.838),15),
        ('tipped',(9.448,9.821,5.934),(0,1.12,2.969),28)]
    for name,p,t,lens in shots:
        if mode=='traffic' and name not in ('front34','rear34'):continue
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.89,1.244))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.69
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=28 if name=='cab_inside' else 12
        scene.view_settings.exposure=.88 if name=='cab_inside' else -.2
        scene.render.filepath=str(root/'renders'/(('traffic_' if mode=='traffic' else '')+name+'.png'))
        bpy.ops.render.render(write_still=True)
if mode=='traffic':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'truck_low.glb'))
    scene=bpy.context.scene
    render(None,None,None)
elif mode not in ('draft','render'):
    create(True);export()
if mode not in ('traffic','low'):b,g,r=create(False)
if mode not in ('draft','render','traffic','low'):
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
if mode not in ('model','traffic','low'):render(b,g,r)
