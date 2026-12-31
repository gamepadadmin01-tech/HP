"""Watches GamepadOS on a real phone while a PERSON turns the phone, and says whether the app survived.

Why: 2.2.0 and 2.2.1 closed on Samsung phones when the screen changed with a controller open (31 Dec 2026). No test of ours
turned the phone, and none ran on a Samsung.

    python tools/phone-turn-test.py [seconds]          default 60

Before: phone connected with adb, unlocked, auto-rotate on, GamepadOS open with a CONTROLLER on screen.
During: turn the phone to the other landscape side and back, about 10 times; then dark mode on and off from quick settings.
The script only looks: it presses nothing and changes no setting.
Passed = at least 6 turns, 0 deaths, and the fast-touch window in the state this phone must have (never on a Samsung).
"""
import re, subprocess, sys, time

ADB = r"D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe"
APP = "com.gamepad.client"


def adb(*a):
    return subprocess.run([ADB, *a], capture_output=True, text=True, timeout=15, encoding="utf-8", errors="replace").stdout.replace("\r", "")


up = [l.split()[0] for l in adb("devices").splitlines()[1:] if l.strip().endswith("device")]
if not up: sys.exit("No phone connected. Turn on Wireless debugging (or plug in the cable).")
sh = lambda cmd: adb("-s", up[0], "shell", cmd)


def look():
    """(process id, rotation 0-3 or '', fast-touch window there)"""
    out = sh(f"echo P=$(pidof {APP}); dumpsys window displays | grep -m1 -oE 'mCurrentRotation=[A-Z_0-9]+|mRotation=[0-9]'; "
             "dumpsys window windows | grep -m1 -o 'GamepadOS touch'")
    turn = re.search(r"mCurrentRotation=(\S+)|mRotation=(\d)", out)
    return re.search(r"P=(\d*)", out).group(1), (turn.group(1) or turn.group(2)) if turn else "", "GamepadOS touch" in out


def why():
    """Why the app ended last, as Android remembers it: (closed by the person, words)"""
    out = sh(f"dumpsys activity exit-info {APP}")
    for part in out.split("ApplicationExitInfo #")[1:]:
        if f"process={APP} " not in part: continue                      # the web page's helper process, not the app
        text = re.search(r"reason=\d+ \([^)]*\)", part), re.search(r"description=(.*?) state=", part)
        words = " ".join(m.group(m.lastindex or 0) for m in text if m)
        return bool(re.search(r"SwipeUpClean|remove task|USER REQUESTED", words)), words
    return False, "no record"


maker = sh("getprop ro.product.manufacturer").strip(); model = sh("getprop ro.product.model").strip()
code = re.search(r"versionCode=(\d+)", sh(f"dumpsys package {APP} | grep -m1 versionCode"))
seconds = int(sys.argv[1]) if len(sys.argv) > 1 else 60
pid, turn, window = look()
if not pid: sys.exit("GamepadOS is not open. Open a controller and try again.")
print(f"{maker} {model}, code {code.group(1) if code else '?'}: {seconds} s, start turning the phone now", flush=True)
turns = deaths = 0; seen = window; end = time.time() + seconds
while time.time() < end:
    now, side, there = look()
    if now != pid:
        if pid:                                                          # it ended; coming back is not a second death
            mine, words = why(); deaths += not mine
            print(f"  the app {'was closed by hand' if mine else 'DIED'}: {words}", flush=True)
        pid = now
    if side and turn and side != turn: turns += 1
    turn = side or turn; seen |= there
    time.sleep(.3)
samsung = maker.lower() == "samsung"
problems = []
if deaths: problems.append(f"{deaths} deaths")
if turns < 6: problems.append(f"only {turns} turns seen, 6 needed")
if samsung and seen: problems.append("the fast-touch window is on, but this is a Samsung")
if not samsung and not seen: problems.append("the fast-touch window never came up (server switch? crashed before? no controller open?)")
print(f"{turns} turns, {deaths} deaths, fast-touch window {'on' if seen else 'off'}: " + ("PASSED" if not problems else "NOT PASSED: " + "; ".join(problems)))
print("Now read the crash records too: adb shell dumpsys activity exit-info " + APP)
sys.exit(1 if problems else 0)
