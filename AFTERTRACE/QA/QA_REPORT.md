# QA report: THE HELICOPTER HEIST

Checked file: `AFTERTRACE_The_Helicopter_Heist_1080p24.mp4` (2,922,960,256 bytes)
SHA-256 `7eb0ea7a9ca8d748e9d8b207e297ce1ddbd88298e9476f0ad1ca11e1258f08fa`

## Result

The film is complete and passes the technical checks. It has not been listened to by a person. Please watch it once with sound before publishing: see "Needs a human" below.

This is version 2, the suspense cut. What changed from version 1:

- 70 new wordless shots, mostly in the robbery: close-ups, held looks, the clock, the steel door.
- A new opening that begins 23 minutes ahead, at the door, and then goes back.
- Pauses inside 24 lines of narration, and longer silences after about 50.
- A new score for these scenes, with risers, heartbeat and sudden silence, and about 20 new sound effects.
- One added sentence (beat c212b). It repeats a fact already in the film: the door was designed to hold for 15 minutes.
- No fact, name or date was changed.

## Delivery format

| Item | Asked for | Delivered |
|---|---|---|
| Runtime | 40–50 min, about 45 | 45 min 10 s |
| Picture | 1920×1080, 24 fps, H.264 MP4 | 1920×1080, 24 fps, H.264 High, 65,035 frames, 8.3 Mbit/s, BT.709 |
| Sound | AAC stereo, 48 kHz | AAC-LC stereo, 48 kHz, 320 kbit/s target |
| Chapters | not specified | 9, embedded and listed in the YouTube description |

## Checks on the finished file

| Check | How | Result |
|---|---|---|
| Every frame decodes | Full decode in 12 slices | 0 errors |
| Frame count | File against edit | 65,035 of 65,035 |
| Each shot's length | 353 clips against edit | All match |
| Frozen picture (1.5 s or longer) | Full scan | None |
| Black picture (0.25 s or longer) | Full scan | 10 places. Nine are planned fades of 0.3 to 0.6 s. One is a planned 1.25 s cut to black after the blast in the opening |
| Silence | Full scan | No gaps below −55 dB of 1.2 s or longer. The quiet moments in the robbery are intended |
| Loudness | EBU R128 | −15.2 LUFS |
| True peak | EBU R128 | −2.0 dBFS |
| Narration | Speech recognition on the sound of the finished file, music included, at each planned time | 229 of 229 lines found where planned, average word match 95 %. Differences reviewed: number formats and spellings of Swedish names |
| Text on screen | Every caption in all 353 shots, four times a second | None leaves the frame and none overlap. The one flag is a rotated stamp on a document, inside the frame |
| Blocked cameras | Ray test on all 353 shots, five moments each | Four flagged and looked at: close passes through the cutaway that look as intended |
| Picture, by eye | Six frames from nearly every new shot, then one frame every 5 seconds of the whole film | No open faults |

The decode, loudness and narration checks ran on the final file. The 5-second sheets were made one build earlier. After that only the 4-second blood-drop close-up and its room tone changed.

Data: `QA/data/`. The sheets `walkthrough_every_5_seconds_*.jpg` show the whole film.

## Faults found and fixed in version 2

| Shot | Fault | Fix |
|---|---|---|
| Skylight close-ups | Cracks in the glass thick and blurred | Thin, sharp lines and corrected focus |
| Ladder close-ups | Hands did not reach the ladder | New climbing pose |
| Steel door close-ups | Doubled bolts when the door shifts | Bolts move with the door |
| Hangar | "Aviation fuel" label pointed out of frame | Reframed |
| Blood drop | Drop vanished on landing, and the rung was clean after a shot that showed blood | New drops that match the wide shot |
| Blood drop, sound | Fully silent for about 3 s | Faint room tone |

## Faults found and fixed in version 1

| Shot | Fault | Fix |
|---|---|---|
| 13 shots | Captions left the frame, including "Not warned" on the map | Captions are kept inside a safe margin |
| 189 (e404) | Camera began inside a house | New camera position |
| 223 (f206@2) | Trees hid most of the picture, crane drawn as plain lines | New position, focus on the figure, modelled tower crane |
| 226 (f209) | Helicopter cut off and the witness not visible | Reframed from behind the witness |
| 262 (g305) | Empty dark picture after the money vanishes | Money stays longer, then the fade |
| Map shots | Too dark after the final lighting | Exposure corrected |

## Facts

- 70 claims are listed with sources in `RESEARCH/claim_verification.csv`, 10 disagreements between sources in `source_conflicts.csv`.
- Allegations, court findings and open questions are worded differently on purpose. Alexander Eriksson's claim of innocence is stated in the film.
- Acquitted people, two people with minor convictions and the Belgrade contact are not named.
- Reconstructions and the cutaway are labelled on screen. Documents shown are marked illustrative.

## Known limits

1. **Sources.** The court judgments and the full police board review were not obtained. The film relies on Swedish news reports of them and on one long magazine investigation. Sveriges Radio and Norrtelje Tidning pages could not be read.
2. **Narrator.** A synthetic voice made locally, not ElevenLabs "Brian", because that access was declined. Disclosed in the description.
3. **Figures** are faceless by design. Gestures are simple, and hands do not articulate finger by finger.
4. **Edges.** Thin bright lines, such as ceiling tubes and bars, can show slight stair-stepping at full size.
5. **Editing project.** The Shotcut/Kdenlive and EDL files were generated by script and have not been opened in those programs.

## Needs a human

- Listen to the whole film once: voice, pronunciation of Swedish names, music level.
- A legal read before publishing is sensible, because the film names convicted people.
- On YouTube, answer the altered or synthetic content question according to its current rules.

## The smaller viewing copy

`AFTERTRACE_The_Helicopter_Heist_1080p24_viewing.mp4`: 387 MiB, 60,749 frames, decodes fully without errors, −15.2 LUFS, −1.4 dBFS true peak. Similarity to the master in five test passages: SSIM 0.986 to 0.992.
