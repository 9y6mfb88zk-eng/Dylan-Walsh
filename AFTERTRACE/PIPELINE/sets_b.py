from lib import *
from sets_a import studio as _st, forest, ground, grasses, NIGHT, DAWN, DAY
SETS={}
def reg(f): SETS[f.__name__]=f; return f
IM='/root/at/img/'
def pic(n,w=480,h=270):
    f=IM+n+'.png'
    if os.path.exists(f): return Image.open(f).convert('RGBA').resize((w,h))
    im=Image.new('RGBA',(w,h),'#16323b'); d=ImageDraw.Draw(im)
    for i in range(0,h,18): d.line((0,i,w,i),fill='#1f4650')
    return im
def rows(w,h,n=16,seed=0,fg='#9fd0dc',bg='#0e2229'):
    im=Image.new('RGBA',(w,h),bg);d=ImageDraw.Draw(im);r=random.Random(seed);f=font('ibm-plex-mono-500',max(8,h//n-3))
    for i in range(n): d.text((10,6+i*(h-10)/n),f'{r.randint(0,23):02}:{r.randint(0,59):02}:{r.randint(0,59):02}  070-{r.randint(0,999):03}-••-••   MAST {r.randint(100,999)}  {r.randint(1,240):>4}s',font=f,fill=fg if r.random()<.9 else '#D18B52')
    return im
def doc(w=300,h=420,t='',seed=0,lines=18,img=None):
    im=Image.new('RGBA',(w,h),'#ece3cf');d=ImageDraw.Draw(im);r=random.Random(seed);y=26
    if t: d.text((22,y),t,font=font('barlow-condensed-700',30),fill='#1b2026'); y+=50
    if img is not None: im.paste(img.resize((w-44,int((w-44)*.62))),(22,y)); y+=int((w-44)*.62)+16
    while y<h-24: d.line((22,y,22+(w-44)*r.uniform(.55,1),y),fill='#8d867a',width=3); y+=17
    return im
def interior(name,w,d,h,floor,wall,size=3072,spp=80,world=(.02,.028,.038),walls='nwe',ceil=None):
    s=Set(name,size,spp,world=world); studio(s,-.25,120); room(s,w,d,h,floor,wall,ceil,walls); s.box(0,h*0,-.25-.001,.1,.1,.001,'black'); 
    for a in(-1,1): s.box(a*(w/2+.09),0,h,.20,d+.36,.06,'black') if ('e' if a>0 else 'w') in walls else 0
    if 'n' in walls: s.box(0,d/2+.09,h,w+.4,.20,.06,'black')
    s.probes(-w/2+.4,-d/2+.3,.4,w/2-.4,d/2-.4,h-.4,6,5,3); return s
@reg
def counting():
    rng=random.Random(8); s=interior('counting',13,8.4,3.3,'lino','wallg',4096)
    for i in range(3):
        for j in range(2):
            if i==2 and j==1: continue
            x,y=-1.2+i*2.9,-1.9+j*2.7
            with s.at(x,y):
                s.box(0,0,.74,2.4,1.05,.05,'steel',bot=True); s.box(0,0,.1,2.2,.05,.64,'panelg')
                for a in(-1,1): s.box(a*1.12,0,0,.06,.95,.74,'dsteel')
                for a in(-.62,.5):
                    s.box(a,.12,.79,.46,.42,.30,'plgrey',b=.05); s.box(a,-.10,.92,.32,.06,.12,'black'); s.quad((a-.12,-.092,1.02),(a+.12,-.092,1.02),(a+.12,-.06,1.075),(a-.12,-.06,1.075),'screen'); s.box(a,-.22,.79,.24,.18,.02,'dsteel'); s.box(a,-.22,.81,.16,.075,.05,'money')
                    for k in range(4): s.box(a+.33+rng.uniform(-.02,.02),-.33+k*.17,.79,.155,.075,.03+.05*rng.randint(0,3),'money' if k%2 else 'moneyr',r=rng.uniform(-6,6))
                ochair(s,-.6,-.95,180+rng.uniform(-20,20)); ochair(s,.55,-.95,170)
    # cages along back wall
    for i in range(6):
        x=-1.6+i*1.45
        with s.at(x,3.35):
            for a in(-.68,.68): s.box(a,0,0,.05,1.35,2.35,'dsteel')
            for z in(.05,1.18,2.3): s.box(0,-.66,z,1.36,.04,.05,'dsteel')
            with s.group('cage%d'%i,ghost=True):
                for k in range(13): s.box(-.62+k*.103,-.67,.1,.014,.014,2.2,'steel')
                for k in range(6): s.box(0,-.67,.3+k*.36,1.3,.012,.012,'steel')
            s.box(.55,-.71,1.12,.09,.05,.13,'gold')
            for k in range(3): s.box(0,.12,.12+k*.72,1.24,.95,.05,'dsteel')
            for k in range(3):
                for q in range(4): s.box(-.45+q*.30,.08+rng.uniform(-.1,.1),.17+k*.72,.27,.5,rng.uniform(.18,.5),'money' if rng.random()<.6 else 'moneyr',b=.015)
    # steel door west wall + bulletproof window
    with s.at(-6.42,-.6,0,90):
        s.box(0,0,0,1.7,.16,2.5,'dsteel')
        with s.group('door',ghost=False): s.box(0,-.12,.06,1.32,.12,2.26,'steel',b=.03); [s.box(q,-.2,1.0,.05,.05,.3,'gold') for q in(.45,)]; [s.cyl((q,-.19,z),(q,-.12-.0,z),.035,'dsteel',n=8) for q in(-.56,.56) for z in(.3,.8,1.3,1.8,2.1)]
    s.mark('door',-6.3,-.6,0); s.mark('corner',5.4,3.0-1.4,0); s.mark('lift',5.8,-2.6,0)
    with s.at(-6.44,-2.9,0,90): s.box(0,0,.95,1.5,.12,1.3,'dsteel'); s.box(0,-.05,1.05,1.3,.06,1.1,'glassl')
    with s.at(6.42,-2.6,0,-90): s.box(0,0,.5,1.1,.12,1.35,'dsteel'); s.box(0,-.05,.6,.9,.08,1.15,'black'); s.box(.68,-.05,1.2,.12,.04,.2,'steel'); s.box(.68,-.075,1.28,.04,.02,.04,'redled')
    for i in range(4):
        with s.at(-4.6+i*.62,3.6): s.box(0,0,0,.5,.5,.55,'plred',b=.03); s.box(0,0,.55,.42,.42,.12,'money')
    s.box(5.4,.6,0,.9,1.6,.9,'steel'); 
    for k in range(3): s.box(5.4,.15+k*.5,.9,.6,.36,.22,'sack',b=.08)
    s.box(-6.4,2.3,1.6,.06,.5,.5,'white'); s.cyl((-1,4.17,2.75),(-1,4.13,2.75),.17,'white',n=20)
    for x in(-3.6,0,3.6): tubes(s,x,0,3.25,2,2.2,0,120,gap=3.4)
    s.box(-6.35,-.6,2.75,.1,.3,.14,'redled') ; return s
@reg
def alarm():
    rng=random.Random(3); s=interior('alarm',7,5,3,'carpet','walld',2048,96)
    for i in range(3):
        for j in range(2): monitor(s,-1.75+i*1.75,2.38,1.15+j*.92,0,1.55,.82,pic(['cctv_roof','cctv_street','cctv_atrium','cctv_dock','cctv_pyramid','cctv_east'][j*3+i]),'screen',0)
    with s.at(0,.9): 
        s.box(0,0,.72,4.4,.95,.05,'panelb',bot=True); s.box(0,.42,0,4.3,.06,.72,'dsteel')
        for a in(-2.1,2.1): s.box(a,0,0,.08,.9,.72,'dsteel')
        for i in range(3): monitor(s,-1.3+i*1.3,.18,.77,0,.55,.34,rows(300,186,9,i)); s.box(-1.3+i*1.3,-.2,.77,.42,.15,.02,'black')
        s.box(.65,-.15,.77,.2,.18,.05,'black'); s.cyl((-.7,-.1,.77),(-.7,-.1,.87),.04,'white'); dlamp(s,2.0,.1,.77,200,e=30)
    ochair(s,-.6,.1,185); ochair(s,1.0,.05,165); s.mark('seat',-.6,.1,0); shelf(s,-3.3,.6,90,1.6,2.0,5,rng,'binders','dsteel'); s.box(3.2,1.8,0,.5,.7,1.8,'panelg'); 
    for i in range(8): s.box(2.94,1.55+(i%2)*.25,.9+(i//2)*.15,.02,.03,.03,'redled' if i==3 else 'screen')
    s.area(0,1.6,2.0,0,-1,.8,'#8ec6dc',70,3,1); s.area(-2.5,-1.5,2.9,-1,0,.6,'#ffcb94',45,.8); return s
def bench(s,x,y,r=0):
    with s.at(x,y,0,r):
        for i in range(3): s.box(0,-.14+i*.15,.43,2.2,.12,.045,'wood')
        for i in range(3): s.box(0,.24+i*.025,.56+i*.14,2.2,.035,.11,'wood')
        for a in(-.9,.9): s.box(a,0,0,.06,.45,.43,'black'); s.box(a,.26,.4,.06,.05,.55,'black')
@reg
def skepp():
    rng=random.Random(31); s=Set('skepp',4096,64,world=DAY,ws=.75); _st(s,-1.6)
    s.box(0,2.5,-1.2,34,11,1.2,'rock',top='paving'); s.box(0,10.5,-1.2,34,5,1.2,'earth',top='grass'); water(s,-17,-14,17,-3,-.55,5); s.box(0,-8.5,-1.6,34.6,11.6,.6,'plinth'); s.box(0,-2.9,0,34,.45,.18,'concretel')
    for i in range(9): s.cyl((-14+i*3.5,-2.6,.0),(-14+i*3.5,-2.6,.65),.13,'black',n=10,r1=.10)
    bench(s,0,.6,0); bench(s,-7.5,.6,0); bench(s,8,.6,0); s.mark('bench',0,.6,0)
    for x in(-11,-4,4.4,12): lamp(s,x,1.6,4.2,0,e=1,arm=.5,m='black')
    for i in range(11): tree(s,-15+i*3+rng.uniform(-.5,.5),6+rng.uniform(-.6,4),rng.uniform(5,7.5),rng)
    for (x,w,m) in((-10,9,'plastery'),(2,11,'plasterw'),(12.5,7,'plastero')): bldg(s,x,11.2,w,3.6,3,m,rng,roof='pitch',lit=0,cw=1.9,fh=2.8,sides='sew')
    # moored boat
    with s.at(-11,-6.2,-.5,8): s.box(0,0,0,6.4,2,.9,'white',b=.3); s.box(.4,0,.9,2.6,1.5,.9,'woodd',top='white'); s.box(.4,-.76,1.2,2.2,.02,.4,'wind'); s.cyl((-1.6,0,.9),(-1.6,0,5),.05,'woodd',n=6)
    with s.at(11.5,-7,-.5,-6): s.box(0,0,0,4.6,1.7,.75,'navy',b=.25); s.box(0,0,.75,1.6,1.2,.7,'white')
    s.sun(.55,.45,-.62,'#ffe0b8',4.2,1.2); s.probes(-14,-2,.4,14,7,3,8,4,2); return s
@reg
def ops():
    rng=random.Random(6); s=interior('ops',9,6.4,3.1,'carpet','wallo',3072)
    s.sign(0,3.19,.95,4.6,1.75,pic('regionmap',920,350),0,'paper'); s.box(0,3.17,.87,4.75,.05,.07,'woodd'); s.box(0,3.17,2.7,4.75,.05,.07,'woodd')
    for i in range(9): s.sign(-3.6+(i%3)*.42,3.185,1.1+(i//3)*.5,.34,.44,doc(204,264,seed=i,img=pic('surv%d'%(i%4),320,200) if i%2 else None),rng.uniform(-3,3)*0)
    for i in range(6): s.sign(2.75+(i%3)*.45,3.185,1.2+(i//3)*.6,.36,.5,doc(216,300,('KALL 27/8','PM','UPPDRAG','LOGG','SPANING','NOTIS')[i],i))
    for (x,y,r) in((-2.4,.6,0),(0,.6,0),(2.4,.6,0),(-1.3,-1.5,0),(1.3,-1.5,0)):
        desk(s,x,y,r,1.7,.8,'woodl',papers=5,rng=rng); monitor(s,x-.3,y+.2,.755,0,.52,.32,rows(260,160,8,int(x*10)+50)); s.box(x-.3,y-.12,.755,.42,.15,.02,'black'); ochair(s,x-.1,y-.75,180+rng.uniform(-25,25)); s.box(x+.5,y+.18,.755,.18,.2,.06,'black')
        s.cyl((x+.25,y+.1,.755),(x+.25,y+.1,.85),.038,rng.choice(('white','teal','red')),n=10)
    dlamp(s,-1.7,.85,.755,200,e=55); dlamp(s,3.05,.8,.755,160,e=55); dlamp(s,-.6,-1.25,.755,180,e=55)
    # tape recorder / listening gear
    with s.at(.55,.6,.755): s.box(0,.12,0,.5,.32,.14,'steel'); [s.cyl((q,.12,.14),(q,.12,.155),.09,'black',n=14) for q in(-.12,.12)]
    shelf(s,-4.3,.8,90,2.2,2.2,5,rng); shelf(s,4.3,-.2,-90,2.4,2.2,5,rng); s.box(4.15,2.3,0,.6,.8,1.35,'dsteel'); 
    s.mark('d1',-2.5,-.15,0); s.mark('d2',-.1,-.15,0); s.mark('d3',2.3,-.15,0); s.mark('map',.9,2.4,0)
    s.area(0,1.2,3.0,0,3.1,1.4,'#ffdcae',150,4,.3); s.area(3,-2.6,3.,0,0,.6,'#7fb1c8',90,1.4); tubes(s,0,-1.2,3.05,1,2.4,0,30); return s
def note(ls,w=200,h=200,bg='#e5c65a',fg='#23262a',z=44):
    im=Image.new('RGBA',(w,h),bg); d=ImageDraw.Draw(im); F=font('caveat-700',z); y=h/2-(len(ls)-1)*z*.45
    for l in ls: d.text((w/2,y),l,font=F,fill=fg,anchor='mm'); y+=z*.9
    return im
def hand(t,ls,w=300,h=420,bg='#e6dcc6',z=38):
    im=Image.new('RGBA',(w,h),bg); d=ImageDraw.Draw(im); d.text((w/2,34),t,font=font('caveat-700',z+8),fill='#1d2126',anchor='mm'); d.line((w*.2,60,w*.8,60),fill='#1d2126',width=3); y=92
    for l in ls: d.text((26,y),l,font=font('caveat-700',z),fill='#2a2e33',anchor='lm'); y+=z*1.02
    return im
def silh(k):
    im=Image.new('RGBA',(180,230),'#ded4bf'); d=ImageDraw.Draw(im); d.rectangle((9,9,171,192),fill='#5b6062'); d.ellipse((60,38,120,122),fill='#0d0f12'); d.rounded_rectangle((78,105,102,150),8,fill='#0d0f12'); d.rounded_rectangle((26,138,154,191),30,fill='#0d0f12'); d.rectangle((0,192,180,230),fill='#ded4bf'); d.text((90,210),'?',font=font('caveat-700',40),fill='#9b2a20',anchor='mm'); return im
@reg
def evwall():
    rng=random.Random(9); s=interior('evwall',7.6,5.4,3.2,'wood','brickd',4096,96,(.010,.013,.017)); Y=2.575
    s.box(0,2.62,.85,5.6,.06,2.0,'woodd'); s.quad((-2.72,2.585,.92),(2.72,2.585,.92),(2.72,2.585,2.78),(-2.72,2.585,2.78),'cork')
    for q in(-1,1): s.box(q*2.77,2.575,.85,.07,.05,2.0,'wood'); s.box(0,2.575,.82 if q<0 else 2.80,5.6,.05,.07,'wood')
    y=Y; s.sign(0,y,1.25,1.7,1.2,pic('regionmap2',850,600))
    def pin(x,z): s.cyl((x,y-.03,z),(x,y-.004,z),.014,'red',n=8)
    items=[(-2.35,2.05,'surv0','BÄNKEN'),(-1.65,2.15,'surv2','PEUGEOT'),(-2.3,1.35,'cctv_roof','TAKET'),(-1.55,1.35,'cctv_pyramid','PYRAMID'),(1.15,2.15,'ev_gps','GPS'),(1.85,2.1,'ev_ladder','STEGE'),(2.4,2.1,'ev_box','LÅDOR'),(1.2,1.35,'ev_receipt','KVITTO'),(1.95,1.3,'ev_glove','HANDSKAR'),(2.45,1.35,'surv1','MÖTET')]
    # small papers behind the numbered items, so the board reads as built up over months
    for k,(x,z,w,h,im) in enumerate([(-2.52,1.62,.24,.33,doc(210,290,seed=31)),(-1.98,1.76,.3,.4,doc(230,300,'PM',seed=32)),(-1.22,1.80,.27,.38,doc(210,300,seed=33)),(-1.93,1.02,.33,.3,doc(260,240,seed=34)),(-1.1,.98,.26,.24,doc(210,190,seed=35)),(.98,1.80,.24,.34,doc(210,290,seed=36)),(1.52,1.72,.3,.4,doc(230,300,seed=37)),(2.2,1.78,.28,.3,doc(230,240,seed=38)),(1.55,.96,.3,.32,doc(230,250,seed=39)),(-.62,2.48,.34,.26,doc(260,200,seed=40)),(.28,2.47,.34,.27,doc(260,200,seed=41)),(.78,2.46,.22,.28,doc(200,250,seed=42)),(-1.05,2.50,.24,.24,doc(200,200,seed=43)),(0.1,.95,.42,.27,doc(330,210,seed=44)),(.62,.95,.24,.28,doc(200,230,seed=45))]):
        s.sign(x,y-.001-.0003*k,z,w,h,im); pin(x,z+h-.02)
    for i,(x,z,p_,t) in enumerate(items):
        X=min(max(x,-2.38),2.38); im=Image.new('RGBA',(280,250),'#efe6d3'); im.paste(pic(p_,256,170),(12,12)); ImageDraw.Draw(im).text((140,214),t,font=font('caveat-700',38),fill='#22262b',anchor='mm'); s.sign(X,y-.009-.001*i,z,.56,.5,im); s.cyl((X,y-.04,z+.47),(X,y-.01,z+.47),.014,'red',n=8); s.mark('pin%d'%i,X,y-.045,z+.47)
    # handwritten notes: only facts that the film itself states
    for k,(x,z,l,c) in enumerate([(-2.02,2.52,['05:16'],'#e5c65a'),(-1.98,1.93,['VEM?'],'#e5c65a'),(1.48,2.55,['20 MIN'],'#e5c65a'),(-1.93,1.24,['39 MKR'],'#e08f86'),(1.58,1.86,['GPS?'],'#e5c65a'),(2.17,1.63,['DNA'],'#e08f86'),(.42,1.02,['KANAAN'],'#e5c65a'),(-.46,1.02,['MYTTINGE'],'#e5c65a'),(1.62,1.12,['VEM','KÖPTE?'],'#e5c65a'),(0,2.62,['22–23 SEP'],'#e5c65a')]):
        s.sign(x,y-.021-.0006*k,z,.17 if len(l[0])<7 else .21,.16,note(l,200 if len(l[0])<7 else 250,190,c,z=52)); pin(x,z+.145)
    # a row of unidentified silhouettes, never a likeness
    for i in range(4): s.sign(-1.42+i*.235,y-.012,.90,.2,.255,silh(i)); pin(-1.42+i*.235,1.14)
    # chalkboard, right of the board
    s.box(3.32,2.63,1.15,.86,.05,1.35,'woodd'); im=Image.new('RGBA',(400,640),'#141a1a'); d=ImageDraw.Draw(im); d.text((50,60),'LEDTRÅDAR',font=font('caveat-700',62),fill='#c9d2cc'); d.line((50,130,300,130),fill='#c9d2cc',width=3)
    for k,l in enumerate(('GPS','LÅDORNA','STEGARNA','SIM-KORT','PILOTEN')): d.text((50,165+k*82),'> '+l,font=font('caveat-700',56),fill='#aeb9b3')
    s.sign(3.32,2.60,1.2,.78,1.25,im)
    # desk against the board: lamp, typewriter, papers, books, fan
    s.box(.2,2.36,.0,5.4,.3,.70,'black'); s.box(.2,2.18,.70,5.5,.72,.05,'woodd',b=.01); s.box(-2.3,2.2,0,.5,.6,.7,'woodd'); s.box(2.7,2.2,0,.5,.6,.7,'woodd')
    for i in range(34): x=rng.uniform(-2.3,2.7); s.flat(x,rng.uniform(1.98,2.3),.752+i*.0011,.21,.29,doc(210,290,seed=i+60,img=pic('surv%d'%(i%4)) if i%5==0 else None),rng.uniform(-38,38))
    tx=.95; ty=.14; s.box(tx,2.08+ty,.79,.46,.34,.07,'black',b=.02); s.box(tx,2.16+ty,.86,.44,.18,.09,'black',b=.02); s.cyl((tx-.27,2.18+ty,.985),(tx+.27,2.18+ty,.985),.032,'dsteel',n=12); s.box(tx,2.19+ty,.98,.22,.012,.2,'paper')
    for r_ in range(4):
        for k in range(10): s.cyl((tx-.18+k*.038+r_*.009,1.93+ty+r_*.036,.855+r_*.012),(tx-.18+k*.038+r_*.009,1.93+ty+r_*.036,.872+r_*.012),.013,'ivory' if (k+r_)%9 else 'steel',n=7)
    for (x,n_) in((2.55,6),(-1.75,3)):
        z=.752
        for k in range(n_): h=rng.uniform(.03,.055); s.box(x+rng.uniform(-.02,.02),2.25,z,.24,.32,h,rng.choice(('paperb','teal','woodd','navy','red','paperb')),r=rng.uniform(-9,9)); z+=h
    dlamp(s,2.02,2.14,.752,200,e=95); s.cyl((-.62,2.05,.752),(-.62,2.05,.85),.042,'black',n=14); s.cyl((-.3,1.98,.752),(-.3,1.98,.775),.06,'glass',n=14)
    fx,fz=-2.42,1.05; s.cyl((fx,2.05,.752),(fx,2.05,.78),.12,'black',n=16); s.cyl((fx,2.05,.78),(fx,2.05,fz),.018,'dsteel'); s.cyl((fx,1.99,fz),(fx,2.1,fz),.05,'black',n=12)
    for q in(1.96,2.04):
        for rr in(.19,.125): s.tube([(fx+rr*math.cos(a*math.pi/12),q,fz+rr*math.sin(a*math.pi/12)) for a in range(25)],.0042,'dsteel',5)
        for a in range(18): s.tube([(fx,q-.012,fz),(fx+.19*math.cos(a*math.pi/9),q,fz+.19*math.sin(a*math.pi/9))],.0026,'dsteel',4)
    for a in range(4):
        with s.at(fx,2.0,fz): c,q=math.cos(a*math.pi/2+.4),math.sin(a*math.pi/2+.4); s.quad((c*.03-q*.03,.0,q*.03+c*.03),(c*.17-q*.07,.015,q*.17+c*.07),(c*.17+q*.05,-.015,q*.17-c*.05),(c*.03+q*.03,0,q*.03-c*.03),'steel')
    # reading desk in the foreground, used for the close paper shots
    desk(s,-.2,.9,0,1.9,.8,'woodd','woodd',0,rng)
    for i in range(12): s.flat(rng.uniform(-.95,.5),rng.uniform(.62,1.15),.757+i*.0012,.21,.29,doc(210,290,seed=i,img=pic('surv%d'%(i%4)) if i%3==0 else None),rng.uniform(-30,30))
    dlamp(s,-.95,1.15,.757,150,e=60); s.cyl((.45,.72,.757),(.45,.72,.85),.04,'white'); ochair(s,-.2,.05,170,'fabrico'); shelf(s,-3.62,.4,90,2.2,2.3,5,rng); s.box(3.35,.9,0,.6,1.5,1.3,'dsteel')
    for k in range(4): s.box(3.03,.55+.7*(k%2),.2+.55*(k//2),.03,.6,.45,'steel'); s.box(3.0,.55+.7*(k%2),.42+.55*(k//2),.03,.16,.03,'gold')
    s.box(3.35,.7,1.3,.4,.5,.28,'paperb'); s.box(3.35,1.3,1.3,.42,.4,.35,'paperb')
    for x,e in((-1.7,120),(.1,150),(1.8,135)): s.spot(x,1.35,3.05,x*1.02,2.55,1.75,'#ffb878',e,ang=80); s.cyl((x,1.3,3.0),(x,1.42,2.85),.05,'black',r1=.09,n=12)
    s.box(0,1.3,3.05,4.6,.05,.05,'black'); s.area(-3.4,-2,2.8,0,1,1,'#6fa3bd',34,1.2); s.mark('desk',-.2,.05,0); s.mark('board',1.0,1.2,0); return s
@reg
def office():
    rng=random.Random(12); s=interior('office',6.4,5,3,'wood','wallo',3072)
    # window on back wall showing grey dawn
    s.box(-1.4,2.47,.9,1.9,.1,1.6,'white'); s.quad((-2.28,2.41,.97),(-.52,2.41,.97),(-.52,2.41,2.43),(-2.28,2.41,2.43),'skyl'); s.box(-1.4,2.38,.95,.05,.05,1.5,'white'); s.box(-1.4,2.38,1.75,1.8,.05,.04,'white')
    for a in(-2.55,-.25): s.box(a,2.36,.4,.34,.1,2.3,'curtain',b=.04)
    s.box(-1,.55,.0,2.2,.9,.74,'woodd',top='wood'); s.box(-1,.55,.74,2.35,1.05,.045,'wood',b=.01); 
    for i in range(5): s.box(-1.8+rng.uniform(0,1.6),.45+rng.uniform(-.25,.3),.785,.22,.31,rng.uniform(.01,.09),rng.choice(('paper','paperb','teal')),r=rng.uniform(-20,20))
    dlamp(s,-.15,.8,.785,215,e=70); s.box(-1.75,.75,.785,.2,.2,.07,'black'); monitor(s,-1.95,.62,.785,150,.46,.30); ochair(s,-1,1.45,0,'black'); s.mark('seat',-1,1.42,0); s.mark('visitor',-.6,-.75,0)
    chair(s,-1.5,-.7,200,'fabrico','woodd',1); chair(s,-.2,-.7,160,'fabrico','woodd',1)
    s.box(2.35,2.15,0,1.4,.45,.55,'woodd'); monitor(s,2.35,2.1,.55,0,1.15,.66,pic('news_heli',460,264),'screen'); shelf(s,.95,2.3,0,1.1,2.3,6,rng); shelf(s,-3.05,.7,90,2.2,2.3,6,rng); s.box(.0,-.2,.002,4.4,3.2,.012,'carpetr'); s.mark('tv',2.35,2.1,.9)
    s.area(-1.4,2.2,1.7,-1,0,.6,'#a9c4d8',160,1.7,1.4); s.area(2.4,1.8,1.0,1.4,-1,.8,'#7fb7d0',30,1.); s.area(2,-2.2,2.9,0,0,.5,'#ffc890',90,1.); return s
@reg
def junction():
    rng=random.Random(14); s=Set('junction',4096,56,world=NIGHT,ws=1.); _st(s,-1.4); ground(s,40,34,.5,'grassd',base=.9)
    s.box(0,0,0,40,6.2,.03,'asphaltd'); s.box(4,0,0,6.2,34,.031,'asphaltd')
    for q in(-1,1):
        for (x,w) in((-9.6,20.8),(13.6,12.8)): s.box(x,q*3.9,0,w,1.6,.14,'kerb',top='paving')
    for i in range(-9,10):
        if abs(i*2-4)>4: s.box(i*2,0,.032,1.,.12,.005,'line')
        if abs(i*1.8)>4: s.box(4,i*1.8,.033,.12,.9,.005,'line')
    for (x,y,w,d,f,m,r) in((-12,9,9,7,2,'plastery',0),(-1.5+-1,10,7,7,1,'plasterr',0),(14,10,9,7,2,'plasterg',0),(-9,-10.5,10,6,1,'plasterw',180),(14,-10.5,8,6,2,'plastero',180)): bldg(s,x,y,w,d,f,m,rng,r,roof='pitch',lit=.12,cw=2.4)
    for i in range(16): tree(s,rng.choice((rng.uniform(-19,-1),rng.uniform(9,19))),rng.choice((-1,1))*rng.uniform(5.6,6.2) if i%2 else rng.choice((-15.5,15.5)),rng.uniform(3.6,5.5),rng)
    lamp(s,-3,4.4,6,0,e=2100); lamp(s,9.4,-4.4,6,180,e=1900); lamp(s,-15,-4.4,6,180,e=1200); s.sun(.4,.5,-.7,'#8fb4ea',1.2,3); s.probes(-18,-5,.4,18,5,3,8,4,2); s.mark('x',4,0,0); return s
@reg
def burger():
    rng=random.Random(16); s=interior('burger',9,6.4,3.1,'tiles','wallw',3072,80,(.05,.06,.08))
    s.box(1.7,1.7,0,5.2,.8,1.05,'plred',top='steel'); s.box(1.7,1.32,.15,5.0,.03,.7,'panelw'); s.box(1.7,3.05,0,5.2,.25,2.9,'tiles')
    for i in range(4): s.sign(-.35+i*1.36,2.90,2.15,1.28,.62,burg(i),0,'screeno')
    for i in range(2): s.box(.6+i*2.2,1.75,1.05,.36,.3,.32,'black',b=.03); s.box(.6+i*2.2,1.6,1.12,.26,.02,.18,'screen')
    s.box(3.4,1.55,1.05,.16,.22,.06,'black'); s.mark('counter',2.9,1.0,0); s.mark('staff',2.7,2.45,0)
    for (x,y) in((-3.2,1.9),(-3.2,-.4),(-1.,-1.7),(1.6,-1.9)):
        s.box(x,y,.70,1.0,.75,.05,'woodl',bot=True); s.cyl((x,y,0),(x,y,.7),.05,'steel'); 
        for a in(-1,1): s.box(x,y+a*.78,.0,1.0,.42,.44,'plred',b=.04); s.box(x,y+a*.98,.44,1.0,.12,.5,'plred',b=.04)
        s.box(x+.2,y,.75,.3,.22,.02,'paperb'); s.cyl((x-.2,y+.1,.75),(x-.2,y+.1,.9),.035,'white',r1=.045)
    s.quad((-4.48,2.2,.7),(-4.48,-2.8,.7),(-4.48,-2.8,2.6),(-4.48,2.2,2.6),'skyl') if 0 else None
    for i in range(3): s.box(-4.46,-2+i*2,.7,.06,1.8,1.9,'black'); s.quad((-4.42,-2.8+i*2,.78),(-4.42,-1.2+i*2,.78),(-4.42,-1.2+i*2,2.52),(-4.42,-2.8+i*2,2.52),'skyl')
    s.cyl((4.3,2.6,2.75),(4.18,2.5,2.65),.06,'black'); s.box(4.42,2.7,2.7,.12,.12,.2,'dsteel'); s.mark('cam',4.1,2.4,2.62); s.mark('door',-3.6,-2.9,0)
    for x in(-2.4,2): tubes(s,x,-.2,3.05,2,2,0,80,'#fff0d8',2.8,'tubew')
    for i in range(2): s.cyl((.2+i*1.6,1.5,2.5),(.2+i*1.6,1.5,2.2),.03,'black',r1=.16,n=14,caps=False); s.point(.2+i*1.6,1.5,2.15,'#ffb870',30)
    return s
def burg(i):
    im=Image.new('RGBA',(384,186),'#2a1712');d=ImageDraw.Draw(im);d.text((192,34),('MENY','BURGARE','TILLBEHÖR','DRYCK')[i],font=font('barlow-condensed-700',40),fill='#f1e9d8',anchor='mm')
    if i in(0,1): 
        for k in range(2): x=110+k*170; d.pieslice((x-50,66,x+50,150),180,360,fill='#d9903f'); d.rectangle((x-52,110,x+52,120),fill='#5d8a3a'); d.rectangle((x-50,120,x+50,136),fill='#5a2d1a'); d.rounded_rectangle((x-50,137,x+50,155),8,fill='#d9903f')
    else:
        for k in range(4): d.line((60,76+k*26,240,76+k*26),fill='#a58d76',width=5); d.text((320,76+k*26),f'{15+k*7}:-',font=font('barlow-600',22),fill='#e8b46a',anchor='mm')
    return im
@reg
def field():
    rng=random.Random(17); s=Set('field',4096,56,world=DAWN,ws=.9); _st(s,-2); ground(s,60,46,1.,'grass')
    s.box(0,-19,0,60,4,.03,'asphalt'); s.box(16,-8.5,.0,3.2,17,.03,'gravel'); forest(s,170,-29,3,29,22,((-14,3,14,9),),rng,(8,14)); forest(s,18,-29,-14,-20,6,(),rng,(7,11)); grasses(s,9500,-29.5,-22.5,29.5,14,((-29,-21.2,29,-16.6),(14,-17,18,0)),rng,.36,('grassy','grass','grassd','grassy'))
    s.mark('heli',-2,-1,0); 
    for i in range(12): s.box(-28+i*5.1,-15.5,0,.1,.1,1.1,'woodd')
    for z in(.5,.95): s.box(0,-15.5,z,57,.03,.03,'steel')
    s.sun(-.8,.35,-.33,'#ffc08c',3.4,2.5); s.probes(-26,-20,.4,26,12,5,8,6,2); return s
@reg
def gravel():
    rng=random.Random(18); s=Set('gravel',4096,56,world=NIGHT,ws=1.3); _st(s,-2.6); ground(s,54,44,1.5,'sand')
    for (x,y,r,h) in((-14,8,8,5.5),(-2,13,9,6.5),(12,11,8,5),(19,-2,5,3.2),(-20,-6,5,3)):
        n=14
        for i in range(n):
            a,b=2*math.pi*i/n,2*math.pi*(i+1)/n; j=lambda t:1+.12*math.sin(t*3+x); s.quads([[(x+r*j(a)*math.cos(a),y+r*j(a)*math.sin(a),0),(x+r*j(b)*math.cos(b),y+r*j(b)*math.sin(b),0),(x+r*.2*math.cos(b),y+r*.2*math.sin(b),h),(x+r*.2*math.cos(a),y+r*.2*math.sin(a),h)]],[[[0,0],[3,0],[2,6],[1,6]]],'gravel'); s.quad((x,y,h+.1),(x+r*.2*math.cos(a),y+r*.2*math.sin(a),h),(x+r*.2*math.cos(b),y+r*.2*math.sin(b),h),(x,y,h+.1),'gravel')
    # conveyor + excavator
    with s.at(9,2,0,30): s.box(0,0,0,1,1,1,'yellow'); [s.box(q*1.2,0,0,.5,3.4,.8,'black',b=.15) for q in(-1,1)]; s.box(0,.2,.8,2.2,2.6,1.4,'yellow',b=.1); s.box(-.5,-.6,2.2,1,1.1,1.1,'wind'); s.tube([(.5,-1,1.8),(.5,-3.4,4.2),(.5,-5.6,2.6)],.22,'yellow',8); s.box(.5,-5.8,1.4,1.,.9,1.,'dsteel')
    a,b=np.array((-9,2,.4)),np.array((-15,8,5.2)); s.tube([a,b],.35,'steel',4); 
    for t in(.3,.7): p=a+(b-a)*t; s.box(p[0],p[1],0,.15,1.4,p[2],'dsteel')
    forest(s,80,-26,-21,26,21,((-24,-18,24,20),),rng); lamp(s,14,-9,7,150,e=2300); lamp(s,-13,-4,6,-150,e=1500); s.mark('heli',-1,-5,0); s.sun(.4,.5,-.7,'#a5bfe8',1.7,3); s.probes(-22,-18,.4,22,8,5,7,6,2); return s
@reg
def kanaan():
    rng=random.Random(19); s=Set('kanaan',4096,56,world=(.22,.28,.38),ws=1.4); _st(s,-2.4)
    for i in range(6): s.quad((-30+i*10,4,.4),(-20+i*10,4,.4),(-20+i*10,24,.6),(-30+i*10,24,.6),'grassd'); s.quad((-30+i*10,-5,-.45),(-20+i*10,-5,-.45),(-20+i*10,4,.4),(-30+i*10,4,.4),'sand')
    water(s,-30,-24,30,-3,-.32,6); s.box(0,0,-1.6,60,48,1.,'earth'); s.box(0,0,-2.4,60.6,48.6,.8,'plinth')
    s.box(-6,-8.5,.02,2.2,13,.12,'wood',bot=True); s.box(-6,-15.5,.02,7,2,.12,'wood',bot=True)
    for i in range(6): [s.cyl((-6+q*1.,-3-i*2.3,-1),(-6+q*1.,-3-i*2.3,.6),.09,'woodd',n=7) for q in(-1,1)]
    s.box(15,10,.5,8,5,3,'plasterr',top='roofb'); s.box(15,7.4,1,3,.08,1.6,'wood'); s.box(15,7.2,3.4,8.6,1.6,.15,'roofb',bot=True); lamp(s,8.5,7,5,20,e=1500); lamp(s,-14,8,5,-10,e=1100); bench(s,2,5.4)
    for i in range(3): s.box(-17+i*1.,2.2,.35,.7,2.6,.35,('plred','yellow','teal')[i],r=8,b=.12)
    forest(s,110,-29,9,29,23,((8,4,22,14),),rng,(8,13)); forest(s,12,-29.5,5,-22,10,(),rng); s.mark('heli',3,1.2,.1); s.mark('pier',-6,-14.8,.14); s.sun(.45,.5,-.65,'#a9c1ea',1.6,3); s.probes(-26,-16,.6,26,10,5,8,6,2); return s
@reg
def court():
    rng=random.Random(20); s=interior('court',12,9,3.4,'carpet','wallw',4096); W='wood'
    s.box(0,4.35,.0,11.6,.12,2.4,'wood'); s.box(0,2.9,0,7.2,1.9,.45,W,top='carpet'); s.box(0,2.25,.45,6.6,.10,.95,W); s.box(0,2.45,1.32,6.7,.55,.06,'woodl')
    for i in range(5): ochair(s,-2.4+i*1.2,3.2,0) if 0 else None
    for i in range(5):
        with s.at(-2.4+i*1.2,3.15,.45): s.box(0,.25,.4,.55,.09,1.0,'black',b=.04); s.box(0,0,.4,.5,.5,.09,'black'); s.box(0,0,0,.1,.1,.4,'dsteel')
        s.mark('j%d'%i,-2.4+i*1.2,3.1,.45); s.box(-2.4+i*1.2,2.4,1.38,.22,.3,.04,'paper',r=rng.uniform(-8,8)); s.cyl((-2.0+i*1.2,2.4,1.38),(-2.0+i*1.2,2.4,1.5),.03,'glassl',n=8)
    for q in(-1,1):
        with s.at(q*3.9,-.5,0,q*-90*1): 
            s.box(0,0,0,4.6,.08,.72,W); s.box(0,.32,.72,4.7,.75,.05,'woodl',bot=True)
            for i in range(4): s.box(-1.7+i*1.1,.3,.77,.23,.31,rng.uniform(.02,.14),rng.choice(('paper','paperb','teal','navy')),r=rng.uniform(-9,9)); s.tube([(-1.35+i*1.1,.15,.77),(-1.35+i*1.1,.1,1.05)],.01,'black')
        for i in range(4): chair(s,q*4.85,-2.15+i*1.1,q*-90,'fabric','dsteel'); s.mark(('p' if q<0 else 'a')+str(i),q*4.75,-2.15+i*1.1,0)
    s.box(0,-.4,0,1.3,.08,.95,W); s.box(0,-.25,.92,1.3,.5,.05,'woodl'); chair(s,0,-.95,180,'fabric'); s.mark('witness',0,-.92,0)
    monitor(s,-4.4,4.2,1.35,0,1.7,.96,pic('phonegraph',480,270),'screen',0); s.cyl((0,4.27,2.75),(0,4.22,2.75),.32,'gold',n=24); s.box(4.6,4.2,0,.05,.05,2.6,'gold'); s.box(4.72,4.15,1.1,.35,.05,1.4,'blue'); s.box(4.72,4.12,1.75,.36,.03,.12,'yellow')
    for x in(-3.4,0,3.4): tubes(s,x,.4,3.35,2,1.5,0,150,'#fff1da',3.2,'tubew')
    return s
@reg
def airport():
    rng=random.Random(22); s=interior('airport',12,8,3.8,'tiles','panelw',3072,72,(.05,.065,.085))
    for i in range(4):
        x=-4.2+i*2.8; s.box(x,1.4,0,1.7,.7,1.05,'panelb',top='steel'); s.box(x+1.15,1.4,0,.55,.8,.35,'steel',top='black'); monitor(s,x,2.55,2.15,0,2.2,.62,timg(('LAS PALMAS','TENERIFE','LAS PALMAS','BAG DROP')[i],440,124,'#0f1a22','#F1E9D8'),'screen',0); monitor(s,x+.3,1.5,1.05,180,.4,.28)
        s.mark('c%d'%i,x,2.0,0)
    s.box(0,2.62,1.9,11.5,.12,1.15,'black'); s.box(0,3.9,0,11.8,.1,3.4,'panelb')
    for i in range(5):
        for j in range(2): X=-4.6+i*2.2; Y=-.3-j*1.3; s.cyl((X,Y,0),(X,Y,.95),.03,'steel'); s.cyl((X,Y,0),(X,Y,.03),.16,'dsteel'); s.box(X+1.1,Y,.86,2.2,.01,.06,'orange') if i<4 else 0
    for i in range(5): s.box(rng.uniform(-5,5),-3.2+rng.random()*.6,0,.42,.26,.66,rng.choice(('red','navy','teal','black')),b=.05,r=rng.uniform(-30,30))
    s.box(5.3,-1.5,0,.9,2.2,.45,'fabric'); 
    for x in(-3.6,0,3.6): tubes(s,x,0,3.7,3,2,0,95,gap=2.4)
    return s
@reg
def club():
    rng=random.Random(23); s=Set('club',4096,64,world=NIGHT,ws=.8); _st(s,-1.2); s.box(0,0,-1.2,24,20,1.2,'plinth',top='paving'); s.box(0,-4.5,0,24,7.6,.03,'asphaltd'); s.box(0,-.45,0,24,.3,.15,'kerb')
    bldg(s,-6.8,5,9,7,4,'brick',rng,lit=.3,cw=2.1,fh=3.,shop=('teal','BLOMMOR','#1f3b33')); bldg(s,2.4,5,8.8,7,5,'plasterp',rng,lit=.35,cw=2.,fh=3.); bldg(s,9.4,5,5,7,4,'brickd',rng,lit=.3,cw=2.,fh=3.)
    s.box(2.4,1.42,0,3.0,.2,2.7,'black'); s.box(2.4,1.30,0,1.8,.1,2.3,'plred'); s.box(2.4,.6,2.75,3.8,1.9,.18,'black',bot=True); 
    for i in range(9): s.box(.7+i*.425,-.33,2.72,.09,.05,.07,'bulb')
    s.sign(2.4,1.36,3.2,3.4,.85,timg('KLUBB',600,150,'#0a0b0d','#ff5a3c',border='#ff5a3c'),0,'neonr'); s.point(2.4,.2,3.6,'#ff4a30',420); s.point(2.4,.5,2.3,'#ffb56a',160)
    s.sign(-6.9,1.38,4.5,1.6,1.0,timg('HOTELL',300,186,'#0a0b0d','#48c8ff',border='#48c8ff'),0,'neonb'); s.point(-6.9,.6,5,'#39b9ff',320)
    for i in range(5): s.cyl((-.6-i*.02+(i%2)*.0+0 if i<1 else -.6+0*i, .6-i*.0,0),(-.6,.6,1),.03,'gold') if i<1 else None
    for x in(.4,4.4): s.cyl((x,.3,0),(x,.3,.95),.035,'gold'); s.cyl((x,-.1,0),(x,-.1,.95),.035,'gold')
    def vneon(x,z,t,col,m,h,w=.8):
        im=Image.new('RGBA',(120,int(120*h/w)),'#07090b'); d=ImageDraw.Draw(im); H=im.size[1]; d.rounded_rectangle((6,6,113,H-7),16,outline=col,width=6); q=(H-40)/len(t); F=font('barlow-condensed-700',int(min(q*1.0,92)))
        for k,c in enumerate(t): d.text((60,20+q*(k+.5)),c,font=F,fill=col,anchor='mm')
        s.box(x,1.02,z-.04,.16,w+.08,h+.08,'black'); s.sign(x-.09,1.02,z,w,h,im,-90,m); s.sign(x+.09,1.02,z,w,h,im,90,m); s.sign(x+1.0,1.40,z,w,h,im,0,m); s.box(x+1.0,1.45,z-.04,w+.08,.08,h+.08,'black'); s.point(x+.4,.35,z+h*.5,col,340)
    vneon(-2.55,4.6,'BLOMMOR','#48e08a','neong',3.6); vneon(5.35,5.4,'NATTKLUBB','#ff4a38','neonr',4.6); vneon(-10.6,5.0,'HOTELL','#48c8ff','neonb',3.3); vneon(8.3,4.6,'BAR','#48c8ff','neonb',2.2)
    def ac(x,z): s.box(x,1.24,z,.85,.42,.6,'panelw',b=.03); s.cyl((x-.12,1.02,z+.3),(x-.12,1.035,z+.3),.23,'black',n=16); s.box(x-.3,1.3,z-.08,.05,.4,.08,'dsteel'); s.box(x+.3,1.3,z-.08,.05,.4,.08,'dsteel')
    for q in((-9.3,4.2),(-7.8,7.2),(-4.4,4.1),(-5.6,10.2),(.1,7.1),(3.3,10.3),(9.9,4.2),(10.9,7.3)): ac(*q)
    def escape(x,fl,w=2.6):
        for f in range(fl):
            z=3.5+f*3.; s.box(x,1.0,z,w,.9,.05,'black',bot=True)
            for k in range(int(w/.22)+1): s.box(x-w/2+k*.22,.57,z,.022,.022,.85,'black')
            s.box(x,.57,z+.85,w,.04,.04,'black')
            if f<fl-1:
                for o in(-.18,.18): s.tube([(x-w*.32,.95+o,z),(x+w*.32,.95+o,z+3.)],.022,'black',5)
                for k in range(9): t=(k+.5)/9; s.box(x-w*.32+w*.64*t,.95,z+3*t,.18,.4,.02,'black')
    escape(-6.9,3); escape(.2,4,2.2); escape(10.6,3,2.2)
    for (x,w_,h_) in((-10.4,.7,.6),(-9.8,.5,.45),(-3.4,.6,.5),(-3.3,.5,.9),(6.6,.8,1.1),(7.5,.8,1.1)): s.box(x,.95,.0,w_,.6,h_,'woodl' if h_<.8 else 'green',r=rng.uniform(-8,8))
    for (a_,b_) in(((-2.4,1.4,11),(-1.9,1.4,12.5)),((6.8,1.4,13),(7.0,1.4,10.5)),((-3,-.2,5.4),(2,1.4,8.)),((8.2,-.2,5.4),(4,1.4,9))): s.tube([tuple(np.array(a_)*(1-t)+np.array(b_)*t-[0,0,1.1*t*(1-t)*2]) for t in np.linspace(0,1,9)],.018,'black',4)
    lamp(s,-3,-.2,5.6,0,e=1500); lamp(s,8.2,-.2,5.6,0,e=1300); lamp(s,-10,-8.8,5.6,180,e=1100); lamp(s,5,-8.8,5.6,180,e=1100); s.mark('car',2.6,-2.3,0); s.sun(.4,.5,-.7,'#8fb4ea',.9,3); s.probes(-11,-9,.4,11,1,3.5,7,5,2); return s
@reg
def museum():
    rng=random.Random(24); s=Set('museum',4096,56,world=NIGHT,ws=1.); _st(s,-1.6); s.box(0,3,-1.2,40,20,1.2,'rock',top='paving'); water(s,-20,-17,20,-7,-.5,5); s.box(0,-12,-1.6,40.6,10.6,.6,'plinth')
    s.box(0,7,0,26,9,10,'plastery',top='copper'); s.box(0,2.2,0,8,1.2,11.5,'plastery',top='copper'); s.box(0,7,10,27,10,.5,'concretel')
    for f in range(2):
        for i in range(9):
            x=-11.2+i*2.8
            if abs(x)<4.2: continue
            z=1.2+f*4.6; s.box(x,2.46,z,1.5,.12,3.,'concretel'); s.quad((x-.55,2.39,z+.2),(x+.55,2.39,z+.2),(x+.55,2.39,z+2.7),(x-.55,2.39,z+2.7),'winw2' if rng.random()<.5 else 'wind')
    for i in range(3): x=-2.4+i*2.4; s.box(x,1.55,0,1.4,.1,3.4,'black' if i-1 else 'woodd'); s.quad((x-.6,1.47,4.8),(x+.6,1.47,4.8),(x+.6,1.47,9),(x-.6,1.47,9),'winw')
    for i in range(4): s.box(0,.4-i*.35,0,9-i*0,1.6,.6-i*.15,'concretel')
    for i in range(8): s.cyl((-18+i*5,-6.6,0),(-18+i*5,-6.6,.6),.14,'black')
    for x in(-15,-6,6,15): lamp(s,x,-3.6,5,0,e=1300)
    for i in range(5): tree(s,-17+i*8.4,-.6 if abs(-17+i*8.4)>7 else -.6,4.5,rng) if abs(-17+i*8.4)>7 else None
    s.sun(.4,.5,-.7,'#8fb4ea',1.1,3); s.spot(-8,-5,.4,-5,3,7,'#ffc68a',2600,ang=80); s.spot(8,-5,.4,5,3,7,'#ffc68a',2600,ang=80); s.probes(-18,-14,.3,18,1,4,7,5,2); return s
def palm(s,x,y,h,rng):
    s.tube([(x,y,0),(x+.15,y,h*.5),(x+.5,y+.1,h)],.11,'trunk',7)
    for i in range(9):
        a=i*.698+rng.random()*.3; L=h*.42; p=[(x+.5+math.cos(a)*L*t,y+.1+math.sin(a)*L*t,h+L*(.45*t-.95*t*t)) for t in(0,.33,.66,1)]
        for k in range(3): w=(.10,.30,.26,.04); u=np.array([-math.sin(a),math.cos(a),0]); A,B=np.array(p[k]),np.array(p[k+1]); s.quad(A-u*w[k],B-u*w[k+1],B+u*w[k+1],A+u*w[k],'palm'); s.quad(A+u*w[k],B+u*w[k+1],B-u*w[k+1],A-u*w[k],'palm')
@reg
def resort():
    rng=random.Random(25); s=Set('resort',4096,56,world=(.24,.17,.22),ws=1.); _st(s,-1.4); s.box(0,3,-1,34,18,1,'earth',top='paving'); water(s,-17,-17,17,-9.5,-.35,4); s.quad((-17,-9.8,-.45),(17,-9.8,-.45),(17,-6,.0),(-17,-6,.0),'sand'); s.box(0,-11.6,-1.4,34.6,11.4,.4,'plinth')
    for (x,w,m,f) in((-9,10,'plastero',2),(3,11,'plasterw',3),(13,7,'plasterr',2)): bldg(s,x,8,w,6,f,m,rng,lit=.55,cw=2.2,fh=3.1)
    s.box(3,3.9,2.9,10.5,2.2,.16,'wood',bot=True); [s.box(-1.9+i*2.45,2.95,0,.16,.16,2.9,'wood') for i in range(5)]
    for i in range(5): x=-1.4+i*2.2; s.cyl((x,3.9,.72),(x,3.9,.76),.42,'white',n=14); s.cyl((x,3.9,0),(x,3.9,.72),.04,'dsteel'); s.cyl((x,3.9,.76),(x,3.9,.86),.04,'bulb'); chair(s,x-.65,3.9,90,'fabrico','wood'); chair(s,x+.65,3.9,-90,'fabrico','wood'); s.point(x,3.9,1.2,'#ffad60',46)
    for i in range(22): x=-2.2+i*.49; s.box(x,2.9,2.72-.1*math.sin((i%5)/5*3.14),.05,.05,.07,'bulb')
    for (x,y,h) in((-13,-2,7),(-7,-4,6),(9.6,-3.4,7.5),(14.5,1,6.4),(-3.4,-4.8,5.6),(15,-5,6)): palm(s,x,y,h,rng)
    for x in(-10,-2.5,6,13): lamp(s,x,-1,3.4,0,e=420,arm=.4,m='black')
    s.sun(.8,.4,-.16,'#ff9a68',1.9,3); s.mark('path',2,-2.2,0); s.probes(-14,-6,.4,14,4,3.5,7,5,2); return s
@reg
def station():
    rng=random.Random(26); s=Set('station',4096,56,world=NIGHT,ws=1.); _st(s,-1.2); s.box(0,0,-1.2,32,26,1.2,'plinth',top='asphalt'); s.box(0,-9.4,0,32,7,.03,'asphaltd')
    for i in range(-4,5): s.box(i*3.6,-9.4,.032,1.6,.13,.005,'line')
    s.box(0,-1.2,4.2,15,7.4,.55,'white',bot=True); s.box(0,-4.93,4.25,15,.04,.42,'teal'); s.box(0,-1.2,4.18,14.6,7,.02,'ceil')
    for x in(-5,5): s.box(x,-1.2,0,.4,.4,4.2,'steel')
    for x in(-2.4,2.4):
        s.box(x,-1.2,0,1.,4.6,.16,'kerb')
        for y in(-2.3,0): s.box(x,y,.16,.6,.5,1.6,'panelw',b=.05); s.box(x,y-.26,1.15,.4,.02,.32,'screen'); s.box(x,y,1.76,.66,.55,.14,'teal')
    for x in(-4.6,-1.5,1.5,4.6):
        for y in(-3,.6): s.box(x,y,4.13,1.2,.7,.05,'tube'); s.spot(x,y,4.05,x,y,0,'#eaf2ff',520,ang=150)
    bldg(s,0,7.4,16,5,1,'panelw',rng,lit=1,cw=2.2,fh=3.6,shop=(None,'BENSIN  KIOSK','#527D82')); s.box(12.6,-5.2,0,1.3,.4,6.2,'white'); s.sign(12.6,-5.42,3,1.2,2.9,timg('95\n12:49\nDIESEL\n11:98',200,480,'#13252b','#f1e9d8'),0,'screen'); 
    for i in range(6): tree(s,-14+i*5.6,11.6,5,rng)
    lamp(s,-13,-5.4,7,0,e=1700); lamp(s,8,-13,7,180,e=1500) if 0 else None
    s.mark('cp',-8.6,-3.2,0); s.box(-9.2,-3.2,.72,2.,.9,.05,'woodl',bot=True); [s.box(-9.2+a*.9,-3.2,0,.05,.8,.72,'dsteel') for a in(-1,1)]; s.flat(-9.4,-3.2,.775,1.1,.75,pic('regionmap2',440,300)); s.sun(.4,.5,-.7,'#8fb4ea',1.1,3); s.probes(-14,-11,.4,14,4,3.6,7,5,2); return s
@reg
def cash():
    """39m vs 1bn, drawn to scale: 500-kr bundles; block = 39 : 1000"""
    s=Set('cash',4096,80,world=(.02,.03,.04)); _st(s,0); s.box(0,0,0,9,5.2,.12,'plinth',b=.03); rng=random.Random(1)
    # unit crate = 1m kr (2000 notes of 500): 25 x 40 grid -> 1000 crates (10x10x10)
    u=.24;g=.012
    for g0,name,n0,n1 in((0,'rest',39,1000),(0,'taken',0,39)):
        with s.group(name):
            for i in range(n0,n1):
                a,b,c=i%10,(i//10)%10,i//100; 
                if name=='rest':
                    if not(a in(0,9) or b in(0,9) or c==9 or (c==0 and i<140)): continue
                    s.box(-1.5+(a-4.5)*u,(b-4.5)*u,.12+c*u*.62,u-g,u-g,u*.62-g*.6,'money' if (a+b+c)%3 else 'moneyr',b=.006)
                else: s.box(-1.5+(a-4.5)*u,(b-4.5)*u,.12,u-g,u-g,u*.62-g*.6,'moneyr' if (a+b)%2 else 'money',b=.006)
    s.mark('pile',-1.5,0,.12); s.mark('small',2.6,0,.12); s.area(-3,-4,5,-1,0,.6,'#ffd9a8',330,1.6); s.area(4.5,1,3.4,0,0,.6,'#7fb6d0',170,1.5); s.spot(2.6,-1.2,4.4,2.6,0,.1,'#fff0dc',190,ang=50); s.probes(-4,-2.4,.3,4,2.4,2.4,3,3,2); return s
@reg
def facade():
    """appeal / supreme court: neoclassical facade miniature"""
    rng=random.Random(27); s=Set('facade',4096,60,world=DAWN,ws=.7); _st(s,-1.4); s.box(0,0,-1.2,34,24,1.2,'plinth',top='paving'); s.box(0,5,0,24,8,9,'plasterw',top='copper'); s.box(0,5,9,25,9,.6,'concretel')
    for f in range(2):
        for i in range(8):
            x=-10.4+i*2.97
            if abs(x)<4: continue
            z=1.4+f*4; s.box(x,.96,z,1.5,.12,2.6,'concretel'); s.quad((x-.55,.89,z+.2),(x+.55,.89,z+.2),(x+.55,.89,z+2.4),(x-.55,.89,z+2.4),'winw2' if rng.random()<.45 else 'wind')
    for i in range(5): s.box(0,-1.4-i*.4,0,9.5+i*.5,4-0*i,.9-i*.18,'concretel') if 0 else s.box(0,-.6-i*.35,0,10+i*.5,3.2,.95-i*.19,'concretel')
    for i in range(6): x=-3.75+i*1.5; s.cyl((x,-1.2,.95),(x,-1.2,7.6),.34,'concretel',r1=.29,n=16); s.box(x,-1.2,7.6,.8,.8,.25,'concretel')
    s.box(0,-.4,7.85,9,2.6,.9,'concretel'); s.quads([[(-4.8,-1.75,8.75),(4.8,-1.75,8.75),(0,-1.75,11),(0,-1.75,11)]],[[[0,0],[9,0],[4.5,2],[4.5,2]]],'concretel'); s.quad((-4.8,-1.75,8.75),(0,-1.75,11),(0,2,11),(-4.8,2,8.75),'copper'); s.quad((0,-1.75,11),(4.8,-1.75,8.75),(4.8,2,8.75),(0,2,11),'copper')
    s.box(0,.93,.95,2.4,.1,4.4,'woodd'); s.point(0,-.6,5,'#ffc080',260); lamp(s,-8,-4,4.6,0,e=700,arm=.4,m='black'); lamp(s,8,-4,4.6,0,e=700,arm=.4,m='black')
    for x in(-14.5,14.5): tree(s,x,-3,6,rng); tree(s,x,4,7,rng)
    s.sun(.75,.45,-.35,'#ffc79a',2.6,2.5); s.probes(-14,-10,.4,14,-2,4,6,4,2); return s
@reg
def lab():
    rng=random.Random(28); s=interior('lab',7.4,5,3,'tilesd','wallo',3072,90,(.03,.045,.06)); s.box(0,-.1,.0,3.6,1.3,.84,'panelw'); s.box(0,-.1,.84,3.8,1.5,.06,'black',b=.01); s.quad((-1.75,-.7,.903),(1.75,-.7,.903),(1.75,.5,.903),(-1.75,.5,.903),'fabric')
    z=.905; s.mark('table',0,-.1,z)
    def tag(x,y,n): s.box(x,y,z,.10,.07,.004,'yellow'); s.flat(x,y,z+.005,.095,.065,timg(str(n),64,44,'#d8a92c','#15181c')); s.mark('t%d'%n,x,y,z)
    # GPS
    s.box(-1.35,.12,z,.17,.12,.035,'black',b=.01); s.flat(-1.35,.12,z+.0355,.14,.09,pic('ev_gps',280,180),0,'screen'); tag(-1.35,-.10,1)
    for i in range(3): a=i*.7; s.tube([(-.86+.11*math.cos(t/9*6.28*.8+a),.12+.08*math.sin(t/9*6.28*.8+a),z+.006) for t in range(10)],.004,'white'); 
    tag(-.86,-.10,2)
    for q in(-1,1):
        with s.at(-.36+q*.09,.13,z,q*12): s.box(0,-.06,0,.09,.12,.03,'plblack',b=.012); [s.box(-.034+k*.023,.045,0,.018,.10+.02*(k in(1,2)),.022,'plblack',b=.006) for k in range(4)]; s.box(.055,-.03,0,.02,.08,.02,'plblack',r=-35)
    tag(-.36,-.12,3); s.cyl((.06,.12,z+.012),(.13,.15,z+.012),.012,'plred',n=8); s.box(.045,.112,z,.02,.022,.02,'steel',r=25); tag(.08,-.08,4)
    s.box(.45,.14,z,.18,.28,.003,'paper'); s.flat(.45,.14,z+.004,.17,.27,pic('ev_receipt',204,324)); tag(.45,-.12,5)
    for i in range(5): s.box(.74+(i%3)*.07,.08+(i//3)*.08,z,.05,.032,.003,'orange' if i==2 else 'white')
    tag(.82,-.08,6)
    with s.at(1.38,.12,z): s.box(0,0,0,.38,.2,.16,'red',b=.01); s.box(0,0,.16,.39,.21,.02,'black'); s.cyl((0,0,.18),(0,0,.21),.02,'redled',n=8); s.box(0,-.105,.1,.07,.012,.05,'steel')
    tag(1.38,-.14,7)
    s.box(-1.1,-.5,z,.5,.08,.03,'steel'); s.box(-.6,-.5,z,.06,.16,.05,'dsteel') if 0 else None
    # microscope
    with s.at(2.7,1.9): s.box(0,0,0,1.6,.7,.88,'panelw',top='steel'); s.box(0,.05,.88,.24,.3,.04,'white'); s.box(0,.17,.9,.08,.08,.36,'white'); s.cyl((0,.02,1.0),(0,.02,1.35),.035,'black'); s.box(0,.08,1.22,.09,.24,.07,'white')
    with s.at(-2.6,2.0): s.box(0,0,0,1.8,.7,.88,'panelw',top='steel'); monitor(s,0,.1,.88,0,.7,.44,dna(),'screen'); [s.cyl((-.7+i*.09,-.1,.88),(-.7+i*.09,-.1,1.02),.018,('glassl','orange','teal')[i%3],n=8) for i in range(5)]
    s.box(.2,2.3,1.5,3,.3,.04,'steel'); [s.box(-1+i*.33,2.3,1.54,.2,.2,rng.uniform(.2,.4),rng.choice(('white','teal','paperb','orange'))) for i in range(8)]
    s.mark('tech',.3,.95,0); tubes(s,-1.6,.2,2.95,2,1.4,0,26,gap=1.6); tubes(s,1.6,.2,2.95,2,1.4,0,26,gap=1.6); s.spot(-.6,-.9,2.6,0,0,.9,'#ffe0b4',120,ang=75); return s
def dna(w=420,h=264,seed=2):
    im=Image.new('RGBA',(w,h),'#0c1c22');d=ImageDraw.Draw(im);r=random.Random(seed)
    for k in range(3):
        y0=30+k*82; d.line((14,y0+52,w-14,y0+52),fill='#2c5862'); pk=[(r.uniform(30,w-30),r.uniform(18,48)) for _ in range(9)]; p=[(x,y0+52-sum(a*math.exp(-((x-c)/3.2)**2) for c,a in pk)) for x in range(14,w-14)]; d.line(p,fill=('#6fd0c0','#e6a35a','#8fb8ff')[k],width=2)
    return im
@reg
def title():
    """abstract title world: a trail of lights over a dark miniature relief"""
    rng=random.Random(30); s=Set('title',4096,48,world=(.02,.035,.05),ws=1.); s.meta['trail']=[]
    s.box(0,0,-.6,60,60,.6,'studio')
    for i in range(420):
        x,y=rng.uniform(-24,24),rng.uniform(-20,24); 
        if abs(y-3*math.sin(x*.22))<1.7: continue
        h=rng.uniform(.4,2.2)*(1+1.6*math.exp(-((x-6)/7)**2-((y-6)/7)**2)); s.box(x,y,0,rng.uniform(.8,1.7),rng.uniform(.8,1.7),h,rng.choice(('panelb','concreted','walld','dsteel')),r=rng.choice((0,0,8,-12)))
        if rng.random()<.35: s.quad((x-.2,y-.9,h*.6),(x+.2,y-.9,h*.6),(x+.2,y-.9,h*.6+.25),(x-.2,y-.9,h*.6+.25),'winw')
    for i in range(24): x=-22+i*1.9; y=3*math.sin(x*.22); s.cyl((x,y,0),(x,y,.06),.10,'lampo',n=8); s.point(x,y,.4,'#ff9d4a',26); s.meta['trail'].append([x,y,.12])
    s.sun(.5,.4,-.6,'#7fa8d8',.5,4); s.probes(-20,-16,.4,20,20,3,4,4,2); return s
