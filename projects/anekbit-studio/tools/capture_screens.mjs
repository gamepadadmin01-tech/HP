// Fresh 20:9 app screens for the videos, from the CURRENT builds of GamepadOS (dist-play) and CamOS (dist-camos).
//   node capture_screens.mjs [only,names]   -> E:/Anekbit-Studio/assets/screens/<app>-<name>.png (about 1628x3616)
// Pretend phone, pretend PC. Every outside request is blocked, so nothing live is contacted and no real data shows.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const UI = 'D:/AKHIL/HP/projects/gamepados/apps/controller-ui/';
const puppeteer = createRequire(UI + 'package.json')('puppeteer');
const OUT = 'E:/Anekbit-Studio/assets/screens'; fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.argv[2] || '').split(',').filter(Boolean);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const serve = (file) => new Promise((ok) => { const s = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(UI + file)); }).listen(0, '127.0.0.1', () => ok(s)); });
const gp = await serve('dist-play/index.html'), cam = await serve('dist-camos/camos.html');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });

const GP_BRIDGE = `(() => { const snap = () => JSON.stringify({ remainingSeconds: 1500, limitSeconds: 0, resetsAt: Date.now()+864e5, freeRemainingSeconds: 0, bankSeconds: 1500, canEarnAd: true });
  window.AndroidBridge = { getAppVersionName: () => '2.2.0', getAppVersionCode: () => 80, getDistributionChannel: () => 'playstore', onUiReady(){}, exitApp(){}, stopEngine(){}, startEngine(){}, startCameraScan(){}, stopCameraScan(){},
  getNetworkTelemetryJson: () => JSON.stringify({ engineRunning: true, linkAlive: true, sinceAck: 40, rttMs: 4 }), getUsbBroadcastAddress: () => '', getSystemStatsJson: () => '{"temp":34}', getGuestTrialState: snap, setGuestTrialActive: snap,
  adsAvailable: () => true, adNetwork: () => 'admob', preloadRewardedAd(){}, adPrivacyOptionsRequired: () => false, startPlayPurchase(){}, requestPlayReview(){} }; })();`;
const CAM_BRIDGE = `(() => { const answer = (fn, v) => setTimeout(() => window[fn] && window[fn](JSON.stringify(v)), 150);
  window.CamOSBridge = { startScan(){}, stopScan(){}, previewSaver(){}, blurAvailable: () => true, autoFrameAvailable: () => true, lowRamPhone: () => false, preloadRewardedAd(){}, showRewardedAd(){}, adPrivacyOptionsRequired: () => false, queryPlayPrices(){},
  start(){}, update(){}, stop(){}, dim(){}, startGuard(){}, updateGuard(){}, openClips(){}, onUiReady(){}, check(ip) { answer('camosOnCheck', { ip, status: 'ready', message: 'DESKTOP-PC' }); },
  cameras: () => JSON.stringify([{ id:'0', front:false, label:'Back camera', zoomMin:1, zoomMax:10, evMin:-12, evMax:12, evStep:0.1667, flash:true, manualFocus:true, stabilize:true, fps:[15,24,30,60], direct60:true }, { id:'1', front:true, label:'Front camera', zoomMin:1, zoomMax:1, evMin:-12, evMax:12, evStep:0.1667, flash:false, manualFocus:false, stabilize:true, fps:[15,24,30] }]),
  deviceName: () => 'Phone', version: () => '1.1.4', isTestBuild: () => true }; })();`;

async function open(server, bridge, storage, land) {
  const p = await browser.newPage(), port = server.address().port;
  await p.setViewport({ width: land ? 904 : 407, height: land ? 407 : 904, deviceScaleFactor: 4, isMobile: true, hasTouch: true });
  await p.setRequestInterception(true);
  p.on('request', (r) => { const u = r.url(); if (u.startsWith(`http://127.0.0.1:${port}`) || /^(data|blob):/.test(u)) return r.continue();
    if (u.includes('/api/app-config')) return r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ success: true, ads: { available: true, message: '' }, notice: null, kill: null }) });
    return r.abort(); });
  await p.evaluateOnNewDocument(bridge);
  await p.evaluateOnNewDocument((s) => { try { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); } catch {} }, storage);
  await p.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' }); await wait(2300); return p;
}
const click = async (p, t, ms = 1000) => { const ok = await p.evaluate((t) => { const e = [...document.querySelectorAll('button,[role=button],[role=tab],[role=switch],a,label')].filter((e) => e.offsetParent && ((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').includes(t)).sort((a, b) => (a.innerText || '').length - (b.innerText || '').length)[0]; if (!e) return false; e.click(); return true; }, t); if (!ok) console.log('  no button:', t); await wait(ms); };
const flip = async (p, t, ms) => { const ok = await p.evaluate((t) => { let e = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && e.textContent.trim() === t && e.offsetParent); while (e && !e.querySelector('button,[role=switch],input')) e = e.parentElement; const b = e && (e.querySelector('[role=switch]') || e.querySelector('button,input')); if (!b) return false; b.click(); return true; }, t); if (!ok) console.log('  no switch:', t); await wait(ms); };
const PC = { 'camos.pc': JSON.stringify({ ip: '192.168.1.20', key: 'k', via: 'wifi' }), 'camos.premiumTest': 'true' };
const G = (s = {}) => ({ gp_tester_prompted_v1: '1', ...s });
const pad = (i) => async () => { const p = await open(gp, GP_BRIDGE, G(), true); await p.evaluate((i) => document.querySelectorAll('button.calm-pad-preview')[i].click(), i); await wait(2600); return p; };
const S = {
  'gamepados-home': () => open(gp, GP_BRIDGE, G()),
  'gamepados-settings': async () => { const p = await open(gp, GP_BRIDGE, G()); await click(p, 'Settings', 1600); return p; },
  'gamepados-controller': pad(0), 'gamepados-racing': pad(1),
  ...Object.fromEntries(['hi-IN', 'ja-JP', 'es-419', 'de-DE', 'ko-KR'].map((l) => [`gamepados-home-${l}`, () => open(gp, GP_BRIDGE, G({ gp_language: l }))])),
  'camos-home': () => open(cam, CAM_BRIDGE, PC),
  'camos-camera': async () => { const p = await open(cam, CAM_BRIDGE, PC); await click(p, 'Settings'); await click(p, 'Back camera ·'); await click(p, '1080p', 500); await click(p, '60 fps'); return p; },
  'camos-effects-off': async () => { const p = await open(cam, CAM_BRIDGE, PC); await click(p, 'Settings'); await click(p, 'Effects'); return p; },
  'camos-effects-on': async () => { const p = await S['camos-effects-off'](); await flip(p, 'Background blur', 700); await flip(p, 'Auto-framing', 1200); return p; },
  'camos-security': async () => { const p = await open(cam, CAM_BRIDGE, PC); await click(p, 'Security camera'); return p; },
};
let q = Object.entries(S).filter(([n]) => !ONLY.length || ONLY.includes(n));
await Promise.all([0].map(async () => { while (q.length) { const [n, f] = q.shift(); try { const p = await f(); await p.bringToFront(); await p.screenshot({ path: path.join(OUT, n + '.png') }); console.log(n); await p.close(); } catch (e) { console.log('FAIL', n, e.message); } } }));
await browser.close(); gp.close(); cam.close();
