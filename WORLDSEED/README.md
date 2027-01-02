# WORLDSEED: first documentary

**We Let a Desert Planet Evolve for 5 Billion Years**: 1080p, 24 fps, about 8 min 47 s.

## Where things are

| Folder | Contents |
|---|---|
| `EXPORT/` | YouTube upload sheet. The finished MP4 lands here but is too large for GitHub, so it is not in the repository |
| `THUMBNAILS/` | Three concepts; C (illustrated) is the chosen one |
| `SCRIPT/` | Narration script, storyboard and shot list, captions |
| `WORLD/` | Planet design, five-billion-year timeline, food web |
| `RESEARCH/` | Scientific assumptions and deliberate liberties |
| `CREATURES/` | Species catalogue and portraits |
| `BLENDER/` | Rigged creature and plant models (`.blend`) |
| `BRAND/` | Colours, fonts, rules |
| `PIPELINE/` | Everything that makes the film: renderer, shots, score, sound, mix, edit |
| `QA/`, `PRODUCTION_REPORT.md` | Quality report, production status |
| `ENVIRONMENTS/`, `GRAPHICS/`, `EDIT/` | Location stills, on-screen graphics, cut list and edit file |
| `AUDIO/`, `RENDERS/` | Generated files, rebuilt by the pipeline |

## How it was made

The film uses a custom renderer written for this project (Python, OpenGL 4.3+). Blender's Cycles and Eevee were tested first and took 16 to 40 seconds per frame without a graphics card. The custom renderer takes about one to three. Every creature is a skinned mesh with a procedural walk whose feet lock to the ground.

## Rebuild it

Needs Python 3.13, FFmpeg and a graphics driver with OpenGL 4.3 or newer.

```
cd PIPELINE
python -m venv venv
pip install -r requirements.txt

cd film
python voice.py            # narration (needs the Kokoro voice model, see the top of voice.py)
python render.py           # all shots; stop and restart any time, finished shots are skipped
python render.py --scale .5 s33   # quick half-size test of one shot
python assemble.py         # transitions and picture edit
cd ../audio
python music.py && python sfx.py && python mix.py
cd ../film
python export.py           # final MP4, about 377 MB; "python export.py 9000" for a larger, higher-quality file
```

**On Windows 11:** in `engine/renderer.py` remove `backend='egl'` from `create_standalone_context`, because EGL is only for Linux. This has not been tested on Windows.

## Change something

- Narration: `film/script.py`, then `python voice.py 12` for line 12.
- A shot: `film/shots_a.py`, `shots_b.py` or `shots_c.py`. Preview with `python preview.py s12`, delete `RENDERS/scenes/s12.mp4`, render again.
- Timing and transitions: `film/edit.py`.
- Score: `audio/music.py`. Only changed sections are rebuilt.
