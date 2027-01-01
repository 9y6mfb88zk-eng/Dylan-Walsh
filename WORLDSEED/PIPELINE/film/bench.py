"""python bench.py s44b [t]: full-res timing and a check that culling changes nothing"""
import sys, time, numpy as np; from preview import ALL; from engine.renderer import Renderer
k = sys.argv[1]; s = ALL[k](); r = Renderer(); T = float(sys.argv[2]) if len(sys.argv) > 2 else s.T/2
def go(n=5):
    r.reset(); a = time.time()
    for i in range(n): f = r.frame(s.sc, T+i/24)
    return f.astype(int), (time.time()-a)/n, {q: round(v, 2) for q, v in r.time.items()}
go(1); a, ta, qa = go(); c = Renderer.cull; r.view = None
class NV(dict):
    def get(s, k): return None
Renderer.__setattr__ = lambda s, k, v: object.__setattr__(s, k, NV() if k == 'view' else v); Renderer.cull = lambda s, d, t, tag: len(d.inst) if d.inst is not None and d.bones is None else 1
for d in s.sc.draws:
    if hasattr(d, 'ibuf'): d.ibuf.write(d.inst.astype('f4').tobytes())
b, tb, qb = go(); print(k, 'culled %.2fs %s | full %.2fs %s | mean diff %.3f max %d' % (ta, qa, tb, qb, abs(a-b).mean(), abs(a-b).max()))
