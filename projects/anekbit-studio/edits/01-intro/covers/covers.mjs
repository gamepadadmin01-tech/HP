// Puts the words on the cover pictures (blender/cover.py) and saves them as JPG. node covers.mjs
import { createRequire } from 'module'; import fs from 'fs';
const puppeteer = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json')('puppeteer');
const R = 'D:/AKHIL/HP/projects/anekbit-studio/renders/01-intro-v3', OUT = process.argv[2] || R + '/covers/out'; fs.mkdirSync(OUT, { recursive: true });
// size in % of the picture width; x,y in % of width / height
const C = [
  { n: 'YouTube thumbnail A - webcam', w: 1920, h: 1080, img: R + '/covers/w-cam.png', x: 4, y: 7.5, s: 8.9, t: 'This<br>is a<br><em>webcam.</em>', dark: 1 },
  { n: 'YouTube thumbnail B - controller', w: 1920, h: 1080, img: R + '/covers/w-pad.png', x: 4, y: 8, s: 7.7, t: 'This<br>is a<br><em>controller.</em>' },
  { n: 'YouTube thumbnail C - gamer', w: 1920, h: 1080, img: R + '/take60/w/01715.png', x: 6.5, y: 27, s: 7.4, t: 'Already<br>in your<br><em>pocket.</em>', f: 'brightness(1.22) contrast(1.04)' },
  { n: 'Reels and Shorts cover A - webcam', w: 1080, h: 1920, img: R + '/covers/v-cam.png', c: 1, y: 14.4, s: 10.8, t: 'This is<br>a <em>webcam.</em>', dark: 1 },
  { n: 'Reels and Shorts cover B - controller', w: 1080, h: 1920, img: R + '/covers/v-pad.png', c: 1, y: 14.4, s: 10.8, t: 'This is<br>a <em>controller.</em>' }];
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb', '--allow-file-access-from-files'] });
await Promise.all(C.map(async c => {
  const p = await br.newPage(); await p.setViewport({ width: c.w, height: c.h, deviceScaleFactor: 2 }); const f = `${OUT}/_${c.n}.html`;
  fs.writeFileSync(f, `<!doctype html><meta charset=utf8><link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@700;800&display=block" rel=stylesheet><style>body{margin:0;background:#000;overflow:hidden}img{position:absolute;width:100%;height:100%;object-fit:cover;filter:${c.f || 'none'}}
  div{position:absolute;${c.c ? 'left:0;right:0;text-align:center' : `left:${c.x}%`};top:${c.y}%;font:800 ${c.s * c.w / 100}px/1.0 "Inter Tight";letter-spacing:-.035em;white-space:nowrap;color:${c.dark ? '#17110d' : '#fff6ef'};${c.dark ? '' : 'text-shadow:0 .02em .3em rgba(0,0,0,.45)'}}em{font-style:normal;color:${c.dark ? '#d94400' : '#ff7a33'}}</style><img src="file:///${c.img}"><div>${c.t}</div>`);
  await p.goto('file:///' + encodeURI(f), { waitUntil: 'networkidle0' }); await p.evaluate(() => document.fonts.ready);
  console.log(c.n, JSON.stringify(await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('div')); const b = r.getBoundingClientRect(); return { font: document.fonts.check('800 80px "Inter Tight"'), l: b.left | 0, r: b.right | 0, t: b.top | 0, b: b.bottom | 0 }; })));
  await p.screenshot({ path: `${OUT}/${c.n}.jpg`, type: 'jpeg', quality: 90 }); fs.unlinkSync(f);
})); await br.close();
