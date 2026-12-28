from pathlib import Path
import cv2,sys,os
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
sys.dont_write_bytecode=True
from hero import RANGES
shots=[]
total=0
for a,b in RANGES:
    prev=None
    diffs={}
    for n in range(a,b+1):
        p=root/'hero'/f'{n}.jpg'
        assert p.exists(),n
        with Image.open(p) as im:
            assert im.size==(1080,1920),n
        cur=cv2.imread(str(p),cv2.IMREAD_REDUCED_COLOR_4)
        assert np.std(cur)>12,n
        if prev is not None: diffs[n]=np.abs(prev.astype(float)-cur).mean()
        prev=cur
        total+=1
    print(a,b,len(diffs)+1,'frames',sorted([(round(float(v),2),k) for k,v in diffs.items()],reverse=True)[:4])
print('Verified',total,'files')
for n in [0,26,52,84,109,132,157,181,192,209,1140,1162,1197,1216,1220,1226,1249,1288,1920,1955,1976,2006,2043,2069,2093,2115,2137,2161,2275,2399]:
    im=cv2.imread(str(root/'hero'/f'{n}.jpg'),cv2.IMREAD_REDUCED_COLOR_4)
    im=cv2.resize(im,(225,400),interpolation=cv2.INTER_AREA)
    cv2.putText(im,str(n),(9,25),cv2.FONT_HERSHEY_SIMPLEX,.68,(0,0,0),3,cv2.LINE_AA)
    cv2.putText(im,str(n),(9,25),cv2.FONT_HERSHEY_SIMPLEX,.68,(255,254,252),1,cv2.LINE_AA)
    shots.append(im)
cv2.imwrite(str(root/'hero_src'/'final.jpg'),np.vstack([np.hstack(shots[j:j+6]) for j in range(0,len(shots),6)]),[cv2.IMWRITE_JPEG_QUALITY,95])


