// Play Store screenshots of the REAL CamOS UI (controller-ui/dist-camos/camos.html), 2026-12-06.
//   node shoot.mjs [name]  -> raw/<name>.png, then `node compose.mjs` adds the headlines.
// A pretend phone: one paired PC that answers "ready", the free plan, nothing live contacted.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json');
const puppeteer = require('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.join(HERE, 'raw');
fs.mkdirSync(RAW, { recursive: true });
const DIST = 'D:/AKHIL/HP/projects/gamepados/apps/controller-ui/dist-camos/camos.html';
const PORT = 5199;
const ONLY = process.argv[2];
const DUMP = process.env.DUMP;

const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(DIST)); }).listen(PORT);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });

const BRIDGE = `(() => {
  try { localStorage.setItem('camos.pc', JSON.stringify({ ip: '192.168.1.20', key: 'k', via: 'wifi' })); } catch {}
  const answer = (fn, v) => setTimeout(() => window[fn] && window[fn](JSON.stringify(v)), 150);
  window.CamOSBridge = {
    startScan() {}, stopScan() {}, previewSaver() {}, blurAvailable: () => true, lowRamPhone: () => false,
    preloadRewardedAd() {}, showRewardedAd() {}, adPrivacyOptionsRequired: () => false, queryPlayPrices() {},
    start() {}, update() {}, stop() {}, dim() {}, startGuard() {}, updateGuard() {}, openClips() {}, onUiReady() {},
    check(ip) { answer('camosOnCheck', { ip, status: 'ready', message: 'DESKTOP-PC' }); },
    cameras: () => JSON.stringify([
      { id: '0', front: false, label: 'Back camera', zoomMin: 1, zoomMax: 10, evMin: -12, evMax: 12, evStep: 0.1667, flash: true, manualFocus: true, stabilize: true, fps: [15, 24, 30, 60], direct60: true },
      { id: '1', front: true, label: 'Front camera', zoomMin: 1, zoomMax: 1, evMin: -12, evMax: 12, evStep: 0.1667, flash: false, manualFocus: false, stabilize: true, fps: [15, 24, 30] }]),
    deviceName: () => 'Phone', version: () => '1.1.5', isTestBuild: () => window.__plan === 'paid',
  };
})();`;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function clickText(p, text) {
  const ok = await p.evaluate((t) => {
    const els = [...document.querySelectorAll('button, [role=button], a, label, [role=tab]')];
    const el = els.find(e => e.innerText && e.innerText.trim().replace(/\s+/g, ' ') === t) || els.find(e => e.innerText && e.innerText.includes(t));
    if (!el) return false; el.click(); return true;
  }, text);
  if (!ok) throw new Error('no button: ' + text);
  await sleep(900);
}

// Each shot: the clicks that reach the screen, then an optional scroll.
const SHOTS = {
  home: [],
  security: ['Security camera'],
  camera: ['Settings', 'Back camera ·', '1080p', '60'],
  effects: ['Settings', 'Effects'],
  phone: ['Settings', 'Phone'],
  account: ['Settings', 'Account'],
};

for (const [name, steps] of Object.entries(SHOTS)) {
  if (ONLY && ONLY !== name) continue;
  const p = await browser.newPage();
  await p.setViewport({ width: 412, height: 915, deviceScaleFactor: 2.62, isMobile: true, hasTouch: true });
  await p.setRequestInterception(true);
  p.on('request', r => r.url().startsWith(`http://127.0.0.1:${PORT}`) || r.url().startsWith('data:') || r.url().startsWith('blob:') ? r.continue() : r.abort());
  await p.evaluateOnNewDocument(BRIDGE);
  // Effects and Security camera are shown with their features on (the paid plan), the way a buyer sees them.
  if (['effects', 'security', 'home'].includes(name)) await p.evaluateOnNewDocument(() => { window.__plan = 'paid'; try { localStorage.setItem('camos.premiumTest', 'true'); } catch {} });
  // The camera page shows 1080p chosen: HD unlocked by a watched ad (40 min left), as a real user would have it.
  if (name === 'camera' || name === 'home') await p.evaluateOnNewDocument(() => { try { localStorage.setItem('camos.hdUntil', String(Date.now() + 40 * 60000)); } catch {} });
  await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0' });
  await sleep(2200);
  for (const s of steps) await clickText(p, s);
  if (process.env.SCROLL) await p.evaluate((y) => { const m = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 20 && getComputedStyle(e).overflowY !== 'visible'); m.forEach(e => e.scrollTop = y); }, Number(process.env.SCROLL));
  for (const t of ({ effects: ['Low-light boost', 'Background blur', 'Auto-framing'], security: ['Record on motion', 'Night view'] })[name] || []) {
    await p.evaluate((t) => { const sw = [...document.querySelectorAll('[role=switch], input[type=checkbox]')].find((e) => (e.getAttribute('aria-label') || '').startsWith(t) || (e.closest('.calm-setting-row, label, .calm-switch-row') || e.parentElement).innerText.startsWith(t)); if (sw) { if (sw.getAttribute('aria-checked') !== 'true') sw.click(); } else console.log('no switch', t); }, t);
    await sleep(500);
  }
  await sleep(700);
  await p.screenshot({ path: path.join(RAW, `${name}.png`) });
  if (DUMP) console.log(`--- ${name}\n` + (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ').slice(0, 1200));
  await p.close();
}
await browser.close(); server.close();
