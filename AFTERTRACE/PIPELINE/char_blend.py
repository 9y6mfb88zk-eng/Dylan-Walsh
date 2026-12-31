"""Exports every figure as a rigged Blender character (mesh, vertex colours, 17-bone armature, weights) to BLENDER/CHARACTERS."""
import bpy,numpy as np,sys,os,mathutils; sys.path.insert(0,'/root/at/pl'); from human import J,BONES,CAST
D='/home/user/Dylan-Walsh/AFTERTRACE/BLENDER/CHARACTERS/'; os.makedirs(D,exist_ok=True)
PAR={('spine','chest'):('pelvis','spine'),('chest','neck'):('spine','chest'),('neck','head'):('chest','neck'),('head','top'):('neck','head')}
for s in 'lr':
    PAR[(s+'sh',s+'el')]=('spine','chest'); PAR[(s+'el',s+'wr')]=(s+'sh',s+'el'); PAR[(s+'wr',s+'hd')]=(s+'el',s+'wr'); PAR[(s+'hip',s+'kn')]=('pelvis','spine'); PAR[(s+'kn',s+'an')]=(s+'hip',s+'kn'); PAR[(s+'an',s+'to')]=(s+'kn',s+'an')
NM={('pelvis','spine'):'pelvis',('spine','chest'):'spine',('chest','neck'):'chest',('neck','head'):'neck',('head','top'):'head'}
for s,q in(('l','L'),('r','R')): NM.update({(s+'sh',s+'el'):'upper_arm.'+q,(s+'el',s+'wr'):'forearm.'+q,(s+'wr',s+'hd'):'hand.'+q,(s+'hip',s+'kn'):'thigh.'+q,(s+'kn',s+'an'):'shin.'+q,(s+'an',s+'to'):'foot.'+q})
def rig(name):
    a=bpy.data.armatures.new(name+'_rig'); o=bpy.data.objects.new(name+'_rig',a); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT')
    for b in BONES: e=a.edit_bones.new(NM[b]); e.head=J[b[0]]; e.tail=J[b[1]]
    for b,p in PAR.items(): a.edit_bones[NM[b]].parent=a.edit_bones[NM[p]]
    bpy.ops.object.mode_set(mode='OBJECT'); o.show_in_front=True; return o
def mesh(name,M):
    z=np.load(f'/root/at/chars/{name}.npz'); V,F,C,G,BI,BW=(z[k] for k in('V','F','C','G','BI','BW'))
    me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],F.tolist()); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); q=np.c_[C[:,:3]*C[:,3:4]**.5,np.ones(len(C))].astype('f4'); ca.data.foreach_set('color',q.ravel())
    ga=me.attributes.new('gloss','FLOAT','POINT'); ga.data.foreach_set('value',G[:,0].astype('f4')); me.materials.append(M)
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); gs=[o.vertex_groups.new(name=NM[b]) for b in BONES]
    for b in range(17):
        w=np.where(BI.astype(int)==b,BW,0).sum(1); ix=np.where(w>.004)[0]; r=np.round(w[ix]*50)/50
        for x in np.unique(r): 
            if x>0: gs[b].add(ix[r==x].tolist(),float(x),'REPLACE')
    return o
def material():
    m=bpy.data.materials.new('AFTERTRACE figure'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=next(x for x in n if x.type=='BSDF_PRINCIPLED'); a=n.new('ShaderNodeAttribute'); a.attribute_name='Col'; l.new(a.outputs['Color'],b.inputs['Base Color']); g=n.new('ShaderNodeAttribute'); g.attribute_name='gloss'; s=n.new('ShaderNodeMath'); s.operation='SUBTRACT'; s.inputs[0].default_value=1.; l.new(g.outputs['Fac'],s.inputs[1]); l.new(s.outputs[0],b.inputs['Roughness']); return m
if __name__!='__main__': CAST={}
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); M=material(); X=0
    for i,c in enumerate(CAST):
        r=rig(c); o=mesh(c,M); o.parent=r; md=o.modifiers.new('Armature','ARMATURE'); md.object=r; r.location=((i%6)*1.3,(i//6)*1.6,0); 
    bpy.ops.wm.save_as_mainfile(filepath=D+'AFTERTRACE_cast_rigged.blend',compress=True); print('saved',len(CAST),'figures')
    # test: bend an elbow and check that the hand moves and the head does not
    o=bpy.data.objects['pilot']; r=bpy.data.objects['pilot_rig']; dg=bpy.context.evaluated_depsgraph_get(); a=np.array([v.co[:] for v in o.evaluated_get(dg).data.vertices]); r.pose.bones['forearm.L'].rotation_mode='XYZ'; r.pose.bones['forearm.L'].rotation_euler=(1.2,0,0); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); b=np.array([v.co[:] for v in o.evaluated_get(dg).data.vertices]); d=np.linalg.norm(b-a,axis=1); print('hand moved',d[(a[:,2]<.9)&(a[:,0]>.35)].mean().round(3),'head moved',d[a[:,2]>1.6].max().round(5))
