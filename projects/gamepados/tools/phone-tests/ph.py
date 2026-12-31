import subprocess,re,sys,time,os,tempfile
ADB=r"D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe"
_up=[l.split()[0] for l in subprocess.run([ADB,"devices"],capture_output=True,text=True).stdout.splitlines()[1:] if l.strip().endswith("device")]
if not _up: raise SystemExit("No phone connected.")
A=[ADB,"-s",_up[0]]
def sh(c,t=40): return subprocess.run(A+["shell",c],capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=t).stdout
def nodes():
    x=sh("uiautomator dump /data/local/tmp/u.xml >/dev/null 2>&1; cat /data/local/tmp/u.xml")
    out=[]
    for m in re.finditer(r'<node [^>]*>',x):
        g=lambda k:(re.search(k+r'="([^"]*)"',m[0]) or [0,''])[1]
        t=(g('text')+' '+g('content-desc')).strip(); b=list(map(int,re.findall(r'\d+',g('bounds'))))
        if t and len(b)==4: out.append((t,b,g('checked')))
    return out
def tap(name,exact=False):
    for t,b,c in nodes():
        if (t==name if exact else name.lower() in t.lower()):
            sh(f"input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}"); return t,b
    return None
def shot(f):
    open(os.path.join(tempfile.gettempdir(),f+'.png'),'wb').write(subprocess.run(A+["exec-out","screencap","-p"],capture_output=True).stdout)
if __name__=='__main__':
    for a in sys.argv[1:]:
        if a=='ls': print(*[f"{t[:60]} {b} {c}" for t,b,c in nodes()],sep='\n')
        elif a.startswith('='): shot(a[1:])
        elif a.startswith('+'): time.sleep(float(a[1:]))
        else: print('tap',a,tap(a))
