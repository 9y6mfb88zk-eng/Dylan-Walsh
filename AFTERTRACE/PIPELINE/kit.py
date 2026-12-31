"""AFTERTRACE miniature-set kit: quads + materials + lightmap packing + Cycles bake -> .npz + .blend"""
import numpy as np, sys, os, math, time, json
sys.path.insert(0,'/root/at/pl')
from tex import NAMES as TEX
def srgb(h):
    if isinstance(h,str): h=h.lstrip('#'); c=np.array([int(h[i:i+2],16) for i in (0,2,4)])/255.
    else: c=np.array(h,float)
    return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
# name:(colour, texture, metres per tile, gloss 0..1, emission strength)
M={
'black':('#0c0e11','none',1,.2,0),'white':('#e9e5da','plaster',2,.1,0),'ivory':('#F1E9D8','plaster',2,.1,0),'orange':('#D18B52','plaster',2,.1,0),'teal':('#527D82','plaster',2,.15,0),
'steel':('#70777D','metal',1.5,.45,0),'dsteel':('#33393f','metal',1.5,.4,0),'plinth':('#14181d','panel',3,.5,0),'studio':('#1a222b','none',1,.8,0),
'brick':('#7d4535','brick',1.6,.05,0),'brickd':('#4b2c25','brick',1.6,.05,0),'bricky':('#a8875c','brick',1.6,.05,0),'concrete':('#8d8c87','concrete',3,.08,0),'concreted':('#55575a','concrete',3,.1,0),'concretel':('#b9b6ac','concrete',3,.08,0),
'asphalt':('#3a3d42','asphalt',3,.7,0),'asphaltd':('#2c2f34','asphalt',3,.8,0),'paving':('#7a7976','paving',2.4,.5,0),'kerb':('#8b8984','concrete',2,.1,0),'line':('#d8d4c8','asphalt',2,.2,0),
'panelg':('#7f868b','panel',4,.2,0),'panelb':('#3f5361','panel',4,.2,0),'panelw':('#c9c7bf','panel',4,.15,0),'corr':('#7b8387','corrugated',2.4,.3,0),'corrr':('#8a3d2e','corrugated',2.4,.25,0),'corrg':('#46584f','corrugated',2.4,.25,0),
'plastero':('#c98a4b','plaster',3,.05,0),'plastery':('#d8b06a','plaster',3,.05,0),'plasterr':('#a9553c','plaster',3,.05,0),'plasterp':('#cfae94','plaster',3,.05,0),'plasterg':('#8d9c8c','plaster',3,.05,0),'plasterw':('#d9d2c1','plaster',3,.05,0),'plasterd':('#4a4f55','plaster',3,.05,0),
'rooft':('#6e3a2a','rooftile',2,.08,0),'roofb':('#23262a','asphalt',2,.12,0),'copper':('#5b9080','metal',3,.15,0),
'wood':('#8a6240','wood',1.2,.2,0),'woodd':('#4a3222','wood',1.2,.25,0),'woodl':('#b98f62','wood',1.2,.15,0),'cork':('#a87b4a','cork',.8,.02,0),'paper':('#e6dcc4','paper',.5,.03,0),'paperb':('#b7a27a','paper',.5,.03,0),
'carpet':('#38444c','fabric',.8,0,0),'carpetr':('#5e2f2b','fabric',.8,0,0),'fabric':('#4d5a62','fabric',.5,0,0),'fabrico':('#a5683c','fabric',.5,0,0),'curtain':('#2f4a55','fabric',.6,0,0),'canvas':('#8f8a78','fabric',.6,0,0),
'lino':('#8f9a98','tiles',2.4,.35,0),'tiles':('#cfd2cd','tiles',1.6,.4,0),'tilesd':('#3d4549','tiles',2,.45,0),'wallo':('#5d6b70','plaster',3,.05,0),'wallg':('#7c857f','plaster',3,.05,0),'wallw':('#c4c0b4','plaster',3,.05,0),'walld':('#2c343a','plaster',3,.05,0),'ceil':('#a9aaa4','tiles',2.4,.05,0),
'grass':('#46552f','grass',2.5,0,0),'grassd':('#2e3b26','grass',2.5,0,0),'grassy':('#7d7a46','grass',2.5,0,0),'gravel':('#8b8171','gravel',2,.05,0),'sand':('#b9a47c','gravel',2.5,.03,0),'earth':('#4b3d2e','gravel',2.5,.03,0),'rock':('#6f6d69','concrete',2,.05,0),
'pine':('#26402d','grass',1.2,0,0),'pined':('#1b2f24','grass',1.2,0,0),'leaf':('#5d6f34','grass',1,0,0),'leafo':('#a5652d','grass',1,0,0),'trunk':('#4a3a2c','wood',.6,0,0),'palm':('#4a6b35','grass',1,0,0),
'water':('#12232c','none',4,.9,0),'glass':('#1b2a33','none',1,.85,0),'glassl':('#4f6a74','none',1,.8,0),
'red':('#a3241d','plaster',2,.4,0),'blue':('#1f4f86','plaster',2,.4,0),'yellow':('#d8a92c','plaster',2,.3,0),'green':('#2d5b42','plaster',2,.3,0),'navy':('#17273a','plaster',2,.3,0),'plred':('#a83a2c','none',1,.45,0),'plgrey':('#8d9194','none',1,.35,0),'plblack':('#17191c','none',1,.4,0),'money':('#a89a86','money',.6,.05,0),'moneyr':('#b0705c','money',.6,.05,0),'sack':('#6f6f68','fabric',.5,0,0),'gold':('#9b7d3f','metal',1,.6,0),'chalk':('#1b2422','concrete',2,.05,0),
# emitters
'winw':('#ffc37a','none',1,.3,3.0),'winw2':('#ffb05a','none',1,.3,1.6),'winc':('#cfe4f2','none',1,.3,2.2),'wind':('#10161c','none',1,.8,0),'tube':('#eaf3ff','none',1,.1,9),'tubew':('#ffe2b8','none',1,.1,8),'bulb':('#ffbf73','none',1,.1,26),'lampo':('#ff9d45','none',1,.1,20),'neonr':('#ff3a2a','none',1,.1,7),'neonb':('#39b9ff','none',1,.1,6),'neono':('#ff8a35','none',1,.1,6),'neong':('#7dffb0','none',1,.1,4),'screen':('#7fb7cc','none',1,.3,1.4),'screeno':('#e0a263','none',1,.3,1.3),'shade':('#ffcf94','fabric',.5,0,2.4),'redled':('#ff2010','none',1,.1,12),'skyl':('#8fb0c8','none',1,.1,1.0),
}
MN=list(M)
class Set:
    def __init__(s,name,size=2048,spp=64,world=(.02,.03,.045),ws=1.0,studio=True):
        s.name=name;s.size=size;s.spp=spp;s.world=world;s.ws=ws;s.V=[];s.U=[];s.mat=[];s.grp=[];s.ghost=set();s.g='main';s.lights=[];s.pr=[];s.atlas=[];s.au=[];s.X=np.eye(4);s.dens=[];s.d=1.;s.meta={'marks':{}}
    # --- transforms
    def at(s,x=0,y=0,z=0,r=0,sc=1):
        c,n=math.cos(math.radians(r)),math.sin(math.radians(r)); m=np.array([[c*sc,-n*sc,0,x],[n*sc,c*sc,0,y],[0,0,sc,z],[0,0,0,1.]]); return _X(s,m)
    def group(s,g,ghost=False):
        if ghost: s.ghost.add(g)
        return _G(s,g)
    def mark(s,n,*p): s.meta['marks'][n]=(s.X@np.array([*p,1.]))[:3].tolist()
    def quads(s,q,uv,mat,img=-1):
        q=np.asarray(q,float).reshape(-1,4,3); n=len(q)
        q=q@s.X[:3,:3].T+s.X[:3,3]; s.V.append(q); s.U.append(np.asarray(uv,float).reshape(-1,4,2)); s.mat+= [MN.index(mat)]*n; s.grp+=[s.g]*n; s.au+=[img]*n; s.dens+=[s.d]*n
    def quad(s,a,b,c,d,mat,img=-1,uv=None):
        a,b,c,d=map(lambda p:np.array(p,float),(a,b,c,d)); w=np.linalg.norm(b-a);h=np.linalg.norm(d-a)
        s.quads([a,b,c,d],uv if uv is not None else ([[0,1],[1,1],[1,0],[0,0]] if img>=0 else [[0,0],[w,0],[w,h],[0,h]]),mat,img)
    def box(s,x,y,z,w,d,h,mat,top=None,bot=False,r=0,skip='',b=0):
        """box centred on x,y with base z. skip: letters among n,s,e,w,t"""
        top=top or mat; X0=s.X
        if r or 1:
            c,n=math.cos(math.radians(r)),math.sin(math.radians(r)); s.X=X0@np.array([[c,-n,0,x],[n,c,0,y],[0,0,1,z],[0,0,0,1.]])
        a,e=w/2,d/2
        if b and b<min(a,e,h)*.9:
            for (p,q,l,k) in (((-a+b,-e),(a-b,-e),w,'s'),((a,-e+b),(a,e-b),d,'e'),((a-b,e),(-a+b,e),w,'n'),((-a,e-b),(-a,-e+b),d,'w')):
                if k not in skip: s.quad((*p,0),(*q,0),(*q,h-b),(*p,h-b),mat)
            for (p,q) in (((a-b,-e),(a,-e+b)),((a,e-b),(a-b,e)),((-a+b,e),(-a,e-b)),((-a,-e+b),(-a+b,-e))): s.quad((*p,0),(*q,0),(*q,h-b),(*p,h-b),mat)
            A,E=a-b,e-b
            s.quad((-A,-E,h),(A,-E,h),(A,E,h),(-A,E,h),top)
            for p,q,P,Q in (((-A,-e),(A,-e),(A,-E),(-A,-E)),((a,-E),(a,E),(A,E),(A,-E)),((A,e),(-A,e),(-A,E),(A,E)),((-a,E),(-a,-E),(-A,-E),(-A,E))): s.quad((*p,h-b),(*q,h-b),(*P,h),(*Q,h),top)
        else:
            if 's' not in skip: s.quad((-a,-e,0),(a,-e,0),(a,-e,h),(-a,-e,h),mat)
            if 'e' not in skip: s.quad((a,-e,0),(a,e,0),(a,e,h),(a,-e,h),mat)
            if 'n' not in skip: s.quad((a,e,0),(-a,e,0),(-a,e,h),(a,e,h),mat)
            if 'w' not in skip: s.quad((-a,e,0),(-a,-e,0),(-a,-e,h),(-a,e,h),mat)
            if 't' not in skip: s.quad((-a,-e,h),(a,-e,h),(a,e,h),(-a,e,h),top)
        if bot: s.quad((-a,e,0),(a,e,0),(a,-e,0),(-a,-e,0),mat)
        s.X=X0
    def cyl(s,p0,p1,r0,mat,r1=None,n=10,caps=True):
        r1=r0 if r1 is None else r1; p0=np.array(p0,float);p1=np.array(p1,float);d=p1-p0;L=np.linalg.norm(d);d/=L
        u=np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0]);u/=np.linalg.norm(u);v=np.cross(d,u)
        a=np.linspace(0,2*np.pi,n+1); C=np.cos(a)[:,None]*u+np.sin(a)[:,None]*v
        A=p0+C*r0;B=p1+C*r1; q=[];t=[]
        for i in range(n):
            q.append([A[i],A[i+1],B[i+1],B[i]]); k=2*np.pi*max(r0,r1)/n; t.append([[i*k,0],[i*k+k,0],[i*k+k,L],[i*k,L]])
        if caps:
            for P,pc,r,f in ((A,p0,r0,-1),(B,p1,r1,1)):
                if r<=1e-4: continue
                for i in range(0,n,2):
                    j=[i,i+1,i+2]; pts=[pc,P[j[0]],P[j[1]],P[min(j[2],n)]]
                    if f<0: pts=[pc,pts[3],pts[2],pts[1]]
                    q.append(pts); t.append([[(x-pc)@u,(x-pc)@v] for x in pts])
        q=np.array(q); 
        s.quads(q,t,mat)
    def tube(s,pts,r,mat,n=6):
        for a,b in zip(pts[:-1],pts[1:]): s.cyl(a,b,r,mat,n=n,caps=False)
    def poly(s,pts,z0,z1,side,top,holes=()):
        """extruded polygon (CCW)"""
        import mapbox_earcut as ec
        pts=np.array(pts,float); rings=[pts]+[np.array(h,float) for h in holes]; al=np.concatenate(rings); ends=np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t=ec.triangulate_float64(al,ends).reshape(-1,3)
        tri=al[t]; e1=tri[:,1]-tri[:,0];e2=tri[:,2]-tri[:,0];ar=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]; tri[ar<0]=tri[ar<0][:,::-1]
        q=np.concatenate([tri,tri[:,2:]],1); q3=np.concatenate([q,np.full((len(q),4,1),z1)],2); s.quads(q3,q,top)
        if side:
            for ri,r in enumerate(rings):
                A2=sum(r[i][0]*r[(i+1)%len(r)][1]-r[(i+1)%len(r)][0]*r[i][1] for i in range(len(r)))
                if (A2<0)==(ri==0): r=r[::-1]
                for i in range(len(r)):
                    a,b=r[i],r[(i+1)%len(r)]; s.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),side)
    def img(s,im):
        s.atlas.append(im); return len(s.atlas)-1
    def sign(s,x,y,z,w,h,im,r=0,mat='white',tilt=0):
        """upright image panel facing -y (rotated by r), centred bottom at z"""
        k=s.img(im) if not isinstance(im,int) else im
        with s.at(x,y,z,r): s.quad((-w/2,0,0),(w/2,0,0),(w/2,-math.tan(math.radians(tilt))*h,h),(-w/2,-math.tan(math.radians(tilt))*h,h),mat,img=k)
        return k
    def flat(s,x,y,z,w,h,im,r=0,mat='white'):
        k=s.img(im) if not isinstance(im,int) else im
        with s.at(x,y,z,r): s.quad((-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0),mat,img=k)
        return k
    # --- lights
    def point(s,x,y,z,col,e,r=.12): s.lights.append(('P',(s.X@[x,y,z,1])[:3],srgb(col),e,r,None))
    def spot(s,x,y,z,tx,ty,tz,col,e,ang=60,r=.15,blend=.6): s.lights.append(('S',(s.X@[x,y,z,1])[:3],srgb(col),e,r,((s.X@[tx,ty,tz,1])[:3],ang,blend)))
    def area(s,x,y,z,tx,ty,tz,col,e,w=2,h=None): s.lights.append(('A',(s.X@[x,y,z,1])[:3],srgb(col),e,w,((s.X@[tx,ty,tz,1])[:3],h or w,0)))
    def sun(s,dx,dy,dz,col,e,ang=1.5): s.lights.append(('U',np.array([dx,dy,dz],float),srgb(col),e,math.radians(ang),None))
    def probes(s,x0,y0,z0,x1,y1,z1,nx,ny,nz): s.pr.append(((x0,y0,z0),(x1,y1,z1),(nx,ny,nz)))
    # --- bake
    def build(s):
        V=np.concatenate(s.V);U=np.concatenate(s.U);mat=np.array(s.mat);grp=np.array(s.grp);au=np.array(s.au);dens=np.array(s.dens); nq=len(V)
        if s.name.startswith('depot') or s.name in('club',): V=s.nudge(V,mat,grp,au)
        P=[]
        for (a,b,n) in s.pr:
            for z in np.linspace(a[2],b[2],n[2]):
                for y in np.linspace(a[1],b[1],n[1]):
                    for x in np.linspace(a[0],b[0],n[0]):
                        e=.012; c=np.array([x,y,z])
                        for ax,sg in ((0,1),(0,-1),(1,1),(1,-1),(2,1),(2,-1)):
                            nrm=np.zeros(3);nrm[ax]=sg;u=np.zeros(3);u[(ax+1)%3]=1;v=np.cross(nrm,u)
                            P.append([c+nrm*e-u*e-v*e,c+nrm*e+u*e-v*e,c+nrm*e+u*e+v*e,c+nrm*e-u*e+v*e])
        P=np.array(P).reshape(-1,4,3); A=np.concatenate([V,P])
        w=np.maximum(np.linalg.norm(A[:,1]-A[:,0],axis=1),np.linalg.norm(A[:,2]-A[:,3],axis=1)); h=np.maximum(np.linalg.norm(A[:,3]-A[:,0],axis=1),np.linalg.norm(A[:,2]-A[:,1],axis=1))
        w[:nq]*=dens;h[:nq]*=dens
        lo,hi=.5,900.
        for _ in range(16):
            d=math.sqrt(lo*hi); r=s.pack(w,h,d,nq)
            if r is None: hi=d
            else: lo=d;best=r
        x,y,W,H=best; s.density=lo
        return V,U,mat,grp,au,P,x,y,W,H,nq
    def nudge(s,V,mat,grp,au):
        """overlapping coplanar faces flicker: sink the smaller one 6 mm into its box"""
        V=V.astype(float).copy(); N=np.cross(V[:,1]-V[:,0],V[:,2]-V[:,0]); a=np.linalg.norm(N,axis=1); N=N/np.maximum(a,1e-9)[:,None]; keep=np.array([MN[int(m)] in('line','screen','screeno','neonr','neonb','neong','neono') or M[MN[int(m)]][4]>0 for m in mat]); push=np.zeros(len(V),bool)
        gid=grp if grp.dtype.kind in 'iu' else np.unique(grp,return_inverse=True)[1]; iu=au if au.ndim==1 else np.full(len(V),-1)
        for ax in range(3):
            u=[k for k in range(3) if k!=ax]
            for sg in(-1,1):
                m=np.where((N[:,ax]*sg>.999)&(a>.004))[0]; o=V[m][:,:,ax].mean(1); q=np.argsort(o); m,o=m[q],o[q]; lo=V[m][:,:,u].min(1); hi=V[m][:,:,u].max(1)
                for i in range(len(m)):
                    j=np.arange(i+1,min(len(m),np.searchsorted(o,o[i]+.0015)))
                    if not len(j): continue
                    w=np.minimum(hi[i],hi[j])-np.maximum(lo[i],lo[j])
                    for z in j[(w>.01).all(1)&(gid[m[j]]==gid[m[i]])]:
                        A,B=m[i],m[z]; k=A if a[A]<a[B] else B
                        if not keep[k] and iu[k]<0: push[k]=True
        V[push]-=N[push][:,None,:]*.006; print('nudged',int(push.sum()),'faces'); return V
    def pack(s,w,h,d,nq):
        S=s.size; W=np.clip(np.ceil(w*d),2,S//2).astype(int);H=np.clip(np.ceil(h*d),2,S//2).astype(int); W[nq:]=4;H[nq:]=4
        if (W*H).sum()>S*S*.985: return None
        o=np.lexsort((-W,-H)); x=np.zeros(len(w),int);y=np.zeros(len(w),int);cx=cy=0;rh=0
        Wl=W[o].tolist();Hl=H[o].tolist();xl=[0]*len(o);yl=[0]*len(o)
        for i,(a,b) in enumerate(zip(Wl,Hl)):
            if cx+a>S: cx=0;cy+=rh;rh=0
            if cy+b>S: return None
            xl[i]=cx;yl[i]=cy;cx+=a;rh=max(rh,b)
        x[o]=xl;y[o]=yl
        return x,y,W,H
    def bake(s,out='/root/at/sets',blend=True):
        import bpy
        t0=time.time(); os.makedirs(out,exist_ok=True); V,U,mat,grp,au,P,x,y,W,H,nq=s.build(); S=s.size
        full=np.stack([np.stack([x,y],1),np.stack([x+W,y],1),np.stack([x+W,y+H],1),np.stack([x,y+H],1)],1)/S
        samp=np.stack([np.stack([x+.5,y+.5],1),np.stack([x+W-.5,y+.5],1),np.stack([x+W-.5,y+H-.5],1),np.stack([x+.5,y+H-.5],1)],1)/S
        bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=s.spp; c.use_denoising=False; c.max_bounces=6;c.diffuse_bounces=5; c.sample_clamp_indirect=6; c.caustics_reflective=False;c.caustics_refractive=False
        sc.render.threads_mode='FIXED'; sc.render.threads=int(os.environ.get('T','4'))
        wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=[n for n in wd.node_tree.nodes if n.type=='BACKGROUND']; bg=bg[0] if bg else wd.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value=(*s.world,1); bg.inputs[1].default_value=s.ws
        im=bpy.data.images.new('lm',S,S,float_buffer=True,alpha=False); im.colorspace_settings.name='Non-Color'
        texavg=1.0; mats=[]
        for k in MN:
            col,tx,sz,gl,em=M[k]; m=bpy.data.materials.new(k); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); lin=srgb(col)
            if em: b=nt.nodes.new('ShaderNodeEmission'); b.inputs[0].default_value=(*lin,1); b.inputs[1].default_value=em
            else: b=nt.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(*lin,1)
            nt.links.new(b.outputs[0],o.inputs[0]); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; nt.nodes.active=t; t.select=True; m.diffuse_color=(*lin,1); mats.append(m)
        # receivers must be diffuse for emitters too (emission itself added in renderer)
        def mesh(name,q,mt,uv,uvw):
            me=bpy.data.meshes.new(name); n=len(q); me.from_pydata(q.reshape(-1,3).tolist(),[],np.arange(n*4).reshape(-1,4).tolist())
            for k in mats: me.materials.append(k)
            me.polygons.foreach_set('material_index',mt); l=me.uv_layers.new(name='tex'); l.data.foreach_set('uv',uvw.reshape(-1)); l2=me.uv_layers.new(name='lm'); l2.data.foreach_set('uv',uv.reshape(-1)); me.uv_layers.active=l2; l2.active_render=True
            ob=bpy.data.objects.new(name,me); sc.collection.objects.link(ob); return ob
        gh=np.isin(grp,list(s.ghost)); obs=[mesh('set',V[~gh],mat[~gh],full[:nq][~gh],U[~gh])]
        def hide(o):
            for a in ('visible_diffuse','visible_shadow','visible_glossy','visible_transmission','visible_volume_scatter'): setattr(o,a,False)
        if gh.any(): o=mesh('cutaway',V[gh],mat[gh],full[:nq][gh],U[gh]); hide(o); obs.append(o)
        if len(P): o=mesh('probes',P,np.full(len(P),MN.index('white')),full[nq:],np.zeros((len(P),4,2))); hide(o); obs.append(o)
        from mathutils import Vector
        for i,(k,p,col,e,r,ex) in enumerate(s.lights):
            L=bpy.data.lights.new(f'{k}{i}',{'P':'POINT','S':'SPOT','A':'AREA','U':'SUN'}[k]); L.color=col/max(col.max(),1e-6); L.energy=e; o=bpy.data.objects.new(L.name,L); sc.collection.objects.link(o)
            if k=='U': L.angle=r; o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector(p).to_track_quat('-Z','Y')
            else:
                o.location=p
                if k in 'PS': L.shadow_soft_size=r
                if k=='S': L.spot_size=math.radians(ex[1]); L.spot_blend=ex[2]
                if k=='A': L.shape='RECTANGLE'; L.size=r; L.size_y=ex[1]
                if ex is not None: o.rotation_mode='QUATERNION'; o.rotation_quaternion=(Vector(ex[0])-Vector(p)).to_track_quat('-Z','Y')
        bpy.context.view_layer.update()
        for o in sc.objects: o.select_set(any(o==q for q in obs))
        bpy.context.view_layer.objects.active=obs[0]
        sc.render.bake.margin=0; sc.render.bake.use_clear=True
        with bpy.context.temp_override(scene=sc,selected_objects=obs,active_object=obs[0],object=obs[0],selected_editable_objects=obs): bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=2,use_clear=True)
        px=np.empty(S*S*4,np.float32); im.pixels.foreach_get(px); lm=px.reshape(S,S,4)[...,:3].copy(); t1=time.time()
        # guide layers so the denoiser respects chart borders
        rng=np.random.default_rng(1); alb=np.zeros((S,S,3),np.float32); cols=np.repeat(rng.random((len(x),1))*.9+.05,3,1)  # neutral guide: coloured guides tint thin strips
        for i in range(len(x)): alb[y[i]:y[i]+H[i],x[i]:x[i]+W[i]]=cols[i]
        raw=lm.copy(); lm=denoise(lm,alb)
        pc=None
        if len(P):
            pc=np.array([raw[y[i]:y[i]+4,x[i]:x[i]+4].mean((0,1)) for i in range(nq,len(x))]).reshape(-1,6,3)
        n=np.cross(V[:,1]-V[:,0],V[:,3]-V[:,0]); bad=np.linalg.norm(n,axis=1)<1e-9; n[bad]=np.cross(V[bad,1]-V[bad,0],V[bad,2]-V[bad,0]); n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
        im2,rects=s.packatlas()
        U=U.copy()
        for k,(rx,ry,rw,rh) in enumerate(rects):
            i=au==k; U[i]=np.stack([rx+U[i][...,0]*rw,ry+U[i][...,1]*rh],-1)
        gn=sorted(set(grp)); 
        np.savez_compressed(f'{out}/{s.name}.npz',V=V.astype('f4'),U=U.astype('f4'),N=n.astype('f4'),L=samp[:nq].astype('f4'),mat=mat,au=au,grp=np.array([gn.index(g) for g in grp]),gn=np.array(gn),ghost=np.array(sorted(s.ghost)),lm=lm.astype('f2'),atlas=im2,probes=np.array(json.dumps([[*map(list,p)] for p in s.pr])),pc=pc if pc is not None else np.zeros((0,6,3)),meta=np.array(json.dumps(s.meta)),world=np.array(s.world)*s.ws)
        if blend:
            for o in obs:
                if o.name=='probes': bpy.data.objects.remove(o)
            im3=bpy.data.images.new('lightmap',S,S,float_buffer=True); a=np.ones((S,S,4),'f4');a[...,:3]=lm; im3.pixels.foreach_set(a.ravel()); im3.scale(min(S,1024),min(S,1024)); im3.pack()
            bpy.data.images.remove(im); os.makedirs('/root/at/blend',exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f'/root/at/blend/set_{s.name}.blend',compress=True)
        print(f'BAKED {s.name} quads={nq} dens={s.density:.1f}tx/m probes={len(P)//6} bake={t1-t0:.0f}s total={time.time()-t0:.0f}s',flush=True)
    def packatlas(s):
        from PIL import Image
        if not s.atlas: return np.zeros((4,4,4),np.uint8),[]
        S=2048
        while True:
            A=Image.new('RGBA',(S,S)); x=y=rh=0; R=[];ok=True
            for im in s.atlas:
                w,h=im.size
                if x+w+4>S: x=0;y+=rh+4;rh=0
                if y+h>S or w>S: ok=False;break
                A.paste(im.convert('RGBA'),(x,y)); R.append(((x+.5)/S,(y+.5)/S,(w-1)/S,(h-1)/S)); x+=w+4; rh=max(rh,h)
            if ok: return np.array(A),R
            S*=2
class _X:
    def __init__(s,st,m): s.st=st;s.m=m
    def __enter__(s): s.o=s.st.X; s.st.X=s.o@s.m; return s.st
    def __exit__(s,*a): s.st.X=s.o
class _G:
    def __init__(s,st,g): s.st=st;s.g=g
    def __enter__(s): s.o=s.st.g; s.st.g=s.g; return s.st
    def __exit__(s,*a): s.st.g=s.o
def denoise(img,alb):
    """OpenImageDenoise through a throwaway Cycles compositor pass"""
    import bpy
    S=img.shape[0]; sc=bpy.data.scenes.new('dn'); 
    def mk(n,a):
        i=bpy.data.images.new(n,S,S,float_buffer=True,alpha=False); i.colorspace_settings.name='Non-Color'; b=np.ones((S,S,4),'f4'); b[...,:3]=a; i.pixels.foreach_set(b.ravel()); i.update(); return i
    I=mk('i',img);A=mk('a',alb)
    nt=bpy.data.node_groups.new('dnc','CompositorNodeTree'); sc.compositing_node_group=nt
    nt.interface.new_socket('Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    a=nt.nodes.new('CompositorNodeImage');a.image=I;b=nt.nodes.new('CompositorNodeImage');b.image=A;d=nt.nodes.new('CompositorNodeDenoise');o=nt.nodes.new('NodeGroupOutput')
    nt.links.new(a.outputs[0],d.inputs['Image']); nt.links.new(b.outputs[0],d.inputs['Albedo']); nt.links.new(d.outputs[0],o.inputs[0])
    sc.render.resolution_x=S;sc.render.resolution_y=S;sc.render.resolution_percentage=100; sc.render.use_compositing=True; sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_depth='32'; sc.view_settings.view_transform='Raw'
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; sc.render.engine='CYCLES'; sc.cycles.samples=1
    f=f'/root/at/dn_{os.getpid()}.exr'; sc.render.filepath=f; bpy.ops.render.render(write_still=True,scene='dn')
    r=bpy.data.images.load(f); r.colorspace_settings.name='Non-Color'; p=np.empty(S*S*4,'f4'); r.pixels.foreach_get(p); os.remove(f)
    for i in (I,A,r): bpy.data.images.remove(i)
    bpy.data.scenes.remove(sc); return np.maximum(p.reshape(S,S,4)[...,:3],0)
