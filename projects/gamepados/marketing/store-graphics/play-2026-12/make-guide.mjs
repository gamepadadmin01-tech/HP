// Writes the guide with all prompts, copy buttons and a rough plan of each picture:   node make-guide.mjs <store-images folder>
// Texts: prompts.mjs. Everything is inside the one HTML file (fonts, small app screens), so it also works when it is moved.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { phone, tablet, setPrompt, onePrompt, checks, fixes } from './prompts.mjs';

const OUT = process.argv[2], HERE = import.meta.dirname, UI = path.resolve(HERE, '../../../apps/controller-ui/src/assets');
const TMP = fs.mkdtempSync(path.join(process.env.TEMP, 'guide-'));
const b64 = (f) => fs.readFileSync(f).toString('base64');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// small copies of the real app screens, and the before/after picture made by the real finishing script
execFileSync('python', ['-c', `
import sys, glob, os, subprocess
from PIL import Image
out, tmp, here = sys.argv[1:]
for kind in ('phone', 'tablet'):
    for f in glob.glob(out + '/real-app-screens/' + kind + '/*.png'):
        im = Image.open(f).convert('RGB'); im.thumbnail((520, 520)); im.save(f'{tmp}/{kind}-{os.path.basename(f)[:-4]}.jpg', quality=78)
ref = out + '/1-attach-in-Astra/PHONE-reference.png'
subprocess.run([sys.executable, here + '/put_screens_in.py', ref, tmp + '/after.png', 'landscape', out + '/real-app-screens/phone/controller.png'], check=True, stdout=subprocess.DEVNULL)
a = Image.open(tmp + '/after.png').convert('RGB'); w, h = Image.open(ref).size; cut = round((h - w * 9 / 16) / 2)
b = Image.open(ref).convert('RGB').crop((0, cut, w, h - cut))
for n, im in (('before', b), ('after', a)): im.resize((760, 428), Image.LANCZOS).save(f'{tmp}/{n}.jpg', quality=84)
`, OUT, TMP, HERE]);

// ---------- rough plans (drawn by hand here; Astra makes the real pictures) ----------
const O = '#FF5500', W = '#F6EDE9', D = '#1A1210', C = '#EBDCC8', T = '#B98F66', SH = '#B93D00', GREY = '#CFC4BD';
const used = new Set();
const shot = (dev, scr) => { used.add(`${dev}-${scr}`); return `#s-${dev}-${scr}`; };
function device(dev, x, y, w, scr, o = {}) {
  const r = o.up ? 1 / 2.221 : dev === 'phone' ? 2.221 : 1.6, b = dev === 'phone' ? (o.up ? 1.1 : w * .018) : w * .026;
  const h = (w - 2 * b) / r + 2 * b, rx = Math.min(w, h) * .09;
  return { h, svg: `<g${o.rot ? ` transform="rotate(${o.rot} ${x + w / 2} ${y + h / 2})"` : ''}><rect x="${x + .8}" y="${y + 1.6}" width="${w}" height="${h}" rx="${rx}" fill="#000" opacity=".28"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#E8DACA"/><rect x="${x + b * .4}" y="${y + b * .4}" width="${w - b * .8}" height="${h - b * .8}" rx="${rx * .85}" fill="#080505"/><use href="${shot(dev, scr)}" x="${x + b}" y="${y + b}" width="${w - 2 * b}" height="${h - 2 * b}"/></g>` };
}
const dev = (...a) => device(...a).svg;
const monitor = (x, y, w, h, inside) => `<rect x="${x + 1}" y="${y + 2}" width="${w}" height="${h}" rx="1.4" fill="#000" opacity=".25"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.4" fill="#0c0908"/><svg x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" viewBox="0 0 100 56" preserveAspectRatio="none">${inside}</svg>`;
const canyon = `<rect width="100" height="56" fill="${C}"/><path d="M0 40 Q30 30 60 38 T100 34 V56 H0Z" fill="#D9C2A3"/><path d="M8 46 V22 Q10 6 26 7 Q42 8 43 24 V46 H35 V28 Q34 17 26 17 Q18 17 17 28 V46Z" fill="#4a3a30"/><path d="M58 42 V28 Q60 17 70 18 Q80 19 81 30 V42 H75 V32 Q74 25 70 25 Q65 25 64 32 V42Z" fill="#6b5546"/>`;
const robots = `<rect width="100" height="56" fill="${T}"/><path d="M22 54 L26 30 L20 18 H34 L30 30 L36 54Z" fill="${C}"/><circle cx="27" cy="12" r="5" fill="${C}"/><path d="M64 54 L70 30 L66 18 H80 L74 30 L78 54Z" fill="#7A5230"/><circle cx="73" cy="12" r="5" fill="#7A5230"/><path d="M32 22 L58 34 M68 22 L42 34" stroke="#fff" stroke-width="2.4"/><path d="M50 14 L53 25 L64 23 L55 30 L62 40 L51 35 L45 45 L45 34 L34 34 L43 28 L37 18 L47 24Z" fill="#fff"/>`;
const kart = (x, y, c) => `<g transform="translate(${x} ${y})"><rect width="50" height="28" fill="#E5D2B4"/><path d="M8 28 L20 10 H30 L42 28Z" fill="#8a7a6c"/><rect x="19" y="16" width="12" height="7" rx="2" fill="${c}"/><rect x="17" y="21" width="3" height="4" fill="#1a1210"/><rect x="30" y="21" width="3" height="4" fill="#1a1210"/></g>`;
const four = `${kart(0, 0, O)}${kart(50, 0, '#fff7ea')}${kart(0, 28, D)}${kart(50, 28, T)}<path d="M50 0V56M0 28H100" stroke="#0c0908" stroke-width="1.6"/>`;
const dragon = (x, y) => { const p = 'M0 40 C2 20 14 30 17 16 C19 4 28 1 34 7 L41 8 L34 12 C27 12 26 16 25 22 C23 34 12 34 10 40Z M12 24 L-8 2 L4 5 L6 -7 L14 5 L22 -5 L20 14Z'; return `<path d="${p}" transform="translate(${x + 2.4} ${y + 2.4})" fill="${SH}"/><path d="${p}" transform="translate(${x} ${y})" fill="#FBF3E6" stroke="#d8c6ae" stroke-width=".5"/>`; };
const road = (x, y, s, rot) => `<g transform="translate(${x} ${y}) scale(${s}) rotate(${rot} 40 22)"><path d="M0 46 C26 48 38 42 48 32 C58 23 64 22 82 22 L82 27 C64 27 60 29 51 37 C40 48 26 53 0 51Z" fill="#15100e"/><path d="M0 30 C18 30 28 26 38 16 C48 6 60 0 82 0 L82 22 C64 22 58 23 48 32 C38 42 26 48 0 46Z" fill="#4b4441"/><path d="M0 32.5 C20 32 30 27 39 18 C49 8 60 2.5 82 2.5 M0 43.5 C24 45 36 40 46 30.500 C56 21 63 19.500 82 19.500" fill="none" stroke="#fff" stroke-width=".9"/><g transform="translate(34 14) rotate(-30)"><path d="M-14 9 q-6 -2 -9 3 q7 5 13 1z" fill="#dccab2"/><rect width="19" height="10" rx="3.500" fill="${O}"/><rect x="5" y="1.500" width="8" height="7" rx="2" fill="#2a1c15"/></g></g>`;
const part = (x, y, r, c = '#1c1513') => `<circle cx="${x + .7}" cy="${y + 1.2}" r="${r}" fill="#000" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><ellipse cx="${x - r * .2}" cy="${y - r * .4}" rx="${r * .45}" ry="${r * .22}" fill="#fff" opacity=".35"/>`;
const hover = (x, y, r) => `<circle cx="${x + 4}" cy="${y + 5}" r="${r * 1.05}" fill="#000" opacity=".2"/><circle cx="${x}" cy="${y}" r="${r}" fill="${O}"/><ellipse cx="${x - r * .2}" cy="${y - r * .4}" rx="${r * .5}" ry="${r * .22}" fill="#fff" opacity=".5"/>`;
const plus = (x, y, s) => `<path d="M${x - s} ${y - s / 3}h${s * .667}v${-s * .667}h${s * .667}v${s * .667}h${s * .667}v${s * .667}h${-s * .667}v${s * .667}h${-s * .667}v${-s * .667}h${-s * .667}z" fill="#1c1513"/>`;
const bar = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="#1c1513"/>`;
const pad = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-21 -17 H21 C33 -17 37 9 33 19 C30 26 22 24 17 15 C13 9 9 8 0 8 C-9 8 -13 9 -17 15 C-22 24 -30 26 -33 19 C-37 9 -33 -17 -21 -17Z" fill="#7d2700"/><ellipse cx="-12" cy="-18" rx="4.5" ry="2.6" fill="#7d2700"/><ellipse cx="12" cy="-18" rx="4.5" ry="2.6" fill="#7d2700"/></g>`;
const arc = (cx, y, w, rise, s = 3.6) => `<path d="M${cx - w / 2} ${y} Q${cx} ${y - rise * 2} ${cx + w / 2} ${y}" fill="none" stroke="#000" opacity=".16" stroke-width="${s}" stroke-linecap="round" transform="translate(.8 1.4)"/><path d="M${cx - w / 2} ${y} Q${cx} ${y - rise * 2} ${cx + w / 2} ${y}" fill="none" stroke="${O}" stroke-width="${s}" stroke-linecap="round"/>`;
/** Headline with the marked word: orange, or orange on a dark pill (on orange backgrounds). */
function head(lines, x, y, size, ink, { pill = false, left = false } = {}) {
  const wide = (t) => t.length * size * .56;
  return lines.map((line, i) => {
    const yy = y + i * size * 1.16, [a, m = '', z = ''] = line.split(/[{}]/), full = wide(a + m + z), x0 = left ? x : x - full / 2;
    const box = m && pill ? `<rect x="${x0 + wide(a) - size * .16}" y="${yy - size * .84}" width="${wide(m) + size * .32}" height="${size * 1.1}" rx="${size * .26}" fill="${D}"/>` : '';
    return `${box}<text x="${x0}" y="${yy}" font-size="${size}" fill="${ink}" textLength="${full}" lengthAdjust="spacingAndGlyphs">${a}<tspan fill="${O}">${m}</tspan>${z}</text>`;
  }).join('');
}
const tall = (bg, s) => `<svg class="plan" viewBox="0 0 90 160"><rect width="90" height="160" fill="${bg}"/>${s}</svg>`;
const wide = (bg, s) => `<svg class="plan" viewBox="0 0 160 90"><rect width="160" height="90" fill="${bg}"/>${s}</svg>`;
const rings = (x, y, w, h, n, step) => Array.from({ length: n }, (_, i) => { const g = 3 + i * step; return `<rect x="${x - g}" y="${y - g}" width="${w + 2 * g}" height="${h + 2 * g}" rx="${4 + g}" fill="none" stroke="${SH}" stroke-width="1.3"/><rect x="${x - g - 1}" y="${y - g - 1}" width="${w + 2 * g + 2}" height="${h + 2 * g + 2}" rx="${5 + g}" fill="none" stroke="#FF8A4D" stroke-width=".7"/>`; }).join('');

const P = [
  wide(O, monitor(64, 12, 90, 50, canyon) + dragon(120, 9) + dev('phone', 69, 45, 80, 'controller') + head(['Your phone,', 'your PC', '{gamepad}'], 7, 34, 8.4, D, { pill: true, left: true })),
  tall(W, road(5, 44, .98, 15) + dev('phone', 11, 102, 68, 'racing', { rot: 15 }) + head(['Tilt to {steer}'], 45, 24, 9.6, D)),
  tall(D, `<circle cx="45" cy="146" r="42" fill="${O}"/>` + monitor(15, 44, 60, 34, robots) + `<path d="M45 78V106" stroke="#FFF3E4" stroke-width="1"/>` + dev('phone', 11, 106, 68, 'pressed') + head(['Less {lag},', 'more play'], 45, 20, 10, W)),
  tall(O, monitor(15, 43, 60, 34, four) + [[7, 86], [47, 86], [7, 117], [47, 117]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="36" height="26" fill="${W}"/>` + dev('phone', x + 3, y + 5.8, 30, i % 3 ? 'racing' : 'controller')).join('') + head(['Four phones.', 'One {PC}.'], 45, 20, 10, D, { pill: true })),
  tall(W, dev('phone', 11, 78, 68, 'selected') + part(17, 63, 6) + part(33, 65, 4.6) + part(46, 66, 3.4) + hover(64, 56, 8) + plus(20, 128, 8) + part(40, 128, 7, '#2a211e') + part(40, 128, 4) + part(58, 128, 7, '#2a211e') + part(58, 128, 4) + bar(72, 118, 5, 20) + bar(79, 118, 5, 20) + head(['Build your', 'own {layout}'], 45, 20, 10, D)),
  tall(D, `<path d="M0 45 Q45 35 90 45V160H0Z" fill="${O}"/>` + rings(16, 86, 58, 27, 5, 4.4) + dev('phone', 16, 86, 58, 'racing') + [[6, 60], [14, 53], [83, 58], [76, 51], [8, 140], [84, 138], [45, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#FFB48A"/>`).join('') + head(['Feel the {game}'], 45, 24, 9.6, W)),
  tall(W, arc(45, 70, 22, 5) + arc(45, 60, 38, 8) + arc(45, 50, 56, 11) + `<path d="M45 160V148" stroke="${O}" stroke-width="3.6"/><rect x="42" y="144.500" width="6" height="6" rx="1" fill="${GREY}"/>` + dev('phone', 28.5, 75, 33, 'connect', { up: true }) + head(['Wi-Fi or {USB}'], 45, 24, 9.6, D)),
  tall(O, pad(45, 116, .98) + dev('phone', 11, 56, 68, 'controller') + head(['No extra', '{hardware}'], 45, 20, 10, D, { pill: true })),
];
const TB = [
  wide(O, monitor(6, 12, 88, 49, canyon) + dragon(88, 9) + dev('tablet', 80, 37, 74, 'controller')),
  wide(W, road(92, 22, .8, 10) + dev('tablet', 7, 19, 80, 'racing', { rot: 10 })),
  wide(D, `<circle cx="45" cy="45" r="39" fill="${O}"/>` + `<path d="M80 45H98" stroke="#FFF3E4" stroke-width="1"/>` + dev('tablet', 9, 22, 72, 'pressed') + monitor(98, 27, 54, 36, robots)),
  wide(O, monitor(6, 26, 64, 38, four) + [[78, 8], [118, 8], [78, 48], [118, 48]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="36" height="34" fill="${W}"/>` + dev('tablet', x + 3, y + 7.6, 30, i % 3 ? 'racing' : 'controller')).join('')),
  wide(W, dev('tablet', 37, 18, 86, 'selected') + part(12, 16, 7) + part(26, 18, 5) + part(12, 36, 4) + part(18, 54, 8, '#2a211e') + part(18, 54, 4.6) + bar(8, 72, 22, 6) + hover(140, 18, 9) + plus(141, 46, 9) + part(134, 68, 7, '#2a211e') + part(134, 68, 4) + bar(146, 60, 6, 22)),
  wide(W, `<path d="M0 62 Q30 48 66 60 T160 54 V90 H0Z" fill="#FF7A33"/>` + dev('tablet', 66, 14, 80, 'home') + `<path d="M0 72 Q40 58 80 66 T160 62 V90 H0Z" fill="${O}"/><path d="M0 86 Q20 80 26 74" stroke="${SH}" stroke-width="1.200" fill="none"/><rect x="24" y="70" width="7" height="3.600" rx="1.400" fill="#FFF3E4"/>`),
  wide(W, arc(82, 36, 30, 3, 3.2) + arc(82, 27, 50, 5, 3.2) + arc(82, 17, 72, 6, 3.2) + `<path d="M160 63H121" stroke="${O}" stroke-width="3.2"/><rect x="117" y="60.500" width="7" height="5" rx="1" fill="${GREY}"/>` + dev('tablet', 48, 41, 70, 'connect')),
  wide(O, pad(120, 50, .92) + dev('tablet', 9, 20, 74, 'controller')),
];

// ---------- page ----------
const prompts = { phoneSet: setPrompt('phone', phone), tabletSet: setPrompt('tablet', tablet) };
phone.forEach((s) => { prompts['phone' + s.nr] = onePrompt('phone', s); });
tablet.forEach((s) => { prompts['tablet' + s.nr] = onePrompt('tablet', s); });
fixes.forEach(([, t], i) => { prompts['fix' + i] = t; });
const copy = (id, label, cls = '') => `<button class="copy ${cls}" data-copy="${id}">${label}</button>`;
const marked = (h) => esc(h).replace('{', '<em>').replace('}', '</em>');
const SCREEN = { controller: 'Standard Controller', racing: 'Racing Controller', pressed: 'Standard Controller, one button pressed', selected: 'Layout editor', connect: 'Connect to PC', home: 'Home with the layouts' };
const why = ['People see this one first. Spend the most tries on it.', 'Gyro steering in racing games.', '2.2.0 is quicker than 2.1.3.', 'Up to four players on one PC.', 'The layout editor.', 'Game rumble. The tablet picture shows the big screen instead, because many tablets cannot vibrate.', 'Both ways to connect.', 'Nothing else to buy. The phone is the controller.'];
const cards = phone.map((s, i) => `<article><div class="plans">${P[i]}${TB[i]}</div><div><h3><span>${s.nr}</span>${marked(s.headline)}</h3><p>${why[i]}</p><p class="small">App screen that I put in: ${[...new Set(s.screen)].map((x) => SCREEN[x]).join(' and ')}${s.screen[0] !== tablet[i].screen[0] ? ` (tablet: ${SCREEN[tablet[i].screen[0]]})` : ''}</p><p class="btns">${copy('phone' + s.nr, 'Copy phone picture ' + s.nr, 'lite')}${copy('tablet' + s.nr, 'Copy tablet picture ' + s.nr, 'lite')}</p></div></article>`).join('');
const li = (a) => `<ul>${a.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const LIMITS = [
  ['Google Play: you must', ['2 to 8 phone pictures. Tablets: at least 4, up to 8.', 'JPEG or PNG without transparency, at most 8 MB each.', 'Tall 9:16 or wide 16:9. Phone: each side 320 to 3,840 pixels. Tablet: 1,080 to 7,680 pixels.', 'Never show something the app cannot do.']],
  ['Google Play: advises', ['Show the real app, most of all in the first three pictures.', 'Headline on at most 20% of the picture. No extra words on tablet pictures.', 'Not these words: Best, #1, Top, New, Sale. No prices, no awards, no store badges, no “Download, Install, Play or Try now”.', 'No people and no fingers on the device.', 'Google also advises against pictures of devices. Today’s pictures show one too. Ours is plain and has no brand, so this is a small risk: the listing is not refused for it, but Google may promote it less.']],
  ['Astra', ['Never let it draw our app screen, letters or headlines. It gets small things wrong.', 'No real games, cars, characters, controllers or brands. Do not attach pictures from other people.', 'One change per message.', 'It does not hit sizes exactly. I correct that afterwards.', 'How many pictures you can make depends on your plan. ChatGPT shows when you can go on.', 'Every ChatGPT picture carries an invisible “made with AI” mark. Google’s picture rules do not mention AI pictures.']],
  ['Our own rules', ['No prices and no “free” on the pictures.', 'No other gamepad app or brand by name.', 'No headline that is wrong after the next update.']],
];
const SOURCES = [['Google: pictures for the store page', 'https://support.google.com/googleplay/android-developer/answer/9866151?hl=en'], ['Google: good store pages', 'https://support.google.com/googleplay/android-developer/answer/13393723?hl=en'], ['OpenAI: ChatGPT Images', 'https://help.openai.com/en/articles/11084440-chatgpt-images'], ['OpenAI: how to write picture prompts', 'https://developers.openai.com/api/docs/guides/image-prompting.md'], ['OpenAI: the invisible AI mark', 'https://help.openai.com/en/articles/8912793-provenance-signals-in-content-processed-by-openai-tools']];

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>New store pictures with Astra</title><style>
@font-face{font-family:Space;src:url(data:font/woff2;base64,${b64(UI + '/space-semibold.woff2')});font-weight:600}
@font-face{font-family:Plex;src:url(data:font/woff2;base64,${b64(UI + '/plex-regular.woff2')});font-weight:400}
@font-face{font-family:Plex;src:url(data:font/woff2;base64,${b64(UI + '/plex-semibold.woff2')});font-weight:600}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:${W};color:${D};font:400 17px/1.55 Plex,system-ui,sans-serif}
main{max-width:1060px;margin:0 auto;padding:56px 24px 96px}h1,h2,h3{font-family:Space,system-ui,sans-serif;font-weight:600;line-height:1.1;letter-spacing:-.02em;margin:0}
h1{font-size:clamp(36px,6vw,60px);max-width:13ch}h2{font-size:30px;margin:72px 0 18px}h3{font-size:23px}h3 em{font-style:normal;color:#D94700}.lead{font-size:20px;max-width:58ch;margin:18px 0 0}p{margin:0 0 10px}
.small{font-size:15px;color:#6b5a52}.ba{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:30px}.ba img{width:100%;border-radius:14px;display:block}.ba figcaption{font-size:15px;padding-top:8px;color:#6b5a52}figure{margin:0}
ol.steps{list-style:none;padding:0;margin:0;counter-reset:s}ol.steps li{counter-increment:s;display:grid;grid-template-columns:44px 1fr;gap:14px;padding:14px 0;border-top:1px solid #e0d2c9}ol.steps li:before{content:counter(s);font:600 20px/36px Space,sans-serif;width:36px;height:36px;border-radius:50%;background:${D};color:${W};text-align:center}
code{font:400 15px/1.4 Consolas,monospace;background:#ecdfd7;border-radius:6px;padding:2px 6px;overflow-wrap:anywhere}
.big{display:grid;grid-template-columns:1fr 1fr;gap:16px}.big>div{background:${D};color:${W};border-radius:20px;padding:26px}.big p{color:#cdbeb6}.big h3{font-size:26px;margin-bottom:8px}
button.copy{font:600 16px/1 Plex,sans-serif;border:0;border-radius:12px;padding:15px 20px;background:${O};color:${D};cursor:pointer}button.copy:hover{background:#ff7430}button.copy:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid #2b6cff;outline-offset:2px}button.copy.done,button.copy.lite.done{background:#1f7a3f;color:#fff}
button.copy.lite{background:#ecdfd7;padding:12px 14px;font-size:15px}button.copy.lite:hover{background:#e0cfc4}details{margin-top:14px}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap;font:400 14px/1.5 Consolas,monospace;background:#0f0a09;color:#eadfd9;border-radius:12px;padding:16px;max-height:420px;overflow:auto;margin:10px 0 0}
table{width:100%;border-collapse:collapse}td{padding:12px 12px 12px 0;border-top:1px solid #e0d2c9;vertical-align:middle}td:last-child{width:120px;text-align:right;padding-right:0}td b{display:block}
article{display:grid;grid-template-columns:minmax(0,430px) 1fr;gap:28px;padding:26px 0;border-top:1px solid #e0d2c9;align-items:center}.plans{display:flex;gap:10px;align-items:center;justify-content:flex-start}.plan{display:block;border-radius:8px;box-shadow:0 1px 0 rgba(0,0,0,.08),0 8px 24px rgba(60,30,10,.14);height:auto}.plan[viewBox="0 0 90 160"]{width:27%}.plan[viewBox="0 0 160 90"]{width:70%}article:first-of-type .plan{width:48.500%}
.plan text{font-family:Space,sans-serif;font-weight:600}h3 span{display:inline-block;min-width:1.1em;margin-right:.35em;color:#a08d83}.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.lim{display:grid;grid-template-columns:1fr 1fr;gap:28px 40px}.lim ul{margin:10px 0 0;padding-left:20px}.lim li{margin-bottom:7px}a{color:#A83800}
@media(max-width:760px){.big,.lim,.ba,article{grid-template-columns:1fr}td{display:block;width:auto!important;text-align:left!important;border:0;padding:4px 0}tr{display:block;border-top:1px solid #e0d2c9;padding:10px 0}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style></head><body><svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>@@SYMBOLS@@</defs></svg><main>
<h1>New store pictures with Astra</h1>
<p class="lead">Astra makes the scene. Every phone and tablet screen stays plain green. Afterwards I put the real app screen and the headline in.</p>
<div class="ba"><figure><img alt="A plain phone with a green screen" src="data:image/jpeg;base64,${b64(TMP + '/before.jpg')}"><figcaption>This comes from Astra</figcaption></figure><figure><img alt="The same phone with the real GamepadOS controller on it" src="data:image/jpeg;base64,${b64(TMP + '/after.jpg')}"><figcaption>This is what I make of it, with the real 2.2.0 screen</figcaption></figure></div>
<p style="margin-top:22px;max-width:66ch">Why not let Astra draw the app? It changes small buttons and letters, and Google wants to see the real app. This way the app is always right, and one scene can be used for every language.</p>

<h2>What you do</h2>
<ol class="steps">
<li><div>Open ChatGPT, start a new chat and choose <b>Astra</b>.</div></li>
<li><div>Attach the phone picture: <code>1-attach-in-Astra\\PHONE-reference.png</code></div></li>
<li><div>Copy the phone prompt below, paste it and send it. Astra makes picture 1 only. This can take a few minutes.</div></li>
<li><div>Look at the five points below. If something is wrong, send one fix sentence. One fault at a time.</div></li>
<li><div>When it is good, save it: <b>Download</b> on the PC, <b>Save</b> on the phone. Do not take a screenshot, that makes it smaller. Name it <code>1</code> and put it into <code>2-from-Astra\\phone</code></div></li>
<li><div>Write <code>next</code>. Go on like this until picture 8.</div></li>
<li><div>For the tablet: new chat, attach <code>1-attach-in-Astra\\TABLET-reference.png</code>, paste the tablet prompt, save into <code>2-from-Astra\\tablet</code></div></li>
<li><div>Tell me “pictures ready”. I put in the app screens and headlines, make them 4K and check the Google rules. Then you upload them.</div></li>
</ol>
<p class="small" style="margin-top:14px">If ChatGPT says the limit is reached, wait until the time it shows and write <code>next</code> in the same chat. If the pictures get worse after a while, open a new chat and use the single prompts further down.</p>

<h2>The two prompts</h2>
<div class="big"><div><h3>Phone, 8 pictures</h3><p>Picture 1 is wide, the others are tall, like today.</p>${copy('phoneSet', 'Copy the phone prompt')}<details><summary>Show the text</summary><pre>${esc(prompts.phoneSet)}</pre></details></div>
<div><h3>Tablet, 8 pictures</h3><p>All wide, without words on them.</p>${copy('tabletSet', 'Copy the tablet prompt')}<details><summary>Show the text</summary><pre>${esc(prompts.tabletSet)}</pre></details></div></div>

<h2>Look at each picture before you save it</h2>
<ol class="steps">${checks.map(([a, b]) => `<li><div><b>${esc(a)}</b> ${esc(b)}</div></li>`).join('')}</ol>

<h2>If something is wrong</h2>
<table>${fixes.map(([a, b], i) => `<tr><td><b>${esc(a)}</b><span class="small">${esc(b)}</span></td><td>${copy('fix' + i, 'Copy', 'lite')}</td></tr>`).join('')}</table>

<h2>The 8 pictures</h2>
<p style="max-width:66ch">These are my rough plans, so you can compare. They are not the finished pictures. Use the buttons when you want to make only one picture, in a new chat, with the phone or tablet picture attached.</p>
${cards}

<h2>What is not allowed</h2>
<div class="lim">${LIMITS.map(([t, a]) => `<section><h3>${t}</h3>${li(a)}</section>`).join('')}</div>

<h2>Where this comes from</h2>
${li(SOURCES.map(([t, u]) => `<a href="${u}">${t}</a>`))}
<p class="small">Read on 26 December 2026. I could not try the prompts in Astra myself, so picture 1 is the test.</p>
</main><script>
const P=${JSON.stringify(prompts).replace(/</g, '\\u003c')};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=P[b.dataset.copy];let ok=false;
try{await navigator.clipboard.writeText(t);ok=true}catch{const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity=0;document.body.append(a);a.select();ok=document.execCommand('copy');a.remove()}
const old=b.dataset.label||(b.dataset.label=b.textContent);b.textContent=ok?'Copied':'Please copy by hand';b.classList.toggle('done',ok);setTimeout(()=>{b.textContent=old;b.classList.remove('done')},1600)});
</script></body></html>`;

const symbols = [...used].map((id) => {
  const f = `${TMP}/${id}.jpg`, up = id.startsWith('phone-connect');
  return `<symbol id="s-${id}" viewBox="${up ? '0 0 100 222.1' : id.startsWith('phone') ? '0 0 222.1 100' : '0 0 160 100'}" preserveAspectRatio="none"><image href="data:image/jpeg;base64,${b64(f)}" width="100%" height="100%" preserveAspectRatio="none"/></symbol>`;
}).join('');
fs.writeFileSync(`${OUT}/START-HERE-prompts-for-Astra.html`, html.replace('@@SYMBOLS@@', () => symbols));
fs.writeFileSync(`${OUT}/phone-prompt.txt`, prompts.phoneSet.replace(/\n/g, '\r\n'));
fs.writeFileSync(`${OUT}/tablet-prompt.txt`, prompts.tabletSet.replace(/\n/g, '\r\n'));
for (const d of ['phone', 'tablet']) fs.mkdirSync(`${OUT}/2-from-Astra/${d}`, { recursive: true });
console.log('guide written:', (fs.statSync(`${OUT}/START-HERE-prompts-for-Astra.html`).size / 1024).toFixed(0), 'KB');
