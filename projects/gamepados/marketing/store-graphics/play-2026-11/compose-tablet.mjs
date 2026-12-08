// Tablet store screenshots (7-inch and 10-inch slots): raw-tablet/<name>.png + captions.<lang>.json -> out/<lang>-tablet/<nn>-<name>-3840x2160.png
//
//   TABLET=1 RAW_DIR=raw-tablet SCALE=2 node shoot.mjs     (the real app at 1280x800, shot at 2560x1600)
//   node compose-tablet.mjs [lang]
//
// 3840x2160 = 16:9 landscape. Google Play Help (Add preview assets) says for tablets and Chromebooks: 1,080-7,680 px,
// 16:9 for landscape / 9:16 for portrait, and 16:9 min 1920x1080 is what recommendation eligibility asks for. The app itself
// is shown in a 16:10 tablet (1280x800), the real shape of a 10-inch tablet, inside the 16:9 picture. Valid for BOTH tablet slots.
// (First version, 2560x1600 = 16:10, did not follow the 16:9 rule.) Designed at 2560x1440 CSS px, shot at 1.5x.
// Same look as compose.mjs: warm dark brown, one orange accent, {braces} in a title are orange.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json');
const puppeteer = require('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LANG = process.argv[2] || 'en';
const cap = JSON.parse(fs.readFileSync(path.join(HERE, `captions.${LANG}.json`), 'utf8'));
const RAW = path.join(HERE, LANG === 'en' ? 'raw-tablet' : `raw-tablet-${LANG}`);
const OUT = path.join(HERE, 'out', `${LANG}-tablet`);
fs.mkdirSync(OUT, { recursive: true });
const W = 2560, H = 1440;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const title = (t) => esc(t).replace(/\{([^}]+)\}/g, '<em>$1</em>');

function html(shot, img) {
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=Inter:wght@500&family=Noto+Sans+SC:wght@500;700&family=Noto+Sans+JP:wght@500;700&family=Noto+Sans+Devanagari:wght@500;700&display=block" rel="stylesheet">
<style>
  * { margin:0; box-sizing:border-box; }
  html, body { width:${W}px; height:${H}px; overflow:hidden; }
  body { background:#1A1210; color:#F6EDE9; font-family:'Inter','Noto Sans SC','Noto Sans JP','Noto Sans Devanagari',sans-serif;
    position:relative; display:flex; flex-direction:row; align-items:center; }
  .glow { position:absolute; inset:0; background:
      radial-gradient(1300px 1000px at 72% 60%, rgba(255,85,0,0.22), transparent 70%),
      radial-gradient(900px 700px at 8% 18%, rgba(255,85,0,0.08), transparent 70%); }
  .copy { position:relative; width:800px; padding:0 20px 0 120px; }
  h1 { font-family:'Space Grotesk','Noto Sans SC','Noto Sans JP','Noto Sans Devanagari',sans-serif; font-weight:700;
    font-size:92px; line-height:1.07; letter-spacing:-0.02em; }
  h1 em { font-style:normal; color:#FF5500; }
  p { margin-top:36px; font-size:40px; line-height:1.35; color:#C9BCB6; }
  .tablet { position:relative; width:1620px; height:1030px; margin-left:20px; padding:20px; border-radius:56px; background:#0C0807;
    box-shadow:0 0 0 2px rgba(255,255,255,0.10), 0 50px 140px rgba(0,0,0,0.65), 0 0 110px rgba(255,85,0,0.18); }
  .tablet img { width:100%; height:100%; object-fit:cover; object-position:top; border-radius:38px; display:block; }
</style></head><body><div class="glow"></div>
  <div class="copy"><h1>${title(shot.title)}</h1><p>${esc(shot.sub)}</p></div>
  <div class="tablet"><img src="${img}"></div>
</body></html>`;
}

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });
let n = 0;
for (const shot of cap.shots) {
  n++;
  const p = await browser.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1.5 });
  const tmp = path.join(OUT, `_tmp_${shot.file}.html`);
  fs.writeFileSync(tmp, html(shot, pathToFileURL(path.join(RAW, shot.file + '.png')).href));
  await p.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  const name = `${String(n).padStart(2, '0')}-${shot.file}-3840x2160.png`;
  await p.screenshot({ path: path.join(OUT, name) });
  fs.unlinkSync(tmp);
  console.log(`out/${LANG}-tablet/${name}`);
  await p.close();
}
await browser.close();
