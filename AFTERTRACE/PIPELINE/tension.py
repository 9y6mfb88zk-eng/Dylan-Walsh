"""Suspense cut: wordless sequences, close-ups and silences built around the robbery. Every shot only shows what the script already states,
or an illustrative detail of it (labelled on screen). Keys: 'c204~1' = first moment of an inner pause, 'c203>.3' = .3 s after the line ends."""
from film import *
from ov import *
import ov as V
from shots import RHP,ladders,onladder,roofheli,staff_work,STAFF,opened,cmdpost,laptop,spikes,wave,blood,flyover
# ---------------- shared pieces
def siren(f,k=12.,tint=(.95,.72,.70),rate=8.): q=.5+.5*math.sin(f.gt*rate); f.light((-6.1,-.6,2.7),RED,k*q,.4); f.x['tint']=tint
def doorlight(f,feet=(),k=1.,x=-6.215):
    """strip of light under the steel door; feet = [(y,half width)] cut shadows out of it"""
    S=[(-1.21,.02)]
    for y,w in feet:
        N_=[]
        for a,b in S:
            if y+w<=a or y-w>=b: N_.append((a,b)); continue
            if y-w>a: N_.append((a,y-w))
            if y+w<b: N_.append((y+w,b))
        S=N_
    for a,b in S:
        f.rib.append(dict(p=[(x,a,.040),(x,b,.040)],w=.016,c=(3.2*k,2.3*k,1.25*k),m=3.)); f.rib.append(dict(p=[(x+.02,a,.012),(x+.30,a+(a+.6)*.12,.012)],w=.006,c=(.5*k,.34*k,.18*k),m=3.)); f.glow((x+.05,(a+b)/2,.05),.16+.3*(b-a),(.5*k,.33*k,.17*k))
    f.light((-5.95,-.6,.10),(1,.76,.45),.55*k*sum(b-a for a,b in S),.06)
def pacing(t,s=0.): # two feet walking behind the door, stopping, shifting
    c=-.6+.34*math.sin(t*.62+s); d=.10+.03*math.sin(t*2.1); return [(c-d,.055+.01*math.sin(t*3)),(c+d,.055)]
HUD=(('staff1',4.5,2.0,-30),('staff2',5.2,2.25,-20),('staff4',5.9,1.6,-60),('staff3',5.0,1.55,-40),('staff1',5.7,2.4,-30),('security',4.2,1.3,-50))
def cower(t,i,k=0.):
    """kneeling low, arms drawn in; k=1 head down, hands behind the neck"""
    a=dict(crouch(t*.5,i),hz=-.46,lean=22,hp=12+3*n1(t*.5,i),hl=(-.07,-.235,.76+.006*n1(t*3,i)),hR=(.07,-.26,.71+.006*n1(t*3,i+2)),el=.9,er=.9,hy=6*n1(t*.4,i)) if i%2 else dict(crouch(t*.5,i),hz=-.46,lean=20,hp=10,hl=(.17,-.42,.58),hR=(.03,-.40,.61),hy=8*n1(t*.35,i+1))
    b=dict(a,hz=-.54,lean=44,hp=30,hl=(.09,-.44,.98),hR=(-.09,-.44,.98),el=1.,er=1.); return mix(a,b,k) if k>0 else a
def huddle(f,duck=0.,turn=0.,skip=()):
    for i,(n,x,y,a) in enumerate(HUD):
        if i not in skip: f.who(n,cower(f.t,i,duck),(x,y,0),a,shadow=0)
BOLTS=[(y,z) for y in(-1.16,-.04) for z in(.30,.80,1.30,1.80,2.10)]
def bolts(f,d=0.,tremble=0.,a=0.): # turned bolt heads over the plain ones of the set; d,a = how far the door has shifted and turned
    V0=np.array((-6.3,.05,0.)); Q=R('z',a)
    for i,(y,z) in enumerate(BOLTS): f.thing('boltcap',V0+np.array((d,0,0))+Q@(np.array((-6.262,y,z+tremble*.004*n1(f.t*31,i)))-V0),90+a,90,0)
def boxc(f,pos,yaw=0,g=.11): # toolbox for close-ups: small, tight light
    on=1. if (f.gt*1.4)%1<.45 else 0.; m=f.thing('toolbox',pos,yaw,shadow=(.33,.24),emi=1+on*7); q=(m@[0,0,.36,1])[:3]; f.glow(q,g*(.5+on),(2.2*on+.1,.10*on,.03*on))
    if on: f.light(q+[0,0,.10],RED,.42,.10)
    return m
def climbr(t,rate): # the ladder leans away at the top: hands and body follow it
    p=climb(t,rate); a=p['hl'][2]-1.42; return dict(p,lean=12,hl=(.19,-.56,1.50+a),hR=(-.19,-.56,1.50-a))
def dust(f,c,sp,t0=0.,n=70,seed=1,col=(.30,.26,.22),v=.55,s=.020):
    r=np.random.default_rng(seed)
    for i in range(n):
        a=r.uniform(0,2.2); q=f.t-t0-a*.5
        if q<0: continue
        z=c[2]-v*q*(.6+r.random()*.8)-.35*q*q*(r.random()<.4); p=(c[0]+r.normal(0,sp)+.05*n1(q*2,i),c[1]+r.normal(0,sp*.7),z)
        if z>.02: f.spr.append((np.array(p),s*(.6+r.random()),col))
def rings(f,p,t,amp=1.): # vibration rings on the surface of a drink
    for k in range(3):
        a=((t*1.9+k/3)%1); r=.036*a; c=(1-a)*amp
        if r>.003: f.rib.append(dict(p=[(p[0]+r*math.cos(q),p[1]+r*math.sin(q),p[2]+.0978) for q in np.linspace(0,2*math.pi,25)],w=.0011,c=(.95*c,.72*c,.45*c),m=3.))
PU,PV=np.array([1.,0,0]),np.array([0,.586,.810]); PC=np.array([-8.95,-2.66,14.52])
def crack(f,k,seed=4,c0=PC,R_=.62,w=.0010):
    """star fracture in the corner pane of the pyramid, k 0..1"""
    if k<=0: return
    r=np.random.default_rng(seed); n=19; A=[i*2*math.pi/n+r.uniform(-.13,.13) for i in range(n)]; q=lambda a,d:c0+PU*(d*math.cos(a))+PV*(d*math.sin(a))
    for a in A:
        L=R_*r.uniform(.55,1.)*k; P=[c0]; a_=a
        for j in range(1,6): a_+=r.uniform(-.10,.10); P.append(q(a_,L*j/5))
        f.rib.append(dict(p=P,w=w*np.array([1.5,1.15,.9,.7,.5,.25]),c=(.40,.55,.66),m=3.))
    for d in (.05,.11,.19,.30,.42):
        if d<R_*k*.8:
            for i in range(n):
                if r.random()<.62: f.rib.append(dict(p=[q(A[i],d*r.uniform(.9,1.1)),q(A[(i+1)%n]+(2*math.pi if i==n-1 else 0),d*r.uniform(.9,1.1))],w=w*.55,c=(.26,.37,.44),m=3.))
def breath(f,p,s,d=(0,-.1)): # breath fog
    a=((f.t+s)*.30)%1
    if a<.55: 
        for i in range(5): f.spr.append((np.array(p)+[d[0]*a*3+.03*math.sin(i*2+s),d[1]*a*3,.05*a+.02*i*a],.10+.34*a,tuple(np.array((.030,.034,.040))*(1-a/.55))))
def zoomdolly(f,tgt,d,e0,e1,w): # keep a subject of width w the same size while the camera moves
    k=V.io(f.u); e=np.array(e0,float)*(1-k)+np.array(e1,float)*k; D=np.linalg.norm(e-np.array(tgt,float)); f.x['eye']=e; f.x['tgt']=tgt; f.x['fov']=math.degrees(2*math.atan(w/2/D)); f.x['focus']=tgt
# =============================== OPENING: at the door
@sh('PRE','counting','-3.0,-2.0,.34;-6.2,-.5,.62;28|-4.0,-1.7,.26;-6.2,-.55,.42;25',s='hum heart',fi=1.4,dof=12,rec=1)
def _(f): f.x['dim']=.20; siren(f,7); doorlight(f,pacing(f.t))
@sh('PRE+4.7','counting','2.35,2.15,1.0;4.9,1.75,.72;31|2.6,2.1,.97;4.9,1.75,.74;29',s='hum heart',dof=13,focus=(4.3,1.35,.95))
def _(f): f.x['dim']=.26; siren(f,11); huddle(f)
@sh('PRE+8.1','counting','-5.45,-1.9,1.38;-6.24,-1.13,1.30;25|-5.62,-1.74,1.35;-6.24,-1.13,1.30;23',s='hum',dof=20)
def _(f): f.x['dim']=.20; siren(f,9); bolts(f); doorlight(f)
@sh('PRE+9.9','counting','-1.0,-2.6,1.3;-6.1,-.6,1.1;36',s='blast@.28 ring@.5',dof=10)
def _(f): f.x['dim']=.22; siren(f,8); doorlight(f); b=f.blast((-6.0,-.6,1.1),.28,1.5); f.x['shake']=9*b; f.x['black']=1. if f.t<.62 else 0.
# =============================== COLD OPEN
CUP=(-1.27,-1.66,.79)
def cup(f,amp,t): f.thing('cup',CUP,35); rings(f,CUP,t,amp)
@sh('a105>.9','counting','-1.55,-2.12,1.13;-1.25,-1.66,.86;26|-1.50,-2.02,1.08;-1.26,-1.66,.865;22',s='tremor',dof=24,expo=.72)
def _(f): a=V.io((f.t-1.1)/2.2); cup(f,a*1.1,f.t); f.x['shake']=.25*a
@sh('a105>4.0','counting','3.9,1.95,1.5;.2,-1.1,1.15;32|3.7,1.9,1.5;.2,-1.1,1.15;30',s='tremor',dof=11)
def _(f):
    f.x['shake']=.3+.4*f.u; f.x['dim']=.88-.10*max(0,n1(f.t*13))
    for i,(n,x,y) in enumerate(STAFF): k=V.io((f.t-.3-i*.16)/.5); f.who(n,mix(typing(f.t,i,h=.5,tz=.84),sit(f.t*.3,i,h=.5,hp=-16,hy=14*(-1)**i),k),(x,y,0),180,shadow=0)
@sh('a108>.5','depot','-12.9,-4.0,14.1;-5.6,-5.6,14.7;34|-12.6,-4.2,14.05;-5.6,-5.6,14.75;32',s='rotor boots',rec=1,dof=10)
def _(f):
    f.light((-3.4,-5.9,16.6),(.9,.95,1.),60,.6); f.heli(RHP,84,0,0,1,shadow=13.62)
    for i,(n,y,d) in enumerate((('robber1',-4.9,0),('robber2',-5.9,.5),('runner',-6.8,1.0))): x=-5.2-max(0,f.t-.1-d*.3)*1.25-d*.3; f.who(n,walk(f.t,1.25,i*.33),(x,y,13.62),-90,prop=('hammer','r',(0,0,-.05),0,10) if i==0 else (('rifle','r',(.06,-.10,.02),0,-30) if i==1 else None))
@sh('a109>.5','depot','-7.9,-21.3,.75;-7.5,-9,7.4;58|-7.9,-21.1,.75;-7.5,-9,7.8;56',s='rotormuf boomfar@1.5',rec=1,dof=7)
def _(f):
    q=math.exp(-abs(f.t-1.5)*8) if f.t>1.45 else 0; f.light((-6.5,-5,16),(1,.7,.38),420*q,2); f.glow((-7,-4,15.2),4.4*q+.01,(3*q,1.7*q,.7*q))
    for i,(x,n) in enumerate(((-10.0,'officer'),(-5.6,'officer'),(-7.7,'swat'))): f.who(n,stand(f.t*.4,i,hp=-24-5*V.io((f.t-1.5)/.2)),(x,-18.3-.2*i,0),180-6*i)
    f.car('police',(-1.2,-15.4,0),80,blue=1); f.car('police',(-14.6,-15.6,0),96,blue=1)
@sh('a110>.5','myttinge','-4.6,2.2,.62;-4.0,4.7,.28;26|-4.35,3.3,.50;-4.0,4.7,.27;22',s='beep',dof=20)
def _(f): f.x['dim']=.5; boxc(f,(-4.0,4.7,.0),8)
# =============================== THE STAKE-OUT
@sh('b305~0','station','-6.0,-12.4,1.62;-4.4,-9.5,1.5;26|-5.2,-12.3,1.62;-3.2,-9.5,1.5;26',s='wind breath',rec=1,dof=17)
def _(f):
    f.x['dim']=.7
    for i in range(6): x,y=-6.4+i*1.0,-9.6+.3*(i%2); f.who('swat',stand(f.t*.4,i,hl=(.16,-.30,1.12),hR=(-.12,-.22,1.05),hy=10*wave(f.t*.3,i)),(x,y,0),8*(i-2.5),prop=('rifle','r',(.12,-.08,.04),0,8)); breath(f,(x,y-.22,1.56),i*1.3)
@sh('b305>.4','station','-9.6,-11.9,.50;-3.0,-9.7,1.25;30|-9.2,-11.9,.50;-2.6,-9.7,1.25;28',s='wind tick',dof=8)
def _(f):
    f.x['dim']=.66
    for i in range(6): x,y=-6.4+i*1.0,-9.6+.3*(i%2); f.who('swat',stand(f.t*.3,i,hl=(.16,-.30,1.12),hR=(-.12,-.22,1.05),hy=8*wave(f.t*.3,i)),(x,y,0),8*(i-2.5),prop=('rifle','r',(.12,-.08,.04),0,8))
@sh('b305>4.3','station','-4.9,-11.0,1.58;-4.4,-9.6,1.56;24|-4.85,-10.7,1.58;-4.4,-9.6,1.56;21',s='wind breath heart',dof=22)
def _(f): f.x['dim']=.6; f.who('swat',stand(f.t*.3,2,hl=(.16,-.30,1.12),hR=(-.12,-.22,1.05),hy=8*wave(f.t*.3,2)),(-4.4,-9.6,0),-4,prop=('rifle','r',(.12,-.08,.04),0,8)); breath(f,(-4.4,-9.82,1.56),.2)
@sh('b309>.3','city','-44,-52,15.2;-8,-22,17;26|-43,-51,15;-26,-38,16.4;26',s='rotorin',fo=.12)
def _(f): k=f.u; p0,p1=np.array((-2.,-16,18)),np.array((-36.,-45,17)); q=p0+(p1-p0)*k**1.15; f.x['eye']=(-43.5,-51.5,15.2); f.x['tgt']=tuple(q*.9+np.array((-20,-31,17))*.1); f.x['fov']=24; f.heli(q,-50,9,1.5*n1(f.t),1,search=1.2); f.x['shake']=.9*k**3
# =============================== THE NIGHT BEGINS
@sh('c105>.5','myttinge','-25.0,-17.4,1.5;-12,-3,2.2;30|-24.4,-16.6,1.5;-12,-3,2.2;28',s='forest',rec=1,dof=9)
def _(f): f.x['dim']=.72; f.who('runner',mix(phone(f.t,2),stand(f.t*.4,2),V.io((f.t-.5)/.9)),(-23.2,-14.6,.03),138)
@sh('c107>.3','norrtalje','-3.6,1.2,1.2;6.4,6.6,1.5;36|-3.0,1.7,1.25;6.6,6.6,1.45;32',s='bladeslow',dof=10)
def _(f):
    f.x['dim']=.10; k=V.io((f.t-.7)/2.6); z0,z1=2.15,2.15-1.95*k; f.heli((0,5.6,.07),0,0,0,0,light=0,emi=.05)
    if f.t>.6: w=.010+.030*k; f.rib.append(dict(p=[(6.86,6.55,z0),(6.90,6.5,(z0+z1)/2),(6.92,6.52,z1)],w=w,c=(2.6,2.9,3.3),m=3.)); f.glow((6.8,6.5,z1),.35,(1.3,1.5,1.7)); f.light((6.0,6.4,max(.3,z1)),(.6,.8,1.),2.2*(.3+k),.1)
@sh('c110@1','myttinge','-8.2,-6.6,1.35;-9.4,-7.6,1.3;34|-6.0,-3.4,1.4;-7.6,-4.2,1.3;34',s='foot breath forest',rec=1,dof=14)
def _(f):
    d=f.t*2.5; p0,p1=np.array((-11.5,-11.2,.03)),np.array((-4.9,1.6,.03)); v=(p1-p0)/np.linalg.norm(p1-p0); p=p0+v*(1.6+d); yaw=math.degrees(math.atan2(v[1],v[0]))+90
    M=f.who('runner',dict(walk(f.t,2.5,run=1),hl=(.30,-.20,1.02),hR=(-.30,-.20,1.02)),p,yaw)
    for s in(-.34,.34): q=(M[1]@[s,-.30,1.0,1])[:3]; boxc(f,q-[0,0,.16],yaw+90)
    sd=np.array([-v[1],v[0],0]); f.x['eye']=p+v*2.3-sd*.95+[0,0,1.15+.05*math.sin(f.t*9)]; f.x['tgt']=p+[0,0,1.12]; f.x['fov']=36; f.x['shake']=.9
@sh('c110@2','myttinge','-10.6,-8,2.3;-3.8,4,.9;38|-9.4,-6,2.0;-4.0,4,.8;34',s='foot forest beep',rec=1,dof=12)
def _(f):
    p,y,M=f.path('runner',((-8.4,-5.2,.03),(-5.6,.6,.03),(-4.7,2.2,.03)),0,2.4,run=1,after=lambda t:crouch(t,1)); 
    if f.t<f.T-.6:
        for s in(-.30,.30): q=(M[1]@[s,-.40,1.0,1])[:3]; f.box(np.array([q[0],q[1],max(.03,q[2]-.16)]),y+90)
    else: f.box((-4.2,3.1,.03),10); f.box((-5.1,3.0,.03),-8)
@sh('c112>.4','myttinge','-24.86,-15.62,.20;-24.6,-14.98,.07;27|-24.82,-15.5,.18;-24.6,-14.98,.05;25',s='firelow forest',dof=16)
def _(f): f.fire((-24.6,-15.0,.02),.22*(1-.75*f.u),2); f.x['dim']=.42; r=np.random.default_rng(3); [f.glow((-24.6+r.normal(0,.05),-15+r.normal(0,.035),.012),.007,tuple(np.array((1.5,.34,.06))*(.55+.45*n1(f.t*3,i)))) for i in range(40)]
@sh('c113>.4','city','-51.2,-88,3.9;-32,-54,11;40|-50.8,-87.4,4.0;-34,-58,11.5;36',s='flypast',rec=1)
def _(f):
    v=np.array((9.,16.4,0.)); v=v/np.linalg.norm(v); q=np.array((-52.,-88.,7.4))+v*((f.t-1.2)*7.6)+np.array((0,0,.62*max(0,f.t-1.2))); f.heli(q,math.degrees(math.atan2(v[1],v[0]))+90,10,2.5*n1(f.t),1,search=.9); f.x['shake']=1.8*math.exp(-((f.t-1.45)/.6)**2)
# =============================== INSIDE: THE SOUND THAT DOES NOT PASS
@sh('c203>.3','depotcut','-7.4,-.8,8.2;-7.0,.3,14.6;58|-7.3,-.6,8.8;-7.0,.3,14.6;52',s='rattle rumble',rec=1)
def _(f): opened(f); f.x['shake']=.5+.9*f.u; a=f.t*1.1-1.6; f.light((-7+7*math.cos(a),-1+5*math.sin(a),21),(.85,.93,1.),240*f.u+30,1.); f.glow((-7+6*math.cos(a),-1+4*math.sin(a),21),1.6,(1.6,1.7,1.8))
@sh('c204~1+.15','counting','-.35,2.35,1.42;2.9,-1.3,1.16;34|-.1,2.2,1.42;2.9,-1.3,1.18;30',s='tremorlow',dof=10)
def _(f):
    f.x['dim']=.86
    for i,(n,x,y) in enumerate(STAFF): f.who(n,sit(f.t*.12,i,h=.5,hp=-13-5*f.u,hy=12*(-1)**i),(x,y,0),180,shadow=0)
def wallclock(f,m=15,s0=0.,sc=1.9):
    c=np.array((-1.,4.168,2.75)); q=math.floor(f.t+s0); k=f.t+s0-q; sec=q-1+V.ez(min(1,k/.12)); W=T4(R('x',90)*sc,c); h=lambda u:W@T4(R('z',-360*u),(0,0,0)); f.act.append(dict(mesh=f.mesh('wallclock'),B=np.array([W,h((m+sec/60)/60),h(sec/60)]),pp=np.array([-1,3.4,1.4])))
@sh('c204~1+2.9','counting','-.45,2.55,2.45;-1,4.0,2.75;24|-.55,2.75,2.5;-1,4.0,2.75;20',s='tremorlow tick',dof=22)
def _(f): wallclock(f,15,33.); f.x['shake']=.12+.25*f.u
@sh('c204@2','counting','.6,-3.9,3.05;1.2,.3,.6;52|.6,-3.4,3.1;1.2,.3,.6;50',s='tremor',dof=9)
def _(f):
    f.x['dim']=.84; f.x['shake']=.2+.3*f.u
    for i,(n,x,y) in enumerate(STAFF): f.who(n,sit(f.t*.3,i,h=.5,hp=-12+6*wave(f.t*.3,i),hy=34*(-1)**i*math.cos(f.t*.5+i)),(x,y,0),180,shadow=0)
    f.who('security',stand(f.t*.5,1,hp=-16),(-3.0,-1.2,0),110)
@sh('c204>.4','counting','-1.2,-2.9,1.1;0,.4,3.25;44|-1.1,-2.6,1.1;0,.4,3.25;40',s='tremorup',dof=9)
def _(f): f.x['shake']=.5+1.1*f.u; f.x['dim']=.9-.28*max(0,n1(f.t*17)*f.u); dust(f,(0,.2,3.2),1.1,.5,90)
# =============================== THE HAMMER AND THE LADDER
@sh('c207@1+2.3','depot','-8.5,-3.55,14.72;-8.95,-2.66,14.52;46|-8.6,-3.42,14.68;-8.95,-2.66,14.52;42',s='rotor strike@.45 strike@1.55',rec=1,dof=.3)
def _(f):
    roofheli(f); H_=[.45,1.55]; n=sum(f.t>h for h in H_); k=[0,.45,.85][n]; crack(f,k); d=min([abs(f.t-h) for h in H_]); f.x['shake']=3.*math.exp(-max(0,max([f.t-h if f.t>h else -1 for h in H_]))*9) if n else 0
    a=min(1,d/.38); z=V.io(a); p=PC+np.array([-.05,-.10,.05])+np.array([-.25,-.55,.55])*z; f.act.append(dict(mesh=f.mesh('hammer'),B=np.array([T4(R('z',20)@R('x',118-46*z),p-(R('z',20)@R('x',118-46*z))@np.array([0,0,.88]))]*3),pp=p))
    if n and d<.5 and f.t>H_[n-1]:
        r=np.random.default_rng(n); q=f.t-H_[n-1]
        for i in range(26): v=r.normal(0,1,3); f.spr.append((PC+np.array([0,-.05,0])+v*np.array([.5,.3,.5])*q+[0,-.5*q,-2.4*q*q],.012,(.8,1.05,1.2)))
@sh('c207@2','depotcut','-7.9,-.4,9.4;-8.7,-2.4,14.4;40|-8.0,-.6,10.2;-8.8,-2.5,14.45;36',s='rotormuf strikemuf@.5 strikemuf@1.7',rec=1,dof=.3)
def _(f):
    opened(f); f.light((-9.6,-5,16.2),(.8,.9,1.),70,.4); n=sum(f.t>h for h in(.5,1.7)); crack(f,[.85,.95,1.][n],w=.0045); f.who('robber1',stand(f.t,1,hR=(-.05,-.50,1.2+.7*abs(math.cos((f.t-.5)*math.pi/1.2))),hl=(.05,-.44,1.15+.7*abs(math.cos((f.t-.5)*math.pi/1.2))),lean=16),(-9.2,-4.0,13.62),180,shadow=0)
@sh('c207>.1','depotcut','-8.1,-.9,10.4;-8.8,-2.5,14.45;38|-8.1,-.8,10.2;-8.75,-2.3,13.4;44',s='glassburst@1.1',rec=1,focus=(-8.9,-2.4,14.2),dof=.3)
def _(f):
    opened(f); f.light((-9.6,-5,16.2),(.8,.9,1.),90 if f.t<1.1 else 150,.4); q=(f.t-1.1)*.25; f.who('robber1',stand(f.t*.3,1,lean=14),(-9.2,-4.0,13.62),180,shadow=0)
    if q<0: crack(f,1.,w=.0045)
    else:
        f.x['shake']=3*math.exp(-q*8); r=np.random.default_rng(3)
        for i in range(170):
            v=r.normal(0,1,3); s=PC+PU*r.uniform(-.55,.55)+PV*r.uniform(-.45,.5)+v*np.array([.5,.45,.35])*q+np.array([.2*q,1.3*q,-4.9*q*q*.8]); w=.018+.035*r.random()
            a=r.uniform(0,6)+q*r.uniform(-9,9); d=np.array([math.cos(a),.3*math.sin(a*1.7),math.sin(a)])*w; g=.45+.9*abs(math.sin(a*2+i)); f.rib.append(dict(p=[s-d,s+d],w=w*.6,c=(.55*g,.80*g,.95*g),m=3.))
@sh('c208>.2','depotcut','-10.9,-5.3,7.25;-9.3,-3.5,8.0;34|-10.8,-5.2,7.25;-9.3,-3.5,7.7;32',s='rotormuf ladder',rec=1,dof=12)
def _(f): opened(f); ladders(f); f.x['dim']=.75; f.light((-9,-2,13),(.7,.85,1.),14,1); f.who('robber1',climb(f.t,.9),onladder(9.1-.75*f.t),180,shadow=0)
@sh('c210@1','depotcut','-2.3,-4.35,8.42;-9.3,-3.6,9.0;24|-2.6,-4.3,8.42;-9.3,-3.6,8.6;21',s='rotormuf',rec=1,dof=8)
def _(f): opened(f); ladders(f); f.x['dim']=.62; f.light((-9,-2,13),(.7,.85,1.),16,1); f.who('robber1',climbr(f.t,.8),onladder(max(7.3,9.9-.5*f.t)),180,shadow=0); f.who('security',stand(f.t*.3,1),(-3.15,-3.78,6.8),-90)
@sh('c210~1+.1','depotcut','-5.2,-4.2,8.42;-3.2,-3.9,8.36;24|-4.9,-4.1,8.42;-3.2,-3.9,8.38;20',s='heartslow',dof=18)
def _(f): opened(f); f.x['dim']=.55; f.light((-6,-3.5,9.4),(.7,.85,1.),2.2,.2); f.who('security',stand(f.t*.12,1,hy=2,hp=0),(-3.2,-3.9,6.8),-90)
@sh('c210~1+2.5','depotcut','-3.2,-4.1,8.42;-9.3,-3.6,8.75;13|-3.2,-4.1,8.42;-9.3,-3.6,8.55;11',s='heartslow',rec=1,dof=9)
def _(f): opened(f); ladders(f); f.x['dim']=.5; f.light((-9,-2,13),(.7,.85,1.),13,1); f.who('robber1',climbr(f.t*.7,.8),onladder(8.0-.34*f.t),180,shadow=0)
@sh('c210@2','depotcut','-1.5,-4.7,8.62;-6.5,-3.7,8.1;34|-1.9,-4.5,8.55;-6.8,-3.7,8.0;30',s='heartslow rotormuf',rec=1,dof=11)
def _(f): opened(f); ladders(f); f.x['dim']=.6; f.light((-9,-2,13),(.7,.85,1.),14,1); f.who('security',stand(f.t*.3,1),(-3.0,-3.9,6.8),-90); f.who('robber1',climbr(f.t,.6),onladder(max(6.9,7.9-.22*f.t)),180,shadow=0)
def shards(f):
    r=np.random.default_rng(8)
    for i in range(120):
        x,y=-8.7+r.normal(0,.55),-3.75+r.normal(0,.25); a=r.uniform(0,6.28); w=.012+.03*r.random(); g=max(0,math.sin(f.t*1.3+i*1.9))**6; f.rib.append(dict(p=[(x-w*math.cos(a),y-w*math.sin(a),6.83),(x+w*math.cos(a),y+w*math.sin(a),6.836)],w=w*.28,c=(.10+.9*g,.15+1.1*g,.18+1.2*g),m=3.))
@sh('c210>.4','depotcut','-7.5,-4.6,7.12;-8.75,-3.72,6.83;34|-7.6,-4.55,7.02;-8.8,-3.72,6.83;28',s='glasstick rotormuf',dof=16)
def _(f): opened(f); f.x['dim']=.6; f.light((-9,-2,12),(.7,.85,1.),14,.6); shards(f)
@sh('c211@2','counting','-4.95,2.15,1.52;-6.1,.62,1.30;34|-5.05,2.0,1.5;-6.1,.62,1.30;31',s='foot',rec=1,dof=13)
def _(f):
    k=V.ez((f.t-.42)/.2); f.who('security',dict(stand(f.t,1,lean=6+5*k),hR=(-.02,-.26-.24*k,1.20+.12*k)),(-5.68,.55,0),-90); f.rib.append(dict(p=[(-6.355,.60,1.24),(-6.355,.60,1.40)],w=.10,c=(.42,.03,.02),m=3.)); f.glow((-6.30,.60,1.32),.10,(1.6,.16,.08))
@sh('c211>-.35','counting','-5.6,-3.7,2.2;2.2,.4,.9;46|-5.3,-3.6,2.1;2.2,.4,.9;44',s='alarm klaxon',rec=1)
def _(f):
    siren(f,26,(1.,.66,.62)); q=.5+.5*math.sin(f.gt*8); f.light((1.5,0,3.0),RED,16*q,.4); f.x['dim']=.55; f.x['shake']=.3
    for i,(n,x,y) in enumerate(STAFF): k=V.io((f.t-.25-i*.09)/.35); f.who(n,mix(sit(f.t,i,h=.5,hp=-10),stand(f.t,i,lean=8,hy=50),k),(x-.35*k,y-.25*k,0),180+40*k,shadow=0)
# =============================== FIFTEEN MINUTES
@sh('c212b','counting','5.55,2.30,1.50;-6.2,-.5,1.15;30|5.0,2.15,1.46;-6.2,-.5,1.15;25',s='alarmsoft heart',rec=1,dof=7,focus=(-6.2,-.6,1.2))
def _(f): f.x['dim']=.42; siren(f,16,(.9,.70,.68)); huddle(f,skip=(1,2,4)); doorlight(f,(),.7); f.draw(lambda o:V.call(o,f.t,f.P((-6.1,-.6,1.9)),'STEEL DOOR','BUILT TO HOLD 15 MINUTES',190,-120,.5,f.T-.1,z=40))
@sh('c212b>.3','counting','-4.4,-2.0,.20;-6.2,-.6,.28;30|-4.9,-1.6,.15;-6.2,-.6,.18;27',s='alarmsoft boots',dof=14)
def _(f): f.x['dim']=.20; siren(f,7); k=f.t; doorlight(f,[(-1.5+min(k*.55,.95)-.10,.06),(-1.5+min(k*.55+.1*math.sin(k*4),.98)+.12,.06)] if k>.5 else ())
@sh('c212b>3.5','counting','2.9,1.9,.98;4.4,1.45,.88;30|3.05,1.85,.97;4.4,1.45,.90;26',s='alarmsoft breath heart',dof=16)
def _(f): f.x['dim']=.32; siren(f,12); huddle(f)
@sh('c213@2','counting','-3.0,-.4,1.35;-6.2,-.6,1.2;34|-3.9,-.5,1.3;-6.2,-.6,1.2;32',s='alarmsoft boots',dof=12)
def _(f): f.x['dim']=.34; siren(f,10); doorlight(f,pacing(f.t*1.4),1.); f.smoke((-6.1,-2.9,1.6),f.t+3,14,.3,.6,.8,(.10,.09,.085),4.)
@sh('c213>.3','counting','-5.35,-1.95,.90;-6.24,-1.13,.84;25|-5.50,-1.80,.88;-6.24,-1.13,.84;22',s='scrape@.5 alarmsoft',dof=20)
def _(f): q=(f.t>.5)*math.exp(-max(0,f.t-.5)*1.6); f.x['dim']=.26; siren(f,9); bolts(f,tremble=3*q); doorlight(f,pacing(f.t)); f.x['shake']=.6*q; dust(f,(-6.15,-1.1,1.9),.10,.55,40,s=.007)
@sh('c213>2.4','counting','2.35,2.15,1.0;4.9,1.75,.72;31|2.6,2.1,.97;4.9,1.75,.74;29',s='heart',dof=13,focus=(4.3,1.35,.95))
def _(f): f.x['dim']=.26; siren(f,9); huddle(f)
@sh('c214~0+.3','counting','2.5,-.1,1.15;4.9,1.75,.66;36|2.6,0,1.15;4.9,1.75,.66;35',s='ring heart',dof=14)
def _(f): f.x['dim']=.26; siren(f,8); huddle(f,duck=1-.55*V.io((f.t-.5)/1.5)); dust(f,(4.9,1.8,2.9),.8,-.5,110)
@sh('c214~0+2.4','counting','-3.5,-1.9,1.0;-6.2,-.6,.95;30|-4.3,-1.5,.8;-6.2,-.6,.8;27',s='tremorlow boots',dof=14)
def _(f): f.x['dim']=.22; siren(f,8); f.grp('door',1,(.05,0,0),('z',-3),(-6.3,.05,0)); bolts(f,.05,a=-3); doorlight(f,pacing(f.t*1.2,2.),1.3,-6.16); f.smoke((-6.0,-.6,.5),f.t+4,16,.35,.5,.8,(.13,.11,.10),4.); f.rib.append(dict(p=[(-6.15,-1.22,.1),(-6.13,-1.24,1.2),(-6.15,-1.22,2.2)],w=.012,c=(2.4,1.7,.9),m=3.))
@sh('c214@1','counting','.4,-1.6,1.25;-6.1,-.6,1.15;40|.3,-1.6,1.25;-6.1,-.6,1.15;40',s='alarmsoft boom@.5',rec=1)
def _(f):
    f.x['dim']=.45; siren(f,10); b=f.blast((-6.0,-.6,1.2),.5,1.2); f.x['shake']=7*b; f.grp('door',1,(.05+.10*(f.t>.5),0,0),('z',-3-6*(f.t>.5)),(-6.3,.05,0)); q=(f.t-.5)*.8
    if 0<q<1.5:
        r=np.random.default_rng(6)
        for i in range(70):
            v=np.array([r.uniform(3.2,9.5),r.normal(0,1.5),r.normal(.55,.7)]); s=np.array([-5.9,-.6,1.2])+v*q+[0,0,-2.6*q*q]
            if s[2]>.03 and s[0]<5.5: d=v/np.linalg.norm(v)*(.05+.10*r.random()); g=max(.15,1.4-q); f.rib.append(dict(p=[s-d,s+d],w=.016+.02*r.random(),c=(1.9*g,1.0*g,.42*g),m=3.))
@sh('c215','counting','2.55,1.15,1.10;4.3,1.45,.98;30|2.75,1.17,1.08;4.3,1.45,1.0;26',s='alarmsoft heart',rec=1,dof=15)
def _(f): f.x['dim']=.36; siren(f,12); huddle(f); dust(f,(4.4,1.3,2.6),.9,-1.,50,s=.010)
@sh('c215@2','counting','3.15,1.95,1.06;4.18,1.22,1.05;24|3.3,1.85,1.06;4.18,1.22,1.07;20',s='heart',dof=20)
def _(f): f.x['dim']=.34; siren(f,12); k=V.io((f.t-1.5)/.7); huddle(f,skip=(5,)); f.who('security',dict(cower(f.t*.3,5),hp=4,lean=16,hy=-12+38*k),(4.2,1.3,0),-50)
@sh('c216','counting','.2,-3.9,1.45;4.9,.7,.95;44|.5,-3.9,1.40;4.9,.3,.95;42',s='foot alarmsoft',rec=1)
def _(f):
    f.x['dim']=.50; siren(f,20,(.95,.74,.72)); E_=(7.2,-4.0,0)
    for i,(n,x,y,a) in enumerate(HUD):
        t0=.15+(.75*i if i<5 else 3.9); 
        if f.t<t0: f.who(n,cower(f.t,i),(x,y,0),a,shadow=0)
        else: f.path(n,((x,y,0),(4.55,-.6,0),(4.75,-3.0,0),E_),t0,2.9,s=i*.27,run=1)
    f.draw(lambda o:(V.clock(o,f.t,5+37/60+.002,5+37/60+.004,f.T,lab='COUNTING ROOM'),V.nightbar(o,f.t,5.62,f.T)))
@sh('c216~0+.1','counting','5.9,-3.6,1.9;-3.5,.2,.8;44|5.4,-3.5,1.8;-3.5,.1,.8;42',s='alarmfar',dof=8)
def _(f): f.x['dim']=.34; siren(f,16); doorlight(f,(),1.2,-6.14); f.grp('door',1,(.15,0,0),('z',-9),(-6.3,.05,0))
@sh('c216~0+3.1','counting','3.62,.62,.30;4.5,1.62,.10;34|3.70,.72,.27;4.5,1.62,.09;30',s='alarmfar',dof=15)
def _(f): f.x['dim']=.34; siren(f,11); q=math.sin(f.t*3.4+.6)*math.exp(-f.t*.45); f.thing('cup',(4.28+.05*q,1.36,.043),40+34*q,90,0,shadow=(.07,.06))
@sh('c216~0+5.2','counting','-4.5,-2.0,.24;-6.15,-.6,.34;30|-5.0,-1.6,.17;-6.15,-.6,.20;26',s='boots',dof=14)
def _(f): f.x['dim']=.18; siren(f,6); k=f.t; f.grp('door',1,(.15,0,0),('z',-9),(-6.3,.05,0)); bolts(f,.15,a=-9); doorlight(f,pacing(f.t*1.1) if f.t<1.5 else [(-.7-(f.t-1.5)*1.1,.06),(-.5-(f.t-1.5)*1.1,.055)],1.4,-6.08)
@sh('c216~0+7.9','counting','-5.1,-1.95,1.36;-6.28,-1.10,1.30;26|-5.32,-1.79,1.34;-6.28,-1.10,1.30;23',s='',dof=18)
def _(f): f.x['dim']=.18; siren(f,6); f.grp('door',1,(.15,0,0),('z',-9),(-6.3,.05,0)); bolts(f,.15,a=-9)
@sh('c216>.5','counting','1.2,-3.2,1.7;-6.0,-.5,1.1;40|.8,-3.0,1.6;-6.0,-.5,1.1;38',s='blast@.35 ring@.7',rec=1)
def _(f): f.x['dim']=.40; siren(f,10); b=f.blast((-6.0,-.6,1.1),.35,1.6); f.x['shake']=10*b; k=V.io((f.t-.40)/.42); f.grp('door',1,(.15*(1-k),0,0),('y',88*k) if k>0 else ('z',-9),(-6.3,0,.05)); f.draw(lambda o:(V.clock(o,f.t,5+38.02/60,5+38.06/60,f.T,t0=1.1,lab='THE DOOR GIVES WAY'),V.nightbar(o,f.t,5.635,f.T,t0=1.1)))
@sh('c216>3.5','counting','-.6,-1.2,1.05;-6.0,-.6,1.25;34|-.9,-1.1,1.0;-6.0,-.6,1.25;32',s='ring boots',rec=1,dof=10,fo=.5)
def _(f):
    f.x['dim']=.10; f.x['tint']=(.95,.80,.76); f.grp('door',1,(0,0,0),('y',88),(-6.3,0,.05)); f.light((-6.2,-.6,2.0),(1,.80,.56),9,.25); f.rib.append(dict(p=[(-6.30,-.6,.08),(-6.30,-.6,2.38)],w=1.28,c=(1.5,1.02,.60),m=3.)); f.smoke((-5.7,-.6,.4),f.t+6,16,.22,.9,1.1,(.055,.042,.032),5.)
    for i,(n,y,d) in enumerate((('robber1',-.72,0.),('robber2',-.38,1.1),('runner',-.9,2.0))):
        if f.t>d: f.who(n,walk(f.t,.9,i*.4),(-6.05+.62*(f.t-d),y+(.35*(i-1))*min(1,(f.t-d)/3),.04),90,prop=('rifle','r',(.06,-.10,.02),0,-20) if i==1 else None)
# =============================== OUTSIDE
@sh('c302>.4','depot','-9.2,-17.0,.30;-12.4,-14.5,.42;34|-9.5,-16.7,.26;-12.4,-14.5,.40;31',s='rotorfar boomfar@1.1',dof=13)
def _(f): spikes(f,-11,-15,7,88); f.car('police',(-14.4,-14.3,0),86,blue=1); f.who('officer',crouch(f.t*.5,2),(-12.0,-16.3,0),110); q=math.exp(-abs(f.t-1.1)*7); f.light((-6,-6,16),(1,.7,.4),420*q,2)
PT=(-5.7,2.2,1.30)
@sh('c305>.25','myttinge','0,0,1;0,1,1;30',s='beepslow tremorup',rec=1)
def _(f): f.x['dim']=.80; f.who('pilotpol',stand(f.t*.3,1,lean=-4,hl=(.34,-.16,1.02),hR=(-.34,-.16,1.02),hp=6),(-5.7,2.2,.03),88); on=(f.gt*1.4)%1<.45; f.light((-4.5,2.6,.8),RED,1.5*on+.02,.1); zoomdolly(f,PT,0,(-3.6,1.98,1.30),(4.6,1.3,1.12),1.8)
@sh('c306>.3','myttinge','-5.0,-1.4,1.0;-10.0,2.0,1.45;36|-6.4,-1.0,1.1;-10.4,2.0,1.45;31',s='beep',dof=10)
def _(f): f.x['dim']=.8; on=(f.gt*1.4)%1<.45; f.light((-7.6,1.0,1.2),RED,9.*on+.03,.3)
@sh('c403@5+2.0','depotcut','-1.0,-3.2,-1.5;1.6,6.6,-2.3;34|-.5,-2.0,-1.6;1.6,6.6,-2.3;32',s='heart hum',rec=1,dof=9)
def _(f):
    opened(f); q=.5+.5*math.sin(f.gt*8); f.light((1.6,6.4,-.6),RED,10*q,.3); f.x['dim']=.7
    for i,(x,y) in enumerate(((.9,6.2),(1.7,6.5),(2.4,6.1),(1.2,5.4),(2.1,5.3),(3.0,5.6),(.3,5.6))): f.who(('security','staff1','staff2','staff3','staff4')[i%5],dict(stand(f.t*.6,i,hy=20*wave(f.t*.5,i)),**(dict(hl=(.18,-.42,1.35+.05*math.sin(f.t*9)),hR=(-.18,-.42,1.30)) if i==1 else {})),(x,y,-3.4),180+12*(i%3-1),shadow=0)
@sh('c404>.3','depot','-9.6,-14.2,1.25;-7.3,-18.4,1.45;40|-8.9,-14.2,1.25;-7.0,-18.4,1.45;38',s='rotormuf heart',rec=1,dof=9)
def _(f):
    f.car('police',(-13.0,-19.4,0),96,blue=1); f.car('police',(-1.4,-19.6,0),84,blue=1); on=(f.gt*2.2)%1<.5; f.light((-7,-13.4,2.6),BLUE,9 if on else .5,.6)
    for i,(x,y,n) in enumerate(((-10.2,-17.4,'officer'),(-8.9,-17.9,'swat'),(-7.5,-17.3,'officer'),(-6.1,-17.9,'swat'),(-4.8,-17.4,'officer'))): f.who(n,stand(f.t*.25,i,hp=-20,hy=3*wave(f.t*.2,i)),(x,y,0),180+6*(i-2),prop=('rifle','r',(.12,-.08,.04),0,8) if n=='swat' else None)
# =============================== THE CAGES
@sh('c406@1','counting','.62,1.95,1.34;.38,2.62,1.17;26|.58,2.05,1.31;.38,2.62,1.17;23',s='sawhard',rec=1,dof=20)
def _(f):
    f.x['dim']=.34; f.x['tint']=(1,.86,.78); p=np.array((.40,2.60,1.19)); k=min(1,f.t/2.); r=np.random.default_rng(int(f.n)); a=f.t*2400; f.thing('padlock',p,0,sc=1.75); q=p+np.array((.02,-.002,.205-.045*k)); m=T4(R('y',-28),q); d=m@T4(R('y',a),(0,0,0)); f.act.append(dict(mesh=f.mesh('cutter'),B=np.array([m,d,m]),pp=q))
    f.light(p+[.05,-.22,.10],(1,.72,.38),.10+.10*r.random(),.05); f.x['shake']=.5; f.glow(p+[0,-.03,.078],.045,(2.4,1.3,.45))
    for _ in range(46): v=np.array([abs(r.normal(.25,.25)),-abs(r.normal(0,.10)),r.normal(.02,.14)]); s=p+[0,0,.075]+v*r.random(); f.rib.append(dict(p=[s,s+v*.10],w=.0011,c=(2.6,1.3,.38),m=3.))
@sh('c406@1+2.5','counting','.9,1.15,.95;2.5,2.35,.72;38|1.15,1.2,.92;2.5,2.35,.70;35',s='rotormuf bricks',rec=1,dof=12)
def _(f):
    f.x['dim']=.50; f.x['tint']=(1,.86,.8); f.grp('cage2',0); f.grp('cage1',0); f.x['shake']=.7; f.thing('sack',(2.35,1.95,0),20,sc=1.25,shadow=(.36,.3)); f.thing('sack',(3.1,1.85,0),70,sc=1.15,shadow=(.33,.28)); k=f.t*2.3
    f.who('robber2',dict(crouch(f.t*1.4,2),hl=(.16,-.46,.84+.16*math.sin(k*3)),hR=(-.14,-.46,.84-.16*math.sin(k*3))),(2.5,2.5,0),-10)
    for i in range(3): a=(k+i/3)%1; f.rib.append(dict(p=[(2.30+.06*i,2.10-.1*a,1.15-.55*a*a),(2.46+.06*i,2.10-.1*a,1.17-.55*a*a)],w=.040,c=(.40,.25,.19),m=3.)) if a<.92 else None
@sh('c407@2','counting','-1.8,1.3,1.35;-.6,2.9,1.15;44|5.6,1.2,1.3;6.0,2.9,1.1;44',s='foot rotormuf',rec=1,ease='lin',dof=11)
def _(f):
    f.x['dim']=.48; f.x['tint']=(1,.86,.8); f.grp('cage1',0); f.grp('cage2',0); f.x['shake']=1.1; f.path('robber1',((-2.4,2.15,0),(5.9,2.15,0)),-.5,3.6,run=1)
@sh('c407@3','counting','3.35,1.55,.20;1.2,1.95,.34;42|3.2,1.55,.17;1.2,1.95,.26;39',s='bricks foot rotormuf',rec=1,dof=14)
def _(f):
    f.x['dim']=.52; f.x['tint']=(1,.86,.8); f.grp('cage1',0); f.grp('cage2',0); f.x['shake']=.6; r=np.random.default_rng(12); f.path('robber1',((2.7,2.1,0),(-2.4,2.0,0)),.2,2.4,run=1)
    for i in range(46):
        t0=r.uniform(-.8,2.0); x,y=1.35+r.normal(0,.55),1.75+r.normal(0,.24); q=max(0,f.t-t0); z=max(.03,1.15-3.6*q*q); a=r.uniform(-.5,.5)+(1-min(1,q/.56))*r.uniform(-3,3); g=.08
        if f.t>t0: f.rib.append(dict(p=[(x-g*math.cos(a),y-g*math.sin(a),z),(x+g*math.cos(a),y+g*math.sin(a),z+(.05*math.sin(a) if z>.04 else 0))],w=.034,c=(.42,.27,.20) if i%3 else (.30,.30,.36),m=3.))
@sh('c408>.35','counting','5.0,-2.9,1.5;-5.6,-.3,1.1;34|4.7,-2.8,1.45;-5.6,-.3,1.1;32',s='boots rotormuf',rec=1,dof=8)
def _(f):
    f.x['dim']=.26; f.x['tint']=(1,.84,.78); f.grp('door',1,(0,0,0),('y',88),(-6.3,0,.05)); f.light((-6.15,-.6,1.5),(1,.80,.56),8,.25); f.rib.append(dict(p=[(-6.30,-.6,.08),(-6.30,-.6,2.38)],w=1.28,c=(1.1,.76,.46),m=3.))
    for i,(n,x,y) in enumerate((('robber2',-2.4,-.5),('robber1',-1.0,-.1),('runner',.6,-.45))): X=x-1.25*f.t; f.who(n,dict(walk(f.t,1.25,i*.35),hl=(.10,-.16,1.42)),(X,y,0),-90) if X>-6.0 else None; f.thing('sack',(X+.30,y,.95),30*i,sc=1.15) if X>-5.9 else None
@sh('c409@1+1.6','depotcut','-8.5,-1.3,7.0;-9.3,-2.9,11.2;46|-8.4,-1.2,7.3;-9.3,-2.8,12.6;44',s='rotormuf ladder',rec=1,dof=9)
def _(f): opened(f); ladders(f); f.x['dim']=.6; f.light((-9,-2.4,14.2),(.8,.9,1.),30,.6); f.glow((-9.1,-2.3,15),1.5,(.6,.75,.9)); z=9.0+.8*f.t; f.who('robber1',climb(f.t,1.05),onladder(z),180,shadow=0); f.thing('sack',(-9.3,onladder(z)[1]-.42,z+.50),20,sc=1.); f.x['shake']=.35
@sh('c409>.3','depotcut','-9.75,-4.25,7.16;-9.27,-3.52,6.99;26|-9.68,-4.12,7.12;-9.27,-3.52,7.0;23',s='room drop@1.55',dof=20)
def _(f):
    opened(f); ladders(f); f.x['dim']=.62; f.light((-10.2,-4.5,8.0),(1,.86,.68),2.6,.2)
    if f.t<1.55: z=7.60-.55*max(0,f.t-.35)**1.6*.95; z=max(7.003,7.60-(.57)*(max(0,(f.t-.35))/1.2)**2); f.spr.append((np.array((-9.315,-3.521,z)),.020,(.30,.010,.008),1.)) if f.t>.35 else None
    for x,k in ((-9.40,1.05),(-9.362,.55),(-9.272,.8),(-9.215,.6)): f.thing('drop1',(x,-3.521,7.0185),0,sc=k)   # already there, as in the wide shot
    for x,k,d in ((-9.315,1.35,0),(-9.292,.42,.03),(-9.338,.36,.02)):
        q=V.io((f.t-1.55-d)/.07)
        if q>0: f.thing('drop1',(x,-3.521,7.019),0,sc=k*q)
# =============================== PERMISSION TO FIRE
def riflemen(f,low=0.,x=-17.,y=-17.,n='officer'): a=stand(f.t*.3,2,hl=(.10,-.48,1.40),hR=(-.11,-.20,1.40),hp=-16,lean=-3); b=stand(f.t*.3,2,hl=(.16,-.34,1.02),hR=(-.14,-.20,.98),hp=-6); return f.who(n,mix(a,b,low),(x,y,0),129,prop=('rifle','r',(.06,-.14,.02),0,-38+44*low))
@sh('c411~0+.1','depot','-14.7,-15.2,1.55;-17.0,-17.1,1.62;34|-15.0,-15.5,1.55;-17.0,-17.1,1.62;31',s='rotorfar heart',rec=1,dof=14)
def _(f): f.x['dim']=.8; riflemen(f); f.car('police',(-20.6,-18.6,0),60,blue=1); on=(f.gt*2.2)%1<.5; f.light((-18.2,-18.6,2.4),BLUE,7 if on else .4,.5)
@sh('c411~0+2.7','depot','-31,-25,13.4;-3.9,-6.1,15.1;14|-31,-25,13.4;-3.7,-6.1,15.1;11',s='heart breath',rec=1,dof=6,hand=1.5)
def _(f): roofheli(f); f.path('robber2',((-8.9,-7.2,13.62),(-4.6,-6.9,13.62)),0,1.1,box=1)
@sh('c411@1','depot','-15.5,-18.9,1.5;-17.0,-17.0,1.45;34|-15.6,-18.7,1.5;-17.0,-17.0,1.4;31',s='rotorfar',rec=1,dof=13)
def _(f): riflemen(f,V.io((f.t-.6)/1.3)); f.car('police',(-21.5,-14.6,0),96,blue=1); f.draw(lambda o:V.loc(o,f.t,'PERMISSION TO FIRE: REFUSED','',.1,5))
@sh('c411@2','depot','-25,-20.8,1.5;-7,-8,11;46|-22.6,-20.9,1.5;-7,-8,12;44',s='rotor city',rec=1)
def _(f): roofheli(f); f.car('police',(-15,-14.4,0),96,blue=1); f.who('officer',phone(f.t,1),(-18.6,-17.4,0),130); riflemen(f,1.)
@sh('c412@1','depot','-8.2,-9.6,14.5;-3.6,-5.9,15.0;40|-7.9,-9.2,14.4;-3.6,-5.9,15.1;38',s='rotor boots',rec=1,dof=11)
def _(f):
    f.x['shake']=.6; f.light((-9,-9,18.5),(.75,.85,1.),34,1.); f.heli(RHP,84,0,0,1,shadow=13.62); f.path('robber1',((-7.6,-7.2,13.62),(-4.7,-6.6,13.62)),0,2.2,run=1,box=1); f.smoke((-4,-6.5,13.8),f.t+2,12,.25,2.2,1.5,(.045,.05,.055),2.4)
