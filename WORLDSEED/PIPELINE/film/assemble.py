"""Picture assembly with transitions. Resumable by reel.
   python assemble.py               all reels -> RENDERS/reels/NN.mp4, then RENDERS/picture.mp4
   python assemble.py --draft       use whatever shots exist (missing ones are reported and skipped only in draft)"""
import os, sys, subprocess, numpy as np, cv2, edit; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from engine.noise import fbm
W, H = 1920, 1080; OUT = edit.ROOT+'RENDERS/reels/'; os.makedirs(OUT, exist_ok=True)
class Reader:
    def __init__(s, k): s.k = k; s.p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', edit.SC+k+'.mp4', '-vf', 'scale=in_color_matrix=bt709:in_range=tv', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE); s.i = 0
    def next(s):
        b = s.p.stdout.read(W*H*3); assert len(b) == W*H*3, (s.k, 'ran out of frames at', s.i); s.i += 1; return np.frombuffer(b, 'u1').reshape(H, W, 3)
    def close(s): s.p.stdout.close(); s.p.wait()
_m = None
def sand_mask():
    """wipe-time map: a ragged diagonal front with streaks, plus a finer grain"""
    global _m
    if _m is None: X, Y = np.meshgrid(np.linspace(0, 1.78, 480), np.linspace(0, 1, 270)); n = fbm(X*1.6, Y*5.5, 5, seed=3)*.20+fbm(X*9, Y*26, 3, seed=4)*.05; q = X/1.78*.72+(1-Y)*.16+n; q = (q-q.min())/(q.max()-q.min()); g = np.random.default_rng(1).random((H, W))*.05; _m = (cv2.resize(q.astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC)*.95+g).astype('f4')
    return _m
def blend(kind, a, b, u):
    e = u*u*(3-2*u); A, B = a.astype('f4'), b.astype('f4')
    if kind == 'x': return np.sqrt(A*A*(1-e)+B*B*e).clip(0, 255).astype('u1')     # dissolve in linear-ish light
    if kind == 'dip': k = max(0., 1-u*2.2) if u < .5 else max(0., (u-.5)*2.2-.1); k = min(1., k); k = k*k*(3-2*k); return ((A if u < .5 else B)*k).astype('u1')
    m = sand_mask(); s = .16; f = u*(1+s*2)-s; w = np.clip((f-m)/s+.5, 0, 1); w = w*w*(3-2*w); edge = np.exp(-((m-f)/(.11))**2)*min(1., 4*u*(1-u)*1.6)*.50; c = (A.mean((0, 1))+B.mean((0, 1)))*.5*.55+np.array([196, 142, 92.])*.45; o = A+(B-A)*w[..., None]; return (o+(c*1.12-o)*edge[..., None]).clip(0, 255).astype('u1')
def reels():
    """split the cut list at hard cuts so that reels can be rendered independently"""
    tl, _ = edit.timeline(); R = [[]]
    for c in tl:
        R[-1].append(c)
        if c['ov'] == 0 and c is not tl[-1]: R.append([])
    return R
def run(i, R, draft):
    f = OUT+f'{i:02d}.mp4'; src = [edit.SC+c['k']+'.mp4' for c in R]; miss = [c['k'] for c, s in zip(R, src) if not os.path.exists(s)]
    if miss: print('reel', i, 'waiting for', *miss); return False
    if os.path.exists(f) and os.path.getmtime(f) > max(os.path.getmtime(s) for s in src): return True
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f+'.part.mp4'], stdin=subprocess.PIPE); A = Reader(R[0]['k']); n = 0; held = 0
    for j, c in enumerate(R):
        B = Reader(R[j+1]['k']) if j+1 < len(R) else None
        for q in range(held, c['n']-c['ov']): p.stdin.write(A.next().tobytes()); n += 1
        for q in range(c['ov']): p.stdin.write(blend(c['kind'], A.next(), B.next(), (q+1)/(c['ov']+1)).tobytes()); n += 1
        A.close(); A = B; held = c['ov']
    p.stdin.close(); assert p.wait() == 0; os.rename(f+'.part.mp4', f); print('reel', i, [c['k'] for c in R], n, 'frames', flush=True); return True
if __name__ == '__main__':
    R = reels(); ok = [run(i, r, False) for i, r in enumerate(R)]
    if all(ok):
        open(OUT+'list.txt', 'w').write(''.join(f"file '{i:02d}.mp4'\n" for i in range(len(R)))); subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', OUT+'list.txt', '-c', 'copy', edit.ROOT+'RENDERS/picture.mp4']); print('picture assembled')
