# Graph Report - memory  (2026-12-08)

## Corpus Check
- Corpus is ~17,927 words - fits in a single context window. You may not need a graph.

## Summary
- 331 nodes · 590 edges · 16 communities
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 53 edges (avg confidence: 0.83)
- Token cost: 377,792 input · 0 output

## Community Hubs (Navigation)
- App languages + releases
- Flexsquares + HP deletion
- Motion + gyro rules
- Ads setup
- Lean code + website speed
- CamOS camera quality
- Reference protocol + Indus
- Prices + payments
- PlayCarys project
- C: disk + explaining style
- Input latency path
- Laptop care + videos
- PC server
- Git + memory workflow
- Flat redesign + naming
- Guide PDFs

## God Nodes (most connected - your core abstractions)
1. `Memory index (MEMORY.md)` - 47 edges
2. `PC server (OSapp Server)` - 23 edges
3. `PlayCarys` - 23 edges
4. `Website + backend` - 22 edges
5. `Controller UI widgets reference` - 21 edges
6. `Wire protocol reference` - 19 edges
7. `Liquid glass refraction reference` - 18 edges
8. `Open items` - 17 edges
9. `GamepadOS status + versions` - 15 edges
10. `Wireless latency research` - 15 edges

## Surprising Connections (you probably didn't know these)
- `timeBeginPeriod(1) removed from PC server` --conceptually_related_to--> `PC server (OSapp Server)`  [INFERRED]
  feedback-challenge-own-code.md → MEMORY.md
- `PC server legacy mutex rename (pending)` --conceptually_related_to--> `PC server (OSapp Server)`  [INFERRED]
  feedback-no-reference-app-in-product.md → MEMORY.md
- `Domain switch points (SITE_HOST / API_ORIGIN)` --conceptually_related_to--> `Website + backend`  [INFERRED]
  project-company-and-naming.md → MEMORY.md
- `Measure; remove code that adds nothing` --semantically_similar_to--> `Measure first (camos.log, dumpsys, ffmpeg)`  [INFERRED] [semantically similar]
  feedback-challenge-own-code.md → project-camos-60fps-and-heat.md
- `Flat tinted panels (--panel, no blur)` --semantically_similar_to--> `One warm orange accent on warm dark brown`  [INFERRED] [semantically similar]
  project-website-2026-12-08-navbar-and-speed.md → project-flat-redesign.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Memory + graphify working loop** — memory, feedback_memory_and_graphify_one_store, feedback_memory_and_graphify_graph_first, feedback_memory_and_graphify_rewrite_not_append, feedback_memory_and_graphify_graphify_out [EXTRACTED 1.00]
- **Monetization: tiny prices plus capped rewarded ads** — feedback_pricing_users_dont_pay_tiny_prices, project_ads_setup_admob_play, project_ads_setup_unity_ads, project_ads_setup_play_ad_network_switch, project_ads_setup_ad_cap_30min [INFERRED 0.85]
- **CamOS picture quality policy (raw by default, quality drops only by user choice)** — feedback_camos_raw_camera_default_raw_camera, project_camos_60fps_and_heat_direct_mode, project_camos_60fps_and_heat_heat_manager, project_camos_status_camos [INFERRED 0.85]
- **Dec 2026 tester program rollout** — project_tester_program_2026_12_tester_program, project_tester_program_2026_12_activate_72h, project_tester_program_2026_12_camos_premium_for_testers, project_tester_program_2026_12_testers_page, project_tester_program_2026_12_portal_testers_section, project_tester_program_2026_12_three_button_notifications [EXTRACTED 1.00]
- **Vibration check feature in 2.1.3** — project_vibration_check_2026_12_08_vibration_status_fn, project_vibration_check_2026_12_08_vibration_check_ts, project_vibration_check_2026_12_08_vibration_check_component, project_vibration_check_2026_12_08_with_phone_details, project_vibration_check_2026_12_08_vibration_check_test [EXTRACTED 1.00]
- **PlayCarys sync data-loss causes and fix** — project_playcarys_match_history_data_loss, project_playcarys_merge_remote_state, project_playcarys_playcarys_live_pull, project_playcarys_db_import_footgun [INFERRED 0.85]
- **GRX encrypted transport security** — reference_wire_protocol_grx_encrypted_frame, reference_wire_protocol_grx_handshake, reference_wire_protocol_replay_handling, reference_wire_protocol_nonce_reuse_rule [EXTRACTED 1.00]
- **Phone to PC input path** — reference_wire_protocol_input_frame_20_byte, reference_wire_protocol_cpp_ndk_engine, reference_wire_protocol_udp_not_tcp, reference_wire_protocol_vigembus [EXTRACTED 1.00]
- **Gyro features lost in the App.tsx reconstruction and restored** — reference_controller_ui_widgets_app_tsx_reconstruction, reference_controller_ui_widgets_calibrate_button, reference_controller_ui_widgets_gyro_racing_3d_modes, reference_controller_ui_widgets_gyro_z_order [EXTRACTED 1.00]

## Communities (16 total, 0 thin omitted)

### Community 0 - "App languages + releases"
Cohesion: 0.11
Nodes (26): App languages, App in English + 19 languages (2.1.0), Change language setting, PC server follows phone language (GPN frame), Play listing in English + 20 languages, strings.<locale>.json translation files, GamepadOS status + versions, GamepadOS 2.1.0 (73) (+18 more)

### Community 1 - "Flexsquares + HP deletion"
Cohesion: 0.12
Nodes (25): Flexsquares, Flexsquares sell-the-white-space site, Razorpay checkout, HMAC verify and webhook backstop, Security hardening 2026-06-28 (CSP, magic-byte uploads, rate limits), Split deploy: Vercel frontend + Railway backend + Supabase Storage, backend/store.js (JSON file or Postgres JSONB), HP folder deleted 2026-10-28, Antigravity deletion of the HP folder (2026-10-28) (+17 more)

### Community 2 - "Motion + gyro rules"
Cohesion: 0.10
Nodes (14): App motion rules, Gyro user mandates, NativeInputEngine.kt gyro gate, Controller UI widgets reference, 2026-07-14 App.tsx corruption and reconstruction, Gyro CALIBRATE button (restored), GamepadWidgets.tsx (dead, unimported), Gyro Racing vs 3D modes and tilt throttle (restored) (+6 more)

### Community 3 - "Ads setup"
Cohesion: 0.10
Nodes (26): Ads setup, 30-minute ad cap, AdMob invalid-traffic limit (Oct 2026), AdMob in Google Play build, AppLovin MAX refused new publishers, CamOS AdMob reward (45 min HD), Portal ad-network switch for Play build (playAdNetwork), Unity Ads in direct + Uptodown builds (+18 more)

### Community 4 - "Lean code + website speed"
Cohesion: 0.10
Nodes (16): Challenge own code, Website liquid glass effect switched off, timeBeginPeriod(1) removed from PC server, Website navbar + speed fix 2026-12-08, Flat tinted panels (--panel, no blur), Floating pill navbar, js/liquid.js GLASS_LAB flag, Get it on Uptodown badge (+8 more)

### Community 5 - "CamOS camera quality"
Cohesion: 0.12
Nodes (22): CamOS raw camera default, KYC video call blur incident, Memory index (MEMORY.md), CamOS 60 fps + heat, CamOS direct mode (real 60 fps), Free plan direct mode: watermark + 720p, CamOS Heat Manager, MediaPipe Tasks (background blur, auto-framing) (+14 more)

### Community 6 - "Reference protocol + Indus"
Cohesion: 0.13
Nodes (15): Indus update API, Indus Appstore Update API, tools/indus-upload.ps1 helper script, Reference-app protocol notes, Commercial reference gamepad app (internal notes only), TCP control channel (port 52528, negotiates UDP port), TCP proxy interception method (pktmon cannot capture loopback), UDP input + gyro stream on negotiated port (+7 more)

### Community 7 - "Prices + payments"
Cohesion: 0.15
Nodes (20): Prices stay tiny, Payments + plans, App only plan (19 INR / $0.50, one-time), GET /api/billing/me, Pack plan (29 INR / $0.99, every app), RAZORPAY_INTERNATIONAL=on switch, Plan codes LIFETIME / CAMOS_LIFETIME / PACK_LIFETIME, Play test purchases marked test:true, excluded from revenue (+12 more)

### Community 8 - "PlayCarys project"
Cohesion: 0.18
Nodes (17): PlayCarys, POST /api/v1/db-import writes raw body (destructive), Flow Corrections rework (paused, owner planning), Game review gate (scan.service.ts, approved_bundle_hash), Gap 6: CRUD not backend-driven per operation, Gap 7: Swagger schemas only partial, Hill Climbing game overhaul (physics, bike, rider IK, fuel), Match-history data loss (four overwrite causes) (+9 more)

### Community 9 - "C: disk + explaining style"
Cohesion: 0.13
Nodes (9): C: drive disk audit, GamepadOS C: footprint (~6 GB toolchain), How to explain, Who Akhil is, Akhil (owner, solo developer), Anekbit Labs (company name), Aukstea is a customer, not the owner, CamOS (phone-as-webcam, shares server) (+1 more)

### Community 10 - "Input latency path"
Cohesion: 0.16
Nodes (14): Wireless latency research, gamepad-engine.cpp (C++ NDK UDP engine), PC keep-awake uplink (50 datagrams/s), Input latency stack WebView -> NDK UDP -> Rust -> ViGEm (10-18 ms), Real gap: no field telemetry, Residual latency spikes come from the radio link, Double-pad bug reference, start_adb_reverse_watcher (adb reverse tcp:7777) (+6 more)

### Community 11 - "Laptop care + videos"
Cohesion: 0.19
Nodes (8): Laptop care, Video deliverables, F1 overtakes short, GamepadOS-Overtakes-4K60 video deliverables, OVERTAKES_SHORT_PLAN.md, phonk-edit skill and edit pipeline, SEM DEMORA (Ultra Slowed) track, Take 2: P8 to P1 race recording

### Community 12 - "PC server"
Cohesion: 0.23
Nodes (12): Code-signing certificate for the PC server, Code-signing certificate decision, PC server (OSapp Server), installer/build-installer.ps1, Windows 11 virtual camera for CamOS, Ed25519 session tickets (src/ticket.rs), 48-byte GPN name frame carries phone language (src/player.rs), OSapp Server (Rust pc-server-rs, v2.2.9) (+4 more)

### Community 13 - "Git + memory workflow"
Cohesion: 0.18
Nodes (6): Who pushes what, One-off website push 2026-12-08, Memory + graphify rules, graphify-out knowledge graph, Two-store memory drift problem, Tooling current

### Community 14 - "Flat redesign + naming"
Cohesion: 0.21
Nodes (8): No reference-app names in product, PC server legacy mutex rename (pending), Flat redesign, CalmSettings.tsx, Dark only (light mode removed), design-reference-2026-11 screenshots, redesign.css (over calm-shell.css), redesign-flat branch (shipped from 2.1.0)

### Community 15 - "Guide PDFs"
Cohesion: 0.43
Nodes (6): Guide PDF toolchain, GamepadOS_The_Complete_Guide.pdf (213 pages, ReportLab), Guide visual DNA (Georgia body, Consolas code, callout colours), make_guide_part.py (Markdown-with-callouts to guide PDF), PyMuPDF (fitz) for reading/rasterising PDFs, GamepadOS_Study_Plan.md (source of Complete_Book)

## Ambiguous Edges - Review These
- `App.tsx middle section CRLF + non-breaking-space indentation` → `Transport coordinator in App.tsx`  [AMBIGUOUS]
  reference-controller-ui-widgets.md · relation: conceptually_related_to

## Knowledge Gaps
- **41 isolated node(s):** `KYC video call blur incident`, `One-off website push 2026-12-08`, `NativeInputEngine.kt gyro gate`, `graphify-out knowledge graph`, `AppLovin MAX refused new publishers` (+36 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 72 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Memory index (MEMORY.md)` connect `CamOS camera quality` to `App languages + releases`, `Flexsquares + HP deletion`, `Motion + gyro rules`, `Ads setup`, `Lean code + website speed`, `Reference protocol + Indus`, `Prices + payments`, `PlayCarys project`, `C: disk + explaining style`, `Input latency path`, `Laptop care + videos`, `PC server`, `Git + memory workflow`, `Flat redesign + naming`, `Guide PDFs`?**
  _High betweenness centrality (0.767) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `PC server (OSapp Server)` (e.g. with `timeBeginPeriod(1) removed from PC server` and `PC server legacy mutex rename (pending)`) actually correct?**
  _`PC server (OSapp Server)` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `KYC video call blur incident`, `One-off website push 2026-12-08`, `NativeInputEngine.kt gyro gate` to the rest of the system?**
  _41 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App languages + releases` be split into smaller, more focused modules?**
  _Cohesion score 0.10591133004926108 - nodes in this community are weakly interconnected._
- **Why does `PlayCarys` connect `PlayCarys project` to `Git + memory workflow`, `CamOS camera quality`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Website + backend` (e.g. with `Website repo pushed by owner by default` and `Domain switch points (SITE_HOST / API_ORIGIN)`) actually correct?**
  _`Website + backend` has 2 INFERRED edges - model-reasoned connections that need verification._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `App.tsx middle section CRLF + non-breaking-space indentation` and `Transport coordinator in App.tsx`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._