"""The water-web graphic (scene 40): who drinks from whom, drawn as the narration names each link."""
import math; from tree import medal, bez, OV
N = dict(spring=((270, 560), 92), cistern=((700, 330), 88), coilfrond=((700, 790), 88), tessel=((1130, 250), 84), vaultback=((1130, 560), 92), shorewalker=((1130, 870), 84), skerrow=((1600, 420), 92), sandrose=((1600, 760), 88))
LAB = dict(spring='SPRING', cistern='CISTERN TREE', coilfrond='COILFROND', tessel='TESSEL', vaultback='VAULTBACK', shorewalker='SHOREWALKER', skerrow='SKERROW', sandrose='SANDROSE')
SHOW = dict(spring=.3, cistern=1.5, coilfrond=1.9, tessel=3.6, vaultback=3.9, shorewalker=4.2, skerrow=6.2, sandrose=6.5)
LINKS = [('spring', 'cistern', 1.0), ('spring', 'coilfrond', 1.3), ('cistern', 'tessel', 3.0), ('cistern', 'vaultback', 3.2), ('coilfrond', 'vaultback', 3.3), ('coilfrond', 'shorewalker', 3.5), ('tessel', 'skerrow', 5.5), ('vaultback', 'skerrow', 5.7), ('shorewalker', 'sandrose', 5.9)]
def web(d, im, t, it):
    A = OV.env(t, it.t0, it.t1, .6, .9); d.rectangle((0, 0, 1920, 1080), fill=(6, 16, 24, int(118*OV.env(t, it.t0, it.t1, 1.2, 1.))))
    for a, b, t0 in LINKS:
        g = OV.ss(t0, t0+1., t)
        if g <= 0: continue
        (pa, ra), (pb, rb) = N[a], N[b]; c = bez((pa[0]+ra+8, pa[1]), (pb[0]-rb-10, pb[1])); k = max(2, int(len(c)*g)); pts = [tuple(q) for q in c[:k]]; d.line(pts, fill=(*OV.TEAL, int(215*A)), width=3, joint='curve')
        if g >= 1:
            for j in range(3): u = ((t-t0)*.33+j/3) % 1; x, y = c[min(int(u*len(c)), len(c)-1)]; d.ellipse((x-5, y-5, x+5, y+5), fill=(*OV.CREAM, int(235*A*math.sin(math.pi*u))))
    g = OV.ss(8.3, 10.0, t)      # every drop goes back to the ground
    if g > 0:
        c = [(1600+(270-1600)*u, 908+118*math.sin(math.pi*u)**.6) for u in [i/90*g for i in range(91)]]; d.line(c, fill=(*OV.AMBER, int(190*A)), width=3, joint='curve')
        for j in range(5): u = ((t-8.3)*.16+j/5) % 1; u < g and d.ellipse((1600-1330*u-5, 908+118*math.sin(math.pi*u)**.6-5, 1600-1330*u+5, 908+118*math.sin(math.pi*u)**.6+5), fill=(*OV.AMBER, int(240*A*math.sin(math.pi*u))))
        if g >= .98: d.line([(270, 906), (270, 702)], fill=(*OV.AMBER, int(190*A)), width=3)
    for n, (c, R) in N.items():
        g = OV.ss(SHOW[n], SHOW[n]+.7, t)
        if g <= 0: continue
        r = max(4, int(R*(.82+.18*g))); a = int(255*g*A)
        if n == 'spring':
            d.ellipse((c[0]-r, c[1]-r, c[0]+r, c[1]+r), fill=(10, 62, 74, a), outline=(*OV.CREAM, int(a*.8)), width=2); k = r*.5; P = [(c[0]+k*.95*math.sin(q)*math.sin(q/2)**1.3, c[1]+k*(-.95*math.cos(q))+k*.0) for q in [i/40*2*math.pi for i in range(41)]]; P = [(x, 2*c[1]-y if False else y) for x, y in P]; d.polygon(P, fill=(*OV.TEAL, a))
        else:
            m = medal(n, R).resize((2*r, 2*r)); m.putalpha(m.getchannel('A').point(lambda v: int(v*g*A))); im.alpha_composite(m, (c[0]-r, c[1]-r)); d.ellipse((c[0]-r, c[1]-r, c[0]+r, c[1]+r), outline=(*OV.CREAM, int(a*.8)), width=2)
        OV.text(d, (c[0], c[1]+R+34), LAB[n], OV.font('Jost-Medium', 21), OV.CREAM, g*A, 5, 'm')
