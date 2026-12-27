"""Checks that nothing blocks the game's cab camera, which sits just outside the windscreen.
blender -b -t 4 --factory-startup --python-exit-code 1 -P eye.py -- <folder holding the truck folders> <id> ..."""
import bpy,sys,json,math
from mathutils import Vector
from pathlib import Path
EYE=dict(trike=(-.3,2.3,2.62),rocket=(-.5,2.35,2.85),army=(-.5,2.45,2.6),twelve=(-.5,2.4,4.35),electric=(.5,2.4,4.05),dumper=(.5,2.6,2.85),euro=(.5,2.45,4.05),hauler=(-.45,2.35,2.45),longnose=(.45,2.4,3))
root=Path(sys.argv[sys.argv.index('--')+1]);bad=[]
for t in sys.argv[sys.argv.index('--')+2:]:
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(root/t/'truck.glb'));bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get();sc=bpy.context.scene;x,y,z=EYE[t];e=Vector((x,-z,y))
    def ray(o,d,far=9):
        out=[];o=o.copy();L=0
        while L<far:
            ok,p,n,i,ob,m=sc.ray_cast(dg,o,d,distance=far-L)
            if not ok:break
            L+=(p-o).length+1e-3;out.append((ob.name,ob.data.materials[ob.data.polygons[i].material_index].name,round(L,2),round(p.y,2)));o=p+d*1e-3
        return out
    s=e+Vector((0,1.2,0));print(t,'eye y',-z,'along the line from the seat:',[h for h in ray(s,Vector((0,-1,0)),2.6)][:8])
    n=0;hit={}
    for a in range(-46,47,4):
        for b in range(-46,19,4): # 64 deg tall, tilted 14 down: from -46 to +18
            r=math.radians(a);q=math.radians(b);d=Vector((math.sin(r)*math.cos(q),-math.cos(r)*math.cos(q),math.sin(q)))
            h=ray(e+d*.05,d,9);n+=1
            if h:hit.setdefault((h[0][0],h[0][1]),[]).append((a,b,h[0][2]))
    print('   fan of',n,{k:(len(v),'highest',max(q[1] for q in v),'nearest',min(q[2] for q in v)) for k,v in hit.items()},flush=True)
    for (o,m),v in hit.items():
        if m in('Glass','Interior','Fabric') or max(q[1] for q in v)>-14:bad.append(f'{t}: {o} ({m}) is in the way of the cab camera')
    g=[h[3] for h in ray(s,Vector((0,-1,0)),2.6) if h[1]=='Glass']
    if not any(-z<q<-z+.6 for q in g):bad.append(f'{t}: no windscreen just behind the cab camera')
if bad:sys.exit('EYE FAILED '+'; '.join(bad))
print('EYE PASS')
