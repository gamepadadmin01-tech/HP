# One More Reel · second cut

[Watch the revised video](Loopi-One-More-v2.mp4) · [Cover](Loopi-One-More-v2-Cover.png)

The phone sits to the left of Loopi during the scrolling sequence. The bunny hugs a star pillow, rubs one eye and covers a yawn. For the punchline the phone leaves the scene. The animation illustrates a sample 12-Reel limit followed by an hour’s break.

The 16-second cut uses the existing original instrumental and cartoon effects, with the late vocal effect and both breath sounds removed.

## Render

Install dependencies with `npm ci` in the parent directory. Keep that directory’s feed.cjs and two Sound WAVs in place. With FFmpeg and Node on the path, run these inside this folder using Python with NumPy, Pillow, SciPy and soundfile.

1. `python render.py` renders 960 frames and the cover.
2. `python mix.py` makes the sound edit and exports the MP4.
3. `python check.py` decodes the export and builds the review sheet.

