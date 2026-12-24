"""Flowing colour wallpapers, drawn as layered soft sheets of light (numpy only). 2560x1600, seamless colour, no banding (dithered)."""
import numpy as np
from PIL import Image
W, H = 2560, 1800
hexc = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
x, y = np.meshgrid(np.linspace(0, 1, W), np.linspace(0, 1, H))

def sheets(bg, layers, seed):
    top, bot = hexc(bg[0]), hexc(bg[1])
    img = top + (bot - top) * (y ** 0.9)[..., None]
    for (c0, c1, base, amp, fr, ph, tilt, soft, glow) in layers:
        edge = 0.40 + base * 0.62 + 0.62 * tilt * (x - 0.5) + 0.62 * amp * np.sin(fr * np.pi * x + ph) + 0.62 * amp * 0.45 * np.sin(fr * 2.1 * np.pi * x + ph * 1.7)
        d = y - edge                                   # below the edge = inside the sheet
        a = 1 / (1 + np.exp(-d / 0.0022))
        depth = np.clip(d / soft, 0, 1)
        col = hexc(c0) + (hexc(c1) - hexc(c0)) * (depth ** 0.75)[..., None]
        rim = np.exp(-np.clip(d, 0, None) / 0.012) * glow   # a lit fold along the top edge
        shade = np.exp(-np.clip(-d, 0, None) / 0.07) * 0.09 * (d < 0)  # the shadow it throws on the sheet behind
        img = img * (1 - shade[..., None])
        side = 0.86 + 0.28 * np.sin(np.pi * (x * 1.15 + ph * 0.21))    # light rolls along the fold
        img = img * (1 - a[..., None]) + np.clip(col * side[..., None] + rim[..., None] * np.array([1, .9, .82]), 0, 1) * a[..., None]
    rng = np.random.default_rng(seed)
    img = img + (rng.random(img.shape) - 0.5) / 160
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8'))

warm = sheets(('#fff3e6', '#ffc391'), [
    ('#ffb071', '#ff7a45', .22, .085, 1.5, 0.4, -.10, .45, .30),
    ('#ff7e52', '#f2416b', .37, .095, 1.7, 1.9, .12, .42, .28),
    ('#f0508f', '#a93bb8', .52, .085, 1.9, 3.5, -.10, .40, .24),
    ('#9b4be0', '#4b37c9', .67, .075, 1.6, 5.0, .10, .36, .22),
    ('#4a3fd6', '#1c1a6e', .84, .060, 2.0, 6.3, -.06, .30, .20)], 1)
warm.save('out/wall-warm.png')
night = sheets(('#070a1c', '#141a4a'), [
    ('#2b3fae', '#1b2573', .24, .085, 1.5, 2.4, .10, .45, .16),
    ('#4b5be8', '#2f2fa6', .39, .090, 1.7, 0.6, -.12, .42, .18),
    ('#8f5cf0', '#5a2fb0', .54, .085, 1.8, 4.4, .10, .40, .20),
    ('#f0608c', '#a8328c', .70, .070, 1.9, 2.2, -.08, .34, .22),
    ('#ff9a5c', '#ef4f3f', .86, .055, 1.7, 5.4, .06, .26, .28)], 2)
night.save('out/wall-night.png')
