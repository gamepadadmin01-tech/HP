# Loopi · Night Shift

**Loopi-Night-Shift.mp4** is the finished vertical promo with stereo audio. It runs for 18 seconds at 1080 × 1920, 60 fps. **Loopi-Night-Shift-Cover.png** is the matching end card for the post. The feed illustrations and example activity are staged. A 10-Reel limit gets two bonus Reels in this example, then Instagram takes a break until 7 AM.

## Edit the film

Open **Loopi-Studio.blend** in Blender 5.2 to explore the animated bunny, star, phone, lights and camera. The phone has a packed still of the dashboard. The scrolling screen, graphics, sky, final lighting and soundtrack are separate layers in the finishing pass.

- For changes shared between the Blender scene and the final video, edit motion.py for timing and poses, studio.py for the character, or phone.py for the phone. Running studio.py rebuilds the Blender file from scratch and exports stage.npz. Save a copy of any manual edits first. Changes made directly in Blender do not flow into the finishing pass.
- home.cjs captures sample screens from the Loopi app assets. display.cjs and plates.cjs draw the short videos and counter. labels.cjs sets the headline, brand and lock message. finish.py animates the typography and notices.
- render.py combines the geometry and overlays using light.frag and sky.frag. soundtrack.py places the matching sounds over the original score. The scene cuts to a sleepy close-up just after 11 seconds.

## Rebuild in this workspace

The rendered screen plates, geometry, title assets and audio mix are already here. Run these PowerShell commands from this folder for a new video after changing the animation. The render overwrites master.mp4 and the last command replaces the promo.

```powershell
python render.py film
ffmpeg -y -v error -i master.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -metadata "title=Loopi | Night Shift" -movflags +faststart Loopi-Night-Shift.mp4
```

Run only the relevant steps below **before** rendering if you have changed source assets. Use the last command to preview a single frame in seconds.

```powershell
node home.cjs
node plates.cjs
node labels.cjs
& 'D:/AKHIL/tools/blender-5.2.2-windows-x64/blender.exe' -b --factory-startup --python-exit-code 1 -P studio.py
python soundtrack.py
python render.py hero 16.63
```

The scripts use this project's local Node packages, Chrome, Blender, FFmpeg, Python with NumPy, OpenCV, ModernGL, SciPy and SoundFile. Keep this folder under loopi/promo so the scripts can find the app, fonts and feed assets.
