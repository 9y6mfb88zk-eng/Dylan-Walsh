"""Vehicles and movable props as Blender models, one object per moving part (rotor, wheels, …)."""
import bpy,numpy as np,sys,os; sys.path.insert(0,'/root/at/pl')
D='/home/user/Dylan-Walsh/AFTERTRACE/BLENDER/VEHICLES_PROPS/'; os.makedirs(D,exist_ok=True)
N='heli heli_police police policevan van truck car_dark car_red audi peugeot toyota taxi boat dog ladder hammer rifle toolbox sack phone blood crane'.split()
bpy.ops.wm.read_factory_settings(use_empty=True)
from char_blend import material
M=material(); x=0
for n in N:
    z=np.load(f'/root/at/chars/{n}.npz'); V,F,C,G,BI=(z[k] for k in('V','F','C','G','BI')); part=BI[:,0].astype(int); w=float(np.ptp(V[:,0])); x+=w/2+.8; root=bpy.data.objects.new(n,None); bpy.context.collection.objects.link(root); root.location=(x,0,0); x+=w/2
    for p in np.unique(part):
        k=part[F[:,0]]==p; f=F[k]; u,inv=np.unique(f,return_inverse=True); me=bpy.data.meshes.new(f'{n}_{p}'); me.from_pydata(V[u].tolist(),[],inv.reshape(-1,3).tolist()); me.update(); ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.c_[C[u][:,:3],np.ones(len(u))].astype('f4').ravel()); ga=me.attributes.new('gloss','FLOAT','POINT'); ga.data.foreach_set('value',G[u][:,0].astype('f4')); me.materials.append(M); o=bpy.data.objects.new(f'{n}_{"body" if p==0 else "part%d"%p}',me); bpy.context.collection.objects.link(o); o.parent=root
bpy.ops.wm.save_as_mainfile(filepath=D+'AFTERTRACE_vehicles_props.blend',compress=True); print('saved',len(N),'props',len(bpy.data.objects),'objects')
