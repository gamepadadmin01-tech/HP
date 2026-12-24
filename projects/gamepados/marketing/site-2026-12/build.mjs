// node build.mjs stills            -> out/drive-*.png, out/call.png (to look at)
// node build.mjs                   -> out/drive.mp4 (8 s, 30 fps, high quality; media.py shrinks it) + out/call.png
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json');
const puppeteer = require('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const url = (f) => pathToFileURL(path.join(HERE, f)).href;
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files', '--force-color-profile=srgb'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.setViewport({ width: 1920, height: 1080 });
if (fs.existsSync(path.join(HERE, 'call.html'))) { await p.goto(url('call.html'), { waitUntil: 'networkidle0' }); await p.screenshot({ path: path.join(OUT, 'call.png') });
  if (process.argv[2] === 'call') { await b.close(); process.exit(0); } }
await p.goto(url('drive.html'));
if (process.argv[2] === 'stills') {
  for (const t of [0, 1.8, 6]) { await p.evaluate((x) => render(x), t); await p.screenshot({ path: path.join(OUT, `drive-${t}.png`) }); }
} else {
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', path.join(OUT, 'drive.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = 0; f < 240; f++) { await p.evaluate((x) => render(x), f / 30); const s = await p.screenshot({ type: 'jpeg', quality: 96, optimizeForSpeed: true }); if (!ff.stdin.write(s)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
}
await b.close();
