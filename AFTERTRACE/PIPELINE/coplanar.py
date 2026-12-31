"""finds overlapping coplanar faces with different baked light (they flicker). usage: coplanar.py set..."""
import numpy as np,sys; sys.path.insert(0,'/root/at/pl'); import kit
for n in sys.argv[1:]:
    try: d=np.load(f'/root/at/sets/{n}.npz',allow_pickle=True)
    except Exception as e: print(n,'none'); continue
    v=d['V'].reshape(-1,4,3).astype(float); L=d['L']; lm=d['lm']; S=lm.shape[0]; N=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]); a=np.linalg.norm(N,axis=1); N=N/np.maximum(a,1e-9)[:,None]
    out={}; 
    for ax in range(3):
        for sg in(-1,1):
            m=np.where((N[:,ax]*sg>.999)&(a>.02))[0]; o=v[m][:,:,ax].mean(1); u=[k for k in range(3) if k!=ax]; lo=v[m][:,:,u].min(1); hi=v[m][:,:,u].max(1); q=np.argsort(o); m,o,lo,hi=m[q],o[q],lo[q],hi[q]
            c=(L[m].mean(1)*S).astype(int)%S; lum=lm[c[:,1],c[:,0]].mean(1); mt=d['mat'][m]
            for i in range(len(m)):
                j=np.arange(i+1,min(len(m),np.searchsorted(o,o[i]+.0015)))
                if not len(j): continue
                w=np.minimum(hi[i],hi[j])-np.maximum(lo[i],lo[j]); ar=np.where((w>.01).all(1),w.prod(1),0); k=(ar>.02)&((mt[j]!=mt[i])|(np.abs(lum[j]-lum[i])>.35*np.maximum(lum[j],lum[i])+.002))
                for z in j[k]: key=(kit.MN[int(mt[i])],kit.MN[int(mt[z])],'xyz'[ax],round(float(o[i]),2)); out[key]=out.get(key,0)+float(ar[z-i-1])
    T=sorted(out.items(),key=lambda x:-x[1])[:7]; print(n,len(out),T)
