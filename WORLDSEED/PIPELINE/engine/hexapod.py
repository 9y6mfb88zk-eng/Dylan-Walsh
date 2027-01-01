"""General hexapod rig + SKERROW (hunter), TESSEL (armoured grazer), SHOREWALKER (first on land)."""
import numpy as np, math
from .creature import *

class Hexapod:
    """Walks any creature whose bones are named sp*, nk*, hd, jaw, tl*, and legs u/l/f/t{i}. All motion is a pure function of time."""
    P = dict(period=1.2, duty=.62, phases=(0, .5, .5, 0, .25, .75), lift=.2, bob=.03, pole=1, lean=.5, neckw=.05, tailw=.14, sway=.03, spineflex=0., refspeed=1., splay=.25)
    def __init__(s, c, path, ground, scale=1., phase=0., look=None, crouch=None, arms=None, **k):
        s.c, s.p, s.g, s.k, s.ph0 = c, path, ground, scale, phase; s.q = {**s.P, **c.params, **k} if hasattr(c, 'params') else {**s.P, **k}; q = s.q; s.look = look or (lambda t: (0, 0, 0)); s.cr = crouch or (lambda t: 0.); s.arms = arms or (lambda t: 0.)
        s.legs = c.legs; s.gait = Gait(path, ground, q['period'], q['duty'], [(phase+a) % 1 for a in q['phases'][:len(s.legs)]], [np.array((t[0], t[1], 0))*scale for t in s.legs], q['lift']*scale)
    def base(s, t):
        k, q = s.k, s.q; p = s.p.pos(t); y = s.p.yaw(t); R = rotz(y); xs = sorted({l[0] for l in s.legs}); xf, xb = xs[-1]*k, xs[0]*k; e = .12*k
        zf, zb, zl, zr = (s.g(*(p+(R @ (a, b, 0))[:2])) for a, b in ((xf, 0), (xb, 0), (0, .5*k), (0, -.5*k))); z = .5*(zf+zb); pitch = -math.atan2(zf-zb, xf-xb)*.85; sp = np.linalg.norm(s.p.pos(t+.05)-s.p.pos(t-.05))/.1; a = min(1, sp/(q['refspeed']*k)); w = 2*math.pi*(t/q['period']+s.ph0)
        z += k*(q['bob']*math.sin(2*w+q.get('bobph', 1.))*a-s.cr(t)+.008*math.sin(t*2.3+s.ph0*9)); return np.array([p[0], p[1], z]), R @ roty(pitch+q.get('pitchw', .02)*math.sin(2*w)*a) @ rotx(math.atan2(zl-zr, k)*.5+q['sway']*math.sin(w)*a), a, w
    def bones(s, t):
        c, k, q, N = s.c, s.k, s.q, s.c.names; o, R, a, w = s.base(t); A, B, U = c.A*k, c.B*k, c.U; kap = (s.p.yaw(t+.25)-s.p.yaw(t-.25))/.5; fl = q['spineflex']*math.sin(2*w+.5)*a
        def body(P): P = np.atleast_2d(P).copy(); x = P[:, 0]/k; P[:, 1] += k*(.12*np.clip(kap, -2, 2)*x*np.abs(x)+q['sway']*.6*np.sin(w-x*1.5)*a); P[:, 2] -= fl*k*(x*x-.3); return o+P @ R.T
        PA, PB, PU = body(A), body(B), U @ R.T; np_, ny, jaw = s.look(t); Hm = R
        nk = [n for n in N if n.startswith('nk')]
        if nk:
            pos = PA[N[nk[0]]].copy(); n = len(nk)
            for i, nn in enumerate(nk):
                j = N[nn]; d = norm(c.B[j]-c.A[j]); e = math.atan2(d[2], d[0]); f = (i+1)/n; e += np_*math.sin(f*2.2)*.75+q['neckw']*math.sin(2*w-.7*i)*a+.02*math.sin(t*1.3-i*.4+s.ph0*5); yw = ny*f; v = np.array([math.cos(e)*math.cos(yw), math.cos(e)*math.sin(yw), math.sin(e)]); PA[j] = pos; pos = pos+R @ v*c.L[j]*k; PB[j] = pos; PU[j] = R @ np.array([-math.sin(e), 0, math.cos(e)])
        else: pos = PA[N['hd']]
        h = N['hd']; Hm = R @ rotz(ny*1.1+.04*math.sin(t*1.1+s.ph0*8)) @ roty(-np_*.25+.02*math.sin(2*w)*a+q.get('headlevel', 0)*0); PA[h] = pos; PB[h] = pos+Hm @ (c.B[h]-c.A[h])*k; PU[h] = Hm @ c.U[h]
        for nn in N:
            if nn.startswith('jaw') or nn.startswith('hx'): j = N[nn]; J = Hm @ roty((.5*jaw) if nn.startswith('jaw') else .12*math.sin(t*2+j)) ; PA[j] = pos+Hm @ (c.A[j]-c.A[h])*k; PB[j] = PA[j]+J @ (c.B[j]-c.A[j])*k; PU[j] = J @ c.U[j]
        tl = [n for n in N if n.startswith('tl')]
        if tl:
            pos = PA[N[tl[0]]].copy()
            for i, nn in enumerate(tl):
                j = N[nn]; d = norm(c.B[j]-c.A[j]); e = math.atan2(d[2], -d[0])+q['tailw']*.5*math.sin(2*w-1.2-i*.6)*a+.05*math.sin(t*1.3-i*.7); yw = q['tailw']*(i+1)*.45*math.sin(w-i*.55)*a+.06*(i+1)*math.sin(t*.9-i*.5+s.ph0*3)-np.clip(kap, -2, 2)*.12*(i+1); v = np.array([-math.cos(e)*math.cos(yw), math.cos(e)*math.sin(yw), math.sin(e)]); PA[j] = pos; pos = pos+R @ v*c.L[j]*k; PB[j] = pos; PU[j] = R @ np.array([0, 0, 1.])
        fw = R @ (1, 0, 0)
        for i, lg in enumerate(s.legs):
            sd = math.copysign(1, lg[1]); u, l, f = N[f'u{i}'], N[f'l{i}'], N[f'f{i}']; F, sw = s.gait.foot(i, t); H = body(A[u])[0]; r = R @ (c.A[f]-c.B[f])*k; LL = (c.L[u]+c.L[l]+c.L[f])*k; th = np.clip(np.dot(H-F, fw)/LL, -1, 1)*q['lean']+(0 if sw < 0 else .95*q['lean']*math.sin(math.pi*min(1, sw*1.1))*(1-.7*sw)*min(1, a+.2)); side = R @ (0, 1, 0); Rr = r*math.cos(th)+np.cross(side, r)*math.sin(th)+side*np.dot(side, r)*(1-math.cos(th)); foot0 = F+np.array([0, 0, c.B[f][2]*k]); an = foot0+Rr
            mx = (c.L[u]+c.L[l])*k*.998; dv = an-H; dl = np.linalg.norm(dv)
            if dl > mx: an = H+dv*(mx/dl); nn = an-foot0; foot0 = an-nn/max(np.linalg.norm(nn), 1e-9)*c.L[f]*k
            kr = c.B[u]-(c.A[u]+c.B[l])/2; kn = ik2(H, an, c.L[u]*k, c.L[l]*k, R @ (kr+np.array([0, sd*.02, 0]))); PA[u], PB[u], PA[l], PB[l], PA[f], PB[f] = H, kn, kn, an, an, foot0; PU[u] = PU[l] = PU[f] = R @ c.U[u]
            if f't{i}' in N:
                j = N[f't{i}']; dr = 0 if sw < 0 else 1.1*math.sin(math.pi*min(1, sw*1.05))**.8*(1 if sw < .75 else max(0, (1-sw)*4)); v = R @ roty(dr) @ (c.B[j]-c.A[j])*k; 
                if sw < 0: v[2] = (c.B[j]-c.A[j])[2]*k
                PA[j] = foot0; PB[j] = foot0+v; PU[j] = R @ roty(dr) @ (0, 0, 1.)
        if 'a0u' in N:  # raptorial arms: 0 folded .. 1 struck out
            x = s.arms(t); 
            for i, sd in enumerate((1, -1)):
                a0, a1, a2 = N[f'a{i}u'], N[f'a{i}l'], N[f'a{i}c']; S0 = body(A[a0])[0]; tr = .05*math.sin(w+i*3)*a; d0 = norm(c.B[a0]-c.A[a0]); d1 = norm(c.B[a1]-c.A[a1]); d2 = norm(c.B[a2]-c.A[a2]); m0 = norm(mix(d0, np.array([.93, sd*.16, .25]), x)+(0, 0, tr)); m1 = norm(mix(d1, np.array([.97, -sd*.10, -.1]), x)); m2 = norm(mix(d2, np.array([.75, -sd*.2, -.6]), x)); p0 = S0
                for j, m in ((a0, m0), (a1, m1), (a2, m2)): PA[j] = p0; p0 = p0+R @ m*c.L[j]*k; PB[j] = p0; PU[j] = R @ (0, sd, .05)
        if hasattr(c, 'post'): c.post(s, t, PA, PB, PU, R, o, a, w)
        return c.skin(PA, PB, PU, scale=k)

def sail(line, hgt, back, n=6, spines=14, sag=.35):
    """quilled membrane along a polyline. returns mesh + (u along, v up)."""
    line = np.asarray(line, float); s = np.linspace(0, 1, spines*n+1); L = np.stack([np.interp(s, np.linspace(0, 1, len(line)), line[:, i]) for i in range(3)], 1); H = np.interp(s, np.linspace(0, 1, len(hgt)), hgt)*(1-sag*np.abs(np.sin(s*spines*np.pi))); v = np.linspace(0, 1, 9); P = L[:, None]+np.stack([-back*v**1.3, 0*v, v], 1)[None]*H[:, None, None]; m = grid_mesh(P); m.u = np.repeat(s, 9); m.v = np.tile(v, len(s)); m.q = np.abs(np.sin(m.u*spines*np.pi)); return m

def skerrow(res=.0125):
    c = Creature(); z3 = lambda x, z: (x, 0, z); SP = [(-.92, 1.56), (-.45, 1.66), (.08, 1.68), (.6, 1.74)]; NK = [(.6, 1.74), (.86, 1.95), (1.06, 2.2), (1.28, 2.38), (1.5, 2.45)]; TL = [(-.92, 1.56), (-1.3, 1.58), (-1.7, 1.63), (-2.1, 1.70), (-2.5, 1.78), (-2.9, 1.84)]
    c.chain('sp', [z3(*p) for p in SP]); c.chain('nk', [z3(*p) for p in NK]); c.bone('hd', z3(1.5, 2.45), z3(2.25, 2.32)); c.bone('jaw', z3(1.58, 2.37), z3(2.18, 2.24)); c.chain('tl', [z3(*p) for p in TL])
    for i, (a, b) in enumerate(((.17, .16), (.16, .20), (.20, .24))): c.cone(f'sp{i}', z3(*SP[i]), z3(*SP[i+1]), a, b, .12)
    c.ell('sp2', (.42, 0, 1.55), (.42, .185, .36), roty(-.15), .15); c.ell('sp0', (-.82, 0, 1.52), (.26, .18, .22), k=.12)
    for i, (a, b) in enumerate(((.20, .135), (.135, .105), (.105, .092), (.092, .095))): c.cone(f'nk{i}', z3(*NK[i]), z3(*NK[i+1]), a, b, .08, tag=2)
    c.ell('hd', (1.58, 0, 2.47), (.19, .105, .115), roty(.15), .06, tag=3); c.cone('hd', (1.66, 0, 2.455), (2.2, 0, 2.325), .088, .030, .05, tag=3); c.cone('hd', (1.62, 0, 2.53), (2.02, 0, 2.415), .045, .018, .05, tag=3); c.cone('jaw', (1.58, 0, 2.38), (2.14, 0, 2.27), .058, .022, .03, tag=3); c.ell('hd', (2.2, 0, 2.30), (.07, .033, .045), roty(.5), .03, tag=5)
    for s in (1, -1):
        c.cone('hd', (1.60, s*.085, 2.56), (1.80, s*.072, 2.485), .035, .018, .04, tag=3); c.cone('hd', (1.52, s*.08, 2.52), (1.16, s*.16, 2.70), .042, .010, .04, tag=5); c.cone('hd', (1.50, s*.09, 2.42), (1.22, s*.19, 2.45), .035, .008, .03, tag=5)
        for j in range(6): x = 1.84+j*.055; c.cone('hd', (x, s*.05*(1-j*.09), 2.39-j*.013), (x+.012, s*.052*(1-j*.09), 2.335-j*.014), .011, .002, .006, tag=6)
    for i in range(5): r = [.155, .10, .068, .046, .030, .018]; c.cone(f'tl{i}', z3(*TL[i]), z3(*TL[i+1]), r[i], r[i+1], .08)
    c.legs = []
    for i, (x, s) in enumerate(((.46, 1), (.46, -1), (-.80, 1), (-.80, -1))):
        g = i+1; fr = i < 2; h = np.array((x, s*.15, 1.50)); kn = np.array((x+(.10 if fr else .30), s*.21, 1.02 if fr else 1.06)); an = np.array((x-(.10 if fr else .16), s*.20, .47)); to = np.array((x+.06, s*.20, .055)); tt = to+(.19, 0, -.03); U = (1, 0, 0)
        if fr: kn[0] = x-.22; an[0] = x+.02
        c.bone(f'u{i}', h, kn, U); c.bone(f'l{i}', kn, an, U); c.bone(f'f{i}', an, to, U); c.bone(f't{i}', to, tt, (0, 0, 1)); c.legs.append((to[0], to[1]))
        b = 'sp2' if fr else 'sp0'; c.ell(b, (x+.02, s*.13, 1.50), (.20, .10, .28), k=.1); c.cone(f'u{i}', h, kn, .15 if not fr else .125, .062, .08, g, 1); c.cone(f'l{i}', kn, an, .066, .034, .04, g, 1); c.cone(f'f{i}', an, to, .037, .030, .03, g, 1); c.ell(f'l{i}', an+(-.03, 0, .01), (.05, .03, .04), k=.03, grp=g, tag=1)
        for a in (-.42, .0, .42): e = to+np.array((math.cos(a)*.20, math.sin(a)*.20, -.03)); c.cone(f't{i}', to, e, .032, .020, .02, g, 1); c.cone(f't{i}', e, e+np.array((math.cos(a)*.075, math.sin(a)*.075, -.015)), .018, .003, .01, g, 5)
    for i, s in enumerate((1, -1)):
        g = 5+i; p = [np.array(q) for q in ((.74, s*.13, 1.60), (1.02, s*.25, 1.30), (1.34, s*.21, 1.62), (1.24, s*.17, 1.20))]; c.bone(f'a{i}u', p[0], p[1], (0, s, .05)); c.bone(f'a{i}l', p[1], p[2], (0, s, .05)); c.bone(f'a{i}c', p[2], p[3], (0, s, .05))
        c.cone(f'a{i}u', p[0], p[1], .085, .045, .06, g, 1); c.cone(f'a{i}l', p[1], p[2], .058, .030, .03, g, 1); m = (p[2]+p[3])/2+(.05, 0, 0); c.cone(f'a{i}c', p[2], m, .030, .020, .02, g, 5); c.cone(f'a{i}c', m, p[3], .020, .004, .015, g, 5)
        for j in range(5): q = mix(p[1], p[2], .3+.14*j); c.cone(f'a{i}l', q, q+(-.02, 0, -.0)+np.array((-.05, 0, -.035)), .012, .002, .008, g, 6)
    c.finish(); c.params = dict(period=.62, duty=.42, phases=(0, .5, .55, .05), lift=.34, bob=.05, lean=.9, neckw=.05, tailw=.10, sway=.03, spineflex=.05, refspeed=3.)
    for s in (1, -1): c.attach(eye((1.715, s*.072, 2.505), .034, (.8, s*.85, .18), (.95, .62, .05), 'slit', glow=.15), 'hd')
    S = sail([(-.55, 0, 1.78), (-.1, 0, 1.84), (.5, 0, 1.93)], [.10, .30, .34, .28], .55, spines=9); w = S.u; n = noise3(S.pos*9, 2)
    def sc(S, n): C = mix(np.array([.055, .03, .045]), np.array([.50, .085, .03]), smooth(.15, .75, S.v+n*.3)[:, None]); C = mix(C, np.array([.03, .42, .40]), (smooth(.72, .8, S.v)*smooth(.97, .92, S.v))[:, None]*.9); C = mix(C, np.array([.03, .02, .03]), smooth(.25, .05, S.q)[:, None]*.9); S.col = np.column_stack([np.clip(C, 0, 1), np.ones(len(n))]).astype('f4'); S.ext = np.tile(np.array([.9, .5, .0, 0], 'f4'), (len(n), 1))
    sc(S, n); b = np.stack([np.full(len(w), c.names['sp0']), np.full(len(w), c.names['sp1']), np.full(len(w), c.names['sp2'])], 1); x = S.pos[:, 0]; W = np.stack([np.exp(-((x-m)/.3)**2) for m in (-.7, -.2, .35)], 1); W /= W.sum(1, keepdims=True); c.attach_skin(S, b, W)
    S2 = sail([(.72, 0, 1.98), (.93, 0, 2.24), (1.18, 0, 2.47), (1.44, 0, 2.55)], [.26, .30, .30, .16], .75, spines=9); sc(S2, noise3(S2.pos*9, 2)); b = np.tile([c.names[f'nk{i}'] for i in range(4)], (len(S2.u), 1)); W = np.stack([np.exp(-((S2.u-m)/.2)**2) for m in (.1, .38, .66, .95)], 1); W /= W.sum(1, keepdims=True); c.attach_skin(S2, b, W)
    V = np.linspace(0, 1, 10); F = np.array([[(-2.45-.62*u, 0, 1.77+.12*u+(v-.5)*.46*math.sin(math.pi*min(1, u*.8+.12))) for v in V] for u in np.linspace(0, 1, 16)]); f = grid_mesh(F); f.v = np.tile(V, 16); f.q = np.abs(np.sin(f.v*5*np.pi)); f.u = f.v; f.v = np.abs(f.v-.5)*2; sc(f, noise3(f.pos*9, 2)); c.attach(f, 'tl4')
    def disp(P, tw): return noise3(P*7, 3, 5)*.010*(1-tw[:, 5])+((np.sin(P[:, 0]*55)*.5+.5)**2*-.006)*tw[:, 0]*smooth(1.75, 1.45, P[:, 2])*(np.abs(P[:, 0]-.35) < .4)
    def paint(P, N, tw):
        n = noise3(P*3, 4, 3); n2 = noise3(P*13, 3, 7); d = smooth(-.5, .6, N[:, 2]+(P[:, 2]-1.5)*.9+n*.4); dark = np.array([.050, .036, .050]); mid = np.array([.20, .078, .055]); pale = np.array([.34, .20, .13]); col = mix(pale, mid, smooth(0, .4, d)[:, None]); col = mix(col, dark, smooth(.35, .85, d)[:, None])
        st = smooth(.1, .22, np.sin(P[:, 0]*15+n*6+P[:, 2]*3)*.5+n2*.3-.1)*smooth(.1, .5, d)*(tw[:, 0]+tw[:, 1]*.7+tw[:, 2]*.6); col = mix(col, np.array([.46, .115, .035]), (st*.8)[:, None]); col = mix(col, dark, (tw[:, 1]*smooth(.95, .45, P[:, 2]))[:, None]*.85)
        col = mix(col, np.array([.05, .03, .04]), tw[:, 3:4]*.55); m = tw[:, 3]*smooth(.02, .0, np.abs(P[:, 2]-2.49+(P[:, 0]-1.72)*.28+n2*.02)-.008)*(P[:, 0] > 1.55); col = mix(col, np.array([.60, .16, .04]), m[:, None]); col = mix(col, np.array([.06, .05, .05]), tw[:, 5:6]); col = mix(col, np.array([.72, .64, .48]), tw[:, 6:7])
        e = np.zeros((len(P), 4)); e[:, 0] = .08; e[:, 1] = .55-.28*tw[:, 5]-.2*tw[:, 6]; return col, e
    return c, c.mesh(res, disp, paint, pad=.05, soft=.45, name='skerrow', ver=2)

def tessel(res=.0125):
    c = Creature(); c.bone('sp0', (-.5, 0, .55), (.1, 0, .6)); c.bone('sp1', (.1, 0, .6), (.62, 0, .52)); c.bone('nk0', (.66, 0, .46), (.92, 0, .44)); c.bone('hd', (.92, 0, .44), (1.28, 0, .34)); c.bone('jaw', (.98, 0, .36), (1.24, 0, .27)); c.chain('tl', [(-.72, 0, .42), (-.95, 0, .34), (-1.18, 0, .28), (-1.38, 0, .25)])
    c.ell('sp0', (-.03, 0, .56), (.92, .70, .50), k=.05, tag=4); c.ell('sp0', (-.03, 0, .30), (.86, .64, .16), k=.10, tag=0); c.ell('sp0', (-.03, 0, .42), (1.02, .82, .085), k=.10, tag=4)
    c.cone('nk0', (.55, 0, .44), (.92, 0, .43), .20, .145, .08, tag=2); c.ell('hd', (1.02, 0, .44), (.19, .155, .135), k=.06, tag=3); c.cone('hd', (1.06, 0, .43), (1.28, 0, .30), .11, .035, .05, tag=5); c.cone('jaw', (1.0, 0, .35), (1.22, 0, .265), .075, .028, .03, tag=3)
    for s in (1, -1): c.cone('hd', (1.02, s*.10, .53), (1.06, s*.19, .63), .05, .045, .03, tag=3); c.cone('hd', (.96, s*.06, .55), (.80, s*.10, .66), .05, .012, .03, tag=5)
    for i in range(3): c.cone(f'tl{i}', c.A[c.names[f'tl{i}']], c.B[c.names[f'tl{i}']], [.16, .10, .065][i], [.10, .065, .07][i], .05)
    for s in (1, -1): c.cone('tl2', (-1.33, 0, .26), (-1.50, s*.17, .33), .05, .006, .03, tag=5); c.cone('tl2', (-1.22, 0, .27), (-1.33, s*.19, .30), .045, .006, .03, tag=5)
    c.legs = []
    for i, (x, s) in enumerate(((.48, 1), (.48, -1), (0, 1), (0, -1), (-.5, 1), (-.5, -1))):
        g = i+1; h = np.array((x, s*.40, .36)); kn = np.array((x+.03, s*.64, .33)); an = np.array((x, s*.68, .13)); to = np.array((x+.02, s*.69, .03)); U = (1, 0, 0); c.bone(f'u{i}', h, kn, U); c.bone(f'l{i}', kn, an, U); c.bone(f'f{i}', an, to, U); c.legs.append((to[0], to[1])); c.cone(f'u{i}', h, kn, .15, .115, .06, g, 1); c.cone(f'l{i}', kn, an, .115, .085, .04, g, 1); c.cone(f'f{i}', an, to+(0, 0, .03), .085, .10, .03, g, 1)
        for a in (-.6, 0, .6): c.ell(f'f{i}', to+(.07*math.cos(a)+.02, .075*math.sin(a), .01), (.05, .03, .035), rotz(a), .015, g, 5)
    c.finish(); c.params = dict(period=1.25, duty=.64, phases=(0, .5, .5, 0, .08, .58), lift=.10, bob=.012, lean=.3, neckw=.04, tailw=.15, sway=.03, refspeed=.5)
    for s in (1, -1): c.attach(eye((1.075, s*.205, .645), .042, (.6, s, .15), (.25, .75, .65), 'bar'), 'hd')
    rng = np.random.default_rng(5); n = 74; g = np.arange(n)+.5; ph = np.arccos(1-1.0*g/n); th = np.pi*(1+5**.5)*g; S = np.stack([np.cos(th)*np.sin(ph), np.sin(th)*np.sin(ph), np.cos(ph)], 1)
    def cells(P): d = (P-np.array((-.03, 0, .36)))/np.array([.95, .73, .68]); d /= np.linalg.norm(d, axis=1, keepdims=True); q = d @ S.T; ix = np.argsort(-q, 1)[:, :2]; a = np.arccos(np.clip(np.take_along_axis(q, ix, 1), -1, 1)); return ix[:, 0], a[:, 0], a[:, 1]-a[:, 0]
    def disp(P, tw):
        i, a, e = cells(P); pl = smooth(.0, .10, e)*.034+np.clip(.17-a, 0, .17)*.34+.006*np.sin(a*95)*smooth(.02, .08, e); return -pl*tw[:, 4]*smooth(.36, .46, P[:, 2])+noise3(P*9, 3, 2)*.012*(1-tw[:, 4])
    def paint(P, N, tw):
        i, a, e = cells(P); n = noise3(P*5, 4, 3); r = rng.random(n_ := 74)[i]*.5+.5; top = smooth(.45, 1.0, P[:, 2]); base = mix(np.array([.34, .165, .07]), np.array([.55, .33, .15]), (r*.8+n*.4)[:, None]); base = mix(base, np.array([.15, .060, .045]), (top*.75)[:, None]); base = mix(base, np.array([.72, .50, .25]), (smooth(.10, .02, a)*.55)[:, None]); base *= (.86+.2*np.sin(a*95))[:, None]; seam = smooth(.055, .015, e); base = mix(base, np.array([.02, .36, .33]), seam[:, None]*.9)
        sk = mix(np.array([.30, .19, .13]), np.array([.10, .13, .13]), smooth(-.2, .5, n)[:, None]); col = mix(sk, base, tw[:, 4:5]); col = mix(col, np.array([.055, .045, .05]), tw[:, 5:6]*.9); col = mix(col, np.array([.05, .30, .29]), (tw[:, 3]*smooth(0, .3, n+.1)*.6)[:, None]); e_ = np.zeros((len(P), 4)); e_[:, 0] = .05+.3*seam*tw[:, 4]; e_[:, 1] = .62-.2*tw[:, 4]-.2*tw[:, 5]; e_[:, 2] = .25*seam*tw[:, 4]; return col, e_
    return c, c.mesh(res, disp, paint, pad=.06, name='tessel', ver=2)

def shorewalker(res=.012):
    """body ~1 unit wide; use scale .22-.35. Keeps the bell of its swimming ancestor as a mantle."""
    c = Creature(); c.bone('sp0', (-.35, 0, .52), (.3, 0, .52)); c.bone('hd', (.3, 0, .52), (.75, 0, .52)); c.bone('hx0', (.55, .12, .66), (.72, .2, .98)); c.bone('hx1', (.55, -.12, .66), (.72, -.2, .98)); c.ell('sp0', (-.05, 0, .58), (.50, .42, .36), k=.1, tag=4); c.ell('sp0', (-.02, 0, .47), (.60, .52, .10), k=.10, tag=6); c.ell('sp0', (0, 0, .40), (.42, .34, .16), k=.10, tag=0); c.ell('hd', (.42, 0, .47), (.30, .22, .17), k=.15, tag=3)
    for j, s in enumerate((1, -1)): c.cone(f'hx{j}', (.50, s*.10, .60), (.70, s*.20, .95), .065, .05, .05, tag=3); c.ell(f'hx{j}', (.70, s*.205, .97), (.075, .075, .07), k=.03, tag=3); c.cone('hd', (.66, s*.07, .42), (.84, s*.12, .30), .05, .02, .05, tag=3)
    c.legs = []
    for i in range(6):
        an_ = [.62, -.62, 1.62, -1.62, 2.55, -2.55][i]; d = np.array((math.cos(an_), math.sin(an_), 0)); g = i+1; h = d*.30+(0, 0, .44); kn = d*.72+(0, 0, .72); an = d*1.02+(0, 0, .26); to = d*1.12+(0, 0, .03); U = tuple(np.cross(d, (0, 0, 1))); c.bone(f'u{i}', h, kn, U); c.bone(f'l{i}', kn, an, U); c.bone(f'f{i}', an, to, U); c.legs.append((to[0], to[1])); c.cone(f'u{i}', h, kn, .125, .088, .08, g, 1); c.cone(f'l{i}', kn, an, .088, .055, .04, g, 1); c.cone(f'f{i}', an, to, .055, .034, .03, g, 1); c.ell(f'f{i}', to+(0, 0, .005), (.075, .075, .03), k=.03, grp=g, tag=5)
    c.finish(); c.params = dict(period=.9, duty=.62, phases=(0, .5, .5, 0, .1, .6), lift=.20, bob=.02, lean=.12, sway=.05, refspeed=.6)
    for j, s in enumerate((1, -1)): c.attach(eye((.735, s*.222, .99), .050, (.75, s*.6, .2), (.55, .32, .06), 'bar', glow=.1), f'hx{j}')
    def disp(P, tw): a = np.arctan2(P[:, 1], P[:, 0]+.02); return noise3(P*6, 3, 2)*.014+(np.sin(a*18)*.018+np.sin(a*6)*.02)*tw[:, 6]-.012*np.abs(np.sin(a*3))*tw[:, 4]
    def paint(P, N, tw):
        n = noise3(P*5, 4, 1); a = np.arctan2(P[:, 1], P[:, 0]+.02); base = mix(np.array([.020, .085, .125]), np.array([.085, .035, .115]), smooth(-.25, .3, n)[:, None]); base = mix(base, np.array([.24, .12, .11]), smooth(-.1, -.8, N[:, 2])[:, None]*.7); dots = smooth(.36, .50, noise3(P*9, 1, 9))*(tw[:, 4]+tw[:, 1]*.6+tw[:, 6]); rim = tw[:, 6]*.8; col = mix(base, np.array([.10, .80, .68]), np.clip(dots+rim*.55, 0, 1)[:, None]); e = np.zeros((len(P), 4)); e[:, 0] = .45; e[:, 1] = .24; e[:, 2] = .9*np.clip(dots+rim*.45, 0, 1); return col, e
    return c, c.mesh(res, disp, paint, pad=.06, name='shorewalker', ver=3)
