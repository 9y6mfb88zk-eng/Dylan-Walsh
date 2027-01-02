"""Microscopic organisms. 1 unit = ~10 micrometres."""
import numpy as np, math
from .creature import *
from .renderer import Draw
def primoria():
    """PRIMORIA - first cell. bean-shaped body with three flagella. returns (creature, ghost mesh, solid organelles)"""
    c = Creature(); c.chain('b', [(-1.1, 0, 0), (-.35, 0, 0), (.4, 0, 0), (1.15, 0, 0)])
    for f in range(3): a = f*2.094+.5; c.chain(f'g{f}_', [(-1.05-.34*i, .16*math.cos(a), .16*math.sin(a)) for i in range(13)])
    c.finish(); G = []; S = []
    def body(r, x0, col, rim, em, lob):
        nx, na = 54, 56; u = np.linspace(0, 1, nx); x = x0*np.cos(np.pi*(1-u)); R = r*np.sin(np.pi*u)**.62*(1-.14*np.cos(2*np.pi*u)+.05*np.sin(u*np.pi)); a = np.linspace(0, 2*np.pi, na, endpoint=False); k = 1+lob*np.sin(a*9+x[:, None]*3); P = np.stack([np.broadcast_to(x[:, None], (nx, na)), R[:, None]*np.cos(a)*k, R[:, None]*np.sin(a)*k*.9], -1); m = grid_mesh(P, True); n = len(m.pos); nn = noise3(m.pos*3, 3, 2); m.col = np.column_stack([np.tile(col, (n, 1))*(1+.6*nn[:, None]), np.ones(n)]).astype('f4'); m.ext = np.tile(np.array([rim, 0, em, 0], 'f4'), (n, 1)); return m
    def sk(m): x = m.pos[:, 0]; W = np.stack([np.exp(-((x-q)/.42)**2) for q in (-.72, 0., .78)], 1); W /= W.sum(1, keepdims=True); c.attach_skin(m, np.tile([c.names['b0'], c.names['b1'], c.names['b2']], (len(x), 1)), W)
    for m in (body(.60, 1.22, (.18, .78, .95), .55, .03, .012), body(.50, 1.08, (.95, .55, .25), .22, .05, .02)): sk(m)
    r = np.random.default_rng(3)
    for i in range(90):   # cilia fringe
        t = r.uniform(.12, .88); a = r.uniform(0, 6.28); x = 1.22*math.cos(math.pi*(1-t)); R = .6*math.sin(math.pi*t)**.62; d = np.array((0, math.cos(a), math.sin(a)*.9)); p = np.array((x, 0, 0))+d*R; m = tube([p, p+d*.14-np.array((.05, 0, 0)), p+d*.24-np.array((.15, 0, 0))], [.010, .007, .002], 5); m.col[:] = (.4, .9, 1, 1); m.ext[:] = (.4, 0, .45, 0); sk(m)
    for f in range(3):
        a = f*2.094+.5; n = 50; s = np.linspace(0, 12, n); m = tube(np.stack([-1.05-.34*s, .16*math.cos(a)+0*s, .16*math.sin(a)+0*s], 1), .034*(1-s/15), 7); q = np.repeat(s, 7); m.col = np.tile(np.array([.45, .85, 1., 1], 'f4'), (len(q), 1)); m.ext = np.tile(np.array([.6, 0, .35, 0], 'f4'), (len(q), 1)); g = q-.5; b0 = np.clip(np.floor(g), 0, 11).astype(int); b1 = np.minimum(b0+1, 11); w = np.clip(g-b0, 0, 1); nm = np.array([c.names[f'g{f}_{j}'] for j in range(12)]); c.attach_skin(m, np.stack([nm[b0], nm[b1]], 1), np.stack([1-w, w], 1))
    gm = MeshData.join(c.extra); c.extra = []
    for i in range(34):
        x = r.uniform(-.8, .85); rr = r.uniform(.03, .11) if i else .24; a = r.uniform(0, 6.28); q = r.uniform(0, .30) if i else .08; o = sphere(rr, (x if i else .15, q*math.cos(a), q*math.sin(a)), 12, (r.uniform(1, 1.7), 1, 1)); cc = [(.95, .35, .10), (.95, .62, .15), (.15, .75, .65), (.65, .15, .45)][i % 4] if i else (.85, .22, .12); o.col[:] = (*cc, 1); o.ext[:] = (.9, .35, .55, 0); sk(o)
    sm = MeshData.join(c.extra); c.extra = []; return c, gm, sm
class Swimmer:
    def __init__(s, c, pos, scale=1., phase=0., beat=3.2): s.c, s.pos, s.k, s.ph, s.w = c, pos, scale, phase, beat
    def bones(s, t):
        c, k, N = s.c, s.k, s.c.names; p = s.pos(t); v = s.pos(t+.15)-s.pos(t-.15); f = norm(v+1e-9); v2 = norm(s.pos(t+1.0)-s.pos(t+.7)+1e-9); w = t*s.w+s.ph*6.28; sd = norm(np.cross((0, 0, 1), f)); up = np.cross(f, sd); ro = w*.22; sd, up = sd*math.cos(ro)+up*math.sin(ro), up*math.cos(ro)-sd*math.sin(ro); R = np.stack([f, sd, up], 1); R = R @ rotz(.10*math.sin(w)) @ roty(.07*math.cos(w*.9)); A, B = c.A*k, c.B*k; bend = (v2-f) @ R
        def W(P): P = np.atleast_2d(P).copy(); x = P[:, 0]/k; P[:, 1] += k*(.06*np.sin(w-x*1.6)+bend[1]*.35*x*np.abs(x)); P[:, 2] += k*(.05*np.cos(w*.9-x*1.4)+bend[2]*.35*x*np.abs(x)); return p+P @ R.T
        PA, PB, PU = W(A), W(B), c.U @ R.T
        for g in range(3):
            pos = PA[N[f'g{g}_0']].copy(); a = g*2.094+.5
            for i in range(12): j = N[f'g{g}_{i}']; am = .16+.05*i; d = np.array([-1, am*math.sin(w*2-i*.75+g*.5)+.10*math.cos(a), am*math.cos(w*2-i*.75+g*.5)+.10*math.sin(a)]); PA[j] = pos; pos = pos+R @ (d/np.linalg.norm(d))*c.L[j]*k; PB[j] = pos
        return c.skin(PA, PB, PU, scale=k)
SPLIT = .85     # half the distance between daughters when the waist closes (their radius is .84, so they part cleanly)
def splitter(nx=72, na=40, col=(.20, .78, .92), em=.05, rim=.5):
    """cell of revolution whose waist pinches in two as s goes 0..1. returns mesh, f(s)->pos,nrm (local)"""
    u = np.linspace(0, 1, nx); a = np.linspace(0, 2*np.pi, na, endpoint=False); m = grid_mesh(np.zeros((nx, na, 3))+np.random.rand(nx, na, 3), True); n = nx*na; m.col = np.tile(np.array([*col, 1], 'f4'), (n, 1)); m.ext = np.tile(np.array([rim, 0, em, 0], 'f4'), (n, 1))
    def f(s):
        L = SPLIT*smooth(0, 1, s); r0 = 1-.16*s; x = (L+r0)*np.cos(np.pi*(1-u)); d1 = r0**2-(x-L)**2; d2 = r0**2-(x+L)**2; R = np.sqrt(np.maximum(np.maximum(d1, d2), 1e-5)); neck = np.sqrt(max(r0**2-L**2*.9, .0))*max(1-s, 0); br = np.maximum(R, neck*np.exp(-(x/.5)**2)); br = np.where(np.abs(x) < L*.8, br*(1-.55*smooth(.3, 1, s)*np.exp(-(x/.22)**2)), br); k = 1+.015*np.sin(a*7)
        P = np.stack([np.broadcast_to(x[:, None], (nx, na)), br[:, None]*np.cos(a)*k, br[:, None]*np.sin(a)*k], -1).reshape(-1, 3); return P, calc_normals(P, m.idx)
    return m, f
