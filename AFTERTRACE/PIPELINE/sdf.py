import numpy as np
from skimage.measure import marching_cubes
class G:
    """grid evaluator"""
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,float);s.h=h; n=np.ceil((np.array(hi)-s.lo)/h).astype(int)+1; ax=[s.lo[i]+np.arange(n[i])*h for i in range(3)]; s.P=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype('f4')
    def mesh(s,d):
        if d.min()>0 or d.max()<0: return np.zeros((0,3)),np.zeros((0,3),int),np.zeros((0,3))
        d=np.pad(d,1,constant_values=.05); v,f,n,_=marching_cubes(d,0,spacing=(s.h,)*3,gradient_direction='ascent'); return v+s.lo-s.h,f,n
def L(v): return np.sqrt((v*v).sum(-1))
def ell(P,c,r):
    r=np.array(r,'f4'); q=(P-np.array(c,'f4')); k0=L(q/r); k1=L(q/(r*r)); return k0*(k0-1)/np.maximum(k1,1e-6)
def cap(P,a,b,ra,rb=None):
    rb=ra if rb is None else rb; a=np.array(a,'f4');b=np.array(b,'f4'); ba=b-a; t=np.clip(((P-a)@ba)/(ba@ba),0,1); return L(P-a-t[...,None]*ba)-(ra+(rb-ra)*t)
def box(P,c,h,r=.01):
    q=np.abs(P-np.array(c,'f4'))-(np.array(h,'f4')-r); return L(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def ss(a,b,k): return -su(-a,b,k)
def si(a,b,k): return -su(-a,-b,k)
def U(*d): return np.minimum.reduce(d)
def decimate(V,F,ratio):
    import bpy
    me=bpy.data.meshes.new('x'); me.from_pydata(V.tolist(),[],F.tolist()); o=bpy.data.objects.new('x',me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg).to_mesh(); n=len(e.vertices); v=np.empty(n*3,'f4'); e.vertices.foreach_get('co',v); nn=np.empty(n*3,'f4'); e.vertices.foreach_get('normal',nn); e.calc_loop_triangles(); f=np.empty(len(e.loop_triangles)*3,'i4'); e.loop_triangles.foreach_get('vertices',f); bpy.data.objects.remove(o); return v.reshape(-1,3),f.reshape(-1,3),nn.reshape(-1,3)
