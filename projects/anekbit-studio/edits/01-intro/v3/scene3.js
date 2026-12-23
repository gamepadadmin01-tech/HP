// Video 01 version 3: the finished picture = the one-take 3D render (blender/day.py) + words. render(t) is pure. ?fmt=v|w &shots=<folder in v3/> &sfps= &dpr=
const Q = new URLSearchParams(location.search), B = .4615768, V = (Q.get('fmt') || 'v') === 'v', W = V ? 1080 : 1920, H = V ? 1920 : 1080, SF = +(Q.get('sfps') || 30), DPR = +(Q.get('dpr') || 1), EXT = Q.get('ext') || 'jpg';
window.DURATION = 84 * B; const SH = Q.get('shots') || 'take30', DIR = `file:///${/^[A-Z]:/i.test(SH) ? SH : 'E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/v3/' + SH}/${V ? 'v' : 'w'}/`;
const $ = (i) => document.getElementById(i), C = $('c'), X = C.getContext('2d'), G = $('g').getContext('2d'), cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), out = (u) => 1 - (1 - u) ** 4, io = (u) => u * u * (3 - 2 * u);
$('stage').style.cssText = `width:${W}px;height:${H}px`; C.width = W * DPR; C.height = H * DPR; $('g').width = W; $('g').height = H; for (const c of [C, $('g')]) { c.style.width = W + 'px'; c.style.height = H + 'px'; } X.imageSmoothingQuality = 'high';
const PLAY = Q.get('end') === 'play';
const T = [   // from, to, time of day, words, extra line, size v/w, y v/w
  [.8, 6.2, '', 'Your phone is about to|have a <em>busy day.</em>', '', 88, 84, 300, 84], [10.6, 19, '9:00 AM', 'It’s your <em>webcam.</em>', '', 104, 88, 300, 850],
  [20.5, 27.4, '2:00 PM', 'It’s your <em>studio camera.</em>', '', 92, 88, 300, 850], [28.2, 32.6, '7:00 PM', 'It’s a seat|next to <em>a friend.</em>', '', 92, 88, 1000, 770],
  [33.8, 38.6, '8:30 PM', 'It watches over <em>home.</em>', '', 84, 88, 236, 850], [40.5, 43.8, '10:00 PM', 'It’s your <em>controller.</em>', '', 80, 72, 222, 104],
  [44.2, 48.9, '', 'You tilt. <em>It turns.</em>', '', 92, 76, 262, 116], [49.2, 53.6, '', 'Feels <em>instant.</em>', '', 96, 80, 260, 114],
  [57.4, 62.4, '', 'All from the phone|you <em>already own.</em>', '', 92, 88, 1000, 800], [68.2, 71.9, '', 'CamOS + GamepadOS', 'For Android phones and Windows PCs', 80, 76, 1190, 850], [72.3, 76.2, '', 'More apps <em>on the way.</em>', '', 90, 84, 1190, 870],
  [78.4, 99, '', PLAY ? 'Get both on <em>Google Play</em>' : '<em>gamepad.space</em>', '', 88, 78, 1240, 945],
].map(([a, z, tm, h, sub, sv, sw, yv, yw]) => { const e = document.createElement('div'); e.className = 'cap'; e.style.fontSize = (V ? sv : sw) + 'px'; e.style.top = (V ? yv : yw) + 'px';
  const part = (s, em) => s.split(' ').filter(Boolean).map((x) => `<span class=w>${em ? `<em>${x}</em>` : x} </span>`).join(''); const words = h.split('|').map((l) => l.split(/(<em>.*?<\/em>)/).map((p) => (p.startsWith('<em>') ? part(p.slice(4, -5), 1) : part(p))).join('')).join('<br>');
  e.innerHTML = (tm ? `<small>${tm}</small>` : '') + words + (sub ? `<span class=sub>${sub}</span>` : ''); $('text').append(e); return { a, z, e, w: [...e.querySelectorAll('.w')], x: [...e.querySelectorAll('small,.sub')], y: V ? yv : yw }; });
window.ready = (async () => { for (const w of [500, 600]) await document.fonts.load(w + ' 80px "Inter Tight"'); await document.fonts.ready; })();
const cache = new Map(), get = (u) => { if (!cache.has(u)) { const i = new Image(); i.src = u; cache.set(u, i.decode().then(() => i, () => null)); if (cache.size > 6) cache.delete(cache.keys().next().value); } return cache.get(u); };
let seed = 7, tiles;
window.render = async (t) => { const b = t / B; X.setTransform(DPR, 0, 0, DPR, 0, 0); X.fillStyle = '#000'; X.fillRect(0, 0, W, H); const im = await get(`${DIR}${String(Math.floor(t * SF + 1e-4) + 1).padStart(5, '0')}.${EXT}`); if (im) X.drawImage(im, 0, 0, W, H); else console.log('missing frame', t);
  for (const c of T) { const on = b >= c.a && b < c.z; c.e.style.display = on ? '' : 'none'; if (!on) continue; const o = 1 - io(cl((b - c.z + .5) / .5)), k = io(cl((b - c.a) / .8)) * o, y = c.y + (V ? 90 : 70), R = V ? 330 : 260;   // a soft shade behind the words, so they read over anything
      const g = X.createLinearGradient(0, y - R, 0, y + R); g.addColorStop(0, 'rgba(8,4,2,0)'); g.addColorStop(.5, `rgba(8,4,2,${.5 * k})`); g.addColorStop(1, 'rgba(8,4,2,0)'); X.fillStyle = g; X.fillRect(0, y - R, W, 2 * R);
      c.w.forEach((w, i) => { const u = out(cl((b - c.a - i * .16) / 1.1)); w.style.opacity = cl(u * 1.3) * o; w.style.transform = `translateY(${(1 - u) * 34}px)`; }); c.x.forEach((w, i) => { w.style.opacity = io(cl((b - c.a - (w.className ? .9 : 0)) / .8)) * o; }); }
  const f = Math.max(b < 8 ? io(cl((b - 7.45) / .45)) : 0, 1 - io(cl(b / .9)), io(cl((b - 82.9) / 1.1))); if (f > 0) { X.fillStyle = `rgba(0,0,0,${f})`; X.fillRect(0, 0, W, H); } $('text').style.opacity = 1 - io(cl((b - 82.9) / 1.1));
  if (!tiles) tiles = Array.from({ length: 6 }, () => { const c = new OffscreenCanvas(512, 512), x = c.getContext('2d'), d = x.createImageData(512, 512); for (let i = 0; i < d.data.length; i += 4) { seed = seed * 16807 % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = seed & 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
  const n = Math.floor(t * 24); G.setTransform(1, 0, 0, 1, -(n * 97) % 512, -(n * 61) % 512); G.fillStyle = G.createPattern(tiles[n % 6], 'repeat'); G.fillRect(0, 0, W + 512, H + 512); };
