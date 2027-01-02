# Quality report

Film: `EXPORT/WORLDSEED_We_Let_a_Desert_Planet_Evolve_for_5_Billion_Years_1080p.mp4`, final export of 2 January 2027. Raw figures: `QA/measurements.json`.

**Result: passed on everything that could be measured or seen. The sound has not been judged by ear, so listen to it once before publishing.**

## Technical

| Check | Result |
|---|---|
| Picture | H.264, 1920 x 1080, 24 fps, 4:2:0 |
| Size and bitrate | 377 MB, 5.7 Mbit/s, two-pass |
| Compression loss | SSIM 0.986 on average against the near-lossless master, 0.971 in the worst sampled frame (one frame per second compared) |
| Sound | AAC, 48 kHz, stereo |
| Length | 8:46.79; picture and sound match to within 1 ms |
| Frames | 12,643 of 12,643 |
| Decode errors | None |
| Frozen picture | None |
| Loudness | -14.0 LUFS |
| True peak | -1.1 dBTP, no clipping |
| Narration timing | All 55 lines found in the exported file, at the planned time |
| Narration against music | Voice about 12 dB above the music while speaking |

## Flagged by the scan, and intended

| Time | What it is |
|---|---|
| 0:00, 8:46 | Opening and closing fades |
| 1:57, 3:18, 6:40, 7:37 | Dips to black of 0.25 to 0.4 s |
| 2:49 | The camera breaks the water surface |
| 5:24 | The sandrose snaps shut |
| 5:28, 7:01 | Brightness change during dips to black |

## Checked by eye

- Every shot: 16 evenly spaced frames, plus a frame-to-frame scan of every frame.
- The first complete export: one frame every 1.5 seconds from start to end. After that only scene 38 and the species labels changed. Scene 38 was inspected again, as were the labels of three species and every transition. The delivered file is a smaller encode of that same picture; the automated scan was repeated on it, and sample frames were inspected at full size.
- This was done from still frames and measurements, not by watching in real time.

## Found and fixed

| Scene | Problem | Fix |
|---|---|---|
| 4, 5, 49 | Title jumped; facts froze; tagline touched the planet | Overlay timing and layout |
| 10 | Torn geometry as the camera passed the cave ceiling | Restaged inside the cavern |
| 12 | Sunset switched to moonlight in one frame | Light fades out before it changes direction |
| 14, 15 | Single-frame black rectangles | Rounding error in the glow shader |
| 15 | Cells jumped as they divided; the mutation was not visible | New division; one amber cell passes its colour on |
| 17 | Flat scenery seen through the water surface | Surface now mirrors the pool from below |
| 26 | Day and night flickered | Longer dusk and dawn |
| 37 | Skerrow feet slid up to 30 cm at full sprint | Now 9 cm at most, under dust and motion blur |
| 38 | Head out of frame, jaw poking in | Restaged with the head visible |
| 8 labels | Third line hard to read | Cream text with a soft shadow |

## Foot contact

Measured drift of planted feet in the shots that were tested: 0.0 cm for the vaultbacks and the tessel (scenes 24, 28, 33, 35), and up to about 10 cm for sprinting skerrows (scenes 37, 38).

## Known limits

- The narrator is a synthetic voice. Speech recognition understood 94 to 96 % of the words, which shows clarity, not warmth.
- The music and effects are synthesised. They were checked by measurement only.
- Skerrow feet still drift slightly at full sprint.
- The small text in the family tree and food web is readable at 1080p but small on a phone.
- The DaVinci Resolve edit file and the Windows instructions are untested.
