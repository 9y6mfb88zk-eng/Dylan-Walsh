import sys,importlib,os
sys.path.insert(0,'/root/at/pl')
import kit
def main(names):
    A={}
    for m in ('sets_a','sets_b','sets_c'):
        try: A.update(importlib.import_module(m).SETS)
        except ModuleNotFoundError as e:
            if m not in str(e): raise
    for n in names or A:
        f=f'/root/at/sets/{n}.npz'
        if os.path.exists(f) and not names: continue
        s=A[n](); q=os.environ.get('Q'); 
        if q: s.spp=int(q); s.size=min(s.size,int(os.environ.get('QS','2048')))
        s.bake()
main(sys.argv[1:])
