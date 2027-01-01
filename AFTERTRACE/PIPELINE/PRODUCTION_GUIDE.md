# Production guide

## How the film is made
1. **Research** (`RESEARCH/`) feeds the script. Every factual sentence has a row in `claim_verification.csv`.
2. **Script** (`SCRIPT/script.txt`): one line per beat, `[c209] …`. The beat id is the key for narration, music and shots.
3. **Narration**: `narr.py` speaks each beat with Kokoro, an open-weight voice model that runs locally. `asr.py` transcribes the result and compares it with the script. `holds.py` then adds the suspense pauses inside lines; the untouched takes stay in `narr_v1`. Longer wordless gaps after a line are set in `HOLD` in `film.py`.
4. **Miniatures** (`sets_a.py`, `sets_b.py`): each set is built in Python, exported to Blender, and lit there with Cycles. The light is baked into the model (`bake.py`). The `.blend` files are in `BLENDER/`.
5. **Characters** (`human.py`, `anim.py`): sculpted as distance fields, skinned to a 17-bone rig, animated by pose functions (walk, sit, talk, climb, crouch).
6. **Shots** (`shots.py`, and `tension.py` for the wordless suspense shots): 353 shots. Each one names a set, a camera path, the action, overlays and sound cues.
7. **Renderer** (`gl.py`, `film.py`): draws the baked sets with moving lights, reflections, depth of field, fog and grading. `ov.py` draws titles, maps, timelines and documents.
8. **Sound** (`audio.py`): original score and sound design, synthesised, ducked under the voice and mastered to about −15 LUFS.
9. **Assembly** (`assemble.py`): joins the shots, adds sound, writes the MP4. `qa.py` checks it. Other checks: `labels.py` (captions leaving the frame or colliding), `blocked.py` (camera behind scenery), `asr_final.py` (narration heard in the finished file). `frames.py` and `collect.py` refresh the delivery folders, `viewing_copy.sh` makes the smaller file.

## Changing things
| You want to | Edit | Then run |
|---|---|---|
| Reword a line | `SCRIPT/script.txt` | `narr.py`, `audio.py voice`, `music`, `sfx`, `mix`, `film.py render`, `assemble.py` |
| Move a camera or change an overlay | the shot in `shots.py` or `tension.py` | `film.py still test c209%.5` to look, then `film.py render` |
| Change a set | its function in `sets_*.py` | `bake.py <set>`, then render |
| Change a figure's clothes | `CAST` in `human.py` | `human.py`, then render |
| Swap the narration voice | replace the per-beat WAV files | `audio.py voice` and onwards |
| Change a pause | `PAUSE` in `holds.py` or `HOLD` in `film.py` | `holds.py`, then as for a reworded line |
| Trim or reorder in an editor | `EDIT/*.mlt` or `*.edl` | export from the editor |

Only shots whose definition changed are rendered again, because clips are named by a hash of the shot. After adding or removing shots, run `reindex.py` first: it renumbers the clips that are still valid. If you change a set, a figure, `gl.py` or `ov.py`, delete the affected clips first.

## On your laptop (Core 5 120U, 12 GB RAM, integrated graphics, Windows 11)
- **Watching, uploading, editing:** no problem. For editing, open `EDIT/AFTERTRACE_helicopter_heist.mlt` in Shotcut or Kdenlive (both free). Turn on proxy editing at 540p.
- **Opening the `.blend` files:** use Blender 5.3 or newer (the files were saved with 5.3), one set at a time. Work in Solid or Material Preview. The city sets are the heaviest.
- **Re-rendering a few shots:** works through WSL2 with Ubuntu. Run one process at a time.
- **Re-rendering the whole film:** possible but slow. It took hours on four cloud cores. Leave it plugged in overnight, or use a cloud machine.
- **Baking light:** one or two sets are fine. Close the browser first: a bake needs about 2 GB of memory.

## Setup from a clean machine
```
python3.13 -m venv venv && venv/bin/pip install -r requirements.txt     # rendering, audio, documents
python3.12 -m venv ttsenv && ttsenv/bin/pip install onnxruntime numpy soundfile    # narration (Kokoro v1.0 ONNX model files go in /root/at/tts)
sudo apt install ffmpeg libegl1 libgl1-mesa-dri
```
Paths in the scripts start with `/root/at` (working files) and `/root/at/pl` (this folder). Create that folder or link it before running.

Order: `tex.py`, `map_tiles.py`, `human.py`, `bake.py <depot sets>`, `pics.py ev map cctv surv`, `bake.py <all other sets>`, `narr.py`, `audio.py …`, `film.py render`, `assemble.py`, `qa.py`.

## Replacing the voice with ElevenLabs
The brief preferred ElevenLabs "Brian". No ElevenLabs key was connected, so the film uses a local voice. To switch: generate one WAV per beat from `script.txt` with the same file names, re-run the audio steps, then `film.py plan` to see the new running time. Shot lengths follow the narration automatically.
