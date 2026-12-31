"""Tileable detail textures (value ~1.0 = unchanged) stored as a 2D array texture."""
import numpy as np, os
from scipy.ndimage import gaussian_filter as gf, map_coordinates
N=512
R=np.random.default_rng(7)
def noise(s,seed=0): 
    r=np.random.default_rng(seed); a=gf(r.standard_normal((N,N)),s,mode='wrap'); return a/a.std()
def fbm(seed=0,lo=1,hi=64):
    o=0;s=hi;w=1
    while s>=lo: o=o+noise(s,seed+int(s*10))*w; s/=2; w*=.7
    return o/np.std(o)
def grid(nx,ny,off=0,gap=3):
    y,x=np.mgrid[0:N,0:N]; bh=N/ny; row=(y//bh).astype(int); bw=N/nx; xs=(x+(row%2)*off*bw)%N; col=(xs//bw).astype(int)
    fx=xs%bw; fy=y%bh; d=np.minimum(np.minimum(fx,bw-fx),np.minimum(fy,bh-fy)); m=np.clip(d/gap,0,1); idv=np.random.default_rng(3).standard_normal((ny+1,nx+1))[row,col]; return m,idv,fx/bw,fy/bh
def make():
    y,x=np.mgrid[0:N,0:N]/N; T={}
    T['none']=np.ones((N,N))
    T['plaster']=1+.05*fbm(1)+.02*noise(.7,2)
    T['concrete']=1+.09*fbm(3)+.04*noise(.8,4)-.25*(noise(1.2,5)>3.1)
    m,i,_,_=grid(6,12,.5,3); T['brick']=(.62+.38*m)*(1+.13*i*m)+.05*noise(.9,6)+.05*fbm(7)
    T['asphalt']=1+.10*noise(.7,8)+.13*fbm(9)
    m,i,_,_=grid(8,8,0,2.2); T['paving']=(.6+.4*m)*(1+.08*i)+.05*fbm(10)+.03*noise(.8,11)
    s=np.sin(2*np.pi*x*24); T['corrugated']=.92+.16*s+.05*fbm(12)+.02*noise(1,13)
    w=noise(1,14); g=gf(np.random.default_rng(15).standard_normal((N,N)),(1.1,40),mode='wrap'); g/=g.std(); m,i,_,_=grid(1,8,0,2); T['wood']=(.72+.28*m)*(1+.10*g+.09*i)
    T['cork']=1+.13*noise(1.6,16)+.09*noise(3.5,17)-.35*(noise(1.8,18)>2.4)
    T['fabric']=1+.06*np.sin(2*np.pi*x*128)*np.sin(2*np.pi*y*128)+.05*noise(.8,19)+.05*fbm(20)
    T['grass']=1+.2*noise(.8,21)+.17*fbm(22)
    T['gravel']=1+.2*noise(1.7,23)+.12*fbm(24)
    T['water']=1+.10*gf(noise(3,25),(0,5),mode='wrap')*4+.03*fbm(26)
    m,i,_,_=grid(4,4,0,1.6); T['tiles']=(.75+.25*m)*(1+.03*i)+.02*fbm(27)
    m,i,_,_=grid(3,2,.5,2); T['panel']=(.7+.3*m)*(1+.03*i)+.035*fbm(28)
    T['paper']=1+.03*fbm(29)+.015*noise(.8,30)
    T['metal']=1+.05*gf(np.random.default_rng(31).standard_normal((N,N)),(.6,25),mode='wrap')*8+.04*fbm(32)
    m,i,fx,fy=grid(12,16,.5,3); T['rooftile']=(.7+.3*np.clip(1.15-fy,0,1))*(1+.1*i)*(.75+.25*m)
    T['money']=None
    m,i,fx,fy=grid(4,20,0,1.5); T['money']=(.72+.28*m)*(1+.05*i)+.05*np.sin(fx*50)*.6
    names=list(T); A=np.stack([np.clip(T[n],0,2)*127.5 for n in names]).astype(np.uint8)
    return names,A
_f='/root/at/tex.npz'
def load():
    if not os.path.exists(_f):
        n,a=make(); np.savez(_f,n=n,a=a)
    d=np.load(_f); return list(d['n']),d['a']
NAMES=load()[0]
