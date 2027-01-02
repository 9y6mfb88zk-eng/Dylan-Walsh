"""Thumbnails. A, B: film look. C: illustrated look. python thumbs.py A B C [--fast]  ->  THUMBNAILS/concept_X_plate.png + finished 1280x720"""
import sys, math, copy, numpy as np; from shots_c import *; from engine.renderer import Renderer; from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT = '../../THUMBNAILS/'; FONT = '../../BRAND/fonts/Jost-Medium.ttf'
def A():
    """one giant, one great moon, a garden on its back"""
    H = oasis([(30, 70, 14)], 1., seed=2); T_ = 4; gz = snapz(H, 3, -6.5); cam = lambda t: ((3.2, -6.5, gz+1.1), (2.3, 12, snapz(H, 0, 12)+5.35), 64)
    s = Shot('tA', T_, cam, 'gold', sun=(.80, -.42, .34), pal='soil', uMoonA=(.27, 1, .62, .25), uMoonB=(-.62, 1, .62, .012), uMoonCol=(1.9, 1.75, 1.6), uMoonSun=(.72, -.60, .30), uZen=(.020, .12, .26), uHor=(.22, .38, .46), uCloud=(.22, .9, .8, 1), uGrade=(1.05, 1.12, 1.24, .12), uVig=.35, uFog=(.0006, .01, 0, 1)); s.terrain(H)
    c, m = asset('garden'); s.actor(VB.Vaultback(c, Path([(0, -3.3, 10.5), (40, 20, 3)]), s.g, look=lambda t: (-.02, -.50, .25), phase=.15), m, SK['vault'])
    lush(s, H, 6500, 6, 40, 70, 40, 380, 30, clear=[(x, y, 4.6) for x in range(-10, 18, 4) for y in (-5, -1, 3, 7, 11, 14)], seed=3); s.dust(500, 40, (.012, .035), (1., .8, .5), .5); return s, 1.5
def B():
    """face to face with the hunter"""
    H = lambda x, y: (lambda z, M, tn: (z*.1, M, tn))(*DUNES(.5)(x, y)); T_ = 4; p = Path([(0, -1, 8), (40, 20, 7)]); z = snapz(H, 0, 8); cam = lambda t: ((2.9, 4.1, z+.75), (.55, 8, z+1.50), 47)
    s = Shot('tB', T_, cam, 'gold', sun=(.80, -.50, .30), pal='dune', casc=(6, 30, 400), uDof=(4.9, 4., 14., 1.), uMoonA=(-.25, 1, .36, .20), uMoonCol=(1.9, 1.75, 1.6), uMoonSun=(.72, -.6, .3), uZen=(.02, .11, .25), uHor=(.24, .36, .42), uRim=(.6, 0, 0, 0), uVol=(.0001, 200, .4, .6), uGrade=(1.0, 1.15, 1.25, .12), uVig=.35); s.terrain(H, clear=.3)
    hunter(s, p, 1., phase=.3, look=lambda t: (-.18, -.25, .8), arms=lambda t: .5); s.scat(flora('grass'), 900, dmax=60, near=5, smin=.5, smax=1.2, seed=3); s.dust(400, 20, (.006, .015), (1., .7, .4), .6); return s, 1.5
def giant(off, look, fov=50, aim=(0,0,0), sun=(.35,-.75,.5), eye=1.9, face=.79, **env):
    """off: camera position relative to the head (x fwd of body, y left, z up)"""
    H=oasis([(4,4,26)],1.,seed=2); c,mv=asset('vault'); m0=VB.garden(c,mv,flora,3,260,grown=1.35,trees=10); m=copy.copy(m0); m.pos=m0.pos.copy()
    for e,r0 in ((np.array((8.78,.735,11.83)),.115),(np.array((8.78,-.735,11.83)),.115),(np.array((8.98,.345,11.63)),.07),(np.array((8.98,-.345,11.63)),.07)):
        d=np.linalg.norm(m.pos-e,axis=1); k=np.abs(d-r0)<r0*.02; k&=m.ext[:,1]<.12; m.pos[k]=e+(m.pos[k]-e)*eye
    u=np.array([math.cos(face),math.sin(face)]); g=lambda x,y:snapz(H,x,y); cap={}; old=c.skin
    def sk(PA,PB,PU,scale=1): cap['h']=(PA[c.N if hasattr(c,'N') else c.names['hd']]).copy(); return old(PA,PB,PU,scale=scale)
    v=VB.Vaultback(c,Path([(0,0,0),(40,40*u[0],40*u[1])]),g,look=lambda t:look,phase=.15); c.skin=sk; v.bones(1.5); c.skin=old; h=cap['h']; L=np.array([-u[1],u[0]])
    w=lambda o:h+np.array([*(u*o[0]+L*o[1]),o[2]])
    s=Shot('tC',4,lambda t:(w(off),w(aim),fov),'gold',sun=sun,pal='soil',casc=(14,60,420),**{**dict(uVig=.2,uGrade=(1.15,1.12,1.3,.12),uMoonA=(-.9,1,.5,.0001),uMoonB=(-.62,1,.62,.0001),uZen=(.03,.12,.34),uHor=(.45,.36,.42),uFog=(.0006,.01,0,1)),**env})
    s.terrain(H,clear=.0); s.sc.water=dict(uWater=(.3,.10,1.3,3.),uWatA=(.10,.72,.74),uWatB=(.03,.62,.72)); s.actor(v,m,SK['vault']); return s,1.5
def C(r, n):
    """illustrated: the giant drinks, its garden on its back, the living planet above (eyes enlarged for this picture only)"""
    import thumb_paint as TP; from shots_a import orbit
    s, t = giant((2.5, -3.5, -.1), (-1.0, -.22, .22), 68, (-1.45, .35, -.05), sun=(.72, -.22, .42), uCloud=(.16, .9, .5, 1), uZen=(.010, .10, .34), uHor=(.34, .42, .50), uRim=(.9, 0, 0, 0), uGrade=(1.12, 1.14, 1.22, .14)); r.reset()
    for i in range(n): im = r.frame(s.sc, t)
    H, W = im.shape[:2]; sky = np.frombuffer(r.dep.read(alignment=1), 'f4').reshape(H, W)[::-1] >= .9999999; im = im[..., :3].copy()
    p = orbit('pl', 4, lambda t: ((-2.2, 2.1, .6), (0, 0, 0), 44), lambda t: dict(uPl=(1., 1., 0., .9), uRoutes=0., uMoonP=(0, 0, 0, 0), uNight=0.)); p.sc.env.update(uSun=norm((-.9, -.05, .45)), uStars=0., uVig=0.); r.reset()
    for i in range(n): pm = r.frame(p.sc, 1.)
    TP.compose(im, sky, pm[..., :3].copy(), OUT+'concept_C.png')
def finish(k, im):
    q = Image.fromarray(im).resize((1280, 720), Image.LANCZOS); d = Image.new('L', q.size, 0); w = ImageDraw.Draw(d); big, small = ImageFont.truetype(FONT, 168), ImageFont.truetype(FONT, 74)
    L = [((44, 556), '5 BILLION YEARS', ImageFont.truetype(FONT, 132))]
    for p, t, f in L: w.text(p, t, font=f, fill=255)
    sh = Image.new('RGB', q.size, (6, 12, 22)); q = Image.composite(sh, q, d.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(min(255, v*1.5)*.72))); col = Image.new('RGB', q.size, (255, 250, 240)); q = Image.composite(col, q, d); return q
if __name__ == '__main__':
    fast = '--fast' in sys.argv; r = Renderer(*((960, 540) if fast else (1920, 1080)))
    for k in [a for a in sys.argv[1:] if a in 'ABC']:
        if k == 'C': C(r, 5 if fast else 16); print('C done', flush=True); continue
        s, t = globals()[k](); r.reset()
        for i in range(5 if fast else 16): im = r.frame(s.sc, t)
        Image.fromarray(im).save(f'{OUT}concept_{k}_plate.png'); finish(k, im).save(f'{OUT}concept_{k}.png'); print(k, 'done', flush=True)
