from lib import *
SETS={}
def reg(f): SETS[f.__name__]=f; return f
NIGHT=(.075,.12,.20); DAWN=(.30,.36,.48); DAY=(.75,.88,1.05)
FH=3.4
def depot_shell(s,rng,cut,dawn):
    """Illustrative depot: low wing with glass pyramid (x -17..2), high wing (x 2..17). Street z=0. Interior floors 2..6."""
    lit=.3
    y0,y1=-9.,9.
    zlo=6.8-6.8+13.6; zhi=17.6
    # shell: back and sides
    for (x,w,H) in ((-7.5,19,zlo),(9.5,15,zhi)):
        s.box(x,y1-.15,0,w,.3,H,'panelg')
    s.box(-16.85,0,0,.3,18,zlo,'panelg'); s.box(16.85,0,0,.3,18,zhi,'panelg'); s.box(2,0,zlo,.3,18,zhi-zlo,'panelg')
    wingrid(s,(17,-9),(17,9),0,6,5,FH,1.5,1.3,rng,lit,'dsteel',z_off=1.1); wingrid(s,(-17,9),(-17,-9),0,6,4,FH,1.5,1.3,rng,lit,'dsteel',z_off=1.1); wingrid(s,(17,9),(-17,9),0,10,4,FH,1.5,1.3,rng,lit,'dsteel',z_off=1.1)
    # roofs (pyramid opening over the atrium x -10..-4, y -3..3)
    ax0,ax1,ay0,ay1=-10,-4,-3,3; s.mark('pyr',-7,0,zlo)
    for (a,b,c,d) in ((-17,-9,ax0,9),(ax1,-9,2,9),(ax0,-9,ax1,ay0),(ax0,ay1,ax1,9)): s.box((a+c)/2,(b+d)/2,zlo-.3,c-a,d-b,.3,'concreted',top='roofb',bot=True)
    s.box(9.5,0,zhi-.3,15,18,.3,'concreted',top='roofb',bot=True)
    for (x,y,w,d,z) in ((-7.5,-8.85,19,.3,zlo),(-7.5,8.85,19,.3,zlo),(-16.85,0,.3,18,zlo),(9.5,-8.85,15,.3,zhi),(9.5,8.85,15,.3,zhi),(2.15,0,.3,18,zhi),(16.85,0,.3,18,zhi)): s.box(x,y,z,w,d,.5,'concreted')
    # pyramid frame + glass
    ap=(-7,0,zlo+4.6); C=[(ax0,ay0),(ax1,ay0),(ax1,ay1),(ax0,ay1)]
    s.box(-7,ay0-.1,zlo,6.4,.25,.45,'dsteel');s.box(-7,ay1+.1,zlo,6.4,.25,.45,'dsteel');s.box(ax0-.1,0,zlo,.25,6.4,.45,'dsteel');s.box(ax1+.1,0,zlo,.25,6.4,.45,'dsteel')
    zz=zlo+.45
    for i in range(4):
        a=np.array([*C[i],zz]);b=np.array([*C[(i+1)%4],zz]);p=np.array(ap)
        s.tube([a,p],.07,'steel'); s.tube([a,b],.07,'steel')
        for k in (1/3,2/3): 
            s.tube([a+(p-a)*k,b+(p-b)*k],.05,'steel')
        for k in (1,2,3): q=a+(b-a)*k/4; t=1-abs(k-2)/2; s.tube([q,q+(p-(a+b)/2)*(1 if k==2 else .5)+0*(p-q)],.04,'steel')
    s.mark('brokenpane',ax0+.7,ay0+.3,zz+.5)
    # roof kit
    for i in range(7): s.box(rng.uniform(4,15),rng.uniform(-6,6),zhi,rng.uniform(1.2,2.6),rng.uniform(1,2),rng.uniform(.8,1.8),rng.choice(('panelg','steel','concreted')))
    s.box(-14.2,5.5,zlo,2.2,1.6,1.4,'panelg'); s.cyl((-13.5,2.5,zlo),(-13.5,2.5,zlo+1.1),.25,'steel'); s.box(-1,6.6,zlo,2.8,1.8,1.3,'steel'); s.tube([(-2,5.6,zlo+.15),(-12,5.6,zlo+.15)],.10,'steel')
    # sign on the high end
    s.cyl((13.6,-6.3,zhi),(13.6,-6.3,zhi+3.0),.14,'dsteel'); s.cyl((13.6,-6.5,zhi+3.9),(13.6,-6.1,zhi+3.9),1.35,'black',n=28); im=timg('G4S',300,300,'#10151b','#f1e9d8',pad=.24); s.sign(13.6,-6.52,zhi+3.05,1.7,1.7,im); s.sign(13.6,-6.08,zhi+3.05,1.7,1.7,im,r=180)
    s.mark('roofland',-.6,-4.6,zlo+.03)
def facade(s,rng,lit=.32):
    s.box(-7.5,-8.85,0,19,.3,13.6,'panelg'); s.box(9.5,-8.85,0,15,.3,17.6,'panelg'); s.box(2,-8.7,0,.5,.8,17.6,'panelb')
    wingrid(s,(-17,-9),(2,-9),3.4,8,3,FH,1.6,1.3,rng,lit,'dsteel',z_off=1.1); wingrid(s,(2.4,-9),(17,-9),3.4,6,3,FH,1.6,1.3,rng,lit,'dsteel',z_off=1.1)
    # loading docks + entrance
    for x in (5.4,9.6,13.8): s.box(x,-9.03,0.1,3.2,.1,3.1,'corr'); s.box(x,-9.1,3.2,3.5,.35,.18,'dsteel'); s.quad((x-.5,-9.3,3.32),(x+.5,-9.3,3.32),(x+.5,-9.3,3.42),(x-.5,-9.3,3.42),'tubew'); s.box(x-1.75,-9.4,0,.25,.8,.8,'yellow'); s.spot(x,-9.9,3.3,x,-10.6,0,'#ffd9a0',420,ang=130)
    s.box(-7,-9.05,0,3.0,.12,2.7,'black'); s.quad((-8.3,-9.12,.05),(-5.7,-9.12,.05),(-5.7,-9.12,2.5),(-8.3,-9.12,2.5),'winw2'); s.box(-7,-9.13,0,.06,.04,2.5,'dsteel'); s.box(-7,-10,2.75,4,2.2,.2,'concreted',bot=True); s.point(-7,-10.2,2.5,'#ffd2a0',120)
def street(s,rng,z=0):
    s.box(0,-15.5,z-.02,110,9,.03,'asphaltd'); s.box(0,-10.1,z,62,2.2,.14,'kerb',top='paving'); s.box(0,-21,z,110,2.2,.14,'kerb',top='paving')
    for i in range(-13,14): s.box(i*4,-15.5,z+.012,1.8,.14,.006,'line')
    s.box(24,0,z-.02,8,90,.024,'asphaltd'); s.box(-26,0,z-.02,8,90,.024,'asphaltd')
    for x in (19.2,28.8,-21.2,-30.8): s.box(x,8,z,1.6,34,.14,'kerb',top='paving')
def depot_set(name,cut=0,dawn=0):
    rng=random.Random(4); s=Set(name,4096 if not cut else 4096,48,world=DAWN if dawn else NIGHT,ws=.5 if dawn else 1.)
    if not cut:
        s.box(0,0,-1.2,66,58,1.2,'plinth',top='asphalt'); studio(s,-1.2); street(s,rng)
        depot_shell(s,rng,0,dawn); facade(s,rng)
        # neighbours
        bldg(s,38-9,20,8,16,3,'brick',rng,lit=.1,cw=3); bldg(s,-31,18,3.5,20,2,'corrg',rng,lit=.05); s.box(0,20,0,30,10,7,'corr',top='roofb'); s.box(0,14.95,0,30.1,.1,1,'concreted')
        for (x,y,w,d,f,m) in ((-22,-26,14,7,3,'bricky'),(-6,-26,15,7,2,'panelb'),(11,-26,14,7,4,'brickd'),(27,-26,10,7,2,'corrr')): bldg(s,x,y,w,d,f,m,rng,lit=.12,cw=2.8,sides='new')
        for x in (-28,-14,0,15,29): lamp(s,x,-11.1,7,r=0,e=2300)
        for x in (-20,-4,12): lamp(s,x,-20.2,7,r=180,e=2000)
        lamp(s,19.6,6,6,r=-90,e=1500); lamp(s,-21.6,4,6,r=90,e=1500)
        cone_fence(s,[(18.5,-9),(18.5,12),(-18.5,12),(-18.5,-9)],2.2)
        for i in range(9): tree(s,rng.choice((-24+0*i,20.5,30.5)) if 0 else (-19.9 if i%2 else 30.4),-6+i*4,5,rng)
        for i in range(12): s.box(rng.uniform(-15,16),rng.uniform(11,13.5),0,1.2,1,rng.uniform(.5,1.6),rng.choice(('wood','paperb','steel','corrg')))
        if dawn: s.sun(-.75,.55,-.28,'#ffb27a',2.6,4)
        else: s.sun(.45,.55,-.7,'#8fb4ea',1.1,3)
        s.probes(-32,-28,.6,32,14,20,9,7,5)
        s.mark('street',0,-15.5,0)
    else:
        # base block with earth section; floors 2..6 (z=-3.4 .. 13.6)
        s.box(0,.2,-5.2,40,19.4,1.4,'plinth'); studio(s,-5.2)
        s.box(-18.6,.2,-3.8,2.8,19.4,3.8,'earth',top='asphalt'); s.box(18.6,.2,-3.8,2.8,19.4,3.8,'earth',top='asphalt'); s.box(0,9.45,-3.8,34.4,.9,3.8,'earth',top='asphalt')
        depot_shell(s,rng,1,dawn)
        # slabs
        for k in range(0,5):
            z=-3.4+FH*k
            for (a,b,c,d) in (((-16.8,-8.65,16.8,9),) if k<2 else ((-16.8,-8.65,-10,9),(-4,-8.65,16.8,9),(-10,3,-4,9),(-10,-8.65,-4,-3))): s.box((a+c)/2,(b+d)/2,z-.28,c-a,d-b,.28,'concrete',top='lino' if k else 'concreted',bot=True)
        # walls between rooms
        def wall(x,z,m='wallw',y0=-8.6,y1=8.8,w=.2): s.box(x,(y0+y1)/2,z,w,y1-y0,FH-.28,m)
        for z in (-3.4,0,3.4,6.8,10.2):
            s.box(0,8.6,z,33.4,.1,FH-.28,'wallg' if z<6 else 'wallw')
        # F2 vault
        zv=-3.4
        for x in (-12,-3.2,6.5,12.5): wall(x,zv,'concrete',w=.45)
        s.box(1.65,8.2,zv,9.2,.5,3.1,'concrete'); 
        s.cyl((1.65,7.7,zv+1.55),(1.65,7.95,zv+1.55),1.25,'steel',n=28); s.cyl((1.65,7.55,zv+1.55),(1.65,7.72,zv+1.55),.95,'dsteel',n=28); 
        for i in range(3): a=i*2.094; s.tube([(1.65,7.45,zv+1.55),(1.65+.5*math.cos(a),7.45,zv+1.55+.5*math.sin(a))],.05,'gold')
        for i in range(5):
            for j in range(3): s.box(-1.9+i*1.75,-5+j*3.4,zv,1.25,1.0,.12,'wood'); s.box(-1.9+i*1.75,-5+j*3.4,zv+.12,1.15,.9,.5+.35*rng.random(),'money',b=.03)
        # F3 alarm centre / F3 entrance
        z=0
        for x in (-11,-3.4,5.5): wall(x,z)
        with s.at(0,0,z):
            desk(s,-7.4,2.5,180,w=4.6,d=1,m='panelb',papers=2,rng=rng)
            for i in range(4): monitor(s,-9.1+i*1.15,2.7,.76,180*0,w=.9,h=.55,m='screen')
            for i in range(3): monitor(s,-8.9+i*1.55,8.4,1.5,0,w=1.35,h=.8,m='screen',stand=0)
            for x in(-8.2,-6.4): ochair(s,x,1.2,0)
            for i in range(5): s.box(7+i*2,3,0,1.4,3,1.2,rng.choice(('corr','steel','panelb')))
            shelf(s,1,8.2,0,3.4,2.2,5,rng); desk(s,1,2,0,2.4,1,rng=rng)
        # F4 patio, offices
        z=3.4
        for x in (-10.1,-3.9,4.5,11): wall(x,z,y0=-8.6 if x>0 else -8.6,y1=8.8 if x>0 else -3)
        with s.at(0,0,z):
            s.box(-7,0,0,5.6,5.6,.03,'tiles'); 
            for (x,y) in ((-9,2),(-5,2),(-5,-2)): s.box(x,y,0,.7,.7,.5,'concrete'); blob(s,x,y,1.1,.7,'leaf',rng)
            for x in (0,2.6): desk(s,x,1,0,rng=rng);monitor(s,x,1.15,.76); ochair(s,x,.2,180)
            shelf(s,7.6,8.2,0,4,2.2,5,rng); s.box(7.6,1,0,3.4,1.4,.75,'wood')
            for x in(6.4,7.6,8.8): chair(s,x,-.3,180); chair(s,x,2.2,0)
            for i in range(3): shelf(s,13+i*1.4,8.1,0,1.3,2.2,5,rng)
        # F5 balcony
        z=6.8
        for x in (4.5,11): wall(x,z)
        with s.at(0,0,z):
            for (a,b) in (((-10,-3),(-4,-3)),((-4,-3),(-4,3)),((-10,3),(-4,3)),((-10,-3),(-10,3))):
                cx,cy=(a[0]+b[0])/2,(a[1]+b[1])/2;L=abs(a[0]-b[0])+abs(a[1]-b[1]);r=0 if a[1]==b[1] else 90
                for h in(.35,.7,1.02): s.box(cx,cy,h,L,.04,.04,'steel',r=r)
            for x in(-1.5,1.6): desk(s,x,2,0,rng=rng); monitor(s,x,2.15,.76); ochair(s,x,1.2,180)
            shelf(s,0,8.2,0,5,2.2,5,rng); desk(s,7.5,2,0,2.4,rng=rng); shelf(s,7.6,8.2,0,4,2.2,5,rng); s.box(13.6,3,0,3,3,1.1,'paperb')
        s.mark('balcony',-7,-3.8,6.8)
        # F6 counting room (high wing) + office
        z=10.2; wall(-3.9,z,y0=3,y1=8.8); wall(2.1,z,'wallg'); wall(5.2,z,'wallg'); 
        with s.at(0,0,z):
            s.box(2.1,-5,0,.32,1.5,2.4,'steel');
            for i in range(3):
                s.box(10.5,-5+i*3.6,.0,8.6,1.1,.78,'panelw',top='steel')
                for j in range(5): s.box(7.2+j*1.6,-5+i*3.6+.1,.78,.55,.5,.38,'plgrey',b=.04); s.box(7.7+j*1.6,-5+i*3.6-.2,.78,.3,.5,.16,'moneyr' if j%2 else 'money')
                for j in range(4): ochair(s,7.4+j*2,-5.9+i*3.6,180)
            for i in range(6):
                X=6.2+i*1.7; 
                for a in (0,1.6): 
                    for q in range(5): s.box(X-.75+q*.38,6.6+a*0,0,.02,.02,2.3,'dsteel')
                s.box(X,7.8,.1,1.3,1.1,.9+.8*rng.random(),'red'); s.box(X,7.8,1.85,1.2,1.,.25,'money'); s.box(X+.8,7.6,0,.05,2.0,2.3,'dsteel')
            s.box(3.6,8,0,1.6,1.2,2.4,'steel'); desk(s,-.8,1.8,0,2,rng=rng); shelf(s,-.8,8.2,0,4,2.2,5,rng); monitor(s,-.8,2,.76); ochair(s,-.8,.9,180)
        def fill(z,x0,x1,kind='office'):
            with s.at(0,0,z):
                for x in np.arange(x0+1.3,x1-.8,2.35):
                    for y in (-6.4,-3.0):
                        if x>-10.6 and x<-3.4 and z>3 and y>-4: continue
                        if kind=='office':
                            desk(s,x,y,rng.choice((0,0,180)),1.6,.8,'woodl',papers=3,rng=rng); monitor(s,x+.2,y+.1,.755,rng.choice((0,20,-20)),.55,.34); ochair(s,x,y-.8,180+rng.uniform(-30,30),rng.choice(('black','teal','fabric')))
                        elif kind=='store':
                            shelf(s,x,y,90,1.8,2.1,4,rng,rng.choice(('binders','grey')),'dsteel',.6); s.box(x+.8,y+.3,0,.7,.6,rng.uniform(.4,1.),rng.choice(('paperb','panelb','corr')))
                        elif kind=='lounge':
                            s.box(x,y,0,1.7,.8,.42,'fabrico',b=.05); s.box(x,y+.36,.42,1.7,.14,.4,'fabrico',b=.04); s.box(x,y-1.0,.36,.9,.5,.05,'wood'); s.box(x,y-1.0,0,.1,.1,.36,'black')
        fill(0,-16.6,-11.2,'store');fill(0,-3.2,5.2);fill(3.4,-16.6,-10.3);fill(3.4,-3.7,4.2);fill(3.4,4.7,10.8,'lounge');fill(3.4,11.2,16.6,'store');fill(6.8,-16.6,-10.4,'lounge');fill(6.8,-3.6,4.2);fill(6.8,4.7,10.8);fill(6.8,11.2,16.6,'store');fill(10.2,-16.6,-10.4,'store');fill(10.2,-3.6,1.6);fill(-3.4,-16.6,-12.3,'store');fill(-3.4,-11.6,-3.6,'store');fill(-3.4,6.9,12.2,'store')
        with s.at(0,0,0):
            desk(s,-7.3,-5.2,180,4.4,1,'panelb',papers=3,rng=rng); [monitor(s,-8.7+i*1.4,-5.0,.76,0,.9,.55) for i in range(3)]; [ochair(s,x,-6.4,180) for x in(-8,-6.4)]
            for i in range(2): s.box(8+i*4.4,-5.5,0,2.2,4.6,2.3,'panelw',b=.12); s.box(8+i*4.4,-7.7,.9,1.9,.1,.9,'black'); s.box(8+i*4.4,-5.5,1.2,2.24,2.2,.12,'teal')
        # lift
        s.box(3.65,5.2,-3.4,1.5,.12,16.7,'steel'); 
        for x in(2.95,4.35): s.box(x,4.5,-3.4,.08,1.4,16.7,'dsteel')
        with s.group('lift',ghost=True): s.box(3.65,4.4,0,1.2,1.1,1.5,'steel'); s.box(3.65,4.2,1.5,.9,.8,.4,'money')
        # room lights
        def L(x,y,z,w,e,c='#ffe3bd',d=1.4): s.area(x,y,z+FH-.45,x,y,z,c,e,w,d); s.box(x,y,z+FH-.36,w,d*.3,.06,'panelw'); s.quad((x-w/2,y+d*.14,z+FH-.37),(x+w/2,y+d*.14,z+FH-.37),(x+w/2,y-d*.14,z+FH-.37),(x-w/2,y-d*.14,z+FH-.37),'tubew' if c!='#dcebff' else 'tube')
        for x in(-1,4.4): L(x,-1,-3.4,2.6,260,'#ffd9a0')
        L(-7.5,-1,-3.4,2,60); L(9.5,-1,-3.4,2,70);L(14.7,-1,-3.4,1.6,60);L(-14.5,-1,-3.4,1.6,50)
        L(-7.2,0,0,3,70,'#9fc4dd'); L(1,-1,0,3,150);L(11,-1,0,5,160,'#dcebff');L(-14,-1,0,2,60)
        L(.4,-1,3.4,4,130);L(7.7,-1,3.4,3,150);L(14,-1,3.4,2.6,70);L(-13.5,-1,3.4,2.4,60)
        L(.4,-1,6.8,4,110);L(7.7,-1,6.8,3,110);L(14,-1,6.8,2.6,60);L(-13.5,-1,6.8,2.4,60)
        for y in(-4.4,1.4): L(11,y,10.2,8,340,'#dcebff')
        L(-1,-1,10.2,3,130)
        s.area(-7,0,13.5,-7,0,3.5,'#9cc0e6',260,4); s.sun(.45,.55,-.7,'#8fb4ea',.7,3)
        with s.group('facade',ghost=True): facade(s,rng)
        with s.group('front',ghost=True):
            s.box(0,-14.6,-3.8,40,10.6,3.8,'earth',top='asphalt'); s.box(0,-14.6,-5.2,40,10.6,1.4,'plinth'); street_ = 0; s.box(0,-15.5,.0,40,8,.02,'asphaltd'); s.box(0,-10.1,0,40,2.2,.14,'kerb',top='paving'); 
            for i in range(-4,5): s.box(i*4,-15.5,.025,1.8,.14,.006,'line')
        for x in(-14,0,14): s.point(x,-13,6.5,'#ffb765',900)
        s.probes(-16,-7,-2.9,16,7,12.,8,3,8)
    return s
@reg
def depot(): return depot_set('depot')
@reg
def depotdawn(): return depot_set('depotdawn',0,1)
@reg
def depotcut(): return depot_set('depotcut',1)
@reg
def city(name='city',dawn=0):
    rng=random.Random(11); s=Set(name,4096,40,world=DAWN if dawn else NIGHT,ws=.6 if dawn else 1.1)
    water(s,-160,-160,160,160,0,10,.06); W=('plastero','plastery','plasterr','plasterp','plasterw','plasterg','bricky','brick')
    def island(cx,cy,rx,ry,rows,seed,fl=(3,6)):
        q=random.Random(seed); P=[(cx+rx*(1+.08*math.sin(3*a+seed))*math.cos(a),cy+ry*(1+.1*math.cos(2*a+seed))*math.sin(a)) for a in np.linspace(0,2*math.pi,34)[:-1]]
        s.poly(P,-.5,1.0,'rock','paving')
        for (yy,off) in rows:
            hw=rx*math.sqrt(max(0,1-(yy/ry)**2))*.86; x=-hw+off
            while x<hw-3:
                w=q.uniform(4.5,8.5)
                if x+w>hw: break
                if q.random()<.94: bldg(s,cx+x+w/2,cy+yy,w-.05,q.uniform(5.4,6.6),q.randint(*fl),q.choice(W),q,r=0,z=1.0,roof='pitch',lit=.30 if not dawn else .16,cw=1.7,ww=.75,wh=1.35,fh=2.7,rm=q.choice(('rooft','rooft','roofb','copper')),detail=0,frame='plasterw')
                x+=w+(0 if q.random()<.8 else 2.2)
        for i in range(14):
            a=q.random()*6.28; tree(s,cx+rx*.93*math.cos(a),cy+ry*.93*math.sin(a),3.6,q,1.0)
        for i in range(12):
            a=i/12*6.28; X,Y=cx+rx*.965*math.cos(a),cy+ry*.965*math.sin(a); s.cyl((X,Y,1),(X,Y,4.2),.05,'dsteel',n=5,caps=False); s.box(X,Y,4.2,.3,.3,.34,'bulb'); s.point(X,Y,4.0,'#ffb060',330 if not dawn else 120,r=.2)
    def spire(x,y,h,m,rm):
        s.box(x,y,1,4.2,4.2,h*.5,m); 
        for i in range(4): s.quads([[(x+(-2.3 if i in(0,3) else 2.3),y+(-2.3 if i<2 else 2.3),1+h*.5),(x+(2.3 if i in(0,1) else -2.3),y+(-2.3 if i in(0,3) else 2.3),1+h*.5),(x,y,1+h),(x,y,1+h)]],[[[0,0],[4,0],[2,6],[2,6]]],rm)
        s.cyl((x,y,1+h),(x,y,h+3),.06,'gold',n=5)
        for r in range(4):
            with s.at(x,y,0,r*90): s.box(0,-2.12,1+h*.33,1.1,.06,2.2,'winw2' if not dawn else 'wind')
    island(0,0,34,21,((-15,2),(-7.6,0),(0,0),(7.6,0),(15,3)),3); spire(6,-3.7,30,'brick','copper'); spire(-14,4,22,'plasterp','roofb')
    island(-62,26,30,17,((-10,1),(-2,0),(6,1)),5); spire(-60,30,27,'plasterw','copper'); island(60,30,30,18,((-11,0),(-3,2),(5,0)),7); spire(66,24,20,'brickd','copper')
    island(-56,-32,26,15,((-8,1),(0,0),(8,1)),9,(3,5)); island(56,-30,24,14,((-7,0),(1,1)),13,(2,4)); island(0,56,40,16,((-9,0),(-1,1),(7,0)),15,(4,6)); spire(-8,54,32,'brick','copper')
    def bridge(x0,y0,x1,y1):
        L=math.hypot(x1-x0,y1-y0);a=math.degrees(math.atan2(y1-y0,x1-x0))
        with s.at((x0+x1)/2,(y0+y1)/2,0,a):
            s.box(0,0,1.3,L,3.4,.35,'concrete',top='asphalt',bot=True)
            for q in(-1,1): s.box(0,q*1.6,1.65,L,.1,.5,'dsteel')
            n=int(L/6)
            for i in range(n): X=-L/2+L*(i+.5)/n; s.box(X,0,-.4,.9,2.6,1.8,'rock'); s.box(X,1.5,1.65,.06,.06,2.4,'dsteel'); s.box(X,1.5,4.05,.25,.25,.28,'bulb'); s.point(X,1.4,3.8,'#ffb060',160 if not dawn else 50,r=.2)
    bridge(-32,6,-40,15);bridge(32,8,38,18);bridge(-28,-12,-38,-22);bridge(27,-12,38,-21);bridge(2,20,2,42)
    if dawn: s.sun(-.85,.35,-.22,'#ffae78',3.0,3)
    else: s.sun(.45,.5,-.7,'#8fb4ea',.9,3)
    s.probes(-70,-60,1,70,60,20,8,7,3); return s
@reg
def citydawn(): return city('citydawn',1)
@reg
def maptable():
    import cv2; from shapely.geometry import Polygon
    im=np.array(Image.open('/root/at/research/map.png').convert('RGB')).astype(int); P=json.load(open('/root/at/research/map.json'))
    d=np.abs(im-np.array([170,211,223])).sum(2); w=(d<26)|((im[...,2]>im[...,0]+18)&(im[...,2]>=im[...,1]-3)&(im[...,2]>150)); w=w.astype(np.uint8); w=cv2.morphologyEx(w,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); w=cv2.morphologyEx(w,cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
    X0,X1,Y0,Y1=330,1190,170,990; land=(1-w)[Y0:Y1,X0:X1]; S=.01; cx,cy=(X0+X1)/2,(Y0+Y1)/2
    f=lambda x,y:((x-cx)*S,-(y-cy)*S)
    s=Set('maptable',4096,48,world=(.015,.022,.03)); rng=random.Random(2)
    s.box(0,0,-.95,40,40,.02,'studio'); W,H=(X1-X0)*S,(Y1-Y0)*S
    s.box(0,0,-.14,W+.5,H+.5,.13,'woodd',b=.02); s.box(0,0,-.01,W+.06,H+.06,.012,'black')
    for a in(-1,1):
        for b in(-1,1): s.box(a*(W/2-.1),b*(H/2-.1),-.95,.22,.22,.82,'woodd')
    for i in range(8):
        for j in range(8): a=-W/2+W*i/8;b=-H/2+H*j/8; s.quad((a,b,.006),(a+W/8,b,.006),(a+W/8,b+H/8,.006),(a,b+H/8,.006),'water')
    cs,hr=cv2.findContours(cv2.copyMakeBorder(land,1,1,1,1,cv2.BORDER_CONSTANT,value=0),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    for i,c in enumerate(cs):
        if hr[0][i][3]>=0 or cv2.contourArea(c)<14: continue
        A=[]
        k=hr[0][i][2]; hs=[]
        while k>=0:
            if cv2.contourArea(cs[k])>10: h=cv2.approxPolyDP(cs[k],.9,True)[:,0]; hs.append([f(x+X0-1,y+Y0-1) for x,y in h]) if len(h)>2 else 0
            k=hr[0][k][0]
        c=cv2.approxPolyDP(c,.9,True)[:,0]
        if len(c)<3: continue
        p=[f(x+X0-1,y+Y0-1) for x,y in c]; s.poly(p,0,.045,'wood','paperb',[h for h in hs if len(h)>2])
    sub=im[Y0:Y1,X0:X1]; grey=(np.ptp(sub,axis=2)<9)&(sub[...,0]>175)&(sub[...,0]<232)&(land>0); green=(sub[...,1]-sub[...,0]>22)&(land>0)&(sub[...,2]<sub[...,1]-20)
    grey=cv2.erode(grey.astype(np.uint8),np.ones((2,2)))
    from scipy.ndimage import uniform_filter; den=uniform_filter(grey.astype(float),25)
    ys,xs=np.where(grey>0); o=np.random.default_rng(1).permutation(len(ys))[:5200]; dc=np.hypot(xs+X0-604,ys+Y0-812)
    for i in o:
        x,y=f(xs[i]+X0,ys[i]+Y0); h=.018+.05*den[ys[i],xs[i]]*rng.random()+.05*math.exp(-(dc[i]/28)**2)*rng.random(); s.box(x,y,.045,rng.uniform(.014,.028),rng.uniform(.014,.028),h,rng.choice(('ivory','paper','concretel','white')),r=rng.choice((0,0,30,60)))
    ys,xs=np.where(green); o=np.random.default_rng(2).permutation(len(ys))[:4200]
    for i in o:
        x,y=f(xs[i]+X0,ys[i]+Y0); h=rng.uniform(.045,.08); r=h*.34; a0=rng.random()*3; q=[(x+r*math.cos(a0+k*2.094),y+r*math.sin(a0+k*2.094),.045) for k in range(3)]
        for k in range(3): s.quads([[q[k],q[(k+1)%3],(x,y,.045+h),(x,y,.045+h)]],[[[0,0],[.05,0],[.02,.05],[.02,.05]]],'pine' if i%3 else 'pined')
    red=(sub[...,0]>200)&(sub[...,1]<130)&(sub[...,2]<150)
    for k,v in P.items():
        if k in('size','mpp'): continue
        X,Y=f(*v); s.meta['marks'][k]=[X,Y,.05]
    s.area(-3.5,-3.5,5.5,0,0,0,'#ffdcb0',330,2.4); s.area(4.5,3.5,4,0,0,0,'#8fc1e0',240,2.); s.spot(.2,.2,6,0,-.8,0,'#fff0da',420,ang=60)
    s.probes(-4,-4,.1,4,4,2,3,3,2); s.meta['map']=[cx,cy,S]; return s
def forest(s,n,x0,y0,x1,y1,clear,rng,h=(7,12)):
    k=0
    for _ in range(n*6):
        if k>=n: break
        x,y=rng.uniform(x0,x1),rng.uniform(y0,y1)
        if any(a<=x<=c and b<=y<=d for a,b,c,d in clear): continue
        pine(s,x,y,rng.uniform(*h),rng); k+=1
def ground(s,w,d,h,top,side='earth',n=5,base=1.):
    for i in range(n):
        for j in range(n): s.quad((-w/2+w*i/n,-d/2+d*j/n,0),(-w/2+w*(i+1)/n,-d/2+d*j/n,0),(-w/2+w*(i+1)/n,-d/2+d*(j+1)/n,0),(-w/2+w*i/n,-d/2+d*(j+1)/n,0),top)
    s.box(0,0,-h,w,d,h-.002,side,skip='t'); s.box(0,0,-h-base,w+.6,d+.6,base,'plinth')
def grasses(s,n,x0,y0,x1,y1,clear,rng,h=.5,m=('grass','grassy','grassd')):
    for _ in range(n):
        x,y=rng.uniform(x0,x1),rng.uniform(y0,y1)
        if any(a<=x<=c and b<=y<=d for a,b,c,d in clear): continue
        a=rng.random()*3.14;w=h*.11;hh=h*rng.uniform(.6,1.5); dx,dy=w*math.cos(a),w*math.sin(a); lx,ly=rng.uniform(-.3,.3)*hh,rng.uniform(-.3,.3)*hh; s.quads([[(x-dx,y-dy,0),(x+dx,y+dy,0),(x+lx,y+ly,hh),(x+lx,y+ly,hh)]],[[[0,0],[.2,0],[.1,.3],[.1,.3]]],rng.choice(m))
@reg
def myttinge():
    rng=random.Random(21); s=Set('myttinge',4096,56,world=NIGHT,ws=1.2); studio(s,-2); ground(s,60,46,1.,'grassd')
    s.box(4,-2,0,30,15,.03,'asphalt'); s.box(-19,-12,0,24,4.4,.036,'asphalt'); s.box(-9.5,-8,0,5,6,.042,'asphalt'); s.box(0,-19,0,60,4.6,.03,'asphaltd')
    with s.at(-21,-15.4,0,0): s.box(0,0,0,4.4,4,.03,'asphalt')
    # hangar
    with s.at(6,6.5):
        s.box(0,3,0,19,.3,6,'corr'); s.box(-9.4,0,0,.3,6.2,6,'corr'); s.box(9.4,0,0,.3,6.2,6,'corr'); s.box(0,0,6,19.6,7,.35,'corr',top='roofb',bot=True); s.box(0,-3.05,4.9,19,.25,1.1,'corr'); 
        with s.group('door',ghost=False):
            for i in range(6): s.box(-7.6+i*2.75,-3.0,0,2.7,.16,4.9,'panelb'); s.box(-7.6+i*2.75,-3.10,2.4,2.7,.04,.1,'dsteel')
        s.box(-9.15,-2.6,0,.5,1.4,2.2,'black'); s.box(-9.62,-1.3,0,.1,1.0,2.15,'steel'); s.box(-9.62,-.4,1.2,.1,.2,.28,'black'); s.sign(0,-3.2,5.05,4.2,.75,timg('POLISFLYGET',512,92,'#1c4f93','#f1e9d8'))
        s.mark('pdoor',-9.9,-1.9,0); s.mark('farend',9.0,-3.9,0); s.cyl((-9.7,-1.3,2.6),(-9.7,-1.3,2.75),.12,'bulb'); s.point(-10.0,-1.3,2.6,'#ffc27a',220); s.spot(0,-3.6,5.6,0,-8,0,'#ffc890',1500,ang=140); s.box(0,-3.35,5.75,.8,.3,.14,'bulb')
        s.spot(8.5,-3.6,5.6,8,-6,0,'#ffc890',700,ang=120)
    # tank + pad
    s.cyl((-7,0,1.4),(-1.6,0,1.4),1.25,'white',n=20)if 0 else s.cyl((-13,3.0,1.5),(-8.2,3.0,1.5),1.3,'white',n=22)
    for x in(-12,-9.2): s.box(x,3,0,.4,2,.6,'concrete')
    s.sign(-10.6,1.69,1.2,1.6,.5,timg('JET A-1',256,80,'#a3241d','#f1e9d8'))
    s.cyl((8,-4.6,.03),(8,-4.6,.06),4.2,'concrete',n=32); 
    for a in(-1,1): s.box(8+a*1.1,-4.6,.065,.55,3.6,.01,'line')
    s.box(8,-4.6,.065,1.8,.5,.01,'line')
    cone_fence(s,[(-15,9),(-15,-4)],2.); s.box(-14,-9.8,0,.16,.16,1.0,'red'); s.box(-11.6,-9.8,.95,5,.10,.10,'line')
    forest(s,150,-29,-22.5,29,22.5,((-30,-23,22,-5),(-18,-22,20,12)),rng); grasses(s,5200,-29,-22,29,22,((-6,-10,20,12),(-30,-21.5,30,-16.6),(-30,-14.3,-5,-9.6),(-30,-17,-19,-12)),rng,.32)
    lamp(s,-16.4,-10.0,6,r=150,e=900); s.mark('fire',-24.5,-15.2,0)
    s.sun(.4,.5,-.7,'#8fb4ea',1.3,3); s.probes(-28,-21,.5,20,8,4,9,6,2); return s
@reg
def norrtalje():
    rng=random.Random(5); s=Set('norrtalje',4096,56,world=NIGHT,ws=1.2); studio(s,-2); ground(s,52,42,1.,'grassd')
    s.box(0,-8,0,34,13,.03,'concrete'); s.box(-20,-10,0,12,4.4,.024,'asphalt')
    # canvas hangar (arched), open front group
    with s.at(0,5):
        n=12; R_=7.2; pr=None
        for i in range(n+1):
            a=math.pi*i/n; p=(R_*math.cos(a)*-1,6.2*math.sin(a))
            if pr: s.quad((p[0],-5.5,p[1]),(p[0],6,p[1]),(pr[0],6,pr[1]),(pr[0],-5.5,pr[1]),'canvas'); s.quad((pr[0]*.985,-5.5,pr[1]*.985),(pr[0]*.985,6,pr[1]*.985),(p[0]*.985,6,p[1]*.985),(p[0]*.985,-5.5,p[1]*.985),'canvas')
            pr=p
        for y in (-5.4,-1.6,2.2,5.9):
            pp=[(R_*.97*math.cos(math.pi*i/n),y,6.05*math.sin(math.pi*i/n)) for i in range(n+1)]; s.tube(pp,.07,'steel')
        for i in range(n): a,b=math.pi*i/n,math.pi*(i+1)/n; s.quads([[(R_*math.cos(b),5.95,0),(R_*math.cos(a),5.95,0),(R_*math.cos(a),5.95,6.2*math.sin(a)),(R_*math.cos(b),5.95,6.2*math.sin(b))]],[[[0,0],[1,0],[1,1],[0,1]]],'canvas')
        s.box(0,.3,.0,14,11.4,.035,'concreted')
        with s.group('door'): s.box(0,-5.55,4.6,9,.1,1.5,'canvas')
        s.box(5.4,4.6,0,1.8,.8,.95,'red'); s.box(-5.2,4.4,0,2.2,.9,.9,'wood'); 
        for i in range(4): s.cyl((-6+i*.7,2.4,0),(-6+i*.7,2.4,.88),.28,rng.choice(('blue','steel','red')),n=14)
        for y in(-3,2): s.box(0,y,5.55,1.6,.2,.08,'panelw'); s.box(0,y,5.5,1.5,.12,.04,'tube'); s.area(0,y,5.4,0,y,0,'#e6f0ff',420,1.5,.2)
        s.mark('heli',0,.6,.03); s.mark('slit',R_-.1,2.5,0)
    s.cyl((0,-9,.03),(0,-9,.05),4.6,'asphalt',n=30); s.cyl((0,-9,.05),(0,-9,.055),3.8,'concrete',n=30); s.mark('pad',0,-9,.06)
    bldg(s,-15,6,9,7,1,'plasterr',rng,roof='pitch',lit=.0,cw=2.6,detail=1); s.cyl((14,6,0),(14,6,7),.06,'white',n=6); s.quads([[(14,6,6.8),(15.8,6.2,6.5),(15.8,6.2,6.2),(14,6,6.1)]],[[[0,0],[1,0],[1,1],[0,1]]],'orange'); s.box(17,-4,0,4,2.4,2.2,'corrg')
    forest(s,130,-25,-20,25,20,((-24,-21,24,-1),(-20,-19,18,13)),rng); grasses(s,4600,-25.5,-20.5,25.5,20.5,((-17.4,-14.8,17.4,11.5),(-26,-12.4,-14,-7.7)),rng,.32); lamp(s,-11.5,-2.4,6,r=170,e=1100)
    s.sun(.4,.5,-.7,'#8fb4ea',1.3,3); s.probes(-24,-18,.6,20,10,7,8,6,3); return s
