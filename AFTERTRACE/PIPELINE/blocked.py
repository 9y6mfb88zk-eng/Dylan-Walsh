"""Finds shots whose camera is inside or right behind scenery: casts a grid of rays through the picture at several times and measures how much of it is blocked far in front of the subject."""
import labels,film,ov,sys,numpy as np
from film import *; R=labels.Dry(); GEO={}
def geo(n):
    if n not in GEO:
        GEO.clear(); z=np.load(f'/root/at/sets/{n}.npz',allow_pickle=False); V=z['V'].reshape(-1,4,3).astype('f4'); GEO[n]=(V,z['grp'],list(z['gn']))
    return GEO[n]
def hit(e,D,V):
    best=np.full(len(D),1e9,'f4')
    for a,b,c in((0,1,2),(0,2,3)):
        A=V[:,a]; E1=V[:,b]-A; E2=V[:,c]-A; T=e-A; Q=np.cross(T,E1); t_=np.einsum('ij,ij->i',E2,Q)
        for i,d in enumerate(D):
            P=np.cross(d,E2); det=np.einsum('ij,ij->i',E1,P); ok=abs(det)>1e-9; inv=1/np.where(ok,det,1); u=np.einsum('ij,ij->i',T,P)*inv; v=(Q@d)*inv; t=t_*inv; m=ok&(u>=0)&(v>=0)&(u+v<=1)&(t>.02)
            if m.any(): best[i]=min(best[i],t[m].min())
    return best
CAP={}
class D2(labels.Dry):
    def draw(s,F): CAP.update(e=np.array(F['eye'],float),a=np.array(F['at'],float),f=F['fov'],d=F['dof'][0],g=F['groups']); return super().draw(F)
R=D2(); only=sys.argv[1:]; n=0
for s in sorted(SH,key=lambda s:s['set']):
    if only and s['key'] not in only: continue
    V,G,gn=geo(s['set']); N=s['f1']-s['f0']; out=[]
    for u in (.02,.25,.5,.75,.97):
        frame(R,s,int(u*(N-1))); e,a=CAP['e'],CAP['a']; w=(a-e)/np.linalg.norm(a-e); r=np.cross(w,[0,0,1]); r/=np.linalg.norm(r); up=np.cross(r,w); h=math.tan(math.radians(CAP['f'])/2)
        D=np.array([w+r*x*h*16/9+up*y*h for y in(-.8,-.3,.2,.7) for x in(-.85,-.5,-.15,.15,.5,.85)],'f4'); hid=[i for i,k in enumerate(gn) if k in CAP['g'] and np.ndim(CAP['g'][k])==0 and CAP['g'][k] is not None and CAP['g'][k]==0]
        b=hit(e.astype('f4'),D,V if not hid else V[~np.isin(G,hid)]); dd=np.linalg.norm(a-e); out.append(float((b<dd*.22).mean()))
    n+=1
    if max(out)>.3: print(s['i'],s['key'],s['set'],[round(o,2) for o in out],flush=True)
print('checked',n)
