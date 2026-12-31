"""Vehicles and movable props as SDF/box actors. Front faces -Y. Output npz with parts split by bone (0 body, 1.. movable)."""
import numpy as np, sys, os
sys.path.insert(0,'/root/at/pl')
from sdf import *; from kit import srgb
out='/root/at/chars'
class B:
    def __init__(s): s.L=[]
    def lay(s,fn,lo,hi,h,col,gloss=.4,emit=0,bone=0,keep=9000):
        g=G(lo,hi,h); d=fn(g.P); v,f,n=g.mesh(d)
        if len(f)==0: print('empty',col); return
        if len(f)>keep: v,f,n=decimate(v,f,keep/len(f))
        s.L.append((v,f,n,srgb(col),gloss,emit,bone))
    def box(s,c,h,col,gloss=.3,emit=0,bone=0,rz=0):
        c=np.array(c,float);h=np.array(h,float); V=[];N=[];F=[]
        for ax in range(3):
            for sg in (-1,1):
                n=np.zeros(3);n[ax]=sg;u=np.zeros(3);u[(ax+1)%3]=1;w=np.cross(n,u); k=len(V); V+=[c+h*(n-u-w),c+h*(n+u-w),c+h*(n+u+w),c+h*(n-u+w)];N+=[n]*4;F+=[[k,k+1,k+2],[k,k+2,k+3]]
        V=np.array(V);N=np.array(N)
        if rz: a=np.radians(rz);R=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]);V=(V-c)@R.T+c;N=N@R.T
        s.L.append((V,np.array(F),N,srgb(col),gloss,emit,bone))
    def cyl(s,a,b,r,col,gloss=.3,emit=0,bone=0,n=18,r2=None):
        a=np.array(a,float);b=np.array(b,float);r2=r if r2 is None else r2;d=(b-a)/np.linalg.norm(b-a);u=np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0]);u/=np.linalg.norm(u);w=np.cross(d,u);t=np.linspace(0,2*np.pi,n,endpoint=False);C=np.cos(t)[:,None]*u+np.sin(t)[:,None]*w
        V=np.concatenate([a+C*r,b+C*r2,a+C*r,b+C*r2,[a],[b]]);N=np.concatenate([C,C,np.tile(-d,(n,1)),np.tile(d,(n,1)),[-d],[d]]);F=[]
        for i in range(n): j=(i+1)%n; F+=[[i,j,n+j],[i,n+j,n+i],[4*n,2*n+j,2*n+i],[4*n+1,3*n+i,3*n+j]]
        s.L.append((V,np.array(F),N,srgb(col),gloss,emit,bone))
    def save(s,name,aofn=None):
        V=np.concatenate([l[0] for l in s.L]);N=np.concatenate([l[2] for l in s.L]);N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6);off=np.cumsum([0]+[len(l[0]) for l in s.L]);F=np.concatenate([l[1]+k for l,k in zip(s.L,off)])
        ao=np.clip(.45+V[:,2]/.8,.35,1) if aofn is None else np.clip(aofn(V),.2,1)
        C=np.concatenate([np.tile([*l[3],1.],(len(l[0]),1)) for l in s.L]);C[:,3]=ao; Gm=np.concatenate([np.tile([l[4],l[5],0],(len(l[0]),1)) for l in s.L]); bi=np.concatenate([np.tile([l[6],0,0,0],(len(l[0]),1)) for l in s.L]);bw=np.tile([1.,0,0,0],(len(V),1))
        np.savez_compressed(f'{out}/{name}.npz',V=V.astype('f4'),N=N.astype('f4'),C=C.astype('f4'),G=Gm.astype('f4'),F=F.astype('i4'),BI=bi.astype('f4'),BW=bw.astype('f4')); print(name,len(V),len(F),flush=True)
def wheels(b,x,ys,r,w=.2):
    for i,y in enumerate(ys):
        for s in (-1,1): b.cyl((s*(x-w/2),y,r),(s*(x+w/2),y,r),r,'#0d0e10',.15); b.cyl((s*(x+w/2-.02),y,r),(s*(x+w/2+.012),y,r),r*.62,'#8b9095',.6)
def car(name,L=4.6,W=1.8,H=1.45,paint='#2b3036',wagon=0,police=0,hb=.95,rust=0):
    b=B(); hl=L/2;hw=W/2; wb=(-hl*.62,hl*.60); r=.32
    def body(P):
        d=box(P,(0,0,.56),(hw,hl,.27),.12); q=np.abs(P[...,1]); nose=np.maximum(0,q-(hl-.75)); d=np.maximum(d,P[...,2]-(.86-nose*.16)); d=np.maximum(d,np.abs(P[...,0])-(hw-.12*nose**1.5))
        for y in wb: d=ss(d,cap(P,(-2,y,r+.02),(2,y,r+.02),r+.055),.02)
        return d
    y0,y1=-.95,(hl-.12 if wagon else hl*.62)
    def gh(P,o=0.):
        z=(P[...,2]-.80)/(H-.80); fr=y0+.05+z*.75; bk=y1-(z*.22 if wagon else z*.62); d=np.maximum(np.maximum(fr-P[...,1],P[...,1]-bk)*.8,np.abs(P[...,0])-(hw-.06-.20*np.clip(z,0,1))*1.); d=np.maximum(np.maximum(d,P[...,2]-H),.78-P[...,2]); return su(d,d,.001)-.0+o
    b.lay(body,(-hw-.05,-hl-.05,.2),(hw+.05,hl+.05,.95),.035,paint,.65,keep=12000)
    b.lay(lambda P:gh(P,.014),(-hw-.05,-hl,.75),(hw+.05,hl,H+.05),.03,'#0d1318',.85,keep=5000)
    def frame_(P):
        d=gh(P); z=(P[...,2]-.80)/(H-.80); roof=(H-.055)-P[...,2]; pil=np.minimum(np.abs(P[...,1]-(.12))-.035,np.minimum(np.abs(P[...,1]-(y1-(z*.22 if wagon else z*.62)-.07))-.05,np.minimum(np.abs(P[...,1]-(y0+.05+z*.75+.03))-.035,np.abs(P[...,1]-(y1-1.0 if wagon else 9))-.03))); side=np.abs(P[...,0])-(hw-.06-.20*np.clip(z,0,1)-.05); keep=np.minimum(roof,np.maximum(pil,-side)); return np.maximum(d,keep)
    b.lay(frame_,(-hw-.05,-hl,.78),(hw+.05,hl,H+.05),.028,paint,.65,keep=9000)
    wheels(b,hw-.10,wb,r)
    for s in (-1,1):
        b.box((s*(hw-.33),-hl+.045,.66),(.17,.05,.06),'#fff2d8',.6,emit=6); b.box((s*(hw-.27),hl-.035,.70),(.15,.045,.06),'#c01810',.5,emit=1.6)
        b.box((s*(hw+.045),-.62,.93),(.07,.05,.055),paint,.5)
    b.box((0,-hl-.0,.50),(.45,.02,.09),'#0f1215',.3); b.box((0,-hl-.012,.40),(.26,.01,.055),'#d9d6cc',.2); b.box((0,hl+.0,.55),(.26,.012,.055),'#d9d6cc',.2)
    if police:
        for s in (-1,1):
            for i in range(-4,5):
                for j in range(2): b.box((s*(hw+.004),i*.42,.52+j*.16),(.006,.205,.078),'#1c4f93' if (i+j)%2 else '#e7c52b',.3)
        b.box((0,.05,H+.03),(.55,.12,.03),'#20252a',.4)
        for s in (-1,1): b.box((s*.35,.05,H+.085),(.17,.10,.045),'#2f7dff',.5,emit=1.,bone=1 if s<0 else 2)
    b.save(name)
def van(name,L=5.6,W=2.0,H=2.4,paint='#c9c7bf',armored=0,police=0,truck=0):
    b=B();hl=L/2;hw=W/2;r=.38
    def body(P): 
        z=P[...,2]; d=box(P,(0,0,H/2+.2),(hw,hl,H/2-.2),.1); d=np.maximum(d,(-hl+np.clip(z-1.05,0,9)*.75)-P[...,1]); 
        for y in (-hl*.62,hl*.6): d=ss(d,cap(P,(-3,y,r),(3,y,r),r+.07),.02)
        return d
    b.lay(body,(-hw-.1,-hl-.1,.2),(hw+.1,hl+.1,H+.1),.05,paint,.4,keep=12000); wheels(b,hw-.12,(-hl*.62,hl*.6),r,.26)
    b.lay(lambda P:np.maximum(np.maximum(body(P)-.012,np.abs(P[...,2]-1.62)-.33),np.maximum(P[...,1]-(-hl+1.55),-np.maximum(np.abs(P[...,1]-(-hl+1.02))-.03,(hw-.05)-np.abs(P[...,0])))),(-hw-.1,-hl-.1,1.2),(hw+.1,-hl+1.8,2.1),.035,'#0e151b',.85,keep=4000)
    for s in (-1,1): b.box((s*(hw-.3),-hl+.02,.75),(.2,.05,.09),'#fff2d8',.6,emit=6); b.box((s*(hw-.12),hl-.0,.95),(.08,.03,.18),'#c01810',.5,emit=1.6)
    if armored: 
        for s in (-1,1): b.box((s*(hw+.01),.6,1.35),(.012,1.6,.10),'#527D82',.3)
        b.box((0,hl+.01,1.35),(.75,.015,.85),'#8d9194',.3)
    if police:
        for s in (-1,1):
            for i in range(-5,6): 
                for j in range(2): b.box((s*(hw+.006),i*.46+.1,.72+j*.2),(.008,.225,.098),'#1c4f93' if (i+j)%2 else '#e7c52b',.3)
        for s in (-1,1): b.box((s*.45,-hl+1.5,H+.06),(.22,.14,.06),'#2f7dff',.5,emit=1.,bone=1 if s<0 else 2)
    b.save(name)
def heli(name,main='#d9d5ca',trim='#a3271d'):
    """light turbine helicopter; bones: 0 body,1 main rotor,2 tail rotor"""
    b=B()
    def cab(P): d=ell(P,(0,-.55,1.42),(.70,1.55,.78)); d=su(d,ell(P,(0,.55,1.75),(.52,1.30,.50)),.35); d=np.maximum(d,.72-P[...,2]); return d
    def full(P): return su(cab(P),cap(P,(0,1.2,1.78),(0,5.9,1.98),.30,.125),.35)
    def glass(P):
        g=np.minimum(np.maximum(P[...,1]+1.05-(P[...,2]-1.2)*.15,1.22-P[...,2]-.15*np.clip(-(P[...,1]+1.3),0,2)*3),np.maximum(np.abs(P[...,1]+.32)-.60,1.30-P[...,2])); g=np.minimum(g,np.maximum(np.abs(P[...,1]-.72)-.36,1.34-P[...,2])); g=np.maximum(g,P[...,2]-(1.98)); fr=np.minimum(np.abs(P[...,0])-.03,9); g=np.maximum(g,-np.where(P[...,1]<-.9,np.abs(P[...,0])-.025,1)); return g
    b.lay(lambda P:np.maximum(full(P),-np.maximum(glass(P),-(cab(P)+.03))),(-.8,-2.2,.65),(.8,6.2,2.35),.04,main,.6,keep=26000)
    b.lay(lambda P:np.maximum(cab(P)+.012,glass(P)-.01),(-.8,-2.2,.9),(.8,1.6,2.2),.035,'#0f1a21',.9,keep=8000)
    b.lay(lambda P:np.maximum(full(P)-.008,np.maximum(np.abs(P[...,2]-(1.02+.105*np.clip(P[...,1]+1.0,0,9)))-.10,-1)),(-.85,-2.25,.65),(.85,6.2,2.35),.035,trim,.6,keep=12000)
    b.lay(lambda P:U(box(P,(0,.35,2.22),(.26,.85,.17),.1),box(P,(0,.15,2.45),(.10,.12,.16),.04)),(-.4,-.7,2.0),(.4,1.4,2.7),.03,trim,.5,keep=5000)
    b.lay(lambda P:U(np.maximum(np.abs(P[...,0])-.03,np.maximum(np.abs(P[...,1]-5.75-(P[...,2]-2.)*.35)-.27,np.abs(P[...,2]-2.15)-.72)),np.maximum(np.abs(P[...,2]-1.95)-.025,np.maximum(np.abs(P[...,1]-4.3)-.16,np.abs(P[...,0])-.75))),(-.9,3.9,1.3),(.9,6.6,3.0),.03,trim,.5,keep=5000)
    for s in (-1,1):
        b.cyl((s*.98,-1.75,.05),(s*.98,1.25,.05),.045,'#2b2f33',.4); b.cyl((s*.98,-1.75,.05),(s*.98,-2.05,.22),.045,'#2b2f33',.4)
        for y in (-.95,.55): b.cyl((s*.98,y,.06),(s*.35,y,.85),.035,'#2b2f33',.4)
    b.cyl((0,.15,2.5),(0,.15,2.86),.05,'#5b6166',.5); b.cyl((0,.15,2.80),(0,.15,2.90),.14,'#3a3f44',.5,bone=1)
    b.box((0,.15,2.86),(.10,5.0,.016),'#1c2023',.3,bone=1); 
    for s in (-1,1): b.box((0,.15+s*4.6,2.862),(.102,.35,.017),'#c9a227',.3,bone=1)
    b.box((.16,5.95,2.05),(.012,.05,.80),'#24282c',.3,bone=2); b.cyl((0,5.95,2.05),(.18,5.95,2.05),.04,'#5b6166',.4)
    b.cyl((0,-1.62,.86),(0,-1.70,.80),.09,'#fff4dc',.8,emit=2.); b.cyl((0,5.6,2.2),(0,5.62,2.23),.03,'#ff2010',.5,emit=6)
    b.save(name,lambda V:.45+V[:,2]*.35)
def boat(name,col='#d8d4c9'):
    b=B()
    def hull(P): 
        y=P[...,1]; w=.95*np.clip(1-np.clip(-(y+.4)/2.7,0,1)**2.2,0,1)+.02; d=np.maximum(np.abs(P[...,0])-w*np.clip(.55+P[...,2]*.75,.2,1.05),np.maximum(np.abs(y)-2.9,P[...,2]-(.62+.10*np.clip(-y,0,3)))); return np.maximum(d,-.12-P[...,2])
    b.lay(lambda P:np.maximum(hull(P),-np.maximum(hull(P)+.10,.22-P[...,2])),(-1.2,-3.1,-.2),(1.2,3.1,1.1),.04,col,.5,keep=9000); b.lay(lambda P:np.maximum(hull(P)-.012,np.abs(P[...,2]-.45)-.05),(-1.2,-3.1,.3),(1.2,3.1,.6),.04,'#527D82',.5,keep=4000)
    b.lay(lambda P:np.maximum(np.abs(box(P,(0,-.55,.85),(.66,.30,.30),.1))-.015,.5-P[...,2]+(P[...,1]+.6)*.2),(-.8,-1,.5),(.8,-.1,1.3),.03,'#16242c',.9,keep=3000); b.box((0,.6,.42),(.6,.22,.12),'#3a4046'); b.box((0,2.98,.62),(.2,.18,.34),'#17191c',.6); b.save(name,lambda V:.6+V[:,2]*.5)
def small():
    b=B(); b.box((0,0,.14),(.22,.13,.12),'#a8322a',.35); b.box((0,0,.275),(.23,.14,.02),'#1c1e21',.3); b.cyl((0,0,.295),(0,0,.33),.022,'#ff2010',.5,emit=1.,bone=1,n=10); b.box((0,-.145,.2),(.05,.01,.03),'#c9c6bd',.3)
    for s in (-1,1): b.box((s*.08,0,.33),(.012,.02,.04),'#1c1e21')
    b.box((0,0,.365),(.09,.016,.012),'#1c1e21'); b.save('toolbox',lambda V:np.ones(len(V)))
    b=B(); b.lay(lambda P:su(ell(P,(0,0,.24),(.23,.19,.26)),ell(P,(.02,0,.52),(.09,.08,.09)),.08)+.008*np.sin(P[...,0]*40+P[...,2]*30),(-.3,-.3,0),(.3,.3,.65),.018,'#74746b',.05,keep=2500); b.save('sack',lambda V:.5+V[:,2])
    b=B(); b.box((-.21,0,1.5),(.022,.03,1.5),'#aeb4b8',.5); b.box((.21,0,1.5),(.022,.03,1.5),'#aeb4b8',.5)
    for i in range(10): b.cyl((-.21,0,.2+i*.29),(.21,0,.2+i*.29),.016,'#aeb4b8',.5,n=8)
    b.save('ladder',lambda V:np.ones(len(V)))
    b=B(); b.cyl((0,0,0),(0,0,.85),.018,'#a5794c',.2,n=8); b.box((0,0,.88),(.10,.04,.045),'#33383d',.5); b.save('hammer',lambda V:np.ones(len(V)))
    b=B(); b.box((0,.05,0),(.025,.33,.045),'#17191b',.4); b.box((0,.42,-.02),(.022,.12,.05),'#5a3b25',.2); b.cyl((0,-.28,0),(0,-.55,0),.012,'#17191b',.4,n=8); b.box((0,-.05,-.11),(.018,.045,.10),'#17191b',.3); b.save('rifle',lambda V:np.ones(len(V)))
    b=B(); [b.lay(lambda P,x=x,y=y,r=r:ell(P,(x,y,0),(r,r*.8,.004)),(x-.03,y-.03,-.008),(x+.03,y+.03,.008),.0022,'#5a0a08',.8,keep=300) for x,y,r in((-.10,0,.013),(-.055,.004,.009),(.02,-.002,.015),(.085,.003,.008),(.12,-.05,.010),(-.02,-.09,.017),(.06,-.13,.012))]; b.save('blood',lambda V:np.ones(len(V)))
    b=B(); b.box((0,0,0),(.035,.007,.075),'#14171a',.6); b.box((0,-.0075,.012),(.03,.001,.045),'#8fd0e0',.5,emit=1.3); b.save('phone',lambda V:np.ones(len(V)))
    b=B()
    b.lay(lambda P:su(su(ell(P,(0,.02,.34),(.075,.17,.085)),ell(P,(0,-.17,.45),(.05,.075,.055)),.04),U(*[cap(P,(x,y,.33),(x*1.05,y-.01,.02),.024,.018) for x in(-.045,.045) for y in(-.1,.14)],cap(P,(0,.17,.40),(0,.23,.52),.014,.009),cap(P,(0,-.21,.435),(0,-.265,.425),.026,.022),ell(P,(.035,-.14,.50),(.012,.02,.03)),ell(P,(-.035,-.14,.50),(.012,.02,.03)),cap(P,(0,-.255,.41),(0,-.25,.385),.018,.012)),.02)+.003*np.sin(P[...,1]*130+P[...,2]*90),(-.12,-.32,-.01),(.12,.28,.58),.008,'#1d1c1d',.12,keep=5000); b.save('dog',lambda V:.5+V[:,2])
if __name__=='__main__':
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
    w=sys.argv[1:]
    J_={'car':lambda:car('car_dark'),'peu':lambda:car('peugeot',4.2,1.75,1.44,'#8d9599'),'audi':lambda:car('audi',4.75,1.84,1.44,'#101317',wagon=1),'toy':lambda:car('toyota',4.1,1.65,1.40,'#b8b2a4'),'pol':lambda:car('police',4.75,1.85,1.47,'#dfe1e0',wagon=1,police=1),'red':lambda:car('car_red',4.3,1.75,1.45,'#7a2c22'),'taxi':lambda:car('taxi',4.7,1.82,1.46,'#c79a2b'),
    'van':lambda:van('van'),'arm':lambda:van('truck',6.4,2.2,2.75,'#b9bcb9',armored=1),'pvan':lambda:van('policevan',5.6,2.0,2.5,'#dfe1e0',police=1),'heli':lambda:heli('heli'),'pheli':lambda:heli('heli_police','#dfe1e0','#1c4f93'),'boat':lambda:boat('boat'),'small':small}
    for k in (w or J_): J_[k]()
