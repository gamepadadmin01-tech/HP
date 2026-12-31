from ph import *
ROT="dumpsys window displays | grep -m1 -oE 'mCurrentRotation=ROTATION_[0-9]+'"
p=sh("pidof com.gamepad.client").strip(); a=sh(ROT).strip()
sh("i=0; while [ $i -lt 41 ]; do input tap 1613 76; input tap 390 560; sleep 0.$((i%6+1)); i=$((i+1)); done",120); time.sleep(2)
b=sh(ROT).strip(); print(a,"-> 41 turns ->",b,"process",p,sh("pidof com.gamepad.client").strip(),sh("dumpsys window windows | grep -o 'GamepadOS touch' | head -1").strip())
sh("input keyevent 3; sleep 1; am force-stop com.gamepad.client; am start -n com.gamepad.client/.MainActivity; sleep 7; input tap 320 775; sleep 6"); print("after a fresh start:",sh(ROT).strip()); shot("fresh")
print(sh("dumpsys activity exit-info com.gamepad.client | grep -E 'reason=(4|5|6) '") or "no crash records")
if "270" in sh(ROT): sh("input tap 1613 76"); time.sleep(1.5)
print("left at",sh(ROT).strip())
