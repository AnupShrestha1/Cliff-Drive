"""Run under Blender with --background --factory-startup --python-exit-code 1 -P check_truck.py"""
import bpy, json, struct, math
import numpy as np
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent
wheels={'Wheel_'+a+t:(s*x,y,.52) for a,x,y in [('F',1.02,-2.60),('R1',.92,1.28),('R2',.92,2.65)] for s,t in [(1,'L'),(-1,'R')]}
empty=set('Truck Lamp_HL Lamp_HR Lamp_TL Lamp_TR Cam_Driver Exhaust'.split())
meshes=set('Chassis Cab Door_L Door_R Mirror_L Mirror_R Bumper Glass SteeringWheel TipperBody Tailgate Ram'.split())|wheels.keys()
materials=set('Paint_Cab Paint_Body Art Steel DarkMetal Rubber Hub Chrome Interior Fabric Glass Lamp_Head Lamp_Brake Lamp_Reverse Lamp_Indicator Tassel Garland'.split())
def require(ok,what):
    if not ok:raise AssertionError(what)
def close(pt,goal,tol=.0001):
    require(np.max(np.abs(np.asarray(pt)-np.asarray(goal)))<tol,f'{pt} expected {goal}')
def load(low):
    global objects,geom
    path=root/('truck_low.glb' if low else 'truck.glb')
    data=path.read_bytes()
    n=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+n])
    require(len(data)<=(1000000 if low else 5000000),'file budget')
    require(not any('draco' in k or 'meshopt' in k for k in doc.get('extensionsUsed',[])),'compression')
    require(0<len(doc['images'])<=5 and all(i.get('mimeType')=='image/jpeg' and 'bufferView' in i for i in doc['images']),'embedded JPEGs')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    bpy.context.view_layer.update()
    objects={o.name:o for o in bpy.context.scene.objects}
    names={'TruckLow'} if low else (empty|meshes)
    require(set(objects)==names,f'objects differ {set(objects)^names}')
    geom={}
    for name,o in objects.items():
        close(o.scale,(1,1,1))
        if name!='SteeringWheel':close(o.rotation_quaternion,(1,0,0,0))
        if name in empty:
            require(o.type=='EMPTY',name);continue
        require(o.type=='MESH' and o.data.uv_layers.active,name)
        pos=np.array([o.matrix_world@v.co for v in o.data.vertices])
        geom[name]=pos[np.array([tuple(t.vertices) for t in o.data.loop_triangles])]
    count=sum(map(len,geom.values()))
    print(path.name,len(data),'bytes',count,'triangles',flush=True)
    require((5000<=count<=8000) if low else (35000<=count<=60000),'triangle budget')
    for img in bpy.data.images:
        if img.type=='IMAGE':require(max(img.size)<=(1024 if low else 2048),img.name)
    if low:
        close(objects['TruckLow'].location,(0,0,0))
        p=geom['TruckLow'].reshape(-1,3)
        for x,y,z in wheels.values():require(np.any((abs(p[:,0]-x)<.32)&(abs(p[:,1]-y)<.10)&(p[:,2]<.02)),'missing traffic wheel')
        return
    require(set(m.name for m in bpy.data.materials)==materials,'materials '+str(set(m.name for m in bpy.data.materials)^materials))
    for name,o in objects.items():
        par='TipperBody' if name=='Tailgate' else ('Truck' if name!='Truck' else None)
        require((o.parent.name if o.parent else None)==par,name+' parent')
    for k,p in dict(wheels,Truck=(0,0,0),Chassis=(0,0,0),Cab=(0,0,0),Glass=(0,0,0),Bumper=(0,-3.943,.689),
                    TipperBody=(0,3.35,1.15),Tailgate=(0,3.78,2.42),Ram=(0,-.89,.57),Cam_Driver=(-.587,-2.432,2.367),
                    SteeringWheel=(-.59,-2.999,1.815),Exhaust=(-.319,3.698,.873)).items():
        close(objects[k].matrix_world.translation,p)
    for s,t in [(1,'L'),(-1,'R')]:
        for k,x,y,z in [('Door_',1.184,-3.475,1.816),('Mirror_',1.186,-3.748,2.622),('Lamp_H',.986,-4.055,1.411),('Lamp_T',.928,3.731,.64)]:
            close(objects[k+t].location,(s*x,y,z))
        require(objects['Wheel_R1'+t].data==objects['Wheel_R2'+t].data,'instancing')
    close(objects['SteeringWheel'].matrix_world.to_3x3()@Vector((0,0,1)),(0,math.sin(.66),math.cos(.66)))
    require(len(geom['Glass'])==6 and objects['Glass'].active_material.name=='Glass','three single panes')
    close(geom['Cab'][:,:,1].min(),-3.95,.11);close(geom['Cab'][:,:,2].max(),2.95,.24)
    close(geom['Tailgate'][:,:,1].max(),3.8,.13)
    close(max(abs(t[:,:,0]).max() for k,t in geom.items() if not k.startswith('Mirror')),1.25,.0001)
    for k,p in wheels.items():
        q=geom[k].reshape(-1,3)-p;rad=np.linalg.norm(q[:,1:],axis=1)
        close(rad.max(),.52,.00001);close(q[:,2].min(),-.52,.00001)
        x=q[rad>.32,0]
        if k.startswith('Wheel_F'):close([x.min(),x.max()],[-.145,.145])
        else:
            for s in (-1,1):
                a=x[x*s>0]*s;close([a.min(),a.max()],[.03,.30])
                close(q[q[:,0]*s>0,2].min(),-.52,.00001)
    print('Assembly, transforms, materials, tyres and mesh sharing OK',flush=True)

def clip(poly,planes):
    # Sutherland-Hodgman in 3D. Includes long faces crossing a volume with all vertices outside.
    for normal,distance in planes:
        if not len(poly):break
        vals=poly@normal-distance
        if vals.max()<=0:continue
        if vals.min()>0:return []
        out=[]
        for i,b in enumerate(poly):
            a=poly[i-1];da=vals[i-1];db=vals[i]
            if (da>0)!=(db>0):out.append(a+(b-a)*(da/(da-db)))
            if db<=0:out.append(b)
        poly=np.array(out)
    return poly
def broad(t,lower,upper):
    return t[np.all((t.max(axis=1)>=lower)&(t.min(axis=1)<=upper),axis=1)]
def bed():
    lower=np.array([-1.13,-1.30,1.35]);upper=np.array([1.13,3.70,2.45])
    lo=lower+.0001;hi=upper-.0001
    planes=list(zip(np.eye(3),hi))+list(zip(-np.eye(3),-lo))
    for name,t in geom.items():
        for tri in broad(t,lo,hi):
            p=clip(tri,planes)
            if len(p):raise AssertionError(f'Load box intrusion by {name} at {p[0]}')
    for axis,edge,area in [(0,-1.13,5.5),(0,1.13,5.5),(1,-1.3,2.486),(1,3.70,2.486),(2,1.35,11.30)]:
        t=np.concatenate([geom['TipperBody'],geom['Tailgate']])
        t=t[np.all(abs(t[:,:,axis]-edge)<.0001,axis=1)]
        coverage=sum(np.linalg.norm(np.cross(b-a,c-a))/2 for a,b,c in t)
        require(coverage>.96*area,f'flat interior at {axis}={edge} area {coverage}')
    print('Load volume empty and flat boundary planes OK',flush=True)
def clearance():
    # Outer support planes of the 520 mm cylinder swept vertically by 180 mm.
    # Test the complete swept section at every degree, with an additional angular margin.
    obstacles=np.concatenate([t for name,t in geom.items() if name not in wheels])
    for name,center in wheels.items():
        front=name.startswith('Wheel_F')
        half=.145 if front else .135
        delta=.0049 if front else .0001
        planes=[(np.array([s,0.,0.]),half+delta) for s in (-1,1)]
        for ang in np.arange(64)*math.tau/64:
            c,s=math.cos(ang),math.sin(ang)
            planes.append((np.array([0.,c,s]),.52+delta+max(0,.18*s)))
        for offset in ([0.] if front else [-.165,.165]):
            p=center+np.array([offset,0,0])
            t=broad(obstacles,p-[.49,.56,.53],p+[.49,.56,.71])-p
            for deg in (range(-38,39) if front else [0]):
                a=math.radians(deg);c,s=math.cos(a),math.sin(a)
                local=t@np.array([[c,-s,0],[s,c,0],[0,0,1]])
                for tri in broad(local,[-half-delta,-.525,-.525],[half+delta,.525,.705]):
                    q=clip(tri,planes)
                    if not len(q):continue
                    # A spindle may enter the rim bore. It must stay inside the tyre bead at all heights.
                    if all(y*y+max(z*z,(z-.18)**2)<.28**2 for x,y,z in q):continue
                    raise AssertionError(f'{name} at {deg} deg, obstacle at {np.array(q[0])@np.array([[c,s,0],[-s,c,0],[0,0,1]])+p}')
    print('All ten tyre envelopes clear, steering -38 to +38 and 0.18 m bump OK',flush=True)
load(False)
bed()
clearance()
load(True)
print('PASS check_truck.py')
