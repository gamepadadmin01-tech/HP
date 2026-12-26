"""Puts the REAL app screens into the green screens of a generated picture (store images for 2.2.0, 2026-12-26).

    python put_screens_in.py scene.png out.png portrait|landscape controller.png [second.png ...]

The picture tool only draws the scene; every device screen in it is a flat green area. This script cuts the picture to
9:16 or 16:9, makes it 2160x3840 / 3840x2160 (the largest size Google Play takes for phones), finds each green area, works
out its four true corners (straight lines through the middle of each side, so rounded corners do not matter) and lays the
app screen in with the right perspective. Whatever is not green (camera hole, bezel, a reflection) stays in front.
Screens are given row by row, each row from left to right (four phones in two rows: upper left, upper right, lower left, lower right).
It prints the shape of each area (long side / short side): shoot the app in that shape with RATIO=... node shoot.mjs, so
nothing gets stretched.
"""
import sys
import cv2
import numpy as np


def green(img):
    """0..1: how much of this pixel is the green sheet (soft at the edges)."""
    b, g, r = [img[..., i].astype(np.float32) for i in range(3)]
    return np.clip((g - np.maximum(r, b) - 24) / 90, 0, 1)


def corners(mask):
    """The four corners of one green area: a line through the middle 60% of each side, then where the lines cross."""
    c = max(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)
    hull = cv2.convexHull(c); peri = cv2.arcLength(hull, True)
    for k in np.linspace(0.01, 0.12, 45):
        quad = cv2.approxPolyDP(hull, k * peri, True)
        if len(quad) == 4: break
    else: raise SystemExit('a green area has no four sides: is something in front of the screen?')
    q, pts, lines = quad[:, 0].astype(np.float32), c[:, 0].astype(np.float32), []
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]; d = (b - a) / np.linalg.norm(b - a); n = np.array([-d[1], d[0]])
        t, off = (pts - a) @ d / np.linalg.norm(b - a), np.abs((pts - a) @ n)
        near = pts[(t > .2) & (t < .8) & (off < .06 * peri / 4)]
        vx, vy, x, y = cv2.fitLine(near, cv2.DIST_HUBER, 0, .01, .01).ravel(); lines.append((np.array([x, y]), np.array([vx, vy])))
    out = []
    for i in range(4):
        (p, u), (s, v) = lines[i - 1], lines[i]
        t = np.linalg.solve(np.array([u, -v]).T, s - p)[0]; out.append(p + u * t)
    out = np.array(out, np.float32); s, d = out.sum(1), np.diff(out, axis=1).ravel()
    return np.array([out[s.argmin()], out[d.argmin()], out[s.argmax()], out[d.argmax()]], np.float32)   # top left, top right, bottom right, bottom left


def areas(img):
    m = (green(img) > .5).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, lab, st, mid = cv2.connectedComponentsWithStats(m)
    big = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > .004 * m.size]
    found = [(mid[i], (lab == i).astype(np.uint8)) for i in big]
    rows = []                                                    # areas whose middles are less than half a screen apart in height share a row
    for f in sorted(found, key=lambda f: f[0][1]):
        tall = np.ptp(np.nonzero(f[1].any(1))[0])
        if rows and f[0][1] - rows[-1][0][0][1] < tall / 2: rows[-1].append(f)
        else: rows.append([f])
    return [f for row in rows for f in sorted(row, key=lambda f: f[0][0])]


def shape(q):
    w = (np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[3])) / 2; h = (np.linalg.norm(q[3] - q[0]) + np.linalg.norm(q[2] - q[1])) / 2
    return w, h


def main(scene, out, kind, *screens):
    img = cv2.imread(scene, cv2.IMREAD_COLOR); h, w = img.shape[:2]
    W, H = (2160, 3840) if kind == 'portrait' else (3840, 2160)
    cw, ch = min(w, round(h * W / H)), min(h, round(w * H / W)); x, y = (w - cw) // 2, (h - ch) // 2
    img = cv2.resize(img[y:y + ch, x:x + cw], (W, H), interpolation=cv2.INTER_LANCZOS4)
    found = areas(img); print(f'{len(found)} green screen(s), {len(screens)} app screen(s)')
    if len(found) != len(screens): raise SystemExit('give one app screen for each green screen')
    a = green(img); res = img.astype(np.float32)
    res[..., 1] = np.where(a > 0, np.minimum(res[..., 1], np.maximum(res[..., 0], res[..., 2])), res[..., 1])      # no green rim
    quads = []
    for (_, m), file in zip(found, screens):
        q = corners(m); quads.append(q); qw, qh = shape(q)
        ui = cv2.imread(file, cv2.IMREAD_COLOR); uh, uw = ui.shape[:2]
        print(f'  shape {max(qw, qh) / min(qw, qh):.3f}, app screen {max(uw, uh) / min(uw, uh):.3f}; corners', q.round().astype(int).tolist())
        k = max(1.0, max(uw / qw, uh / qh))                                                                       # shrink cleanly first: small letters stay sharp
        if k > 1: ui = cv2.resize(ui, (round(uw / k), round(uh / k)), interpolation=cv2.INTER_AREA); uh, uw = ui.shape[:2]
        M = cv2.getPerspectiveTransform(np.float32([[0, 0], [uw, 0], [uw, uh], [0, uh]]), q)
        warp = cv2.warpPerspective(ui, M, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        zone = cv2.dilate(m, np.ones((15, 15), np.uint8)).astype(np.float32) * a
        res = res * (1 - zone[..., None]) + warp * zone[..., None]
    cv2.imwrite(out, np.clip(res, 0, 255).astype(np.uint8)); print('saved', out, (W, H))
    return quads


if __name__ == '__main__': main(*sys.argv[1:])
