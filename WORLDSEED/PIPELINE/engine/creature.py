"""Creature modelling (SDF sculpt -> skinned mesh) and point-driven rigs."""
import os, hashlib, pickle, numpy as np, math
from numba import njit, prange
from skimage.measure import marching_cubes
from .renderer import MeshData, calc_normals, norm
from .noise import noise3, smooth, mix
CACHE = os.path.join(os.path.dirname(__file__), '..', 'cache'); os.makedirs(CACHE, exist_ok=True)

@njit(inline='always', fastmath=True)
def _prim(px, py, pz, q):
    if q[0] == 0:      # round cone a=q1:4 b=q4:7 ra=q7 rb=q8
        bx = q[4]-q[1]; by = q[5]-q[2]; bz = q[6]-q[3]; l2 = bx*bx+by*by+bz*bz; rr = q[7]-q[8]; a2 = l2-rr*rr; ax = px-q[1]; ay = py-q[2]; az = pz-q[3]
        if l2 < 1e-10 or a2 <= 0: return np.sqrt(ax*ax+ay*ay+az*az)-max(q[7], q[8])
        il = 1/l2; y = ax*bx+ay*by+az*bz; z = y-l2; cx = ax*l2-bx*y; cy = ay*l2-by*y; cz = az*l2-bz*y; x2 = cx*cx+cy*cy+cz*cz; y2 = y*y*l2; z2 = z*z*l2; k = np.sign(rr)*rr*rr*x2
        if np.sign(z)*a2*z2 > k: return np.sqrt(x2+z2)*il-q[8]
        if np.sign(y)*a2*y2 < k: return np.sqrt(x2+y2)*il-q[7]
        return (np.sqrt(x2*a2*il)+y*rr)*il-q[7]
    # ellipsoid c=q1:4 r=q4:7 rot rows q9:18
    ax = px-q[1]; ay = py-q[2]; az = pz-q[3]; x = (q[9]*ax+q[10]*ay+q[11]*az); y = (q[12]*ax+q[13]*ay+q[14]*az); z = (q[15]*ax+q[16]*ay+q[17]*az)
    k0 = np.sqrt((x/q[4])**2+(y/q[5])**2+(z/q[6])**2); k1 = np.sqrt((x/q[4]**2)**2+(y/q[5]**2)**2+(z/q[6]**2)**2)
    return k0*(k0-1)/max(k1, 1e-9) if k0 > 1e-6 else -min(q[4], q[5], q[6])
@njit(parallel=True, fastmath=True)
def _field(P, Q, K, sub):
    out = np.empty(len(P), np.float32)
    for i in prange(len(P)):
        d = 1e9
        for j in range(len(Q)):
            e = _prim(P[i, 0], P[i, 1], P[i, 2], Q[j]); k = K[j]
            if sub[j]:
                h = max(k-abs(-e-d), 0.)/k; d = max(d, -e)+h*h*k*.25
            else:
                h = max(k-abs(e-d), 0.)/k; d = min(d, e)-h*h*k*.25
        out[i] = d
    return out
@njit(parallel=True, fastmath=True)
def _each(P, Q):
    out = np.empty((len(P), len(Q)), np.float32)
    for i in prange(len(P)):
        for j in range(len(Q)): out[i, j] = _prim(P[i, 0], P[i, 1], P[i, 2], Q[j])
    return out

def frames(A, B, U):
    y = B-A; L = np.linalg.norm(y, axis=1, keepdims=True); y = y/np.maximum(L, 1e-9); x = np.cross(y, U); n = np.linalg.norm(x, axis=1, keepdims=True); bad = n[:, 0] < 1e-6
    if bad.any(): x[bad] = np.cross(y[bad], [[.123, .9, .31]]); n = np.linalg.norm(x, axis=1, keepdims=True)
    x /= n; z = np.cross(x, y); return np.stack([x, y, z], -1), L[:, 0]

class Creature:
    def __init__(s): s.names = {}; s.A = []; s.B = []; s.U = []; s.Q = []; s.K = []; s.sub = []; s.pb = []; s.grp = []; s.tag = []; s.extra = []
    def bone(s, name, a, b, up=(0, 0, 1)): s.names[name] = len(s.A); s.A.append(np.array(a, float)); s.B.append(np.array(b, float)); s.U.append(np.array(up, float)); return name
    def chain(s, pre, pts, up=(0, 0, 1)): return [s.bone(f'{pre}{i}', pts[i], pts[i+1], up) for i in range(len(pts)-1)]
    def _add(s, q, bone, k, grp, tag, sub=False): s.Q.append(q+[0]*(18-len(q))); s.K.append(k); s.sub.append(sub); s.pb.append(s.names[bone]); s.grp.append(grp); s.tag.append(tag)
    def cone(s, bone, a, b, ra, rb, k=.2, grp=0, tag=0): s._add([0, *map(float, a), *map(float, b), ra, rb], bone, k, grp, tag)
    def limb(s, bone, ra, rb, k=.2, grp=0, tag=0, off=(0, 0, 0)): i = s.names[bone]; s.cone(bone, s.A[i]+off, s.B[i]+off, ra, rb, k, grp, tag)
    def ell(s, bone, c, r, R=None, k=.2, grp=0, tag=0, sub=False): R = np.eye(3) if R is None else np.asarray(R); s._add([1, *map(float, c), *map(float, r), 0, 0, *R.ravel()], bone, k, grp, tag, sub)
    def arrays(s): return np.array(s.Q, float), np.array(s.K, float), np.array(s.sub, bool)
    def mesh(s, res, disp=None, paint=None, soft=.35, pad=.3, name='x', ver=0):
        """res = voxel size (m). disp(P, tagweights)->offset, paint(P,N,tagw)->(rgb, ext)."""
        Q, K, sub = s.arrays(); key = hashlib.md5(pickle.dumps((Q, K, sub, s.pb, s.grp, s.tag, res, ver, soft, np.array(s.A)))).hexdigest()[:16]; fn = os.path.join(CACHE, f'{name}_{key}.npz')
        if os.path.exists(fn): z = np.load(fn); V, F, bone, wgt, ao, tw, N = (z[k] for k in ('V', 'F', 'bone', 'wgt', 'ao', 'tw', 'N'))
        else:
            e = Q[~sub]; c0 = e[:, 1:4]; r0 = np.where(e[:, 0:1] == 0, np.maximum(e[:, 7:8], e[:, 8:9]), e[:, 4:7].max(1, keepdims=True)); c1 = np.where(e[:, 0:1] == 0, e[:, 4:7], c0)
            lo = np.minimum(c0, c1)-r0; hi = np.maximum(c0, c1)+r0; lo = lo.min(0)-pad; hi = hi.max(0)+pad; B = 8; nb = np.ceil((hi-lo)/res/B).astype(int); n = nb*B+1
            bc = np.stack(np.meshgrid(*[np.arange(k) for k in nb], indexing='ij'), -1).reshape(-1, 3); cp = lo+(bc*B+B/2)*res; d = _field(cp, Q, K, sub); act = bc[np.abs(d) < B*res*1.05+K.max()*.25]
            vol = np.full(n, 1., 'f4'); dd = d.reshape(nb); vol[:-1, :-1, :-1] = np.repeat(np.repeat(np.repeat(dd, B, 0), B, 1), B, 2)
            o = np.stack(np.meshgrid(*[np.arange(B+1)]*3, indexing='ij'), -1).reshape(-1, 3)
            for ch in np.array_split(act, max(1, len(act)//4000)):
                I = (ch[:, None]*B+o[None]).reshape(-1, 3); P = lo+I*res; v = _field(P, Q, K, sub)
                if disp is not None:
                    near = np.abs(v) < res*6+.1; v[near] += disp(P[near], s._tw(P[near], Q, sub)).astype('f4')
                vol[I[:, 0], I[:, 1], I[:, 2]] = v
            V, F, _, _ = marching_cubes(vol, 0., spacing=(res,)*3); V = V+lo; F = F[:, ::-1].copy(); N = calc_normals(V, F)
            a = np.einsum('ij,ij->i', N, _grad(V, Q, K, sub, res)); 
            if np.median(a) < 0: F = F[:, ::-1].copy(); N = -N
            ao = np.ones(len(V)); 
            for h, w in ((.06, .9), (.16, .75), (.4, .5), (.9, .28)): hh = h*pad/.3; ao -= w*np.clip(hh-_field(V+N*hh, Q, K, sub), 0, hh)/hh*.55
            ao = np.clip(ao, .12, 1); tw = s._tw(V, Q, sub); bone, wgt = s._weights(V, Q, sub, soft); np.savez(fn, V=V, F=F, bone=bone, wgt=wgt, ao=ao, tw=tw, N=N)
        rgb, ext = paint(V, N, tw) if paint else (np.full((len(V), 3), .5), np.tile([.1, .7, 0, 0], (len(V), 1)))
        m = MeshData(V, F, N, np.column_stack([np.clip(rgb, 0, 1), ao]), ext, bone.astype('u1'), wgt.astype('f4')); return MeshData.join([m]+s.extra) if s.extra else m
    def _tw(s, P, Q, sub):
        D = _each(np.ascontiguousarray(P, np.float64), Q); D[:, sub] = 1e3; t = np.array(s.tag); T = t.max()+1; dm = np.stack([D[:, t == i].min(1) if (t == i).any() else np.full(len(P), 1e3) for i in range(T)], 1); w = np.exp(-(dm-dm.min(1, keepdims=True))/ (.02+.5*np.median(np.array(s.K)))); return w/w.sum(1, keepdims=True)
    def _weights(s, P, Q, sub, soft):
        ok = ~sub; D = _each(P.astype('f8'), Q[ok]); pb = np.array(s.pb)[ok]; g = np.array(s.grp)[ok]; r = np.where(Q[ok][:, 0] == 0, np.maximum(Q[ok][:, 7], Q[ok][:, 8]), Q[ok][:, 4:7].min(1)); mg = g[D.argmin(1)]
        allow = (g[None] == mg[:, None]) | (g[None] == 0) | (mg[:, None] == 0); D = np.where(allow, D, 1e3); nb = len(s.A); W = np.zeros((len(P), nb), 'f4'); dm = D.min(1, keepdims=True); w = np.exp(-(D-dm)/(soft*r[None]))
        for j in range(D.shape[1]): W[:, pb[j]] = np.maximum(W[:, pb[j]], w[:, j])
        ix = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, ix, 1); 
        if ix.shape[1] < 4: p = 4-ix.shape[1]; ix = np.pad(ix, ((0, 0), (0, p))); w4 = np.pad(w4, ((0, 0), (0, p)))
        w4 = np.clip(w4-.02, 0, None); return ix, w4/w4.sum(1, keepdims=True)
    def attach(s, m, bone): 
        """rigidly attach a MeshData (in rest space) to a bone."""
        n = len(m.pos); b = np.zeros((n, 4), 'u1'); b[:, 0] = s.names[bone]; w = np.zeros((n, 4), 'f4'); w[:, 0] = 1; s.extra.append(MeshData(m.pos, m.idx, m.nrm, m.col, m.ext, b, w))
    def attach_skin(s, m, bones, weights):
        b = np.zeros((len(m.pos), 4), 'u1'); w = np.zeros((len(m.pos), 4), 'f4'); k = min(4, bones.shape[1]); b[:, :k] = bones[:, :k]; w[:, :k] = weights[:, :k]; s.extra.append(MeshData(m.pos, m.idx, m.nrm, m.col, m.ext, b, w))
    def finish(s): s.A = np.array(s.A); s.B = np.array(s.B); s.U = np.array(s.U); R, L = frames(s.A, s.B, s.U); s.Ri = np.transpose(R, (0, 2, 1)); s.L = L; return s
    def skin(s, A, B, U, stretch=True, scale=1.):
        """posed bone points (world) -> (n,3,4) skin matrices."""
        R, L = frames(A, B, U); R = R*scale
        if stretch: R = R.copy(); R[:, :, 1] *= (L/np.maximum(s.L, 1e-6))[:, None]/scale
        M = R @ s.Ri; t = A-np.einsum('nij,nj->ni', M, s.A); return np.concatenate([M, t[:, :, None]], 2)
def _grad(P, Q, K, sub, e):
    P = P.astype('f8'); g = np.zeros_like(P)
    for a in range(3): d = np.zeros(3); d[a] = e; g[:, a] = _field(P+d, Q, K, sub)-_field(P-d, Q, K, sub)
    return g

# ---------- mesh helpers ----------
def sphere(r=1., c=(0, 0, 0), n=24, sc=(1, 1, 1), R=None):
    th = np.linspace(0, np.pi, n+1); ph = np.linspace(0, 2*np.pi, 2*n+1); T, P = np.meshgrid(th, ph, indexing='ij'); d = np.stack([np.sin(T)*np.cos(P), np.sin(T)*np.sin(P), np.cos(T)], -1).reshape(-1, 3)
    i = np.arange((n+1)*(2*n+1)).reshape(n+1, -1); a, b, c0, e = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; f = np.concatenate([np.stack([a, b, c0], -1).reshape(-1, 3), np.stack([a, c0, e], -1).reshape(-1, 3)])
    sc = np.array(sc); p = d*r*sc; nn = d/sc; nn /= np.linalg.norm(nn, axis=1, keepdims=True); 
    if R is not None: p = p @ np.asarray(R).T; nn = nn @ np.asarray(R).T
    m = MeshData(p+np.array(c), f, nn); m.dir = d; return m
def grid_mesh(P, closed=False):
    """P (a,b,3) surface grid."""
    a, b = P.shape[:2]; i = np.arange(a*b).reshape(a, b)
    if closed: i = np.concatenate([i, i[:, :1]], 1)
    p, q, r, t = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; f = np.concatenate([np.stack([p, q, r], -1).reshape(-1, 3), np.stack([p, r, t], -1).reshape(-1, 3)]); return MeshData(P.reshape(-1, 3), f)
def tube(pts, rad, n=10, up=(0, 0, 1)):
    pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), (len(pts),)); d = np.gradient(pts, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); x = np.cross(d, up); bad = np.linalg.norm(x, axis=1) < 1e-3; x[bad] = np.cross(d[bad], [[1, 0, 0.1]]); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(x, d); a = np.linspace(0, 2*np.pi, n, endpoint=False)
    return grid_mesh(pts[:, None]+(x[:, None]*np.cos(a)[None, :, None]+y[:, None]*np.sin(a)[None, :, None])*rad[:, None, None], closed=True)
def eye(c, r, fwd, iris=(.9, .45, .05), pupil='round', dark=(.02, .015, .02), glow=0.):
    """glossy eye: iris pattern painted on a dense sphere facing fwd."""
    m = sphere(r, c, 40); f = norm(fwd); s = norm(np.cross(f, (0, 0, 1))); u = np.cross(s, f); d = m.dir; x, y, z = d @ s, d @ u, d @ f; rr = np.sqrt(x*x+y*y); ang = np.arctan2(y, x); pr = {'round': rr/.30, 'slit': np.sqrt((x/.10)**2+(y/.5)**2), 'bar': np.sqrt((x/.52)**2+(y/.14)**2)}[pupil]
    fib = .7+.3*np.sin(ang*23+np.sin(ang*7)*2); ir = np.array(iris)[None]*(fib*(.45+.9*smooth(.25, .6, rr)))[:, None]; col = ir*(1-smooth(.62, .74, rr))[:, None]+np.array(dark)[None]*smooth(.62, .74, rr)[:, None]; p = (1-smooth(.85, 1.1, pr))*(z > 0); col = col*(1-p)[:, None]+np.array([.004, .004, .005])*p[:, None]; col = np.where((z > 0)[:, None], col, np.array(dark)[None])
    m.col = np.column_stack([col, np.ones(len(col))]).astype('f4'); m.ext = np.tile(np.array([.0, .08, glow, 0], 'f4'), (len(col), 1)); return m

# ---------- locomotion ----------
def ik2(H, F, l1, l2, pole):
    """two-bone IK, returns knee. pole = direction knee points to."""
    d = F-H; L = np.linalg.norm(d); D = min(max(L, 1e-6), (l1+l2)*.9995); n = d/max(L, 1e-9); a = (l1*l1-l2*l2+D*D)/(2*D); h = math.sqrt(max(l1*l1-a*a, 0)); p = pole-n*np.dot(pole, n); p = p/max(np.linalg.norm(p), 1e-9); return H+n*a+p*h
class Path:
    """position along a smooth spline parameterised by time; pos(t)->xy, yaw(t)."""
    def __init__(s, keys):  # [(t,x,y),...]
        from scipy.interpolate import PchipInterpolator, CubicSpline
        k = np.array(keys, float); s.f = CubicSpline(k[:, 0], k[:, 1:3], bc_type='natural') if len(k) > 2 else (lambda q, a=k: a[0, 1:3]+(a[1, 1:3]-a[0, 1:3])*(np.asarray(q)[..., None]-a[0, 0])/(a[1, 0]-a[0, 0])); s.t0, s.t1 = k[0, 0], k[-1, 0]
        ts = np.linspace(s.t0-1, s.t1+1, 400); v = s.f(ts+.05)-s.f(ts-.05); y = np.arctan2(v[:, 1], v[:, 0]); sp = np.hypot(v[:, 0], v[:, 1]); y = np.unwrap(y); 
        for i in range(1, len(y)):
            if sp[i] < .004: y[i] = y[i-1]
        y = np.unwrap(y); w = np.hanning(21); w /= w.sum(); yy = np.convolve(np.pad(y, 10, mode='edge'), w, 'valid'); s.ts, s.y = ts, yy
    def pos(s, t): return np.asarray(s.f(t), float)
    def yaw(s, t): return float(np.interp(t, s.ts, s.y))
def rotz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def roty(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])   # +a pitches nose down
def rotx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
class Gait:
    def __init__(s, path, ground, period, duty, phases, feet, lift): s.p, s.g, s.T, s.du, s.ph, s.ft, s.li = path, ground, period, duty, phases, np.asarray(feet, float), lift; s.c = {}
    def plant(s, i, n):
        k = (i, n)
        if k not in s.c:
            tm = (n+s.du/2-s.ph[i])*s.T; q = s.p.pos(tm)+(rotz(s.p.yaw(tm)) @ s.ft[i])[:2]; s.c[k] = np.array([q[0], q[1], s.g(q[0], q[1])])
        return s.c[k]
    def foot(s, i, t):
        """-> world foot position, swing phase (-1 in stance, 0..1 in swing)"""
        u = t/s.T+s.ph[i]; n = math.floor(u); f = u-n; a = s.plant(i, n)
        if f < s.du: return a.copy(), -1.
        b = s.plant(i, n+1); k = (f-s.du)/(1-s.du); e = k*k*(3-2*k); e = .5*e+.5*k; d = np.linalg.norm(b-a); q = a+(b-a)*e; q[2] += s.li*min(1., d/(s.li*1.2+1e-6))*math.sin(math.pi*k**.85)**1.1*1.0; return q, k
    def events(s, t0, t1):
        out = []
        for i in range(len(s.ph)):
            for n in range(math.floor(t0/s.T+s.ph[i])-1, math.ceil(t1/s.T+s.ph[i])+1):
                t = (n-s.ph[i])*s.T
                if t0 <= t <= t1 and np.linalg.norm(s.plant(i, n)-s.plant(i, n-1)) > .15*s.li: out.append((t, i, s.plant(i, n)))
        return sorted(out, key=lambda q: q[0])
