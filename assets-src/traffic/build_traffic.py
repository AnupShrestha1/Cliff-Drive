"""Blender -b -t 10 --factory-startup --python-exit-code 1 -P build_traffic.py
Options following -- : [samples] [optional asset names]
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
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1));O=V((0,0,0))
def rot(a,axis):return Matrix.Rotation(a,3,axis)
def linear(n):return (n/255)**2.2
def color(h):return tuple(linear(int(h[i:i+2],16)) for i in (0,2,4))+(1,)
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
            h=len(rings)-1+closed
            M.face([b[j],b[f],c[f],c[j]],k,[(j/n,i/h),((j+1)/n,i/h),((j+1)/n,(i+1)/h),(j/n,(i+1)/h)],smooth)
    if caps:
        for ring,s in [(rings[0],-1),(rings[-1],1)]:
            M.face(ring[::s],k,[(.5+.49*cos(t*tau/n),.5+.49*sin(t*tau/n)) for t in list(range(n))[::s]])
def rod(a,b,r,k,n=8,r2=None,cap=True):
    v=V(b)-V(a)
    lathe(a,v,[(0,r),(v.length,r2 or r)],n,k,caps=cap)
def beam(a,b,w,h,k,bv=0):
    v=V(b)-V(a)
    box((V(a)+V(b))/2,(w,h,v.length),k,bv,R=v.to_track_quat('Z','Y').to_matrix())


low=False
truck=None
parts=[]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
if not Path('traffic.jpg').exists():
 subprocess.run(['C:/Users/USER/AppData/Local/Programs/Python/Python310/python.exe','paint_traffic.py'],check=True)
layout=json.load(open('layout.json'))
img=bpy.data.images.load(str(root/'traffic.jpg'))
mats={}
for name,keys in dict(Paint=['paint_bus','paint_jeep','paint_cab'],Art=['art'],Dark=['dark'],Metal=['steel','rim','tin'],Lamp=['lens','redlight','amber'],Fur=['fur','brown','hoof','eye'],Glass=['glass']).items():
 m=bpy.data.materials.new(name);m.use_nodes=True
 for k in keys:mats[k]=m
 n=m.node_tree;bs=n.nodes['Principled BSDF']
 if name=='Glass':
  m.surface_render_method='BLENDED';bs.inputs[0].default_value=color('215965');bs.inputs['Alpha'].default_value=.35
 else:
  t=n.nodes.new('ShaderNodeTexImage');t.image=img;n.links.new(t.outputs[0],bs.inputs[0])
 bs.inputs['Roughness'].default_value=dict(Metal=.39,Lamp=.22,Glass=.14,Fur=.95,Dark=.82).get(name,.53)
 if name=='Metal':bs.inputs['Metallic'].default_value=.53
layout.update(redlight=layout['red'],amber=layout['gold'])
S=(-1,1)
B=box
def wheel(p,a,r,w,n=20):
 p=V(p)
 lathe(p,a,[(-w,.78*r),(-.72*w,.96*r),(-.48*w,r),(.52*w,r),(.85*w,.94*r),(w,.79*r),(w,.55*r)],n,'dark',caps=True)
 q=p+a*w
 lathe(q,a,[(-.01,.56*r),(.025*r,.58*r),(.045*r,.48*r),(.012*r,.41*r)],n,'rim',caps=True)
 rod(q,q+a*r*.08,.346*r,'tin',12)
 rod(q,q+a*r*.13,.205*r,'steel',10)
 for i in range(6):
  u=Z*cos(i*pi/3)+a.cross(Z)*sin(i*pi/3)
  c=q+u*r*.28+a*r*.071
  rod(c,c+a*r*.048,r*.043,'rim',6 if r<.3 else 4)
def lamp(x,y,z,r,k='lens',s=-1):
 p=V((x,y,z));a=s*Y
 rod(p-a*r*.22,p+a*r*.15,r*1.14,'steel',14)
 rod(p+a*r*.14,p+a*r*.26,r,k,14)
def plate(y,z,w,s=-1):
 B((0,y,z),(w,.026,w*.238),'dark',finish={(1,s):'HP 07  4821'})
def seat(x,y,z,w,h,k='seat'):
 B((x,y,z),(w,h,h*.21),k,.037)
 B((x,y+h*.45,z+h*.46),(w,.10,h),k,.039,R=rot(-.12,'X'))
def drive(x,y,z,r):
 p=V((x,y,z));a=V((0,.57,.82))
 rod(p,p-a*.42,.03,'dark')
 lathe(p,a,[(.016*cos(i*pi/3),r+.016*sin(i*pi/3)) for i in range(6)],18,'dark',True)
 for i in range(3):rod(p,p+r*(X*cos(i*tau/3)+a.cross(X)*sin(i*tau/3)),.012,'steel',6)
 rod(p,p+.035*a,.044,'dark')
def running(w,l,ax,r,k):
 B((0,0,r+.065),(w*.62,l-.3,.22),'dark')
 for y in ax:
  rod((-w*.42,y,r),(w*.42,y,r),r*.22,'tin')
  for s in S:
   wheel((s*(w/2-r*.39),y,r),s*X,r,.32*r,16 if len(ax)==3 else 20)
   for j in range(8):
    t=(j+.5)*pi/8
    B((s*(w/2-r*.37),y+1.16*r*cos(t),r+1.16*r*sin(t)),(.72*r,.45*r,.093*r),'dark' if j%2 or k=='dark' else k,R=rot(t+pi/2,'X'))
   B((s*(w/2-r*.4),y+1.2*r,r*.76),(.69*r,.035,r*1.12),'dark')
def cab(bus):
 k='paint_bus' if bus else 'paint_cab'
 w,l,h=(2.5,9.2,2.63) if bus else (2.44,8.2,2.6)
 f=-l/2;end=4.4 if bus else -1.89
 ax=[-2.94,2.95] if bus else [-2.95,1.92,3.14]
 running(w,l,ax,.445,'dark')
 mid=(f+.09+end)/2;L=end-f-.09
 B((0,mid,1.288),(w,L,.635),k,.117)
 B((0,mid,h-.068),(w,L+.025,.15),'cream',.07)
 B((0,mid,h-.151),(w-.025,L,.041),'dark')
 B((0,mid,1.598),(w-.04,L-.04,.052),'rim')
 for a,b in zip([f+.12]+[y+.561 for y in ax],[y-.561 for y in ax]+[end-.04]):
  if b>a:B((0,(a+b)/2,.765),(w-.06,b-a,.456),k,.04)
 for s in S:
  x=s*(w/2-.094)
  for y in [f+.192,end-.104]:
   B((x,y,2.04),(.158,.163,.95),k,.051)
  B((s*.552,f+.152,2.045),(1.07,.023,.846),'glass')
  beam((s*.48,f+.119,1.641),(s*.84,f+.119,2.04),.024,.024,'dark')
  B((s*.78,f+.108,1.97),(.48,.018,.024),'dark',R=rot(s*.17,'Y'))
  beam((x,f+.22,2.37),(s*(w/2+.064),f+.021,2.29),.028,.028,'steel')
  B((s*(w/2+.065),f+.047,2.164),(.103,.081,.28),'dark',.026)
  B((s*(w/2+.065),f+.09,2.164),(.08,.012,.237),'rim')
  for i in range(2):lamp(s*(.79+.242*i),f+.084,1.156,.102,'lens' if not i else 'amber')
  B((s*.911,f+.082,1.399),(.46,.04,.092),'stripe')
  for j in range(4 if bus else 1):
   length=(L-.29)/(4 if bus else 1)
   B((s*(w/2-.004),mid+(j-1.5)*length if bus else mid,1.421),(.016,length-.003,.214),'stripe')
  for z in [1.258,1.552]:B((s*(w/2-.006),mid,z),(.023,L-.31,.034),'yellow')
  B((s*.92,end,1.237),(.22,.043,.35),'dark')
  for i in range(2):lamp(s*.92,end+.025,1.156+.16*i,.069,['redlight','amber'][i],1)
  seat(s*.624,f+1.34,1.65,.609,.54)
  # door jambs and steps
  for y in (f+.42,f+1.83):
   B((x,y,2.04),(.105,.081,.91),k)
   B((s*(w/2+.002),y,1.3),(.012,.017,.57),'dark')
  B((s*(w/2+.003),f+1.68,1.53),(.028,.17,.036),'steel')
  B((s*(w/2-.13),f+.462,.495),(.26,.65,.06),'steel')
 B((0,f+.139,2.042),(.059,.068,.882),'dark')
 B((0,f+.136,h-.178),(w-.11,.27,.074),k,.026,R=rot(.23,'X'))
 B((0,f+.019,h-.213),(w-.16,.03,.081),'stripe')
 B((0,f+.44,1.647),(2,.38,.15),'dark',.036)
 drive(.61,f+.902,1.877,.195)
 B((0,f+.086,1.26),(1.255,.057,.538),'dark',.028)
 for i in range(7):B((0,f+.051,1.057+i*.066),(1.17, .033,.027),'rim')
 B((0,f+.027,1.263),(.136,.034,.21),'red',.016)
 for s in S:
  y=f+.095 if s<0 else l/2-.095
  B((0,y,.654),(w-.036,.19,.225),'tin',.043)
  for x in S:B((x*.862,y+s*.092,.654),(.444,.023,.094),'yellow')
  plate(y+s*.093,.654,.633,s)
 if bus:
  B((0,f+.074,2.455),(1.53,.102,.292),'dark',finish={(1,-1):'HILL EXPRESS'})
  B((0,end-.08,2.033),(2.13,.035,.85),'glass')
  B(( .232,end,1.329),(1.351,.064,.352),'cream',finish={(1,1):'HORN PLEASE'})
  for s in S:
   x=s*1.191
   for i in range(8):
    y=-2.659+i*.983
    B((x,y,2.051),(.083,.079,.94),k)
    if i<7:
     B((x,y+.247,2.047),(.014,.439,.807),'glass')
     B((x,y+.47,2.047),(.026,.025,.814),'tin')
     seat(s*.659,y+.458,1.646,.798,.453,'seat' if i%2 else 'blue')
   for z in [1.756,1.909,2.334]:B((s*1.226,.78,z),(.026,7.15,.032),'steel')
   for z in [2.679,2.864]:B((s*1.057,.6,z),(.04,6.91,.039),'tin')
   for i in range(9):B((s*1.057,-2.84+.86*i,2.74),(.034,.036,.279),'tin')
   B((-.716+s*.206,4.544,1.739),(.041,.048,2.286),'steel')
  for i in range(10):B((-.716,4.55,.8+.22*i),(.436,.041,.037),'steel')
  for z in [.943,2.573]:B((-.716,4.457,z),(.452,.19,.046),'tin')
  for i in range(8):B((0,-2.8+i*.96,2.651),(2.134,.051,.052),'tin')
  for x,y,w1,d,k1 in [(-.45,-1.54,1,1.95,'blue'),(.53,-1.45,.802,1.74,'mud'),(.03,.72,1.852,2.185,'blue'),(-.34,2.747,1.12,1.34,'canvas'),(.63,2.6,.69,1.225,'seat')]:
   B((x,y,2.829),(w1,d,.345),k1,.139)
   for s in S:B((x,y+s*d*.28,2.827),(w1+.017,.039,.365),'cream')
 else:
  B((0,end-.074,2.031),(2.222,.106,.94),k,finish={(1,1):'stripe'})
Mesh('Bus');cab(True);M.finish()
Mesh('Tanker');cab(False)


j=len(M.v)
lathe((0,1.07,1.714),Y,[(-2.86,.765),(-2.79,.964),(-2.622,1.14),(-2.47,1.17),(2.47,1.17),(2.642,1.13),(2.8,.98),(2.88,.74)],28,'tank',caps=True)
for y in [-1.34,-.384,2.473,3.47]:
 lathe((0,y,1.714),Y,[(-.06,1.151),(-.041,1.204),(.041,1.204),(.06,1.151)],20,'steel',True)
for p in M.v[j:]:p.z=1.714+(p.z-1.714)*.738
for s in S:
 B((s*1.173,1.05,1.744),(.037,2.72,.52),'blue',finish={(0,s):'WATER TANKER'})
 B((s*.758,1.012,1.011),(.314,5.55,.162),'tin')
 B((s*.672,.08,.585),(.53,1.214,.492),'steel',.061)
 for y in [-.34,.494]:B((s*.677,y,.585),(.55,.045,.505),'dark')
 B((s*1.014,3.823,.812),(.081,.19,.381),'tin')
 B((s*1.014,3.918,.985),(.291,.105,.26),'tin')
 lamp(s*1.015,3.985,1,.102,'redlight',1)
 B((s*.448,1.025,2.626),(.05,5.32,.049),'steel')
 for i in range(6):B((s*.448,-1.48+i*1.034,2.54),(.038,.041,.25),'tin')
 B((-.619+s*.189,4.026,1.601),(.038,.043,1.944),'tin')
 beam((-.619+s*.189,4.026,2.55),(-.619+s*.189,3.332,2.585),.038,.038,'tin')
for i in range(7):B((-.619,4.029,.83+i*.253),(.408,.041,.037),'steel')
B((-.619,3.949,.71),(.421,.158,.065),'tin')
B((0,1,2.571),(.59,5.265,.075),'tin')
rod((0,.422,2.594),(0,.422,2.75),.345,'steel',20)
rod((0,.422,2.734),(0,.422,2.793),.385,'yellow',20)
B((.205,3.954,1.882),(1.214,.046,.296),'blue',finish={(1,1):'KEEP DISTANCE'})
rod((.18,3.887,1.402),(.18,4.064,1.402),.128,'steel',14)
rod((.18,4.04,1.402),(.18,4.098,1.402),.085,'dark',12)
M.finish()

Mesh('Auto')
B((0,.255,.352),(.936,2.135,.128),'dark',.048)
B((0,.978,.799),(1.344,.702,.535),'black',.112)
B((0,-.86,.769),(1.342,.529,.622),'yellow',.19)
B((0,-.864,1.283),(1.135,.019,.476),'glass',R=rot(-.29,'X'))
B((0,.23,1.571),(1.364,2.223,.26),'black',.121)
B((0,1.249,1.197),(1.324,.17,.668),'black',.072,finish={(1,1):'tin'})
B((0,1.334,1.217),(.784,.036,.308),'tin',.014)
B((0,1.327,.826),(1.247,.029,.137),'yellow')
plate(1.336,.592,.401,1)
B((0,-.878,1.479),(1.272,.112,.084),'yellow',.032)
beam((-.386,-.968,1.074),(.082,-.911,1.327),.019,.022,'dark')
B((0,.66,.465),(.905,.436,.235),'black')
B((0,-.257,.461),(.374,.256,.148),'tin')
seat(0,.58,.601,1.155,.445,'seat')
seat(0,-.257,.555,.591,.348,'dark')
rod((0,-.893,.492),(0,-.535,1.065),.044,'steel')
rod((-.392,-.535,1.065),(.392,-.535,1.065),.022,'steel')
wheel((0,-1.052,.265),X,.265,.084,24)
rod((-.573,.85,.26),(.573,.85,.26),.057,'tin')
for s in S:
 wheel((s*.562,.85,.26),s*X,.26,.08,24)
 B((s*.543,.879,.57),(.264,.746,.078),'yellow',.05)
 B((s*.605,.807,1.19),(.118,.808,.644),'black',.054)
 B((s*.658,.829,.96),(.027,.924,.084),'yellow')
 B((s*.603,.393,1.173),(.054,.044,.726),'gold')
 beam((s*.59,-.965,1),(s*.59,-.8,1.528),.067,.077,'yellow')
 beam((s*.082,-1.052,.26),(s*.113,-.871,.776),.041,.049,'steel')
 rod((s*.249,-.535,1.065),(s*.421,-.535,1.065),.039,'dark')
 rod((s*.591,-.848,1.134),(s*.706,-.926,1.272),.014,'steel')
 B((s*.706,-.926,1.304),(.083,.051,.139),'dark',.024)
 B((s*.561,-.095,.323),(.24,1,.062),'rim')
 B((s*.561,-.69,.36),(.209,.38,.068),'dark')
 lamp(s*.413,-1.116,.817,.068,'amber')
 lamp(s*.485,1.322,.649,.079,'redlight',1)
 for j in range(4):B((s*.277,1.335,.962+j*.035),(.417,.022,.017),'steel')
for j in range(9):
 t=(j+.5)*pi/9
 B((0,-1.052+.306*cos(t),.265+.306*sin(t)),(.252,.116,.029),'yellow',R=rot(t+pi/2,'X'))
lamp(0,-1.126,.777,.145)
plate(-1.128,.992,.428)
M.finish()

Mesh('Jeep')
k='paint_jeep'
running(1.72,3.68,[-1.181,1.051],.368,k)
B((0,-.105,.767),(1.55,3.482,.161),k,.047)
B((0,-1.235,.944),(1.21,1.268,.365),k,.075)
B((0,-1.24,1.137),(1.268,1.32,.084),k,.039)
B((0,-1.881,.926),(.831,.041,.379),'dark')
for j in range(6):B((0,-1.906,.776+j*.06),(.811,.022,.024),'rim')
for s in S:
 B((s*.774,-1.217,.85),(.185,1.251,.079),k,.03)
 B((s*.763,.965,1.016),(.103,1.367,.43),k,.036)
 B((s*.756,-.176,.533),(.193,1.082,.072),'tin')
 B((s*.749,-.163,.767),(.119,.966,.113),k)
 B((s*.654,-1.78,.985),(.26,.215,.318),k,.036)
 lamp(s*.647,-1.89,1.01,.111)
 lamp(s*.764,-1.871,.846,.054,'amber')
 lamp(s*.638,1.646,.94,.068,'redlight',1)
 seat(s*.387,- .033,.898,.561,.471)
 for y in [.48,1.491]:rod((s*.732,y,1.119),(s*.732,y,1.727),.031,'tin')
 B((s*.745,1.378,1.436),(.059,.444,.521),'canvas',.026)
 beam((s*.717,-.637,1.074),(s*.717,-.499,1.728),.052,.074,k)
 rod((s*.719,-.578,1.23),(s*.883,-.622,1.348),.015,'steel')
 B((s*.886,-.622,1.402),(.101,.047,.169),'tin',.021)
 beam((s*.33,-.639,1.19),(s*.577,-.584,1.494),.021,.023,'dark')
 for i in range(8):B((s*.611,-1.636+.099*i,1.012),(.019,.036,.137),'tin')
B((0,-.56,1.427),(1.427,.021,.577),'glass',R=rot(-.21,'X'))
B((0,-.61,1.133),(1.502,.123,.124),k)
B((0,.494,1.722),(1.647,2.269,.158),'canvas',.069)
B((0,1.549,1.428),(1.509,.067,.547),'canvas')
B((0,1.587,1.428),(.906,.026,.326),'tin')
B((0,1.562,.942),(1.562,.175,.58),k,.045)
B((0,-1.921,.571),(1.713,.148,.158),'tin',.026)
B((0,1.694,.536),(1.678,.164,.166),'tin',.026)
plate(-1.996,.573,.457)
wheel((0,1.837,1.037),Y,.368,.116)
rod((0,1.6,1.037),(0,1.79,1.037),.169,'dark')
seat(0,1.054,.886,1.306,.439)
drive(.38,-.403,1.253,.174)
M.finish()



# Organic cross sections, oriented along the limb or spine
def loft(rows,n,k,a=Z):
 u=X;v=a.cross(X)
 rings=[[V((x,y,z))+u*w*cos(i*tau/n)+v*h*sin(i*tau/n) for i in range(n)] for x,y,z,w,h in rows]
 for j,(b,c) in enumerate(zip(rings,rings[1:])):
  for i in range(n):
   f=(i+1)%n
   M.face([b[i],b[f],c[f],c[i]],k(j,i) if callable(k) else k,[(i/n,j/len(rows)),((i+1)/n,j/len(rows)),((i+1)/n,(j+1)/len(rows)),(i/n,(j+1)/len(rows))],True)
 for ring,s in [(rings[0],-1),(rings[-1],1)]:
  M.face(ring[::s],'brown' if callable(k) else k,[(.5,.5)]*n,True)
Mesh('Goat')
loft([(0,y,z,w,h) for y,z,w,h in [(-.321,.531,.056,.08),(-.26,.513,.12,.156),(-.151,.52,.147,.175),(-.017,.507,.161,.188),(.11,.517,.148,.169),(.234,.541,.138,.158),(.311,.54,.1,.125),(.34,.56,.05,.071)]],14,lambda j,i:'brown' if (j<2 and i not in [3,4]) or (j in [4,5,6] and (i+j)%7!=0 and i not in [2,3,4]) or (j==3 and i in [7,8,9]) else 'fur',Y)
loft([(0,.28,.601,.043,.042),(0,.36,.657,.035,.05),(0,.416,.696,.029,.037),(0,.443,.726,.008,.011)],8,'fur')
goat=M.finish()
for s in S:
 for f in S:
  x=s*.092;y=-.211 if f<0 else .223
  Mesh('Goat_Leg_'+('F' if f<0 else 'B')+('L' if s>0 else 'R'),(x,y,.53))
  loft([(x,y+dy,z,w,w*1.15) for z,dy,w in [(0,-.022,.032),(.042,-.017,.033),(.074,0,.021),(.183,.026*f,.022),(.239,.033*f,.031),(.316,-.012*f,.036),(.414,-.01,.056),(.507,0,.061),(.56,0,.031)]],8,lambda j,i:'hoof' if j==0 else 'brown' if j>=5 or j==2 and s<0 else 'fur')
  M.finish(goat)
Mesh('Goat_Head',(0,-.245,.541))
loft([(0,-.217,.449,.085,.075),(0,-.266,.555,.111,.12),(0,-.324,.667,.081,.094),(0,-.384,.753,.071,.074)],10,'fur')
loft([(0,y,z,w,h) for y,z,w,h in [(-.611,.676,.041,.033),(-.583,.672,.059,.055),(-.522,.701,.065,.074),(-.456,.755,.087,.096),(-.397,.77,.089,.092),(-.34,.762,.056,.054)]],12,lambda j,i:'hoof' if j==0 else 'fur' if i in [8,9] else 'brown',Y)
loft([(0,-.563,.532,.006,.009),(0,-.548,.588,.025,.026),(0,-.542,.648,.037,.038)],7,'brown')
for s in S:
 loft([(s*x,y,z,w,w) for x,y,z,w in [(.043,-.394,.823,.024),(.05,-.38,.876,.018),(.058,-.341,.899,.012),(.064,-.302,.906,.004)]],7,'hoof')
 loft([(s*.189,-.389,.681,.009,.015),(s*.153,-.4,.732,.042,.033),(s*.111,-.397,.794,.045,.041),(s*.057,-.391,.807,.024,.021)],8,'brown')
 p=V((s*.075,-.49,.77))
 rod(p-X*s*.009,p+X*s*.009,.02,'fur',10)
 rod(p+X*s*.008,p+X*s*.013,.015,'eye',9)
 rod((s*.026,-.606,.686),(s*.026,-.615,.686),.008,'eye',6)
M.finish(goat)
for ob in [goat,*goat.children]:
 if ob==goat:
  for v in ob.data.vertices:v.co.y+=.086
 else:ob.location.y+=.086
Mesh('Barrel')
rings=[]
for z,r in [(0,.289),(.032,.289),(.041,.276),(.243,.276),(.26,.29),(.28,.276),(.418,.276),(.596,.276),(.618,.29),(.636,.276),(.846,.276),(.853,.29),(.88,.29)]:
 rings.append([V((cos(t),sin(t),0))*(r-.056*exp(-((z-.418)/.116)**2-((t-5)/.48)**2))+Z*z for t in [i*tau/18 for i in range(18)]])
for j,(a,b) in enumerate(zip(rings,rings[1:])):
 for i in range(18):M.face([a[i-1],a[i],b[i],b[i-1]],'white' if j in [5,6] else 'red',[(i/18,j/12),((i+1)/18,j/12),((i+1)/18,(j+1)/12),(i/18,(j+1)/12)],True)
for a in [rings[0][::-1],rings[-1]]:M.face(a,'red',[(.5+p.x*1.6,.5+p.y*1.6) for p in a])
rod((.152,0,.873),(.152,0,.891),.04,'tin',8)
M.finish()


Mesh('Excavator')
for s in S:
 x=s*1.116
 B((x,1.135,.441),(.567,4.211,.796),'dark',.242)
 for y in [-.549,2.812]:
  p=V((x,y,.462))
  rod(p-X*.313,p+X*.313,.37,'tin',20)
  rod(p+s*X*.31,p+s*X*.326,.297,'mud',16)
  rod(p+s*X*.32,p+s*X*.333,.182,'steel',12)
  for i in range(8):
   c=p+s*X*.325+.23*(Z*cos(i*pi/4)+Y*sin(i*pi/4))
   rod(c,c+s*X*.013,.029,'dark',4)
 for i in range(7):
  y=-.061+i*.405
  rod((x,y,.321),(s*1.439,y,.321),.188,'steel',10)
  rod((s*1.43,y,.321),(s*1.449,y,.321),.115,'tin',8)
 B((x,1.14,.552),(.634,2.696,.249),'tin',.036)
 def tread(y,z,t):
  B((x,y,z),( .668,.198,.064),'tin',R=rot(t,'X'))
  B((x,y-.039*sin(t),z+.039*cos(t)),(.66,.036,.033),'mud',R=rot(t,'X'))
 for i in range(16):
  for a in S:tread(-.549+(i+.5)*3.361/16,.462+a*.407,0 if a>0 else pi)
 for i in range(7):
  t=(i+.5)*pi/7
  tread(-.549-.407*sin(t),.462+.407*cos(t),t)
  tread(2.812+.407*sin(t),.462-.407*cos(t),pi+t)
B((0,1.17,.664),(2,2.624,.396),'dark',.06)
rod((0,1.18,.812),(0,1.18,1.133),1.021,'tin',24)
B((0,1.321,1.223),(2.769,4.378,.338),'yellow',.115)
B((0,2.593,1.719),(2.815,2.313,1.019),'yellow',.283)
B((0,3.69,1.712),(2.281,.093,.293),'dark',.042)
for s in S:
 lamp(s*.978,3.726,1.722,.086,'redlight',1)
 for i in range(11):B((s*1.412,1.903+i*.118,1.802),(.016,.066,.482),'dark')
 B((s*1.229,1.117,1.774),(.03,1.821,.041),'steel')
 for y in [.22,1.94]:B((s*1.229,y,1.564),(.031,.031,.457),'steel')
B((-.844,.133,1.603),(1,1.816,.518),'yellow',.059)
B((-.844,.133,2.432),(.939,1.736,1.202),'glass')
for s in S:
 for a in S:B((-.844+.462*s,.133+.847*a,2.411),(.075,.076,1.249),'dark')
 B((-.844+.465*s,.121,2.427),(.067,.067,1.222),'dark')
 lamp(-.844+s*.324,-.779,2.981,.071)
B((-.844,.111,3.007),(1.08,1.844,.143),'yellow',.042)
B((-.844,.302,1.886),(.387,.285,.19),'dark')
seat(-.844,.302,1.995,.606,.493)
B((-.844,-.613,1.96),(.919,.23,.214),'dark')
B((.918,.456,1.593),(.738,2.202,.536),'yellow',.086)
rod((.88,2,2.135),(.88,2,2.856),.071,'tin',12)
rod((.88,2,2.85),(.88,2,2.889),.114,'dark')
def arm(y,z):return V((.212,y,z))
for a,b,w,h in [(arm(.375,1.45),arm(-.74,2.812),.59,.542),(arm(-.74,2.812),arm(-2.983,2.298),.537,.414),(arm(-2.983,2.539),arm(-2.752,.697),.344,.399)]:
 # align local X with machine width
 v=b-a
 B((a+b)/2,(w,h,v.length+.145),'yellow',.052,R=rot(-atan2(v.y,v.z),'X'))
 for s in S:
  rod(a+s*.201*X,a+s*.326*X,.164,'tin',14)
  rod(a+s*.32*X,a+s*.341*X,.091,'steel',10)
def piston(a,b):
 rod(a,b,.061,'rim',12)
 rod(a,a.lerp(b,.604),.101,'gold',12)
 rod(a.lerp(b,.58),a.lerp(b,.65),.115,'tin',12)
for s in S:piston(arm(-.616,1.344)+X*s*.303,arm(-1.336,2.671)+X*s*.303)
B((.212,-.971,2.925),(.148,.188,.298),'yellow')
piston(arm(-.965,3.021),arm(-3.002,2.606))
piston(arm(-3.134,2.218),arm(-3.301,.747))
for a,b in [(arm(-3.657,.35),arm(-3.208,.89)),(arm(-3.64,.337),arm(-3.255,.125)),(arm(-3.27,.118),arm(-2.276,.115))]:
 v=b-a
 B((a+b)/2,(1.434,.122,v.length+.066),'rust',.026,R=rot(-atan2(v.y,v.z),'X'))
for s in S:
 B((.212+s*.68,-3.041,.455),(.106,1.043,.715),'mud',.05,R=rot(-.18,'X'))
 beam(arm(-3.364,.552)+s*.21*X,arm(-2.716,.819)+s*.21*X,.102,.139,'tin')
rod(arm(-2.79,.695)-X*.763,arm(-2.79,.695)+X*.763,.115,'steel',14)
for i in range(6):B((-.418+i*.25,-2.217,.088),(.132,.399,.118),'steel',.04,R=rot(-.143,'X'))
M.finish()

Mesh('Hut')
for i in range(17):
 B(((i-8)*.159,1.013,1.164),(.155,.077,2.312),'wood',.007)
for s in S:
 for i in range(11):
  B((s*1.301,.906-i*.162,1.163),(.076,.159,2.306),'wood',.006)
 for y in [-.933,.936]:
  B((s*1.235,y,1.194),(.124,.126,2.388),'mud')
 for z in [.23,1.963]:B((s*1.345,.068,z),(.063,1.926,.082),'rust')
 B((0,s*.97,2.304),(2.856,.119,.124),'wood')
for i in range(48):
 x=-1.46875+i*.0625
 B((x,0,2.468),(.073,2.395,.033),'tin' if i%2 else 'steel',R=rot(-.084,'X')@rot(.361*(-1)**i,'Y'))
B((0,-.623,.481),(2.454,.486,.957),'rust')
for i in range(15):B(((i-7)*.16,-.872,.487),(.155,.041,.927),'wood')
B((0,-.659,.973),(2.541,.67,.086),'mud',.021)
B((0,-1.065,2.118),(1.545,.091,.49),'wood',.022,finish={(1,-1):'CHAI'})
B((0,.784,1.476),(2.465,.35,.056),'wood')
for i in range(7):
 x=-1.012+i*.328
 rod((x,.735,1.498),(x,.735,1.777),.113,['red','cream','blue'][i%3],12)
 rod((x,.735,1.766),(x,.735,1.808),.119,'rim',12)
for i in range(5):
 x=.115+i*.177
 lathe((x,-.799,1.017),Z,[(0,.041),(.148,.057),(.148,.049),(.014,.033)],10,'glass',caps=True)
 rod((x,-.799,1.032),(x,-.799,1.124), .033,'seat',10,.044)
lathe((-.66,-.671,1.014),Z,[(0,.153),(.057,.187),(.196,.174),(.269,.117),(.285,.139),(.318,.064)],18,'steel',caps=True)
rod((-.66,-.671,1.319),(-.66,-.671,1.368),.039,'dark')
rod((-.534,-.671,1.124),(-.315,-.671,1.32),.068,'rim',12,.034)
for i in range(9):
 def handle(t):return (-.66+.189*cos(t),-.671,1.213+.284*sin(t))
 rod(handle(i*pi/9),handle((i+1)*pi/9),.018,'dark',7)
B((.345,-1.059,.447),(1.585,.278,.076),'wood',.016)
for s in S:
 for a in S:B((.345+s*.676,-1.056+a*.089,.215),(.074,.071,.43),'mud')
M.finish()
for ob in parts:
 print(ob.name,tuple(round(v,3) for v in ob.dimensions))
bpy.ops.export_scene.gltf(filepath=str(root/'traffic.glb'),export_format='GLB',export_image_format='AUTO',export_yup=True)


scene.render.engine='CYCLES'
scene.cycles.samples=int(args[0]) if args else 4
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.render.resolution_x=960;scene.render.resolution_y=540
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Sky');scene.world.use_nodes=True
bg=scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.64,.78,.97,1);bg.inputs[1].default_value=.75
scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.003))
floor=bpy.context.object
m=bpy.data.materials.new('Floor');m.diffuse_color=(.31,.287,.25,1);floor.data.materials.append(m)
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object;sun.data.energy=3.7;sun.data.angle=.19;sun.data.color=(1,.89,.74)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object;cam.data.type='ORTHO'
for ob in parts:
 if ob.parent or len(args)>1 and ob.name not in args[1:]:continue
 for q in parts:q.hide_render=q!=ob and q.parent!=ob
 for s in ([-1] if ob.name in ('Goat','Barrel') else S):
  d=V((-s*.97,s*.84,.393)).normalized()
  if ob.name=='Excavator':d.x*=-1
  cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
  R=cam.rotation_euler.to_matrix()
  pts=[R.transposed()@(q.matrix_world@v.co) for q in parts if not q.hide_render for v in q.data.vertices]
  a,b=[V([func(p[i] for p in pts) for i in range(3)]) for func in [min,max]]
  cam.location=R@((a+b)/2)+d*19
  cam.data.ortho_scale=max((b-a).x,(b-a).y*16/9)*1.14
  sun.rotation_euler=V((-d.x*.62,-d.y,-1)).to_track_quat('-Z','Y').to_euler()
  scene.render.filepath=str(root/'renders'/(ob.name+('_front' if s<0 else '_rear')+'.png'))
  bpy.ops.render.render(write_still=True)



