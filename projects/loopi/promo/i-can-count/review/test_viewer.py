"""Exercise the offline HTML in an isolated headless Chromium session."""
import tempfile,subprocess as sp, time
from pathlib import Path
root=Path(__file__).resolve().parent.parent
viewer=(root/'Edit-review.html').read_text('utf-8')
with tempfile.TemporaryDirectory(dir=root/'review',ignore_cleanup_errors=True) as tmp:
    f=root/'review'/'test-local.html'
    f.write_text(viewer.replace('<head>','<head>').replace('<title>', '<base href="../"><title>').replace('</body>','').replace('</html>',"""<script>
    let normal=()=>{let z=[];for(const f of [0,33,136,408,623,884,1258,1612,1679]){seek(f);z.push([n,menu.selectedIndex,el('rt').textContent])}
    seek(747);el('next').click();el('ahead').click();el('back').click();
    el('mute').click();el('speed').value='.25';el('speed').onchange();
    let ok=left.videoWidth===1080&&right.videoHeight===1920&&n===748&&right.muted&&right.playbackRate===.25;
    document.title='Test '+String(ok)+' '+left.videoWidth+' '+right.videoHeight+' '+n+' '+z.length;seek(1144)};
    let loaded=()=>{if(left.readyState>0&&right.readyState>0){normal()}};
    left.addEventListener('loadedmetadata',loaded);right.addEventListener('loadedmetadata',loaded);loaded();
    </script></html>"""),encoding='utf-8')
    chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
    try:
        p=sp.run([chrome,'--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--mute-audio','--user-data-dir='+tmp,'--window-size=1280,830','--hide-scrollbars','--virtual-time-budget=5500','--screenshot='+str(root/'review'/'screen.png'),'--dump-dom',f.as_uri()],capture_output=True,timeout=35)
        print(p.returncode,p.stdout.decode('utf-8','replace').split('<title>')[1].split('</title>')[0])
        print(p.stderr.decode('utf8','replace')[-450:])
    finally:
        f.unlink(missing_ok=True)
