"""Dry run of every overlay in the film (no picture is drawn): reports text that leaves the frame or collides with other text."""
import film,ov,json,sys,numpy as np
from film import *; film.load(); from gl import look,persp
class Dry:
    W,H=1920,1080
    def __init__(s): s.sets={}
    def load(s,name):
        if name not in s.sets:
            z=np.load(f'/root/at/sets/{name}.npz',allow_pickle=False); o=type('S',(),{})(); m=z['meta']; o.meta=json.loads(str(m)) ; s.sets[name]=o
        return s.sets[name]
    def mesh(s,*a,**k): return None
    def rotor(s,*a,**k): return None
    def project(s,p):
        q=s.VP@np.array([*p,1.]); return None if q[3]<=.01 else (float((q[0]/q[3]*.5+.5)*1920),float((.5-q[1]/q[3]*.5)*1080),float(q[3]))
    def draw(s,F): s.VP=persp(F['fov'],16/9,F['near'])@look(np.array(F['eye'],float),F['at'],F.get('roll',0)); return np.zeros((1080,1920,4),'u1')
TXT=[]; real=ov.O.text
def text(s,x,y,t,f,z,c=ov.IV,a=1.,al='l',sp=0,sh=.55):
    if a>.45 and str(t).strip():
        w=s.tw(t,f,z,sp); x0=x-w/2 if al=='c' else x-w if al=='r' else x; TXT.append((t,x0,y-z*.72,x0+w,y+z*.04))
    return real(s,x,y,t,f,z,c,a,al,sp,sh)
if __name__=='__main__':
    ov.O.text=text; R=Dry(); only=sys.argv[1:]; bad={}; err=0
    for s in SH:
        if only and s['key'] not in only: continue
        N=s['f1']-s['f0']
        for n in range(0,N,6):
            TXT.clear()
            try: frame(R,s,n)
            except Exception as e: print('ERR',s['key'],repr(e)[:150]); err+=1; break
            for t,x0,y0,x1,y1 in TXT:
                if x0<14 or x1>1906 or y0<10 or y1>1070: bad.setdefault((s['i'],s['key'],'OFF',t),[]).append((n/24,round(x0),round(y0),round(x1),round(y1)))
            for i,A in enumerate(TXT):
                for B in TXT[i+1:]:
                    w=min(A[3],B[3])-max(A[1],B[1]); h=min(A[4],B[4])-max(A[2],B[2])
                    if w>4 and h>4 and A[0]!=B[0]: bad.setdefault((s['i'],s['key'],'HIT',A[0]+' × '+B[0]),[]).append((n/24,round(w),round(h)))
    for k,v in bad.items(): print(*k,'|',len(v)*.25,'s from',v[0][0],'of',round(film.SH[k[0]]['T'],1),v[0][1:],v[-1][1:])
    print('shots',len(SH),'errors',err,'issues',len(bad))
