# Logo ideas for the PC program (2026-12). Writes A/B/C .svg and overview.html.
D, O, W = '#1b1210', '#ff5500', '#fff5ee'
def tile(bg, body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="{bg}"/>{body}</svg>'
def r(x, y, w, h, rx, f): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}"/>'
def screen(f, stand=True): return r(76, 98, 360, 252, 40, f) + ((r(226, 340, 60, 50, 0, f) + r(160, 382, 192, 36, 18, f)) if stand else '')
A = tile(D, screen(W) + ''.join(r(x, y, 104, 76, 18, c) for x, y, c in [(140,140,D),(268,140,D),(140,232,D),(268,232,O)]))
B = tile(O, r(64, 104, 340, 240, 38, W) + r(196, 334, 60, 52, 0, W) + r(136, 378, 180, 34, 17, W)
         + r(298, 184, 172, 260, 46, O) + r(322, 208, 124, 212, 28, D) + r(362, 380, 44, 12, 6, W))
C = tile(D, screen(O) + r(128, 146, 256, 60, 30, D) + '<circle cx="354" cy="176" r="22" fill="%s"/>' % W
         + r(128, 240, 256, 60, 30, D) + '<circle cx="158" cy="270" r="22" fill="%s"/>' % W)
info = {'A': (A, 'One screen, all apps'), 'B': (B, 'Phone and PC together'), 'C': (C, 'Control switches')}
cards = ''
for k, (s, t) in info.items():
    open(k + '.svg', 'w', encoding='utf-8').write(s)
    im = lambda n: f'<img src="{k}.svg" width="{n}" height="{n}">'
    cards += f'<div class="c"><h2>{k}</h2>{im(300)}<p>{t}</p><div class="b l">{im(48)}{im(32)}{im(24)}{im(16)}</div><div class="b d">{im(48)}{im(32)}{im(24)}{im(16)}</div></div>'
open('overview.html', 'w', encoding='utf-8').write('<meta charset="utf-8"><style>body{margin:0;background:#f4f1ee;font-family:Segoe UI;display:flex;justify-content:center;gap:50px;padding:36px}.c{text-align:center;width:340px}h2{font-size:34px;margin:0 0 14px}p{font-size:22px}.b{display:flex;gap:24px;align-items:center;justify-content:center;height:78px;border-radius:14px;margin-top:12px}.l{background:#fff}.d{background:#202020}</style>' + cards)
