"""Shot engine: timeline from narration, Frame helper, resumable per-shot renderer.
usage: film.py plan | still <shotkey|idx>[@u] ... | render <k> <n> | list"""
import sys,os,json,math,hashlib,subprocess,inspect,time
sys.path.insert(0,'/root/at/pl')
import numpy as np
from anim import *
from human import J
import ov
FPS=24
NARR='/root/at/narr/'; OUT='/root/at/shots/'
SCR='/root/at/pl/../SCRIPT/script.txt'
# ---------------- timeline
LEAD=13.85  # wordless opening at the steel door before the first line
GAP=dict(a105=1.2,a106=2.2,a109=1.0,a111=1.0,a113=1.4,a114=2.2,b106=1.0,b109=1.2,b114=2.0,b205=1.0,b213=2.0,b302=1.0,b305=1.8,b306=2.4,b308=1.0,b309=2.4,c103=1.5,c105=1.4,c107=1.0,c112=1.4,c113=2.2,c205=1.4,c209=1.6,c211=1.6,c214=1.4,c216=2.6,c304=1.2,c307=1.6,c308=1.0,c310=2.2,c404=1.8,c408=1.4,c410=1.6,c413=2.8,d101=1.0,d107=1.6,d109=1.4,d111=1.6,d113=1.0,d115=1.2,d116=2.4,e105=2.0,e204=1.0,e207=1.8,e208=1.4,e209=1.6,e216=2.0,e217=2.2,e304=1.2,e307=1.4,e308=2.0,e403=1.6,e405=1.0,e408=1.0,e410=2.4,f101=1.0,f104=1.2,f106=1.6,f107=1.4,f111=1.4,f114=2.2,f205=1.4,f206=1.0,f207=1.2,f212=2.0,f303=1.0,f308=1.6,f310=2.4,g101=1.0,g105=1.4,g108=2.0,g201=.9,g203=1.0,g206=1.8,g301=1.0,g302=1.0,g305=2.4,h101=1.0,h105=1.8,h201=1.0,h203=1.0,h204=1.4,h205=2.2,h301=1.2,h303=1.2,h304=2.0,h305=3.0)
# wordless suspense: seconds of silence after a line (replaces GAP*1.3)
HOLD=dict(a105=6.4,a106=3.6,a108=3.6,a109=3.6,a110=4.0,b305=8.0,b306=3.6,b309=6.2,c105=4.2,c107=4.6,c112=3.0,c113=7.0,c203=4.4,c204=3.4,c205=2.4,c207=4.2,c208=2.6,c210=3.8,c211=3.6,c212=1.0,c212b=6.6,c213=4.2,c214=2.6,c215=1.2,c216=7.4,
 c302=3.6,c304=2.6,c305=5.0,c306=4.4,c307=2.6,c403=1.6,c404=4.4,c406=1.2,c407=1.4,c408=4.0,c409=4.2,c410=2.8,c411=2.6,c412=1.6,d105=2.6,d116=3.6,e207=2.8,e216=3.6,e305=3.2,e307=2.4,e308=2.,e403=2.0,e405=1.6,f105=2.6,f106=1.8,f110=1.6,f111=2.6,f301=3.2,f308=2.0)
NEWBEATS=('c212b',)
def timeline():
    """returns beats{id:(start,dur)}, cards{key:(start,dur)}, total"""
    t=LEAD; B={};C={}; act=0; first=True
    for l in open(SCR):
        l=l.strip()
        if l.startswith('#'):
            if 'TITLE' in l: C['TITLE']=(t,15.); t+=15.
            else:
                act+=1
                if act>2: C['CH%d'%act]=(t,7.); t+=7.6
                elif act==2: C['CH2']=(t,7.); t+=7.6
        elif l.startswith('['):
            i=l[1:l.index(']')]; j=json.load(open(NARR+i+'.json')); d=j['dur']; B[i]=(t,d); g0=GAP.get(i,.70)*1.3; g=HOLD.get(i,g0)
            base=0. if i in NEWBEATS else d-sum(x[1] for x in j.get('pauses',[]))+g0; g+=(round((d+g-base)*FPS)/FPS+base)-(d+g)   # added time in whole frames: untouched shots keep their exact length
            t+=d+g
    C['OUTRO']=(t,27.); t+=27.; C['PRE']=(0.,LEAD)
    return B,C,t
B,C,TOTAL=timeline()
CUES={i:[c[0] for c in json.load(open(NARR+i+'.json'))['cues']] for i in B}
PAUSES={i:json.load(open(NARR+i+'.json')).get('pauses',[]) for i in B}
def when(k):
    """'a104' | 'a104@2' (cue) | 'a104+3.2' | 'a104>1' (1 s after the line ends) | 'c204~0+1' (1 s into its first inner pause) | 'TITLE' | 'CH3' -> absolute seconds"""
    off=0.; 
    if '>' in k: k,o=k.split('>'); return B[k][0]+B[k][1]+float(o or 0)
    if '+' in k: k,o=k.split('+'); off=float(o)
    if '~' in k: k,n=k.split('~'); return B[k][0]+PAUSES[k][int(n)][0]+off
    if '@' in k: k,c=k.split('@'); off+=CUES[k][int(c)]
    return (B[k][0] if k in B else C[k][0])+off-(.18 if k in B and off==0 else 0)
SH=[]
def sh(key,set_,cam,fn=None,**o):
    def reg(f): SH.append(dict(key=key,set=set_,cam=cam,fn=f,o=o)); return f
    if fn is not None: return reg(fn)
    return reg
def cut(key,set_,cam,**o): SH.append(dict(key=key,set=set_,cam=cam,fn=None,o=o))
def finalize():
    SH.sort(key=lambda s:when(s['key'])) 
    for i,s in enumerate(SH):
        a=when(s['key']); a=0. if i==0 else a; b=when(SH[i+1]['key']) if i+1<len(SH) else TOTAL
        s['f0']=round(a*FPS); s['f1']=round(b*FPS); s['i']=i; s['T']=(s['f1']-s['f0'])/FPS
        src=(inspect.getsource(s['fn']) if s['fn'] else '')+repr((s['key'],s['set'],s['cam'],sorted(s['o'].items(),key=lambda x:x[0])))+f"{s['f1']-s['f0']}"; s['h']=hashlib.md5(src.encode()).hexdigest()[:8]
# ---------------- look presets
E={ # z: reflective plane, wav: water waviness
'depot':dict(z=.01,expo=1.9,rf=1.7),'depotdawn':dict(z=.01,expo=1.15,dawn=1),'depotcut':dict(z=.015,expo=1.5),'city':dict(z=0,wav=1,expo=1.7),'citydawn':dict(z=0,wav=1,expo=1.15,dawn=1),'maptable':dict(z=.006,wav=.25,expo=1.0,fog=.0),
'myttinge':dict(z=.03,expo=2.0),'norrtalje':dict(z=.03,expo=1.75),'counting':dict(z=0,expo=1.2,inn=1),'alarm':dict(z=0,expo=1.5,inn=1),'skepp':dict(z=-.55,wav=1,expo=1.0,day=1),'ops':dict(z=0,expo=1.5,inn=1),'evwall':dict(z=0,expo=1.4,inn=1),'office':dict(z=0,expo=1.4,inn=1),
'junction':dict(z=.03,rf=1.8,expo=1.6),'burger':dict(z=0,expo=1.15,inn=1),'field':dict(z=-9,expo=1.15,dawn=1),'gravel':dict(z=-9,expo=1.6),'kanaan':dict(z=-.32,wav=1,expo=1.6),'court':dict(z=0,expo=1.2,inn=1),'airport':dict(z=0,expo=1.15,inn=1),'club':dict(z=.03,expo=1.45,rf=3.2),'museum':dict(z=-.5,wav=1,expo=1.5),'resort':dict(z=-.35,wav=1,expo=1.2),
'station':dict(z=.03,rf=1.8,expo=1.3),'cash':dict(z=0,expo=1.3,inn=1),'facade':dict(z=.0,expo=1.1,dawn=1),'lab':dict(z=-9,expo=1.35,inn=1),'title':dict(z=0,expo=1.3)}
def lerp(a,b,t): return np.asarray(a,float)*(1-t)+np.asarray(b,float)*t
def pcam(s):
    e,a,f=s.split(';'); return np.array([float(x) for x in e.split(',')]),np.array([float(x) for x in a.split(',')]),float(f)
def camat(keys,u,ease='io'):
    n=len(keys)-1
    if n==0: return keys[0]
    u=max(0,min(1,u)); w=u if ease=='lin' else (.55*u+.45*u*u*(3-2*u)); x=w*n; i=min(int(x),n-1); k=x-i
    (e0,a0,f0),(e1,a1,f1)=keys[i],keys[i+1]; a=lerp(a0,a1,k); v0,v1=e0-a0,e1-a1
    r0,r1=np.linalg.norm(v0),np.linalg.norm(v1); th0,th1=math.atan2(v0[1],v0[0]),math.atan2(v1[1],v1[0]); d=(th1-th0+math.pi)%(2*math.pi)-math.pi; ph0,ph1=math.asin(v0[2]/r0),math.asin(v1[2]/r1); th=th0+d*k;ph=ph0+(ph1-ph0)*k;r=r0+(r1-r0)*k
    return a+r*np.array([math.cos(ph)*math.cos(th),math.cos(ph)*math.sin(th),math.sin(ph)]),a,f0+(f1-f0)*k
MOON=(.55,.72,1.);WARM=(1.,.72,.42);RED=(1.,.12,.05);BLUE=(.15,.4,1.)
class Fr:
    """one frame of one shot"""
    def __init__(f,R,s,n):
        f.R=R;f.s=s;f.n=n;f.t=n/FPS;f.T=s['T'];f.u=f.t/max(f.T,1e-6);f.o=s['o'];f.act=[];f.shd=[];f.spr=[];f.rib=[];f.lit=[];f.grpd={};f.ovl=[];f.x={};f.a0=s['f0']/FPS
        f.set=R.load(s['set']); f.mk={k:np.array(v) for k,v in f.set.meta['marks'].items()}; f.gt=f.a0+f.t
    def at(f,k): return when(k)-f.a0          # local time of a script cue
    def p(f,k,dur=1.): return ov.io((f.t-(f.at(k) if isinstance(k,str) else k))/dur)
    def mesh(f,n):
        c=f.R.__dict__.setdefault('chars',{}); 
        if n not in c: z=np.load(f'/root/at/chars/{n}.npz'); c[n]=f.R.mesh(z['V'],z['N'],z['C'],z['G'],z['BI'],z['BW'],z['F'])
        return c[n]
    def who(f,n,pose,pos,yaw=0,prop=None,sc=1.,shadow=.7,**k):
        pos=np.array([*pos,0.][:3] if len(pos)==2 else pos,float); M=solve(pose,pos,yaw,sc); f.act.append(dict(mesh=f.mesh(n),B=M,pp=pos+[0,0,1.0],**k)); 
        if shadow: f.shd.append((*pos,.42*sc,.34*sc,0,shadow))
        if prop: f.hold(M,yaw,*(prop if isinstance(prop,(tuple,list)) else (prop,)),pp=pos+[0,0,1.],**k)
        return M
    def hold(f,M,yaw,n,hand='r',off=(0,-.03,-.10),rot=0,pitch=0,pp=None,**k):
        b=10 if hand=='r' else 7; w=(M[b]@[*J[hand+'wr'],1])[:3]; Q=R('z',yaw+rot)@R('x',pitch); f.act.append(dict(mesh=f.mesh(n),B=np.array([T4(Q,w+R('z',yaw)@np.array(off,float))]*3),pp=pp if pp is not None else w,**k))
    def hand(f,M,hand='r'): return (M[10 if hand=='r' else 7]@[*J[hand+'wr'],1])[:3]
    def path(f,n,pts,t0=0.,sp=1.3,run=0,s=0.,after=None,prop=None,box=0,**k):
        """walk along polyline from local time t0; stands when done"""
        P=np.array([(*p,0.)[:3] for p in pts],float); seg=np.linalg.norm(np.diff(P,axis=0),axis=1); L=np.concatenate([[0],np.cumsum(seg)]); d=(f.t-t0)*sp
        if d<0: d=0.;mv=0
        elif d>=L[-1]: d=L[-1];mv=0
        else: mv=1
        i=min(np.searchsorted(L,d,side='right')-1,len(seg)-1); q=(d-L[i])/seg[i]; p=P[i]+(P[i+1]-P[i])*q; v=P[i+1]-P[i]; yaw=math.degrees(math.atan2(v[1],v[0]))+90
        w=walk(f.t-t0,sp,s,run=run); r=min(1,max(0,(f.t-t0)*sp/.4))*min(1,max(0,(L[-1]-(f.t-t0)*sp)/.4)) if mv else 0
        st=(after(f.t) if after and d>=L[-1] else stand(f.t,s)); pose=mix(st,w,r)
        if box: pose=carry(pose,1.02 if box==1 else .95,.24)
        M=f.who(n,pose,p,yaw,prop=prop,**k); return p,yaw,M
    def thing(f,n,pos,yaw=0,pitch=0,roll=0,sc=1.,shadow=None,B=None,**k):
        pos=np.array([*pos,0.][:3] if len(pos)==2 else pos,float); m=T4(R('z',yaw)@R('x',pitch)@R('y',roll)*sc,pos); f.act.append(dict(mesh=f.mesh(n),B=np.array(B(m)) if B else np.array([m]*3),pp=k.pop('pp',pos+[0,0,.8]),**k))
        if shadow: f.shd.append((*pos,*shadow,math.radians(yaw),k.get('sa',.85)))
        return m
    def car(f,n,pos,yaw=0,blue=0,head=1,**k):
        big=n in('truck','van','policevan'); m=f.thing(n,pos,yaw,shadow=(1.25,2.7) if not big else (1.4,3.6),emi=1. if head else .12,**k); L=2.3 if not big else 2.9
        if head:
            d=(m@[0,-1,0,0])[:3]
            for s in(-.6,.6): q=(m@[s,-L,.68,1])[:3]; f.spr.append((q,.34,(1.5,1.25,.9)))
            q=(m@[0,-L-.3,.7,1])[:3]
            if len(f.lit)<7: f.lit.append(dict(p=q,c=(1,.86,.62),e=16*head,r=1.5,d=(d[0],d[1],-.10),ang=30))
            for s in(-.62,.62): f.spr.append(((m@[s,L+.02,.72,1])[:3],.2,(.9,.06,.03)))
        if blue:
            H=1.62 if not big else 2.62; ph=(f.gt*2.2)%1
            for i,s in enumerate((-.4,.4)):
                on=1. if (ph<.5)==(i==0) and (ph*8)%1<.62 else .06; q=(m@[s,.05 if not big else -1.3,H,1])[:3]; f.spr.append((q,.9*(.4+on*.6),(.25*on,.65*on,2.6*on)))
                if len(f.lit)<8: f.lit.append(dict(p=q+[0,0,.3],c=BLUE,e=14*on*blue,r=2))
        return m
    def heli(f,pos,yaw=0,pitch=0,roll=0,spin=1.,n='heli',light=1,search=0,shadow=0,sc=1.,pp=None,**k):
        pos=np.array(pos,float); m=T4(R('z',yaw)@R('x',pitch)@R('y',roll)*sc,pos); hub=T4(np.eye(3),(0,.15,2.85)); hi=T4(np.eye(3),(0,-.15,-2.85)); th=T4(np.eye(3),(.16,5.95,2.05)); ti=T4(np.eye(3),(-.16,-5.95,-2.05)); mesh=f.mesh(n); pp=pos+[0,0,1.] if pp is None else pp
        a=f.gt*360*5.3*spin if spin>.05 else 25.; full=spin>.45
        def B(d): return np.array([m,m@hub@T4(R('z',a+d),(0,0,0))@hi,m@th@T4(R('x',a*4.1+d),(0,0,0))@ti])
        if full:
            # body once with rotor collapsed, plus smeared blades
            b=B(0); z=np.zeros((4,4)); z[3,3]=1; z[:3,3]=(m@[0,.15,2.8,1])[:3]; b[1]=z; f.act.append(dict(mesh=mesh,B=b,pp=pp,**k)); rb=f.R.__dict__.setdefault('rotor',None)
            if rb is None:
                V=[];N=[];C_=[];G_=[];F_=[]
                for q in(0,1):
                    n_=10
                    for i in range(n_):
                        a0=math.radians(q*180+i*3.2);a1=math.radians(q*180+(i+1)*3.2); k0=len(V)
                        for(r_,an) in((.25,a0),(5.05,a0),(5.05,a1),(.25,a1)): V.append((r_*math.cos(an),r_*math.sin(an),0)); N.append((0,0,1)); C_.append((.02,.022,.026,1)); G_.append((.3,0,0))
                        F_+=[[k0,k0+1,k0+2],[k0,k0+2,k0+3]]
                rb=f.R.rotor=f.R.mesh(np.array(V,'f4'),np.array(N,'f4'),np.array(C_,'f4'),np.array(G_,'f4'),F=np.array(F_))
            for d,al in((0,.42),(-33,.22),(-66,.14)): f.act.append(dict(mesh=rb,B=np.array([m@hub@T4(R('z',a+d),(0,0,0))]),pp=pp,a=al*k.get('a',1.),refl=False))
        else: f.act.append(dict(mesh=mesh,B=B(0),pp=pp,**k))
        if light:
            bl=1. if (f.gt*1.1)%1<.12 else 0.; f.spr.append(((m@[0,5.62,2.35,1])[:3],.9*sc*(.25+bl),(2.2*(bl+.1),.12,.06))); f.spr.append(((m@[-.72,-.2,1.2,1])[:3],.28*sc,(1.4,.1,.05))); f.spr.append(((m@[.72,-.2,1.2,1])[:3],.28*sc,(.05,1.2,.3))); f.spr.append(((m@[0,-1.75,.8,1])[:3],.8*sc,(1.4,1.25,1.)))
            if bl and len(f.lit)<8: f.lit.append(dict(p=(m@[0,3.4,3.,1])[:3],c=RED,e=7*sc,r=2))
        if search:
            q=(m@[0,-1.8,.75,1])[:3]; d=(m@[0,-.75,-.8,0])[:3]; f.lit.append(dict(p=q,c=(1,.93,.8),e=70*search*sc*sc,r=2,d=d,ang=20))
        if shadow: f.shd.append((pos[0],pos[1],shadow if shadow>.001 else 0,1.5*sc,3.2*sc,math.radians(yaw),.8))
        return m
    def box(f,pos,yaw=0,blink=1,sc=1.):
        on=1. if blink and (f.gt*1.4)%1<.45 else 0.; m=f.thing('toolbox',pos,yaw,sc=sc,shadow=(.33*sc,.24*sc),emi=1+on*8); q=(m@[0,0,.36,1])[:3]; f.spr.append((q,.34*sc*(.3+on),(2.6*on+.12,.12*on,.04*on)))
        if len(f.lit)<8 and on: f.lit.append(dict(p=q+[0,0,.12],c=RED,e=1.6*on*sc*sc,r=.12))
        return m
    def grp(f,n,a=1.,d=(0,0,0),rot=None,piv=(0,0,0),emi=1.):
        m=T4(np.eye(3),np.array(d,float)); 
        if rot: P=np.array(piv,float); m=m@T4(R(*rot),(0,0,0)) if False else T4(np.eye(3),np.array(d,float)+P)@T4(R(*rot),(0,0,0))@T4(np.eye(3),-P)
        f.grpd[n]=dict(a=a,m=m,emi=emi)
    def light(f,p,c=WARM,e=10,r=.5,d=None,ang=30): f.lit.append(dict(p=np.array(p,float),c=c,e=e,r=r,**({'d':d,'ang':ang} if d is not None else {})))
    def glow(f,p,s=.4,c=(1.4,.7,.3)): f.spr.append((np.array(p,float),s,c))
    def smoke(f,p,t,n=14,rise=.8,spread=.6,size=.7,c=(.10,.10,.11),life=4.,seed=0):
        r=np.random.default_rng(seed)
        for i in range(n):
            a=((t+r.random()*life)%life)/life; q=r.normal(0,1,3); 
            if t<a*life: continue
            f.spr.append((np.array(p)+[q[0]*spread*(.2+a),q[1]*spread*(.2+a),rise*a*life+.1*q[2]],size*(.5+a*1.6),tuple(np.array(c)*(1-a)*min(1,a*6)*1.1),1.))
    def fire(f,p,k=1.,seed=0):
        r=np.random.default_rng(seed)
        for i in range(16):
            a=(f.t*1.7+r.random())%1; q=r.normal(0,1,2); f.spr.append((np.array(p)+[q[0]*.09*k*(1-a),q[1]*.09*k*(1-a),a*.55*k],.17*k*(1-a*.7),(2.4*(1-a),.85*(1-a)**1.5,.12*(1-a)**2)))
        f.light(np.array(p)+[0,0,.35*k],(1,.5,.18),6*k*k*(.8+.25*n1(f.t*7,seed)),.4)
    def blast(f,p,t0,k=1.):
        t=f.t-t0
        if not 0<=t<4: return 0.
        q=math.exp(-t*7); f.light(np.array(p),(1,.72,.4),320*k*q,.5); f.glow(p,2.6*k*(.4+t),(4*q,2.4*q,1.1*q)); r=np.random.default_rng(int(t0*10))
        for i in range(60):
            v=r.normal(0,1,3); v=v/np.linalg.norm(v)*r.uniform(2,7)*k; v[2]=abs(v[2])*.7; T=min(t,1.2); s=np.array(p)+v*T*np.exp(-T*.6)-[0,0,2.2*T*T]; 
            if s[2]>.02 and t<1.3: f.spr.append((s,.045*k,(3.*(1.3-t),1.4*(1.3-t),.4*(1.3-t))))
        f.smoke(p,t,18,.5,.9*k,1.1*k,(.16,.15,.14),3.6,int(t0*7)); return q
    def P(f,p): return f.R.project(np.array(p,float))
    def draw(f,g): f.ovl.append(g)
    # --- map helpers
    def mp(f,n,z=.05): q=f.mk[n]; return np.array([q[0],q[1],z])
    def pin(f,n,txt,sub='',t0=0,dx=90,dy=-80,c=ov.OR,z=36,t1=99,cg=(1.6,.75,.3)):
        q=f.mp(n) if isinstance(n,str) else np.array(n,float); k=ov.ez((f.t-t0)/.6)*(1 if f.t<t1 else 0)
        if k>0: f.rib.append(dict(p=[q,q+[0,0,.34*k]],w=.008,c=tuple(np.array(cg)*.9),m=3.)); f.glow(q+[0,0,.34*k],.13*k,cg); f.glow(q,.16*k,tuple(np.array(cg)*.5)); f.ovl.append(lambda o,q=q,k=k:ov.call(o,f.t,f.P(q+[0,0,.34*k]),txt,sub,dx,dy,t0,t1,c,z,dot=0))
    def route(f,a,b,u,h=.5,c=(1.5,.62,.2),w=.013,tail=0):
        a=f.mp(a) if isinstance(a,str) else np.array(a,float); b=f.mp(b) if isinstance(b,str) else np.array(b,float); u=max(0,min(1,u))
        g=lambda k:a+(b-a)*k+[0,0,h*4*k*(1-k)+.03]
        if u>0.01: f.rib.append(dict(p=[g(k) for k in np.linspace(0,u,max(3,int(40*u)))],w=w,c=c,m=3.)); 
        return g(u),math.degrees(math.atan2((b-a)[1],(b-a)[0]))+90
    def mheli(f,a,b,u,h=.5,sc=.055):
        q,y=f.route(a,b,u,h); 
        if 0<u<1: f.heli(q,y,8,0,1,sc=sc,light=1,pp=np.array([0,0,1.])); f.light(q+[0,0,.3],(1,.8,.6),.25,.05)
        return q
def frame(R,s,n):
    f=Fr(R,s,n); o=f.o; P=E[s['set']]; keys=s.get('_k')
    if keys is None: keys=s['_k']=[pcam(c) for c in s['cam'].split('|')]
    e,a,fv=camat(keys,f.u,o.get('ease','io')); e=e.copy();a=a.copy()
    if s['fn']: s['fn'](f)
    if 'eye' in f.x: e,a=np.array(f.x['eye'],float),np.array(f.x['tgt'],float); fv=f.x.get('fov',fv)
    D=np.linalg.norm(e-a); hh=o.get('hand',.35); amp=D*.0016*hh; e=e+np.array([n1(f.t*.5,1),n1(f.t*.45,2),n1(f.t*.4,3)*.6])*amp; a=a+np.array([n1(f.t*.6,4),n1(f.t*.5,5),n1(f.t*.55,6)])*amp*.5
    sk=f.x.get('shake',0); 
    if sk: a=a+np.array([n1(f.t*23,1),n1(f.t*25,2),n1(f.t*27,3)])*sk*D*.004
    foc=f.x.get('focus',o.get('focus')); foc=np.linalg.norm(e-np.array(foc,float)) if foc is not None and np.ndim(foc) else (foc or D); ds=f.x.get('dof',o.get('dof',11))
    day,inn,dawn=P.get('day',0),P.get('inn',0),P.get('dawn',0); fogc=(.36,.44,.52) if day else ((.10,.12,.16) if dawn else ((.012,.018,.026) if inn else (.016,.026,.044))); fogd=o.get('fog',P.get('fog',.0042 if not inn else .0)); 
    if day: fogc=(.10,.13,.17)
    F=dict(set=f.set,eye=e,at=a,fov=fv,roll=o.get('roll',0),near=max(.02,D*.01),actors=f.act,shadows=f.shd,lights=f.lit,ribbons=f.rib,groups=f.grpd,t=f.gt,seed=s['f0']+n,expo=P.get('expo',1.)*o.get('expo',1.)*f.x.get('expo',1.),
        sprites=f.spr+([(g,.8,(1.3,.75,.32)) for g in f.set.meta.get('glow',[])] if not day else []),refl=(P['z'],.2 if not P.get('wav') else .12,P.get('wav',0),o.get('wet',P.get('rf',1.))),fogc=fogc,fog=(fogd,0,.03 if not inn else 0,.95),dof=(foc,ds,16.) if ds else None,dim=o.get('dim',1.)*f.x.get('dim',1.),tint=f.x.get('tint',o.get('tint',(1,1,1))),bloom=o.get('bloom',.2),bth=1.15,
        fade=1.,sat=o.get('sat',1.02 if not day else .92),contrast=o.get('contrast',1.07),lift=(.010,.016,.026) if not dawn else (.018,.018,.024),gain=(1.02,1.,.97),vig=o.get('vig',.7),emi=f.x.get('emi',1.))
    if P['z']<-5: F['refl']=None
    im=R.draw(F); im[...,3]=255
    if not im.flags['C_CONTIGUOUS']: im=np.ascontiguousarray(im)
    c=ov.O(im)
    for g in f.ovl: g(c)
    if o.get('rec'): ov.recon(c,f.t,f.T,o['rec'] if isinstance(o['rec'],str) else 'ILLUSTRATIVE RECONSTRUCTION')
    if 'loc' in o: ov.loc(c,f.t,*o['loc'],t1=min(5.2,f.T-.15))
    if 'who' in o: w=dict(o.get('whok',{})); w.setdefault('t1',min(6.,f.T-.15)); ov.person(c,f.t,*o['who'],**w)
    fi,fo=o.get('fi',0),o.get('fo',0); k=1.
    if fi: k*=ov.io(f.t/fi)
    if fo: k*=ov.io((f.T-f.t-1/FPS)/fo)
    k*=f.x.get('black',1.)
    if k<.999: c.c.drawRect(ov.skia.Rect.MakeWH(1920,1080),ov.pt((4,6,9),1-k))
    del c; return im
def render(R,s):
    n=s['f1']-s['f0']; fn=f"{OUT}{s['i']:03}_{s['h']}.mp4"
    if os.path.exists(fn): return 0
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-r','24','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','fast','-crf','17','-threads','1','-g','48','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale','24000',fn+'.tmp.mp4'],stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frame(R,s,i).tobytes())
    p.stdin.close(); assert p.wait()==0; os.replace(fn+'.tmp.mp4',fn); return n
def load():
    import importlib
    if not SH: importlib.import_module('shots'); importlib.import_module('tension'); finalize()
if __name__=='__main__':
    sys.modules['film']=sys.modules['__main__']; load(); c=sys.argv[1]
    if c=='plan': print('total',TOTAL/60,'shots',len(SH)); 
    if c=='list':
        for s in SH: print(s['i'],s['key'],s['set'],round(s['T'],1),s['h'])
    if c=='still':
        from gl import Renderer; from PIL import Image
        r=Renderer(); I=[]
        for q in sys.argv[3:]:
            k,u=(q.split('%')+['0.6'])[:2]; s=next(x for x in SH if x['key']==k or str(x['i'])==k); I.append(Image.fromarray(frame(r,s,int(float(u)*(s['f1']-s['f0']-1)))[...,:3]))
        if len(I)==1: I[0].save(f'/root/at/test/st_{sys.argv[2]}.png')
        else:
            M=Image.new('RGB',(1920,540*((len(I)+1)//2)))
            for i,x in enumerate(I): M.paste(x.resize((960,540),Image.LANCZOS),((i%2)*960,(i//2)*540))
            M.save(f'/root/at/test/st_{sys.argv[2]}.jpg',quality=88)
    if c=='sheet':  # sheet k n u : contact sheets of every shot at fraction u
        from gl import Renderer; from PIL import Image,ImageDraw
        k,n,u=int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]); r=Renderer(); os.makedirs('/root/at/test/sh',exist_ok=True); only=sys.argv[5:] 
        for s in [x for x in SH if (not only or x['set'] in only or x['key'] in only)][k::n]:
            if not os.path.exists(f"/root/at/sets/{s['set']}.npz"): continue
            try: im=Image.fromarray(frame(r,s,int(u*(s['f1']-s['f0']-1)))[...,:3]).resize((640,360)); ImageDraw.Draw(im).text((6,4),f"{s['i']} {s['key']} {s['T']:.1f}s",fill=(255,255,0)); im.save(f"/root/at/test/sh/{s['i']:03}_{int(u*100):02}.jpg",quality=85)
            except Exception as ex: import traceback; print('FAIL',s['key'],repr(ex),traceback.extract_tb(ex.__traceback__)[-1].lineno)
    if c=='render':
        from gl import Renderer
        os.makedirs(OUT,exist_ok=True); r=Renderer(); 
        only=sys.argv[2:]
        for s in SH:
            if only and not(s['set'] in only or s['key'] in only): continue
            fn=f"{OUT}{s['i']:03}_{s['h']}"; 
            if os.path.exists(fn+'.mp4'): continue
            if not os.path.exists(f"/root/at/sets/{s['set']}.npz"): print('noset',s['set']); continue
            try: os.close(os.open(fn+'.lock',os.O_CREAT|os.O_EXCL))
            except FileExistsError: continue
            t=time.time()
            try: n=render(r,s); print(s['i'],s['key'],n,'f',round((time.time()-t)/max(n,1),3),'s/f',flush=True)
            except Exception as ex: import traceback; print('FAIL',s['i'],s['key'],repr(ex)); traceback.print_exc(); sys.stdout.flush()
            finally: os.remove(fn+'.lock') if os.path.exists(fn+'.lock') else 0
