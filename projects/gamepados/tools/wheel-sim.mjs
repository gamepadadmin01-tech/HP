// Wheel mode, tried thousands of times without a phone:   node tools/wheel-sim.mjs [players = 150] [normal | flat]
//
// A pretend phone (up vector at 200 Hz -> atan2 -> turn counter -> One Euro filter -> wheel count, as in MainActivity.kt
// and NativeInputEngine.kt) is turned, laid on a table, turned round, interrupted by a pop-up and so on. After each event it
// is held straight: a wheel that is not in the middle then is the "steering stuck to one side" players see. `flat` = players
// who hold the phone almost flat. Compares the live 2.1.3 with the page's REAL wheelTravel.ts plus the PutDown rule of
// GyroAngle.kt. 2026-12-24: 2.1.3 24 %, now under 3 % (what is left: held exactly one whole turn round during a pause).
import { WheelTravel } from "../apps/controller-ui/src/app/wheelTravel.ts";
const D = Math.PI / 180, R = 180 / Math.PI, DT = 0.005;
const fold = (d) => ((d + 180) % 360 + 360) % 360 - 180;
const f32 = Math.fround;
class Euro { constructor(l) { this.lock = l; this.reset(); }
  reset() { this.started = false; this.x = 0; this.dx = 0; this.t = 0; }
  a(c, dt) { return 1 / (1 + 1 / (2 * Math.PI * c) / dt); }
  f(x, t) { if (!this.started) { this.started = true; this.x = x; this.dx = 0; this.t = t; return x; }
    let dt = t - this.t; if (dt <= 0 || dt > 0.1) dt = 1 / 200; this.t = t;
    const aD = this.a(3.5, dt); this.dx = aD * (x - this.x) / dt + (1 - aD) * this.dx;
    const aX = this.a(2.8 + 0.5 * (45 / this.lock) * Math.abs(this.dx), dt);
    return this.x = aX * x + (1 - aX) * this.x; } }

// ---- the versions: next(delta, info) -> wheel angle
const lift = () => { let since = -1, down = false; return (m2, t) => { if (m2 < 0.0076) { if (since < 0) since = t; if (t - since >= 0.5) down = true; return false; } const up = down; since = -1; down = false; return up; }; };
const V = {
  '2.1.3 (live)': () => ({ next: (d) => d, restart() {}, none() {}, open() {} }),
  'now': () => { const w = new WheelTravel(); return { frames: true, pickedUp: lift(), none() {}, restart() { w.restart(); }, open() { w.restart(); }, next(d, i) { return w.next(d, i.frame, i.t * 1000 + 5000); } }; },
};

function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function run(make, seed, wheelLock, res, mode) {
  const r = rng(seed), rnd = (a, b) => a + (b - a) * r(), eng = make(), F = new Euro(wheelLock);
  let t = 0, rot = 1, frame = 0, lost = false, prev = 0, turns = 0, init = false, fused = 0, zero = 0, out = 0, seenRot = 1, over = false;
  let still = 0, px = 0, py = 0, pz = 0, w = 0, c = 0, jumps = 0, watch = false; const FLATTY = mode === 'flat', pick = () => FLATTY ? rnd(60, 82) : rnd(15, 60); let el = pick(), ph = rnd(0, 6), fr = rnd(0.2, 0.9), dipT = -9, dipL = 0, dipD = 0;
  const lean = () => { let e = el + (FLATTY ? 5 : 2) * Math.sin(ph + 2 * Math.PI * fr * t); if (FLATTY) { if (t > dipT + dipL && r() < 0.25 * DT) { dipT = t; dipL = rnd(0.15, 0.7); dipD = 90 - rnd(1.5, 9); } if (t < dipT + dipL) { const k = Math.sin(Math.PI * (t - dipT) / dipL); e = e + (dipD - e) * k; } } return Math.min(e, 88.6); };
  const sample = (ux, uy, uz) => {                           // onSensorChanged + the engine
    t += DT;
    const m2 = ux * ux + uy * uy;
    if (eng.frames && eng.pickedUp(m2, t)) lost = true;
    const start = seenRot !== rot || over || lost;
    if (start) { if (seenRot !== rot || eng.frames) { turns = 0; init = false; F.reset(); } seenRot = rot; over = false; lost = false; }
    const raw = fold(Math.atan2(ux, uy) * R + (rot === 1 ? 0 : 180));
    if (!init) { init = true; prev = raw; } else { const d = raw - prev; if (d > 180) turns--; else if (d < -180) turns++; prev = raw; }
    fused = f32(F.f(raw + turns * 360, t)); if (start) frame++;
    const flat = Math.abs(uz) >= 0.94, moved = Math.abs(ux - px) + Math.abs(uy - py) + Math.abs(uz - pz) > 0.006;
    if (moved || !flat) still = t; px = ux; py = uy; pz = uz;
    if (flat && t - still >= 1) { eng.none(); return; }      // resting flat: no tilt
    out = eng.next(fused - zero, { t, rot, frame });
    if (watch && Math.abs(out - (w - c)) > 150) jumps++;
  };
  const noise = () => rnd(-1, 1) * 0.0008;
  const hold = (a, e) => sample(Math.cos(e * D) * Math.sin(a * D) + noise(), Math.cos(e * D) * Math.cos(a * D) + noise(), Math.sin(e * D) + noise());
  const go = (to, sec) => { const from = w, n = Math.max(1, Math.round(sec / DT)); for (let i = 1; i <= n; i++) { const k = i / n, s = k * k * (3 - 2 * k); w = from + (to - from) * s; hold(w, lean()); } w = to; };
  const rest = (sec) => { for (let i = 0; i < sec / DT; i++) hold(w + rnd(-0.5, 0.5), lean()); };
  const upright = (a) => { const u = rot === 1 ? 0 : 180; return Math.round((a - u) / 360) * 360 + u; };
  const turned = () => { go(c + rnd(-0.95, 0.95) * wheelLock, rnd(0.6, 1.5)); };
  const off = (sec) => { eng.none(); t += sec; };
  const pause = (sec) => { off(sec); over = true; };          // app paused: the sensor is switched off and on again
  const flatMove = (toFlat, bx, by, a) => { const m = Math.cos(el * D), hx = m * Math.sin(a * D), hy = m * Math.cos(a * D), n = Math.round(rnd(0.3, 0.9) / DT), bow = rnd(-0.12, 0.12);
    for (let i = 1; i <= n; i++) { const k = i / n, s = k * k * (3 - 2 * k), q = toFlat ? 1 - s : s, o = bow * Math.sin(Math.PI * q);
      const x = bx + (hx - bx) * q + o * (hy - by) + noise(), y = by + (hy - by) * q - o * (hx - bx) + noise(); sample(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))); } };
  const table = (a, b = rnd(0.004, 0.06)) => { const phi = rnd(0, 360) * D, bx = b * Math.sin(phi), by = b * Math.cos(phi); flatMove(true, bx, by, w);
    for (let i = 0, n = Math.round(rnd(0.1, 5) / DT); i < n; i++) { const x = bx + noise() / 4, y = by + noise() / 4; sample(x, y, Math.sqrt(1 - x * x - y * y)); }
    el = pick(); w = a; flatMove(false, bx, by, w); };
  const flip = () => { rot = rot === 1 ? 3 : 1; };
  const ev = {
    'steering, several turns'() { watch = true; for (let i = 0; i < 3; i++) turned(); go(c, 0.8); rest(0.2); watch = false; },
    'pop-up under 2.5 s, wheel still held turned'() { turned(); pause(rnd(0.3, 2.5)); w += rnd(-25, 25); },
    'pop-up under 2.5 s, phone back upright'() { turned(); pause(rnd(0.3, 2.5)); c = upright(w); w = c + rnd(-25, 25); },
    'long pause, wheel still held turned'() { turned(); pause(rnd(3, 20)); w += rnd(-25, 25); },
    'long pause, phone back upright'() { turned(); pause(rnd(3, 20)); c = upright(w); w = c + rnd(-25, 25); },
    'sensor silent 0.3-0.9 s while turning'() { turned(); off(rnd(0.3, 0.9)); w = Math.max(c - wheelLock, Math.min(c + wheelLock, w + rnd(-120, 120))); watch = true; rest(0.3); go(c, 0.8); watch = false; },
    'on the table, picked up upright'() { c = upright(w); table(c + rnd(-35, 35)); },
    'on the table, picked up the wrong way round'() { const u = upright(w); table(u + 180 + rnd(-30, 30)); c = r() < 0.5 ? u : u + 360; rest(0.2); },
    'on a cushion (3-14 deg), picked up upright'() { c = upright(w); table(c + rnd(-35, 35), rnd(0.05, 0.25)); },
    'on a cushion, picked up the wrong way round'() { const u = upright(w); table(u + 180 + rnd(-30, 30), rnd(0.05, 0.25)); c = r() < 0.5 ? u : u + 360; rest(0.2); },
    'phone turned round, then ROTATE'() { go(c + (r() < 0.5 ? 180 : -180) + rnd(-12, 12), rnd(0.4, 1)); rest(rnd(0.1, 1)); flip(); c = upright(w); rest(0.1); },
    'ROTATE, then the phone turned round'() { flip(); rest(rnd(0.1, 1)); c = c + (r() < 0.5 ? 180 : -180); },
    'controller closed and opened again'() { turned(); eng.none(); eng.open(); t += 1.2; c = upright(w); w = c + rnd(-25, 25); },
    'tilt switched off and on again'() { turned(); eng.none(); eng.restart(); t += 0.8; c = upright(w); w = c + rnd(-25, 25); },
  };
  const names = Object.keys(ev); go(0, 0.3);
  for (let k = 0; k < 14; k++) {
    const n = names[Math.floor(r() * names.length)]; jumps = 0; ev[n]();
    go(c, Math.max(0.3, Math.abs(c - w) / 500)); rest(0.4);
    const x = (res[n] ??= [0, 0, 0]); x[0]++; if (jumps) x[2]++;
    if (Math.abs(out) > 20) { x[1]++; zero = fused; eng.restart(); }      // the player taps CALIBRATE
    else if (Math.abs(fold(fused - zero)) > 25) res.odd = (res.odd || 0) + 1;
  }
}
const N = Number(process.argv[2] || 150), mode = process.argv[3] || 'normal', tab = {}, names = Object.keys(V); let odd = 0;
for (const [name, make] of Object.entries(V)) { const res = {}; for (const lock of [450, 270, 180]) for (let s = 1; s <= N; s++) run(make, s * 7919 + lock, lock, res, mode);
  odd += res.odd || 0; delete res.odd; for (const k in res) (tab[k] ??= {})[name] = res[k]; }
console.log((mode === 'flat' ? 'PLAYERS WHO HOLD THE PHONE ALMOST FLAT' : 'NORMAL HOLD') + '\n' + names.map((n, i) => `[${i}] ${n}`).join('  ') + '\nwheel left turned with the phone straight, % (in brackets: jump of a whole turn while steering, %)');
console.log(''.padEnd(46) + names.map((n, i) => `[${i}]`.padStart(15)).join('')); const sum = names.map(() => [0, 0, 0]);
for (const k in tab) console.log(k.padEnd(46) + names.map((n, i) => { const x = tab[k][n]; for (let j = 0; j < 3; j++) sum[i][j] += x[j]; return ((100 * x[1] / x[0]).toFixed(1) + (x[2] ? ' (' + (100 * x[2] / x[0]).toFixed(1) + ')' : '')).padStart(15); }).join(''));
console.log('ALL'.padEnd(46) + sum.map((x) => ((100 * x[1] / x[0]).toFixed(2) + (x[2] ? ' (' + (100 * x[2] / x[0]).toFixed(2) + ')' : '')).padStart(15)).join('')); console.log('tries per line about ' + Math.round(sum[0][0] / Object.keys(tab).length) + ', odd ' + odd);
