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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.49
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.24,.352),('body','Paint_Body',.22,.401),('art','Art',.16,.59),('steel','Steel',.69,.37),('dark','DarkMetal',.4,.54),('hub','Hub',.39,.475),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','e5edf3',.96,.118);mat('in','Interior','222221',0,.68)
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
            self.uv.extend(((a+12+u*(w-24))/2048,1-(b+h-12-v*(h-24))/2048))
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
    # Cropped local UVs prevent fingerprints of the same scratch on every rib.
    def uv_at(a,b):
        if k in ('cab','body','dark','steel','rubber','hub'):
            fu=min(1,u.length*1.11);fv=min(1,v.length*1.42)
            a=a*fu+(1-fu)*(.5+.49*sin(9*p.y+14*p.z+3*p.x))
            b=b*fv+(1-fv)*(.5+.49*cos(13*p.x+17*p.y+5*p.z))
        return (1-a if flip else a,b)
    for i in range(n):
        for j in range(m):
            uv=[((i+a)/n,(j+b)/m) for a,b in ((0,0),(1,0),(1,1),(0,1))]
            M.face([p+(a-.5)*u+(b-.5)*v for a,b in uv],k,[uv_at(a,b) for a,b in uv])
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
    segments=len(rings)-1+closed
    for i in range(segments):
        b,c=rings[i],rings[(i+1)%len(rings)]
        for j in range(n):
            f=(j+1)%n
            M.face([b[j],b[f],c[f],c[j]],k,[(j/n,i/segments),((j+1)/n,i/segments),((j+1)/n,(i+1)/segments),(j/n,(i+1)/segments)],smooth)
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
    a=X*s;u=Y;v=a.cross(u);w=.185 if rear else .165
    n=32
    lathe(p,a,[(-w,.29),(-w,.45),(.022-w,.509),(.034-w,.532),(w-.035,.532),(w-.012,.491),(w,.47)],n,'rubber')
    for i in range(n):
        def point(j,r,d):
            t=tau*j/n;vec=u*cos(t)+v*sin(t)
            return p+vec*r+a*(w-d),(.5+.49*r/.49*cos(t),.5+.49*r/.49*sin(t))
        for r,d,h,g in [(.47,0,.39,0),(.39,0,.29,.009)]:
            corners=[point(i,r,d),point(i+1,r,d),point(i+1,h,g),point(i,h,g)]
            pts,uv=zip(*corners);M.face(pts,'wall',uv,True)
    # Staggered shoulder lugs. Each outer face lies on the physics radius.
    for i in range(24):
        for j in [-1,0,1]:
            t=tau*(i+.29*abs(j))/24-asin(.035/.58)
            q=u*cos(t)+v*sin(t);l=a.cross(q)
            pts=[]
            for x,y in [(-1,1),(1,1),(1,-1),(-1,-1)]:
                off=y*.047+x*(j*.021 if j else (-1)**i*.012)
                pts.append(p+a*((2*j+x)*w*.302)+q*sqrt(.58**2-off**2)+l*off)
            M.face(pts,'rubber')
            for h in range(4):
                c,e=pts[h-1],pts[h];M.face([c,c-.068*q,e-.068*q,e],'rubber')
    sidewall=w
    w-=.029
    # Each wheel has ten actual openings with a rolled lip and recessed brake drum.
    lathe(p,a,[(-w,.289),(w,.289),(w+.01,.303),(w+.021,.291),(w+.02,.263),(w-.042,.238)],20,'hub')
    lathe(p,a,[(w-.042,.145),(w-.011,.131),(w+.036,.103),(w+.055,.088)],20,'hub')
    rod(p-a*w,p+a*(w-.09),.27,'dark',20)
    rod(p+a*(w+.052),p+a*(w+.06),.088,'steel',20)

    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(10):
        q=u*cos(j*pi/5)+v*sin(j*pi/5)
        t=a.cross(q)
        c=p+q*.124+a*(w-.012)
        lathe(c,a,[(.002,.02),(.042,.02),(.049,.014)],6,'dark',caps=True,smooth=False)
        o=p+a*(w-.042)
        rim=[o+r*(q*cos(l*pi/10)+t*sin(l*pi/10)) for r,l in [
            (.238,0),(.238,1),(.19,1),(.145,1),(.145,0),(.145,-1),(.19,-1),(.238,-1)]]
        c=o+q*.192
        for i in range(8):
            def ring(h,r):return c+(q*cos(h*pi/4)+t*sin(h*pi/4))*r
            M.face([rim[i-1],rim[i],ring(i,.039),ring(i-1,.039)],'hub')
            M.face([ring(i-1,.039),ring(i,.039),ring(i,.033)-a*.009,ring(i-1,.033)-a*.009],'hub',smooth=True)
def wheels():
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.6,1.15,2.45]):
            p=V((s*(.98 if i else 1),y,.58))
            name='Wheel_'+['F','R1','R2'][i]+L
            if i==2:
                ob=ob.copy();ob.name=name;ob.location=p;scene.collection.objects.link(ob);parts.append(ob)
            else:
                Mesh(name,p);tire(p,s,i>0);ob=M.finish()

pin=V((0,-.38,.61))
sides=((1,'L'),(-1,'R'))
def pipe(points,r,k,n=7):
    # Sweep through the corner bisectors without gaps between straight tubes.
    path=list(map(V,points))
    spans=[(b-a).normalized() for a,b in zip(path,path[1:])]
    u=spans[0].orthogonal().normalized()
    for i,p in enumerate(path):
        a,b=spans[max(0,i-1)],spans[min(len(spans)-1,i)]
        axis=(a+b).normalized()
        t=a.rotation_difference(axis)@u
        v=axis.cross(t)
        along=(a-b).normalized()
        def offset(j):
            q=r*(cos(tau*j/n)*t+sin(tau*j/n)*v)
            return q+along*q.dot(along)*(1/a.dot(axis)-1)
        ring=[p+offset(j) for j in range(n)]
        if i:
            for j in range(n):
                h=(j+1)%n
                M.face([prev[j],prev[h],ring[h],ring[j]],k,[(j/n,(i-1)/len(spans)),((j+1)/n,(i-1)/len(spans)),((j+1)/n,i/len(spans)),(j/n,i/len(spans))],True)
        prev=ring
        u=a.rotation_difference(b)@u
def bolt(p,a,r=.014,k='steel'):
    rod(p,V(p)+a*r*.63,r,k,6)

def body():
    Mesh('TipperBody',(0,3.30,1.28))
    box((0,1.425,1.429),(2.346,4.55,.102),'body',.006,True,finish={(2,1):'floor'})
    box((0,-.821,2.075),(2.26,.042,1.21),'body',.005,True,finish={(1,1):'floor'})
    box((0,-.823,2.648),(2.29,.046,.064),'body',.005,True)
    for y in [-.73,-.38,.32,1.15,1.8,2.45,3.30]:
        box((0,y,1.33),(1.27,.105,.104),'dark')
    for s,L in sides:
        box((s*.451,1.39,1.309),(.152,4.34,.143),'body',.009,True)
        rod((s*.35,3.3,1.28),(s*.588,3.3,1.28),.085,'steel',12)
        box((s*1.155,1.429,2.073),(.05,4.55,1.214),'body',.005,True,finish={(0,-s):'floor'})
        for z,h in [(1.452,.142),(2.641,.078)]:
            box((s*1.211,1.428,z),(.091,4.558,h),'body',.01,True,finish={(0,-s):None})
        # Formed ribs carry the recessed, replaceable signboard.
        for i in range(9):
            y=-.754+i*.546
            box((s*1.209,y,2.065),(.067,.101 if i in (0,8) else .078,1.098),'body',.013,True,finish={(0,-s):None,(2,1):None,(2,-1):None})
            for z in (1.587,2.547):bolt((s*1.24,y,z),s*X,.014,'hub')
            box((s*1.207,y,1.562),(.078,.127,.09),'body',.008)
        for i in range(8):
            y=-.48+.546*i
            box((s*1.218,y,1.406),(.042,.118,.052),'dark')
            pipe([(s*1.236,y+t,1.4+h) for t,h in [(-.045,0),(-.038,-.051),(0,-.068),(.038,-.051),(.045,0)]],.011,'steel',6)
            if i in (0,2,5,7):
                side(s,1.258,y,1.465,.116,.044,'blink')
        box((s*1.248,1.43,2.093),(.016,2.955,.678),'dark',.006,True,finish={(0,s):'works'})
    bed=M.finish()
    Mesh('Tailgate',(0,3.73,2.65))
    box((0,3.672,2.076),(2.258,.044,1.208),'body',.005,True,finish={(1,-1):'floor'})
    for z in (1.526,2.618):
        box((0,3.716,z),(2.235,.048,.111),'body',.008,True)
    for s,L in sides:
        for x in (.51,1.043):
            box((s*x,3.71,2.073),(.096,.037,.982),'body',.007,True)
            for z in (1.648,2.489):bolt((s*x,3.728,z),Y,.018)
        rod((s*.803,3.715,2.65),(s*1.22,3.715,2.65),.032,'dark',12)
        rod((s*.856,3.715,2.65),(s*1.006,3.715,2.65),.044,'steel',12)
        box((s*.931,3.736,2.536),(.101,.025,.174),'steel',.006)
        box((s*1.092,3.729,1.546),(.072,.047,.224),'steel',.008)
        box((s*.995,3.729,1.523),(.036,.032,.157),'dark',.005)
        bolt((s*.995,3.744,1.571),Y,.016)
        rod((s*.953,3.729,1.489),(s*1.175,3.729,1.489),.027,'dark')
    box((0,3.735,2.073),(1.939,.026,.474),'dark',.009,True,finish={(1,1):'keep'})
    gate=M.finish(bed)
    Mesh('Ram',pin)
    lathe(pin,Z,[(0,.127),(.05,.147),(.379,.147),(.408,.152),(.446,.152),(.456,.116)],16,'body',caps=True)
    rod(pin+.454*Z,pin+.707*Z,.103,'chrome',16)
    for z in [.07,.39,.576]:
        rod(pin+z*Z,pin+(z+.037)*Z,.161 if z<.45 else .117,'steel',16)
    return bed,gate,M.finish()

def chassis():
    Mesh('Chassis')
    for y in (-2.6,1.15,2.45):
        p=V((0,y,.58))
        if y<0:
            for s,L in sides:
                # High-clearance drive tubes step up to the steering joints.
                rod(p+s*.135*X,p+s*.603*X+.078*Z,.089,'dark',12,.078)
                rod(p+s*.591*X+.078*Z,p+s*.865*X+.078*Z,.057,'dark',12)
        else:rod(p-.86*X,p+.86*X,.082,'dark',12)
        lathe(p,Y,[(-.27,.085),(-.197,.12),(-.113,.207),(.036,.231),(.164,.185),(.206,.104)],14,'dark',caps=True)
        rod(p+.046*Y,p+.069*Y,.236,'steel',14,cap=False)
        for s,L in sides:
            for j in range(3):box((s*.39,y,.71+j*.034),(.102,.81+j*.139,.03),'steel')
            for t in (-1,1):beam((s*.39,y+.4*t,.77),(s*.39,y+.51*t,.947),.087,.08,'dark')
            if y>0:rod((s*.55,y,.58),(s*.733,y,.58),.124,'dark',10)
    for y in (-3.59,-2.05,-.87,.376,1.8,3.3):box((0,y,1.033),(.86,.116,.185),'dark')
    pipe([(0,-2.51,.58),(0,-1.338,.686),(.218,-.58,.649),(.218,.22,.61),(0,1.15,.58),(0,2.45,.58)],.066,'steel',10)
    box((0,-1.411,.818),(.57,.68,.396),'dark',.046)
    rod((-.414,pin.y,pin.z),(.414,pin.y,pin.z),.083,'dark')
    for s,L in sides:
        box((s*.398,-.091,1.026),(.147,7.315,.309),'dark',.012)
        box((s*.356,pin.y,.766),(.081,.185,.486),'dark')
        box((s*.399,3.296,1.2),(.183,.242,.176),'dark',.017)
        box((s*.43,3.473,.854),(.112,.131,.493),'steel',.011)
        for y in (1.15,2.45):
            # Thin rolled steel over the full jounce envelope
            for i in range(16):
                a=-pi/2+pi*i/16
                def edge(b,u,r):return (s*(.986+u),y+sin(b)*r,.76+cos(b)*r)
                for u,v,r,h,k in [(-.224,.224,.607,.607,'dark'),(.224,.224,.607,.585,'steel'),(.224,-.224,.585,.585,'mud')]:
                    pts=[edge(a,u,r),edge(a,v,h),edge(a+pi/16,v,h),edge(a+pi/16,u,r)]
                    M.face(pts[::s],k,[(i/16,0),(i/16,1),((i+1)/16,1),((i+1)/16,0)][::s],True)
        for yy,t in [(.532,-1),(3.068,1)]:
            box((s*.97,yy,.563),(.465,.028,.644),'rubber',.008,finish={(1,t):'mud'})
            box((s*.971,yy+t*.017,.291),(.44,.012,.041),'steel')
            box((s*.823,yy,.839),(.753,.057,.082),'dark')
            beam((s*.445,yy,1.019),(s*.741,yy,.835),.062,.059,'dark')
            for x in (.806,.971,1.134):bolt((s*x,yy+t*.026,.841),t*Y)
        for y in (-1.902,-1.357):
            box((s*1.05,y,.936),(.055,.044,.913),'cab',.006)
            box((s*.746,y,.983),(.62,.046,.063),'dark')
        for z in (.519,.816,1.119):
            box((s*1.093,-1.625,z),(.254,.575,.053),'dark',.009,finish={(2,1):'tread'})
            box((s*1.218,-1.625,z),(.014,.554,.028),'steel')
        for y in (-1.077,.231):
            box((s*.613,y,.774),(.316,.077,.3),'dark')
        box((s*.757,-1.633,1.268),(.55,.535,.223),'dark',.022)
        box((s*.948,-1.116,1.277),(.163,.266,.249),'cab',.018)
    # Banded fuel tank, tool locker and pioneer tools
    c=V((-.87,-.418,.833))
    lathe(c,Y,[(-.85,.239),(-.819,.297),(-.772,.329),(.771,.329),(.819,.297),(.85,.239)],20,'cab',caps=True)
    for y in (-1.051,.192):
        for w,r,k in [(.043,.335,'rubber'),(.029,.342,'steel')]:
            rod((-.87,y-w,.833),(-.87,y+w,.833),r,k,20,cap=False)
    rod((-1.084,-.84,1.01),(-1.165,-.84,1.118),.067,'dark',10)
    rod((-1.156,-.84,1.106),(-1.18,-.84,1.139),.079,'steel',10)
    box((.852,-.42,.851),(.537,1.715,.682),'cab',.038,True)
    box((1.119,-.42,.85),(.027,1.607,.558),'rubber',.01)
    box((1.139,-.42,.85),(.023,1.581,.531),'cab',.008,True)
    for y in (-.941,.117):
        box((1.166,y,.86),(.037,.061,.524),'dark',.006)
        for z in (.774,1.007):
            box((1.201,y,z),(.063,.052,.079),'steel',.008)
    rod((1.193,-1.079,1.007),(1.193,.233,1.007),.024,'tool')
    # Tapered double-ended pick
    for d,z,r in [(-1,.741,.007),(1,1.264,.025)]:
        rod((1.19,.23,1.008),(1.19,.286,z),.049,'steel',7,r)
    rod((1.193,-.96,.774),(1.193,.204,.774),.023,'tool')
    pipe([(1.193,.177,.774),(1.193,.311,.703),(1.193,.311,.845),(1.193,.177,.774)],.018,'dark')
    def shovel_blade():
        z=.774
        q=[(1.202,-.857,z),(1.202,-.975,z+.101),(1.202,-1.186,z+.105),(1.202,-1.262,z)]
        M.face(q,'steel');M.face([(x,y,2*z-h) for x,y,h in q[::-1]],'steel')
        for d in (1,-1):
            pts=[(x-.014,y,z+(h-z)*d) for x,y,h in q[::d]]
            M.face(pts[::-1],'dark')
            for k in range(1,4):
                a,b=map(V,pts[k-1:k+1])
                M.face([a,b,b+.014*X,a+.014*X],'steel')
    shovel_blade()
    rod((1.208,-.886,.774),(1.208,-1.148,.774),.023,'steel',7,.006)
    box((1.155,-.417,.654),(.014,.37,.114),'dark',finish={(0,1):'tyres'})
    # Two pressed jerrycans in their own cradle ahead of the right tank
    box((-.746,-1.623,.567),(.401,.572,.066),'dark')
    for y in (-1.76,-1.495):
        box((-.753,y,.862),(.347,.221,.527),'hub',.032)
        box((-.769,y,1.134),(.174,.076,.067),'hub',.016)
        rod((-.625,y,1.109),(-.625,y,1.166),.044,'steel',8)
        for d in (-1,1):rod((-.926,y-.083,.879-d*.177),(-.926,y+.083,.879+d*.177),.012,'cab',5)
    box((-.948,-1.622,.841),(.027,.555,.075),'dark')
    box((0,3.588,.72),(2.345,.19,.239),'dark',.023)
    front(0,3.685,.72,.512,.192,'plate',1)
    for s,L in sides:
        front(s*.437,3.686,.72,.296,.105,'haz',1,flip=s>0)
        box((s*.898,3.692,.72),(.519,.055,.189),'rubber',.018)
        for j,k in enumerate(['reverse','brake','blink']):
            box((s*(.734+j*.165),3.726,.72),(.15,.046,.131),k,.016)
        for x in (.327,.55):bolt((s*x,3.68,.787),Y,.015)
    for s,L in sides:
        beam((s*.42,3.498,1.059),(s*1.017,3.555,.76),.082,.086,'dark')
        for x in (.638,1.136):
            for z in (.649,.793):bolt((s*x,3.716,z),Y,.01)
    box((0,3.522,.989),(.261,.206,.197),'steel',.019)
    lathe((0,3.631,.979),Z,[(-.022,.071),(-.022,.121),(.022,.121),(.022,.071)],12,'dark',True)
    M.finish()

def lamp(x,y,z,r,guard=False):
    p=V((x,y,z))
    lathe(p,-Y,[(-r*1.05,r*.7),(-r*.63,r),(-.008,r),(0,r*.89),(-.019,r*.778)],18,'dark',caps=False)
    lathe(p,-Y,[(-.02,r*.809),(-.007,r*.838),(-.012,r*.752)],18,'steel')
    M.face([p+.016*Y+r*.794*V((cos(i*tau/18),0,sin(i*tau/18))) for i in range(18)],'head',[(.5+.5*cos(i*tau/18),.5+.5*sin(i*tau/18)) for i in range(18)])
    if guard:
        for i in range(-2,3):
            w=i*.31*r;h=sqrt((r*.974)**2-w*w)
            rod(p+X*w-Z*h,p+X*w+Z*h,.005,'dark',5,cap=False)
        rod(p-X*r-.005*Y,p+X*r-.005*Y,.006,'dark',6,cap=False)

def bumper():
    Mesh('Bumper',(0,-3.798,.857))
    box((0,-3.793,.838),(2.488,.241,.269),'cab',.023,True)
    box((0,-3.907,.831),(.565,.032,.214),'dark',.012)
    front(0,-3.926,.831,.532,.197,'plate',-1,True)
    # Drum, wound cable and four-roller fairlead
    rod((-.302,-3.738,1.052),(.302,-3.738,1.052),.091,'dark',12)
    for i in range(-9,10):
        x=i*.02
        lathe((x,-3.738,1.052),X,[(-.011,.089),(0,.098),(.011,.089)],10,'steel')
    for h in (.988,1.089):rod((-.193,-3.896,h),(.193,-3.896,h),.026,'steel',10)
    for s,L in sides:
        box((s*.262,-3.775,1.05),(.091,.243,.194),'dark',.024)
        rod((s*.196,-3.896,.946),(s*.196,-3.896,1.132),.027,'hub',10)
        for x in (.365,.693,1.192):
            for z in (.765,.914):bolt((s*x,-3.912,z),-Y,.018)
        front(s*.941,-3.915,.838,.408,.127,'haz',flip=s<0)
        box((s*.515,-3.912,.888),(.148,.052,.143),'dark',.012)
        rod((s*.461,-3.941,.9),(s*.569,-3.941,.9),.026,'steel',8)
        pipe([(s*(.515+.064*cos(i*pi/8)),-3.94,.90-.136*sin(i*pi/8)) for i in range(9)],.021,'brake')
        # Raised rectangular brush cage with bent corners and a narrow crossbar
        pipe([(s*x,-3.812,h) for x,h in [(.656,.953),(.656,1.667),(.707,1.718),(1.166,1.718),(1.212,1.672),(1.212,.95)]],.024,'dark',8)
        rod((s*.658,-3.812,1.209),(s*1.212,-3.812,1.209),.015,'dark')
        rod((s*1.192,-3.812,1.721),(s*1.192,-3.812,1.946),.009,'reverse')
        rod((s*1.192,-3.812,1.941),(s*1.192,-3.812,1.985),.018,'brake')
        rod((s*1.192,-3.812,1.69),(s*1.192,-3.812,1.753),.025,'steel')
        for x in (.654,1.209):
            box((s*x,-3.815,.977),(.064,.082,.066),'dark',.009)
    # Winch line captured by a forged safety hook
    rod((0,-3.781,1.067),(-.259,-3.935,1.01),.013,'steel')
    pipe([(-.254,-3.935,1.01),(-.302,-3.935,.994),(-.324,-3.935,1.039),(-.3,-3.935,1.067),(-.278,-3.935,1.051)],.016,'brake')
    rod((-.655,-3.812,1.719),(.655,-3.812,1.719),.023,'dark')
    rod((-.65,-3.812,1.161),(.65,-3.812,1.161),.017,'dark')
    M.finish()

def hood():
    box((0,-2.991,1.554),(1.182,1.343,.676),'cab',.042,True)
    box((0,-2.989,1.91),(1.24,1.388,.094),'cab',.031,True)
    for x in (-.53,.53):
        for y in (-3.592,-2.421):
            bolt((x,y,1.956),Z,.013,'hub')
    box((0,-2.987,1.957),(.032,1.302,.015),'dark',.005,True)
    box((0,-3.623,1.428),(1.238,.156,1.025),'cab',.045,True)
    box((0,-3.696,1.45),(1.109,.034,.858),'rubber',.015,True,finish={(1,-1):'mesh'})
    for i in range(-6,7):
        box((i*.082,-3.722,1.452),(.037,.053,.838),'cab',.008,True,finish={(1,1):None,(2,1):None,(2,-1):None})
    for s,L in sides:
        for z in (1.054,1.844):bolt((s*.572,-3.701,z),-Y,.016)
        for i in range(9):
            y=-3.282+i*.076
            box((s*.594,y,1.665),(.013,.049,.277),'dark',R=rot(-.145,'X'))
            box((s*.608,y-.019,1.668),(.029,.031,.287),'cab',.009,R=rot(-.145,'X'))
        for y in (-3.479,-2.475):
            box((s*.599,y,1.766),(.025,.065,.174),'dark',.006)
            rod((s*.622,y,1.701),(s*.622,y,1.844),.012,'steel',6)
            box((s*.619,y,1.815),(.024,.069,.039),'hub')
        # Folded plate fenders, swept down clear of the steering envelope
        for y,z,l,a in [(-2.704,1.409,1.238,0),(-3.48,1.308,.394,.573),(-1.986,1.281,.346,-.898)]:
            R=rot(a,'X')
            box((s*.891,y,z),(.66,l,.061),'cab',.011,True,R)
            box((s*1.209,y,z-.016),(.044,l,.077),'cab',.008,True,R)
        box((s*.939,-3.59,1.319),(.493,.169,.383),'cab',.036,True)
        lamp(s*.95,-3.707,1.32,.156,True)
        rod((s*1.154,-3.66,1.224),(s*1.154,-3.711,1.224),.047,'blink',10)
        box((s*.94,-1.958,.878),(.471,.026,.65),'rubber',finish={(1,-1):'mud'})
        for x in (.768,1.123):
            bolt((s*x,-3.674,1.451),-Y,.015,'hub')
        box((s*1.19,-3.559,1.297),(.026,.123,.07),'dark',.007)
        side(s,1.205,-3.559,1.297,.091,.046,'blink')
        for y in (-3.248,-2.959,-2.67):
            bolt((s*1.229,y,1.399),s*X,.011,'hub')
        beam((s*.484,-3.521,.967),(s*1.165,-3.521,1.209),.053,.048,'dark')
        # Engine apron 
        box((s*.481,-2.913,1.204),(.125,1.442,.422),'dark',.021)

def cabin():
    Mesh('Cab');hood()
    box((0,-1.695,1.439),(2.168,1.272,.137),'cab',.024,True)
    box((0,-2.266,1.747),(2.161,.143,.566),'cab',.021,True)
    box((0,-1.107,2.063),(2.151,.096,1.194),'cab',.017,True)
    box((0,-1.714,2.718),(2.256,1.401,.148),'cab',.053,True)
    box((0,-1.713,2.676),(2.28,1.427,.039),'cab',.012,True)
    box((0,-2.278,2.628),(2.163,.121,.083),'cab',.013,True)
    for z in (2.031,2.589):
        box((0,-2.322,z),(2.043,.052,.043),'rubber',.007,True)
        box((0,-2.351,z),(2.091,.043,.042),'cab',.007,True)
    box((0,-2.32,2.311),(.057,.057,.563),'rubber',.007,True)
    box((0,-2.352,2.311),(.035,.022,.565),'cab',.005,True)
    for x in [-.937,-.647,.647,.937]:
        box((x,-1.05,2.05),(.043,.025,1.053),'cab',.006,True)
    for z in [1.693,2.39]:
        box((0,-1.054,z),(1.806,.017,.048),'cab',.005,True)
    # Hinged escape hatch, pressed roof ribs and caged driving lights
    p=V((-.38,-1.587,2.788))
    lathe(p,Z,[(0,.334),(.03,.329),(.043,.311),(.052,.307),(.072,.285)],24,'cab',caps=True)
    rod(p+.02*Z,p+.039*Z,.335,'dark',24,cap=False)
    pipe([p+V((x,0,z)) for x,z in [(-.093,.071),(-.093,.102),(.093,.102),(.093,.071)]],.012,'dark')
    for x in (-.895,.103,.376,.648,.916):
        box((x,-1.629,2.794),(.043,.886,.023),'cab',.009,True)
    box((0,-2.219,2.823),(1.505,.094,.064),'dark',.011)
    for x in (-.648,-.216,.216,.648):
        box((x,-2.218,2.87),(.062,.066,.12),'steel')
        lamp(x,-2.295,2.935,.092)
        rod((x,-2.232,2.935),(x,-2.188,2.935),.069,'dark',12,.046)
    for s,L in sides:
        for y,w in [(-2.251,.171),(-1.169,.218)]:
            box((s*1.034,y,2.071),(.105,w,1.172),'cab',.016,True)
        box((s*.983,-2.319,2.305),(.044,.057,.574),'rubber',.006,True)
        for x in (.16,.864):
            box((s*x,-2.363,2.613),(.099,.023,.091),'dark',.004)
            rod((s*(x-.061),-2.381,2.608),(s*(x+.061),-2.381,2.608),.017,'hub')
        rod((s*.848,-2.304,1.997),(s*.848,-2.403,1.997),.024,'dark')
        rod((s*.848,-2.398,1.997),(s*.49,-2.375,2.118),.011,'dark')
        rod((s*.149,-2.362,2.091),(s*.817,-2.362,2.143),.012,'rubber')
        rod((s*.199,-2.374,2.095),(s*.78,-2.374,2.139),.007,'steel')
        pipe([(s*x,-1.156,z) for x,z in [(1.082,1.719),(1.147,1.76),(1.147,2.163),(1.082,2.204)]],.016,'dark')
    # Vertical cyclone intake and shielded exhaust
    p=V((.925,-2.462,1.429))
    rod(p,p+Z*1.214,.074,'dark',14)
    lathe(p,Z,[(1.163,.082),(1.202,.137),(1.328,.137),(1.341,.149),(1.375,.093)],16,'cab',caps=True)
    rod(p+1.223*Z,p+1.318*Z,.139,'grate',16,cap=False)
    for z in (1.642,2.431):
        rod((.925,-2.46,z),(.992,-2.282,z),.022,'steel')
        rod((.925,-2.462,z),(.925,-2.462,z+.038),.083,'hub',14,cap=False)
    p=V((-1,-.963,1.064))
    rod(p+.569*X,p,.071,'dark',10)
    rod(p,p+Z*1.716,.061,'dark',14)
    for i in range(4):rod(p+Z*(.109+.339*i),p+Z*(.448+.339*i),.084,'grate',16,cap=False)
    for h in (.107,.78,1.459):
        rod(p+Z*h,p+Z*(h+.033),.088,'steel',16)
        rod(p+Z*h,p+Z*h-.167*Y,.017,'dark')
    throat=V((-1,-.9,2.97))-(p+1.711*Z)
    lathe(p+1.711*Z,throat,[(0,.061),(.117,.052),(throat.length,.044),(throat.length,.037),(.063,.046)],16,'dark')
    rod(p+1.71*Z,p+1.726*Z,.052,'rubber')
    inside();M.finish()
    for s,L in sides:
        Mesh('Door_'+L,(s*1.096,-2.157,1.782))
        box((s*1.042,-1.721,1.746),(.108,.867,.495),'cab',.013,True)
        box((s*1.042,-1.721,2.608),(.103,.866,.083),'cab',.012,True)
        for y in (-2.118,-1.323):
            box((s*1.042,y,2.278),(.102,.071,.595),'cab',.011,True)
        for z in (2.003,2.561):
            box((s*1.046,-1.721,z),(.073,.75,.043),'rubber',.006)
        for y in (-2.072,-1.37):box((s*1.046,y,2.28),(.071,.036,.564),'rubber')
        rod((s*1.048,-1.923,2.02),(s*1.048,-1.923,2.552),.012,'dark')
        box((s*1.104,-1.753,1.748),(.021,.437,.205),'dark',.006,True,finish={(0,s):'door'})
        box((s*1.101,-1.42,1.914),(.023,.169,.054),'rubber',.008)
        pipe([(s*x,y,1.919) for x,y in [(1.104,-1.494),(1.149,-1.484),(1.149,-1.358),(1.104,-1.346)]],.012,'steel')
        for z in (1.605,1.91):
            box((s*1.097,-2.12,z),(.026,.157,.058),'hub',.006)
            rod((s*1.103,-2.157,z-.05),(s*1.103,-2.157,z+.05),.022,'dark')
        for z in (1.543,1.961):
            for j in range(6):bolt((s*1.095,-2.08+j*.142,z),s*X,.011,'hub')
        box((s*.969,-1.721,1.744),(.04,.774,.416),'cab',.012,True)
        box((s*.921,-1.714,1.783),(.099,.373,.067),'in',.012)
        rod((s*.943,-1.986,1.84),(s*.943,-1.912,1.907),.015,'steel')
        rod((s*.951,-1.912,1.907),(s*.892,-1.912,1.907),.02,'rubber')
        M.finish()
        Mesh('Mirror_'+L,(s*1.08,-2.252,2.275))
        for z in (2.013,2.562):
            rod((s*1.046,-2.25,z),(s*1.472,-2.383,z),.015,'dark')
            rod((s*1.139,-2.281,z),(s*1.469,-2.383,2.29),.009,'steel',6)
        rod((s*1.468,-2.383,1.997),(s*1.468,-2.383,2.582),.016,'dark')
        box((s*1.467,-2.382,2.29),(.214,.091,.43),'dark',.034)
        box((s*1.467,-2.341,2.29),(.189,.025,.397),'rubber',.011,finish={(1,1):'chrome'})
        M.finish()
        empty('Lamp_H'+L,(s*.95,-3.72,1.32));empty('Lamp_T'+L,(s*.92,3.76,.72))
    empty('Exhaust',(-1,-.9,2.97))
    Mesh('Glass')
    for s,L in sides:
        front(s*.498,-2.32,2.311,.966,.567,'glass')
        side(s,1.047,-1.721,2.28,.709,.565,'glass')
    M.finish()

eye=V((-.5,-1.4,2.42))
hub=V((-.5,-1.95,1.98))
angle=.744

def inside():
    box((0,-1.673,1.513),(1.953,1.085,.023),'rubber')
    box((0,-1.688,2.645),(1.964,1.07,.023),'cloth')
    for s,L in sides:
        box((s*.5,-1.544,1.623),(.491,.447,.21),'dark',.022)
        box((s*.5,-1.54,1.762),(.56,.513,.134),'cloth',.048)
        box((s*.5,-1.252,2.015),(.572,.154,.646),'cloth',.046,R=rot(-.106,'X'))
        box((s*.5,-2.263,2.594),(.681,.051,.084),'in',.013)
        box((s*.506,-2.223,2.037),(.524,.066,.009),'in')
        for j in range(3):
            box((s*.506,-2.241+.018*j,2.043),(.499,.006,.006),'steel')
        for j in (-1,1):bolt((s*(.506+.245*j),-2.222,2.042),Z,.006)
    box((0,-2.194,1.836),(1.923,.158,.368),'cab',.026,True)
    box((0,-2.177,2.011),(1.945,.193,.052),'dark',.016,True)
    box((-.499,-2.112,1.854),(.844,.042,.272),'dark',.013,True)
    for j,(x,z,r) in enumerate([(-.641,1.904,.089),(-.358,1.904,.089),(-.837,1.92,.046),(-.837,1.808,.046),(-.16,1.92,.046),(-.16,1.808,.046),(.012,1.916,.059),(.155,1.916,.059)]):
        p=V((x,-2.093,z))
        lathe(p,Y,[(-.023,r),(.008,r),(.014,r*.91),(.008,r*.85)],20,'steel')
        pts=[(cos(tau*i/20),sin(tau*i/20)) for i in range(20)]
        M.face([p+Y*.009+r*.872*(-X*a+Z*b) for a,b in pts],'dial'+str(j),[(.5+a*.5,.5+b*.5) for a,b in pts])
    for x in (-.893,-.093):
        for z in (1.752,1.961):bolt((x,-2.092,z),Y,.009)
    for i in range(3):
        x=-.201+i*.071
        rod((x,-2.139,1.687),(x,-2.067,1.687),.009,'steel')
        rod((x,-2.076,1.687),(x,-2.04,1.687),.025,('brake','dark','blink')[i],10,.022)
    for i in range(6):
        x=-.026+.046*i
        box((x,-2.103,1.783),(.038,.042,.079),'rubber',.005)
        front(x,-2.08,1.799,.022,.012,'blink' if i in (0,4) else 'hub',1)
    box((.614,-2.106,1.84),(.614,.031,.243),'cab',.011,True)
    front(.601,-2.088,1.838,.348,.14,'data',1)
    rod((.847,-2.096,1.844),(.847,-2.066,1.844),.021,'steel',10)
    box((.847,-2.062,1.844),(.054,.014,.015),'in')
    for x in (.413,.803):
        box((x,-2.092,1.72),(.092,.024,.028),'dark')
    pipe([(.343,-2.122,1.978),(.343,-2.046,1.978),(.886,-2.046,1.978),(.886,-2.122,1.978)],.014,'dark')
    for x in (-.655,-.501,-.35):
        beam((x,-2.18,1.711),(x,-2.031,1.573),.03,.026,'dark')
        box((x,-2.029,1.578),(.092,.034,.113),'rubber',.008,R=rot(-.43,'X'))
    box((0,-1.741,1.561),(.322,.637,.094),'dark',.034)
    rod((0,-1.829,1.592),(.023,-1.734,1.911),.016,'steel')
    rod((0,-1.829,1.592),(.01,-1.803,1.678),.076,'rubber',10,.035)
    lathe((.024,-1.734,1.919),Z,[(-.046,.024),(-.017,.043),(.018,.044),(.034,.032)],12,'dark',caps=True)
    for i in (-1,0,1):box((.024+i*.015,-1.734,1.954),(.003,.037,.003),'steel')
    box((.024,-1.734,1.954),(.031,.003,.003),'steel')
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
    lathe(hub,R@Z,[(.017*sin(i*tau/8),.223+.017*cos(i*tau/8)) for i in range(8)],40,'rubber',True)
    for t in [.59,pi-.59,pi*.5]:
        for w in [-.014,.014]:
            rod(pt(0,0),pt(.229*cos(t)+w*sin(t),.229*sin(t)-w*cos(t)),.009,'dark')
    rod(pt(0,0,-.054),pt(0,0,.028),.061,'dark',20)
    rod(pt(0,0,.027),pt(0,0,.04),.052,'rubber',20)
    rod(pt(0,0,.04),pt(0,0,.044),.033,'hub',18)
    rod(pt(0,0,.044),pt(0,0,.046),.028,'rubber',18)
    for j in range(6):
        d=pt(.044*cos(j*pi/3),.044*sin(j*pi/3),.04)
        rod(d,d+R@Z*.003,.005,'dark',6)
    M.finish()

def check_tip_clearance(b):
    # At any angle t, y = hinge.y + local.y*cos(t) + local.z*sin(t).
    # This bound covers every face continuously over the whole lifting arc.
    front=b.location.y+min(min(0,v.co.y)+min(0,v.co.z)*sin(radians(50)) for v in b.data.vertices)
    back=max((o.matrix_world@v.co).y for o in parts if o.name.startswith(('Cab','Glass','Door','Mirror','Steering')) for v in o.data.vertices)
    print('Minimum guaranteed cab clearance 0-50 degrees: %.2f mm'%((front-back)*1000))
    assert front>back

def create():
    setup()
    wheels();b,g,r=body();chassis();bumper();cabin();steering()
    bpy.context.view_layer.update()
    check_tip_clearance(b)
    print('Total',sum(len(o.data.loop_triangles) for o in parts),flush=True)
    return b,g,r

def export():
    path=str(root/'truck.glb')
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (3 if mode=='draft' else 12)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=55 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.61,.765,.955,1)
    bg.inputs[1].default_value=.65
    bpy.ops.object.light_add(type='AREA',location=(0,-1.71,2.565))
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
    m=bpy.data.materials.new('Yard');m.diffuse_color=(.13,.148,.177,1);m.use_nodes=True
    m.node_tree.nodes.get('Principled BSDF').inputs[0].default_value=(.163,.197,.232,1)
    floor.data.materials.append(m)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=4.35;sun.data.angle=.17;sun.data.color=(1,.899,.777)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.392,-12.33,3.396),(0,-.776,1.453),55),
        ('rear34',(-7.4,10.7,4.797),(0,.573,1.448),45),
        ('side_left',(12,-.1,2.05),(0,-.1,1.504),46),
        ('front',(0,-12.38,2.334),(0,-3.432,1.46),51),
        ('rear',(0,11.67,2.43),(0,3.2,1.46),51),
        ('cab_inside',eye,(-.34,-2.512,1.893),13.8),
        ('cab_game',(-.5,-2.6,2.45),(-.5,-3.6,2.45-tan(radians(14))),10.125/tan(radians(32))),
        ('tipped',(10.948,8.321,5.034),(0,.86,2.454),33)]
    for name,p,t,lens in shots:
        if len(args)>2 and name not in args[2:]:continue
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.48
            v=b.location+rot(-pi/4,'X')@(V((0,-.38,1.317))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.707
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-.64 if p[0]>=0 else .64,-.55 if p[1]>=0 else .55,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=15 if name=='cab_inside' else 6
        scene.view_settings.exposure=.73 if name=='cab_inside' else -.12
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
