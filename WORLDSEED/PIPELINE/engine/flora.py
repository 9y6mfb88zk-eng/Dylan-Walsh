"""Plants, rocks, mats and scattering. Plant pigment on Erythra is 'cyanthin' - teal - with violet and gold accents."""
import numpy as np, math
from .creature import sphere, grid_mesh, tube, rotz, roty, rotx
from .renderer import MeshData, calc_normals, norm
from .noise import noise3, smooth, mix
from .terrain import cam_samples, visible
A3 = lambda *a: np.array(a, float)
def paint(m, col, ext, ao=None): n = len(m.pos); m.col = np.column_stack([np.broadcast_to(np.clip(col, 0, 1), (n, 3)), np.ones(n) if ao is None else ao]).astype('f4'); e = np.zeros((n, 4)); e[:] = ext; m.ext = e.astype('f4'); return m

def rock(seed, flat=.7, n=22, amp=.38, facets=9):
    r = np.random.default_rng(seed); m = sphere(1., n=n); d = m.dir; R = np.ones(len(d))
    for i in range(facets): f = r.normal(size=3); f /= np.linalg.norm(f); h = r.uniform(.55, .9); c = d @ f; R = np.where(c*R > h, h/np.maximum(c, 1e-6), R)
    R = R*(1+amp*.5*noise3(d*1.3+seed*7, 4, seed)+.05*noise3(d*6, 3, seed+3)); p = d*R[:, None]*A3(1, r.uniform(.7, 1), flat); m = MeshData(p, m.idx); a = smooth(-.6, .25, p[:, 2]); return paint(m, A3(.62, .62, .62), (0, .85, 0, 0), .45+.55*a)
def pillar(seed, h=4., r0=1.):
    """wind-cut stone spire"""
    r = np.random.default_rng(seed); nz, na = 60, 40; z = np.linspace(0, 1, nz); a = np.linspace(0, 2*np.pi, na, endpoint=False); prof = r0*(1.15-.55*z+.28*np.sin(z*9+seed)*np.exp(-z)+.35*smooth(.72, .84, z)*smooth(1.02, .9, z)); P = np.stack([prof[:, None]*np.cos(a), prof[:, None]*np.sin(a), np.broadcast_to((z*h)[:, None], (nz, na))], -1); q = P.reshape(-1, 3)
    o = 1+.24*noise3(np.column_stack([np.tile(np.cos(a), nz)*1.5, np.tile(np.sin(a), nz)*1.5, q[:, 2]*.35])+seed*3, 4, seed)+.07*noise3(q*np.array([1, 1, 4.]), 3, seed); q[:, :2] *= o[:, None]; q[-na:, :2] *= .03; q[-2*na:-na, :2] *= .7; m = grid_mesh(q.reshape(nz, na, 3), True); return paint(m, A3(.62, .62, .62), (0, .85, 0, 0), smooth(-.1, .25, q[:, 2]/h)*.5+.5)

def blade(L, w, bend, az, n=7, base=(0, 0, 0), curl=0.):
    u = np.linspace(0, 1, n); x = bend*u**2*L; z = L*(u-.35*abs(bend)*u**2-curl*u**3); wd = w*np.sin(np.pi*np.clip(u*.82+.18, 0, 1))**.7; y = np.array([-1, 0, 1.]); P = np.stack([x[:, None]-.18*wd[:, None]*np.abs(y)[None], wd[:, None]*y[None], np.broadcast_to(z[:, None], (n, 3))], -1); m = grid_mesh(P @ rotz(az).T+np.array(base)); m.u = np.repeat(u, 3); return m
def tuft(seed, n=18, L=.5, w=.012, bend=.55, ca=(.02, .16, .15), cb=(.12, .45, .36), ctip=(.62, .42, .12), R=.06, flex=.35):
    r = np.random.default_rng(seed); ms = []
    for i in range(n): l = L*r.uniform(.5, 1.1); m = blade(l, w*r.uniform(.7, 1.3), bend*r.uniform(.3, 1.5), r.uniform(0, 6.28), 6, (r.normal()*R, r.normal()*R, -.02)); c = mix(A3(*ca), A3(*cb), m.u[:, None]); c = mix(c, A3(*ctip), smooth(.72, 1, m.u)[:, None]*r.uniform(.2, 1)); paint(m, c*r.uniform(.75, 1.25), (.75, .5, 0, 0), .35+.65*m.u); m.ext[:, 3] = m.u**1.6*flex*l; ms.append(m)
    return MeshData.join(ms)
def paddle(L, W, bend, az, el, base, ca, cb, rim, n=22, k=11, rib=7, sag=.25, trans=.95, glow=0.):
    """broad ribbed frond, arching outward."""
    u = np.linspace(0, 1, n); v = np.linspace(-1, 1, k); wd = W*np.sin(np.pi*np.clip(u*.93+.05, 0, 1))**.8*(1+.05*np.sin(u*rib*6)); e = el-bend*u; s = np.cumsum(np.column_stack([np.cos(e), 0*e, np.sin(e)]), 0)*L/n; nrm_ = np.column_stack([-np.sin(e), 0*e, np.cos(e)]); P = s[:, None]+np.stack([0*v, v, 0*v], 1)[None]*wd[:, None, None]+nrm_[:, None]*((v**2)*sag*W)[None, :, None]; m = grid_mesh(P @ rotz(az).T+np.array(base)); uu = np.repeat(u, k); vv = np.tile(v, n); vein = np.abs(np.sin((uu*rib*2+np.abs(vv)*1.6)*np.pi)); c = mix(A3(*ca), A3(*cb), uu[:, None]); c = c*(.62+.38*smooth(.0, .3, vein))[:, None]; c = mix(c, A3(*rim), (smooth(.80, .98, np.abs(vv))*.8+.5*smooth(.9, 1, uu))[:, None].clip(0, 1)); c = mix(c, A3(*ca)*.5, smooth(.10, .03, np.abs(vv))[:, None]*.7); paint(m, c, (trans, .42, glow, 0), .55+.45*uu); m.ext[:, 3] = uu**1.5*.16*L; return m
def revolve(z, r, n=20, lob=0, lobn=6, tw=0.):
    a = np.linspace(0, 2*np.pi, n, endpoint=False); R = r[:, None]*(1+lob*np.cos(lobn*a[None]+tw*z[:, None])); return grid_mesh(np.stack([R*np.cos(a), R*np.sin(a), np.broadcast_to(z[:, None], R.shape)], -1), True)
def cistern(seed, H=5.5, young=1.):
    """CISTERN TREE: swollen water-storing trunk, crown of arching fronds, hanging water-fruit."""
    r = np.random.default_rng(seed); nz, na = 64, 56; u = np.linspace(0, 1, nz); z = u*H; rad = H*(.075+.105*np.exp(-((u-.27)/.20)**2)+.05*np.exp(-u*22)-.035*smooth(.45, .9, u)+.014*np.sin(u*17+seed)); a = np.linspace(0, 2*np.pi, na, endpoint=False); q = np.stack([np.cos(a)[None]*rad[:, None], np.sin(a)[None]*rad[:, None], np.broadcast_to(z[:, None], (nz, na))], -1).reshape(-1, 3); uu = np.repeat(u, na); aa = np.tile(a, nz)
    n = noise3(q*np.array([2.2, 2.2, .7])/H*5+seed, 4, seed); n2 = noise3(q*np.array([7, 7, 1.6])/H*5+seed, 3, seed+2); tw = aa+uu*1.6; but = np.exp(-uu*14)*.55*np.maximum(np.cos(5*aa+seed), 0)**2; f = 1+.34*n+.13*np.abs(n2)+.07*np.cos(7*tw)+but; q[:, 0] *= f; q[:, 1] *= f; q[:, 0] += H*.05*np.sin(uu*2.6+seed); q[:, 1] += H*.04*np.sin(uu*3.1+seed*2); m = grid_mesh(q.reshape(nz, na, 3), True)
    c = mix(A3(.085, .040, .036), A3(.27, .135, .085), smooth(-.3, .45, n2+n*.5)[:, None]); c = mix(c, A3(.02, .15, .145), (smooth(-.05, .3, n)*smooth(.08, .25, uu)*smooth(.95, .5, uu)*.85)[:, None]); c *= (.80+.20*np.sin(uu*58+n*6))[:, None]; paint(m, c, (.10, .62, .0, 0), (.45+.55*smooth(0, .1, uu))*(.72+.28*np.cos(7*tw))); ms = [m]; top = A3(H*.05*math.sin(2.6+seed), H*.04*math.sin(3.1+seed*2), H*.97); nf = 30
    for i in range(nf): az = i*2.39996+r.uniform(-.3, .3); el = 1.45-.068*i+r.uniform(-.12, .12); L = H*r.uniform(.46, .70)*(1-.006*i); g = r.uniform(.75, 1.2); ms.append(paddle(L, L*r.uniform(.055, .085), r.uniform(1.3, 2.3), az, el, top, A3(.010, .085, .10)*g, A3(.035, .27, .25)*g, (.40, .13, .30) if seed % 2 else (.55, .29, .07), n=18, k=7, rib=9))
    for i in range(9): az = i*2.4+1; q = H*r.uniform(.10, .17); s0 = top+A3(math.cos(az)*.1*H*.3, math.sin(az)*.1*H*.3, -.02*H); s1 = s0+A3(math.cos(az)*q, math.sin(az)*q, -H*r.uniform(.05, .13)); t = tube([s0, mix(s0, s1, .5)+A3(0, 0, .05*H), s1], .010*H*.6, 6); paint(t, A3(.06, .20, .18), (.3, .5, 0, 0)); b = sphere(H*r.uniform(.016, .027), s1-A3(0, 0, H*.03), 12, (1, 1, 1.45)); paint(b, mix(A3(.04, .30, .27), A3(.42, .20, .05), smooth(.1, -.8, b.dir[:, 2])[:, None]), (1., .18, .30, 0)); t.ext[:, 3] = b.ext[:, 3] = .02; ms += [t, b]
    return MeshData.join(ms)
def sailfan(seed, H=2., gold=False):
    """SAILFAN: fog-harvesting fan held broadside to the wind."""
    r = np.random.default_rng(seed); ms = []; nb = r.integers(2, 4)
    for q in range(nb):
        h = H*r.uniform(.6, 1.05); az = r.uniform(-.4, .4)+q*.9; off = A3(r.normal()*.14*H, r.normal()*.14*H, 0); st = tube([off, off+A3(0, 0, h*.25), off+A3(.02*h, 0, h*.42)], np.array([.035, .022, .018])*h, 8); paint(st, A3(.20, .10, .08), (.1, .6, 0, 0)); ms.append(st); na, nr_ = 97, 26; a = np.linspace(-1.25, 1.25, na); rr = np.linspace(0, 1, nr_); ed = .56*h*(1-.13*(1-np.abs(np.sin(a*8+q))**.55))*(1-.10*np.abs(a)**2)*(1+.05*np.sin(a*3.1+q*2+seed)); P = np.stack([(.035*h*np.cos(a*16+2*q)[:, None]*rr[None]**2+.10*h*rr[None]**2), np.sin(a)[:, None]*rr[None]*ed[:, None], h*.40+np.cos(a)[:, None]*rr[None]*ed[:, None]], -1); m = grid_mesh(P.reshape(-1, 3).dot(rotz(az).T).reshape(P.shape)+off); rv = np.tile(rr, na); av = np.repeat(a, nr_); rib = smooth(.0, .22, np.abs(np.sin(av*8+q))); nn = noise3(np.column_stack([av*7, rv*9, 0*rv+seed+q]), 4, seed); cr = smooth(.0, .12, np.abs(np.sin(rv*26+np.abs(np.sin(av*8+q))*2.2+nn*1.5))); cb = A3(.50, .235, .045) if gold else A3(.022, .225, .215); c = mix(A3(.008, .06, .085), cb, smooth(0, .8, rv+nn*.25)[:, None]); c = mix(c, A3(.19, .035, .13), (smooth(.50, .62, rv+nn*.15)*smooth(.84, .70, rv+nn*.15))[:, None]*.55); c = mix(c, A3(.62, .33, .09), smooth(.93, 1, rv+nn*.03)[:, None]*.75); c *= (.42+.58*rib)[:, None]*(.72+.28*cr)[:, None]*(.85+.5*nn)[:, None]; paint(m, c, (1., .45, 0, 0), .5+.5*rv); m.ext[:, 3] = rv**2*.10*h; ms.append(m)
    return MeshData.join(ms)
def glowbulbs(seed, S=.3, col=(.12, .85, .70)):
    r = np.random.default_rng(seed); ms = []
    for i in range(r.integers(6, 11)):
        h = S*r.uniform(.5, 1.5); o = A3(r.normal()*S*.5, r.normal()*S*.5, -.02); t = tube([o, o+A3(r.normal()*.05, 0, h*.6), o+A3(r.normal()*.1*S, r.normal()*.1*S, h)], np.array([.05, .03, .025])*S, 7); paint(t, A3(.04, .18, .17), (.5, .5, 0, 0), np.repeat([.4, .8, 1], 7)); b = sphere(S*r.uniform(.07, .15), t.pos[-7:].mean(0), 12, (1, 1, .82)); f = b.dir[:, 2]; nb_ = noise3(b.dir*3+i, 3, 2); paint(b, mix(mix(A3(*col)*.16, A3(*col)*.50, smooth(-.3, .4, nb_)[:, None]), A3(.30, .05, .16), smooth(.1, .9, f)[:, None]*.8), (1., .20, .35, 0)); t.ext[:, 3] = np.repeat([0, .02, .05], 7); b.ext[:, 3] = .05; ms += [t, b]
    return MeshData.join(ms)
def coil(seed, H=1.6):
    """COILFROND: spiral stems that unroll after rain, fringed with small blades."""
    r = np.random.default_rng(seed); ms = []; N = r.integers(8, 12)
    for i in range(N):
        h = H*r.uniform(.5, 1.1); az = i*2.4+r.uniform(-.4, .4); s = np.linspace(0, 1, 64); lean = r.uniform(.10, .42); q = np.maximum(s-.50, 0)/.50; th = np.pi/2-lean*(.4+.8*s)-q**1.15*3.4*math.pi; w = (1-.10*s)*(1-.83*q**.8); d = np.column_stack([np.cos(th), 0*th, np.sin(th)]); p = np.cumsum(d*w[:, None], 0)*h/40; nrm = np.column_stack([np.sin(th), 0*th, -np.cos(th)])*-1; R = rotz(az).T; o = A3(r.normal()*.05, r.normal()*.05, -.01)*H; P = p @ R+o; m = tube(P, .024*h*(1-.72*s)+.002, 7, tuple(A3(0, 1, 0) @ R)); u = np.repeat(s, 7); c = mix(A3(.075, .035, .050), A3(.26, .050, .115), smooth(0, .5, u)[:, None]); c = mix(c, A3(.50, .17, .05), smooth(.6, 1, u)[:, None]*.9); paint(m, c, (.5, .4, .04, 0), .4+.6*u); m.ext[:, 3] = u**2*.08*h; ms.append(m)
        for j in range(8, 60, 2):
            L = h*.13*(1-.7*s[j])*r.uniform(.8, 1.2)*(.5+.5*smooth(.1, .3, s[j])); out = -nrm[j] if s[j] < .5 else -nrm[j]
            for sd in (1, -1): a = norm(out*.75+A3(0, sd*.75, 0)+d[j]*.45); b0 = p[j]; wv = np.cross(a, d[j]); wv = wv/np.linalg.norm(wv)*L*.16; Q = np.stack([b0-wv*.3, b0+wv*.3, b0+a*L*.55+wv, b0+a*L*.55-wv, b0+a*L+d[j]*L*.15]) @ R+o; lm = MeshData(Q, np.array([[0, 1, 2], [0, 2, 3], [3, 2, 4]])); paint(lm, mix(A3(.012, .13, .15), A3(.05, .34, .34), r.random()*.6+.4*s[j]), (.9, .4, 0, 0), np.full(5, .6+.4*s[j])); lm.ext[:, 3] = s[j]**2*.08*h; ms.append(lm)
    return MeshData.join(ms)
def mound(seed, h=.8):
    """layered microbial mound"""
    m = sphere(1., n=30); d = m.dir; n = noise3(d*1.6+seed, 4, seed); lay = np.sin((d[:, 2]*1.3+n*.3)*26)*.022; R = 1+n*.35+lay; p = d*R[:, None]*A3(1, 1, h); m = MeshData(p, m.idx); c = mix(A3(.16, .075, .05), A3(.035, .16, .14), smooth(-.1, .9, d[:, 2]+n*.6)[:, None]); c = mix(c, A3(.40, .20, .075), (smooth(.3, .9, np.sin((d[:, 2]*1.3+n*.3)*26))*.5)[:, None]); return paint(m, c, (.12, .45, 0, 0), smooth(-.5, .3, p[:, 2])*.6+.4)
def pad(seed, R=.6):
    m = sphere(1., n=16, sc=(1, 1, .06)); a = np.arctan2(m.pos[:, 1], m.pos[:, 0]); q = np.hypot(m.pos[:, 0], m.pos[:, 1]); m.pos *= np.array([R, R, R], 'f4'); m.pos[:, 2] += R*.10*smooth(.75, 1, q); c = mix(A3(.03, .26, .24), A3(.10, .44, .34), q[:, None]); c = mix(c, A3(.52, .14, .30), smooth(.82, .97, q)[:, None]); c *= (.8+.2*np.sin(a*14))[:, None]; return paint(m, c, (.6, .35, 0, 0))

def scatter(H, cam, T, n, seed=0, dens=None, smin=.7, smax=1.3, dmax=400., area=None, near=0., sink=.0, tint=.18, align=0., maxn=60000, extra=0., ring=None, pw=1.6, clear=()):
    """Camera-weighted scatter -> instance array. dens(x,y,z,slope,masks)->0..1. clear: [(x,y,r)] kept empty."""
    r = np.random.default_rng(seed); S = cam_samples(cam, T, 10); c = S[r.integers(0, len(S))][0]; N = n*6; ix = r.integers(0, len(S), N); ce = np.array([s[0][:2] for s in S])[ix]; f = np.array([s[3][:2]/max(np.linalg.norm(s[3][:2]), 1e-6) for s in S])[ix]
    if area is not None: x = r.uniform(area[0], area[1], N); y = r.uniform(area[2], area[3], N)
    else: d = near+(dmax-near)*r.random(N)**pw; a = r.uniform(-.95, .95, N); x = ce[:, 0]+d*(f[:, 0]*np.cos(a)-f[:, 1]*np.sin(a)); y = ce[:, 1]+d*(f[:, 1]*np.cos(a)+f[:, 0]*np.sin(a))
    z, M, _ = H(x, y); z = np.asarray(z, float).ravel(); e = .3; zx = np.asarray(H(x+e, y)[0]).ravel(); zy = np.asarray(H(x, y+e)[0]).ravel(); gx = (zx-z)/e; gy = (zy-z)/e; sl = np.hypot(gx, gy); p = np.ones(N) if dens is None else np.clip(dens(x, y, z, sl, np.asarray(M).reshape(-1, 4)), 0, 1); k = r.random(N) < p
    for cx, cy, cr in clear: k &= np.hypot(x-cx, y-cy) > cr
    P = np.column_stack([x, y, z]); v, dm = visible(S, P, 6.*smax, 1.15); k &= v & (dm < dmax) & (dm > near*.5); I = np.nonzero(k)[0][:min(n, maxn)]; m = len(I); s = r.uniform(0, 1, m)**1.5*(smax-smin)+smin; a = r.uniform(0, 6.283, m); ca, sa = np.cos(a)*s, np.sin(a)*s; out = np.zeros((m, 16), 'f4'); up = np.column_stack([-gx[I]*align, -gy[I]*align, np.ones(m)]); up /= np.linalg.norm(up, axis=1, keepdims=True)
    X = np.column_stack([ca, sa, np.zeros(m)]); X -= up*(X*up).sum(1, keepdims=True); X *= (s/np.linalg.norm(X, axis=1))[:, None]; Y = np.cross(up, X); Z = up*s[:, None]
    for row in range(3): out[:, row*4] = X[:, row]; out[:, row*4+1] = Y[:, row]; out[:, row*4+2] = Z[:, row]; out[:, row*4+3] = P[I, row]-(sink*s if row == 2 else 0)
    tn = 1+r.uniform(-tint, tint, (m, 3))*np.array([1, .6, .8]); out[:, 12:15] = tn*r.uniform(1-tint, 1+tint, (m, 1)); out[:, 15] = extra; return out
def place(x, y, z, s=1., yaw=0., tint=(1, 1, 1), extra=0.):
    c, q = math.cos(yaw)*s, math.sin(yaw)*s; return np.array([[c, -q, 0, x, q, c, 0, y, 0, 0, s, z, *tint, extra]], 'f4')
