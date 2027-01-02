"""Automated QA of the exported film. python qa.py  ->  prints findings, writes QA/measurements.json and contact sheets to RENDERS/qa"""
import subprocess, json, re, os, sys, numpy as np, cv2, edit, export
F = export.OUT; Q = edit.ROOT+'RENDERS/qa/'; os.makedirs(Q, exist_ok=True); J = lambda *a: subprocess.run(a, capture_output=True, text=True)
def main():
    p = json.loads(J('ffprobe', '-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', F).stdout); v, a = p['streams'][0], p['streams'][1]; tl, T = edit.timeline(); R = dict(video=f"{v['codec_name']} {v['width']}x{v['height']} {v['r_frame_rate']} {v['pix_fmt']}", aspect=v.get('display_aspect_ratio'), frames=int(v['nb_read_packets']), frames_expected=round(T*24), audio=f"{a['codec_name']} {a['sample_rate']} Hz {a['channels']} ch", video_s=float(v['duration']), audio_s=float(a['duration']), size_mb=round(int(p['format']['size'])/1e6, 1), mbps=round(int(p['format']['bit_rate'])/1e6, 1))
    e = J('ffmpeg', '-v', 'error', '-i', F, '-f', 'null', '-').stderr; R['decode_errors'] = e.strip()[:400]
    # own frame scan: black, frozen, flashes
    c = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', F, '-vf', 'scale=320:180', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], stdout=subprocess.PIPE); m, d = [], []; last = None
    while True:
        b = c.stdout.read(320*180)
        if len(b) < 320*180: break
        x = np.frombuffer(b, 'u1').astype('f4'); m.append(x.mean()); d.append(0 if last is None else abs(x-last).mean()); last = x
    m, d = np.array(m), np.array(d)
    def runs(k, n): 
        out = []; s = None
        for i, q in enumerate([*k, False]):
            if q and s is None: s = i
            if not q and s is not None: out += [(round(s/24, 2), round((i-s)/24, 2))] if i-s >= n else []; s = None
        return out
    R['black_runs_over_0.25s'] = runs(m < 2.2, 6); R['frozen_runs_over_0.4s'] = runs(d < .004, 10); cuts = {round(q['t0']*24) for q in tl}; near = lambda i: any(abs(i-k) <= 1 for k in cuts)
    dd = np.abs(np.diff(m)); R['sudden_brightness_jumps'] = [(round((i+1)/24, 2), round(float(dd[i]), 1)) for i in np.nonzero(dd > 9)[0] if not near(i+1)]
    med = np.array([np.median(d[max(0, i-6):i+7]) for i in range(len(d))]); R['single_frame_glitches'] = [(round(i/24, 2), round(float(d[i]), 1)) for i in np.nonzero((d > 2.2*med+.6))[0] if not near(i)]
    json.dump(R, open(edit.ROOT+'QA/measurements.json', 'w'), indent=1); print(json.dumps(R, indent=1))
def sheets(step=1.5, per=48):
    """contact sheets covering the whole film, one frame every `step` seconds"""
    subprocess.check_call(f'rm -f {Q}sheet_*.jpg', shell=True); subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', F, '-vf', f"fps=1/{step},scale=320:180,drawtext=text='%{{pts\\:hms}}':x=6:y=6:fontsize=14:fontcolor=yellow:box=1:boxcolor=black@0.5,tile=6x{per//6}", '-q:v', '3', Q+'sheet_%02d.jpg'])
if __name__ == '__main__': main(); sheets()
