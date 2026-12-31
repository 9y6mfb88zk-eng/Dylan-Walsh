"""Original AFTERTRACE sculptural figures. Faces carry a carved brow/nose plane and shallow sockets - no eyes, no likeness."""
import numpy as np, sys
sys.path.insert(0,'/root/at/pl')
from sdf import *
from kit import srgb
J=dict(pelvis=(0,0,.96),spine=(0,.005,1.10),chest=(0,.012,1.28),neck=(0,.015,1.495),head=(0,.0,1.585),
 lsh=(.170,.012,1.425),lel=(.276,.022,1.158),lwr=(.386,.002,.915),lhd=(.42,-.01,.83),rsh=(-.170,.012,1.425),rel=(-.276,.022,1.158),rwr=(-.386,.002,.915),rhd=(-.42,-.01,.83),
 lhip=(.092,0,.93),lkn=(.102,-.012,.505),lan=(.105,.012,.085),lto=(.112,-.16,.025),rhip=(-.092,0,.93),rkn=(-.102,-.012,.505),ran=(-.105,.012,.085),rto=(-.112,-.16,.025),top=(0,0,1.80))
J={k:np.array(v) for k,v in J.items()}
BONES=[('pelvis','spine'),('spine','chest'),('chest','neck'),('neck','head'),('head','top'),('lsh','lel'),('lel','lwr'),('lwr','lhd'),('rsh','rel'),('rel','rwr'),('rwr','rhd'),('lhip','lkn'),('lkn','lan'),('lan','lto'),('rhip','rkn'),('rkn','ran'),('ran','rto')]
BR=[.13,.13,.15,.06,.10,.055,.045,.05,.055,.045,.05,.08,.06,.05,.08,.06,.05]
def head(P,fem=0):
    d=ell(P,(0,.012,1.692),(.074,.094,.098)); d=su(d,ell(P,(0,-.016,1.632),(.056-.004*fem,.066,.074)),.05)
    d=su(d,ell(P,(0,-.058,1.578),(.026,.024,.022)),.035) # chin
    for x in (-1,1): d=ss(d,ell(P,(x*.031,-.097,1.672),(.021,.018,.013)),.018); d=su(d,ell(P,(x*.076,.014,1.655),(.009,.018,.028)),.008); d=su(d,ell(P,(x*.044,-.052,1.632),(.02,.022,.018)),.02)
    d=su(d,cap(P,(-.034,-.074,1.697),(.034,-.074,1.697),.010),.018)
    d=su(d,cap(P,(0,-.083,1.688),(0,-.103,1.646),.0065,.0115),.012); d=ss(d,cap(P,(-.017,-.089,1.609),(.017,-.089,1.609),.0028),.007)
    d=su(d,cap(P,(0,-.002,1.39),(0,.0,1.60),.054-.006*fem,.050-.005*fem),.03); return d
def torso(P,fem=0,o=0.):
    d=ell(P,(0,.008,1.33),(.146-.014*fem+o,.102+o,.18+o)); d=su(d,ell(P,(0,.004,1.12),(.120-.012*fem+o,.090+o,.16+o)),.07); d=su(d,ell(P,(0,.008,.96),(.142+.01*fem+o,.105+o,.12+o)),.06)
    d=su(d,cap(P,(-.135+.014*fem,.012,1.418),(.135-.014*fem,.012,1.418),.050+o),.05); d=su(d,cap(P,(0,.015,1.44),(0,.012,1.52),.062+o*.6),.04); return d
def arm(P,s,o=0.,k=1.):
    a,b,c=(np.array([s,1,1])*J[n] for n in ('lsh','lel','lwr')); return su(cap(P,a,b,.046*k+o,.038*k+o),cap(P,b,c,.038*k+o,.029*k+o),.02)
def leg(P,s,o=0.):
    a,b,c=(np.array([s,1,1])*J[n] for n in ('lhip','lkn','lan')); return su(cap(P,a,b,.082+o,.056+o),cap(P,b,c,.055+o,.040+o),.03)
def hand(P,s,o=0.):
    w=J['lwr']*[s,1,1]; h=J['lhd']*[s,1,1]; ax=(h-w)/np.linalg.norm(h-w); side=np.array([0,1.,0]); nr=np.cross(ax,side)*s
    d=cap(P,w-ax*.01,w+ax*.03,.026+o,.028+o)
    for i,(k,l) in enumerate(((-1.5,.062),(-.5,.072),(.5,.068),(1.5,.054))):
        a=w+ax*.035+side*k*.0165; b=w+ax*.088+side*k*.018; c=b+ax*l*.55-nr*.012; e=c+ax*l*.38-nr*.024
        d=su(d,cap(P,a,b,.0125+o,.0105+o),.012); d=su(d,U(cap(P,b,c,.0098+o,.0088+o),cap(P,c,e,.0088+o,.0072+o)),.005)
    t=w+ax*.02-side*.024; t2=t+ax*.038-side*.026-nr*.012; d=su(d,U(cap(P,t,t2,.0135+o,.0105+o),cap(P,t2,t2+ax*.032-side*.004-nr*.008,.0105+o,.008+o)),.014); return d
def shoe(P,s,o=0.,boot=0):
    a=J['lan']*[s,1,1]; cx=a[0]+s*.008; d=ell(P,(cx,-.10,.030),(.044+o,.110+o,.040+o)); d=su(d,ell(P,(cx-s*.002,-.01,.045),(.037+o,.085+o,.052+o)),.035); d=su(d,cap(P,a+[0,.004,-.01],a+[0,.008,.045+.13*boot],.040+o,.047+o),.03)
    sole=np.maximum(np.minimum(L((P-np.array([cx,-.115,0]))*[1,.55,0])-.049,L((P-np.array([cx,.035,0]))*[1,1,0])-.038),np.abs(P[...,2]-.010)-.010); mid=np.maximum(box(P,(cx,-.03,.01),(.036,.085,.010),.004),-1); return np.minimum(np.maximum(d,.012-P[...,2]),np.minimum(sole,mid))
def folds(P,amp,seed=0):
    x,y,z=P[...,0],P[...,1],P[...,2]; return amp*(np.sin(z*46+x*22+seed+2.1*np.sin(x*18+y*13+seed))*.6+np.sin(z*83-x*35+y*40+seed*2)*.4)
def build(name,o,out='/root/at/chars'):
    """o: outfit dict"""
    import os; os.makedirs(out,exist_ok=True); fem=o.get('fem',0); LY=[]
    def lay(d_fn,lo,hi,h,col,gloss=.08,keep=9000,emit=0.):
        g=G(lo,hi,h); d=d_fn(g.P); v,f,n=g.mesh(d)
        if len(f)==0: return
        if len(f)>keep: v,f,n=decimate(v,f,keep/len(f))
        LY.append((v,f,n,srgb(col),gloss,emit))
    skin=o.get('skin','#d6c9b6'); x=o.get('cover')
    hb=((-.13,-.15,1.40),(.13,.15,1.83))
    if x!='helmet': lay(lambda P:head(P,fem),*hb,.0042,skin,.32,9000)
    if x=='balaclava' or x=='helmet':
        def bal(P):
            d=head(P,fem)-.006; slot=box(P,(0,-.12,1.676),(.055,.06,.017),.012); return np.maximum(d,-slot)
        lay(bal,*hb,.005,'#101215',.05,6000)
        lay(lambda P:head(P,fem),(-.07,-.14,1.63),(.07,-.02,1.72),.005,skin,.2,1200)
    if x=='helmet':
        def hel(P):
            d=ell(P,(0,.006,1.70),(.112,.128,.125)); d=np.maximum(d,-(P[...,2]-1.60)+.0*P[...,1]); return ss(d,box(P,(0,-.13,1.665),(.07,.06,.045),.02),.01)
        lay(hel,(-.14,-.17,1.55),(.14,.17,1.85),.006,'#15171a',.5,3500)
    hr=o.get('hair')
    if hr:
        st=o.get('hairstyle','short')
        def hair(P):
            t=.011 if st!='bald' else .002; d=head(P,fem)-t-.0022*np.sin(P[...,0]*160+P[...,2]*50); x_,y,z=np.abs(P[...,0]),P[...,1],P[...,2]
            line=1.727-np.clip((y+.05)*1.05,0,.12)-.004*np.cos(x_*60); r=np.maximum(d,line-z)
            if st in('short','receding'): r=np.maximum(r,1.60-z)
            if st=='receding': r=np.maximum(r,-(y+.028))
            if st=='bob': r=su(r,np.maximum(ell(P,(0,.03,1.66),(.098,.098,.125)),-(y+.035)),.02); r=np.maximum(r,1.545-z)
            if st=='pony': r=su(r,cap(P,(0,.11,1.70),(0,.15,1.55),.026,.012),.02)
            return r
        lay(hair,(-.14,-.15,1.5),(.14,.2,1.86),.005,hr,.12,3500)
    if o.get('beard'):
        def beard(P):
            d=head(P)-.009-.002*np.sin(P[...,0]*190+P[...,2]*120); z=P[...,2]; y=P[...,1]; r=np.maximum(d,z-(1.632+np.clip((y+.06)*.9,0,.06))); r=np.maximum(r,1.535-z); r=np.maximum(r,y-.012); return ss(r,cap(P,(-.017,-.099,1.609),(.017,-.099,1.609),.0055),.004)
        lay(beard,(-.12,-.15,1.5),(.12,.06,1.72),.0045,o['beard'],.05,3000)
    if o.get('glasses'):
        lay(lambda P:U(*[np.abs(L((P-np.array([k*.031,-.103,1.668]))*[1,.0,1.15])-.021)-.0022+np.abs(P[...,1]+.101)*.9 for k in (-1,1)],cap(P,(-.01,-.108,1.672),(.01,-.108,1.672),.002),*[cap(P,(k*.052,-.10,1.672),(k*.081,.01,1.668),.002) for k in (-1,1)]),(-.1,-.125,1.63),(.1,.03,1.70),.0028,'#15171a',.5,2500)
    gl=o.get('gloves'); lay(lambda P:U(hand(P,1,.003 if gl else 0),hand(P,-1,.003 if gl else 0)),(-.50,-.12,.76),(.50,.10,.95),.0052,gl or skin,.05 if gl else .28,9000)
    top=o.get('top','#d8d4c8'); kind=o.get('kind','shirt'); fo=.0022
    bulk={'shirt':.006,'sweater':.013,'jacket':.006,'suit':.006,'overall':.016,'coat':.006}[kind]
    def shirt(P):
        d=torso(P,fem,bulk)
        for s in (1,-1): d=su(d,arm(P,s,bulk+.004),.035)
        d=d+folds(P,fo if kind!='sweater' else .003); d=np.maximum(d,.90-P[...,2]); w=np.array(J['lwr']); d=np.maximum(d,-(P[...,2]-.925)*1.0) if kind in('shirt','sweater','overall','suit','jacket','coat') else d
        col=1.495 if kind!='sweater' else 1.505
        if kind in('suit','jacket','coat'): d=np.maximum(d,np.where(P[...,2]>.985,np.abs(P[...,0])-.165,-1))
        if not o.get('tie') and kind in('shirt','suit','coat'): d=np.maximum(d,np.where(P[...,1]<0,(P[...,2]-1.405)*.36-np.abs(P[...,0]),-1))
        return np.maximum(d,P[...,2]-col-.25*P[...,1])
    lay(shirt,(-.46,-.17,.88),(.46,.18,1.56),.0085,top,.06,9000)
    if kind in('shirt','suit','jacket','coat'):
        lay(lambda P:np.maximum(-1. if o.get('tie') else np.where(P[...,1]<-.02,(P[...,2]-1.405)*.36-np.abs(P[...,0]),-1),np.maximum(np.abs(cap(P,(0,.014,1.47),(0,.008,1.55),.066,.060))-.004,np.maximum(1.488-P[...,2]+.32*P[...,1],P[...,2]-1.535-.25*P[...,1]))),(-.1,-.1,1.44),(.1,.12,1.58),.005,top,.06,1500)
    if o.get('tie'): lay(lambda P:np.maximum(torso(P,fem,bulk+.007),np.maximum(np.abs(P[...,0])-(.012+np.clip(1.47-P[...,2],0,.4)*.055),np.maximum(P[...,1]+.02,np.maximum(1.10-P[...,2],P[...,2]-1.505)))),(-.06,-.2,1.05),(.06,0,1.55),.0055,o['tie'],.25,1500)
    if kind in('suit','jacket','coat'):
        jc=o.get('jacket','#2a3440'); hem={'suit':.80,'jacket':.90,'coat':.50}[kind]; b=.019 if kind!='coat' else .027; vb={'suit':1.17,'jacket':1.0,'coat':1.05}[kind]
        def body(P,x=0.):
            d=torso(P,fem,b+x); d=su(d,ell(P,(0,.008,.88),(.158+b+x,.118+b+x,.17)),.05)
            if hem<.7: d=su(d,np.maximum(ell(P,(0,.01,.72),(.175+b,.135+b,.40)),hem-P[...,2]),.05)
            return d
        def V(P): w=np.where(P[...,2]>vb,(P[...,2]-vb)*.33,np.maximum(0,(vb-P[...,2])*(.10 if kind!='jacket' else .0)))+.003; return np.where(P[...,1]<.02,np.abs(P[...,0])-np.minimum(w,.085),1.)
        def jac(P):
            d=body(P)
            for s in (1,-1): d=su(d,arm(P,s,b+.002,1.05),.04)
            d=d+folds(P,.0032,3); d=np.maximum(d,hem-P[...,2]); d=np.where(np.abs(P[...,0])>.245,np.maximum(d,.94-P[...,2]),d)
            d=np.maximum(d,-V(P)); inner=torso(P,fem,.0075)
            for s in (1,-1): inner=np.minimum(inner,arm(P,s,.011))
            return np.maximum(np.maximum(d,-inner),P[...,2]-1.50-.35*P[...,1])
        lay(jac,(-.48,-.24,hem-.02),(.48,.24,1.58),.0085,jc,.07,15000)
        def lap(P): v=V(P); return np.maximum(np.maximum(body(P,.006),-body(P,-.004)),np.maximum(np.maximum(-v,v-(.010+np.clip((P[...,2]-vb),0,.24)*.13)),np.maximum(vb+.01-P[...,2],np.maximum(P[...,2]-1.46-.3*P[...,1],P[...,1]))))
        lay(lap,(-.2,-.24,1.0),(.2,.03,1.56),.006,o.get('lapel',jc),.1,3000)
    if o.get('vest'):
        def vest(P):
            d=torso(P,fem,.034); d=np.maximum(d,1.02-P[...,2]); d=np.maximum(d,P[...,2]-1.44); d=np.maximum(d,np.abs(P[...,0])-.165); d=ss(d,ell(P,(0,-.09,1.47),(.075,.12,.07)),.02)
            for zx in (-.09,0,.09): d=su(d,box(P,(zx,-.142,1.10),(.036,.022,.045),.008),.006)
            return d
        lay(vest,(-.2,-.2,1.0),(.2,.2,1.48),.0075,o['vest'],.12,5000)
    tr=o.get('trousers','#2b3036'); to=.014
    def trou(P):
        d=su(leg(P,1,to),leg(P,-1,to),.012); 
        for s in (1,-1): c=J['lan']*[s,1,1]; d=su(d,cap(P,J['lkn']*[s,1,1],c-[0,0,.035],.058+to*.8,.052+to),.03)
        d=su(d,ell(P,(0,.008,.95),(.148,.112,.11)),.045); d=d+folds(P,.003,8); return np.maximum(np.maximum(d,P[...,2]-1.02),.045-P[...,2])
    lay(trou,(-.24,-.18,.03),(.24,.18,1.04),.0085,tr,.05,10000)
    lay(lambda P:np.maximum(np.maximum(ell(P,(0,.008,1.0),(.155,.12,.20)),.985-P[...,2]),P[...,2]-1.022),(-.18,-.15,.97),(.18,.16,1.04),.006,o.get('belt','#17181a'),.3,1200)
    lay(lambda P:U(shoe(P,1,.004,o.get('boot',0)),shoe(P,-1,.004,o.get('boot',0))),(-.2,-.24,-.005),(.2,.1,.3),.0062,o.get('shoes','#1b1a19'),.45,5000)
    if o.get('cap'):
        lay(lambda P:U(np.maximum(ell(P,(0,.005,1.742),(.092,.108,.075)),1.735-P[...,2]),np.maximum(np.abs(P[...,2]-1.738-.12*(P[...,1]+.09))-.004,L((P-np.array([0,-.09,1.74]))*[1,1,0])-.078)),(-.13,-.2,1.70),(.13,.14,1.84),.0055,o['cap'],.12,2500)
    if o.get('bag'):
        lay(lambda P:box(P,(0,.19,1.25),(.14,.07,.2),.04),(-.2,.05,1.0),(.2,.3,1.5),.01,o['bag'],.05,2500)
    # assemble + AO + skin
    V=np.concatenate([l[0] for l in LY]);N=np.concatenate([l[2] for l in LY]); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-6); off=np.cumsum([0]+[len(l[0]) for l in LY]); F=np.concatenate([l[1]+k for l,k in zip(LY,off)])
    C=np.concatenate([np.tile([*l[3],1.],(len(l[0]),1)) for l in LY]); Gm=np.concatenate([np.tile([l[4],l[5],0],(len(l[0]),1)) for l in LY])
    def full(P):
        d=np.minimum(torso(P,fem,.012),head(P,fem))
        for s in (1,-1): d=U(d,arm(P,s,.012),leg(P,s,.014))
        return d
    ao=np.ones(len(V))
    for h,w in ((.02,.35),(.05,.35),(.10,.3)): ao-=w*np.clip((h-full((V+N*h).astype('f4')))/h,0,1)
    C[:,3]=np.clip(ao+.12,.25,1)
    D=[]
    for i,((a,b),r) in enumerate(zip(BONES,BR)):
        d=cap(V.astype('f4'),J[a],J[b],0)/r; sx=1 if a[0]=='l' and i>=5 else -1 if i>=5 else 0
        if sx: d=np.where(V[:,0]*sx<-.004,9,d)
        D.append(np.maximum(d,.05))
    D=np.array(D).T
    armz=(np.abs(V[:,0])>.235)&(V[:,2]<1.40)&(V[:,2]>.7)&(np.abs(V[:,0])>.18+(1.42-V[:,2])*.30); D[armz]=np.where(np.isin(np.arange(17),[5,6,7,8,9,10]),D[armz],9)
    ph=V[:,2]>1.56; D[ph&(np.abs(V[:,0])<.2)]=np.where(np.arange(17)==4,.1,9.); 
    W=D**-5.; ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True)
    np.savez_compressed(f'{out}/{name}.npz',V=V.astype('f4'),N=N.astype('f4'),C=C.astype('f4'),G=Gm.astype('f4'),F=F.astype('i4'),BI=ix.astype('f4'),BW=w.astype('f4')); print(name,len(V),len(F),flush=True)
CAST={
'pilot':dict(kind='suit',jacket='#5d6166',top='#d9d6cc',trousers='#565a60',beard='#8a6243',hair='#6f543d',shoes='#2a211b'),
'planner':dict(kind='shirt',top='#dfe3e6',trousers='#d6d0c2',hair='#1c1917',shoes='#7a5a3e',skin='#cdbba6'),
'associate':dict(kind='jacket',jacket='#4c5a3c',top='#2a2c2e',trousers='#39424d',hair='#151313',skin='#c3a98f'),
'robber1':dict(kind='overall',top='#17191c',trousers='#15171a',cover='helmet',gloves='#0f1012',vest='#23272b',shoes='#d8d5cc',boot=0),
'robber2':dict(kind='overall',top='#1b1e22',trousers='#191b1f',cover='balaclava',gloves='#0f1012',vest='#1c2024',shoes='#141414',boot=1),
'runner':dict(kind='jacket',jacket='#8f8b80',top='#24272b',trousers='#1c1f23',cover='balaclava',gloves='#c9c4b6',shoes='#c9c6bd'),
'officer':dict(kind='shirt',top='#1d2c42',trousers='#18212f',vest='#141c28',cap='#15202f',hair='#6b5138',shoes='#111214',boot=1),
'swat':dict(kind='overall',top='#20262b',trousers='#1d2226',cover='helmet',gloves='#14171a',vest='#2c3339',shoes='#111214',boot=1),
'undercover':dict(fem=1,kind='coat',jacket='#7f6a52',top='#cfc7b6',trousers='#3a4048',hair='#7a5a3c',hairstyle='bob',shoes='#3a2c22'),
'detective':dict(kind='shirt',top='#a9b6bd',trousers='#3b4148',hair='#8d8a84',shoes='#2a2320'),
'analyst':dict(kind='jacket',jacket='#2e4652',top='#d4d0c4',trousers='#3c4a5c',hair='#8b8b88',shoes='#c5c2ba'),
'detectivef':dict(fem=1,kind='suit',jacket='#3a4550',top='#e0dbd0',trousers='#30363d',hair='#2b211b',hairstyle='pony',shoes='#1c1a19'),
'prosecutor':dict(kind='suit',jacket='#2b3037',top='#dcd8cd',trousers='#2b3037',tie='#527D82',shoes='#1a1715'),
'defence':dict(kind='suit',jacket='#232a3a',top='#e6e2d8',trousers='#232a3a',tie='#a5452f',hair='#c9c6c0',hairstyle='receding',glasses=1,shoes='#1a1715'),
'judge':dict(fem=1,kind='suit',jacket='#1f2429',top='#e8e4da',trousers='#1f2429',hair='#a79a86',hairstyle='bob',glasses=1,shoes='#141312'),
'security':dict(kind='shirt',top='#c9d3da',trousers='#2c3440',tie='#2b3c50',hair='#c6a878',shoes='#1d1a18'),
'staff1':dict(kind='shirt',top='#5b7480',trousers='#2d343b',hair='#5d4630',shoes='#1f1d1c'),
'staff2':dict(fem=1,kind='sweater',top='#8a5a44',trousers='#333b45',hair='#c0a070',hairstyle='pony',shoes='#ddd8cd'),
'staff3':dict(fem=1,kind='sweater',top='#56645c',trousers='#2c3138',hair='#2a201a',hairstyle='bob',shoes='#201d1b'),
'staff4':dict(kind='sweater',top='#6f6a5d',trousers='#3a3f46',hair='#2e2722',shoes='#22201e',skin='#b89a80'),
'pilotpol':dict(kind='jacket',jacket='#22324a',top='#1c2839',trousers='#22324a',hair='#7d6242',shoes='#121316',boot=1),
'civ1':dict(kind='coat',jacket='#3f454b',top='#a99f8c',trousers='#2f353c',hair='#6d5a46',shoes='#231f1c'),
'civ2':dict(kind='jacket',jacket='#704a34',top='#c8c1b1',trousers='#3a4654',hair='#3b2d23',shoes='#2a2421'),
'civ3':dict(fem=1,kind='coat',jacket='#8c3f30',top='#d5cdbd',trousers='#2d3137',hair='#a87c4e',hairstyle='bob',shoes='#221e1c'),
'accused1':dict(kind='sweater',top='#7d8589',trousers='#3b4046',hair='#191614',shoes='#dad6cb',skin='#c3a98f'),
'accused2':dict(kind='sweater',top='#3e4a55',trousers='#2c3036',hair='#171412',shoes='#d2cec4',skin='#b8977a'),
}
if __name__=='__main__':
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
    n,k=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (1,0); names=list(CAST) if len(sys.argv)<4 else sys.argv[3].split(',')
    for c in names[k::n]: build(c,CAST[c])
