"""Studio portraits of every species -> CREATURES/portraits/*.png (catalogue + the family-tree graphic). python portraits.py [name ...]"""
import sys; from shots_a import *; from engine.renderer import Renderer; import cv2
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../CREATURES/portraits/'); os.makedirs(OUT, exist_ok=True)
FLAT = lambda x, y: (0*np.asarray(x, float)+.02*fbm(np.asarray(x)/2., np.asarray(y)/2., 3, seed=2), masks(x, .2), 0*x); still = Path([(0, 0, 0), (1, .001, 0)])
def studio(cam, uw_=False, r=6.):
    s = Shot('p', 1., cam, 'day', sun=(.45, -.62, .58), pal='soil', casc=(r, r*4, r*20), uSunCol=(9, 7.6, 6.2), uZen=(.035, .085, .10), uHor=(.040, .105, .115), uGnd=(.03, .035, .035), uFog=(.05/r*3, .0, 0, .2), uCloud=(0, 1, 1, 1), uGrade=(.95, 1.08, 1.06, .16), uLight2=(-.5, .7, .3), uLight2C=(.5, 1.1, 1.2), uMoonA=(0, 0, 0, 0), uMoonB=(0, 0, 0, 0))
    if uw_: uw(s, uUnder=(1, 9, .8, 1.), uUnderCol=(.010, .055, .066), uSunCol=(1.6, 2.1, 2.))
    else: s.terrain(FLAT, clear=0, u=dict(uSandA=(.05, .065, .066), uSandB=(.09, .11, .11)))
    s.sc.near = .03; return s
def walker(a, k, e, tgt, f=30, sk=None, cls=None, **kw):
    c, m = asset(a); s = studio(lambda t: (e, tgt, f), r=np.linalg.norm(e)*1.2); s.actor((cls or HX.Hexapod)(c, still, s.g, k, **kw), m, sk); return s
def ghosty(f): s = studio(lambda t: f[1:], True); f[0](s); return s
def prim(s): c, gm, sm = MI.primoria(); a = MI.Swimmer(c, lambda t: np.array([.4*t, 0, 0.]), 1., .2); s.actor(a, gm, ghost=(1.15, .2, 2.6, 0)); s.actor(a, sm)
def lanp(s): c, m = asset('lantern'); s.actor(OT.Lanternid(c, lambda t: np.array([0, 0, .03*t]), 1., .1), m, ghost=(1.1, .16, 2.2, 5.)); s.sc.near = .05
def plant(n, i, e, tgt, f=30):
    s = studio(lambda t: (e, tgt, f), r=np.linalg.norm(e)*1.2); s.put(flora(n)[i], FL.place(0, 0, 0, 1, .4), u=dict(uSkin=(12., .3, .2, 0))); return s
V = lambda name: dict(
    primoria=lambda: ghosty((prim, (.0, -5.0, .6), (-.35, 0, 0), 42)), lanternid=lambda: ghosty((lanp, (1.6, -7.4, .2), (0, 0, -.9), 36)),
    shorewalker=lambda: walker('shore', 1., (3.0, -3.3, 1.9), (.05, 0, .45), 32, SK['shore']), tessel=lambda: walker('tessel', 1., (3.3, -3.7, 1.6), (-.02, 0, .42), 32, SK['tessel'], look=lambda t: (.05, -.25, 0)),
    veilkite=lambda: (lambda c, m, s: (s.actor(OT.Kite(c, lambda t: np.array([6.*t, 0, 2.5]), 1., lambda t: .15, .1), m, SK['kite']), s)[1])(*asset('kite'), studio(lambda t: ((6*t+4.2, -5.0, 4.9), (6*t-.2, 0, 2.5), 42), r=9)),
    sandrose=lambda: walker_rose(), vaultback=lambda: walker('vault', 1., (18., -27., 6.5), (1.1, 0, 4.9), 34, SK['vault'], VB.Vaultback, look=lambda t: (-.05, -.2, 0)), vaultback_garden=lambda: walker('garden', 1., (18., -27., 7.5), (1.1, 0, 5.2), 34, SK['vault'], VB.Vaultback, look=lambda t: (-.05, -.2, 0)),
    skerrow=lambda: walker('skerrow', 1., (4.9, -6.5, 2.4), (-.25, 0, 1.45), 32, SK['skerrow'], look=lambda t: (.05, -.35, .25)), cistern=lambda: plant('cistern', 0, (9, -12, 4.5), (0, 0, 3.2), 34), sailfan=lambda: plant('sail', 0, (3.2, -4.2, 1.9), (0, 0, .95), 36), coilfrond=lambda: plant('coil', 0, (2.4, -3.2, 1.6), (0, 0, .75), 36), glowbulb=lambda: plant('bulbs', 0, (1.0, -1.3, .8), (0, 0, .25), 36))[name]()
def walker_rose(): c, m = asset('rose'); s = studio(lambda t: ((2.9, -3.2, 2.5), (0, 0, .30), 40), r=4); s.actor(OT.Sandrose(c, (0, 0, 0), lambda t: 1., 1.0, .3), m, SK['rose']); return s
NAMES = ['primoria', 'lanternid', 'shorewalker', 'tessel', 'veilkite', 'sandrose', 'vaultback', 'vaultback_garden', 'skerrow', 'cistern', 'sailfan', 'coilfrond', 'glowbulb']
if __name__ == '__main__':
    r = Renderer(1440, 1080)
    for n in sys.argv[1:] or NAMES:
        s = V(n); r.reset()
        for i in range(10): f = r.frame(s.sc, .5-(9-i)/24)
        cv2.imwrite(OUT+n+'.png', f[..., ::-1]); print(n, flush=True)
