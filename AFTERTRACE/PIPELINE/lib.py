"""Modular AFTERTRACE set pieces."""
import numpy as np, math, random
from kit import *
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FD='/root/at/fonts/'
def font(n,z): return ImageFont.truetype(FD+n+'.ttf',z)
def timg(t,w,h,bg='#1c4f93',fg='#ffffff',f='barlow-condensed-700',pad=.12,border=None):
    im=Image.new('RGBA',(w,h),bg); d=ImageDraw.Draw(im); ls=t.split('\n'); z=int(h*(1-pad*2)/len(ls))
    while z>6 and max(d.textlength(l,font=font(f,z)) for l in ls)>w*(1-pad): z-=1
    F=font(f,z); y=h/2-(len(ls)-1)*z*.52
    for l in ls: d.text((w/2,y),l,font=F,fill=fg,anchor='mm'); y+=z*1.04
    if border: d.rectangle((3,3,w-4,h-4),outline=border,width=max(2,h//40))
    return im
def wingrid(s,a,b,z0,cols,floors,fh,ww,wh,rng,lit=.3,frame='concreted',sill=True,z_off=.9,mats=('winw','winw2','winc'),first=0,detail=1):
    """windows on wall from a to b (2D points, outward normal = right of a->b)"""
    a=np.array(a,float);b=np.array(b,float);L=np.linalg.norm(b-a);u=(b-a)/L; ang=math.degrees(math.atan2(u[1],u[0]))
    with s.at(a[0],a[1],z0,ang):
        st=L/cols
        for f in range(first,floors):
            for c in range(cols):
                x=st*(c+.5); z=f*fh+z_off; m=rng.choice(mats) if rng.random()<lit else 'wind'
                s.quad((x-ww/2,-.03,z),(x+ww/2,-.03,z),(x+ww/2,-.03,z+wh),(x-ww/2,-.03,z+wh),m)
                if detail:
                    t=.06
                    s.box(x,-.05,z-t,ww+2*t,.10,t,frame); s.box(x,-.05,z+wh,ww+2*t,.10,t,frame)
                    s.box(x-ww/2-t/2,-.05,z,t,.10,wh,frame,skip='nt'); s.box(x+ww/2+t/2,-.05,z,t,.10,wh,frame,skip='nt')
                    if detail>1 or ww>1.1: s.box(x,-.045,z,.04,.05,wh,frame,skip='nt')
                    if detail>1: s.box(x,-.045,z+wh*.62,ww,.05,.04,frame,skip='n')
def bldg(s,x,y,w,d,floors,wall,rng,r=0,fh=3.2,roof='flat',lit=.25,ww=1.0,wh=1.5,cw=2.4,frame='plasterw',shop=None,z=0,detail=1,sides='sewn',rm=None,base='concreted'):
    H=floors*fh+.4
    with s.at(x,y,z,r):
        a,e=w/2,d/2; s.box(0,0,0,w,d,H,wall,top='roofb'); s.box(0,0,0,w+.16,d+.16,.5,base,skip='t' if 0 else '')
        for k,(p,q,L) in dict(s=((-a,-e),(a,-e),w),e=((a,-e),(a,e),d),n=((a,e),(-a,e),w),w=((-a,e),(-a,-e),d)).items():
            if k in sides: wingrid(s,p,q,0,max(1,int(L/cw)),floors,fh,ww,wh,rng,lit,frame,first=1 if (shop and k=='s') else 0,detail=detail)
        if roof=='flat':
            for (bx,by,bw,bd) in ((0,-e+.12,w,.24),(0,e-.12,w,.24),(-a+.12,0,.24,d),(a-.12,0,.24,d)): s.box(bx,by,H,bw,bd,.45,base)
            for i in range(max(1,int(w*d/60))): s.box(rng.uniform(-a+1.4,a-1.4),rng.uniform(-e+1.2,e-1.2),H,rng.uniform(.8,1.8),rng.uniform(.8,1.5),rng.uniform(.6,1.4),rng.choice(('panelg','steel','concreted')))
        else:
            h=d*.42; o=.35; m=rm or 'rooft'
            s.quad((-a-o,-e-o,H-.1),(a+o,-e-o,H-.1),(a+o,0,H+h),(-a-o,0,H+h),m); s.quad((a+o,e+o,H-.1),(-a-o,e+o,H-.1),(-a-o,0,H+h),(a+o,0,H+h),m)
            for q in (-1,1): s.quads([[(q*a,-e,H),(q*a,e,H),(q*a,0,H+h-.12),(q*a,0,H+h-.12)] if q>0 else [(q*a,e,H),(q*a,-e,H),(q*a,0,H+h-.12),(q*a,0,H+h-.12)]],[[[0,0],[d,0],[d/2,h],[d/2,h]]],wall)
            for i in range(max(1,int(w/6))):
                cx=-a+w*(i+.5)/max(1,int(w/6)); s.box(cx+.9,.5,H+h*.45,.7,.7,h*.55+.9,'brickd')
                if detail: s.box(cx-.8,-e*.52,H+h*.28,1.1,1.5,1.1,wall,top=m); s.quad((cx-1.15,-e*.52-.77,H+h*.28+.2),(cx-.45,-e*.52-.77,H+h*.28+.2),(cx-.45,-e*.52-.77,H+h*.28+.95),(cx-1.15,-e*.52-.77,H+h*.28+.95),rng.choice(('winw2','wind','wind')))
        if shop:
            aw,txt,bgc=shop; s.box(0,-e-.02,.3,w-.8,.1,2.6,'black'); n=max(2,int(w/2.4))
            for i in range(n): X=-w/2+.55+(w-1.1)*(i+.5)/n; s.quad((X-(w-1.1)/n*.46,-e-.09,.45),(X+(w-1.1)/n*.46,-e-.09,.45),(X+(w-1.1)/n*.46,-e-.09,2.65),(X-(w-1.1)/n*.46,-e-.09,2.65),'winw2')
            if aw:
                n=int(w/.45)
                for i in range(n): X=-w/2+.3+(w-.6)*i/n; g=(w-.6)/n; s.quad((X,-e-1.25,2.55),(X+g,-e-1.25,2.55),(X+g,-e-.05,3.15),(X,-e-.05,3.15),aw if i%2 else 'ivory')
            if txt: s.sign(0,-e-.14,3.2,min(w*.8,len(txt)*.42),.62,timg(txt,512,int(512*.62/min(w*.8,len(txt)*.42)),bgc,'#f1e9d8'))
    return H
def pine(s,x,y,h,rng,z=0,m=None):
    m=m or rng.choice(('pine','pined','pine')); a0=rng.random()*6; s.cyl((x,y,z),(x,y,z+h*.4),h*.018+.03,'trunk',n=5,caps=False); L=5; n=8
    for l in range(L):
        z0=z+h*(.14+.17*l);r=h*.20*(1-l/L*.80)*rng.uniform(.85,1.12);zt=z0+h*.27; P=[]
        for i in range(n+1): a=a0+l*.4+(i%n)*2*math.pi/n; rr=r*(1.12 if (i%n)%2 else .78); P.append((x+rr*math.cos(a),y+rr*math.sin(a),z0-(.06*h if (i%n)%2 else 0)))
        for i in range(0,n): s.quads([[P[i],P[i+1],(x,y,zt),(x,y,zt)]],[[[0,0],[1,0],[.5,1],[.5,1]]],m)
def tree(s,x,y,h,rng,z=0,m=None):
    m=m or rng.choice(('leaf','leaf','leafo','grass')); s.cyl((x,y,z),(x,y,z+h*.55),h*.022+.02,'trunk',r1=h*.012,n=6,caps=False)
    a0=rng.random()*6.3
    for i in range(11):
        a=a0+i*2.4;q=h*.19*math.sqrt(i/11); blob(s,x+q*math.cos(a),y+q*math.sin(a),z+h*(.84-.30*(i/11)+rng.uniform(-.05,.05)),h*rng.uniform(.10,.155),m,rng,8,5)
def blob(s,x,y,z,r,m,rng,n=7,k=4):
    j=[[rng.uniform(.82,1.15) for _ in range(n)] for _ in range(k+1)]; g=lambda l,i:(lambda ph,th,q:(x+q*r*math.sin(ph)*math.cos(th),y+q*r*math.sin(ph)*math.sin(th),z+q*r*math.cos(ph)))(math.pi*(1-l/k),2*math.pi*(i%n)/n+l*.4,j[l][i%n] if 0<l<k else 1)
    for l in range(k):
        for i in range(n): s.quad(g(l,i),g(l,i+1),g(l+1,i+1),g(l+1,i),m)
def lamp(s,x,y,h=6,r=0,col='#ffb765',e=1500,arm=1.1,m='dsteel'):
    with s.at(x,y,0,r):
        s.cyl((0,0,0),(0,0,h),.07,m,r1=.045,n=8); s.tube([(0,0,h),(0,-arm*.5,h+.18),(0,-arm,h+.12)],.035,m); s.box(0,-arm-.12,h+.02,.24,.55,.1,m); s.quad((-.09,.1-arm-.12,h+.01),(.09,.1-arm-.12,h+.01),(.09,-.2-arm-.12,h+.01),(-.09,-.2-arm-.12,h+.01),'bulb')
        s.spot(0,-arm-.1,h-.05,0,-arm-.12,0,col,e,ang=140,r=.12,blend=.8); s.meta.setdefault('glow',[]).append((s.X@[0,-arm-.12,h,1])[:3].tolist())
def desk(s,x,y,r=0,w=1.5,d=.75,m='woodl',legs='dsteel',papers=1,rng=random):
    with s.at(x,y,0,r):
        s.box(0,0,.72,w,d,.035,m,bot=True)
        for a in(-1,1): s.box(a*(w/2-.05),0,0,.04,d-.1,.72,legs)
        s.box(0,d/2-.04,.35,w-.12,.02,.36,legs)
        for i in range(papers): s.box(rng.uniform(-w*.4,w*.4),rng.uniform(-d*.3,d*.2),.755,.21,.30,.006+rng.random()*.02,'paper',r=rng.uniform(-25,25))
def chair(s,x,y,r=0,m='fabric',legs='dsteel',arms=0):
    with s.at(x,y,0,r):
        s.box(0,0,.40,.46,.46,.07,m,b=.02,bot=True); s.box(0,.23,.52,.44,.05,.42,m,b=.015,r=0)
        for a in(-1,1):
            for q in(-1,1): s.box(a*.19,q*.19,0,.03,.03,.40,legs)
            if arms: s.box(a*.25,0,.64,.05,.40,.04,'wood'); s.box(a*.25,-.17,.40,.04,.04,.24,'wood')
        s.box(-.18,.23,.40,.03,.03,.2,legs);s.box(.18,.23,.40,.03,.03,.2,legs)
def ochair(s,x,y,r=0,m='black'):
    with s.at(x,y,0,r):
        s.box(0,0,.42,.50,.48,.08,m,b=.03,bot=True); s.box(0,.25,.56,.46,.07,.55,m,b=.03); s.cyl((0,0,.08),(0,0,.42),.03,'steel',n=8)
        for i in range(5): a=i*1.2566; s.tube([(0,0,.10),(.28*math.cos(a),.28*math.sin(a),.05)],.02,'dsteel',n=5)
def monitor(s,x,y,z,r=0,w=.52,h=.32,im=None,m='screen',stand=1):
    with s.at(x,y,z,r):
        zz=.12 if stand else 0; s.box(0,.025,zz,w+.03,.04,h+.03,'black'); k=s.img(im) if im is not None and not isinstance(im,int) else (im if im is not None else -1)
        s.quad((-w/2,0,zz+.015),(w/2,0,zz+.015),(w/2,0,zz+.015+h),(-w/2,0,zz+.015+h),m,img=k)
        if stand: s.box(0,.05,0,.05,.03,.14,'black'); s.box(0,.05,0,.22,.16,.015,'black')
def shelf(s,x,y,r=0,w=1.2,h=2.,n=5,rng=random,fill='binders',m='wood',d=.32):
    with s.at(x,y,0,r):
        for a in(-1,1): s.box(a*(w/2-.015),0,0,.03,d,h,m)
        s.box(0,d/2-.01,0,w,.02,h,m)
        for i in range(n+1):
            z=h*i/n if i<n else h-.03; s.box(0,0,z,w-.06,d-.02,.025,m)
            if i<n and fill:
                X=-w/2+.06
                while X<w/2-.1:
                    t=rng.uniform(.05,.08) if fill=='binders' else rng.uniform(.02,.05); hh=min(h/n-.06,rng.uniform(.28,.32) if fill=='binders' else rng.uniform(.18,.28))
                    if rng.random()<.9: s.box(X+t/2,-.02,z+.025,t*.94,.24,hh,rng.choice(('black','navy','red','ivory','teal','paperb','dsteel','woodd') if fill!='grey' else('steel','plgrey')))
                    X+=t
def dlamp(s,x,y,z,r=0,col='#ffc58a',e=60,m='black',aim=(0,-.35,0)):
    with s.at(x,y,z,r):
        s.cyl((0,0,0),(0,0,.02),.09,m); s.tube([(0,0,.02),(0,.10,.28),(0,-.12,.44)],.01,m); s.cyl((0,-.12,.46),(0,-.20,.37),.03,m,r1=.075,n=12,caps=False); s.cyl((0,-.19,.385),(0,-.195,.38),.06,'bulb',n=10); s.spot(0,-.21,.36,aim[0],aim[1]-.2,aim[2],col,e,ang=115,r=.04)
def room(s,w,d,h,floor,wall,ceil=None,walls='nwe',skirting='black',z=0,wins=None,t=.18):
    """interior shell; open to the south for camera"""
    a,e=w/2,d/2; s.box(0,0,z-.25,w+.4,d+.4,.25,'plinth',top=floor)
    if 'n' in walls: s.box(0,e+t/2,z,w+2*t,t,h,wall); s.box(0,e-.015,z,w,.03,.1,skirting)
    if 'w' in walls: s.box(-a-t/2,0,z,t,d,h,wall); s.box(-a+.015,0,z,.03,d,.1,skirting)
    if 'e' in walls: s.box(a+t/2,0,z,t,d,h,wall); s.box(a-.015,0,z,.03,d,.1,skirting)
    if ceil: s.quad((-a,e,z+h),(a,e,z+h),(a,-e,z+h),(-a,-e,z+h),ceil)
def tubes(s,x,y,z,n=1,L=1.3,r=0,e=120,col='#e8f1ff',gap=2.2,m='tube'):
    for i in range(n):
        with s.at(x,y+(i-(n-1)/2)*gap,z,r): s.box(0,0,-.06,L,.22,.06,'panelw'); s.quad((-L/2+.04,.07,-.065),(L/2-.04,.07,-.065),(L/2-.04,-.07,-.065),(-L/2+.04,-.07,-.065),m); s.area(0,0,-.09,0,0,-3,col,e,L*.9,.12)
def studio(s,z=-.6,R=400,m='studio'):
    s.d,o=.12,s.d
    for r0,r1,n in ((0,60,1),):
        N=6
        for i in range(N):
            for j in range(N):
                a=-60+120*i/N;b=-60+120*j/N;q=120/N; s.quad((a,b,z),(a+q,b,z),(a+q,b+q,z),(a,b+q,z),m)
    s.d=o; 
    for (a,b,c,d) in ((-R,-R,R,-60),(-R,60,R,R),(-R,-60,-60,60),(60,-60,R,60)): s.d=.01; s.quad((a,b,z),(c,b,z),(c,d,z),(a,d,z),m); s.d=o
def cone_fence(s,pts,h=2.,m='steel',barb=1):
    for a,b in zip(pts[:-1],pts[1:]):
        a=np.array(a,float);b=np.array(b,float);L=np.linalg.norm(b-a);n=max(1,int(L/2.5))
        for i in range(n+1): p=a+(b-a)*i/n; s.box(p[0],p[1],0,.06,.06,h,m)
        ang=math.degrees(math.atan2(*(b-a)[::-1])); c=(a+b)/2
        for z in np.linspace(.15,h-.05,7): s.box(c[0],c[1],z,L,.018,.018,m,r=ang)
def water(s,x0,y0,x1,y1,z=0,n=6,d=.15):
    o=s.d;s.d=d
    for i in range(n):
        for j in range(n): a=x0+(x1-x0)*i/n;b=y0+(y1-y0)*j/n; s.quad((a,b,z),(a+(x1-x0)/n,b,z),(a+(x1-x0)/n,b+(y1-y0)/n,z),(a,b+(y1-y0)/n,z),'water')
    s.d=o
