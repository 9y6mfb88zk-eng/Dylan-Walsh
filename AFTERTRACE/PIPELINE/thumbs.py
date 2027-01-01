"""Thumbnail concepts (c = suspense cut), rendered from the film's own miniature. usage: thumbs.py a|b|c [draft]"""
import sys; sys.argv=[sys.argv[0]]+sys.argv[1:]; w=sys.argv[1]
import film,skia,math,numpy as np; sys.modules['film']=film; film.load()
from film import *; from PIL import Image; from gl import Renderer; import ov
def base(cam,fn,**o): return dict(set='depotdawn',cam=cam,fn=fn,T=4.,o=dict(o,hand=0),f0=2400,f1=2496,i=999,key='thumb',h='x')
def heli(pos,yaw,pitch,sc=1.): 
    def g(f): f.t=1.013; f.heli(pos,yaw,pitch,0,1.,sc=sc,light=1)
    return g
def text(o,x,y,ls,z,al='l',lh=.92):
    for i,(t,c) in enumerate(ls):
        fo=ov.F(ov.BB,z[i] if isinstance(z,(list,tuple)) else z); zz=fo.getSize(); W_=fo.measureText(t); X=x-(W_/2 if al=='c' else W_ if al=='r' else 0)
        p=ov.pt((0,0,0),.75); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,26)); o.c.drawString(t,X,y+6,fo,p); o.c.drawString(t,X,y+6,fo,p)
        q=ov.pt((8,11,15),1.,zz*.06); o.c.drawString(t,X,y,fo,q); o.c.drawString(t,X,y,fo,ov.pt(c)); y+=zz*lh
def scene(pos,yaw,pitch,sc,dawn,red=1):
    def g(f):
        f.t=1.013; f.heli(pos,yaw,pitch,4,1.,sc=sc,light=0)
        for (p,r,c) in dawn: f.glow(p,r,c)
        q=np.array(pos,float); f.light(q+[-5,-7,5],(.75,.86,1.),70,1.); f.light(q+[6,7,1],(1.,.42,.14),520,1.); f.light((-6,-3,13),(1.,.5,.2),60,1.)
    return g
sky_a=[((60,140,14),110,(1.1,.40,.16)),((52,120,16),60,(1.6,.72,.26)),((40,110,17),26,(2.6,1.5,.7))]
sky_b=[((90,150,10),150,(.95,.34,.13)),((72,120,2),80,(1.4,.62,.22)),((60,100,2),34,(2.6,1.45,.65))]
S={'a':base('-13,-27,14.6;.6,-2,15.3;33',scene((-.2,-5.2,16.0),-62,-9,1.9,sky_a),focus=(0,-5,16.),dof=3,expo=1.3,contrast=1.2,sat=1.25,vig=.7,bloom=.3,fog=.002),
   'b':base('-25,-38,28;-.6,0,11.6;33',scene((-1.4,-6.,18.0),-64,-8,2.5,sky_b),dof=4,expo=1.3,contrast=1.2,sat=1.25,vig=.75,bloom=.3,fog=.002)}
from anim import walk
def men(f):
    f.t=1.013; H=np.array((-4.4,-4.6,15.15)); f.heli(H,-118,-5,0,1.,sc=1.05,light=0)
    f.glow((-1.5,2.,15.6),7.5,(.50,.20,.07)); f.glow((-2.2,0.,15.3),3.0,(.75,.36,.14)); f.light((-3.2,-1.2,16.2),(1.,.56,.24),95,.8); f.light((-12.5,-9.5,16.4),(.45,.66,1.),17,.8)
    wk=lambda s,**k: dict(walk(.0,1.25,s),**k)
    f.who('robber1',wk(.16,hp=6),(-9.3,-6.35,13.62),-68,prop=('hammer','r',(0,0,-.34),0,8)); f.who('robber2',wk(.66,hp=6),(-7.9,-7.05,13.62),-60); f.who('runner',wk(.30,hp=6),(-8.35,-4.95,13.62),-76,prop=None)
    f.smoke((-7.,-4.5,13.7),5.,14,.25,2.2,1.5,(.05,.03,.02),5.)
S['c']=dict(base('-13.6,-7.35,14.35;-7.55,-4.35,14.72;37',men,focus=(-9.,-6.4,15.),dof=5,expo=1.25,contrast=1.2,sat=1.2,vig=.75,bloom=.35,fog=.002),set='depot')
r=Renderer(1920,1080,4,ss=2.5); im=frame(r,S[w],24); o=ov.O(im)
if w=='c': o.soft(-60,640,1120,480,.62,130); text(o,60,815,[('POLICE WERE',ov.IV)],184); text(o,58,1032,[('OUTSIDE',ov.OR)],284)
elif w=='a': o.soft(0,760,1500,330,.55,120); text(o,60,840,[('THE HELICOPTER',ov.IV)],200); text(o,60,1045,[('HEIST',ov.OR)],262)
else: text(o,960,1030,[('THE HELICOPTER HEIST',ov.IV)],228,'c')
del o; I=Image.fromarray(im[...,:3]); I.save(f'/root/at/test/thumb_{w}.png'); print('ok')
