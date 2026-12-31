from ph import *
W="dumpsys window windows | grep -o 'GamepadOS touch' | head -1"
START="am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.gamepad.client/.MainActivity >/dev/null 2>&1"
pid=sh("pidof com.gamepad.client").strip(); mem=lambda:int(re.search(r"TOTAL PSS:\s+(\d+)",sh("dumpsys meminfo com.gamepad.client"))[1])//1024
m=[mem()]; end=time.time()+300; n=opened=missing=0
while time.time()<end:
    n+=1
    if not sh(W).strip(): missing+=1; shot(f"missing{missing}"); print("no touch layer in round",n); break
    sh("""for b in '213 250' '570 254' '397 560' '176 783' '620 783' '397 1005' '1097 250' '1347 250' '1595 250' '1127 520' '1127 870' '2168 700' '2520 700'; do input tap $b; done
input swipe 1705 688 1850 600 250; input swipe 1705 688 1560 780 200; input swipe 2168 900 2168 300 300; input swipe 2520 900 2520 300 300""")
    k=n%4
    if k==0: sh(f"input keyevent 3; sleep 0.{n%8+1}; {START}; sleep 1.5")
    elif k==1: sh("cmd statusbar expand-notifications; sleep 0.8; cmd statusbar collapse; sleep 1.2")
    elif k==2: sh("input keyevent 187; sleep 0.8; "+START+"; sleep 1.5")
    else:
        sh("input tap 105 47; sleep 2.2"); r=sh("dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'")
        if "ROTATION_0" not in r: print("BACK did not close, round",n,r); shot("back"); break
        sh("input tap 320 775; sleep 3.2"); opened+=1
    if n%10==0: m.append(mem())
print("rounds",n,"controller reopened",opened,"memory MB",m); print("process",pid,"->",sh("pidof com.gamepad.client").strip())
print(sh("dumpsys activity exit-info com.gamepad.client | grep -E 'reason=(4|5|6) '") or "no crash or freeze records"); shot("soak")
print(sh("logcat -d -b crash -t 200 | grep -c 'com.gamepad.client'").strip(),"lines in the crash log")
