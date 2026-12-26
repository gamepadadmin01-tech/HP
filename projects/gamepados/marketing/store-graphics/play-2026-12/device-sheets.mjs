// The two reference pictures to attach in the picture tool: our own plain phone and tablet with a flat green screen, so the
// device looks the same in all pictures and has the right shape (phone 20:9, tablet 16:10).   node device-sheets.mjs <folder>
// Pale frame: our app is dark, so the device has to stand out. Small corners: a big round corner would cut off the Back button.
// No camera hole: the green area stays in one piece.
import { createRequire } from 'node:module';
const puppeteer = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json')('puppeteer');
const OUT = process.argv[2];
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-color-profile=srgb'] });
for (const d of [{ file: 'PHONE-reference', w: 1244, h: 560, edge: 14, r: 34 }, { file: 'TABLET-reference', w: 1120, h: 700, edge: 26, r: 26 }]) {
  const p = await b.newPage(); await p.setViewport({ width: 1536, height: 1024, deviceScaleFactor: 1.5 });
  const frame = 9, total = d.edge + frame;
  await p.setContent(`<style>body{margin:0;width:1536px;height:1024px;display:grid;place-items:center;background:linear-gradient(#d9d3cf,#bdb5b0)}
    .rim{position:relative;padding:${frame}px;border-radius:${d.r + total}px;background:linear-gradient(160deg,#fbf3e8,#e3d5c3 30%,#c9b7a2 65%,#efe3d4);box-shadow:0 46px 60px -18px rgba(30,18,10,.5),0 8px 16px rgba(30,18,10,.3)}
    .rim:before,.rim:after{content:'';position:absolute;top:-5px;height:5px;border-radius:4px 4px 0 0;background:#cdbca8}.rim:before{left:26%;width:${d.w * 0.12}px}.rim:after{left:42%;width:${d.w * 0.07}px}
    .glass{padding:${d.edge}px;border-radius:${d.r + d.edge}px;background:#070505}.scr{position:relative;width:${d.w}px;height:${d.h}px;border-radius:${d.r}px;background:#00ff00}</style>
    <div class="rim"><div class="glass"><div class="scr"></div></div></div>`);
  await p.screenshot({ path: `${OUT}/${d.file}.png` }); await p.close();
}
await b.close();
