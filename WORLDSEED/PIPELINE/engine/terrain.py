"""Static per-shot terrain: a quadtree refined around the whole camera path, so there is no LOD popping during a shot."""
import numpy as np, math
from .noise import *
from .renderer import MeshData, look
N = 32

def cam_samples(cam, T, k=14):
    out = []
    for t in np.linspace(0, T, k):
        c = cam(t); _, r, u, f = look(c[0], c[1]); out.append((np.asarray(c[0], float), r, u, f, math.tan(math.radians(c[2])/2)))
    return out
def visible(samples, P, R, margin=1.12, asp=16/9):
    """(n,) bool: sphere (P,R) in any sampled frustum; plus min distance."""
    vis = np.zeros(len(P), bool); dmin = np.full(len(P), 1e9)
    for e, r, u, f, tn in samples:
        q = P-e; z = q @ f; x = np.abs(q @ r); y = np.abs(q @ u); ty = tn*margin+.03; tx = ty*asp; vis |= (z > -R) & (x < np.maximum(z, 0)*tx+R*math.hypot(1, tx)) & (y < np.maximum(z, 0)*ty+R*math.hypot(1, ty)); dmin = np.minimum(dmin, np.linalg.norm(q, axis=1))
    return vis, dmin

def build(H, cam, T, half=12000., center=None, k=.34, kout=.62, minsize=.9, ao=None, flip=False, samples=14):
    """H(x,y)->(z, masks(n,4: rock,veg,wet,special), tint). Returns MeshData for MAT TERRAIN."""
    S = cam_samples(cam, T, samples); c0 = np.array(center if center is not None else S[len(S)//2][0][:2]); c0 = np.round(c0)
    nodes = np.array([[c0[0]-half+half*i, c0[1]-half+half*j, half] for i in range(2) for j in range(2)], float); leaves = []
    while len(nodes):
        ctr = np.stack([nodes[:, 0]+nodes[:, 2]/2, nodes[:, 1]+nodes[:, 2]/2], 1); z = H(ctr[:, 0], ctr[:, 1])[0]; R = nodes[:, 2]*.75
        vis, d = visible(S, np.column_stack([ctr, z]), R+np.minimum(nodes[:, 2]*.25, 60)); dd = np.maximum(d-nodes[:, 2]*.7, .5)
        split = (nodes[:, 2] > np.where(vis, k, kout)*dd) & (nodes[:, 2] > minsize); leaves.append(nodes[~split]); q = nodes[split]; h = q[:, 2:]/2
        nodes = np.concatenate([np.column_stack([q[:, 0:1]+h*i, q[:, 1:2]+h*j, h]) for i in range(2) for j in range(2)]) if len(q) else q
    L = np.concatenate(leaves); n = N+3; g = (np.arange(n)-1)/N
    X = L[:, 0, None, None]+L[:, 2, None, None]*g[None, None, :]; Y = L[:, 1, None, None]+L[:, 2, None, None]*g[None, :, None]; X, Y = np.broadcast_arrays(X, Y); X = X.reshape(-1); Y = Y.reshape(-1)
    Z, M, tint = H(X, Y); sh = (len(L), n, n); Z = np.asarray(Z, float).reshape(sh); h = L[:, 2, None, None]/N
    dx = (Z[:, 1:-1, 2:]-Z[:, 1:-1, :-2])/(2*h); dy = (Z[:, 2:, 1:-1]-Z[:, :-2, 1:-1])/(2*h); nr = np.stack([-dx, -dy, np.ones_like(dx)], -1); nr /= np.linalg.norm(nr, axis=-1, keepdims=True)
    # skirts: outer ring of the extended tile is pulled to the edge and dropped
    Xi = X.reshape(sh).copy(); Yi = Y.reshape(sh).copy(); idx = np.clip(np.arange(n), 1, n-2); Xs = Xi[:, :, idx][:, idx]; Ys = Yi[:, :, idx][:, idx]; Zs = Z[:, :, idx][:, idx].copy(); nn = nr[:, :, np.clip(np.arange(n)-1, 0, N)][:, np.clip(np.arange(n)-1, 0, N)]
    sk = np.zeros((n, n), bool); sk[0] = sk[-1] = True; sk[:, 0] = sk[:, -1] = True; Zs[:, sk] += (1 if flip else -1)*(L[:, 2, None]*.05)
    i = np.arange(n*n).reshape(n, n); a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]; f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    if flip: f = f[:, ::-1]; nn = -nn
    F = (f[None]+(np.arange(len(L))*n*n)[:, None, None]).reshape(-1, 3); P = np.stack([Xs, Ys, Zs], -1).reshape(-1, 3)
    M = np.asarray(M, 'f4').reshape(len(L), n, n, 4)[:, idx][:, :, idx].reshape(-1, 4); tint = np.broadcast_to(np.asarray(tint, float), X.shape).reshape(sh)[:, idx][:, :, idx].reshape(-1)
    A = np.ones(len(P)) if ao is None else ao(P[:, 0], P[:, 1], P[:, 2]); e = np.zeros((len(P), 4), 'f4'); e[:, 0] = A; e[:, 1] = tint
    m = MeshData(P, F, nn.reshape(-1, 3), M, e); q = P.reshape(len(L), -1, 3); a, b = q.min(1), q.max(1); m.tc = (a+b)/2; m.tr = np.linalg.norm(b-a, axis=1)/2; m.tn = f.size; return m

def slope(H, x, y, e=.5):
    z = H(x, y)[0]; return z, (H(x+e, y)[0]-z)/e, (H(x, y+e)[0]-z)/e

# ---------- landform vocabulary ----------
def dune_profile(p, crest=.72):
    """asymmetric dune: long windward ramp, sharp crest, slip face. p in cycles."""
    f = p-np.floor(p); up = f/crest; a = np.sin(np.clip(up, 0, 1)*np.pi/2)**1.7; dn = (1-f)/(1-crest); b = np.clip(dn, 0, 1); b = b*b*(1.6-.6*b) ; return np.where(f < crest, a, b)
def dunes(x, y, wl=90., h=11., ang=.25, seed=3, warp=1.):
    c, s = np.cos(ang), np.sin(ang); u = x*c+y*s; v = -x*s+y*c
    w = fbm(u/wl*.35, v/wl*.22, 3, seed=seed)*1.9*warp+fbm(u/wl*1.1, v/wl*.7, 2, seed=seed+5)*.28*warp; amp = smooth(-.55, .55, fbm(u/wl*.28, v/wl*.28, 2, seed=seed+9)); d = dune_profile(u/wl+w)*(.25+.95*amp)*h
    w2 = fbm(u/wl*1.3, v/wl*.8, 3, seed=seed+20)*1.5; d2 = dune_profile(u/wl*3.3+w2)*h*.13*(.3+amp); big = fbm(x/wl*.16, y/wl*.16, 3, seed=seed+31)*h*1.3; return d+d2+big
def terrace(h, step, sharp=.82):
    q = h/step; f = q-np.floor(q); return (np.floor(q)+smooth(sharp, 1., f)*.82+f*.18)*step
def mesa(x, y, scale=420., h=120., seed=11, step=24., cover=.08):
    """flat-topped stratified buttes."""
    n = fbm(x/scale, y/scale, 5, seed=seed)+.16*ridged(x/scale*2.7, y/scale*2.7, 4, seed=seed+4)-.08; m = smooth(cover, cover+.16, n); e = fbm(x/38., y/38., 4, seed=seed+8)*9*m*(1-m)*4; return terrace(m*h+e, step)+fbm(x/60, y/60, 4, seed=seed+2)*2.5, m
