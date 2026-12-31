"""quick set preview: pv.py set 'ex,ey,ez;tx,ty,tz;fov' ... -> montage"""
from lineup import *
def shot(r,n,c,actors=(),**k):
    o=r.load(n); e,a,f=c.split(';'); e=[float(x) for x in e.split(',')];a=[float(x) for x in a.split(',')]; z=float(k.pop('z',0)); dist=np.linalg.norm(np.array(e)-a)
    F=dict(set=o,eye=e,at=a,fov=float(f),actors=list(actors),refl=(z,.25),fogc=(.012,.018,.03),fog=(.003,0,.03,.95),expo=1.5,sprites=[(g,.9,(1.3,.75,.32)) for g in o.meta.get('glow',[])],dof=(dist,12)); F.update(k); return r.draw(F)[...,:3]
if __name__=='__main__':
    r=Renderer(); I=[]; k=eval('dict('+os.environ.get('K','')+')')
    for c in sys.argv[2:]: I.append(Image.fromarray(shot(r,sys.argv[1],c,**k)))
    n=len(I); W=2 if n>1 else 1; M=Image.new('RGB',(960*W if n>1 else 1920,(540 if n>1 else 1080)*((n+1)//W if n>1 else 1)))
    for i,x in enumerate(I): M.paste(x.resize((960,540)) if n>1 else x,((i%W)*960,(i//W)*540))
    M.save(f'/root/at/test/pv_{sys.argv[1]}.png')
