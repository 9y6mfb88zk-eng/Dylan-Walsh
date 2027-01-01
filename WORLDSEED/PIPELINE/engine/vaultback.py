"""VAULTBACK (Hexathesaurus viator) - six-legged water-storing giant. Units: metres, x fwd, y left, z up."""
import numpy as np, math
from .creature import *
from .noise import noise3, smooth, mix
LEGS = [(3.1, 1), (3.1, -1), (.1, 1), (.1, -1), (-2.9, 1), (-2.9, -1)]
SP = [(-4.3, 6.55), (-2.7, 7.15), (-.9, 7.45), (1.0, 7.5), (2.7, 7.4), (4.1, 7.5)]
NK = [(4.1, 7.5), (4.95, 8.15), (5.65, 9.0), (6.25, 9.9), (6.85, 10.7), (7.5, 11.3), (8.15, 11.6)]
TL = [(-4.3, 6.55), (-5.2, 6.25), (-6.0, 5.75), (-6.7, 5.15), (-7.3, 4.45), (-7.75, 3.7)]
HIPZ, KNEE, ANK = 6.15, 3.45, .85
VAULTS = [(3.0, 1.02), (1.15, 1.26), (-.85, 1.28), (-2.65, 1.0)]

def make(res=.055, garden=False, juvenile=False):
    c = Creature(); p3 = lambda q: (q[0], 0, q[1])
    c.chain('sp', [p3(q) for q in SP]); c.chain('nk', [p3(q) for q in NK]); c.bone('hd', p3(NK[-1]), (9.75, 0, 11.25)); c.bone('jaw', (8.3, 0, 11.3), (9.6, 0, 10.95)); c.chain('tl', [p3(q) for q in TL])
    sr = [1.15, 1.72, 1.98, 1.95, 1.72, 1.25]
    for i in range(5): c.cone(f'sp{i}', p3(SP[i]), p3(SP[i+1]), sr[i], sr[i+1], .5)
    c.ell('sp2', (.1, 0, 6.5), (3.3, 1.75, 1.45), k=.9); c.ell('sp4', (3.1, 0, 6.75), (1.35, 1.55, 1.35), k=.7)
    nr = [1.2, .98, .80, .66, .56, .49, .46]
    for i in range(6): c.cone(f'nk{i}', p3(NK[i]), p3(NK[i+1]), nr[i], nr[i+1], .35, tag=2)
    for i in range(5):  # dewlap
        a, b = np.array(p3(NK[i])), np.array(p3(NK[i+1])); d = norm(b-a); dn = np.array([d[2], 0, -d[0]]); dn = dn if dn[2] < 0 else -dn; w = [.95, 1.0, .85, .62, .42][i]; c.cone(f'nk{i}', a+dn*(nr[i]*.75+.15*w), b+dn*(nr[i+1]*.75+.12*w), .30*w, .26*w, .55, tag=2)
    # head: broad flat hammer skull, spatulate stripping bill, four eyes, fan crest
    c.ell('hd', (8.25, 0, 11.62), (.80, .62, .50), roty(.12), .35, tag=3); c.cone('hd', (8.5, 0, 11.62), (9.5, 0, 11.22), .46, .24, .3, tag=3); c.ell('hd', (9.78, 0, 11.08), (.42, .58, .13), roty(.22), .25, tag=3); c.cone('jaw', (8.35, 0, 11.24), (9.45, 0, 10.92), .30, .17, .14, tag=3); c.ell('jaw', (9.70, 0, 10.86), (.36, .50, .09), roty(.2), .14, tag=3)
    for s in (1, -1):
        c.cone('hd', (8.25, s*.2, 11.86), (8.72, s*.66, 11.82), .30, .17, .2, tag=3)            # lateral eye stalk ("hammer")
        c.cone('hd', (8.72, s*.66, 11.95), (8.1, s*.60, 12.12), .12, .08, .14, tag=3)
        c.cone('hd', (9.1, s*.20, 11.62), (8.2, s*.26, 12.10), .09, .14, .16, tag=3)
        c.cone('jaw', (8.45, s*.25, 11.15), (8.05, s*.3, 10.75), .2, .05, .18, tag=3)
        c.ell('hd', (9.52, s*.2, 11.33), (.10, .05, .04), rotz(-s*.5), .05, tag=3, sub=True)
    for i, y in enumerate((-.62, -.33, 0, .33, .62)):
        L = [2.3, 3.0, 3.4, 3.0, 2.3][i]; q = np.array((8.05, y*.5, 11.98))
        for j in range(4):
            f = lambda u: q+np.array((-L*u*.93, y*1.25*u*L*.55, L*(.62*u-.12*u*u)-abs(y)*.35*u)); c.cone('hd', f(j/4), f((j+1)/4), .085-.016*j, .085-.016*(j+1), .08, tag=5)
    for i in range(5): c.cone(f'tl{i}', p3(TL[i]), p3(TL[i+1]), [1.1, .72, .46, .29, .18][i], [.72, .46, .29, .18, .10][i], .3)
    for s in (-1, 0, 1): c.ell('tl4', (-7.95, s*.2, 3.45-.1*abs(s)), (.16, .1, .5), rotx(s*.35) @ roty(-.5), .15, tag=5)
    for i, (x, s) in enumerate(LEGS):
        g = i+1; h = np.array((x, s*1.15, HIPZ)); kn = np.array((x+(.38 if i > 1 else -.34), s*1.52, KNEE)); an = np.array((x-.02, s*1.55, ANK)); to = np.array((x+.05, s*1.55, .18))
        c.bone(f'u{i}', h, kn, (1, 0, 0)); c.bone(f'l{i}', kn, an, (1, 0, 0)); c.bone(f'f{i}', an, to, (1, 0, 0))
        c.ell('sp4' if i < 2 else 'sp2' if i < 4 else 'sp0', (x, s*1.1, HIPZ+.45), (.95, .75, 1.15), k=.55, tag=0)
        c.cone(f'u{i}', h, kn, .95, .50, .5, g, 1); c.ell(f'l{i}', kn+(0.05 if i > 1 else -.05, 0, .02), (.55, .50, .56), k=.25, grp=g, tag=1); c.cone(f'l{i}', kn, an, .47, .31, .2, g, 1); c.cone(f'f{i}', an, to+(0, 0, .22), .36, .50, .2, g, 1); c.ell(f'f{i}', to+(.05, 0, .05), (.66, .58, .24), k=.2, grp=g, tag=1)
        for a in (-.75, 0, .75): c.ell(f'f{i}', to+(.08+.56*math.cos(a), .5*math.sin(a), .03), (.20, .16, .20), rotz(a), .05, g, 5)
    for j, (x, r) in enumerate(VAULTS):
        b = f'sp{[4, 3, 1, 0][j]}'; z = np.interp(x, [q[0] for q in SP], [q[1]+w for q, w in zip(SP, sr)])
        c.ell(b, (x, 0, z-.34), (r*1.0, r*1.16, r*.95), k=.20, tag=4)
    for j, x in enumerate((4.0, 2.1, .15, -1.75, -3.55)):   # bony ribs that cradle the vaults
        b = f'sp{[4, 3, 2, 1, 0][j]}'; z = np.interp(x, [q[0] for q in SP], [q[1]+w for q, w in zip(SP, sr)]); R = [1.05, 1.5, 1.72, 1.55, 1.0][j]
        P = [(x+.1*math.cos(a), math.sin(a)*R*1.02, z-R*.98+math.cos(a)*R*1.16) for a in np.linspace(-1.35, 1.35, 9)]
        for i in range(8): w = [.07, .13, .17, .2, .2, .17, .13, .07]; c.cone(b, P[i], P[i+1], w[i], w[min(i+1, 7)], .12, tag=6)
    c.finish()
    for s in (1, -1):
        c.attach(eye((8.78, s*.735, 11.83), .115, (.35, s, .05), (.95, .50, .06), 'bar'), 'hd'); c.attach(eye((8.98, s*.345, 11.63), .07, (.6, s, .25), (.95, .50, .06), 'bar'), 'hd')
    G = []     # crest membrane stretched between the five spines
    for y in np.linspace(-.62, .62, 33):
        L = np.interp(abs(y), [0, .33, .62], [3.4, 3.0, 2.3])*(1-.10*abs(math.sin((y/.31)*math.pi))); G.append([np.array((8.05, y*.5, 11.98))+np.array((-L*u*.93, y*1.25*u*L*.55, L*(.62*u-.12*u*u)-abs(y)*.35*u-.05*math.sin(u*3)*abs(math.sin(y/.31*math.pi)))) for u in np.linspace(.02, .93, 20)])
    cm = grid_mesh(np.array(G)); u = np.tile(np.linspace(0, 1, 20), 33); yy = np.repeat(np.linspace(-.62, .62, 33), 20); n = noise3(cm.pos*6, 3, 4)
    spot = smooth(.55, .35, np.hypot((u-.66)*2.2, ((yy/.31+4) % 1-.5)*1.5)); C = mix(np.array([.42, .09, .05]), np.array([.72, .26, .07]), (u+n*.3)[:, None]); C = mix(C, np.array([.02, .50, .46]), spot[:, None]); C = mix(C, np.array([.10, .03, .05]), smooth(.88, 1, u)[:, None])
    cm.col = np.column_stack([np.clip(C, 0, 1), np.ones(len(u))]).astype('f4'); cm.ext = np.tile(np.array([.95, .55, .02, 0], 'f4'), (len(u), 1)); c.attach(cm, 'hd')
    def disp(P, tw):
        body = tw[:, 0]+tw[:, 1]+tw[:, 2]; n = noise3(P*np.array([1.4, 1.4, 2.4]), 3, 5)*.05+noise3(P*3.2, 2, 9)*.02; fold = (np.sin(P[:, 2]*9+noise3(P*1.1, 2, 2)*7)*.5+.5)**3*.035*(tw[:, 1]*.8+tw[:, 2]); return (n-fold)*body
    def paint(P, N, tw):
        n = noise3(P*.55, 4, 3); n2 = noise3(P*2.1, 3, 8); dors = smooth(-.35, .75, N[:, 2]+(P[:, 2]-6.9)*.16+n*.5)
        dark = np.array([.105, .036, .028]); mid = np.array([.30, .095, .045]); pale = np.array([.36, .175, .095]); col = mix(pale, mid, smooth(-.1, .40, dors)[:, None]); col = mix(col, dark, smooth(.45, .95, dors)[:, None]*.9)
        st = smooth(.10, .22, np.sin(P[:, 0]*3.0+n*5.5+np.abs(P[:, 1])*.9)*.5+n2*.45-.12)*smooth(.05, .5, dors)*(tw[:, 0]+tw[:, 2]*.9); col = mix(col, np.array([.44, .19, .08]), (st*.5)[:, None])
        tq = np.array([.02, .24, .25]); k = tw[:, 2]*smooth(.14, .30, n2+.3*np.sin(P[:, 2]*6.5+n*4))*smooth(.15, .6, np.abs(N[:, 1]))*.75+tw[:, 3]*smooth(.0, .35, n2+N[:, 2]*.3-.1)*.5; col = mix(col, tq, k[:, None])
        leg = tw[:, 1]; col = mix(col, dark*1.1, (leg*smooth(4.9, 1.6, P[:, 2]+n)*.88)[:, None]); band = leg*smooth(.25, .38, np.sin(P[:, 2]*7+n*5)*.5)*smooth(1.2, 2.4, P[:, 2])*smooth(5.2, 3.6, P[:, 2]); col = mix(col, np.array([.46, .20, .09]), (band*.6)[:, None]); horn = np.array([.07, .05, .05]); tip = np.array([.40, .30, .22]); col = mix(col, mix(tip, horn, smooth(.2, .7, n2+.5)[:, None]), tw[:, 5:6]); col = mix(col, np.array([.34, .20, .12])*(.8+.5*n2[:, None]), tw[:, 6:7]*.9)
        col = mix(col, np.array([.07, .035, .035]), (tw[:, 3]*smooth(9.35, 9.9, P[:, 0]))[:, None]*.8)
        V = tw[:, 4]; r = np.minimum.reduce([np.hypot((P[:, 0]-x), P[:, 1])/q for x, q in VAULTS]); vein = smooth(.10, .02, np.abs(noise3(P*2.3, 3, 4))); teal = mix(np.array([.035, .33, .31]), np.array([.012, .13, .19]), smooth(.15, 1.0, r)[:, None]); teal = mix(teal, np.array([.30, .30, .12]), (vein*.55)[:, None])
        col = mix(col, teal, V[:, None])
        e = np.zeros((len(P), 4)); e[:, 0] = .10+.85*V+.1*tw[:, 2]; e[:, 1] = .74-.56*V-.25*tw[:, 5]-.12*tw[:, 3]; e[:, 2] = .25*V; return col, e
    m = c.mesh(res, disp, paint, name='vaultback', ver=5); return c, m

class Vaultback:
    """walk: Path, ground(x,y). look(t)->(neck pitch offset, yaw offset, jaw 0..1)."""
    def __init__(s, c, path, ground, scale=1., period=4.2, phase=0., look=None, stand=0., duty=.70, lift=.95, run=0.): 
        s.c, s.p, s.g, s.k, s.T, s.ph0, s.look, s.stand = c, path, ground, scale, period*math.sqrt(scale), phase, look or (lambda t: (0, 0, 0)), stand
        ph = [(phase+q) % 1 for q in (0, .5, .36, .86, .70, .20)]; s.gait = Gait(path, ground, s.T, duty, ph, [np.array((x, sd*1.5, 0))*scale for x, sd in LEGS], lift*scale); s.run = run
        for n in c.names: pass
    def body(s, t):
        k = s.k; p = s.p.pos(t); y = s.p.yaw(t); R = rotz(y); zs = []
        for dx in (3.1, .1, -2.9): q = p+(R @ (dx*k, 0, 0))[:2]; zs.append(s.g(q[0], q[1]))
        z = np.mean(zs); pitch = math.atan2(zs[2]-zs[0], 6*k)*.7; w = 2*math.pi*(t/s.T+s.ph0); sp = np.linalg.norm(s.p.pos(t+.1)-s.p.pos(t-.1))/.2; a = min(1, sp/(1.2*k)); br = math.sin(t*1.1+s.ph0*9)
        roll = .022*math.sin(w)*a; z += k*((.10+.25*s.run)*math.sin(2*w+1.2)*a-.10*a-s.stand); return np.array([p[0], p[1], z]), R @ roty(pitch+.012*math.sin(2*w)*a) @ rotx(roll), a, w, br
    def bones(s, t):
        c = s.c; k = s.k; o, R, a, w, br = s.body(t); N = c.names; A = c.A*k; B = c.B*k; U = c.U.copy(); kap = (s.p.yaw(t+.6)-s.p.yaw(t-.6))/1.2
        def body(P, lag=1.):  # body-space deformation + world transform
            P = np.atleast_2d(P).copy(); P[:, 1] += .5*kap*P[:, 0]*np.abs(P[:, 0])/k*.35+.05*k*math.sin(w)*np.cos(P[:, 0]/k*.5)*a; return o+P @ R.T
        PA = body(A); PB = body(B); PU = U @ R.T
        np_, ny, jaw = s.look(t); pos = PA[N['nk0']].copy()
        for i in range(6):
            j = N[f'nk{i}']; d = norm(c.B[j]-c.A[j]); e = math.atan2(d[2], d[0]); f = (i+1)/6; lag = t-.10*i; e += np_*(.35+.65*math.sin(f*math.pi*.9))*.62+.035*math.sin(2*(w-.5*i*.5))*a+.02*math.sin(lag*.7+s.ph0*5); yw = ny*f**1.1+.05*math.sin(lag*.45+s.ph0*7)*f; v = np.array([math.cos(e)*math.cos(yw), math.cos(e)*math.sin(yw), math.sin(e)]); L = c.L[j]*k; PA[j] = pos; pos = pos+R @ v*L; PB[j] = pos; PU[j] = R @ np.array([-math.sin(e)*math.cos(yw), -math.sin(e)*math.sin(yw), math.cos(e)])
        h = N['hd']; d = c.B[h]-c.A[h]; e0 = math.atan2(d[2], d[0]); eh = e0+np_*.35-.03*math.sin(2*w-1)*a+.03*math.sin(t*.8+s.ph0*3)-.25*max(0, -np_); yw = ny*1.15+.07*math.sin(t*.5+s.ph0*7); Hm = R @ rotz(yw) @ roty(-(eh-e0)); jr = roty(.38*jaw)
        PA[h] = pos; PB[h] = pos+Hm @ d*k; PU[h] = Hm @ (0, 0, 1); q = N['jaw']; ja = (c.A[q]-c.A[h])*k; PA[q] = pos+Hm @ ja; PB[q] = PA[q]+Hm @ jr @ (c.B[q]-c.A[q])*k; PU[q] = Hm @ jr @ (0, 0, 1)
        pos = PA[N['tl0']].copy()
        for i in range(5):
            j = N[f'tl{i}']; d = norm(c.B[j]-c.A[j]); e = math.atan2(d[2], -d[0]); yw = .11*(i+1)*math.sin(t*1.05-i*.55+s.ph0*4)+.05*math.sin(w-i*.5)*a-kap*.5*(i+1)*.3; ee = e+.06*math.sin(t*.8-i*.6); v = np.array([-math.cos(ee)*math.cos(yw), math.cos(ee)*math.sin(yw), math.sin(ee)]); PA[j] = pos; pos = pos+R @ v*c.L[j]*k; PB[j] = pos
        for i, (x, sd) in enumerate(LEGS):
            u, l, f = N[f'u{i}'], N[f'l{i}'], N[f'f{i}']; F, sw = s.gait.foot(i, t); H = body(c.A[u]*k)[0]; fw = R @ (1, 0, 0); up = R @ (0, 0, 1)
            lean = 0. if sw < 0 else .62*math.sin(math.pi*min(1, sw*1.15))**1*(1-sw); fl = (ANK-.18)*k; an = F+np.array([0, 0, .18*k])+fl*(np.array([0, 0, 1.])*math.cos(lean)-fw*math.sin(lean)*-.6+fw*math.sin(lean)*-.0) ; an = F+np.array([0, 0, .18*k])+fl*(np.array([0, 0, 1.])*math.cos(lean)-fw*math.sin(lean))
            kn = ik2(H, an, c.L[u]*k, c.L[l]*k, fw*(1 if i > 1 else -1)+R @ (0, sd*.25, 0)); PA[u] = H; PB[u] = kn; PA[l] = kn; PB[l] = an; PA[f] = an; PB[f] = F+np.array([0, 0, .18*k])+fw*.07*k; PU[u] = PU[l] = PU[f] = fw
        sc = s.k; M = c.skin(PA, PB, PU, scale=sc); return M

def garden(c, m, flora, seed=1, n=150, grown=1., trees=7):
    """plants rooted in the mud caked along the back. returns a joined mesh (same skeleton)."""
    r = np.random.default_rng(seed); P, N = m.pos, m.nrm; teal = m.ext[:, 0] > .6; ok = np.nonzero((N[:, 2] > .55) & (P[:, 2] > 7.7) & (P[:, 0] > -4.0) & (P[:, 0] < 3.9) & ~teal)[0]; b0 = len(m.pos); out = [m]; names = [c.names[f'sp{i}'] for i in range(5)]; xs = np.array([.5*(SP[i][0]+SP[i+1][0]) for i in range(5)])
    gb = [m.pos]; gd = [np.full(b0, -1.)]
    def add(pm, p, s, yaw, lean):
        R = rotz(yaw)*s; q = pm.pos @ R.T; q[:, 0] += lean[0]*q[:, 2]*.3; q[:, 1] += lean[1]*q[:, 2]*.35; q += p-np.array([0, 0, .05*s]); e = pm.ext.copy(); e[:, 3] *= s; k = names[int(np.abs(xs-p[0]).argmin())]; B = np.zeros((len(q), 4), 'u1'); B[:, 0] = k; W = np.zeros((len(q), 4), 'f4'); W[:, 0] = 1; g = r.uniform(.8, 1.2); col = pm.col.copy(); col[:, :3] *= g; gb.append(np.tile(p-np.array([0, 0, .1]), (len(q), 1))); gd.append(np.full(len(q), r.random())); out.append(MeshData(q, pm.idx, pm.nrm @ rotz(yaw).T, col, e, B, W))
    for i in r.choice(ok, n): add(flora('grass')[r.integers(3)], P[i], grown*r.uniform(.9, 2.0), r.uniform(0, 6.28), N[i])
    for i in r.choice(ok, n//9): add(flora('sail')[r.integers(3)], P[i], grown*r.uniform(.28, .55), r.uniform(0, 6.28), N[i])
    for i in r.choice(ok, n//7): add(flora('bulbs')[r.integers(2)], P[i], grown*r.uniform(.8, 1.5), r.uniform(0, 6.28), N[i])
    for i in r.choice(ok, n//12): add(flora('coil')[r.integers(2)], P[i], grown*r.uniform(.3, .6), r.uniform(0, 6.28), N[i])
    top = ok[np.abs(P[ok, 1]) < 1.1]
    for i in r.choice(top, trees): add(flora('cistern')[r.integers(3)], P[i], grown*r.uniform(.22, .48), r.uniform(0, 6.28), N[i])
    # mud/moss on hide
    j = MeshData.join(out); q = smooth(.1, .6, m.nrm[:, 2])*smooth(7.0, 8.2, P[:, 2])*(~teal)*smooth(-.35, .15, noise3(P*1.2, 4, 8)); j.col[:b0, :3] = mix(j.col[:b0, :3], np.array([.018, .125, .095])*(1+.8*noise3(P*5, 2, 4)[:, None]), (q*.85*min(1, grown))[:, None]); j.gb = np.concatenate(gb); j.gd = np.concatenate(gd); j.moss = q; j.col0 = m.col[:, :3].copy(); return j
def skeleton():
    """weathered remains: vertebrae, ribs, skull."""
    ms = []; r = np.random.default_rng(4); xs = np.linspace(-4, 5.5, 26)
    for i, x in enumerate(xs): z = 1.5-.012*(x-1)**2-.04*max(0, x-4)**2; ms.append(sphere(.22, (x, .05*math.sin(x), z), 10, (.95, 1.1, 1.2))); ms.append(tube([(x, 0, z), (x-.12, 0, z+.48)], [.12, .05], 7))
    for i, x in enumerate(np.linspace(-2.8, 3.1, 13)):
        R = 1.75*(1-.035*(x-.3)**2)
        for s in (1, -1):
            a = np.linspace(.1, 2.2+r.uniform(-.6, .1), 16); ms.append(tube(np.stack([x+.35*np.sin(a*.8), s*np.sin(a)*R*1.05, 1.5-R*.95+np.cos(a)*R*.95+.0*a], 1), .100*(1-.5*a/2.4), 8, (1, 0, 0)))
    h = np.array((7.0, .3, .25)); ms += [sphere(.62, h, 18, (1.25, .9, .72)), sphere(.45, h+(.95, .05, -.1), 16, (1.6, .85, .42)), sphere(.5, h+(1.75, .1, -.18), 14, (.8, 1.1, .22))]
    for y in (-.6, -.3, 0, .3, .6): ms.append(tube([h+(-.4, y*.5, .3), h+(-1.3, y*1.3, 1.0), h+(-2.1, y*2.2, 1.3)], [.10, .07, .02], 7))
    m = MeshData.join(ms); n = noise3(m.pos*2.5, 4, 1); m.col = np.column_stack([np.clip(mix(np.array([.58, .48, .38]), np.array([.28, .21, .16]), smooth(-.2, .5, n)[:, None]), 0, 1), np.clip(.45+.5*m.pos[:, 2]/1.5, .3, 1)]).astype('f4'); m.ext = np.tile(np.array([.08, .7, 0, 0], 'f4'), (len(n), 1)); return m
