"""Final mix: narration + score + sound design, with side-chain ducking, -14 LUFS integrated, true peak below -1 dB. -> AUDIO/mix/final_mix.wav (48 kHz, 24 bit)"""
import sys, os, json, subprocess, math, numpy as np, soundfile as sf; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE+'/../film']
import synth as S, edit; from scipy.signal import resample_poly; from scipy.ndimage import maximum_filter1d, uniform_filter1d
SR = 48000; A = HERE+'/../../AUDIO/'; T = edit.timeline()[1]; n = int(round(T*SR)); db = lambda x: 10**(x/20)
def smooth_env(x, att, rel):
    """look-ahead envelope: rises before the speech and falls slowly after it"""
    x = maximum_filter1d(x, int(att*SR)*2+1); return uniform_filter1d(uniform_filter1d(x, int(rel*SR)), int(rel*.6*SR))
def narr():
    y = np.zeros(n)
    for i, t, d, k in edit.narration():
        x, sr = sf.read(f'{A}narration/{i}.wav'); x = x if x.ndim == 1 else x.mean(1); x = resample_poly(x, SR//sr, 1); act = x[abs(x) > .02]; x = x*(.11/np.sqrt((act**2).mean())); f = int(.012*SR); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); q = int(t*SR); m = min(len(x), n-q); y[q:q+m] += x[:m]
    y = S.sosfilt(S.butter(2, 75, 'high', fs=SR, output='sos'), y); y = y+.22*S.bp(y, 110, 240) if hasattr(S, 'bp') else y+.22*S.sosfilt(S.butter(1, [110, 240], 'band', fs=SR, output='sos'), y); y = y+.16*S.sosfilt(S.butter(1, [2600, 5200], 'band', fs=SR, output='sos'), y); y = y-.22*S.sosfilt(S.butter(2, [6200, 9500], 'band', fs=SR, output='sos'), y)
    e = np.sqrt(np.maximum(uniform_filter1d(y*y, int(.03*SR)), 0))+1e-6; g = np.minimum(1, (e/.10)**-.38); g = uniform_filter1d(g, int(.02*SR)); y = y*g*1.35
    st = np.stack([y, y]); room = S.reverb(st, 1.1, 1., .012, 5200, 12)-st*.5; return st, room*.055
def load(p):
    x = sf.read(p, dtype='float32')[0].T; return x[:, :n] if x.shape[1] >= n else np.pad(x, ((0, 0), (0, n-x.shape[1])))
def lufs(p):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'loudnorm=I=-14:TP=-1:LRA=14:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr; return json.loads(r[r.rindex('{'):r.rindex('}')+1])
def limit(x, c=.84):
    pk = maximum_filter1d(np.abs(x).max(0), int(.004*SR)*2+1); g = np.minimum(1, c/np.maximum(pk, 1e-6)); g = uniform_filter1d(g, int(.004*SR)*2+1); g = np.minimum(g, 1); return x*g
if __name__ == '__main__':
    v, room = narr(); sp = (uniform_filter1d(np.abs(v[0]), int(.05*SR)) > .006).astype('f4'); d = smooth_env(sp, .18, .55); mu = load(A+'music/score.wav'); fx = load(A+'sfx/sound_design.wav')
    M = mu*db(-3.5)*(1-d*(1-db(-8.5))); pres = S.sosfilt(S.butter(1, [900, 4200], 'band', fs=SR, output='sos'), M); M = M-pres*d*.35; X = fx*db(4.5)*(1-d*(1-db(-5)))      # music also gives way in the speech band
    def rms(x, w): return 20*math.log10(np.sqrt((x[:, w]**2).mean())+1e-9)
    on, off = sp > .5, d < .05; print('while speaking: voice %.1f dB, music %.1f, effects %.1f | pauses: music %.1f, effects %.1f' % (rms(v, on), rms(M, on), rms(X, on), rms(M, off), rms(X, off)))
    mix = v+room+M+X; assert np.isfinite(mix).all(), "invalid samples in mix"; tmp = A+'mix/_pre.wav'; sf.write(tmp, mix.T.astype('f4'), SR, subtype='FLOAT'); L = lufs(tmp); g = -14-float(L['input_i'])
    for it in range(3):
        y = limit(mix*db(g)); sf.write(tmp, y.T.astype('f4'), SR, subtype='FLOAT'); L = lufs(tmp); e = -14-float(L['input_i'])
        if abs(e) < .1: break
        g += e
    sf.write(A+'mix/final_mix.wav', y.T, SR, subtype='PCM_24'); os.remove(tmp); print('integrated %s LUFS, true peak %s dBTP, range %s LU, length %.2fs' % (L['input_i'], L['input_tp'], L['input_lra'], y.shape[1]/SR))
    sf.write(A+'mix/stem_narration.wav', (v+room).T.astype('f4'), SR, subtype='PCM_24'); 
