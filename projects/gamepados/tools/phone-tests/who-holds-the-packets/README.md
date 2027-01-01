# Who holds the packets: the phone, the router or the PC? (1 Jan 2027)

Made for "heavy lag with the camera on the right". Result that day: not the side and not the app. The owner's PC (Realtek RTL8852BE, driver 6001.15.123.354)
at times hands over incoming UDP only every ~25.6 ms; pings do not show it.

Run from a folder that also has `../ph.py`. Phone: adb connected, a controller open. **No OSapp Server may run** (these scripts take its port 7777).
Put the PC's and the phone's present address into the scripts first (`ipconfig`): on the day the PC's had changed and a first test went to another device.
- `auto.py <s> <turns> <name>` + `ana.py <name>`: taps A and moves the stick, ROTATE after each round (Wheel mode on), every packet kept. Positions for the POCO X6 Pro.
- `us.c` / `uv.py <s> 8000`: a tiny sender on the phone, six kinds of UDP next to the app's own stream.
- `dq.c` / `udp2.py <s>`: asks the router's name server from phone and PC at once. **The one that decides:** PC slow and phone normal = the PC holds them.
Build the .c files with the NDK's clang (`--target=aarch64-linux-android24`), push to /data/local/tmp, chmod 755, delete afterwards.
