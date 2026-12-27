"""Shared tools for build_truck.py in twelve/ and dumper/: meshes, tyres, lofts, export and pictures. Taken from Astra's Electric Tipper.
A builder sets `root` (its own folder) and runs this file with exec. SH moves everything that is drawn, so a cab can be written in one place and set down in another."""
import bpy,os,sys,json,subprocess
from math import *
from mathutils import Vector as V,Matrix
from pathlib import Path
os.chdir(root)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[0] if args else 'all'
if mode!='render' or not Path('signwork.jpg').exists():
    local=Path(os.environ.get('LOCALAPPDATA',''))/'Programs/Python/Python310/python.exe'
    subprocess.run([str(local) if local.exists() else 'python','paint.py'],check=True)
layout=json.load(open('layout.json'))
UV_INSET=12
FULL={'plate','sign','tail','dash','chev','head','grill','cloth','floor','name','num','badge','data'}
def uv_window(k,width,height):
    # Limit texel density on small parts, especially narrow bevels. Stretching
    # a full tile onto a few mm selects coarse mips even at close range.
    if k in FULL:
        return 1.,1.
    _,_,w,h=layout.get(k,layout['dark'])
    return min(1,width*256/(w-2*UV_INSET)),min(1,height*256/(h-2*UV_INSET))

def cumulative(lengths):
    d=[0.]
    for length in lengths:d.append(d[-1]+length)
    return d
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1));O=V((0,0,0));SH=V((0,0,0));SIDES=[(1,'L'),(-1,'R')]
def shift(y=0,z=0):
    global SH
    SH=V((0,y,z))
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
    ob=bpy.data.objects.new(name,None);scene.collection.objects.link(ob);ob.location=V(pos)+SH
    if parent:ob.parent=truck
    ob.empty_display_size=.085
    return ob
class Mesh:
    def __init__(self,name,origin=O,rotation=None):
        global M
        self.name=name;self.o=V(origin)+SH;self.R=rotation or Matrix.Identity(3)
        self.v=[];self.f=[];self.uv=[];self.ids=[];self.mats=[];self.smooth=[]
        self.cache={};self.bevels=[];M=self
    def face(self,p,k,uv=None,smooth=False,window=None):
        a,b,w,h=layout.get(k,layout['dark'])
        mat=mats[k] if k in mats else mats['art']
        if mat not in self.mats:self.mats.append(mat)
        self.ids.append(self.mats.index(mat));self.smooth.append(smooth)
        inds=[]
        for q in p:
            q=V(q)+SH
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
    if max(d)<.17 and not g:b=0        # small parts are too small to show a chamfer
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
    if b:M.bevels.append((start,len(M.f),M.R.transposed()@(p+SH-M.o),d,M.R.transposed()@R))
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
def tire(p,s,rear=False,R=.52,w=.145,lug=.022,blocks=24,rows=(-1,0,1),cap='steel'):
    """One tyre on its rim. Radii are for a 0.52 m tyre and grow with R; every tread corner lies exactly on R."""
    a=X*s;u=Y;v=a.cross(u);p=V(p);k=R/.52;n=24;t=R-lug
    lathe(p,a,[(-w,.287*k),(-w,.405*k),(.025-w,t-.018),(.05-w,t),(w-.05,t),(w-.016,t-.028),(w,.42*k),(w,.34*k),(w-.009,.284*k)],n,'rubber',True)
    long=tau*R/blocks*.36;each=w*2/len(rows)*.46
    for i in range(blocks):
        for j in rows:
            f=tau*(i+(.33*abs(j) if len(rows)>2 else .5*(j>0)))/blocks;q=u*cos(f)+v*sin(f);l=a.cross(q)
            pts=[p+a*(j*w*2/len(rows)+x*each)+q*(R-.002)+l*(y*long+x*j*.012) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
            for m in pts:
                d=m-p;d=d-a*d.dot(a);m+=d.normalized()*(R-d.length)
            pts.reverse();M.face(pts,'rubber')
            for h in range(4):
                c,e=pts[h-1],pts[h];M.face([c,c-(lug+.012)*q,e-(lug+.012)*q,e],'rubber')
    side_=w
    if rear:w-=.031
    lathe(p,a,[(-w,.29*k),(w,.29*k),(w+.01,.303*k),(w+.021,.291*k),(w+.02,.263*k),(w+.005,.242*k),(w+.001,.147*k),(w-.02,.139*k)],n,'hub',caps=True)
    lathe(p,a,[(w-.004,.215*k),(w+.012,.205*k),(w+.03,.15*k),(w+.032,.118*k),(w+.05,.108*k),(w+.066,.09*k),(w+.07,.04*k)],16,cap,caps=True)
    lathe(p,a,[(side_-.002,.42*k),(side_,.432*k),(side_-.007,.438*k)],n,'rubber')
    lathe(p,a,[(w+.001,.268*k),(w+.023,.268*k),(w+.023,.28*k)],n,'steel')
    for j in range(10):
        q=u*cos(j*tau/10)+v*sin(j*tau/10);rod(p+a*(w+.02)+q*.172*k,p+a*(w+.044)+q*.172*k,.014*k,'dark',6)
        if j%2:continue
        c=a.cross(q);M.face([p+a*(w+h)+q*r*k+c*b for h,r,b in [(.013,.238,-.042),(.013,.238,.042),(.019,.217,.034),(.019,.217,-.034)]],'dark')
def pair(p,s,R=.52,far=.165,w=.135,lug=.022,blocks=24,rows=(-1,0,1),cap='steel'):
    """Twin tyres: a full outer one and a plainer inner one."""
    a=s*X;tire(V(p)+a*far,s,True,R,w,lug,blocks,rows,cap);c=V(p)-far*a;t=R-lug
    lathe(c,a,[(-w,.54*R),(-w,.83*R),(.051-w,t),(w-.051,t),(w,.83*R),(w,.54*R)],24,'rubber',True)
    half=pi*R/blocks*.62
    for j in range(blocks):
        Q=rot(tau*j/blocks,'X');box(c+Q@(Z*(sqrt(R*R-half*half)-lug*.6)),(w*1.42,half*2,lug*1.2),'rubber',R=Q)
    rod(c-w*a,c+(far+.065)*a,.56*R,'dark',16)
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
# A gently bowed front, rounding into the sides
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
    bpy.ops.object.light_add(type='AREA',location=(0,eye.y-.18,eye.z+.32))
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
        ('cab_game',game,(game.x,game.y-1,game.z-tan(radians(14))),18/tan(radians(47.5))),
        ('front',(0,-11.45,1.242),(0,-3.432,1.635),41),
        ('rear',(0,11.67,2.65),(0,3.2,1.625),47),
        ('cab_inside',eye,look,15),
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
            v=b.location+rot(-pi/4,'X')@(V((0,ram[0],ram[2]))-b.location)-r.location
            r.rotation_euler=v.to_track_quat('Z','Y').to_euler();r.scale.z=v.length/(ram[2]-ram[1])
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
def finish_truck(b,g,r):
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
