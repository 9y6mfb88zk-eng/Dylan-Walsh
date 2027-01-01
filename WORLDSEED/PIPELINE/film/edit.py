"""The edit. TIMELINE is the single source of truth for picture and sound.
   python edit.py            print the timeline and check narration spacing
   python edit.py cut a b    assemble frames of reel (shots a..b) -> RENDERS/reels   (see assemble.py)"""
import os, sys, json, numpy as np, soundfile as sf
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../'); SC = ROOT+'RENDERS/scenes/'; FPS = 24
ORDER = ['s%02d' % i for i in range(1, 44)]+['s44a', 's44b']+['s%02d' % i for i in range(45, 50)]
# transition INTO the next shot: kind, seconds of overlap.  cut | x = dissolve | sand = wind-blown sand wipe | dip = through black
TR = dict(s01=('cut', 0), s02=('sand', 1.5), s03=('x', 1.2), s04=('x', 1.0), s05=('cut', 0), s06=('x', .8), s07=('cut', 0), s08=('sand', 1.3), s09=('x', 1.4), s10=('x', .8), s11=('x', 1.2), s12=('dip', 1.2),
    s13=('x', 1.2), s14=('x', .8), s15=('x', 1.0), s16=('x', 1.0), s17=('cut', 0), s18=('sand', 1.4), s19=('dip', 1.2), s20=('x', 1.0), s21=('cut', 0), s22=('x', 1.0), s23=('x', .9), s24=('cut', 0), s25=('sand', 1.3),
    s26=('x', 1.0), s27=('sand', 1.4), s28=('cut', 0), s29=('x', 1.0), s30=('sand', 1.3), s31=('dip', 1.2), s32=('cut', 0), s33=('cut', 0), s34=('x', .8), s35=('cut', 0), s36=('cut', 0), s37=('cut', 0), s38=('dip', 1.2),
    s39=('x', 1.0), s40=('dip', 1.0), s41=('sand', 1.0), s42=('sand', 1.4), s43=('dip', 1.4), s44a=('sand', 2.6), s44b=('cut', 0), s45=('cut', 0), s46=('sand', 1.2), s47=('x', 1.6), s48=('x', 1.4))
_T = dict(zip(ORDER, [11.5, 8, 12.5, 9, 13.5, 11, 9, 12, 7.5, 11, 11, 11.5, 8.5, 15.5, 13, 15, 6.5, 18, 11, 10, 10, 9, 11.5, 12.5, 11.5, 11, 10, 14, 8.5, 14.5, 17.5, 9.5, 18.5, 8, 9, 7, 12.5, 9.5, 10.5, 12.5, 16.5, 12.5, 10.5, 8.0, 8.6, 8, 7.5, 16.5, 17.5, 11]))
START = dict(s44b=5.4)       # shot time of the first used frame
_N = {'s01': [('01', 2.9)], 's02': [('02', 1.2)], 's03': [('03', .9), ('04', 5.6)], 's32': [('35', 1.6)]}
def timeline():
    """-> [dict(k, t0 (film s), n (frames), ov (overlap frames with next), kind, start)]"""
    out = []; f = 0
    for k in ORDER:
        n = round(_T[k]*FPS); kind, ov = TR.get(k, ('end', 0)); ov = round(ov*FPS); out.append(dict(k=k, f0=f, t0=f/FPS, n=n, ov=ov, kind=kind, start=START.get(k, 0.))); f += n-ov
    return out, f/FPS
def narration():
    """narration start times in film seconds, taken from the shot definitions"""
    import re; src = ''.join(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'shots_{q}.py')).read() for q in 'abc'); N = {}
    import script; runs = [eval('['+m+']') for m in re.findall(r"s\.N = \[(.*?)\]", src)]; runs = [r for r in runs if r]; keys = [k for k in ORDER if k != 's44b']; assert len(runs) == len(keys), (len(runs), len(keys))
    runs.sort(key=lambda r: r[0][0]); tl, _ = timeline(); t0 = {c['k']: c['t0'] for c in tl}; out = []
    for k, r in zip(keys, runs):
        for i, t in r: out.append((i, t0[k]+t, sf.info(ROOT+f'AUDIO/narration/{i}.wav').duration, k))
    return out
def starts(): return {c['k']: c['t0'] for c in timeline()[0]}
if __name__ == '__main__':
    tl, T = timeline(); nar = narration(); print('film length %d:%05.2f' % (T//60, T % 60)); e = 0
    for i, t, d, k in nar: print(i, k, '%.2f-%.2f' % (t, t+d), 'gap %.2f%s' % (t-e, '  <<<' if t-e < .45 else '')); e = t+d
