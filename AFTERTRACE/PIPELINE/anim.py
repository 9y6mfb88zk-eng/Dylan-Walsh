"""IK poser: numeric pose dicts -> 17 bone matrices. Figures face -Y at yaw 0 (yaw degrees CCW)."""
import numpy as np, math
from human import J,BONES
def R(ax,d):
    a=math.radians(d);c,s=math.cos(a),math.sin(a); return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def T4(R_,t): m=np.eye(4);m[:3,:3]=R_;m[:3,3]=t;return m
def frame(d,p):
    d=d/np.linalg.norm(d); q=p-d*(p@d); n=np.linalg.norm(q); q=q/n if n>1e-6 else np.array([1.,0,0]); return np.stack([d,q,np.cross(d,q)],1)
def bmat(jt,rot,pos): return T4(rot,pos-rot@J[jt])
D=dict(hz=0.,px=0.,py=0.,lean=0.,side=0.,twist=0.,hy=0.,hp=0.,hr=0.,hl=(.26,-.06,.86),hR=(-.26,-.06,.86),fl=(.105,.012,.085),fr=(-.105,.012,.085),fpl=0.,fpr=0.,el=.35,er=.35,wl=0.,wr=0.,pt=0.,kl=.1,kr=.1,ytl=0.,ytr=0.)
def P(**k): d=dict(D); d.update(k); return d
def mix(a,b,t):
    t=float(np.clip(t,0,1)); return {k:(tuple(np.array(a[k])*(1-t)+np.array(b[k])*t) if isinstance(a[k],tuple) else a[k]*(1-t)+b[k]*t) for k in D}
def ease(t): t=np.clip(t,0,1); return t*t*(3-2*t)
def n1(t,s=0.): return math.sin(t*1.13+s*7.1)*.5+math.sin(t*2.17+s*3.3)*.3+math.sin(t*.53+s*1.7)*.6
def limb(root,j0,j1,j2,tgt,pole,restpole):
    l1=np.linalg.norm(J[j1]-J[j0]);l2=np.linalg.norm(J[j2]-J[j1]); d=tgt-root; L=np.linalg.norm(d); mx=(l1+l2)*.998
    if L>mx: d*=mx/L; L=mx
    L=max(L,abs(l1-l2)+.02); u=d/max(np.linalg.norm(d),1e-6); q=pole-u*(pole@u); q/=max(np.linalg.norm(q),1e-6)
    a=np.clip((l1*l1+L*L-l2*l2)/(2*l1*L),-1,1); el=root+u*l1*a+q*l1*math.sqrt(1-a*a); wr=root+u*L
    # hinge normal keeps twist stable
    hn=np.cross(u,q); r0a=J[j1]-J[j0]; r0b=J[j2]-J[j1]; rh=np.cross(J[j2]-J[j0],np.array(restpole,float)); 
    A=frame(el-root,hn)@frame(r0a,rh).T; B=frame(wr-el,hn)@frame(r0b,rh).T; return A,B,el,wr
def solve(p,pos=(0,0,0),yaw=0.,sc=1.):
    W=T4(R('z',yaw)*sc,np.array(pos,float)); M=[None]*17
    Rp=R('z',p['pt'])@R('x',p['lean']*.25); pel=J['pelvis']+[p['px'],p['py'],p['hz']]; M[0]=bmat('pelvis',Rp,pel)
    Rs=Rp@R('z',p['twist']*.4)@R('x',p['lean']*.35)@R('y',p['side']*.5); sp=(M[0]@[*J['spine'],1])[:3]; M[1]=bmat('spine',Rs,sp)
    Rc=Rs@R('z',p['twist']*.6)@R('x',p['lean']*.4)@R('y',p['side']*.5); ch=(M[1]@[*J['chest'],1])[:3]; M[2]=bmat('chest',Rc,ch)
    nk=(M[2]@[*J['neck'],1])[:3]; Rh=R('z',p['pt'])@R('z',p['twist']+p['hy'])@R('x',p['hp']+p['lean']*.35)@R('y',p['hr']); Rn=R('z',p['pt'])@R('z',p['twist']+p['hy']*.45)@R('x',p['hp']*.4+p['lean']*.8)
    M[3]=bmat('neck',Rn,nk); M[4]=bmat('head',Rh*1.07,(M[3]@[*J['head'],1])[:3])
    for i,s,h,e,w in ((5,'l','hl','el','wl'),(8,'r','hR','er','wr')):
        sg=1 if s=='l' else -1; r=(M[2]@[*J[s+'sh'],1])[:3]; pole=Rc@np.array([sg*p[e],.8,-.55]); A,B,el,wr=limb(r,s+'sh',s+'el',s+'wr',np.array(p[h],float),pole,(0,1,0)); M[i]=bmat(s+'sh',A,r); M[i+1]=bmat(s+'el',B,el)
        ax=wr-el; ax/=np.linalg.norm(ax); lat=np.cross(ax,[0,0,1.]); 
        lat=lat/np.linalg.norm(lat) if np.linalg.norm(lat)>1e-3 else np.array([1.,0,0]); a=math.radians(-p[w]); K=np.array([[0,-lat[2],lat[1]],[lat[2],0,-lat[0]],[-lat[1],lat[0],0]]); Q=np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K; M[i+2]=bmat(s+'wr',Q@B,wr)
    for i,s,f,k,fp,yt in ((11,'l','fl','kl','fpl','ytl'),(14,'r','fr','kr','fpr','ytr')):
        sg=1 if s=='l' else -1; r=(M[0]@[*J[s+'hip'],1])[:3]; A,B,kn,an=limb(r,s+'hip',s+'kn',s+'an',np.array(p[f],float),np.array([sg*p[k],-1.,.05]),(0,-1,0)); M[i]=bmat(s+'hip',A,r); M[i+1]=bmat(s+'kn',B,kn); M[i+2]=bmat(s+'an',R('z',p[yt]+sg*6)@R('x',p[fp]),an)
    return np.array([W@m for m in M])
# --------- action library (time -> pose)
def stand(t,s=0.,**k):
    b=n1(t*.8,s); q=dict(px=.012*n1(t*.45,s+2),hz=-.008+.003*math.sin(t*1.7+s),lean=1+.6*b,twist=2.5*n1(t*.3,s+1),hy=7*n1(t*.35,s+3),hp=2+2.5*n1(t*.5,s+4),hl=(.255,-.05+.008*b,.865),hR=(-.255,-.05-.008*b,.865)); q.update(k); return P(**q)
def pockets(t,s=0): return stand(t,s,hl=(.19,-.09,.93),hR=(-.19,-.09,.93),el=.9,er=.9)
def crossed(t,s=0): return stand(t,s,hl=(-.10,-.215,1.20),hR=(.10,-.235,1.17),el=1.,er=1.,lean=-1)
def talk(t,s=0.,amp=1.,**k):
    a=n1(t*2.1,s);b=n1(t*1.7,s+5); q=dict(hl=(.20,-.27+.05*b*amp,1.10+.07*a*amp),hR=(-.235,-.12-.13*max(0,b)*amp,1.0+.09*max(0,a)*amp),wl=15,wr=10,hy=9*n1(t*.9,s+2),hp=3+4*n1(t*1.6,s),lean=2+1.5*b); q.update(k); return stand(t,s,**q)
def walk(t,speed=1.25,s=0.,run=0.,limp=0.):
    f=speed/1.42 if not run else speed/2.4; ph=(t*f+s)%1.; step=(.36 if not run else .52)
    def foot(ph,sg):
        ph%=1.; du=.62 if not run else .42
        if ph<du: k=ph/du; y=-step+2*step*k; z=.0; pt=-18*(1-k)**4+38*max(0,k-.72)/.28
        else: k=(ph-du)/(1-du); y=step-2*step*(k*k*(3-2*k)); z=(.11 if not run else .24)*math.sin(math.pi*k); pt=38*(1-k)-22*k*(1 if not run else .6)
        pt=float(pt); return (sg*.085,y+.012,.085+z+max(0,pt)*.0016),pt
    fl,pl=foot(ph,1);fr,pr=foot(ph+.5+limp,-1); c=math.cos(2*math.pi*ph); s2=math.cos(4*math.pi*ph)
    ay=(.17 if not run else .22)*c; hz=.86 if not run else 1.03; b=-.02+.018*s2 if not run else -.05+.035*s2
    return P(hz=b,px=.018*math.sin(2*math.pi*ph),lean=3 if not run else 13,twist=7*c,pt=-6*c,fl=fl,fr=fr,fpl=pl,fpr=pr,hl=(.25 if not run else .20,-.05+ay+(-.12 if run else 0),hz+.03*abs(c)-.05*(ay if run else 0)),hR=(-.25 if not run else -.20,-.05-ay+(-.12 if run else 0),hz+.03*abs(c)+.05*(ay if run else 0)),hy=-5*c,hp=2)
def carry(p,z=1.0,w=.2): p=dict(p); p['hl']=(w,-.30,z);p['hR']=(-w,-.30,z);p['lean']=p['lean']+2; return p
def sit(t,s=0.,h=.46,lean=2,**k):
    b=n1(t*.7,s); q=dict(hz=h-.96+.105,py=.10,lean=lean+.8*b,twist=2*n1(t*.3,s+1),hy=8*n1(t*.33,s+3),hp=2+3*n1(t*.5,s+4),fl=(.13,-.36,.085),fr=(-.13,-.33,.085),hl=(.13,-.24,h+.19),hR=(-.13,-.22,h+.19),kl=.25,kr=.25,el=.7,er=.7); q.update(k); return P(**q)
def sittable(t,s=0.,h=.46,tz=.75,**k): q=dict(hl=(.17,-.36+.01*n1(t,s),tz+.045),hR=(-.17,-.34,tz+.045),lean=7); q.update(k); return sit(t,s,h,**q)
def typing(t,s=0.,h=.46,tz=.75):
    r=lambda o:.010*abs(math.sin(t*11+o))*(1 if math.sin(t*1.3+s+o)>-.5 else 0); return sit(t,s,h,lean=8,hl=(.11+.02*n1(t*3,s),-.40,tz+.05+r(0)),hR=(-.11+.02*n1(t*3,s+3),-.40,tz+.05+r(1.7)),hp=7+2*n1(t*.6,s),hy=5*n1(t*.4,s),wl=6,wr=6)
def writing(t,s=0.,h=.46,tz=.75): return sit(t,s,h,lean=13,hl=(.20,-.35,tz+.04),hR=(-.07+.05*((t*.13+s)%1)*2-.05+.006*math.sin(t*13),-.36+.008*math.sin(t*17),tz+.055),hp=16+2*n1(t*.5,s),hy=-3,wr=-12)
def phone(t,s=0.,base=stand,**k): return dict(base(t,s),hR=(-.095,-.075,1.60) if base is stand else (-.10,-.02,1.13),er=1.1,wr=-25,hr=-5,**k)
def point(p,tgt,s='R'): p=dict(p); p['hR' if s=='R' else 'hl']=tuple(tgt); return p
def crouch(t,s=0.): return P(hz=-.42,py=.05,lean=28,fl=(.13,-.16,.085),fr=(-.13,.16,.125),fpr=34,hl=(.16,-.46,.52+.03*n1(t*2,s)),hR=(-.10,-.48,.45+.04*n1(t*2.6,s+2)),hp=8,hy=6*n1(t*.6,s))
def climb(t,rate=1.0,s=0.):
    ph=(t*rate+s)%1.; a=math.sin(2*math.pi*ph); return P(lean=4,py=.04,hl=(.16,-.30,1.42+.17*a),hR=(-.16,-.30,1.42-.17*a),fl=(.10,-.17,.26-.15*a),fr=(-.10,-.17,.26+.15*a),hp=-10,hy=4*n1(t),kl=.6,kr=.6,px=.02*a,el=.9,er=.9)
