"""On-screen typography: era counter, species labels, planet data, titles, diagrams. Premultiplied RGBA 1920x1080."""
import os, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
FD = os.path.join(os.path.dirname(__file__), '../../BRAND/fonts/'); W, H = 1920, 1080
CREAM = (246, 236, 220); TEAL = (96, 222, 204); AMBER = (246, 168, 84)
_f = {}
def font(n, s):
    if (n, s) not in _f: _f[(n, s)] = ImageFont.truetype(FD+n+'.ttf', s)
    return _f[(n, s)]
def ss(a, b, x): t = min(max((x-a)/(b-a), 0), 1); return t*t*(3-2*t)
def env(t, t0, t1, fi=.8, fo=.7): return ss(t0, t0+fi, t)*(1-ss(t1-fo, t1, t))
def text(d, xy, s, f, col, a, track=0, anchor='l'):
    """tracked text; returns width"""
    if '₂' in s:   # Jost has no subscript figures: set them small and low
        fs = f.font_variant(size=int(f.size*.62)); parts = [('2', fs, f.size*.16) if c == '₂' else (c, f, 0) for c in s]
    else: parts = [(c, f, 0) for c in s]
    ws = [q.getlength(c)+track for c, q, _ in parts]; w = sum(ws)-track; x = xy[0]-(w if anchor == 'r' else w/2 if anchor == 'm' else 0)
    for (c, q, dy), k in zip(parts, ws): d.text((x, xy[1]+dy), c, font=q, fill=(*col, int(255*a)), anchor='ls'); x += k
    return w
class Overlay:
    def __init__(s, items, shade=True): s.items = items
    def __call__(s, t):
        k = tuple((i, tuple(round(v, 3) for v in it.key(t))) for i, it in enumerate(s.items) if it.t0 <= t <= it.t1)
        if not k: return None
        if getattr(s, 'k', None) == k: return s.r
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sh = Image.new('L', (W, H), 0)
        for it in s.items:
            if it.t0 <= t <= it.t1: it.draw(im, t)
        a = np.asarray(im).astype('f4'); al = a[..., 3:]/255; 
        import cv2
        glow = cv2.resize(cv2.GaussianBlur(cv2.resize(a[..., 3], (480, 270), interpolation=cv2.INTER_AREA), (0, 0), 4.5), (W, H))[..., None]/255; sa = np.clip(glow*1.15, 0, .52)*(1-al); out = np.concatenate([a[..., :3]*al, (al+sa)*255], -1); s.k = k; s.r = (hash(k), out.astype('u1')); return s.r
class Item:
    def __init__(s, t0, t1, fn, live=False, settle=2.4): s.t0, s.t1, s.fn, s.live, s.settle = t0, t1, fn, live, settle
    def key(s, t): return (t,) if s.live or t < s.t0+s.settle or t > s.t1-1. else (1e3,)
    def draw(s, im, t): s.fn(ImageDraw.Draw(im, 'RGBA'), im, t, s)
def era(t0, t1, num, unit, frac):
    """bottom-left era counter with a five-billion-year rule"""
    def f(d, im, t, it):
        a = env(t, t0, t1); x, y = 110, 948; g = ss(t0, t0+1.6, t); text(d, (x, y-62), 'YEAR', font('Jost-Medium', 22), TEAL, a, 7); w = text(d, (x-3, y), num, font('Jost-Light', 74), CREAM, a, 1); text(d, (x+w+20, y), unit, font('Jost-Regular', 27), CREAM, a*.92, 6)
        L = 420; d.line((x, y+30, x+L*g, y+30), fill=(*CREAM, int(95*a)), width=2); d.line((x, y+30, x+L*frac*g, y+30), fill=(*TEAL, int(255*a)), width=3); cx = x+L*frac*g; d.ellipse((cx-5, y+25, cx+5, y+35), fill=(*TEAL, int(255*a)))
    return Item(t0, t1, f)
def species(t0, t1, name, latin, facts, right=True):
    def f(d, im, t, it):
        a = env(t, t0, t1); g = ss(t0, t0+1.1, t); x = W-110 if right else 110; an = 'r' if right else 'l'; y = 880; s = -1 if right else 1; w = text(d, (x, y), name.upper(), font('Jost-Regular', 50), CREAM, a, 9, an); d.line((x, y+20, x+s*max(w, 330)*g, y+20), fill=(*TEAL, int(230*a)), width=2); a2 = a*ss(t0+.45, t0+1.3, t); text(d, (x, y+62), latin, font('Cormorant-Italic', 37), CREAM, a2, 0, an); text(d, (x, y+102), facts.upper(), font('Jost-Medium', 20), CREAM, a2, 3.5, an)
    return Item(t0, t1, f)
def panel(t0, t1, rows, x=1240, y=330, dy=82, head=None):
    def f(d, im, t, it):
        if head: a = env(t, t0, t1); text(d, (x, y-70), head.upper(), font('Jost-Light', 62), CREAM, a, 16)
        for i, (k, v) in enumerate(rows):
            b = t0+.5+i*.42; a = env(t, b, t1); g = ss(b, b+.9, t); yy = y+i*dy; d.line((x, yy+50, x+520*g, yy+50), fill=(*CREAM, int(60*a)), width=1); text(d, (x, yy+30), k.upper(), font('Jost-Medium', 20), TEAL, a, 4); text(d, (x+520, yy+32), v, font('Jost-Light', 34), CREAM, a, 1, 'r')
    return Item(t0, t1, f, settle=2.2+.42*len(rows))
def title(t0, t1, big, small, y=560, size=128, track=46, cx=W/2):
    def f(d, im, t, it):
        a = env(t, t0, t1, 1.6, 1.0); k = ss(t0, t1, t); text(d, (cx, y), big, font('Jost-Light', size), CREAM, a, track*(1+.10*k), 'm'); g = ss(t0+.6, t0+2.2, t); d.line((cx-250*g, y+44, cx+250*g, y+44), fill=(*TEAL, int(220*a)), width=2); text(d, (cx, y+100), small, font('Jost-Regular', 29), CREAM, a*ss(t0+1., t0+2.2, t), 9, 'm')
    return Item(t0, t1, f, True)
def logo_mark(d, cx, cy, r, a, t=1.):
    """brand mark: a seed inside an orbit"""
    d.arc((cx-r, cy-r, cx+r, cy+r), -90, -90+360*t, fill=(*CREAM, int(255*a)), width=max(2, int(r*.045))); q = r*.46; pts = []
    for i in range(41): u = i/40*math.pi; pts.append((cx+q*.62*math.sin(u), cy-q*math.cos(u)-q*.08*math.sin(u)))
    for i in range(41): u = i/40*math.pi; pts.append((cx-q*.62*math.sin(u), cy+q*math.cos(u)-q*.08*math.sin(u)))
    d.polygon(pts, fill=(*TEAL, int(255*a))); an = -math.pi/2+2*math.pi*t*.13; d.ellipse((cx+r*math.cos(an)-r*.10, cy+r*math.sin(an)-r*.10, cx+r*math.cos(an)+r*.10, cy+r*math.sin(an)+r*.10), fill=(*AMBER, int(255*a)))
def endcard(t0, t1):
    def f(d, im, t, it): a = env(t, t0, t1, 1.5, 1.2); logo_mark(d, W/2, 322, 74, a, ss(t0, t0+2.5, t)); text(d, (W/2, 520), 'WORLDSEED', font('Jost-Light', 118), CREAM, a, 44, 'm'); text(d, (W/2, 590), 'IMAGINE A WORLD.  WATCH IT EVOLVE.', font('Jost-Regular', 28), TEAL, a*ss(t0+1.2, t0+2.6, t), 9, 'm')
    return Item(t0, t1, f, True)
