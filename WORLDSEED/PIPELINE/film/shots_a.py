"""Scenes 01-16: hook, barren world, first life."""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from engine.kit import *; from engine import overlay as OV, micro as MI, others as OT
SHOTS = {}
def shot(f): SHOTS[f.__name__] = f; return f
VEG = lambda a, b: (lambda x, y, z, sl, M: smooth(a, b, M[:, 1])*(sl < .9))
def lush(s, H, grass=7000, trees=30, sails=50, bulbs=70, coils=40, reeds=400, rocks=90, zmin=.05, far=1., clear=(), seed=1):
    pool = getattr(H, 'pool', None)
    s.scat(flora('grass'), grass, dens=lambda x, y, z, sl, M: smooth(.15, .7, M[:, 1])*(sl < .9)*(z > zmin), dmax=62*far, smin=.6, smax=1.5, seed=seed, casc=1, pw=1.25)
    if reeds: s.scat(flora('reed'), reeds, dens=lambda x, y, z, sl, M: smooth(3.5, .2, np.abs(z-zmin-.1)*6)*.9, dmax=90*far, smin=.6, smax=1.1, seed=seed+1, casc=2, clear=clear)
    s.scat(flora('cistern'), trees, dens=lambda x, y, z, sl, M: (z > zmin+.4)*(M[:, 1] > .3)*.5*(sl < .5), dmax=190*far, near=15, smin=.7, smax=1.7, seed=seed+2, u=dict(uSkin=(9., .3, .2, 0)), sink=.05, clear=clear)
    s.scat(flora('sail'), sails, dens=lambda x, y, z, sl, M: (z > zmin+.15)*(M[:, 1] > .3)*.6*(sl < .6), dmax=110*far, near=7, smin=.6, smax=1.3, seed=seed+3, clear=clear)
    s.scat(flora('bulbs'), bulbs, dens=lambda x, y, z, sl, M: (z > zmin)*(M[:, 1] > .25)*.6, dmax=60*far, near=3, smin=.6, smax=1.3, seed=seed+4, casc=2)
    s.scat(flora('coil'), coils, dens=lambda x, y, z, sl, M: (z > zmin+.1)*(M[:, 1] > .3)*.5, dmax=80*far, near=6, smin=.5, smax=1.2, seed=seed+5, clear=clear)
    s.scat(flora('rock'), rocks, True, dens=lambda x, y, z, sl, M: (z > -.4)*.6, dmax=150*far, near=5, smin=.15, smax=1.2, seed=seed+6, sink=.3, extra=.7)
def rocks(s, n=120, dmax=160, smin=.1, smax=1.3, seed=3, near=3, dens=None, extra=.8, clear=()): s.scat(flora('rock'), n, True, dens=dens, dmax=dmax, near=near, smin=smin, smax=smax, seed=seed, sink=.32, extra=extra, pw=1.5, clear=clear)
def kites(s, n, c, v=(4.5, 0, 0), R=8, k=1.3, seed=2, lo=True, T0=0):
    r = np.random.default_rng(seed); ck, mk = asset('kitelo' if lo else 'kite'); 
    for i in range(n):
        o = np.array(c)+r.normal(size=3)*np.array([R, R, R*.35]); ph = r.uniform(0, 6.28); vv = np.array(v)*r.uniform(.85, 1.15); s.actor(OT.Kite(ck, (lambda t, o=o, ph=ph, vv=vv: o+vv*t+np.array([1.5*math.sin(t*.25+ph), 3*math.sin(t*.33+ph), .9*math.sin(t*.55+ph*2)])), k*r.uniform(.8, 1.15), (lambda t, ph=ph: .2+.6*smooth(.1, .8, math.sin(t*.5+ph))), r.random()), mk, SK['kite'])
DUNES = lambda life=0.: dunesea(12., 100., .25, 3, True, 420, life)
SALT = lambda life=0.: saltpan(life)
CAN = lambda life=0., river=False: canyon(34., 95., 21, life, river)

@shot
def s01():
    H = oasis([(10, 46, 17), (-16, 60, 12)], 1., seed=2); T_ = 11.5
    c, m = asset('garden'); p = Path([(-3, -10.5, 15), (16, 21, 13)])
    k = keys([(0, 1.2, 4.2, 3.9, .2, 15, 3.6), (3.0, 1.4, 2.6, 4.2, 2.2, 15, 4.6), (7.2, 2.0, -6.5, 6.9, 5.2, 15, 7.8), (11.5, 3.2, -11.0, 8.8, 9.6, 15, 8.6)])
    cam = lambda t: (lambda q: (q[:3], q[3:6], 50-4*ease(t/11.5)))(k(t))
    s = Shot('s01', T_, cam, 'gold', sun=(-.38, .84, .24), pal='soil', uMoonA=(.55, 1, .34, .07), uMoonB=(.1, 1, .5, .014)); s.terrain(H); s.sc.water = dict(uWater=(0, .05, 1.6, .42), uWatA=(.45, .86, .84), uWatB=(.02, .16, .17))
    v = s.actor(VB.Vaultback(c, p, s.g, look=lambda t: (-.12+.05*math.sin(t*.4), -.28*smooth(5, 9, t), .1)), m, SK['vault']); s.steps(v.gait, 1.1, t0=-3, n=7, a=.45, col=(.55, .36, .20))
    lush(s, H, 6500, 26, 46, 70, 36, 420, 90, clear=[(x, 15-.1*x, 6) for x in range(-14, 26, 4)]+[(1.5, -2, 5.5), (2.2, 5, 4), (3, -9, 6)])
    c2, m2 = asset('gardenlo'); s.actor(VB.Vaultback(c2, Path([(-3, 20, 66), (16, 46, 60)]), s.g, .95, phase=.4), m2, SK['vault']); kites(s, 5, (-20, 52, 15), (4.2, -.6, .1)); s.dust(700, 60, (.012, .035), (1., .75, .45), .5); s.sc.fade = lambda t: 1-ease(t/1.6)
    s.N = [('01', 2.9)]; return s
@shot
def s02():
    T_ = 8.; H = DUNES(.15); y0 = 118.
    cam = move(T_, (-30, 16, H(np.array([-30.]), np.array([16.]))[0][0]+9), (-12, 26, H(np.array([-12.]), np.array([26.]))[0][0]+11), (6, y0, 16), (26, y0, 14), 30, 27)
    s = Shot('s02', T_, cam, 'gold', sun=(.50, .80, .17), pal='dune', casc=(30, 110, 420), uMoonA=(-.35, 1, .30, .085), uMoonB=(-.62, 1, .42, .016)); s.terrain(H); c, m = asset('gardenlo'); cj, mj = asset('vaultlo')
    for i, (dx, dy, k) in enumerate(((0, 0, 1.0), (-17, 5, .92), (-31, -3, 1.05), (-47, 7, .9), (17, 6, .96), (-23, -9, .36), (8, -7, .40), (-62, 2, 1.))): p = Path([(-3, 0+dx, y0+dy), (12, 27+dx, y0+dy+2)]); v = s.actor(VB.Vaultback(c if k > .5 else cj, p, s.g, k, phase=i*.37 % 1, look=lambda t, i=i: (-.1+.06*math.sin(t*.4+i), .1*math.sin(t*.3+i*2), 0)), m if k > .5 else mj, SK['vault']); s.steps(v.gait, 1.3*max(k, .5), t0=-3, n=5, a=.5, col=(.9, .5, .25))
    kites(s, 7, (-20, 105, 32), (5, .5, .2), 12); s.haze(16, (-120, 160, 70, 190), (0, 3), (14, 30), (.95, .55, .30), .14, (5, .4, 0)); s.dust(400, 70, (.02, .05), (1., .7, .4), .5); s.N = [('02', 1.2)]; return s
def orbit(name, T_, cam, planet, **k):
    s = Shot(name, T_, cam, 'day', sun=(-.90, -.05, .28), pal='dune', **dict(dict(uSunCol=(8.6, 7.4, 6.2), uGrade=(.92, 1.10, 1.06, .14), uVig=.5, uMoonCol=(.8, .72, .66)), **k)); s.sc.near = .01; s.sc.planet = planet; return s
MOONP = (-1.35, 3.1, .78, .27)
@shot
def s03():
    T_ = 12.5; cam = move(T_, (-.72, -2.15, .42), (-.35, -2.95, .55), (.22, 0, .04), (.10, 0, .02), 42, 42, ein=.5)
    L = lambda t: 1-ease((t-2.6)/8.2)
    s = orbit('s03', T_, cam, lambda t: dict(uPl=(L(t), smooth(.05, .6, L(t)), .9*(1-smooth(0, .35, L(t))), .55-.55*ease((t-2)/10.5)+.006*t), uRoutes=1.*smooth(.1, .8, L(t)), uMoonP=MOONP, uNight=0.)); s.sc.dyn = lambda t: dict(uTime_=0)
    s.N = [('03', .9), ('04', 5.3)]; s.sc.overlay = OV.Overlay([OV.Item(2.4, 12.4, rewind, True)]); return s
def rewind(d, im, t, it):
    a = OV.env(t, 2.4, 12.4, .8, .8); u = ease((t-2.8)/8.0); v = 5.0*(1-u); y = 965; x0, x1 = 560, 1360; d.line((x0, y, x1, y), fill=(*OV.CREAM, int(90*a)), width=2); x = x0+(x1-x0)*v/5; d.line((x0, y, x, y), fill=(*OV.TEAL, int(255*a)), width=3); d.ellipse((x-6, y-6, x+6, y+6), fill=(*OV.TEAL, int(255*a))); OV.text(d, (960, y-38), f'{v:.2f}', OV.font('Jost-Light', 66), OV.CREAM, a, 3, 'm'); OV.text(d, (960, y+44), 'BILLION YEARS', OV.font('Jost-Medium', 20), OV.CREAM, a*.9, 8, 'm')
@shot
def s04():
    T_ = 9.; cam = move(T_, (-.35, -2.95, .55), (.25, -3.55, .30), (.10, 0, .02), (1.02, 0, .0), 42, 42, ein=.9)
    s = orbit('s04', T_, cam, lambda t: dict(uPl=(0, 0, .9, .075+.006*t), uRoutes=0., uMoonP=MOONP, uNight=0.)); s.N = [('05', 1.5)]; s.sc.overlay = OV.Overlay([OV.title(1.2, 8.6, 'ERYTHRA', 'A DESERT PLANET.  FIVE BILLION YEARS.', 520, 132, 44, 1400)]); return s
@shot
def s05():
    T_ = 13.5; cam = move(T_, (.35, -2.25, .10), (-.30, -2.05, .34), (.86, 0, .02), (.80, 0, .06), 40, 38)
    s = orbit('s05', T_, cam, lambda t: dict(uPl=(0, 0, 1., 1.25+.010*t), uRoutes=0., uMoonP=(-1.9, 1.6, .55, .27), uNight=0.)); s.sc.env['uSun'] = norm((-.55, -.62, .32))
    s.N = [('06', 1.0)]; s.sc.overlay = OV.Overlay([OV.panel(1.6, 12.8, [('Radius', '5,224 km'), ('Gravity', '0.74 g'), ('Day length', '31 hours'), ('Atmosphere', 'N₂ + CO₂'), ('Surface range', '−38 to 71 °C'), ('Surface water', 'none')], 1240, 330, 88, 'Erythra')]); return s
@shot
def s06():
    T_ = 11.; H = volcano(5); cam = move(T_, (-60, 0, H(np.array([-60.]), np.array([0.]))[0][0]+13), (-10, 90, H(np.array([-10.]), np.array([90.]))[0][0]+18), (110, 900, 130), (135, 1200, 230), 44, 40, ein=.5)
    s = Shot('s06', T_, cam, 'rustdim', sun=(-.7, .5, .16), pal='volcanic', casc=(25, 120, 700), uVol=(.0006, 400, .5, .6), uFog=(.00075, .006, 0, 1.0), uGrade=(1.5, 1.14, 1.0, .2)); s.terrain(H, k=.3); rocks(s, 260, 260, .2, 2.6, near=6, extra=0.)
    r = np.random.default_rng(1); n = 70; a0 = r.random(n); ang = r.uniform(0, 6.28, (n, 2)); cx, cy = H.c; z0 = H.top-30
    def plume(t, eye, F): x = (a0+t*.020) % 1; h = 620*x**.8; wd = 50+330*x; p = np.column_stack([cx+np.cos(ang[:, 0])*wd*.45+260*x**1.6, cy+np.sin(ang[:, 0])*wd*.45, z0+h]); hot = np.exp(-x*16)[:, None]; col = np.array([.21, .15, .14])*(1-hot)+np.array([3.2, .8, .16])*hot; return np.column_stack([p, 75+230*x]), np.column_stack([col, .62*smooth(0, .03, x)*smooth(1, .7, x)]), np.column_stack([ang[:, 1]+t*.05, 60+0*x, np.ones(n), np.ones(n)])
    s.sprites(plume); m = 260; b0 = r.random(m); vv = r.normal(size=(m, 3))*np.array([30, 30, 20])+np.array([0, 0, 118]); per = r.uniform(5, 9, m)
    def bombs(t, eye, F): x = ((t/per+b0) % 1)*per; p = np.array([cx, cy, z0+25])+vv*x[:, None]+np.array([0, 0, -11.5])*x[:, None]**2; return np.column_stack([p, 2.6+0*x]), np.column_stack([np.tile([9., 2.6, .5], (m, 1)), np.clip(1.5-x/per*1.6, 0, 1)]), np.column_stack([0*x, 3+0*x, 0*x, 1+0*x])
    s.sprites(bombs); s.dust(500, 90, (.03, .08), (4., 1.1, .25), .5, wind=(3, 1, .8), h=40); s.haze(14, (-200, 300, 120, 600), (0, 12), (30, 70), (.34, .20, .16), .22, (7, 1, 0))
    s.N = [('07', 1.2)]; s.sc.overlay = OV.Overlay([OV.era(1., 8.5, '0', '— BEFORE LIFE', 0.)]); return s
@shot
def s07():
    T_ = 9.; H = DUNES(0.); g = lambda x, y: H(np.array([float(x)]), np.array([float(y)]))[0][0]; yy = np.linspace(-45, 75, 40); zz = np.array([max(g(4, y+d) for d in (-6, 0, 6, 14)) for y in yy]); w = np.hanning(11); w /= w.sum(); zz = np.convolve(np.pad(zz, 5, mode='edge'), w, 'valid')+5.
    cam = lambda t: (lambda y: ((4+6*math.sin(y*.02), y, np.interp(y, yy, zz)), (22, y+120, np.interp(y+20, yy, zz)+2), 48, .05*math.sin(t*.6)))(-44+110*(t/T_+.05*math.sin(2*math.pi*t/T_)/6.28))
    s = Shot('s07', T_, cam, 'rust', sun=(-.80, .50, .22), pal='dune', casc=(25, 100, 420), uFog=(.0011, .010, 0, 1.)); s.terrain(H)
    s.haze(26, (-90, 130, -30, 260), (-.5, 1.5), (7, 18), (.95, .55, .28), .18, (13, 1, 0), flat=.25); s.dust(900, 50, (.012, .03), (1., .62, .32), .6, wind=(13, 1.5, .2), h=9); s.N = [('08', 1.4)]; return s
def canyon_cam(T_, y0=-30, y1=55, z=(17, 24)):
    H = CAN(); 
    def cam(t): u = t/T_; u = u+.5*.35*(-math.sin(2*math.pi*u)/(2*math.pi))*0+0; y = y0+(y1-y0)*u; x = H.c(y); x2 = H.c(y+75); return (x*.9, y, z[0]+(z[1]-z[0])*ease(u)), (x2*.85+x*.15, y+80, 15+6*u), 52, .10*math.sin(y*.03)
    return H, cam
@shot
def s08():
    T_ = 12.; H, cam = canyon_cam(T_, -40, 70)
    s = Shot('s08', T_, cam, 'rust', sun=(-.62, .30, .60), pal='canyon', casc=(30, 120, 500), uVol=(.0006, 260, .4, .6), uVolTint=(1, .8, .6)); s.terrain(H); rocks(s, 420, 260, .2, 2.4, near=5, dens=lambda x, y, z, sl, M: (sl < .7)*(z < 14)*.9); s.haze(10, (-80, 80, 0, 300), (1, 9), (14, 30), (.85, .50, .28), .10, (2, 3, 0)); s.dust(500, 60, (.015, .04), (1., .65, .35), .5, wind=(.8, 3, .1)); s.N = [('09', 1.2)]; return s
@shot
def s09():
    T_ = 7.5; H = SALT(0.); cam = move(T_, (-3, -14, 1.0), (3, -9, 1.5), (-14, 120, 7), (-2, 120, 9), 42, 40)
    s = Shot('s09', T_, cam, 'rust', sun=(.55, .74, .30), pal='salt', casc=(14, 60, 420), uFog=(.0012, .012, 0, 1.), uGrade=(.82, 1.12, .96, .14)); s.terrain(H); rocks(s, 60, 200, .08, .7, near=3)
    r = np.random.default_rng(2); n = 90; h0 = r.random(n); an = r.uniform(0, 6.28, n)
    def devil(t, eye, F): h = (h0+t*.10) % 1; z = h*26; R = .5+2.6*h+.5*np.sin(h*9+t*2); w = an+t*(5-3*h)+h*6; cx = -24+2.6*t+1.5*np.sin(z*.2+t); return np.column_stack([cx+np.cos(w)*R, 92+np.sin(w)*R, z, 1.3+2.9*h]), np.column_stack([np.tile([.95, .72, .52], (n, 1)), .30*smooth(0, .05, h)*smooth(1, .5, h)]), np.column_stack([an+t, 1.5+0*h, 1+0*h, 1+0*h])
    s.sprites(devil); s.haze(10, (-60, 90, 20, 160), (-.3, .4), (5, 12), (.95, .80, .66), .16, (9, .5, 0), flat=.18); s.N = [('10', 2.4)]; return s
def cave_env(s, sun=14., **k): s.sc.env.update(dict(uSun=norm((.10, -.06, 1)), uSunCol=(sun, sun*.90, sun*.74), uZen=(.018, .024, .032), uHor=(.030, .030, .034), uGnd=(.018, .014, .012), uAmb=1.5, uCloud=(0, 1, 1, 1), uFog=(.004, .02, 0, 0), uFogTint=(.35, .4, .45), uVol=(.010, 90, .35, .35), uVolTint=(1, .93, .8), uMoonA=(0, 0, 0, 0), uMoonB=(0, 0, 0, 0), uGrade=(1.5, 1.10, 1.04, .22), uAOr=1.2)); s.sc.env.update(k)
@shot
def s10():
    T_ = 11.; F, C = cavern(); cam = move(T_, (3.0, 6.5, 8.2), (-3.4, -2.5, 1.7), (4.2, 20.5, -.8), (4, 24, 3.0), 54, 50, mid=(.6, 2.2, 4.6), ein=.5)
    s = Shot('s10', T_, cam, 'day', pal='cave', casc=(10, 30, 70)); cave_env(s, 9., uVol=(.0075, 75, .9, .35), uZen=(.050, .070, .085), uHor=(.065, .072, .078), uGnd=(.020, .050, .055), uAmb=3.); s.sc.dyn = lambda t: dict(uGrade=(.75+2.0*ease((t-1.2)/4.5), 1.12, 1.04, .22)); s.sc.lights = lambda t: [(4, 19, 23, 5., 2.2, 1.7, 1.2), (4, 20, 2.2, 6.5, 3.4, 2.8, 2.1), (4, 20, 12.5, 5.0, 3.0, 2.5, 1.9), (-9, 34, 2.5, 5.5, .30, 1.3, 1.35), (17, 42, 3.0, 6., 1.9, 1.2, .62), (0, 56, 4, 7, .8, 1.3, 1.5), (-14, 14, 4, 4.5, 1.5, .9, .5), (1, 38, 5, 6, 2., 1.7, 1.3)]; add_cavern(s, F, C, cut=42.); s.sc.water = dict(uWater=(-.6, .022, 1.2, .30), uWatA=(.35, .72, .74), uWatB=(.006, .035, .042)); s.sc.smdepth = 2.
    st = [stalactites(i) for i in range(3)]; r = np.random.default_rng(6); I = []
    for i in range(46): x, y = r.uniform(-22, 24), r.uniform(0, 62); z = float(np.ravel(C(np.array([x]), np.array([y]))[0])[0]); z < 17 and np.hypot(x-4, y-20) > 7 and I.append((i % 3, FL.place(x, y, z+.3, r.uniform(.7, 1.7), r.uniform(0, 6))))
    for j in range(3): s.put(st[j], np.concatenate([q for k, q in I if k == j]), u=dict(uSkin=(8., .2, .3, 0)))
    s.scat(flora('rock'), 90, True, dens=lambda x, y, z, sl, M: (z < 2)*.8, dmax=60, near=3, smin=.3, smax=1.6, seed=4, extra=0., area=(-25, 28, 0, 60)); s.dust(600, 26, (.008, .02), (1., .85, .6), .55, wind=(.12, .05, -.06), h=22)
    rd = np.random.default_rng(3); D = [(4+rd.normal()*1.2, 20+rd.normal()*1.2, 1.6*i-3+rd.random(), 1.) for i in range(10)]; s.sc.rings = lambda t: [(x, y, (t-t0) % 6.5, w) for x, y, t0, w in D[:8]]; s.drips = [d[2] for d in D]; s.N = [('11', 1.3)]; return s
def tidal(T_, wl, seed=12):
    """rock basin at dusk under the great moon; water climbs out of the ground."""
    H0 = oasis([(0, 26, 11), (9, 38, 7)], 0., seed=seed, mesas=True, wall=(200, 340), duneh=7.); 
    def H(x, y): z, M, tn = H0(x, y); d = H0.pool(np.asarray(x, float), np.asarray(y, float)); z = z+ridged(np.asarray(x)/5, np.asarray(y)/5, 4, seed=3)*.55*smooth(18, 2, d); M[:, 0] = np.maximum(M[:, 0], smooth(16, 4, d+4*fbm(np.asarray(x)/5, np.asarray(y)/5, 3, seed=4)).ravel()*.9); M[:, 2] = 0; return z, M, tn
    H.pool = H0.pool; return H
@shot
def s11():
    T_ = 11.; H = tidal(T_, None); cam = move(T_, (-9, 3, 1.5), (-4.5, 7, 2.5), (5, 40, 5.2), (3, 40, 6.5), 46, 44)
    s = Shot('s11', T_, cam, 'dusk', sun=(-.9, .2, .10), pal='canyon', casc=(14, 60, 400), uMoonA=(.06, 1, .30, .20), uMoonB=(-.5, 1, .55, .014), uMoonCol=(1.5, 1.2, 1.0), uStars=.8, uCloud=(.30, .8, .9, 1), uLight2=(.06, 1, .35), uLight2C=(.55, .50, .50), uGrade=(1.5, 1.08, 1.04, .18)); s.terrain(H); rocks(s, 120, 120, .15, 1.5, near=2, extra=.3)
    wl = lambda t: -2.35+2.15*ease((t-1.2)/8.8); s.sc.water = dict(uWater=lambda t: (wl(t), .05, 1.8, .5), uWatA=(.45, .82, .84), uWatB=(.02, .09, .11)); rr = np.random.default_rng(1); D = [(rr.normal()*4.5, 26+rr.normal()*4.5, rr.uniform(1, 9), 1.5) for i in range(26)]; s.sc.rings = lambda t: [(x, y, t-t0, w) for x, y, t0, w in D if 0 < t-t0 < 4][:8]
    s.haze(26, (-9, 11, 18, 40), (-1.0, .8), (1.6, 4.2), (.75, .72, .78), .20, (.25, .1, .10), flat=.6); s.N = [('12', 1.2)]; return s
@shot
def s12():
    T_ = 11.5; H = DUNES(0.); z = H(np.array([-40.]), np.array([20.]))[0][0]; cam = move(T_, (-40, 20, z+12), (-34, 30, z+14), (30, 220, 30), (26, 220, 36), 50, 46)
    s = Shot('s12', T_, cam, 'rustdim', sun=(.5, .85, .1), pal='dune', casc=(25, 100, 420)); s.terrain(H)
    def sky(t):
        u = ease(t/10.); e = .20-.42*u; L0, L1 = LIGHT['rust'], LIGHT['night']; q = smooth(.05, .8, u); day = smooth(-.10, .06, e); sun = norm((.40-.15*u, .88, max(e, -.0)+.02)); mo = norm((-.5+.25*u, .8, .5)); col = np.array((8, 3.7, 1.6))*day+np.array(L1['uSunCol'])*(1-day)
        f = lambda k: tuple(mix(np.array(L0[k], float), np.array(L1[k], float), q)); w = smooth(.10, -.02, abs(e+.02)); return dict(uSun=tuple(sun if e > -.025 else mo), uSunCol=tuple(col*smooth(0, 1, abs(smooth(-.10, .05, e)*2-1))), uZen=f('uZen'), uHor=tuple(np.array(f('uHor'))+w*np.array((.35, .08, .02))), uGnd=f('uGnd'), uFog=f('uFog'), uStars=float(1.3*q), uGrade=(1.0+1.9*q, 1.08, 1.02, .15), uMoonA=(-.55+.12*u, 1, .20+.25*u, .085), uCloud=(.45-.2*q, .7, .8, 12.))
    s.sc.dyn = sky; s.dust(300, 60, (.015, .03), (.8, .6, .5), .25, wind=(2, .3, .1)); s.N = [('13', 1.3)]; return s
def uw(s, **k): s.sc.env.update(dict(uSun=norm((.25, .3, 1)), uSunCol=(1.5, 2.0, 1.9), uZen=(.012, .045, .055), uHor=(.010, .035, .045), uGnd=(.008, .020, .024), uUnder=(1, 9, .8, 1.), uUnderCol=(.007, .045, .060), uUnderAbs=(.14, .060, .050), uGrade=(1.8, 1.08, 1.10, .28), uCloud=(0, 1, 1, 1), uVig=.8, uAOr=.7)); s.sc.env.update(k); s.sc.near = .05
@shot
def s13():
    T_ = 8.5; H = lambda x, y: (fbm(x/8, y/8, 5, seed=4)*1.6+ridged(x/5, y/5, 4, seed=6)*.9-1+.04*np.hypot(x, y-8), masks(x, 1, 0, 0, smooth(.12, .0, np.abs(fbm(x/4, y/4, 3, seed=9)))*smooth(9, 2, np.hypot(x, y-8))*.55), 0*x)
    cam = move(T_, (-3.6, -4.5, 2.0), (-.35, 4.3, 1.9), (0, 9, 2.4), (.15, 8.5, 1.75), 48, 30, ein=.7)
    s = Shot('s13', T_, cam, 'day', pal='cave', casc=(6, 20, 60)); uw(s, uSunCol=(.25, .36, .38), uUnderCol=(.004, .020, .030), uGrade=(2.0, 1.1, 1.08, .3)); s.terrain(H, clear=.35, half=70, minsize=.4, u=dict(uSpecial=(1., .28, .05), uTer2=(.9, .8, 2.2, 1)))
    V = [(0, 9, 1.), (2.1, 11.2, .8), (-2.6, 11.0, 1.2), (4.6, 14.5, 1.5), (-6.0, 15.5, 1.7), (.9, 15.5, 1.35)]
    for i, (x, y, k) in enumerate(V): s.put(chimney(i+2), FL.place(x, y, s.g(x, y)-.3, k, i), u=dict(uSkin=(7., .5, .5, 0)))
    r = np.random.default_rng(3); n = 260; a0 = r.random(n); w = r.integers(0, len(V), n); ph = r.uniform(0, 6.28, n); O = np.array([(x, y, s.g(x, y)-.3+3*k) for x, y, k in V])[w]
    def smoke(t, eye, F): u = (a0+t*.075) % 1; p = O+np.column_stack([np.sin(u*5+ph)*.22*u+.5*u**2, np.cos(u*4+ph)*.22*u, 4.5*u]); hot = np.exp(-u*9)[:, None]; return np.column_stack([p, .12+.62*u]), np.column_stack([np.array([.20, .21, .24])*(1-hot)+np.array([2.2, .8, .22])*hot, .72*smooth(0, .04, u)*(1-u)]), np.column_stack([ph+t*.2, .3+0*u, 1+0*u, 1+0*u])
    s.sprites(smoke); s.sc.lights = lambda t: [(x, y, O_ + .25, 1.25*k, 3.4*(.85+.15*math.sin(t*3+i)), 1.15, .28) for i, ((x, y, k), O_) in enumerate(zip(V, [s.g(x, y)-.3+3*k for x, y, k in V]))]+[(0, 7.5, .4, 1.2, 1.6, .5, .1)]; s.dust(500, 14, (.006, .016), (.9, .8, .6), .6, wind=(.06, .03, .12), h=9); s.N = [('14', 1.7)]; s.sc.overlay = OV.Overlay([OV.era(1.2, 7.6, '200', 'MILLION', .04)]); return s
@shot
def s14():
    T_ = 15.5; cam = move(T_, (1.9, -7.6, 1.5), (5.2, -3.6, 1.5), (-.4, 0, .6), (4.4, 0, .75), 40, 36, ein=.5)
    s = Shot('s14', T_, cam, 'day', sun=(.3, .5, .8), pal='cave', casc=(8, 25, 70)); uw(s, uUnder=(1, 14, .5, 1.), uUnderCol=(.010, .065, .085), uUnderAbs=(.10, .050, .045), uSunCol=(1.6, 2.1, 2.0), uGrade=(1.5, 1.10, 1.08, .28), uLight2=(0, -.2, -1), uLight2C=(1.6, .55, .14), uDof=(5.4, 15, 18, 1.), uSun=norm((.3, .5, .8)))
    s.terrain(lambda x, y: (-3.2+2.2*fbm(x/7, y/7, 5, seed=4)+.25*noise(x*1.3, y*1.3)+.05*np.hypot(x, y), masks(x, 1), 0*x), half=60, minsize=.5); c, gm, sm = MI.primoria()
    P = [((lambda t: np.array([-2.2+.50*t, .25*math.sin(t*.7), .6+.22*math.sin(t*.5)])), 1., 0.), ((lambda t: np.array([9-.42*t, 4+.5*math.sin(t*.5), 2.4-.06*t])), 1.05, .3), ((lambda t: np.array([-4+.42*t, 6.5, .2+.10*t])), .95, .6), ((lambda t: np.array([-5+.5*t, 2.8-.05*t, -.9+.05*t])), .8, .1), ((lambda t: np.array([11-.5*t, 9, -.4+.1*t])), 1., .8)]
    for p, k, ph in P: a = MI.Swimmer(c, p, k, ph); s.actor(a, gm, ghost=(1.15, .20, 2.6, 0)); s.actor(a, sm)
    s.dust(600, 24, (.012, .05), (.45, .9, 1.), .5, wind=(.2, .05, .10), h=12); s.N = [('15', 1.5)]; s.sc.overlay = OV.Overlay([OV.species(2.2, 11, 'Primoria', 'Primoria abyssi', '1 micrometre  /  first life')]); return s
@shot
def s15():
    T_ = 13.; cam = move(T_, (0, -5.2, .8), (1.2, -11.6, 3.1), (0, 0, .3), (0, 2, .8), 38, 46, ein=.9)
    s = Shot('s15', T_, cam, 'day', sun=(.3, .5, .8), pal='cave', casc=(8, 25, 70)); uw(s, uUnder=(1, 14, .5, 1.), uUnderCol=(.014, .050, .080), uUnderAbs=(.07, .040, .036), uSunCol=(1.6, 2.1, 2.0), uGrade=(1.5, 1.10, 1.08, .28), uLight2=(0, -.2, -1), uLight2C=(1.6, .55, .14), uDof=(6., 10, 14, 1.)); s.terrain(lambda x, y: (-3.4+2.2*fbm(x/7, y/7, 5, seed=14)+.05*np.hypot(x, y), masks(x, 1), 0*x), half=60, minsize=.5)
    r = np.random.default_rng(5); rel = []      # lineage: cells split at t=1.5, 4.2, 6.6, 8.6, 10.4
    TS = [1.3, 4.0, 6.3, 8.3, 10.0]
    def grow(pos, lvl, ax, t0): 
        if lvl >= len(TS): rel.append((pos, ax, t0, 99, lvl)); return
        ts = TS[lvl]+r.uniform(-.3, .3)*(lvl > 0); rel.append((pos, ax, t0, ts, lvl)); d = ax*(.80 if lvl == 0 else .78)
        for sg in (1, -1): a = r.normal(size=3); a -= ax*np.dot(a, ax); a = norm(a*np.array([1, 1, .55])); grow((pos, d*sg, ts, lvl), lvl+1, a, ts+1.5)
    grow(None, 0, np.array([1., 0, 0]), -9)
    def wpos(node, t):
        if node is None: return np.array([0, 0, .5+.12*math.sin(t*.7)])
        par, d, ts, lvl = node; a0 = MI.SPLIT*.93**lvl; x = max(t-ts-1.5, 0); return wpos(par, t)+norm(d)*(a0+(1.18-a0)*(1-math.exp(-.4*x*x/(1+.6*x))))     # starts exactly where the parent's two halves ended
    # "it makes a mistake": one third-generation cell, nearest the camera, turns amber on the word and hands the colour to its descendants
    nid = lambda r: r[0]; M0 = min((r for r in rel if r[4] == 3), key=lambda r: wpos(nid(r), 9.)[1]-.6*abs(wpos(nid(r), 9.)[0])); mut0 = nid(M0)
    def heir(n):
        while n is not None and n is not mut0: n = n[0]
        return n is not None
    BLUE, AMB = ((.20, .78, .92), (.95, .30, .12)), ((2.3, .74, .10), (.35, 1.2, 1.0))
    for i, (pos, ax, t0, t1, lvl) in enumerate(rel):
      R = np.stack([ax, norm(np.cross(ax, (0.1, .3, .9))), np.cross(ax, norm(np.cross(ax, (0.1, .3, .9))))], 1); first = pos is mut0
      for col, fade in ([(BLUE, -1), (AMB, 1)] if first else [(AMB if heir(pos) else BLUE, 0)]):
        m, f = MI.splitter(56, 32, col[0], .05, .55); m2, f2 = MI.splitter(30, 20, col[1], .55, .6)
        for mm, ff, k in ((m, f, 1.), (m2, f2, .36)):
            d = Draw(mm, 'GHOST', two=True, u=dict(uGhost=(1.25, .22, 2.4, 0)), vis=(t0, t1+1.5)); sz = 1.0*.93**lvl
            def dyn(t, ff=ff, k=k, pos=pos, R=R, t0=t0, t1=t1, sz=sz):
                e = ease((t-t1)/1.5); q, n = ff(e); q = q.copy(); b = math.exp(-max(t-t0, 0)*1.6) if t0 > 0 else 0.; w = 1+.03*(1-b)*(1-e)*np.sin(q[:, :1]*3+t*2.5)     # wobble fades in after birth, out before division
                c_ = np.sign(q[:, :1])*np.array([[MI.SPLIT*smooth(0, 1, e), 0, 0]]); q[:, 1:] *= 1-(k < 1)*smooth(.2, 1, e)*np.exp(-(q[:, :1]/.2)**4); q = c_+(q-c_)*k; return wpos(pos, t)+(q*w*sz*(1-(1-.84/.93)*b)) @ R.T, n @ R.T
            if fade: d.ut = lambda t, t0=t0, g=fade: (lambda h: dict(uGhost=(1.25*h, .22*h, 2.4, 0)))(float(smooth(0, 1, (t-t0-.1)/1.) if g > 0 else 1-smooth(0, 1, (t-t0-.1)/1.)))
            d.dyn = dyn; s.sc.ghosts.append(d)
    s.dust(600, 30, (.015, .05), (.45, .9, 1.), .45, wind=(.12, .05, .08), h=14); s.N = [('16', 1.1)]; return s
@shot
def s16():
    T_ = 15.; H = lambda x, y: (fbm(x/9, y/9, 5, seed=24)*1.5-.3+.035*np.hypot(x, y-10)+ridged(x/16, y/16, 3, seed=6)*1.1, masks(x, .55+.4*(fbm(x/5, y/5, 3, seed=2) > .1), np.clip(.75+.5*fbm(x/7, y/7, 3, seed=8), 0, 1)), 0*x)
    cam = move(T_, (-5, -4.5, 1.3), (4.5, 1.5, 3.6), (0, 9, .8), (1, 14, 1.2), 42, 50, ein=.6); G = lambda t: .10+.90*ease(t/12.)
    s = Shot('s16', T_, cam, 'day', pal='cave', casc=(8, 30, 80)); uw(s, uSunCol=(1.9, 2.5, 2.3), uUnder=(1, 11, .8, .9), uUnderCol=(.010, .055, .065), uUnderAbs=(.085, .040, .040), uVol=(.010, 40, .6, .5), uVolTint=(.20, .55, .55)); s.terrain(H, half=90, minsize=.5, u=dict(uVegA=(.035, .11, .085), uVegB=(.30, .20, .075), uTer=(.1, .22, 0, 0))); s.sc.draws[0].ut = lambda t: dict(uVegK=float(.25+.80*ease(t/11.)))
    for i, m in enumerate(flora('mound')): a = FL.scatter(s.H, s.cam, T_, 70, seed=30+i, dmax=34, near=2.5, smin=.3, smax=1.5, sink=.25); a[:, 15] = np.random.default_rng(i).random(len(a)); s.put(m, a, u=dict(uSkin=(10., .35, .3, 0)), grow=G)
    for i, m in enumerate(flora('bulbs')): a = FL.scatter(s.H, s.cam, T_, 60, seed=40+i, dmax=26, near=2, smin=.5, smax=1.2); a[:, 15] = .4+.6*np.random.default_rng(i).random(len(a)); s.put(m, a, grow=lambda t: ease((t-3)/11.), u=dict(uSkin=(20., .2, .2, 0)))
    s.dust(900, 24, (.008, .022), (.6, 1., .8), .5, wind=(.10, .04, .06), h=12); s.N = [('17', 1.2)]; s.sc.overlay = OV.Overlay([OV.era(1., 8.5, '1.2', 'BILLION', .24)]); return s
