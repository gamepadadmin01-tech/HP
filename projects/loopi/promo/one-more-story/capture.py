"""Record the Android web assets with an isolated local demo state."""
import os,subprocess,shutil,tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parent
os.chdir(root)
assets=root.parent.parent/'app/src/main/assets'
chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
def grab(id):
    with tempfile.TemporaryDirectory(dir=root,ignore_cleanup_errors=True) as d:
        p=Path(d)
        shutil.copytree(assets,p/'assets')
        view=p/'assets'
        with (view/'main.js').open('a',encoding='utf8') as f:
            f.write('''
s.planSet=true;s.counts.fill(0);s.minutes=420;s.limit=5;s.mask=1;s.enabled=true;s.whole=false;s.locked=false;s.locks=0;s.status='ready'
draft={whole:false,limit:5,minutes:420,position:0,mask:1,more:false,schedule:false}
tourReplay=true
'''+(('tour=0;s.locked=true;s.locks=1;s.status="on";s.counts[0]=7;draw();$(".pill").textContent=statusName();$(".pill").classList.add("active");') if id=='nap' else ('tour=3;draw();' if id=='review' else 'tour=2;draw();')))
        with (view/'plan.css').open('a',encoding='utf8') as f:
            f.write('body {background:#ccc3ff!important}#shell{margin:38px 0 0 0!important;width:360px!important;height:710px!important;overflow:hidden!important} ::-webkit-scrollbar{display:none} html,body{overflow:hidden!important} *{animation:none!important;transition:none!important}')
        dest=str(root/(id+'.png'))
        cmd=[chrome,'--headless','--disable-gpu','--no-first-run','--disable-extensions','--disable-background-networking','--no-default-browser-check','--user-data-dir='+str(p/'profile'),'--window-size=520,780','--force-device-scale-factor=3','--hide-scrollbars','--virtual-time-budget=1800','--screenshot='+dest,(view/'index.html').as_uri()]
        a=subprocess.run(cmd,capture_output=True,timeout=30)
        if a.returncode:print(a.stderr)
        im=Image.open(dest).convert('RGB')
        print(id,im.size)
        im=im.crop((0,0,1080,2340))
        template=Image.open('../night-shift/home.png')
        im.paste(template.crop((0,0,1080,116)),(0,0))
        dr=ImageDraw.Draw(im)
        dr.rectangle((0,53,234,135),fill=template.getpixel((18,70)))
        dr.text((124,96),'11:59' if id!='nap' else '12:00',fill='#291a3b',font=ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',39),anchor='mm')
        dr.ellipse((513,76,567,130),fill='#100e16')
        dr.rounded_rectangle((382,2290,698,2304),9,fill='#211739')
        im.save(dest)
with ThreadPoolExecutor(3) as pool:list(pool.map(grab,['plan','review','nap']))
cv2.imwrite('captures.jpg',np.hstack([cv2.resize(cv2.imread(p+'.png'),(360,780),interpolation=3) for p in ['plan','review','nap']]))
