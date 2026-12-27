// Back button in CamOS: an open pop-up closes first; only then may Back leave the app (true = handled, false = leave).
import http from 'node:http'; import fs from 'node:fs'; import puppeteer from 'puppeteer'; import assert from 'node:assert';
const server = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync('dist-camos/camos.html')); }).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const p = await b.newPage(); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
  await p.setRequestInterception(true); p.on('request', (r) => r.url().startsWith(url) || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort());
  await p.goto(url); await new Promise((r) => setTimeout(r, 2000));
  const back = () => p.evaluate(() => window.camosBack());
  const open = () => p.evaluate(() => !!document.querySelector('[role=dialog]'));
  assert.equal(await back(), false, 'nothing open on home: Back leaves');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((e) => /notif/i.test(e.getAttribute('aria-label') || '')).click());
  await new Promise((r) => setTimeout(r, 900)); assert.equal(await open(), true, 'the bell opens a pop-up');
  assert.equal(await back(), true, 'Back is handled while the pop-up is open');
  await new Promise((r) => setTimeout(r, 900)); assert.equal(await open(), false, 'and it closes the pop-up');
  assert.equal(await back(), false, 'then Back leaves again');
  console.log('camos-back-dom: all passed');
} finally { await b.close(); server.close(); }
