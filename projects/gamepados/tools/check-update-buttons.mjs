// Presses the "Update available" button in every built file of a release, on a stand-in phone (nothing live is contacted).
//   node check-update-buttons.mjs <release folder>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const puppeteer = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json')('puppeteer');
const R = process.argv[2], names = fs.readdirSync(R), wait = (ms) => new Promise(r => setTimeout(r, ms));
const page = (end) => { const f = names.find(n => n.endsWith(end)); return execFileSync('python', ['-I', '-c',
  'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);sys.stdout.buffer.write(z.read([n for n in z.namelist() if n.endswith("assets/dist/index.html")][0]))', path.join(R, f)], { maxBuffer: 1e8 }); };
let html; const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end(html); }).listen(5241);
const APK = 'https://supportportal.gamepad.space/api/download/app?update=1', SHA = 'ab'.repeat(32), BTN = '[data-testid=download-update-button]';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1:5241'] });
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? '  ok    ' : '  WRONG ') + t); };
async function open(ch, newest, fail) {
  const p = await b.newPage(); await p.setViewport({ width: 407, height: 904, isMobile: true, hasTouch: true }); await p.setRequestInterception(true);
  p.on('pageerror', e => ok(false, 'page error ' + e.message));
  p.on('request', q => { const u = q.url();
    if (u.startsWith('http://127.0.0.1:5241') || /^(data|blob):/.test(u)) return q.continue();
    if (u.includes('/api/version')) { p.asked = u; if (fail) return q.abort(); return q.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ android: { version: '9.9.9', versionCode: newest, url: APK, sha256: SHA } }) }); }
    q.abort(); });
  await p.evaluateOnNewDocument((ch, newest) => {
    try { localStorage.clear(); localStorage.setItem('gp_tester_prompted_v1', '1'); } catch {}
    self.WebSocket = class { send() {} close() {} addEventListener() {} removeEventListener() {} };
    window.calls = []; const tele = '{"engineRunning":false,"linkAlive":false}', g = () => '{"remainingSeconds":1500,"limitSeconds":0,"freeRemainingSeconds":0,"bankSeconds":1500}';
    window.AndroidBridge = { getAppVersionName: () => '2.2.0', getAppVersionCode: () => 87, getDistributionChannel: () => ch, onUiReady() {}, exitApp() {}, stopEngine() {}, startEngine() {},
      getNetworkTelemetryJson: () => tele, getUsbBroadcastAddress: () => '', getGuestTrialState: g, setGuestTrialActive: g, openUrl: (u) => calls.push(['openUrl', u]),
      ...(ch === 'playstore' ? { checkPlayUpdate: () => setTimeout(() => window.__onPlayUpdate(newest > 87, newest), 50) } : { startApkUpdate: (u, s) => calls.push(['startApkUpdate', u, s]) }) };
  }, ch, newest);
  await p.goto('http://127.0.0.1:5241/'); await wait(2500); return p;
}
const text = (p) => p.$eval(BTN, e => e.innerText.trim()).catch(() => null), calls = (p) => p.evaluate(() => JSON.stringify(calls.filter(c => c[0] !== 'openUrl' || /market|download/.test(c[1]))));
for (const [ch, end] of [['playstore', 'playstore.aab'], ['direct', 'website.apk'], ['uptodown', 'uptodown.apk']]) {
  console.log(ch); html = page(end);
  let p = await open(ch, 87); ok(await text(p) === null, 'already newest: no button'); await p.close();
  if (ch !== 'playstore') { p = await open(ch, 88, true); ok(await text(p) === null, 'no internet: no button'); await p.close(); }
  p = await open(ch, 88); ok(await text(p) === 'Update available', 'newer version: button shows'); await p.click(BTN).catch(() => {}); await wait(300);
  if (ch === 'playstore') { ok(!p.asked, 'asks Google Play, not our server'); ok(await calls(p) === JSON.stringify([['openUrl', 'market://details?id=com.gamepad.client']]), 'tap opens the Google Play page'); }
  else {
    ok(p.asked?.endsWith('channel=' + ch), 'asks our server as ' + ch); ok(await calls(p) === JSON.stringify([['startApkUpdate', APK, SHA]]), 'tap starts the download, with its checksum');
    const say = async (js) => { await p.evaluate(js); await wait(150); return text(p); };
    ok(/42%/.test(await say('__onUpdateProgress(42)')), 'shows the progress');
    ok(/Allow installs/.test(await say("__onUpdateStatus('permission','x')")), 'asks to allow installs'); await p.click(BTN); await wait(200); ok(JSON.parse(await calls(p)).length === 2, 'second tap starts again');
    ok(/try again/.test(await say("__onUpdateStatus('error','x')")), 'failed download: tap to try again'); ok(/installer/i.test(await say("__onUpdateStatus('installing','')")), 'hands over to the installer');
  }
  await p.close();
}
await b.close(); srv.close(); console.log(bad ? `${bad} WRONG` : 'ALL OK');
