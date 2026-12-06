# CamOS Heat Manager (2026-11-29)

Owner's brief: the phone overheats on long 1080p Wi-Fi streams; users must keep full control and quality must not
drop unless they choose it; "build one new algorithm that can manage the heating issue".

## What the logs showed (owner's POCO X6 Pro, 2311DRK48I, 2026-11-29 16:37–16:57)

- 1080p **60 fps over Wi-Fi (UDP)**: 160,942 packets, 9 lost. Wi-Fi/UDP is not the problem.
- 60 fps on this phone exists only in the camera's **high-speed mode, which films 120 fps** (`asked 120-120`); CamOS
  keeps 60. The camera does double the work, non-stop.
- Android headroom **1.05** for the whole session = already throttling; the old heat cap had halved the bitrate
  (7.5 → 3.75 Mbit/s), so heat was already costing sharpness.

## Research (sources in the owner conversation)

- Android Thermal API: headroom 0..1 (1 = severe throttling), forecasts ahead; poll ≥ 1 s apart.
- ADPF performance hints: report each frame's work time vs target → lower clocks once the work is done.
- Sustained performance mode (optional per phone): steady clocks the phone can hold.
- KAIST MobiCom'19: video chat can push phone skin past 50 °C in ~10 min; DVFS alone is not enough.
- Wi-Fi energy follows radio-awake time; a frame every 16 ms keeps it awake anyway (no lag-free saving there).
- Call apps re-encode (Teams: HD under 1.5 Mbit/s): extra frame rate/bitrate beyond what the app takes never reaches
  the call.
- Xiaomi FAQ: POCO X6 Pro gets hot in live video (normal load) and when the screen is on while charging.

## What was built

| Layer | What | Where |
|---|---|---|
| 1 | Screen 60 Hz while streaming (was 120) | MainActivity.preferStreamingRefreshRate (0.6.10) |
| 1 | ADPF performance hints on the picture-engine thread (+ prefer power efficiency on Android 15+) | PerfHint.kt, GlPipeline |
| 1 | Sustained performance mode where supported | MainActivity.setSustained |
| 1 | One reusable UDP send buffer | UdpLink.send (0.6.10) |
| 2 | Temperature pill (battery °C + Android status/headroom) with **minutes until Android slows the phone** | Thermo.kt (`minutesUntil`, least squares over 3 min of 5-s samples), live screen |
| 2 | Governor with the user's rule — **Keep quality / Balanced / Coolest** on the **main page**, Settings → Heat, live panel | src/camos/heat.ts (+ camos-heat.test.mjs), CamOSApp |
| 2 | Phone-only savings in the user's order: preview half speed → screen dimmed → preview hidden until tapped (peek 60 s) | MainActivity.applySaver/refreshScreen, GlPipeline.previewHalf/previewOff |
| 2 | Coolest only: bitrate cap (phone), then 60 → 30 fps, then 1080p → 720p; back one step per 3 cool minutes | heat.ts, CamStreamer.heatWatch (cap only when heatRule == "coolest") |
| 3 | **Balanced**: camera follows the fps the PC app really takes (virtual camera reports `"CAMA"` on `\\.\pipe\CamOSApps`; server forwards `{"pcApp":…}` to the phone; 3-s wait, restart) | vcam/src/lib.rs report_app, src/camera/vcam.rs app_pipe_server, CamOSApp streamFps |

Governor timing: steps up at most every 15 s, down after 90 s of lower heat; Coolest acts after 60 s hot, restores
after 180 s cool, at least 180 s between stream restarts. Pressure: warm = 1, hot or ≤ 8 min left = 2, very hot or
≤ 3 min left = 3.

## Not verified yet (needs the phone on the cable)

- Real temperatures and minutes-left on the phone; whether ADPF / sustained mode are active on the POCO X6 Pro
  (camos.log camera line says "performance hints").
- Which fps Zoom / Meet / Teams actually pick from "CamOS Camera" (camos.log: "PC app is using CamOS Camera at …").
  If an app picks 60, Balanced keeps 60 for it.
- The app-report pipe's access rule (LocalService write) on the owner's PC.
- Layer 4 (built-in heat test with a chart) and an H.265 experiment: not built.
