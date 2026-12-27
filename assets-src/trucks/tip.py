"""Does the tipping bed touch anything but its own frame at any angle?  blender -b -t 4 --factory-startup --python-exit-code 1 -P tip.py -- <folder holding the truck folders> <id> ..."""
import bpy,sys,math
from mathutils import Matrix,Vector
from mathutils.bvhtree import BVHTree
root,*ids=sys.argv[sys.argv.index('--')+1:]
for t in ids:
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'{root}/{t}/truck.glb');bpy.context.view_layer.update()
    ob=bpy.context.scene.objects;tri=lambda o:([o.matrix_world@v.co for v in o.data.vertices],[p.vertices[:] for p in o.data.polygons])
    h=ob['TipperBody'].matrix_world.translation.copy();bv,bf=tri(ob['TipperBody']);out={}
    fixed={k:tri(ob[k]) for k in ('Cab','Chassis','Mirror_L','Mirror_R','Glass','Door_L','Door_R')}
    trees={k:BVHTree.FromPolygons(*v) for k,v in fixed.items()}
    for deg in range(0,53,2):
        r=Matrix.Translation(h)@Matrix.Rotation(-math.radians(deg),4,'X')@Matrix.Translation(-h);w=[r@v for v in bv]
        if deg==50 and max(v.z for v in w)<3.5:r=None
        T=BVHTree.FromPolygons(w,bf)
        for k,q in trees.items():
            hit=q.overlap(T)
            if hit:
                fv,ff=fixed[k];c=[sum((fv[i] for i in ff[a]),Vector())/len(ff[a]) for a,_ in hit[:40]];out.setdefault(k,[]).append((deg,len(hit),tuple(round(x,2) for x in c[0])))
    top=max((Matrix.Translation(h)@Matrix.Rotation(-math.radians(50),4,'X')@Matrix.Translation(-h)@v).z for v in bv)
    print('TIP',t,'highest point at 50 deg',round(top,2),{k:(v[0],v[-1],len(v)) for k,v in out.items()},flush=True)
