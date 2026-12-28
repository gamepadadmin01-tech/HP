"""Verify the exported master and create phone-size review strips from decoded frames."""
from pathlib import Path
import subprocess as sp,cv2 as cv, numpy as np,json,os,csv
from fractions import Fraction
os.chdir(Path(__file__).resolve().parent)
name='Loopi-One-more-Reel-60fps.mp4'
r=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,avg_frame_rate,duration,width,height,nb_frames,channels,sample_rate,pix_fmt,color_space','-of','json',name]))
print(r)
v,a=r['streams']
assert (v['width'],v['height'],int(v['nb_frames']),Fraction(v['avg_frame_rate']))==(1080,1920,2400,60)
assert float(v['duration'])==float(a['duration'])==40.
out=Path('check');out.mkdir(exist_ok=True)
(out/'media.json').write_text(json.dumps(r,indent=2))
samples=[58,138,296,414,501,599,712,815,965,1092,1174,1241,1392,1512,1604,1701,1801,1972,2129,2306]
strips=[v+j for v in (636,756,876,996,1326,1452) for j in (-1,9,17,25,31,54)]
imgs={}
film=cv.VideoCapture(name);cv.setNumThreads(2)
for f in range(2400):
    assert film.grab(),f
    if f in samples+strips:
        ok,im=film.retrieve()
        assert ok
        imgs[f]=cv.resize(im,(360,640),interpolation=cv.INTER_AREA)
assert not film.grab()
film.release()
def grid(ids,w,cols,fn):
    z=[cv.resize(imgs[i],(w,w*16//9),interpolation=cv.INTER_AREA) for i in ids]
    cv.imwrite(str(out/fn),np.vstack([np.hstack(z[i:i+cols]) for i in range(0,len(z),cols)]),[1,96])
grid(samples,252,4,'story.jpg')
grid(strips,162,6,'swipes.jpg')
print('Verified 2400 frames')
for n in [414,599,815,1392,1604,1801,2306]:
    cv.imwrite(str(out/f'phone-{n}.jpg'),imgs[n],[1,96])

