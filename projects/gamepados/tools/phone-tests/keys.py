from ph import *
import subprocess, ast
PAD="dumpsys window windows | grep -o 'GamepadOS touch' | head -1"; FOC="dumpsys window | grep mCurrentFocus"
def guard():
    if not sh(PAD).strip() or 'com.gamepad.client' not in sh(FOC): raise SystemExit("STOP: controller not on screen")
srv=subprocess.Popen([sys.executable,"standin.py","62","38-46"],stdout=subprocess.PIPE,text=True); t0=time.time(); T=lambda:round(time.time()-t0,2)
sh("am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.gamepad.client/.MainActivity >/dev/null 2>&1"); time.sleep(3)
n=nodes(); print([t for t,b,c in n][2:5])
if not any(t.startswith('Play Standard Controller') for t,_,_ in n) or 'com.gamepad.client' not in sh(FOC): raise SystemExit("not on Home")
sh("input tap 320 775"); time.sleep(4.5); guard(); print("pad",T())
names=dict(LB='213 250',RB='570 254',Y='397 560',X='176 783',B='620 783',A='397 1005',view='1097 250',home='1347 250',menu='1595 250',up='1127 520',down='1127 870',left='950 696',right='1300 696')
marks=[]
for k,p in names.items(): marks.append((k,time.time()-t0)); sh(f"input swipe {p} {p} 150; sleep 0.15")
guard()
for k,c in (("LT","2168 900 2168 300 400"),("RT","2520 900 2520 300 400"),("stick right","1705 688 1900 688 400"),("stick up","1705 688 1705 490 400")): marks.append((k,time.time()-t0)); sh(f"input swipe {c}; sleep 0.2")
print("keys done",T()); shot("pad")
while T()<43: time.sleep(.5)
shot("mute"); out=srv.communicate()[0]; print(out); shot("after")
L=[ast.literal_eval(l) for l in open('standin.log')]; marks.append(("end",marks[-1][1]+1.2))
for (k,a),(_,b) in zip(marks,marks[1:]):
    w=[x for x in L if a<=x[0]<b]; bits=sorted({hex(x[1]) for x in w if x[1]}); print(f"{k:12} buttons {bits} LT {max([x[2] for x in w] or [0])} RT {max([x[3] for x in w] or [0])} LX {min([x[4] for x in w] or [128])}-{max([x[4] for x in w] or [128])} LY {min([x[5] for x in w] or [128])}-{max([x[5] for x in w] or [128])}")
