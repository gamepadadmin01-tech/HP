from ph import *
import statistics as st, collections
from datetime import datetime
RE=re.compile(r"^(\d\d-\d\d \d\d:\d\d:\d\d\.\d+).*ViewRootImpl windowName '([^']*)'.*action=(ACTION_\w+).*phoneEventTime=(\d+)")
res=collections.defaultdict(list); wins=collections.Counter(); pid=sh("pidof com.gamepad.client").strip()
for n in range(8):
    time.sleep(1.2)
    r=re.search(r"ROTATION_(\d+)",sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'"))[1]
    t0=sh("date '+%m-%d %H:%M:%S.000'").strip()
    sh("i=0; while [ $i -lt 14 ]; do input tap 390 560; input swipe 1700 690 1800 690 60; i=$((i+1)); done")
    for l in sh(f"logcat -d -v time -T '{t0}' -s MIUIInput:I").splitlines():
        m=RE.search(l)
        if m and 'MOVE' not in m[3]:
            got=datetime.strptime(f"{datetime.now().year}-{m[1]}","%Y-%m-%d %H:%M:%S.%f").timestamp()*1000; res[r].append(got-int(m[4])); wins[(r,m[2])]+=1
    if n in (0,1): shot("side"+r)
    sh("input tap 1613 76")
for r,v in sorted(res.items()):
    v.sort(); print("ROTATION_"+r, "camera LEFT" if r=="90" else "camera RIGHT", f"n={len(v)} typical {st.median(v):.1f} p95 {v[int(len(v)*.95)]:.1f} worst {v[-1]:.1f} ms")
print(dict(wins)); print("same process:",pid,sh("pidof com.gamepad.client").strip()); print(sh("dumpsys activity exit-info com.gamepad.client | grep -E 'reason=(4|5|6) '") or "no crash records")
