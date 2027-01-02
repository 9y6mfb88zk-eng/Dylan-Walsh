"""Writes SCRIPT/SCRIPT.md, SCRIPT/STORYBOARD.md and SCRIPT/narration.srt from the edit, so the paperwork always matches the film."""
import edit, script
# scene: environment | creatures | camera | animation | lighting | sound
D = dict(
s01='Spring oasis, mesas behind | Vaultback with a living garden, veilkites | Low, slow rise from the grass up to the animal | Breathing, neck sweep, plants swaying on its back | Golden hour, backlit | Wind, leaves, insects, deep calls',
s02='The Erg Sea below a mesa | Migrating vaultback herd with calves, veilkites | Wide aerial drift alongside the herd | Six-legged walk, feet planted, dust | Low sun through haze | Wind over dunes',
s03='Orbit | None (teal routes visible, then vanish) | Slow orbit, planet turning backwards | Counter runs 5.0 to 0, colour drains from the planet | Hard sunlight, blue then rust atmosphere | Near silence, low hum',
s04='Orbit, title card | None | Gentle push | Title resolves over the planet | Terminator light | Hum, one deep hit',
s05='Star and planet, facts panel | None | Lateral drift | Orbit and figures draw on | Warm star glow | Wind, distant rumble',
s06='The Forges | None | Forward glide over lava plains | Erupting volcano, ash, flowing lava | Dim rust sky, lava glow | Rumble, ash wind',
s07='The Erg Sea | None | Skimming a dune crest | Streaming sand, rolling haze | Rust haze | Strong wind',
s08='The Banded Canyons | None | Flight through the canyon | Shadows slide across strata | Shafts of warm light | Canyon wind',
s09='The Pale Basin | None | Low track over cracked salt | Dust devils | Bleached light | Dry wind',
s10='The Undersea, air-filled cavern | None | Slow descent out of darkness to black water | Drips and rings on the water | Skylight shafts | Drips, cave air',
s11='Canyon spring at dusk | None | Push toward the rising moon | Water climbs and fills the basin | Dusk, huge moon | Tidal swell, wind',
s12='Dunes under stars | None | Tilt up | Sky darkens, stars appear | Last rust light | Hum, soft wind',
s13='Deep vent field | None yet | Glide between chimneys | Black smokers, drifting particles | Glowing vents only | Underwater rumble, bubbles',
s14='Microscopic water | Primoria | Macro drift | Cells pulse and tumble | Teal translucence | Underwater',
s15='Microscopic water | Primoria dividing | Slow push | Cells split; one copy differs in colour | Teal with one amber mutant | Underwater',
s16='Cavern floor | Microbial mounds | Crane along the mounds | Mounds grow layer by layer | Skylight through water | Underwater, cave air',
s17='Spring mouth | Cells carried upward | Rise through the surface | Underwater to air in one move | Bright circular window of sky | Rush and splash',
s18='The Pale Basin | Teal mats under salt | Low track, then rise | Teal stain spreads across the flat | Hard rust sun | Wind, lapping water',
s19='The Erg Sea and mesas | None | Locked-off time-lapse | The sky turns from rust to blue | Changing atmosphere | Wind opens up',
s20='Flooded cavern | Early lanternids | Forward swim | Lanternids pulse past glowing growths | Skylight, bioluminescence | Cave air, water',
s21='Flooded cavern | Lanternids | Follow shot | Bells pulse, arms trail | Inner glow | Underwater',
s22='Open dark water | Lanternids | Close orbit | Six arms spread and close | Bioluminescent rim | Underwater',
s23='Draining cavern | Stranded life | Sinking with the water line | Water falls, wet rock exposed | Cold shafts | Drips, drain',
s24='Spring at night | First shorewalker | Low, still, patient push | It crawls out of the water | Moonlight on water | Night water, wet steps',
s25='Shore at dawn | Shorewalker | Ground-level track beside it | Tripod walk, cloak ripples | Dawn mist | Small wet footfalls',
s26='Spring Belt | Cistern trees, sailfans, coilfronds | Slow crane | Plants grow in time-lapse through days and nights | Cycling sun | Leaves, insects',
s27='Graphic | Family tree of every species | Pull out along the branches | Six branches draw on | Dark teal field | Hum, soft tones',
s28='Scrubland | Tessels grazing | Knee-height drift | Walk, graze, look up | Warm side light | Grunts, steps',
s29='Scrubland | Tessel young | Tiny-scale track | Hatchlings hurry through an adult\'s shadow | Shade against glare | Small steps, calls',
s30='The Mesa Country | Veilkites | Launch from a cliff, then flight | Launch, flap, bank and glide | Sunrise shafts | Wings, whistles, wind',
s31='Empty dunes | Sandrose, small shorewalker | Slow creep closer | Lure sways; snap shut; sand settles | Deceptively lovely sun | Silence, then the snap',
s32='Misty plain | Vaultback silhouettes | Tilt up and up | Giants emerge from fog | Backlit dawn | Distant calls',
s33='Spring Belt | Vaultback herd | Walk alongside, then rise to the domes | Weight shift, skin and dome detail | Golden | Heavy footfalls, bellows',
s34='Treetops | Vaultback, head close-up | Slow orbit at eye level | Four eyes move, chewing | Warm key, moon behind | Breath, leaves',
s35='Dune grass | Skerrows | Tracking through grass | Four-legged run, folded arms | Against the sun | Clicks, grass',
s36='Edge of the herd | Skerrow watching vaultbacks | Over the shoulder | Head sinks, focus pulls to the calf | Long shadows | Hiss, breath',
s37='Open dunes | Skerrows chase a calf | Fast lateral chase | Full sprint, sand kicked up, motion blur | Low sun in dust | Steps, calls, drums',
s38='Open dunes | Adults close ranks; skerrows give up | Low and wide, looking up at the giant | Lead adult lowers its head and bellows over the calf | Dust glow | Bellow, heavy steps',
s39='Oasis at night | All species at one spring | Gentle glide over grass | Drinking, resting, circling kites | Great moon | Insects, water',
s40='Oasis, graphic | Food web | Same view, softened | Links draw from spring to hunters and back | Dimmed night | Insects, low tones',
s41='The Forges beyond the oasis | Vaultbacks turn and leave | Slow crane | Eruption, sky darkens | Gold to ash | Deep blast, rumble',
s42='Ash desert | Vaultbacks passing a skeleton | Low drift past bones | Tired walk, drifting ash | Dim grey-brown | Hollow wind',
s43='On a vaultback\'s back | Vaultback, seedlings | Close, then pull back | Seeds sprout between the domes | Ash light warming to dawn | Wind softens, a deep call',
s44a='The Banded Canyon, year 0 | None | Same path as 44b | Nothing moves | Rust light | Bare wind',
s44b='The same canyon, year 5 billion | Cistern trees, veilkites, sailfans | Identical move | Everything moves | Golden light | Leaves, water, calls',
s45='The Pale Basin, now | Garden vaultbacks, tessels, veilkites | Low track over the same salt flat as scene 9 | Herd crossing shallow water | Golden haze | Insects, calls',
s46='The Erg Sea, now | Garden vaultbacks, kites | Glide over the same dune sea as scene 7 | A green belt crosses the dunes | Golden | Wind, leaves',
s47='Great oasis | Every living species | Grass to sky crane | The whole ecosystem in motion | Golden, long shadows | Full chorus',
s48='Orbit | None (migration routes) | Slow pull back from the planet | Night falls and the teal routes stay visible | Sunrise on the limb | Hum, silence',
s49='End card | None | Still | Name and tagline, fade to black | Dark | Final chord')
KIND = dict(cut='Hard cut', x='Dissolve', sand='Sand-blown wipe', dip='Dip through black', end='Fade out'); ts = lambda t: '%d:%04.1f' % (t//60, t % 60)
if __name__ == '__main__':
    tl, T = edit.timeline(); nar = edit.narration(); tx = dict(script.N); S = edit.ROOT+'SCRIPT/'; head = '*Generated by `PIPELINE/film/storyboard.py` from the actual edit.*\n\n'
    o = '# We Let a Desert Planet Evolve for 5 Billion Years: narration script\n\n'+head+f'Running time {ts(T)}. {sum(len(t.split()) for _, t in script.N)} words.\n\n'
    stage = {1: 'Opening: the final world', 5: '1. Before life', 13: '2. First life', 18: '3. Diversification', 27: '4. First ecosystems', 32: '5. The age of giants', 41: '5b. The collapse', 44: '6. The mature planet'}
    for c in tl:
        k = c['k']; n = int(k[1:3])
        if n in stage and k != 's44b': o += f'\n## {stage[n]}\n\n'
        for i, t, d, q in nar:
            if q == k: o += f'**{ts(t)}** (scene {k[1:]})  \n{tx[i]}\n\n'
    open(S+'SCRIPT.md', 'w').write(o); b = '# Storyboard and shot list\n\n'+head+f'{len(tl)} shots, {ts(T)}.\n'
    for c in tl:
        k = c['k']; e, cr, cam, an, li, so = [q.strip() for q in D[k].split('|')]; ln = [f'"{tx[i]}"' for i, t, d, q in nar if q == k]; b += f"\n### Scene {k[1:]}: {ts(c['t0'])}, {c['n']/24:.1f} s\n\n- **Narration:** {' / '.join(ln) or 'none'}\n- **Environment:** {e}\n- **Creatures:** {cr}\n- **Camera:** {cam}\n- **Animation:** {an}\n- **Lighting:** {li}\n- **Sound:** {so}\n- **Transition out:** {KIND[c['kind']]}{' (%.1f s)' % (c['ov']/24) if c['ov'] else ''}\n"
    open(S+'STORYBOARD.md', 'w').write(b); f = lambda t: '%02d:%02d:%02d,%03d' % (t//3600, t//60 % 60, t % 60, t*1000 % 1000); import re; r = []
    for i, t, d, q in nar:      # split long lines into captions by sentence, timed by length
        P = re.split(r'(?<=[.?!]) +', tx[i]); G = ['']
        for p in P: G[-1:] = [G[-1]+(' ' if G[-1] else '')+p] if len(G[-1])+len(p) < 84 else [G[-1], p]
        G = [g for g in G if g]; tot = sum(map(len, G)); a = t
        for g in G: z = a+d*len(g)/tot; r.append((a, z, g.replace('World seed', 'Worldseed'))); a = z
    open(S+'captions.srt', 'w').write('\n'.join(f'{j+1}\n{f(a)} --> {f(z)}\n{g}\n' for j, (a, z, g) in enumerate(r))); print(len(tl), 'shots', ts(T), len(r), 'captions')
