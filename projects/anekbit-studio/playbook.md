# Anekbit Studio editing playbook

Rules every video follows. Add one line each time the owner gives a note.

## Owner's notes

- **2026-12-22: "I don't want a video just sliding right and left like AI generated."** Screens and text never simply
  slide in from the side and slide out again.

## What we do instead of sliding

| Moment | Move | Recipe card (video-shotcraft) |
|---|---|---|
| Point at one feature | Snap zoom into it, then hold | `camera/crash-zoom-punch` |
| Enter a new scene | Camera flies in and lands, in real 3D | `camera/space-camera-moves` |
| The hero moment | Time freezes, camera circles the phone (once per video) | `camera/tension-camera-moves` |
| Change scene | Cut hidden behind a passing object, a flash or a light leak | `transition/transition-hidden-cut` |
| Build energy | Hard cuts that get closer together, then a long hold | `rhythm/beat-cut-moves` |
| Stress a point | Fast, sudden stop, fast again (speed ramp) | `rhythm/speed-ramp-freeze` |

## Rules

1. **Music first.** Find the beat and the drop, then place the cuts on them.
2. **Nothing moves at a constant speed.** Accelerate in, settle out.
3. **After every fast part, hold still** long enough to read. Logo holds at least 1 s.
4. **At most 3 full-screen hits** (shake, flash) in one video, on the strongest beats.
5. **One star move per video.** A signature move is not repeated.
6. **Real footage and real app screens** carry the story. Graphics support them.
7. **Every move has a sound** that matches it. Sound is placed after the picture is locked.
8. **No fake handheld shake.**
9. **Check on a phone-sized frame** before delivery: can every word be read?
10. **Look at rendered frames before showing the owner.**

## Learned from the owner's reviews and the research (2026-12-22)

- Phones are always the 3D model rendered in Blender, never drawn with CSS. Large soft lights, 50-90 mm lens, gentle blur, screen glowing under glass.
- Show the product working in the first 3 seconds; the logo comes after.
- Words are short whole phrases, one typeface, one accent colour. No word-by-word pop-ins. Never over a face.
- One grain and one colour treatment over footage and renders together.
- People: licensed adult stock actors with natural expressions; never presented as real users.
- Changing a commercial song does not make it allowed. Use licensed music and keep the licence.

## Tools (on `E:\Anekbit-Studio`)

- `skills-src/video-shotcraft`: shot recipes and renderer (Remotion). Free for an individual or a company of up to 3 people.
- `skills-src/color-grade-ai`: measures a clip and makes a matching colour file (LUT).
- `skills-src/open-fusion-mcp`, `skills-src/davinci-resolve-*`: DaVinci guides, for reference only.
- `assets/sfx`: CC0 sound effects, sources in `FREESOUND-CREDITS.md`.
- `blender/`, `tools/ai-video`, `tools/venv`: 3D, slow motion and upscaling, beat detection.

DaVinci Resolve: use only an official copy from Blackmagic. The one at `D:\AKHIL\DAVINCI` is cracked and is not used.
