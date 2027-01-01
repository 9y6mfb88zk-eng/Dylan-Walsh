"""Stills for the delivery folders, taken from the rendered clips: one storyboard frame per shot, graphics stills, prototype stills."""
import film,os,subprocess
from concurrent.futures import ThreadPoolExecutor as TP
film.load(); A='/home/user/Dylan-Walsh/AFTERTRACE/'; K={s['key']:s for s in film.SH}
def grab(s,u,fn,w):
    os.makedirs(os.path.dirname(fn),exist_ok=True); c=f"{film.OUT}{s['i']:03}_{s['h']}.mp4"
    if os.path.exists(fn) and os.path.getmtime(fn)>os.path.getmtime(c): return True
    r=subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f"{max(0,min(s['T']-.15,s['T']*u)):.3f}",'-i',c,'-frames:v','1','-vf',f'scale={w}:-2','-q:v','3',fn]); return os.path.exists(fn) and r.returncode==0
J=[(s,.55,A+f"STORYBOARD/frames/{s['i']+1:03}_{s['key'].replace('@','-').replace('>','_after').replace('~','_pause').replace('+','_plus')}.jpg",640) for s in film.SH]
G=[s for s in film.SH if s['set']in('maptable','title') or any(x in s['key'] for x in ('f308','f204','g103','g104','d111','f208','f301','g107','d115'))]
J+=[(s,.8,A+f"GRAPHICS/{s['i']+1:03}_{s['key'].replace('@','-').replace('>','_after').replace('~','_pause').replace('+','_plus')}.jpg",1920) for s in G]
P=dict(P1_street_and_depot_miniature=('c401','f101'),P2_building_cutaway=('b106','c208'),P3_two_person_reconstruction=('b209','e410'),P4_evidence_environment=('a114','b113'))
for n,ks in P.items(): J+=[(K[k],u,A+f'RENDERS/PROTOTYPES/{n}_{k}_{int(u*100)}.jpg',1920) for k in ks if k in K for u in (.3,.75)]
miss=[k for ks in P.values() for k in ks if k not in K]
with TP(3) as ex: ok=list(ex.map(lambda j:grab(*j),J))
print('frames',sum(ok),'of',len(J),'unknown keys',miss)
