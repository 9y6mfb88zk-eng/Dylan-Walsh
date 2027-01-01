"""Storyboard, shot list, camera plan, editing project (EDL + MLT), subtitles and YouTube package. Everything is generated from the film's own data, so it cannot drift from the edit."""
import film,os,re,csv,json,math,sys
from film import *; film.load()
A='/home/user/Dylan-Walsh/AFTERTRACE/'; MASTER='AFTERTRACE_The_Helicopter_Heist_1080p24.mp4'
TX={}; ACT={}; act=''
for l in open(A+'SCRIPT/script.txt'):
    l=l.strip()
    if l.startswith('#'): act=l[2:]; continue
    m=re.match(r'\[(\w+)\] (.*)',l)
    if m: TX[m[1]]=m[2]; ACT[m[1]]=act
SETN=dict(depot='G4S depot, Västberga, night (exterior miniature)',depotdawn='G4S depot, Västberga, first light',depotcut='G4S depot, cutaway miniature',city='Central Stockholm, night',citydawn='Central Stockholm, dawn',maptable='Map table (relief map of the Stockholm region)',myttinge='Police helicopter hangar, Myttinge',norrtalje='Airfield hangar, Norrtälje',counting='Counting room, sixth floor',alarm='Alarm centre',skepp='Skeppsholmen quay, day',ops='Police surveillance room',evwall='Evidence wall',office='Office with television',junction='Road junction, night',burger='Burger restaurant',field='Open field by the woods, dawn',gravel='Gravel road, night',kanaan='Kanaan bathing beach, Lake Mälaren',court='Courtroom',airport='Airport hall',club='Central Stockholm street, evening',museum='Waterfront museum, night',resort='Resort promenade, evening',station='Command post in the street',cash='Cash tabletop',facade='Residential street',lab='Forensic bench',title='Title miniature')
def tc(f,base=0): f+=base; s=f//24; return f'{s//3600:02}:{s//60%60:02}:{s%60:02}:{f%24:02}'
def lens(fov): return round(12/math.tan(math.radians(fov)/2)*1.0) # vertical fov on a 24 mm high frame
def move(s):
    K=[pcam(c) for c in s['cam'].split('|')]
    if len(K)<2: return 'Static, slight float'
    (e0,a0,f0),(e1,a1,f1)=K[0],K[-1]; r0,r1=np.linalg.norm(e0-a0),np.linalg.norm(e1-a1); d=(e1-a1)[:2]; b=(e0-a0)[:2]; an=math.degrees(math.atan2(b[0]*d[1]-b[1]*d[0],b@d)); o=[]
    if abs(r1/r0-1)>.05: o.append('push in' if r1<r0 else 'pull back')
    if abs(an)>5: o.append(f'arc {"right" if an>0 else "left"} {abs(an):.0f}°')
    if np.linalg.norm(a1-a0)>.12*r0: o.append('travelling target')
    if e1[2]-e0[2]>.12*r0: o.append('crane up')
    elif e0[2]-e1[2]>.12*r0: o.append('crane down')
    return (', '.join(o) or 'slow drift').capitalize()
def beat(s): k=s['key'].split('@')[0].split('+')[0]; return k if k in TX else ''
def actname(a):
    m=re.match(r'ACT\s*(\d+)\W+(.*)',a,re.I); return f'Act {m[1]}: {m[2].capitalize()}' if m else a.capitalize()
rows=[]; cur=''
for s in SH:
    b=beat(s); cur=ACT.get(b,cur) if b else ('TITLE' if s['key']=='TITLE' else cur); K=[pcam(c) for c in s['cam'].split('|')]
    lab=[x for x in (s['o'].get('loc',(None,))[0],s['o'].get('who',(None,))[0]) if x]
    rows.append(dict(Shot=s['i']+1,ID=s['key'],Act=cur,**{'In':tc(s['f0']),'Out':tc(s['f1']),'Seconds':round(s['T'],2),'Miniature':SETN.get(s['set'],s['set']),'Camera move':move(s),'Lens (35 mm eq.)':f'{lens(K[0][2])} mm','Start height (m)':round(float(K[0][0][2]),1),'On-screen name':' / '.join(lab),'Label':'Illustrative reconstruction' if s['o'].get('rec') else '','Sound cues':s['o'].get('s',''),'Narration beat':b,'Narration':TX.get(b,'')}))
S=A+'STORYBOARD/'; os.makedirs(S,exist_ok=True)
with open(S+'shot_list.csv','w',newline='',encoding='utf-8-sig') as f: w=csv.DictWriter(f,rows[0].keys()); w.writeheader(); w.writerows(rows)
with open(S+'camera_plan.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.writer(f); w.writerow(['Shot','ID','Miniature','Key','Eye x','Eye y','Eye z','Target x','Target y','Target z','Vertical FOV'])
    for s in SH:
        for k,c in enumerate(s['cam'].split('|')): e,a,v=pcam(c); w.writerow([s['i']+1,s['key'],s['set'],k+1,*e,*a,v])
with open(S+'SCENE_BREAKDOWN.md','w') as f:
    f.write(f'# Scene breakdown\n\nGenerated from the final edit: {len(SH)} shots, {TOTAL/60:.2f} minutes, {len(set(s["set"] for s in SH))} miniature sets. Frames for every shot are in `frames/`.\n')
    la=ls=None
    for r in rows:
        if r['Act']!=la: f.write(f"\n## {actname(r['Act'])}\n"); la=r['Act']; ls=None
        if r['Miniature']!=ls: f.write(f"\n**{r['Miniature']}**\n\n"); ls=r['Miniature']
        n=r['Narration']; f.write(f"- `{r['In']}` shot {r['Shot']} ({r['Seconds']:.1f} s, {r['Lens (35 mm eq.)']}, {r['Camera move'].lower()})"+(f": “{n[:110]}{'…' if len(n)>110 else ''}”" if n and '@' not in r['ID'] else '')+'\n')
# --- editing project
E_=A+'EDIT/'; os.makedirs(E_,exist_ok=True)
with open(E_+'AFTERTRACE_helicopter_heist.edl','w') as f:
    f.write('TITLE: AFTERTRACE THE HELICOPTER HEIST\nFCM: NON-DROP FRAME\n\n')
    for s in SH: f.write(f"{s['i']+1:03}  MASTER   V     C        {tc(s['f0'])} {tc(s['f1'])} {tc(s['f0'],86400)} {tc(s['f1'],86400)}\n* FROM CLIP NAME: {MASTER}\n* COMMENT: {s['key']} {s['set']}\n\n")
N=SH[-1]['f1']; X=['<?xml version="1.0" encoding="utf-8"?>','<mlt LC_NUMERIC="C" version="7.0.0" title="AFTERTRACE The Helicopter Heist" producer="main">','<profile description="HD 1080p 24 fps" width="1920" height="1080" progressive="1" sample_aspect_num="1" sample_aspect_den="1" display_aspect_num="16" display_aspect_den="9" frame_rate_num="24" frame_rate_den="1" colorspace="709"/>']
def prod(i,res,extra=''): X.append(f'<producer id="{i}" in="0" out="{N-1}"><property name="resource">{res}</property><property name="length">{N}</property><property name="mlt_service">avformat</property>{extra}</producer>')
prod('video','../EXPORT/'+MASTER,'<property name="audio_index">-1</property>')
AU=(('narration','Narration'),('music','Music'),('sound_design','Sound design'))
for a,_ in AU: prod(a,f'../AUDIO/{a}.m4a','<property name="video_index">-1</property>')
X.append('<playlist id="V1"><property name="shotcut:video">1</property><property name="shotcut:name">Picture, cut per shot</property>')
for s in SH: X.append(f'<entry producer="video" in="{s["f0"]}" out="{s["f1"]-1}"/>')
X.append('</playlist>')
for a,n in AU: X.append(f'<playlist id="{a}_pl"><property name="shotcut:audio">1</property><property name="shotcut:name">{n}</property><entry producer="{a}" in="0" out="{N-1}"/></playlist>')
X.append('<tractor id="main" title="Shotcut version compatible"><property name="shotcut">1</property><track producer="V1"/>'+''.join(f'<track producer="{a}_pl" hide="video"/>' for a,_ in AU)+''.join(f'<transition id="mix{i}"><property name="a_track">0</property><property name="b_track">{i+1}</property><property name="mlt_service">mix</property><property name="always_active">1</property><property name="sum">1</property></transition>' for i in range(3))+'</tractor></mlt>')
open(E_+'AFTERTRACE_helicopter_heist.mlt','w').write('\n'.join(X))
json.dump(dict(title='THE HELICOPTER HEIST',fps=24,frames=N,shots=[dict(n=s['i']+1,id=s['key'],set=s['set'],start=s['f0'],end=s['f1'],camera=s['cam'],sound=s['o'].get('s','')) for s in SH]),open(E_+'timeline.json','w'),indent=1,ensure_ascii=False)
# --- subtitles from the narration timing
def st(t): return f'{int(t//3600):02}:{int(t//60%60):02}:{int(t%60):02},{int(t%1*1000):03}'
cues=[]
def parts(b,t0,d): # the stretches of speech between the pauses inside a line, each with its own text
    J=json.load(open(NARR+b+'.json')); P=J.get('pauses',[]); x=TX[b]
    if not P: return [(t0,d,x)]
    cut=[]; sp=d-sum(q for _,q in P); done=0
    for a,q in P:
        c=[k for k,(t,_) in enumerate(J['cues']) if k and abs(t-a-q)<.3]; w=J['cues'][c[0]][1].split()[:4] if c else None; n=x.find(' '.join(w)) if w else -1
        if n<0: n=min((m.end() for m in re.finditer(r'[.,?!] ',x)),key=lambda m:abs(m/len(x)-(a-done)/sp))
        cut.append(n); done+=q
    assert cut==sorted(cut),(b,cut); E=[0]+cut+[len(x)]; T_=[0]+[a+q for a,q in P]; U=[a for a,_ in P]+[d]
    return [(t0+T_[k],U[k]-T_[k],x[E[k]:E[k+1]].strip()) for k in range(len(T_))]
for t0,d,txt in [q for b,(t_,d_) in B.items() for q in parts(b,t_,d_)]:
    W=txt.split(); L=[]; c=''
    for w in W:
        if len(c)+len(w)+1>78 or (c and c[-1] in '.?!' and len(c)>28): L.append(c); c=w
        else: c=(c+' '+w).strip()
    L.append(c)
    for k in range(len(L)-1,0,-1): # no one-word leftovers: rebalance the last two lines of a sentence
        if len(L[k])<24 and L[k-1][-1] not in '.?!':
            x=L[k-1]+' '+L[k]; m=min((i for i,ch in enumerate(x) if ch==' '),key=lambda i:abs(i-len(x)/2)); L[k-1:k+1]=[x] if len(x)<=84 else [x[:m],x[m+1:]]
    n=sum(len(x) for x in L); t=t0
    for x in L:
        q=d*len(x)/n
        if len(x)>42:
            m=min((i for i,ch in enumerate(x) if ch==' '),key=lambda i:abs(i-len(x)/2)); x=x[:m]+'\n'+x[m+1:]
        cues.append((t,t+q-.04,x)); t+=q
open(A+'EXPORT/AFTERTRACE_The_Helicopter_Heist.en.srt','w').write('\n'.join(f'{i+1}\n{st(a)} --> {st(b)}\n{x}\n' for i,(a,b,x) in enumerate(cues)))
json.dump({s['key']:s['f0']/24 for s in SH if s['key'] in('TITLE','OUTRO') or s['key'].startswith('CH')},open('/root/at/test/chapters.json','w'))
print(len(rows),'shots',len(cues),'subtitle cues')
