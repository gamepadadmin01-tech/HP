# Speed Dreams 2.4.2 as gameplay source (tested 2026-12-22)

**Not used in video 01** (owner, 2026-12-22: keep version 3 with the drawn car game). Kept for later gameplay videos.

Why not F1: EA does not allow its footage to promote another brand.

- Installed: `E:\Anekbit-Studio\games\speed-dreams`. Downloads: `speed-dreams-download` next to it. Settings: `sd-settings`.
- Start: `E:\Anekbit-Studio\games\PLAY-RACE.bat` (NVIDIA chip, 1920x1080 window, player in the F1-style car, 1 rival, 2 laps).
- Source: official files.speed-dreams.net. Installer sha256 553c9b21...f3c753; Defender found nothing; the file has a GPG
  signature that was NOT checked (no trusted copy of the key). Car and track zips match the sha256 in the official assets.json.
- Keys: F3 = cycles outside views (the game remembers behind-the-car), F2 = driver's view, F4 = side camera, Enter = start.
- Graphics: osggraph, shaders full, shadow quality "little", shadow texture 1024. "full" + 4096 turned the picture green.
- Speed: about 50 fps with two Blender renders also running; not yet measured with the chip free.
- **Always start with `--tracelevel 1`** (it is in PLAY-RACE.bat). The game's default debug log made it lag and freeze on 2026-12-22.
- Controller (GamepadOS, seen as an Xbox 360 pad; connect the phone BEFORE starting): tilt/left stick = AXIS0, LT = AXIS4 (not 2, which
  holds the brake half down), RT = AXIS5, A = BTN1 gear up, B = BTN2 handbrake, X = BTN3 gear down. Kept in
  `E:\Anekbit-Studio\games\controller-preferences.xml`, which PLAY-RACE.bat copies in at every start: change it there.
- Pedals measured 2026-12-22: RT sends percentages (107 different values) and the game's input library reads the same; LT sends only 0 or
  100 % because Standard Racing sets LT to Normal (editor > LT > Response > Throttle makes it gradual). His thumb lands at 42-73 % of
  RT, so throttle/brake sensitivity 0.6 softens it (45 % -> 26 %, 70 % -> 55 %).
- **Hidden clutch, fixed 2026-12-22:** the game's `joystick` defaults put the clutch on AXIS4 (LT), about 94 % pressed while LT is
  released, so RT revved the engine but hardly drove the wheels. Clutch, reverse (Y) and neutral (LB) are now empty in the `joystick`
  section; the game log shows "clutch: None". Earlier pedal-feel reports were made with this fault. Awaiting the owner's retest.
- Seen working: steering signal, RT, gears. NOT yet confirmed: LT braking, a full race without lag, full screen, screen recording.

## Track and car
- Track: Ruudskogen, no sponsor logos. Do not use Ardennen Spa (crown logo close to a watch brand) or the red Cavallo 360 (sports-car copy).
- Car: 22MP1 Sector MCL36. Orange/blue, close to a real team's colours: repaint in our own colours before the final if there is time.

## Credits (put in every post's description)
Gameplay: Speed Dreams (speed-dreams.net). Track "Ruudskogen" by Tor Arne Hustvedt, Andrew Sumner, Eckhard M. Jaeger;
car "22MP1 Sector MCL36" by Peter Collings. Free Art License (artlibre.org).
The licence allows sharing and changing with credit; changed artwork (a repainted car) must be shared under the same licence.
