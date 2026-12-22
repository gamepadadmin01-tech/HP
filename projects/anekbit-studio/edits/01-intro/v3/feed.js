// What plays on the 3D monitor (16:9). Every change of person opens like a lens, on the beat. render(beat) is pure.
const Q = new URLSearchParams(location.search), V = Q.get('fmt') === 'v', W = +(Q.get('w') || 1280), H = W * 9 / 16, B = .4615768, M = 'file:///E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/media/';
const C = document.getElementById('c'), X = C.getContext('2d'); C.width = W; C.height = H; X.imageSmoothingQuality = 'high';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), io = (u) => u * u * u * (u * (6 * u - 15) + 10); let S;
window.steer = (b) => { const k = S.steer; let i = 0; while (i < k.length - 2 && b >= k[i + 1][0]) i++; return k[i][1] + (k[i + 1][1] - k[i][1]) * io(cl((b - k[i][0]) / (k[i + 1][0] - k[i][0]))); };
window.ready = (async () => { await document.fonts.load('600 80px "Inter Tight"'); S = await new Promise((r) => { const x = new XMLHttpRequest(); x.open('GET', 'story.json'); x.onload = () => r(JSON.parse(x.responseText)); x.send(); }); })();
const cache = new Map(), get = (u) => { if (!cache.has(u)) { const i = new Image(); i.src = u; cache.set(u, i.decode().then(() => i)); if (cache.size > 16) cache.delete(cache.keys().next().value); } return cache.get(u); };
async function pic(s, b) { const t = Math.max(0, b - s.at + 1) * B;
  if (s.dir === 'game') { const x = steer(b); drawGame(t, [{ x: .62 * x, y: .5, lean: 1.1 * x }], 0, t * 2.6); return { im: gameCanvas, x: .5, z: 1 }; }
  let k = Math.round(t * s.fps) % (2 * (s.n - 1)); if (k > s.n - 1) k = 2 * (s.n - 1) - k; return { im: await get(`${M}${s.dir}/${String(k + 1).padStart(4, '0')}.jpg`), x: V ? s.vx : s.fx, z: (s.z || 1) * (1 + .006 * Math.max(0, b - s.at)), f: s.filter }; }
/** Picture centred on its person (tall version: the sides may run out, they are off screen then). */
const put = ({ im, x, z, f }, k = 1, ox = .5, oy = .5) => { const s = W / im.width * z; X.save(); X.translate(ox * W, oy * H); X.scale(k, k); X.translate(-ox * W, -oy * H); X.filter = f || 'none'; const w = im.width * s, h = im.height * s; let dx = W / 2 - x * w; if (!V) dx = cl(dx, W - w, 0); X.drawImage(im, dx, (H - h) / 2, w, h); X.restore(); };
window.render = async (b) => { X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.fillStyle = '#000'; X.fillRect(0, 0, W, H); const L = S.feed; let i = -1; while (i < L.length - 1 && b >= L[i + 1].at - .85) i++; if (i < 0) return;
  const s = L[i], u = cl((b - s.at + .85) / 1.25), g = u ** 2.4 * (1 + .0 * u), [ox, oy] = s.open;
  if (u < 1 && i > 0) put(await pic(L[i - 1], b), 1 + .55 * io(u), ox, oy);
  const r = g * W * .74, now = await pic(s, b), z = 1 + .42 * (1 - io(u));
  if (u >= 1) put(now); else if (r > 1) { const cx = ox * W, cy = oy * H, rim = Math.max(3, W * .02 * (1 - u * .4));
    const sh = X.createRadialGradient(cx, cy, r, cx, cy, r + W * .09); sh.addColorStop(0, 'rgba(0,0,0,.75)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); X.fillStyle = sh; X.beginPath(); X.arc(cx, cy, r + W * .09, 0, 7); X.fill();
    for (let k = 0; k < 5; k++) { X.save(); X.beginPath(); X.arc(cx, cy, Math.max(0, r - rim * k / 4), 0, 7); X.clip(); put(now, z * (1 + .16 * (1 - k / 4)), ox, oy); X.restore(); }   // the glass edge bends the picture
    X.lineWidth = Math.max(1, W * .0016); const e = X.createLinearGradient(cx - r, cy - r, cx + r, cy + r); e.addColorStop(0, 'rgba(255,235,215,.75)'); e.addColorStop(.45, 'rgba(255,235,215,.05)'); e.addColorStop(1, 'rgba(255,140,70,.6)'); X.strokeStyle = e; X.beginPath(); X.arc(cx, cy, Math.max(0, r - 1), 0, 7); X.stroke(); }
  const o = cl((b - S.off[0]) / (S.off[1] - S.off[0])); if (o) { X.fillStyle = `rgba(4,3,3,${io(o)})`; X.fillRect(0, 0, W, H); }
  const q = io(cl((b - S.logo) / 1.6)); if (q > 0) { const l = await get('file:///D:/AKHIL/HP/projects/gamepados/marketing/anekbit-labs-logo/logo-square-1024.png'), a = H * .34, y = H * .2; X.globalAlpha = q; const g = X.createRadialGradient(W / 2, H * .42, 0, W / 2, H * .42, W * .5); g.addColorStop(0, '#2a120a'); g.addColorStop(1, '#0a0504'); X.fillStyle = g; X.fillRect(0, 0, W, H);
    X.save(); X.beginPath(); X.roundRect((W - a) / 2, y, a, a, a * .235); X.clip(); X.drawImage(l, (W - a) / 2, y, a, a); X.restore(); X.fillStyle = '#fff4ec'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.font = `600 ${H * .115}px "Inter Tight"`; X.letterSpacing = `${-H * .003}px`; X.fillText('Anekbit Labs', W / 2, H * .7); X.globalAlpha = 1; } };
