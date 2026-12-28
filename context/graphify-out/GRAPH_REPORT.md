# Graph Report - context  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 407 nodes · 713 edges · 18 communities
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 55 edges (avg confidence: 0.82)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3745bcba`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Flat redesign
- Server switches
- How memory works now (memory + graphify)
- C: disk + explaining style
- Flexsquares + HP deletion
- PC server
- PlayCarys project
- Motion + gyro rules
- Reference protocol + Indus
- Lean code + website speed
- GamepadOS status
- Payments + plans
- Tester program 2026-12
- Vibration check 2026-12-08
- Wireless latency research
- CamOS 60 fps + heat
- Laptop care + videos
- Guide PDF toolchain

## God Nodes (most connected - your core abstractions)
1. `Memory index (MEMORY.md)` - 58 edges
2. `PC server` - 31 edges
3. `Website + backend` - 25 edges
4. `PlayCarys` - 23 edges
5. `Controller UI widgets reference` - 21 edges
6. `Wireless latency research` - 20 edges
7. `Wire protocol reference` - 19 edges
8. `Liquid glass refraction reference` - 18 edges
9. `Open items` - 17 edges
10. `Payments + plans` - 16 edges

## Surprising Connections (you probably didn't know these)
- `PC server legacy mutex rename (pending)` --conceptually_related_to--> `PC server`  [INFERRED]
  feedback-no-reference-app-in-product.md → project-gamepados-status.md
- `Flat tinted panels (--panel, no blur)` --semantically_similar_to--> `One warm orange accent on warm dark brown`  [INFERRED] [semantically similar]
  project-website-2026-12-08-navbar-and-speed.md → project-flat-redesign.md
- `Notifications with up to 3 buttons (testers kind)` --semantically_similar_to--> `Notifications bell with up to 3 buttons`  [INFERRED] [semantically similar]
  project-tester-program-2026-12.md → project-server-switches.md
- `App.tsx middle section CRLF + non-breaking-space indentation` --conceptually_related_to--> `Transport coordinator in App.tsx`  [AMBIGUOUS]
  reference-controller-ui-widgets.md → reference-double-pad-bug.md
- `Domain switch points (SITE_HOST / API_ORIGIN)` --conceptually_related_to--> `Website + backend`  [INFERRED]
  project-company-and-naming.md → MEMORY.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Gyro features lost in the App.tsx reconstruction and restored** — reference_controller_ui_widgets_app_tsx_reconstruction, reference_controller_ui_widgets_calibrate_button, reference_controller_ui_widgets_gyro_racing_3d_modes, reference_controller_ui_widgets_gyro_z_order [EXTRACTED 1.00]
- **GRX encrypted transport security** — reference_wire_protocol_grx_encrypted_frame, reference_wire_protocol_grx_handshake, reference_wire_protocol_replay_handling, reference_wire_protocol_nonce_reuse_rule [EXTRACTED 1.00]
- **Phone to PC input path** — reference_wire_protocol_input_frame_20_byte, reference_wire_protocol_cpp_ndk_engine, reference_wire_protocol_udp_not_tcp, reference_wire_protocol_vigembus [EXTRACTED 1.00]
- **CamOS picture quality policy (raw by default, quality drops only by user choice)** — feedback_camos_raw_camera_default_raw_camera, project_camos_60fps_and_heat_direct_mode, project_camos_60fps_and_heat_heat_manager, project_camos_status_camos [INFERRED 0.85]
- **Monetization: tiny prices plus capped rewarded ads** — feedback_pricing_users_dont_pay_tiny_prices, project_ads_setup_admob_play, project_ads_setup_unity_ads, project_ads_setup_play_ad_network_switch, project_ads_setup_ad_cap_30min [INFERRED 0.85]
- **PlayCarys sync data-loss causes and fix** — project_playcarys_match_history_data_loss, project_playcarys_merge_remote_state, project_playcarys_playcarys_live_pull, project_playcarys_db_import_footgun [INFERRED 0.85]

## Communities (18 total, 0 thin omitted)

### Community 0 - "Flat redesign"
Cohesion: 0.08
Nodes (19): App motion rules, Challenge own code, Website liquid glass effect switched off, timeBeginPeriod(1) removed from PC server, Gyro user mandates, NativeInputEngine.kt gyro gate, No reference-app names in product, PC server legacy mutex rename (pending) (+11 more)

### Community 1 - "Server switches"
Cohesion: 0.10
Nodes (27): Ads setup, 30-minute ad cap, AdMob invalid-traffic limit (Oct 2026), AdMob in Google Play build, AppLovin MAX refused new publishers, Portal ad-network switch for Play build (playAdNetwork), Unity Ads in direct + Uptodown builds, Unity ad claim endpoint (one-time nonce) (+19 more)

### Community 2 - "How memory works now (memory + graphify)"
Cohesion: 0.29
Nodes (6): How memory works now (memory + graphify), graphify per-file extraction cache, graphify knowledge graph of memory (context/graphify-out), Memory archive 2026-12-08, Memory store drift (two stores contradicting each other), C: memory folder as NTFS junction

### Community 3 - "C: disk + explaining style"
Cohesion: 0.06
Nodes (29): Check query cost (count round trips, batch reads, compare page speed), Effort vs credits (never pay twice for the same search), Laptop care, Tooling current, Video deliverables, Memory index (MEMORY.md), Anekbit site + portal redesign (live 2026-12-15), Anekbit Studio video editing (promos made with code) (+21 more)

### Community 4 - "Flexsquares + HP deletion"
Cohesion: 0.12
Nodes (24): One-off website push 2026-12-08, Flexsquares, Flexsquares sell-the-white-space site, Razorpay checkout, HMAC verify and webhook backstop, Security hardening 2026-06-28 (CSP, magic-byte uploads, rate limits), Split deploy: Vercel frontend + Railway backend + Supabase Storage, backend/store.js (JSON file or Postgres JSONB), HP folder deleted 2026-10-28 (+16 more)

### Community 5 - "PC server"
Cohesion: 0.08
Nodes (35): Start PC server for tests: he starts the TEST server from Explorer, CamOS status, Project easier pc setup plan: Plan (28 Dec 2026, NOT approved, nothing built) to make the first PC connection easier in the next version: sa, GamepadOS 2.1.3 (76), live, Ideas parked, CamOS remote viewing (WebRTC + TURN), CamOS on Windows 10 (DirectShow, deferred), Code-signing certificate for the PC server (+27 more)

### Community 6 - "PlayCarys project"
Cohesion: 0.15
Nodes (18): Who pushes what, PlayCarys, POST /api/v1/db-import writes raw body (destructive), Flow Corrections rework (paused, owner planning), Game review gate (scan.service.ts, approved_bundle_hash), Gap 6: CRUD not backend-driven per operation, Gap 7: Swagger schemas only partial, Hill Climbing game overhaul (physics, bike, rider IK, fuel) (+10 more)

### Community 7 - "Motion + gyro rules"
Cohesion: 0.13
Nodes (11): Controller UI widgets reference, 2026-07-14 App.tsx corruption and reconstruction, Gyro CALIBRATE button (restored), GamepadWidgets.tsx (dead, unimported), Gyro Racing vs 3D modes and tilt throttle (restored), Play Console warnings (16 KB alignment, edge-to-edge, cutout mode, Material removal), 120 Hz refresh-rate safety, Release 1.3.22 / versionCode 46 (+3 more)

### Community 8 - "Reference protocol + Indus"
Cohesion: 0.13
Nodes (15): Indus update API, Indus Appstore Update API, tools/indus-upload.ps1 helper script, Reference-app protocol notes, Commercial reference gamepad app (internal notes only), TCP control channel (port 52528, negotiates UDP port), TCP proxy interception method (pktmon cannot capture loopback), UDP input + gyro stream on negotiated port (+7 more)

### Community 9 - "Lean code + website speed"
Cohesion: 0.16
Nodes (13): Website navbar + speed fix 2026-12-08, Flat tinted panels (--panel, no blur), Floating pill navbar, js/liquid.js GLASS_LAB flag, Get it on Uptodown badge, Liquid glass refraction reference, data-no-press attribute is a myth in this codebase, feTurbulence + feDisplacementMap (noise wobble) (+5 more)

### Community 10 - "GamepadOS status"
Cohesion: 0.12
Nodes (16): App languages, App in English + 19 languages (2.1.0), Change language setting, PC server follows phone language (GPN frame), Play listing in English + 20 languages, strings.<locale>.json translation files, GamepadOS status, Maintenance mode (Oct 2026), reversed (+8 more)

### Community 11 - "Payments + plans"
Cohesion: 0.20
Nodes (14): Prices stay tiny, Pack sold in GamepadOS 2.2.0 (gpos_pack, one-time), Payments + plans, App only plan (GamepadOS 29 INR / $0.59, CamOS 19 INR, one-time), GET /api/billing/me, Pack plan (39 INR / $0.99, every app; abroad the owner sets the price), RAZORPAY_INTERNATIONAL=on switch, Plan codes LIFETIME / CAMOS_LIFETIME / PACK_LIFETIME (+6 more)

### Community 12 - "Tester program 2026-12"
Cohesion: 0.06
Nodes (37): CamOS AdMob reward (45 min HD), Account is a pop-up (js/account.js), build-store.mjs + apps.mjs make the store pages, Google indexing asked 28 Dec, compare clicks 11 and 25 Jan 2027, Plan given = plan of the order (verifyPlan), /plans page sells Pack, GamepadOS and CamOS Lifetime, Portal 2.1.0: one place per app, preview_reader read-only database login (+29 more)

### Community 13 - "Vibration check 2026-12-08"
Cohesion: 0.18
Nodes (12): CalmSettings.tsx, Send drafted vibration reply to user, Vibration check 2026-12-08, VibrationCheck component in CalmSettings.tsx, vibration-check-dom.test.mjs, vibrationCheck.ts (strongest problem first), MainActivity.vibrationStatus(), feedback.ts withPhoneDetails() (+4 more)

### Community 14 - "Wireless latency research"
Cohesion: 0.13
Nodes (15): ViGEmBus virtual Xbox 360 pad, Wireless latency research, gamepad-engine.cpp (C++ NDK UDP engine), PC keep-awake uplink (50 datagrams/s), Input latency stack WebView -> NDK UDP -> Rust -> ViGEm (10-18 ms), Real gap: no field telemetry, Remaining pauses come from the Wi-Fi link, not our code, Double-pad bug reference (+7 more)

### Community 15 - "CamOS 60 fps + heat"
Cohesion: 0.22
Nodes (8): CamOS raw camera default, KYC video call blur incident, CamOS 60 fps + heat, CamOS direct mode (real 60 fps), Free plan direct mode: watermark + 720p, CamOS Heat Manager, MediaPipe Tasks (background blur, auto-framing), OSapp Server (PC app name)

### Community 16 - "Laptop care + videos"
Cohesion: 0.48
Nodes (6): F1 overtakes short, GamepadOS-Overtakes-4K60 video deliverables, OVERTAKES_SHORT_PLAN.md, phonk-edit skill and edit pipeline, SEM DEMORA (Ultra Slowed) track, Take 2: P8 to P1 race recording

### Community 17 - "Guide PDF toolchain"
Cohesion: 0.43
Nodes (6): Guide PDF toolchain, GamepadOS_The_Complete_Guide.pdf (213 pages, ReportLab), Guide visual DNA (Georgia body, Consolas code, callout colours), make_guide_part.py (Markdown-with-callouts to guide PDF), PyMuPDF (fitz) for reading/rasterising PDFs, GamepadOS_Study_Plan.md (source of Complete_Book)

## Ambiguous Edges - Review These
- `Transport coordinator in App.tsx` → `App.tsx middle section CRLF + non-breaking-space indentation`  [AMBIGUOUS]
  reference-controller-ui-widgets.md · relation: conceptually_related_to

## Knowledge Gaps
- **73 isolated node(s):** `Memory archive 2026-12-08`, `C: memory folder as NTFS junction`, `Dark only (light mode removed)`, `PyMuPDF (fitz) for reading/rasterising PDFs`, `GamepadOS_Study_Plan.md (source of Complete_Book)` (+68 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 108 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Memory index (MEMORY.md)` connect `C: disk + explaining style` to `Flat redesign`, `Server switches`, `How memory works now (memory + graphify)`, `Flexsquares + HP deletion`, `PC server`, `PlayCarys project`, `Motion + gyro rules`, `Reference protocol + Indus`, `Lean code + website speed`, `GamepadOS status`, `Payments + plans`, `Tester program 2026-12`, `Vibration check 2026-12-08`, `Wireless latency research`, `CamOS 60 fps + heat`, `Laptop care + videos`, `Guide PDF toolchain`?**
  _High betweenness centrality (0.761) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `PC server` (e.g. with `timeBeginPeriod(1) removed from PC server` and `PC server legacy mutex rename (pending)`) actually correct?**
  _`PC server` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Memory archive 2026-12-08`, `C: memory folder as NTFS junction`, `Dark only (light mode removed)` to the rest of the system?**
  _73 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Flat redesign` be split into smaller, more focused modules?**
  _Cohesion score 0.07862903225806452 - nodes in this community are weakly interconnected._
- **Why does `PlayCarys` connect `PlayCarys project` to `C: disk + explaining style`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Website + backend` (e.g. with `Website repo pushed by owner by default` and `Domain switch points (SITE_HOST / API_ORIGIN)`) actually correct?**
  _`Website + backend` has 3 INFERRED edges - model-reasoned connections that need verification._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `Transport coordinator in App.tsx` and `App.tsx middle section CRLF + non-breaking-space indentation`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._