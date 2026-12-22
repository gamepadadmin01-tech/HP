"""Green-screen monitor -> see-through frames + the screen's four corners per frame (so any picture can be put inside).
python -I green_key.py <folder of jpg frames> <out folder>   writes NNNN.webp (alpha) and quad.json (tl,tr,br,bl, 0..1)"""
import sys, os, glob, json, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
def one(f):
    im = cv2.imread(f).astype(np.float32); b, g, r = cv2.split(im); h, w = g.shape
    d = g - np.maximum(r, b)                      # how much greener than anything else
    a = 1 - np.clip((d - 28) / 60, 0, 1)
    m = ((d > 60) * 255).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m); k = 1 + int(st[1:, 4].argmax()); m = (lab == k).astype(np.uint8)
    keep = cv2.dilate(m, np.ones((9, 9), np.uint8)); a = np.where(keep > 0, a, 1)      # only the screen turns see-through
    hull = cv2.convexHull(max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea))
    q = None
    for e in np.arange(.005, .12, .004):
        p = cv2.approxPolyDP(hull, e * cv2.arcLength(hull, True), True)
        if len(p) == 4: q = p[:, 0].astype(float); break
    if q is not None:
        s, t = q.sum(1), q[:, 0] - q[:, 1]; q = np.array([q[s.argmin()], q[t.argmax()], q[s.argmax()], q[t.argmin()]]) / [w, h]
    g2 = np.minimum(g, np.maximum(r, b) * 1.08 + 6)                                      # green spill off the desk and face
    near = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 60); near = np.clip(near * 3, 0, 1)
    g = g * (1 - near) + g2 * near
    cv2.imwrite(os.path.join(out, os.path.basename(f)[:-4] + ".webp"), cv2.merge([b, g, r, a * 255]).clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92])
    return None if q is None else q.tolist()
fs = sorted(glob.glob(os.path.join(src, "*.jpg")))
with ThreadPoolExecutor(6) as ex: qs = list(ex.map(one, fs))
good = [i for i, q in enumerate(qs) if q]; print(len(fs), "frames,", len(good), "with four corners")
arr = np.array([qs[i] for i in good]).reshape(len(good), 8)
full = np.stack([np.interp(range(len(fs)), good, arr[:, c]) for c in range(8)], 1)
k = np.array([1, 2, 3, 2, 1]) / 9; full = np.stack([np.convolve(np.pad(full[:, c], 2, "edge"), k, "valid") for c in range(8)], 1)   # steady corners
print("max jump between frames (px of 1920):", round(float(np.abs(np.diff(full, axis=0)).max() * 1920), 1)); print(np.round(full[[0, -1]], 3))
json.dump(np.round(full, 5).tolist(), open(os.path.join(out, "quad.json"), "w"))
