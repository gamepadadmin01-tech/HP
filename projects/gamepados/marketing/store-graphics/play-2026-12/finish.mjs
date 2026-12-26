// Makes the finished store picture from a scene:   node finish.mjs <store-images folder> phone|tablet <nr> <scene file> [language]
//   1. put_screens_in.py cuts the scene to 9:16 / 16:9, makes it 4K and lays the real app screens in
//   2. the headline goes on the empty space (phone pictures only; Google wants no extra words on tablet pictures)
//   3. saved as JPEG in 3-finished/<phone|tablet>/ and checked: 2160x3840 / 3840x2160, under 8 MB, headline on at most 20% of the picture
// Another language: headlines.<language>.json beside this file = {"1": "… {marked word}", …}; the app screens of that language with APP_LANG=… node shoot.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import * as P from './prompts.mjs';

const [, , OUT, dev, nr, scene, lang = 'en'] = process.argv, HERE = import.meta.dirname;
const s = P[dev].find((x) => x.nr === +nr), wide = s.shape === 'wide', W = wide ? 3840 : 2160, H = wide ? 2160 : 3840;
const screens = path.join(OUT, 'real-app-screens', dev + (lang === 'en' ? '' : '-' + lang));
const dir = path.join(OUT, '3-finished', dev + (lang === 'en' ? '' : '-' + lang)); fs.mkdirSync(dir, { recursive: true });
const tmp = path.join(fs.mkdtempSync(path.join(process.env.TEMP, 'finish-')), 'screens-in.png'), file = path.join(dir, `${nr}.jpg`);
process.stdout.write(execFileSync('python', [path.join(HERE, 'put_screens_in.py'), scene, tmp, wide ? 'landscape' : 'portrait', ...s.screen.map((n) => path.join(screens, n + '.png'))]));

const puppeteer = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json')('puppeteer');
const font = fs.readFileSync(path.join(HERE, '../../../apps/controller-ui/src/assets/space-semibold.woff2')).toString('base64');
const headline = dev === 'phone' ? (lang === 'en' ? s.headline : JSON.parse(fs.readFileSync(path.join(HERE, `headlines.${lang}.json`), 'utf8'))[nr]) : '';
const light = s.text?.startsWith('warm'), pill = s.text?.includes('pill');
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb', '--proxy-server=http://127.0.0.1:9'] });
const p = await b.newPage(); await p.setViewport({ width: W, height: H });
await p.setContent(`<style>@font-face{font-family:Space;src:url(data:font/woff2;base64,${font})}*{margin:0}body{width:${W}px;height:${H}px;background:url(data:image/png;base64,${fs.readFileSync(tmp).toString('base64')});overflow:hidden}
  #area{position:absolute;display:flex;align-items:center;${wide ? 'left:5%;width:28.500%;top:22%;height:48%' : 'left:7%;width:86%;top:5%;height:15%;justify-content:center;text-align:center'}}
  h1{font:600 100px/1.13 Space,'Segoe UI','Nirmala UI','Leelawadee UI','Yu Gothic UI','Malgun Gothic','Microsoft YaHei UI',sans-serif;letter-spacing:-.025em;color:${light ? P.WHITE : P.DARK};text-wrap:balance}
  em{font-style:normal;color:${P.ORANGE};${pill ? `background:${P.DARK};border-radius:.2em;display:inline-block;line-height:1;padding:.03em .15em .13em;margin-top:.07em;white-space:nowrap` : ''}}</style>
  <div id="area"><h1>${headline.replace('{', '<em>').replace('}', '</em>')}</h1></div>`, { waitUntil: 'load' });
const share = await p.evaluate(async (max) => {                       // as large as the empty space allows
  await document.fonts.ready; const a = document.getElementById('area'), h = a.firstElementChild; let size = max;
  while (size > 60 && (h.style.fontSize = size + 'px', h.scrollWidth > a.clientWidth + 1 || h.offsetHeight > a.clientHeight)) size -= 4;
  return h.offsetWidth * h.offsetHeight / (innerWidth * innerHeight);
}, wide ? 180 : 270);
await p.screenshot({ path: file, type: 'jpeg', quality: 95 }); await b.close();
const mb = fs.statSync(file).size / 1048576;
console.log(`${file}: ${W}x${H}, ${mb.toFixed(1)} MB${mb > 8 ? '  TOO BIG (8 MB)' : ''}, headline on ${(share * 100).toFixed(1)}% of the picture${share > .2 ? '  TOO MUCH (20%)' : ''}`);
