"""Render from inside this folder using Python, Node and ffmpeg. Run npm ci first."""
from subprocess import Popen,run
from pathlib import Path
import sys
base=Path(__file__).resolve().parent
def render():
    run(['node','reel.cjs','cover'],cwd=base,check=True)
    with Popen(['node','reel.cjs','movie','60'],cwd=base,stdout=-1) as art:
        run(['ffmpeg','-nostdin','-v','warning','-y','-f','rawvideo','-pix_fmt','rgba','-r','60','-s','1080x1920','-i','pipe:0','-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-an','-c:v','libx264','-threads','6','-crf','15','-preset','veryfast','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-g','120','-movflags','faststart','picture-v2.mp4'],cwd=base,stdin=art.stdout,check=True)
        if art.wait(): raise RuntimeError('Animation did not complete')
if __name__=='__main__':
    render()

