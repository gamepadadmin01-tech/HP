"""Person cut-out (white = person) for every frame of a folder.  python cutout.py <in dir> <out dir> [part] [parts]"""
import sys, glob, os
os.environ.setdefault("U2NET_HOME", r"E:\Anekbit-Studio\tools\models")
from PIL import Image
from rembg import new_session, remove
src, dst = sys.argv[1:3]; k, n = (int(x) for x in (sys.argv[3:5] or (0, 1))); s = new_session("u2net_human_seg")
for f in sorted(glob.glob(src + "/*.jpg"))[k::n]:
    o = os.path.join(dst, os.path.basename(f)[:-4] + ".png")
    if not os.path.exists(o): remove(Image.open(f).resize((1920, 1080), Image.LANCZOS), session=s, only_mask=True, post_process_mask=False).save(o)
