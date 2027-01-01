"""QA: offline speech recognition of every narration line, compared with the script (share of script words heard)."""
import sys, os, re, difflib, numpy as np, soundfile as sf; from scipy.signal import resample_poly; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE+'/../film'); import script; from pocketsphinx import Decoder
d = Decoder(lm=None, loglevel='FATAL'); w = lambda s: re.sub(r"[^a-z' ]", ' ', s.lower().replace('-', ' ')).split(); voc = sorted({q for _, t in script.N for q in w(t)}); ok = [q for q in voc if d.lookup_word(q)]; miss = [q for q in voc if q not in ok]; print('not in dictionary:', *miss)
rng = np.random.default_rng(1); only = sys.argv[1:]; tot = hit = 0
for i, t in script.N:
    if only and i not in only: continue
    r0 = [q for q in w(t) if q in ok]; v = sorted(set(r0) | set(rng.choice(ok, 40))); g = '#JSGF V1.0; grammar g; public <s> = (' + ' | '.join(v) + ')+;'; d.add_jsgf_string('g'+i, g); d.activate_search('g'+i)
    x, sr = sf.read(f'{HERE}/../../AUDIO/narration/{i}.wav'); x = np.concatenate([np.zeros(3200), resample_poly(x, 2, 3)*.9, np.zeros(3200)]); d.start_utt(); d.process_raw((x*32767).astype('<i2').tobytes(), full_utt=True); d.end_utt(); h = d.hyp().hypstr.split() if d.hyp() else []; r = [q for q in w(t) if q in ok]; m = sum(b.size for b in difflib.SequenceMatcher(None, r, h).get_matching_blocks()); tot += len(r); hit += m
    print(i, '<<' if m < .6*len(r) else '  ', f'{m}/{len(r)}', '|', t, '| heard:', ' '.join(h), flush=True)
print('words recognised: %d of %d (%.0f%%)' % (hit, tot, 100*hit/tot))
