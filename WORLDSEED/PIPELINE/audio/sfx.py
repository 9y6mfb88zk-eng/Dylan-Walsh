"""Sound design. Ambience per shot, creature voices, and footsteps driven by the real foot-contact events of the animation."""
import sys, os, math, json, numpy as np, soundfile as sf; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE+'/../film']
import synth as S; from synth import SR, butter, sosfilt, Track; import edit
t0 = edit.starts(); TL, T = edit.timeline(); CL = {c['k']: c for c in TL}; T += 1.5; amb, fx = Track(T), Track(T)
bp = lambda x, lo, hi, o=2: sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
lp = lambda x, f, o=2: sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def slow(n, f, seed, lo=0., hi=1.):
    r = np.random.default_rng(seed); m = max(4, int(n/SR*f)+4); return np.interp(np.linspace(0, m-2, n), np.arange(m), r.uniform(lo, hi, m))*.5+np.interp(np.linspace(0, (m-2)*.43, n), np.arange(m), r.uniform(lo, hi, m))*.5
def nz(n, seed): return np.random.default_rng(seed).normal(size=(2, n))
def wind(n, lev, seed, bright=.4):
    x = nz(n, seed); g = slow(n, .5, seed+1, .25, 1.); w = lp(x, 260)*2.4*g; h = bp(x, 380, 900)*slow(n, .7, seed+2, 0, 1)**2*1.1; s = bp(x, 2600, 7500)*slow(n, .9, seed+3, 0, 1)**3*bright*.55; return (w+h+s)*lev*.115
def cave(n, lev, seed): x = nz(n, seed); return (lp(x, 110)*3.2+bp(x, 180, 320)*.35*slow(n, .2, seed+2))*lev*.10
def under(n, lev, seed):
    x = nz(n, seed); y = lp(x, 180)*3.*slow(n, .5, seed, .5, 1)*lev*.10; r = np.random.default_rng(seed)
    for i in range(int(n/SR*1.6)): q = int(r.uniform(0, max(1, n-SR))); b = bubble(r.uniform(260, 900), r.uniform(.04, .12)); m = min(b.shape[1], n-q); y[:, q:q+m] += b[:, :m]*lev*.05*r.uniform(.2, 1)
    return y
def bubble(f, d): n = int(d*SR); t = np.arange(n)/SR; y = np.sin(6.283*(f*t+f*1.6*t*t/d*.5))*np.sin(np.pi*t/d)**.7*np.exp(-t/d*2); return np.stack([y, y])
def rumble(n, lev, seed): x = nz(n, seed); return (lp(x, 70)*5*slow(n, .8, seed, .4, 1)+lp(x, 28)*6)*lev*.12
def lap(n, lev, seed): x = nz(n, seed); return bp(x, 400, 2200)*slow(n, 2.2, seed, 0, 1)**4*lev*.11
def leaves(n, lev, seed): x = nz(n, seed); return bp(x, 2200, 6800)*slow(n, 1.6, seed, .05, 1)**2.2*lev*.055
def chirps(n, lev, seed, lo=1900, hi=4600, rate=2.6):
    y = np.zeros((2, n)); r = np.random.default_rng(seed); voices = [(r.uniform(lo, hi), r.uniform(14, 30), r.uniform(-.8, .8), r.integers(3, 9), r.uniform(.25, 1)) for _ in range(9)]
    for i in range(int(n/SR*rate)):
        f, w, p, k, g = voices[r.integers(9)]; d = k/w; m = int(d*SR); q = int(r.uniform(0, max(1, n-m-1))); t = np.arange(m)/SR; c = np.sin(6.283*f*t*(1+.02*np.sin(6.283*w*t)))*np.maximum(0, np.sin(6.283*w*t))**2*np.sin(np.pi*t/d); m = min(m, n-q); y[0, q:q+m] += c[:m]*g*(1-p)*.5; y[1, q:q+m] += c[:m]*g*(1+p)*.5
    return y*lev*.035
def hum(n, lev, seed): t = np.arange(n)/SR; return np.stack([np.sin(6.283*41*t+.5*np.sin(.4*t)), np.sin(6.283*41.3*t)])*lev*.05+lp(nz(n, seed), 90)*lev*.09
K = dict(wind=wind, cave=cave, under=under, rumble=rumble, lap=lap, leaves=leaves, chirps=chirps, hum=hum)
A = dict(s01=dict(wind=.7, leaves=.5, chirps=.35), s02=dict(wind=1.1), s03=dict(hum=1), s04=dict(hum=.8), s05=dict(wind=.9, rumble=.5), s06=dict(rumble=1.5, wind=.5), s07=dict(wind=1.3), s08=dict(wind=.9), s09=dict(wind=1.1), s10=dict(cave=1, lap=.3), s11=dict(wind=.6, cave=.6), s12=dict(hum=.8, wind=.3), s13=dict(under=1.1, rumble=.4), s14=dict(under=.9), s15=dict(under=.9), s16=dict(under=1., cave=.4), s17=dict(under=.9), s18=dict(wind=.6, lap=.5), s19=dict(wind=.8, lap=.2), s20=dict(cave=.8, under=.5), s21=dict(under=1.), s22=dict(under=.9), s23=dict(cave=1.1, lap=.3), s24=dict(wind=.5, lap=.8, chirps=.12), s25=dict(wind=.7, leaves=.15), s26=dict(wind=.6, leaves=.6, chirps=.3), s27=dict(hum=.45), s28=dict(wind=.7, leaves=.3, chirps=.25), s29=dict(wind=.9), s30=dict(wind=1.2), s31=dict(wind=.65), s32=dict(wind=.8, leaves=.4, chirps=.25), s33=dict(wind=.8, leaves=.3, chirps=.2), s34=dict(wind=.6), s35=dict(wind=.6, leaves=.6), s36=dict(wind=.5, leaves=.7), s37=dict(wind=1.1), s38=dict(wind=.9), s39=dict(chirps=1., lap=.6, leaves=.3, wind=.2), s40=dict(chirps=.5, lap=.3, wind=.15), s41=dict(wind=.8, rumble=1.2), s42=dict(wind=1.5), s43=dict(wind=.8, leaves=.3), s44a=dict(wind=1.), s44b=dict(wind=.5, leaves=.8, chirps=.6, lap=.3), s45=dict(wind=.6, leaves=.4, chirps=.5), s46=dict(wind=.9, leaves=.4, chirps=.3), s47=dict(wind=.5, leaves=.8, chirps=.7), s48=dict(hum=.9), s49=dict(hum=.5))
def ambience():
    for j, c in enumerate(TL):
        pre = TL[j-1]['ov']/24 if j else 0; post = c['ov']/24; x0 = .35 if j and not pre else 0; x1 = .35 if not post else 0; d = c['n']/24+x0+x1; n = int(d*SR); y = sum(K[k](n, v, 100*j+i) for i, (k, v) in enumerate(A[c['k']].items())); e = np.ones(n); a = int(max(pre, 2*x0, .02)*SR); b = int(max(post, 2*x1, .02)*SR); e[:a] = np.sin(np.linspace(0, math.pi/2, a)); e[-b:] = np.cos(np.linspace(0, math.pi/2, b)); amb.put(c['t0']-x0, y*e)
def pan(y, p): return np.stack([y*math.cos((p+1)*.785), y*math.sin((p+1)*.785)])*1.2
def step(size, seed):
    """sand footfall. size in metres of foot: .06 insect-light .. .75 giant"""
    r = np.random.default_rng(seed); d = .12+.8*size; n = int(d*SR); t = np.arange(n)/SR; x = r.normal(size=n); y = bp(x, 700+900*(1-min(1, size)), 3600-1400*min(1, size))*np.minimum(1, t/.012)*np.exp(-t/(.035+.09*size))*.24
    if size > .3: f = 34+22*(1-min(1, size)); y += np.sin(6.283*np.cumsum(f*(1+.9*np.exp(-t*30)))/SR)*np.exp(-t*(7-3*min(1, size)))*.75*size+lp(x, 140)*np.exp(-t*9)*1.2*size
    return y
def steps():
    for c in TL:
        f = edit.SC+c['k']+'.json'
        if not os.path.exists(f): print('  (no footfall data yet:', c['k'], ')'); continue
        m = json.load(open(f)); E = np.array(m['eye']); ev = [e for e in m['feet'] if c['start'] <= e[0] < c['start']+c['n']/24]
        for i, (t, p, z) in enumerate(ev):
            e = E[min(int(t*2), len(E)-1)]; d = max(1.5, np.linalg.norm(np.array(p[:3])-e[:3])); g = min(1.1, (3+14*z)/d)*(.55 if c['k'] in ('s37', 's38', 's36') and z < .5 else 1); q = math.sin(i*2.7)*.35
            if g > .04: fx.put(c['t0']+t-c['start'], pan(step(z, i), q), g*.40*min(1., .35+z))
        for t in [q for q in m.get('drips', []) if q >= 0]: fx.put(c['t0']+float(t), drip(i := int(t*10)), .5)
def drip(seed): r = np.random.default_rng(seed); n = int(.5*SR); t = np.arange(n)/SR; f = r.uniform(700, 1300); return pan((np.sin(6.283*(f*t+1500*t*t))*np.exp(-t*26)+.4*np.sin(6.283*f*2.3*t)*np.exp(-t*50))*.5, r.uniform(-.6, .6))
def voice(f, d, seed=0, form=(300, 750, 1500), rough=.3, noise=.15, vib=4.):
    """creature voice: glottal pulse train with a pitch contour f (list) through a vocal tract"""
    n = int(d*SR); t = np.arange(n)/SR; r = np.random.default_rng(seed); p = np.interp(t/d, np.linspace(0, 1, len(f)), f)*(1+.018*np.sin(6.283*vib*t)+.03*rough*np.interp(t, np.linspace(0, d, int(d*30)+2), r.normal(size=int(d*30)+2))); ph = np.cumsum(p)/SR; x = 2*(ph % 1)-1; x = x-.5*(2*((ph*.5) % 1)-1)*rough+r.normal(size=n)*noise; y = lp(x, 260)*.5
    for i, q in enumerate(form): y = y+bp(x, q*.82, q*1.2, 1)*[1., .7, .4][i % 3]
    return y*np.sin(np.pi*np.clip(t/d, 0, 1))**.6*.28
VB = lambda s, hi=1.: voice([46*hi, 62*hi, 70*hi, 58*hi, 44*hi], 2.9, s, (170, 420, 900), .5, .08, 3.2)
CALF = lambda s: voice([190, 260, 300, 220], .75, s, (500, 1100, 2100), .4, .12, 7)
SK = lambda s: np.concatenate([voice([520, 700, 430], .10, s+i, (900, 1900, 3200), .8, .4, 20)*(.5+.5*math.sin(i*1.3)**2) for i in range(7)])
HISS = lambda s: bp(np.random.default_rng(s).normal(size=int(1.1*SR)), 1800, 6000)*np.sin(np.linspace(0, math.pi, int(1.1*SR)))**1.5*.22
KITE = lambda s: voice([1250, 1900, 1650, 980], .55, s, (1500, 2600, 4000), .1, .05, 9)*.55
TES = lambda s: voice([120, 96, 110], .5, s, (330, 800, 1700), .6, .2, 6)
WET = lambda s: np.concatenate([bp(np.random.default_rng(s+i).normal(size=int(.07*SR)), 500, 2400)*np.exp(-np.arange(int(.07*SR))/SR*60)*.5 for i in range(4)])
def flap(s, d=.34): n = int(d*SR); return bp(np.random.default_rng(s).normal(size=n), 120, 900)*np.sin(np.linspace(0, math.pi, n))**2*.5
CALL = [('s01', 3.0, VB(1), .55, -.3), ('s01', 8.4, VB(2, 1.15), .35, .4), ('s01', 6.2, KITE(1), .18, .5), ('s25', 2.2, WET(1), .5, -.1), ('s25', 7.4, WET(2), .45, .2), ('s26', 9.1, WET(7), .15, .3), ('s28', 2., TES(1), .45, -.3), ('s28', 6.6, TES(2), .38, .3), ('s28', 11.6, TES(3), .4, 0), ('s29', 1., TES(9), .2, .4), ('s29', 3.1, CALF(3)*.6, .2, .2), ('s30', 1.2, KITE(2), .35, -.5), ('s30', 5.4, KITE(3), .3, .4), ('s30', 11.6, KITE(4), .35, -.1), ('s32', 5.6, VB(3, 1.1), .25, .2), ('s33', 2.4, VB(4), .75, -.2), ('s33', 15.9, VB(5, 1.12), .6, .3), ('s33', 12.2, CALF(1), .25, .1), ('s34', 5.2, VB(6, 1.3)*.7, .4, 0), ('s35', 5.6, SK(1), .5, -.2), ('s35', 7.4, SK(21), .35, .4), ('s36', .3, HISS(2), .35, 0), ('s36', 5.5, SK(3), .6, .1), ('s37', 1.3, CALF(4), .6, .3), ('s37', 2.6, SK(5), .5, -.5), ('s37', 7.5, CALF(5), .7, .3), ('s37', 8.9, SK(6), .6, -.4), ('s37', 10.8, CALF(6), .6, .1), ('s38', 2.6, VB(7, 1.05), 1.25, -.1), ('s38', 2.75, VB(8, 1.5), .9, .1), ('s38', 4.1, SK(8), .4, .6), ('s38', 7.9, CALF(7), .35, .2), ('s39', .9, VB(9), .3, .3), ('s39', 8.2, KITE(5), .2, -.5), ('s41', 3.6, KITE(6), .2, .3), ('s42', 10.2, VB(10, .9), .4, -.2), ('s43', 1., VB(11, .95), .35, .2), ('s44b', 3.4, KITE(7), .25, .4), ('s45', 1.1, VB(12), .45, -.3), ('s45', 5.6, KITE(8), .22, .3), ('s46', 3.2, VB(13, 1.1), .3, .3), ('s47', 9.2, VB(14), .6, .1), ('s47', 12.6, CALF(9), .25, -.3), ('s47', 14.4, KITE(9), .2, .5)]
def swell(d, lo, hi, seed, peak=.6): n = int(d*SR); u = np.linspace(0, 1, n); e = np.where(u < peak, (u/peak)**2.2, ((1-u)/(1-peak))**1.6); x = nz(n, seed); return bp(x, lo, hi)*e*.30
def events():
    for k, t, y, g, p in CALL: y = np.pad(y, (0, 100)); fx.put(t0[k]+t-CL[k]['start'], pan(y, p), g*.55)
    for i, c in enumerate(TL):       # sand wipes and soft air on transitions
        te = c['t0']+(c['n']-c['ov'])/24; d = c['ov']/24
        if c['kind'] == 'sand': amb.put(te-.5, swell(d+1.3, 500, 6500, 700+i), .62)
        elif c['kind'] == 'dip': amb.put(te-.3, swell(d+.8, 60, 320, 800+i), .5)
    s = t0['s17']+4.3; n = int(1.8*SR); t = np.arange(n)/SR; x = nz(n, 5); fx.put(s, bp(x, 300, 5200)*np.exp(-t*3.4)*.30+lp(x, 300)*np.exp(-t*7)*.7, .8)
    for i in range(16): fx.put(s+.15+i*.07*(1+i*.05), bubble(300+i*53 % 700, .09), .12)
    s = t0['s31']+13.1; n = int(.9*SR); t = np.arange(n)/SR; x = nz(n, 6); fx.put(s-.03, bp(x, 900, 7000)*np.exp(-t*30)*.9+bp(x, 200, 1200)*np.exp(-t*12)*.6+lp(x, 90)*np.exp(-t*8)*2, .85); fx.put(s+.12, swell(2.4, 900, 5000, 61, .08), .5)
    s = t0['s41']+4.4; n = int(9*SR); t = np.arange(n)/SR; x = nz(n, 7); fx.put(s, (lp(x, 60)*6*np.exp(-t*.42)+lp(x, 260)*2.0*np.exp(-t*1.1)+bp(x, 300, 1400)*.35*np.exp(-t*1.6))*np.minimum(1, t/.05), .55)
    for i in range(26): r = np.random.default_rng(i); fx.put(t0['s30']+1+r.uniform(0, 12), pan(flap(i), r.uniform(-.7, .7)), .22)
if __name__ == '__main__':
    ambience(); steps(); events(); print('levels: ambience %.3f  effects %.3f' % (amb.x.std(), fx.x.std())); out = HERE+'/../../AUDIO/sfx/'; x = amb.x+S.reverb(fx.x, 2.2, .22, .02, 6000, 9); sf.write(out+'sound_design.wav', x.T.astype('f4'), SR, subtype='FLOAT'); print('peak %.2f' % abs(x).max())
