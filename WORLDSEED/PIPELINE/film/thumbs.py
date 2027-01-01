"""Two thumbnail concepts. python thumbs.py A B [--fast]  ->  THUMBNAILS/concept_X_plate.png + finished 1280x720"""
import sys, math, numpy as np; from shots_c import *; from engine.renderer import Renderer; from PIL import Image, ImageDraw, ImageFont, ImageFilter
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
def finish(k, im):
    q = Image.fromarray(im).resize((1280, 720), Image.LANCZOS); d = Image.new('L', q.size, 0); w = ImageDraw.Draw(d); big, small = ImageFont.truetype(FONT, 168), ImageFont.truetype(FONT, 74)
    L = [((44, 556), '5 BILLION YEARS', ImageFont.truetype(FONT, 132))]
    for p, t, f in L: w.text(p, t, font=f, fill=255)
    sh = Image.new('RGB', q.size, (6, 12, 22)); q = Image.composite(sh, q, d.filter(ImageFilter.GaussianBlur(16)).point(lambda v: int(min(255, v*1.5)*.72))); col = Image.new('RGB', q.size, (255, 250, 240)); q = Image.composite(col, q, d); return q
if __name__ == '__main__':
    fast = '--fast' in sys.argv; r = Renderer(*((960, 540) if fast else (1920, 1080)))
    for k in [a for a in sys.argv[1:] if a in 'AB']:
        s, t = globals()[k](); r.reset()
        for i in range(5 if fast else 16): im = r.frame(s.sc, t)
        Image.fromarray(im).save(f'{OUT}concept_{k}_plate.png'); finish(k, im).save(f'{OUT}concept_{k}.png'); print(k, 'done', flush=True)
