"""AFTERTRACE renderer: baked miniature sets + animated actors + cinematic post (software OpenGL)."""
import os
os.environ.setdefault('LP_NUM_THREADS','1')
import numpy as np, moderngl as mg, math, json, sys
sys.path.insert(0,'/root/at/pl')
from tex import load as loadtex
import kitmat
VS='''#version 330
uniform mat4 VP; uniform mat4 M; uniform vec4 clip;
in vec3 p; in vec3 n; in vec2 uv; in vec2 lm; in vec3 col; in vec3 g;
out vec3 wp; out vec3 wn; out vec2 u; out vec2 l; flat out vec3 c; flat out vec3 k;
void main(){ vec4 w=M*vec4(p,1); wp=w.xyz; wn=mat3(M)*n; u=uv; l=lm; c=col; k=g; gl_Position=VP*w; gl_ClipDistance[0]=dot(w,clip);}'''
COMMON='''
uniform vec3 eye; uniform vec3 fogc; uniform vec4 fogp; uniform vec3 sky; uniform int nl; uniform vec4 lp[8]; uniform vec4 lc[8]; uniform vec4 ld[8]; uniform float expo;
vec3 dyn(vec3 p,vec3 n,vec3 v,vec3 alb,float gl){ vec3 o=vec3(0); for(int i=0;i<nl;i++){ vec3 d=lp[i].xyz-p; float r2=dot(d,d); vec3 L=d*inversesqrt(r2); float a=1./(r2+lp[i].w); if(ld[i].w>-1.){ float c=dot(-L,ld[i].xyz); a*=smoothstep(ld[i].w,mix(ld[i].w,1.,.55),c);} float nd=max(dot(n,L),0.); vec3 h=normalize(L+v); o+=lc[i].rgb*a*(alb*nd+gl*gl*.5*pow(max(dot(n,h),0.),24.)*nd);} return o;}
vec3 fog(vec3 c,vec3 p){ float d=distance(p,eye); float h=exp(-max(p.z-fogp.y,0.)*fogp.z); float f=1.-exp(-pow(d*fogp.x,1.35)*h); return mix(c,fogc,clamp(f,0.,fogp.w)); }
'''
FS='''#version 330
in vec3 wp; in vec3 wn; in vec2 u; in vec2 l; flat in vec3 c; flat in vec3 k; out vec4 o;
uniform sampler2D LM; uniform sampler2D AT; uniform sampler2DArray TX; uniform sampler2D RF; uniform vec4 rf; uniform vec2 res; uniform float emi; uniform float dimm; uniform vec3 tint; uniform mat4 VP; uniform float alphaG; uniform float tm;
'''+COMMON+'''
void main(){ vec3 n=normalize(wn); vec3 v=normalize(eye-wp); if(alphaG<1.){ vec2 q=mod(floor(gl_FragCoord.xy),4.); float d=fract(dot(q,vec2(.25,.0625))+.5*mod(q.x+q.y,2.)); if(d>alphaG) discard; }
 vec3 a; if(k.x<-.5){ vec4 t=texture(AT,u); a=mix(c,pow(t.rgb,vec3(2.2)),t.a);} else { vec2 tu=u; float t=texture(TX,vec3(tu,k.x)).r*2.; a=c*t; }
 vec3 L=texture(LM,l).rgb*dimm*tint; vec3 r=a*L; float gl=k.y;
 r+=dyn(wp,n,v,a,gl);
 float F=.04+.96*pow(1.-max(dot(n,v),0.),5.);
 if(k.z>0.) r+=a*k.z*emi*(k.x<-.5?1.:1.);
 else if(gl>.02){ vec3 R=reflect(-v,n); vec3 env=mix(fogc*.7,sky,smoothstep(-.1,.7,R.z));
   if(rf.w>.5 && n.z>.9 && abs(wp.z-rf.x)<rf.y){ float w=texture(TX,vec3(wp.xy*.07,4.)).r*2.; float w2=texture(TX,vec3(wp.xy*.023+.3,3.)).r*2.; float wet=clamp((w2-.93)*3.2+.5,0.,1.); vec2 s=gl_FragCoord.xy/res; vec3 q=vec3(0); float ww=0.; vec2 jit=(vec2(w,w2)-1.)*.02; if(rf.z>0.) jit+=vec2(sin(wp.x*3.+tm*1.3)+sin(wp.y*5.1-tm),sin(wp.y*4.+wp.x*2.+tm*1.7))*.0035*rf.z;
      for(int i=-3;i<=3;i++){ float g=exp(-float(i*i)*.18); q+=g*texture(RF,s+jit+vec2(0.,float(i)*.0065*(1.6-gl))).rgb; ww+=g; } q/=ww;
      float fr=mix(min(.12*rf.w,.7),1.,F)*gl*mix(.35,1.25,rf.z>0.?.9:wet); r=r*(1.-.35*gl*(rf.z>0.?1.:wet))+q*fr; }
   else r+=env*(F*gl*gl*.9)*max(.15,min(1.,dot(L,vec3(.6))+.15)); }
 o=vec4(fog(r,wp),distance(wp,eye)); }'''
VA='''#version 330
uniform mat4 VP; uniform mat4 B[32]; uniform vec4 clip; in vec3 p; in vec3 n; in vec4 col; in vec3 g; in vec4 bi; in vec4 bw; out vec3 wp; out vec3 wn; out vec4 c; out vec3 k;
void main(){ mat4 m=B[int(bi.x)]*bw.x+B[int(bi.y)]*bw.y+B[int(bi.z)]*bw.z+B[int(bi.w)]*bw.w; vec4 w=m*vec4(p,1); wp=w.xyz; wn=mat3(m)*n; c=col; k=g; gl_Position=VP*w; gl_ClipDistance[0]=dot(w,clip);}'''
FA='''#version 330
in vec3 wp; in vec3 wn; in vec4 c; in vec3 k; out vec4 o; uniform vec3 AC[6]; uniform vec3 rimc; uniform float emi; uniform float alphaG; uniform float blendA;
'''+COMMON+'''
void main(){ vec3 n=normalize(wn); vec3 v=normalize(eye-wp); if(!gl_FrontFacing) n=-n; if(alphaG<1. && blendA<.5){ vec2 q=mod(floor(gl_FragCoord.xy),4.); float d=fract(dot(q,vec2(.25,.0625))+.5*mod(q.x+q.y,2.)); if(d>alphaG) discard; }
 vec3 q=n*n; vec3 amb=q.x*AC[n.x>0.?0:1]+q.y*AC[n.y>0.?2:3]+q.z*AC[n.z>0.?4:5]; vec3 avg=(AC[0]+AC[1]+AC[2]+AC[3]+AC[4]+AC[5])/6.; amb=mix(avg,amb,.92);
 float ao=c.a; vec3 a=c.rgb; vec3 r=a*amb*ao; float gl=k.x; vec3 R=reflect(-v,n); vec3 rq=R*R; vec3 env=rq.x*AC[R.x>0.?0:1]+rq.y*AC[R.y>0.?2:3]+rq.z*AC[R.z>0.?4:5]; float F=.04+.96*pow(1.-max(dot(n,v),0.),5.);
 r+=env*mix(.04,1.,F)*gl*ao*.8; r+=dyn(wp,n,v,a,gl)*mix(.5,1.,ao); r+=rimc*pow(1.-max(dot(n,v),0.),3.)*ao*(avg*1.2+.004); r+=a*k.y*emi;
 o=blendA>.5?vec4(fog(r,wp)*alphaG,alphaG):vec4(fog(r,wp),distance(wp,eye)); }'''
VQ='''#version 330
in vec2 p; out vec2 u; void main(){u=p*.5+.5; gl_Position=vec4(p,0,1);}'''
VSPR='''#version 330
uniform mat4 VP; in vec3 p; in vec2 q; in vec4 col; out vec2 u; out vec4 c; out vec3 w; void main(){u=q;c=col;w=p;gl_Position=VP*vec4(p,1);}'''
FSPR='''#version 330
in vec2 u; in vec4 c; in vec3 w; out vec4 o; uniform vec3 eye; void main(){ float m=c.a; float a; if(m<1.5){ float d=length(u); a=pow(max(1.-d,0.),2.2);} else if(m<2.5){ float x=1.-abs(u.x); a=pow(max(x,0.),1.6)*pow(max(1.-u.y,0.),1.5);} else if(m<3.5){a=smoothstep(1.,.55,abs(u.x));} else {a=1.;} o=vec4(c.rgb*a,0); }'''
FSH='''#version 330
in vec2 u; in vec4 c; in vec3 w; out vec4 o; void main(){ float d=length(u); float a=pow(max(1.-d,0.),1.5)*c.a; o=vec4(0,0,0,a);}'''
FDOWN='''#version 330
in vec2 u; out vec4 o; uniform sampler2D T; uniform vec2 px; uniform float th; void main(){ vec3 s=vec3(0); for(int i=0;i<4;i++){ vec2 d=vec2(i&1,i>>1)*2.-1.; s+=min(texture(T,u+d*px).rgb,vec3(30.)); } s*=.25; float l=max(s.r,max(s.g,s.b)); s*=th>0.?smoothstep(th,th*3.,l):1.; o=vec4(s,1);}'''
FBL='''#version 330
in vec2 u; out vec4 o; uniform sampler2D T; uniform vec2 d; void main(){ vec3 s=texture(T,u).rgb*.204; s+=(texture(T,u+d*1.41).rgb+texture(T,u-d*1.41).rgb)*.304; s+=(texture(T,u+d*3.29).rgb+texture(T,u-d*3.29).rgb)*.094; o=vec4(s,1);}'''
FDOF='''#version 330
in vec2 u; out vec4 o; uniform sampler2D T; uniform vec2 px; uniform vec3 dof; float coc(float z){ return clamp(abs(z-dof.x)/max(z,.01)*dof.y,0.,dof.z);} 
void main(){ vec4 c=texture(T,u); float r0=coc(c.a); vec3 s=min(c.rgb,vec3(40.)); float w=1.; float mr=0.; for(int i=0;i<28;i++){ float a=float(i)*2.39996; float rr=sqrt((float(i)+.7)/28.)*dof.z; vec4 q=textureLod(T,u+vec2(cos(a),sin(a))*rr*px,0.); float r=coc(q.a); r=q.a>c.a?min(r,r0*1.6):r; float k=smoothstep(rr-1.5,rr+1.,r); s+=min(q.rgb,vec3(40.))*k; w+=k; mr=max(mr,k*r);} o=vec4(s/w,clamp(max(r0,mr*.8)/2.2,0.,1.)); }'''
FRES='''#version 330
in vec2 u; out vec4 o; uniform sampler2D T; uniform vec2 px;
vec3 fetch(vec2 u){ vec2 q=px*.27; vec3 a=min(texture(T,u+vec2(q.x,q.y*.4)).rgb,vec3(60.)),b=min(texture(T,u+vec2(-q.x*.4,q.y)).rgb,vec3(60.)),c=min(texture(T,u-vec2(q.x,q.y*.4)).rgb,vec3(60.)),d=min(texture(T,u+vec2(q.x*.4,-q.y)).rgb,vec3(60.)); float A=1./(1.+max(a.r,max(a.g,a.b))),B=1./(1.+max(b.r,max(b.g,b.b))),C=1./(1.+max(c.r,max(c.g,c.b))),D=1./(1.+max(d.r,max(d.g,d.b))); return (a*A+b*B+c*C+d*D)/(A+B+C+D); } 
void main(){ o=vec4(fetch(u),1); }'''
FPOST='''#version 330
in vec2 u; out vec4 o; uniform sampler2D T; uniform sampler2D D; uniform sampler2D B0; uniform sampler2D B1; uniform sampler2D B2; uniform float expo; uniform float bloom; uniform vec3 lift; uniform vec3 gain; uniform float sat; uniform float vig; uniform float seed; uniform float fade; uniform float contrast; uniform float fx; uniform vec2 px;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);} float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);} 
vec3 fetch(vec2 u){ return texture(T,u).rgb; }
float lum(vec3 c){return dot(c/(1.+c),vec3(.3,.6,.1));}
void main(){ vec3 c=fetch(u);
 if(fx>.5){ float m=lum(c),n=lum(fetch(u+vec2(0,px.y))),s=lum(fetch(u-vec2(0,px.y))),e=lum(fetch(u+vec2(px.x,0))),w=lum(fetch(u-vec2(px.x,0))); float mx=max(m,max(max(n,s),max(e,w))),mn=min(m,min(min(n,s),min(e,w))); if(mx-mn>max(.03,mx*.10)){ vec2 d=vec2(-(n-s),(e-w)); vec2 dir=normalize(d+1e-5)*px; vec3 a=.5*(fetch(u+dir*.5)+fetch(u-dir*.5)); vec3 b=.5*a+.25*(fetch(u+dir*1.4)+fetch(u-dir*1.4)); float lb=lum(b); c=(lb<mn||lb>mx)?a:b; } }
 vec4 d=.25*(texture(D,u+px*vec2(1.6,.7))+texture(D,u+px*vec2(-.7,1.6))+texture(D,u-px*vec2(1.6,.7))+texture(D,u+px*vec2(.7,-1.6))); c=mix(c,d.rgb,d.a);
 c+=(texture(B0,u).rgb*.5+texture(B1,u).rgb*.8+texture(B2,u).rgb*1.)*bloom; c*=expo; vec2 q=u-.5; c*=1.-vig*smoothstep(.12,.85,dot(q,q)*2.1);
 c=aces(c*.8); c=pow(c,vec3(1./2.2)); c=mix(vec3(.5),c,contrast)+0.; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,sat); c=c*gain+lift*(1.-c)*(1.-c); c+=(h(u*vec2(1920,1080))-.5)*.022*(1.-.5*l); o=vec4(clamp(c,0.,1.)*fade,1);}'''
def look(eye,at,roll=0,up=(0,0,1)):
    e=np.array(eye,float);f=np.array(at,float)-e;f/=np.linalg.norm(f);s=np.cross(f,up);s/=max(np.linalg.norm(s),1e-9);u=np.cross(s,f)
    if roll: a=math.radians(roll); s,u=s*math.cos(a)+u*math.sin(a),u*math.cos(a)-s*math.sin(a)
    m=np.eye(4);m[0,:3]=s;m[1,:3]=u;m[2,:3]=-f;m[:3,3]=-m[:3,:3]@e; return m
def persp(fov,asp,n=.05,f=900):
    t=1/math.tan(math.radians(fov)/2); m=np.zeros((4,4));m[0,0]=t/asp;m[1,1]=t;m[2,2]=(f+n)/(n-f);m[2,3]=2*f*n/(n-f);m[3,2]=-1; return m
class Mesh: pass
class Renderer:
    def __init__(s,W=1920,H=1080,ms=0,ss=1.5):
        s.W,s.H,s.ms=W,H,0; s.SW,s.SH=SW,SH=int(W*ss)//2*2,int(H*ss)//2*2; s.c=c=mg.create_standalone_context(backend='egl')
        P=lambda v,f:c.program(vertex_shader=v,fragment_shader=f)
        s.ps=P(VS,FS);s.pa=P(VA,FA);s.pspr=P(VSPR,FSPR);s.psh=P(VSPR,FSH);s.pdown=P(VQ,FDOWN);s.pbl=P(VQ,FBL);s.pdof=P(VQ,FDOF);s.ppost=P(VQ,FPOST);s.pres=P(VQ,FRES)
        q=c.buffer(np.array([-1,-1,3,-1,-1,3],'f4').tobytes()); s.fs={p:c.vertex_array(p,[(q,'2f','p')]) for p in (s.pdown,s.pbl,s.pdof,s.ppost,s.pres)}
        T=lambda w,h,n=4,d='f2':c.texture((w,h),n,dtype=d)
        s.col=T(SW,SH); s.fb=c.framebuffer([s.col],c.depth_renderbuffer((SW,SH)))
        s.fbm=None
        s.rt=T(W//3,H//3); s.rfb=c.framebuffer([s.rt],c.depth_renderbuffer((W//3,H//3)))
        s.dt=T(W//2,H//2); s.dfb=c.framebuffer([s.dt])
        s.rs=T(W,H); s.rsfb=c.framebuffer([s.rs]); s.bl=[]
        for k in (4,8,16): s.bl.append([(t,c.framebuffer([t])) for t in (T(W//k,H//k),T(W//k,H//k))])
        s.out=T(W,H,4,'f1'); s.ofb=c.framebuffer([s.out])
        for t in [s.rt,s.dt,s.rs]+[t for l in s.bl for t,_ in l]+[s.col]: t.repeat_x=t.repeat_y=False; t.filter=(mg.LINEAR,mg.LINEAR)
        n,a=loadtex(); s.tn=n; s.tx=c.texture_array((a.shape[1],a.shape[2],len(n)),1,a.tobytes()); s.tx.build_mipmaps(); s.tx.filter=(mg.LINEAR_MIPMAP_LINEAR,mg.LINEAR)
        s.sets={}; s.dynb=c.buffer(reserve=4*9*6*6000,dynamic=True); s.vspr=c.vertex_array(s.pspr,[(s.dynb,'3f 2f 4f','p','q','col')]); s.vsh=c.vertex_array(s.psh,[(s.dynb,'3f 2f 4f','p','q','col')])
        c.enable(mg.DEPTH_TEST)
    def load(s,name,d='/root/at/sets'):
        if name in s.sets: return s.sets[name]
        for k in list(s.sets):
            if len(s.sets)>2: o=s.sets.pop(k); [x.release() for x in (o.lm,o.at,o.vb,o.ib)]
        z=np.load(f'{d}/{name}.npz',allow_pickle=False); o=Mesh(); nq=len(z['V']); col,tx,sz,gl,em=kitmat.table(s.tn); m=z['mat']; au=z['au']
        A=np.zeros((nq,4,16),'f4'); A[...,0:3]=z['V']; A[...,3:6]=z['N'][:,None]; U=z['U'].copy(); img=au>=0; U[~img]/=sz[m[~img]][:,None,None]; A[...,6:8]=U; A[...,8:10]=z['L']; A[...,10:13]=col[m][:,None]; A[...,13]=np.where(img,-1,tx[m])[:,None]; A[...,14]=gl[m][:,None]; A[...,15]=em[m][:,None]
        g=z['grp']; od=np.argsort(g,kind='stable'); A=A[od]; g=g[od]; o.names=list(z['gn']); o.rng={}
        for i,n in enumerate(o.names):
            w=np.where(g==i)[0]; o.rng[n]=(int(w[0])*6,len(w)*6)
        ix=(np.arange(nq)[:,None]*4+np.array([0,1,2,0,2,3])).astype('i4')
        o.vb=s.c.buffer(A.tobytes()); o.ib=s.c.buffer(ix.tobytes()); o.va=s.c.vertex_array(s.ps,[(o.vb,'3f 3f 2f 2f 3f 3f','p','n','uv','lm','col','g')],o.ib); o.ctr=A[...,0:3].copy(); o.ix=ix; o.gid=g
        lm=z['lm']; o.lm=s.c.texture(lm.shape[1::-1],3,lm.tobytes(),dtype='f2'); o.lm.filter=(mg.LINEAR,mg.LINEAR)
        at=z['atlas']; o.at=s.c.texture(at.shape[1::-1],4,at.tobytes()); o.at.build_mipmaps(); o.at.filter=(mg.LINEAR_MIPMAP_LINEAR,mg.LINEAR)
        o.pr=json.loads(str(z['probes'])); o.pc=z['pc']; o.meta=json.loads(str(z['meta'])); o.world=z['world']; s.sets[name]=o; return o
    def ambient(s,o,p):
        i0=0
        for a,b,n in o.pr:
            k=n[0]*n[1]*n[2]; inside=all(a[j]-1.5<=p[j]<=b[j]+1.5 for j in range(3))
            if inside or (a,b,n)==tuple(o.pr[-1]) or [a,b,n]==o.pr[-1]:
                g=o.pc[i0:i0+k].reshape(n[2],n[1],n[0],6,3); f=[np.clip((p[j]-a[j])/max(b[j]-a[j],1e-6),0,1)*(n[j]-1) for j in range(3)]; r=np.zeros((6,3)); wt=0
                for dz in (0,1):
                    for dy in (0,1):
                        for dx in (0,1):
                            ii=[min(int(f[0])+dx,n[0]-1),min(int(f[1])+dy,n[1]-1),min(int(f[2])+dz,n[2]-1)]; w=1
                            for j,d in enumerate((dx,dy,dz)): t=f[j]-int(f[j]); w*=t if d else 1-t
                            q=g[ii[2],ii[1],ii[0]]; w*=1e-3 if q.sum()<1e-4 else 1; r+=q*w; wt+=w
                return r/max(wt,1e-6)
            i0+=k
        return np.tile(np.array(o.world)*3+.05,(6,1))
    def mesh(s,V,N,C,G,BI=None,BW=None,F=None):
        """actor mesh. C rgba(ao) linear, G gloss,emit,0"""
        n=len(V); BI=np.zeros((n,4)) if BI is None else BI; BW=np.tile([1,0,0,0],(n,1)) if BW is None else BW
        A=np.concatenate([V,N,C,G,BI,BW],1).astype('f4'); m=Mesh(); m.vb=s.c.buffer(A.tobytes()); m.ib=s.c.buffer(np.asarray(F,'i4').tobytes()); m.va=s.c.vertex_array(s.pa,[(m.vb,'3f 3f 4f 3f 4f 4f','p','n','col','g','bi','bw')],m.ib); return m
    def _set(s,p,k,v):
        if k in p: 
            u=p[k]
            if hasattr(v,'shape'): u.write(np.asarray(v,'f4').tobytes())
            else: u.value=v
    def draw(s,F):
        """F: frame dict"""
        c=s.c;o=F['set']; W,H=s.W,s.H; e=np.array(F['eye'],float); V=look(e,F['at'],F.get('roll',0)); P=persp(F.get('fov',35),W/H,F.get('near',.05)); VP=P@V
        sh=F.get('shift')
        if sh: S=np.eye(4);S[0,3]=sh[0];S[1,3]=sh[1]; VP=S@VP if False else VP; 
        fog=F.get('fog',(0,0,0,0)); fc=np.array(F.get('fogc',(.02,.03,.045)),float); lights=F.get('lights',[])[:8]
        for p in (s.ps,s.pa):
            s._set(p,'eye',tuple(e)); s._set(p,'fogc',tuple(fc)); s._set(p,'fogp',tuple(fog)); s._set(p,'sky',tuple(F.get('sky',fc*1.5))); s._set(p,'nl',len(lights))
            if lights:
                A=np.zeros((3,8,4),'f4'); A[2,:,3]=-2
                for i,l in enumerate(lights): A[0,i]=[*l['p'],l.get('r',.02)]; A[1,i,:3]=np.array(l['c'])*l.get('e',1); 
                for i,l in enumerate(lights):
                    if 'd' in l: d=np.array(l['d'],float); A[2,i]=[*(d/np.linalg.norm(d)),math.cos(math.radians(l.get('ang',30)))]
                for k,a in zip(('lp','lc','ld'),A): s._set(p,k,a)
            s._set(p,'emi',F.get('emi',1.))
        s._set(s.ps,'dimm',F.get('dim',1.)); s._set(s.ps,'tint',tuple(F.get('tint',(1.,1.,1.)))); s._set(s.ps,'tm',float(F.get('t',0)))
        o.lm.use(0);o.at.use(1);s.tx.use(2);s.rt.use(3)
        for k,i in (('LM',0),('AT',1),('TX',2),('RF',3)): s._set(s.ps,k,i)
        act=F.get('actors',[])
        for a in act:
            if 'ac' not in a: a['ac']=s.ambient(o,a.get('pp',a['B'][0][:3,3]))*F.get('dim',1.)*np.array(F.get('tint',(1,1,1)))
        def scene(VP,clip,refl):
            s._set(s.ps,'VP',VP.T.astype('f4')); s._set(s.ps,'clip',clip); s._set(s.pa,'VP',VP.T.astype('f4')); s._set(s.pa,'clip',clip)
            gx=F.get('groups',{})
            for n in o.names:
                g=gx.get(n,{}); al=g.get('a',1.)
                if al<=0: continue
                if refl and n in F.get('norefl',()): continue
                s._set(s.ps,'M',np.asarray(g.get('m',np.eye(4)),'f4').T); s._set(s.ps,'alphaG',float(al)); s._set(s.ps,'emi',F.get('emi',1.)*g.get('emi',1.)); a,b=o.rng[n]; o.va.render(first=a,vertices=b)
            def one(a):
                B=np.zeros((32,4,4),'f4'); b=np.asarray(a['B']); B[:len(b)]=b.transpose(0,2,1); s._set(s.pa,'B',B); s._set(s.pa,'AC',np.asarray(a['ac'],'f4')); s._set(s.pa,'rimc',tuple(a.get('rim',F.get('rim',(.35,.45,.6))))); s._set(s.pa,'alphaG',float(a.get('a',1.))); s._set(s.pa,'emi',F.get('emi',1.)*a.get('emi',1.)); a['mesh'].va.render()
            s._set(s.pa,'blendA',0.); soft=[]
            for a in act:
                if refl and not a.get('refl',True): continue
                if a.get('a',1.)<1. and not refl: soft.append(a)
                else: one(a)
            if soft:   # motion-blurred rotor blades: true transparency, no screen-door pattern
                c.enable(mg.BLEND); c.blend_func=(mg.ONE,mg.ONE_MINUS_SRC_ALPHA,mg.ZERO,mg.ONE); f_=c.fbo; f_.depth_mask=False; s._set(s.pa,'blendA',1.)
                for a in soft: one(a)
                f_.depth_mask=True; c.disable(mg.BLEND); s._set(s.pa,'blendA',0.)
        rf=F.get('refl'); c.disable(mg.CULL_FACE)
        d2=((o.ctr-e.astype('f4'))**2).sum(2); od=np.lexsort((d2.min(1)+.25*d2.max(1),o.gid)); o.ib.write(o.ix[od].tobytes())   # front-to-back inside each group: saves overdraw
        spr=F.get('sprites',[]); shd=F.get('shadows',[]); rib=F.get('ribbons',[])
        if rf:
            z=rf[0]; R=np.eye(4);R[2,2]=-1;R[2,3]=2*z; s._set(s.ps,'rf',(0,0,0,0)); s.rfb.use(); s.rfb.clear(*fc,200); c.enable_direct(0x3000); scene(VP@R,(0,0,1,-z-.012),True); c.disable_direct(0x3000); 
            if spr or rib: s._spr(VP@R,V,e,spr,rib,refl=z)
            s._set(s.ps,'rf',(z,rf[1],rf[2] if len(rf)>2 else 0,rf[3] if len(rf)>3 else 1.))
        else: s._set(s.ps,'rf',(0,0,0,0))
        fb=s.fbm or s.fb; fb.use(); bg=F.get('bg',fc); fb.clear(*bg,400.); s._set(s.ps,'res',(s.SW,s.SH)); scene(VP,(0,0,0,1),False)
        if shd: s._shadow(VP,shd)
        if spr or rib: s._spr(VP,V,e,spr,rib)
        if s.fbm: c.copy_framebuffer(s.fbr,s.fbm)
        c.disable(mg.DEPTH_TEST); s.col.use(0)
        def fsq(p,fb,**k):
            fb.use(); [s._set(p,a,b) for a,b in k.items()]; s.fs[p].render()
        dof=F.get('dof'); 
        if dof: fsq(s.pdof,s.dfb,T=0,px=(1/W,1/H),dof=(dof[0],dof[1],dof[2] if len(dof)>2 else 14.))
        src=0; s.col.use(0)
        for i,((a,fa),(b,fb2)) in enumerate(s.bl):
            fsq(s.pdown,fa,T=0,px=(1/fa.width*.25,1/fa.height*.25),th=F.get('bth',1.1) if i==0 else 0.)
            a.use(0); fsq(s.pbl,fb2,T=0,d=(1/fa.width,0.)); b.use(0); fsq(s.pbl,fa,T=0,d=(0.,1/fa.height)); a.use(0)
        s.col.use(0); fsq(s.pres,s.rsfb,T=0,px=(1/W,1/H)); s.rs.use(0)
        if dof: s.dt.use(1)
        else: s.dfb.use(); s.dfb.clear(0,0,0,0); s.dt.use(1)
        for i in range(3): s.bl[i][0][0].use(2+i)
        fsq(s.ppost,s.ofb,T=0,D=1,B0=2,B1=3,B2=4,expo=F.get('expo',1.),bloom=F.get('bloom',.22),lift=tuple(F.get('lift',(.012,.018,.028))),gain=tuple(F.get('gain',(1.02,1.,.97))),sat=F.get('sat',.96),vig=F.get('vig',.75),seed=F.get('seed',0.)%97,fade=F.get('fade',1.),contrast=F.get('contrast',1.06),fx=1.,px=(1/W,1/H))
        c.enable(mg.DEPTH_TEST)
        a=np.frombuffer(s.ofb.read(components=4,alignment=1),np.uint8).reshape(H,W,4)[::-1].copy(); s.VP=VP; return a
    def project(s,p):
        q=s.VP@np.array([*p,1.]); 
        return None if q[3]<=.01 else (float((q[0]/q[3]*.5+.5)*s.W),float((.5-q[1]/q[3]*.5)*s.H),float(q[3]))
    def _shadow(s,VP,L):
        D=[]
        for x,y,z,rx,ry,rot,a in L:
            c,n=math.cos(rot),math.sin(rot); P=[]
            for q in ((-1,-1),(1,-1),(1,1),(-1,-1),(1,1),(-1,1)): X,Y=q[0]*rx,q[1]*ry; P.append([x+X*c-Y*n,y+X*n+Y*c,z+.012,*q,0,0,0,a])
            D+=P
        D=np.array(D,'f4'); s.dynb.orphan(); s.dynb.write(D.tobytes()); s._set(s.psh,'VP',VP.T.astype('f4')); c=s.c; c.enable(mg.BLEND); c.blend_func=(mg.ZERO,mg.ONE_MINUS_SRC_ALPHA,mg.ZERO,mg.ONE); s.fb.depth_mask=False; (s.fbm or s.fb).depth_mask=False; s.vsh.render(vertices=len(D)); (s.fbm or s.fb).depth_mask=True; s.fb.depth_mask=True; c.disable(mg.BLEND)
    def _spr(s,VP,V,e,L,ribs,refl=None):
        D=[]; r=V[0,:3];u=V[1,:3]
        if L:
            A=np.array([[*x[0],x[1],*x[2],x[3] if len(x)>3 else 1.] for x in L],float) # pos,size,rgb,mode
            dd=np.linalg.norm(A[:,:3]-e,axis=1); kk=np.clip(1-A[:,3]*1.0/np.maximum(dd,1e-6),.25,1); A[:,:3]=e+(A[:,:3]-e)*kk[:,None]; A[:,3]*=kk
            Q=np.array([(-1,-1),(1,-1),(1,1),(-1,-1),(1,1),(-1,1)],float); P=A[:,None,:3]+(Q[None,:,0,None]*r+Q[None,:,1,None]*u)*A[:,None,3,None]
            D.append(np.concatenate([P,np.broadcast_to(Q,(len(A),6,2)),np.broadcast_to(A[:,None,4:8],(len(A),6,4))],2).reshape(-1,9))
        for R in ribs:
            pts=np.asarray(R['p'],float)
            if len(pts)<2: continue
            w=R['w']; col=np.array(R['c'],float); mode=R.get('m',3.); d=np.gradient(pts,axis=0); v=pts-e; sd=np.cross(d,v); sd/=np.maximum(np.linalg.norm(sd,axis=1,keepdims=True),1e-9); W=np.broadcast_to(np.asarray(w,float),(len(pts),))[:,None]; a=pts-sd*W;b=pts+sd*W; t=np.linspace(0,1,len(pts)); n=len(pts)-1
            def vv(p,x,i): return np.concatenate([p[i],np.full((n,1),x),t[i][:,None],np.broadcast_to(col,(n,3)),np.full((n,1),mode)],1)
            i=np.arange(n);j=i+1; D.append(np.stack([vv(a,-1,i),vv(b,1,i),vv(b,1,j),vv(a,-1,i),vv(b,1,j),vv(a,-1,j)],1).reshape(-1,9))
        if not D: return
        D=np.concatenate(D).astype('f4')[:36000]; s.dynb.orphan(); s.dynb.write(D.tobytes()); s._set(s.pspr,'VP',VP.T.astype('f4')); c=s.c; c.enable(mg.BLEND); c.blend_func=(mg.ONE,mg.ONE,mg.ZERO,mg.ONE); fb=c.fbo; fb.depth_mask=False; s.vspr.render(vertices=len(D)); fb.depth_mask=True; c.disable(mg.BLEND)
