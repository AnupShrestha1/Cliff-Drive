"""Checks a finished truck.glb against the sizes the game's physics uses.
blender -b -t 4 --factory-startup --python-exit-code 1 -P check.py -- <truck id>
"""
import bpy, json, math, struct, sys
import numpy as np
from pathlib import Path
root=Path(__file__).resolve().parent
which=sys.argv[sys.argv.index('--')+1]
S=json.loads((root/'specs.json').read_text())[which]
path=root/which/'truck.glb'
bad=[]
def need(ok,what):
    if not ok:bad.append(what);print('FAIL',what,flush=True)
def near(a,b,tol,what):need(np.max(np.abs(np.asarray(a,float)-np.asarray(b,float)))<=tol,f'{what}: {np.round(a,3)} expected {np.round(b,3)} +/-{tol}')
wheels={'Wheel_'+w['name']:((w['x'],-w['z'],S['R']),w['steer'],g) for w,g in zip(S['wheels'],S['grip'])}
empties=set('Truck Lamp_HL Lamp_HR Lamp_TL Lamp_TR Cam_Driver Exhaust'.split())
meshes=set('Chassis Cab Door_L Door_R Mirror_L Mirror_R Bumper Glass SteeringWheel TipperBody Tailgate Ram'.split())|set(wheels)
known=set('Paint_Cab Paint_Body Art Steel DarkMetal Rubber Hub Chrome Interior Fabric Glass Lamp_Head Lamp_Brake Lamp_Reverse Lamp_Indicator Tassel Garland'.split())
must=known-{'Tassel','Garland','Art','Fabric'}
data=path.read_bytes();n=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+n])
need(len(data)<=4_000_000,f'file size {len(data)} over 4 MB')
need(not any('draco' in k or 'meshopt' in k for k in doc.get('extensionsUsed',[])),'compressed')
need(all('bufferView' in i for i in doc.get('images',[])),'textures must be embedded')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path));bpy.context.view_layer.update()
ob={o.name:o for o in bpy.context.scene.objects}
need(set(ob)==empties|meshes,f'objects differ: {sorted(set(ob)^(empties|meshes))}')
mats={m.name for m in bpy.data.materials if m.users}
need(must<=mats<=known,f'materials: missing {sorted(must-mats)} unknown {sorted(mats-known)}')
for img in bpy.data.images:
    if img.type=='IMAGE':need(max(img.size)<=2048,f'{img.name} is {tuple(img.size)}')
geom={}
for k,o in ob.items():
    par='TipperBody' if k=='Tailgate' else None if k=='Truck' else 'Truck'
    need((o.parent.name if o.parent else None)==par,f'{k} parent')
    near(o.scale,(1,1,1),1e-4,k+' scale')
    if o.type!='MESH':continue
    need(bool(o.data.uv_layers.active),k+' has no uv')
    p=np.array([o.matrix_world@v.co for v in o.data.vertices]);o.data.calc_loop_triangles()
    geom[k]=p[np.array([tuple(t.vertices) for t in o.data.loop_triangles])]
if bad:sys.exit('CHECK FAILED '+which)
total=sum(map(len,geom.values()));print(which,len(data),'bytes',total,'triangles',flush=True)
need(28000<=total<=60000,f'{total} triangles')
B=S['bed'];hy,hz=S['hinge'];at=lambda k:ob[k].matrix_world.translation
near(at('Truck'),(0,0,0),1e-4,'Truck')
near(at('TipperBody'),(0,-hz,hy),1e-3,'TipperBody hinge')
near(at('Tailgate'),(0,-B['z0']+.08,B['y1']-.03),.02,'Tailgate top hinge')
r=at('Ram');need(abs(r.x)<.01 and -B['z1']<r.y<-B['z1']+1.6 and .3<r.z<.9,f'Ram foot {tuple(r)}')
for s,t in ((1,'L'),(-1,'R')):
    x,y,z=S['door'];q=geom['Door_'+t].reshape(-1,3);near((q.min(0)+q.max(0))/2,(s*x,-z,y),.3,'Door_'+t+' centre')
    x,y,z=S['mirror'];q=geom['Mirror_'+t].reshape(-1,3);near((q.min(0)+q.max(0))/2,(s*x,-z,y),.3,'Mirror_'+t+' centre')
    need(s*at('Lamp_H'+t).x>.4 and at('Lamp_H'+t).y<-S['front']+.8,'Lamp_H'+t)
c=at('Cam_Driver');need(.25<abs(c.x)<.75,'Cam_Driver x');need(2.2<c.z<2.65,f'Cam_Driver height {c.z:.2f}')
allv=np.concatenate([g.reshape(-1,3) for k,g in geom.items() if not k.startswith('Mirror')])
near(allv[:,1].min(),-S['front'],.14,'front end');near(allv[:,1].max(),-S['back'],.16,'tail end')
wide=max(1.262,max(w['x'] for w in S['wheels'])+.335) # the bed, or the mudguards of a wide axle
need(1.2<=np.abs(allv[:,0]).max()<=wide,f'half width {np.abs(allv[:,0]).max():.3f}')
need(allv[:,2].min()>-.002,'something is below the ground')
for k,(p,_,_) in wheels.items():
    near(at(k),p,1e-3,k+' centre');q=geom[k].reshape(-1,3)-np.array(p);near(np.linalg.norm(q[:,1:],axis=1).max(),S['R'],.004,k+' radius')
# the game repaints these two rectangles of the texture, so all painted metal must sample only from them
for name,(x,y,w,h) in {'Paint_Cab':(0,1290,484,368),'Paint_Body':(492,1290,484,368)}.items():
    lo=np.array([x,2048-y-h])/2048;hi=np.array([x+w,2048-y])/2048;out=0
    for k in geom:
        me=ob[k].data;uv=me.uv_layers.active.data
        for i,m in enumerate(me.materials):
            if m.name!=name:continue
            for f in me.polygons:
                if f.material_index!=i:continue
                for li in f.loop_indices:
                    u=uv[li].uv
                    if not(lo[0]-.001<=u.x<=hi[0]+.001 and lo[1]-.001<=u.y<=hi[1]+.001):out+=1
    need(out==0,f'{name}: {out} uv corners outside its rectangle')
def clip(poly,planes):
    for nrm,d in planes:
        if not len(poly):return poly
        v=poly@nrm-d
        if v.max()<=0:continue
        if v.min()>0:return []
        out=[]
        for i,b in enumerate(poly):
            a=poly[i-1];da,db=v[i-1],v[i]
            if (da>0)!=(db>0):out.append(a+(b-a)*(da/(da-db)))
            if db<=0:out.append(b)
        poly=np.array(out)
    return poly
def broad(t,lo,hi):return t[np.all((t.max(1)>=lo)&(t.min(1)<=hi),axis=1)]
# inside of the bed: empty, with flat walls and floor
lo=np.array([-B['x'],-B['z1'],B['y0']])+.002;hi=np.array([B['x'],-B['z0'],B['y1']])-.002
planes=list(zip(np.eye(3),hi))+list(zip(-np.eye(3),-lo))
for k,t in geom.items():
    for tri in broad(t,lo,hi):
        if len(clip(tri,planes)):need(False,f'{k} pokes into the load space');break
L=B['z1']-B['z0'];H=B['y1']-B['y0'];W=2*B['x'];shell=np.concatenate([geom['TipperBody'],geom['Tailgate']])
for ax,e,area in [(0,-B['x'],L*H),(0,B['x'],L*H),(1,-B['z1'],W*H),(1,-B['z0'],W*H),(2,B['y0'],W*L)]:
    t=shell[np.all(abs(shell[:,:,ax]-e)<.002,axis=1)]
    got=sum(np.linalg.norm(np.cross(b-a,c-a))/2 for a,b,c in t);need(got>.95*area,f'bed wall on axis {ax} at {e}: {got:.2f} of {area:.2f} m2')
# room for the wheels to steer and bounce
fixed=np.concatenate([t for k,t in geom.items() if k not in wheels]);owner=np.concatenate([[k]*len(t) for k,t in geom.items() if k not in wheels])
for k,(p,st,g) in wheels.items():
    half=g if g<.25 else .30;R=S['R']
    pl=[(np.array([s,0.,0.]),half) for s in (-1,1)]
    for i in range(48):
        a=i*math.tau/48;pl.append((np.array([0.,math.cos(a),math.sin(a)]),R+max(0,.18*math.sin(a))))
    t=broad(fixed,np.array(p)-[R+.08,R+.08,R],np.array(p)+[R+.08,R+.08,R+.19])-np.array(p);hit=None;who=set()
    near_=np.all((fixed.max(1)>=np.array(p)-[R+.08,R+.08,R])&(fixed.min(1)<=np.array(p)+[R+.08,R+.08,R+.19]),axis=1);names=owner[near_]
    for deg in range(-38,39,2) if st else [0]:
        a=math.radians(deg);cc,ss=math.cos(a),math.sin(a);l=t@np.array([[cc,-ss,0],[ss,cc,0],[0,0,1]])
        for j,tri in enumerate(l):
            if (tri.max(0)<[-half,-R,-R]).any() or (tri.min(0)>[half,R,R+.18]).any():continue
            q=clip(tri,pl)
            if len(q) and not all(y*y+max(z*z,(z-.18)**2)<.28**2 for x,y,z in q):hit=deg;who.add((str(names[j]),)+tuple(np.round(t[j].mean(0)+np.array(p),2).tolist()));
            if len(who)>5:break
        if hit is not None:break
    need(hit is None,f'{k} rubs the bodywork at {hit} degrees: {sorted(who)}')
if bad:sys.exit(f'CHECK FAILED {which}: {len(bad)} problems')
print('PASS',which)
