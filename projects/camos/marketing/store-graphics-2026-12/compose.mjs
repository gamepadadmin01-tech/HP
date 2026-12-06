// CamOS Play Store graphics (2026-12-06): raw/<name>.png + captions.<lang>.json -> out/<lang>/
//   node compose.mjs [lang]   -> 01..05 screenshots (1080x1920), feature-graphic-1024x500.png, icon-512.png
// Same look as GamepadOS's set (play-2026-11): warm dark brown, one orange accent, the real app in a plain phone frame.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json');
const puppeteer = require('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LANG = process.argv[2] || 'en';
const cap = JSON.parse(fs.readFileSync(path.join(HERE, `captions.${LANG}.json`), 'utf8'));
const OUT = path.join(HERE, 'out', LANG);
fs.mkdirSync(OUT, { recursive: true });
const u = (f) => pathToFileURL(path.join(HERE, f)).href;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const title = (t) => esc(t).replace(/\{([^}]+)\}/g, '<em>$1</em>');
const FONTS = `<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=Inter:wght@500;600&display=block" rel="stylesheet">`;
// The app icon's camera (projects/camos/apps/android/app/src/main/res/drawable/ic_launcher_fg.xml), on its 108-unit grid.
const CAMERA = `<path fill="#FF6826" d="M34,40h10l4,-6h12l4,6h10a4,4 0,0 1,4 4v26a4,4 0,0 1,-4 4H34a4,4 0,0 1,-4 -4V44a4,4 0,0 1,4 -4z"/>
  <path fill="#1A1210" d="M54,47a10,10 0,1 0,0.01 0z"/><path fill="#FF6826" d="M54,51a6,6 0,1 0,0.01 0z"/>`;
const ICON_SVG = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="18 18 72 72"><rect x="18" y="18" width="72" height="72" fill="#1A1210"/>${CAMERA}</svg>`;

const BASE = `* { margin:0; box-sizing:border-box; }
  body { background:#1A1210; color:#F6EDE9; font-family:'Inter',sans-serif; position:relative; overflow:hidden; }
  h1 { font-family:'Space Grotesk',sans-serif; font-weight:700; letter-spacing:-0.02em; }
  h1 em { font-style:normal; color:#FF6826; }`;

function shotHtml(shot, img) {
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}
  html, body { width:1080px; height:1920px; }
  body { display:flex; flex-direction:column; align-items:center; }
  .glow { position:absolute; inset:0; background: radial-gradient(1100px 900px at 50% 78%, rgba(255,104,38,0.22), transparent 70%),
      radial-gradient(700px 500px at 10% 6%, rgba(255,104,38,0.08), transparent 70%); }
  .copy { position:relative; width:100%; padding:130px 90px 0; text-align:center; }
  h1 { font-size:88px; line-height:1.08; }
  p { margin-top:30px; font-size:40px; line-height:1.35; color:#C9BCB6; }
  .phone { position:relative; margin:64px 0 96px; flex:1 1 0; min-height:0; aspect-ratio:600/1332; border-radius:72px; padding:20px; background:#0C0807;
    box-shadow:0 0 0 2px rgba(255,255,255,0.10), 0 40px 120px rgba(0,0,0,0.65), 0 0 90px rgba(255,104,38,0.18); }
  .phone img { width:100%; height:100%; object-fit:cover; object-position:top; border-radius:54px; display:block; }
</style></head><body><div class="glow"></div>
  <div class="copy"><h1>${title(shot.title)}</h1><p>${esc(shot.sub)}</p></div>
  <div class="phone"><img src="${img}"></div></body></html>`;
}

// Feature graphic: words on the left, the phone and a PC on the right; the centre stays calm (Play may put a play
// button there and crop the edges).
const FEATURE = `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}
  html, body { width:1024px; height:500px; }
  .glow { position:absolute; inset:0; background: radial-gradient(480px 360px at 76% 56%, rgba(255,104,38,0.28), transparent 70%),
      radial-gradient(300px 240px at 6% 10%, rgba(255,104,38,0.10), transparent 70%); }
  .copy { position:absolute; left:58px; top:0; bottom:0; width:420px; display:flex; flex-direction:column; justify-content:center; gap:20px; }
  .brand { display:flex; align-items:center; gap:12px; font-family:'Space Grotesk',sans-serif; font-weight:700; font-size:26px; }
  .brand svg { width:48px; height:48px; border-radius:12px; box-shadow:0 0 0 1.5px rgba(255,255,255,0.10); }
  h1 { font-size:54px; line-height:1.02; }
  .sub { font-size:19px; color:#C9BCB6; font-weight:500; }
  .monitor { position:absolute; left:560px; top:96px; width:400px; height:250px; background:#0C0807; border-radius:16px; padding:10px;
    box-shadow:0 0 0 1.5px rgba(255,255,255,0.12), 0 30px 70px rgba(0,0,0,0.7); }
  .screen { width:100%; height:100%; border-radius:9px; background:linear-gradient(160deg,#2A1E1A,#1F1613); display:grid;
    grid-template-columns: 2fr 1fr; gap:8px; padding:8px; }
  .tile { border-radius:7px; background:#33251F; display:flex; align-items:flex-end; justify-content:center; overflow:hidden; position:relative; }
  .tile.main { grid-row: span 2; background:linear-gradient(180deg,#3D2C25,#2E211C); box-shadow:inset 0 0 0 2px #FF6826; }
  .tile svg { width:62%; }
  .tag { position:absolute; left:8px; top:8px; font-size:11px; font-weight:600; background:rgba(0,0,0,0.45); padding:3px 7px; border-radius:6px; }
  .stand { position:absolute; left:730px; top:346px; width:60px; height:34px; background:#0C0807; }
  .base { position:absolute; left:695px; top:378px; width:130px; height:10px; border-radius:5px; background:#0C0807; }
  .phone { position:absolute; left:500px; top:150px; width:150px; height:318px; background:#0C0807; border-radius:24px; padding:7px;
    transform:rotate(-8deg); box-shadow:0 0 0 1.5px rgba(255,255,255,0.12), 0 30px 70px rgba(0,0,0,0.7), 0 0 50px rgba(255,104,38,0.25); }
  .phone img { width:100%; height:100%; object-fit:cover; object-position:top; border-radius:18px; display:block; }
</style></head><body><div class="glow"></div>
  <div class="copy">
    <div class="brand">${ICON_SVG(48)}CamOS</div>
    <h1>Your phone is now a <em>webcam</em></h1>
    <div class="sub">For Zoom, Meet and Teams · Wi-Fi or USB</div>
  </div>
  <div class="monitor"><div class="screen">
    <div class="tile main"><span class="tag">CamOS Camera</span>${PERSON('#FF6826')}</div>
    <div class="tile">${PERSON('#6B5A52')}</div><div class="tile">${PERSON('#6B5A52')}</div>
  </div></div><div class="stand"></div><div class="base"></div>
  <div class="phone"><img src="${u('raw/home.png')}"></div>
</body></html>`;
function PERSON(c) { return `<svg viewBox="0 0 100 80"><circle cx="50" cy="30" r="17" fill="${c}"/><path d="M14 80c0-22 16-34 36-34s36 12 36 34z" fill="${c}"/></svg>`; }

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb', '--allow-file-access-from-files'] });
async function render(html, w, h, file) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  const tmp = path.join(HERE, '_render.html');
  fs.writeFileSync(tmp, html);
  await p.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file });
  await p.close();
  fs.unlinkSync(tmp);
}
let n = 0;
for (const shot of cap.shots) {
  n++;
  await render(shotHtml(shot, u(`raw/${shot.file}.png`)), 1080, 1920, path.join(OUT, `${String(n).padStart(2, '0')}-${shot.file}-1080x1920.png`));
}
await render(FEATURE, 1024, 500, path.join(OUT, 'feature-graphic-1024x500.png'));
await render(`<!doctype html><html><body style="margin:0">${ICON_SVG(512)}</body></html>`, 512, 512, path.join(OUT, 'icon-512.png'));
await browser.close();
console.log('done', fs.readdirSync(OUT).join(', '));
