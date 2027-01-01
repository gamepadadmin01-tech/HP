# the real app against the 2.4.3 test server, no game: LB held (steady stream), then the same with vibration like F1, then again without
import ctypes,sys,time,re,os,random,subprocess
from ph import *
P=int(sys.argv[1]) if len(sys.argv)>1 else 60
def front(): return 'com.gamepad.client' in sh("dumpsys window | grep mCurrentFocus")
def pad(): return 'GamepadOS touch' in sh("dumpsys window windows | grep -o 'GamepadOS touch' | head -1")
if 'isKeyguardShowing=true' in sh("dumpsys window | grep isKeyguardShowing"): raise SystemExit('LOCKED')
g=subprocess.run(['tasklist'],capture_output=True,text=True).stdout
if re.search(r'^F1_',g,re.M): raise SystemExit('a game is running: no test presses')
sh("am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.gamepad.client/.MainActivity"); time.sleep(6); n=nodes(); print([t[:40] for t,_,_ in n][2:8])
if not any('onnected' in t and 'No PC' not in t for t,_,_ in n): raise SystemExit('not connected')
print(tap('Play Standard Controller')); time.sleep(4)
if not (front() and pad()): raise SystemExit('controller not on screen')
class V(ctypes.Structure): _fields_=[('l',ctypes.c_ushort),('r',ctypes.c_ushort)]
x=ctypes.windll.xinput1_4; b=ctypes.create_string_buffer(16); slot=next((i for i in range(4) if x.XInputGetState(i,b)==0),None); print('virtual pad in slot',slot)
LOG=os.path.join(os.environ['LOCALAPPDATA'],'GamepadServer','test-logs','server.log')
def blocks():
    L=open(LOG,encoding='utf-8',errors='replace').read().splitlines(); s=max(i for i,l in enumerate(L) if re.search(r'started 20\d\d',l)); out=[]
    for i in range(s,len(L)):
        if L[i].startswith('sessions='):
            j=' '.join(L[i:i+3]); k=re.search(r' ok=(\d+)',j); d=re.search(r'drained: avg=([\d.]+) max=(\d+)',j); gp=re.search(r'longest=(\d+)',j); out.append((int(k[1]) if k else 0,float(d[1]) if d else None,int(gp[1]) if gp else None))
    return out
start=sh("date '+%m-%d %H:%M:%S.000'").strip()
for name,shake in (('held, no vibration',0),('held, vibration like F1',1),('held again, no vibration',0)):
    if not front(): raise SystemExit('left the app')
    k=len(blocks()); h=subprocess.Popen(A+["shell",f"input swipe 213 250 214 250 {P*1000}"]); e=time.time()+P
    while time.time()<e:
        if shake and slot is not None:
            u=e-time.time(); hit=random.random()<.02; x.XInputSetState(slot,ctypes.byref(V(60000 if hit else 9000+random.randrange(2500),40000 if hit else 7000))); time.sleep(.016)
        else: time.sleep(.2)
    if slot is not None: x.XInputSetState(slot,ctypes.byref(V(0,0)))
    h.wait(); B=blocks()[k:]; r=[(a[0]-p[0],a[1],a[2]) for p,a in zip(B,B[1:])]; w=[y for y in r if y[0]>=350 and y[1]]
    print(f"{name}: {len(w)} blocks of 5 s, SLOW {sum(y[1]>=2.5 for y in w)} | waiting",[y[1] for y in w],'| longest gap ms',[y[2] for y in w])
L=sh(f"logcat -d -v time -T '{start}'",60); print('vibrations started on the phone:',len(re.findall(r'Starting vibrate for vibration',L)),'| lost connection lines:',len(re.findall('No reply from',L)),'| crash:',len(re.findall(r'FATAL EXCEPTION.*',L)))
shot('a243'); sh("input keyevent 4")
