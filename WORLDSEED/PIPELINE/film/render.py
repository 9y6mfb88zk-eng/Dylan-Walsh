"""Full-resolution render queue. Resumable: finished shots are skipped, an interrupted shot is simply started again.
   python render.py [--scale .5] [s01 s02 ...]   ->  RENDERS/scenes/sNN.mp4 (near-lossless 1080p24 intermediates) + sNN.json"""
import sys, os, time, json, subprocess, gc; from preview import ALL; from engine.renderer import Renderer
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../RENDERS/'); FPS = 24; SPAN = dict(s44a=(0, 8.6), s44b=(5.4, 14.))
CH, WARM = 128, 16      # frames per chunk, warm-up frames that are rendered but not stored (temporal anti-aliasing settles)
def claim(lock):
    """lock file holding our pid; locks of dead workers are taken over"""
    try: f = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY); os.write(f, str(os.getpid()).encode()); os.close(f); return True
    except FileExistsError:
        try: pid = int(open(lock).read() or 0); os.kill(pid, 0) if pid else None; alive = bool(pid) and 'render.py' in open(f'/proc/{pid}/cmdline').read()
        except (ProcessLookupError, FileNotFoundError, ValueError): alive = False
        if alive: return False
        try: os.remove(lock)
        except FileNotFoundError: pass
        return claim(lock)
def encode(path, W, H): return subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-threads', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path], stdin=subprocess.PIPE)
def render(k, r, out, W, H):
    f = f'{out}/{k}.mp4'; lock = f'{out}/{k}.lock'
    if os.path.exists(f) or not claim(lock): return
    try:
        t0 = time.time(); s = ALL[k](); a, b = SPAN.get(k, (0, s.T)); n = round((b-a)*FPS); pd = f'{out}/parts'; os.makedirs(pd, exist_ok=True); P = []
        for c0 in range(0, n, CH):
            c1 = min(n, c0+CH); c1 = n if n-c1 < 24 else c1; q = f'{pd}/{k}_{c0:04d}.mp4'; P.append(q)
            if not os.path.exists(q):
                r.reset(); r.fi = (c0-WARM) % 64; r.SMs = []; p = encode(q+'.tmp.mp4', W, H)
                for i in range(c0-WARM, c1):
                    im = r.frame(s.sc, a+i/FPS)
                    if i >= c0: p.stdin.write(im.tobytes())
                p.stdin.close(); assert p.wait() == 0; os.rename(q+'.tmp.mp4', q); print(f'  {k} {c1}/{n} {time.time()-t0:.0f}s', flush=True)
            if c1 == n: break
        open(f'{pd}/{k}.txt', 'w').write(''.join(f"file '{os.path.abspath(q)}'\n" for q in P)); subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{pd}/{k}.txt', '-c', 'copy', f'{out}/{k}.part.mp4'])
        got = int(subprocess.check_output(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f'{out}/{k}.part.mp4']).decode().strip().strip(',')); assert got == n, (got, n)
        json.dump(dict(shot=k, T=s.T, start=a, frames=n, narration=s.N, cues=s.cues, feet=[(float(t), [float(v) for v in q], float(z)) for t, q, z in s.feet], drips=[float(v) for v in getattr(s, 'drips', [])], eye=[[float(v) for v in s.cam(t)[0]] for t in [j*.5 for j in range(int(s.T*2)+1)]]), open(f'{out}/{k}.json', 'w')); os.rename(f'{out}/{k}.part.mp4', f); [os.remove(q) for q in P]; print(f'{k} {n} frames in {time.time()-t0:.0f}s', flush=True)
    finally: os.path.exists(lock) and os.remove(lock)
if __name__ == '__main__':
    sc = float(sys.argv[sys.argv.index('--scale')+1]) if '--scale' in sys.argv else 1.; W, H = int(1920*sc), int(1080*sc); out = ROOT+('scenes' if sc == 1 else 'preview'); os.makedirs(out, exist_ok=True); r = Renderer(W, H)
    for k in [x for x in sys.argv[1:] if x in ALL]+([] if '--only' in sys.argv else list(ALL)):   # named shots first, then whatever is missing
        try: render(k, r, out, W, H)
        except Exception as e: import traceback; print('FAILED', k, repr(e), flush=True); traceback.print_exc()
        gc.collect()
