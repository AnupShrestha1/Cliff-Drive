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
    mats['tyre']=mats['mud']=mats['rubber']
    for i in range(6):layout['dial'+str(i)]=[1024+161/2+i*168.5-53,1175,106,106]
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
        c=p+q*.124+a*(w-.018)
        rod(c,c+a*.029,.019,'chrome',6)
        c=p+q*.193+a*(w-.056)
        rod(c,c+a*.011,.032,'dark',8)
def wheels():
    # Handed offsets and rims baked in. The game overwrites each quaternion.
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.5,1.90]):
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
    Mesh('TipperBody',(0,3.25,1.15))
    box((0,1.40,1.29),(2.35,4.53,.12),'body',.008,True,finish={(2,1):'floor'})
    box((0,-.84,1.999),(2.264,.08,1.302),'body',.005,True,finish={(1,1):'floor',(2,-1):None})
    box((0,-.897,2.585),(2.40,.065,.13),'body',.01,True)
    for x in [-.76,0,.76]:box((x,-.898,1.93),(.11,.061,1.2),'body',.008,True)
    for y in [-.75,-.09,.58,1.24,1.9,2.56,3.25,3.54]:
        box((0,y,1.198),(2.29 if y<1 or y>2.64 else 1.16,.086,.08),'dark',.007)
    for s in [-1,1]:
        box((s*.443,1.28,1.167),(.145,4.17,.124),'dark',.009)
        rod((s*.318,3.25,1.15),(s*.59,3.25,1.15),.078,'steel',12)
        rod((s*.59,3.25,1.15),(s*.60,3.25,1.15),.044,'hub',8)
        # Continuous interior and dent grid. Artwork replaces the exterior skin.
        side(-s,-1.13,1.38,2,4.52,1.30,'floor',True)
        box((s*1.19,1.40,2.652),(.12,4.56,.018),'body',.006,True,finish={(2,-1):None})
        front(s*1.153,-.88,2,.046,1.30,'body',-1,True)
        front(s*1.153,3.64,2,.046,1.30,'body',1,True)
        for z,h in [(1.336,.176),(2.58,.14)]:
            box((s*1.208,1.40,z),(.084,4.56,h),'body',.012,True,finish={(0,-s):None})
        div=[-.823,-.065,.735,1.696,2.865,3.623]
        if s<0:div=[2.8-y for y in div[::-1]]
        words=['herd','HILL','STONE','CARRIER','bird']
        for i,(a,b) in enumerate(zip(div,div[1:])):
            y=(a+b)/2
            side(s,1.176,y,1.967,b-a-.077,1.11,words[::s][i],True)
            if i in (0,4):side(s,1.251,y,1.326,.503,.061,'1')
            else:
                rod((s*1.183,y-.064,1.262),(s*1.183,y+.064,1.262),.025,'steel')
                box((s*1.187,y,1.223),(.046,.049,.09),'dark',.005)
        for i,y in enumerate(div):
            box((s*1.207,y,1.966),(.08,.10,1.108),'body',.011,True,finish={(0,-s):None,(2,1):None,(2,-1):None})
            for z in [1.477,2.448]:
                rod((s*1.246,y,z),(s*1.254,y,z),.018,'hub',6)
    bed=M.finish()
    Mesh('Tailgate',(0,3.68,2.62))
    box((0,3.632,2),(2.256,.064,1.30),'body',.006,True,finish={(1,-1):'floor',(1,1):None})
    front(0,3.664,1.982,2.094,1.067,'tail',1,True)
    for z,h in [(1.401,.154),(2.562,.176)]:
        box((0,3.68,z),(2.266,.064,h),'body',.01,True)
    for s in [-1,1]:
        box((s*1.079,3.683,1.981),(.102,.062,1.027),'body',.008,True)
        for x in [.87,1.064]:
            box((s*x,3.714,2.548),(.112,.022,.148),'hub',.007)
            rod((s*x,3.718,2.526),(s*x,3.739,2.526),.019,'steel',6)
        rod((s*.752,3.68,2.62),(s*1.237,3.68,2.62),.044,'dark',12)
        for x in [.855,1.171]:rod((s*(x-.064),3.68,2.62),(s*(x+.064),3.68,2.62),.061,'steel',12)
        box((s*1.078,3.721,1.502),(.072,.034,.257),'steel',.006)
        rod((s*.989,3.733,1.401),(s*1.19,3.733,1.401),.032,'dark')
        front(s*.608,3.713,1.399,.617,.052,'tape',1)
    gate=M.finish(bed)
    Mesh('Ram',(0,-.28,.55))
    for z,h,r,k in [(0,.30,.129,'hub'),(.30,.205,.105,'steel'),(.505,.18,.077,'chrome'),(.026,.023,.14,'dark'),(.272,.025,.138,'steel'),(.48,.025,.114,'dark')]:
        rod((0,-.28,.55+z),(0,-.28,.55+z+h),r,k,16)
    return bed,gate,M.finish()

def chassis():
    Mesh('Chassis')
    for y in [-3.38,-1.37,.75,1.9,2.94,3.35]:
        box((0,y,.95),(.83,.123,.18),'dark')
    for y,ax,r in [(-2.5,.883,.045),(1.9,.655,.075)]:
        rod((-ax,y,.52),(ax,y,.52),r,'dark',12)
    rod((-.55,-2.5,.52),(.55,-2.5,.52),.08,'steel',10)
    lathe((0,1.9,.52),Y,[(-.23,.103),(-.08,.21),(.094,.21),(.167,.143)],14,'dark',caps=True)
    rod((.163,-2.36,.664),(.228,.188,.614),.056,'steel')
    rod((.228,.188,.614),(0,1.778,.52),.061,'steel')
    rod((-.46,-.28,.55),(.46,-.28,.55),.066,'dark',12)
    box((0,-2.737,.953),(.847,1.362,.634),'dark',.06)
    for s in [-1,1]:
        box((s*.44,-.038,.976),(.154,6.9,.252),'dark',.01)
        box((s*.46,-.132,.866),(.167,6.679,.046),'hub')
        box((s*.41,-.28,.726),(.094,.132,.447),'dark',.015)
        box((s*.437,3.25,1.069),(.224,.205,.176),'hub',.012)
        for y in [-2.50,1.90]:
            for j in range(4):
                box((s*.433,y,.635+j*.033),(.088,.66+j*.15,.031),'hub')
            for t in [-1,1]:
                beam((s*.433,y+t*.503,.71),(s*.434,y+t*.587,.899),.10,.089,'dark')
        # folded rear fenders, flexible rubber skirts, stays
        box((s*.918,1.9,1.235),(.647,.898,.02),'dark',.005)
        for t in [-1,1]:
            y=1.90+t*.439
            beam((s*.918,y,1.234),(s*.918,y+t*.209,.819),.644,.035,'hub',.005)
            rod((s*.46,y+t*.151,.936),(s*1.218,y+t*.151,.936),.023,'steel')
            beam((s*1.211,y+t*.4,1.235),(s*1.211,y+t*.19,.852),.035,.031,'steel')
        for y,h,z in [(2.56,.65,.512),(1.243,.286,.687),(-1.849,.659,.535)]:
            box((s*.931,y,z),(.602,.031,h),'mud',.007)
            box((s*.931,y+.019,z+h*.42),(.604,.018,.058),'hub')
        box((s*.864,3.24,.99),(.071,.101,.275),'dark')
        # steps beneath the cab
        for z in [.493,.787,1.084]:
            box((s*1.003,-1.471,z),(.462,.646,.062),'hub',.014)
            for j in range(3):box((s*(1.081+.058*j),-1.47,z+.034),(.024,.598,.012),'steel',finish={(2,-1):None})
        box((s*.839,-1.473,.867),(.072,.612,.792),'hub',.012)
        for y in [-1.76,-1.18]:
            box((s*.798,y,.871),(.092,.066,.821),'dark')
            box((s*.98,y,.921),(.421,.052,.641),'cab',.012)
        # wing along a swept section around the full steering and bump envelope
        path=[(-3.412,.765),(-3.396,.92),(-3.313,1.027),(-3.181,1.075),(-3.054,1.096)]
        path+=[(-2.50+.697*sin(a),.662+.653*cos(a)) for a in [radians(i) for i in range(-46,91,8)]]
        path+=[(-1.80,.493)]
        layers=[(.565,.026),(.884,.034),(1.135,.026),(1.209,.009),(1.238,-.017),(1.239,-.078),(1.201,-.086),(1.190,-.025),(.885,-.015),(.565,-.022)]
        rows=[]
        for i,(y,z) in enumerate(path):
            a,b=path[max(i-1,0)],path[min(i+1,len(path)-1)]
            n=V((0,a[1]-b[1],b[0]-a[0])).normalized()
            rows.append([V((s*x,y,z))+n*h for x,h in layers])
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            for j in range(len(a)):
                k=(j+1)%len(a)
                M.face([a[j],a[k],b[k],b[j]][::s],'hub' if j!=3 else 'steel',[(0,i/len(rows)),(1,i/len(rows)),(1,(i+1)/len(rows)),(0,(i+1)/len(rows))],True)
        for row,t in [(rows[0],-s),(rows[-1],s)]:
            M.face(row[::t],'hub',[(.5,.5)]*len(row))
        # lower valance and frame supports at nose
        box((s*.914,-3.439,.912),(.282,.107,.329),'hub',.032)
        box((s*.85,-3.295,.845),(.66,.225,.321),'hub',.039)
        box((s*.652,-3.257,.895),(.314,.282,.377),'dark',.018)
    for y in [-.696,.392]:
        box((.809,y,.929),(.625,.078,.085),'dark',.008)
        box((1.163,y,.788),(.024,.084,.091),'steel',.008)
        rod((1.168,y,.79),(1.188,y,.79),.02,'dark',6)
    # cylindrical diesel tank with rolled ends
    c=V((.868,-.152,.774))
    lathe(c,Y,[(-.745,.216),(-.728,.26),(-.685,.287),(.685,.287),(.728,.26),(.745,.216)],24,'hub',caps=True)
    for y in [-.696,.392]:
        lathe((.868,y,.774),Y,[(-.037,.281),(-.033,.302),(.033,.302),(.037,.281)],20,'dark')
        box((.807,y,.478),(.584,.085,.052),'dark',.008)
        box((.555,y,.724),(.082,.086,.514),'steel')
    rod((1.013,-.454,.961),(1.075,-.454,1.067),.058,'steel',12)
    rod((1.075,-.454,1.067),(1.086,-.454,1.086),.071,'dark',12)
    box((-.839,-.56,.798),(.575,.834,.524),'hub',.035)
    box((-.847,-.56,1.056),(.602,.862,.064),'steel',.009)
    for y in [-.83,-.30]:box((-1.133,y,.815),(.022,.046,.545),'dark')
    for z in [.622,.951]:
        rod((-.813,-.081,z),(-.813,.729,z),.151,'dark',16)
        for y in [.062,.614]:rod((-.813,y,z),(-.813,y+.045,z),.162,'steel',16)
    # mudguard braces and underbody plumbing
    for s in [-1,1]:
        box((s*.95,2.574,.733),(.61,.017,.048),'steel')
        rod((s*1.15,2.46,1.188),(s*1.15,2.555,.803),.014,'hub')
        rod((s*.561,1.151,.88),(s*.561,2.577,.87),.036,'dark')
        for t in [-1,1]:
            y=-.152+t*.538
            rod((s*.458,y,.966),(s*.573,y,.806),.044,'steel')
    # exhaust and rear light beam
    rod((-.54,.244,.52),(-.54,3.40,.855),.053,'hub',12)
    rod((-.54,3.40,.855),(-.802,3.61,.841),.063,'steel',12)
    lip=V((-.802,3.61,.841));direction=V((-.262,.21,-.014)).normalized()
    lathe(lip,direction,[(-.015,.063),(.007,.066),(.012,.061),(.012,.054),(.001,.054)],16,'hub')
    rod(lip,lip+direction*.002,.054,'black',16)
    empty('Exhaust',(-.811,3.618,.84))
    box((0,3.28,1.006),(2.369,.084,.134),'hub',.009)
    rod((-.433,3.31,.924),(.438,3.31,.924),.087,'dark',12)
    box((0,3.429,.976),(.244,.257,.168),'steel',.012)
    lathe((0,3.596,.974),Z,[(.024*sin(i*tau/6),.095+.024*cos(i*tau/6)) for i in range(6)],16,'hub',True)
    for s in [-1,1]:
        box((s*.451,3.397,.808),(.112,.106,.59),'hub',.012)
        box((s*.909,3.287,.631),(.652,.038,.869),'mud',.008,True)
        box((s*.909,3.287,1.08),(.665,.074,.112),'dark')
        front(s*.908,3.309,.297,.565,.074,'lace',1)
    box((0,3.529,.607),(2.386,.154,.267),'dark',.023,True)
    front(0,3.608,.624,.597,.123,'plate',1)
    for s in [-1,1]:
        box((s*.922,3.617,.612),(.46,.056,.181),'rubber',.014)
        for j,k in enumerate(['reverse','brake','blink']):
            box((s*(.784+j*.138),3.648,.615),(.12,.034,.132),k,.012)
        for x in [.713,1.131]:
            rod((s*x,3.643,.616),(s*x,3.654,.616),.01,'chrome',6)
        front(s*.49,3.608,.611,.296,.113,'stop',1)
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
    Mesh('Bumper',(0,-3.57,.634))
    box((0,-3.56,.612),(2.48,.214,.321),'dark',.036,True)
    for z in [.477,.746]:
        box((0,-3.664,z),(2.387,.039,.032),'steel',.007,True)
    box((0,-3.674,.611),(.684,.038,.165),'hub',.012,True)
    front(0,-3.695,.611,.635,.13,'plate',-1,True)
    for s in [-1,1]:
        front(s*.622,-3.668,.565,.406,.054,'tape')
        for x in [.443,.796,1.132]:
            rod((s*x,-3.665,.664),(s*x,-3.686,.664),.026,'steel',6)
        box((s*.971,-3.661,.615),(.148,.078,.379),'rubber',.025)
        box((s*.971,-3.699,.615),(.092,.01,.273),'steel',.004)
        box((s*.458,-3.452,.801),(.195,.204,.154),'dark',.01)
    M.finish()

eye=V((-.564,-1.322,2.35))
hub=V((-.564,-1.641,1.793))
angle=.91
def bonnet():
    # formed steel hood. Section goes clockwise across crown from left to right
    rings=[]
    for y,w,h in [(-3.497,.57,1.548),(-3.473,.645,1.60),(-3.416,.699,1.638),(-3.338,.72,1.651),(-3.13,.729,1.677),(-2.90,.743,1.703),(-2.67,.756,1.729),(-2.44,.771,1.755),(-2.239,.779,1.771)]:
        half=[(w,1.244),(w,h-.205)]+[(w-.213+.213*cos(a),h-.205+.183*sin(a)) for a in [i*pi/12 for i in range(1,7)]]+[(w*.391,h-.004)]
        rings.append([V((x,y,z)) for x,z in [(-x,z) for x,z in half]+[(0,h)]+half[::-1]])
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(len(a)-1):
            M.face([a[j],a[j+1],b[j+1],b[j]],'cab',[(u/18,v/8) for u,v in [(j,i),(j+1,i),(j+1,i+1),(j,i+1)]],True)
    for i in range(18):
        a,b=rings[0][i:i+2]
        if abs(a.x-b.x)>.0001:M.face([V((a.x,a.y,1.244)),V((b.x,b.y,1.244)),b,a],'cab')
    # Inner side returns under the bonnet lip
    for s in (-1,1):
        for a,b in zip(rings,rings[1:]):
            i=0 if s<0 else -1
            pts=[a[i],b[i],V((s*.54,b[i].y,1.244)),V((s*.54,a[i].y,1.244))]
            M.face(pts[::-s],'cab')
    box((0,-2.842,1.069),(1.115,1.326,.451),'cab',.053,True)
    box((0,-3.262,1.039),(1.383,.444,.597),'cab',.086,True)
    box((0,-3.502,1.15),(1.142,.075,.767),'chrome',.031,True)
    for s in [-1,1]:
        for z in [.884,1.448]:
            rod((s*.589,-3.428,z),(s*.589,-3.493,z),.016,'steel',6)
    box((0,-3.534,1.15),(1.084,.051,.713),'rubber',.023,True)
    for i in range(19):
        box(((i-9)*.054,-3.564,1.15),(.021,.028,.657),'steel' if i%2 else 'chrome',.006,True,finish={(1,1):None})
    for z in [.914,1.345]:
        box((0,-3.581,z),(1.049,.019,.018),'hub',.005)
    # close the lower edges of the hood above the wheel openings
    for s in [-1,1]:
        box((s*.621,-2.781,1.282),(.237,1.122,.066),'cab',.015,True)
        box((s*.589,-2.637,1.176),(.078,.893,.218),'dark',.009)
    rod((0,-3.391,1.65),(0,-2.231,1.781),.012,'chrome')
    for s in [-1,1]:
        # hood hinge and louvres
        rod((s*.716,-3.369,1.389),(s*.784,-2.239,1.479),.012,'chrome')
        for i in range(8):
            box((s*(.736+i*.0039),-3.12+.069*i,1.453+.006*i),(.026,.027,.113),'hub',.008,R=rot(-.21,'X'),finish={(0,-s):None})
        for y,x,z in [(-3.255,.731,1.362),(-2.391,.777,1.423)]:
            box((s*x,y,z),(.026,.045,.15),'steel',.005,finish={(0,-s):None})
            box((s*(x+.016),y,z+.023),(.018,.056,.036),'dark')
        p=V((s*.915,-3.474,1.078))
        lathe(p,-Y,[(-.338,.089),(-.26,.157),(-.11,.186),(.015,.181),(.046,.17)],24,'cab',caps=True)
        for y,r,k in [(.057,.165,'rubber'),(.077,.154,'chrome'),(.084,.133,'dark')]:
            rod(p,p-Y*y,r,k,24)
        lens(p.x,p.y-.086,p.z,.126)
        rod((p.x,-3.488,.851),(p.x,-3.52,.851),.068,'chrome',16)
        rod((p.x,-3.519,.851),(p.x,-3.54,.851),.054,'blink',16)

def cabin():
    Mesh('Cab')
    bonnet()
    box((0,-1.628,1.297),(2.353,1.239,.106),'cab',.015,True)
    box((0,-1.053,2.1),(2.374,.093,1.52),'white',.013,True)
    box((0,-2.188,1.603),(2.363,.134,.671),'white',.035,True)
    box((0,-2.221,1.346),(2.384,.109,.19),'cab',.024,True)
    box((0,-2.209,1.901),(2.407,.126,.101),'wood',.016,True)
    box((0,-2.203,2.751),(2.387,.117,.215),'white',.01,True)
    box((0,-1.635,2.884),(2.446,1.329,.132),'white',.045,True)
    for i in range(-4,5):
        box((i*.232,-1.648,2.952),(.068,.942,.021),'white',.009,finish={(2,-1):None})
    for x in [-1.067,-.548,0,.548,1.067]:
        box((x,-.989,2.081),(.052,.051,1.451),'wood',.008,True,finish={(1,-1):None})
    for z in [1.428,1.885,2.73]:
        box((0,-.986,z),(2.355,.046,.055),'steel',.007,True)
    box((0,-1.632,2.835),(2.468,1.342,.041),'wood',.011,True)
    box((0,-1.01,2.992),(2.458,.097,.095),'wood',.012,True)
    box((0,-1.023,2.938),(2.294,.067,.115),'white',.012,True)
    # split flat windscreen, frame and peaked destination board
    for x in [-1.09,0,1.09]:
        box((x,-2.223,2.296),(.052,.068,.721),'rubber',.009,True)
        box((x,-2.257,2.296),(.023,.017,.701),'chrome',.005)
    for z in [1.957,2.642]:box((0,-2.226,z),(2.189,.065,.042),'rubber',.008)
    box((0,-2.383,2.785),(2.473,.371,.061),'wood',.019,True,rot(.196,'X'))
    box((0,-2.544,2.795),(2.457,.063,.228),'wood',.018,True)
    front(0,-2.577,2.794,2.392,.204,'sign',-1,True)
    for s in [-1,1]:
        box((s*1.153,-2.195,2.318),(.113,.136,.963),'white',.015,True)
        box((s*1.193,-1.017,2.141),(.104,.093,1.878),'wood',.012,True)
        box((s*1.194,-1.6,2.811),(.067,1.106,.044),'wood',.007)
        box((s*1.16,-1.219,1.624),(.08,.342,.625),'white',.008,True)
        box((s*1.162,-1.216,2.695),(.088,.327,.241),'white',.007,True)
        box((s*1.169,-1.376,2.30),(.078,.052,.765),'steel',.007)
        for z in [1.928,2.572]:box((s*1.165,-1.216,z),(.079,.327,.043),'rubber')
        for j in range(-1,7):
            for t in [-1,1]:
                z=1.939+.117*j
                a=max(-.15,min(.15,(1.938-z)*t))
                b=max(-.15,min(.15,(2.558-z)*t))
                if abs(a-b)>.008:
                    rod((s*1.188,-1.209+a,z+t*a),(s*1.188,-1.209+b,z+t*b),.007,'steel',5)
        for y in [-1.352,-1.067]:box((s*1.183,y,2.247),(.034,.023,.66),'hub')
        box((s*1.163,-1.631,1.284),(.111,1.221,.138),'cab',.013,True)
        for z in [1.525,1.715]:
            side(s,1.202,-1.216,z,.31,.067,'0')
            front(s*.972,-2.256,z,.401,.067,'0')
        for y in [-1.33,-1.24,-1.15]:
            box((s*1.211,y,2.731),(.024,.041,.107),'hub',.005)
        for z in [1.37,1.877,2.619,2.998]:
            rod((s*1.236,-1.017,z),(s*1.254,-1.017,z),.023,'steel',6)
        box((s*1.127,-2.366,2.711),(.052,.267,.041),'steel',.005,R=rot(-.26,'X'))
        box((s*.965,-2.266,2.922),(.198,.139,.091),'hub',.022)
        box((s*.965,-2.342,2.937),(.161,.049,.064),'blink',.014)
        # windshield wipers
        rod((s*.856,-2.259,1.934),(s*.856,-2.318,1.934),.024,'dark')
        rod((s*.856,-2.305,1.946),(s*.466,-2.304,2.049),.012,'dark')
        rod((s*.169,-2.309,2.094),(s*.756,-2.309,2.015),.013,'rubber')
        for z in [1.446,1.884]:
            box((s*.992,-2.278,z),(.073,.026,.065),'steel',.006)
        rod((s*1.001,-2.276,1.862),(s*1.001,-2.276,1.449),.014,'chrome')
    for s in [-1,1]:
        # hand-finished top corner caps and bright rain gutters
        box((s*1.234,-1.633,2.837),(.022,1.257,.019),'chrome',.006)
        rod((s*1.177,-1.016,3.028),(s*1.177,-1.016,3.08),.039,'hub')
        rod((s*1.177,-1.016,3.072),(s*1.177,-1.016,3.093),.029,'blink')
    for x in [-1.08,0,1.08]:
        rod((x,-2.242,2.657),(x,-2.318,2.657),.018,'hub',6)
    for j in range(45):
        t=j/44
        p=V(((t-.5)*2.16,-2.307,2.655-.147*abs(sin(t*2*pi))))
        k=['orange','1','orange','0','orange'][j%5]
        lathe(p,Z,[(-.041,.011),(-.016,.036),(.017,.039),(.042,.01)],6,k,caps=True,smooth=False)
    inside()
    M.finish()
    for s,L in [(1,'L'),(-1,'R')]:
        Mesh('Door_'+L,(s*1.197,-2.123,1.837))
        box((s*1.16,-1.760,1.62),(.098,.722,.59),'white',.012,True)
        box((s*1.16,-1.760,2.694),(.097,.722,.239),'white',.011,True)
        for y in [-2.086,-1.434]:
            box((s*1.159,y,2.248),(.098,.072,.682),'white',.011,True)
        for z in [1.928,2.564]:box((s*1.172,-1.76,z),(.068,.596,.048),'rubber',.007)
        for y in [-2.043,-1.48]:box((s*1.172,y,2.245),(.068,.041,.645),'rubber',.007)
        for z in [1.525,1.715]:side(s,1.211,-1.760,z,.71,.067,'0',True)
        for y in [-2.048,-1.47]:
            for z in [1.419,1.583,1.776,2.697]:
                rod((s*1.208,y,z),(s*1.219,y,z),.01,'hub',6)
        for z in [1.398,1.611,1.812,1.902,2.64]:
            box((s*1.212,-1.76,z),(.014,.707,.019),'steel',.005,True)
        box((s*1.222,-1.525,1.845),(.042,.156,.04),'dark',.008)
        for z in [1.47,1.777]:box((s*1.215,-2.10,z),(.043,.066,.084),'steel',.007)
        box((s*1.098,-1.76,1.609),(.031,.675,.488),'in',.017)
        box((s*1.047,-1.74,1.654),(.087,.347,.069),'rubber',.014)
        M.finish()
        Mesh('Mirror_'+L,(s*1.185,-2.192,2.209))
        for z in (2.032,2.523):
            rod((s*1.174,-2.192,z),(s*1.464,-2.31,z),.017,'hub')
        rod((s*1.464,-2.31,2.012),(s*1.464,-2.31,2.549),.018,'dark')
        box((s*1.464,-2.361,2.272),(.168,.028,.267),'hub',.012)
        box((s*1.464,-2.302,2.272),(.244,.106,.439),'rubber',.038)
        front(s*1.464,-2.247,2.272,.192,.384,'chrome',1)
        tassel((s*1.464,-2.31,2.023),.376)
        M.finish()
        empty('Lamp_H'+L,(s*.915,-3.564,1.078));empty('Lamp_T'+L,(s*.922,3.672,.615))
    Mesh('Glass')
    for s in [-1,1]:
        front(s*.545,-2.225,2.30,1.075,.68,'glass')
        side(s,1.167,-1.76,2.246,.576,.65,'glass')
        side(s,1.167,-1.216,2.246,.321,.65,'glass')
    M.finish()

def inside():
    box((0,-2.023,1.686),(2.214,.246,.372),'in',.032)
    box((0,-1.628,2.811),(2.238,1.119,.048),'cloth')
    box((0,-1.620,1.354),(2.224,1.016,.014),'rubber')
    box((0,-1.111,2.093),(2.172,.035,1.372),'in')
    for x in [-.564,.564]:
        box((x,-1.458,1.42),(.477,.399,.14),'dark',.014)
        box((x,-1.439,1.539),(.575,.406,.107),'cloth',.052)
        box((x,-1.222,1.918),(.576,.144,.698),'cloth',.053,R=rot(-.101,'X'))
        box((x,-1.189,2.345),(.363,.119,.218),'rubber',.048)
        box((x,-2.102,2.704),(.729,.059,.162),'in',.017,R=rot(.29,'X'))
        rod((x,-2.075,2.749),(x,-2.075,2.798),.018,'hub')
    for x in (-.74,-.55,-.392):
        beam((x,-2.021,1.561),(x,-1.884,1.418),.032,.029,'dark')
        box((x,-1.874,1.432),(.099,.031,.091),'rubber',.006,R=rot(-.467,'X'))
    box((0,-1.612,1.447),(.417,.914,.207),'in',.032)
    rod((0,-1.741,1.516),(.043,-1.532,1.891),.017,'steel')
    rod((0,-1.741,1.532),(.013,-1.669,1.659),.078,'rubber',8,.037)
    lathe((.043,-1.531,1.89),Z,[(-.046,.023),(-.019,.048),(.025,.049),(.039,.036)],14,'rubber',caps=True)
    box((-.564,-2.009,1.945),(.773,.266,.244),'rubber',.032)
    box((-.564,-1.877,1.964),(.715,.018,.175),'hub',.008)
    for z in [1.884,2.045]:front(-.564,-1.866,z,.683,.006,'1',1)
    # Separate chrome bezels, speedometer and tachometer on the driver's centreline
    for i,(dx,r) in enumerate([(.068,.061),(.288,.043),(.185,.043),(-.185,.043),(-.288,.043),(-.068,.061)]):
        x=-.564+dx;c=V((x,-1.868,1.965))
        lathe(c,Y,[(0,r+.006),(.011,r+.004),(.013,r),(.009,r-.002)],24,'steel')
        pts=[(cos(j*tau/24),sin(j*tau/24)) for j in range(24)]
        M.face([c+.011*Y-a*r*X+b*r*Z for a,b in pts],'dial'+str(i),[(.5+.5*a,.5+.5*b) for a,b in pts])
    for dx in [-.342,.342]:
        for z in [1.906,2.022]:rod((-.564+dx,-1.875,z),(-.564+dx,-1.862,z),.006,'chrome',6)
    # Fascia edging and cabinet catch
    box((.47,-1.897,1.849),(1.121,.034,.019),'steel',.006)
    box((.532,-1.891,1.689),(.563,.041,.234),'hub',.016)
    box((.535,-1.866,1.749),(.111,.027,.032),'steel',.007)
    front(.539,-1.868,1.619,.483,.043,'lace',1)
    for x in [-1.009,.026,.955]:
        box((x,-1.882,1.778),(.153,.05,.098),'rubber',.012)
        for j in range(4):box((x,-1.854,1.75+.019*j),(.124,.014,.007),'steel')
    for i in range(6):
        x=-.094+i*.05
        box((x,-1.889,1.661),(.04,.049,.067),'dark',.005)
        front(x,-1.863,1.678,.023,.009,str(i%3),1)
    for x in [-.064,.034,.131]:
        rod((x,-1.904,1.569),(x,-1.857,1.569),.038,'steel',12)
        rod((x,-1.857,1.569),(x,-1.828,1.569),.031,'rubber',12)
    for x in [-.064,.034,.131]:
        box((x,-1.826,1.578),(.003,.005,.021),'3')
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.442,hub,.052,'dark',14)
    c0=hub-axis*.09
    for s in [-1,1]:
        rod(c0,c0+V((.283*s,.032,.027)),.012,'hub')
        rod(c0+V((.237*s,.027,.023)),c0+V((.314*s,.039,.031)),.021,'rubber')
    # Small period dash fan and wire guard
    c=V((.268,-2.004,2.002))
    rod(c-.172*Z,c,.016,'steel')
    rod(c-.063*Y,c+.041*Y,.039,'dark',12)
    rod(c+.041*Y,c+.057*Y,.024,'chrome',12)
    for i in range(5):
        q=X*cos(i*tau/5)+Z*sin(i*tau/5)
        rod(c,c+q*.10,.016,'2',7,.036)
    for r in [.059,.097,.121]:
        lathe(c,Y,[(-.023,r),(.036,r),(.036,r-.005),(-.023,r-.005)],18,'steel',True)
    for i in range(12):rod(c+.044*Y,c+.036*Y+.12*(X*cos(i*pi/6)+Z*sin(i*pi/6)),.003,'steel',4)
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
    scene.render.resolution_percentage=50 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.61,.765,.955,1)
    bg.inputs[1].default_value=.65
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
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.235,.256,.261,1);floor.data.materials.append(m)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.5;sun.data.angle=.22;sun.data.color=(1,.899,.777)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.14,-10.24,3.89),(0,-.66,1.381),50),
        ('rear34',(-7.4,10.7,4.797),(0,.466,1.29),49),
        ('side_left',(12,0,1.644),(0,0,1.521),46),
        ('front',(0,-11.45,2.334),(0,-3.432,1.565),44),
        ('rear',(0,11.67,1.96),(0,3.2,1.391),47),
        ('cab_inside',eye,(-.265,-2.96,1.412),13.5),
        ('tipped',(9.448,9.821,5.934),(0,1.29,2.37),34)]
    for name,p,t,lens in shots:
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.28,1.235))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.685
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=17 if name=='cab_inside' else 7
        scene.view_settings.exposure=.88 if name=='cab_inside' else -.12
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
            view.view_location=(0,-.33,1.46)
            view.view_rotation=V((-7.4,10.3,-3.45)).to_track_quat('-Z','Y')
            view.view_distance=11
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'truck.blend'))
if mode!='model':render(b,g,r)

