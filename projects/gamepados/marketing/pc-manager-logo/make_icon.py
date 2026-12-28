# Final icon from idea B: app_icon.png (256), app_icon-1024.png, app_icon.ico. Small sizes use a simpler drawing.
import subprocess, os, sys
from PIL import Image
D, O, W = '#1b1210', '#ff5500', '#fff5ee'
r = lambda x, y, w, h, rx, f: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}"/>'
svg = lambda b: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="{O}"/>{b}</svg>'
big = open('B.svg', encoding='utf-8').read()
small = svg(r(48, 96, 368, 256, 32, W) + r(128, 384, 160, 48, 0, W) + r(256, 160, 224, 320, 48, O) + r(288, 192, 160, 256, 32, D))
open('B-small.svg', 'w', encoding='utf-8').write(small)
tmp = sys.argv[1]
def render(s, name):
    h = os.path.join(tmp, name + '.html'); p = os.path.join(tmp, name + '.png')
    open(h, 'w', encoding='utf-8').write('<style>body{margin:0}svg{display:block;width:1024px;height:1024px}</style>' + s)
    subprocess.run([r'C:\Program Files\Google\Chrome\Application\chrome.exe', '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
        '--user-data-dir=' + os.path.join(tmp, 'chr'), '--window-size=1024,1024', '--screenshot=' + p, 'file:///' + h.replace('\\', '/')], check=True, capture_output=True)
    return Image.open(p).convert('RGBA')
b, s = render(big, 'big'), render(small, 'small')
b.save('app_icon-1024.png'); b.resize((256, 256), Image.LANCZOS).save('app_icon.png')
sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
ims = [(s if n <= 24 else b).resize((n, n), Image.LANCZOS) for n in sizes]
ims[-1].save('app_icon.ico', sizes=[(n, n) for n in sizes], append_images=ims[:-1])
sheet = Image.new('RGB', (900, 420), '#ffffff'); sheet.paste('#202020', (0, 210, 900, 420))
for row in (0, 210):
    x = 20
    for n, z in ((16, 6), (24, 5), (32, 4), (48, 3), (128, 1)):
        im = ims[sizes.index(n)].resize((n*z, n*z), Image.NEAREST); sheet.paste(im, (x, row + 40), im); x += n*z + 34
sheet.save('small-sizes-check.png'); print(Image.open('app_icon.ico').info['sizes'], b.getpixel((2, 2)))
