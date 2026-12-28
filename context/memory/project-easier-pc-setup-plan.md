---
name: project-easier-pc-setup-plan
description: "Plan (28 Dec 2026, NOT approved, nothing built) to make the first PC connection easier in the next version: say clearly that a PC app is needed, get the link onto the PC, one simple setup, signed installer, optional Bluetooth mode without a PC app to test"
metadata:
  type: project
  updated: 2026-12-28
---

Owner, 28 Dec: players struggle to install the PC server; can they use it without installing; "we have to mention clearly in next version". Struggle is likely, not proven ([[project-who-buys-2026-12-28]]).

**Found in the code:** the Connect screen's step 1 is "Open OSapp Server"; the need to install comes only as a small "Get the PC server" link, which opens the download page ON THE PHONE (a Windows .exe is useless there).

**Without installing at all?** Not with the present way: the virtual Xbox pad needs the ViGEmBus driver (administrator rights once). A copy without setup would still need the driver. The only way without a PC app: phone as a Bluetooth gamepad (Android 9+ BluetoothHidDevice): Windows would probably see an ordinary gamepad, not an Xbox one, so XInput-only games would ignore it; no rumble expected; untested on any phone.

**Steps proposed:** 1) first-run and Connect screen: "Set up your PC once", short address + send link to yourself + "I already have it"; 2) website /pc page + simpler setup window; 3) code signing certificate ([[reference-code-signing-options]]), his purchase; 4) small Bluetooth test copy, only with his yes; 5) count each step to see where people stop (privacy text must match).
Related: [[project-pc-server]], [[project-open-items]].
