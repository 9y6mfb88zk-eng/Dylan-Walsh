"""Scenes 17-32: light, air, bodies, land, armour, flight, ambush, size."""
from shots_a import *
SHOTS = {}
def shot(f): SHOTS[f.__name__] = f; return f
lan = lambda: asset('lantern')
def lanterns(s, P, glow=(1.1, .16, 2.2, 5.), light=1., scale=.3):
    """P: [(pos(t), scale, phase, period)]; each animal also lights the water around it."""
    c, m = lan(); K = [OT.Lanternid(c, p, k, ph, T) for p, k, ph, T in P]
    for k in K: s.actor(k, m, ghost=glow)
    old = s.sc.lights; s.sc.lights = lambda t: (list(old(t)) if old else [])+[(*k.pos(t), .9*k.k, .22*light, .8*light, 1.15*light) for k in K[:14]]; return K
def drift(x, y, z, v, a=.3, seed=0): return lambda t: np.array([x+v[0]*t+a*math.sin(t*.37+seed), y+v[1]*t+a*math.cos(t*.31+seed*2), z+v[2]*t+a*.5*math.sin(t*.43+seed*3)])
def snapz(H, x, y): return float(np.ravel(H(np.array([float(x)]), np.array([float(y)]))[0])[0])

@shot
def s17():
    T_ = 6.5
    def H(x, y):
        x = np.asarray(x, float); y = np.asarray(y, float); r = np.hypot(x, y)+1.6*fbm(x/4, y/4, 4, seed=3); z = .9*smooth(5, 9, r)+.03*r+fbm(x/14, y/14, 4, seed=5)*.7+ridged(x/5, y/5, 4, seed=3)*.5*smooth(26, 8, r)-15*smooth(6.4, 3.6, r)+fbm(x/90, y/90, 3, seed=8)*6*smooth(30, 120, r); m, mk = T.mesa(x+500, y-300, 430, 130, 11); mk = mk*smooth(160, 300, r); return z*(1-mk)+m*mk, masks(x, np.clip(smooth(26, 7, r)*.95+mk*1.3, 0, 1), 0, smooth(.5, -.1, z)), .4*fbm(x/40, y/40, 2, seed=4)
    k = keys([(0, .5, -1.2, -11, .2, .9, 0), (2.6, .3, -1.0, -5.6, .2, 2.2, 1.5), (4.1, 0, -1.6, -.9, .2, 12, 3.0), (5.0, 0, -2.0, .8, .2, 30, 3.0), (6.5, 0, -2.4, 2.0, 0, 40, 3.6)])
    cam = lambda t: (lambda q: (q[:3], q[3:6], 62, .25*(1-ease(t/4.5))))(k(t))
    s = Shot('s17', T_, cam, 'rust', sun=(.12, .55, .62), pal='canyon', casc=(12, 50, 400)); s.terrain(H, clear=0, minsize=.5); rocks(s, 70, 90, .15, 1.2, near=5, extra=.3, dens=lambda x, y, z, sl, M: (z > .3)*1.)
    s.sc.water = dict(uWater=(0, .09, 1.5, .4), uWatA=(.45, .82, .80), uWatB=(.02, .12, .13)); s.sc.near = .08
    def dyn(t):
        z = cam(t)[0][2]; und = z < .0; b = math.exp(-max(t-4.35, 0)*2.2) if not und else 0.
        return dict(uUnder=(1., 0., .9, 1.) if und else (0., 0., 0., 1.), uUnderCol=(.010, .060, .070), uUnderAbs=(.10, .040, .034), uGrade=((1.3 if und else .95+1.5*b), 1.08, 1.04, .16), uVol=(.016, 24, .5, .5) if und else (0, 1, 0, 0), uVolTint=(.35, .9, .9))
    s.sc.dyn = dyn; r = np.random.default_rng(2); n = 420; p0 = np.column_stack([r.normal(0, 1.5, n), r.normal(0, 1.5, n), r.uniform(-15, -2, n)]); v = r.uniform(1.0, 2.0, n)
    def cells(t, eye, F): p = p0.copy(); p[:, 0] += .3*np.sin(t*1.3+p0[:, 1]*3); p[:, 1] += .3*np.cos(t*1.1+p0[:, 0]*3); p[:, 2] += v*t; a = smooth(-.1, -.6, p[:, 2]); return np.column_stack([p, np.full(n, .022)]), np.column_stack([np.tile([.7, 1.8, 1.6], (n, 1)), a*.9]), np.column_stack([0*a, 3+0*a, 0*a, 1+0*a])
    s.sprites(cells); s.N = [('18', .7)]; s.cues = [(4.3, 'splash')]; return s
@shot
def s18():
    T_ = 18.; H = SALT(1.); k = keys([(0, -4, -20, .75, -6, 2, -.3), (6, -2, -11, .85, 0, 12, .1), (12, 2, 1, 2.2, 6, 50, 2.5), (18, 5, 10, 6.5, 12, 110, 5)])
    cam = lambda t: (lambda q: (q[:3], q[3:6], 44))(k(t)); G = lambda t: .05+1.05*ease((t-2.2)/12.5)
    s = Shot('s18', T_, cam, 'rust', sun=(-.62, .60, .30), pal='salt', casc=(10, 50, 420), uFog=(.0011, .012, 0, 1.), uGrade=(.80, 1.14, 1.0, .14)); s.terrain(H, clear=.45, minsize=.5, u=dict(uVegA=(.004, .10, .16), uVegB=(.020, .27, .36))); s.sc.draws[0].ut = lambda t: dict(uVegK=float(G(t))); rocks(s, 60, 160, .05, .5, near=2)
    for i, m in enumerate(flora('mound')): a = FL.scatter(s.H, s.cam, T_, 90, seed=50+i, dmax=70, near=3, smin=.08, smax=.42, sink=.35, dens=lambda x, y, z, sl, M: (M[:, 1] > .5)*1.); a[:, 15] = .35+.6*np.random.default_rng(i).random(len(a)); s.put(m, a, u=dict(uSkin=(10., .35, .3, 0)), grow=lambda t: ease((t-5)/12.))
    s.sc.water = dict(uWater=(-.17, .012, 2.2, .8), uWatA=(.55, .88, .84), uWatB=(.02, .15, .14)); s.haze(10, (-60, 90, 20, 200), (-.3, .6), (6, 14), (.95, .80, .66), .10, (4, .3, 0), flat=.2); s.N = [('19', 1.3)]; s.sc.overlay = OV.Overlay([OV.era(1., 8.5, '1.9', 'BILLION', .38)]); return s
@shot
def s19():
    T_ = 11.; H = DUNES(0.); z = snapz(H, 30, -60); cam = move(T_, (30, -60, z+10), (38, -40, z+15), (70, 200, 56), (70, 200, 66), 56, 52)
    s = Shot('s19', T_, cam, 'rust', sun=(-.5, .75, .34), pal='dune', casc=(25, 100, 420)); s.terrain(H)
    def sky(t):
        u = ease((t-.8)/8.6); A, B = LIGHT['rust'], LIGHT['day']; f = lambda k: tuple(mix(np.array(A[k], float), np.array(B[k], float), u)); mid = 4*u*(1-u); zc = np.array(f('uZen'))+mid*np.array([.05, .02, .09]); return dict(uSunCol=f('uSunCol'), uZen=tuple(zc), uHor=tuple(np.array(f('uHor'))+mid*np.array([.05, .02, .06])), uGnd=f('uGnd'), uFog=f('uFog'), uCloud=(.50, .75, 1.05, 34.), uSun=norm((-.62+.05*t, .75, .30+.015*t)), uGrade=(.95, 1.12, 1.02, .11))
    s.sc.dyn = sky; s.haze(16, (-120, 190, -30, 240), (-.5, 1.5), (7, 18), (.95, .62, .38), .12, (22, 2, 0), flat=.25); s.N = [('20', 1.0)]; return s
def deep(T_, cam, name, **k):
    """flooded cavern with daylight shafts"""
    F, C = cavern(seed=3, ceil=17.); s = Shot(name, T_, cam, 'day', pal='cave', casc=(9, 28, 75)); uw(s, **dict(dict(uSun=norm((.16, -.10, 1)), uSunCol=(3.6, 4.9, 4.4), uUnder=(1, 17, .55, 1.), uUnderCol=(.014, .100, .122), uUnderAbs=(.080, .032, .028), uZen=(.02, .075, .085), uHor=(.015, .050, .060), uGnd=(.014, .045, .050), uVol=(.026, 46, .7, .45), uVolTint=(.35, .95, 1.), uGrade=(1.7, 1.10, 1.08, .24), uAmb=3.2), **k)); add_cavern(s, F, C, cut=44., u=dict(uVegA=(.03, .09, .09), uVegB=(.25, .12, .07))); s.sc.smdepth = 2.; return s
@shot
def s20():
    T_ = 10.; cam = move(T_, (-9, -3, 7.5), (-3, 8, 5.8), (5, 30, 3.5), (5, 34, 5.5), 52, 46); s = deep(T_, cam, 's20')
    r = np.random.default_rng(4); lanterns(s, [(drift(r.uniform(-7, 15), r.uniform(18, 46), r.uniform(2, 9), (r.uniform(-.2, .2), -.1, .10), .5, i), r.uniform(.45, .85), r.random(), r.uniform(2.2, 3.)) for i in range(13)], light=1.3)
    for i, m in enumerate(flora('mound')): s.put(m, FL.scatter(s.H, s.cam, T_, 60, seed=30+i, dmax=40, near=4, smin=.3, smax=1.4, sink=.25), u=dict(uSkin=(10., .35, .3, 0)))
    s.scat(flora('bulbs'), 80, dmax=30, near=3, smin=.6, smax=1.3, seed=8); s.dust(700, 30, (.012, .03), (.5, 1., .95), .5, wind=(.1, .05, .05), h=16); s.N = [('21', 1.1)]; s.sc.overlay = OV.Overlay([OV.era(.8, 8., '2.4', 'BILLION', .48)]); return s
@shot
def s21():
    T_ = 10.; k = keys([(0, 1.0, 8.6, 5.2, 3.6, 16, 6.4), (4, 2.0, 10.2, 5.6, 4.3, 16, 6.4), (10, 4.6, 12.0, 6.7, 4.6, 17, 6.5)]); cam = lambda t: (lambda q: (q[:3], q[3:6], 44))(k(t)); s = deep(T_, cam, 's21', uVol=(.022, 40, .7, .45), uDof=(4.6, 9., 26., 1.))
    lanterns(s, [(drift(3.9, 15.0, 5.9, (.06, .03, .07), .18, 1), .62, .1, 2.6), (drift(5.9, 17.5, 7.2, (-.03, 0, .06), .25, 2), .55, .5, 2.4), (drift(1.9, 19.0, 6.5, (.05, 0, .09), .25, 3), .6, .8, 2.8), (drift(7.8, 21.5, 5.6, (0, 0, .07), .3, 4), .6, .3, 2.5), (drift(3.8, 25, 8.2, (0, 0, .07), .3, 5), .7, .6, 2.9), (drift(.2, 14.8, 7.8, (.05, 0, .05), .2, 6), .36, .2, 1.9), (drift(9.5, 28, 7.4, (-.1, 0, .05), .3, 7), .7, .9, 2.9)], light=1.1)
    s.dust(700, 20, (.008, .02), (.5, 1., .95), .55, wind=(.08, .05, .05), h=14); s.N = [('22', .8)]; s.sc.overlay = OV.Overlay([OV.species(1.4, 8.6, 'Lanternid', 'Lanterna hexabrachia', '40 cm  /  filter feeder')]); return s
@shot
def s22():
    T_ = 9.; p = drift(4, 15, 6.2, (.02, 0, .05), .08, 1); c0 = lambda t: p(t)+np.array([1.55*math.sin(-.6+t*.10), -1.85*math.cos(-.6+t*.10), -1.05+.05*t]); cam = lambda t: (c0(t), p(t)+np.array([0, 0, -.62+.03*t]), 42-3*ease(t/9)); s = deep(T_, cam, 's22', uVol=(.022, 40, .7, .45), uDof=(2.4, 12., 26., 1.))
    lanterns(s, [(p, .62, .2, 2.7), (drift(6.0, 20., 7.0, (-.03, 0, .06), .25, 2), .6, .5, 2.4), (drift(1.0, 21.0, 5.6, (.05, 0, .09), .25, 3), .6, .8, 2.8)], light=1.0); s.dust(500, 12, (.005, .012), (.5, 1., .95), .5, wind=(.05, .03, .04), h=8); s.N = [('23', 1.0)]; return s
@shot
def s23():
    T_ = 11.5; F0, C = cavern(seed=3, ceil=17.)
    def F(x, y): z, M, tn = F0(x, y); M[:, 1] = (smooth(7.5, 5.5, z)*smooth(-.3, .3, fbm(np.asarray(x)/5, np.asarray(y)/5, 3, seed=6))*.9).ravel(); M[:, 2] = 0; return z, M, tn
    cam = move(T_, (-8, -4, 9.6), (-5, 2, 5.6), (5, 30, 6), (5, 30, 1.5), 52, 48); s = Shot('s23', T_, cam, 'day', pal='cave', casc=(10, 30, 75)); cave_env(s, 8., uVol=(.0085, 75, .8, .35), uZen=(.050, .065, .080), uHor=(.060, .066, .072), uGnd=(.03, .04, .042), uAmb=2.6, uGrade=(2.3, 1.08, 1.02, .22)); add_cavern(s, F, C, cut=44., u=dict(uVegA=(.010, .10, .10), uVegB=(.14, .20, .13))); s.sc.smdepth = 2.; s.sc.draws[0].ut = lambda t: dict(uVegK=float(1.-.55*ease((t-4)/8.)))
    wl = lambda t: 5.6-9.4*ease((t-.8)/10.2); s.sc.water = dict(uWater=lambda t: (wl(t), .035, 1.2, .34), uWatA=(.35, .74, .74), uWatB=(.008, .045, .052)); s.sc.lights = lambda t: [(4, 20, 3, 6.5, 3.0, 2.6, 2.1), (4, 20, 12.5, 5., 2.6, 2.3, 1.9), (-9, 34, 2.5, 5.5, .3, 1.1, 1.2), (17, 42, 3, 6, 1.5, 1.0, .6), (-10, 10, 8, 5, 1., .8, .6), (1, 38, 6, 6, 1.7, 1.5, 1.3)]
    for i, m in enumerate(flora('mound')): s.put(m, FL.scatter(s.H, s.cam, T_, 50, seed=30+i, dmax=45, near=4, smin=.3, smax=1.4, sink=.25, dens=lambda x, y, z, sl, M: (z < 5)*1.), u=dict(uSkin=(10., .35, .3, 0)))
    st = [stalactites(i) for i in range(3)]; r = np.random.default_rng(6); I = [[], [], []]
    for i in range(46): x, y = r.uniform(-22, 24), r.uniform(0, 62); z = snapz(C, x, y); z < 19 and np.hypot(x-4, y-20) > 6 and I[i % 3].append(FL.place(x, y, z+.3, r.uniform(.7, 1.7), r.uniform(0, 6)))
    for j in range(3): I[j] and s.put(st[j], np.concatenate(I[j]), u=dict(uSkin=(8., .2, .3, 0)))
    s.dust(500, 30, (.01, .025), (1., .9, .7), .4, wind=(.1, .05, -.05), h=18); s.N = [('24', 1.2)]; s.sc.overlay = OV.Overlay([OV.era(.8, 8.5, '3.0', 'BILLION', .60)]); return s
def shore_env(s): s.haze(16, (-9, 11, 14, 36), (-.3, .6), (1.6, 4.), (.45, .55, .70), .12, (.25, .1, .06), flat=.6)
@shot
def s24():
    T_ = 12.5; H = tidal(T_, None); p = Path([(-6, 3.2, 26.), (3.0, 1.2, 18.4), (8, -.6, 14.2), (14, -2.4, 9.6)]); g = lambda x, y: snapz(H, x, y)
    k = keys([(0, -4.6, 8.0, 1.5, 1.5, 22, .3), (6, -4.4, 8.4, 1.3, .6, 17, .3), (12.5, -4.9, 7.2, 1.25, -1.6, 11.3, .75)]); cam = lambda t: (lambda q: (q[:3], q[3:6], 40-8*ease(t/12)))(k(t))
    s = Shot('s24', T_, cam, 'night', sun=(.25, .80, .42), pal='canyon', casc=(7, 30, 300), uMoonA=(.25, .80, .30, .17), uMoonB=(-.5, 1, .55, .014), uMoonCol=(1.9, 1.7, 1.5), uMoonSun=(-.75, -.55, .35), uSunCol=(1.1, 1.5, 2.2), uCloud=(.28, .8, .7, 1), uGrade=(2.5, 1.08, 1.10, .24)); s.terrain(H, clear=.45, minsize=.5); rocks(s, 110, 90, .10, .9, near=2, extra=.2, clear=[(1.2, 18, 2), (-.6, 14.2, 2), (-2, 10.5, 2.2), (.4, 16, 2)])
    c, m = asset('shore'); w = s.actor(HX.Hexapod(c, p, s.g, .55, phase=.2, look=lambda t: (.1*math.sin(t*.8), .3*math.sin(t*.55), 0)), m, SK['shore']); s.feet = [(t, q, .2) for t, i, q in w.gait.events(0, T_)]
    def zt(t): return p.pos(t)
    s.sc.water = dict(uWater=(-.05, .035, 1.8, .55), uWatA=(.45, .82, .84), uWatB=(.02, .07, .10)); s.sc.rings = lambda t: [(*p.pos(t0), t-t0, .8) for t0 in np.arange(.5, 9, 1.1) if 0 < t-t0 < 5 and g(*p.pos(t0)) < .1][-8:]; s.sc.lights = lambda t: [(*p.pos(t), g(*p.pos(t))+.55, .55, .12, .75, .70)]
    for i, mm in enumerate(flora('mound')): s.put(mm, FL.scatter(s.H, s.cam, T_, 26, seed=30+i, dmax=30, near=3, smin=.15, smax=.6, sink=.3, clear=[(-.6, 14.2, 2), (-2, 10.5, 2), (1, 18, 2)]), u=dict(uSkin=(10., .35, .3, 0)))
    shore_env(s); s.dust(200, 30, (.008, .02), (.5, .8, 1.), .35, wind=(.2, .1, .05)); s.N = [('25', 1.6)]; return s
@shot
def s25():
    T_ = 11.5; H = tidal(T_, None, 14); p = Path([(-3, -3.0, 8.3), (4, .2, 9.4), (9, 3.0, 9.2), (15, 6.6, 7.6)]); p2 = Path([(-3, -8.2, 11.0), (15, 2.6, 11.4)])
    cam = lambda t: (lambda q, z: ((q[0]+1.5-.16*t, q[1]-2.7-.05*t, z+.62+.03*t), (q[0]+.15+.05*t, q[1], z+.34), 38, 0))(.5*p.pos(t)+.5*(p.pos(0)+(p.pos(T_)-p.pos(0))*t/T_), .5*(snapz(H, *p.pos(max(t-.8, 0)))+snapz(H, *p.pos(t+.8))))
    s = Shot('s25', T_, cam, 'dawn', sun=(.80, .30, .26), pal='canyon', casc=(4, 18, 300), uDof=(3.0, 8., 22., 1.)); s.terrain(H, clear=.35, minsize=.4); s.sc.near = .05; path = [(x, y, .9) for x, y in [p.pos(t) for t in np.linspace(-2, 13, 14)]]; rocks(s, 130, 60, .05, .6, near=1.2, extra=.3, clear=path)
    c, m = asset('shore'); w = s.actor(HX.Hexapod(c, p, s.g, .50, phase=.2, look=lambda t: (.12*math.sin(t*.9), .35*math.sin(t*.6), 0)), m, SK['shore']); s.feet = [(t, q, .2) for t, i, q in w.gait.events(0, T_)]; s.actor(HX.Hexapod(c, p2, s.g, .44, phase=.7, look=lambda t: (.1*math.sin(t), .3*math.sin(t*.7+2), 0)), m, SK['shore']); s.sc.water = dict(uWater=(-.05, .03, 1.8, .55), uWatA=(.45, .82, .84), uWatB=(.02, .09, .11))
    for i, mm in enumerate(flora('mound')): s.put(mm, FL.scatter(s.H, s.cam, T_, 40, seed=30+i, dmax=24, near=1.5, smin=.08, smax=.4, sink=.3, clear=path), u=dict(uSkin=(10., .35, .3, 0)))
    s.dust(300, 16, (.004, .010), (1., .75, .55), .5, wind=(.3, .1, .05), h=6); s.N = [('26', .9)]; s.sc.overlay = OV.Overlay([OV.species(1.2, 9.4, 'Shorewalker', 'Littoripes pallium', '1 metre  /  first on land', False)]); return s
@shot
def s26():
    T_ = 11.; H = oasis([(4, 20, 9), (-10, 32, 7)], .75, seed=6, rim=.8); cam = move(T_, (-6.5, -2, 3.2), (-3, -4, 5.4), (1.5, 14, 3.4), (1.5, 16, 5.6), 46, 46)
    s = Shot('s26', T_, cam, 'day', pal='soil', casc=(14, 60, 400)); s.terrain(H); G = lambda t: ease((t-.3)/9.4); s.sc.draws[0].ut = lambda t: dict(uVegK=float(.15+.95*ease(t/10.)))
    def sky(t):
        u = (t/T_*2.2+.08) % 1; el = math.sin(2*math.pi*u); az = 2*math.pi*u; d = smooth(-.42, .50, el); A, B = LIGHT['night'], LIGHT['gold']; f = lambda k: tuple(mix(np.array(A[k], float), np.array(B[k], float), d)); up = el if el > 0 else -el; fade = smooth(0., .42, abs(el)); return dict(uSun=norm((-math.cos(az)*.9*(1 if el > 0 else -1), .45, up*.9+.05)), uSunCol=tuple(np.array(f('uSunCol'))*fade), uZen=f('uZen'), uHor=f('uHor'), uGnd=f('uGnd'), uFog=f('uFog'), uStars=float(1-d), uCloud=(.45, .8, 1., 30.), uGrade=(2.9-2.0*d, 1.1, 1.05, .15), uVol=(0, 1, 0, 0))
    s.sc.dyn = sky; s.sc.water = dict(uWater=(0, .05, 1.6, .42), uWatA=(.45, .86, .84), uWatB=(.02, .16, .17)); tr = [(0, 13.0, 1.25, .0), (-6.5, 15.5, 1.0, .12), (6.8, 12.5, .95, .2), (11.5, 24, 1.2, .1), (-15, 27, 1.3, .3), (-3.2, 9.2, .6, .35), (16, 17, 1.1, .3)]
    for j, m in enumerate(flora('cistern')):
        a = [FL.place(x, y, s.g(x, y)-.05, k, i*2.1) for i, (x, y, k, d) in enumerate(tr) if i % 3 == j]; 
        for q, d in zip(a, [d for i, (*_, d) in enumerate(tr) if i % 3 == j]): q[:, 15] = d
        s.put(m, np.concatenate(a), u=dict(uSkin=(9., .3, .2, 0)), grow=G)
    for fl, n, sd in (('grass', 2600, 1), ('coil', 30, 3), ('sail', 20, 4), ('reed', 160, 5)):
        for i, m in enumerate(flora(fl)): a = FL.scatter(s.H, s.cam, T_, n//len(flora(fl)), seed=sd*10+i, dmax=60, smin=.6, smax=1.3, near=4 if fl != 'grass' else .5, dens=(lambda x, y, z, sl, M: smooth(.2, .6, M[:, 1])*(z > .1)) if fl != 'reed' else (lambda x, y, z, sl, M: smooth(3.5, .2, np.abs(z-.15)*6)), clear=[(0, 13, 1.5)]); a[:, 15] = .45*np.random.default_rng(i).random(len(a))+.1; s.put(m, a, grow=G, casc=1 if fl == 'grass' else 3)
    rocks(s, 60, 90, .15, 1., near=4, extra=.5); s.N = [('27', 1.0)]; return s
@shot
def s27():
    from tree import lineage
    T_ = 10.; cam = move(T_, (-.15, -2.1, .9), (.15, -2.2, .95), (-.1, 0, 1.42), (.1, 0, 1.45), 46, 44); s = orbit('s27', T_, cam, lambda t: dict(uPl=(.5, .9, 0, 2.2+.01*t), uRoutes=.5, uMoonP=(0, 0, 0, 0), uNight=0.)); s.sc.env.update(uSun=norm((-.25, .55, .62)), uGrade=(.50, 1.05, 1., .2)); s.N = [('28', 1.2)]; s.sc.overlay = OV.Overlay([OV.Item(.3, 9.9, lineage, True)]); return s
def crust(s, T_, n=70, seed=30, clear=(), smax=.9):
    for i, m in enumerate(flora('mound')): s.put(m, FL.scatter(s.H, s.cam, T_, n, seed=seed+i, dmax=60, near=3, smin=.15, smax=smax, sink=.3, clear=clear, dens=lambda x, y, z, sl, M: smooth(.15, .6, M[:, 1])*(z > .05)), u=dict(uSkin=(10., .35, .3, 0)))
@shot
def s28():
    T_ = 14.; H = oasis([(7, 40, 13)], .95, seed=8); p = Path([(-4, -4.6, 7.8), (6, .2, 8.6), (16, 4.4, 9.6)]); pos = lambda t: p.pos(t)
    k = keys([(0, 1.4, 2.6, 1.0, -1.6, 8.0, .85), (7, 3.9, 3.4, 1.35, .9, 8.8, .9), (14, 6.0, 2.2, 2.3, 3.0, 11, 1.4)]); cam = lambda t: (lambda q: (q[:3]+np.array([0, 0, snapz(H, q[0], q[1])*1.0]), q[3:6]+np.array([0, 0, 2.3]), 40))(k(t))
    s = Shot('s28', T_, cam, 'day', sun=(-.62, .30, .44), pal='soil', casc=(8, 35, 400), uDof=(6.2, 5., 14., 1.), **MOONS); s.terrain(H, minsize=.5); s.sc.water = dict(uWater=(0, .05, 1.6, .42), uWatA=(.45, .86, .84), uWatB=(.02, .16, .17)); cl = [(x, y, 1.9) for x, y in [pos(t) for t in np.linspace(-2, 16, 10)]]
    c, m = asset('tessel'); v = s.actor(HX.Hexapod(c, p, s.g, 1.15, look=lambda t: (-.42-.10*math.sin(t*1.1), .16*math.sin(t*.7), .5+.5*math.sin(t*3.2))), m, SK['tessel']); s.steps(v.gait, .22, t0=-2, n=4, a=.3); cl2 = [(-11, 17, 2), (-6, 20, 2), (9, 17, 2), (14, 22, 2)]
    for i, (x, y, dx, dy, k_) in enumerate(((-11, 16, .32, .10, 1.), (-4, 21, -.28, -.05, 1.1), (10, 17, .30, .12, .95), (15, 23, -.3, .1, 1.05), (2, 15, .30, 0, .5))): s.actor(HX.Hexapod(asset('tessello')[0], Path([(-3, x-3*dx, y-3*dy), (16, x+16*dx, y+16*dy)]), s.g, k_, phase=i*.29, look=lambda t, i=i: (-.40-.1*math.sin(t*1.1+i), .2*math.sin(t*.6+i), 0)), asset('tessello')[1], SK['tessel'])
    crust(s, T_, 90, clear=cl); s.scat(flora('grass'), 2400, dens=lambda x, y, z, sl, M: smooth(.5, .9, M[:, 1])*(z > .05)*(fbm(x/5, y/5, 3, seed=3) > .05), dmax=40, smin=.35, smax=.8, seed=4, casc=1); s.scat(flora('bulbs'), 50, dens=lambda x, y, z, sl, M: (M[:, 1] > .3)*1., dmax=40, near=3, smin=.5, smax=1., seed=6, clear=cl); s.scat(flora('cistern'), 14, dens=lambda x, y, z, sl, M: (z > .4)*(M[:, 1] > .2), dmax=120, near=16, smin=.7, smax=1.3, seed=7, u=dict(uSkin=(9., .3, .2, 0)), clear=cl); rocks(s, 70, 90, .1, .9, near=2.5, extra=.6, clear=cl); s.dust(300, 30, (.008, .02), (1., .85, .6), .4); s.N = [('29', .9)]
    s.sc.overlay = OV.Overlay([OV.species(2.6, 11.5, 'Tessel', 'Testudes symbiotica', '2.2 metres  /  armoured grazer'), OV.era(.3, 2.3, '3.6', 'BILLION', .72)] if False else [OV.era(.6, 5.4, '3.6', 'BILLION', .72), OV.species(5.6, 12.6, 'Tessel', 'Testudes symbiotica', '2.2 metres  /  armoured grazer')]); return s
@shot
def s29():
    T_ = 8.5; H = oasis([(-30, 60, 13)], .55, seed=9); v0 = .62; L = lambda t, dx, dy: (-4+dx+v0*t, 9+dy+.08*t); P = lambda dx, dy, w=0, sd=0: Path([(tt, L(tt, dx, dy)[0]+w*math.sin(tt*.8+sd), L(tt, dx, dy)[1]+w*math.cos(tt*.7+sd)) for tt in np.linspace(-3, 12, 9)])
    cam = lambda t: (lambda x: ((x-.3+.15*t, 5.9-.1*t, snapz(H, x, 6)+.62), (x-.55+.05*t, 9.2, snapz(H, x, 9)+.62), 40))(-4+v0*t)
    s = Shot('s29', T_, cam, 'day', sun=(-.50, .55, .52), pal='soil', casc=(6, 30, 400), uDof=(3.6, 7., 16., 1.)); s.terrain(H, clear=.3, minsize=.4); c, m = asset('tessel'); a = s.actor(HX.Hexapod(c, P(.6, .9), s.g, 1.25, look=lambda t: (-.15, .1*math.sin(t*.7), 0)), m, SK['tessel']); s.steps(a.gait, .25, t0=-2, n=4, a=.35)
    for i, (dx, dy, k) in enumerate(((-1.7, .25, .30), (-2.5, 1.0, .27), (-.5, -.35, .28), (-3.2, .2, .25))): s.actor(HX.Hexapod(c, P(dx, dy, .12, i*2), s.g, k, phase=i*.31, period=.62, look=lambda t, i=i: (.10+.1*math.sin(t*1.9+i), .35*math.sin(t*1.3+i*2), 0)), m, SK['tessel'])
    cl = [(x, y, 2.3) for x, y in [L(t, 0, .6) for t in np.linspace(-6, 10, 14)]]; crust(s, T_, 30, clear=cl); rocks(s, 90, 80, .05, .7, near=1.5, extra=.7, clear=cl); s.scat(flora('grass'), 700, dens=lambda x, y, z, sl, M: smooth(.2, .6, M[:, 1])*(fbm(x/4, y/4, 3, seed=3) > .1), dmax=35, smin=.3, smax=.7, seed=4, casc=1, clear=cl); s.haze(6, (-50, 50, 25, 90), (-.3, .6), (5, 12), (.95, .75, .5), .12, (2, .2, 0), flat=.25); s.dust(300, 20, (.006, .014), (1., .85, .6), .4); s.N = [('30', 1.0)]; return s
@shot
def s30():
    T_ = 14.5; H = CAN(.55, True); v = 7.2
    def ctr(t): y = -60+v*t; return np.array([H.c(y+10)*.55+H.c(y+60)*.45, y, 40+88*ease((t-.8)/12.)])
    cc = np.array([ctr(t) for t in np.linspace(-2, 18, 81)]); from scipy.ndimage import gaussian_filter1d; cc = gaussian_filter1d(cc, 5, axis=0, mode='nearest'); cs = PchipInterpolator(np.linspace(-2, 18, 81), cc)
    def cam(t): q = cs(t); a = -.35+.95*ease(t/13.); e = q+np.array([11*math.sin(a), -12.5*math.cos(a), 2.6-3.2*ease(t/12.)]); return e, q+np.array([0, 7, 1.2+2.*ease(t/12.)]), 50, .08*math.sin(t*.3)
    s = Shot('s30', T_, cam, 'dawn', sun=(.72, .58, .17), pal='canyon', casc=(25, 120, 520), uVol=(.0011, 320, .5, .6), **dict(uMoonA=(-.5, 1, .30, .07))); s.terrain(H, clear=3.); c, m = asset('kite'); cl, ml = asset('kitelo')
    off = [(0, 0, 0, 1.35), (-5.5, 6, 1.6, 1.25), (5.2, 9, -1.2, 1.2), (-9.5, 15, 3.5, 1.3), (9, 20, 3.0, 1.2), (1, 25, 5.5, 1.3), (-16, 30, 2, 1.2), (15, 34, 7, 1.3), (-5, 42, 9, 1.2)]
    for i, (dx, dy, dz, k) in enumerate(off): hi = i < 4; s.actor(OT.Kite(c if hi else cl, (lambda t, dx=dx, dy=dy, dz=dz, i=i: cs(min(t, 17.9))+np.array([dx+1.1*math.sin(t*.5+i*1.7), dy+1.6*math.sin(t*.37+i), dz+.7*math.sin(t*.8+i*2.3)])), k, (lambda t, i=i: .12+.85*smooth(6.5, 1.0, t)*(.8+.2*math.sin(t+i))+.35*smooth(.5, 1, math.sin(t*.55+i*1.9))), i*.27), m if hi else ml, SK['kite'])
    s.scat(flora('cistern'), 60, dens=lambda x, y, z, sl, M: (M[:, 1] > .4)*(sl < .5), dmax=320, near=20, smin=.8, smax=1.6, seed=2, u=dict(uSkin=(9., .3, .2, 0))); rocks(s, 240, 260, .2, 2.4, near=8, dens=lambda x, y, z, sl, M: (sl < .7)*1.); s.sc.water = dict(uWater=(-.9, .05, .9, .4), uWatA=(.45, .86, .84), uWatB=(.02, .14, .15)); s.haze(12, (-80, 80, 0, 260), (2, 16), (16, 36), (.95, .62, .5), .12, (1, 2, 0))
    s.N = [('31', 2.0)]; s.sc.overlay = OV.Overlay([OV.species(3.2, 11.5, 'Veilkite', 'Velivolans matutina', '5 metre wingspan  /  glider')]); return s
@shot
def s31():
    T_ = 17.5; H = lambda x, y: (lambda z, M, tn: (z*.22, M, tn))(*DUNES(0.)(x, y)); D = DUNES(0.); SN = 13.1
    def H(x, y): z, M, tn = D(x, y); return z*.20+.02*fbm(np.asarray(x)*1.2, np.asarray(y)*1.2, 3, seed=3), M, tn
    o = np.array([0, 6., snapz(H, 0, 6)]); k = keys([(0, 3.4, .6, 2.2, 0, 6, .9), (6, 1.9, 1.6, 1.15, 0, 6, .55), (11, .2, 1.6, .85, .1, 6, .42), (17.5, -.9, 1.9, 1.05, .05, 6, .40)]); cam = lambda t: (lambda q: (q[:3]+np.array([0, 0, o[2]]), q[3:6]+np.array([0, 0, o[2]]), 42-5*ease((t-3)/9)))(k(t))
    op = lambda t: 1.0 if t < SN else float(max(-.15, 1-1.2*ease((t-SN)/.17)))-.12*float(ease((t-SN-.9)/2.5))
    s = Shot('s31', T_, cam, 'day', sun=(-.48, .62, .42), pal='dune', casc=(4, 18, 300), uDof=(4.4, 7., 18., 1.), uAOr=.5, **MOONS); s.terrain(H, clear=.3, minsize=.4); s.sc.near = .05; c, m = asset('rose'); R = s.actor(OT.Sandrose(c, o, op, 1.0, .4), m, SK['rose'])
    sh, sm = asset('shore'); p = Path([(-2, 7.5, 9.4), (4, 4.6, 7.9), (9.5, 2.0, 6.55), (11.2, 1.55, 6.35), (12.2, 1.25, 6.22), (13.2, .72, 6.08), (18, .1, 6.0)]); w = s.actor(HX.Hexapod(sh, p, lambda x, y: s.g(x, y)+.10*max(0, 1-math.hypot(x, y-6)/1.1), .17, period=.5, look=lambda t: (.12*math.sin(t*1.7), .4*math.sin(t*1.1), 0)), sm, SK['shore'], vis=(-1, SN+.13))
    s.feet = [(t, q, .06) for t, i, q in w.gait.events(0, SN)]; r = np.random.default_rng(7); n = 420; a = r.uniform(0, 6.28, n); v = np.column_stack([np.cos(a)*r.uniform(.6, 2.6, n), np.sin(a)*r.uniform(.6, 2.6, n), r.uniform(1.2, 4.4, n)]); q0 = o+np.column_stack([np.cos(a), np.sin(a), 0*a])*r.uniform(.5, 1.25, (n, 1)); ss_ = r.uniform(.015, .10, n)
    def burst(t, eye, F):
        x = t-SN-.03
        if not 0 < x < 3: return None
        d = (1-np.exp(-1.6*x))/1.6; p = q0+v*d+np.array([.25*x*x, 0, 0]); p[:, 2] -= 2.4*x*x*(ss_ < .05)+.35*x*x; al = np.where(ss_ < .05, 1., .45)*smooth(2.9, .6, x)*(p[:, 2] > o[2]-.1); return np.column_stack([p, ss_*(1+np.where(ss_ < .05, 0, 4.5*x))]), np.column_stack([np.tile([.80, .46, .22], (n, 1)), al]), np.column_stack([a, .1+0*a, 1+0*a, 1+0*a])
    s.sprites(burst); cl = [(0, 6, 1.9)]+[(x, y, .5) for x, y in [p.pos(t) for t in np.linspace(-2, 12, 10)]]; rocks(s, 60, 50, .03, .35, near=1., extra=.8, clear=cl); s.scat(flora('grass'), 60, dmax=26, near=4, smin=.3, smax=.6, seed=9, clear=cl); s.dust(260, 16, (.004, .010), (1., .85, .6), .5, h=6); s.haze(6, (-50, 50, 25, 90), (-.3, .6), (5, 12), (.95, .75, .5), .12, (2, .2, 0), flat=.25)
    s.N = [('32', .8), ('33', 5.0), ('34', 10.6)]; s.cues = [(SN, 'snap')]; s.sc.overlay = OV.Overlay([OV.species(14.2, 17.3, 'Sandrose', 'Rosa fallax', '2.4 metres  /  buried ambusher')]); return s
@shot
def s32():
    T_ = 9.5; H = oasis([(20, 70, 15), (-25, 90, 18)], .85, seed=5); p = Path([(-3, -2, 9.5), (14, 15, 11.5)]); p2 = Path([(-3, -16, 24), (14, 2, 26)]); p3 = Path([(-3, 2, 38), (14, 20, 40)]); p4 = Path([(-3, -24, 52), (14, -6, 55)])
    k = keys([(0, 3.2, .5, .85, 3.0, 10, 1.3), (3.5, 2.6, -1.0, 1.1, 3.4, 10, 2.6), (9.5, .8, -8.5, 2.7, 6.0, 14, 5.9)]); cam = lambda t: (lambda q: (q[:3]+np.array([0, 0, 2.2]), q[3:6]+np.array([0, 0, 2.2]), 50))(k(t))
    s = Shot('s32', T_, cam, 'dawn', sun=(-.30, .86, .20), pal='soil', casc=(16, 70, 420), uFog=(.0042, .030, 0, 1.2), uVol=(.0028, 150, .5, .72), uMoonA=(.5, 1, .34, .08)); s.terrain(H, minsize=.6); c, m = asset('vault'); cl_, ml = asset('vaultlo'); s.sc.water = dict(uWater=(0, .05, 1.6, .42), uWatA=(.45, .86, .84), uWatB=(.02, .16, .17))
    v = s.actor(VB.Vaultback(c, p, s.g, look=lambda t: (-.10, -.15*smooth(4, 8, t), 0)), m, SK['vault']); s.steps(v.gait, 1.1, t0=-3, n=7, a=.5, col=(.62, .40, .24)); cl = [(x, y, 4) for x, y in [p.pos(t) for t in np.linspace(-4, 12, 9)]]
    for i, (q, k_) in enumerate(((p2, 1.05), (p3, .95), (p4, 1.1))): u = s.actor(VB.Vaultback(cl_, q, s.g, k_, phase=.3*i+.2), ml, SK['vault']); s.steps(u.gait, 1.1, t0=-3, n=4, a=.35, col=(.62, .40, .24))
    s.scat(flora('grass'), 4200, dens=lambda x, y, z, sl, M: smooth(.25, .8, M[:, 1])*(z > .05), dmax=55, smin=.5, smax=1.2, seed=1, casc=1); s.scat(flora('cistern'), 20, dens=lambda x, y, z, sl, M: (z > .5)*(M[:, 1] > .2)*.6, dmax=160, near=18, smin=.7, smax=1.5, seed=3, u=dict(uSkin=(9., .3, .2, 0)), clear=cl); s.scat(flora('coil'), 30, dens=lambda x, y, z, sl, M: (M[:, 1] > .3), dmax=70, near=6, smin=.5, smax=1.1, seed=5, clear=cl); rocks(s, 70, 110, .15, 1.1, near=4, extra=.6, clear=cl)
    s.dust(600, 50, (.010, .03), (1., .75, .5), .55); s.haze(12, (-60, 70, 15, 110), (.5, 3), (9, 20), (.95, .62, .42), .13, (1.4, .2, 0)); s.N = [('35', 1.6)]; s.sc.overlay = OV.Overlay([OV.era(4.6, 9.3, '4.1', 'BILLION', .82)]); return s
