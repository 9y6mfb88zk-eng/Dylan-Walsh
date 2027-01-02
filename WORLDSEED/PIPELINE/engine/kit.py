"""Shot kit: lighting presets, palettes, landscapes, particles and a Shot builder that the film scripts use."""
import numpy as np, math, os, pickle, hashlib
from .renderer import *; from . import terrain as T, flora as FL, creature as CR, vaultback as VB, hexapod as HX, others as OT
from .noise import *; from .creature import Path, rotz, roty, rotx, grid_mesh, tube, sphere
from scipy.interpolate import PchipInterpolator
TEAL = dict(uVegA=(.006, .095, .125), uVegB=(.038, .25, .255))
PAL = dict(
 dune=dict(uSandA=(.47, .155, .05), uSandB=(.70, .32, .12), uRockA=(.25, .095, .06), uRockB=(.48, .215, .11), uRockC=(.60, .40, .26), uSpecial=(1, 1, 1), uTer=(.85, .10, 0, .6), uTer2=(.6, .9, 0, 1), uWindDir=(1, .25), **TEAL),
 canyon=dict(uSandA=(.43, .15, .065), uSandB=(.60, .27, .12), uRockA=(.28, .085, .05), uRockB=(.55, .23, .10), uRockC=(.72, .50, .32), uSpecial=(1, 1, 1), uTer=(.4, .16, 0, .3), uTer2=(.75, .9, 0, 1), uWindDir=(1, .25), **TEAL),
 volcanic=dict(uSandA=(.060, .046, .048), uSandB=(.15, .085, .068), uRockA=(.028, .023, .028), uRockB=(.095, .062, .058), uRockC=(.26, .10, .055), uSpecial=(1., .22, .028), uTer=(.3, .12, 0, .2), uTer2=(.95, .9, 5.5, 1), uWindDir=(1, .25), **TEAL),
 salt=dict(uSandA=(.62, .50, .40), uSandB=(.80, .73, .64), uRockA=(.33, .16, .10), uRockB=(.55, .33, .21), uRockC=(.75, .62, .48), uSpecial=(.05, .36, .33), uTer=(0, .12, 1, .9), uTer2=(.5, .8, 0, 1), uWindDir=(1, .25), **TEAL),
 cave=dict(uSandA=(.13, .085, .070), uSandB=(.24, .165, .12), uRockA=(.10, .070, .068), uRockB=(.25, .16, .12), uRockC=(.42, .34, .27), uSpecial=(.1, .6, .5), uTer=(.1, .22, 0, 0), uTer2=(.9, .8, 0, 1), uWindDir=(1, .25), **TEAL),
 soil=dict(uSandA=(.25, .095, .045), uSandB=(.44, .20, .09), uRockA=(.22, .085, .055), uRockB=(.45, .20, .105), uRockC=(.58, .40, .27), uSpecial=(1, 1, 1), uTer=(.35, .12, 0, .2), uTer2=(.7, .9, 0, 1), uWindDir=(1, .25), **TEAL))
LIGHT = dict(
 # mature world: clear teal-blue zenith, golden horizon
 gold=dict(uSunCol=(10, 6.0, 3.0), uZen=(.085, .25, .46), uHor=(.98, .56, .31), uGnd=(.34, .17, .075), uFog=(.0008, .016, 0, 1.1), uVol=(.00055, 190, .35, .74), uVolTint=(1, .86, .7), uCloud=(.50, .85, 1.1, 1), uGrade=(.86, 1.13, 1.05, .13)),
 day=dict(uSunCol=(10.5, 8.6, 6.4), uZen=(.07, .25, .56), uHor=(.55, .62, .66), uGnd=(.36, .20, .10), uFog=(.0008, .015, 0, .7), uCloud=(.46, .8, 1.1, 1), uGrade=(.86, 1.06, 1.08, .09)),
 dawn=dict(uSunCol=(8.5, 4.4, 2.6), uZen=(.12, .17, .40), uHor=(.95, .46, .40), uGnd=(.28, .14, .10), uFog=(.0020, .03, 0, 1.3), uVol=(.0013, 170, .4, .72), uVolTint=(1, .8, .75), uCloud=(.55, .8, 1.2, 1), uGrade=(1.05, 1.05, 1.06, .16)),
 dusk=dict(uSunCol=(6.5, 2.6, 1.3), uZen=(.07, .10, .30), uHor=(.72, .28, .30), uGnd=(.18, .09, .09), uFog=(.0016, .02, 0, 1.3), uCloud=(.55, .8, 1.2, 1), uStars=.35, uGrade=(1.25, 1.06, 1.08, .18)),
 night=dict(uSunCol=(.55, .80, 1.25), uZen=(.010, .022, .060), uHor=(.030, .060, .105), uGnd=(.018, .024, .034), uFog=(.0014, .02, 0, .5), uCloud=(.34, .8, .7, 1), uStars=1., uGrade=(2.7, 1.06, 1.10, .22)),
 # primordial world: CO2/dust haze, rust sky, weak sun
 rust=dict(uSunCol=(8.2, 4.7, 2.6), uZen=(.30, .155, .085), uHor=(.86, .42, .20), uGnd=(.26, .11, .05), uFog=(.0016, .010, 0, 1.0), uCloud=(.44, .7, .9, 1), uGrade=(.95, 1.10, .96, .10)),
 rustdim=dict(uSunCol=(4.6, 2.3, 1.15), uZen=(.15, .080, .060), uHor=(.50, .22, .12), uGnd=(.12, .055, .035), uFog=(.0022, .010, 0, 1.0), uCloud=(.62, .7, .8, 1.5), uGrade=(1.25, 1.10, .96, .16)))
MOONS = dict(uMoonA=(.5, 1, .32, .075), uMoonB=(-.45, 1, .46, .016))

def ease(t): t = np.clip(t, 0, 1); return t*t*t*(t*(t*6-15)+10)
def keys(ks, smooth_ends=True):
    """ks: [(t, v...)] -> f(t) through monotone splines with eased ends."""
    k = np.array(ks, float); f = PchipInterpolator(k[:, 0], k[:, 1:]); a, b = k[0, 0], k[-1, 0]
    def g(t):
        t = min(max(t, a), b); return f(t)
    return g
def move(T, e0, e1, a0, a1, f0=40, f1=None, mid=None, roll=(0, 0), shake=.0, ein=.35):
    """single continuous move: eye e0->e1 (optionally through mid), target a0->a1, soft ease in/out (never fully stops)."""
    e0, e1, a0, a1 = map(lambda q: np.array(q, float), (e0, e1, a0, a1)); f1 = f1 or f0
    def cam(t):
        x = t/T; s = ein*(x-math.sin(2*math.pi*x)/(2*math.pi))+(1-ein)*x
        if mid is not None: m = np.array(mid, float); c = 2*m-.5*(e0+e1); e = (1-s)**2*e0+2*s*(1-s)*c+s*s*e1
        else: e = mix(e0, e1, s)
        a = mix(a0, a1, s)
        if shake: e = e+shake*np.array([math.sin(t*1.1)+.5*math.sin(t*2.3+1), math.sin(t*.9+2)+.5*math.sin(t*1.9), .6*math.sin(t*1.3+4)])
        return e, a, f0+(f1-f0)*s, roll[0]+(roll[1]-roll[0])*s
    return cam

class Shot:
    def __init__(s, name, T_, cam, light='gold', sun=(-.6, .6, .3), pal='dune', casc=(16, 70, 420), **env):
        s.name, s.T, s.pal = name, T_, dict(PAL[pal]); s.sc = Scene(); s.sc.cam = cam; s.cam = cam; s.sc.env.update(LIGHT[light]); s.sc.env['uSun'] = norm(sun); s.sc.env.update(env); s.sc.casc = casc; s.H = None; s.actors = []; s.feet = []; s.cues = []; s.N = []
    def terrain(s, H, mat='TERRAIN', **k): 
        s.H = H; clear = k.pop('clear', .6); clear and s.lift(clear); u = dict(s.pal); u.update(k.pop('u', {})); m = T.build(H, s.cam, s.T, **k); s.sc.draws.append(Draw(m, mat, u=u)); return s
    def lift(s, clear):
        """keep the camera above ground: a smoothed vertical offset along the whole path."""
        from scipy.ndimage import maximum_filter1d, gaussian_filter1d
        tt = np.linspace(-.5, s.T+.5, 241); E = np.array([s.cam(max(t, 0))[0] for t in tt], float); off = [(0, 0), (clear, 0), (-clear, 0), (0, clear), (0, -clear)]; G = np.max([s.H(E[:, 0]+a, E[:, 1]+b)[0] for a, b in off], 0); need = np.maximum(G+clear-E[:, 2], 0)
        if need.max() < 1e-3: return
        w = 20; need = gaussian_filter1d(maximum_filter1d(need, 2*w+1, mode='nearest'), w*.6, mode='nearest'); c0 = s.cam
        def cam(t): c = c0(t); d = float(np.interp(t, tt, need)); return (np.array(c[0], float)+np.array([0, 0, d]), np.array(c[1], float)+np.array([0, 0, d*.5]), *c[2:])
        print(f'   {s.name}: camera lifted up to {need.max():.2f}'); s.cam = s.sc.cam = cam
    def g(s, x, y):
        """ground height, from cached 16 m tiles sampled every 25 cm (bilinear)."""
        c = s.__dict__.setdefault('_tiles', {}); i, j = math.floor(x/16), math.floor(y/16); k = (i, j)
        if k not in c: a = np.arange(66)*.25; X, Y = np.meshgrid(i*16+a, j*16+a); c[k] = np.ravel(s.H(X.ravel(), Y.ravel())[0]).reshape(66, 66)
        u, v = (x-i*16)*4, (y-j*16)*4; a, b = int(u), int(v); u -= a; v -= b; q = c[k]; return float((q[b, a]*(1-u)+q[b, a+1]*u)*(1-v)+(q[b+1, a]*(1-u)+q[b+1, a+1]*u)*v)
    def put(s, mesh, inst, rock=False, u=None, two=True, casc=3, grow=None, vis=None, glow=False, cmin=0):
        if len(inst) == 0: return
        d = Draw(mesh, 'ROCK' if rock else 'GEN', inst=inst, two=two and not rock, u=dict(s.pal if rock else dict(uSkin=(26., .22, .22, 0)), **(u or {})), casc=casc, grow=grow, vis=vis); d.cmin = cmin; s.sc.draws.append(d); return d
    def scat(s, meshes, n, rock=False, u=None, casc=3, grow=None, **k):
        seed = k.pop('seed', 0)
        for i, m in enumerate(meshes): s.put(m, FL.scatter(s.H, s.cam, s.T, max(1, n//len(meshes)), seed=seed*101+i, **k), rock, u, casc=casc, grow=grow)
    def actor(s, a, mesh, skin=(0, 0, 0, 0), ghost=None, u=None, vis=None, two=True):
        d = Draw(mesh, 'GHOST' if ghost else 'GEN', bones=a.bones, two=two, u=dict(uSkin=skin, **(dict(uGhost=ghost) if ghost else {}), **(u or {})), vis=vis); (s.sc.ghosts if ghost else s.sc.draws).append(d); s.actors.append(a); return a
    def dust(s, n=500, box=60, size=(.01, .03), col=(1., .8, .55), a=.35, wind=(1.2, .3, .05), seed=1, h=12., glow=False):
        """slow floating motes wrapped around the camera"""
        r = np.random.default_rng(seed); p0 = r.uniform(0, 1, (n, 3))*np.array([box, box, h]); sz = r.uniform(*size, n); ph = r.uniform(0, 6.28, (n, 2)); w = np.array(wind)
        def f(t, eye, F):
            o = np.array([box, box, h]); c = eye-o/2+F*box*.25; p = (p0+w*t+.25*np.column_stack([np.sin(t*.7+ph[:, 0]), np.cos(t*.6+ph[:, 1]), np.sin(t*.9+ph[:, 1])])-c) % o+c; tw = .6+.4*np.sin(t*2+ph[:, 0]*3); C = np.tile(np.array([*col, a]), (n, 1)); C[:, 3] *= tw; return np.column_stack([p, sz]), C, np.column_stack([ph[:, 0], np.full(n, .3), np.zeros(n), np.ones(n)])
        s.sc.particles.append(f); return s
    def sprites(s, f): s.sc.particles.append(f); return s
    def steps(s, gait, size=.6, col=(.62, .34, .17), a=.35, life=1.8, n=5, t0=None, t1=None):
        """sand kicked up by every real footfall"""
        ev = gait.events(-life if t0 is None else t0, s.T if t1 is None else t1); s.feet += [(t, p, size) for t, i, p in ev]; r = np.random.default_rng(4); R = r.normal(size=(len(ev)*n, 3)); tt = np.repeat([e[0] for e in ev], n); pp = np.repeat(np.array([e[2] for e in ev]).reshape(-1, 3), n, 0)
        def f(t, eye, F):
            k = (t-tt > 0) & (t-tt < life)
            if not k.any(): return None
            x = (t-tt[k])/life; q = pp[k]+R[k]*np.array([1, 1, .25])*size*(.35+1.1*x[:, None]**.5)+np.array([.5, .15, 0])*size*x[:, None]; q[:, 2] += size*(.25+.7*x**.6); sz = size*(.35+1.3*x**.6); al = a*(1-x)**1.5*smooth(0, .08, x); return np.column_stack([q, sz]), np.column_stack([np.tile(col, (k.sum(), 1)), al]), np.column_stack([R[k][:, 0]*3, sz*.8, np.ones(k.sum()), np.ones(k.sum())])
        s.sc.particles.append(f); return s
    def haze(s, n, area, z, size, col, a, drift=(2, .4, 0), seed=3, flat=.45):
        """large soft drifting banks of dust or mist"""
        r = np.random.default_rng(seed); x = r.uniform(area[0], area[1], n); y = r.uniform(area[2], area[3], n); g0 = np.array([s.g(a, b) for a, b in zip(x, y)]) if s.H else np.zeros(n); zz = g0+r.uniform(z[0], z[1], n); sz = r.uniform(size[0], size[1], n); ph = r.uniform(0, 6.28, n)
        def f(t, eye, F): X = area[0]+(x+drift[0]*t-area[0]) % (area[1]-area[0]); e = np.minimum(X-area[0], area[1]-X)/(area[1]-area[0]); return np.column_stack([X, y+drift[1]*t, zz+drift[2]*t, sz]), np.column_stack([np.tile(col, (n, 1)), a*smooth(0, .1, e)]), np.column_stack([ph+.02*t, sz*.6, np.ones(n), np.full(n, flat)])
        s.sc.particles.append(f); return s

_C = {}
def asset(name, *a):
    k = (name, *a)
    if k not in _C:
        _C[k] = dict(vault=lambda: VB.make(), vaultlo=lambda: VB.make(.11), skerrow=lambda: HX.skerrow(), skerrowlo=lambda: HX.skerrow(.022), tessel=lambda: HX.tessel(), tessello=lambda: HX.tessel(.026), shore=lambda: HX.shorewalker(), kite=lambda: OT.kite(), kitelo=lambda: OT.kite(.03), rose=lambda: OT.sandrose(), lantern=lambda: OT.lanternid(), garden=lambda: (lambda cm: (cm[0], VB.garden(cm[0], cm[1], flora, 1, 170)))(asset('vault')), gardenlo=lambda: (lambda cm: (cm[0], VB.garden(cm[0], cm[1], flora, 2, 60, trees=5)))(asset('vaultlo')))[name]()
    return _C[k]
_F = {}
def flora(name):
    if name not in _F:
        _F[name] = dict(cistern=lambda: [FL.cistern(i, 5.5) for i in (1, 2, 3)], sail=lambda: [FL.sailfan(1), FL.sailfan(4, 2.3, True), FL.sailfan(7, 1.7)], bulbs=lambda: [FL.glowbulbs(1, .4), FL.glowbulbs(2, .35, (.5, .3, .9))], coil=lambda: [FL.coil(3), FL.coil(5)], mound=lambda: [FL.mound(i) for i in (1, 2, 3)], grass=lambda: [FL.tuft(1, 20, .42, .010, ca=(.014, .13, .17), cb=(.085, .38, .41)), FL.tuft(2, 20, .5, .011, ca=(.02, .10, .15), cb=(.11, .36, .40)), FL.tuft(3, 16, .38, .010, ca=(.08, .05, .10), cb=(.36, .14, .28))], reed=lambda: [FL.tuft(5, 15, 1.7, .018, .30, R=.12, ca=(.014, .12, .15), cb=(.085, .36, .37)), FL.tuft(6, 12, 2.0, .020, .25, R=.14, ca=(.015, .10, .13), cb=(.08, .32, .34))], rock=lambda: [FL.rock(i) for i in (3, 8, 12, 17)], spire=lambda: [FL.pillar(2, 7, 1.5), FL.pillar(5, 10, 1.8), FL.pillar(9, 5, 1.9)], pad=lambda: [FL.pad(1), FL.pad(2, .4)])[name]()
    return _F[name]
SK = dict(vault=(15., .5, .26, 0), skerrow=(70., .35, .25, 0), tessel=(45., .35, .3, 0), shore=(25., .2, .2, 0), kite=(60., .2, .2, 0), rose=(30., .25, .2, 0))

# ---------- landscapes: H(x,y) -> z, masks, tint ----------
def masks(x, rock=0, veg=0, wet=0, sp=0): M = np.zeros((np.size(x), 4)); M[:, 0] = np.ravel(rock); M[:, 1] = np.ravel(veg); M[:, 2] = np.ravel(wet); M[:, 3] = np.ravel(sp); return M
def oasis(pools, life=1., seed=0, rim=1., mesas=True, wall=(260, 420), duneh=9., wl=0.):
    """basin with water at z=wl. pools: [(x,y,r)]"""
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); wob = 1+.35*fbm(x/22, y/22, 3, seed=seed+1); d = np.full(x.shape, 1e9)
        for px, py, pr in pools: d = np.minimum(d, np.hypot(x-px, y-py)-pr*wob)
        base = np.where(d < 0, 2.2*np.tanh(d/6.), .045*d+2.6*(1-np.exp(-np.maximum(d, 0)/26.)))-.05; far = smooth(30, 130, d); z = base*(1-far)+far*(4.5+.0*d)+fbm(x/17, y/17, 4, seed=seed+2)*.55*smooth(-2, 14, d)*(1-far*.6); z = z+T.dunes(x, y, 95, duneh, .25, seed+3)*far*rim; rk = 0*x
        if mesas: m, mk = T.mesa(x+seed*77, y, 430, 150, seed+11); w = smooth(wall[0], wall[1], np.hypot(x, y*.8)); mk = mk*w; z = z*(1-mk)+m*mk; rk = np.clip(mk*1.35, 0, 1)
        veg = life*np.clip(smooth(62, 6, d)*(.95+.5*fbm(x/14, y/14, 3, seed=seed+6)), 0, 1)*smooth(-.6, .4, d); wet = smooth(2.2, -.2, d)*(1-.0*life); return z, masks(x, rk, veg, wet), .6*fbm(x/50, y/50, 2, seed=seed+4)
    H.pool = lambda x, y: np.min([np.hypot(x-px, y-py)-pr for px, py, pr in pools], 0); return H
def dunesea(h=11., wl=95., ang=.25, seed=3, mesas=True, start=420, life=0., ground=0.):
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); z = T.dunes(x, y, wl, h, ang, seed)+ground; rk = 0*x
        if mesas: m, mk = T.mesa(x, y, 420, 160, seed+8); mk = mk*smooth(start, start*1.5, np.hypot(x, y)); z = z*(1-mk)+m*mk; rk = np.clip(mk*1.3, 0, 1)
        v = life*smooth(.05, .5, fbm(x/60, y/60, 4, seed=seed+40)+.25-z*.02) if life else 0*x; return z, masks(x, rk, v), .8*fbm(x/80, y/80, 2, seed=seed+4)
    return H
def canyon(width=34., depth=95., seed=21, life=0., river=False, amp=60., floor=0., wl=-.9):
    """winding gorge along +y."""
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); c = amp*np.sin(y*.0085+seed)+.45*amp*np.sin(y*.021+1.3*seed)+18*fbm(y*.02+0*x, 0*x, 2, seed=seed); q = np.abs(x-c)+fbm(x/24, y/24, 4, seed=seed+1)*17+ridged(x/60, y/60, 4, seed=seed+3)*16-7; wall = smooth(width*.5, width*1.25, q)*.62+smooth(width*1.7, width*3.1, q)*.38; top = depth*(1+.16*fbm(x/190, y/190, 3, seed=seed+5)); z = T.terrace(wall*top, depth/8.5, .70)+fbm(x/9, y/9, 4, seed=seed+6)*(.35+1.3*wall)+floor; fl = 1-smooth(width*.30, width*.62, q); bed = np.abs(x-c-5*np.sin(y*.05)); 
        if river: z = z-1.9*np.exp(-(bed/6.5)**2)*fl
        rk = np.clip(smooth(.05, .22, wall)*1.1+.25*fl*(fbm(x/7, y/7, 3, seed=9) > .25), 0, 1)*(1-.6*smooth(.96, 1., wall)); veg = life*np.clip(fl*(1.1+.4*fbm(x/12, y/12, 3, seed=seed+8))+.6*smooth(.25, .0, (np.abs(wall-.61))*6)*.9, 0, 1); wet = smooth(.35, -.15, z-wl) if river else 0*x; return z, masks(x, rk, veg, wet), .5*fbm(x/40, y/40, 2, seed=seed+4)
    H.c = lambda y: amp*np.sin(y*.0085+seed)+.45*amp*np.sin(y*.021+1.3*seed)+18*float(np.ravel(fbm(np.array([y*.02]), np.array([0.]), 2, seed=seed))[0]); return H

def volcano(seed=5, H0=420., R=620., c=(150., 1500.), flows=1., plain=True):
    """broad cone with a broken crater; lava follows its gullies. foreground: cracked basalt plain."""
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); r = np.hypot(x-c[0], y-c[1]); a = np.arctan2(y-c[1], x-c[0]); gul = ridged(a*3.2+4+.0*r, r/260, 4, seed=seed); z = H0*np.exp(-r/R*1.25)*(1+.0*a)+gul*26*smooth(40, 200, r)*np.exp(-r/900); cr = smooth(95, 55, r); z = z-cr*85+18*smooth(50, 90, r)*smooth(150, 95, r)*(1+.8*fbm(a*2, 0*a, 3, seed=seed)); z += fbm(x/70, y/70, 5, seed=seed+1)*13+ridged(x/22, y/22, 4, seed=seed+2)*2.2; ch = fbm(x/85+.5*fbm(x/40, y/40, 2, seed=seed+5), y/110, 3, seed=seed+3); riv = smooth(.055, .015, np.abs(ch))*smooth(.9, .3, r/1500.+.0); z -= 1.6*riv*(r > 200); fl = np.clip(smooth(.30, .12, gul)*smooth(620, 90, r)*1.1, 0, 1); sp = np.clip((riv*.85*(r > 200)+fl*.9+cr)*flows, 0, 1); return z, masks(x, smooth(.1, .5, fbm(x/9, y/9, 4, seed=seed+7)+.45*(r < 900)+.2)*(1-.5*sp), 0, 0, sp), 0*x
    H.c = c; H.top = H0*.86; return H
def saltpan(life=0., seed=7):
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); z = fbm(x/55, y/55, 4, seed=seed)*.55+.10*fbm(x/6, y/6, 3, seed=seed+1); d = np.hypot(x, y); edge = smooth(320, 800, d+60*fbm(x/120, y/120, 3, seed=seed)); m, mk = T.mesa(x+300, y, 520, 130, seed+8); z = z*(1-edge)+edge*(m*mk+18*fbm(x/200, y/200, 4, seed=seed+2)+6); low = smooth(.10, -.14, z)*(1-edge); veg = life*np.clip(low*.9+.45*smooth(-.1, .4, fbm(x/13, y/13, 4, seed=seed+5)), 0, 1)*(1-edge); wet = smooth(-.08, -.2, z)*(1-edge); return z, masks(x, np.clip(edge*1.4*mk, 0, 1), veg, wet, 0), .3*fbm(x/30, y/30, 2, seed=seed+4)
    return H
def cavern(seed=3, R=34., ceil=15., hole=(4., 20., 4.5), water=True):
    """returns (floor H, ceiling H). long hall along +y with a skylight shaft."""
    def q(x, y): return np.hypot((x-5*np.sin(y*.05))/R, (y-26)/(R*1.9))
    def F(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); e = q(x, y)+.22*fbm(x/14, y/14, 4, seed=seed); z = -4.5+fbm(x/9, y/9, 5, seed=seed+1)*2.4+ridged(x/16, y/16, 4, seed=seed+2)*3.2+22*smooth(.62, 1.25, e); return z, masks(x, 1-.55*smooth(-.2, .3, fbm(x/8, y/8, 3, seed=5))*(e < .7), 0, smooth(.5, -.3, z)), 0*x
    def C(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); e = q(x, y)+.2*fbm(x/17, y/17, 4, seed=seed+9); z = ceil*(1-.9*smooth(.45, 1.2, e))+fbm(x/11, y/11, 5, seed=seed+5)*3-ridged(x/5, y/5, 4, seed=seed+6)**2*3.2; d = np.hypot(x-hole[0], y-hole[1])+1.1*fbm(x/3, y/3, 3, seed=seed+7); z = z+45*smooth(hole[2], hole[2]*.62, d)
        for hx, hy, hr in ((-3.5, 27., 1.5), (9.5, 31., 1.1), (1., 38., 1.9), (-9., 17., .9), (12.5, 20.5, .8), (-6., 44., 1.5)): d = np.hypot(x-hx, y-hy)+.5*hr*fbm(x/1.5, y/1.5, 3, seed=seed+int(hy)); z = z+45*smooth(hr, hr*.6, d)
        return z, masks(x, 1, 0, .25), 0*x
    return F, C
def add_cavern(s, F, C, cut=None, u=None, half=160):
    s.terrain(F, half=half, k=.26, kout=.9, minsize=.5, clear=.5, u=dict(u or {})); m = T.build(C, s.cam, s.T, half=half, k=.26, kout=.9, minsize=.5, flip=True)
    if cut: z = m.pos[m.idx].max(1)[:, 2]; m.idx = m.idx[z < cut]; m.tc = None
    s.sc.draws.append(Draw(m, 'TERRAIN', u=dict(s.pal, **(u or {})), two=True))
    lid = Draw(m, 'TERRAIN', u=dict(s.pal), two=True, model=lambda t: np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 3.5], [0, 0, 0, 1.]])); lid.geo = False; s.sc.draws.append(lid); return s   # shadow-only rock above the roof: stops light leaking where roof meets floor
def stalactites(seed, n=7):
    r = np.random.default_rng(seed); ms = []
    for i in range(n): L = r.uniform(.8, 3.6); R = L*r.uniform(.07, .13); z = np.linspace(0, 1, 26); m = FL.revolve(-z*L, R*(1-z)**.8*(1+.18*np.sin(z*22+i))+.01, 12, .12, 5, 2.); m.pos[:, :2] += r.normal(size=2)*1.1; ms.append(FL.paint(m, np.array([.34, .24, .18]), (.15, .35, 0, 0), .5+.5*np.repeat(z, 12)))
    m = MeshData.join(ms); m.nrm = calc_normals(m.pos, m.idx); return m
def chimney(seed, h=3.):
    """hydrothermal chimney: a cluster of ragged, fluted mineral spires with hot vents at their tips."""
    r = np.random.default_rng(seed); ms = []; tips = []
    def spire(base, top, r0, r1, sd):
        nz, na = 90, 44; u = np.linspace(0, 1, nz); a = np.linspace(0, 2*np.pi, na, endpoint=False); L = np.linalg.norm(top-base); c = base+(top-base)*u[:, None]+np.column_stack([np.sin(u*5+sd), np.cos(u*4.2+sd*2), 0*u])*.05*L*u[:, None]; rad = r1+(r0-r1)*(1-u)**1.7; q = np.stack([c[:, 0:1]+rad[:, None]*np.cos(a), c[:, 1:2]+rad[:, None]*np.sin(a), np.broadcast_to(c[:, 2:], (nz, na))], -1).reshape(-1, 3); k = np.column_stack([np.tile(np.cos(a), nz), np.tile(np.sin(a), nz), np.repeat(u, na)*L])
        n1 = noise3(k*A_((1.5, 1.5, 1.1))+sd*3.1, 4, seed); n2 = np.abs(noise3(k*A_((3.6, 3.6, 2.6))+sd, 4, seed+1)); n3 = noise3(k*A_((9, 9, 5.))+sd, 3, seed+2); f = 1+.55*n1+.55*(.35-n2)+.16*n3; cc = np.repeat(c[:, :2], na, 0); q[:, :2] = cc+(q[:, :2]-cc)*f[:, None]; q[:, 2] += .05*L*n3; m = grid_mesh(q.reshape(nz, na, 3), True); uu = np.repeat(u, na)
        col = mix(np.array([.055, .045, .045]), np.array([.33, .15, .055]), smooth(-.25, .35, n1+.3*n3)[:, None]); col = mix(col, np.array([.62, .50, .30]), (smooth(.10, .0, n2)*.55)[:, None]); col = mix(col, np.array([.60, .26, .05]), (smooth(.6, 1, uu)*.5)[:, None]); FL.paint(m, col, (.05, .6, 0, 0), .35+.65*smooth(.55, .1, n2)); m.ext[:, 2] = (smooth(.90, 1., uu)*1.6+smooth(.05, .0, n2)*smooth(.35, .9, uu)*.55)*.8; return m
    top = np.array([0, 0, h]); ms.append(spire(np.zeros(3), top, .62, .12, seed)); tips.append(top)
    for i in range(7):
        az = i*2.4+r.uniform(-.4, .4); u0 = r.uniform(.0, .45); b = np.array([.42*math.cos(az)*(1-u0), .42*math.sin(az)*(1-u0), h*u0*.8-.1]); t = b+np.array([math.cos(az)*r.uniform(.12, .42), math.sin(az)*r.uniform(.12, .42), h*r.uniform(.22, .5)]); ms.append(spire(b, t, r.uniform(.20, .32), .06, seed*7+i)); tips.append(t)
    m = MeshData.join(ms); m.nrm = calc_normals(m.pos, m.idx); m.tips = np.array(tips); return m
A_ = lambda v: np.array(v, float)
