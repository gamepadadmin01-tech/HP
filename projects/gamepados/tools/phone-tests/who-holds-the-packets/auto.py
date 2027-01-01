import subprocess,sys,time,pickle,re,json
from ph import *
from datetime import datetime
SEC=int(sys.argv[1]); N=int(sys.argv[2]); tag=sys.argv[3]
def front(): return 'com.gamepad.client' in sh("dumpsys window | grep mCurrentFocus")
def pad(): return 'GamepadOS touch' in sh("dumpsys window windows | grep -o 'GamepadOS touch' | head -1")
r=subprocess.Popen([sys.executable,'rec.py',str(SEC),tag+'.pkl'],stdout=subprocess.PIPE,text=True); t0=time.time(); time.sleep(4)
assert front(),'not in front'
if not pad(): tap('Play',True); time.sleep(1); print('open',tap('Play Standard Controller')); time.sleep(4)
if not pad() or not front(): r.kill(); raise SystemExit('controller not on screen')
start=sh("date '+%m-%d %H:%M:%S.000'").strip(); seg=[]; shot('s0')
for n in range(N):
    if time.time()-t0>SEC-9: break
    rot=re.search(r"ROTATION_(\d+)",sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'"))[1]
    if not front(): print('left the app'); break
    a=float(sh("cat /proc/uptime").split()[0]); sen=sh("dumpsys sensorservice | grep -A 2 '^game_rotvec.*last'")
    sh("i=0; while [ $i -lt 30 ]; do input tap 397 1005; input swipe 1705 688 1850 688 60; i=$((i+1)); done")
    b=float(sh("cat /proc/uptime").split()[0]); seg.append((rot,a,b,re.findall(r'\) ([-\d., ]+)',sen)))
    if n==1: shot('s1')
    sh("input tap 1613 76"); time.sleep(1.5)
log=sh(f"logcat -d -v time -T '{start}' -s MIUIInput:I",60); ev=[(int(m[2]),m[1]) for m in re.finditer(r"ViewRootImpl windowName 'GamepadOS touch.*?action=(ACTION_\w+).*?eventTime=(\d+)",log)]
print(r.communicate()[0]); json.dump(dict(seg=seg,ev=ev),open(tag+'.json','w')); print('segments',[(s[0],round(s[2]-s[1],1)) for s in seg],'events',len(ev)); print(seg[:2])
