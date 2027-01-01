"""Original score, sound design and mix, all synthesised. audio.py voice|music k n|sfx k n|mix"""
import sys,os,json,math; sys.path.insert(0,'/root/at/pl')
import numpy as np, soundfile as sf
from scipy.signal import butter,sosfilt,sosfiltfilt,oaconvolve,resample_poly
SR=48000; O='/root/at/aud/'; os.makedirs(O,exist_ok=True); TW=2*np.pi
import film; film.load(); W=film.when; TOTAL=film.TOTAL; N=int((TOTAL+.5)*SR)
db=lambda x:10**(x/20)
def lp(x,f,o=2): return sosfilt(butter(o,min(f,SR*.45),'low',fs=SR,output='sos'),x,axis=0).astype(np.float32)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0).astype(np.float32)
def bp(x,a,b,o=2): return sosfilt(butter(o,(a,min(b,SR*.45)),'band',fs=SR,output='sos'),x,axis=0).astype(np.float32)
def T(d): return np.arange(int(d*SR),dtype=np.float32)/SR
def add(B,s,x,g=1.):
    i=int(s*SR); a=max(0,i); b=min(len(B),i+len(x))
    if b>a: x=x[a-i:b-i]; B[a:b]+=(x if x.ndim==2 else x[:,None])*np.asarray(g,np.float32)
def pan(p): a=(p+1)*np.pi/4; return np.array([math.cos(a),math.sin(a)],np.float32)*1.414
def fade(x,a,b=None):
    b=a if b is None else b; n=len(x); A=min(int(a*SR),n//2); B=min(int(b*SR),n//2); x=x.copy(); sh=(lambda w:w[:,None]) if x.ndim==2 else (lambda w:w)
    if A: x[:A]*=sh(np.sin(np.linspace(0,np.pi/2,A,dtype=np.float32))**2)
    if B: x[-B:]*=sh(np.cos(np.linspace(0,np.pi/2,B,dtype=np.float32))**2)
    return x
def ir(d,dark,seed): r=np.random.default_rng(seed); t=T(d); x=r.normal(0,1,(len(t),2)).astype(np.float32)*np.exp(-t*6.9/d)[:,None]; x=lp(x,dark,1); x=hp(x,140,1); return x/np.sqrt((x**2).sum(0).mean())
IRL,IRS=ir(3.6,4200,1),ir(.9,5200,2)
def rev(x,I,wet): return x+wet*oaconvolve(x,I,axes=0)[:len(x)].astype(np.float32)
# ------------------------------------------------------------------ score
HZ=lambda m:440*2**((m-69)/12)
CH=dict(m=(0,3,7),M=(0,4,7),s=(0,5,7),m7=(0,3,7,10),M7=(0,4,7,11),a=(0,2,7),d=(0,3,6))
def saw(f,n,ph): return ((np.arange(n,dtype=np.float32)*np.float32(f/SR)+ph)%1)*2-1
def pad(root,q,d,r,bright):
    n=int(d*SR); x=np.zeros((n,2),np.float32)
    for k in CH[q]:
        for oc in (0,12):
            for dt in (-.06,.0,.07): m=root+k+oc; x+=saw(HZ(m+dt),n,r.random())[:,None]*pan(dt*8)*(.5 if oc else .8)
    lo=lp(x,320); hi=lp(x,1500); l=(.5+.5*np.sin(TW*T(d)/max(5,d)+r.random()*6))[:n,None]*bright; return fade(lo*.8+hi*.5*l,min(2.4,d*.3),min(2.8,d*.35))*.07
_pl={}
def pluck(m,ln=.5,h=7,dk=1.):
    k=(m,ln,h,dk)
    if k not in _pl: t=T(ln); f=HZ(m); _pl[k]=(sum(np.sin(TW*f*i*t)*np.exp(-t*(5+3.2*i)*dk)/i for i in range(1,h) if f*i<9000)*(1-np.exp(-t*900))).astype(np.float32)
    return _pl[k]
def keys(m,v):  # soft felt-piano-like tone
    k=('k',m)
    if k not in _pl: t=T(4.2); f=HZ(m); x=sum(a*np.sin(TW*f*i*(1+.00035*i*i)*t+i)*np.exp(-t*(.9+.55*i)) for i,a in ((1,1.),(2,.42),(3,.20),(4,.12),(5,.05),(6,.03))); nz=lp(np.random.default_rng(m).normal(0,1,len(t)).astype(np.float32),900)*np.exp(-t*60)*.5; _pl[k]=((x+nz)*(1-np.exp(-t*260))).astype(np.float32)
    return _pl[k]*v
def thump(v=1.): t=T(.7); return (np.sin(TW*(44*t+22*(1-np.exp(-t*18))/18*3))*np.exp(-t*7.5)*v).astype(np.float32)
def tick_(r,b=5200): t=T(.08); return bp(r.normal(0,1,len(t)).astype(np.float32),b*.8,b*1.3)*np.exp(-t*90)*2.2
PROG=dict(noir=[(0,'m'),(-4,'M'),(-2,'M'),(-5,'m')],dread=[(0,'m'),(1,'M'),(0,'m'),(-1,'d')],drive=[(0,'m'),(0,'s'),(-4,'M7'),(-2,'s')],wonder=[(0,'M7'),(-3,'m7'),(-7,'M7'),(-5,'s')],solemn=[(0,'m'),(-7,'m7'),(-4,'M'),(-5,'s')],search=[(0,'m7'),(-2,'M'),(3,'M'),(-4,'M7')],final=[(0,'m'),(3,'M'),(-2,'M'),(-4,'M7')])
MOTIF=[(0,0),(1.5,7),(2.,3),(3.5,2),(4.,0),(6.,-5)]
# style: bpm, bars per chord, prog, layer gains (dB; None = silent)
ST=dict(
 still =dict(b=60,n=2,p='noir',pad=-3,sub=-6,key=-6,br=.25), dread=dict(b=66,n=2,p='dread',pad=-1,sub=-1,low=-4,tk=-14,br=.15),
 pulse =dict(b=84,n=2,p='drive',pad=-6,sub=-3,arp=-6,tk=-8,br=.3), search=dict(b=92,n=2,p='search',pad=-7,sub=-5,arp=-5,tk=-7,key=-9,br=.45),
 action=dict(b=104,n=2,p='drive',pad=-6,sub=-1,arp=-3,tk=-5,kick=-2,low=-3,br=.55), climb=dict(b=98,n=2,p='dread',pad=-4,sub=-1,arp=-6,tk=-5,kick=-4,str=-6,br=.4),
 wonder=dict(b=70,n=2,p='wonder',pad=-2,sub=-7,key=-3,arp=-13,br=.6), solemn=dict(b=62,n=2,p='solemn',pad=-2,sub=-5,key=-4,str=-9,br=.35),
 final =dict(b=68,n=2,p='final',pad=-2,sub=-4,key=-2,str=-4,arp=-14,br=.6), title=dict(b=80,n=1,p='final',pad=0,sub=0,arp=-5,kick=-1,tk=-7,str=-2,key=-1,br=.8,mot=1), card=dict(b=72,n=2,p='final',pad=-1,sub=-1,key=0,str=-6,br=.5,mot=1),
 # suspense: hb heartbeat, ost low string ostinato, trem tremolo cluster that swells, rise whole-section riser, cut = stops dead
 siege =dict(b=72,n=2,p='dread',pad=-9,sub=-3,hb=-2,ost=-7,trem=-7,tk=-15,br=.15), hush=dict(b=60,n=4,p='dread',sub=-9,trem=-15,hb=-12,br=.05), mute=dict(b=60,n=4,p='dread'),
 riser =dict(b=72,n=2,p='dread',sub=-4,hb=-4,trem=-4,ost=-9,rise=0,cut=1,br=.2), chase=dict(b=116,n=2,p='drive',pad=-9,sub=-2,ost=-1,kick=-2,tk=-7,trem=-11,low=-4,br=.4),
 door  =dict(b=58,n=2,p='dread',sub=-3,hb=-1,trem=-9,rise=-5,cut=1,br=.1), drone=dict(b=60,n=4,p='dread',pad=-6,sub=-3,br=.1))
SEC=[('0','door',46),('PRE+8.9','mute',46),('PRE+11.6','still',50),('a103@1','pulse',50),('a105','hush',50),('a106','siege',50),('a108','action',50),('a108>.5','chase',50),('a109','climb',50),('a109>.5','hush',50),('a110','climb',50),('a110>.5','hush',50),('a111','still',53),('a113','search',50),('TITLE','title',50),
('CH2','card',50),('b101','wonder',53),('b104','still',48),('b106','search',50),('b110@2','dread',50),('b113','pulse',53),('b201','dread',48),('b204','pulse',50),('b206','still',55),('b208','search',53),('b211','pulse',48),('b213','dread',50),('b303','solemn',50),('b305','pulse',46),('b305~0','siege',46),('b305>.4','riser',46),('b306','mute',50),('b307','still',50),('b308','dread',48),('b309','hush',48),('b309>.3','riser',48),
('CH3','card',50),('c101','still',46),('c103','pulse',48),('c105>.5','hush',50),('c106','dread',50),('c107>.3','riser',50),('c108','pulse',50),('c109','search',48),('c110','siege',50),('c110@1','chase',50),('c111','climb',50),('c112>.4','hush',50),('c113','pulse',53),('c113>.4','chase',53),
('c201','still',48),('c203','hush',50),('c203>.3','siege',50),('c204','hush',50),('c204~1','mute',50),('c204@2','hush',50),('c204>.4','riser',50),('c205','siege',50),('c205@1','chase',50),('c206','search',46),('c207','climb',50),('c207@2','riser',50),('c207>.1','mute',50),('c208','siege',50),('c209','search',50),
('c210','hush',50),('c210@1','siege',48),('c210~1','hush',48),('c210@2','siege',48),('c210>.4','riser',48),('c211','chase',50),('c211>-.35','action',50),('c212b','siege',50),('c212b>.3','hush',50),('c213','siege',51),('c213>.3','hush',51),('c214','mute',50),('c214~0+2.4','hush',50),('c214@1','siege',51),
('c215','hush',53),('c215@2','riser',53),('c215@3','chase',53),('c216~0','riser',50),('c216~0+7.7','mute',50),('c216>3.5','drone',46),
('c301','dread',48),('c302','siege',48),('c302>.4','hush',48),('c303','dread',50),('c304','still',50),('c305','chase',50),('c305>.25','riser',50),('c306','hush',53),('c306@1','siege',53),('c306>.3','hush',53),('c307','pulse',50),('c308','drone',50),('c310','still',46),
('c401','search',50),('c403@5+2.0','siege',50),('c404>.3','hush',50),('c405','solemn',50),('c406','chase',53),('c408','mute',50),('c408>.35','hush',50),('c409','climb',50),('c409@2','hush',50),('c409>.3','mute',50),('c410','still',53),('c411','siege',50),('c411~0','riser',50),('c411@1','mute',50),('c411@2','dread',50),('c412','action',50),('c413','still',50),
('CH4','card',50),('d101','action',48),('d105','pulse',50),('d107','still',55),('d108','wonder',50),('d109@2','search',50),('d111','dread',53),('d113','still',50),('d116','dread',48),
('CH5','card',50),('e101','still',48),('e102','search',50),('e105','drone',50),('e201','search',53),('e204','dread',50),('e206','wonder',50),('e208','climb',50),('e209','pulse',46),('e213','action',46),('e216','dread',50),('e301','search',48),('e303','still',50),('e305','pulse',50),('e308','dread',53),('e401','search',50),('e403','drone',50),('e404','pulse',53),('e407','search',46),('e410','still',50),
('CH6','card',50),('f101','drone',50),('f103','pulse',50),('f106','climb',50),('f108','search',50),('f111','dread',50),('f112','pulse',48),('f114','drone',50),('f201','solemn',50),('f204','search',53),('f205','still',50),('f207','dread',48),('f208','solemn',53),('f211','pulse',50),('f212','still',50),('f301','solemn',48),('f303','dread',50),('f307','drone',50),('f309','solemn',50),
('CH7','card',50),('g101','still',48),('g103','search',50),('g106','solemn',50),('g108','still',53),('g201','dread',48),('g203','solemn',50),('g205','still',50),('g301','search',50),('g304','wonder',48),('g305','drone',50),
('CH8','card',50),('h101','search',50),('h104','pulse',50),('h105','wonder',50),('h201','dread',50),('h204','still',50),('h205','solemn',48),('h301','final',50),('OUTRO','title',50)]
def section(d,style,root,seed,hard=False):
    s=dict(ST[style]); s.update(cut=1) if hard else None; r=np.random.default_rng(seed); beat=60/s['b']; cd=beat*4*s['n']; P=PROG[s['p']]; L=np.zeros((int((d+4)*SR),2),np.float32); g=lambda k:db(s[k]) if k in s else 0.; dry=np.zeros_like(L)
    nc=int(math.ceil(d/cd))
    for c in range(nc):
        t0=c*cd; ro,q=P[(c+(seed%2 if style not in('title','card') else 0))%len(P)]; m=root+ro; CT=[m+x for x in CH[q]]
        if g('pad'): add(L,t0-(.6 if c else 0),pad(m,q,cd+1.6,r,s['br']),g('pad'))
        if g('sub'): t=T(cd+.6); f=HZ(m-12 if m>43 else m); x=np.tanh(1.6*np.sin(TW*f*t))*(.8+.2*np.sin(TW*t/7)); add(dry,t0,fade(x.astype(np.float32),.5,.8),.10*g('sub'))
        if g('str'):
            n=int((cd+1.2)*SR); tt=T(cd+1.2)[:n]; vib=1+.0032*np.sin(TW*4.9*tt); no=CT[r.integers(0,len(CT))]+24; x=sum(np.sin(TW*np.cumsum(HZ(no+o_)*i*vib/SR))/i**1.5 for i in(1,2,3,4) for o_ in(0,.05)); add(L,t0,fade(x.astype(np.float32),cd*.45,1.2),.018*g('str')*(.5+.5*min(1,(c+1)/3)))
        if g('arp'):
            pat=[0,2,1,2,3%len(CT),2,1,2] if seed%3 else [0,1,2,1]; k=0; st=beat/(4 if s['b']>88 else 2)
            while k*st<cd-.01:
                no=CT[pat[k%len(pat)]%len(CT)]+12+(12 if (k%16) in(6,14) and seed%2 else 0); acc=1. if k%4==0 else .62; sw=.75+.25*math.sin(k*.4+c); 
                if t0+k*st<d: x=pluck(no,.42,6); y=x*.052*g('arp')*acc*sw; pq=pan(.45*math.sin(k*1.1)); add(L,t0+k*st,y,pq); add(L,t0+k*st+beat*.75,y,.30*pq[::-1])
                k+=1
        if g('kick'):
            for b in range(int(4*s['n'])):
                if t0+b*beat<d and b%2==0: add(dry,t0+b*beat,thump(),.17*g('kick'))
                if t0+b*beat<d and b%4==3: add(dry,t0+(b+.5)*beat,thump(),.10*g('kick'))
        if g('tk'):
            for b in range(int(8*s['n'])):
                if t0+b*beat/2<d and r.random()<.86: add(L,t0+b*beat/2,tick_(r,4200 if b%2 else 6200),.055*g('tk')*(1. if b%2==0 else .55)*pan(.3*(-1)**b))
        if g('low') and c%2==0: add(dry,t0,lp(thump(1.),160),.32*g('low'))
        if g('key'):
            if s.get('mot'):
                if c%4==0:
                    for b,iv in MOTIF: add(L,t0+b*beat+.4,keys(root+24+iv,.075*g('key')))
            else:
                for b in sorted(r.choice(8*s['n']//2,size=2 if r.random()<.6 else 3,replace=False)): no=CT[r.integers(0,len(CT))]+(24 if r.random()<.6 else 12); add(L,t0+b*beat,keys(no,.055*g('key')*r.uniform(.6,1.)),pan(r.uniform(-.35,.35)))
        if g('hb'):
            h=beat*1.0; k=0
            while k*h<cd-.01:
                if t0+k*h<d: add(dry,t0+k*h,lp(thump(),150),.30*g('hb')); add(dry,t0+k*h+.27,lp(thump(),130),.17*g('hb'))
                k+=1 if s['b']>65 else 1
        if g('ost'):
            st=beat/4; k=0; fig=[0,0,12,0,1 if s['p']=='dread' else 3,0,12,0,0,0,7,0,1 if s['p']=='dread' else 5,0,-2,0]
            while k*st<cd-.01:
                if t0+k*st<d: nt=m+fig[k%16]; kk=('o',nt); 
                if t0+k*st<d:
                    if kk not in _pl: t=T(.26); y=sum(saw(HZ(nt+dt),len(t),.3+dt) for dt in(-.05,.06)); _pl[kk]=(lp(y.astype(np.float32),620)*np.exp(-t*13)*(1-np.exp(-t*420))).astype(np.float32)
                    add(L,t0+k*st,_pl[kk],.060*g('ost')*(1.25 if k%4==0 else .72)*pan(.25*(-1)**k))
                k+=1
        if g('trem'):
            n=int((cd+1.)*SR); tt=T(cd+1.)[:n]; am=.55+.45*np.sin(TW*(9.5+.8*np.sin(TW*.23*tt))*tt); x=0
            for q_,iv in enumerate((24,25,31,36.5)): x=x+np.sin(TW*HZ(root+iv)*tt*(1+.0008*q_)+.6*np.sin(TW*5.1*tt+q_))+.4*np.sin(TW*2*HZ(root+iv)*tt+q_)
            gr=min(1.,(t0+cd*.5)/max(d,6.)); add(L,t0,fade((lp((x*am).astype(np.float32),2600)),min(2.,cd*.4),.9),.0135*g('trem')*(.45+1.1*gr))
    if g('rise'):
        tt=T(d); u=tt/d; n=len(tt); w=u**2.1; f0=HZ(root+12); gl=sum(np.sin(TW*np.cumsum(f0*o_*2**(u*1.0))/SR)/o_**.7 for o_ in(1,1.5,2.02,3.03)); z=np.random.default_rng(seed+5).normal(0,1,(n,2)).astype(np.float32); nb=hp(lp(z,2400),300)
        pu=.5+.5*np.sin(TW*np.cumsum(3+9*u)/SR); add(L,0,((gl*.030*pu)[:,None]+nb*.055)*(w*g('rise'))[:,None])
    if 'rise' in s:
        n=int(d*SR); w=np.ones(len(L),np.float32); w[:n]=.28+1.5*np.linspace(0,1,n,dtype=np.float32)**1.7; w[n:]=1.78; L*=w[:,None]; dry*=(.5+.5*w)[:,None]
    x=rev(L,IRL,.34 if not s.get('cut') else .16)+dry; e=np.ones(len(x),np.float32); a=int(d*SR); e[a:]=np.exp(-np.arange(len(x)-a)/SR*(1.9 if not s.get('cut') else 45.)); x*=e[:,None]
    return fade(x,.05 if style in('title','card') else (.35 if style in('chase','siege','riser') else 1.1),.4)
def tmusic(k,n):
    B=np.zeros((N,2),np.float32); S=[(0. if a=='0' else W(a),st,ro) for a,st,ro in SEC]; assert all(S[i+1][0]>S[i][0] for i in range(len(S)-1)),[SEC[i] for i in range(len(S)-1) if S[i+1][0]<=S[i][0]]
    for i,(t,st,ro) in enumerate(S):
        if i%n!=k: continue
        e=S[i+1][0] if i+1<len(S) else TOTAL-2.5; add(B,t,section(e-t+(.5 if not ST[st].get('cut') and not(i+1<len(S) and S[i+1][1]=='mute') else 0.),st,ro,i*7+3,hard=i+1<len(S) and S[i+1][1]=='mute'))
    np.save(O+f'music_{k}.npy',B)
# ------------------------------------------------------------------ sound design
R=np.random.default_rng(77)
def nz(d,seed=0): return np.random.default_rng(seed).normal(0,1,int(d*SR)).astype(np.float32)
def st2(f,d,seed): return np.stack([f(nz(d,seed)),f(nz(d,seed+91))],1)
def slow(d,p,seed,lo=.5): t=T(d); r=np.random.default_rng(seed); return (lo+(1-lo)*(.5+.25*np.sin(TW*t/p+r.random()*6)+.25*np.sin(TW*t/(p*.61)+r.random()*6)))[:,None].astype(np.float32)
def norm(x,l): return x*(db(l)/max(1e-6,float(np.sqrt((x**2).mean()))))
def ev(d,rate,fn,seed,jit=.4):
    B=np.zeros((int(d*SR),2),np.float32); r=np.random.default_rng(seed); t=r.uniform(0,1/rate)
    while t<d: x,p,g=fn(r); add(B,t,x,g*pan(p)); t+=(1/rate)*r.uniform(1-jit,1+jit)
    return B
def click(f,dk,ln=.12): 
    def g(r): t=T(ln); return bp(r.normal(0,1,len(t)).astype(np.float32),f*r.uniform(.8,1.1),f*r.uniform(1.4,1.8))*np.exp(-t*dk),r.uniform(-.5,.5),r.uniform(.5,1.)
    return g
def rotor(d,muf=0,g=1.):
    t=T(d); f=13.1; ph=(t*f)%1; e=np.exp(-ph*9)+.25*np.exp(-((ph+.5)%1)*10); x=st2(lambda n:bp(n,45,620),d,5)*e[:,None]*1.1; b=(np.sin(TW*f*2*t)*.25+np.sin(TW*78*t)*e*.55).astype(np.float32); x+=b[:,None]; wh=(np.sin(TW*1480*t+2*np.sin(TW*.4*t))*.012+np.sin(TW*2230*t+1.5*np.sin(TW*.3*t))*.007+np.sin(TW*86*t)*.09).astype(np.float32); x+=wh[:,None]+st2(lambda n:bp(n,700,4200),d,8)*.05*(.6+.4*e[:,None])
    return lp(x,muf,2) if muf else x
def engine(d): t=T(d); f=46+3*np.sin(TW*t*.2); ph=np.cumsum(f)/SR; x=sum(np.sin(TW*ph*i)/i for i in(1,2,3,4,5,6)); return (lp(x.astype(np.float32),300)[:,None]*.5+st2(lambda n:bp(n,150,900),d,12)*.35)
def sea(d): return st2(lambda n:bp(n,180,1500),d,20)*slow(d,5.5,3,.15)+st2(lambda n:lp(n,160),d,21)*.8
def birds(d):
    def c(r): t=T(r.uniform(.12,.3)); f=r.uniform(2400,4200); m=r.uniform(12,30); return (np.sin(TW*(f*t+f*.05/m*np.sin(TW*m*t)))*np.sin(np.pi*t/t[-1])**2).astype(np.float32),r.uniform(-.8,.8),r.uniform(.2,1.)
    return ev(d,1.3,c,31,.9)*.22+st2(lambda n:bp(n,300,1800),d,33)*.05
def alarm(d): t=T(d); f=np.where((t*1.6)%1<.5,880,698); x=np.tanh(1.8*np.sin(TW*np.cumsum(f)/SR)).astype(np.float32); return rev(np.stack([lp(x,2200)]*2,1)*.4,IRS,.4)
def beeps(d):
    B=np.zeros((int(d*SR),2),np.float32); t=T(.09); x=fade((np.sin(TW*1960*t)).astype(np.float32),.006,.03)
    for i in range(int(d/1.25)+1): add(B,.35+i*1.25,x)
    return rev(B,IRS,.25)
def ticks(d):
    B=np.zeros((int(d*SR),2),np.float32); r=np.random.default_rng(3)
    for i in range(int(d)+1): add(B,i*1.,tick_(r,2600 if i%2 else 3400),.6*pan(.12*(-1)**i))
    return rev(B,IRS,.3)
def foot(d,rate=2.3,seed=9):
    def s(r): t=T(.16); return lp(r.normal(0,1,len(t)).astype(np.float32),r.uniform(420,900))*np.exp(-t*38)*2.6,r.uniform(-.3,.3),r.uniform(.6,1.)
    return rev(ev(d,rate,s,seed,.12),IRS,.25)
def heart(d):
    B=np.zeros((int(d*SR),2),np.float32)
    for i in range(int(d/1.02)+1): add(B,.2+i*1.02,lp(thump(),120)); add(B,.2+i*1.02+.26,lp(thump(),120),.6)
    return B
def club(d,cut):
    B=np.zeros((int(d*SR),2),np.float32); b=60/122; r=np.random.default_rng(8)
    for i in range(int(d/b)+1): add(B,i*b,thump(),1.); add(B,(i+.5)*b,tick_(r,7000),.35); add(B,(i+.5)*b,pluck(33+[0,0,3,-2][(i//4)%4],.4,8),.5)
    return lp(B,cut)
def fire(d): return st2(lambda n:bp(n,90,700),d,40)*slow(d,1.7,4,.4)*.6+ev(d,11,click(2600,160,.05),41,.9)*.9
def crowd(d,seed,g=1.): x=np.zeros((int(d*SR),2),np.float32); 
def count(d): # note counters
    B=np.zeros((int(d*SR),2),np.float32); r=np.random.default_rng(15); t=r.uniform(0,.5)
    while t<d: L_=r.uniform(.7,1.6); q=T(L_); x=nz(L_,int(t*100)+7)*(((q*34)%1)<.35); add(B,t,fade(bp(x.astype(np.float32),900,4200),.05,.12),.5*pan(r.uniform(-.6,.6))); t+=L_*r.uniform(.6,1.8)
    return rev(B,IRS,.3)+st2(lambda n:lp(n,220),d,16)*.6
def saww(d): t=T(d); e=(.55+.45*np.sin(TW*t*.33))*(((t*.21)%1)<.78); x=nz(d,50)*(.6+.4*np.sin(TW*146*t)); return rev(np.stack([bp((x*e).astype(np.float32),1300,6000)]*2,1),IRS,.3)
def breathe(d,rate=.36):
    t=T(d); ph=(t*rate)%1; inn=np.clip(np.sin(np.pi*np.clip(ph/.36,0,1)),0,1)**1.4*(ph<.36); out=np.clip(np.sin(np.pi*np.clip((ph-.44)/.46,0,1)),0,1)**1.2*(ph>.44); a=st2(lambda n:bp(n,900,3800),d,120)*inn[:,None]*.8+st2(lambda n:bp(n,420,1900),d,121)*out[:,None]; return a.astype(np.float32)
def tremor(d,lo=.25,hi=1.,rat=.3):
    t=T(d); u=(lo+(hi-lo)*(t/max(d,.1))**1.3)[:,None].astype(np.float32); x=st2(lambda n:bp(n,22,85),d,130)*1.5+(np.sin(TW*27*t)*.5+np.sin(TW*13.1*t)*np.sin(TW*41*t)*.5).astype(np.float32)[:,None]; q=ev(d,15,lambda r:(metal(.10,(1100,2300,3900),46,int(r.integers(9))),r.uniform(-.5,.5),r.uniform(.1,.5)),131,.6); return (x+q*rat*u)*u
def boots(d,rate=1.55):
    def s_(r): t=T(.34); return (np.sin(TW*(58*t+14*(1-np.exp(-t*30))/30))*np.exp(-t*17)*1.1+lp(r.normal(0,1,len(t)).astype(np.float32),900)*np.exp(-t*34)*.9).astype(np.float32),r.uniform(-.25,.25),r.uniform(.6,1.)
    return rev(ev(d,rate,s_,140,.16),IRS,.45)
def hearts(d,p=1.5):
    B=np.zeros((int(d*SR),2),np.float32)
    for i in range(int(d/p)+1): add(B,.25+i*p,lp(thump(),115)); add(B,.25+i*p+.31,lp(thump(),105),.55)
    return B
def bricks(d): return rev(ev(d,3.1,lambda r:(lp(r.normal(0,1,int(.22*SR)).astype(np.float32),r.uniform(380,800))*np.exp(-T(.22)*30)*2.4,r.uniform(-.5,.5),r.uniform(.4,1.)),150,.7),IRS,.25)
def sawhard(d): t=T(d); x=nz(d,51)*(.5+.5*np.sign(np.sin(TW*171*t)))*(.8+.2*np.sin(TW*3.1*t)); y=np.stack([bp(x.astype(np.float32),1500,9000)]*2,1)+(np.tanh(2*np.sin(TW*171*t))*.22).astype(np.float32)[:,None]+ev(d,22,click(5200,120,.05),52,.9)*.5; return rev(y,IRS,.25)
BED=dict( # name: (generator, level dBFS rms)
 room=(lambda d:st2(lambda n:lp(n,300),d,60)+(np.sin(TW*100*T(d))*.05).astype(np.float32)[:,None],-50),office=(lambda d:ev(d,5,click(1900,90),61,.7),-50),city=(lambda d:st2(lambda n:lp(n,420),d,62)*slow(d,9,5,.55)+st2(lambda n:bp(n,500,1600),d,63)*.05,-44),
 wind=(lambda d:st2(lambda n:bp(n,160,720),d,64)*slow(d,6,6,.25),-43),forest=(lambda d:st2(lambda n:bp(n,900,4200),d,65)*slow(d,7,7,.3)*.5+st2(lambda n:lp(n,240),d,66),-47),birds=(birds,-47),sea=(sea,-41),rotor=(rotor,-29),rotormuf=(lambda d:rotor(d,230),-35),rotorfar=(lambda d:rotor(d,480),-41),rotorland=(rotor,-28),
 engine=(engine,-38),hum=(lambda d:(np.sin(TW*50*T(d))+.6*np.sin(TW*100*T(d))+.25*np.sin(TW*150*T(d))).astype(np.float32)[:,None]*np.ones(2,np.float32),-46),court=(lambda d:rev(st2(lambda n:bp(n,120,500),d,67)*.5+ev(d,.5,click(700,40),68,.8)*.9,IRS,.5),-49),rumble=(lambda d:rev(rotor(d,95),IRS,.2),-31),
 count=(count,-41),alarm=(alarm,-37),alarmsoft=(lambda d:lp(alarm(d),900),-44),beep=(beeps,-43),tick=(ticks,-44),foot=(lambda d:foot(d),-38),heart=(heart,-31),fire=(fire,-36),clubmusic=(lambda d:club(d,2600),-37),clubmusicfar=(lambda d:club(d,190),-38),saw=(saww,-41),
 tape=(lambda d:st2(lambda n:bp(n,1500,7000),d,69)*.6+ev(d,1.8,click(900,60),70,.05),-50),tv=(lambda d:st2(lambda n:bp(n,300,2600),d,71)*slow(d,.9,8,.1),-52),type=(lambda d:ev(d,7.5,click(2300,110,.06),72,.75),-41),paper=(lambda d:ev(d,.7,lambda r:(fade(hp(r.normal(0,1,int(.35*SR)).astype(np.float32),2200)*(.4+.6*np.abs(np.sin(np.linspace(0,14,int(.35*SR)))))**2,.05,.2).astype(np.float32),r.uniform(-.4,.4),1.),73,.7),-46),
 data=(lambda d:ev(d,3.2,lambda r:(fade(np.sin(TW*r.choice([1175,1397,1760,2093,2637])*T(.07)).astype(np.float32),.01,.05),r.uniform(-.8,.8),r.uniform(.2,1.)),74,.8),-50),cicada=(lambda d:st2(lambda n:bp(n,4300,6200),d,75)*(.5+.5*np.sin(TW*17*T(d)))[:,None].astype(np.float32),-50),boat=(engine,-36),airport=(lambda d:rev(st2(lambda n:bp(n,200,900),d,76)*slow(d,3,9,.4),IRL,.5),-45),drip=(lambda d:rev(ev(d,.5,lambda r:(np.sin(TW*(820+500*T(.09)*6)*T(.09)).astype(np.float32)*np.exp(-T(.09)*45),.1,1.),77,.1),IRL,.4),-46),crane=(lambda d:engine(d),-46),
 breath=(breathe,-41),tremor=(tremor,-31),tremorlow=(lambda d:tremor(d,.35,.8,.0),-36),tremorup=(lambda d:tremor(d,.3,1.6,.6),-28),boots=(boots,-34),heartslow=(hearts,-30),alarmfar=(lambda d:lp(alarm(d),520),-47),beepslow=(beeps,-41),firelow=(fire,-44),sawhard=(sawhard,-31),bricks=(bricks,-36),klaxon=(lambda d:hp(alarm(d),500),-38))
def boom(g=1.,far=0):
    t=T(3.2); x=st2(lambda n:lp(n,900 if not far else 180),3.2,80)*np.exp(-t*3.4)[:,None]*.9+(np.sin(TW*(38*t+30*(1-np.exp(-t*9))/9))*np.exp(-t*2.6))[:,None].astype(np.float32); x[:900]+=st2(lambda n:n,900/SR,81)*.8*(0 if far else 1); return rev(np.tanh(x*1.6),IRL,.35)*g
def metal(d=1.6,fs=(410,1130,1790,2870),dk=5.,seed=1): t=T(d); r=np.random.default_rng(seed); x=sum(np.sin(TW*f*t+r.random()*6)*np.exp(-t*dk*(1+i*.6))/(1+i*.5) for i,f in enumerate(fs)).astype(np.float32); x+=nz(d,seed)*np.exp(-t*70)*.8; return x
def glass(): 
    B=np.zeros((int(2.6*SR),2),np.float32); r=np.random.default_rng(6); add(B,0,metal(.8,(620,1500,2900),12,3),.6)
    for i in range(46): f=r.uniform(2300,8200); t=T(.25); add(B,abs(r.normal(0,.35)),(np.sin(TW*f*t)*np.exp(-t*r.uniform(14,40))).astype(np.float32),.12*pan(r.uniform(-.8,.8)))
    return rev(B,IRS,.35)
def whoosh(d,up=1): t=T(d); e=(t/d)**2.2 if up else np.exp(-t*4/d); return st2(lambda n:bp(n,180,1600),d,90)*e[:,None].astype(np.float32)
def shot1(n):
    if n=='hit': return boom(.5,1),-20
    if n in('chapter',): return boom(.45,1),-21
    if n=='title': return boom(.6,1),-19
    if n=='boom': return boom(),-13
    if n=='boomfar': return boom(1,1),-20
    if n=='shutter': B=np.zeros((int(.4*SR),2),np.float32); r=np.random.default_rng(1); add(B,0,tick_(r,3200)); add(B,.09,tick_(r,2200)); return B,-24
    if n=='crash': return rev(np.stack([lp(metal(1.4,(180,390,870,1700),9,4)+nz(1.4,5)*np.exp(-T(1.4)*22),2600)]*2,1),IRS,.3),-22
    if n=='glasshit': 
        d=6.; B=np.zeros((int(d*SR),2),np.float32)
        for i in range(4): add(B,.42+i*1.05,rev(np.stack([metal(1.2,(260,700,1900),9,i)]*2,1),IRS,.3),.5)
        add(B,4.5,glass(),1.); return B,-24
    if n=='ladder': B=np.zeros((int(5*SR),2),np.float32); [add(B,.2+i*.55,metal(.7,(330,980,2100),11,i),.5) for i in range(8)]; return rev(B,IRS,.35),-34
    if n=='hack': B=np.zeros((int(3*SR),2),np.float32); [add(B,.35+i*.628,lp(metal(.6,(240,520,1300),16,i),2400),.7) for i in range(4)]; return rev(B,IRS,.3),-29
    if n=='chain': return rev(ev(5,16,lambda r:(metal(.18,(2200,3900,5600),30,int(r.integers(9))),r.uniform(-.4,.4),r.uniform(.2,.7)),7,.8),IRS,.25),-36
    if n=='blade': return st2(lambda n_:bp(n_,2400,7000),2.4,95)*np.abs(np.sin(np.linspace(0,9,int(2.4*SR))))[:,None].astype(np.float32),-40
    if n=='rattle': return rev(ev(6,13,lambda r:(metal(.12,(900,1900,3300),40,int(r.integers(9))),r.uniform(-.4,.4),r.uniform(.2,.6)),8,.5),IRS,.3),-37
    if n=='phone': B=np.zeros((int(2.2*SR),2),np.float32); t=T(.4); x=fade((np.sin(TW*425*t)).astype(np.float32),.01,.02); add(B,.1,x); add(B,1.1,x); return bp(B,350,3000),-38
    if n=='shimmer': return rev(ev(3.5,9,lambda r:(keys(int(r.choice([86,89,93,98,101])),.5),r.uniform(-.7,.7),r.uniform(.1,.5)),4,.6),IRL,.6),-36
    if n=='lift': return engine(4),-44
    if n=='blast': x=boom(1.); t=T(3.2); x+=(np.sin(TW*(31*t+40*(1-np.exp(-t*6))/6))*np.exp(-t*1.9))[:,None].astype(np.float32)*.8; x+=np.pad(ev(1.6,30,click(2400,60,.07),160,.9),((0,len(x)-int(1.6*SR)),(0,0)))*.22; return np.tanh(x*1.3),-10
    if n=='ring': t=T(3.6); x=(np.sin(TW*5230*t)*.5+np.sin(TW*5236*t)*.4+np.sin(TW*3410*t)*.12)*(1-np.exp(-t*9))*np.exp(-t*.85); return x.astype(np.float32)[:,None]*np.ones(2,np.float32),-41
    if n in('strike','strikemuf'):
        x=np.zeros((int(1.6*SR),2),np.float32); add(x,0,thump(),1.1); add(x,0,metal(1.2,(210,640,1750),9,2),.55); add(x,.01,glass()[:int(1.2*SR)],.55); x=rev(x,IRS,.35); return (x,-19) if n=='strike' else (rev(lp(x,420),IRL,.35),-19)
    if n=='glassburst': x=np.zeros((int(4.2*SR),2),np.float32); add(x,0,thump(),1.); g=glass(); add(x,0,g,1.); add(x,.35,g[::1],.6); add(x,1.2,g*.5,.5); add(x,1.9,g*.3,.5); return rev(x,IRL,.3),-15
    if n=='glasstick': return rev(ev(2.6,3.,lambda r:((np.sin(TW*r.uniform(3200,7600)*T(.3))*np.exp(-T(.3)*22)).astype(np.float32),r.uniform(-.6,.6),r.uniform(.2,1.)),161,.9),IRL,.45),-38
    if n=='scrape': t=T(1.5); x=sum(np.sin(TW*f*t*(1+.02*np.sin(TW*2.1*t)))/(i+1) for i,f in enumerate((143,311,487,902)))*(.5+.5*np.sign(np.sin(TW*37*t)))*np.sin(np.pi*t/1.5)**.6; return rev(np.stack([lp(x.astype(np.float32),1900)+nz(1.5,9)*.10]*2,1),IRL,.35),-27
    if n=='drop': t=T(.12); return rev(np.stack([(np.sin(TW*(620*t+2600*t*t))*np.exp(-t*42)).astype(np.float32)]*2,1),IRL,.7),-31
    if n=='flypast':
        d_=6.6; t=T(d_); x=rotor(d_,0); e=1/(.10+((t-1.25)/.62)**2)/10; e=np.where(t<1.25,e**.8,e**.62); return lp(x,5200)*e[:,None].astype(np.float32),-15
    if n=='bladeslow': d_=3.6; t=T(d_); return rev(st2(lambda n_:bp(n_,1700,6800),d_,97)*((.35+.65*np.abs(np.sin(TW*5.3*t)))*np.clip((t-.6)/.2,0,1)*np.clip((3.3-t)/.3,0,1))[:,None].astype(np.float32),IRS,.35),-35
SING=('hit','chapter','title','boom','boomfar','shutter','crash','glasshit','ladder','hack','chain','blade','rattle','phone','shimmer','lift','blast','ring','strike','strikemuf','glassburst','glasstick','scrape','drop','flypast','bladeslow')
def tsfx(k,n):
    B=np.zeros((N,2),np.float32); run={}  # merge continuing beds
    seg=[]
    for s in film.SH:
        a,b=s['f0']/24,s['f1']/24
        for tk in (s['o'].get('s') or '').split():
            nme,_,o=tk.partition('@'); o=(W(o)-a if o[0].isalpha() else float(o)) if o else 0.
            if nme in SING: seg.append((nme,a+o,0)); continue
            if nme in('low','tension','map'): continue
            if nme=='rotorin': seg.append((nme,a,b)); continue
            if nme in('rotorout','countoff'): seg.append((nme,a,b)); continue
            if nme not in BED: print('NO SOUND',nme); continue
            if nme in run and abs(run[nme][1]-a)<.02: run[nme][1]=b
            else:
                if nme in run: seg.append((nme,*run[nme]))
                run[nme]=[a,b]
    seg+=[(q,*v) for q,v in run.items()]
    for i,(q,a,b) in enumerate(sorted(seg,key=lambda x:x[1])):
        if i%n!=k: continue
        if q in SING: x,l=shot1(q); add(B,a,x*(db(l+9)/max(1e-6,abs(x).max()))); continue
        tight=q in('tremorup','sawhard','klaxon'); d=b-a+(.7 if not tight else .37)
        if q=='rotorin': x=norm(rotor(d,700),-33)*np.linspace(.05,1.3,int(d*SR),dtype=np.float32)[:,None]**1.6
        elif q=='rotorout': x=norm(rotor(d,900),-33)*np.linspace(1.3,.02,int(d*SR),dtype=np.float32)[:,None]**1.5
        elif q=='countoff': x=norm(count(d),-41); m=int(6.4*SR); x[m:]*=np.exp(-np.arange(len(x)-m)/SR*5)[:,None].astype(np.float32)
        else: g,l=BED[q]; x=norm(g(d),l)
        add(B,a-.35,fade(x.astype(np.float32),.6,.6 if not tight else .03))
    np.save(O+f'sfx_{k}.npy',B)
# ------------------------------------------------------------------ narration
def voice():
    B=np.zeros(N,np.float32)
    for i,(t,d) in film.B.items():
        a,sr=sf.read(film.NARR+i+'.wav',dtype='float32'); a=resample_poly(a,2,1).astype(np.float32); add1=int(t*SR); B[add1:add1+len(a)]+=a[:max(0,N-add1)]
    B=hp(B,72); B=B+.35*bp(B,120,240,1)-.18*bp(B,340,620,1)+.22*hp(B,3200,1)
    e=np.sqrt(lp(B**2,18,1).clip(1e-9)); L=20*np.log10(e); g=np.where(L>-24,-(L+24)*.45,0); B=B*10**(np.clip(g,-9,0)/20)*db(3)   # ~1.8:1
    x=np.stack([B,B],1); x=x+.030*oaconvolve(x,IRS,axes=0)[:len(x)].astype(np.float32); np.save(O+'voice.npy',x.astype(np.float32))
def lufs(x):
    y=sosfilt(np.array([[1.53512485958697,-2.69169618940638,1.19839281085285,1,-1.69065929318241,.73248077421585]]),x,axis=0); y=sosfilt(np.array([[1,-2,1,1,-1.99004745483398,.99007225036621]]),y,axis=0); h=int(.1*SR); n=len(y)//h; p=(y[:n*h]**2).reshape(n,h,2).mean(1).sum(1); b=np.convolve(p,np.ones(4)/4,'valid'); b=b[b>10**((-70+.691)/10)]; m=b.mean(); b=b[b>m*.1]; return -.691+10*math.log10(b.mean())
def mix():
    from glob import glob
    ld=lambda p:sum(np.load(f) for f in sorted(glob(O+p+'_[0-9].npy'))); V=np.load(O+'voice.npy'); M=ld('music'); S=ld('sfx')
    lv,lm,ls=lufs(V),lufs(M),lufs(S); print('raw LUFS v/m/s',round(lv,1),round(lm,1),round(ls,1)); V*=db(-16-lv); M*=db(-25.0-lm)
    S*=db(2.)
    h=480; e=np.sqrt((V[:len(V)//h*h,0]**2).reshape(-1,h).mean(1)); on=(e>.006).astype(float); k=np.ones(35)/35; on=np.convolve(on,np.ones(45),'same')>0; du=np.convolve(on.astype(float),k,'same')
    g=np.interp(np.arange(len(V)),np.arange(len(du))*h+h/2,du).astype(np.float32)[:,None]
    M*=db(4.)*(1-g)+db(-3.5)*g; S*=db(3.)*(1-g)+db(-3.)*g
    X=V+M+S; n=int(2.8*SR); end=int(TOTAL*SR); X=X[:end]; X[-n:]*=np.linspace(1,0,n,dtype=np.float32)[:,None]**1.3; X=hp(X,28)
    X*=db(-15.-lufs(X)); lim=db(-1.6); b=64; pk=np.abs(X[:len(X)//b*b]).max(1).reshape(-1,b).max(1); need=np.minimum(1,lim/np.maximum(pk,1e-6)); from scipy.ndimage import minimum_filter1d,uniform_filter1d
    q=uniform_filter1d(minimum_filter1d(need,15),9); gg=np.interp(np.arange(len(X)),np.arange(len(q))*b+b/2,q).astype(np.float32)[:,None]; X=np.clip(X*gg,-lim,lim); print('final LUFS',round(lufs(X),2),'peak dB',round(20*math.log10(abs(X).max()),2),'limited frac',round(float((q<.999).mean()),4),'dur',len(X)/SR)
    sf.write(O+'mix.wav',X,SR,subtype='PCM_24'); sf.write(O+'voice.flac',V[:end],SR); sf.write(O+'music.flac',np.clip(M[:end],-1,1),SR); sf.write(O+'sfx.flac',np.clip(S[:end],-1,1),SR); np.save(O+'duck.npy',du)
if __name__=='__main__':
    c=sys.argv[1]; a=[int(x) for x in sys.argv[2:]]
    dict(voice=voice,music=tmusic,sfx=tsfx,mix=mix)[c](*a)
