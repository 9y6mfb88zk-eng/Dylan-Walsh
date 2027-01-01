"""Exports the film's creature and plant models to BLENDER/worldseed_creatures.blend (meshes, vertex colours, armatures, skin weights). Needs: pip install bpy"""
import os, sys, numpy as np; from preview import ALL; from engine.kit import asset, flora; import bpy; from mathutils import Vector
OUT = os.path.abspath('../../BLENDER/worldseed_creatures.blend'); os.makedirs(os.path.dirname(OUT), exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); mat = bpy.data.materials.new('WORLDSEED_vertex_colour'); mat.use_nodes = True; nt = mat.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); nt.links.new(at.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .75
def add(name, c, m, x):
    col = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(col); me = bpy.data.meshes.new(name); me.from_pydata(m.pos.tolist(), [], m.idx.tolist()); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); q = np.ones((len(m.pos), 4), 'f4'); q[:, :3] = np.clip(m.col[:, :3], 0, 1); a.data.foreach_set('color', q.ravel()); me.materials.append(mat); me.shade_smooth(); ob = bpy.data.objects.new(name, me); col.objects.link(ob); ob.location.x = x
    if c is None or m.bone is None: return
    arm = bpy.data.armatures.new(name+'_rig'); ro = bpy.data.objects.new(name+'_rig', arm); col.objects.link(ro); ro.location.x = x; bpy.context.view_layer.objects.active = ro; bpy.ops.object.mode_set(mode='EDIT'); inv = {}
    for n, j in c.names.items():
        b = arm.edit_bones.new(n); b.head = Vector(np.asarray(c.A[j], float)); b.tail = Vector(np.asarray(c.B[j], float)); inv[j] = n
        if (b.tail-b.head).length < 1e-4: b.tail = b.head+Vector((0, 0, .05))
    bpy.ops.object.mode_set(mode='OBJECT'); B = np.asarray(m.bone).reshape(len(m.pos), -1); W = np.asarray(m.wgt, float).reshape(len(m.pos), -1); W = W/np.maximum(W.sum(1, keepdims=True), 1e-9)
    for j, n in inv.items():
        g = ob.vertex_groups.new(name=n); w = (W*(B == j)).sum(1); w = np.round(w*50)/50
        for v in np.unique(w[w > 0]): g.add(np.nonzero(w == v)[0].tolist(), float(v), 'REPLACE')
    ob.parent = ro; ob.location.x = 0; md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = ro
x = 0.
for name, k, w in (('Shorewalker', 'shore', 2), ('Tessel', 'tessello', 4), ('Veilkite', 'kitelo', 7), ('Sandrose', 'rose', 4), ('Skerrow', 'skerrowlo', 6), ('Vaultback', 'vaultlo', 14), ('Vaultback_garden', 'gardenlo', 14), ('Lanternid', 'lantern', 2)):
    try: c, m = asset(k); add(name, c, m, x); x += w; print(name, len(m.pos), 'verts', len(c.names), 'bones', flush=True)
    except Exception as e: print('skipped', name, repr(e)[:160])
for k in ('cistern', 'sail', 'coil', 'bulbs', 'mound'):
    m = flora(k); m = m[0] if isinstance(m, (list, tuple)) else m; add(k.capitalize(), None, m, x); x += 5
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True); print('saved %.1f MB' % (os.path.getsize(OUT)/1e6))
