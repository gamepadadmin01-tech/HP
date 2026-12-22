// node render.mjs --fmt v|w [--scale .5] [--fps 30] [--from s --to s] [--stills 1,2] [--end play] [--out file]   (pictures only; sound.py adds the audio)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const puppeteer = createRequire('D:/AKHIL/HP/projects/gamepados/apps/controller-ui/package.json')('puppeteer');
const HERE = path.dirname(fileURLToPath(import.meta.url)), A = process.argv, opt = (k, d) => { const i = A.indexOf('--' + k); return i > 0 ? A[i + 1] : d; };
const fmt = opt('fmt', 'v'), scale = +opt('scale', .5), fps = +opt('fps', 30), OUT = 'E:/Anekbit-Studio/videos/2026-12-27-anekbit-intro/out'; fs.mkdirSync(OUT, { recursive: true });
const w = fmt === 'v' ? 1080 : 1920, h = fmt === 'v' ? 1920 : 1080;
const br = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 120000, args: ['--force-color-profile=srgb', '--allow-file-access-from-files', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await br.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message)); p.on('requestfailed', (r) => console.log('missing', r.url().slice(-80)));
await p.setViewport({ width: w, height: h, deviceScaleFactor: scale }); await p.goto(pathToFileURL(path.join(HERE, opt('scene', 'scene2.html'))).href + `?fmt=${fmt}&end=${opt('end', 'site')}&shots=${opt('shots', 'shots30')}&sfps=${opt('sfps', 30)}&dpr=${scale}`); await p.evaluate(() => window.ready);
const shot = (type) => p.screenshot({ type, quality: type === 'jpeg' ? 94 : undefined, optimizeForSpeed: true });
if (opt('stills')) { fs.mkdirSync(OUT + '/stills', { recursive: true }); for (const s of opt('stills').split(',')) { await p.evaluate((t) => render(t * .4615768), +s); fs.writeFileSync(`${OUT}/stills/${fmt}-${s.padStart(5, '0')}.png`, await shot('png')); } await br.close(); process.exit(0); }
const dur = await p.evaluate(() => DURATION), a = Math.round(+opt('from', 0) * fps), z = Math.min(Math.round(dur * fps), Math.round(+opt('to', dur) * fps)), file = opt('out', `${OUT}/${fmt}-silent.mp4`), big = scale > 1;
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'h264_nvenc', '-preset', 'p7', '-rc', 'vbr', '-cq', '17', '-b:v', big ? '70M' : '14M', '-maxrate', big ? '100M' : '24M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file].map(String), { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now(); for (let f = a; f < z; f++) { await p.evaluate((t) => render(t), f / fps); if (!ff.stdin.write(await shot('jpeg'))) await new Promise((r) => ff.stdin.once('drain', r)); }
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await br.close(); console.log(file, z - a, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's');
