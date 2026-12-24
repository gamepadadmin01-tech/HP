"""Cuts and shrinks every picture for the website into website/frontend/public/media/ (AVIF + WebP, and the game loop as webm + mp4)."""
import os, subprocess
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); G = os.path.join(HERE, '..', 'store-graphics', 'play-2026-11', 'raw-poco')
C = 'D:/AKHIL/HP/projects/camos/marketing/store-graphics-2026-12/raw'; OUT = os.path.join(HERE, '..', '..', 'website', 'frontend', 'public', 'media')
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(f'{OUT}/{f}')   # everything in media/ is made by this script
jobs = []
def pic(src, name, widths, q=62, crop=None):
    im = Image.open(src).convert('RGB')
    if crop: im = im.crop(crop)
    for w in widths:
        i = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        jobs.append((i, f'{OUT}/{name}-{w}.avif', dict(quality=q, speed=5))); jobs.append((i, f'{OUT}/{name}-{w}.webp', dict(quality=q + 18, method=5)))
for n in ('controller', 'racing', 'editor'): pic(f'{G}/{n}.png', n, (800, 1600))
for n in ('home', 'connect'): pic(f'{G}/{n}.png', n, (400, 800))
for n in ('camera', 'effects', 'quality', 'security'): pic(f'{C}/{n}.png', 'cam-' + n, (400, 800))
pic(f'{HERE}/out/call.png', 'call', (800, 1600)); pic(f'{HERE}/out/drive-0.png', 'drive', (800, 1600))
pic(f'{HERE}/out/wall-warm.png', 'wall-warm', (1100, 2560), 74); pic(f'{HERE}/out/wall-night.png', 'wall-night', (1100, 2560), 74)
def ff(*a): subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f'{HERE}/out/drive.mp4', *a], check=True)
with ThreadPoolExecutor(6) as ex:
    v = [ex.submit(ff, '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', f'{OUT}/drive.mp4'),
         ex.submit(ff, '-vf', 'scale=1280:-2', '-c:v', 'libvpx-vp9', '-crf', '37', '-b:v', '0', '-row-mt', '1', '-cpu-used', '3', '-an', f'{OUT}/drive.webm')]
    list(ex.map(lambda j: j[0].save(j[1], **j[2]), jobs)); [f.result() for f in v]
print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB total'); [print(f, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB') for f in sorted(os.listdir(OUT)) if '.webp' not in f]
