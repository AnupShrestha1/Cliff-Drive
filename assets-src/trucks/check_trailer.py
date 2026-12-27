"""Checks a finished trailer against the sizes the game's physics uses.
blender -b -t 4 --factory-startup --python-exit-code 1 -P check_trailer.py -- hauler|euro|longnose
"""
import bpy, json, math, struct, sys
import numpy as np
from pathlib import Path
root=Path(__file__).resolve().parent
which=sys.argv[sys.argv.index('--')+1]
S=json.loads((root/'specs.json').read_text())['trailers'][which]
path=root/'trailers'/(which+'.glb')
bad=[]
def need(ok,what):
    if not ok:bad.append(what);print('FAIL',what,flush=True)
def near(a,b,tol,what):need(np.max(np.abs(np.asarray(a,float)-np.asarray(b,float)))<=tol,f'{what}: {np.round(a,3)} expected {np.round(b,3)} +/-{tol}')
wheels={'Wheel_'+w['name']:(w['x'],-w['z'],S['R']) for w in S['wheels']}
empties={'Trailer','Lamp_RL','Lamp_RR'}
meshes={'TrailerFrame','TrailerBody','Side_L','Side_R','Ram_A','Ram_B','FifthWheel'}|set(wheels)
known=set('Paint_Body Art Steel DarkMetal Rubber Hub Chrome Lamp_Brake Lamp_Reverse Lamp_Indicator'.split())
truck=(root/which/'truck.glb').read_bytes();tj=json.loads(truck[20:20+struct.unpack_from('<I',truck,12)[0]])
known&={m['name'] for m in tj['materials']} # the trailer is dressed in its truck's materials
must={'Paint_Body','Steel','DarkMetal','Rubber','Hub','Lamp_Brake','Lamp_Indicator'}
data=path.read_bytes();n=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+n])
need(len(data)<=2_000_000,f'file size {len(data)} over 2 MB')
need(not any('draco' in k or 'meshopt' in k for k in doc.get('extensionsUsed',[])),'compressed')
need(not doc.get('images'),'it should borrow the truck texture, not carry its own')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path));bpy.context.view_layer.update()
ob={o.name:o for o in bpy.context.scene.objects}
need(set(ob)==empties|meshes,f'objects differ: {sorted(set(ob)^(empties|meshes))}')
mats={m.name for m in bpy.data.materials if m.users}
need(must<=mats<=known,f'materials: missing {sorted(must-mats)} unknown {sorted(mats-known)}')
geom={}
for k,o in ob.items():
    par='TrailerBody' if k in('Side_L','Side_R') else None if k=='Trailer' else 'Trailer'
    need((o.parent.name if o.parent else None)==par,f'{k} parent')
    near(o.scale,(1,1,1),1e-4,k+' scale')
    if o.type!='MESH':continue
    need(bool(o.data.uv_layers.active),k+' has no uv')
    p=np.array([o.matrix_world@v.co for v in o.data.vertices]);o.data.calc_loop_triangles()
    geom[k]=p[np.array([tuple(t.vertices) for t in o.data.loop_triangles])]
if bad:sys.exit('CHECK FAILED '+which)
total=sum(map(len,geom.values()));print(which,len(data),'bytes',total,'triangles',flush=True)
need(8000<=total<=40000,f'{total} triangles')
B=S['bed'];hx,hz=S['hinge'];at=lambda k:ob[k].matrix_world.translation
near(at('Trailer'),(0,0,0),1e-4,'Trailer')
near(at('TrailerBody'),(0,0,hz),1e-3,'TrailerBody origin')
near(at('FifthWheel'),(0,0,S['coupling']),1e-3,'FifthWheel origin')
for s,t in((1,'L'),(-1,'R')):
    a=at('Side_'+t);need(abs(a.x-s*(B['x']+.06))<.05 and abs(a.z-B['y1'])<.05,f'Side_{t} hinge {tuple(a)}')
    q=geom['Side_'+t].reshape(-1,3);need(s*q[:,0].min()>0 if s>0 else q[:,0].max()<0,'Side_'+t+' is on the wrong side')
for k in('Ram_A','Ram_B'):
    r=at(k);need(abs(r.x)<.01 and .6<r.z<1.15 and 2.9<r.y<-B['z0'],f'{k} foot {tuple(r)}')
body=np.concatenate([g.reshape(-1,3) for k,g in geom.items() if k!='FifthWheel'])
near(body[:,1].min(),-S['front'],.12,'front end');near(body[:,1].max(),-S['back'],.12,'tail end')
need(1.2<=np.abs(body[:,0]).max()<=1.262,f'half width {np.abs(body[:,0]).max():.3f}')
need(body[:,2].min()>-.002,'something is below the ground')
for k,p in wheels.items():
    near(at(k),p,1e-3,k+' centre');q=geom[k].reshape(-1,3)-np.array(p);near(np.linalg.norm(q[:,1:],axis=1).max(),S['R'],.004,k+' radius')
# the space the tractor swings through: nothing of the trailer may hang into it except the kingpin
for k,g in geom.items():
    if k=='FifthWheel':continue
    v=g.reshape(-1,3);r=np.hypot(v[:,0],v[:,1]);q=(r<S['swing'])&(r>.12)&(v[:,2]<S['neck']-.002)
    need(not q.any(),f'{k} hangs into the space above the tractor (lowest {v[q][:,2].min() if q.any() else 0:.2f}, must be {S["neck"]})')
# the plate stays on the tractor and must clear the neck
f=geom['FifthWheel'].reshape(-1,3);need(f[:,2].max()<=S['neck']-.01,f'FifthWheel top {f[:,2].max():.3f}');need(f[:,2].min()<=S['rail']+.01,'FifthWheel does not reach the frame rails');need(np.abs(f[:,0]).max()<=.6,'FifthWheel too wide')
# repainted rectangle
x,y,w,h=492,1290,484,368
lo=np.array([x,2048-y-h])/2048;hi=np.array([x+w,2048-y])/2048
for k in geom:
    me=ob[k].data;uv=me.uv_layers.active.data
    for f in me.polygons:
        paint=me.materials[f.material_index].name=='Paint_Body';u=np.array([uv[i].uv for i in f.loop_indices])
        inside=np.all((u>=lo-.001)&(u<=hi+.001))
        if paint and not inside:need(False,f'{k}: Paint_Body samples outside its rectangle');break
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
L=B['z1']-B['z0'];H=B['y1']-B['y0'];W=2*B['x'];shell=np.concatenate([geom['TrailerBody'],geom['Side_L'],geom['Side_R']])
for ax,e,area in [(0,-B['x'],L*H),(0,B['x'],L*H),(1,-B['z1'],W*H),(1,-B['z0'],W*H),(2,B['y0'],W*L)]:
    t=shell[np.all(abs(shell[:,:,ax]-e)<.002,axis=1)]
    got=sum(np.linalg.norm(np.cross(b-a,c-a))/2 for a,b,c in t);need(got>.95*area,f'bed wall on axis {ax} at {e}: {got:.2f} of {area:.2f} m2')
# both ways of tipping: the body turned about either lower edge may not cut through the frame or wheels' space
frame=geom['TrailerFrame']
for k,p in wheels.items():
    pl=[(np.array([s,0.,0.]),.30) for s in (-1,1)]
    for i in range(48):
        a=i*math.tau/48;pl.append((np.array([0.,math.cos(a),math.sin(a)]),.52+max(0,.18*math.sin(a))))
    fixed=np.concatenate([g for n,g in geom.items() if n not in wheels and n!='FifthWheel'])
    t=broad(fixed,np.array(p)-[.6,.6,.52],np.array(p)+[.6,.6,.71])-np.array(p)
    for tri in broad(t,[-.3,-.52,-.52],[.3,.52,.70]):
        q=clip(tri,pl)
        if len(q) and not all(y*y+max(z*z,(z-.18)**2)<.28**2 for x,y,z in q):need(False,f'{k} rubs the bodywork');break
if bad:sys.exit(f'CHECK FAILED {which}: {len(bad)} problems')
print('PASS',which)
