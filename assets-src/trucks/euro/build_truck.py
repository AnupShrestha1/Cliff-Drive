"""Blender -b -t 4 --factory-startup --python-exit-code 1 -P build_truck.py
Optional arguments after -- : draft [samples] | model | render [samples] | all [samples] [shot names...]
"""
import bpy,os,sys,json,subprocess
from math import *
from mathutils import Vector as V,Matrix
from pathlib import Path
root=Path(__file__).resolve().parent
os.chdir(root)
sys.path.insert(0,str(root))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[0] if args else 'all'
if mode!='render' or not Path('signwork.jpg').exists():
    local=Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Python/Python310/python.exe'
    subprocess.run([str(local) if local.exists() else 'python','paint.py'],check=True)
layout=json.load(open('layout.json'))
UV_INSET=12
def uv_window(k,width,height):
    # Limit texel density on small parts, especially narrow bevels. Stretching
    # a full tile onto a few mm selects coarse mips even at close range.
    if k in ('plate','name','nav','dash','chev','head','grill','cloth','floor'):
        return 1.,1.
    _,_,w,h=layout.get(k,layout['dark'])
    return min(1,width*256/(w-2*UV_INSET)),min(1,height*256/(h-2*UV_INSET))

def cumulative(lengths):
    d=[0.]
    for length in lengths:d.append(d[-1]+length)
    return d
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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.39
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.14,.39),('body','Paint_Body',.23,.48),('art','Art',.04,.54),('steel','Steel',.51,.49),('dark','DarkMetal',.4,.54),('hub','Hub',.29,.42),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','d8e3ea',.85,.22);mat('in','Interior','434b54',0,.68)
    mat('glass','Glass','445765',.43,.131)
    mat('head','Lamp_Head','ffeece',.31,.23,tex=True,em=.045);mat('brake','Lamp_Brake','de1811',.25,.25,em=.24)
    mat('reverse','Lamp_Reverse','e5eef9',.15,.24,em=.22);mat('blink','Lamp_Indicator','ff8906',.17,.29,em=.26)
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
    def face(self,p,k,uv=None,smooth=False,window=None):
        a,b,w,h=layout.get(k,layout['dark'])
        mat=mats[k] if k in mats else mats['art']
        if mat not in self.mats:self.mats.append(mat)
        self.ids.append(self.mats.index(mat));self.smooth.append(smooth)
        inds=[]
        for q in p:
            key=tuple(round(i,6) for i in q)
            if key not in self.cache:self.cache[key]=len(self.v);self.v.append(self.R.transposed()@(V(q)-self.o))
            inds.append(self.cache[key])
        assert len(set(inds))==len(inds),(self.name,p)
        self.f.append(inds)
        if uv is None:
            uv=[(0,0),(1,0),(1,1),(0,1)][:len(p)]
            window=uv_window(k,(V(p[1])-V(p[0])).length,(V(p[-1])-V(p[0])).length)
        du,dv=window or (1.,1.)
        for u,v in uv:
            u=.5+(u-.5)*du
            v=.5+(v-.5)*dv
            self.uv.extend(((a+UV_INSET+u*(w-2*UV_INSET))/2048,
                            1-(b+h-UV_INSET-v*(h-2*UV_INSET))/2048))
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
    n,m=[ceil(i.length/.265) if grid else 1 for i in [u,v]]
    window=uv_window(k,u.length,v.length)
    for i in range(n):
        for j in range(m):
            uv=[((i+a)/n,(j+b)/m) for a,b in ((0,0),(1,0),(1,1),(0,1))]
            M.face([p+(a-.5)*u+(b-.5)*v for a,b in uv],k,[(1-a if flip else a,b) for a,b in uv],window=window)
def front(x,y,z,w,h,k,s=-1,grid=False,flip=False):patch((x,y,z),-s*w*X,h*Z,k,grid,flip)
def side(s,x,y,z,w,h,k,grid=False):patch((s*x,y,z),s*w*Y,h*Z,k,grid)
def box(p,d,k,b=0,g=False,R=None,finish=None,omit=()):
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
            if (i,s) in omit:pass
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
    path=profile+[profile[0]] if closed else profile
    dist_v=cumulative(dist(b,c) for b,c in zip(path,path[1:]))
    window=uv_window(k,tau*max(r for z,r in profile),dist_v[-1])
    for i in range(len(rings)-1+closed):
        b,c=rings[i],rings[(i+1)%len(rings)]
        v0,v1=dist_v[i]/dist_v[-1],dist_v[i+1]/dist_v[-1]
        for j in range(n):
            f=(j+1)%n
            M.face([b[j],b[f],c[f],c[j]],k,[(j/n,v0),((j+1)/n,v0),((j+1)/n,v1),(j/n,v1)],smooth,window)
    if caps:
        for ring,s in [(rings[0],-1),(rings[-1],1)]:
            diameter=2*profile[0 if s<0 else -1][1]
            M.face(ring[::s],k,[(.5+.49*cos(t*tau/n),.5+.49*sin(t*tau/n)) for t in list(range(n))[::s]],window=uv_window(k,diameter,diameter))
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
        c=p+(u*cos(j*pi/4+pi/8)+v*sin(j*pi/4+pi/8))*.124+a*(w-.018)
        rod(c,c+a*.04,.02,'dark',6)
        c=p+q*.193+a*(w-.064)
        rod(c,c+a*.018,.032,'4',8)
def wheels():
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.6,.45,1.62,2.79]):
            p=V((s*(.92 if i else 1.02),y,.52))
            name='Wheel_'+['F','R1','R2','R3'][i]+L
            if i>=2:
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
                        box(c+R@(Z*(sqrt(.52**2-.046**2)-.014)),(.191,.092,.028),'rubber',R=R)
                    rod(c-.135*a,c+.23*a,.29,'dark',16)
                ob=M.finish()



SIDES=[(1,'L'),(-1,'R')]

def loft(rows,k,n=4,grid=False,bottom=True,top=True):
    # Rounded horizontal sections (height, half width, front, back, corner radius, centre x).
    rings=[]
    nx,ny=[max(1,ceil(l/.25)) if grid else 1 for l in (max(r[1]*2 for r in rows),max(r[3]-r[2] for r in rows))]
    for z,w,f,b,r,*off in rows:
        ring=[]
        for i,(x,y) in enumerate([(w-r,f+r),(w-r,b-r),(r-w,b-r),(r-w,f+r)]):
            for j in range(n+1):
                a=(i-1+j/n)*pi/2
                ring.append(V((x+r*cos(a)+(off or [0])[0],y+r*sin(a),z)))
            for j in range(1,[ny,nx][i%2]):
                ring.append(ring[-1]+[Y*(b-f-2*r)/ny,-X*2*(w-r)/nx,-Y*(b-f-2*r)/ny,X*2*(w-r)/nx][i])
        rings.append(ring)
    # Unwrap the shell once along its perimeter. Use the same arc-length
    # coordinates for all rows, with one wrap on the rear face.
    count=len(rings[0])
    seam=2*n+ny+nx//2
    order=[(seam+j)%count for j in range(count+1)]
    u=cumulative(sum((ring[j]-ring[t]).length for ring in rings)/len(rings)
                 for j,t in zip(order,order[1:]))
    v=cumulative(sum((p-q).length for p,q in zip(a,b))/count for a,b in zip(rings,rings[1:]))
    window=uv_window(k,u[-1],v[-1])
    u=[p/u[-1] for p in u]
    v=[p/v[-1] for p in v]
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(len(a)):
            t=(j+1)%len(a)
            q=(j-seam)%count
            M.face([a[j],a[t],b[t],b[j]],k,[(u[q],v[i]),(u[q+1],v[i]),
                   (u[q+1],v[i+1]),(u[q],v[i+1])],True,window)
    for ring,s,show in [(rings[0],-1,bottom),(rings[-1],1,top)]:
        if not show:continue
        w=max(p.x for p in ring);l=min(p.x for p in ring)
        f=min(p.y for p in ring);b=max(p.y for p in ring)
        def cap(points):
            M.face(points[::s],k,[((p.x-l)/(w-l),(p.y-f)/(b-f)) for p in points[::s]],window=uv_window(k,w-l,b-f))
        if not grid:
            cap(ring)
            continue
        # Match the perimeter subdivisions across the cap for the dent solver.
        back=2*n+ny
        left=back+nx+n
        start=left+ny+n
        rows2=[[ring[(start+j)%len(ring)] for j in range(nx+1)]]
        for i in range(ny+1):
            a,bp=ring[left+ny-i],ring[n+i]
            rows2.append([V((p.x,a.y,p.z)) for p in rows2[0]])
        rows2.append([ring[back+nx-j] for j in range(nx+1)])
        for a,bp in zip(rows2,rows2[1:]):
            for j in range(nx):
                cap([a[j],a[j+1],bp[j+1],bp[j]])
        for i in range(ny):
            cap([rows2[i+1][-1],ring[n+i],ring[n+i+1],rows2[i+2][-1]])
            cap([ring[left+ny-i],rows2[i+1][0],rows2[i+2][0],ring[left+ny-i-1]])
        for i,j in [(0,0),(n+ny,ny),(back+nx,ny),(left+ny,0)]:
            center=rows2[j+1][-1 if i<back else 0]
            for a in range(i,i+n):cap([center,ring[a],ring[a+1]])

def body():
    Mesh('TipperBody',(0,3.45,1.15))
    box((0,1.2,1.296),(2.37,5.14,.108),'steel',.008,True,finish={(2,1):'floor'})
    box((0,-1.35,2),(2.38,.10,1.3),'dark',.005,True,finish={(1,1):'floor'})
    box((0,-1.366,2.632),(2.45,.128,.047),'rubber',.009,True)
    for x in [-1,-.5,0,.5,1]:
        box((x,-1.42,2),(.074,.044,1.23),'steel',.008)
    for y in [-1.22,-.89,-.18,.54,1.28,2.02,2.76,3.45]:
        box((0,y,1.19),(1.17,.099,.102),'dark')
    for s,L in SIDES:
        box((s*1.163,1.2,2),(.066,5,1.30),'body',.004,True,finish={(0,-s):'floor'})
        box((s*.43,1.185,1.182),(.135,5.07,.119),'dark',.007)
        rod((s*.32,3.45,1.15),(s*.584,3.45,1.15),.082,'steel',14)
        box((s*1.19,1.198,2.626),(.116,5.14,.062),'rubber',.009,True)
        box((s*1.191,1.2,1.304),(.105,5.17,.118),'hub',.01,True)
        side(s,1.245,1.2,1.3,5.09,.027,'2',True)
        for y in (-1.326,3.714):
            box((s*1.181,y,1.97),(.101,.076,1.29),'steel',.008,True)
            side(s,1.233,y,1.98,.025,1.19,'2',True)
        side(s,1.198,1.20,1.637,4.97,.034,'0',True)
        for j in range(1,8):
            y=-1.3+.625*j
            side(s,1.197,y,2,.008,1.22,'steel',True)
        for j in range(16):
            y=-1.144+.3125*j
            box((s*1.204,y,1.468),(.017,.042,.214),'rubber',omit=((0,-s),))
            box((s*1.221,y,1.42),(.036,.068,.088),'steel',.005,omit=((0,-s),))
            side(s,1.24,y,1.42,.05,.052,'dark')
            box((s*1.239,y,1.431),(.018,.044,.038),'hub')
            box((s*1.226,y,1.363),(.041,.043,.028),'dark',omit=((0,-s),))
        for y in [-1.176,.035,1.2,2.37,3.571]:
            box((s*1.241,y,1.289),(.018,.113,.041),'blink')
    body=M.finish()
    Mesh('Tailgate',(0,3.78,2.62))
    box((0,3.736,2),(2.26,.072,1.3),'body',.006,True,finish={(1,-1):'floor'})
    for z,k,h in [(1.414,'hub',.115),(2.614,'rubber',.077)]:
        box((0,3.78,z),(2.257,.053,h),k,.008,True)
    for z in (1.476,2.526):front(0,3.774,z,2.096,.029,'1',1,True)
    for s,L in SIDES:
        front(s*1.037,3.774,2,.03,1.06,'1',1,True)
        box((s*1.096,3.781,2.021),(.056,.034,1.126),'steel',.005,True)
        rod((s*.777,3.78,2.62),(s*1.228,3.78,2.62),.04,'dark',12)
        for x in (.86,1.158):rod((s*(x-.064),3.78,2.62),(s*(x+.064),3.78,2.62),.054,'hub',12)
        for z in (1.512,2.512):
            box((s*.86,3.797,z),(.096,.045,.22),'steel',.007)
            for dz in [-.051,.051]:rod((s*.86,3.82,z+dz),(s*.86,3.832,z+dz),.016,'chrome',6)
        rod((s*.75,3.817,1.424),(s*.982,3.817,1.424),.035,'dark')
    box((0,3.787,1.813),(1.942,.027,.218),'steel',.008,True)
    front(0,3.802,1.813,1.91,.193,'chev',1,True)
    gate=M.finish(body)
    Mesh('Ram',(0,-.89,.57))
    rod((0,-.89,.57),(0,-.89,.965),.149,'dark',16)
    rod((0,-.89,.965),(0,-.89,1.24),.108,'chrome',16)
    for z in (.586,.94,1.071):
        rod((0,-.89,z),(0,-.89,z+.043),.159 if z<1 else .12,'hub',16)
    return body,gate,M.finish()

def chassis():
    Mesh('Chassis')
    for y in (-3.485,-1.565,.03,1.008,2.188,3.45):
        box((0,y,.994),(.83,.117,.19),'dark')
    for y in (-2.60,.45,1.62,2.79):
        ax=.886 if y<0 else .637
        rod((-ax,y,.52),(ax,y,.52),.038 if y<0 else .08,'dark',12)
        if y<0:rod((-.542,y,.52),(.542,y,.52),.086,'steel',10)
        else:rod((0,y-.144,.52),(0,y+.144,.52),.207,'dark',12)
        for s,L in SIDES:
            for j in range(3):box((s*.419,y,.684+j*.036),(.105,.776+j*.11,.031),'dark' if j!=1 else 'steel')
            for t in [-1,1]:beam((s*.419,y+t*.436,.736),(s*.419,y+t*.5,.922),.073,.08,'dark')
    rod((.262,-2.61,.63),(.26,-.34,.58),.063,'steel')
    rod((.26,-.34,.58),(0,.428,.52),.064,'steel')
    rod((0,.45,.52),(0,2.79,.52),.071,'steel')
    rod((-.445,-.89,.57),(.445,-.89,.57),.085,'dark')
    box((0,-2.8,.865),(.73,1.265,.672),'dark',.06)
    for s,L in SIDES:
        box((s*.42,-.073,.982),(.152,7.23,.277),'dark',.009)
        box((s*.415,-.89,.739),(.094,.16,.4),'steel')
        box((s*.427,3.45,1.062),(.214,.233,.173),'dark',.019)
        # Fenders closely follow the full-bump arc
        profile=[(-.323,.528),(.325,.528),(.325,.541),(-.323,.541)]
        arc=cumulative(dist(a,b) for a,b in zip(profile,profile[1:]))
        arc=[d/arc[-1] for d in arc]
        for y in [.45,1.62,2.79]:
            for a in range(12):
                t=a*pi/12
                def f(x,r,u):return (s*(.922+x),y+r*cos(u),.70+r*sin(u))
                for j,((x,r),(xx,rr)) in enumerate(zip(profile,profile[1:])):
                    v0,v1=arc[j:j+2]
                    uv=[(a/12,v0),(a/12,v1),((a+1)/12,v1),((a+1)/12,v0)]
                    M.face([f(x,r,t),f(xx,rr,t),f(xx,rr,t+pi/12),f(x,r,t+pi/12)][::s],'rubber',uv[::s],smooth=x!=xx)
            for t in (-1,1):
                box((s*.913,y+t*.542,.613),(.645,.022,.18),'rubber')
            box((s*.816,y,1.234),(.66,.081,.013),'dark')
            # Guard stays outside the frame, between it and the inner sidewall
            box((s*.535,y,1.138),(.092,.094,.197),'dark')
        for y,t in [(-.115,-1),(3.355,1)]:
            box((s*.929,y,.499),(.622,.026,.559),'rubber',.007)
            front(s*.929,y+t*.015,.257,.555,.02,'5',t)
        box((s*.935,-2.018,.771),(.588,.028,.882),'rubber')
        for y in [-1.453,-.372]:
            box((s*1.067,y,.754),(.079,.079,.77),'dark')
            box((s*.763,y,1.087),(.679,.098,.08),'dark')
        # twin under-run beams with a pale aero skirt
        for z in (.408,.61):box((s*1.128,-.913,z),(.079,1.456,.115),'hub',.015)
        box((s*1.165,-.913,.831),(.125,1.46,.503),'3',.045,True)
        side(s,1.229,-.913,.702,1.317,.018,'steel',True)
        side(s,1.229,-.913,.958,1.314,.024,'2',True)
        side(s,1.231,-.708,.896,.098,.048,'blink')
        box((s*.421,3.525,.771),(.103,.113,.512),'dark',.009)
        box((s*.875,3.516,.865),(.091,.099,.352),'steel')
        box((s*.687,3.514,1.016),(.493,.082,.083),'dark')
    box((.803,-.917,.816),(.54,1.214,.592),'hub',.07)
    for y in (-1.326,-.498):box((.803,y,.816),(.553,.075,.606),'steel',.026)
    rod((.931,-1.159,1.1),(.931,-1.159,1.162),.079,'rubber',12)
    for z in [.605,.925]:rod((-.802,-1.43,z),(-.802,-.292,z),.154,'steel',14)
    rod((-.522,-1.54,.619),(-1.114,-1.54,.352),.074,'dark',14)
    rod((-1.108,-1.54,.355),(-1.226,-1.54,.301),.077,'steel',14)
    rod((-1.222,-1.54,.303),(-1.23,-1.54,.299),.06,'4',14)
    empty('Exhaust',(-1.23,-1.54,.299))
    box((0,3.535,.95),(.78,.121,.177),'steel',.014)
    box((0,3.611,.923),(.277,.123,.155),'dark',.013)
    lathe((0,3.704,.918),Z,[(.018*sin(i*tau/6),.089+.018*cos(i*tau/6)) for i in range(6)],16,'steel',True)
    for s,L in SIDES:
        for x in [.215,.303]:
            rod((s*x,3.59,.95),(s*x,3.61,.95),.023,'hub',6)
    box((0,3.571,.608),(2.373,.152,.255),'dark',.028)
    box((0,3.574,.402),(2.314,.151,.121),'hub',.014)
    front(0,3.65,.608,.584,.123,'plate',1)
    for s,L in SIDES:
        box((s*.902,3.653,.622),(.494,.065,.166),'rubber',.017)
        for x,w,k in [(.744,.116,'reverse'),(.91,.196,'brake'),(1.068,.092,'blink')]:
            box((s*x,3.69,.62),(w,.04,.113),k,.01)
        front(s*.908,3.712,.62,.17,.012,'1',1)
        front(s*.759,3.651,.406,.695,.037,'1',1)
        empty('Lamp_T'+L,(s*.91,3.715,.62))
    M.finish()



def ribbon(rows,k,n=10,curve=0):
    # frontal patch. Each row gives z, depth, half width, upward sweep and centre x.
    window=uv_window(k,max(2*r[2] for r in rows),sum(dist(a[:2],b[:2]) for a,b in zip(rows,rows[1:])))
    for j,(r,t) in enumerate(zip(rows,rows[1:])):
        for i in range(n):
            pts=[];uv=[]
            for a,b in [(0,0),(1,0),(1,1),(0,1)]:
                z,y,w,d,x=(r,t)[b]
                u=2*(i+a)/n-1
                pts.append((x+w*u,y+curve*u*u,z+d*u**4))
                uv.append(((i+a)/n,(j+b)/(len(rows)-1)))
            M.face(pts,k,uv,True,window)
            if k=='grill' or (k=='dark' and n==8):
                # Return the grille and apron edges into the sheet metal.
                for v,edge in enumerate((j==0,i==n-1,j==len(rows)-2,i==0)):
                    if edge:
                        a,b=map(V,(pts[v],pts[(v+1)%4]))
                        # Continue along each return strip instead of restarting at each edge.
                        u0,u1=uv[v][v%2],uv[(v+1)%4][v%2]
                        M.face([b,a,a+.083*Y,b+.083*Y],'dark',[(u1,0),(u0,0),(u0,1),(u1,1)],
                               window=uv_window('dark',1.8 if v%2==0 else .9,.083))
def vane(z,w,h,k='cab',sweep=.03,y=-3.956):
    ribbon([(z-h/2-.007,y+.048,w-.045,sweep,0),(z-h/2,y+.009,w-.017,sweep,0),
            (z-h*.28,y,w,sweep,0),(z+h*.28,y,w+.014,sweep,0),
            (z+h*.5,y+.006,w+.02,sweep,0),(z+h*.5+.009,y+.056,w+.03,sweep,0)],k,10,.022)

def lens(x,y,z,r):
    pts=[(cos(j*tau/16),sin(j*tau/16)) for j in range(16)]
    M.face([(x+a*r,y,z+b*r) for a,b in pts],'head',[(.5+a*.5,.5+b*.5) for a,b in pts])
def bumper():
    Mesh('Bumper',(0,-3.873,.712))
    loft([(.328,1.143,-3.81,-3.21,.13),(.347,1.185,-3.881,-3.198,.144),
          (.393,1.214,-3.898,-3.19,.174),(.603,1.22,-3.907,-3.188,.169),
          (.821,1.222,-3.907,-3.19,.174),(.889,1.209,-3.88,-3.198,.17)],'cab',5,True)
    loft([(.293,1.127,-3.792,-3.233,.125),(.331,1.154,-3.83,-3.234,.137)],'rubber')
    vane(.504,.442,.084,'rubber',.008,-3.936)
    vane(.546,.415,.018,'steel',.009,-3.946)
    box((0,-3.907,.402),(.56,.044,.126),'rubber',.012)
    front(0,-3.932,.404,.525,.11,'plate',grid=True)
    ribbon([(.565,-3.926,.667,.012,0),(.627,-3.935,.706,.01,0),(.898,-3.918,.754,0,0)],'dark',8,.01)
    ribbon([(.581,-3.939,.637,.017,0),(.605,-3.951,.674,.022,0),(.636,-3.959,.685,.022,0),
            (.814,-3.957,.723,.017,0),(.853,-3.942,.725,.013,0),(.859,-3.92,.73,.014,0)],'cab',8,.011)
    for s,L in SIDES:
        loft([(.608,.174,-3.892,-3.711,.081,.948*s),(.635,.21,-3.915,-3.675,.095,.959*s),
              (.836,.216,-3.916,-3.673,.09,.969*s),(.872,.195,-3.877,-3.679,.086,.959*s)],'cab',4)
        # angled lens surround, projector pair, DRL and amber corner
        for y,w,h,k in [(-3.918,.206,.113,'rubber'),(-3.925,.19,.094,'steel'),(-3.93,.178,.08,'dark')]:
            ribbon([(.734-h,y,w-.034,0,s*.94),(.734+h-.036,y+.003,w,.018,s*.966),
                    (.734+h,y+.008,w-.013,.015,s*.976)],k,5,.006)
        for x,r in [(.87,.058),(.998,.047)]:
            rod((s*x,-3.926,.72),(s*x,-3.946,.72),r+.009,'chrome',16)
            lens(s*x,-3.947,.72,r)
        beam((s*.784,-3.943,.792),(s*1.126,-3.941,.822),.016,.016,'reverse')
        beam((s*1.087,-3.944,.674),(s*1.114,-3.944,.79),.048,.024,'blink')
        box((s*1.215,-3.644,.733),(.034,.145,.059),'blink',.008)
        for x,r in [(.882,.043),(1.01,.033)]:
            rod((s*x,-3.89,.505),(s*x,-3.914,.505),r+.011,'chrome',14)
            rod((s*x,-3.915,.505),(s*x,-3.922,.505),r,'dark',14)
            lens(x*s,-3.923,.505,r*.79)
        side(s,1.221,-3.546,.581,.316,.013,'steel')
        empty('Lamp_H'+L,(s*.87,-3.958,.72))
    M.finish()

def fascia():
    loft([(.891,1.197,-3.856,-3.461,.161),(.918,1.218,-3.878,-3.46,.168),
          (1.106,1.226,-3.885,-3.46,.177),(1.356,1.226,-3.885,-3.46,.174),
          (1.595,1.213,-3.879,-3.46,.179),(1.829,1.196,-3.855,-3.476,.172),
          (1.898,1.183,-3.823,-3.488,.151)],'cab',5,True)
    # air intakes and swept ribs
    ribbon([(.878,-3.91,.72,.024,0),(.948,-3.913,.769,.035,0),
            (1.142,-3.916,.803,.04,0),(1.34,-3.919,.843,.048,0),
            (1.513,-3.916,.892,.058,0),(1.666,-3.911,.956,.052,0),
            (1.766,-3.903,.999,.011,0)],'grill',12,.022)
    for i in range(4):
        z=1.012+.158*i
        vane(z-.067,.71+.038*i,.019,'dark',.031,-3.933)
        vane(z,.745+.042*i,.054,'cab',.04)
    vane(1.692,.686,.109,'cab',.012)
    vane(.898,.755,.044,'cab',.012)
    for s,L in SIDES:
        # forward corner wind guides
        loft([(.91,.192,-3.89,-3.65,.073,s*.982),
              (.957,.219,-3.946,-3.636,.119,s*.989),
              (1.151,.218,-3.943,-3.633,.116,s*.998),
              (1.358,.199,-3.933,-3.641,.12,s*1.022),
              (1.541,.171,-3.92,-3.65,.119,s*1.045),
              (1.687,.127,-3.88,-3.655,.092,s*1.067),
              (1.762,.078,-3.827,-3.669,.068,s*1.089)],'cab',6,False)
        box((1.216*s,-3.63,1.04),(.032,.153,.074),'rubber',.012)
    vane(1.823,1.041,.044,'cab',.002,-3.889)


def wind(x,z):
    return V((x,-3.884+.156*(z-1.889)+.099*(x/1.1)**4,z))
def cabin():
    Mesh('Cab')
    fascia()
    box((0,-2.698,1.281),(2.375,1.873,.065),'dark',.012,True)
    box((0,-1.803,2.074),(2.372,.122,1.618),'cab',.029,True)
    for x in [-.95,-.63,-.32,0,.32,.63,.95]:
        box((x,-1.732,2.127),(.089,.034,1.266),'cab',.012,omit=((1,-1),))
    for z in [1.472,2.786]:
        box((0,-1.727,z),(2.123,.044,.088),'cab',.014)
    # roof crown and rearward-rising aero fairing
    loft([(2.746,1.162,-3.716,-1.772,.138),(2.793,1.201,-3.745,-1.752,.164),
          (2.907,1.203,-3.726,-1.761,.173),(3.003,1.17,-3.658,-1.783,.188),
          (3.051,1.113,-3.561,-1.813,.199),(3.068,1.026,-3.473,-1.861,.217)],'cab',5,True)
    loft([(3.028,1.085,-3.47,-1.777,.202),(3.076,1.104,-3.441,-1.765,.211),
          (3.172,1.126,-3.281,-1.736,.225),(3.293,1.137,-3.021,-1.721,.256),
          (3.398,1.105,-2.67,-1.713,.243),(3.436,1.072,-2.39,-1.74,.224),
          (3.449,.996,-2.209,-1.766,.177)],'cab',6,True,False)
    # curved screen and visor
    for z in (1.9,2.767):
        for j in range(-6,6):
            a,b=[wind(i*1.10/6,z) for i in (j,j+1)]
            rod(a,b,.034,'rubber',8,cap=False)
    loft([(2.678,1.16,-3.898,-3.653,.085),(2.698,1.208,-3.927,-3.62,.102),
          (2.775,1.195,-3.898,-3.605,.1),(2.817,1.145,-3.849,-3.599,.094)],'4',4,True)
    patch((0,-3.915,2.74),X*.495,Z*.073+Y*.027,'name')
    for x in [-1.041,-.531,.531,1.041]:
        box((x,-3.904,2.784),(.142,.042,.052),'dark',.01)
        front(x,-3.927,2.783,.111,.027,'reverse')
    for s,L in SIDES:
        beam((s*1.106,-3.744,1.86),(s*1.107,-3.598,2.824),.151,.164,'cab',.031)
        beam((s*1.073,-3.79,1.883),(s*1.073,-3.653,2.78),.049,.059,'rubber')
        box((s*1.147,-1.973,2.09),(.122,.424,1.571),'cab',.032,True)
        box((s*1.155,-3.584,2.313),(.106,.145,.943),'cab',.021,True)
        beam((s*1.161,-3.317,3.008),(s*1.161,-2.014,3.008),.018,.013,'steel')
        box((s*1.205,-2.744,2.855),(.012,1.592,.014),'3')
        for z in (1.459,1.507):
            box((s*1.209,-1.966,z),(.012,.313,.021),'3',.004)
        # Soft trim and a grab handle on the cabin side of the A pillar.
        beam((s*1.066,-3.666,1.874),(s*1.069,-3.521,2.774),.128,.065,'in',.026)
        for z,y in [(2.018,-3.638),(2.463,-3.566)]:
            rod((s*1.049,y,z),(s*1.024,y+.107,z),.021,'rubber')
        rod((s*1.024,-3.531,2.018),(s*1.024,-3.459,2.463),.018,'rubber',10)
        # wipers
        p=wind(s*.956,1.904)-.05*Y
        rod(p,p+.089*Y,.029,'dark')
        rod(p,wind(s*.482,1.979)-.035*Y,.012,'dark')
        for i in range(3):
            def blade(j):return wind(s*(.074+.289*j),1.99-.017*j)-.021*Y
            rod(blade(i),blade(i+1),.013,'rubber',6)
        # lined arch, entry steps aft
        box((s*.915,-2.60,1.25),(.657,1.166,.043),'cab',.009,True)
        for t in [-1,1]:
            beam((s*1.183,-2.6+.384*t,1.247),(s*1.183,-2.6+.588*t,1.024),.108,.067,'cab',.012)
            box((s*1.154,-2.6+.59*t,1.004),(.161,.079,.483),'cab',.021,True)
            for x in [1.214,1.135]:
                M.face([(s*x,-2.6+t*y,z) for y,z in [(.342,1.25),(.572,1.016),(.572,1.25)]][::s*t*(1 if x>1.2 else -1)],'cab')
        box((s*1.136,-3.378,1.077),(.174,.4,.377),'cab',.025,True)
        box((s*.863,-1.808,.818),(.091,.361,.866),'dark',.01)
        box((s*1.049,-1.629,.811),(.402,.068,.891),'cab',.019,True)
        for z in [.412,.713,1.009]:
            box((s*1.058,-1.812,z),(.368,.332,.062),'hub',.013)
            for j in range(4):box((s*1.138,-1.924+j*.073,z+.034),(.164,.028,.009),'rubber')
        box((s*1.143,-1.856,1.179),(.156,.424,.126),'cab',.014)
        side(s,1.209,-1.976,1.637,.371,.034,'0')
        box((s*1.202,-1.837,2.259),(.024,.027,.981),'steel',.006)
    inside()
    M.finish()
    for s,L in SIDES:
        Mesh('Door_'+L,(s*1.191,-3.499,1.855))
        box((s*1.173,-2.849,1.628),(.109,1.317,.708),'cab',.021,True)
        box((s*1.166,-2.848,2.746),(.106,1.319,.135),'cab',.019,True)
        for y in [-3.454,-2.243]:
            box((s*1.168,y,2.332),(.103,.107,.751),'cab',.015,True)
        for y in [-3.39,-2.309]:box((s*1.17,y,2.331),(.082,.043,.714),'rubber',.007)
        for z in [1.995,2.668]:box((s*1.169,-2.85,z),(.084,1.105,.056),'rubber',.008)
        for y,t in [(-3.363,1),(-2.332,-1)]:
            beam((s*1.169,y,2.592),(s*1.169,y+t*.092,2.667),.075,.061,'rubber')
        side(s,1.229,-2.848,1.637,1.272,.034,'0',True)
        side(s,1.229,-2.848,1.378,1.243,.013,'3',True)
        box((s*1.229,-2.377,1.831),(.028,.19,.079),'steel',.012)
        box((s*1.241,-2.377,1.844),(.018,.156,.03),'cab',.009)
        box((s*1.11,-2.844,1.621),(.045,1.218,.6),'in',.016)
        box((s*1.064,-2.738,1.773),(.116,.714,.095),'rubber',.024)
        box((s*1.083,-2.927,1.876),(.049,.206,.039),'hub',.01)
        M.finish()
        Mesh('Mirror_'+L,(s*1.17,-3.573,2.57))
        for z in [1.995,2.574]:
            box((s*1.21,-3.575,z),(.093,.15,.101),'rubber',.016)
            rod((s*1.214,-3.573,z),(s*1.492,-3.743,z),.027,'dark')
        rod((s*1.492,-3.743,1.982),(s*1.492,-3.743,2.591),.026,'dark')
        for z,h in [(2.135,.187),(2.414,.354)]:
            x=s*1.49
            loft([(z-h*.5,.09,-3.783,-3.668,.039,x),(z-h*.5+.033,.134,-3.828,-3.631,.063,x),
                  (z+h*.5-.043,.134,-3.831,-3.631,.061,x),(z+h*.5,.106,-3.781,-3.653,.044,x)],'rubber',4)
            box((x,-3.634,z),(.21,.025,h-.064),'chrome',.011)
        M.finish()
    Mesh('Glass')
    for i in range(-8,8):
        x=i*1.1/8
        u0,u1=(i+8)/16,(i+9)/16
        M.face([wind(x,1.895),wind(x+1.1/8,1.895),wind(x+1.1/8,2.778),wind(x,2.778)],'glass',
               [(u0,0),(u1,0),(u1,1),(u0,1)],smooth=True)
    for s,L in SIDES:side(s,1.175,-2.849,2.329,1.095,.679,'glass')
    M.finish()


eye=V((.555,-2.455,2.45))
hub=V((.555,-3.024,1.775))
angle=.865
def inside():
    box((0,-2.724,2.786),(2.239,1.831,.081),'in',.026)
    box((0,-1.865,2.062),(2.229,.048,1.422),'in')
    box((0,-2.031,1.796),(2.206,.302,.094),'cloth',.03)
    box((0,-3.597,1.661),(2.21,.405,.425),'in',.046)
    box((0,-3.806,1.888),(2.117,.073,.046),'rubber',.008)
    box((0,-3.593,1.857),(2.188,.498,.091),'rubber',.035)
    for s,L in SIDES:
        x=s*.555
        box((x,-2.478,1.454),(.431,.477,.263),'dark',.019)
        box((x,-2.482,1.642),(.576,.521,.167),'cloth',.048)
        box((x,-2.215,1.988),(.553,.168,.746),'cloth',.056,R=rot(-.103,'X'))
        box((x,-2.157,2.425),(.378,.169,.221),'rubber',.058)
        for t in [-1,1]:
            box((x+t*.244,-2.276,2.02),(.105,.174,.645),'in',.041,R=rot(-.103,'X'))
        box((x,-3.483,2.702),(.798,.145,.107),'in',.022)
        box((s*.963,-3.382,1.816),(.171,.096,.152),'dark',.017)
        for j in range(5):box((s*.963,-3.333,1.772+j*.023),(.145,.017,.009),'steel')
    for x in [.421,.593,.74]:
        beam((x,-3.546,1.546),(x,-3.32,1.383),.031,.026,'steel')
        box((x,-3.311,1.393),(.089,.031,.102),'rubber',.006,R=rot(-.349,'X'))
    box((-.579,-3.39,1.668),(.577,.042,.28),'dark',.018)
    box((-.565,-3.362,1.779),(.17,.026,.029),'hub',.007)
    box((-.59,-3.344,1.841),(.521,.021,.016),'hub',.005)
    box((-.584,-3.335,1.858),(.521,.008,.005),'0')
    for x in [.348,.756]:
        box((x,-3.346,1.766),(.137,.109,.101),'rubber',.014)
        for t in [-1,1]:
            box((x+t*.03,-3.285,1.776),(.046,.021,.061),'in',.006)
            box((x+t*.03,-3.273,1.789),(.021,.005,.006),'2')
    box((.55,-3.428,1.98),(.68,.241,.268),'rubber',.047)
    box((.55,-3.314,1.996),(.613,.04,.232),'steel',.015)
    front(.55,-3.292,1.997,.596,.214,'dash',1)
    box((.55,-3.36,2.123),(.698,.181,.036),'in',.018)
    box((-.032,-3.357,1.67),(.476,.319,.416),'in',.037)
    R=rot(-.29,'Z')@rot(.31,'X')
    def pt(x,y,z):return V((-.049,-3.116,1.855))+R@V((x,y,z))
    box(pt(0,-.092,-.063),(.459,.182,.414),'in',.025,R=R)
    box(pt(0,.006,-.209),(.453,.033,.135),'dark',.012,R=R)
    box(pt(0,0,0),(.467,.137,.276),'rubber',.025,R=R)
    patch(pt(0,.073,0),R@(-.386*X),R@(.211*Z),'nav')
    for s,L in SIDES:
        box(pt(s*.201,.068,0),(.005,.004,.198),'steel',R=R)
        for j in range(4):
            box(pt(s*.213,.064,.07-.045*j),(.012,.011,.012),'3',R=R)
    for i in range(3):
        x=(i-1)*.132
        rod(pt(x,-.109,-.202),pt(x,.045,-.202),.052,'steel',14)
        rod(pt(x,.02,-.202),pt(x,.068,-.202),.044,'rubber',14)
        box(pt(x,.069,-.179),(.006,.006,.023),'6',R=R)
    for x in [-.067,.067]:
        lathe((x,-2.711,1.54),Z,[(-.004,.055),(.011,.055),(.011,.047),(-.002,.047)],16,'steel',True)
        rod((x,-2.711,1.54),(x,-2.711,1.543),.047,'4',16)
    box((0,-2.814,1.427),(.392,.878,.228),'dark',.036)
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.49,hub,.062,'dark',14)
    for s,L in SIDES:
        c=hub-axis*.106
        rod(c,c+s*.309*X,.013,'in')
        rod(c+s*.235*X,c+s*.326*X,.023,'rubber')
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.022*sin(i*tau/8),.226+.022*cos(i*tau/8)) for i in range(8)],36,'rubber',True)
    for t in [.18,pi-.18,pi*.5]:
        beam(pt(0,0),pt(.234*cos(t),.234*sin(t)),.055,.036,'in',.009)
        beam(pt(.079*cos(t),.079*sin(t),.021),pt(.197*cos(t),.197*sin(t),.021),.022,.008,'steel')
    box(hub,(.234,.169,.038),'steel',.015,R=R)
    box(pt(0,0,.012),(.226,.158,.074),'rubber',.025,R=R)
    for i in [-1,1]:
        box(pt(i*.152,.026,.026),(.058,.061,.025),'dark',.008,R=R)
        for j in [-1,0,1]:box(pt(i*.152,.026+j*.013,.04),(.021,.004,.003),'2',R=R)
    M.finish()

def export():
    path=str(root/'truck.glb')
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (3 if mode=='draft' else 9)
    scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=55 if mode=='draft' else 100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.world=bpy.data.worlds.new('Haze')
    scene.world.use_nodes=True
    bg=scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.56,.741,1,1)
    bg.inputs[1].default_value=.65
    bpy.ops.object.light_add(type='AREA',location=(0,-2.626,2.741))
    fill=bpy.context.object;fill.data.shape='DISK';fill.data.size=1.31;fill.data.energy=24
    fill.data.color=(1,.891,.767)
    fill.rotation_euler=V((0,-.854,-1)).to_track_quat('-Z','Y').to_euler()
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    # Soft outdoor cyclorama, kept out of the saved asset and the GLB.
    geom=bpy.data.meshes.new('Sweep')
    rings=[(13,-.002)]+[(13+7*sin(pi*i/32),6.998-7*cos(pi*i/32)) for i in range(1,17)]+[(20,46)]
    pts=[(r*cos(j*tau/64),r*sin(j*tau/64),h) for r,h in rings for j in range(64)]
    fs=[list(range(64))]+[(i*64+j,i*64+64+j,i*64+64+(j+1)%64,i*64+(j+1)%64) for i in range(len(rings)-1) for j in range(64)]
    geom.from_pydata(pts,[],fs)
    for f in geom.polygons:f.use_smooth=True
    floor=bpy.data.objects.new('Sweep',geom);scene.collection.objects.link(floor)
    floor.visible_shadow=False
    m=bpy.data.materials.new('Yard');m.use_nodes=True;m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.127,.157,.186,1);floor.data.materials.append(m)
    # Sky reflection above the studio horizon, outside the camera field.
    bpy.ops.mesh.primitive_plane_add(size=2,location=(0,-10,5.66))
    card=bpy.context.object
    card.scale=(13,1.862,1)
    card.rotation_euler.x=1.29
    card.visible_camera=False;card.visible_shadow=False;card.visible_diffuse=False
    sky=bpy.data.materials.new('Sky');sky.use_nodes=True
    sb=sky.node_tree.nodes['Principled BSDF']
    sb.inputs['Emission Color'].default_value=(.7,.816,.976,1)
    sb.inputs['Emission Strength'].default_value=1.1
    card.data.materials.append(sky)
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=4.1;sun.data.angle=.24;sun.data.color=(1,.943,.875)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.42,-11.849,2.84),(0,-.65,1.5),51),
        ('rear34',(-7.4,10.7,4.797),(0,.466,1.39),44),
        ('side_left',(12,-.08,1.858),(0,-.08,1.66),45),
        ('roof',(3.58,-6.98,4.62),(0,-2.86,2.78),52),
        ('front',(0,-11.45,1.242),(0,-3.432,1.692),38),
        ('rear',(0,11.67,2.65),(0,3.2,1.57),45),
        ('cab_inside',eye,(.302,-3.927,1.832),14),
        ('tipped',(12.144,5.769,5.937),(0,1.01,2.951),32)]
    for name,p,t,lens in shots:
        if args[2:] and name not in args[2:]:continue
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.657
            v=b.location+rot(-pi/4,'X')@(V((0,-.89,1.24))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.67
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        sun.rotation_euler=V((-1.1 if p[0]>=0 else 1.1,-.51 if p[1]>=0 else .51,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=28 if name=='cab_inside' else 10
        scene.view_settings.exposure=.88 if name=='cab_inside' else .12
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
print('Total',sum(len(o.data.loop_triangles) for o in parts),flush=True)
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

