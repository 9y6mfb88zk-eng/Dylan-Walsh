"""AFTERTRACE ep.1 - complete shot list. Camera 'eye;target;fov' joined by | (keyframes)."""
from film import *
from ov import *
import ov as V
L=lambda f:f          # readability
RHP=(-3.4,-5.9,13.62)
def ladders(f,k=0.):
    for i in (0,1): f.thing('ladder',(-9.3,-3.55+i*.592,6.8+i*3.043+k),0,-11,0,sc=1.03)
def onladder(z): return (-9.3,-3.55+(z-6.8)*.1944-.33,z)
def blood(f): f.thing('blood',(-9.3,-3.50,7.024)); f.thing('blood',(-9.22,-3.86,6.806),40,sc=1.3)
def roofheli(f,spin=1,**k):
    f.light((-9,-9,18.5),(.75,.85,1.),34,1.); f.light((-1,-9.5,16),(1,.8,.58),14,.6)
    return f.heli(RHP,84,0,0,spin,shadow=13.62,**k)
def wave(t,s): return n1(t,s)
STAFF=[('staff1',-1.8,-2.85),('staff2',2.25,-2.85),('staff3',4.0,-2.85),('staff4',-.65,-.15),('civ1',1.1,-.15),('staff2',2.25,-.15)]
def staff_work(f,skip=()):
    for i,(n,x,y) in enumerate(STAFF):
        if i in skip: continue
        f.who(n,typing(f.t,i,h=.5,tz=.84),(x,y,0),180+wave(f.t*.2,i)*4,shadow=0)
def bench3(f,look=1.):
    y=.62
    f.who('associate',sit(f.t,1,hy=18*look+6*wave(f.t*.4,1)),(-.64,y,0),0,shadow=0); f.who('planner',sit(f.t,2,hy=-24*look+9*wave(f.t*.5,2),lean=6),(0,y,0),0,shadow=0); f.who('pilot',sit(f.t,3,hy=-22*look,lean=5+2*wave(f.t*.6,4),hl=(.14,-.34,.66+.03*wave(f.t*1.5,3))),(.64,y,0),0,shadow=0)
def undercover(f,x0,x1,y=-1.6,sp=.55,t0=0):
    x=x0+(x1-x0)*min(1,max(0,(f.t-t0)*sp/abs(x1-x0))); mv=abs(x-x1)>.01; yaw=90 if x1>x0 else -90; f.who('undercover',mix(stand(f.t,5),dict(walk(f.t,.95),hR=(-.22,-.18,.82)),1. if mv else 0),(x,y,0),yaw); d=1 if x1>x0 else -1
    q=f.t*9; f.thing('dog',(x+d*.95,y-.12+.02*math.sin(q),.0+.012*abs(math.sin(q)) if mv else 0),yaw,sc=.92,shadow=(.2,.12)); f.rib.append(dict(p=[(x+d*.18,y-.2,.82),(x+d*.5,y-.18,.50),(x+d*.80,y-.12,.44)],w=.006,c=(.10,.07,.05),m=3.))
def net(f,t,ring=0.,mess=1.,solo=0.,cx=(0,4,4.6),seed=7):
    """phone network in space: messy teal cloud + closed ring of fourteen"""
    r=np.random.default_rng(seed); c=np.array(cx,float); n=420; P=r.normal(0,1,(n,3))*[5.6,2.6,1.9]+c+[0,1.6,0]; P[:,2]=np.maximum(P[:,2],2.0); k=mess
    if k>.01:
        for i in range(n): f.spr.append((P[i],.10,tuple(np.array((.22,.62,.68))*k*(.6+.4*math.sin(t*1.4+i)))))
        E=r.integers(0,n,(150,2))
        for a,b in E:
            if np.linalg.norm(P[a]-P[b])<4.2: f.rib.append(dict(p=[P[a],P[b]],w=.007,c=tuple(np.array((.05,.16,.18))*k),m=3.))
    A=[c+[1.75*math.cos(i*2*math.pi/14+.1*t),-1.6+.4*math.sin(i*2.1),1.75*math.sin(i*2*math.pi/14+.1*t)] for i in range(14)]
    m=int(round(14*ring))
    for i in range(m): f.spr.append((A[i],.26,(2.2,1.0,.35)))
    for i in range(m):
        for j in (3,5):
            q=(i+j)%14
            if q<m: f.rib.append(dict(p=[A[i],A[q]],w=.012,c=tuple(np.array((1.1,.45,.14))*(.55+.45*math.sin(t*2+i))),m=3.))
    return A
def towers(f,k=1.):
    r=np.random.default_rng(5)
    for i in range(16):
        x,y=r.uniform(-3.6,2.4),r.uniform(-3.4,3.4); f.rib.append(dict(p=[(x,y,.05),(x,y,.30*k)],w=.006,c=(.12,.3,.32),m=3.)); f.glow((x,y,.30*k),.05,(.5,1.4,1.5))
def patrol(f,pts,**k): f.car('police',*pts,blue=1,**k)
def flyover(f,p0,p1,y=None,bank=0,search=0,**k):
    a,b=np.array(p0,float),np.array(p1,float); d=b-a; yaw=math.degrees(math.atan2(d[1],d[0]))+90 if y is None else y; q=a+d*f.u+[0,0,.25*n1(f.t*.8,3)]; f.heli(q,yaw,9,bank+2*n1(f.t*.5,1),1,search=search,**k); return q
def spikes(f,x,y,L=6.5,r=0,k=1.):
    n=int(L/.22); q=int(n*k); c,s=math.cos(math.radians(r)),math.sin(math.radians(r)); P=[]
    for i in range(q):
        u=-L/2+i*.22; w=.05*math.sin(i*1.3); X,Y=x+c*u-s*w,y+s*u+c*w; P.append((X,Y,.035))
        for a in (0,1.05,2.1): dx,dy=.075*math.cos(a+i),.075*math.sin(a+i); f.rib.append(dict(p=[(X-dx,Y-dy,.03),(X+dx,Y+dy,.10)],w=.009,c=(.55,.58,.62),m=3.))
    if len(P)>2: f.rib.append(dict(p=P,w=.016,c=(.28,.30,.33),m=3.))
OPEN=dict(facade=dict(a=0),front=dict(a=0))
def opened(f,k=1.):
    f.grp('facade',1 if k<=0 else (1-k if k<1 else 0),(0,-5*k,-1.5*k)); f.grp('front',1 if k<=0 else (1-k if k<1 else 0),(0,-6*k,-5*k))
def cutstaff(f):
    for i,(x,y) in enumerate(((7.4,-5.9),(9.4,-5.9),(11.4,-5.9),(13.4,-5.9),(7.4,-2.3),(9.4,-2.3),(11.4,-2.3),(7.4,1.3),(11.4,1.3),(13.4,1.3),(9.4,1.3))): f.who(('staff1','staff2','staff3','staff4')[i%4],typing(f.t,i,h=.5,tz=.84),(x,y,10.2),180,shadow=0)
def lift(f,u): z=-3.4+13.6*V.io(u); f.grp('lift',1,(0,0,z)); f.light((3.65,3.2,z+1.2),WARM,3,.5); return z
# =============================== ACT 1
cut('a101','city','-70,-104,52;4,4,3;32|-58,-86,36;0,0,5;33',loc=('STOCKHOLM','23 SEPTEMBER 2009 · 05:15'),fi=1.6,s='wind city')
@sh('a102','city','-34,-30,9;-6,-4,7;36|-20,-34,7;4,-2,8;36',s='city')
def _(f): f.car('van',(-60+f.t*4,10.5,1.7),75,head=1)
@sh('a103','depot','-58,-60,40;0,-5,5;27|-44,-52,27;0,-5,6;27',loc=('VÄSTBERGA','INDUSTRIAL DISTRICT · SOUTH OF THE CENTRE'),s='city hum')
def _(f): f.car('car_dark',(-40+f.t*5,-17,0),90)
@sh('a103@1','counting','-7.5,-9,4.6;1.4,0,.8;36|-4.5,-9.4,4;1.6,0,.8;36',s='count',rec=1)
def _(f): staff_work(f)
@sh('a104','depotcut','-14,-30,17;3,0,9;36|-2,-27,15;8,0,10.6;34',s='hum',loc=('THE COUNTING ROOM','SIXTH FLOOR'))
def _(f): opened(f,V.io((f.t-.2)/2.6)); cutstaff(f)
@sh('a104@1','counting','-3.6,-3.2,1.9;-6.3,-.6,1.2;40|-2.8,-2.6,1.7;-6.3,-.9,1.2;38',s='hum',dof=9)
def _(f): f.draw(lambda o:(V.call(o,f.t,f.P((-6.2,-.2,1.9)),'STEEL DOORS','',150,-70,.2),V.call(o,f.t,f.P((-6.2,-3.1,1.6)),'BULLETPROOF GLASS','',150,60,1.5)))
@sh('a104@3','counting','-3.4,-.6,1.5;1.6,3.1,1.2;42|2.6,-.4,1.5;3.4,3.2,1.1;40',s='count')
def _(f): staff_work(f,(1,2)); f.draw(lambda o:V.big(o,f.t,'','SWEDISH KRONOR IN CASH, ROUGHLY',t0=1.6,t1=f.T-.2,y=560,z=190,count=(0,1e9)))
cut('a105','depot','-2,-18.6,1.7;-4,-9,6.4;52|-6,-18.2,1.6;-6.8,-9,4.0;50',s='city hum')
@sh('a106','counting','.2,-1.3,1.15;-.6,.9,.95;34|.2,-1.2,1.1;-.6,.9,.95;32',s='rumble rotorin',dof=16)
def _(f): f.x['shake']=.5+1.3*f.u; f.x['dim']=1-.12*max(0,n1(f.t*14)); f.who('staff4',mix(typing(f.t,3,h=.5,tz=.84),sit(f.t,3,h=.5,hp=-14,hy=30),V.io((f.t-1)/.8)),(-.65,-.15,0),180,shadow=0)
@sh('a107','alarm','-1.6,-2.6,1.9;0,1.6,1.4;38|-.9,-1.7,1.6;-.5,2,1.45;34',s='rotormuf hum',rec=1)
def _(f): f.who('security',sittable(f.t,1,h=.5,hy=-6+10*wave(f.t*.5,2),lean=8+4*f.u),(-.6,.12,0),180,shadow=0)
@sh('a107@1','depot','-40,-40,24;-3,-4,14;30|-30,-44,22;-3,-4,14;30',s='rotor')
def _(f): a=-2.4+f.t*.55; f.heli((-4+19*math.cos(a),-4+19*math.sin(a),19-.4*f.t),math.degrees(a)+180,8,-14,1,search=1)
@sh('a108','depot','-19,-21,19.5;-3.5,-5,14.6;34|-15,-18,17.4;-4,-5,14.4;34',s='rotor',rec=1)
def _(f):
    d=V.io(f.t/2.6); f.heli((RHP[0],RHP[1],RHP[2]+5.5*(1-d)),84,2*(1-d),2*n1(f.t),1,search=1-d,shadow=13.62); 
    if f.t>3.4:
        for i,(n,p) in enumerate((('robber1',((-4,-7.3,13.62),(-8,-6.4,13.62),(-10.3,-4.6,13.62))),('robber2',((-2.6,-4.6,13.62),(-4.6,-3.9,13.62))),('runner',((-3.4,-7.5,13.62),(-7.6,-7.4,13.62))))): f.path(n,p,3.4+i*.9,1.6,s=i*.3)
@sh('a108@1','depot','-12.4,-9.4,15.4;-6,-4,14.7;44|-13.6,-6,15.2;-6,-3,14.6;44',s='rotor',rec=1)
def _(f): roofheli(f); f.path('robber1',((-5,-7,13.62),(-9.4,-5,13.62)),0,1.4); f.path('robber2',((-4,-4.4,13.62),(-7,-3.9,13.62)),.4,1.2,s=.4); f.path('runner',((-3,-8,13.62),(-8,-7.7,13.62)),.9,1.4,s=.7)
@sh('a109','depot','-20,-21,3;4,-12,3;40|-15,-20.5,2.4;4,-12,4.4;40',s='rotorfar city')
def _(f): f.car('police',(-9+min(f.t,2)*2.2,-16.6,0),98,blue=1); f.car('police',(5,-14.2,0),60,blue=1); f.who('officer',stand(f.t,1,hp=-16),(0,-17.3,0),150); f.who('officer',phone(f.t,2),(2,-18,0),170)
@sh('a110','depot','20,-20,.55;22,-13,.12;36|21,-18.4,.5;22.6,-13,.15;36',s='city',dof=14)
def _(f): spikes(f,23.4,-14.2,7,4); f.car('police',(38-min(f.t,1.6)*4,-14,0),-90,blue=1) if 0 else None
@sh('a110@1','myttinge','-9,-6,1.3;-3.6,4.4,.7;34|-6.6,-1.6,.95;-3.7,4.4,.4;32',s='forest beep',loc=('MYTTINGE','POLICE HELICOPTER BASE'),dof=13)
def _(f): f.box((-3.1,2.9,.03),12); f.box((13.9,2.6,.03),-10)
@sh('a111','depotdawn','-46,-46,30;-3,-3,11;28|-40,-50,25;-3,-3,12;28',s='birds wind')
def _(f): f.draw(lambda o:V.big(o,f.t,'39 000 000','KRONOR, GONE',t0=3.6,t1=f.T-.1,y=820,z=170,count=(0,39e6)))
@sh('a112','citydawn','-20,-66,26;0,0,6;34|0,-70,20;0,0,6;34',s='wind rotorfar')
def _(f): flyover(f,(26,-34,19),(-30,-18,21)); f.draw(lambda o:V.loc(o,f.t,'A FIRST FOR SWEDEN','HELICOPTER USED IN A ROBBERY',t1=min(5.2,f.T)))
@sh('a113','ops','2.6,-5,2.4;.4,1.2,1.;34|1.2,-4.2,2;.2,1.2,1.05;32',s='room',dof=14,rec=1)
def _(f): f.who('detective',sittable(f.t,1,h=.5),(-.1,-.15,0),180,shadow=0); f.who('detectivef',stand(f.t,2,hp=8),(-1.0,.0,0),200)
@sh('a114','evwall','2.6,-3.4,2.2;-.6,2.4,1.7;42|-1.8,-2.6,1.9;.2,2.4,1.7;42',s='room tension',fo=1.6)
def _(f):
    q=[f.mk['pin%d'%i] for i in range(10)]; k=f.t/f.T
    for i,(a,b) in enumerate(((0,1),(1,4),(4,5),(5,6),(6,7),(2,3),(3,5),(7,8))):
        u=V.io((k*1.25-i*.11)/.12); 
        if u>0: f.rib.append(dict(p=[q[a],q[a]+(q[b]-q[a])*u*.5+[0,-.01,-.012],q[a]+(q[b]-q[a])*u],w=.0045,c=(.75,.07,.04),m=3.))
@sh('TITLE','title','-16,-15,5;-10,1,.4;38|4,-19,11;2,2,.6;38',s='title',fo=1.2,fi=.8)
def _(f):
    tr=np.array(f.set.meta['trail']); k=V.io((f.t-.3)/7.5); n=max(2,int(k*len(tr)*8)); xs=np.linspace(-22,-22+1.9*23*k,n); f.rib.append(dict(p=[(x,3*math.sin(x*.22),.16) for x in xs],w=.055,c=(1.9,.85,.28),m=3.)); hx=xs[-1]; f.glow((hx,3*math.sin(hx*.22),.2),1.1,(2.6,1.2,.45)); f.light((hx,3*math.sin(hx*.22),.7),(1,.62,.3),9,.3)
    def g(o):
        a=V.win(f.t,.9,5.6,.7,.6); o.dim(.30*a); 
        if a>0: V.wordmark(o,960,540,150,a); w=o.tw('AFTERTRACE',BB,150,24); k2=V.ez((f.t-1.2)/1.6); o.line(960-w/2,592,960-w/2+w*k2,592,OR,a,6); o.circ(960-w/2+w*k2,592,11,OR,a); o.text(960,660,'EVERY STORY LEAVES A TRAIL.',MO,31,IV,a*V.io((f.t-2.2)/.7),'c',sp=5)
        b=V.win(f.t,6.4,14.6,.8,.9); o.dim(.34*b)
        if b>0: o.text(960,560,'THE HELICOPTER HEIST',BB,186,IV,b,'c',sp=3); k3=V.ez((f.t-6.9)/1.3); o.line(960-420*k3,612,960+420*k3,612,OR,b,5); o.text(960,684,'THE ROBBERY THAT LEFT STOCKHOLM STUNNED',BC,48,IV,b*V.io((f.t-7.5)/.7),'c',sp=5)
    f.draw(g)
# =============================== ACT 2
CH=lambda n,t,s:(lambda f:f.draw(lambda o:(o.dim(.38),V.chapter(o,f.t,f.T,n,t,s))))
sh('CH2','title','10,-14,6;6,4,.5;36|7,-13,5;4,4,.5;36',CH('PART ONE','BEFORE THE ROBBERY','A country, its cash, and a warning'),s='chapter',fi=.6,fo=.6)
cut('b101','citydawn','40,-60,22;4,0,6;34|26,-52,15;0,0,7;34',s='birds city')
@sh('b102','depotdawn','16,-18.4,2.0;4,-11,2.4;46|9.5,-18.4,1.7;0,-11,2.6;46',s='city engine')
def _(f): f.car('truck',(30-f.t*3.1,-13.6,0),-90,head=.3)
@sh('b102@1','burger','-1.4,-5.4,2.4;2.4,1.2,1.1;36|-.2,-5.2,2.2;2.8,1.2,1.1;34',s='room',rec=1)
def _(f): f.who('civ2',talk(f.t,1,hR=(-.18,-.42,1.12)),(2.9,.72,0),180); f.who('civ3',talk(f.t,3,.6),(2.7,2.35,0),0); f.who('civ1',sit(f.t,4),(-3.2,-1.2,0),180,shadow=0)
@sh('b103','depotdawn','2,-21,2.8;8,-9.6,1.8;40|6,-20,2.4;9.6,-9.6,1.7;36',s='engine city',rec=1)
def _(f): f.car('truck',(9.6,-13.6,0),180,head=0); f.path('staff1',((8.3,-11.8,.14),(7.4,-9.8,.14)),1,1.,box=1); f.path('security',((11.4,-12.4,.14),(11.2,-10,.14)),.4,.9,s=.4)
@sh('b103@2','counting','4.4,-6.4,2.6;.6,.4,.8;36|2,-6.2,2.2;0,.4,.9;36',s='count',rec=1)
def _(f): staff_work(f)
@sh('b104','maptable','-3.4,-5.4,2.2;-1.6,-2.2,.1;38|-2.8,-4.6,1.5;-1.85,-2.6,.1;36',s='room map')
def _(f): f.pin('depot','VÄSTBERGA','G4S CASH DEPOT',f.at('b104@2'),110,-90); f.draw(lambda o:V.big(o,f.t,'5','LARGE CASH CENTRES IN SWEDEN',t0=f.at('b104@1'),t1=f.at('b104@2')+1.,x=1480,y=420,z=220))
cut('b105','depotdawn','-38,-21,7;-6,-9,7;38|-31,-20.6,4.6;-4,-9,7;40',s='city birds')
@sh('b106','depotcut','-34,-46,22;0,0,4;32|-22,-46,19;0,0,5;32',s='low',rec='ILLUSTRATIVE CUTAWAY · NOT THE REAL FLOOR PLAN',expo=1.05)
def _(f): opened(f,V.io((f.t-.8)/3.4)); cutstaff(f)
@sh('b107','depotcut','-7,-20,1;1.6,1,-1.6;36|4.5,-16,-.6;1.7,2,-1.7;34',s='low')
def _(f): opened(f); lift(f,0); f.draw(lambda o:V.call(o,f.t,f.P((1.65,6.8,-1.4)),'MAIN VAULT','SECOND FLOOR',160,-120,.9))
@sh('b108','depotcut','18,-28,15;8,0,10;36|20,-22,13;9.6,0,10.8;34',s='low')
def _(f): opened(f); cutstaff(f); f.draw(lambda o:V.call(o,f.t,f.P((10.5,-4,11.6)),'COUNTING ROOM','SIXTH FLOOR',150,-130,1.6,f.T))
@sh('b108@2','depotcut','16,-27,8;4,0,5;36|6,-29,7;3.6,0,5;36',s='low lift')
def _(f): opened(f); cutstaff(f); z=lift(f,(1-math.cos((f.t)*1.05))/2); f.draw(lambda o:V.call(o,f.t,f.P((3.65,3.4,z+.8)),'LIFT','MONEY UP · MONEY DOWN',150,-60,.5,f.T))
@sh('b109','depotcut','-20,-24,8;-7,0,8;36|-14,-19,21;-7,0,13.4;36',s='low shimmer')
def _(f): opened(f); f.light((-7,0,16),(.6,.8,1.),30,1); f.draw(lambda o:(V.call(o,f.t,f.P((-7,-3,5.2)),'ATRIUM','OPEN SHAFT',-150,60,.8,f.at('b109@2')+.4),V.call(o,f.t,f.P((-7,0,17.6)),'GLASS PYRAMID','',150,-70,f.at('b109@2')+.8)))
@sh('b110','alarm','2.7,-2.9,1.9;-.2,1.2,1.25;36|2.1,-2.6,1.75;-.2,1.2,1.25;34',s='room',who=('JOHAN PETERSSON','G4S security director · former army captain'))
def _(f): f.who('security',crossed(f.t,2),(.4,-.55,0),25); f.who('staff3',sittable(f.t,1,h=.5),(-.6,.1,0),180,shadow=0)
@sh('b110@2','counting','-4,-3.6,1.6;-6.3,-.6,1.2;36|-4.4,-2.2,1.45;-6.4,-.6,1.2;34',s='low')
def _(f): f.draw(lambda o:V.big(o,f.t,'15 MIN','DESIGNED TO HOLD FOR',t0=2.,t1=f.T-.2,x=1380,y=560,z=190))
@sh('b111','maptable','1,-7,5;-.2,-.4,0;36|-.6,-7,4.6;-.4,-.4,0;36',s='map data',dim=.30)
def _(f): f.draw(lambda o:V.bars(o,f.t,[('SWEDEN',224,OR),('FINLAND',4,TE)],t0=f.at('b111@1')-.4,x=340,y=430,w=1240,h=130,gap=90,title='LARGE ATTACKS ON CASH TRANSPORT, 1998–2004',src='Source: Atavist Magazine, 2011'))
@sh('b112','airport','-5,-6.8,2.6;.6,1,1.6;40|-2,-6.6,2.2;1,1,1.6;40',s='room')
def _(f): f.path('civ1',((-5,-2.4,0),(4,-2.6,0)),0,1.1); f.path('civ3',((5,-1.7,0),(-3,-2,0)),.6,1.2,s=.5); f.draw(lambda o:V.bullets(o,f.t,['Stockholm airport: a plane robbed on the runway','Gothenburg airport: gates rammed','Burning cars and spikes, to slow the police'],[.3,f.at('b112@1'),f.at('b112@2')],y=700,z=44,t1=f.T-.1,gap=1.45))
@sh('b112@2','junction','-9,-6.4,2;1,0,.6;40|-5.4,-6.2,1.6;1.5,0,.7;40',s='fire',rec=1)
def _(f): f.car('car_red',(2.2,.4,0),62,head=0); f.fire((2.2,.3,1.0),2.6,1); f.fire((2.8,.9,.9),2.,5); f.smoke((2.4,.4,1.8),f.t+4,22,1.4,.7,1.5,(.07,.065,.06),4.5); spikes(f,-3,-.2,5.6,88)
@sh('b113','evwall','-2.7,-1.3,1.7;-.3,2.5,1.6;44|1.9,-1.1,1.8;.6,2.5,1.8;42',s='room tension')
def _(f):
    def g(o):
        for i,(t,x,y) in enumerate((('THE IDEA',960,250),('A DRIVER',470,560),('EXPLOSIVES',800,760),('BOATS',1130,760),('A PILOT?',1450,560))):
            q=[f.at('b113@2'),f.at('b113@3'),f.at('b113@4'),f.at('b113@5') if len(CUES['b113'])>5 else f.at('b113@4')+1.4,f.at('b113@4')+3.2][i]; a=V.io((f.t-q)/.5)
            if a<=0: continue
            if i: o.line(960,290,960+(x-960)*V.ez((f.t-q)/.6),290+(y-62-290)*V.ez((f.t-q)/.6),OR,a,3)
            w=o.tw(t,BC,46)+70; o.rect(x-w/2,y-52,w,76,BK,.88*a,8); o.rect(x-w/2,y-52,w,76,OR if i!=4 else TL,a,8,3); o.text(x,y,t,BC,46,IV,a,'c')
    f.draw(lambda o:(o.dim(.45*V.io((f.t-f.at('b113@2')+.4)/.6)),g(o)))
@sh('b114','norrtalje','-14,-22,3.6;0,3,2.4;36|-8,-20,3;0,3,2.4;34',s='wind low',fo=1.)
def _(f): f.heli((0,5.6,.07),0,0,0,0,light=0)
cut('b201','office','-2.4,-3.6,2;-.8,.6,1;38|-1.9,-2.6,1.8;-.8,.6,.95;36',s='room',loc=('27 AUGUST 2009','A MESSAGE FROM SERBIA'))
@sh('b202','ops','-3.6,-4.4,1.9;-.2,.6,1.;36|-2.2,-3.4,1.6;.2,.6,.95;34',s='tape room',rec=1)
def _(f): f.who('detectivef',writing(f.t,1,h=.5),(-.1,-.15,0),180,shadow=0); f.who('analyst',sittable(f.t,2,h=.5),(-2.5,-.15,0),180,shadow=0)
@sh('b203','ops','.4,-1.6,1.9;.9,3.1,1.8;46|.4,-.6,1.8;.9,3.1,1.8;42',s='room tension')
def _(f): f.draw(lambda o:(o.dim(.45),V.bullets(o,f.t,['WHEN?  Not known','WHERE?  Not known exactly','TARGET:  A large cash depot','METHOD:  A helicopter'],[.3,f.at('b203@1'),f.at('b203@2')+1.6,f.at('b203@3')],x=520,y=400,z=62,title='WHAT THE SERBIAN POLICE PASSED ON',t1=f.T)))
@sh('b204','junction','-9,-6.4,1.7;-1.6,-1.6,1.1;34|-7.4,-6,1.6;-1.6,-1.6,1.1;32',s='city',who=('GORAN BOJOVIC','Ran a construction business · 38'))
def _(f): f.car('audi',(-.6,-1.7,0),96,head=0); f.who('planner',phone(f.t,1),(-2.6,-3.6,.14),-25)
@sh('b205','ops','2,-3.6,1.7;.6,.6,.95;32|1.2,-2.2,1.45;.55,.7,.95;30',s='tape',dof=16)
def _(f): f.who('analyst',sittable(f.t,3,h=.5),(-.1,-.15,0),180,shadow=0); f.draw(lambda o:V.bullets(o,f.t,['Phone tapped','Listening device in his car','Followed'],[.8,2.4,4.4],y=720,z=46,t1=f.T-.1))
@sh('b206','skepp','-13,-12,5;-2,0,1;34|-9,-10,3.4;-1.6,-.4,1;34',s='sea birds',loc=('SKEPPSHOLMEN','2 SEPTEMBER 2009'),rec=1)
def _(f): undercover(f,-6.6,-.8)
@sh('b207','skepp','6,-7.4,2.2;0,.5,.9;32|3.4,-7.2,1.8;0,.5,.9;32',s='sea birds',rec=1)
def _(f):
    y=.62; f.who('associate',sit(f.t,1,hy=10),(-.64,y,0),0,shadow=0); f.who('pilot',sit(f.t,3,hy=-10),(.64,y,0),0,shadow=0)
    if f.t<3.: f.path('planner',((-3.4,-1.6,0),(-.9,-.6,0),(0,-.25,0)),0,1.45)
    else: k=V.io((f.t-3.)/.9); f.who('planner',mix(stand(f.t,2),sit(f.t,2),k),(0,-.25+.87*k,0),0)
@sh('b208','skepp','-7,-4.4,1.5;-.6,.2,1;30|-5.4,-4.8,1.4;-.4,.3,1;30',s='sea',rec='RECONSTRUCTION · NO RECORDING HAS BEEN MADE PUBLIC')
def _(f): bench3(f); undercover(f,-4.8,-1.9,-1.9,.35)
@sh('b209','skepp','2.2,-3.4,1.35;.6,.6,1.08;26|1.5,-2.9,1.3;.64,.62,1.12;24',s='sea birds',rec=1,dof=15)
def _(f): bench3(f,.6)
@sh('b209@2','skepp','-4,-7.6,1.9;.2,-.4,1.;30|-3,-7.4,1.7;.2,-.4,1.;29',s='sea birds',rec=1)
def _(f):
    sk=V.io((f.t-1)/.6)*V.io((3.0-f.t)/.6); h=dict(hR=(-.10,-.46,1.08)); f.who('associate',stand(f.t,1),(-1.1,-.2,0),40); f.who('planner',mix(stand(f.t,2),stand(f.t,2,**h),sk),(-.42,-.5,0),78); f.who('pilot',mix(stand(f.t,3),stand(f.t,3,**h),sk),(.52,-.44,0),-82); undercover(f,3.4,5.4,-1.7,.5)
@sh('b210','depot','30,-20.8,3;22,-14,.8;40|19,-21.2,2.4;15,-14.4,.8;40',s='engine city',expo=1.15)
def _(f): x=26-f.t*2.7; f.car('peugeot',(x,-14,0),-90); f.car('car_dark',(x+9.4,-14.2,0),-90)
@sh('b210@1','facade','-11,-13,2;-2,-4,1.4;38|-8,-12.4,1.7;-1,-4,1.4;36',s='city')
def _(f): f.car('peugeot',(1.4,-6.2,0),-78,head=0); f.path('pilot',((-.2,-5.4,0),(-.2,-3.2,0)),0,1.,s=.2); f.car('car_dark',(-13+f.t*.6,-9.6,0),92)
@sh('b211','title','0,-13,5.5;0,4,4.6;42|2,-12,5.2;0,4,4.6;40',s='data',dim=.3)
def _(f): net(f,f.t,0,1); f.glow((0,2.4,4.6),.7,(2.2,1,.35)); f.draw(lambda o:V.big(o,f.t,'500','CONTACTS IN ONE PHONE',t0=f.at('b211@1')+1,t1=f.T-.1,y=600,z=200,count=(0,500)))
@sh('b212','ops','-3.6,-.9,1.5;-2.4,.7,.8;34|-3.2,-.8,1.4;-2.4,.7,.8;32',s='room paper',dof=16,rec=1)
def _(f): f.who('detective',writing(f.t,1,h=.5),(-2.5,-.15,0),180,shadow=0)
@sh('b213','facade','4.2,-11.4,1.7;1,-5.4,.75;26|3.0,-10.4,1.2;1.0,-6,.62;24',s='tick low',dof=17,fo=.5)
def _(f): f.car('peugeot',(1.0,-4.4,0),0,head=0); f.draw(lambda o:V.call(o,f.t,f.P((1.0,-6.52,.41)),'REMEMBER THIS CAR','REGISTRATION WITHHELD',170,-150,.5,f.T))
@sh('b301','ops','-3.3,-2.6,1.5;-2.5,.4,1.;34|-3.0,-1.9,1.4;-2.45,.4,1.05;31',s='tape',rec=1,loc=('9 SEPTEMBER 2009','INTERCEPTED CALL'),dof=14)
def _(f): f.who('analyst',sittable(f.t,1,h=.5,hy=wave(f.t,1)*4,hR=(-.10,-.02,1.14),er=1.1,wr=-20),(-2.5,-.15,0),180,shadow=0)
@sh('b302','norrtalje','-5,-9,1.6;0,4.6,1.5;34|-3,-7,1.5;0,4.8,1.5;32',s='low hit')
def _(f): f.heli((0,5.6,.07),0,0,0,0,light=0)
@sh('b303','office','1.2,-3.6,1.7;-1,1.3,1.1;34|.4,-2.8,1.5;-1,1.35,1.12;30',s='room',who=('LEIF GÖRTS','Prosecutor'))
def _(f): f.who('prosecutor',sittable(f.t,1,h=.5,tz=.79),(-1,1.4,0),0,shadow=0)
@sh('b303@2','office','-3.0,-2.8,1.8;-.8,1.2,1.1;36|-2.7,-2.2,1.6;-.8,1.2,1.1;34',s='room tension')
def _(f): f.who('prosecutor',sittable(f.t,1,h=.5,tz=.79,hp=14),(-1,1.4,0),0,shadow=0); f.draw(lambda o:V.bullets(o,f.t,['Move early:  lose the case','Wait:  risk a robbery'],[f.at('b303@3')-.2,f.at('b303@4')-.2],x=1080,y=420,z=56,t1=f.T-.1))
@sh('b304','maptable','-4.4,-4.6,2.2;-2.2,-1.,0;40|-4.4,-3.2,2.;-2.2,-.6,0;40',s='map')
def _(f): f.pin('depot','VÄSTBERGA','NOT WARNED',f.at('b304@2')+3.,120,60,TL,30,99,(.4,1.1,1.2)); f.pin((-2.4,-1.6,.05),'PANAXIA DEPOT','SUSPECTED TARGET · LOCATION APPROXIMATE',f.at('b304@2')+.4,110,-80)
@sh('b305','station','-14,-13,3.;0,-6,1.8;40|-10,-13.4,2.4;1,-6,1.8;38',s='wind tension',rec=1)
def _(f):
    f.car('policevan',(-3,-7.6,0),92,head=0); f.car('policevan',(5,-7.6,0),92,head=0)
    for i in range(6): f.who('swat',stand(f.t,i,hl=(.16,-.30,1.12),hR=(-.12,-.22,1.05),hy=14*wave(f.t*.4,i)),(-6.4+i*1.0,-9.6+.3*(i%2),0),8*(i-2.5),prop=('rifle','r',(.12,-.08,.04),0,8))
cut('b306','station','-14,-14,2;-2,-9,1.6;38|-13.6,-14,2;-2,-9,1.6;38',s='wind')
@sh('b307','myttinge','-26,-30,15;4,0,1.6;32|-18,-32,12;5,0,1.8;32',s='forest rotorfar',loc=('MYTTINGE','POLICE HELICOPTER BASE · VÄRMDÖ'))
def _(f): d=V.io((f.t-1)/9); f.heli((8+16*(1-d),-4.6-5*(1-d),.07+11*(1-d)),60*(1-d)-20,6*(1-d),0,1,n='heli_police',shadow=.07)
@sh('b308','ops','0,-2,2.0;.9,3.1,1.8;50|0,-1.4,1.95;.9,3.1,1.8;48',s='room tension',dim=.55)
def _(f):
    def g(o):
        for x,t,q in((960,'NATIONAL CRIME POLICE',.1),(480,'G4S',.9),(1440,'STOCKHOLM POLICE',f.at('b308@1')+1.)):
            y=330 if x==960 else 740; a=V.io((f.t-q)/.4); w=o.tw(t,BC,48)+80
            if x!=960: k=V.ez((f.t-q)/.7)*.62; o.poly([(960,370),(960+(x-960)*k,370+(690-370)*k)],GR,a,4,dash=(14,12)); X,Y=960+(x-960)*.62,370+320*.62; b=V.io((f.t-q-.7)/.25); o.line(X-22,Y-22,X+22,Y+22,RD,b,8);o.line(X+22,Y-22,X-22,Y+22,RD,b,8); o.text(x,y+72,'NOT TOLD',MO,28,RD if 0 else OR,b,'c')
            o.rect(x-w/2,y-56,w,84,BK,.92*a,8); o.rect(x-w/2,y-56,w,84,OR if x==960 else GR,a,8,3); o.text(x,y,t,BC,48,IV,a,'c')
    f.draw(g)
@sh('b309','city','-50,-60,20;-6,-10,14;30|-46,-60,18;-10,-12,14;30',s='rotorin',fo=1.2)
def _(f): flyover(f,(10,-30,17),(-16,-26,15.5))
# =============================== ACT 3
sh('CH3','title','-10,-14,6;-4,3,.5;36|-7,-14,5;-3,3,.5;36',CH('PART TWO','THE ROBBERY','23 September 2009'),s='chapter',fi=.6,fo=.6)
@sh('c101','city','-86,-60,30;0,4,5;32|-74,-70,26;0,4,5;32',s='wind city')
def _(f): f.draw(lambda o:V.clock(o,f.t,23.,23.8,f.T,lab='22 SEPTEMBER'))
@sh('c102','maptable','-.3,-9.6,8.4;-.3,-.3,0;38|.1,-8.8,7.6;-.3,-.3,0;38',s='map')
def _(f):
    for i,(k,n,dx,dy) in enumerate((('norr','NORRTÄLJE',-90,-60),('myt','MYTTINGE',90,-70),('depot','VÄSTBERGA',90,60),('gravel','NORSBORG',-80,60),('kanaan','KANAAN',-90,-60),('arninge','ARNINGE',90,-70))): f.pin(k,n,'',.8+i*1.1,dx,dy,z=32)
@sh('c103','alarm','-2.4,-1.4,1.9;-.6,2.3,2.1;34|-2.0,-1.0,1.8;-.6,2.3,2.0;32',s='tick low')
def _(f): f.draw(lambda o:V.clock(o,f.t,2.4,2.5,f.T,lab='23 SEPTEMBER',sec=True))
@sh('c104','myttinge','-12,-20,7;7,-1,1.6;34|-6,-20,5;8,-1,1.6;34',s='forest rotor',rec=1)
def _(f): d=V.io((f.t-.3)/4.2); f.heli((8,-4.6-4*(1-d),.07+9*(1-d)),-25,4*(1-d),0,1,n='heli_police',shadow=.07); f.draw(lambda o:(V.clock(o,f.t,2.5,2.55,f.T,lab='MYTTINGE'),V.nightbar(o,f.t,2.5,f.T)))
@sh('c104@2','myttinge','2,-13,2.4;7,2,1.4;38|0,-12,2.2;6,3,1.5;38',s='forest',rec=1)
def _(f): y=-4.6+5.4*V.io((f.t-.4)/6); f.heli((8,y,.07),0,0,0,0,n='heli_police',light=0,shadow=.07); f.who('pilotpol',dict(walk(f.t,.7),hl=(.2,-.42,1.05),hR=(-.2,-.42,1.05)),(6.4,y-2.4,.03),180); f.path('officer',((4,-4,.03),(2,2.4,.03)),1,1.); f.draw(lambda o:(V.clock(o,f.t,2.6,3.33,f.T,lab='MYTTINGE'),V.nightbar(o,f.t,3.0,f.T)))
@sh('c105','myttinge','-28,-21,1.7;-22.5,-14.4,1.2;36|-27,-21,1.6;-22.5,-14.4,1.3;32',s='forest phone',rec=1,dof=15)
def _(f): f.who('runner',phone(f.t,2),(-23.2,-14.6,.03),-25); f.hold(solve(phone(f.t,2),(-23.2,-14.6,.03),-25),-25,'phone','r',(.02,0,.03),pp=np.array([-23,-14.6,1.])); f.light((-23.45,-14.95,1.62),(.5,.8,1.),.35,.05)
@sh('c106','norrtalje','-24,-32,13;0,1,2;32|-17,-31,9;0,1.4,2.2;32',s='forest',loc=('NORRTÄLJE','AIRFIELD · NORTH OF STOCKHOLM'))
def _(f): f.heli((0,5.6,.07),0,0,0,0,light=0); f.x['dim']=.8
@sh('c106@2','norrtalje','-6,-3.6,1.3;0,5,1.4;36|4.4,-3.6,1.5;0,5,1.5;36',s='low hum',dof=9)
def _(f): f.heli((0,5.6,.07),0,0,0,0,light=0); f.draw(lambda o:V.call(o,f.t,f.P((0,4.2,2.1)),'BELL 206 JETRANGER','LIGHT TURBINE HELICOPTER',170,-150,1.2,f.T))
@sh('c107','norrtalje','9.8,2.2,1.6;7,6.6,1.2;38|9.2,2.8,1.5;7,6.8,1.2;36',s='blade forest',rec=1,dof=13,expo=1.5)
def _(f):
    p=stand(f.t,1,hR=(-.18,-.50,1.62-.9*V.io((f.t-.6)/2.4)),lean=8); f.who('runner',p,(7.9,6.5,0),-80); z=1.72-.9*V.io((f.t-.6)/2.4); f.rib.append(dict(p=[(7.16,6.5,1.72),(7.18,6.5,z)],w=.022,c=(2.2,1.7,1.0),m=3.)); f.light((7.6,6.4,1.3),(1,.9,.7),1.6,.2)
@sh('c108','norrtalje','-11,-13,3;0,0,1.7;38|-9,-17,2.6;0,-4,1.7;38',s='hum forest',rec=1)
def _(f):
    k=V.io((f.t-1.6)/5); f.x['dim']=.35+.65*V.io((f.t-.5)/.15); f.x['emi']=.2+.8*V.io((f.t-.5)/.15); y=5.6-13*k; f.heli((0,y,.07),0,0,0,0,light=0,shadow=.05)
    for i,(n,x) in enumerate((('robber1',-1.6),('robber2',1.6))): f.who(n,dict(walk(f.t,.8 if .02<k<.98 else .01,i*.5),hl=(.2,-.40,1.0),hR=(-.2,-.40,1.0)),(x,y+1.6,.03),0)
    f.draw(lambda o:V.clock(o,f.t,4.55,4.68,f.T,lab='NORRTÄLJE'))
@sh('c108@1','norrtalje','-16,-25,2;0,-9,3.6;38|-18,-27,2.2;0,-9,8;40',s='rotor',rec=1)
def _(f): z=V.io((f.t-1.)/6)*13; f.heli((0,-9-1.6*max(0,z-5),.07+z),0,5*V.io(z/4),2*n1(f.t),min(1,.5+f.t),search=.6,shadow=.05); f.draw(lambda o:(V.clock(o,f.t,4.70,4.72,f.T,lab='NORRTÄLJE'),V.nightbar(o,f.t,4.717,f.T),V.call(o,f.t,f.P((0,-9-1.6*max(0,z-5),1.6+z)),'RADAR CONTACT','04:43',150,-60,f.at('c108@1')+1.,f.T)))
@sh('c109','depot','14,-21.4,1.3;22,-13.4,.5;38|16,-21.6,1.1;23,-13.4,.5;36',s='chain city',rec=1,dof=12)
def _(f): k=V.io((f.t-.2)/5.5); spikes(f,23.4,-14.6,7,3,k); x=20+6.6*k; f.who('runner',crouch(f.t,1) if k<.99 else stand(f.t),(x+.4,-13.9,0),-60); f.car('car_dark',(30.5,-17.6,0),80,head=0); f.who('civ1',stand(f.t,4,hy=20*wave(f.t*.5,2)),(28.6,-16.,0),-60)
@sh('c109@2','depot','-6,-56,58;0,-6,0;34|2,-56,56;0,-6,0;34',s='city data')
def _(f):
    for i,(x,y,r,L_) in enumerate(((23.4,-14.6,90,7),(-26,-15,90,7),(24,14,0,7),(-26,12,0,7),(2,-15.5,90,7))):
        if f.t>.3+i*.45: spikes(f,x,y,L_,r); f.glow((x,y,.5),2.2,(1.4,.42,.12)); f.draw(lambda o,x=x,y=y,i=i:V.call(o,f.t,f.P((x,y,.3)),'SPIKES' if i==0 else '','' ,70,-60,.3+i*.45,f.T,z=30))
@sh('c110','myttinge','-12,-9.6,2.6;-3.4,3.4,1;38|-10.6,-8,2.3;-3.8,4,.9;36',s='foot forest',rec=1)
def _(f):
    if f.t<f.at('c110@2')+1.6: p,y,M=f.path('runner',((-11,-11,.03),(-6.5,-2,.03),(-4.7,2.2,.03)),.1,2.0,run=1,box=1); 
    else: p=(-4.7,2.2,.03); M=f.who('runner',crouch(f.t,1),p,180)
    if f.t<f.at('c110@3'):
        for s in(-.34,.34): q=(M[1]@[s,-.36,1.0,1])[:3]; f.thing('toolbox',q-[0,0,.12],y if f.t<f.at('c110@2')+1.6 else 180,emi=.2)
    else: f.box((-4.2,3.1,.03),10); f.box((-5.1,3.0,.03),-8)
@sh('c110@3','myttinge','-7.6,1.2,1.7;-3.7,5.6,1.25;34|-7.2,1.6,1.6;-3.8,5.6,1.25;32',s='hack forest',rec=1,dof=13)
def _(f):
    if f.t<2.3: k=abs(math.sin(f.t*5)); f.who('runner',stand(f.t,1,hR=(-.12,-.50,1.45-.25*k),lean=8),(-4.6,6.1,0),90,prop=('hammer','r',(0,0,-.05),0,60)); 
    else: f.path('runner',((-4.6,6.,0),(-5.6,2.,0),(-10,-7,0)),2.3,3.,run=1)
    f.box((-4.4,4.5,.0),10)
@sh('c111','myttinge','-28.4,-18.6,1.2;-24.6,-14.8,.5;36|-27.6,-18,1.;-24.6,-14.8,.45;33',s='fire forest',rec=1,dof=14)
def _(f): f.who('runner',crouch(f.t,1),(-24.,-14.2,.03),-30); f.fire((-24.6,-15.0,.05),.75,2); f.smoke((-24.6,-15,.4),f.t+3,10,.7,.2,.5,(.06,.055,.05),3.5)
@sh('c112','myttinge','-25.4,-16.8,.5;-24.6,-14.9,.12;32|-25.2,-16.4,.42;-24.6,-14.9,.12;30',s='fire forest',dof=17)
def _(f): f.fire((-24.6,-15.0,.05),.5*(1-.7*f.u),2); f.path('runner',((-23.6,-13.6,.03),(-16,-11.6,.03)),0,3.2,run=1)
@sh('c113','maptable','2.4,-1.6,2.4;.8,.6,.2;40|-1.4,-6.2,2.;-1.7,-2.2,.2;38',s='rotor map')
def _(f):
    q=np.array([.4,.2,.05]); u=f.t/f.T*1.9
    if u<1: f.mheli('norr',q,u,.35)
    else: f.route('norr',q,1,.35); f.mheli(q,'depot',(u-1)/.9,.3)
    f.pin(q,'MEETING POINT','LOCATION NEVER MADE PUBLIC',f.at('c113')+3.2 if 0 else 4.6,100,-90); f.pin('norr','NORRTÄLJE','',.2,-80,-60,z=30); f.pin('depot','VÄSTBERGA','',6.6,90,60,z=30)
@sh('c201','counting','-8,-9.6,5;1.2,0,.9;36|-5,-9.6,4;1.4,0,.9;35',s='count',rec=1,loc=('G4S DEPOT, SIXTH FLOOR','SHORTLY AFTER 05:00'))
def _(f): staff_work(f,(0,)); f.path('security',((-5.4,-1.6,0),(-3.4,-1.2,0)),0,1.,s=.4)
@sh('c201@1','counting','-.6,-1.6,1.7;-3.2,-1.0,1.35;34|-1.0,-1.8,1.65;-3.2,-1.0,1.4;30',s='count',who=('OSKAR LINDGREN','Night-shift team leader'))
def _(f): f.who('security',talk(f.t,1,.5),(-3.3,-1.0,0),75); staff_work(f,(0,1,2,3,4,5))
@sh('c202','counting','6,-1.0,1.9;1.6,3.2,1.2;40|3.6,-.8,1.7;.6,3.3,1.2;40',s='count',rec=1)
def _(f): staff_work(f); f.path('staff3',((-4.2,2.4,0),(-1.6,2.1,0)),0,.9,box=1)
@sh('c203','depotcut','-16,-16,16.6;-7,0,15;36|-13,-13,16;-7,0,15;33',s='rattle rumble',rec=1)
def _(f): opened(f); f.x['shake']=.8+.6*n1(f.t*3); f.light((-11,-6,24),(.8,.9,1.),130*f.u+10,2); f.light((-7,0,8),WARM,6,1)
@sh('c204','counting','-5.4,-4.6,2;-.8,.2,1.1;38|-4.2,-4.2,1.8;-.6,.2,1.1;36',s='rumble countoff',rec=1)
def _(f):
    k=V.io((f.t-4)/1.2); f.x['shake']=.35
    for i,(n,x,y) in enumerate(STAFF): f.who(n,mix(typing(f.t,i,h=.5,tz=.84),sit(f.t,i,h=.5,hp=-16,hy=40*(-1)**i),V.io((f.t-3.4-i*.25)/.7)),(x,y,0),180,shadow=0)
    f.who('security',mix(talk(f.t,1),stand(f.t,1,hp=-18),k),(-3.0,-1.2,0),110)
@sh('c205','alarm','1.9,-2.2,1.7;-.2,2,1.6;38|1.2,-1.4,1.6;-.6,2.2,1.6;34',s='rumble alarmsoft',rec=1)
def _(f): f.who('security',sittable(f.t,1,h=.5,hp=-6),(-.6,.12,0),180,shadow=0); f.who('staff1',phone(f.t,2),(1.7,-.2,0),160); f.draw(lambda o:(V.clock(o,f.t,5+15/60,5+16.4/60,f.T,lab='ALARM CENTRE',sec=True),V.nightbar(o,f.t,5.267,f.T)))
@sh('c205@1','depot','-9,-9.6,14.2;-3.2,-5.6,16;44|-10,-9,14.1;-3.4,-5.8,15;42',s='rotorland',rec=1)
def _(f): d=V.io(f.t/3.); f.heli((RHP[0],RHP[1],RHP[2]+6*(1-d)),84,3*(1-d),3*n1(f.t),1,search=1.2*(1-d),shadow=13.62); f.x['shake']=.6*(1-.5*d); f.smoke((-3.4,-5.9,13.8),f.t+2,14,.3,2.6,1.6,(.05,.055,.06),2.4)
@sh('c206','depot','-3.6,-12,33;-3.6,-4,13.6;36|-2.6,-10.5,30;-3.4,-4.4,13.6;36',s='rotor')
def _(f):
    roofheli(f); r=5.05; C_=[(RHP[0]+r*math.cos(a),RHP[1]+.15*0+r*math.sin(a),16.5) for a in np.linspace(0,2*math.pi,49)]; f.rib.append(dict(p=C_,w=.05,c=(1.8,.8,.28),m=3.))
    f.draw(lambda o:(V.call(o,f.t,f.P((-7,0,17.5)),'GLASS PYRAMID','',-150,-60,.6,f.T),V.call(o,f.t,f.P((2.1,-5.6,16.4)),'CONCRETE WALL','',130,-60,f.at('c206@1')-.2,f.T),V.call(o,f.t,f.P((-8,-8.7,13.7)),'ROOF EDGE','',-130,70,1.8,f.T)))
@sh('c207','depot','-12.6,-8.2,14.9;-8.6,-3.4,14.7;40|-12.2,-7,14.8;-8.8,-3,14.8;36',s='rotor glasshit',rec=1,dof=12)
def _(f):
    roofheli(f); t=f.t-f.at('c207@1'); ph=(max(0,t)*.95)%1; k=math.sin(math.pi*min(1,ph*2.2)) if t>0 else 0; f.who('robber1',stand(f.t,1,hR=(-.05,-.40-.18*k,1.75-.75*k),hl=(.05,-.40-.12*k,1.65-.75*k),lean=4+16*k,twist=12*k),(-10.4,-4.5,13.62),160,prop=('hammer','r',(0,0,-.04),0,20+80*k)); f.who('robber2',stand(f.t,3,hR=(-.24,-.18,1.1)),(-12.3,-3.2,13.62),120,prop=('ladder','r',(.0,.0,-1.05),0,0))
    if t>4.6:
        r=np.random.default_rng(3); q=t-4.6
        for i in range(46): v=r.normal(0,1,3); s=np.array([-9.7,-2.7,14.6])+v*[.5,.5,.4]+[0,0,-4.9*q*q*.6]; f.spr.append((s,.05,(.8,1.1,1.3))) if s[2]>12 else 0
@sh('c208','depotcut','-17,-17,10.5;-8.4,-2.6,10;38|-15,-16,9.4;-8.6,-2.8,9;36',s='rotormuf ladder',rec=1)
def _(f):
    opened(f); k=V.io((f.t-.2)/2.8); ladders(f,7.4*(1-k)); f.light((-9,-2,13),(.7,.85,1.),14,1)
    if f.t>3.3: f.who('robber1',climb(f.t,.8),onladder(11.2-.55*(f.t-3.3)),180,shadow=0)
    f.draw(lambda o:V.call(o,f.t,f.P((-9.3,-3.6,6.85)),'BALCONY','REACHED EXACTLY',-150,70,f.at('c208@1'),f.T))
@sh('c209','depotcut','-3,-14,8.6;-9.4,-2.9,8.4;34|-4.6,-12,8.4;-9.4,-2.9,8.6;32',s='tick low')
def _(f):
    opened(f); ladders(f); a,b=np.array((-8.6,-3.4,6.85)),np.array((-8.6,-3.4,13.5)); k=V.io((f.t-.6)/1.6); f.rib.append(dict(p=[a,a+(b-a)*k],w=.022,c=(1.9,.85,.3),m=3.))
    f.draw(lambda o:V.call(o,f.t,f.P(a+(b-a)*k*.6),'THE HEIGHT','WHO KNEW IT?',160,-60,1.8,f.T))
@sh('c210','depotcut','1,-13,8.7;-4,-1,8.2;38|-.4,-11.4,8.6;-6,-1,8.4;36',s='rotormuf',rec=1)
def _(f): opened(f); ladders(f); f.who('robber1',climb(f.t,.8),onladder(max(6.82,9.8-.42*f.t)),180,shadow=0); f.path('security',((3.2,-4.2,6.8),(-2.4,-3.9,6.8)),0,1.4)
@sh('c211','depotcut','6,-18,10;-1,-2,8;38|9,-17,11;2,-2,8.4;38',s='foot rotormuf alarm',rec=1)
def _(f): opened(f); f.path('security',((-2.6,-3.9,6.8),(4,-4.4,6.8),(4.2,-6.6,6.8)),.5,3.4,run=1); q=.5+.5*math.sin(f.t*9); f.light((0,-3,9.6),RED,16*q*V.io((f.t-5.6)/.3),.5) if f.t>5.4 else None; f.who('robber1',climb(f.t,.8),onladder(6.9),180,shadow=0); ladders(f)
@sh('c212','counting','-2,-5.4,2.4;4.2,.6,.9;40|.6,-5,2;4.8,.8,1.;38',s='alarm foot',rec=1)
def _(f):
    q=.5+.5*math.sin(f.t*8); f.light((-6.1,-.6,2.7),RED,14*q,.4); f.x['tint']=(1.0,.80,.78)
    for i,(n,a,b) in enumerate((('staff1',(-1.6,-3.2),(5.5,-2.5)),('staff2',(1.5,-3.1),(5.2,-3.1)),('staff4',(-2,-.4),(3.4,2.3)),('staff3',(.4,2.2),(2.,2.35)))): f.path(n,(a,b),i*.3,2.2,run=1,s=i*.3,box=1 if i<2 else 0)
@sh('c212@3','counting','1.6,-2.6,1.7;5.2,1.6,.8;36|2.2,-1.8,1.5;5.3,1.7,.75;34',s='alarm heart',rec=1,dof=13)
def _(f):
    q=.5+.5*math.sin(f.t*8); f.light((-6.1,-.6,2.7),RED,20*q,.4); f.x['tint']=(.9,.70,.68)
    for i,(n,x,y,a) in enumerate((('staff1',4.5,2.0,-30),('staff2',5.2,2.25,-20),('staff4',5.9,1.6,-60),('staff3',5.0,1.55,-40),('staff1',5.7,2.4,-30),('security',4.2,1.3,-50))): f.who(n,crouch(f.t,i) if i%3 else dict(crouch(f.t,i),hl=(.12,-.22,1.0),hR=(-.12,-.2,1.02),hp=20),(x,y,0),a)
@sh('c213','counting','-1.4,-4,1.6;-6.4,-2.8,1.5;36|-1.8,-3.9,1.6;-6.4,-2.8,1.5;34',s='alarm boom@4.1',rec=1)
def _(f): 
    q=.5+.5*math.sin(f.t*8); f.light((-6.1,-.6,2.7),RED,14*q,.4); b=f.blast((-6.1,-2.9,1.6),f.at('c213@1')+1.6,.9); f.x['shake']=6*b; f.x['tint']=(.95,.76,.74)
@sh('c214','counting','-1.6,-2.6,1.45;-6.3,-.6,1.2;36|-1.9,-2.4,1.4;-6.3,-.6,1.2;34',s='boom@.9 boom@3.4 alarm',rec=1)
def _(f):
    q=.5+.5*math.sin(f.t*8); f.light((-6.1,-.6,2.7),RED,12*q,.4); a=f.blast((-6.05,-.6,1.1),.9,.6); b=f.blast((-6.0,-.6,1.2),3.4,1.15); f.x['shake']=6*(a+b); f.x['tint']=(.95,.76,.74); f.grp('door',1,(.05*(f.t>.9)+.10*(f.t>3.4),0,0),('z',-3*(f.t>.9)-6*(f.t>3.4)),(-6.3,.05,0))
@sh('c215','depotcut','20,-22,13;11,0,10.8;36|17,-24,8;11,-2,8;38',s='foot alarm rotormuf',rec=1)
def _(f):
    opened(f)
    for i in range(8): f.path(('staff1','staff2','staff3','staff4')[i%4] if i else 'security',((8+i*.7,3.4,10.2),(6.4,-3.4-.1*i,10.2),(6.2,-7.4,10.2),(4.4,-7.4,8.4),(3.2,-7.2,6.8)),f.at('c215@2')-.6+i*.55,2.3,s=i*.27,run=1)
@sh('c216','counting','1.6,-3.4,1.8;-6.0,-.5,1.1;40|1.0,-3.0,1.6;-6.0,-.5,1.1;37',s='rumble boom@5.6',rec=1,fo=.4)
def _(f): b=f.blast((-6.0,-.6,1.1),5.6,1.4); f.x['shake']=8*b; k=V.io((f.t-5.65)/.45); f.grp('door',1,(.0,0,0),('y',88*k),(-6.3,0,.05)); f.draw(lambda o:(V.clock(o,f.t,5+37.4/60,5+38.1/60,f.T,lab='COUNTING ROOM',sec=True),V.nightbar(o,f.t,5.635,f.T)))
@sh('c301','depot','-34,-20,2.2;-12,-15,1.6;38|-30,-20,2;-10,-15,1.8;36',s='rotorfar city',rec=1)
def _(f): x=-34+16*V.io(f.t/3.2); f.car('police',(x,-14.2,0),90,blue=1); f.draw(lambda o:V.clock(o,f.t,5.40,5.42,f.T,lab='THE STREET'))
@sh('c302','depot','-18.6,-20.8,1.4;-7,-11,6.;54|-17.4,-20.8,1.4;-6.6,-11,7;52',s='rotormuf boomfar@3.2 city',rec=1)
def _(f): spikes(f,-11,-15,7,88); f.car('police',(-16.4,-14.,0),84,blue=1); f.who('officer',stand(f.t,1,hp=-24),(-11.2,-17.6,0),160); f.who('officer',crouch(f.t,2),(-12.2,-16.2,0),130); f.light((-6,-6,16),(1,.7,.4),240*math.exp(-abs(f.t-3.2)*9),2)
@sh('c303','station','-15,-17,6;-3,-4,1.6;36|-12,-16,4.4;-4,-4,1.6;35',s='wind engine',rec=1,loc=('COMMAND POST','PETROL STATION · ABOUT 600 M AWAY'))
def _(f): cmdpost(f)
def cmdpost(f,pet=0):
    f.car('police',(1,-8.4,0),94,blue=1); f.car('police',(7.6,-7.8,0),70,blue=1); f.car('policevan',(-11.6,-8.6,0),100,head=0)
    f.who('officer',stand(f.t,1,hl=(.15,-.42,.98),lean=9,hp=16),(-9.2,-2.35,0),0); f.who('officer',talk(f.t,2),(-10.5,-3.0,0),70); f.who('swat',stand(f.t,4),(-6.4,-5.2,0),-60); f.who('swat',crossed(f.t,5),(-5.4,-4.6,0),-80)
    if not pet: f.who('officer',phone(f.t,6),(-7.8,-3.9,0),-70)
cut('c304','city','60,-70,40;0,0,22;34|50,-74,36;0,0,24;34',s='wind')
@sh('c305','myttinge','-20,-30,5;-6,-12,1.;34|-17,-28,4;-8,-9,1.;34',s='engine forest',rec=1)
def _(f): k=V.io(f.t/4.4); f.car('car_red',(-29+15.5*k,-12.4+3.0*max(0,k-.55),0),96+20*max(0,k-.55)); f.draw(lambda o:V.clock(o,f.t,5.45,5.47,f.T,lab='MYTTINGE'))
@sh('c305@2','myttinge','-9.4,-2.4,1.9;-4.6,3.6,1.1;38|-8.6,-1.6,1.7;-4.6,3.8,1.05;35',s='foot forest beep',rec=1)
def _(f): f.box((-4.0,4.7,.0),10); f.path('pilotpol',((-3.2,-3.4,.03),(-5.4,.6,.03),(-5.6,2.1,.03)),0,3.1,run=1,after=lambda t:stand(t,1,lean=-3,hl=(.32,-.22,1.0),hR=(-.32,-.22,1.0)))
@sh('c306','myttinge','-6.4,2.4,.55;-4.0,4.7,.32;34|-6.0,2.8,.5;-4.0,4.7,.30;30',s='beep low',dof=16)
def _(f): f.box((-4.0,4.7,.0),18)
@sh('c306@1','myttinge','-16,-8,4;-3,3,1.2;36|-13,-9,3.4;-2,3,1.2;36',s='beep forest',rec=1)
def _(f): f.box((-4.0,4.7,.0),18,sc=1.2); f.box((14.6,2.9,.03),-10,sc=1.2); f.who('pilotpol',stand(f.t,1,lean=-3,hl=(.32,-.22,1.0),hR=(-.32,-.22,1.0),hy=50*V.io((f.t-3)/.8)),(-5.7,2.0,.03),160); f.draw(lambda o:V.call(o,f.t,f.P((-10.6,2.2,2.2)),'AVIATION FUEL','THOUSANDS OF LITRES',-130,-90,f.at('c306@2')-f.at('c306@1')+.9 if 0 else 3.6,f.T))
@sh('c307','myttinge','-26,-20,2.4;-14,-10,1.;36|-28,-20,2.6;-20,-12,1.;36',s='engine forest',rec=1)
def _(f): k=V.io((f.t-.2)/4.2); f.car('car_red',(-12-15*k,-12.2,0),-90)
@sh('c308','lab','1.9,-1.6,1.55;1.36,.1,1.0;30|1.0,-1.5,1.5;1.36,.1,1.0;28',s='room tick',dof=17)
def _(f):
    z=.905; k=V.io((f.t-f.at('c308@2'))/1.6); 
    f.draw(lambda o:(V.call(o,f.t,f.P((1.38,.12,1.115)),'RED LIGHT','',150,-90,f.at('c308@2'),f.T,z=32),V.call(o,f.t,f.P((1.24,.02,.99)),'9 V BATTERY','',-150,50,f.at('c308@2')+1.6,f.T,z=32),V.call(o,f.t,f.P((1.52,.1,1.0)),'NOTHING ELSE','',150,80,f.at('c308@3'),f.T,z=32)))
@sh('c309','lab','.4,-1.9,1.7;1.3,.1,.98;32|.2,-1.7,1.6;1.3,.1,.98;30',s='room',dof=16)
def _(f): f.draw(lambda o:V.bullets(o,f.t,['WIDELY REPORTED:  the word “bomb” on the side','DETAILED INVESTIGATION:  not true'],[.3,f.at('c309@2')],y=790,z=46,t1=f.T-.1))
@sh('c310','myttinge','8,-26,14;5,3,1;34|5,-28,17;5,3,1;34',s='beep low hit',fo=.6)
def _(f): f.box((-4.0,4.7,.0),18,sc=1.6); f.box((14.6,2.9,.03),-10,sc=1.6)
@sh('c401','depot','-37,-20.8,4;-6,-7,11;38|-33,-20.6,3.6;-6,-7,11.6;36',s='rotormuf city',rec=1)
def _(f): roofheli(f); f.car('police',(-22,-14.4,0),90,blue=1); f.path('security',((-30,-19.8,.1),(-25,-19.8,.1)),0,1.3)
@sh('c402','station','-6.6,-6.8,1.8;-9.2,-3.0,1.05;34|-7.4,-6.6,1.65;-9.2,-3.0,1.05;30',s='wind type',who=('JOHAN PETERSSON','G4S security director'),dof=12)
def _(f):
    cmdpost(f,1); f.who('security',stand(f.t,1,hl=(.12,-.42,.84+.01*math.sin(f.t*9)),hR=(-.12,-.42,.84+.01*math.sin(f.t*8+1)),lean=14,hp=14),(-9.0,-4.1,0),180); laptop(f,(-9.0,-3.45,.775),180)
def laptop(f,p,yaw):
    m=T4(R('z',yaw),p); q=lambda x,y,z:(m@[x,y,z,1])[:3]
    f.rib.append(dict(p=[q(-.17,.0,.005),q(.17,.0,.005)],w=.11,c=(.03,.035,.04),m=3.)); f.rib.append(dict(p=[q(-.17,-.12,.12),q(.17,-.12,.12)],w=.11,c=(.45,.85,1.0),m=3.)); f.light(q(0,.12,.25),(.55,.8,1.),.5,.05)
@sh('c403','alarm','-.8,-.6,1.7;-.1,2.4,1.9;44|.6,-.4,1.7;.1,2.4,1.9;42',s='rotormuf data')
def _(f): f.draw(lambda o:V.bullets(o,f.t,['Three men','One rifle','No explosives blocking the entrance','An empty roof','Staff trapped between floors'],[f.at('c403@%d'%i) for i in (1,2,3,4,5)],x=150,y=520,z=54,title='WHAT THE CAMERAS SHOWED',t1=f.T-.1,gap=1.35) if 1 else 0)
@sh('c404','depot','-26,-20.8,1.6;-7,-10,4;40|-24.6,-20.8,1.6;-7,-10,4;38',s='rotormuf low')
def _(f): f.who('security',stand(f.t,1,hp=-10),(-20,-18.4,0),130); f.who('officer',stand(f.t,2),(-19,-19.2,0),100)
@sh('c405','station','-13,-7.6,1.8;-9.6,-3.2,1.2;34|-12.6,-7,1.7;-9.6,-3.2,1.2;32',s='wind low',rec=1)
def _(f): cmdpost(f,1); f.who('security',talk(f.t,1,1.2),(-8.2,-4.2,0),130); f.draw(lambda o:V.quote(o,f.t,'“Regrettable, and difficult to understand”','NATIONAL POLICE BOARD REVIEW, 2011 · TRANSLATED',.6,f.T-.1,x=980,y=360,w=800,z=62))
@sh('c406','counting','-2.4,-.4,1.6;1.0,3.0,1.1;40|.6,-.6,1.5;2.0,3.0,1.;38',s='saw rotormuf',rec=1)
def _(f):
    f.x['dim']=.62; f.x['tint']=(1,.86,.8); f.who('robber1',stand(f.t,1,hl=(.10,-.48,1.12),hR=(-.12,-.40,1.08),lean=12),(.45,1.75,0),180)
    p=np.array([.4,2.42,1.18]); r=np.random.default_rng(int(f.n)); 
    if f.t<f.at('c406@1')+1.2: f.light(p-[0,.2,0],(1,.75,.4),3+2*r.random(),.1); [f.spr.append((p+[r.normal(0,.16),-.1-abs(r.normal(0,.25)),r.normal(-.1,.2)],.018,(3,1.8,.6))) for _ in range(34)]
    for i in range(3): f.thing('sack',(2.4+i*.6,2.0+.12*(i%2),0),i*40,sc=1.15,shadow=(.3,.26))
    k=.5+.5*math.sin(f.t*2.6); f.who('robber2',mix(crouch(f.t,2),stand(f.t,2,hl=(.15,-.5,1.0),hR=(-.15,-.5,1.0),lean=16),k),(2.6,1.2,0),200); f.grp('cage2',0); f.grp('cage1',1 if f.t<4 else 0)
@sh('c407','counting','5.8,-5,2.6;1.2,1.6,.9;40|3.4,-5.4,2.2;1.2,1.8,.9;38',s='saw foot rotormuf',rec=1)
def _(f):
    f.x['dim']=.62; f.x['tint']=(1,.86,.8); f.grp('cage2',0); f.grp('cage1',0); f.path('robber1',((3.2,2.0,0),(.6,2.,0),(-1.6,2.1,0),(1,2,0)),0,2.1,run=1); f.who('robber2',crouch(f.t*1.5,2),(1.9,2.2,0),190); f.path('runner',((-3,-.4,0),(-5.4,-.6,0)),2.,1.3,box=1)
    for i in range(5): f.thing('sack',(-2.9+(i%3)*.55,1.2+.4*(i//3),0),i*50,sc=1.1,shadow=(.3,.26))
    r=np.random.default_rng(2)
    for i in range(int(min(1,f.t/6)*60)): x,y=r.normal(1.2,1.),r.normal(1.7,.35); f.rib.append(dict(p=[(x-.07,y,.02),(x+.07,y+r.normal(0,.05),.02)],w=.033,c=(.38,.24,.18),m=3.))
@sh('c408','alarm','-2.2,-1.2,1.8;-1.0,2.4,1.9;32|-2.,-1.,1.8;-1.0,2.4,1.9;30',s='tick')
def _(f): f.draw(lambda o:(V.clock(o,f.t,5.69,5.70,f.T,lab='THEY TURN BACK'),V.nightbar(o,f.t,5.70,f.T)))
@sh('c409','depotcut','-18,-15,11.4;-8.6,-2.4,9.8;38|-15,-15,13;-8.8,-2.4,11.6;38',s='rotormuf ladder',rec=1)
def _(f):
    opened(f); ladders(f); f.light((-9,-2,13),(.7,.85,1.),14,1)
    z=7.+min(6.4,f.t*.75); M=f.who('robber2',climb(f.t,1.),onladder(z),180,shadow=0); f.thing('sack',(-9.3,onladder(z)[1]-.42,z+.55),20,sc=1.); f.path('robber1',((-3,-4.4,6.8),(-8.4,-4.2,6.8)),.4,1.2,box=1)
@sh('c409@2','depotcut','-10.6,-5.4,7.8;-9.28,-3.6,7.05;32|-10.4,-4.9,7.5;-9.28,-3.6,7.0;27',s='rotormuf drip low',dof=16)
def _(f):
    opened(f); ladders(f); f.light((-10.4,-4.4,8.2),(1,.86,.68),3.4,.3)
    if f.t>1.5: blood(f)
@sh('c410','depotcut','-10.4,-4.9,7.5;-9.28,-3.6,7.0;27|-10.8,-5.6,7.9;-9.28,-3.6,7.2;29',s='rotormuf low',dof=16)
def _(f):
    opened(f); ladders(f); f.light((-10.4,-4.4,8.2),(1,.86,.68),3.4,.3)
    blood(f)
@sh('c411','depot','-25,-20.8,1.5;-7,-8,10.4;48|-23.4,-20.9,1.5;-7,-8,11;46',s='rotor city',rec=1)
def _(f): roofheli(f); f.car('police',(-15,-14.4,0),96,blue=1); f.who('officer',phone(f.t,1),(-18.6,-17.4,0),130); f.who('officer',stand(f.t,2,hl=(.12,-.46,1.32),hR=(-.10,-.24,1.30),hp=-16),(-17,-17.0,0),140,prop=('rifle','r',(.08,-.12,.02),0,-24)); f.draw(lambda o:V.loc(o,f.t-f.at('c411@1'),'PERMISSION TO FIRE: REFUSED','',.2,5))
@sh('c412','depot','-14.6,-11.4,15.2;-5,-5.4,14.6;38|-13.4,-12,15;-4.6,-5.6,14.8;38',s='rotor',rec=1)
def _(f):
    roofheli(f); f.path('robber1',((-10,-4.6,13.62),(-5,-5.,13.62)),0,1.5,box=1,run=0); f.path('robber2',((-11.6,-5.8,13.62),(-5.2,-6.8,13.62)),.9,1.6,s=.4,box=1)
    for i in range(3): f.thing('sack',(-10.4+i*.55,-4.3-.2*i,13.62),i*50,sc=1.1,shadow=(.3,.26))
@sh('c412@2','depotdawn','-34,-36,13;-4,-6,15;34|-38,-32,15;-10,-8,20;36',s='rotor',expo=.8)
def _(f): k=V.io((f.t-.6)/7.5); f.heli((RHP[0]-26*k*k,RHP[1]-6*k*k,RHP[2]+13*k),84-170*V.io((f.t-1.6)/3),9*k,-10*k,1,shadow=13.62); f.draw(lambda o:(V.clock(o,f.t,5.72,5.75,f.T,lab='VÄSTBERGA'),V.nightbar(o,f.t,5.75,f.T)))
@sh('c413','depotdawn','-34,-20.8,1.6;-14,-10,11;46|-33.4,-20.8,1.6;-22,-10,13;48',s='rotorout city',fo=1.4,rec=1)
def _(f): q=np.array((-6,-8,20.))+np.array((-3.4,1.2,.7))*f.t; f.heli(q,-72,9,-3,1); f.who('civ2',stand(f.t,1,hR=(-.12,-.26,1.56),hl=(.10,-.36,1.44),hp=-12),(-29.4,-18.6,.0),120+2*f.t); f.who('detectivef',stand(f.t,3,hp=-14),(-28.2,-19.3,0),118+2*f.t)
# =============================== ACT 4
sh('CH4','title','14,-13,6;9,4,.5;36|11,-13,5;8,4,.5;36',CH('PART THREE','THE DISAPPEARING MONEY','Forty minutes over Stockholm'),s='chapter',fi=.6,fo=.6)
@sh('d101','citydawn','-46,-74,26;0,0,10;34|-34,-78,21;0,0,11;34',s='rotorfar city')
def _(f): flyover(f,(30,-26,22),(-40,-2,24)); f.car('police',(-32-f.t*.5,5.4,1.65),-70,blue=1)
@sh('d101@2','citydawn','-14,-46,17;-6,-10,19;36|-4,-48,18;-16,-6,20;36',s='rotor')
def _(f): flyover(f,(6,-16,18),(-36,-2,24))
@sh('d102','maptable','-1.2,-7.4,5.2;-1.6,-1.6,0;38|-1.4,-6.6,4.5;-1.8,-1.7,0;38',s='map')
def _(f): f.pin('depot','VÄSTBERGA','',.2,90,60,z=32)
MAP3='-1.2,-6.4,3.0;-2.4,-2.6,0;38|-3.4,-6.4,2.4;-2.9,-2.8,0;38'
@sh('d103','maptable',MAP3,s='rotor map')
def _(f): f.mheli('depot','gravel',f.t/5.,.18); f.pin('depot','VÄSTBERGA','',0,90,60,z=30); f.pin('gravel','GRAVEL PIT','NEAR NORSBORG',f.at('d103')+2.6 if 0 else 2.4,-90,-80)
@sh('d103@1','gravel','-11.5,-17,5.2;-1,-5,1.8;38|-9,-17.4,4.0;-1,-5,1.6;37',s='rotor',rec=1)
def _(f): d=V.io(f.t/2.2); u=V.io((f.t-6)/3); f.heli((-1,-5,.05+6*(1-d)+9*u),-40,3,0,1,search=.8,shadow=.03); f.smoke((-1,-5,.2),f.t+3,18,.5,3.,2.,(.10,.09,.07),2.6); f.path('robber2',((-2.4,-5.8,.02),(-10.4,-9.4,.02)),2.6,2.4,run=1)
@sh('d104','maptable','-4.4,-5.4,2.2;-3.1,-2.4,0;38|-4.6,-3.9,2.0;-3.0,-2.1,0;38',s='rotor map')
def _(f): f.route('depot','gravel',1,.18); f.mheli('gravel','kanaan',f.t/3.6,.2); f.pin('gravel','GRAVEL PIT','',0,-80,60,z=30); f.pin('kanaan','KANAAN','LAKE MÄLAREN',1.6,90,-80)
@sh('d105','kanaan','-15,-21,4;1,0,1.4;36|-11,-22,3.2;0,-3,1.3;36',s='rotor sea',rec=1)
def _(f): d=V.io(f.t/2.6); f.heli((3,1.4,.12+7*(1-d)),-30,3,0,1,shadow=.1); f.path('civ1',((10,12,.5),(8.6,9.4,.5)),0,.5); f.path('civ3',((11.4,12,.5),(9.8,9.8,.5)),0,.5,s=.4)
@sh('d105@2','kanaan','-25,-23,2.2;-11,-14,.2;36|-26,-22.6,1.8;-15,-15.6,.2;36',s='boat sea',rec=1)
def _(f):
    for i in range(2):
        x=-8-3.2*f.t-3*i;y=-14-1.2*f.t+2.4*i; f.thing('boat',(x,y,-.32+.05*math.sin(f.t*5+i)),-70,-6,3*math.sin(f.t*3+i)); f.who('robber2' if i else 'runner',stand(f.t,i),(x+.2,y+.3,-.05),-70,shadow=0)
        w=np.array([(x+1.0+k*.9,y+.36*k+.2,-.29) for k in range(16)]); f.rib.append(dict(p=w,w=[.25+.09*k for k in range(16)],c=(.16,.20,.23),m=3.))
@sh('d106','maptable','-5.6,-3.6,1.2;-2.7,-1.6,0;42|-5.8,-1.6,1.6;-2.4,-1.4,0;42',s='sea map')
def _(f):
    f.pin('kanaan','KANAAN','',0,90,-80,z=30); r=np.random.default_rng(3); q=f.mp('kanaan')
    for i,(x,y) in enumerate(((-4.1,-1.0),(-4.0,-2.6),(-1.9,-2.35),(-3.6,.4))): u=V.io((f.t-1-i*1.3)/3); p=[q+(np.array([x,y,.05])-q)*k+[.12*math.sin(k*9+i),.12*math.sin(k*7),.02] for k in np.linspace(0,u,24)]; f.rib.append(dict(p=p,w=.010,c=(.25,.85,.95),m=3.)) if u>.05 else 0
    f.draw(lambda o:V.bullets(o,f.t,['More than 100 km inland','Over 1,000 islands','Out through Stockholm’s locks, to the sea'],[f.at('d106@1'),f.at('d106@2'),f.at('d106@3')],x=1080,y=740,z=44,t1=f.T-.1))
cut('d107','kanaan','-3,-24,1.;-6,-8,.4;38|-3,-22.6,.8;-6,-8,.4;36',s='sea low',fo=.5)
@sh('d108','field','-24,-30,8;-2,-1,2;34|-18,-28,5;-2,-1,1.8;32',s='rotorland birds',rec=1,loc=('ARNINGE','NORTH OF STOCKHOLM'))
def _(f):
    d=V.io(f.t/3.4); sp=1 if f.t<5.4 else max(0,1-(f.t-5.4)/3.2); f.heli((-2,-1,.05+8*(1-d)),35,3*(1-d),0,sp,shadow=.02)
    if f.t>6.4: f.path('pilot',((-3.2,-1.8,0),(-10,-7,0)),6.4,1.3)
@sh('d109','field','-14,-14,2.4;-2,-1,1.3;36|-9,-9,1.9;-2,-1.4,1.3;34',s='birds wind',rec=1)
def _(f): f.heli((-2,-1,.05),35,0,0,0,light=0,shadow=.02); f.car('police',(7,-9.,.02),-50,blue=1,head=0); f.who('officer',stand(f.t,1),(1.4,-4.2,0),-160); f.path('officer',((4.4,-7,0),(-.2,-3.2,0)),.2,1.2); f.draw(lambda o:V.clock(o,f.t,8.1,8.15,f.T,lab='ARNINGE'))
@sh('d109@2','lab','-1.7,-1.4,1.5;-1.1,.1,.93;30|-1.3,-1.3,1.45;-1.1,.1,.93;28',s='room tick',dof=17)
def _(f): f.draw(lambda o:(V.call(o,f.t,f.P((-.86,.12,.92)),'CABLE TIES','',150,-90,.2,f.T,z=34),V.call(o,f.t,f.P((-1.35,.12,.95)),'NAVIGATION UNIT','',-130,-100,f.at('d109@3')-f.at('d109@2')+.3 if 0 else 2.0,f.T,z=34)))
@sh('d110','counting','-7.4,-7.4,3.4;.6,1.2,.9;38|-4.6,-7.8,2.8;1.,1.4,.9;36',s='room low')
def _(f):
    f.x['dim']=.75; f.grp('cage2',0); f.grp('cage1',0); f.grp('door',1,(0,0,0),('y',88),(-6.3,0,.05)); r=np.random.default_rng(2); f.who('detective',stand(f.t,1,hp=16),(-2.6,1.2,0),130); f.who('detectivef',crouch(f.t,2),(2.2,1.6,0),160)
    for i in range(60): x,y=r.normal(1.2,1.),r.normal(1.7,.35); f.rib.append(dict(p=[(x-.07,y,.02),(x+.07,y+r.normal(0,.05),.02)],w=.033,c=(.38,.24,.18),m=3.))
@sh('d111','cash','-2.6,-7,3.0;-1.2,0,.8;36|-.6,-8,2.9;.9,0,.7;37',s='data low')
def _(f):
    k=V.io((f.t-f.at('d111@2')+.2)/1.6); f.grp('taken',1,(4.1*k,0,1.1*math.sin(math.pi*k)*(k<1))); f.light((-2,-3,3.4),(1,.85,.62),9,1)
    f.draw(lambda o:(V.call(o,f.t,f.P((-1.5,0,1.65)),'1 BILLION KRONOR','ROUGHLY, IN THE BUILDING',-170,-110,f.at('d111@1'),f.T,z=44),V.call(o,f.t,f.P((2.6,0,.3)),'39 MILLION KRONOR','TAKEN',110,-170,f.at('d111@2')+1.2,f.T,z=44)))
@sh('d112','cash','4.6,-3.4,1.4;2.6,0,.25;30|1.4,-3.8,1.3;2.6,0,.25;30',s='low')
def _(f): f.grp('taken',1,(4.1,0,0)); f.light((3.4,-2,2.2),(1,.85,.62),6,1); f.draw(lambda o:V.big(o,f.t,'$5.5M+','USED, UNMARKED NOTES',t0=.6,t1=f.T-.1,x=1330,y=420,z=170))
@sh('d113','depotdawn','-21,-21,2.8;-7,-10.6,1.8;38|-18,-21,2.4;-7.6,-10.6,1.7;36',s='city birds',rec=1)
def _(f):
    f.car('policevan',(-15,-13.6,0),92,head=0); f.car('police',(2,-14,0),84,blue=1,head=0)
    for i in range(5): f.path(('staff1','staff2','staff3','staff4','civ3')[i],((-7+.2*i,-9.6,.14),(-8.5-.3*i,-12.2,.02),(-12.4-.5*i,-15.6,.02)),1.2+i*1.1,1.05,s=i*.3)
    f.draw(lambda o:V.clock(o,f.t,8.6,9.3,f.T,lab='AROUND FOUR HOURS LATER'))
@sh('d114','office','.2,-1.7,1.6;1.55,2.1,1.05;38|.7,-1.0,1.5;1.7,2.1,1.05;36',s='room tv')
def _(f): f.draw(lambda o:(o.soft(230,290,760,270,.72*V.win(f.t,.6,7.4),60),V.big(o,f.t,'7 000 000','KRONOR REWARD',t0=.7,t1=7.4,x=600,y=470,z=150,count=(0,7e6))))
@sh('d115','evwall','-1.9,-1.0,1.9;-.3,.9,.8;38|-1.4,-.8,1.8;-.3,.9,.8;36',s='paper room')
def _(f): f.draw(lambda o:V.quote(o,f.t,'Knocked out by “tricks from a boys’ adventure book”','NEWSPAPER COLUMNIST, SEPTEMBER 2009 · PARAPHRASED',.4,f.T-.1,x=820,y=400,w=960,z=62))
@sh('d116','ops','-3.2,-4.6,2.2;0,1,1.1;38|-2.4,-3.6,1.8;.1,1,1.15;34',s='room tension',rec=1,fo=1.4)
def _(f): f.who('detective',sit(f.t,1,h=.5,hp=24,hl=(.10,-.26,1.02),hR=(-.10,-.26,1.02),lean=16),(-.1,-.15,0),180,shadow=0); f.who('detectivef',crossed(f.t,2),(1.2,1.7,0),20); f.who('analyst',stand(f.t,3,hp=12),(-1.2,2.0,0),-20)
# =============================== ACT 5
sh('CH5','title','-15,-13,6;-9,2,.5;36|-12,-13,5;-8,2,.5;36',CH('PART FOUR','THE INVESTIGATION','Eighteen thousand phone numbers'),s='chapter',fi=.6,fo=.6)
@sh('e101','office','-2.6,-2.6,1.9;1.6,1.6,1.;38|-2.0,-1.8,1.7;1.9,1.8,1.;34',s='tv room',who=('LEIF GÖRTS','Prosecutor'))
def _(f): f.who('prosecutor',stand(f.t,1,hy=4),(1.1,.1,0),145); f.light((2.35,1.6,1.),(.5,.75,1.),2.2+.8*n1(f.t*4),.2)
@sh('e102','ops','3.6,-5.4,3;0,.6,1;38|-2.4,-5.6,2.6;0,.8,1;38',s='room office',rec=1)
def _(f):
    for i,(n,k) in enumerate((('detective','d1'),('analyst','d2'),('detectivef','d3'))): f.who(n,typing(f.t,i,h=.5),f.mk[k]+[0,0,0],180,shadow=0)
    f.path('officer',((-3.4,2.2,0),(2.6,2.2,0)),1,.9); f.who('prosecutor',talk(f.t,4),(1.9,2.3,0),-50); f.path('civ2',((3.6,-2.6,0),(-3.6,-2.8,0)),0,1.1,s=.4)
@sh('e103','lab','-2.4,-3.2,2.2;0,0,.95;34|1.6,-3,1.9;.2,0,.95;34',s='room paper')
def _(f): f.who('analyst',stand(f.t,1,hp=22,lean=10,hl=(.2,-.36,1.02),hR=(-.2,-.36,1.0)),(.3,1.0,0),0); f.draw(lambda o:V.bullets(o,f.t,['Spikes, on five roads','Blood, on a ladder','A sledgehammer','An unused window charge'],[f.at('e103@1'),f.at('e103@2'),f.at('e103@3'),f.at('e103@4')],x=130,y=640,z=44,t1=f.T-.1,gap=1.35))
@sh('e104','lab','-1.6,-1.5,1.55;-1.0,.1,.93;32|.4,-1.4,1.45;-.1,.1,.93;30',s='room tick',dof=16)
def _(f): f.draw(lambda o:[V.call(o,f.t,f.P(p),n,'',dx,dy,q,min(q+3.6,f.T),z=34) for n,p,dx,dy,q in (('NAVIGATION UNIT',(-1.35,.12,.94),-90,-120,.3),('CABLE TIES',(-.86,.12,.92),120,-110,1.8),('GLOVES',(-.36,.13,.94),90,-130,f.at('e104@1')+1.6),('MELTED LIGHTER',(.09,.13,.93),150,-80,f.at('e104@1')+3.2))])
@sh('e105','lab','-3.1,-2.0,1.8;-2.4,2,1.15;34|-2.6,-1.2,1.65;-2.4,2,1.15;31',s='room low',rec=1,fo=.5)
def _(f): f.who('analyst',stand(f.t,1,hp=14,hl=(.2,-.4,1.05),hR=(-.14,-.44,1.06),lean=8),(-2.3,1.05,0),180)
@sh('e201','maptable','3.4,-5.6,2.2;0,-1,.1;38|1.2,-6.2,1.8;-.6,-1.2,.1;38',s='data map')
def _(f):
    towers(f,V.ez((f.t-.2)/1.4)); a=np.array([.2,-2.2,.08]); b=np.array([-.6,-1.2,.32]); 
    for i in range(3): u=((f.t*.7+i/3)%1); f.glow(a+(b-a)*u,.07,(1.8,.8,.3))
    f.rib.append(dict(p=[a,b],w=.006,c=(.9,.4,.14),m=3.)); f.glow(a,.12,(1.8,.8,.3)); f.draw(lambda o:(V.call(o,f.t,f.P(a),'PHONE','',120,60,.6,f.T,z=34),V.call(o,f.t,f.P(b),'MAST','WHICH PHONE · WHICH MAST · WHAT TIME',120,-90,f.at('e201@2'),f.T,z=34)))
@sh('e202','ops','.6,-3.8,1.7;2.4,.6,1.;32|1.2,-3.0,1.5;2.4,.6,1.02;30',s='type room',who=('JONAS HILDEBY','Analyst, national crime police'))
def _(f): f.who('detective',typing(f.t,1,h=.5),(2.3,-.15,0),180,shadow=0)
@sh('e203','title','-2,-13,4.4;0,4,4.6;42|2,-12,5;0,4,4.6;40',s='data',dim=.3)
def _(f): net(f,f.t,0,V.io(f.t/3)); f.draw(lambda o:(V.big(o,f.t,'','PHONE NUMBERS',t0=f.at('e203@2')+1.4,t1=f.at('e203@2')+5.2,y=560,z=230,count=(0,18000)),V.big(o,f.t,'300 000+','CALLS',t0=f.at('e203@2')+5.3,t1=f.T,y=560,z=230)) and None)
@sh('e204','title','2,-12,5;0,4,4.6;40|-1,-9.4,4.8;0,4,4.6;40',s='data low',dim=.3)
def _(f): net(f,f.t,0,1)
@sh('e205','lab','.3,-1.2,1.35;.8,.1,.92;30|1.3,-1.1,1.3;.8,.1,.92;28',s='room tick',dof=17)
def _(f): f.draw(lambda o:V.call(o,f.t,f.P((.8,.12,.93)),'PREPAID SIM CARDS','BOUGHT FOR THE JOB',150,-140,.5,f.T))
@sh('e206','title','0,-8.5,4.6;0,4,4.6;44|0,-9.5,4.6;0,4,4.6;44',s='data',dim=.25)
def _(f):
    r=np.random.default_rng(11); c=np.array([0,2,4.6]); f.glow(c,.4,(.6,1.7,1.8)); lab=['MUM','DENTIST','PIZZA','WORK','FRIEND','BANK','SCHOOL','PLUMBER','BROTHER','GARAGE']
    for i in range(26):
        a=i*2.399; q=c+[(1.5+2.6*r.random())*math.cos(a),r.normal(0,.6),(1.+1.7*r.random())*math.sin(a)]; k=V.io((f.t-.8-i*.16)/.5)
        if k>0: f.rib.append(dict(p=[c,c+(q-c)*k],w=.008,c=(.12,.36,.4),m=3.)); f.glow(c+(q-c)*k,.13,(.4,1.2,1.3)); 
        if k>=1 and i<10: f.draw(lambda o,q=q,i=i:(lambda p:o.text(p[0]+16,p[1]+8,lab[i],MO,24,IV,.95) if p else 0)(f.P(q)))
@sh('e207','title','0,-9.5,4.6;0,4,4.6;44|0,-5.6,4.6;0,4,4.6;40',s='data shimmer',dim=.2)
def _(f): net(f,f.t,V.io(f.t/3.4),.45)
@sh('e208','title','3.6,-7,5;0,3,4.6;42|-2,-6.6,4.7;0,3,4.6;40',s='data hit',dim=.2)
def _(f):
    off=f.at('e208@3') if len(CUES['e208'])>3 else f.T-3; A=net(f,f.t,1,.18*(1-V.io((f.t-off-2.6)/2)))
    if f.t>off+2.6: f.x['emi']=1-.7*V.io((f.t-off-2.6)/2)
    f.draw(lambda o:V.big(o,f.t,'14','PHONES THAT ONLY CALLED EACH OTHER',t0=f.at('e208@1')-.2,t1=off+1.,y=600,z=260))
cut('e209','maptable','0,-8.6,6.4;0,-.4,0;36|0,-7.4,5.4;0,-.4,0;36',s='map tick')
def nightmap(f,h0,h1,ev,seen=()):
    towers(f,1); order=dict(myt=('MYTTINGE',90,-70),norr=('NORRTÄLJE',-90,-60),depot=('VÄSTBERGA',90,70),gravel=('NORSBORG',-90,60),kanaan=('KANAAN',-90,-70))
    for k in seen: f.glow(f.mp(k),.10,(.8,.36,.12)); 
    for k,t0,sub in ev: f.pin(k,order[k][0],sub,t0,order[k][1],order[k][2],z=34); u=((f.t-t0)*.7)%1; f.glow(f.mp(k),.22+.5*u,tuple(np.array((1.3,.6,.2))*(1-u))) if f.t>t0 else 0
    f.draw(lambda o:(V.clock(o,f.t,h0,h1,f.T),V.nightbar(o,f.t,h0+(h1-h0)*V.io(f.u*1.6),f.T)))
@sh('e210','maptable','3.4,-4.4,2.0;1.1,-1.2,0;38|2.8,-3.8,1.7;1.2,-1.2,0;36',s='map phone')
def _(f): nightmap(f,2.85,2.92,[('myt',.6,'02:55')])
@sh('e211','maptable','4.8,.4,1.8;3.0,3.4,0;38|4.4,1,1.6;3.0,3.4,0;36',s='map phone')
def _(f): nightmap(f,3.1,3.22,[('norr',.4,'03:13')],('myt',))
@sh('e212','maptable','-.2,-4.8,1.4;-1.8,-2.7,0;36|-.8,-4.4,1.2;-1.85,-2.7,0;34',s='map phone')
def _(f):
    nightmap(f,3.1,3.9,[('depot',.3,'FOUR PHONES')],('norr','myt'))
    for i in range(4): f.glow(f.mp('depot')+[.09*math.cos(i*1.57+.6),.09*math.sin(i*1.57+.6),.03],.07*V.io((f.t-.6-i*.7)/.3),(1.9,.85,.3))
@sh('e213','maptable','4.6,-1,2.6;1.6,1.4,0;40|2.6,-3.8,2.6;.6,.4,0;40',s='map phone rotorfar')
def _(f): nightmap(f,4.6,4.72,[('norr',.3,'04:38')],('myt','depot')); f.mheli('norr',(.4,.2,.05),max(0,(f.t-f.at('e213@1'))/7),.32)
@sh('e214','maptable','-1.8,-5.4,2.0;-3.1,-2.7,0;38|-2.4,-5.2,1.9;-3.15,-2.6,0;36',s='map phone')
def _(f): nightmap(f,4.9,5.1,[('gravel',.3,'WAITING'),('kanaan',2.0,'WAITING')],('depot',))
@sh('e215','maptable','3.0,-4.2,1.8;1.2,-1.3,0;38|2.6,-3.6,1.5;1.3,-1.3,0;34',s='map phone hit')
def _(f): nightmap(f,5.15,5.217,[('myt',.4,'05:13 · LAST CALL')],('depot',))
@sh('e216','maptable','-.6,-5.6,2.4;-2.4,-2.3,0;38|-1.0,-5.2,2.2;-2.5,-2.3,0;37',s='map phone low')
def _(f):
    nightmap(f,5.6,5.667,[('kanaan',.5,'05:40'),('depot',2.6,'IN THE HELICOPTER')]); q=V.io((f.t-1.6)/1.6); k=1-V.io((f.t-7)/1); f.route('kanaan','depot',q,.3,tuple(np.array((1.8,.8,.28))*k) if k>0 else (0,0,0)); f.x['dim']=.35+.65*k
@sh('e217','maptable','0,-9.4,7.4;0,-.4,0;36|0,-8.6,8.6;0,-.4,0;36',s='map low',fo=.8)
def _(f):
    for i,(k,n,dx,dy) in enumerate((('norr','PHONE 1  ·  ?',-90,-60),('myt','PHONE 2  ·  ?',90,-70),('depot','PHONES 3–6  ·  ?',90,60),('gravel','PHONE 7  ·  ?',-80,60),('kanaan','PHONE 8  ·  ?',-90,-60))): f.pin(k,n,'',.3+i*.5,dx,dy,z=32)
    f.route('norr','myt',1,.0,(.5,.2,.06)); f.route('myt','depot',1,.1,(.5,.2,.06)); f.route('depot','kanaan',1,.2,(.5,.2,.06)); f.route('depot','gravel',1,.12,(.5,.2,.06)); f.route('norr','depot',1,.5,(.5,.2,.06))
@sh('e301','title','0,-14,7;0,3,1;40|0,-12,6;0,3,1;40',s='data',dim=.4)
def _(f):
    r=np.random.default_rng(4); k=V.ez((f.t-3.)/3)
    for i in range(int(552*k)): f.glow((-9+(i%46)*.4,-1+(i//46)*.7,2.2+.05*math.sin(f.t*2+i)),.09,(.4,1.2,1.3) if i!=287 else (1.9,.85,.3))
    f.draw(lambda o:V.big(o,f.t,'','ACTIVE HELICOPTER LICENCES IN SWEDEN',t0=3.4,t1=f.T-.1,y=430,z=220,count=(0,552)))
@sh('e302','norrtalje','-20,-26,5;0,0,2;34|-16,-26,4;0,0,2;33',s='forest wind')
def _(f): f.heli((0,-9,.07),20,0,0,0,light=0,shadow=.05); f.x['dim']=1.25
@sh('e303','norrtalje','-4.6,-17,1.7;-1.7,-11.4,1.25;30|-3.8,-16,1.6;-1.6,-11.4,1.3;27',s='forest wind',who=('ALEXANDER ERIKSSON','Television producer and cameraman · 34'))
def _(f): f.heli((1.4,-8.4,.07),50,0,0,0,light=0,shadow=.05); f.who('pilot',pockets(f.t,1),(-1.7,-11.6,.03),-28); f.x['dim']=1.35; f.light((-4.5,-15,3),(1,.86,.7),16,1)
@sh('e304','norrtalje','9,-19,2.6;.8,-8.4,1.6;34|6,-20,2.2;.6,-8.4,1.6;33',s='wind',rec=1)
def _(f): f.heli((1.4,-8.4,.07),50,0,0,0,light=0,shadow=.05); f.path('pilot',((-3.4,-12.8,.03),(-.6,-10.4,.03)),.6,.8,after=lambda t:stand(t,1,hR=(-.24,-.42,1.12))); f.x['dim']=1.3
@sh('e305','ops','-4.0,-2.0,1.8;-2.4,.6,1;34|-3.6,-1.4,1.6;-2.4,.6,.98;31',s='room paper',rec=1,dof=13)
def _(f): f.who('detectivef',sittable(f.t,1,h=.5,hp=18,hy=-6),(-2.5,-.15,0),180,shadow=0)
@sh('e306','evwall','-3.0,.0,1.9;-1.9,2.55,2.15;38|-2.6,.4,1.9;-1.6,2.55,2.2;34',s='paper tick',dof=9)
def _(f): f.draw(lambda o:[V.call(o,f.t,f.P(f.mk['pin%d'%i]-[0,0,.24]),t,'',dx,dy,q,f.T,z=36) for i,t,dx,dy,q in ((0,'THE BENCH',-60,250,f.at('e306@1')),(1,'THE PEUGEOT',190,190,f.at('e306@3')))])
@sh('e307','facade','-2.2,-11,1.4;1,-5.6,.7;26|-1.0,-10.2,1.1;1.0,-6,.6;24',s='type hit',dof=17)
def _(f): f.car('peugeot',(1.0,-4.4,0),0,head=0); f.draw(lambda o:V.call(o,f.t,f.P((1.0,-6.52,.41)),'REGISTERED TO','ALEXANDER ERIKSSON’S WIFE',170,-150,f.at('e307@1')+1.2,f.T))
@sh('e308','skepp','-9,-9,3.4;0,.5,.9;30|-5.6,-8.4,2.4;0,.5,.95;28',s='sea low',rec=1)
def _(f): bench3(f); undercover(f,4.4,2.4,-1.7,.3)
@sh('e308@2','evwall','-2.2,-1.2,1.7;-.4,2.5,1.7;42|1.4,-.4,1.8;.2,2.5,1.8;40',s='tension hit',fo=.8)
def _(f):
    q=[f.mk['pin%d'%i] for i in range(10)]; 
    for i,(a,b) in enumerate(((0,1),(1,4),(4,5))):
        u=V.io((f.t-.4-i*1.1)/1.); 
        if u>0: f.rib.append(dict(p=[q[a],q[a]+(q[b]-q[a])*u*.5+[0,-.01,-.012],q[a]+(q[b]-q[a])*u],w=.0055,c=(1.5,.35,.10),m=3.))
@sh('e401','maptable','-.2,-2.6,1.;-1.0,-.4,0;36|-.5,-2.0,.8;-1.03,-.37,0;32',s='map')
def _(f): f.pin('arninge','HELICOPTER','',.4,110,-60,z=34); f.pin('burger','RESTAURANT','A COUPLE OF KM AWAY',f.at('e401@1')+1.8,-90,-90,z=34); f.route('arninge','burger',V.io((f.t-f.at('e401@1')-2)/1.2),.05,(1.2,.55,.2),.006)
@sh('e402','burger','2.6,-5.6,2.9;.4,.8,1.;40|3.4,-5.2,2.6;1.4,.9,1.05;37',s='room',rec=1)
def _(f): f.who('civ1',talk(f.t,3,.5),(2.7,2.45,0),0); f.path('pilot',((-3.4,-2.9,0),(-1.6,-.4,0),(2.7,.62,0)),2.4,1.35,after=lambda t:stand(t,1,hR=(-.18,-.42,1.1))); f.draw(lambda o:V.clock(o,f.t,6.9,6.92,f.T,lab='SECURITY CAMERA'))
@sh('e402@2','burger','4.0,2.2,2.55;2.6,.6,1.1;46|3.95,2.2,2.55;2.6,.6,1.15;43',s='room phone',rec=1,sat=.35,vig=1.1,hand=0)
def _(f): f.who('pilot',phone(f.t,1),(2.6,.62,0),165); f.who('civ1',stand(f.t,3),(1.5,2.4,0),20)
@sh('e403','burger','4.0,2.2,2.55;2.55,.6,1.3;34|4.0,2.2,2.55;2.55,.6,1.35;32',s='tick low',sat=.35,vig=1.1,hand=0)
def _(f): f.who('pilot',phone(f.t,1),(2.6,.62,0),165); f.draw(lambda o:V.loc(o,f.t,'“JOHN”','THE NAME GIVEN FOR THE TAXI',.4,f.T))
@sh('e404','junction','-14.4,-4.9,2.7;-9.4,4,1.1;40|-13.2,-4.3,2.2;-9.4,4,1.2;36',s='city engine',rec=1,loc=('27 SEPTEMBER 2009','FOUR DAYS AFTER THE ROBBERY'))
def _(f): f.car('police',(-8,-1.5,0),94,blue=1); f.car('car_dark',(-14.6,1.5,0),-86,head=.6); f.who('officer',stand(f.t,1),(-10.2,4.6,.14),20); f.who('detective',stand(f.t,2),(-8.8,4.7,.14),-20); f.who('planner',stand(f.t,3,hl=(.05,.16,.9),hR=(-.05,.16,.9),hp=12),(-9.5,4.9,.14),0)
@sh('e405','airport','-3.4,-5.6,2.;1.3,1.2,1.2;36|-1.6,-5.0,1.8;1.3,1.2,1.2;34',s='room airport',rec=1,loc=('STOCKHOLM ARLANDA','28 SEPTEMBER 2009'))
def _(f): f.who('civ2',stand(f.t,1),(1.4,2.05,0),0); f.who('pilot',stand(f.t,2,hy=30*V.io((f.t-3.6)/.6)),(1.4,.55,0),180); f.path('detective',((-4.6,-2.2,0),(.4,.0,0)),.6,1.3); f.path('officer',((5,-2.6,0),(2.5,.0,0)),.9,1.2); f.path('civ3',((-5,-3,0),(5,-3.2,0)),0,1.)
@sh('e406','office','-3.0,-3.0,1.75;-.9,.4,1.05;36|-2.8,-2.4,1.65;-.9,.4,1.05;34',s='room',rec=1)
def _(f): f.who('detective',sittable(f.t,1,h=.5,tz=.79),(-1,1.4,0),0,shadow=0); f.who('planner' if f.t<f.at('e406@1')-.1 else 'pilot',sit(f.t,2,hy=8*wave(f.t,1)),(-.9,-.62,0),185,shadow=0); f.draw(lambda o:V.loc(o,f.t,'BOJOVIC: “IDIOTIC”','ON THE HELICOPTER IDEA',.3,f.at('e406@1')-.2) if f.t<f.at('e406@1') else V.loc(o,f.t,'ERIKSSON: NEVER HEARD OF HIM','ON GORAN BOJOVIC',f.at('e406@1')+.2,f.T))
@sh('e407','junction','-13,-6.6,8;3,0,.4;40|-8,-6.8,5.4;3.6,0,.5;40',s='city engine crash@6.4',rec=1,loc=('THE ALIBI','05:22 · THE OTHER SIDE OF STOCKHOLM'))
def _(f): k=min(1,f.t/6.4); k=k*(2-k)*.35+k*.65; f.car('toyota',(-9+10.6*k,-1.4,0),90); f.car('car_dark',(4.9-.05,9-8.2*k,0),8)
@sh('e408','junction','-1.6,-6.2,1.7;3.4,-.6,.7;34|-1.2,-5.6,1.6;3.4,-.6,.7;32',s='shutter@.9 shutter@2.4 city',rec=1)
def _(f):
    f.car('toyota',(1.6,-1.4,0),90); f.car('car_dark',(4.85,.8,0),8); f.who('civ1',stand(f.t,1,hR=(-.06,-.38,1.42),hl=(.08,-.38,1.42)),(.6,-4.0,0),150); 
    for q in(.9,2.4):
        if 0<=f.t-q<.12: f.x['expo']=2.4
@sh('e409','junction','8.6,-4.6,1.3;4.2,-.4,.6;34|7.4,-5.4,1.2;4.,-.6,.6;30',s='tick city',dof=13)
def _(f): f.car('toyota',(1.6,-1.4,0),90,head=0); f.car('car_dark',(4.85,.8,0),8,head=0); f.who('detective',crouch(f.t,1),(5.6,-2.6,0),150); f.draw(lambda o:V.call(o,f.t,f.P((4.2,-1.3,.7)),'WALKING PACE','EXPERT: LIKE A CAR-PARK KNOCK',-150,-170,f.at('e409@1')+2.,f.T))
@sh('e410','office','.8,-3.2,1.7;-.8,.3,1.05;34|.2,-2.6,1.55;-.8,.2,1.05;31',s='room low',rec=1)
def _(f): f.who('detective',writing(f.t,1,h=.5,tz=.79),(-1,1.4,0),0,shadow=0); f.who('pilot',sit(f.t,2,hp=16,lean=10),(-.9,-.62,0),185,shadow=0)
@sh('e410@3','burger','-4.0,-5.0,2.2;-1,1,1.;40|-3.4,-5.4,2.4;-.6,1,1.;40',s='room low',fo=.9)
def _(f): f.x['dim']=.7; f.draw(lambda o:V.loc(o,f.t,'WRONG SIDE OF THE CITY','AND WITHOUT HIS CAR',.4,f.T))
# =============================== ACT 6
sh('CH6','title','2,-15,7;0,3,.5;36|0,-14,6;0,3,.5;36',CH('PART FIVE','ARRESTS AND TRIAL','A receipt, a rubber band, a drop of blood'),s='chapter',fi=.6,fo=.6)
cut('f101','club','-13,-15,8;1,2,4;36|-9,-15,6;1.6,2,3.6;36',s='clubmusic city')
@sh('f102','club','-6,-12,2.2;2.2,-1.6,1.4;36|-3.4,-11.4,1.9;2.4,-1.6,1.3;34',s='clubmusic engine',rec=1,loc=('CENTRAL STOCKHOLM','EVENING, 27 SEPTEMBER 2009'))
def _(f): k=V.ez(f.t/3.4); f.car('car_dark',(-7+9.6*k,-2.4,.03),92); f.car('police',(-14+9.4*V.ez((f.t-3)/4),-4.2,.03),94,blue=0 if f.t<6 else 1); f.who('security',crossed(f.t,1),(3.8,.5,0),-20)
@sh('f102@1','club','-1.2,-8,1.7;2.2,-1.4,1.25;34|-.4,-7.4,1.6;2.4,-1.4,1.25;31',s='clubmusic',who=('CHARBEL CHARRO','Known to the police'))
def _(f): f.car('car_dark',(2.6,-2.4,.03),92,head=.4); f.who('accused1',stand(f.t,2),(1.2,-.0,0),-25); f.path('officer',((-3.4,-3.6,.03),(-.4,-.6,.03)),1.,1.1); f.path('officer',((-4,-4.6,.03),(-1.2,-4.,.03)),2.,1.,s=.4); f.car('police',(-6,-4.2,.03),94,blue=.6)
@sh('f103','club','-2.8,-5.2,1.7;.4,-2.4,.95;34|-2.4,-4.6,1.5;.4,-2.4,.95;31',s='clubmusicfar',rec=1,dof=13)
def _(f): f.car('car_dark',(2.8,-2.4,.03),92,head=0); f.who('officer',stand(f.t,1,hl=(.12,-.50,.98),hR=(-.12,-.50,1.0+.03*wave(f.t*2,1)),lean=20,hp=16),(-.35,-2.5,.03),92); f.light((.2,-2.4,1.3),(1,.95,.8),1.2,.1)
@sh('f103@2','lab','.45,-.75,1.45;.45,.12,.92;30|.45,-.55,1.35;.45,.12,.92;26',s='tick paper',dof=17)
def _(f): f.draw(lambda o:V.bullets(o,f.t,['Phone shop, Malmö','5 prepaid phones','5 SIM cards','Numbers in sequence'],[.3,f.at('f103@3')-f.at('f103@2')+.3,f.at('f103@3')-f.at('f103@2')+1.9,f.at('f103@4')-f.at('f103@2')],x=1240,y=420,z=48,t1=f.T-.1,title='THE RECEIPT') if 0 else V.bullets(o,f.t,['Phone shop, Malmö','5 prepaid phones','5 SIM cards','Numbers in sequence'],[.3,f.at('f103@3'),f.at('f103@3')+1.6,f.at('f103@4')],x=1240,y=420,z=48,t1=f.T-.1,title='THE RECEIPT'))
@sh('f104','club','-1.9,-3.9,1.7;.3,-2.4,1.05;32|-2.6,-5,1.8;.6,-2.4,1.05;32',s='shutter@1.8 clubmusicfar',rec=1,dof=13)
def _(f): f.car('car_dark',(2.8,-2.4,.03),92,head=0); f.who('officer',stand(f.t,1,hR=(-.05,-.42,1.40),hl=(.12,-.42,1.05),lean=14,hp=14),(-.35,-2.5,.03),92,prop=('phone','r',(.02,0,.03))); f.x['expo']=2.2 if 0<=f.t-1.8<.12 else 1.
@sh('f105','ops','4.0,-2.6,1.7;2.6,.7,1.;32|3.5,-1.8,1.5;2.5,.7,1.;29',s='type room',rec=1,dof=12)
def _(f): f.who('detective',typing(f.t,1,h=.5),(2.3,-.15,0),180,shadow=0); f.who('analyst',stand(f.t,2,hp=14,lean=6),(3.35,.0,0),150)
@sh('f106','title','-2,-6.6,4.7;0,3,4.6;40|0,-3.2,4.8;.2,2.2,4.9;34',s='hit data',dim=.2)
def _(f):
    A=net(f,f.t*.3,1,.12); k=V.io((f.t-.9)/.4); f.glow(A[3],.26+1.1*k,(3.2*k,2.4*k,1.6*k)); f.draw(lambda o:V.call(o,f.t,f.P(A[3]),'THE HELICOPTER PHONE','ON THE MALMÖ RECEIPT',170,-120,1.8,f.T))
@sh('f107','title','6,-9,5.4;1.6,3,4.6;42|3,-9.6,5;1.6,3,4.6;42',s='data',dim=.2)
def _(f):
    A=net(f,f.t*.3,1,.12); B_=[np.array([5.2+1.4*math.cos(i*.9),1.5+.3*math.sin(i*3),4.8+1.4*math.sin(i*.9)]) for i in range(7)]; k=V.io((f.t-1.2)/2.5)
    for i in range(int(7*k)): f.glow(B_[i],.2,(.6,1.8,1.9)); f.rib.append(dict(p=[B_[i],B_[(i+2)%7]],w=.010,c=(.14,.5,.55),m=3.))
    u=V.io((f.t-1)/1.); f.rib.append(dict(p=[A[3],A[3]+(B_[3]-A[3])*u],w=.016,c=(1.8,.8,.28),m=3.)); q=V.io((f.t-f.at('f107@2')-1.6)/1.); m=np.array([7.6,1.,3.2])
    if q>0: f.rib.append(dict(p=[B_[0],B_[0]+(m-B_[0])*q],w=.016,c=(1.8,.8,.28),m=3.)); f.glow(m,.3*q,(2.2,1.,.4)); f.draw(lambda o:V.call(o,f.t,f.P(m),'CHARRO’S MOTHER','',-90,110,f.at('f107@2')+2.4,f.T))
    f.draw(lambda o:V.call(o,f.t,f.P(B_[5]),'SECOND NETWORK','BEFORE THE ROBBERY',110,-90,2.6,f.at('f107@2')+1,TL,z=34))
@sh('f108','lab','3.2,-1.4,1.7;2.7,1.9,1.2;34|2.9,-.6,1.6;2.7,1.9,1.2;32',s='room',rec=1)
def _(f): f.who('analyst',stand(f.t,1,hp=18,hl=(.1,-.40,1.16),hR=(-.1,-.40,1.16),lean=12),(2.7,1.25,0),180)
@sh('f109','lab','-2.9,-.6,1.55;-2.6,2,1.15;30|-2.4,-.2,1.5;-2.6,2,1.15;27',s='room data',dof=14)
def _(f): f.draw(lambda o:V.bullets(o,f.t,['Rubber band, detonator wires','DNA:  Mikael Södergran'],[.4,f.at('f109')+3.4],x=1060,y=520,z=50,t1=f.T-.1))
@sh('f110','lab','-2.,-1.2,1.45;-1.1,.12,.93;28|-1.7,-1.0,1.35;-1.1,.12,.93;26',s='tick',dof=17)
def _(f): f.draw(lambda o:V.bullets(o,f.t,['Navigation unit','Cable ties','DNA:  Alexander Eriksson'],[.3,1.5,2.8],x=1120,y=470,z=50,t1=f.T-.1))
@sh('f111','depotcut','-10.4,-4.9,7.5;-9.28,-3.6,7.0;26|-10.2,-4.5,7.35;-9.28,-3.6,7.0;23',s='drip low',dof=16)
def _(f):
    opened(f); ladders(f); f.light((-10.4,-4.4,8.2),(1,.86,.68),3.4,.3)
    blood(f)
    f.draw(lambda o:V.loc(o,f.t,'SAFA KADHUM','DNA · BLOOD ON THE LADDER',.8,f.T))
@sh('f112','museum','-18,-24,3.4;0,2,4.4;38|-14,-24,2.8;0,2,4.4;36',s='sea city',loc=('NATIONAL MUSEUM, STOCKHOLM','DECEMBER 2000'))
def _(f): f.x['shake']=0
@sh('f112+6.5','museum','-6,-17,1.5;1,-6,1.4;38|2,-18,1.4;5,-9,1;38',s='boat fire sea',rec=1)
def _(f):
    k=V.io((f.t-1.6)/6); f.thing('boat',(2+18*max(0,f.t-4.6)/5,-9.2-2*k*k,-.45),70 if 0 else 82,-3); f.who('robber2',stand(f.t,1),(2+18*max(0,f.t-4.6)/5,-8.9-2*k*k,-.2),82,shadow=0)
    if f.t<4.4: f.path('robber1',((0,.2,0),(1.8,-6.8,0)),0,2.4,run=1); f.path('runner',((.8,.8,0),(2.4,-6.8,0)),.5,2.4,run=1,s=.4)
    f.car('car_red',(-11,-3.2,0),70,head=0); f.fire((-11,-3.2,1.),2.6,3); f.smoke((-11,-3.2,1.8),f.t+4,18,1.4,.7,1.5,(.08,.07,.065),4.5)
@sh('f113','resort','-12,-18,5;2,1,2;36|-7,-17,3.6;2,1,1.8;35',s='sea cicada',loc=('DOMINICAN REPUBLIC','JANUARY 2010'),rec=1)
def _(f): f.path('accused2',((9,-2.4,0),(1.8,-2.2,0)),0,.95)
@sh('f113@2','resort','-3.4,-8.4,1.9;1.6,-2,1.2;36|-2.6,-7.6,1.7;1.6,-2,1.2;34',s='foot cicada',rec=1)
def _(f):
    f.who('accused2',stand(f.t,1,hl=(.36,-.12,1.48),hR=(-.36,-.12,1.48)) if f.t>2.2 else walk(f.t,.9),(1.8,-2.2,0) if f.t>2.2 else (1.8+.9*(2.2-f.t),-2.2,0),-90)
    for i,(a,b) in enumerate((((-3,-4.6),(.6,-3.3)),((5,-5),(3,-3.3)),((5.6,1),(3,-1.1)),((-2,1),(.5,-1.)))): f.path('swat',((*a,0),(*b,0)),.4+i*.15,2.4,run=1,s=i*.3,after=lambda t,i=i:stand(t,i,hl=(.12,-.42,1.25),hR=(-.08,-.34,1.22)))
@sh('f114','ops','-.4,-1.2,1.9;.6,3.1,1.8;46|-.2,-1,1.9;.6,3.1,1.8;44',s='low',dim=.5)
def _(f): f.draw(lambda o:V.big(o,f.t,'10','PEOPLE CHARGED',t0=.2,t1=f.T-.1,y=600,z=260))
@sh('f201','facade','-16,-19,3;0,0,4.4;38|-11,-20,2.4;0,0,4.6;37',s='city birds',loc=('THE TRIAL','2 AUGUST 2010'))
def _(f): f.path('civ1',((-10,-8,0),(6,-7.4,0)),0,1.2); f.path('civ2',((9,-9,0),(-6,-8.4,0)),.3,1.1,s=.5)
@sh('f201@2','facade','-24,-14,17;0,4,8;34|-18,-16,18;0,4,8;34',s='wind rotorfar')
def _(f): f.draw(lambda o:V.call(o,f.t,f.P((3,5,9.6)),'A FLAT ROOF','ILLUSTRATIVE BUILDING',150,-110,2.,f.T))
def courtfill(f,wit=None,spk=None):
    for i in range(5): f.who(('judge','civ2','civ1','civ3','staff1')[(i+3)%5] if i!=2 else 'judge',sittable(f.t,i,h=.5,tz=.92,hy=8*wave(f.t*.3,i)),f.mk['j%d'%i],0,shadow=0)
    f.who('prosecutor',talk(f.t,1) if spk=='p' else sittable(f.t,1),f.mk['p1']+([.35,0,0] if spk=='p' else [0,0,0]),90,shadow=0); f.who('detectivef',sittable(f.t,2),f.mk['p2'],90,shadow=0)
    f.who('defence',talk(f.t,3) if spk=='d' else sittable(f.t,3),f.mk['a3']-([.35,0,0] if spk=='d' else [0,0,0]),-90,shadow=0)
    for i,n in enumerate(('planner','pilot','accused1')): f.who(n,sittable(f.t,i+5,hp=6),f.mk['a%d'%i],-90,shadow=0)
    if wit: f.who(wit,sit(f.t,9,hy=6*wave(f.t,2),hl=(.16,-.34,.72+.04*wave(f.t*2,1))),f.mk['witness'],180,shadow=0)
@sh('f202','court','-6,-12.4,6.6;0,.6,.9;36|-3,-12.4,5.2;0,.8,1.;35',s='court',rec=1,loc=('SECURE COURTROOM','POLICE HEADQUARTERS · BASEMENT'))
def _(f): courtfill(f)
@sh('f203','court','.4,-3.6,1.8;-4.2,3.4,1.7;38|-.6,-2.6,1.8;-4.3,3.6,1.7;34',s='court data',rec=1)
def _(f): courtfill(f)
@sh('f204','title','-3,-9,4.6;0,3,4.4;42|3,-9,4.8;0,3,4.4;42',s='data',dim=.2)
def _(f):
    for j,(z,c,n) in enumerate(((5.8,(1.9,.85,.3),'ROBBERY PHONES'),(3.4,(.5,1.6,1.7),'PERSONAL PHONES'))):
        P_=[np.array([-4.2+i*1.2,2.,z+.4*math.sin(i*1.7)]) for i in range(8)]; k=V.io((f.t-.4-j*1.2)/2.); m=max(2,int(8*k)); 
        if k>0: f.rib.append(dict(p=P_[:m],w=.014,c=tuple(np.array(c)*.6),m=3.)); [f.glow(p,.2,c) for p in P_[:m]]; f.draw(lambda o,q=P_[0],n=n,j=j:(lambda p:o.text(p[0],p[1]-54,n,BC,38,OR if j==0 else TL,V.io((f.t-.6-j*1.2)/.4)))(f.P(q)))
        if j: 
            for i in (1,3,4,6):
                u=V.io((f.t-f.at('f204@1')-1-i*.35)/.6); 
                if u>0: f.rib.append(dict(p=[P_[i],P_[i]+[0,0,2.4*u]],w=.012,c=(1.2,1.1,.9),m=3.))
@sh('f205','court','1.8,-3.4,1.6;0,-.9,1.1;32|1.4,-3.0,1.5;0,-.9,1.15;29',s='court',rec='RECONSTRUCTION · WORDS AS REPORTED FROM COURT')
def _(f): courtfill(f,'accused1'); f.draw(lambda o:V.loc(o,f.t,'“MAYBE SOMEONE WAS FOLLOWING ME”','CHARBEL CHARRO, IN COURT · TRANSLATED',1.4,f.T))
@sh('f206','court','-2.2,-3.2,1.6;0,-.8,1.1;32|-1.6,-3.2,1.5;0,-.8,1.15;29',s='court',rec='RECONSTRUCTION · AS REPORTED FROM COURT')
def _(f): courtfill(f,'planner')
@sh('f206@2','gravel','-2.6,-17.2,1.7;1.5,-9.6,1.9;43|-.3,-17.1,1.6;1.5,-9.6,1.9;40',s='low crane',dim=.8,focus=(.6,-13,1.3),dof=7,rec='ILLUSTRATION OF BOJOVIC’S EXPLANATION')
def _(f):
    f.who('pilotpol',crossed(f.t,1),(.6,-13,.02),-12); f.light((-2,-17,4),(1,.8,.55),36,1); f.x['dim']=1.3 
    sl=5.5+2.6*V.io(f.t/max(f.T,1)); f.thing('crane',(4.2,5.5,0),196+10*V.io(f.t/max(f.T,1)),B=lambda m:[m,m@T4(np.eye(3),np.array([sl,0,0.])),m]); f.light((1,-2,11),(1,.86,.62),60,1)
@sh('f207','court','2.6,-4.6,2.;0,-.6,1.1;34|1.9,-4.,1.7;0,-.7,1.12;31',s='court',rec='RECONSTRUCTION · AS REPORTED FROM COURT')
def _(f): courtfill(f,'accused2'); f.draw(lambda o:(V.loc(o,f.t,'SAFA KADHUM','ADMITTED BEING ONE OF THE MEN ON FILM',f.at('f207@1'),f.at('f207@2')) if f.t<f.at('f207@2') else V.loc(o,f.t,'HIS CLAIM: THE RIFLE DID NOT WORK','AND THAT HE EXPECTED NOBODY INSIDE',f.at('f207@2')+.2,f.T)))
@sh('f208','court','.6,-3.4,1.7;4.2,.8,1.3;34|1.4,-2.8,1.6;4.2,.9,1.35;31',s='court',who=('LEIF SILBERSKY','Defence lawyer for Alexander Eriksson'))
def _(f): courtfill(f,None,'d')
@sh('f209','field','-13.2,-18.2,1.35;-5.5,-4,5.6;46|-11.9,-17.0,1.5;-8.6,-5,6.0;45',focus=(-9,-5,7),dof=7,s='rotorfar birds',rec='ILLUSTRATION OF WITNESS ACCOUNT')
def _(f): flyover(f,(14,4,11),(-12.5,-3.4,8.1)); f.who('staff2',stand(f.t,1,hp=-26,hy=-10+26*V.io(f.t/f.T)),(-10.3,-13.6,0),150); f.light((-13,-16,4),(1,.80,.55),22,1)
@sh('f209@3','court','-3.4,-2.4,1.7;4.4,.6,1.2;36|-2.8,-2.0,1.65;4.4,.6,1.2;33',s='court',rec=1)
def _(f): courtfill(f,'staff2','d')
@sh('f210','court','-1.6,-6.6,3.;0,2.6,1.2;38|-1,-6,2.7;0,2.6,1.2;36',s='court paper',rec=1)
def _(f): courtfill(f,None,'d'); f.draw(lambda o:V.loc(o,f.t,'DEFENCE: NOT DISCLOSED','THE SEVENTEEN-YEAR-OLD’S STATEMENT',.4,f.T))
@sh('f211','evwall','.9,-1.2,1.7;-.2,.9,.8;36|.3,-.9,1.6;-.2,.9,.8;33',s='paper',dim=.7)
def _(f): f.draw(lambda o:V.sheet(o,f.t,'LOGBOOK',['Aircraft: Bell 206','~','~','Eriksson, last flight in this aircraft:','Summer 2008','~','~'],x=1080,y=150,w=690,h=760,t0=.3,t1=f.at('f211@2') if len(CUES['f211'])>2 else f.T,hl=(4,)))
@sh('f211@2','court','3,-4.4,1.9;0,-.6,1.1;34|2.4,-4.,1.7;0,-.7,1.12;31',s='court',rec=1)
def _(f): courtfill(f,'civ2' if f.t<f.at('f211@3')+.1 else 'undercover','p')
@sh('f212','skepp','4.6,-8,2.0;0,.5,.95;30|2.8,-7,1.7;0,.5,1.0;28',s='sea low',rec=1,fo=.8)
def _(f): bench3(f); f.draw(lambda o:(V.call(o,f.t,f.P((.64,.45,1.45)),'ERIKSSON','“WIND POWER”',130,-130,f.at('f212@1'),f.T),V.call(o,f.t,f.P((0,.45,1.42)),'BOJOVIC','“HE WANTED TO BUY DRUGS”',-150,-150,f.at('f212@2'),f.T)))
@sh('f301','facade','-9,-15,2;0,-1,5;40|-7,-13,1.8;0,-1,5.4;40',s='low city')
def _(f): f.draw(lambda o:V.sheet(o,f.t,'SÖDERTÖRN DISTRICT COURT',['Judgment · 7 October 2010','~','~','263 pages','Unanimous','~','~','~'],t0=.4,t1=f.T-.1,hl=(3,4),ht=3.6))
SENT=[('Alexander Eriksson','AGGRAVATED ROBBERY',7),('Safa Kadhum','AGGRAVATED ROBBERY',7),('Charbel Charro','AIDING · SIM CARDS',5),('Mikael Södergran','AIDING · EXPLOSIVES',5),('Goran Bojovic','AIDING',3)]
def sentence(o,t,n,since=0.,k2=0.,t1=99,y0=250):
    a=V.win(t,0,t1,.3); o.text(180,y0-90,'DISTRICT COURT, OCTOBER 2010' if k2<=0 else 'COURT OF APPEAL, FEBRUARY 2011',BB,54,IV,a); up={0:8,1:8,4:4}
    for i in range(n):
        nm,ch,y=SENT[i]; b=a*(1. if i<n-1 or since<0 else V.io((t-since)/.45)); Y=y0+i*136; k=1. if i<n-1 or since<0 else V.ez((t-since-.2)/.9); yy=y+(up.get(i,y)-y)*k2; o.text(180,Y+34,nm,BC,50,IV,b); o.text(180,Y+70,ch,MO,22,TL,b)
        for j in range(8):
            X=820+j*104; o.rect(X,Y-2,92,64,(44,54,62),.6*b,5)
            if j<yy*k: o.rect(X,Y-2,92*min(1,yy*k-j),64,OR if j<y else (232,190,120),b,5)
        o.text(1700,Y+48,f'{int(round(yy))} YRS',BB,56,IV,b*k)
@sh('f302','court','-2.4,-6,2.4;1.4,1,1.;38|-1.6,-5.6,2.2;1.6,1,1.;36',s='court hit',dim=.2)
def _(f): courtfill(f); f.draw(lambda o:sentence(o,f.t,1,.5,t1=f.T))
@sh('f303','junction','-5,-7,1.6;3,-.6,.7;36|-4,-6.8,1.5;3.4,-.6,.7;34',s='low city')
def _(f): f.car('toyota',(1.6,-1.4,0),90); f.car('car_dark',(4.85,.8,0),8); f.draw(lambda o:V.loc(o,f.t,'THE ACCIDENT: STAGED','FINDING OF THE DISTRICT COURT',.5,f.T))
@sh('f304','court','-1.6,-5.6,2.2;1.6,1,1.;36|-1.4,-5.5,2.2;1.6,1,1.;36',s='court hit',dim=.2)
def _(f): courtfill(f); f.draw(lambda o:sentence(o,f.t,2,.1,t1=99))
@sh('f305','court','-1.4,-5.5,2.2;1.6,1,1.;36|-1.0,-5.4,2.2;1.6,1,1.;36',s='court hit',dim=.2)
def _(f): courtfill(f); f.draw(lambda o:sentence(o,f.t,3 if f.t<2.2 else 4,.2 if f.t<2.2 else 2.2))
@sh('f306','court','-1.0,-5.4,2.2;1.6,1,1.;36|-.6,-5.3,2.2;1.6,1,1.;36',s='court hit',dim=.2)
def _(f): courtfill(f); f.draw(lambda o:sentence(o,f.t,5,.2))
@sh('f307','court','2.8,-5.8,2.4;4.6,.2,1.;36|2.2,-5.4,2.2;4.6,.2,1.;34',s='court')
def _(f): courtfill(f); f.draw(lambda o:V.bullets(o,f.t,['Arranged the false accident:  2 years','Protecting a criminal:  1 year'],[.3,f.at('f307@1')],y=780,z=48,t1=f.T-.1))
@sh('f308','evwall','3,-2.6,2.;.6,2.5,1.8;40|1.6,-2.4,1.9;1.2,2.5,1.8;38',s='room low')
def _(f): f.draw(lambda o:V.bullets(o,f.t,['Spikes:  two men acquitted','Boxes at Myttinge:  one man acquitted','Those parts of the plan:  still nobody'],[f.at('f308@1'),f.at('f308@1')+2.6,f.at('f308@3')],x=130,y=700,z=50,t1=f.T-.1))
@sh('f309','facade','12,-17,2.4;0,0,5;38|8,-17,2;0,0,5.2;37',s='low city',dim=.42)
def _(f): f.draw(lambda o:sentence(o,f.t,5,-1,V.io((f.t-f.at('f309@1')-4)/2.6)))
cut('f310','facade','-3,-14,1.4;0,0,6;44|-2.4,-11,1.4;0,0,7;44',s='low wind',fo=1.2,loc=('SUPREME COURT','LEAVE TO APPEAL REFUSED · SUMMER 2011'))
# =============================== ACT 7
sh('CH7','title','18,-12,6;13,4,.5;36|15,-12,5;12,4,.5;36',CH('PART SIX','THE AFTERMATH','Six witnesses, a review, and a missing fortune'),s='chapter',fi=.6,fo=.6)
cut('g101','facade','10,-14,2;1,0,4.6;36|9,-14,2;1,0,4.6;35',s='wind low')
@sh('g102','office','2.0,-3.4,1.7;-.8,.4,1.05;36|1.4,-3,1.6;-.8,.4,1.05;34',s='room paper tick',rec=1)
def _(f): f.who('defence',sittable(f.t,1,h=.5,tz=.79,hp=12),(-1,1.4,0),0,shadow=0); f.who('detectivef',sit(f.t,2),(-.3,-.62,0),165,shadow=0)
def tl2(o,f,late=0.):
    x0,x1,y=260,1660,560; X=lambda h:x0+(x1-x0)*(h-6.)/(7.25-6.); a=V.win(f.t,.2,99); o.dim(.55*a); o.line(x0,y,x1,y,GR,a,3)
    for q,l in((6.,'06:00'),(6.25,'06:15'),(6.5,'06:30'),(6.75,'06:45'),(7.,'07:00'),(7.25,'07:15')): o.line(X(q),y-10,X(q),y+10,GR,a,2); o.text(X(q),y+52,l,MO,26,GR,a,'c')
    return X,y,a
@sh('g103','field','-24,-20,7;-2,-1,1;36|-18,-22,6;-2,-1,1;35',s='birds data')
def _(f):
    f.heli((-2,-1,.05),35,0,0,0,light=0,shadow=.02)
    def g(o):
        X,y,a=tl2(o,f); b=V.io((f.t-2.6)/.5); o.circ(X(6.25),y,15,OR,b); o.text(X(6.25),y-90,'HELICOPTER LANDS',BC,42,IV,b,'c'); o.text(X(6.25),y-50,'AS SAID AT TRIAL',MO,22,OR,b,'c'); q=f.at('g103@1'); c=V.io((f.t-q-1)/.5); o.circ(X(6.83),y,15,IV,c); o.text(X(6.83),y-90,'FILMED AT THE RESTAURANT',BC,42,IV,c,'c'); o.text(X(6.83),y-50,'ABOUT 06:50',MO,22,OR,c,'c')
        k=V.io((f.t-f.at('g103@2'))/1.4); o.line(X(6.25),y+110,X(6.25)+(X(6.83)-X(6.25))*k,y+110,OR,k,6); o.text((X(6.25)+X(6.83))/2,y+170,'TIME TO WALK',BC,44,IV,k,'c')
    f.draw(g)
@sh('g104','field','-18,-22,6;-2,-1,1;35|-13,-23,5;-2,-1,1.2;34',s='birds data')
def _(f):
    f.heli((-2,-1,.05+1.5*V.io(f.t/6)),35,0,0,0 if f.t<.1 else .6,light=0,shadow=.02)
    def g(o):
        X,y,a=tl2(o,f); o.circ(X(6.83),y,15,IV,a); o.text(X(6.83),y-90,'FILMED AT THE RESTAURANT',BC,42,IV,a,'c'); o.text(X(6.83),y-50,'ABOUT 06:50',MO,22,OR,a,'c'); k=V.io((f.t-f.at('g104@1'))/2.2); x=X(6.25+.75*k); o.circ(x,y,15,OR,a); o.text(x,y+130,'HELICOPTER LANDS',BC,42,IV,a,'c'); o.text(x,y+170,'AS SAID AT TRIAL' if k<.4 else 'SIX DEFENCE WITNESSES: AROUND 07:00',MO,22,OR,a,'c')
    f.draw(g)
@sh('g105','burger','4.0,2.2,2.55;2.55,.6,1.2;40|4.0,2.2,2.55;2.55,.6,1.25;36',s='rotorfar room low',sat=.35,vig=1.1,hand=0,rec=1)
def _(f): f.who('pilot',phone(f.t,1),(2.6,.62,0),165); f.who('civ1',stand(f.t,3),(1.5,2.4,0),20)
@sh('g106','office','-2.8,-1.6,1.8;-.8,.6,.85;34|-2.4,-1.2,1.6;-.8,.6,.85;31',s='paper room',dim=.8)
def _(f): f.draw(lambda o:V.tline(o,f.t,[('SUMMER 2012','Investigation\nreopened'),('17 OCTOBER 2012','Closed again:\nnot enough weight')],t0=.4,y=430,x0=620,x1=1420,dt=max(1.,f.at('g106@1')-.6)))
@sh('g107','facade','-3.4,-9,1.3;0,.5,3.6;42|-2.4,-7.4,1.3;0,.5,3.6;40',s='low wind')
def _(f): f.draw(lambda o:V.sheet(o,f.t,'SUPREME COURT',['16 October 2013','~','Application for a new trial','~','~','No grounds found'],x=1130,y=200,w=640,h=640,t0=.4,t1=f.T-.1,hl=(5,),ht=f.at('g107@1')+2,stamp='REFUSED' if f.t>f.at('g107@1')+2.5 else ''))
@sh('g108','norrtalje','-7,-19,1.8;-1.4,-10.6,1.4;32|-10,-22,2.4;-1.2,-10,1.6;32',s='wind low',fo=1.2)
def _(f): f.heli((1.4,-8.4,.07),50,0,0,0,light=0,shadow=.05); f.who('pilot',stand(f.t,1),(-1.7,-11.4,.03),150); f.x['dim']=1.2
@sh('g201','station','-13,-12,2.4;-4,-5,1.6;38|-12.4,-12,2.3;-4,-5,1.6;37',s='wind')
def _(f): cmdpost(f)
@sh('g202','ops','-2.8,-4.4,2.2;.3,1.6,1.2;40|-1.8,-3.6,1.9;.5,1.8,1.25;38',s='room paper',dim=.75)
def _(f): f.draw(lambda o:V.sheet(o,f.t,'POLICE REVIEW',['National Police Board','October 2011','~','~','A warning was received','It was shared with too few','~','~'],t0=.4,t1=f.T-.1,hl=(4,5),ht=f.at('g202@2') if len(CUES['g202'])>2 else 6))
@sh('g203','evwall','-1.2,-3.4,2;0,2.5,1.7;42|-.6,-3,1.9;0,2.5,1.7;40',s='room low',dim=.6)
def _(f): f.draw(lambda o:V.quote(o,f.t,'“We shared it with too few”','HEAD OF THE NATIONAL CRIME POLICE, 2011 · TRANSLATED',f.at('g203@2')-.1,f.T,x=460,y=470,w=1100,z=86))
@sh('g204','depot','-35,-20.6,2.8;-14,-14,1.6;38|-33,-20.4,2.4;-16,-14.4,1.6;37',s='rotorfar engine city',rec=1)
def _(f):
    k=V.io((f.t-f.at('g204@1'))/6); f.car('policevan',(-14-14*k,-17.,0),-92,blue=.7); f.car('police',(-6,-14,0),94,blue=1)
    for i in range(4): f.who('swat',stand(f.t,i,hl=(.16,-.30,1.12),hR=(-.12,-.22,1.05)),(-10.5+i*.9,-13.0,0),160,prop=('rifle','r',(.12,-.08,.04),0,8)) if f.t<f.at('g204@1') else None
cut('g205','depotdawn','36,-19,8;4,-7,7;40|32,-20.6,6;4,-7,7.6;40',s='city birds')
@sh('g206','depotdawn','-20,-17,18.6;-6,-1,14.6;36|-16,-16,17;-6,-1,14.6;36',s='wind low')
def _(f):
    k=V.io((f.t-.6)/2.4); P_=[(-16.4,-8.4),(1.6,-8.4),(1.6,8.4),(-16.4,8.4),(-16.4,-8.4)]
    for a,b in zip(P_[:-1],P_[1:]):
        a,b=np.array(a),np.array(b); L_=np.linalg.norm(b-a)
        for z in (.4,.8,1.2,1.6,2.0): 
            if z<=2.0*k: q=a+(b-a)*1.; f.rib.append(dict(p=[(*a,13.9+z),(*q,13.9+z)],w=.012,c=(.34,.37,.40),m=3.))
        n=int(L_/2.4)
        for i in range(n+1): q=a+(b-a)*i/n; f.rib.append(dict(p=[(*q,13.6),(*q,13.6+2.4*k)],w=.03,c=(.20,.22,.25),m=3.))
        if k>.9: f.rib.append(dict(p=[(*(a+(b-a)*t),16.1+.16*math.sin(t*L_*5)) for t in np.linspace(0,1,220)],w=.014,c=(.42,.45,.48),m=3.))
@sh('g301','cash','3.4,-4.6,1.8;2.6,0,.2;32|3.2,-4.2,1.6;2.6,0,.2;31',s='low')
def _(f): f.grp('taken',1,(4.1,0,0)); f.grp('rest',0); f.light((3.4,-2,2.2),(1,.85,.62),6,1)
@sh('g302','cash','.8,-4.6,2.0;2.4,0,.3;34|1.6,-4.4,1.8;2.5,0,.25;33',s='low tick')
def _(f): a=1-V.io((f.t-f.at('g302@1')+.2)/2.4); f.grp('taken',a,(4.1,0,0)); f.grp('rest',0); f.light((3.4,-2,2.2),(1,.85,.62),6,1); f.draw(lambda o:V.big(o,f.t,'< 100 000','KRONOR REPORTED RECOVERED',t0=f.at('g302@1')+1.6,t1=f.T-.1,x=960,y=520,z=170))
@sh('g303','cash','-.6,-6.6,2.6;1.4,0,.3;34|.2,-6.4,2.4;1.6,0,.3;33',s='low')
def _(f): f.grp('taken',0); f.grp('rest',0); f.draw(lambda o:V.bars(o,f.t,[('TAKEN',39000000,OR),('DAMAGES ORDERED TO G4S (CLOSE TO)',10000000,TE)],t0=.3,x=300,y=420,w=1300,h=110,gap=100,title='KRONOR'))
@sh('g304','office','-2.7,-2.0,1.7;-1,1.3,1.1;32|-2.2,-1.6,1.5;-1,1.35,1.1;29',s='room',rec=1)
def _(f): f.who('prosecutor',sittable(f.t,1,h=.5,tz=.79,hy=10),(-1,1.4,0),0,shadow=0)
@sh('g304@1','maptable','-6,-3,2.6;0,0,.3;42|-5,-5,3.4;.4,.2,.3;42',s='map low')
def _(f):
    r=np.random.default_rng(6); 
    for i in range(9): a=i*.7; p=np.array([9*math.cos(a),9*math.sin(a),.3]); u=V.io((f.t-.6-i*.7)/3.); f.route('depot',p,u,.32,(1.1,.48,.16),.011); 
@sh('g305','cash','2.6,-3.,1.0;2.6,0,.2;30|2.6,-3.3,1.1;2.6,0,.2;30',s='low',fo=1.4)
def _(f): f.grp('rest',0); f.grp('taken',1-V.io((f.t-3.2)/2.4),(4.1,0,0)); f.light((3.4,-2,2.2),(1,.85,.62),6,1)
# =============================== ACT 8
sh('CH8','title','-18,-11,6;-12,2,.5;36|-15,-12,5;-11,2,.5;36',CH('PART SEVEN','THE FINAL QUESTIONS','What the evidence can and cannot answer'),s='chapter',fi=.6,fo=.6)
@sh('h101','evwall','-3,-3.2,2.1;0,2.5,1.75;42|-1.6,-2.8,1.95;0,2.5,1.75;41',s='room')
def _(f): f.who('detective',crossed(f.t,1),(1.4,1.2,0),170)
@sh('h102','depotcut','-30,-42,8;-2,0,7;33|-22,-34,25;-6,0,12;33',s='low')
def _(f): opened(f,V.io((f.t-1)/3)); f.light((-7,0,16),(.6,.8,1.),40*V.io((f.t-f.at('h102@3'))/1.),1); f.draw(lambda o:(V.call(o,f.t,f.P((13,-9,2)),'STRONG DOORS','',120,70,f.at('h102@1'),f.T,GR),V.call(o,f.t,f.P((-16,-9,7)),'STRONG WALLS','',-90,-70,f.at('h102@2'),f.T,GR),V.call(o,f.t,f.P((-7,0,17.8)),'GLASS','',150,-80,f.at('h102@3')+.8,f.T,z=50)))
@sh('h103','lab','.2,-1.8,1.6;1.2,.1,.98;32|.6,-1.5,1.5;1.3,.1,.98;29',s='tick beep',dof=15)
def _(f): f.draw(lambda o:V.big(o,f.t,'30 MIN','BOUGHT WITH TWO TOOLBOXES AND SOME CHAIN',t0=f.at('h103@2')+2.6,t1=f.T-.1,x=720,y=420,z=170))
@sh('h104','lab','-1.9,-1.4,1.5;-1,.1,.93;30|1.1,-1.4,1.45;.5,.1,.93;29',s='room shimmer',dof=16)
def _(f): f.draw(lambda o:[V.call(o,f.t,f.P(p),n,'',dx,dy,q,min(q+2.6,f.T),z=40) for n,p,dx,dy,q in (('A CABLE TIE',(-.86,.12,.92),110,-120,f.at('h104@1')),('A RECEIPT',(.45,.14,.91),110,-120,f.at('h104@2')))])
@sh('h104@3','depotcut','-10.2,-4.5,7.35;-9.28,-3.6,7.0;25|-10.1,-4.4,7.3;-9.28,-3.6,7.0;23',s='drip',dof=16)
def _(f):
    opened(f); ladders(f); f.light((-10.4,-4.4,8.2),(1,.86,.68),3.4,.3)
    blood(f)
@sh('h104@4','facade','3.4,-10.8,1.3;1,-5.8,.65;24|3.2,-10.5,1.2;1.0,-5.9,.62;23',s='tick',dof=17)
def _(f): f.car('peugeot',(1.0,-4.4,0),0,head=0)
@sh('h105','title','-3,-9,5;0,3,4.6;42|0,-6,4.6;0,3,4.6;38',s='data low',dim=.2,fo=.8)
def _(f): net(f,f.t,1,1-.95*V.io((f.t-3)/4))
cut('h201','title','0,-18,9;0,3,.5;40|0,-17,8.6;0,3,.5;40',s='low')
@sh('h202','depot','-15.4,-10.4,15.4;-9,-4.6,14.6;38|-14.6,-10.6,15.2;-9,-4.8,14.7;36',s='wind low',rec=1)
def _(f):
    P_=((-10.6,-5.6),(-9,-5.2),(-7.4,-5.7)); f.light((-12,-9,16),(1,.85,.65),14,1)
    for i,(n,p) in enumerate(zip(('robber1','robber2','runner'),P_)): f.who(n,stand(f.t,i),(*p,13.62),-28,a=1 if i==0 else .38 if f.t>2.4 else 1.)
    f.draw(lambda o:[V.call(o,f.t,f.P((*p,15.5)),t,'',dx,-110,q,f.T,c,z=36) for p,t,dx,q,c in ((P_[0],'IDENTIFIED IN COURT',-60,2.4,OR),(P_[1],'?',40,3.2,GR),(P_[2],'?',60,3.5,GR))])
@sh('h203','depot','14,-21.4,1.3;22,-13.6,.5;38|15,-21.2,1.2;22.4,-13.6,.5;37',s='low',rec=1)
def _(f): spikes(f,23.4,-14.6,7,3); f.who('runner',crouch(f.t,1),(26.4,-14.0,0),-60,a=.5)
@sh('h203@1','myttinge','-9,-6,1.4;-4.2,3.4,.9;34|-8.4,-5,1.3;-4.2,3.6,.9;32',s='beep low',rec=1)
def _(f): f.box((-4.2,3.1,.03),10); f.box((-5.2,3.0,.03),-8); f.who('runner',stand(f.t,2),(-6.2,3.8,.03),140,a=.5)
@sh('h203@2','kanaan','-14,-24,1.8;-6,-14,.8;36|-12,-24,1.6;-6,-14,.8;34',s='sea low',rec=1)
def _(f): f.thing('boat',(-3.6,-14.4,-.32+.04*math.sin(f.t*1.4)),170,0,2*math.sin(f.t)); f.who('runner',stand(f.t,3),(-6,-14.6,.14),160,a=.5)
@sh('h204','depotcut','-4,-12.6,8.4;-9.4,-2.9,8.4;34|-6,-10.6,7.9;-9.5,-2.9,7.8;31',s='low tick')
def _(f):
    opened(f); ladders(f); f.light((-10.4,-5,10),(1,.86,.68),9,.5)
@sh('h204@1','counting','-6.4,-8,3.6;.8,.4,.8;36|-5,-8,3.2;.8,.4,.8;35',s='room low',rec=1)
def _(f): f.x['dim']=.55; f.who('detective',sit(f.t,1,h=.5),(-1.8,-2.85,0),150,shadow=0); f.who('staff1',sit(f.t,2,h=.5,hp=12),(-.6,-2.95,0),-150,shadow=0); f.draw(lambda o:V.loc(o,f.t,'NO SOURCE EVER PUBLICLY IDENTIFIED','',f.at('h204@3') if len(CUES['h204'])>3 else 5,f.T))
@sh('h205','counting','.6,-4.2,1.8;5.1,1.6,.8;36|2.4,-2.2,1.4;5.2,1.7,.75;32',s='heart room',rec=1,fo=1.4,dof=13)
def _(f):
    f.x['dim']=.42; f.x['tint']=(1.,.86,.78); q=.5+.5*math.sin(f.t*5); f.light((-6.1,-.6,2.7),RED,10*q,.4); f.light((4.4,.4,2.4),(1,.8,.6),2.2,.4)
    for i,(n,x,y,a) in enumerate((('staff1',4.5,2.0,-30),('staff2',5.2,2.25,-20),('staff4',5.9,1.6,-60),('staff3',5.0,1.55,-40),('staff1',5.7,2.4,-30))): f.who(n,crouch(f.t*.5,i) if i%3 else dict(crouch(f.t*.5,i),hl=(.12,-.22,1.0),hR=(-.12,-.2,1.02),hp=20),(x,y,0),a)
cut('h301','depotdawn','-56,-58,40;0,-4,6;27|-50,-60,37;0,-4,6;27',s='birds city')
@sh('h302','citydawn','44,-70,24;0,0,6;34|30,-74,20;0,0,6;34',s='birds city')
def _(f): 0
@sh('h303','kanaan','-26,-26,3;-4,-6,0;36|-18,-28,1.4;-2,-8,-.1;36',s='sea wind')
def _(f): 0
@sh('h304','depotcut','-13,-14,11;-8.8,-2.6,9.6;36|-11.6,-11,9.4;-9.2,-2.8,8.6;34',s='low tension')
def _(f): opened(f); ladders(f); f.light((-10.4,-5,11),(.7,.85,1.),12,.5)
@sh('h305','depotcut','-11.6,-11,9.4;-9.2,-2.8,8.6;34|-11.2,-10,10.4;-9.2,-2.8,10.2;33',s='low',fo=2.4)
def _(f): opened(f); ladders(f); f.light((-10.4,-5,11),(.7,.85,1.),12,.5)
@sh('OUTRO','title','4,-19,11;2,2,.6;38|-14,-17,6;-8,1,.4;38',s='title',fi=1.4,fo=3.)
def _(f):
    k=V.io((f.t-.3)/16); xs=np.linspace(-22,-22+1.9*23*(1-.0*k),160); f.rib.append(dict(p=[(x,3*math.sin(x*.22),.16) for x in xs],w=.05,c=(1.6,.72,.24),m=3.)); hx=-22+43.7*((f.t*.05)%1); f.glow((hx,3*math.sin(hx*.22),.2),1.1,(2.6,1.2,.45))
    def g(o):
        a=V.win(f.t,.8,26.6,1.,1.2); o.dim(.42*a); V.wordmark(o,480,250,84,a); w=o.tw('AFTERTRACE',BB,84,84*.16); q=V.ez((f.t-1.1)/1.4); o.line(480-w/2,284,480-w/2+w*q,284,OR,a,5); o.circ(480-w/2+w*q,284,8,OR,a); o.text(480,330,'EVERY STORY LEAVES A TRAIL.',MO,22,IV,a*V.io((f.t-1.8)/.6),'c',sp=3)
        b=a*V.io((f.t-3)/.8); o.text(1000,236,'NEXT',MO,26,OR,b,sp=4); o.rect(1000,270,760,428,(8,12,16),.55*b,14); o.rect(1000,270,760,428,IV,b*.8,14,3); o.text(1380,500,'WATCH THE NEXT TRAIL',BC,48,IV,b,'c',sp=2)
        o.rect(196,420,568,320,(8,12,16),.55*b,14); o.rect(196,420,568,320,IV,b*.8,14,3); o.text(480,594,'SUBSCRIBE',BC,48,IV,b,'c',sp=2)
        c=a*V.io((f.t-5)/.8); S=['Sources: Atavist Magazine · SVT Nyheter · Göteborgs-Posten · TT / Ystads Allehanda · Realtid · The Local','Map data © OpenStreetMap contributors. All scenes are illustrative miniatures; figures are not likenesses.','Alexander Eriksson has always maintained his innocence. Full source list in the description.']
        for i,l in enumerate(S): o.text(960,850+i*44,l,BM,28,IV,c*.92,'c')
    f.draw(g)
