// The REAL GamepadOS 2.2.0 screens (controller-ui/dist-play/index.html) for the new store images, 2026-12-26.
//
//   OUT_DIR=<folder> node shoot.mjs [name]            phone, 20:9 (the shape of a normal modern Android phone)
//   OUT_DIR=<folder> TABLET=1 node shoot.mjs [name]   10-inch tablet held sideways, 16:10
//   RATIO=2.1   another screen shape (long side / short side), to match a phone in a generated picture
//   APP_LANG=hi-IN   the app in another language
//
// Same idea as ../play-2026-11/shoot.mjs: the built Google Play page, a stand-in for the phone (2.2.0, code 87), every outside
// request answered here or blocked, a fake WebSocket and a dead proxy, so nothing can reach the internet or a real PC server.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json');
const puppeteer = require('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.resolve(process.env.OUT_DIR || path.join(HERE, 'raw'));
fs.mkdirSync(RAW, { recursive: true });
const DIST = 'D:/AKHIL/HP/projects/gamepados/apps/controller-ui/dist-play/index.html';
const PORT = Number(process.env.PORT || 5199);   // another number for each script that runs at the same time
// APP_LANG=hi-IN (or es-419, pt-BR, id, tr-TR, ru-RU ...): shoot the app in that language. Buttons are found by their
// translated text, taken from the app's own locale file, so the same script works for every language.
const APP_LANG = process.env.APP_LANG || 'en';
const LOCALE = APP_LANG === 'en' ? {} : JSON.parse(fs.readFileSync(path.join('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/src/app/i18n/locales', APP_LANG + '.json'), 'utf8').replace(/^\uFEFF/, ''));
const tr = (en) => LOCALE[en] || en;
const rxEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rx = (en, exact = false) => new RegExp(exact ? '^' + rxEsc(tr(en)) + '$' : rxEsc(tr(en)));
const ONLY = process.argv[2];

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(DIST));
}).listen(PORT);
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true, args: ['--force-color-profile=srgb', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1:' + PORT],
});

/** The Play build, signed out, ads available. link: 'connected' | 'no-reply' | 'off'. */
function bridgeScript({ remaining, link }) {
  const tele = link === 'connected' ? { engineRunning: true, linkAlive: true, sinceAck: 40, rttMs: 4 }
    : link === 'no-reply' ? { engineRunning: true, linkAlive: false, sinceAck: -1 }
    : { engineRunning: false, linkAlive: false };
  return `(() => {
    self.WebSocket = class { constructor() { this.readyState = 0; } send() {} close() {} addEventListener() {} removeEventListener() {} };
    const snap = () => JSON.stringify({ remainingSeconds: ${remaining}, limitSeconds: 0, resetsAt: Date.now() + 864e5,
      freeRemainingSeconds: 0, bankSeconds: ${remaining}, canEarnAd: ${remaining} < 1800 });
    window.AndroidBridge = {
      getAppVersionName: () => '2.2.0', getAppVersionCode: () => 87, getDistributionChannel: () => 'playstore',
      onUiReady() {}, exitApp() {}, stopEngine() {}, startEngine() {}, startCameraScan() {}, stopCameraScan() {},
      getNetworkTelemetryJson: () => ${JSON.stringify(JSON.stringify(tele))},
      getUsbBroadcastAddress: () => '', getSystemStatsJson: () => '{"temp":34}',
      getGuestTrialState: snap, setGuestTrialActive: () => snap(),
      adsAvailable: () => true, adNetwork: () => 'admob', preloadRewardedAd() {}, adPrivacyOptionsRequired: () => false,
      startPlayPurchase() {}, requestPlayReview() {},
    };
  })();`;
}

async function page({ w, h, remaining = 1500, link = 'off', storage = {} }) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: Number(process.env.SCALE || (process.env.TABLET ? 2 : 3)), isMobile: true, hasTouch: true });
  await p.setRequestInterception(true);
  p.on('request', r => {
    const u = r.url();
    if (u.startsWith(`http://127.0.0.1:${PORT}`) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
    // Pretend server answers (nothing live is contacted): the Play plan list and the app settings.
    const json = (body) => r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    if (u.includes('/api/billing/plans')) return json({ success: true, channel: 'playstore', currency: 'INR', purchasable: true,
      plans: [['LIFETIME', 'Lifetime', 'gpos_lifetime'], ['PACK_LIFETIME', 'The Pack', 'gpos_pack']].map(([code, displayName, playProductId]) => ({ code, displayName, currency: 'INR',
        priceMinor: 2900, unlimited: true, dailySeconds: null, durationHours: null, durationMonths: null, purchasable: true, priceFromStore: true, playProductId })) });
    if (u.includes('/api/app-config')) return json({ success: true, ads: { available: true, message: '' },
      guest: { welcomeSeconds: 1800, adRewardSeconds: 1800, adCapSeconds: 3600, freeTime: { enabled: false, seconds: 1800, belowSeconds: 1800, perDay: 6, title: '', body: '' } }, notice: null, kill: null });
    return r.abort();
  });
  p.on('pageerror', e => console.log('  pageerror:', e.message));
  await p.evaluateOnNewDocument(bridgeScript({ remaining, link }));
  // gp_tester_prompted_v1: the 2.1.3 tester invitation is marked as already shown, so it does not cover the screens.
  await p.evaluateOnNewDocument((s) => { try { localStorage.clear(); localStorage.setItem('gp_tester_prompted_v1', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch {} }, { ...storage, ...(APP_LANG !== 'en' ? { gp_language: APP_LANG } : {}) });
  await p.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  await wait(2200);
  return p;
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function snap(p, name) {
  if (process.env.DEBUG) console.log(`--- ${name}\n` + (await p.evaluate(() => document.body.innerText)).slice(0, 500));
  await p.screenshot({ path: path.join(RAW, name + '.png') }); console.log(name + '.png');
}
/** Click the smallest visible element of `sel` whose text (or aria-label) matches `re`. */
async function clickText(p, sel, re) {
  const ok = await p.evaluate((sel, src, flags) => {
    const re = new RegExp(src, flags);
    const els = [...document.querySelectorAll(sel)].filter(e => re.test((e.innerText || e.getAttribute('aria-label') || '').trim()) && e.offsetParent);
    els.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
    if (!els[0]) return false;
    els[0].click(); return true;
  }, sel, re.source, re.flags);
  if (!ok) console.log('  no element for', re);
  return ok;
}

// Screen shape: 20:9, about 407x904 in CSS pixels, like a normal modern Android phone.
const SHAPE = { w: 407, h: Math.round(407 * Number(process.env.RATIO || 2.2222)) };
const PORTRAIT = { w: SHAPE.w, h: SHAPE.h }, LANDSCAPE = { w: SHAPE.h, h: SHAPE.w };
// TABLET=1: a 10-inch tablet held sideways (1280x800 CSS px, 16:10). Every screen is shot landscape; every screen is shot sideways.
if (process.env.TABLET) { PORTRAIT.w = 1280; PORTRAIT.h = 800; LANDSCAPE.w = 1280; LANDSCAPE.h = 800; }
const SHOTS = {
  async controller() {          // the Standard controller, connected
    const p = await page({ ...LANDSCAPE, link: 'connected' });
    await p.evaluate(() => document.querySelectorAll('button.calm-pad-preview')[0].click());
    await wait(2600);
    await snap(p, 'controller'); await p.close();
  },
  async pressed() {             // the Standard controller with the B button held down (for the picture about lag)
    const p = await page({ ...LANDSCAPE, link: 'connected' });
    await p.evaluate(() => document.querySelectorAll('button.calm-pad-preview')[0].click());
    await wait(2600);
    const at = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(e => (e.textContent || '').trim() === 'B' && e.getBoundingClientRect().width > 30).pop(); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.touchscreen.touchStart(...at); await wait(350);
    await snap(p, 'pressed'); await p.touchscreen.touchEnd(); await p.close();
  },
  async racing() {              // the racing layout (gyro steering)
    const p = await page({ ...LANDSCAPE, link: 'connected' });
    await p.evaluate(() => document.querySelectorAll('button.calm-pad-preview')[1].click());
    await wait(2600);
    await snap(p, 'racing'); await p.close();
  },
  async home() {                // home: status, Connect, the layouts
    const p = await page({ ...PORTRAIT, link: 'connected' });
    await snap(p, 'home'); await p.close();
  },
  async connect() {             // Connect to PC: Wi-Fi or USB
    const p = await page({ ...PORTRAIT });
    await clickText(p, 'button', rx('Connect to PC'));
    await wait(1800);
    await snap(p, 'connect'); await p.close();
  },
  async why() {                 // the PC does not answer -> See why?
    const p = await page({ ...PORTRAIT, link: 'no-reply' });
    await wait(1500);
    await clickText(p, 'button', rx('See why?', true));
    await wait(1400);
    await snap(p, 'why'); await p.close();
  },
  async editor() {              // the layout editor, landscape
    const p = await page({ ...LANDSCAPE });
    await p.click('[data-testid="create-layout-button"]');
    await wait(1600);
    await p.evaluate((names) => [...document.querySelectorAll('.calm-lay-option')].find((b) => names.some((n) => b.textContent.includes(n))).click(), ['Standard Controller', tr('Standard Controller')]);
    await wait(2800);
    await snap(p, 'editor'); await p.close();
  },
  async selected() {            // the layout editor with the A button selected
    const p = await page({ ...LANDSCAPE });
    await p.click('[data-testid="create-layout-button"]');
    await wait(1600);
    await p.evaluate((names) => [...document.querySelectorAll('.calm-lay-option')].find((b) => names.some((n) => b.textContent.includes(n))).click(), ['Standard Controller', tr('Standard Controller')]);
    await wait(2800);
    const at = await p.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(e => (e.textContent || '').trim() === 'A' && e.getBoundingClientRect().width > 30).pop(); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.touchscreen.tap(...at); await wait(1200);
    await snap(p, 'selected'); await p.close();
  },
  async settings() {
    const p = await page({ ...PORTRAIT, link: 'connected' });
    await clickText(p, 'button', rx('Settings', true));
    await wait(1600);
    await snap(p, 'settings'); await p.close();
  },
  async plans() {
    const p = await page({ ...PORTRAIT, remaining: 1500 });
    await clickText(p, 'button', rx('Plans', true));
    await wait(1800);
    await snap(p, 'plans'); await p.close();
  },
};

for (const [name, fn] of Object.entries(SHOTS)) if (!ONLY || ONLY === name) await fn();
await browser.close(); server.close();
