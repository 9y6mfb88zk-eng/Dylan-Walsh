# Production report

| Stage | Status |
|---|---|
| Planet design, timeline, food web | Done |
| Species catalogue and portraits | Done |
| Script, storyboard, captions | Done |
| Creature and plant models, `.blend` file | Done |
| 50 shots rendered at 1920 x 1080 | Done |
| Narration, score, sound design, mix | Done |
| Edit and transitions | Done |
| Three thumbnails, one chosen | Done |
| YouTube text and chapters | Done |
| Export and quality check | Done, see `QA/QA_REPORT.md` |
| Listening check by a person | **Still to do** |

## Where the production differs from the brief

- **Reference material:** the brief mentions supplied references, but no files were attached. The look was designed from the written description only.
- **Renderer:** Blender took 16 to 40 seconds per frame without a graphics card, so the film was rendered with a custom renderer. The models were also exported to Blender.
- **Editing:** DaVinci Resolve was not available. The edit was made in Python and FFmpeg. `EDIT/` holds a cut list and an edit file.
- **Research:** the science notes come from general knowledge. No sources were looked up.
- **Where it was made:** in a cloud computer, not on your laptop.

## Files that are not on GitHub

The video, the rendered shots and the sound files are too large and are left out. They can be rebuilt from `PIPELINE/`; see `README.md`.
