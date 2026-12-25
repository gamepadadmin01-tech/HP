"""Leaves GamepadOS and comes back, again and again, on a real phone, and says whether the app survived.

Why: code 85/86 crashed when the app was left with a controller open (2026-12-24). It needs an unlucky moment, so one try by
hand proves nothing. This tries about 30 different moments in a minute.

    python tools/phone-leave-return.py [times] [--only home|shade|recents]

Before: phone connected with adb, UNLOCKED, GamepadOS open with a CONTROLLER on screen. It never touches the pad (no taps), so
nothing is pressed on the PC. It presses Home, opens the notification shade or the recent apps, and starts the app again.
"""
import re, subprocess, sys, time

ADB = r"D:\AKHIL\HP\toolchain\android-sdk\platform-tools\adb.exe"
APP = "com.gamepad.client"
START = f"am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n {APP}/.MainActivity"
# How long the pad has been back on screen when it is left again. The touch window comes up 0.7 s after the return.
STAYS = [0.15, 0.4, 0.65, 0.72, 0.8, 0.9, 1.1, 1.5]
WAYS = {
    "home": ("input keyevent KEYCODE_HOME", START),
    "shade": ("cmd statusbar expand-notifications", "cmd statusbar collapse"),
    "recents": ("input keyevent KEYCODE_APP_SWITCH", START),
}


def sh(cmd, timeout=15):
    return subprocess.run([ADB, "-s", SERIAL, "shell", cmd], capture_output=True, text=True, timeout=timeout,
                          encoding="utf-8", errors="replace").stdout.replace("\r", "")


def serial():
    out = subprocess.run([ADB, "devices"], capture_output=True, text=True, timeout=15).stdout.splitlines()[1:]
    up = [l.split()[0] for l in out if l.strip().endswith("device")]
    if not up: sys.exit("No phone connected. Turn on Wireless debugging (or plug in the cable).")
    return up[0]


def pid(): return sh(f"pidof {APP}").strip()


def touch_window(): return "GamepadOS touch" in sh("dumpsys window windows | grep -o 'GamepadOS touch' | head -1")


def crashes():
    """When the app crashed, as Android remembers it (it keeps the last 16 endings)."""
    out, found, when = sh(f"dumpsys activity exit-info {APP}"), [], ""
    for line in out.splitlines():
        m = re.search(r"timestamp=(\S+ \S+)", line)
        if m: when = m.group(1)
        if re.search(r"reason=(4|5|6) ", line): found.append(when + " " + re.search(r"reason=\d+ \(([^)]*\)?)\)", line).group(1))
    return found


SERIAL = serial()
args = [a for a in sys.argv[1:] if not a.startswith("--")]
times = int(args[0]) if args else 30
ways = [sys.argv[sys.argv.index("--only") + 1]] if "--only" in sys.argv else ["home", "home", "shade", "recents"]

if "isKeyguardShowing=true" in sh("dumpsys window | grep isKeyguardShowing"): sys.exit("The phone is locked. Unlock it, open a controller, and try again.")
version = re.search(r"versionCode=(\d+)[\s\S]*?versionName=(\S+)", sh(f"dumpsys package {APP} | grep -E 'versionCode|versionName'"))
before, first = set(crashes()), pid()
if not first: sys.exit("GamepadOS is not running. Open it, open a controller, and try again.")
if not touch_window(): sys.exit("No controller is open (the touch window is not there). Open one and try again.")
print(f"GamepadOS {version.group(2)} (code {version.group(1)}), process {first}: leaving and coming back {times} times")

died, now, began = 0, first, time.time()
for n in range(times):
    leave, back = WAYS[ways[n % len(ways)]]
    sh(leave); time.sleep(0.35 + (n % 5) * 0.12)
    p = pid()
    if p != now:
        died += 1
        print(f"  {n + 1:3}. {ways[n % len(ways)]:7} the app DIED after {STAYS[(n - 1) % len(STAYS)]} s on screen")
        sh(START); time.sleep(3); now = pid()
        if not touch_window(): print("       the controller is closed now, so the rest would prove nothing: stopped"); break
    sh(back); time.sleep(STAYS[n % len(STAYS)])
time.sleep(1.5)
new = [c for c in crashes() if c not in before]
up = touch_window()
print(f"{time.time() - began:.0f} s. Died: {died}. Crashes Android wrote down: {len(new)} {new or ''}. Controller still ready for touches: {'yes' if up else 'NO'}")
sys.exit(0 if not died and not new and up else 1)
