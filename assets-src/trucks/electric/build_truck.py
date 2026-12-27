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
    if k in ('plate','sign','tail','bolt','nav','dash','chev','head','grill','cloth','floor'):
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
            m.surface_render_method='BLENDED';bs.inputs['Alpha'].default_value=.49
            m.use_backface_culling=False
        else:m.use_backface_culling=True
    for k,name,metal,rough in [('cab','Paint_Cab',.24,.28),('body','Paint_Body',.35,.39),('art','Art',.04,.54),('steel','Steel',.51,.49),('dark','DarkMetal',.4,.54),('hub','Hub',.29,.42),('rubber','Rubber',0,.85),('cloth','Fabric',0,.91)]:
        mat(k,name,metal=metal,rough=rough,tex=True)
    mat('chrome','Chrome','d8e3ea',.85,.22);mat('in','Interior','434b54',0,.68)
    mat('glass','Glass','223f51',.43,.131)
    mat('head','Lamp_Head','e8faff',.18,.18,tex=True,em=1.55);mat('brake','Lamp_Brake','de1811',.25,.25,em=.24)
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
    lathe(p,a,[(-w,.29),(w,.29),(w+.01,.303),(w+.021,.291),(w+.02,.263),(w+.005,.242),(w+.001,.147),(w-.02,.139)],n,'steel',caps=True)
    lathe(p,a,[(w-.006,.244),(w+.014,.23),(w+.033,.161),(w+.034,.139),(w+.024,.114),(w+.042,.087)],16,'hub',caps=True)
    if spare:return
    rod(p+a*(w+.039),p+a*(w+.054),.069,'steel',12)
    lathe(p,a,[(sidewall-.002,.42),(sidewall,.432),(sidewall-.007,.438)],n,'rubber')
    lathe(p,a,[(w+.001,.268),(w+.023,.268),(w+.023,.28)],n,'hub')
    for j in range(8):
        q=u*cos(j*pi/4)+v*sin(j*pi/4)
        c=p+(u*cos(j*pi/4+pi/8)+v*sin(j*pi/4+pi/8))*.115+a*(w+.022)
        rod(c,c+a*.018,.015,'dark',6)
        # Scalloped cooling ports around the convex aero cover.
        tangent=a.cross(q)
        M.face([p+a*(w+h)+q*r+tangent*b for h,r,b in [(.013,.243,-.063),(.013,.243,.061),(.027,.199,.046),(.027,.199,-.025)]],'4')
    lathe(p,a,[(w+.034,.141),(w+.036,.14),(w+.036,.134)],24,'steel')
def wheels():
    for s,L in [(1,'L'),(-1,'R')]:
        for i,y in enumerate([-2.60,1.28,2.65]):
            p=V((s*(.92 if i else 1.02),y,.52))
            name='Wheel_'+['F','R1','R2'][i]+L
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


# Sweep an ordered set of cross sections. UVs follow distance on both axes.
def skin(rows,k,s=1,smooth=True):
    n=len(rows[0]);m=len(rows)
    def lengths(a):
        return cumulative(sum(dist(p,q) for p,q in zip(i,j))/len(i) for i,j in zip(a,a[1:]))
    u=lengths(list(zip(*rows)));v=lengths(rows)
    win=uv_window(k,u[-1],v[-1])
    for j in range(m-1):
        for i in range(n-1):
            ij=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)][::s]
            M.face([rows[b][a] for a,b in ij],k,[(u[a]/u[-1],v[b]/v[-1]) for a,b in ij],smooth,win)
def disc(c,a,r,k,n=24):
    u=Z.cross(a).normalized();c=V(c)
    uv=[(cos(t*tau/n),sin(t*tau/n)) for t in range(n)]
    M.face([c+r*(u*x+Z*y) for x,y in uv],k,[(.5+x*.5,.5+y*.5) for x,y in uv])
def tube(pts,r,k,n=8):
    pts=list(map(V,pts));rings=[]
    for j,p in enumerate(pts):
        axis=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
        a=axis.cross(X if abs(axis.x)<.95 else Y).normalized()
        rings.append([p+r*(a*cos(i*tau/n)+axis.cross(a)*sin(i*tau/n)) for i in range(n+1)])
    skin(rings,k)
def seq(a,b,n):return [a+(b-a)*i/n for i in range(n+1)]
def body():
    Mesh('TipperBody',(0,3.35,1.15))
    box((0,1.362,1.297),(2.38,4.80,.106),'body',.005,True,finish={(2,1):'floor'})
    box((0,-.992,1.975),(2.31,.084,1.25),'body',.004,True,finish={(1,1):'floor'})
    box((0,-1.007,2.577),(2.43,.109,.062),'steel',.009,True)
    for x in [-1,-.5,0,.5,1]:
        box((x,-1.044,1.943),(.076,.039,1.20),'body',.009)
    for y in [-.91,-.53,.04,.66,1.28,1.96,2.65,3.35]:
        box((0,y,1.188),(1.17,.095,.112),'dark',.006)
    for s,L in SIDES:
        box((s*.445,1.30,1.185),(.145,4.65,.118),'dark',.009)
        rod((s*.32,3.35,1.15),(s*.583,3.35,1.15),.084,'steel',14)
        rod((s*.57,3.35,1.15),(s*.598,3.35,1.15),.054,'hub',8)
        # flat liner, separate rolled outer pressing
        box((s*1.159,1.35,1.975),(.058,4.78,1.25),'body',g=True,finish={(0,-s):'floor'},omit=((0,s),))
        profile=[(1.308,1.188),(1.399,1.21),(1.437,1.21),(1.464,1.186),(1.50,1.186),
                 (1.547,1.21),(1.633,1.21),(1.68,1.188),(1.911,1.188),(2.13,1.188),
                 (2.389,1.188),(2.44,1.211),(2.523,1.211),(2.574,1.188)]
        skin([[(s*x,y,z) for y in seq(-1.04,3.74,20)] for z,x in profile],'body',s)
        box((s*1.192,1.356,2.57),(.120,4.82,.074),'dark',.009,True)
        box((s*1.23,1.356,2.589),(.051,4.825,.03),'steel',.006)
        box((s*1.192,1.354,1.324),(.112,4.81,.133),'body',.011,True)
        side(s,1.249,1.36,1.368,4.68,.013,'5',True)
        side(s,1.212,1.35,1.568,4.65,.022,'0',True)
        for y in (-.99,3.695):
            box((s*1.208,y,1.962),(.082,.121,1.176),'body',.011,True)
            for z in (1.44,2.49):
                rod((s*1.247,y,z),(s*1.257,y,z),.018,'steel',6)
        for j in range(8):
            y=-.894+.641*j
            # short stamped stiffeners returning into the lower swage
            for z0,z1 in ((1.388,1.55),(1.588,1.704),(2.35,2.54)):
                beam((s*1.204,y,z0),(s*1.204,y+.048,z1),.04,.036,'body')
        box((s*1.205,1.367,2.035),(.041,4.296,.661),'dark',.012,True)
        side(s,1.227,1.367,2.035,4.267,.635,'sign',True)
        for y in [-.756,.306,1.367,2.428,3.49]:
            box((s*1.25,y,1.314),(.019,.113,.041),'blink')
    bed=M.finish()
    Mesh('Tailgate',(0,3.78,2.57))
    box((0,3.729,1.975),(2.258,.058,1.25),'body',.004,True,finish={(1,-1):'floor'})
    for z,k,h in [(1.39,'body',.125),(2.563,'dark',.073),(1.618,'body',.052),(2.381,'body',.052)]:
        box((0,3.769,z),(2.248,.046,h),k,.009,True)
    front(0,3.794,1.618,1.954,.018,'0',1,True)
    box((0,3.774,2.013),(1.958,.034,.411),'dark',.011,True)
    front(0,3.793,2.013,1.93,.386,'tail',1,True)
    for s,L in SIDES:
        box((s*1.057,3.766,1.997),(.114,.052,1.146),'body',.007,True)
        front(s*1.059,3.794,1.983,.019,.802,'1',1,True)
        front(s*.54,3.794,1.392,.812,.048,'1',1,True)
        rod((s*.769,3.774,2.57),(s*1.226,3.774,2.57),.026,'steel',12)
        for x in (.847,1.172):rod((s*(x-.065),3.764,2.57),(s*(x+.065),3.764,2.57),.036,'hub',12)
        for z in (1.459,2.477):
            box((s*.856,3.776,z),(.109,.034,.189),'steel',.008)
            for dz in [-.046,.046]:rod((s*.856,3.791,z+dz),(s*.856,3.80,z+dz),.016,'hub',6)
        rod((s*.777,3.772,1.365),(s*.965,3.772,1.365),.028,'dark')
    gate=M.finish(bed)
    Mesh('Ram',(0,-.53,.57))
    lathe((0,-.53,.57),Z,[(0,.143),(.337,.143),(.355,.122)],16,'dark',caps=True)
    for i in range(3):
        z=.92+i*.105
        rod((0,-.53,z),(0,-.53,z+.11),.118-i*.026,'chrome',16)
        rod((0,-.53,z-.029),(0,-.53,z+.011),.154-i*.03,'steel',16)
    return bed,gate,M.finish()

def packs(s):
    # Twin isolated packs, inset fin banks, pressure rails, loom and quick couplings
    box((s*.836,-.508,.795),(.65,2.172,.714),'dark',.039)
    for y in (-1.50,-.52,.49):
        box((s*.805,y,.493),(.719,.082,.116),'steel',.013)
        box((s*.524,y,.773),(.102,.095,.651),'steel')
    box((s*1.164,-.514,.786),(.056,2.123,.58),'4',.016)
    for j in range(4):
        y=-1.286+.512*j
        box((s*1.188,y,.744),(.046,.478,.373),'dark',.013)
        for i in range(9):
            box((s*1.213,y,.604+.035*i),(.02,.43,.012),'steel' if not i else '5',omit=((0,-s),))
        for t in [-1,1]:
            box((s*1.218,y+t*.213,.745),(.021,.018,.34),'dark')
    for j in range(2):
        y=-1.38+.15*j
        for t in [-1,1]:
            v=-.511+t*(.842-j*.126)
            rod((s*1.137,v,.958),(s*1.202,v,.958),.05,'steel',10)
            rod((s*1.192,v,.958),(s*1.226,v,.958),.036,'rubber',10)
        z=1.066-j*.062
        tube([(s*1.214,-.511+t*d,z+dz) for t,d,dz in [(-1,.842-j*.126,.953-z),(-1,.842-j*.126,-.028),(-1,.796-j*.126,0),(1,.796-j*.126,0),(1,.842-j*.126,-.028),(1,.842-j*.126,.953-z)]],.018,'1')
    for y in (-.96,-.09):
        box((s*1.217,y,1.037),(.057,.036,.142),'dark',.006)
    for z,h in ((.489,.144),(1.142,.114)):
        box((s*1.164,-.506,z),(.156,2.171,h),'dark',.032)
        side(s,1.244,-.509,z+.012,2.061,.021,'0' if z<1 else '5',True)
    # Cooling tower between the cab and tipping bulkhead
    box((s*.777,-1.345,1.862),(.815,.486,1.476),'dark',.053)
    box((s*1.161,-1.351,1.93),(.074,.491,1.388),'rubber',.026)
    side(s,1.20,-1.353,2.203,.414,.664,'grill')
    for j in range(10):
        box((s*1.205,-1.355,1.931+j*.063),(.039,.405,.019),'dark')
    box((s*1.17,-1.344,2.593),(.089,.409,.028),'0',.009)
    c=V((s*1.195,-1.355,1.583))
    lathe(c,s*X,[(0,.185),(.021,.185),(.029,.17),(.029,.156),(.023,.15)],32,'steel',caps=True)
    disc(c+s*.032*X,s*X,.163,'bolt',32)
    lathe(c,s*X,[(.025,.175),(.032,.175),(.032,.167)],32,'6')
    lathe(c,s*X,[(.031,.174),(.033,.174),(.033,.171)],32,'head')
    for j in range(4):side(s,1.201,-1.443+j*.059,1.338,.041,.014,'0' if j<3 else '5')

def chassis():
    Mesh('Chassis')
    empty('Exhaust',(-.45,3.50,.70))
    # Rear panel of the thermal module, exposed when tipping
    for s,L in SIDES:
        box((s*.778,-1.135,1.893),(.676,.048,1.174),'dark',.018)
        front(s*.778,-1.109,1.935,.581,.937,'grill',1)
        for j in range(8):
            box((s*.778,-1.105,1.512+.113*j),(.57,.025,.025),'steel')
        tube([(s*.281,-1.146,2.152),(s*.281,-1.125,2.152),(s*.281,-1.121,1.449),
              (s*.218,-1.121,1.38),(s*.212,-1.121,1.07)],.023,'1')
        for z in (1.14,1.789,2.142):
            box((s*.273,-1.148,z),(.123,.102,.073),'rubber',.011)
    for y in (-3.48,-1.56,.05,1.008,2.188,3.38):
        box((0,y,.985),(.83,.117,.19),'dark')
    for y in (-2.6,1.28,2.65):
        ax=.886 if y<0 else .637
        rod((-ax,y,.52),(ax,y,.52),.038 if y<0 else .087,'dark',12)
        if y<0:rod((-.542,y,.52),(.542,y,.52),.086,'steel',10)
        else:
            lathe((0,y,.52),X,[(-.34,.141),(-.238,.207),(.238,.207),(.34,.141)],16,'dark',caps=True)
            for x in (-.236,.236):rod((x-.026,y,.52),(x+.026,y,.52),.214,'steel',16)
        for s,L in SIDES:
            for j in range(3):box((s*.419,y,.684+j*.036),(.105,.776+j*.11,.031),'dark' if j!=1 else 'steel')
            for t in [-1,1]:beam((s*.419,y+t*.436,.736),(s*.419,y+t*.5,.922),.073,.08,'dark')
    rod((-.445,-.53,.57),(.445,-.53,.57),.085,'dark')
    box((0,-2.8,.865),(.73,1.265,.672),'dark',.06)
    box((0,-1.378,1.803),(1.16,.436,1.377),'dark',.043)
    for s,L in SIDES:
        box((s*.42,-.073,.982),(.152,7.23,.277),'dark',.009)
        box((s*.415,-.53,.739),(.094,.16,.4),'steel')
        box((s*.427,3.35,1.062),(.214,.233,.173),'dark',.019)
        for y in [1.28,2.65]:
            profile=[(-.323,.528),(.325,.528),(.325,.541),(-.323,.541)]
            skin([[(s*(.922+x),y+r*cos(t),.70+r*sin(t)) for t in seq(0,pi,16)] for x,r in profile],'rubber',s)
            # Folded external hem and radial stiffening on the wheel covers
            skin([[(s*x,y+r*cos(t),.7+min(.552,r)*sin(t)) for t in seq(0,pi,16)]
                for x,r in [(1.224,.533),(1.245,.531),(1.251,.537),(1.251,.557),(1.226,.562),(1.222,.539)]],'dark',s)
            for t in (-1,1):
                box((s*1.234,y+t*.543,.611),(.036,.035,.191),'dark',.007)
                box((s*.913,y+t*.542,.613),(.645,.022,.18),'rubber')
                beam((s*.529,y+t*.477,1.04),(s*.951,y+t*.526,.918),.046,.046,'dark')
            box((s*.816,y,1.234),(.66,.081,.013),'dark')
            box((s*.535,y,1.138),(.092,.094,.197),'dark')
        for y,t in [(.719,-1),(3.213,1)]:
            box((s*.929,y,.48),(.622,.026,.551),'rubber',.007)
            front(s*.929,y+t*.015,.249,.555,.018,'5',t)
            for x in (.69,.93,1.17):rod((s*x,y,.667),(s*x,y+t*.023,.667),.017,'steel',6)
        box((s*.935,-2.018,.771),(.588,.028,.882),'rubber')
        packs(s)
        for x in (.424,.882):
            box((s*x,3.549,.819),(.099,.119,.525),'dark',.009)
            beam((s*x,3.532,.894),(s*x,3.702,.558),.087,.067,'steel')
        box((s*.655,3.54,1.006),(.551,.115,.118),'dark',.01)
    box((0,3.56,.968),(1.01,.149,.185),'steel',.014)
    box((0,3.647,.933),(.277,.123,.155),'dark',.013)
    lathe((0,3.702,.918),Z,[(.018*sin(i*tau/6),.078+.018*cos(i*tau/6)) for i in range(6)],16,'steel',True)
    box((0,3.652,.588),(2.406,.202,.265),'dark',.032)
    box((0,3.641,.453),(2.307,.161,.069),'steel',.016)
    front(0,3.756,.595,.588,.125,'plate',1)
    for s,L in SIDES:
        front(s*.485,3.755,.594,.309,.083,'chev',1,flip=s<0)
        box((s*.919,3.746,.611),(.505,.085,.182),'rubber',.023)
        for x,w,k in [(.75,.095,'reverse'),(1.094,.088,'blink')]:
            box((s*x,3.789,.61),(w,.022,.095),k,.007)
        for j in range(5):
            box((s*(.828+.049*j),3.788,.611),(.037,.022,.105),'brake')
        front(s*.921,3.79,.674,.421,.011,'brake',1)
        empty('Lamp_T'+L,(s*.92,3.81,.62))
    M.finish()

# Continuous bow across the nose, round corners into the door shut lines.
def nose(x,z,f=-3.907,w=1.226,r=.266,h=.036):
    c=w-r
    return V((x,f+h*min(1,(x/c)**2)+r-sqrt(max(0,r*r-max(0,abs(x)-c)**2)),z))
def prow(rows,k,back,cap=True):
    rings=[]
    for z,f,w,r in rows:
        c=w-r
        q=[nose(x,z,f,w,r) for x in seq(0,c,5)]
        q.extend([nose(c+r*sin(t),z,f,w,r) for t in seq(0,pi/2,6)[1:]])
        q.append(V((w,back,z)))
        rings.append([V((-v.x,v.y,v.z)) for v in q[:0:-1]]+q)
    skin(rings,k)
    if cap:
        for pts,s in [(rings[0],-1),(rings[-1],1)]:
            f=pts[12].y;w=pts[-1].x
            # Bridge each bow segment to a corresponding point at the rear.
            for p,q in zip(pts[1:-2],pts[2:-1]):
                ring=[p,q,V((q.x,back,q.z)),V((p.x,back,p.z))]
                mid=[(v+u)*.5 for v,u in zip(ring[:2],ring[:1:-1])]
                for strip in [ring[:2]+mid[::-1],mid+ring[2:]]:
                    M.face(strip[::s],k,[((v.x/w+1)*.5,(v.y-f)/(back-f)) for v in strip[::s]])
    skin([[(x,back,r[-1].z) for x in seq(r[-1].x,-r[-1].x,10)] for r in rings],k)
def lampband():
    # Lenses follow the bow all the way round to the corner repeaters.
    def row(z,d,sweep=0,stop=6):
        a=[nose(x,z+sweep*(x/.96)**4)-d*Y for x in seq(0,.96,5)]
        a+=[V((.96+(.266+d)*sin(t),-3.605-(.266+d)*cos(t),z+sweep+.039*sin(t))) for t in seq(0,pi/2,6)[1:stop+1]]
        return [V((-p.x,p.y,p.z)) for p in a[:0:-1]]+a
    skin([row(*v) for v in [(1.136,.001,.013),(1.146,.019,.013),(1.217,.018,.013),(1.227,.001,.013)]],'4')
    skin([row(*v) for v in [(1.16,.02,.013),(1.166,.027,.013),(1.197,.027,.013),(1.201,.019,.013)]],'head')
    for s,L in SIDES:
        def wing(z,x0,x1,d):
            return [nose(s*x,z+.026*((x-.70)/.43)**2)-d*Y for x in seq(x0,x1,9)]
        skin([wing(*v) for v in [(.98,.78,1.119,.003),(.996,.748,1.137,.013),(1.148,.648,1.16,.012),(1.16,.645,1.161,.004)]],'4',s)
        for j in range(6):
            x=.774+.057*j
            skin([wing(1.038,x,x+.043,.019)[::3],wing(1.109,x-.009,x+.039,.019)[::3]],'head',s)
        skin([wing(1.012,.761,1.108,.017),wing(1.021,.754,1.112,.017)],'chrome',s)
        side(s,1.229,-3.505,1.115,.14,.038,'blink')
        empty('Lamp_H'+L,(s*.9,-3.96,1.10))

def bumper():
    Mesh('Bumper',(0,-3.871,.686))
    prow([(.327,-3.755,1.11,.23),(.36,-3.81,1.157,.253),(.437,-3.866,1.204,.267),
          (.625,-3.902,1.226,.266),(.824,-3.902,1.226,.266),(.879,-3.879,1.208,.258)],'dark',-3.188)
    loft([(.297,1.094,-3.759,-3.227,.194),(.321,1.15,-3.805,-3.211,.221),(.391,1.156,-3.82,-3.212,.222)],'rubber',4,True,top=False)
    # painted shoulder, downturned at the corners
    for s,L in SIDES:
        def sweep(z,a,b,y,curve=0):
            return [(s*x,y+.046*x*x+max(0,x-.94)**2*1.7,z+curve*((x-a)/(b-a))**3) for x in seq(a,b,7)]
        skin([sweep(*r) for r in [(.656,0,.919,-3.89,-.08),(.679,0,.945,-3.936,-.082),
             (.825,0,1.003,-3.936,-.008),(.869,0,1.024,-3.897,.002)]],'cab',s)
        skin([sweep(*r) for r in [(.5,.955,1.081,-3.91),(.58,.97,1.119,-3.94),
             (.829,1.03,1.149,-3.934),(.85,1.027,1.142,-3.91)]],'4',s)
        for j in range(3):
            x=.995+j*.016
            skin([sweep(.569+.088*j,x,x+.083,-3.945),sweep(.59+.088*j,x+.006,x+.089,-3.946)],'steel',s)
        skin([sweep(*r) for r in [(.409,.699,1.103,-3.856),(.44,.758,1.151,-3.897),
              (.484,.876,1.179,-3.917),(.506,.919,1.156,-3.871)]],'cab',s)
        box((s*.718,-3.865,.543),(.262,.084,.081),'rubber',.021)
        front(s*.718,-3.909,.546,.176,.021,'head')
        box((s*1.224,-3.434,.668),(.019,.223,.037),'blink',.007)
    loft([(.354,.557,-3.856,-3.759,.042),(.38,.617,-3.892,-3.721,.059),(.432,.668,-3.909,-3.712,.059),
          (.444,.657,-3.896,-3.723,.057)],'steel',3,True)
    box((0,-3.91,.563),(.662,.078,.172),'4',.024,True)
    front(0,-3.95,.564,.601,.128,'plate',grid=True)
    M.finish()

def wind(x,z):
    return V((x,-3.841+.314*(z-1.828)+.041*(x/1.10)**2+.089*(x/1.10)**6,z))
def fascia():
    prow([(.872,-3.864,1.2,.236),(.898,-3.899,1.222,.26),(.95,-3.907,1.226,.266),
          (1.155,-3.907,1.226,.266),(1.282,-3.907,1.226,.266),(1.323,-3.887,1.226,.268),
          (1.49,-3.871,1.222,.268),(1.688,-3.865,1.217,.267),(1.809,-3.85,1.204,.262),
          (1.852,-3.816,1.196,.241)],'cab',-3.392)
    lampband()
    # Fine service-panel shut line, returning around both cowl corners
    skin([([V((-p.x,p.y,p.z)) for p in row[:0:-1]]+row) for row in [
        [nose(x,z,-3.900,1.226,.267) for x in seq(0,.959,5)]+
        [V((.959+.272*sin(t),-3.594-.272*cos(t),z)) for t in seq(0,pi/2,6)[1:]]
        for z in (1.319,1.328)]],'dark')
    for s,L in SIDES:
        box((s*1.225,-3.498,1.324),(.012,.207,.01),'dark')
        side(s,1.228,-3.506,1.417,.107,.013,'steel')
    # swept cowl and black ceramic border
    # Corner marker lenses in the crown
    for x in (-.971,-.523,.523,.971):
        box((x,-3.591,2.856),(.106,.032,.036),'dark',.008)
        front(x,-3.608,2.856,.078,.016,'reverse')
    for z,h in ((1.867,.068),(2.827,.086)):
        skin([[wind(x,zz)-.009*Y for x in seq(-1.1,1.1,18)] for zz in (z-h/2,z+h/2)],'4')
    for s,L in SIDES:
        for i in range(2):
            x=s*(1.049+i*.033)
            skin([[wind(q,z)-.007*Y for q in (x,x+s*.033)] for z in seq(1.823,2.836,5)],'4',s)
        p=wind(s*.92,1.856)-.04*Y
        rod(p,p+.094*Y,.029,'dark')
        rod(p,wind(s*.468,1.917)-.046*Y,.012,'dark')
        tube([wind(s*(.048+.218*j),1.923-.011*j)-.027*Y for j in range(5)],.013,'rubber',6)

def window_y(z):return -3.521+.314*(z-1.83)
def arch(s):
    # Front wheel, swept envelope with steering and suspension at full bump.
    rows=[]
    for x,r in ((.60,.568),(1.257,.568),(1.271,.576),(1.271,.596),(1.255,.612),(1.188,.638)):
        rows.append([(s*x,-2.6-r*cos(a),.695+r*sin(a)) for a in seq(0,pi,18)])
    skin(rows[:2],'rubber',s)
    skin(rows[1:],'cab',s)
    for t in [-1,1]:
        ys=[.04,.195,.347,.445,.522,.568,.59,.601,.605,.626]
        def low(y):return .695+sqrt(max(.001,.61**2-y*y))
        skin([[(s*1.202,-2.6+t*y,low(y)) for y in ys],[(s*1.202,-2.6+t*y,1.339) for y in ys]],'cab',s*t,False)
    box((s*1.107,-3.292,1.105),(.236,.266,.483),'cab',.019,True)
    box((s*.863,-1.806,.804),(.091,.367,.862),'dark',.011)
    box((s*1.041,-1.64,.848),(.398,.062,.909),'cab',.018,True)
    for z in [.41,.701,.986]:
        box((s*1.054,-1.815,z),(.374,.346,.058),'steel',.013)
        for j in range(4):box((s*1.138,-1.925+j*.073,z+.031),(.161,.028,.009),'rubber')
    box((s*1.133,-1.851,1.214),(.174,.433,.193),'cab',.021)
def door(s,L):
    Mesh('Door_'+L,(s*1.216,-3.39,1.838))
    loft([(1.313,.045,-3.377,-2.049,.022,s*1.164),(1.335,.068,-3.379,-2.038,.026,s*1.164),
          (1.392,.072,-3.379,-2.037,.026,s*1.164),(1.436,.059,-3.379,-2.037,.024,s*1.164),
          (1.636,.058,-3.379,-2.037,.024,s*1.164),(1.834,.056,-3.379,-2.037,.026,s*1.164),
          (1.867,.049,-3.373,-2.042,.024,s*1.164)],'cab',3,True)
    box((s*1.213,-2.216,1.754),(.032,.236,.066),'4',.014)
    box((s*1.224,-2.216,1.757),(.015,.193,.033),'steel',.006)
    rod((s*1.213,-2.743,1.624),(s*1.229,-2.743,1.624),.157,'dark',32)
    disc((s*1.231,-2.743,1.624),s*X,.149,'bolt',32)
    box((s*1.159,-2.089,2.341),(.101,.127,1.004),'4',.012,True)
    box((s*1.158,-2.695,1.876),(.115,1.471,.061),'4',.012,True)
    box((s*1.154,-2.601,2.79),(.109,1.182,.11),'4',.012,True)
    beam((s*1.16,-3.442,1.87),(s*1.16,-3.147,2.806),.11,.083,'4',.013)
    for z in (1.91,2.737):
        y=window_y(z)+.119
        end=-2.239 if z>2 else -2.138
        box((s*1.184,(y+end)/2,z),(.042,end-y,.022),'steel')
    beam((s*1.17,-2.275,2.779),(s*1.17,-2.113,2.617),.084,.088,'4')
    box((s*1.106,-2.712,1.613),(.055,1.241,.494),'in',.025)
    box((s*1.068,-2.725,1.727),(.046,1.178,.174),'3',.022)
    box((s*1.036,-2.677,1.653),(.131,.817,.086),'rubber',.026)
    box((s*1.03,-2.954,1.757),(.039,.179,.046),'steel',.01)
    M.finish()
    Mesh('Mirror_'+L,(s*1.182,-3.391,2.55))
    box((s*1.201,-3.341,2.53),(.09,.107,.105),'rubber',.017)
    beam((s*1.2,-3.341,2.53),(s*1.494,-3.665,2.517),.061,.075,'dark',.018)
    x=s*1.493
    loft([(2.063,.065,-3.721,-3.575,.044,x),(2.09,.102,-3.771,-3.536,.061,x),
          (2.181,.122,-3.792,-3.534,.069,x),(2.471,.122,-3.804,-3.536,.072,x),
          (2.542,.104,-3.773,-3.561,.052,x),(2.562,.067,-3.739,-3.594,.042,x)],'4',4)
    loft([(2.233,.113,-3.787,-3.66,.051,x),(2.263,.12,-3.81,-3.64,.064,x),
          (2.464,.118,-3.815,-3.645,.064,x),(2.518,.088,-3.79,-3.663,.051,x)],'cab',4)
    front(x,-3.813,2.28,.128,.018,'blink')
    for z,h in ((2.154,.107),(2.369,.279)):box((x,-3.54,z),(.185,.029,h),'chrome',.012)
    M.finish()

def cabin():
    Mesh('Cab')
    fascia()
    box((0,-2.57,1.295),(2.355,1.826,.105),'dark',.009,True)
    box((0,-1.709,2.046),(2.36,.142,1.54),'cab',.032,True)
    for s,L in SIDES:
        arch(s)
        box((s*1.143,-1.839,2.049),(.143,.381,1.494),'cab',.027,True)
        box((s*1.207,-1.85,2.345),(.028,.361,.983),'4',.011,True)
        for j in range(4):side(s,1.223,-1.859,1.974+.044*j,.251,.014,'5')
        box((s*1.208,-1.849,1.37),(.042,.365,.079),'cab',.011)
        # raked A pillar sweeps from the windshield all the way to the side glass
        rings=[]
        for z in seq(1.805,2.846,5):
            y=window_y(z)
            rings.append([(s*x,y+d,z) for x,d in [(1.057,-.225),(1.122,-.18),(1.178,-.116),(1.205,-.044),(1.21,.096),(1.102,.116),(1.034,-.169),(1.057,-.225)]])
        skin(rings,'4',s)
        beam((s*1.073,-3.574,1.839),(s*1.073,-3.26,2.837),.135,.111,'3',.026)
        for z in [1.973,2.369]:
            y=window_y(z)
            rod((s*1.06,y-.034,z),(s*1.026,y+.088,z),.019,'in')
        rod((s*1.026,window_y(1.973)+.088,1.973),(s*1.026,window_y(2.369)+.088,2.369),.016,'steel',10)
    loft([(2.777,1.195,-3.559,-1.65,.219),(2.817,1.219,-3.602,-1.643,.213),
          (2.94,1.217,-3.581,-1.64,.211),(3.012,1.185,-3.516,-1.639,.229),
          (3.057,1.105,-3.383,-1.663,.238),(3.065,1.023,-3.261,-1.684,.25)],'cab',5,True)
    loft([(3.012,1.107,-3.367,-1.687,.247),(3.062,1.114,-3.251,-1.645,.257),
          (3.157,1.109,-3.014,-1.608,.256),(3.242,1.088,-2.68,-1.581,.269),
          (3.285,1.034,-2.355,-1.612,.258),(3.30,.947,-2.189,-1.679,.206)],'cab',6,True,False)
    inside()
    M.finish()
    for s,L in SIDES:door(s,L)
    Mesh('Glass')
    skin([[wind(x,z) for x in seq(-1.1,1.1,18)] for z in seq(1.82,2.842,5)],'glass')
    for s,L in SIDES:
        skin([[(s*1.167,y,z) for y in seq(window_y(z)+.076,-2.116,6)] for z in seq(1.874,2.796,4)],'glass',s)
    M.finish()
eye=V((.5,-2.45,2.42))
hub=V((.5,-3.20,1.8))
angle=.81

def inside():
    box((0,-2.567,2.802),(2.244,1.695,.078),'3',.028)
    box((0,-1.796,2.061),(2.222,.07,1.44),'in',.018)
    box((0,-3.503,1.639),(2.219,.358,.446),'in',.05)
    box((0,-3.509,1.843),(2.251,.355,.093),'rubber',.037)
    box((0,-3.716,1.844),(1.986,.181,.084),'rubber',.04)
    for s,L in SIDES:
        box((s*1.157,-3.383,1.577),(.084,.073,.526),'rubber',.009)
        box((s*1.155,-2.03,1.574),(.079,.067,.528),'rubber',.009)
        box((s*1.158,-2.714,1.326),(.073,1.343,.05),'rubber',.01)
    box((0,-3.344,1.783),(2.204,.075,.089),'2',.016)
    front(0,-3.304,1.803,2.14,.011,'0',1)
    for s,L in SIDES:
        x=s*.5
        box((x,-2.459,1.452),(.44,.479,.208),'dark',.023)
        box((x,-2.431,1.628),(.57,.579,.171),'cloth',.047)
        box((x,-2.123,2.022),(.513,.178,.781),'cloth',.059,R=rot(-.13,'X'))
        box((x,-2.054,2.474),(.363,.188,.248),'in',.061)
        for t in [-1,1]:
            box((x+t*.232,-2.18,2.034),(.111,.217,.699),'3',.043,R=rot(-.13,'X'))
            beam((x+t*.196,-2.308,1.775),(x+t*.196,-2.223,2.336),.009,.01,'0')
            box((x+t*.253,-2.46,1.669),(.096,.516,.148),'3',.039)
        box((x,-3.257,2.736),(.854,.22,.067),'3',.02)
        box((s*.962,-3.299,1.803),(.191,.096,.176),'dark',.022)
        for j in range(5):box((s*.962,-3.247,1.755+j*.025),(.149,.019,.01),'steel')
    for x in [.363,.647]:
        beam((x,-3.524,1.531),(x,-3.297,1.391),.031,.026,'steel')
        box((x,-3.294,1.402),(.094,.04,.109),'rubber',.009,R=rot(-.349,'X'))
    box((-.579,-3.318,1.593),(.604,.054,.231),'3',.018)
    box((-.565,-3.286,1.652),(.17,.026,.023),'steel',.007)
    R=rot(.165,'X')
    c=V((.5,-3.47,2.044))
    box((.5,-3.49,1.913),(.618,.137,.084),'rubber',.021)
    for i in [-1,1]:
        box((.5+i*.243,-3.441,1.915),(.019,.015,.047),'steel',.004)
    box(c,(.765,.078,.266),'4',.024,R=R)
    patch(c+R@Y*.041,-.711*X,R@Z*.223,'dash')
    box((-.073,-3.301,1.65),(.382,.211,.383),'in',.048)
    R=rot(-.45,'Z')@rot(.337,'X')
    def pt(x,y,z):return V((-.109,-3.126,1.925))+R@V((x,y,z))
    box(pt(0,0,0),(.495,.082,.268),'4',.022,R=R)
    patch(pt(0,.043,0),R@(-.457*X),R@(.229*Z),'nav')
    box(pt(0,-.073,-.121),(.324,.113,.186),'in',.021,R=R)
    box(pt(0,0,-.182),(.431,.061,.078),'rubber',.015,R=R)
    for i in [-1,1]:
        rod(pt(i*.174,.006,-.182),pt(i*.174,.047,-.182),.034,'steel',16)
        rod(pt(i*.174,.043,-.182),pt(i*.174,.054,-.182),.03,'4',16)
        box(pt(i*.174,.056,-.161),(.004,.004,.011),'6',R=R)
    for i in range(-2,3):box(pt(i*.051,.036,-.182),(.033,.008,.016),'1' if i==0 else '5',R=R)
    box((0,-2.752,1.461),(.386,.855,.216),'in',.044)
    box((0,-2.945,1.579),(.344,.271,.045),'rubber',.016)
    for x in [-.073,.073]:
        lathe((x,-2.739,1.568),Z,[(-.004,.058),(.01,.058),(.01,.048),(-.002,.048)],16,'steel',True)
        rod((x,-2.739,1.568),(x,-2.739,1.571),.048,'4',16)
    for i in range(3):
        box((-.105+i*.046,-2.939,1.608),(.034,.125,.014),'steel' if i!=1 else '0',.005)
    rod((.091,-2.947,1.589),(.091,-2.947,1.646),.057,'steel',16)
    rod((.091,-2.947,1.645),(.091,-2.947,1.653),.052,'4',16)
    box((.091,-2.978,1.656),(.008,.026,.003),'0')
    axis=rot(-angle,'X')@Z
    rod(hub-axis*.49,hub,.059,'dark',14)
    for s,L in SIDES:
        c=hub-axis*.106
        rod(c,c+s*.269*X,.013,'in')
        rod(c+s*.215*X,c+s*.277*X,.022,'rubber')
def steering():
    empty('Cam_Driver',eye)
    R=rot(-angle,'X');Mesh('SteeringWheel',hub,R)
    def pt(x,y,z=0):return hub+R@V((x,y,z))
    lathe(hub,R@Z,[(.019*sin(i*tau/8),.218+.019*cos(i*tau/8)) for i in range(8)],40,'rubber',True)
    for s,L in SIDES:
        beam(pt(.056*s,.012),pt(.21*s,.026),.058,.031,'in',.009)
        beam(pt(.053*s,.051),pt(.099*s,.191),.022,.017,'steel',.004)
        box(pt(s*.144,.021,.018),(.069,.062,.019),'4',.008,R=R)
        for j in [-1,0,1]:box(pt(s*.144,.021+j*.014,.029),(.027,.004,.003),'2',R=R)
    box(hub,(.214,.146,.046),'hub',.019,R=R)
    box(pt(0,0,.012),(.206,.139,.069),'rubber',.031,R=R)
    for s,L in SIDES:
        beam(pt(.054*s,.046,.019),pt(.093*s,.181,.019),.009,.011,'0')
    for i in range(-6,7):
        box(pt(i*.009,.043,.045),(.006,.002,.002),'3',R=R)
    box(pt(0,-.218,.001),(.015,.039,.037),'0',.006,R=R)
    M.finish()

def export():
    path=str(root/'truck.glb')
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_image_format='AUTO',export_apply=False,export_yup=True)
    print(path,os.path.getsize(path),flush=True)
def render(b,g,r):
    Path('renders').mkdir(exist_ok=True)
    scene.render.engine='CYCLES';scene.cycles.device='CPU'
    scene.cycles.samples=int(args[1]) if len(args)>1 else (3 if mode=='draft' else 9)
    scene.cycles.max_bounces=4;scene.cycles.use_denoising=True
    scene.cycles.transparent_max_bounces=6
    scene.render.resolution_x=1280;scene.render.resolution_y=720
    scene.render.resolution_percentage=50 if mode=='draft' else 100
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
    m=bpy.data.materials.new('Yard');m.use_nodes=True;m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.218,.249,.271,1);floor.data.materials.append(m)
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
    bpy.ops.object.light_add(type='AREA',location=(-5,1,4.3))
    soft=bpy.context.object;soft.data.shape='RECTANGLE';soft.data.size=7;soft.data.size_y=1.6;soft.data.energy=220
    soft.rotation_euler=V((4,-2,-4)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object;sun.data.energy=3.7;sun.data.angle=.24;sun.data.color=(1,.943,.875)
    bpy.ops.object.camera_add()
    cam=bpy.context.object;scene.camera=cam;cam.data.clip_start=.025
    shots=[
        ('front34',(8.42,-11.849,3.29),(0,-.72,1.5),56),
        ('rear34',(-7.4,10.7,4.797),(0,.55,1.45),48),
        ('side_left',(12,-.08,1.858),(0,-.08,1.66),45),
        ('cab_game',(.5,-4.05,2.4),(.5,-5.05,2.4-tan(radians(14))),18/tan(radians(47.5))),
        ('front',(0,-11.45,1.242),(0,-3.432,1.635),41),
        ('rear',(0,11.67,2.65),(0,3.2,1.625),47),
        ('cab_inside',eye,(.175,-3.972,1.795),15),
        ('tipped',(12.144,5.769,5.937),(0,.6,2.67),38)]
    for name,p,t,lens in shots:
        if args[2:] and name not in args[2:]:continue
        # With two overlapping alpha panes, stochastic normals behind the
        # windscreen can leave a grainy patch in an otherwise smooth reflection.
        if name=='front34' and mode!='draft':
            scene.cycles.samples=max(16,scene.cycles.samples)
            scene.cycles.denoising_input_passes='RGB'
        if name=='tipped':
            b.rotation_euler.x=-pi/4;g.rotation_euler.x=pi*.407
            v=b.location+rot(-pi/4,'X')@(V((0,-.53,1.24))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/.67
        cam.location=p;cam.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        # The two specified angles differ very slightly from square-pixel 16:9.
        scene.render.pixel_aspect_y=(16/9*tan(radians(32))/tan(radians(47.5)) if name=='cab_game' else 1)
        sun.rotation_euler=V((-1.1 if p[0]>=0 else 1.1,-.51 if p[1]>=0 else .51,-1)).to_track_quat('-Z','Y').to_euler()
        fill.data.energy=28 if name=='cab_inside' else 10
        scene.view_settings.exposure=.94 if name=='cab_inside' else .34
        scene.render.filepath=str(root/'renders'/(name+'.png'))
        bpy.ops.render.render(write_still=True)
        if name=='front34' and mode!='draft':
            scene.cycles.samples=int(args[1]) if len(args)>1 else 9
            scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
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

