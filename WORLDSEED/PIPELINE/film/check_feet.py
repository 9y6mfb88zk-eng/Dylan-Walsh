"""QA: how far does each planted foot drift (cm, skinned ankle) while it should be standing still?"""
import sys; sys.path.insert(0, '.'); import numpy as np
from preview import ALL; from engine import kit, hexapod as HX
act = []; o = kit.Shot.actor
def actor(s, a, *k, **q): act.append(a); return o(s, a, *k, **q)
kit.Shot.actor = actor
for k in sys.argv[1:]:
    act.clear(); s = ALL[k]()
    for n, a in enumerate(act):
        g = getattr(a, 'gait', None)
        if g is None: continue
        N = a.c.names; A = a.c.B if isinstance(a, HX.Hexapod) else a.c.A; D = {}; ts = np.arange(0, min(s.T, 6), 1/24); nl = len(g.ph)
        for t in ts:
            M = np.asarray(a.bones(t)).reshape(-1, 3, 4)
            for i in range(nl):
                if f'f{i}' not in N: continue
                F, sw = g.foot(i, t)
                if sw < 0: j = N[f'f{i}']; p = M[j][:, :3] @ A[j]+M[j][:, 3]; D.setdefault((i, tuple(np.round(F, 3))), []).append(p)
        sp = [np.linalg.norm(np.ptp(np.array(v)[:, :2], axis=0))*100 for v in D.values() if len(v) > 3]
        print(k, n, type(a).__name__, 'stances', len(sp), 'contact-point drift: median %.1f cm, 95%% %.1f cm, max %.1f cm' % (np.median(sp), np.percentile(sp, 95), max(sp)) if sp else '', 'scale', round(getattr(a, 'k', 1), 2), flush=True)
