"""Turns a rendered plate into an illustrated thumbnail: painted sky and planet, brush filter, ink lines, headline."""
import cv2,numpy as np; from PIL import Image,ImageDraw,ImageFont,ImageFilter
def kuwa(im,r):
    """generalised Kuwahara filter: 8 soft sectors, flat brush-like areas with crisp borders"""
    f=im.astype('f4')/255; y,x=np.mgrid[-r:r+1,-r:r+1].astype('f4'); a=np.arctan2(y,x); R=np.hypot(x,y); num=0; den=0
    for i in range(8):
        d=np.abs((a-i*np.pi/4+np.pi)%(2*np.pi)-np.pi); k=np.exp(-(d/.45)**2)*np.exp(-(R/(.6*r))**2*1.)*(R<=r); k[r,r]=.3; k/=k.sum(); m=cv2.filter2D(f,-1,k,borderType=4); v=np.maximum(cv2.filter2D(f*f,-1,k,borderType=4)-m*m,0).sum(2,keepdims=True); w=1/(1e-5+v)**2.2*1e-9; num=num+m*w; den=den+w
    return num/den
def sat(f,s,c): l=f@np.array([.3,.59,.11],'f4'); g=l[...,None]+(f-l[...,None])*s; return np.clip((g-.5)*c+.5,0,1)
def compose(im,sky,pm,out,text=None,water=None,pl=(.845,.25,.40),glint=()):
    text=text or TXT; H,W=im.shape[:2]; k=W/1920; mask=sky; sky=cv2.GaussianBlur(mask.astype('f4'),(0,0),.8*k+.01)[...,None]; yy,xx=np.mgrid[0:H,0:W].astype('f4'); v=yy/H
    f=im.astype('f4')/255
    S=np.stack([np.interp(v,[0,.28,.5],[.02,.12,.95]),np.interp(v,[0,.28,.5],[.13,.47,.72]),np.interp(v,[0,.28,.5],[.38,.70,.55])],-1).astype('f4')
    cl=np.clip(f.max(2,keepdims=True)*1.0-np.interp(v,[0,.5],[.36,.5])[...,None],0,1).astype('f4'); S=S+np.clip(cl-.28,0,1)*np.array([.5,.5,.5],'f4')
    rs=np.random.default_rng(1)
    for i in range(60): x,y=int(rs.uniform(0,W)),int(rs.uniform(0,.3)**1.2*H); cv2.circle(S,(x,y),max(1,int(rs.uniform(.5,1.7)*k)),(1,1,.95),-1,cv2.LINE_AA)
    b=pm.max(2)>40; ys,xs=np.nonzero(cv2.erode(b.astype('u1'),np.ones((5,5)))); c=((xs.min()+xs.max())/2,(ys.min()+ys.max())/2); R=(ys.max()-ys.min())/2
    s=(pl[2]*H/2*1.25)/R; M=np.array([[s,0,pl[0]*W-s*c[0]],[0,s,pl[1]*H-s*c[1]]],'f4'); q=cv2.warpAffine(pm,M,(W,H),flags=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC).astype('f4')/255; rr=np.hypot(xx-pl[0]*W,yy-pl[1]*H)/(R*s); a=np.clip((1.0-rr)*R*s/2+.5,0,1)[...,None]; q=sat(np.power(np.clip(cv2.GaussianBlur(q,(0,0),1.2*k),0,1),1.12),1.4,1.0)*1.08+np.array([.02,.05,.10],'f4')
    S=S*(1-a)+q*a; S+=(np.exp(-np.maximum(rr-1,0)*9)*(rr>1)*.55)[...,None]*np.array([.35,.85,1],'f4')
    f=f*(1-sky)+np.clip(S,0,1)*sky
    u=(np.clip(f,0,1)*255).astype('u1'); g=kuwa(u,max(2,int(7*k+.5))); hi=u.astype('f4')/255; hi=hi-cv2.GaussianBlur(hi,(0,0),3*k+.01); g=g+hi*(.55-.35*sky*a); wm=cv2.GaussianBlur(water.astype('f4'),(0,0),1.5*k+.01)[...,None]; wv=kuwa(u,max(2,int(3*k+.5)))+hi*.8; wv=wv+np.clip(wv@np.array([.3,.59,.11],'f4')-.30,0,1)[...,None]*.5; wv=sat(np.clip(wv,0,1),1.10,1.12)*np.array([.97,1.06,1.06],'f4'); g=g*(1-wm)+wv*wm                       # paint, then put fine strokes back
    l=cv2.GaussianBlur(g@np.array([.3,.59,.11],'f4'),(0,0),1.4*k+.01); dog=cv2.GaussianBlur(l,(0,0),1.2*k+.01)-cv2.GaussianBlur(l,(0,0),3.6*k+.01); ink=np.clip(-dog*16-.18,0,.75)*(1-.9*wm[...,0])
    e=cv2.morphologyEx((mask).astype('u1'),cv2.MORPH_GRADIENT,np.ones((max(2,int(5*k)),)*2)).astype('f4'); ink=np.maximum(ink,cv2.GaussianBlur(e,(0,0),1.1*k+.01)*.75)[...,None]
    g=g*(1-ink)+np.array([.05,.03,.07],'f4')*ink; g=sat(np.clip(g,0,1),1.22,1.12); g*=(1-.28*np.clip(np.hypot((xx/W-.55)*1.1,(yy/H-.48)*1.1)-.35,0,1)**1.2*2)[...,None]
    for x,y,w in glint: gl=np.zeros((H,W),'f4'); cv2.circle(gl,(int(x*W*16),int(y*H*16)),int(w*W*16),1,-1,cv2.LINE_AA,4); g=g*(1-gl[...,None])+gl[...,None]
    im=Image.fromarray((np.clip(g,0,1)*255).astype('u1')).resize((1280,720),Image.LANCZOS); im.save(out.replace('.png','_plate.png'))
    F=ImageFont.truetype; base='../../BRAND/fonts/InterDisplay-Black.otf'; y=0
    for t,sz,x,y,top,bot in text:
        fo=F(base,sz); m=Image.new('L',im.size,0); o=Image.new('L',im.size,0); ImageDraw.Draw(m).text((x,y),t,font=fo,fill=255); ImageDraw.Draw(o).text((x,y),t,font=fo,fill=255,stroke_width=13); sh=Image.new('L',im.size,0); sh.paste(o,(5,9)); sh=sh.filter(ImageFilter.GaussianBlur(7)); im=Image.composite(Image.new('RGB',im.size,(0,0,0)),im,sh); im=Image.composite(Image.new('RGB',im.size,(12,8,16)),im,o)
        b=m.getbbox(); v=np.clip((np.arange(720)-b[1])/(b[3]-b[1]),0,1)[:,None,None]; G=np.broadcast_to(np.array(top)*(1-v)+np.array(bot)*v,(720,1280,3)).astype('u1'); im=Image.composite(Image.fromarray(G.copy()),im,m)
    im.save(out); return im
TXT=[('5 BILLION',104,36,466,(255,255,255),(222,234,244)),('YEARS',160,32,542,(255,236,90),(255,165,10))]
