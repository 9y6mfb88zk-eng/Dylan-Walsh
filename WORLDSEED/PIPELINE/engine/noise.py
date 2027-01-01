"""Fast numba noise used for terrain, scattering and painting. All functions are pure and seeded."""
import numpy as np
from numba import njit, prange

@njit(inline='always')
def _h(ix, iy, s):
    n = (ix * 374761393 + iy * 668265263 + s * 974634777) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return n ^ (n >> 16)

@njit(inline='always')
def _g(h, x, y):
    a = (h & 1023) * 0.006135923151542565
    return np.cos(a) * x + np.sin(a) * y

@njit(inline='always')
def _p2(x, y, s):
    ix = int(np.floor(x)); iy = int(np.floor(y)); fx = x - ix; fy = y - iy
    u = fx*fx*fx*(fx*(fx*6-15)+10); v = fy*fy*fy*(fy*(fy*6-15)+10)
    a = _g(_h(ix, iy, s), fx, fy); b = _g(_h(ix+1, iy, s), fx-1, fy)
    c = _g(_h(ix, iy+1, s), fx, fy-1); d = _g(_h(ix+1, iy+1, s), fx-1, fy-1)
    return 1.5 * (a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v)

@njit(parallel=True, cache=True)
def _fbm(x, y, oct, lac, gain, s, mode):
    out = np.empty(x.size, np.float64)
    for i in prange(x.size):
        a = 1.0; f = 1.0; r = 0.0; n = 0.0; w = 1.0
        for o in range(oct):
            v = _p2(x[i]*f + o*17.3, y[i]*f - o*9.1, s + o)
            if mode == 1:                       # ridged multifractal
                v = 1.0 - abs(v) * 1.6; v = max(v, 0.0); v = v * v * w; w = min(1.0, v * 1.8)
            elif mode == 2:                     # billow
                v = abs(v) * 1.6
            r += v * a; n += a; a *= gain; f *= lac
        out[i] = r / n
    return out

@njit(cache=True)
def _fbm1(x, y, oct, lac, gain, s, mode):
    out = np.empty(x.size, np.float64)
    for i in range(x.size):
        a = 1.0; f = 1.0; r = 0.0; n = 0.0; w = 1.0
        for o in range(oct):
            v = _p2(x[i]*f + o*17.3, y[i]*f - o*9.1, s + o)
            if mode == 1:                       # ridged multifractal
                v = 1.0 - abs(v) * 1.6; v = max(v, 0.0); v = v * v * w; w = min(1.0, v * 1.8)
            elif mode == 2:                     # billow
                v = abs(v) * 1.6
            r += v * a; n += a; a *= gain; f *= lac
        out[i] = r / n
    return out

def _run(x, y, *a):
    x = np.asarray(x, np.float64); y = np.asarray(y, np.float64); x, y = np.broadcast_arrays(x, y)
    return (_fbm if x.size > 3000 else _fbm1)(np.ascontiguousarray(x).ravel(), np.ascontiguousarray(y).ravel(), *a).reshape(x.shape)

def fbm(x, y, oct=5, lac=2.03, gain=0.5, seed=0): return _run(x, y, oct, lac, gain, seed, 0)
def ridged(x, y, oct=5, lac=2.03, gain=0.5, seed=0): return _run(x, y, oct, lac, gain, seed, 1)
def billow(x, y, oct=5, lac=2.03, gain=0.5, seed=0): return _run(x, y, oct, lac, gain, seed, 2)
def noise(x, y, seed=0): return _run(x, y, 1, 2.0, 0.5, seed, 0)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t

@njit(parallel=True, cache=True)
def _vor(x, y, s):
    d1 = np.empty(x.size); d2 = np.empty(x.size); cid = np.empty(x.size)
    for i in prange(x.size):
        ix = int(np.floor(x[i])); iy = int(np.floor(y[i])); a = 9.0; b = 9.0; c = 0.0
        for j in range(-1, 2):
            for k in range(-1, 2):
                h = _h(ix+j, iy+k, s)
                px = ix+j + (h & 1023)/1023.0 - x[i]; py = iy+k + ((h >> 10) & 1023)/1023.0 - y[i]
                d = np.sqrt(px*px+py*py)
                if d < a: b = a; a = d; c = ((h >> 20) & 1023)/1023.0
                elif d < b: b = d
        d1[i] = a; d2[i] = b; cid[i] = c
    return d1, d2, cid
def voronoi(x, y, seed=0):
    x = np.asarray(x, np.float64); y = np.asarray(y, np.float64)
    a, b, c = (_vor if np.size(x) > 3000 else _vor1)(np.ascontiguousarray(x).ravel(), np.ascontiguousarray(y).ravel(), seed)
    return a.reshape(x.shape), b.reshape(x.shape), c.reshape(x.shape)

@njit(cache=True)
def _vor1(x, y, s):
    d1 = np.empty(x.size); d2 = np.empty(x.size); cid = np.empty(x.size)
    for i in range(x.size):
        ix = int(np.floor(x[i])); iy = int(np.floor(y[i])); a = 9.0; b = 9.0; c = 0.0
        for j in range(-1, 2):
            for k in range(-1, 2):
                h = _h(ix+j, iy+k, s)
                px = ix+j + (h & 1023)/1023.0 - x[i]; py = iy+k + ((h >> 10) & 1023)/1023.0 - y[i]
                d = np.sqrt(px*px+py*py)
                if d < a: b = a; a = d; c = ((h >> 20) & 1023)/1023.0
                elif d < b: b = d
        d1[i] = a; d2[i] = b; cid[i] = c
    return d1, d2, cid
def voronoi(x, y, seed=0):
    x = np.asarray(x, np.float64); y = np.asarray(y, np.float64)
    a, b, c = (_vor if np.size(x) > 3000 else _vor1)(np.ascontiguousarray(x).ravel(), np.ascontiguousarray(y).ravel(), seed)
    return a.reshape(x.shape), b.reshape(x.shape), c.reshape(x.shape)

@njit(inline='always')
def _h3(ix, iy, iz, s):
    n = (ix*374761393 + iy*668265263 + iz*2147483647 + s*974634777) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0

@njit(parallel=True, cache=True)
def _n3(p, oct, s):
    out = np.empty(len(p))
    for i in prange(len(p)):
        r = 0.0; a = 0.5; f = 1.0
        for o in range(oct):
            x = p[i,0]*f+o*3.7; y = p[i,1]*f+o*5.1; z = p[i,2]*f+o*1.3
            ix = int(np.floor(x)); iy = int(np.floor(y)); iz = int(np.floor(z)); x -= ix; y -= iy; z -= iz
            x = x*x*(3-2*x); y = y*y*(3-2*y); z = z*z*(3-2*z); v = 0.0
            for j in range(8):
                a0 = j & 1; b0 = (j >> 1) & 1; c0 = j >> 2
                v += _h3(ix+a0, iy+b0, iz+c0, s+o) * (x if a0 else 1-x) * (y if b0 else 1-y) * (z if c0 else 1-z)
            r += (v*2-1)*a; a *= .5; f *= 2.03
        out[i] = r
    return out
def noise3(p, oct=3, seed=0): return _n3(np.ascontiguousarray(p, np.float64).reshape(-1, 3), oct, seed)

@njit(cache=True)
def erode(h, drops, seed=1, inertia=.05, cap=4., dep=.3, ero=.3, evap=.02, grav=4., life=40):
    """Droplet hydraulic erosion on a square grid (cell units). Gives mountains real gullies and fans."""
    np.random.seed(seed); n = h.shape[0]; flow = np.zeros_like(h)
    for q in range(drops):
        x = np.random.random()*(n-4)+1; y = np.random.random()*(n-4)+1; dx = 0.; dy = 0.; v = 1.; w = 1.; s = 0.
        for l in range(life):
            i = int(y); j = int(x); fx = x-j; fy = y-i
            gx = (h[i,j+1]-h[i,j])*(1-fy)+(h[i+1,j+1]-h[i+1,j])*fy
            gy = (h[i+1,j]-h[i,j])*(1-fx)+(h[i+1,j+1]-h[i,j+1])*fx
            z = h[i,j]*(1-fx)*(1-fy)+h[i,j+1]*fx*(1-fy)+h[i+1,j]*(1-fx)*fy+h[i+1,j+1]*fx*fy
            dx = dx*inertia-gx*(1-inertia); dy = dy*inertia-gy*(1-inertia); m = np.sqrt(dx*dx+dy*dy)
            if m < 1e-9: break
            dx /= m; dy /= m; nx = x+dx; ny = y+dy
            if nx < 1 or ny < 1 or nx >= n-2 or ny >= n-2: break
            a = int(ny); b = int(nx); fx2 = nx-b; fy2 = ny-a
            z2 = h[a,b]*(1-fx2)*(1-fy2)+h[a,b+1]*fx2*(1-fy2)+h[a+1,b]*(1-fx2)*fy2+h[a+1,b+1]*fx2*fy2
            dz = z2-z; c = max(-dz, .01)*v*w*cap
            if s > c or dz > 0:
                k = min(dz, s) if dz > 0 else (s-c)*dep
                s -= k; k2 = k
            else:
                k2 = -min((c-s)*ero, -dz); s -= k2
            h[i,j] += k2*(1-fx)*(1-fy); h[i,j+1] += k2*fx*(1-fy); h[i+1,j] += k2*(1-fx)*fy; h[i+1,j+1] += k2*fx*fy
            flow[i,j] += w; v = np.sqrt(max(v*v-dz*grav, .01)); w *= 1-evap; x = nx; y = ny
    return h, flow
