"""python preview.py s01 s02 ... [--t n] -> contact sheets at half res"""
import sys, time, importlib; import numpy as np, cv2
import shots_a; ALL = dict(shots_a.SHOTS)
for n in ('shots_b', 'shots_c'):
    try: ALL.update(importlib.import_module(n).SHOTS)
    except ModuleNotFoundError as e: 
        if n not in str(e): raise
from engine.renderer import Renderer
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('-')]; n = next((int(x[2:]) for x in sys.argv if x.startswith('-n')), 3); r = Renderer(960, 540); rows = []
    for k in a:
        t0 = time.time(); s = ALL[k](); tb = time.time()-t0; fs = []
        for t in np.linspace(.12, .93, n)*s.T:
            r.reset()
            for i in range(4): f = r.frame(s.sc, t-(3-i)/24.)
            f = cv2.resize(f, (640, 360), interpolation=cv2.INTER_AREA).copy(); cv2.putText(f, f'{k} {t:.1f}', (8, 20), 0, .5, (255, 255, 0), 1); fs.append(f)
        rows.append(np.hstack(fs)); print(k, 'build %.1f' % tb, {q: round(v, 2) for q, v in r.time.items()}, 'draws', len(s.sc.draws), flush=True); cv2.imwrite('/tmp/claude-0/s/501995398532/scratchpad/prev_%s.png' % a[0], np.vstack(rows)[..., ::-1]); del s
