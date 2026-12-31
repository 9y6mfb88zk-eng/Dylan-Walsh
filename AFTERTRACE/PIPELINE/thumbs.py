"""Two thumbnail concepts, rendered from the film's own miniature. usage: thumbs.py a|b [draft]"""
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
r=Renderer(1920,1080,4,ss=1.5); im=frame(r,S[w],24); o=ov.O(im)
if w=='a': o.soft(0,760,1500,330,.55,120); text(o,60,840,[('THE HELICOPTER',ov.IV)],200); text(o,60,1045,[('HEIST',ov.OR)],262)
else: text(o,960,1030,[('THE HELICOPTER HEIST',ov.IV)],228,'c')
del o; I=Image.fromarray(im[...,:3]); I.save(f'/root/at/test/thumb_{w}.png'); print('ok')
