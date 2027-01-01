"""Small software orchestra: every sound in the film's score is generated here from scratch (no samples, no third-party audio)."""
import numpy as np, math
from numba import njit, prange
from scipy.signal import fftconvolve, butter, sosfilt, sosfiltfilt
SR = 48000
def hz(n): return 440*2**((n-69)/12)
NOTE = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def nt(s):
    """'Bb3' -> midi"""
    a = NOTE[s[0]]; i = 1
    while s[i] in '#b': a += 1 if s[i] == '#' else -1; i += 1
    return 12*(int(s[i:])+1)+a
@njit(fastmath=True, cache=True)
def _add(n, f, H, det, vd, vr, pan, br0, br1, atk, seed):
    """additive ensemble voice. H harmonic weights; det detunes (ratio) per player; brightness opens from br0 to br1 over atk."""
    L = np.zeros(n); R = np.zeros(n); np.random.seed(seed)
    for p in range(len(det)):
        ph = np.random.random()*6.283; vph = np.random.random()*6.283; dr = np.random.random()*6.283; gl = math.cos((pan[p]+1)*.785); gr = math.sin((pan[p]+1)*.785); hp = np.random.random(len(H))*6.283
        for i in range(n):
            t = i/48000.; fq = f*det[p]*(1+vd*min(1., t/1.2)*math.sin(6.283*vr*t+vph)+.0012*math.sin(.7*t+dr)); ph += 6.283185*fq/48000.
            if i % 16 == 0: b = br0+(br1-br0)*min(1., t/atk)*(1+.12*math.sin(.9*t+dr))
            v = 0.
            for h in range(len(H)):
                if f*(h+1) > 15000: break
                v += H[h]*math.exp(-h*b)*math.sin(ph*(h+1)+hp[h])
            L[i] += v*gl; R[i] += v*gr
    return L, R
def env(n, a, r, curve=1.5):
    e = np.ones(n); a = max(1, min(int(a*SR), n)); r = max(1, min(int(r*SR), n)); e[:a] *= np.sin(np.linspace(0, math.pi/2, a))**curve; e[-r:] *= np.cos(np.linspace(0, math.pi/2, r))**curve; return e
H_STR = np.array([1/(h+1)**.9 for h in range(26)]); H_CHO = np.array([1, .7, .45, .30, .16, .10, .06, .04, .02]); H_HRN = np.array([1, .85, .62, .45, .32, .22, .15, .1, .07, .05, .03, .02]); H_FLT = np.array([1, .32, .10, .05, .02])
def pad(f, d, kind='str', a=2.2, r=2.6, seed=1, width=.8):
    n = int((d+r)*SR); r_ = np.random.default_rng(seed)
    k = dict(str=(H_STR, 5, .0045, .0022, 5.1, .55, .24), dark=(H_STR, 5, .004, .0015, 4.3, .9, .55), cho=(H_CHO, 6, .007, .0045, 5.3, .25, .12), horn=(H_HRN, 3, .0025, .0012, 4.6, .55, .08), cello=(H_STR, 2, .0015, .0050, 5.5, .42, .20), flute=(H_FLT, 2, .002, .0035, 5.0, .2, .05), glass=(np.array([1, 0, .22, 0, .09, 0, .05]), 4, .003, .0005, 3.1, .1, .05))[kind]
    H, m, ds, vd, vr, b0, b1 = k; det = 1+r_.normal(size=m)*ds*.6; L, R = _add(n, f, H, det, vd, vr, np.linspace(-width, width, m) if m > 1 else np.zeros(1), b0, b1, max(a*1.3, .05), seed); e = env(n, a, r)
    if kind == 'cho':     # open-vowel formants
        x = np.stack([L, R]); y = x*.25
        for fc, q, g in ((620, 7, 1.), (1080, 9, .7), (2500, 10, .28)): y = y+g*sosfilt(butter(1, [fc*(1-.5/q), fc*(1+.5/q)], 'band', fs=SR, output='sos'), x)*2.2
        L, R = y
    return np.stack([L, R])*e/math.sqrt(m)*.16
def piano(f, d=4., v=.6, seed=0):
    """felt piano: inharmonic partials, two strings, soft hammer"""
    n = int(d*SR); t = np.arange(n)/SR; r = np.random.default_rng(seed+int(f)); y = np.zeros((2, n)); dec = 2.6*(220/f)**.45
    for h in range(1, 13):
        fh = f*h*math.sqrt(1+.00035*h*h)
        if fh > 9000: break
        a = h**-1.25*math.exp(-h*(.34-.20*v))*(.6+.4*abs(math.sin(h*1.9)))
        for s in (0, 1): y[s] += a*np.sin(6.28318*fh*(1+(s-.5)*.0009)*t+r.random()*6.28)*(.75*np.exp(-t*(.9+.38*h)/dec)+.25*np.exp(-t*(.25+.08*h)/dec))
    k = sosfilt(butter(2, [90, 900], 'band', fs=SR, output='sos'), r.normal(size=int(.06*SR)))*np.exp(-np.arange(int(.06*SR))/SR*70); y[:, :len(k)] += k*.10*v; y *= np.minimum(1, t/.004)*np.minimum(1, (d-t)/.4); return y*v*.30
def bell(f, d=6., v=.5, seed=0):
    n = int(d*SR); t = np.arange(n)/SR; r = np.random.default_rng(seed+int(f*3)); y = np.zeros((2, n))
    for q, a, k in ((1, 1, .8), (2.0, .55, 1.1), (2.76, .30, 1.8), (4.07, .18, 2.6), (5.4, .12, 3.6), (8.9, .05, 6)):
        if f*q > 14000: continue
        for s in (0, 1): y[s] += a*np.sin(6.28318*f*q*(1+(s-.5)*.0012)*t+r.random()*6.28)*np.exp(-t*k*.9)
    return y*np.minimum(1, t/.003)*np.minimum(1, (d-t)/.5)*v*.16
@njit(cache=True)
def _ks(n, p, exc, damp, blend):
    b = np.zeros(p); b[:] = exc[:p]; o = np.empty(n); j = 0; last = 0.
    for i in range(n): x = b[j]; o[i] = x; last = blend*x+(1-blend)*last; b[j] = last*damp; j = (j+1) % p
    return o
def pluck(f, d=3., v=.6, bright=.5, seed=0):
    p = max(8, int(round(SR/f))); r = np.random.default_rng(seed+int(f*7)); e = r.uniform(-1, 1, p); e = np.convolve(np.tile(e, 3), np.ones(max(1, int((1-bright)*18)))/max(1, int((1-bright)*18)), 'same')[p:2*p]; e /= abs(e).max()+1e-9
    y = _ks(int(d*SR), p, e, .9965 if f < 200 else .994, .62); t = np.arange(len(y))/SR; y = y*np.minimum(1, (d-t)/.3); body = sosfilt(butter(1, [110, 1500], 'band', fs=SR, output='sos'), y); y = y*.5+body; q = (seed*37 % 100)/100*1.2-.6; return np.stack([y*math.cos((q+1)*.785), y*math.sin((q+1)*.785)])*v*.34
def marimba(f, v=.6, seed=0, d=1.6):
    n = int(d*SR); t = np.arange(n)/SR; y = np.sin(6.28318*f*t)*np.exp(-t*4.2*(f/220)**.4)+.32*np.sin(6.28318*f*3.93*t)*np.exp(-t*16)+.10*np.sin(6.28318*f*9.2*t)*np.exp(-t*42); q = math.sin(seed*2.4)*.55; return np.stack([y*math.cos((q+1)*.785), y*math.sin((q+1)*.785)])*np.minimum(1, t/.002)*v*.30
def drum(f=58, d=1.6, v=.8, seed=0, tone=1.):
    n = int(d*SR); t = np.arange(n)/SR; r = np.random.default_rng(seed); ph = 6.28318*np.cumsum(f*(1+1.3*np.exp(-t*26)))/SR; y = np.sin(ph)*np.exp(-t*4.6*tone)+.4*np.sin(ph*1.59)*np.exp(-t*8); nz = sosfilt(butter(2, [180, 1400], 'band', fs=SR, output='sos'), r.normal(size=n))*np.exp(-t*34); q = r.uniform(-.25, .25); return np.stack([y*(1-q), y*(1+q)])*v*.52+nz*v*.34
def shaker(v=.3, seed=0, d=.16, lo=3800, hi=9500):
    n = int(d*SR); r = np.random.default_rng(seed); t = np.arange(n)/SR; y = sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), r.normal(size=n))*np.minimum(1, t/.03)*np.exp(-np.maximum(t-.03, 0)*34); q = math.sin(seed*1.7)*.5; return np.stack([y*(1-q), y*(1+q)])*v*.22
def drone(f, d, v=.5, seed=0, a=4, r=5):
    n = int((d+r)*SR); t = np.arange(n)/SR; y = np.zeros((2, n)); g = np.random.default_rng(seed)
    for h, w in ((1, 1), (2, .5), (3, .30), (4, .12), (5, .10), (7, .05)):
        for s in (0, 1): y[s] += w*np.sin(6.28318*f*h*(1+g.normal()*.0016)*t+g.random()*6.28)*(.65+.35*np.sin(6.28318*(.05+.07*g.random())*t+g.random()*6.28))
    return y*env(n, a, r)*v*.22
def reverb(x, t60=4.2, mix=.3, pre=.025, lp=5200, seed=5):
    n = int(t60*1.1*SR); t = np.arange(n)/SR; r = np.random.default_rng(seed); ir = r.normal(size=(2, n))*np.exp(-6.91*t/t60); lo = sosfilt(butter(1, 1700, 'low', fs=SR, output='sos'), ir); w = np.exp(-t*1.6); ir = ir*w+lo*(1-w); ir = sosfilt(butter(2, [140, lp], 'band', fs=SR, output='sos'), ir); ir *= np.minimum(1, t/.02); ir = np.concatenate([np.zeros((2, int(pre*SR))), ir], 1); ir /= np.sqrt((ir**2).sum(1, keepdims=True)); w = np.stack([fftconvolve(x[c], ir[c]) for c in (0, 1)])[:, :x.shape[1]]; return x*(1-mix*.5)+w*mix
class Track:
    def __init__(s, T): s.x = np.zeros((2, int(T*SR)), 'f4')
    def put(s, t, y, g=1.):
        i = int(t*SR)
        if i < 0: y = y[:, -i:]; i = 0
        m = min(y.shape[1], s.x.shape[1]-i)
        if m > 0: s.x[:, i:i+m] += (y[:, :m]*g).astype('f4')
