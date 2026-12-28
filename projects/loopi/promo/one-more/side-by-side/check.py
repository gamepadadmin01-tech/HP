"""Check the 16-second Loopi export and make a 4 by 4 preview next to this file."""
from fractions import Fraction
from pathlib import Path
import json
import subprocess
import sys

import numpy as np
from PIL import Image


HERE = Path(__file__).resolve().parent
TIMES = [0.43, 1.9, 2.36, 3.8, 4.29, 5.87, 6.22, 7.7,
         8.68, 9.59, 10.77, 11.73, 12.18, 13.29, 15, 15.71]
W, H, FPS = 216, 384, 60


def check(video):
    streams = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-of', 'json', '-show_streams', str(video)
    ]))['streams']
    v = next((s for s in streams if s['codec_type'] == 'video'), None)
    a = next((s for s in streams if s['codec_type'] == 'audio'), None)
    if not v or not a:
        raise SystemExit('Expected a video stream and an audio stream')
    problems = []
    print(f"{v['codec_name']} {v['width']}x{v['height']} at {v['avg_frame_rate']} fps, "
          f"{v['duration']}s, {a['codec_name']} {a['duration']}s")
    if (v['width'], v['height'], v['codec_name'], a['codec_name']) != (1080, 1920, 'h264', 'aac'):
        problems.append('Expected 1080x1920 H.264 with AAC')
    if any(Fraction(v[key]) != FPS for key in ('avg_frame_rate', 'r_frame_rate')):
        problems.append('Expected constant 60 fps')
    for stream in (v, a):
        if abs(float(stream['duration']) - 16) > 0.001 or abs(float(stream['start_time'])) > 0.001:
            problems.append(f"Check {stream['codec_type']} duration and start time")

    # Decode once and retain only preview frames. Passthrough preserves dropped frames.
    cmd = ['ffmpeg', '-v', 'error', '-xerror', '-nostdin', '-i', str(video),
           '-map', '0:v:0', '-vf', f'scale={W}:{H}:flags=bilinear',
           '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1']
    slots = {round(sec * FPS): i for i, sec in enumerate(TIMES)}
    sheet = Image.new('RGB', (4*W, 4*H))
    count = still = longest = black = 0
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
        while raw := proc.stdout.read(W * H * 3):
            frame = np.frombuffer(raw, np.uint8).reshape(H, W, 3)
            if count in slots:
                slot = slots[count]
                sheet.paste(Image.fromarray(frame), (slot % 4 * W, slot // 4 * H))
            # Subsample to catch long holds or dark frames without full-size buffers.
            sample = frame[::3, ::3].astype(np.int16)
            if count == 0:
                first = frame
            else:
                still = still + 1 if np.abs(sample - prev).mean() < 0.08 else 0
                longest = max(still, longest)
            black += int((sample < 20).mean() > 0.98)
            prev = sample
            count += 1
        if proc.wait() or not count:
            raise SystemExit('Video decode failed')
    if count != 16 * FPS:
        problems.append(f'Expected 960 frames, decoded {count}')
    if black or longest >= 24:
        problems.append('Review dark frames or a hold of 0.4 seconds or longer')
    # Allow normal compression differences across the loop seam.
    diff = np.abs(frame.astype(np.int16) - first)
    print(f'{count} frames, {black} black, longest near-still run {longest/FPS:.3f}s')
    print(f'Loop difference {diff.mean():.2f}/255, {(diff > 20).mean():.2%} of channels over 20')
    if diff.mean() > 2 or (diff > 20).mean() > 0.01:
        problems.append('Opening and closing frames differ visibly')
    sheet.save(HERE / 'proof.jpg', quality=94, subsampling=0)
    if problems:
        raise SystemExit('\n'.join(problems))
    print('Passed. Preview saved as proof.jpg')


if __name__ == '__main__':
    check(Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'Loopi-One-More-v2.mp4')
