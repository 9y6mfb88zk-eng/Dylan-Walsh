"""VEILKITE (glider), SANDROSE (buried ambusher), LANTERNID (swimming ancestor), microbes."""
import numpy as np, math
from .creature import *

# ---------------------------------------------------------------- VEILKITE
def kite(res=.016):
    c = Creature(); c.chain('sp', [(-.62, 0, 0), (-.1, 0, .03), (.38, 0, .05)]); c.bone('nk0', (.38, 0, .05), (.62, 0, .12)); c.bone('hd', (.62, 0, .12), (1.12, 0, .05)); c.chain('tl', [(-.62, 0, 0), (-1.1, 0, -.02), (-1.6, 0, -.05), (-2.1, 0, -.08), (-2.6, 0, -.1)])
    c.cone('sp0', (-.62, 0, 0), (-.1, 0, .02), .07, .15, .1); c.cone('sp1', (-.1, 0, .02), (.38, 0, .04), .15, .13, .1); c.cone('nk0', (.38, 0, .04), (.62, 0, .12), .11, .075, .06, tag=2); c.ell('hd', (.70, 0, .13), (.14, .085, .08), k=.05, tag=3); c.cone('hd', (.78, 0, .115), (1.16, 0, .03), .045, .010, .04, tag=5); c.cone('hd', (.64, 0, .18), (.36, 0, .30), .045, .012, .04, tag=5)
    for i in range(4): r = [.065, .042, .028, .018, .008]; c.cone(f'tl{i}', c.A[c.names[f'tl{i}']], c.B[c.names[f'tl{i}']], r[i], r[i+1], .04)
    F, B = {}, {}
    for s in (1, -1):
        f = [np.array((.30-.0*i+[0, .16, .18, .02, -.34][i], s*(.08+[0, .62, 1.28, 1.92, 2.5][i]), .05)) for i in range(5)]; b = [np.array((-.30-[0, .22, .36, .44, .62][i], s*(.06+[0, .50, .98, 1.42, 1.82][i]), .02)) for i in range(5)]; F[s], B[s] = f, b; q = 'L' if s > 0 else 'R'
        c.chain(f'f{q}', f); c.chain(f'b{q}', b)
        for i in range(4): c.cone(f'f{q}{i}', f[i], f[i+1], [.055, .038, .026, .016][i], [.038, .026, .016, .007][i], .03, 1 if s > 0 else 2, 1); c.cone(f'b{q}{i}', b[i], b[i+1], [.045, .030, .020, .012][i], [.030, .020, .012, .006][i], .03, 3 if s > 0 else 4, 1)
    c.finish()
    for s in (1, -1): c.attach(eye((.745, s*.066, .155), .026, (.5, s, .25), (.95, .35, .08), 'round'), 'hd'); c.attach(eye((.80, s*.045, .145), .016, (.8, s*.7, .3), (.95, .35, .08), 'round'), 'hd')
    for s in (1, -1):
        q = 'L' if s > 0 else 'R'; nu, nv = 49, 22; U = np.linspace(0, 4, nu); f = np.array([[np.interp(U, range(5), [p[a] for p in F[s]])] for a in range(3)])[:, 0].T; b = np.array([[np.interp(U, range(5), [p[a] for p in B[s]])] for a in range(3)])[:, 0].T; V = np.linspace(0, 1, nv); sc = 1-.0*U; tail = b+np.column_stack([-.26-.22*np.abs(np.cos(U*math.pi)), 0*U, 0*U])*(1-.35*U[:, None]/4)
        tail = f+(tail-f)*(1-.90*np.clip((U-2.5)/1.5, 0, 1)**1.7)[:, None]; P = f[:, None]*(1-V)[None, :, None]+tail[:, None]*V[None, :, None]; P[:, :, 2] += .05*np.sin(V*np.pi)[None]*np.sin(np.minimum(U, 3.6)[:, None]/3.6*np.pi); m = grid_mesh(P); u = np.repeat(U, nv); v = np.tile(V, nu)
        n = noise3(m.pos*4, 3, 2); vein = np.minimum(np.abs(np.sin(u*np.pi*2)), 1); C = mix(np.array([.03, .30, .36]), np.array([.24, .09, .34]), smooth(.1, .9, v+n*.25)[:, None]); C = mix(C, np.array([.80, .33, .07]), smooth(.80, .98, v+.05*np.sin(u*9))[:, None]); ey = np.hypot((u-2.35)*.55, (v-.45)*1.1); C = mix(C, np.array([.85, .42, .08]), (smooth(.30, .25, ey))[:, None]); C = mix(C, np.array([.02, .03, .07]), (smooth(.20, .16, ey))[:, None]); C = mix(C, np.array([.10, .75, .70]), (smooth(.09, .06, ey))[:, None]); C *= (.55+.45*smooth(.02, .16, vein))[:, None]
        m.col = np.column_stack([np.clip(C, 0, 1), np.ones(len(u))]).astype('f4'); m.ext = np.tile(np.array([1.0, .42, .02, 0], 'f4'), (len(u), 1)); iu = np.minimum(u.astype(int), 3); fb = np.array([c.names[f'f{q}{i}'] for i in range(4)])[iu]; bb = np.array([c.names[f'b{q}{i}'] for i in range(4)])[iu]; c.attach_skin(m, np.stack([fb, bb], 1), np.stack([np.clip(1-v, 0, 1), np.clip(v, 0, 1)], 1))
    def paint(P, N, tw): n = noise3(P*8, 3, 1); d = smooth(-.3, .5, N[:, 2]+n*.5); col = mix(np.array([.40, .26, .19]), np.array([.045, .06, .085]), d[:, None]); col = mix(col, np.array([.60, .22, .05]), (smooth(.12, .3, np.sin(P[:, 0]*16)*.5+n*.5)*d*.7)[:, None]); col = mix(col, np.array([.05, .04, .05]), tw[:, 5:6]); e = np.zeros((len(P), 4)); e[:, 0] = .1; e[:, 1] = .5; return col, e
    return c, c.mesh(res, None, paint, pad=.05, soft=.5, name='kite', ver=3)
class Kite:
    """pos(t)->xyz. flap(t)->0..1 flapping amount (0 = soaring)."""
    def __init__(s, c, pos, scale=1., flap=lambda t: .3, phase=0., period=1.5, perch=None): s.c, s.pos, s.k, s.flap, s.ph, s.T, s.perch = c, pos, scale, flap, phase, period, perch
    def bones(s, t):
        c, k, N = s.c, s.k, s.c.names; p = s.pos(t); v = (s.pos(t+.08)-s.pos(t-.08))/.16; a = (s.pos(t+.35)-2*p+s.pos(t-.35))/.1225; sp = np.linalg.norm(v)+1e-6; f = v/sp; side = norm(np.cross((0, 0, 1), f)+1e-9); up0 = np.cross(f, side); bank = np.clip(np.dot(a, side)/7.3, -1.1, 1.1); up = norm(up0*math.cos(bank)+side*math.sin(bank)); side = np.cross(up, f); R = np.stack([f, side, up], 1); A, B = c.A*k, c.B*k; am = s.flap(t); w = 2*math.pi*(t/s.T+s.ph); p = p+up*(-.10*k*math.sin(w-.4)*am)
        PA = p+A @ R.T; PB = p+B @ R.T; PU = c.U @ R.T
        for q, sd in (('L', 1), ('R', -1)):
            for pre, dl in (('f', 0.), ('b', .38)):
                pos = PA[N[f'{pre}{q}0']].copy()
                for i in range(4):
                    j = N[f'{pre}{q}{i}']; d = (c.B[j]-c.A[j])*k; th = .10+.05*math.sin(t*.9+s.ph*7+i)+am*(.52*math.sin(w-dl-i*.55)+.12)-(.05*i)+.03*math.sin(t*9+i*2+dl*5+s.ph*9)*(.4+am); dd = np.array([d[0], d[1]*math.cos(th), abs(d[1])*math.sin(th)+d[2]]); PA[j] = pos; pos = pos+R @ dd; PB[j] = pos; PU[j] = R @ np.array([0, -sd*math.sin(th), math.cos(th)])
        pos = PA[N['tl0']].copy()
        for i in range(4): j = N[f'tl{i}']; e = .10*(i+1)*math.sin(t*2.2-i*.8+s.ph*5)+.07*am*math.sin(w-1-i*.7)*(i+1); y = .08*(i+1)*math.sin(t*1.6-i*.7+s.ph*3)-bank*.12*(i+1); PA[j] = pos; pos = pos+R @ np.array([-math.cos(e)*math.cos(y), math.sin(y), math.sin(e)])*c.L[j]*k; PB[j] = pos
        h = N['hd']; lv = rotz(.10*math.sin(t*.8+s.ph*6)) @ roty(.05*math.sin(t*1.1+s.ph*4)); PB[h] = PA[h]+R @ lv @ (c.B[h]-c.A[h])*k; return c.skin(PA, PB, PU, scale=k)

# ---------------------------------------------------------------- SANDROSE
def sandrose(res=None):
    c = Creature(); NP, NS = 6, 7; c.bone('core', (0, 0, -.6), (0, 0, 0), (1, 0, 0)); ms = []
    for p in range(NP):
        a = p*math.pi/3; d = np.array((math.cos(a), math.sin(a), 0)); pts = [d*(.22+1.75*i/NS) for i in range(NS+1)]; c.chain(f'p{p}_', pts)
    for l in range(5): a = l*2.4; c.chain(f'l{l}_', [(.10*math.cos(a), .10*math.sin(a), .16*i) for i in range(6)], (1, 0, 0))
    c.finish()
    for p in range(NP):
        a = p*math.pi/3; d = np.array((math.cos(a), math.sin(a), 0)); sd = np.array((-math.sin(a), math.cos(a), 0)); nu, nv = 56, 40; U = np.linspace(0, 1, nu); TH = np.linspace(0, 2*np.pi, nv, endpoint=False); w = .56*np.sin(np.pi*np.clip(U*.86+.10, 0, 1))**.75*(1-.25*U)*np.clip((1-U)/.16,0,1)**.6+.004; th = .085*(1-U*.72)+.012; P = np.zeros((nu, nv, 3)); cu = np.cos(TH); su = np.sin(TH); edge = np.abs(cu)**3*np.sign(cu); rip = .030*np.sin(U*46)[:, None]*np.abs(cu)[None]**4*(U*(1-U)*4)[:, None]
        x = .16+1.82*U; P += d*x[:, None, None]; P += sd*((w[:, None]*np.sign(cu)*np.abs(cu)**.8)[:, :, None]); P[:, :, 2] += th[:, None]*np.sign(su)*np.abs(su)**.7+rip+.10*(np.abs(cu)**2)[None]*w[:, None]/.5-.05; m = grid_mesh(P, True); u = np.repeat(U, nv); s_ = np.tile(su, nu); c_ = np.tile(cu, nu); n = noise3(m.pos*6, 3, 2); inn = s_ > -.1
        rc = mix(np.array([.34, .125, .05]), np.array([.56, .27, .11]), (n*.9+.5)[:, None]); ic = mix(np.array([.12, .008, .05]), np.array([.36, .012, .065]), smooth(.0, .6, u)[:, None]); ic = mix(ic, np.array([.70, .20, .05]), smooth(.62, .86, u+n*.1)[:, None]); ic = mix(ic, np.array([.05, .78, .68]), (smooth(.05, .02, np.abs(np.abs(c_)-.45-.1*np.sin(u*9)))*smooth(.15, .3, u)*smooth(1, .8, u))[:, None]*.9); ic *= (.72+.28*np.sin(u*70+np.abs(c_)*5))[:, None]; col = np.where(inn[:, None], ic, rc); e = np.zeros((len(u), 4)); e[:, 0] = np.where(inn, .75, .15); e[:, 1] = np.where(inn, .33, .92); e[:, 2] = np.where(inn, .16*(1-u), 0); m.col = np.column_stack([np.clip(col, 0, 1), np.where(inn, .55+.45*u, 1)]).astype('f4'); m.ext = e.astype('f4')
        g = u*NS*1.0-.5; b0 = np.clip(np.floor(g), 0, NS-1).astype(int); b1 = np.clip(b0+1, 0, NS-1); f = np.clip(g-b0, 0, 1); nm = np.array([c.names[f'p{p}_{i}'] for i in range(NS)]); c.attach_skin(m, np.stack([nm[b0], nm[b1]], 1), np.stack([1-f, f], 1))
        T = []    # inward teeth along both edges
        for q in range(9):
            for s in (1, -1): uu = .25+.07*q; wd = .56*math.sin(math.pi*(uu*.86+.10))**.75*(1-.25*uu); base = d*(.16+1.82*uu)+sd*s*wd*.93+np.array([0, 0, .06]); L = .16*(1-.5*abs(uu-.5)); tm = tube([base, base+np.array([0, 0, L*.6])-sd*s*L*.10, base+np.array([0, 0, L])-sd*s*L*.45], [.020, .012, .001], 6); tm.col[:] = (.80, .70, .52, 1); tm.ext[:] = (.3, .25, 0, 0); bi = min(int(uu*NS), NS-1); n_ = len(tm.pos); c.attach(tm, f'p{p}_{bi}')
    core = sphere(.34, (0, 0, -.22), 20, (1, 1, .6)); core.col[:] = (.10, .006, .04, .6); core.ext[:] = (.5, .3, .05, 0); c.attach(core, 'core')
    for l in range(5):   # glowing lures that mimic water-fruit
        a = l*2.4; o = np.array((.10*math.cos(a), .10*math.sin(a), 0)); st = tube([o+(0, 0, .08*i) for i in range(11)], np.linspace(.022, .010, 11), 8); st.col[:] = (.05, .35, .30, 1); st.ext[:] = (.6, .4, .1, 0); b = np.array([c.names[f'l{l}_{min(int(i*.5), 4)}'] for i in np.repeat(np.arange(11), 8)]); c.attach_skin(st, b[:, None], np.ones((len(b), 1))); bl = sphere(.062, o+(0, 0, .84), 14); bl.col[:] = (.16, .95, .78, 1); bl.ext[:] = (1, .2, 2.2, 0); c.attach(bl, f'l{l}_4')
    me = c.extra; return c, MeshData.join(me)
class Sandrose:
    """open_(t): 0 closed underground .. 1 open flower. Values may overshoot during the snap."""
    def __init__(s, c, pos, open_, scale=1., yaw=0., depth=1.6): s.c, s.o, s.op, s.k, s.y, s.dp = c, np.asarray(pos, float), open_, scale, yaw, depth
    def bones(s, t):
        c, k, N = s.c, s.k, s.c.names; A, B, U = c.A*k, c.B*k, c.U.copy(); op = s.op(t); R = rotz(s.y); dz = -s.dp*k*(1-smooth(0, .45, op))*.55; o = s.o+np.array([0, 0, dz+.01*k]); PA = o+A @ R.T; PB = o+B @ R.T; PU = U @ R.T
        for p in range(6):
            a = p*math.pi/3+s.y; d = np.array((math.cos(a), math.sin(a), 0)); o2 = np.clip(op+.05*math.sin(t*1.3+p*2.1)*(op > .5), -.2, 1.1); el = mix(1.50, .25, o2); cur = mix(.13, -.064, o2); pos = PA[N[f'p{p}_0']].copy()
            for i in range(7): j = N[f'p{p}_{i}']; e = el+cur*i*(1+.3*i/7)*1.5+.02*math.sin(t*1.7+p*1.7-i*.5)*op; v = d*math.cos(e)+np.array([0, 0, math.sin(e)]); PA[j] = pos; pos = pos+v*c.L[j]*k; PB[j] = pos; PU[j] = np.array([0, 0, 1.])*math.cos(e)-d*math.sin(e)
        for l in range(5):
            pos = PA[N[f'l{l}_0']].copy()
            for i in range(5): j = N[f'l{l}_{i}']; a = l*2.4+s.y; v = norm((.16*i*math.cos(a)*op+.10*math.sin(t*1.5+l*2-i*.5), .16*i*math.sin(a)*op+.10*math.cos(t*1.2+l*3-i*.5), 1)); PA[j] = pos; pos = pos+v*c.L[j]*k*max(op, .1); PB[j] = pos
        return c.skin(PA, PB, PU, scale=k)

# ---------------------------------------------------------------- LANTERNID
def lanternid():
    """Returns (creature, ghost mesh [additive], solid mesh). Bell radius ~1; scale to taste. Axis z up."""
    c = Creature(); c.bone('top', (0, 0, .2), (0, 0, 1), (1, 0, 0))
    for i in range(12): a = i*math.pi/6; d = np.array((math.cos(a), math.sin(a), 0)); c.bone(f'r{i}', d*.95+(0, 0, 0), d*.55+(0, 0, .75), tuple(d))
    for i in range(6): a = i*math.pi/3; d = np.array((math.cos(a), math.sin(a), 0)); c.chain(f'm{i}_', [d*.42+(0, 0, .12-.34*j) for j in range(11)], tuple(d))
    for i in range(12): a = (i+.5)*math.pi/6; d = np.array((math.cos(a), math.sin(a), 0)); c.chain(f't{i}_', [d*.98+(0, 0, -.02-.40*j) for j in range(6)], tuple(d))
    c.finish(); G, S = [], []
    def bell(r0, h0, thick):
        nt, na = 40, 144; u = np.linspace(0, 1, nt); a = np.linspace(0, 2*np.pi, na, endpoint=False); ph = u*math.pi*.56; lob = 1+.035*np.cos(6*a)[None]*(u**2)[:, None]+.05*np.cos(12*a)[None]*(u**8)[:, None]; r = np.sin(ph)[:, None]*r0*lob; z = (np.cos(ph)*h0)[:, None]+.03*np.cos(12*a)[None]*(u**6)[:, None]; P = np.stack([r*np.cos(a), r*np.sin(a), z+0*r], -1); m = grid_mesh(P, True); uu = np.repeat(u, na); aa = np.tile(a, nt); return m, uu, aa
    def skinbell(m, u, a): q = a/(math.pi/6); i0 = np.floor(q).astype(int) % 12; f = q-np.floor(q); w = smooth(.1, .95, u); c_ = c.names; B = np.stack([np.full(len(u), c_['top']), np.array([c_[f'r{i}'] for i in range(12)])[i0], np.array([c_[f'r{i}'] for i in range(12)])[(i0+1) % 12]], 1); return B, np.stack([1-w, w*(1-f), w*f], 1)
    for r0, h0, col, k in ((1.0, .95, (.10, .62, .95), 1.), (.80, .72, (.35, .22, .95), .8)):
        m, u, a = bell(r0, h0, 0); rib = smooth(.86, 1., np.abs(np.cos(a*6))); C = np.array(col)[None]*(.8+.9*rib*(u > .12))[:, None]; C = mix(C, np.array([.2, 1., .75]), (smooth(.90, 1., u)*.8)[:, None]); m.col = np.column_stack([C, np.full(len(u), k)]).astype('f4'); e = np.zeros((len(u), 4)); e[:, 0] = .35+.5*rib; e[:, 2] = .9*smooth(.93, 1, u)+.25*rib*u; m.ext = e.astype('f4'); B, W = skinbell(m, u, a); G.append((m, B, W))
    for i in range(6):     # six oral arms: frilled ribbons -> ancestor of every later limb
        n, ns = 61, 14; s = np.linspace(0, 10, n); a = i*math.pi/3; d = np.array((math.cos(a), math.sin(a), 0)); sd = np.array((-math.sin(a), math.cos(a), 0)); ctr = d*.42+np.stack([0*s, 0*s, .12-.34*s], 1); m = tube(ctr, .10*(1-s/10)**.7+.014, ns, tuple(d)); u = np.repeat(s/10, ns); C = mix(np.array([.95, .30, .55]), np.array([.15, .95, .85]), smooth(.2, .9, u)[:, None]); m.col = np.column_stack([C, np.full(len(u), .9)]).astype('f4'); e = np.zeros((len(u), 4)); e[:, 0] = .8; e[:, 2] = .25+1.6*smooth(.88, 1, u)+.6*(np.sin(u*60) > .86); m.ext = e.astype('f4'); g = np.repeat(s, ns)-.5; b0 = np.clip(np.floor(g), 0, 9).astype(int); b1 = np.minimum(b0+1, 9); f = np.clip(g-b0, 0, 1); nm = np.array([c.names[f'm{i}_{j}'] for j in range(10)]); G.append((m, np.stack([nm[b0], nm[b1]], 1), np.stack([1-f, f], 1)))
        v = np.linspace(-1, 1, 9); fr = np.stack([ctr+sd*(x*.20*(1-s/10)**.5*(1+.4*np.sin(s*5+x*2)))[:, None]+d*(.06*np.sin(s*7)*abs(x))[:, None] for x in v], 1); m = grid_mesh(fr); u = np.repeat(s/10, 9); m.col = np.tile(np.array([.55, .30, .95, .55], 'f4'), (len(u), 1)); m.ext = np.tile(np.array([.5, 0, .10, 0], 'f4'), (len(u), 1)); g = np.repeat(s, 9)-.5; b0 = np.clip(np.floor(g), 0, 9).astype(int); b1 = np.minimum(b0+1, 9); f = np.clip(g-b0, 0, 1); G.append((m, np.stack([nm[b0], nm[b1]], 1), np.stack([1-f, f], 1)))
    for i in range(12):
        n = 26; s = np.linspace(0, 5, n); a = (i+.5)*math.pi/6; d = np.array((math.cos(a), math.sin(a), 0)); m = tube(d*.98+np.stack([0*s, 0*s, -.02-.4*s], 1), .012*(1-s/7), 6, tuple(d)); u = np.repeat(s/5, 6); m.col = np.tile(np.array([.25, .85, 1, .8], 'f4'), (len(u), 1)); m.ext = np.tile(np.array([.8, 0, .5, 0], 'f4'), (len(u), 1)); b0 = np.clip(np.floor(np.repeat(s, 6)), 0, 4).astype(int); nm = np.array([c.names[f't{i}_{j}'] for j in range(5)]); G.append((m, nm[b0][:, None], np.ones((len(u), 1))))
    for i in range(6): a = (i+.5)*math.pi/3; o = sphere(.13, (.27*math.cos(a), .27*math.sin(a), .48), 14, (1, 1, 1.5)); o.col[:] = (1., .42, .22, .9); o.ext[:] = (1., 0, .55, 0); G.append((o, np.full((len(o.pos), 1), c.names['top']), np.ones((len(o.pos), 1))))
    def jn(L):
        c.extra = []
        for m, B, W in L: c.attach_skin(m, B, W)
        r = MeshData.join(c.extra); c.extra = []; return r
    return c, jn(G)
class Lanternid:
    def __init__(s, c, pos, scale=.3, phase=0., period=2.4, tilt=None): s.c, s.pos, s.k, s.ph, s.T, s.tilt = c, pos, scale, phase, period, tilt
    def pulse(s, t): f = (t/s.T+s.ph) % 1; return smooth(0, .28, f)*(1-smooth(.28, 1, f))
    def bones(s, t):
        c, k, N = s.c, s.k, s.c.names; f = (t/s.T+s.ph); p = np.asarray(s.pos(t), float); v = (np.asarray(s.pos(t+.3))-np.asarray(s.pos(t-.3)))/.6; up = norm(np.array([0, 0, 1.])+v/k*.55+np.array([.13*math.sin(t*.5+s.ph*9), .13*math.cos(t*.43+s.ph*7), 0])); x = norm(np.cross((0, 1, .01), up)); R = np.stack([x, np.cross(up, x), up], 1) @ rotz(s.ph*6+t*.08); pu = s.pulse(t); p = p+up*k*.25*pu; PA, PB = c.A*k, c.B*k; PU = c.U @ R.T; 
        def W(q): return p+q @ R.T
        for i in range(12): j = N[f'r{i}']; q = mix(1.05, .66, pu); qa = PA[j].copy(); qa[:2] *= q; qa[2] += k*(-.16*pu+.02*math.sin(t*3+i)); PA[j] = qa; PB[j] = PB[j]*np.array([mix(1.02, .86, pu)]*2+[mix(1, 1.10, pu)])
        PA = W(PA); PB = W(PB)
        for pre, n, seg, L0 in (('m', 6, 10, 1.), ('t', 12, 5, 1.)):
            for i in range(n):
                j0 = N[f'{pre}{i}_0']; pos = PA[j0].copy() if pre == 'm' else W(np.array([[c.A[j0][0]*mix(1.05, .66, pu), c.A[j0][1]*mix(1.05, .66, pu), c.A[j0][2]-.16*pu]])*k)[0]; rad = norm(PU[j0])
                for q in range(seg): j = N[f'{pre}{i}_{q}']; lag = f*2*math.pi-q*.55; am = (.14+.05*q)*(1.3 if pre == 't' else 1); d = norm(-up+rad*(am*math.sin(lag+i*.35)+.10-.02*q)+np.cross(up, rad)*am*.7*math.sin(t*.9-q*.5+i*1.9)-v/k*.16*q); PA[j] = pos; pos = pos+d*c.L[j]*k; PB[j] = pos
        return c.skin(PA, PB, PU, scale=k)
