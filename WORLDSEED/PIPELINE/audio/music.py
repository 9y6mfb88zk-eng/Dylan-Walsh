"""Original score for 'We let a desert planet evolve for 5 billion years'. Written as code; cued to the edit's timeline.
Motif: six notes (six limbs, one ancestor): D A G - F E A.  It starts as a single tone and ends as the full theme."""
import sys, os, math, numpy as np, soundfile as sf; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE+'/../film']
import synth as S; from synth import nt, hz, pad, piano, bell, pluck, marimba, drum, shaker, drone, Track; import edit
t0 = edit.starts(); TL, T = edit.timeline(); T += 1.5
wet, dry, per = Track(T), Track(T), Track(T)        # long-reverb bus, close bus, percussion bus
MOT = [('D', 0), ('A', 1.5), ('G', 2), ('F', 3), ('E', 3.5), ('A', 5)]
def chords(t, prog, d, kind='str', g=1., a=2.2, r=2.8, seed=0, tr=0):
    """prog: list of chords, each a string of notes"""
    for i, c in enumerate(prog):
        for j, n in enumerate(c.split()): wet.put(t+i*d, pad(hz(nt(n)+tr), d, kind, a, r, seed+i*7+j, .9), g*(1. if j else 1.15))
    return t+len(prog)*d
def line(t, notes, beat, f, g=1., bus=None, **k):
    """notes: 'D4:1.5 A4:.5 -:1' """
    for i, q in enumerate(notes.split()):
        n, b = q.split(':'); b = float(b)
        if n != '-':
            v = (.92+.08*math.sin(i*2.1))*g; y = f(hz(nt(n)), b*beat, i); (bus or wet).put(t, y, v)
        t += b*beat
    return t
P = lambda f, b, i: piano(f, max(3.5, b+2.5), .55, i); B = lambda f, b, i: bell(f, 6, .5, i); C = lambda f, b, i: pad(f, b, 'cello', min(.35, b*.3), .9, i); FL = lambda f, b, i: pad(f, b, 'flute', .18, .8, i, .3); CH = lambda f, b, i: pad(f, b, 'cho', .7, 1.6, i); HN = lambda f, b, i: pad(f, b, 'horn', .35, 1.1, i, .5)
def opening():
    t = t0['s01']; wet.put(t, drone(hz(nt('D1')), 36, .9, 1, 3, 6)); chords(t+.5, ['D3 A3 D4 F4', 'Bb2 F3 D4 F4', 'G2 D3 Bb3 D4'], 6.2, 'str', .55, 3, seed=3); line(t+1.2, 'D5:3 A5:1 G5:2 F5:1 E5:1 A5:4', .72, CH, .55); line(t+1.2, 'D4:3 A4:1 G4:2 F4:1 E4:1 A4:4', .72, P, .8)
    t = t0['s03']; line(t+1, 'D4:3 A3:3', 1.3, P, .55); chords(t+2, ['D3 A3 E4'], 8, 'glass', .6, 3, seed=9)
    t = t0['s04']; wet.put(t+1.0, drum(44, 3.5, 1.1, 2, .5)); chords(t+.6, ['D2 A2 D3 A3 D4 F4 A4'], 6.2, 'str', .85, 1.2, 4, 21); chords(t+1.0, ['D4 A4 D5'], 5.5, 'cho', .7, 1.4, 4, 31); line(t+1.0, 'D3:3 A3:1 G3:2 F3:1 E3:1 A3:3', .68, HN, .75); line(t+1, 'D5:3 A5:1 G5:2', .68, B, .8)
def barren():
    a, b = t0['s05'], t0['s13']; wet.put(a, drone(hz(nt('D1')), b-a, 1.15, 3, 5, 6)); chords(a+1, ['D3 A3 E4', 'C3 G3 D4'], 7.5, 'glass', .55, 4, 5, 41)
    for i, (k, c) in enumerate((('s06', 'D2 Eb3 A3'), ('s07', 'Bb1 F2 D3 E3'), ('s08', 'G2 D3 F3 Bb3'), ('s09', 'D2 A2 C#3 E3'))): chords(t0[k]+.3, [c], 7.5, 'dark', .75, 3, 4, 50+i*5)
    line(t0['s08']+3, 'D4:3 E4:1 F4:4', .9, P, .5); line(t0['s09']+1, 'A4:4 E4:4', .9, P, .45)
    chords(t0['s10']+.2, ['D2 A2 D3 F3', 'Bb1 F2 D3 A3'], 5.5, 'cho', .55, 3, 4, 71); line(t0['s10']+2, 'D4:3 A4:1 G4:4 F4:4', .9, B, .7)
    for i in range(4): wet.put(t0['s11']+.8+i*2.7, drum(40, 3, .75, i, .6))
    chords(t0['s11'], ['G1 D2 Bb2 D3', 'A1 E2 C#3 E3'], 5.4, 'str', .6, 2.4, 3, 81); chords(t0['s12']+.5, ['D2 A2 F3 A3', 'D2 A2 E3 A3'], 4.4, 'str', .55, 2, 4, 91); line(t0['s12']+1, 'D4:3 A4:1 G4:2 F4:1 E4:1 A4:4', .8, P, .7)
def cells():
    a, b = t0['s13'], t0['s17']; wet.put(a, drone(hz(nt('D2')), b-a-2, .55, 5, 4, 4)); beat = .30; seq = ['D4', 'A4', 'E5', 'F5', 'A4', 'E5']; n = int((b-a-4)/beat); h = ['D3 A3', 'D3 A3', 'Bb2 F3', 'Bb2 F3', 'F3 C4', 'G3 D4']
    for i in range(n):   # glass arpeggio: notes join one by one as the cells divide
        u = i/n; tr = [0, 0, -4, -4, 3, -2][int(i*beat/5.0) % 6]; live = 1+int(u*7)
        if i % 6 < live: q = nt(seq[i % 6])+tr; q += -1 if (q % 12 in (1, 6, 8, 3)) else 0; (wet if i % 2 else dry).put(a+3+i*beat, bell(hz(q), 2.2, .30+.16*u, i) if i % 3 else pluck(hz(q), 1.8, .26+.14*u, .35, i), .8)
    chords(a+2, [h[i % 6] for i in range(int((b-a-4)/5.0))], 5.0, 'glass', .6, 2, 3, 101); line(t0['s14']+5.5, 'D4:3 A4:1 G4:2 F4:1 E4:1 A4:4', .75, P, .6); chords(t0['s16'], ['Bb2 F3 D4', 'F2 C3 A3', 'G2 D3 Bb3 D4'], 5, 'cho', .55, 2.4, 3, 131)
def light():
    a = t0['s17']; chords(a, ['D3 A3 D4 F#4'], 5, 'cho', .7, 1.5, 3, 141); wet.put(a+4.3, drum(50, 3, .6, 1, .6)); line(a+.6, 'A4:1 D5:1 E5:1 F#5:4', .8, FL, .55)
    a = t0['s18']; chords(a+.5, ['G2 D3 G3 B3', 'D3 A3 D4 F#4', 'E3 B3 E4 G4', 'C3 G3 C4 E4'], 4.4, 'str', .55, 2, 3, 151); line(a+1.5, 'D4:3 A4:1 G4:2 F#4:1 E4:1 B4:6 -:1 A4:2 G4:2 E4:4', .74, P, .75)
    a = t0['s19']; chords(a+.3, ['G2 D3 B3 D4 G4', 'A2 E3 C#4 E4 A4'], 5.2, 'str', .7, 1.8, 3, 171); chords(a+.3, ['G4 B4 D5', 'A4 C#5 E5'], 5.2, 'cho', .55, 2, 3, 181); line(a+1, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:5', .78, FL, .6); line(a+1, 'D3:3 A3:1 G3:2 F#3:1 E3:1 A3:5', .78, HN, .55)
def caverns():
    a, b = t0['s20'], t0['s24']; wet.put(a, drone(hz(nt('B1')), b-a, .6, 7, 4, 4)); pr = ['B2 F#3 D4', 'G2 D3 B3', 'D3 A3 F#4', 'A2 E3 C#4', 'B2 F#3 D4', 'G2 D3 B3 F#4', 'E3 B3 G4', 'F#2 C#3 A3']; d = (b-a)/8; chords(a+.3, pr, d, 'glass', .7, 2, 3, 201); chords(a+.3, pr, d, 'cho', .32, 2.4, 3, 221); beat = d/12
    for i in range(8*12):
        c = pr[i//12].split(); q = nt(c[[0, 1, 2, 1, 2, 1][i % 6] % len(c)])+12*(1+(i % 4 == 2)); dry.put(a+.3+i*beat, pluck(hz(q), 2.4, .30*(1-.5*(i//12 in (6, 7))), .30, i), .8)
    line(t0['s21']+1, 'B4:3 F#5:1 E5:2 D5:1 C#5:1 F#5:5', .8, FL, .5); line(t0['s22']+1, 'D4:1 F#4:1 A4:1 B4:1 D5:1 F#5:4', .62, B, .9); line(t0['s23']+1, 'D4:3 C#4:3 B3:3 F#3:4', .85, C, .55)
def walking():
    a = t0['s24']; chords(a+.3, ['G2 D3 B3', 'E2 B2 G3 B3'], 5.6, 'str', .5, 2.5, 3, 241); line(a+2, 'D4:3 A4:1 G4:4 F#4:1 E4:3', .8, P, .6); a, b = t0['s25'], t0['s31']; beat = 60/92/2; n = int((b-a-2)/beat); pr = ['D3 A3 F#4', 'D3 A3 E4', 'B2 F#3 D4', 'G2 D3 B3', 'D3 A3 F#4', 'A2 E3 C#4', 'G2 D3 B3', 'A2 E3 B3']
    pat = [0, 2, 1, 2, 0, 1]        # six-beat step cycle = hexapod gait
    for i in range(n):
        u = i/n; c = pr[(i//12) % 8].split(); q = nt(c[pat[i % 6] % len(c)])+(12 if i % 4 else 0); dry.put(a+.6+i*beat, marimba(hz(q), .48+.14*(i % 3 == 0), i), .85)
        if u > .12 and i % 2 == 0: per.put(a+.6+i*beat, shaker(.20+.08*(i % 6 == 0), i))
        if u > .16 and i % 6 == 0: per.put(a+.6+i*beat, drum(72, 1.0, .30+.12*(i % 12 == 0), i))
        if u > .45 and i % 6 in (3, 5): per.put(a+.6+i*beat, drum(118, .5, .17, i, 1.8))
        if u > .30 and i % 3 == 1: dry.put(a+.6+i*beat, pluck(hz(q+12), 1.8, .24, .5, i), .7)
    m = int((b-a-1)/(12*beat)); chords(a+.6, [pr[i % 8] for i in range(m)], 12*beat, 'str', .42, 1.4, 2, 261)
    line(t0['s25']+2, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:5', beat*2, FL, .42); line(t0['s27']+1.5, 'D4:3 A4:1 G4:2 F#4:1 E4:1 B4:4 A4:2 F#4:2 D4:3', beat*2, C, .55); line(t0['s29']+.6, 'F#4:2 A4:2 G4:1 F#4:1 E4:4', beat*2, FL, .42); line(t0['s30']+.8, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:3 B5:3 A5:4', beat*2, CH, .55); line(t0['s30']+.8, 'D4:3 A4:1 G4:2 F#4:1 E4:1 A4:3 B4:3 A4:4', beat*2, HN, .42)
def trap():
    a = t0['s31']; sn = a+13.1; wet.put(a, drone(hz(nt('C#2')), 9.5, .55, 9, 2, 1.5)); chords(a+.8, ['C#3 G3 D4'], 5.5, 'glass', .6, 2, 2, 281); chords(a+6.5, ['C#3 G3 C4 F#4'], 5.4, 'glass', .7, 2, .8, 285); line(a+1.5, 'F#5:2 C#5:2 D5:4 G5:2 C#5:3', .85, B, .7)      # silence under "It is neither."
    wet.put(sn, drum(38, 3.5, 1.25, 3, .5)); wet.put(sn+.02, pad(hz(nt('C#2')), .6, 'dark', .02, 3, 3), 1.1)
def giants():
    a = t0['s32']; wet.put(a, drone(hz(nt('D1')), 34, 1., 11, 3, 4)); chords(a+.3, ['D2 A2 D3 F#3', 'G2 D3 B3'], 4.7, 'str', .7, 2, 3, 301); line(a+1, 'D3:3 A3:1 G3:3', .9, HN, .7); a = t0['s33']
    for i in range(7): wet.put(a+.5+i*2.6, drum(42, 3, .95 if i % 2 == 0 else .6, i, .6))
    chords(a+.3, ['D2 A2 D3 F#3 A3', 'B1 F#2 D3 F#3 B3', 'G1 D2 B2 D3 G3', 'A1 E2 C#3 E3 A3'], 4.6, 'str', .78, 1.6, 3, 311); line(a+.8, 'D3:3 A3:1 G3:2 F#3:1 E3:1 A3:4 B3:3 A3:1 G3:2 E3:2 A3:3', .80, HN, .95); chords(a+9.2, ['G3 B3 D4', 'A3 C#4 E4'], 4.6, 'cho', .7, 2, 3, 335); chords(t0['s34']+.2, ['D2 A2 D3 F3', 'D2 Bb2 D3'], 3.9, 'dark', .8, 1.4, 1.5, 341); line(t0['s34']+1, 'F4:2 E4:2 A3:4', .9, P, .6)
def hunt():
    a, b = t0['s35'], t0['s38']; beat = 60/138/2; n = int((b-a+2.2)/beat); ro = ['D2', 'D2', 'Bb1', 'C2', 'D2', 'F2', 'G2', 'A2']; st = t0['s36']
    for i in range(n):
        t = a+.3+i*beat; hot = t > st; r = nt(ro[(i//12) % 8]); ac = i % 6 in (0, 3)
        if hot or i % 3 == 0: dry.put(t, pad(hz(r+12), beat*.5, 'cello', .015, .12, i, .3), (.85 if ac else .48)*(1 if hot else .6))
        if hot and i % 6 in (0, 3, 4): per.put(t, drum(54 if i % 6 == 0 else 74, 1.3, .72 if i % 6 == 0 else .42, i))
        if hot and i % 2 == 1: per.put(t, shaker(.24, i, .09))
        if hot and i % 12 in (9, 10, 11): per.put(t, drum(104, .6, .26+.07*(i % 12-9), i, 1.6))
        if not hot and i % 12 == 0: per.put(t, drum(48, 2, .5, i, .8))
    m = int((b-st)/(12*beat)); chords(st, [dict(D='D3 A3 F4', B='Bb2 F3 D4', C='C3 G3 E4', F='F3 C4 A4', G='G2 D3 Bb3', A='A2 E3 C#4')[ro[(i+int((st-a)/(12*beat))) % 8][0]] for i in range(m)], 12*beat, 'str', .55, .4, .8, 361); line(t0['s37']+1, 'D4:3 A4:1 G4:2 F4:1 E4:1 A4:4 Bb4:3 A4:1 G4:2 E4:2 C#4:4', .62, HN, .62)
    a = t0['s38']; chords(a+2.6, ['D2 A2 D3 F#3 A3'], 5, 'str', .85, .8, 4, 381); wet.put(a+2.6, drum(40, 3.5, 1.1, 5, .5)); line(a+2.8, 'D4:3 F#4:1 A4:4', .8, HN, .6)
def truce():
    a, b = t0['s39'], t0['s41']; pr = ['D3 A3 F#4 C#5', 'B2 F#3 D4 A4', 'G2 D3 B3 F#4', 'A2 E3 B3 E4']; chords(a+.3, pr, (b-a)/4, 'glass', .7, 2.4, 3, 401); chords(a+.3, [' '.join(c.split()[:3]) for c in pr], (b-a)/4, 'str', .38, 2.6, 3, 411); beat = .78; line(a+1.2, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:4', beat, B, .9); line(a+1.2, 'D4:3 A4:1 G4:2 F#4:1 E4:1 A4:4', beat, P, .6); line(t0['s40']+1, 'F#5:2 E5:1 D5:1 B4:4 A4:2 B4:2 D5:4', beat, P, .6); line(t0['s40']+1, 'B4:4 G4:4 E4:4 F#4:4', beat, CH, .38)
def fall():
    a = t0['s41']; wet.put(a+.2, drone(hz(nt('D1')), 36, 1.1, 13, 3, 6)); wet.put(a+4.4, drum(32, 5, 1.4, 1, .35)); wet.put(a+4.5, pad(hz(nt('D1')), 5, 'dark', .1, 5, 3), 1.3); chords(a+4.5, ['D2 Ab2 D3 Eb3', 'C2 G2 Eb3'], 5.6, 'dark', .85, .6, 4, 431); line(t0['s42']+1, 'D4:3 A3:1 Bb3:2 A3:1 F3:1 E3:5', .95, C, .75); chords(t0['s42']+.5, ['Bb1 F2 D3', 'G1 D2 Bb2'], 5.5, 'str', .48, 3, 4, 441)
    a = t0['s43']; chords(a+.3, ['G2 D3 Bb3', 'D2 A2 F#3 A3'], 4.4, 'str', .55, 2, 4, 451); line(a+4.0, 'D4:1.5 A4:.5 G4:1 F#4:1 E4:1 A4:4', .9, P, .7); line(a+4.9, 'D5:3 F#5:1 A5:4', .8, B, .7)
def ret():
    a = t0['s44a']; chords(a+.3, ['D2 A2 E3'], 5, 'glass', .7, 2, 2, 461); line(a+1, 'D4:4 A3:3', .9, P, .5); w = t0['s44b']; b = t0['s48']; beat = .68; bar = 8*beat; n = int((b-w)/bar); pr = ['D2 A2 D3 F#3 A3', 'G2 D3 G3 B3 D4', 'B1 F#2 D3 F#3 B3', 'A1 E2 C#3 E3 A3', 'G2 D3 B3 D4 G4', 'A2 E3 C#4 E4 A4', 'D2 A2 F#3 A3 D4', 'G2 D3 B3 D4 G4']; chords(w+.8, pr[:n], bar, 'str', .78, 1.6, 2.6, 471); chords(w+.8, [' '.join(c.split()[2:]) for c in pr[:n]], bar, 'cho', .42, 2, 2.6, 491)
    for i in range(int(n*16)):
        c = pr[i//16].split(); q = nt(c[[0, 2, 1, 3, 2, 4, 3, 2][i % 8]])+12; t = w+.8+i*beat/2; (dry if i % 2 else wet).put(t, pluck(hz(q), 2, .30, .45, i), .7); dry.put(t, marimba(hz(q), .26, i), .8)
        if i >= 16 and i % 8 == 0: per.put(t, drum(50, 2.2, .6, i, .8))
        if i >= 16 and i % 2 == 1: per.put(t, shaker(.15, i))
    line(w+.8, 'D4:3 A4:1 G4:2 F#4:1 E4:1 B4:5 A4:3 D5:3 C#5:1 B4:2 A4:2 E4:6 -:2', beat, HN, .8); line(w+.8+2*bar, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:6 -:2', beat, FL, .6); k = t0['s47']; line(w+.8+4*bar, 'D5:3 A5:1 G5:2 F#5:1 E5:1 A5:5 B5:3 D6:7', beat, CH, .6); line(w+.8+4*bar, 'D4:3 A4:1 G4:2 F#4:1 E4:1 A4:5 B4:3 D5:7', beat, HN, .8)
def orbit():
    a = t0['s48']; wet.put(a, drone(hz(nt('D1')), 26, .9, 17, 3, 6)); chords(a+.8, ['G2 D3 B3 F#4', 'D3 A3 F#4 A4'], 5.4, 'str', .55, 2.6, 4, 521); chords(a+.8, ['B4 D5', 'A4 D5'], 5.4, 'cho', .45, 2.6, 3, 531); line(a+1.5, 'D5:3 A5:1 G5:2', .9, B, .7)
    k = a+13.7; wet.put(k, drum(40, 4, .9, 1, .5)); chords(k, ['D2 A2 D3 F#3 A3 D4 F#4', 'G2 D3 B3 D4 G4', 'D2 A2 D3 F#3 A3 D4'], 4.4, 'str', .72, 1.2, 4.5, 541); line(k+.2, 'D4:3 A4:1 G4:2 F#4:1 E4:1 D4:6', .9, P, .95); line(k+.2, 'D5:3 A5:1 G5:2 F#5:1 E5:1 D5:5', .9, CH, .55)
SEC = [opening, barren, cells, light, caverns, walking, trap, giants, hunt, truce, fall, ret, orbit]
def master(out):
    np.maximum(0, 0); x = S.reverb(wet.x, 4.6, .46, .03, 5200, 5)+S.reverb(dry.x, 2.6, .24, .015, 7000, 6)+S.reverb(per.x, 1.9, .20, .01, 8000, 7)
    x = S.sosfilt(S.butter(2, 28, 'high', fs=S.SR, output='sos'), x); n = x.shape[1]; e = np.ones(n); q = int(1.6*S.SR); e[-q:] = np.cos(np.linspace(0, math.pi/2, q))**2; x = x*e; pk = np.percentile(abs(x), 99.97); x = np.tanh(x/pk*.8)*.86; sf.write(out, x.T.astype('f4'), S.SR, subtype='FLOAT'); return x
def section(f):
    """render one section into a cached stem (cache key: its source code), then add it to the busses"""
    import inspect, hashlib; c = HERE+'/../cache/music'; os.makedirs(c, exist_ok=True); h = hashlib.md5((inspect.getsource(f)+open(HERE+'/synth.py').read()+repr(t0)).encode()).hexdigest()[:10]; p = f'{c}/{f.__name__}_{h}.npz'; B = (wet, dry, per)
    if not os.path.exists(p):
        keep = [b.x for b in B]
        for b in B: b.x = np.zeros_like(b.x)
        f(); X = [b.x for b in B]; nzr = np.nonzero(sum(abs(x).max(0) for x in X) > 1e-7)[0]; i, j = nzr[0], nzr[-1]+1; np.savez(p, i=i, **{f'b{k}': x[:, i:j] for k, x in enumerate(X)})
        for b, x in zip(B, keep): b.x = x
    if master_run: z = np.load(p); i = int(z['i']); [b.x.__setitem__((slice(None), slice(i, i+z[f'b{k}'].shape[1])), b.x[:, i:i+z[f'b{k}'].shape[1]]+z[f'b{k}']) for k, b in enumerate(B)]
if __name__ == '__main__':
    import time; which = sys.argv[1:]; master_run = not which
    for f in SEC:
        if which and f.__name__ not in which: continue
        a = time.time(); section(f); print(f.__name__, round(time.time()-a, 1), flush=True)
    if master_run:
        x = master(HERE+'/../../AUDIO/music/score.wav'); w = S.SR*10
        for i in range(0, x.shape[1], w): print('%3ds %.1f dB' % (i/S.SR, 20*math.log10(x[:, i:i+w].std()+1e-9)), end='  ')
