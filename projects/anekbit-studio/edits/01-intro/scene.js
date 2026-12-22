// Video 01. render(t) draws the frame at t seconds, a pure function of time. ?fmt=v (1080x1920) or w (1920x1080).
// Time is counted in music beats (cat-walk, 129.99 BPM): beat 8 of the video is the drop, beat 38 the break.
const BEAT = 0.4615768, BEATS = 72; window.DURATION = BEATS * BEAT;
const V = (new URLSearchParams(location.search).get('fmt') || 'v') === 'v', W = V ? 1080 : 1920, H = V ? 1920 : 1080;
const PLAY = new URLSearchParams(location.search).get('end') === 'play';
const M = 'file:///E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/media/', S = 'file:///E:/Anekbit-Studio/assets/screens/', PUB = '../../../gamepados/website/frontend/public/';
const $ = (i) => document.getElementById(i), stage = $('stage'), world = $('world'), film = $('film'), F = film.getContext('2d');
stage.style.width = W + 'px'; stage.style.height = H + 'px'; film.width = W; film.height = H;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, u) => a + (b - a) * u, seg = (b, a, z) => cl((b - a) / (z - a));
const out = (u) => 1 - (1 - u) ** 4, inn = (u) => u ** 4, io = (u) => u < .5 ? 8 * u ** 4 : 1 - (-2 * u + 2) ** 4 / 2;
const punch = (u) => u >= 1 ? 1 : 1 - Math.exp(-7 * u) * Math.cos(9 * u);                       // lands with a small overshoot
const hit = (b, at, len = 1.2) => b < at ? 0 : Math.exp(-(b - at) * 5 / len);                   // 1 at the hit, dies away
const el = (cls, html = '', parent = world) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; };
function put(e, w, h, p) { const o = p.o ?? 1; e.style.display = o <= .001 ? 'none' : ''; if (o <= .001) return; e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.left = -w / 2 + 'px'; e.style.top = -h / 2 + 'px'; e.style.opacity = o;
  e.style.transform = `translate3d(${p.x || 0}px,${p.y || 0}px,${p.z || 0}px) rotateX(${p.rx || 0}deg) rotateY(${p.ry || 0}deg) rotateZ(${p.rz || 0}deg) scale(${p.s ?? 1})`; }
function phone() { const e = el('o3'); for (let i = -4; i <= 4; i++) el('slab', '', e).style.transform = `translateZ(${i * 4}px)`; const f = el('face front', '<div class="scr"></div>', e); f.style.transform = 'translateZ(18px)'; e.scr = f.firstChild; e.gl = el('gl', '', f);
  const b = el('face back', '<div class="bump"><div class="lens" style="left:14px;top:14px"></div><div class="lens" style="left:14px;top:106px"></div><div class="lens" style="left:102px;top:60px"></div></div>', e); b.style.transform = 'translateZ(-18px) rotateY(180deg)'; return e; }
const PW = 420, PH = 933;
const IMG = {}; const img = (n, url) => (IMG[n] = Object.assign(new Image(), { src: url }));
['gamepados-home', 'gamepados-settings', 'gamepados-controller', 'gamepados-racing', 'gamepados-home-hi-IN', 'gamepados-home-ja-JP', 'gamepados-home-es-419', 'gamepados-home-de-DE', 'gamepados-home-ko-KR', 'camos-home', 'camos-camera', 'camos-effects-off', 'camos-effects-on', 'camos-security'].forEach((n) => img(n, S + n + '.png'));
function show(ph, n) { if (ph.now === n) return; ph.now = n; ph.scr.replaceChildren(); if (n === 'call') { const c = document.createElement('canvas'); c.width = 540; c.height = 1200; ph.scr.append(c); ph.cv = c; return; } const i = IMG[n].cloneNode(); ph.scr.append(i);
  if (/controller|racing/.test(n)) i.style.cssText = `width:${PH - 22}px;height:${PW - 22}px;left:50%;top:50%;right:auto;bottom:auto;transform:translate(-50%,-50%) rotate(90deg)`; }
const A = phone(), B = phone();
const mon = el('o3 mon', '<canvas width="1600" height="900"></canvas><div class="stand"></div><div class="foot"></div>'), mc = mon.querySelector('canvas').getContext('2d');
const tile = el('o3 tile', 'A'), icC = el('o3 icon', `<img src="${PUB}camos-icon.png">`), icG = el('o3 icon', `<img src="${PUB}app-icon.png">`);
const row = el('o3 row'); row.innerHTML = '<canvas width="1500" height="220"></canvas>'; const rc = row.firstChild.getContext('2d'); row.firstChild.style.cssText = 'width:100%;height:100%;display:block';
const live = el('live', '<i></i>LIVE', $('text'));

// ---- captions: [from beat, to beat, html, size, y (0..1), class]. Each word lands on its own half-beat.
const CY = V ? .17 : .13, C = [
  [0, 3.95, 'You already own|a <em>webcam.</em>', V ? 112 : 128, V ? .15 : .36, V ? '' : 'left'], [4, 7.6, 'And a|<em>controller.</em>', 118, V ? .15 : .1],
  [9, 14, 'Anekbit Labs', 132, .6], [10.5, 14, 'Your phone, turned into PC gear.', 48, V ? .68 : .745, 'small'],
  [14, 15.9, 'Introducing', 120, .46], [16, 18.4, 'CamOS', 170, .6],
  [18.6, 23.9, 'Your phone is now|a <em>webcam.</em>'.replace('|', V ? '|' : ' '), V ? 100 : 104, V ? CY : .07], [27, 30.9, V ? 'Background <em>blur.</em>' : 'Background|<em>blur.</em>', 112, CY], [28.5, 30.9, 'Part of CamOS Premium', 40, CY + (V ? .07 : .12), 'small'],
  [31, 33.95, 'Up to <em>1080p</em>|<em>60 fps</em>', 122, CY - .03], [32, 33.95, 'On phones that support it', 40, CY + (V ? .115 : .21), 'small'],
  [34, 37.9, 'Or a|<em>security camera.</em>', 112, CY], [38, 41.9, 'And GamepadOS|just got <em>better.</em>', 104, CY],
  [42.5, 47.9, 'A whole|<em>new look.</em>', 124, CY], [48.5, 51.9, 'Play PC games', 120, CY - .02], [52, 55.9, 'Tilt to <em>steer.</em>', 128, CY - .02],
  [56, 61.9, 'Now in|<em>20 languages.</em>', 116, CY - .03], [62, 65, 'Free to <em>start.</em>', 138, V ? .72 : .74],
  [66, 99, 'CamOS + GamepadOS', 78, V ? .56 : .6], [67, 99, PLAY ? 'Get both on <em>Google Play</em>' : 'Get both at <em>gamepad.space</em>', 70, V ? .625 : .71], [68, 99, 'by Anekbit Labs · Android phone + Windows PC', 38, V ? .675 : .82, 'small'],
].map(([a, z, h, size, y, cls]) => { const e = el('cap ' + (cls || ''), h.split('|').map((l) => l.replace(/(<em>)?([^<]+)(<\/em>)?/g, (m, o, tx, c) => tx.split(/(?<= )/).map((w) => w.trim() ? `<span class="w">${o || ''}${w.trimEnd()}${c || ''}</span>&nbsp;` : '').join(''))).join('<br>'), $('text')); e.style.fontSize = size + 'px'; e.style.top = y * H + 'px'; const L = !V && a >= 27 && z <= 62 && !(a >= 48 && z < 56); if (L) { const R = z < 31; e.style.top = (cls ? .63 : .36) * H + 'px'; e.style.textAlign = 'left'; e.style.left = (R ? 1010 : 150) + 'px'; e.style.fontSize = (cls ? 42 : R ? 118 : size * 1.12) + 'px'; } return { a, z, e, ws: [...e.querySelectorAll('.w')], small: /small/.test(cls || '') }; });

const frames = {}; let quad;
async function load(name, n, ext) { frames[name] = await Promise.all(Array.from({ length: n }, async (_, i) => { const im = new Image(); im.src = `${M}${name}/${String(i + 1).padStart(4, '0')}.${ext}`; await im.decode(); return im; })); }
window.ready = (async () => { quad = await (await fetch(M + 'greenkey/quad.json')).json(); await Promise.all([load('call', 119, 'jpg'), load('matte', 119, 'png'), load('greenkey', 132, 'webp'), load('cheer', 71, 'jpg'), ...Object.values(IMG).map((i) => i.decode()), ...[...document.images].map((i) => i.decode())]);
  const n = document.createElement('canvas'); n.width = n.height = 320; const x = n.getContext('2d'), d = x.createImageData(320, 320); let s = 9; for (let i = 0; i < d.data.length; i += 4) { s = s * 16807 % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = s & 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); $('grain').style.backgroundImage = `url(${n.toDataURL()})`; await document.fonts.load('700 90px "Space Grotesk"'); await document.fonts.load('600 40px Inter'); await document.fonts.ready; })();

const at = (name, sec) => { const f = frames[name], n = name === 'cheer' ? f.length - 1 : 37; let k = sec * 23.976 % (2 * n); if (k > n) k = 2 * n - k; return f[Math.round(k)]; };   // plays forward, then back, never jumps
const tmp = document.createElement('canvas'), T2 = tmp.getContext('2d'); tmp.width = 1920; tmp.height = 1080; const tm2 = document.createElement('canvas'), T3 = tm2.getContext('2d'); tm2.width = 1920; tm2.height = 1080;
/** The webcam picture; blur 0..1 blurs everything behind the person (real cut-out, frame by frame). */
function callPic(sec, blur) { T2.globalCompositeOperation = 'source-over'; const f = at('call', sec); T2.filter = 'none'; if (blur <= .01) { T2.drawImage(f, 0, 0, 1920, 1080); return tmp; }
  T3.globalCompositeOperation = 'source-over'; T3.clearRect(0, 0, 1920, 1080); T3.drawImage(maskCanvas(at('matte', sec)), 0, 0, 1920, 1080); T3.globalCompositeOperation = 'source-in'; T3.drawImage(f, 0, 0, 1920, 1080);
  T2.filter = `blur(${blur * 26}px) brightness(${1 + .05 * blur})`; T2.drawImage(f, -40, -24, 2000, 1128); T2.filter = 'none'; T2.drawImage(tm2, 0, 0); return tmp; }
const mk = document.createElement('canvas'), MK = mk.getContext('2d', { willReadFrequently: true }); mk.width = 960; mk.height = 540;
function maskCanvas(m) { MK.drawImage(m, 0, 0, 960, 540); const d = MK.getImageData(0, 0, 960, 540), p = d.data; for (let i = 0; i < p.length; i += 4) p[i + 3] = p[i]; MK.putImageData(d, 0, 0); return mk; }
function cover(ctx, src, sw, sh, w, h, fx, fy, zoom) { const s = Math.max(w / sw, h / sh) * zoom, vw = w / s, vh = h / s; ctx.drawImage(src, cl(fx * sw - vw / 2, 0, sw - vw), cl(fy * sh - vh / 2, 0, sh - vh), vw, vh, 0, 0, w, h); }
/** Draws a picture into four corners (the tracked monitor), in thin strips so perspective stays right. */
function warp(ctx, src, q, w, h) { const [tl, tr, br, bl] = [[q[0], q[1]], [q[2], q[3]], [q[4], q[5]], [q[6], q[7]]].map(([x, y]) => [x * w, y * h]); const hl = bl[1] - tl[1], hr = br[1] - tr[1], N = 160;
  for (let i = 0; i < N; i++) { const pu = (k) => { const u = k / N; return u * hl / (hr + u * (hl - hr)) ; }; const x0 = mix(tl[0], tr[0], i / N), x1 = mix(tl[0], tr[0], (i + 1) / N) + 1.2, y0 = mix(tl[1], tr[1], i / N), y1 = mix(bl[1], br[1], i / N); const a = pu(i), b = pu(i + 1); ctx.drawImage(src, a * src.width, 0, Math.max(1, (b - a) * src.width), src.height, x0 - 1, y0 - 2, x1 - x0 + 1, y1 - y0 + 4); } }

window.render = (t) => {
  const b = t / BEAT, on = (a, z) => b >= a && b < z, no = { o: 0 };
  let a = no, B1 = no, m = no, ti = no, c1 = no, g1 = no, r = no, cam = { x: 0, y: 0, s: 1, rz: 0 }, glow = .5, scr = 0, filmOn = false, dim = 0, liveOn = false; F.clearRect(0, 0, W, H);
  if (on(0, 4)) { show(A, 'camos-home'); const u = b / 4; a = { x: V ? 90 : 430, y: V ? 560 : 330, z: 480 + 160 * out(u), ry: 180 + mix(38, 14, out(u)), rx: mix(10, 2, u), rz: mix(-10, -4, u), s: V ? 1.25 : 1.1 }; glow = .25 + .3 * u; }
  if (on(4, 8)) { show(A, 'gamepados-controller'); const u = seg(b, 4, 6.8), z = inn(seg(b, 6.6, 8)); a = { y: V ? 130 : 120, z: mix(-500, 120, out(u)) + 1750 * z, rx: mix(58, 24, out(u)) * (1 - z), rz: -90 + mix(-22, V ? -8 : -4, out(u)) * (1 - z), s: V ? 1.02 : 1.05 }; glow = .5 + z; }
  if (on(8, 15.99)) { const p = punch(seg(b, 8, 10)), z = inn(seg(b, 14.6, 16)); ti = { y: V ? -190 : -130, z: mix(900, 0, p) + z * 1700, rz: mix(-24, 0, p), ry: 14 * Math.sin((b - 8) * .5) * seg(b, 10, 12), o: b < 14 ? 1 : 1 - seg(b, 14, 14.3) }; glow = .7 + .5 * hit(b, 8, 2); }
  if (on(16, 18.5)) { const p = punch(seg(b, 16, 17.6)), z = inn(seg(b, 17.7, 18.5)); c1 = { y: V ? -190 : -130, z: mix(-1600, 0, p) + 2100 * z, ry: mix(-160, 0, p), s: 1 }; glow = .8; }
  if (on(18.5, 24)) { const u = seg(b, 18.5, 20.5), z = inn(seg(b, 22.7, 24)), k = V ? 1 : 1; T2.filter = 'none'; mc.drawImage(callPic(t, 0), 0, 0, 1600, 900); show(A, 'call'); const x = A.cv.getContext('2d'); cover(x, tmp, 1920, 1080, 540, 1200, .3, .55, 1);
    m = { x: V ? 0 : 250, y: V ? -110 : 105, z: mix(-1500, 0, out(u)), rx: mix(-30, 0, out(u)), ry: V ? 0 : -8, s: V ? 1 : .92 }; a = { x: V ? 230 : -520, y: V ? 480 : 170, z: mix(1100, 190, out(seg(b, 19, 21))), ry: mix(-70, V ? -16 : 20, out(seg(b, 19, 21))), rz: V ? 5 : -4, s: V ? .78 : .74 }; cam = { x: 0, y: V ? 110 * z : -80 * z, s: 1 + z * (V ? 1.6 : 1.1), rz: 0 }; glow = .7; }
  if (on(24, 31)) { const bl = io(seg(b, 26.9, 27.7)), zo = 1.02 + .05 * (b - 24) / 7 + .06 * hit(b, 27, 1.5); cover(F, callPic(t, bl), 1920, 1080, W, H, V ? .29 : .45, .5, zo); filmOn = true; scr = .75; liveOn = b < 26;
    const q = punch(seg(b, 25.3, 26.4)); r = { x: V ? 0 : 480, y: V ? 520 : 300, z: mix(-900, 0, q), rx: mix(60, 0, q), s: 1 - .05 * hit(b, 26.9, .5), o: b < 25.3 ? 0 : b > 30.3 ? 1 - seg(b, 30.3, 30.7) : 1 }; const im = IMG[b < 27 ? 'camos-effects-off' : 'camos-effects-on'], iw = im.naturalWidth, ih = im.naturalHeight; rc.drawImage(im, iw * .045, ih * .4605, iw * .91, iw * .91 / 6.8, 0, 0, 1500, 220); }
  if (on(31, 34)) { show(A, 'camos-camera'); const z = io(seg(b, 31.05, 31.8)); a = { x: V ? 0 : 360, y: mix(200, V ? 760 : 430, z), z: mix(-900, V ? 520 : 380, z), rx: mix(35, 3, z), ry: mix(-30, V ? 0 : -14, z) + (b - 32) * 1.2, rz: mix(8, 0, z), s: V ? 1.35 : 1.25 }; glow = .5; }
  if (on(34, 38)) { show(A, 'camos-security'); const u = (b - 34) / 4; a = { x: V ? 0 : 430, y: V ? 330 : 20, z: mix(-200, 60, out(cl(u * 2))), ry: mix(-52, 24, u), rx: 6, s: V ? 1.28 : .95 }; glow = .15 + .12 * Math.sin(b * Math.PI); dim = .25; }
  if (on(38, 42)) { const u = seg(b, 38, 41.6), k = u < .5 ? 'camos-home' : 'gamepados-controller', sp = io(u); show(A, k); a = { x: V ? 0 : mix(430, 520, u), y: V ? 230 : 0, z: -60, ry: sp * 360, rx: 14 * Math.sin(u * Math.PI), rz: mix(0, -90, io(seg(b, 39.6, 41.4))), s: V ? mix(1.15, 1.0, u) : mix(.92, .72, u) }; if (u < .5 && sp > .25) show(A, 'gamepados-controller'); glow = .35 + .5 * u; }
  if (on(42, 48)) { show(A, 'gamepados-home'); const u = out(seg(b, 42, 44)), z = io(seg(b, 44.9, 45.7)); a = { x: V ? 0 : 380, y: mix(mix(500, V ? 270 : 20, u), V ? 720 : 430, z), z: mix(mix(-1500, 0, u), 520, z), rx: mix(mix(75, 12, u), 4, z), ry: mix(mix(40, -14, u), (V ? 6 : -10) - (b - 45) * 1.6, z), s: V ? 1.28 : 1.0 }; glow = .75; }
  if (on(48, 56)) { filmOn = true; const sec = (b - 48) * BEAT, i = Math.min(131, Math.round((sec + 1.2) * 23.976)), lane = .55 * Math.sin((b - 48) * .78), stw = V ? 2060 : 1920, sth = stw * 9 / 16, zo = 1 + .05 * (b - 48) / 8; drawGame(sec, [{ x: lane, y: .5, lean: .9 * Math.cos((b - 48) * .78) }], .5 * hit(b, 52, 4), sec * 2.6);
    const q = quad[i], cx = (q[0] + q[2] + q[4] + q[6]) / 4; F.save(); F.translate(W / 2 - cx * stw * zo * (V ? 1 : .0) - (V ? 0 : W / 2 - 0) , V ? 330 : 0); F.scale(zo, zo); warp(F, gameCanvas, q, stw, sth); F.drawImage(frames.greenkey[i], 0, 0, stw, sth); F.restore();
    if (V) { const gr = F.createLinearGradient(0, 1080, 0, 1440); gr.addColorStop(0, 'rgba(13,8,7,0)'); gr.addColorStop(1, 'rgba(13,8,7,1)'); F.fillStyle = gr; F.fillRect(0, 1080, W, 840); const g2 = F.createLinearGradient(0, 330, 0, 480); g2.addColorStop(0, 'rgba(13,8,7,1)'); g2.addColorStop(1, 'rgba(13,8,7,0)'); F.fillStyle = g2; F.fillRect(0, 0, W, 480); }
    show(A, 'gamepados-racing'); const p = out(seg(b, 48, 49.6)); a = { x: V ? 0 : 330, y: V ? 480 : 290, z: mix(1300, 60, p), rx: 14, rz: -90 + 24 * Math.cos((b - 48) * .78) * seg(b, 48.5, 50), s: V ? .98 : .78 }; }
  if (on(56, 62)) { const L = ['gamepados-home', 'gamepados-home-hi-IN', 'gamepados-home-ja-JP', 'gamepados-home-es-419', 'gamepados-home-ko-KR', 'gamepados-home-de-DE'], k = Math.min(5, Math.floor(b - 56)), f = b - 56 - k; show(A, L[k]); a = { x: V ? 0 : 430, y: V ? 330 : 10, z: (V ? 60 : -40) + 130 * Math.exp(-f * 6), ry: (k % 2 ? 1 : -1) * mix(20, 13, out(f)), rx: 5, rz: (k % 2 ? 1 : -1) * 2, s: V ? 1.28 : 1 }; glow = .6 + .4 * Math.exp(-f * 5); }
  if (on(62, 65)) { filmOn = true; F.filter = 'brightness(1.75) contrast(1.05) saturate(1.05)'; cover(F, at('cheer', (b - 62) * BEAT + .3), 1920, 1080, W, H, V ? .49 : .62, .5, 1.02 + .08 * hit(b, 62, 2)); F.filter = 'none'; scr = .5; }
  if (b >= 65) { const p = punch(seg(b, 65, 66.6)), d = V ? 215 : 190; c1 = { x: mix(-1500, -d, out(seg(b, 65, 66.4))), y: V ? -170 : -170, z: mix(700, 0, p), ry: mix(80, 0, p), s: .92 }; g1 = { x: mix(1500, d, out(seg(b, 65, 66.4))), y: V ? -170 : -170, z: mix(700, 0, p), ry: mix(-80, 0, p), s: .92 }; glow = .7 + .5 * hit(b, 65.6, 2); }
  put(A, PW, PH, a); put(B, PW, PH, B1); put(mon, V ? 980 : 1120, V ? 560 : 640, m); put(tile, 330, 330, ti); tile.style.fontSize = '230px'; put(icC, 330, 330, c1); put(icG, 330, 330, g1); put(row, V ? 900 : 860, V ? 132 : 126, r); A.gl.style.backgroundPosition = `${100 - (b * 23 % 100)}% 0`;
  // three full-screen hits only: the drop, the feature punch, the finish
  const sh = 26 * hit(b, 8, .9) + 16 * hit(b, 42, .7) + 20 * hit(b, 65.6, .8); world.style.transform = `translate3d(${cam.x + sh * Math.sin(b * 41)}px,${cam.y + sh * Math.cos(b * 53)}px,0) scale(${cam.s})`;
  $('flash').style.background = '#fff1e6'; $('flash').style.opacity = cl(.9 * hit(b, 8, .7) + .55 * hit(b, 24, .4) + .5 * hit(b, 42, .5) + .7 * hit(b, 62, .5), 0, 1);
  $('bg').style.background = `radial-gradient(${V ? '95% 55%' : '60% 85%'} at ${50 + 9 * Math.sin(b * .3)}% ${56 + 5 * Math.cos(b * .23)}%, rgba(255,85,0,${.42 * glow}), rgba(60,20,8,${.35 * glow}) 45%, transparent 75%), #0d0807`; film.style.display = filmOn ? '' : 'none';
  $('scrim').style.background = scr ? `linear-gradient(#000 -10%,transparent 38%,transparent 60%,rgba(0,0,0,${scr}))` : dim ? `rgba(0,0,0,${dim})` : 'none'; $('scrim').style.opacity = scr ? .8 : 1; $('grain').style.backgroundPosition = `${(b * 997) % 320 | 0}px ${(b * 613) % 320 | 0}px`;
  live.style.display = liveOn ? '' : 'none'; live.style.left = (V ? 70 : 60) + 'px'; live.style.top = H * .12 + 'px';
  for (const c of C) { const vis = b >= c.a && b < c.z; c.e.style.display = vis ? '' : 'none'; if (!vis) continue; c.ws.forEach((w, i) => { const u = seg(b, c.a + i * (c.small ? .06 : .38), c.a + i * (c.small ? .06 : .38) + .55), k = out(u); w.style.opacity = cl(u * 3); w.style.transform = c.small ? 'none' : `scale(${mix(1.55, 1, k)})`; w.style.filter = u < 1 && !c.small ? `blur(${(1 - k) * 14}px)` : 'none'; }); }
};
