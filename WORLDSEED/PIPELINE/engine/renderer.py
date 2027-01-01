"""WORLDSEED deferred renderer. One Scene in, one 1080p frame out. Works on any OpenGL 4.5 device, incl. CPU (llvmpipe)."""
import os, math, time
import numpy as np, moderngl
from . import shaders as S
SM = 1536; HALF = True
V3 = lambda *a: np.array(a, np.float64)

def norm(v): v = np.asarray(v, np.float64); return v / max(np.linalg.norm(v), 1e-12)
def look(eye, tgt, roll=0.0):
    f = norm(np.subtract(tgt, eye)); r = np.cross(f, [0, 0, 1.0]); r = norm(r) if np.linalg.norm(r) > 1e-5 else V3(1, 0, 0); u = np.cross(r, f)
    if roll: c, s = math.cos(roll), math.sin(roll); r, u = r*c + u*s, u*c - r*s
    M = np.eye(4); M[0, :3] = r; M[1, :3] = u; M[2, :3] = -f; M[:3, 3] = M[:3, :3] @ -np.asarray(eye, float); return M, r, u, f
def persp(fovy, asp, n, f):
    t = 1/math.tan(fovy/2); P = np.zeros((4, 4)); P[0, 0] = t/asp; P[1, 1] = t; P[2, 2] = (f+n)/(n-f); P[2, 3] = 2*f*n/(n-f); P[3, 2] = -1; return P
def ortho(r, d): P = np.eye(4); P[0, 0] = P[1, 1] = 1/r; P[2, 2] = -1/d; return P
def halton(i, b):
    f, r = 1.0, 0.0
    while i > 0: f /= b; r += f*(i % b); i //= b
    return r

class MeshData:
    """CPU mesh. pos,nrm (n,3) col (n,4: rgb+ao) ext (n,4: translucency, roughness, emissive, wind-flex)."""
    def __init__(s, pos, idx, nrm=None, col=None, ext=None, bone=None, wgt=None):
        s.pos = np.asarray(pos, 'f4'); s.idx = np.asarray(idx, 'i4').reshape(-1, 3); n = len(s.pos)
        s.nrm = np.asarray(nrm, 'f4') if nrm is not None else calc_normals(s.pos, s.idx)
        def full(a, d): 
            if a is None: a = d
            return np.broadcast_to(np.asarray(a, 'f4'), (n, 4)).copy()
        s.col = full(col, (.7, .7, .7, 1)); s.ext = full(ext, (0, .8, 0, 0)); s.bone = bone; s.wgt = wgt
    def xf(s, M=None, scale=1.0, t=(0, 0, 0)):
        M = np.eye(3) if M is None else np.asarray(M); p = (s.pos*scale) @ M.T + np.asarray(t); return MeshData(p, s.idx, s.nrm @ M.T, s.col, s.ext, s.bone, s.wgt)
    @staticmethod
    def join(ms):
        o = np.cumsum([0]+[len(m.pos) for m in ms[:-1]]); c = np.concatenate
        b = None if ms[0].bone is None else c([m.bone for m in ms]); w = None if ms[0].wgt is None else c([m.wgt for m in ms])
        return MeshData(c([m.pos for m in ms]), c([m.idx+k for m, k in zip(ms, o)]), c([m.nrm for m in ms]), c([m.col for m in ms]), c([m.ext for m in ms]), b, w)
def calc_normals(p, f):
    n = np.zeros_like(p, 'f8'); a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; fn = np.cross(b-a, c-a)
    for k in range(3):
        for ax in range(3): n[:, ax] += np.bincount(f[:, k], fn[:, ax], minlength=len(p))
    return (n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)).astype('f4')

class Draw:
    """mat: TERRAIN|ROCK|GEN|GHOST. inst (n,16): 3x4 rows + tint rgb + extra. bones(t)->(k,3,4). model(t)->4x4."""
    def __init__(s, mesh, mat='GEN', inst=None, bones=None, model=None, u=None, casc=3, two=False, grow=None, shadow=True, vis=None):
        s.mesh, s.mat, s.inst, s.bones, s.model, s.u, s.casc, s.two, s.grow, s.shadow, s.vis = mesh, mat, inst, bones, model, u or {}, casc, two, grow, shadow, vis; s.va = {}

class Scene:
    def __init__(s, **k):
        s.env = dict(uSun=norm((.6, -.5, .35)), uSunCol=(7.5, 5.2, 3.3), uZen=(.16, .30, .52), uHor=(.75, .55, .42), uGnd=(.34, .18, .09), uAmb=1.55, uFog=(.0012, .02, 0., 1.), uFogTint=(1, 1, 1),
            uCloud=(.42, .9, 1., 1.), uStars=0., uMoonA=(0, 0, 0, 0), uMoonB=(0, 0, 0, 0), uMoonCol=(.8, .72, .66), uCloudShadow=0., uWind=(1, .3, .15, 0), uAOr=1.0, uShR=.12, uUnder=(0, 0, 0, 0), uUnderCol=(0, 0, 0), uUnderAbs=(0, 0, 0), uRim=(.25, 0, 0, 0),
            uMoonSun=(0., 0., 0.), uLight2=(0, 0, 1), uLight2C=(0, 0, 0), uVol=(0, 200, .4, .7), uVolTint=(1, 1, 1), uGrade=(1., 1.05, 1.08, .09), uLift=(0, 0, 0), uGain=(1, 1, 1), uVig=.55, uSharp=.35, uDof=(10, 0, 14, 1), uMB=.5, uShadowOn=1.)
        s.env.update(k); s.draws = []; s.ghosts = []; s.particles = []; s.lights = None; s.cam = None; s.water = None; s.rings = None; s.planet = None; s.dyn = None
        s.casc = (18., 75., 420.); s.near, s.far = .25, 30000.; s.overlay = None; s.fade = None; s.smdepth = 3.0

class Renderer:
    def __init__(s, W=1920, H=1080):
        s.W, s.H = W, H; s.ctx = c = moderngl.create_standalone_context(backend='egl', require=430); s.P = {}; s.vao0 = None
        T = lambda w, h, n, d, lin=True: s._tex(w, h, n, d, lin)
        s.t0 = T(W, H, 4, 'f1', False); s.t1 = T(W, H, 4, 'f2', False); s.t2 = T(W, H, 4, 'f2', False); s.vel = T(W, H, 2, 'f2', False); s.dep = c.depth_texture((W, H)); s.dep.compare_func = ''; s.dep.filter = (moderngl.NEAREST,)*2
        s.g = c.framebuffer([s.t0, s.t1, s.t2, s.vel], s.dep)
        s.sh = c.depth_texture((SM*3, SM)); s.sh.compare_func = '<='; s.sh.filter = (moderngl.LINEAR,)*2; s.sh.repeat_x = s.sh.repeat_y = False; s.fsh = c.framebuffer([], s.sh)
        s.ao = T(W//2, H//2, 1, 'f1'); s.fao = c.framebuffer([s.ao]); s.vol = T(W//4, H//4, 4, 'f2'); s.fvol = c.framebuffer([s.vol])
        s.hdr = T(W, H, 4, 'f2'); s.lin = T(W, H, 1, 'f4', False); s.fl = c.framebuffer([s.hdr, s.lin]); s.hdr2 = T(W, H, 4, 'f2'); s.lin2 = T(W, H, 1, 'f4', False); s.vel2 = T(W, H, 2, 'f2', False); s.fw = c.framebuffer([s.hdr2, s.lin2, s.vel2])
        s.fadd = [c.framebuffer([s.hdr]), c.framebuffer([s.hdr2])]; s.h = [T(W, H, 4, 'f2'), T(W, H, 4, 'f2')]; s.fh = [c.framebuffer([x]) for x in s.h]; s.post = T(W, H, 4, 'f2'); s.fpost = c.framebuffer([s.post])
        s.bl = [T(max(W >> i, 4), max(H >> i, 4), 4, 'f2') for i in range(1, 7)]; s.fbl = [c.framebuffer([x]) for x in s.bl]; s.out = T(W, H, 3, 'f1'); s.fout = c.framebuffer([s.out]); s.over = T(1920, 1080, 4, 'f1'); s.okey = None
        s.hi = 0; s.reset(); s.time = {}
    def _tex(s, w, h, n, d, lin): t = s.ctx.texture((w, h), n, dtype=d, alignment=1); t.filter = (moderngl.LINEAR if lin else moderngl.NEAREST,)*2; t.repeat_x = t.repeat_y = False; return t
    def reset(s): s.first = True; s.fi = 0; s.okey = None
    def prog(s, key, vs, fs, defs=()):
        if key not in s.P:
            d = ''.join(f'#define {x}\n' for x in defs); f = lambda x: x.replace('//COMMON', S.COMMON).replace('//RECON', S.RECON).replace('//SHADOW', S.SHADOWLIB.replace('SMRES', f'{SM}.')).replace('#version 450', '#version 450\n'+d, 1); s.P[key] = s.ctx.program(vertex_shader=f(vs), fragment_shader=f(fs))
        return s.P[key]
    @staticmethod
    def setu(p, d):
        for k, v in d.items():
            if k in p:
                m = p[k]
                if isinstance(v, np.ndarray) and v.shape == (4, 4) and m.array_length == 1: m.write(v.T.astype('f4').tobytes())
                elif isinstance(v, np.ndarray) or (isinstance(v, (list, tuple)) and len(v) and isinstance(v[0], (list, tuple, np.ndarray))): 
                    b = np.asarray(v, 'f4'); m.write(b.tobytes()) if m.array_length == 1 or b.size*4 == m.array_length*m.dimension*4 else m.write(np.resize(np.concatenate([b.ravel(), np.zeros(m.array_length*m.dimension)]), m.array_length*m.dimension).astype('f4').tobytes())
                elif isinstance(v, (list, tuple)): m.value = tuple(float(x) for x in v)
                else: m.value = v
    def fsq(s, key, fs, fbo, tex, u, vp=None):
        p = s.prog(key, S.FSQ, fs); fbo.use()
        if vp: fbo.viewport = vp
        for i, (n, t) in enumerate(tex.items()):
            if n in p: t.use(i); p[n].value = i
        s.setu(p, u); va = s.va0.get(key) if hasattr(s, 'va0') else None
        if not hasattr(s, 'va0'): s.va0 = {}
        if va is None: va = s.va0[key] = s.ctx.vertex_array(p, [])
        va.render(moderngl.TRIANGLES, 3)
    def vao(s, d, p, key):
        if key in d.va: return d.va[key]
        c = s.ctx; m = d.mesh
        if not hasattr(m, 'vb'):
            m.vb = c.buffer(np.concatenate([m.pos, m.nrm, m.col, m.ext], 1).astype('f4').tobytes()); m.ib = c.buffer(m.idx.astype('i4').tobytes())
            if m.bone is not None: m.bb = c.buffer(m.bone.astype('u1').tobytes()); m.wb = c.buffer(m.wgt.astype('f4').tobytes())
        def fmt(sizes, names, suf=''):
            f, a = [], []
            for z, n in zip(sizes, names):
                if n in p: f.append(f'{z}f4'); a.append(n)
                else: f.append(f'{z*4}x1')
            return ' '.join(f)+suf, a
        L = []; f, a = fmt((3, 3, 4, 4), ('aPos', 'aNrm', 'aCol', 'aExt')); L.append((m.vb, f, *a))
        if d.bones is not None: L += [(m.bb, '4u1', 'aBone'), (m.wb, '4f4', 'aWgt')]
        if d.inst is not None:
            if not hasattr(d, 'ibuf'): d.ibuf = c.buffer(d.inst.astype('f4').tobytes())
            f, a = fmt((4, 4, 4, 4), ('iA', 'iB', 'iC', 'iT'), '/i'); L.append((d.ibuf, f, *a))
        d.va[key] = c.vertex_array(p, L, index_buffer=m.ib, index_element_size=4); return d.va[key]
    def pose(s, d, t):
        c = d.__dict__.setdefault('poses', {}); k = round(t*960)
        if k not in c:
            if len(c) > 3: c.pop(next(iter(c)))
            c[k] = np.asarray(d.bones(t))
        return c[k]
    def cull(s, d, t, tag):
        """drop instances / animals outside the camera frustum (or outside the shadow cascade). Returns the instance count to draw."""
        m = d.mesh; v = s.view.get(tag)
        if not hasattr(m, 'mc'): a, b = m.pos.min(0), m.pos.max(0); m.mc = (a+b)/2; m.mr = float(np.linalg.norm(m.pos-m.mc, axis=1).max())*1.05+.05
        if d.bones is not None:
            if v is None or getattr(d, 'dyn', None) is not None or d.mat == 'GHOST': return 1
            if getattr(d, 'ct', None) != t: B = s.pose(d, t)[0].reshape(3, 4); d.cw = B[:, :3] @ m.mc+B[:, 3]; d.cr = m.mr*np.linalg.norm(B[:, 0])*1.35; d.ct = t
            return int(v(d.cw[None], np.array([d.cr]))[0])
        if d.inst is None: return 1
        n = len(d.inst)
        if v is None or n < 3: return n
        if not hasattr(d, 'ic'): I = d.inst; d.isc = np.linalg.norm(I[:, [0, 4, 8]], axis=1); d.ic = np.stack([I[:, 0:3] @ m.mc+I[:, 3], I[:, 4:7] @ m.mc+I[:, 7], I[:, 8:11] @ m.mc+I[:, 11]], 1); d.ir = d.isc*m.mr*1.15
        k = v(d.ic, d.ir); nk = int(k.sum())
        if nk:
            if not hasattr(d, 'ibuf'): d.ibuf = s.ctx.buffer(d.inst.astype('f4').tobytes(), dynamic=True)
            d.ibuf.write((d.inst[k] if nk < n else d.inst).astype('f4').tobytes())
        return nk
    def draw(s, d, fs, tag, u, t, pt):
        if d.vis and not (d.vis[0] <= t <= d.vis[1]): return
        ni = s.cull(d, t, tag)
        if ni == 0: return
        defs = [d.mat] if tag != 'S' else []
        if d.mat == 'TERRAIN' and tag == 'S': defs = ['TERRAIN']
        if d.bones is not None: defs.append('SKIN')
        elif d.inst is not None: defs.append('INST')
        key = (tag, *defs); p = s.prog(key, S.GEO_VS, fs, defs); I = np.eye(4)
        s.setu(p, u); s.setu(p, dict(uModel=d.model(t) if d.model else I, uPModel=d.model(pt) if d.model else I, uSkin=(0., 0., 0., 0.), uGrow=float(d.grow(t)) if d.grow else 1., uVegK=1.)); s.setu(p, d.u)
        if getattr(d, 'ut', None): s.setu(p, d.ut(t))
        if d.bones is not None:
            if getattr(d, 'bt', None) != t:
                A = s.pose(d, t); B = s.pose(d, pt); a = A.astype('f4').tobytes(); b = B.astype('f4').tobytes()
                if not hasattr(d, 'b0'): d.b0 = s.ctx.buffer(a); d.b1 = s.ctx.buffer(b)
                else: d.b0.write(a); d.b1.write(b)
                d.bt = t
            d.b0.bind_to_storage_buffer(0); d.b1.bind_to_storage_buffer(1)
            if 'uBase' in p: p['uBase'].value = 0
        va = s.vao(d, p, key)
        if getattr(d, 'dyn', None) is not None and getattr(d, 'dt', None) != t:
            q, n = d.dyn(t); m = d.mesh; m.vb.write(np.concatenate([q, n, m.col, m.ext], 1).astype('f4').tobytes()); d.dt = t
        if d.two: s.ctx.disable(moderngl.CULL_FACE)
        else: s.ctx.enable(moderngl.CULL_FACE)
        v = s.view.get(tag); m = d.mesh
        if getattr(m, 'tc', None) is not None and v is not None and d.model is None:   # terrain: draw only the tiles this pass can see
            k = np.nonzero(v(m.tc, m.tr))[0]
            if len(k) == 0: return
            c = np.zeros((len(k), 5), 'u4'); c[:, 0] = m.tn; c[:, 1] = 1; c[:, 2] = k*m.tn
            if not hasattr(m, 'cmd'): m.cmd = s.ctx.buffer(reserve=len(m.tc)*20, dynamic=True)
            m.cmd.write(c.tobytes()); va.render_indirect(m.cmd, moderngl.TRIANGLES, count=len(k)); return
        va.render(moderngl.TRIANGLES, instances=ni)
    def frame(s, sc, t, dt=1/24., frame=None):
        c = s.ctx; W, H = s.W, s.H; pt = t-dt; tm = s.time; t00 = time.time(); E = dict(sc.env)
        if sc.dyn: E.update(sc.dyn(t))
        cam = sc.cam(t); eye, tgt, fov = np.asarray(cam[0], float), np.asarray(cam[1], float), cam[2]; roll = cam[3] if len(cam) > 3 else 0.
        V, R, U, F = look(eye, tgt, roll); P = persp(math.radians(fov), W/H, sc.near, sc.far); j = s.fi % 16 + 1; Pj = P.copy(); Pj[0, 2] += (halton(j, 2)*2-1)/W; Pj[1, 2] += (halton(j, 3)*2-1)/H
        pc = sc.cam(pt); PV = P.copy() if len(pc) < 3 else persp(math.radians(pc[2]), W/H, sc.near, sc.far); PV = PV @ look(pc[0], pc[1], pc[3] if len(pc) > 3 else 0.)[0]
        VPj, VPn = Pj @ V, P @ V; Vr = V.copy(); inv = np.linalg.inv(VPj)
        E['uSun'] = norm(E['uSun']); E['uUnder'] = tuple(map(float, E['uUnder']))
        u = dict(E, uEye=tuple(eye), uTime=float(t), uPTime=float(pt), uPix=2*math.tan(math.radians(fov)/2)/H, uRes=(W, H), uFrame=float(s.fi % 64), uVP=VPj, uVPn=VPn, uPVP=PV, uInv=inv)
        for k in ('uSun',): u[k] = tuple(u[k])
        c.disable(moderngl.BLEND); c.depth_func = '<'
        tv = math.tan(math.radians(fov)/2)*1.04+.01; th_ = tv*W/H
        def fr(c, r): q = c-eye; z = q @ F; return (z > -r) & (np.abs(q @ R) < np.maximum(z, 0)*th_+r*math.hypot(1, th_)) & (np.abs(q @ U) < np.maximum(z, 0)*tv+r*math.hypot(1, tv))
        s.view = {'G': fr, 'X': fr}
        if sc.planet is None:
            # shadows
            SMs = []; sun = np.array(u['uSun'])
            if E['uShadowOn'] > .5:
                s.fsh.use(); c.enable(moderngl.DEPTH_TEST); have = HALF and not sc.dyn and not s.first and len(getattr(s, 'SMs', [])) == 3; keep = (have or not HALF) and not sc.dyn and not s.first and s.fi % 4 != 0 and len(getattr(s, 'SMs', [])) == 3
                for i, r in enumerate(sc.casc):
                    if i == 2 and keep: SMs.append(s.SMs[2]); continue   # the far shadow layer is refreshed every 4th frame
                    if i == 1 and have and sc.casc[1] >= 55 and s.fi % 2: SMs.append(s.SMs[1]); continue   # middle layer: every 2nd frame (not in fast, close shots)
                    s.fsh.clear(depth=1., viewport=(i*SM, 0, SM, SM))
                    ctr = eye + F*r*.72; M = look(ctr+sun, ctr)[0]; q = (M @ np.append(ctr, 1))[:3]; B = M.copy(); tx = 2*r/SM; o = M[:3, :3] @ ctr; B[:3, 3] = -o + np.array([o[0] % tx, o[1] % tx, 0]); m = ortho(r, r*sc.smdepth) @ B; SMs.append(m)
                    s.fsh.viewport = (i*SM, 0, SM, SM); s.view['S'] = lambda c, q, m=m, r=r: (np.abs(c @ m[0, :3]+m[0, 3])*r < r+q) & (np.abs(c @ m[1, :3]+m[1, 3])*r < r+q)
                    for d in sc.draws:
                        if d.shadow and i < d.casc and i >= getattr(d, 'cmin', 0): s.draw(d, S.SHADOW_FS, 'S', dict(u, uVP=m), t, pt)
                s.SMs = SMs
            else: SMs = [np.eye(4)]*3
            u['uSM'] = np.stack([m.T for m in SMs]).reshape(3, 16); u['uSMr'] = sc.casc
            t1 = time.time()
            s.g.use(); s.g.viewport = (0, 0, W, H); s.g.clear(0, 0, 0, 0, depth=1.); c.enable(moderngl.DEPTH_TEST)
            for d in sc.draws: getattr(d, 'geo', True) and s.draw(d, S.GEO_FS, 'G', u, t, pt)
            c.finish(); t2 = time.time(); c.disable(moderngl.DEPTH_TEST | moderngl.CULL_FACE)
            s.fsq('ao', S.AO_FS, s.fao, dict(tDepth=s.dep, t1=s.t1), u); vol = E['uVol'][0] > 0
            if vol: s.fsq('vol', S.VOL_FS, s.fvol, dict(tDepth=s.dep, tShadow=s.sh), u)
            L = sc.lights(t) if sc.lights else []; u['uNL'] = len(L)
            if L: u['uLP'] = np.array([l[:4] for l in L]); u['uLC'] = np.array([l[4:7] for l in L])
            u['uVolOn'] = 1. if vol else 0.
            s.fsq('light', S.LIGHT_FS, s.fl, dict(tDepth=s.dep, t0=s.t0, t1=s.t1, t2=s.t2, tAO=s.ao, tVol=s.vol, tShadow=s.sh), u); cur, lin, vel, fa = s.hdr, s.lin, s.vel, s.fadd[0]
            if sc.water:
                rg = sc.rings(t) if sc.rings else []; w = dict(sc.water); 
                if callable(w.get('uWater')): w['uWater'] = w['uWater'](t)
                u['uNR'] = len(rg)
                if rg: u['uRing'] = np.array(rg)
                s.fsq('water', S.WATER_FS, s.fw, dict(tDepth=s.dep, tCol=s.hdr, tLin=s.lin, tVel=s.vel), dict(u, **w)); cur, lin, vel, fa = s.hdr2, s.lin2, s.vel2, s.fadd[1]
        else:
            c.disable(moderngl.DEPTH_TEST | moderngl.CULL_FACE); u.update(sc.planet(t)); s.fsq('planet', S.PLANET_FS, s.fl, {}, u); s.vel.write(b'\0'*(W*H*4)) if s.first else None; cur, lin, vel, fa = s.hdr, s.lin, s.vel, s.fadd[0]; t1 = t2 = time.time()
        if sc.ghosts:
            fa.use(); c.enable(moderngl.BLEND); c.blend_func = moderngl.ONE, moderngl.ONE; lin.use(5)
            for d in sc.ghosts: 
                p = s.prog(('X', 'GHOST', *(['SKIN'] if d.bones is not None else ['INST'] if d.inst is not None else [])), S.GEO_VS, S.GHOST_FS, ['GHOST']+(['SKIN'] if d.bones is not None else ['INST'] if d.inst is not None else [])); p['tLin'].value = 5; s.draw(d, S.GHOST_FS, 'X', u, t, pt)
            c.disable(moderngl.BLEND | moderngl.CULL_FACE)
        for fn in sc.particles:
            r = fn(t, eye, F)
            if r is None or len(r[0]) == 0: continue
            pp, cc, xx = (np.asarray(a, 'f4') for a in r); o = np.argsort(-((pp[:, :3]-eye) @ F)); pp, cc, xx = pp[o], cc[o], xx[o]; p = s.prog('part', S.PART_VS, S.PART_FS); fa.use(); c.enable(moderngl.BLEND); c.blend_func = moderngl.ONE, moderngl.ONE_MINUS_SRC_ALPHA
            s.setu(p, dict(u, uRight=tuple(R), uUp=tuple(U))); lin.use(5); p['tLin'].value = 5
            if 'uVP' in p: p['uVP'].write(VPj.T.astype('f4').tobytes())
            b = [c.buffer(a.tobytes()) for a in (pp, cc, xx)]; va = c.vertex_array(p, [(b[0], '4f4/i', 'iP'), (b[1], '4f4/i', 'iC'), (b[2], '4f4/i', 'iX')]); va.render(moderngl.TRIANGLE_STRIP, 4, instances=len(pp)); va.release(); [x.release() for x in b]; c.disable(moderngl.BLEND)
        t3 = time.time(); h0, h1 = s.h[s.hi], s.h[1-s.hi]
        if sc.planet is not None:  # analytic reprojection is overkill for the smooth planet; use supersampled blend only
            s.fsq('taa', S.TAA_FS, s.fh[1-s.hi], dict(tCur=cur, tHist=h0, tVel=vel), dict(uRes=(W, H), uReset=1.))
        else: s.fsq('taa', S.TAA_FS, s.fh[1-s.hi], dict(tCur=cur, tHist=h0, tVel=vel), dict(uRes=(W, H), uReset=1. if s.first else 0.))
        s.hi = 1-s.hi; s.first = False; s.fi += 1
        s.fsq('dof', S.DOF_FS, s.fpost, dict(tCol=h1, tLin=lin, tVel=vel), dict(uRes=(W, H), uDof=E['uDof'], uMB=float(E['uMB'] if sc.planet is None else 0)))
        src = s.post
        for i, f in enumerate(s.fbl): s.fsq('down', S.DOWN_FS, f, dict(tCol=src), dict(uPx=(1./src.width, 1./src.height), uTh=0.)); src = s.bl[i]
        c.enable(moderngl.BLEND); c.blend_func = moderngl.ONE, moderngl.ONE
        for i in range(len(s.bl)-1, 0, -1): s.fsq('up', S.UP_FS, s.fbl[i-1], dict(tCol=s.bl[i]), dict(uPx=(1./s.bl[i].width, 1./s.bl[i].height), uK=1.))
        c.disable(moderngl.BLEND); ov = sc.overlay(t) if sc.overlay else None
        if ov is not None:
            k, img = ov
            if k != s.okey: s.over.write(np.ascontiguousarray(img).tobytes()); s.okey = k
        fd = sc.fade(t) if sc.fade else 0.; fc = (0, 0, 0)
        if isinstance(fd, tuple): fd, fc = fd
        g = E['uGrade']; s.fsq('final', S.FINAL_FS, s.fout, dict(tCol=s.post, tBloom=s.bl[0], tOver=s.over), dict(uRes=(W, H), uGrade=(g[0], g[1], g[2], g[3]/6.*1.), uLift=E['uLift'], uGain=E['uGain'], uFade=float(fd), uFadeCol=fc, uVig=E['uVig'], uFrame=float(s.fi), uOver=1. if ov is not None else 0., uSharp=E['uSharp']))
        b = s.out.read(alignment=1); t4 = time.time(); s.time = dict(shadow=t1-t00, geo=t2-t1, light=t3-t2, post=t4-t3, total=t4-t00)
        return np.frombuffer(b, 'u1').reshape(H, W, 3)[::-1]
