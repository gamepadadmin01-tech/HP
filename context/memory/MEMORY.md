# Memory index (rewritten 2026-12-08)

One store: `D:\AKHIL\HP\context\memory\` (in git). The C: memory folder is a junction to it. Old notes:
`context/memory-archive/2026-12-08/`. Cheap retrieval: this index first, then `graphify query "…" --budget 800` in
`D:\AKHIL\HP\context` if needed. After each job rewrite the affected file; re-graph once per session — see the first line.
Standing rules, folder map, build paths and scars are in `D:\AKHIL\HP\CLAUDE.md` and are not repeated here.

## How to work
- [Memory + graphify rules](feedback-memory-and-graphify.md) — one store; burn few credits: index first, graph query --budget 800, rewrite files after each job, re-graph once per session inline (no subagents)
- [Who Akhil is](user-who-akhil-is.md) — solo dev of GamepadOS + CamOS; "Aukstea" is a customer; replies sign "— GamepadOS"
- [How to explain](user-how-to-explain.md) — plain English, explain before building, one term at a time, behaviour questions
- [Who pushes what](feedback-git-push-who.md) — Claude pushes HP with tags; website = ask him, then Claude pushes after his yes (2026-12-22); account gamepadadmin01-tech
- [Laptop care](feedback-laptop-care.md) — ask before heavy jobs; keep-awake before overnight runs; "day complete" = save, push, shut down now
- [Effort vs credits](feedback-effort-vs-credits.md) — don't hold back on finding/fixing bugs, but never pay twice for the same search
- [Challenge own code](feedback-challenge-own-code.md) — measure; remove what adds nothing
- [Check query cost](feedback-check-query-cost.md) — every backend change: count round trips, batch reads, compare page speed before/after (analytics slowdown 2026-12-13)
- [Start PC server for tests](feedback-start-pc-server-for-tests.md) — play tests: the TEST server, from Explorer (only that one writes logs, in `test-logs`); Claude may start it only through `explorer.exe`; check for a fresh log line before he plays
- [Send a file to his WhatsApp](reference-send-file-to-his-whatsapp.md) — own chat "(You)"; Allow for WhatsApp + msedgewebview2.exe, full control, attach by path
- [Tooling current](feedback-tooling-current.md) — keep versions current, majors deliberately; exact versions in CLAUDE.md

## Product rules
- [App motion rules](feedback-app-motion-rules.md) — controller open/close = 1.4.16 curtain; simplest motion; motion.ts pop-ups; no blur
- [Gyro mandates](feedback-gyro-user-mandates.md) — tilt rests when flat and still for 1 s, and since code 91 on a table even while tapped; indicator top edge, no glow; don't change
- [No reference-app names](feedback-no-reference-app-in-product.md) — never name the design reference in the product
- [Prices stay tiny](feedback-pricing-users-dont-pay.md) — GamepadOS App only ₹29/$0.59, Pack ₹39/$0.99 (live 2026-12-23); never push higher
- [CamOS raw camera](feedback-camos-raw-camera-default.md) — no picture-changing feature on by default
- [Video deliverables](feedback-video-deliverables.md) — 4K60 masters, readable one-action-at-a-time motion

## GamepadOS now
- [Sign-ups fell with 2.2.0](project-signup-drop-2026-12-31.md) — the "Sign in and join the beta" pop-up is gone (17% -> 8% or less of new phones); not a fault; new invitation waits for his decision
- [CRASH on Samsung, open](project-crash-samsung-touch-window.md) — 2.2.0 + 2.2.1 crash with a controller open; fixed in 2.2.2 code 91 (built 31 Dec, fast touches stay except on Samsung, tilt rests on a table; waits for POCO + Samsung test, then 20 % rollout); never upload 88, 89, 90
- [Status + versions](project-gamepados-status.md) — 2.2.1 code 88 built 30 Dec 2026, waits for phone test + upload; 2.2.0 code 87 is live on the website and for Uptodown updates since 2026-12-28 (never upload 77-86) and public on Google Play since 28 Dec (seen on the public page); the Uptodown page still shows 2.1.3
- [Open items](project-open-items.md) — everything waiting on the owner or on Claude; release steps of 2.2.0 first
- [Store pictures](project-store-pictures.md) — all 16 made by him in Astra and checked 27 Dec; upload set in the 2.2.0 release folder `store-images/3-UPLOAD`; not on Play yet
- [Tester program](project-tester-program-2026-12.md) — out of GamepadOS since code 81; CamOS takes no new testers (test ends about 25 Dec)
- [App kit + testers for any app](project-app-kit.md) — portal "Apps & tests", `/api/tests`, shared kit in controller-ui/src/kit + kit-android; CamOS wired; GamepadOS dropped its own tester screens (code 81), kit not added there
- [Vibration check](project-vibration-check-2026-12-08.md) — phone blocks vibration; Settings note; motor kinds (amplitude / primitives / on-off) and the 2.1.4 simple-motor taps
- [Flat redesign](project-flat-redesign.md) — shipped from 2.1.0; warm dark, one orange accent, dark only
- [App languages](project-app-languages.md) — English + 19 since 2.1.0 (no Arabic in-app); shared part + missing-word check for all apps since 27 Dec; CamOS still English, 430 texts to translate
- [Ads setup](project-ads-setup.md) — Play AdMob (switchable to Unity), website/Uptodown Unity; never tap own ads
- [Payments + plans](project-payments-and-plans.md) — App only / Pack, Play Billing, Razorpay India-only
- [Who buys, measured 28 Dec](project-who-buys-2026-12-28.md) — 64 buyers, 1.7% of new phones; the leak is setup + coming back + refused payments, not price; paid ads lose money
- [Easier PC setup, plan](project-easier-pc-setup-plan.md) — 28 Dec, waits for his yes: say clearly a PC app is needed, get the link onto the PC, signing, maybe a Bluetooth mode without a PC app (untested)
- [Promotion research 28 Dec](project-promotion-research-2026-12-28.md) — ratings first, then guides, app lists, helpful answers, small creators; no paid ads; he rejected video 01 as "no content"; nothing agreed yet
- [Pack in GamepadOS 2.2.0](project-gpos-pack-plan-2026-12-14.md) — sell Pack in-app: one-time Play product gpos_pack (not subscription), UI + logic + test matrix, he tests 2026-12-14
- [AI gamepad maker](project-ai-gamepad-maker.md) — `/mcp` live since 30 Dec (Portal 2.2.0), gives a code for Import from code; tested by him, on the GamepadOS page since Website 2.3.0
- [Server switches](project-server-switches.md) — app-config, kill switch, OPEN_PLAY_UNTIL, 3-button notices, Home banners slider
- [Signing keys](project-signing-keys.md) — original keystore recovered; SHA-1s; Google sign-in clients done
- [PC server](project-pc-server.md) — OSapp Server (Rust): 2.4.2 live since 28 Dec (less lag on Wi-Fi, pairing key on every network); RULE: players get no log files, only test builds; unsigned → SAC blocks it ([what to buy](reference-code-signing-options.md): SSL.com or Certum in his own name; SignPath, Azure and the Store do not work for us)
- [Wireless latency](project-wireless-latency-research.md) — main cause of the lag was our PC server's bursts of 61 calls (repaired in server 2.4.2, 2026-12-25); left over: home router silent 60-95 ms every 14.34 s (proven), the phone's own Wi-Fi search every 122 s while it is the hotspot (likely)
- [Latency sweep 2026-12-23](project-latency-sweep-2026-12-23.md) — phone side DONE in code 85 with before/after numbers (let-go after a pause 59 -> 4 ms, rumble 27 -> 9); off switch; PC side checked, in the PC server note
- [Gyro + latency plan](project-gyro-and-latency-plan.md) — after 2.2.0: tilt-lag fix in a test copy, code 83 lag clean-up (measured), then gyro shooting; gyro aim removed 2026-12-23
- [Stuck gyro + wheel mode](reference-wheel-mode.md) — the two causes, the rule that counts turns, simulator; fixed in code 86, still in the live 2.1.3
- [Play-time clock](reference-playtime-clock.md) — how free time is counted on phone + server, faults fixed 24 Dec, old versions keep the old answers, run the simulator before any change
- [Google QR scanner](project-google-scanner-2026-12-23.md) — test copy for 2.2.1 (`-PgScan=1`), our camera as fallback; real scan not tried yet; Play bitmap notice is AdMob's
- [AI-made gamepads (MCP)](project-ai-gamepads-mcp.md) — live since 30 Dec 2026, not announced; next: import code 5YQW7C on his phone, connect Claude/ChatGPT, then tell the player who asked
- [Ideas parked](project-ideas-parked.md) — flag icon, wheel mode (promised), iOS, ad split, CamOS remote/Win10

## CamOS + company
- [CamOS status](project-camos-status.md) — Google granted production access (seen 2026-12-27); 1.1.5 (115, live ads) in Google review since 2026-12-27, Play products active; next: phone test, one test purchase, PLAY_PUBLIC on the website
- [CamOS 60 fps + heat](project-camos-60fps-and-heat.md) — direct mode; Heat Manager; quality drops only on "Coolest"
- [Anekbit Studio video editing](project-anekbit-studio-video-editing.md) — Claude edits promos end to end with code; video 01 (upload Sun 2026-12-27) both final files done (wide 4K60 approved, tall finished 2026-12-24, he has not watched it yet); no gameplay recording; Speed Dreams kept for later; promotion plan written; assets on E:
- [Google Colab connector](reference-colab-mcp.md) — installed 27 Dec, AI Pro = 200 units; use the L4 card for Blender; needs a new session, not timed yet
- [Loopi](project-loopi.md) — his third app (counts Reels/Shorts, bunny, offline), made with Codex; live in the store + portal since 28 Dec, now 1.8.0 beta since 30 Dec (not yet tried on a real phone); Codex also edits the website folder: check `git status` first
- [Names](project-company-and-naming.md) — Anekbit Labs, "OS account", "OSapp Server", domain pending

## Website
- [Anekbit Store + multi-app portal](project-anekbit-store-plan.md) — Website 2.3.3 (full width, sliding banners) + Portal 2.2.5 (31 Dec) LIVE; Google asked on 28 Dec to index the new pages: check 31 Dec, compare clicks 11 and 25 Jan; previews on ports 3000 / 5173 read the live database (read-only login `preview_reader`)
- [Apps by other people, plan](project-portal-apps-by-others-plan.md) — weekend 2-3 Jan: adding an app in the portal does everything (page, R2, releases); open questions listed
- [Website + backend](project-website-and-backend.md) — Vercel + Railway + Supabase + Brevo; secret rotation still pending; "how many install, how many play" = `tools/player-check.sql`
- [Anekbit website + portal](project-anekbit-site-and-portal-redesign.md) — LIVE 2026-12-15: site is Anekbit Labs (home = both apps + downloads, GamepadOS at /gamepados); Apple-style redesign of 2026-12-24 REJECTED by him and reverted (show one page first next time); portal clean-up; real PC install count from 15 Dec
- [Navbar + speed fix](project-website-2026-12-08-navbar-and-speed.md) — lag was glass blur, not hosting; new pill navbar

## History + references
- [HP deleted 2026-10-28](project-incident-hp-deleted-2026-10-28.md) — rebuilt from GitHub; what stayed lost
- [Wire protocol](reference-wire-protocol.md) · [Controller widgets](reference-controller-ui-widgets.md) · [Double-pad bug](reference-double-pad-bug.md) · [Kotlin JNI gotcha](reference-kotlin-jni-internal.md)
- [Hidden attribute breaks builds](reference-windows-hidden-attribute.md) · [Reference-app protocol](reference-remote-gamepad-protocol.md) · [Liquid glass](reference-liquid-glass-refraction.md)
- [Tester accounts list](reference-tester-accounts-list.md) · [Applyra ASO + 2.2.0 store texts ready, not live](reference-applyra-connector.md) · [Indus API](reference-indus-update-api.md) · [PDF toolchain](reference-guide-pdf-toolchain.md) · [C: disk audit](reference-c-drive-disk-audit.md)
- Other projects: [Flexsquares](project-flexsquares.md) · [PlayCarys](project-playcarys.md) · [F1 overtakes short](project-f1-overtakes-short.md)
