"""The family-tree graphic (scene 27): branches grow outward from one six-armed swimmer, each ending in a portrait."""
import os, math, numpy as np; from PIL import Image, ImageDraw; from engine import overlay as OV
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../CREATURES/portraits/'); _m = {}
CROP = dict(cistern=(.5, .44, .95), coilfrond=(.5, .48, .68), primoria=(.5, .5, .62), lanternid=(.5, .5, .86), shorewalker=(.5, .5, .78), tessel=(.5, .52, .62), veilkite=(.46, .5, .58), sandrose=(.5, .52, .74), vaultback=(.53, .46, .92), skerrow=(.52, .50, .66))
def medal(n, R):
    if (n, R) not in _m:
        im = Image.open(P+n+'.png').convert('RGB'); w, h = im.size; cx, cy, k = CROP[n]; q = h*k/2; S = R*6; im = im.crop((int(cx*w-q), int(cy*h-q), int(cx*w+q), int(cy*h+q))).resize((S, S), Image.LANCZOS); a = Image.new('L', (S, S), 0); ImageDraw.Draw(a).ellipse((3, 3, S-3, S-3), fill=255); im.putalpha(a); _m[n, R] = im.resize((2*R, 2*R), Image.LANCZOS)
    return _m[n, R]
# node: name, label, portrait, centre, radius, parent, start time
NODES = [('primoria', 'PRIMORIA', (215, 560), 78, None, .2), ('lanternid', 'LANTERNID', (560, 560), 92, 0, 1.0), ('shorewalker', 'SHOREWALKER', (905, 560), 92, 1, 2.2), ('tessel', 'TESSEL', (1330, 190), 84, 2, 3.6), ('veilkite', 'VEILKITE', (1610, 372), 84, 2, 4.0), ('sandrose', 'SANDROSE', (1330, 560), 84, 2, 4.4), ('skerrow', 'SKERROW', (1610, 748), 84, 2, 4.8), ('vaultback', 'VAULTBACK', (1330, 930), 84, 2, 5.2)]
def bez(a, b, n=60):
    u = np.linspace(0, 1, n)[:, None]; a, b = np.array(a, float), np.array(b, float); dx = (b[0]-a[0])*.5; c, d = a+(dx, 0), b-(dx, 0); return (1-u)**3*a+3*u*(1-u)**2*c+3*u*u*(1-u)*d+u**3*b
def lineage(d, im, t, it):
    A = OV.env(t, it.t0, it.t1, .6, .7)
    for n, lab, c, R, par, t0 in NODES:
        if par is not None:
            q = NODES[par]; g = OV.ss(t0, t0+1.25, t)
            if g > 0: b = bez((q[2][0]+q[3]+8, q[2][1]), (c[0]-R-10, c[1])); k = max(2, int(len(b)*g)); pts = [tuple(x) for x in b[:k]]; d.line(pts, fill=(*OV.TEAL, int(60*A)), width=9, joint='curve'); d.line(pts, fill=(*OV.TEAL, int(235*A)), width=3, joint='curve'); x, y = pts[-1]; g < 1 and d.ellipse((x-6, y-6, x+6, y+6), fill=(*OV.CREAM, int(255*A)))
    for n, lab, c, R, par, t0 in NODES:
        s = t0+(1.05 if par is not None else 0); g = OV.ss(s, s+.7, t)
        if g <= 0: continue
        r = max(4, int(round(R*(.82+.18*g)))); m = medal(n, R).resize((2*r, 2*r), Image.LANCZOS); m.putalpha(m.getchannel('A').point(lambda v: int(v*g*A))); im.alpha_composite(m, (c[0]-r, c[1]-r)); d.ellipse((c[0]-r, c[1]-r, c[0]+r, c[1]+r), outline=(*OV.CREAM, int(200*g*A)), width=2); OV.text(d, (c[0], c[1]+R+34), lab, OV.font('Jost-Medium', 21), OV.CREAM, g*A, 5, 'm')
