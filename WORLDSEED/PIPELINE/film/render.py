"""Full-resolution render queue. Resumable: finished shots are skipped, an interrupted shot is simply started again.
   python render.py [--scale .5] [s01 s02 ...]   ->  RENDERS/scenes/sNN.mp4 (near-lossless 1080p24 intermediates) + sNN.json"""
import sys, os, time, json, subprocess, gc; from preview import ALL; from engine.renderer import Renderer
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../RENDERS/'); FPS = 24; SPAN = dict(s44a=(0, 8.6), s44b=(5.4, 14.))
def render(k, r, out, W, H):
    f = f'{out}/{k}.mp4'
    if os.path.exists(f): return
    lock = f'{out}/{k}.lock'
    try: os.close(os.open(lock, os.O_CREAT | os.O_EXCL))
    except FileExistsError: return
    try:
        t0 = time.time(); s = ALL[k](); a, b = SPAN.get(k, (0, s.T)); n = round((b-a)*FPS); tmp = f'{out}/{k}.part.mp4'
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-threads', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', tmp], stdin=subprocess.PIPE); r.reset()
        for i in range(-8, n):
            im = r.frame(s.sc, a+i/FPS)
            if i >= 0: p.stdin.write(im.tobytes())
        p.stdin.close(); assert p.wait() == 0; json.dump(dict(shot=k, T=s.T, start=a, frames=n, narration=s.N, cues=s.cues, feet=[(float(t), [float(v) for v in q], float(z)) for t, q, z in s.feet], drips=getattr(s, 'drips', []), eye=[[float(v) for v in s.cam(t)[0]] for t in [j*.5 for j in range(int(s.T*2)+1)]]), open(f'{out}/{k}.json', 'w')); os.rename(tmp, f); print(f'{k} {n} frames in {time.time()-t0:.0f}s', flush=True)
    finally: os.path.exists(lock) and os.remove(lock)
if __name__ == '__main__':
    sc = float(sys.argv[sys.argv.index('--scale')+1]) if '--scale' in sys.argv else 1.; W, H = int(1920*sc), int(1080*sc); out = ROOT+('scenes' if sc == 1 else 'preview'); os.makedirs(out, exist_ok=True); r = Renderer(W, H)
    for k in [x for x in sys.argv[1:] if x in ALL] or list(ALL):
        try: render(k, r, out, W, H)
        except Exception as e: import traceback; print('FAILED', k, repr(e), flush=True); traceback.print_exc()
        gc.collect()
