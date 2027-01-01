"""Suspense pauses inside the narration. Reads the untouched takes in /root/at/narr_v1 and writes the paused takes to /root/at/narr.
PAUSE: beat -> [(where, seconds)]; where = cue number (pause just before that sentence) or a time in seconds near which the quietest point is used."""
import os,json,sys,numpy as np,soundfile as sf
A='/root/at/narr_v1/'; B='/root/at/narr/'
PAUSE=dict(b305=[(2,1.6)],c110=[(1,1.0)],c204=[(1,.8),(2,4.6)],c205=[(1,1.6)],c210=[(1,1.2),(2,4.2)],c211=[(1,1.0),(2,1.2)],c213=[(1,1.0)],c214=[(1,4.4)],c215=[(3,1.8)],c216=[(6.35,9.2)],
 c302=[(1,2.2)],c305=[(2,.9)],c306=[(2,2.0)],c409=[(2,1.2)],c411=[(1,5.0),(2,1.4)],d105=[(1,2.4)],e208=[(1,2.)],e216=[(1,1.4)],e305=[(1,1.4)],e307=[(1,3.0)],f106=[(1,1.8)],f109=[(1,.8)],f301=[(1,1.)],f302=[(1,1.)])
P_HALF=lambda q:max(0.,q/2-.04)
if __name__=='__main__':
    for i,L in PAUSE.items():
        d=json.load(open(A+i+'.json')); a,sr=sf.read(A+i+'.wav',dtype='float32'); C=[c[0] for c in d['cues']]; ins=[]
        for w,s in L:
            if isinstance(w,int): 
                if w>=len(C): print('no cue',i,w,len(C)); continue
                t=C[w]
            else: t=w
            n=int(.05*sr); e=np.convolve(a*a,np.ones(n)/n,'same'); r=.95 if isinstance(w,int) else .45; lo,hi=max(0,int((t-r)*sr)),int((t+r)*sr)
            q=e[lo:hi]; sil=q<max(q.min()*6,2e-7)   # longest quiet run near the asked time
            best=(0,0); k=0
            for j in range(0,len(q),60):
                if sil[j]: k+=60
                else:
                    if k>best[0]: best=(k,j)
                    k=0
            if k>best[0]: best=(k,len(q))
            cut=(lo+best[1]-best[0]//2)/sr; ins.append((cut,s,best[0]/sr)) 
        ins.sort(); out=[];p=0;P=[];sh=0.
        for cut,s,q in ins: c=int(cut*sr); out+=[a[p:c],np.zeros(int(s*sr),np.float32)]; P.append([round(cut+sh,3),s]); sh+=s; p=c
        out.append(a[p:]); o=np.concatenate(out); sf.write(B+i+'.wav',o,sr)
        d['cues']=[[round(t+sum(s for c,s,_ in ins if c<t+.25),2),x] for t,x in d['cues']]; d['dur']=len(o)/sr
        for w,_ in L:   # the sentence after a pause starts exactly where the pause ends
            if isinstance(w,int) and w<len(C): j=sorted(x for x,_ in L if isinstance(x,int)).index(w); d['cues'][w][0]=round(P[j][0]+P[j][1]+P_HALF(ins[j][2]),2)
        d['pauses']=P; json.dump(d,open(B+i+'.json','w'),ensure_ascii=False)
        print(i,P,'quiet',[round(q,2) for *_,q in ins],'cues',[c[0] for c in d['cues']],round(d['dur'],1))
