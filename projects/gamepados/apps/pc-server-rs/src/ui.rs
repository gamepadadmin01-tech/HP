//! The server window. Port of `run_gui` (`apps/pc-server/server.py:1556-1863`).
//!
//! Deliberately a near-copy of the Python window rather than a redesign: users
//! upgrading from 1.1.17 should not have to relearn it, and every element here
//! earns its place in the existing product.
//!
//! ## The window's real job is the QR
//!
//! It looks like a status window, but the QR is the only *functional* element: on
//! Wi-Fi a phone needs the pairing key, and the QR hands it over (the small line
//! below it is for typing it in). Everything else — device count, update check,
//! feedback — is secondary.
//!
//! ## Threading
//!
//! egui owns the main thread; the server runs on a worker. The two communicate
//! ONLY through [`Status`] atomics — never a shared lock, see `status.rs`.
//! Network calls (update check, download, feedback) each get their own thread
//! and report back through a channel, exactly as the Python version does with
//! `threading.Thread(target=worker)`. Blocking the UI thread on a cold-starting
//! backend would freeze the window for seconds.

// egui is re-exported by eframe rather than depended on directly, so the two
// can never drift to mismatched versions.
use eframe::egui;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::Arc;
use std::time::Duration;

use crate::http::{self, UpdateInfo};
use crate::netdetect::NO_NETWORK;
use crate::status::Status;

/// Repaint cadence. The only live value is the device count, which the server
/// refreshes at 1 Hz — repainting faster would burn GPU for nothing.
const REPAINT_EVERY: Duration = Duration::from_millis(500);
/// The first pause before a failed check for updates runs again (`App::check_again`).
const CHECK_AGAIN: Duration = Duration::from_secs(10);

// --- Colours -----------------------------------------------------------------
//
// The same palette the website and the phone app use, so the three surfaces of
// one product stop looking like three products. This window previously ran
// egui's stock LIGHT theme -- a grey dialog with default buttons -- which is
// the whole of why it read as unfinished.
//
// COLOURS ONLY. No font sizes, no spacing, no window size, nothing moved.
//
// That restriction is the point. A previous attempt re-themed AND re-laid-out
// this window: bigger type, roomier spacing, elements regrouped into cards. The
// window is sized to its content (380x420, measured against the real thing), so
// growing the type pushed the feedback row off the bottom and the cards off
// both sides. It compiled perfectly and was only wrong once you opened it.
// Changing paint cannot change layout; changing metrics can.
//
// The phone app's current theme (2026-11-13, owner: "update the PC server theme ... to latest, good looking as
// phone"): the warm brown page, cards and lines, and the orange accent of controller-ui/src/styles/redesign.css
// (--calm-paper / --calm-surface / --calm-soft / --calm-line / --calm-ink / --calm-muted / --calm-accent).
// Still colours and corner rounding only.
const PAPER: egui::Color32 = egui::Color32::from_rgb(0x1A, 0x12, 0x10);     // --calm-paper
const SURFACE: egui::Color32 = egui::Color32::from_rgb(0x25, 0x1A, 0x17);   // --calm-surface
const SURFACE_2: egui::Color32 = egui::Color32::from_rgb(0x36, 0x26, 0x1F); // --calm-soft
const INK: egui::Color32 = egui::Color32::from_rgb(0xF6, 0xED, 0xE9);       // --calm-ink
const TEXT: egui::Color32 = egui::Color32::from_rgb(0xEA, 0xDE, 0xD8);      // body text, a touch softer than ink
const ORANGE: egui::Color32 = egui::Color32::from_rgb(0xFF, 0x55, 0x00);    // --calm-accent (the app icon's orange)
const BORDER: egui::Color32 = egui::Color32::from_rgb(0x3F, 0x2E, 0x28);    // --calm-line
const MUTED: egui::Color32 = egui::Color32::from_rgb(0xB8, 0xA5, 0x9D);     // --calm-muted
const ART: egui::Color32 = egui::Color32::from_rgb(0x14, 0x0D, 0x0B);       // --calm-art: text-entry wells
/// Problems and success, readable on the brown page (the old #c0392b / #1e8e3e were too dark on it).
const BAD: egui::Color32 = egui::Color32::from_rgb(0xFF, 0x6B, 0x5B);
const GOOD: egui::Color32 = egui::Color32::from_rgb(0x4C, 0xD9, 0x7B);
/// CCTV recording (2026-12-01): the red of a camera's REC light.
const REC_RED: egui::Color32 = egui::Color32::from_rgb(0xF0, 0x44, 0x3A);
/// Rounded like the phone app's buttons and cards.
const ROUND: egui::CornerRadius = egui::CornerRadius::same(12);

/// Paint egui in the product's colours. Called once at startup.
/// The phone apps' fonts (owner, 2026-12-02: "the font looks old, use the same as the mobile app"): IBM Plex Sans for
/// text (the app calls it "Inter" in fonts.css), Plex SemiBold for emphasis, Space Grotesk for headings — the same
/// files as controller-ui/src/assets, embedded (all SIL Open Font License). egui's own fonts stay behind them as the
/// fallback for any symbol Plex lacks (●, ■, ×, emoji).
fn install_fonts(ctx: &egui::Context) {
    use egui::{FontData, FontDefinitions, FontFamily};
    use std::sync::Arc;
    let mut f = FontDefinitions::default();
    for (name, bytes) in [
        ("plex", &include_bytes!("../assets/fonts/plex-regular.ttf")[..]),
        ("plex-semi", &include_bytes!("../assets/fonts/plex-semibold.ttf")[..]),
        ("space", &include_bytes!("../assets/fonts/space-semibold.ttf")[..]),
    ] {
        f.font_data.insert(name.to_owned(), Arc::new(FontData::from_static(bytes)));
    }
    let fallback = f.families.get(&FontFamily::Proportional).cloned().unwrap_or_default();
    f.families.entry(FontFamily::Proportional).or_default().insert(0, "plex".to_owned());
    f.families.insert(FontFamily::Name(SEMI.into()), [vec!["plex-semi".to_owned()], fallback.clone()].concat());
    f.families.insert(FontFamily::Name(DISPLAY.into()), [vec!["space".to_owned(), "plex-semi".to_owned()], fallback].concat());
    ctx.set_fonts(f);
}
const SEMI: &str = "semi";
const DISPLAY: &str = "display";
fn semi() -> egui::FontFamily { egui::FontFamily::Name(SEMI.into()) }

fn apply_theme(ctx: &egui::Context) {
    use egui::Stroke;
    install_fonts(ctx);
    ctx.set_theme(egui::Theme::Dark);

    let mut v = egui::Visuals::dark();
    v.panel_fill = PAPER;
    v.window_fill = PAPER;
    v.extreme_bg_color = ART; // text-edit wells
    v.faint_bg_color = SURFACE;
    v.override_text_color = Some(TEXT);
    v.hyperlink_color = ORANGE;
    v.window_stroke = Stroke::new(1.0, BORDER);

    // `weak_bg_fill` is what an ordinary button actually paints with;
    // `bg_fill` is the checked/selected state. Both must be set or half the
    // widgets stay grey.
    v.widgets.noninteractive.bg_fill = SURFACE;
    v.widgets.noninteractive.weak_bg_fill = SURFACE;
    v.widgets.noninteractive.bg_stroke = Stroke::new(1.0, BORDER);
    v.widgets.noninteractive.fg_stroke = Stroke::new(1.0, TEXT);

    v.widgets.inactive.bg_fill = SURFACE_2;
    v.widgets.inactive.weak_bg_fill = SURFACE;
    v.widgets.inactive.bg_stroke = Stroke::new(1.0, BORDER);
    v.widgets.inactive.fg_stroke = Stroke::new(1.0, TEXT);

    v.widgets.hovered.bg_fill = SURFACE_2;
    v.widgets.hovered.weak_bg_fill = SURFACE_2;
    v.widgets.hovered.bg_stroke = Stroke::new(1.0, ORANGE);
    v.widgets.hovered.fg_stroke = Stroke::new(1.0, INK);

    v.widgets.active.bg_fill = ORANGE;
    v.widgets.active.weak_bg_fill = ORANGE;
    v.widgets.active.bg_stroke = Stroke::new(1.0, ORANGE);
    v.widgets.active.fg_stroke = Stroke::new(1.0, PAPER);

    v.selection.bg_fill = ORANGE.gamma_multiply(0.35);
    v.selection.stroke = Stroke::new(1.0, INK);

    // Rounded corners like the phone app (paint only: corner radius never changes a widget's size).
    for w in [&mut v.widgets.noninteractive, &mut v.widgets.inactive, &mut v.widgets.hovered, &mut v.widgets.active, &mut v.widgets.open] {
        w.corner_radius = ROUND;
    }
    v.window_corner_radius = egui::CornerRadius::same(16);
    v.menu_corner_radius = ROUND;

    ctx.set_visuals(v);
    let mut style = (*ctx.style_of(ctx.theme())).clone();
    style.spacing.item_spacing = egui::vec2(8.0, 6.0);
    style.spacing.button_padding = egui::vec2(12.0, 7.0);
    style.text_styles.insert(egui::TextStyle::Heading, egui::FontId::new(21.0, egui::FontFamily::Name(DISPLAY.into())));
    style.text_styles.insert(egui::TextStyle::Body, egui::FontId::proportional(14.0));
    style.text_styles.insert(egui::TextStyle::Button, egui::FontId::proportional(14.0));
    ctx.set_style_of(ctx.theme(), style);
}

/// Messages from worker threads back to the UI.
enum Msg {
    Update(Box<UpdateInfo>),
    DownloadProgress(u64, u64),
    DownloadDone(Result<std::path::PathBuf, String>),
    FeedbackDone(Result<(), String>),
    /// The PC's Wi-Fi address changed: redraw the QR (owner, 2026-11-22).
    LanIp(String),
}

#[derive(PartialEq)]
enum UpdateState {
    Idle,
    Checking,
    UpToDate,
    Available,
    Downloading,
    /// The user asked for a check and it did not get through. (The silent one at launch goes back to `Idle`.)
    CheckFailed,
    /// Downloading or starting the update failed. "Try again" asks for the version first: if a newer one went live in
    /// between, the checksum we have is the old one's and every further download would fail as well.
    Failed,
}

pub struct App {
    status: Arc<Status>,
    qr_texture: Option<egui::TextureHandle>,
    qr_payload: String,
    pairing_key: String,
    lan_ip: String,

    /// CamOS: the phone's live picture, shown where the QR is while a phone streams.
    preview_tex: Option<egui::TextureHandle>,
    preview_seq: u64,
    /// The user tapped "Show QR" while a phone camera is live.
    show_qr: bool,
    /// Last moment a CamOS picture was seen (keeps the camera screen up through a quick restart).
    last_live: Option<std::time::Instant>,
    /// A short note under the controls ("Colour looks needs Premium on the phone").
    notice: Option<(String, std::time::Instant)>,
    /// The window size last asked for: compact for the QR, taller for the CamOS controls.
    win_size: egui::Vec2,
    /// The pairing QR needs redrawing (the Wi-Fi address changed).
    qr_dirty: bool,
    /// Full-screen camera view (owner, 2026-11-22). Windowed full screen since 2026-11-29 (`windowed_full_screen`).
    fullscreen: bool,
    /// Diagnostic only: `GAMEPAD_FS_TEST=windowed` (or `exclusive`, the old way; `none` = measure only) makes the camera screen go full screen
    /// and back by itself, twice, and writes the longest frame stall after each switch to camos.log. Unset = off.
    fs_test: Option<(String, Option<std::time::Instant>, u8)>,
    /// Diagnostic only: `GAMEPAD_UI_DEMO=<file.png>` shows the camera screen with a sample phone (no phone needed),
    /// saves a picture of the window to that file after 3 s and closes. For checking the layout (2026-12-02).
    ui_demo: Option<(String, std::time::Instant, bool)>,
    /// The window's Windows handle (0 until the first frame), and its style and place before full screen.
    hwnd: isize,
    fs_saved: Option<(isize, [i32; 4])>,
    frame_prev: std::time::Instant,
    stall_watch: Option<(String, std::time::Instant, f32)>,
    /// Which screen was drawn last frame, and since when (for the fade-in when it changes).
    screen_kind: u8,
    screen_since: std::time::Instant,
    /// Window height being animated toward its target (smooth grow/shrink between screens).
    win_h_anim: f32,
    /// Where the QR button is, for the first-time tip that points at it.
    qr_btn: Option<egui::Rect>,
    /// CamOS connected: a normal, resizable window (owner, 2026-11-29); the QR window stays small and fixed.
    cam_mode: bool,
    /// Full screen: the controls panel is open, its slide (0..1), the top bar's fade, and the last mouse move.
    ctl_open: bool,
    ctl_anim: f32,
    bar_alpha: f32,
    last_mouse: std::time::Instant,
    /// The first-time tip ("show the QR again here") was dismissed (kept on disk).
    tip_seen: bool,
    /// CCTV: the recordings folder as typed in the box (applied when the box is left).
    cctv_folder: Option<String>,

    tx: Sender<Msg>,
    rx: Receiver<Msg>,

    update_state: UpdateState,
    update_info: Option<UpdateInfo>,
    /// Why the last check or update failed (shown when the mouse rests on the message).
    update_msg: String,
    /// The running (or last) check was asked for by the user, and the last one did not get through.
    check_by_hand: bool,
    /// A check that did not get through runs again by itself at this moment, quietly. The one at the start comes too
    /// early when Windows, or the router, has only just started.
    check_again: Option<std::time::Instant>,
    /// How long to wait after the next failure. It grows, so a PC without internet is not kept busy.
    check_wait: Duration,
    dl_done: u64,
    dl_total: u64,

    /// The small "What's new" box above the footer link, and where that link was drawn.
    notes_open: bool,
    notes_anchor: Option<egui::Rect>,
    /// Left edge of the footer row: the notes box opens from here, so it fits a narrow window.
    notes_left: f32,
    feedback_open: bool,
    feedback_email: String,
    feedback_message: String,
    feedback_status: String,
    feedback_ok: bool,
    feedback_sending: bool,
}

impl App {
    pub fn new(
        cc: &eframe::CreationContext<'_>,
        status: Arc<Status>,
        qr_payload: String,
        pairing_key: String,
        lan_ip: String,
        lan_ip_by_hand: bool,
    ) -> Self {
        let (tx, rx) = channel();
        let mut app = Self {
            status,
            qr_texture: None,
            qr_payload,
            pairing_key,
            lan_ip,
            preview_tex: None,
            preview_seq: 0,
            show_qr: false,
            last_live: None,
            notice: None,
            win_size: QR_WINDOW,
            qr_dirty: false,
            fullscreen: false,
            fs_test: std::env::var("GAMEPAD_FS_TEST").ok().filter(|m| m == "windowed" || m == "exclusive" || m == "none").map(|m| (m, None, 0)),
            ui_demo: std::env::var("GAMEPAD_UI_DEMO").ok().filter(|f| f.ends_with(".png")).map(|f| (f, std::time::Instant::now(), false)),
            frame_prev: std::time::Instant::now(),
            stall_watch: None,
            hwnd: 0,
            fs_saved: None,
            screen_kind: 0,
            screen_since: std::time::Instant::now(),
            win_h_anim: QR_WINDOW.y,
            qr_btn: None,
            cam_mode: false,
            ctl_open: false,
            ctl_anim: 0.0,
            bar_alpha: 1.0,
            last_mouse: std::time::Instant::now(),
            tip_seen: tip_file().map(|p| p.exists()).unwrap_or(false),
            cctv_folder: None,
            tx,
            rx,
            update_state: UpdateState::Idle,
            update_info: None,
            update_msg: String::new(),
            check_by_hand: false,
            check_again: None,
            check_wait: CHECK_AGAIN,
            dl_done: 0,
            dl_total: 0,
            // Diagnostic: GAMEPAD_UI_DEMO_NOTES=1 opens the box, so a GAMEPAD_UI_DEMO picture shows it.
            notes_open: std::env::var_os("GAMEPAD_UI_DEMO_NOTES").is_some(),
            notes_anchor: None,
            notes_left: 0.0,
            feedback_open: false,
            feedback_email: String::new(),
            feedback_message: String::new(),
            feedback_status: String::new(),
            feedback_ok: false,
            feedback_sending: false,
        };
        apply_theme(&cc.egui_ctx);
        app.build_qr_texture(&cc.egui_ctx);
        // Silent auto-check on launch, matching `_run_check(manual=False)`. Only
        // surfaces if an update is actually available — a launch-time popup
        // saying "you're up to date" is noise.
        app.start_update_check(&cc.egui_ctx, false);
        if !lan_ip_by_hand {
            app.watch_lan_ip(&cc.egui_ctx);
        }
        app
    }

    /// Watch the PC's Wi-Fi address and redraw the QR when it changes (a new network, a hotspot, a router that handed
    /// out a new address). Without this the window kept showing the old address and phones scanned a dead QR.
    /// Not started when the address was set by hand (--lan-ip). Until 2.4.2 it guessed that from "the address is
    /// already another one", so a change while the window was opening switched it off for good.
    fn watch_lan_ip(&self, ctx: &egui::Context) {
        let (tx, ctx, mut last) = (self.tx.clone(), ctx.clone(), self.lan_ip.clone());
        std::thread::Builder::new().name("lan-ip-watch".into()).spawn(move || {
            let mut seen = 0;
            let mut gone: Option<std::time::Instant> = None;
            loop {
                crate::netdetect::wait_for_address_change(&mut seen, Duration::from_secs(3));
                let now = crate::netdetect::lan_ip();
                if now == NO_NETWORK {
                    // Between two networks there is no address for a moment: keep the picture until it lasts.
                    if gone.get_or_insert_with(std::time::Instant::now).elapsed() < Duration::from_secs(4) {
                        continue;
                    }
                } else {
                    gone = None;
                }
                if now != last {
                    last = now.clone();
                    if tx.send(Msg::LanIp(now)).is_err() {
                        return;
                    }
                    ctx.request_repaint();
                }
            }
        }).ok();
    }

    /// Rasterise the pairing QR into a texture.
    ///
    /// Rendered at 1 module = 1 pixel and then scaled up with **nearest-neighbour**
    /// at draw time. Any smoothing here blurs module edges, and a blurry QR is a
    /// QR that phone cameras fail to decode — which would silently break the one
    /// functional element of this window.
    fn build_qr_texture(&mut self, ctx: &egui::Context) {
        let Some(modules) = crate::qr::modules(&self.qr_payload) else {
            eprintln!("warn: could not render the pairing QR — Wi-Fi pairing will not work");
            return;
        };
        let n = modules.len();
        const QUIET: usize = 4; // required quiet zone; without it scanners fail
        let dim = n + QUIET * 2;
        let mut pixels = vec![egui::Color32::WHITE; dim * dim];
        for (y, row) in modules.iter().enumerate() {
            for (x, &dark) in row.iter().enumerate() {
                if dark {
                    pixels[(y + QUIET) * dim + (x + QUIET)] = egui::Color32::BLACK;
                }
            }
        }
        let image = egui::ColorImage {
            size: [dim, dim],
            pixels,
            source_size: egui::vec2(dim as f32, dim as f32),
        };
        self.qr_texture = Some(ctx.load_texture(
            "pairing-qr",
            image,
            egui::TextureOptions::NEAREST,
        ));
    }

    /// `by_hand`: the user clicked "Check for updates", so a failure is told. The check at launch stays silent.
    fn start_update_check(&mut self, ctx: &egui::Context, by_hand: bool) {
        if self.update_state == UpdateState::Checking {
            self.check_by_hand |= by_hand; // a quiet one is running: its answer is now the one asked for
            return;
        }
        if self.update_state == UpdateState::Downloading {
            return;
        }
        self.update_state = UpdateState::Checking;
        self.check_by_hand = by_hand;
        if cfg!(test) {
            return; // the website counts every PC that asks: a unit test must not
        }
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let info = http::check_for_update(Duration::from_secs(10), 1);
            let _ = tx.send(Msg::Update(Box::new(info)));
            ctx.request_repaint(); // wake the UI; it may be idle
        });
    }

    fn start_download(&mut self, ctx: &egui::Context) {
        let Some(info) = self.update_info.clone() else { return };
        self.update_state = UpdateState::Downloading;
        self.dl_done = 0;
        self.dl_total = 0;
        let tx = self.tx.clone();
        let ctx2 = ctx.clone();
        std::thread::spawn(move || {
            let dest = std::env::temp_dir().join("GamepadServer-Setup.exe");
            // Throttle repaint requests: the progress callback fires per 64 KB
            // chunk, and waking the UI thread on every one of those would spend
            // more time repainting than downloading.
            let mut last_repaint = std::time::Instant::now();
            let r = http::download_update(
                &info.url,
                &dest,
                &info.sha256,
                Duration::from_secs(300),
                |done, total| {
                    let _ = tx.send(Msg::DownloadProgress(done, total));
                    if last_repaint.elapsed() > Duration::from_millis(100) {
                        last_repaint = std::time::Instant::now();
                        ctx2.request_repaint();
                    }
                },
            );
            let _ = tx.send(Msg::DownloadDone(r.map(|()| dest)));
            ctx2.request_repaint();
        });
    }

    fn start_feedback_send(&mut self, ctx: &egui::Context) {
        self.feedback_sending = true;
        self.feedback_status = "Sending…".into();
        self.feedback_ok = false;
        let (email, message) = (self.feedback_email.clone(), self.feedback_message.clone());
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let r = http::submit_feedback(&email, &message, Duration::from_secs(12));
            let _ = tx.send(Msg::FeedbackDone(r));
            ctx.request_repaint();
        });
    }

    fn drain_messages(&mut self, ctx: &egui::Context) {
        while let Ok(msg) = self.rx.try_recv() {
            match msg {
                Msg::Update(info) => {
                    if let Some((kind, _)) = info.error {
                        // Opened without internet: the footer stays as it is, and the check runs again by itself.
                        // Until 2.4.2 it said "Update failed", in red, for good.
                        self.check_again = Some(std::time::Instant::now() + self.check_wait);
                        self.check_wait = (self.check_wait * 4).min(Duration::from_secs(600));
                        self.update_state = if self.check_by_hand { UpdateState::CheckFailed } else { UpdateState::Idle };
                        self.update_msg = kind.message().into();
                    } else {
                        self.check_again = None;
                        self.update_state = if info.available { UpdateState::Available } else { UpdateState::UpToDate };
                        self.update_info = Some(*info);
                    }
                }
                Msg::DownloadProgress(d, t) => {
                    self.dl_done = d;
                    self.dl_total = t;
                }
                Msg::DownloadDone(Ok(path)) => {
                    // Hand off to the elevated installer and quit IMMEDIATELY.
                    // The installer must be able to replace our files, and our
                    // singleton mutex only frees on process exit — staying alive
                    // here is what makes an upgrade fail with "file in use".
                    match launch_installer_elevated(&path) {
                        Ok(()) => {
                            crate::wlan::restore_now();
                            std::process::exit(0)
                        }
                        Err(e) => {
                            self.update_state = UpdateState::Failed;
                            self.update_msg = e;
                        }
                    }
                }
                Msg::DownloadDone(Err(e)) => {
                    self.update_state = UpdateState::Failed;
                    self.update_msg = e;
                }
                Msg::LanIp(ip) => {
                    let port = self.qr_payload.split(',').nth(1).and_then(|p| p.parse::<u16>().ok()).unwrap_or(7777);
                    self.qr_payload = crate::pairing::qr_payload(&ip, port, &self.pairing_key);
                    self.lan_ip = ip;
                    self.qr_dirty = true;
                    // A new network: try at once, and it may take a moment until it reaches the internet.
                    self.check_wait = CHECK_AGAIN;
                    if self.check_again.is_some() && self.lan_ip != NO_NETWORK {
                        self.start_update_check(ctx, false);
                    }
                }
                Msg::FeedbackDone(r) => {
                    self.feedback_sending = false;
                    match r {
                        Ok(()) => {
                            self.feedback_ok = true;
                            self.feedback_status = "Thanks! Your feedback was sent.".into();
                        }
                        Err(e) => {
                            self.feedback_ok = false;
                            self.feedback_status = e;
                        }
                    }
                }
            }
        }
        if self.update_state == UpdateState::Idle && self.lan_ip != NO_NETWORK && self.check_again.is_some_and(|at| at <= std::time::Instant::now()) {
            self.start_update_check(ctx, false);
        }
    }
}

impl eframe::App for App {
    /// The motion-alert icon leaves the notification area with the server (camera/alert.rs).
    fn on_exit(&mut self, _gl: Option<&eframe::glow::Context>) {
        #[cfg(windows)]
        crate::camera::alert::remove();
    }

    /// The page colour. eframe 0.35 draws straight onto the window (there is no panel to paint `panel_fill`), so
    /// without this the window showed eframe's own near-black (12,12,12) instead of the theme (2026-11-13).
    fn clear_color(&self, _visuals: &egui::Visuals) -> [f32; 4] {
        PAPER.to_normalized_gamma_f32()
    }

    // Two screens (owner, 2026-11-22: "QR must dominate, minimum text; when CamOS connects, the server becomes the
    // phone's controls, based on the phone's plan; no scrolling"):
    //   • waiting  — the QR fills the window; one short line; address + key small; update / feedback as small links
    //   • CamOS    — the live picture, the phone's camera buttons, and its picture controls (locked ones greyed)
    fn ui(&mut self, ui: &mut egui::Ui, frame: &mut eframe::Frame) {
        #[cfg(windows)]
        if self.hwnd == 0 {
            use raw_window_handle::{HasWindowHandle, RawWindowHandle};
            if let Ok(h) = frame.window_handle() {
                if let RawWindowHandle::Win32(w) = h.as_raw() { self.hwnd = w.hwnd.get(); crate::camera::alert::set_window(self.hwnd); }
            }
        }
        #[cfg(not(windows))]
        let _ = frame;
        let ctx = ui.ctx().clone();
        self.drain_messages(&ctx);
        if self.qr_dirty {
            self.qr_dirty = false;
            self.build_qr_texture(&ctx);
        }

        let mut preview = crate::camera::preview::latest();
        let mut phone = crate::camera::remote::state();
        if self.ui_demo.is_some() {
            let (pw, ph) = (360u32, 640u32);
            let rgba: Vec<u8> = (0..pw * ph).flat_map(|i| { let (x, y) = (i % pw, i / pw); [40 + (x * 90 / pw) as u8, 30 + (y * 60 / ph) as u8, 28, 255] }).collect();
            preview = Some(crate::camera::preview::Preview { width: pw, height: ph, rgba, seq: 1 });
            phone = Some(crate::camera::remote::PhoneState {
                quality: 720, fps: 30, portrait: true, zoom: 1.5, zoom_min: 1.0, zoom_max: 8.0, ev_step: 0.33, ev_min: -6, ev_max: 6,
                hd: true, flash: true, other_lens: true, fps_options: vec![15, 24, 30, 60], ..Default::default()
            });
            self.ui_demo_step(&ctx);
        }
        if preview.is_some() {
            self.last_live = Some(std::time::Instant::now());
        } else if self.last_live.is_some_and(|t| t.elapsed() > LIVE_GRACE) {
            // The phone really stopped (not a quick restart for a new quality or shape).
            self.last_live = None;
            self.show_qr = false;
            self.preview_tex = None;
        }
        let camera_screen = self.last_live.is_some() && !self.show_qr;
        self.full_screen_test(&ctx, camera_screen);
        // Live: repaint at up to 60 Hz so the preview is as smooth as the phone (it was 15 Hz before).
        ctx.request_repaint_after(if self.last_live.is_some() { Duration::from_millis(16) } else { REPAINT_EVERY });
        if self.fullscreen && (!camera_screen || ctx.input(|i| i.key_pressed(egui::Key::Escape))) {
            self.set_fullscreen(&ctx, false);
        }
        // CamOS connected: a normal, resizable window; back to the small fixed QR window when it ends.
        let cam_mode = camera_screen && !self.feedback_open;
        if cam_mode != self.cam_mode {
            self.cam_mode = cam_mode;
            self.cam_window(&ctx, cam_mode);
        }
        let kind = if self.feedback_open { 2 } else if camera_screen && self.fullscreen { 3 } else if camera_screen { 1 } else { 0 };
        if kind != self.screen_kind {
            self.screen_kind = kind;
            self.screen_since = std::time::Instant::now();
        }
        // Fade the new screen in over a quarter second (ease-out), like the phone app's screen changes.
        let t = (self.screen_since.elapsed().as_secs_f32() / 0.25).min(1.0);
        let fade = 1.0 - (1.0 - t) * (1.0 - t);
        if t < 1.0 {
            ctx.request_repaint();
        }

        if self.fullscreen && camera_screen {
            self.fullscreen_view(ui, &ctx, preview.as_ref(), phone.as_ref(), fade);
            return;
        }

        let full = ui.max_rect();
        let footer_h = 30.0;
        let body = egui::Rect::from_min_max(full.min, egui::pos2(full.max.x, full.max.y - footer_h));
        let footer = egui::Rect::from_min_max(egui::pos2(full.min.x, full.max.y - footer_h), full.max);

        let used = ui.scope_builder(egui::UiBuilder::new().max_rect(body.shrink2(egui::vec2(16.0, 0.0))), |ui| {
            if fade < 1.0 { ui.multiply_opacity(fade.max(0.01)); }
            if self.feedback_open {
                self.feedback_screen(ui, &ctx);
            } else if camera_screen {
                self.camera_screen(ui, &ctx, preview.as_ref(), phone.as_ref());
            } else {
                self.qr_screen(ui);
            }
        }).response.rect;
        // The window hugs what it shows (no empty bands): measured each frame, resized when it changes by more than
        // a few pixels — compact around the QR, taller while the CamOS controls show, a row taller when chips wrap.
        let want = egui::vec2(QR_WINDOW.x, (used.max.y - full.min.y + 12.0 + footer_h).clamp(400.0, 820.0).round());
        // Just back from full screen, the window can still be wide for a frame or two: its layout then asks for a wrong
        // height, and the window wobbled 20-odd pixels. Wait until it is its normal width again.
        let still_wide = ctx.input(|i| i.viewport().inner_rect).is_some_and(|r| r.width() > want.x + 8.0);
        if !self.fullscreen && !self.cam_mode && !still_wide {
            // Grow / shrink smoothly toward the size this screen needs (about a quarter second), instead of a jump.
            let gap = want.y - self.win_h_anim;
            if gap.abs() > 1.0 {
                self.win_h_anim += if gap.abs() < 4.0 { gap } else { gap * 0.28 };
                ctx.request_repaint();
            }
            let now = egui::vec2(want.x, self.win_h_anim.round());
            if (now.y - self.win_size.y).abs() >= 1.0 {
                self.win_size = now;
                ctx.send_viewport_cmd(egui::ViewportCommand::MinInnerSize(egui::vec2(now.x, 380.0)));
                ctx.send_viewport_cmd(egui::ViewportCommand::InnerSize(now));
            }
        }

        // First time the camera screen shows: a tip pointing at the QR button.
        if camera_screen && !self.tip_seen && !self.feedback_open {
            if let Some(btn) = self.qr_btn {
                self.qr_tip(ui, btn);
            }
        }
        ui.scope_builder(egui::UiBuilder::new().max_rect(footer.shrink2(egui::vec2(14.0, 4.0))), |ui| {
            self.footer(ui, &ctx);
        });

    }
}

impl App {
    /// See `ui_demo`: ask for a screenshot after 3 s, save it when it arrives, then close.
    fn ui_demo_step(&mut self, ctx: &egui::Context) {
        let Some((path, start, asked)) = &mut self.ui_demo else { return };
        if !*asked && start.elapsed() > Duration::from_secs(3) {
            *asked = true;
            ctx.send_viewport_cmd(egui::ViewportCommand::Screenshot(Default::default()));
        }
        let shot = ctx.input(|i| i.raw.events.iter().find_map(|e| if let egui::Event::Screenshot { image, .. } = e { Some(image.clone()) } else { None }));
        if let Some(img) = shot {
            let [w, h] = img.size;
            let bytes: Vec<u8> = img.pixels.iter().flat_map(|c| c.to_array()).collect();
            if let Some(buf) = image::RgbaImage::from_raw(w as u32, h as u32, bytes) { let _ = buf.save(path.as_str()); }
            ctx.send_viewport_cmd(egui::ViewportCommand::Close);
        }
        ctx.request_repaint_after(Duration::from_millis(100));
    }

    /// See `fs_test`. Steps at 3, 8, 13 and 18 s after the camera screen first shows: on, off, on, off.
    fn full_screen_test(&mut self, ctx: &egui::Context, camera_screen: bool) {
        let frame_ms = self.frame_prev.elapsed().as_secs_f32() * 1000.0;
        self.frame_prev = std::time::Instant::now();
        if let Some((label, since, worst)) = &mut self.stall_watch {
            *worst = worst.max(frame_ms);
            if since.elapsed() > Duration::from_secs(2) {
                let line = format!("full screen test: {label}: longest frame in the 2 s after = {worst:.0} ms");
                #[cfg(windows)]
                crate::camera::stream::log(&line);
                eprintln!("{line}");
                self.stall_watch = None;
            }
        }
        let Some((mode, start, step)) = &mut self.fs_test else { return };
        if !camera_screen || *step >= 4 { return; }
        let t = start.get_or_insert_with(std::time::Instant::now).elapsed().as_secs_f32();
        if t < 3.0 + 5.0 * *step as f32 { return; }
        let on = *step % 2 == 0;
        *step += 1;
        let mode = mode.clone();
        if mode == "none" { // control run: measure at the same moments without switching
        } else if mode == "exclusive" { ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(on)); } else { self.windowed_full_screen(ctx, on); }
        if mode != "none" { self.fullscreen = on; }
        self.stall_watch = Some((format!("{mode} {}", if on { "enter" } else { "leave" }), std::time::Instant::now(), 0.0));
        ctx.request_repaint();
    }
}

impl App {
    /// The window for each screen (owner, 2026-11-29). CamOS connected: resizable with a maximise button, opened at a
    /// normal size (CAM_WINDOW, at most 85 % of the screen) in one step, moved only as far as needed to fit on the
    /// screen; the content fades in. Back to the QR: the small fixed window again.
    fn cam_window(&mut self, ctx: &egui::Context, on: bool) {
        use egui::ViewportCommand as V;
        if on {
            let (ppp, outer, inner) = ctx.input(|i| (i.viewport().native_pixels_per_point.unwrap_or(1.0), i.viewport().outer_rect, i.viewport().inner_rect));
            #[cfg(windows)]
            let work = if self.hwnd != 0 { win_full::work_area(self.hwnd) } else { None }
                .map(|[l, t, r, b]| egui::Rect::from_min_max(egui::pos2(l as f32 / ppp, t as f32 / ppp), egui::pos2(r as f32 / ppp, b as f32 / ppp)));
            #[cfg(not(windows))]
            let work: Option<egui::Rect> = None;
            let mut size = CAM_WINDOW;
            if let Some(w) = work { size = egui::vec2(size.x.min(w.width() * 0.85), size.y.min(w.height() * 0.88)).round(); }
            ctx.send_viewport_cmd(V::Resizable(true));
            ctx.send_viewport_cmd(V::EnableButtons { close: true, minimized: true, maximize: true });
            ctx.send_viewport_cmd(V::MinInnerSize(CAM_MIN));
            ctx.send_viewport_cmd(V::InnerSize(size));
            if let (Some(w), Some(o), Some(i)) = (work, outer, inner) {
                let frame = o.size() - i.size();
                let mut pos = o.min;
                if pos.x + size.x + frame.x > w.max.x { pos.x = (w.max.x - size.x - frame.x).max(w.min.x); }
                if pos.y + size.y + frame.y > w.max.y { pos.y = (w.max.y - size.y - frame.y).max(w.min.y); }
                if pos != o.min { ctx.send_viewport_cmd(V::OuterPosition(pos)); }
            }
        } else {
            ctx.send_viewport_cmd(V::Maximized(false));
            ctx.send_viewport_cmd(V::MinInnerSize(egui::vec2(QR_WINDOW.x, 380.0)));
            ctx.send_viewport_cmd(V::InnerSize(self.win_size));
            ctx.send_viewport_cmd(V::Resizable(false));
            ctx.send_viewport_cmd(V::EnableButtons { close: true, minimized: true, maximize: false });
        }
        self.screen_since = std::time::Instant::now();   // fade the new layout in
        ctx.request_repaint();
    }
}

/// "Full screen" = WINDOWED full screen (owner, 2026-11-29): no title bar, maximised over the screen ABOVE the taskbar.
///
/// Not the system's real full screen (`ViewportCommand::Fullscreen`): this window is drawn with OpenGL, and Windows'
/// graphics drivers treat a borderless OpenGL window that covers the WHOLE monitor as exclusive full screen. Going in and
/// out was a display-mode switch: the screen blanked and stalled for a moment each way (the "lot of lag" he reported).
/// So the window is moved and sized to the screen area ABOVE the taskbar of the monitor it is on: it never covers the
/// whole monitor, and the taskbar stays visible. It is done in ONE step (title bar off + one move-and-resize), because
/// every change of the window's size makes the graphics card rebuild the window's drawing surface, and doing it in
/// three steps (egui's title bar, position and size commands) sometimes froze the window for over half a second.
/// Measured 2026-11-29 with GAMEPAD_FS_TEST: old way 110-175 ms per switch; three steps 50 ms, sometimes 565 ms.
/// Not Windows' "maximise": a window with no title bar maximises over the taskbar too.
impl App {
    fn windowed_full_screen(&mut self, ctx: &egui::Context, on: bool) {
        #[cfg(windows)]
        if self.hwnd != 0 {
            if on {
                if self.fs_saved.is_none() { self.fs_saved = win_full::enter(self.hwnd); }
            } else if let Some(saved) = self.fs_saved.take() {
                win_full::leave(self.hwnd, saved);
            }
            ctx.request_repaint();
            return;
        }
        // No window handle (not Windows): the system's own full screen.
        ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(on));
    }
}

/// Windowed full screen with Windows' own calls (see `windowed_full_screen`).
#[cfg(windows)]
mod win_full {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, GetWindowRect, SetWindowLongPtrW, SetWindowPos, GWL_STYLE, SWP_FRAMECHANGED, SWP_NOACTIVATE,
        SWP_NOZORDER, WS_CAPTION, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_SYSMENU, WS_THICKFRAME,
    };

    /// Title bar off, then fill the screen above the taskbar. Returns the old style and place, for `leave`.
    pub fn enter(hwnd: isize) -> Option<(isize, [i32; 4])> {
        unsafe {
            let h = HWND(hwnd as *mut core::ffi::c_void);
            let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            if !GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mut info).as_bool() { return None; }
            let mut r = RECT::default();
            GetWindowRect(h, &mut r).ok()?;
            let style = GetWindowLongPtrW(h, GWL_STYLE);
            let frame = (WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX).0 as isize;
            SetWindowLongPtrW(h, GWL_STYLE, style & !frame);
            let w = info.rcWork;
            SetWindowPos(h, None, w.left, w.top, w.right - w.left, w.bottom - w.top,
                SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED).ok()?;
            Some((style, [r.left, r.top, r.right, r.bottom]))
        }
    }

    /// The screen area above the taskbar of the monitor the window is on (physical pixels).
    pub fn work_area(hwnd: isize) -> Option<[i32; 4]> {
        unsafe {
            let h = HWND(hwnd as *mut core::ffi::c_void);
            let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
            if !GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mut info).as_bool() { return None; }
            let w = info.rcWork;
            Some([w.left, w.top, w.right, w.bottom])
        }
    }

    /// The old style and place back, in one step.
    pub fn leave(hwnd: isize, (style, [l, t, r, b]): (isize, [i32; 4])) {
        unsafe {
            let h = HWND(hwnd as *mut core::ffi::c_void);
            SetWindowLongPtrW(h, GWL_STYLE, style);
            let _ = SetWindowPos(h, None, l, t, r - l, b - t, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
        }
    }
}

/// Starting window size (logical pixels): the QR + two lines + footer. After that the window sizes itself to fit.
const QR_WINDOW: egui::Vec2 = egui::vec2(430.0, 474.0);
/// The window while CamOS is connected: a normal desktop window (owner, 2026-11-29), and the smallest it may go.
const CAM_WINDOW: egui::Vec2 = egui::vec2(1180.0, 800.0);
const CAM_MIN: egui::Vec2 = egui::vec2(720.0, 520.0);

/// How long the camera screen stays up after the picture stops, so a quick restart (new quality or shape)
/// doesn't flash the QR screen.
const LIVE_GRACE: Duration = Duration::from_millis(3500);

impl App {
    // ── waiting: the QR, and almost nothing else ─────────────────────────────────────────────────────────────
    fn qr_screen(&mut self, ui: &mut egui::Ui) {
        ui.vertical_centered(|ui| {
            let qr = (ui.available_width() - 40.0).clamp(220.0, 320.0);
            let no_network = self.lan_ip == NO_NETWORK;
            ui.add_space(16.0);
            if let Some(tex) = &self.qr_texture {
                // White plate hugging the code (the quiet zone is baked into the texture; see build_qr_texture).
                const PAD: f32 = 10.0;
                ui.allocate_ui(egui::vec2(qr + PAD * 2.0, qr + PAD * 2.0), |ui| {
                    egui::Frame::new().fill(egui::Color32::WHITE).corner_radius(18.0).inner_margin(PAD).show(ui, |ui| {
                        // On no network there is nothing to scan: the code fades until there is.
                        let tint = if no_network { egui::Color32::from_white_alpha(24) } else { egui::Color32::WHITE };
                        ui.add(egui::Image::new(tex).fit_to_exact_size(egui::vec2(qr, qr)).tint(tint));
                    });
                });
            } else {
                ui.colored_label(BAD, "Pairing QR unavailable");
            }
            ui.add_space(14.0);

            if let Some(err) = self.status.fatal_error() {
                ui.colored_label(BAD, egui::RichText::new(err).size(13.0));
            } else if !self.status.running() {
                ui.colored_label(BAD, egui::RichText::new("Server is not running").size(13.0));
            } else {
                let players = self.status.players();
                if players.is_empty() {
                    let text = if no_network { "This PC is not connected to a network" } else { "Scan with GamepadOS or CamOS" };
                    ui.label(egui::RichText::new(text).size(15.0).color(INK));
                } else {
                    players_line(ui, &players);
                }
            }
            ui.add_space(6.0);
            let address = if no_network { "no address" } else { self.lan_ip.as_str() };
            ui.label(egui::RichText::new(format!("{address}  ·  {}", self.pairing_key)).size(12.0).color(MUTED));
            if self.last_live.is_some() {
                ui.add_space(8.0);
                if pill_button(ui, "Back to camera", false).clicked() {
                    self.show_qr = false;
                }
            }
        });
    }

    // ── CamOS connected: the picture and the phone's controls ────────────────────────────────────────────────
    // Owner, 2026-11-29: while CamOS is connected the window is a normal-sized, resizable window (the QR window stays
    // small and fixed). The picture fills the left and the phone's controls sit in a column on the right when there
    // is room; on a narrow window they stack. Full screen shows only the picture (`fullscreen_view`).
    fn camera_screen(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, preview: Option<&crate::camera::preview::Preview>, phone: Option<&crate::camera::remote::PhoneState>) {
        ui.add_space(10.0);
        self.camera_top_line(ui, ctx, preview.is_some());
        ui.add_space(8.0);
        let avail = ui.available_rect_before_wrap();
        let (pic, ctl) = if avail.width() >= 860.0 {
            let panel_w = 380.0;
            let gap = 18.0;
            (egui::Rect::from_min_max(avail.min, egui::pos2(avail.max.x - panel_w - gap, avail.max.y - 10.0)),
             egui::Rect::from_min_max(egui::pos2(avail.max.x - panel_w, avail.min.y), avail.max))
        } else {
            let pic_h = (avail.width() * 9.0 / 16.0).min(avail.height() * 0.55).round();
            let pic = egui::Rect::from_min_size(avail.min, egui::vec2(avail.width(), pic_h));
            (pic, egui::Rect::from_min_max(egui::pos2(avail.min.x, pic.max.y + 12.0), avail.max))
        };
        self.draw_picture(ui, ctx, pic, preview, phone, 14.0);
        ui.scope_builder(egui::UiBuilder::new().max_rect(ctl), |ui| {
            {
            let mut area = egui::ScrollArea::vertical().id_salt("camos-controls").auto_shrink([false, false]);
            // Layout check only (GAMEPAD_UI_DEMO + GAMEPAD_UI_DEMO_Y=<px>): start scrolled down.
            if self.ui_demo.is_some() { if let Some(y) = std::env::var("GAMEPAD_UI_DEMO_Y").ok().and_then(|v| v.parse::<f32>().ok()) { area = area.vertical_scroll_offset(y); } }
            area}.show(ui, |ui| {
                egui::Frame::new().inner_margin(egui::Margin { right: 14, ..Default::default() }).show(ui, |ui| self.phone_controls(ui, phone));
            });
        });
        ui.allocate_rect(avail, egui::Sense::hover());
    }

    /// Which phone, a way back to the QR (to pair another phone), and full screen.
    fn camera_top_line(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, live: bool) {
        ui.horizontal(|ui| {
            let (dot, _) = ui.allocate_exact_size(egui::vec2(10.0, 18.0), egui::Sense::hover());
            ui.painter().circle_filled(dot.center(), 4.0, if live { ORANGE } else { MUTED });
            #[cfg(windows)]
            let device = { let c = crate::camera::stream::status(); if c.device.is_empty() { "Phone".to_string() } else { c.device } };
            #[cfg(not(windows))]
            let device = "Phone".to_string();
            ui.label(egui::RichText::new(format!("CamOS  ·  {device}")).size(13.0).color(INK));
            #[cfg(windows)]
            {
                let rec = crate::camera::record::status();
                if let (true, Some(since)) = (rec.writing, rec.since) {
                    ui.add_space(6.0);
                    let (dot, _) = ui.allocate_exact_size(egui::vec2(10.0, 18.0), egui::Sense::hover());
                    // A slow blink, like a camera's REC light.
                    let on = (since.elapsed().as_millis() / 700) % 2 == 0;
                    ui.painter().circle_filled(dot.center(), 4.5, if on { REC_RED } else { REC_RED.gamma_multiply(0.35) });
                    ui.label(egui::RichText::new(format!("{} {}", if rec.motion_clip { "MOTION REC" } else { "REC" }, hms(since.elapsed()))).size(12.5).family(semi()).color(REC_RED));
                    ctx.request_repaint_after(Duration::from_millis(350));
                }
                if rec.motion_now {
                    ui.label(egui::RichText::new("Motion").size(12.0).family(semi()).color(ORANGE));
                }
            }
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let qr = icon_button(ui, Icon::Qr, false, 30.0).on_hover_text("Show the pairing QR");
                self.qr_btn = Some(qr.rect);
                if qr.clicked() {
                    self.show_qr = true;
                    self.dismiss_tip();
                }
                if icon_button(ui, Icon::Expand, false, 30.0).on_hover_text("Full screen (Esc to leave)").clicked() {
                    self.set_fullscreen(ctx, true);
                }
                let players = self.status.players();
                if !players.is_empty() {
                    ui.label(egui::RichText::new(format!("{} playing", players.len())).size(12.0).color(ORANGE));
                }
            });
        });
    }

    fn set_fullscreen(&mut self, ctx: &egui::Context, on: bool) {
        if on == self.fullscreen { return; }
        self.fullscreen = on;
        self.ctl_open = false;
        self.ctl_anim = 0.0;
        self.last_mouse = std::time::Instant::now();
        self.windowed_full_screen(ctx, on);
    }

    /// The picture, fitted (never cropped) in `rect`, with the LIVE pill. `radius` 0 = edge to edge (full screen).
    fn draw_picture(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, rect: egui::Rect, preview: Option<&crate::camera::preview::Preview>, phone: Option<&crate::camera::remote::PhoneState>, radius: f32) {
        let painter = ui.painter_at(rect);
        painter.rect_filled(rect, radius, if radius > 0.0 { ART } else { egui::Color32::BLACK });
        let Some(pv) = preview else {
            painter.text(rect.center(), egui::Align2::CENTER_CENTER, "Switching…", egui::FontId::proportional(14.0), MUTED);
            return;
        };
        if self.preview_tex.is_none() || self.preview_seq != pv.seq {
            let img = egui::ColorImage::from_rgba_unmultiplied([pv.width as usize, pv.height as usize], &pv.rgba);
            match &mut self.preview_tex {
                Some(t) => t.set(img, egui::TextureOptions::LINEAR),
                None => self.preview_tex = Some(ctx.load_texture("camos-preview", img, egui::TextureOptions::LINEAR)),
            }
            self.preview_seq = pv.seq;
        }
        if let Some(tex) = &self.preview_tex {
            let k = (rect.width() / pv.width as f32).min(rect.height() / pv.height as f32);
            let r = egui::Rect::from_center_size(rect.center(), egui::vec2(pv.width as f32 * k, pv.height as f32 * k));
            egui::Image::new(tex).corner_radius(radius).paint_at(ui, r);
        }
        if radius > 0.0 {
            if let Some(p) = phone { live_pill(&painter, rect.min + egui::vec2(10.0, 10.0), p, 1.0); }
        }
    }

    /// All the phone's controls: the main buttons, then one row per setting. Locked items (the phone's plan) show a
    /// lock and do nothing but say why.
    fn phone_controls(&mut self, ui: &mut egui::Ui, phone: Option<&crate::camera::remote::PhoneState>) {
        use crate::camera::remote::{self, LOOKS, cmd_action, cmd_set};
        use serde_json::json;

        let Some(p) = phone else {
            // A phone app from before remote control: picture only.
            ui.label(egui::RichText::new("Update CamOS on your phone for controls here").size(12.0).color(MUTED));
            return;
        };
        let ask = |json: String| { remote::send(&json); };

        // Main actions (2026-12-02: one row of 4 icons + Record + Stop was wider than the panel and cut Stop off).
        // Record and Stop share the width; the camera's own buttons go on the row below and wrap if needed.
        let half = ((ui.available_width() - 8.0) / 2.0).floor().max(90.0);
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 8.0;
            // CCTV recording (free, 2026-12-01): saved on this PC, exactly the video the phone sends.
            #[cfg(windows)]
            {
                let rec = crate::camera::record::status();
                let (text, fill, ink) = if rec.manual { ("Stop recording", REC_RED, INK) } else { ("Record", SURFACE, REC_RED) };
                let b = egui::Button::new("").fill(fill).stroke(egui::Stroke::new(1.0, REC_RED.gamma_multiply(0.6))).corner_radius(14.0);
                let r = ui.add_sized([half, 44.0], b).on_hover_text(if rec.manual { "Stop recording" } else { "Record to this PC (free). Saved in 10-minute files." });
                // The label with a drawn REC dot (or a stop square while recording), centred together.
                let g = ui.painter().layout_no_wrap(text.to_string(), egui::FontId::new(14.0, semi()), ink);
                let icon = 10.0;
                let x0 = r.rect.center().x - (icon + 8.0 + g.size().x) / 2.0;
                let c = egui::pos2(x0 + icon / 2.0, r.rect.center().y);
                if rec.manual {
                    ui.painter().rect_filled(egui::Rect::from_center_size(c, egui::vec2(icon, icon)), 2.0, ink);
                } else {
                    ui.painter().circle_filled(c, icon / 2.0, REC_RED);
                }
                ui.painter().galley(egui::pos2(x0 + icon + 8.0, r.rect.center().y - g.size().y / 2.0), g, ink);
                if r.clicked() {
                    crate::camera::record::set_manual(!rec.manual);
                }
            }
            if ui.add_sized([half, 44.0], egui::Button::new(egui::RichText::new("Stop camera").size(14.0).color(PAPER).family(semi())).fill(ORANGE).corner_radius(14.0))
                .on_hover_text("Stop streaming from the phone").clicked() {
                ask(cmd_action("stop"));
            }
        });
        ui.add_space(8.0);
        ui.horizontal_wrapped(|ui| {
            ui.spacing_mut().item_spacing = egui::vec2(8.0, 8.0);
            if p.other_lens && icon_button(ui, Icon::Switch, false, 42.0).on_hover_text("Switch camera").clicked() {
                ask(cmd_action("flip"));
            }
            if p.flash && icon_button(ui, Icon::Flash, p.torch, 42.0).on_hover_text(if p.torch { "Flashlight off" } else { "Flashlight on" }).clicked() {
                ask(cmd_set("torch", json!(!p.torch)));
            }
            let (icon, tip) = if p.portrait { (Icon::Wide, "Switch to a wide picture") } else { (Icon::Tall, "Switch to a tall picture") };
            if icon_button(ui, icon, false, 42.0).on_hover_text(tip).clicked() {
                ask(cmd_action("reshape"));
            }
            if icon_button(ui, Icon::Moon, false, 42.0).on_hover_text("Dim the phone screen (keeps streaming)").clicked() {
                ask(cmd_action("dim"));
            }
        });
        #[cfg(windows)]
        {
            let rec = crate::camera::record::status();
            if !rec.error.is_empty() {
                ui.add_space(4.0);
                ui.label(egui::RichText::new(&rec.error).size(12.0).color(BAD));
            } else if rec.writing {
                ui.add_space(4.0);
                ui.label(egui::RichText::new(format!("Saving {}", rec.file)).size(12.0).color(MUTED));
            } else if rec.manual {
                ui.add_space(4.0);
                ui.label(egui::RichText::new("Recording starts with the next picture…").size(12.0).color(MUTED));
            }
        }
        ui.add_space(14.0);

        // ── Settings (owner, 2026-12-03: the chip-and-bubble look was "childish"). Settings-app style instead: a label
        // on the left and one proper control on the right — segmented bars for choices, switches for on/off, a
        // dropdown for colour looks — on flat sections with small headings. ──
        let mut locked_tap: Option<&str> = None;
        let section = |ui: &mut egui::Ui, title: &str, body: &mut dyn FnMut(&mut egui::Ui)| {
            ui.label(egui::RichText::new(title.to_uppercase()).size(11.0).family(semi()).color(MUTED));
            ui.add_space(4.0);
            egui::Frame::new().fill(SURFACE).corner_radius(12.0).inner_margin(egui::Margin::symmetric(14, 6)).show(ui, |ui| {
                ui.set_width(ui.available_width());
                body(ui);
            });
            ui.add_space(14.0);
        };

        section(ui, "Camera", &mut |ui| {
            // No zoom row for a lens with nothing to zoom (the front camera stays at 1×, 2026-11-29).
            if p.zoom_max > p.zoom_min + 0.01 {
                setting_row(ui, "Zoom", |ui| {
                    let (dec, inc) = stepper(ui, &format!("{:.1}×", p.zoom), p.zoom > p.zoom_min + 0.01, p.zoom < p.zoom_max - 0.01);
                    if dec { ask(cmd_set("zoom", json!(((p.zoom - 0.5).max(p.zoom_min) * 10.0).round() / 10.0))); }
                    if inc { ask(cmd_set("zoom", json!(((p.zoom + 0.5).min(p.zoom_max) * 10.0).round() / 10.0))); }
                });
            }
            setting_row(ui, "Brightness", |ui| {
                let ev = p.ev as f32 * p.ev_step;
                let (dec, inc) = stepper(ui, &format!("{}{:.1}", if ev > 0.0 { "+" } else { "" }, ev), p.ev > p.ev_min, p.ev < p.ev_max);
                let step = if p.ev_step > 0.0 { (0.34 / p.ev_step).round().max(1.0) as i32 } else { 1 };
                if dec { ask(cmd_set("ev", json!((p.ev - step).max(p.ev_min)))); }
                if inc { ask(cmd_set("ev", json!((p.ev + step).min(p.ev_max)))); }
            });
            setting_row(ui, "Quality", |ui| {
                let qs = [480u32, 720, 1080];
                let locked = [false, false, !p.hd];
                if let Some(i) = segmented(ui, "quality", &["480p", "720p", "1080p"], qs.iter().position(|&q| q == p.quality), &locked) {
                    if locked[i] { locked_tap = Some("1080p HD"); } else if p.quality != qs[i] { ask(cmd_set("quality", json!(qs[i]))); }
                }
            });
            // Frame rate from the PC (owner, 2026-11-29): the rates this lens can film; the phone restarts the stream.
            setting_row(ui, "Frame rate", |ui| {
                let opts: Vec<u32> = if p.fps_options.is_empty() { vec![15, 24, 30, 60] } else { p.fps_options.clone() };
                let labels: Vec<String> = opts.iter().map(|f| f.to_string()).collect();
                let refs: Vec<&str> = labels.iter().map(|s| s.as_str()).collect();
                if let Some(i) = segmented(ui, "fps", &refs, opts.iter().position(|&f| f == p.fps), &[]) {
                    if p.fps != opts[i] { ask(cmd_set("fps", json!(opts[i]))); }
                }
            });
            if toggle_row(ui, "Mirror", "Flip the picture left to right", p.flip_out, false) {
                ask(cmd_set("flipOut", json!(!p.flip_out)));
            }
        });

        section(ui, "Effects", &mut |ui| {
            setting_row(ui, "Colour look", |ui| {
                let current = LOOKS.iter().find(|(k, _)| *k == p.look).map(|(_, l)| *l).unwrap_or("None");
                egui::ComboBox::from_id_salt("camos-look").selected_text(current).width(130.0).show_ui(ui, |ui| {
                    for (key, label) in LOOKS {
                        let locked = !p.premium && key != "none";
                        let text = if locked { format!("{label}  · Premium") } else { label.to_string() };
                        if ui.selectable_label(p.look == key, text).clicked() {
                            if locked { locked_tap = Some("Colour looks"); } else { ask(cmd_set("look", json!(key))); }
                        }
                    }
                });
            });
            setting_row(ui, "Smoothing", |ui| {
                let now = if p.smooth < 0.2 { 0 } else if p.smooth < 0.6 { 1 } else { 2 };
                let locked = [false, !p.premium, !p.premium];
                if let Some(i) = segmented(ui, "smooth", &["Off", "Low", "High"], Some(now), &locked) {
                    if locked[i] { locked_tap = Some("Face smoothing"); } else { ask(cmd_set("smooth", json!([0.0, 0.4, 0.8][i]))); }
                }
            });
            let locked = !p.premium;
            if toggle_row(ui, "Low-light boost", "Brightens a dark room", p.low_light, locked) {
                if locked { locked_tap = Some("Low-light boost"); } else { ask(cmd_set("lowLight", json!(!p.low_light))); }
            }
            // (Auto-framing stays on the phone; its control left the PC window on 2026-11-29, owner's call.)
            if toggle_row(ui, "Background blur", "Blurs the room behind the person", p.blur, locked) {
                if locked { locked_tap = Some("Background blur"); } else { ask(cmd_set("blur", json!(!p.blur))); }
            }
        });

        // ── Security camera (CCTV, owner 2026-12-01): recording is free; motion alerts and recording on motion are
        // Pro. Motion is detected here on the PC (camera/motion.rs), so the phone does no extra work. ──
        #[cfg(windows)]
        {
            use crate::camera::{motion::Sensitivity, record};
            let mut st = record::settings();
            let before = st.clone();
            let pro = p.premium;
            let folder = self.cctv_folder.get_or_insert_with(|| st.dir().display().to_string());
            section(ui, "Security camera", &mut |ui| {
                // The phone is a security camera saving here (CamOS 1.1): its own motion choices apply while it is.
                if let Some(c) = record::phone_cctv() {
                    ui.label(egui::RichText::new(format!("The phone's security camera saves its clips on this PC{}. Its own motion settings apply while it is connected.",
                        if c.store == "auto" { " while connected" } else { "" })).size(12.0).color(MUTED));
                    ui.add_space(6.0);
                }
                if toggle_row(ui, "Motion alerts", "A Windows notification with a sound when something moves (at most one every 30 s)", st.alerts && pro, !pro) {
                    if pro { st.alerts = !st.alerts; } else { locked_tap = Some("Motion alerts"); }
                }
                if toggle_row(ui, "Record on motion", "Saves a clip whenever something moves, starting a few seconds before it", st.motion_record && pro, !pro) {
                    if pro { st.motion_record = !st.motion_record; } else { locked_tap = Some("Recording on motion"); }
                }
                if pro && (st.alerts || st.motion_record) {
                    setting_row(ui, "Sensitivity", |ui| {
                        let vals = [Sensitivity::Low, Sensitivity::Medium, Sensitivity::High];
                        if let Some(i) = segmented(ui, "sens", &["Low", "Medium", "High"], vals.iter().position(|&v| v == st.sensitivity), &[]) {
                            st.sensitivity = vals[i];
                        }
                    });
                    if let Some(at) = record::status().last_alert {
                        ui.label(egui::RichText::new(format!("Last motion: {} ago", ago(at.elapsed()))).size(12.0).color(MUTED));
                        ui.add_space(4.0);
                    }
                }
                // 0 = forever / no limit, the default (owner, 2026-12-02: don't delete older recordings).
                const DAYS: [u32; 11] = [0, 1, 2, 3, 7, 14, 30, 60, 90, 180, 365];
                const GBS: [u32; 10] = [0, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
                setting_row(ui, "Keep recordings", |ui| {
                    let days = if st.keep_days == 0 { "Forever".to_string() } else { format!("{} day{}", st.keep_days, if st.keep_days == 1 { "" } else { "s" }) };
                    let (dec, inc) = stepper(ui, &days, st.keep_days > DAYS[0], st.keep_days < DAYS[DAYS.len() - 1]);
                    if dec { st.keep_days = DAYS.iter().rev().copied().find(|&d| d < st.keep_days).unwrap_or(DAYS[0]); }
                    if inc { st.keep_days = DAYS.iter().copied().find(|&d| d > st.keep_days).unwrap_or(DAYS[DAYS.len() - 1]); }
                });
                setting_row(ui, "Size limit", |ui| {
                    let size = if st.max_gb == 0 { "None".to_string() } else { format!("{} GB", st.max_gb) };
                    let (dec, inc) = stepper(ui, &size, st.max_gb > GBS[0], st.max_gb < GBS[GBS.len() - 1]);
                    if dec { st.max_gb = GBS.iter().rev().copied().find(|&g| g < st.max_gb).unwrap_or(GBS[0]); }
                    if inc { st.max_gb = GBS.iter().copied().find(|&g| g > st.max_gb).unwrap_or(GBS[GBS.len() - 1]); }
                });
                setting_row(ui, "Folder", |ui| {
                    if ui.add(egui::Button::new(egui::RichText::new("Open").size(12.5)).corner_radius(8.0).min_size(egui::vec2(64.0, 28.0)))
                        .on_hover_text("Open the recordings in Explorer").clicked() {
                        record::set_settings(st.clone());
                        record::open_folder();
                    }
                });
                let r = ui.add(egui::TextEdit::singleline(folder).desired_width(f32::INFINITY).font(egui::FontId::proportional(12.0)));
                if r.lost_focus() {
                    let typed = folder.trim().to_string();
                    st.folder = if typed.is_empty() || std::path::Path::new(&typed) == record::default_dir() { String::new() } else { typed };
                    *folder = st.dir().display().to_string();
                }
                ui.add_space(6.0);
                let note = if st.keep_days == 0 && st.max_gb == 0 {
                    "Kept until you delete them. Recording pauses if the disk is almost full."
                } else {
                    "Recordings past this limit are deleted automatically (only CamOS's own files)."
                };
                ui.label(egui::RichText::new(note).size(11.5).color(MUTED));
                ui.add_space(6.0);
            });
            if st != before {
                if !st.alerts { crate::camera::alert::remove(); }
                record::set_settings(st);
            }
        }

        if let Some(what) = locked_tap {
            self.notice = Some((format!("{what} needs Premium on the phone"), std::time::Instant::now()));
        }
        if let Some((msg, at)) = &self.notice {
            if at.elapsed() < Duration::from_secs(3) {
                ui.add_space(4.0);
                ui.label(egui::RichText::new(msg).size(12.0).color(ORANGE));
            } else {
                self.notice = None;
            }
        }
    }

    /// Full screen (owner, 2026-11-29): only the picture, edge to edge. A small bar at the top (Controls / leave full
    /// screen) fades in when the mouse moves and out after 2.5 s still, with the pointer hidden; "Controls" slides a
    /// panel with every control in from the right. Esc leaves full screen.
    fn fullscreen_view(&mut self, ui: &mut egui::Ui, ctx: &egui::Context, preview: Option<&crate::camera::preview::Preview>, phone: Option<&crate::camera::remote::PhoneState>, fade: f32) {
        let full = ui.max_rect();
        ui.painter().rect_filled(full, 0.0, egui::Color32::BLACK);
        if fade < 1.0 { ui.multiply_opacity(fade.max(0.01)); }
        self.draw_picture(ui, ctx, full, preview, phone, 0.0);

        let dt = ctx.input(|i| i.stable_dt).clamp(0.0, 0.05);
        let moved = ctx.input(|i| i.pointer.delta() != egui::Vec2::ZERO || i.pointer.any_down());
        if moved { self.last_mouse = std::time::Instant::now(); }
        let show_bar = self.ctl_open || self.last_mouse.elapsed() < Duration::from_millis(2500);
        let step = dt / 0.18;
        self.bar_alpha = if show_bar { (self.bar_alpha + step).min(1.0) } else { (self.bar_alpha - step).max(0.0) };
        self.ctl_anim = if self.ctl_open { (self.ctl_anim + dt / 0.22).min(1.0) } else { (self.ctl_anim - dt / 0.18).max(0.0) };
        if (self.bar_alpha > 0.0 && self.bar_alpha < 1.0) || (self.ctl_anim > 0.0 && self.ctl_anim < 1.0) { ctx.request_repaint(); }
        if self.bar_alpha <= 0.0 { ctx.set_cursor_icon(egui::CursorIcon::None); }
        else if !show_bar { ctx.request_repaint_after(Duration::from_millis(30)); }

        // LIVE pill, top left (with the bar).
        if self.bar_alpha > 0.0 {
            if let Some(p) = phone { live_pill(ui.painter(), full.min + egui::vec2(18.0, 18.0), p, self.bar_alpha); }
        }
        // Recording stays visible in full screen even when the bar has faded (it must never look like it stopped).
        #[cfg(windows)]
        {
            let rec = crate::camera::record::status();
            if let (true, Some(since)) = (rec.writing, rec.since) {
                let text = format!("{} {}", if rec.motion_clip { "MOTION REC" } else { "REC" }, hms(since.elapsed()));
                let g = ui.painter().layout_no_wrap(text, egui::FontId::proportional(11.0), INK);
                let at = full.min + egui::vec2(18.0, if self.bar_alpha > 0.0 { 50.0 } else { 18.0 });
                let pill = egui::Rect::from_min_size(at, g.size() + egui::vec2(26.0, 10.0));
                ui.painter().rect_filled(pill, 999.0, egui::Color32::from_rgba_unmultiplied(9, 6, 5, 190));
                ui.painter().circle_filled(pill.left_center() + egui::vec2(10.0, 0.0), 3.5, REC_RED);
                ui.painter().galley(pill.min + egui::vec2(18.0, 5.0), g, INK);
                ctx.request_repaint_after(Duration::from_millis(500));
            }
        }

        // The bar: Controls · Leave full screen.
        if self.bar_alpha > 0.0 {
            let bar = egui::Rect::from_center_size(egui::pos2(full.center().x, full.min.y + 34.0), egui::vec2(220.0, 46.0));
            ui.scope_builder(egui::UiBuilder::new().max_rect(bar), |ui| {
                ui.multiply_opacity(self.bar_alpha);
                egui::Frame::new().fill(egui::Color32::from_rgba_unmultiplied(20, 13, 11, 225)).corner_radius(999.0)
                    .inner_margin(egui::Margin::symmetric(8, 5)).show(ui, |ui| {
                        ui.horizontal(|ui| {
                            ui.spacing_mut().item_spacing.x = 8.0;
                            if pill_button(ui, if self.ctl_open { "Hide controls" } else { "Controls" }, self.ctl_open).clicked() {
                                self.ctl_open = !self.ctl_open;
                            }
                            if icon_button(ui, Icon::Shrink, false, 34.0).on_hover_text("Exit full screen (Esc)").clicked() {
                                self.set_fullscreen(ctx, false);
                            }
                        });
                    });
            });
        }

        // The controls panel, sliding in from the right.
        if self.ctl_anim > 0.0 {
            let e = 1.0 - (1.0 - self.ctl_anim).powi(3);
            let w = 380.0_f32.min(full.width() * 0.9);
            let panel = egui::Rect::from_min_max(egui::pos2(full.max.x - w * e, full.min.y + 72.0), egui::pos2(full.max.x - w * e + w, full.max.y - 16.0));
            ui.scope_builder(egui::UiBuilder::new().max_rect(panel), |ui| {
                ui.multiply_opacity(e.max(0.01));
                egui::Frame::new().fill(egui::Color32::from_rgba_unmultiplied(26, 18, 16, 240))
                    .corner_radius(egui::CornerRadius { nw: 16, sw: 16, ne: 0, se: 0 })
                    .inner_margin(egui::Margin::same(16)).show(ui, |ui| {
                        ui.set_min_size(panel.size() - egui::vec2(32.0, 32.0));
                        egui::ScrollArea::vertical().id_salt("camos-fs-controls").auto_shrink([false, false]).show(ui, |ui| {
                            egui::Frame::new().inner_margin(egui::Margin { right: 12, ..Default::default() }).show(ui, |ui| self.phone_controls(ui, phone));
                        });
                    });
            });
        }
    }

    // ── footer: version / update and feedback as small links ─────────────────────────────────────────────────
    fn footer(&mut self, ui: &mut egui::Ui, ctx: &egui::Context) {
        self.notes_anchor = None;
        // The thank-you after sending feedback gets the whole line for its 3 seconds; beside the links it does not fit.
        if let Some((msg, at)) = &self.notice {
            if at.elapsed() < Duration::from_secs(3) && self.last_live.is_none() {
                ui.horizontal(|ui| ui.label(egui::RichText::new(msg).size(12.0).color(GOOD)));
                return;
            }
        }
        ui.horizontal(|ui| {
            match self.update_state {
                UpdateState::Available => {
                    if pill_button(ui, "Install update", true).clicked() {
                        self.start_download(ctx);
                    }
                    self.notes_link(ui);
                }
                UpdateState::Downloading => {
                    let pct = if self.dl_total > 0 { self.dl_done * 100 / self.dl_total } else { 0 };
                    ui.label(egui::RichText::new(format!("Updating {pct}%")).size(12.0).color(MUTED));
                }
                UpdateState::CheckFailed | UpdateState::Failed => {
                    let check = self.update_state == UpdateState::CheckFailed;
                    let (text, color) = if check { ("Couldn't check for updates", MUTED) } else { ("Update failed", BAD) };
                    ui.label(egui::RichText::new(text).size(12.0).color(color)).on_hover_text(&self.update_msg);
                    ui.label(egui::RichText::new("·").size(12.0).color(MUTED));
                    if link(ui, "Try again").clicked() {
                        self.start_update_check(ctx, true);
                    }
                    ui.label(egui::RichText::new("·").size(12.0).color(MUTED));
                    ui.hyperlink_to(egui::RichText::new("Download").size(12.0), http::DOWNLOAD_PAGE_URL);
                }
                // (Not when a failed one runs again by itself.)
                UpdateState::Checking if self.check_by_hand || self.check_again.is_none() => {
                    ui.label(egui::RichText::new("Checking…").size(12.0).color(MUTED));
                }
                _ => {
                    let test = if crate::TEST_BUILD { " TEST" } else { "" }; // a test build says so
                    ui.label(egui::RichText::new(format!("v{}{test}", http::APP_VERSION)).size(12.0).color(MUTED));
                    if link(ui, if self.update_state == UpdateState::UpToDate { "Up to date · check again" } else { "Check for updates" }).clicked() {
                        self.start_update_check(ctx, true);
                    }
                    self.notes_link(ui);
                }
            }
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if !self.feedback_open && link(ui, "Feedback").clicked() {
                    self.feedback_open = true;
                    self.feedback_status.clear();
                }
            });
        });
        // While the link is hidden (checking / downloading / failed) the box hides with it.
        if self.notes_open && self.notes_anchor.is_some() {
            self.notes_popup(ui);
        }
    }

    /// "What's new" beside the update link; a click opens or closes the notes box.
    fn notes_link(&mut self, ui: &mut egui::Ui) {
        ui.label(egui::RichText::new("·").size(12.0).color(MUTED));
        let r = link(ui, "What's new");
        if r.clicked() {
            self.notes_open = !self.notes_open;
        }
        self.notes_anchor = Some(r.rect);
        self.notes_left = ui.min_rect().left();
    }

    /// The small notes box, floating above the footer from its left edge (fits a narrow window). When an update is waiting it shows THAT
    /// version's notes (from the website, set in the portal); otherwise this version's own notes.
    fn notes_popup(&mut self, ui: &mut egui::Ui) {
        let Some(anchor) = self.notes_anchor else { return };
        let (title, lines): (String, Vec<String>) = match (&self.update_state, &self.update_info) {
            (UpdateState::Available, Some(info)) => {
                let mut l: Vec<String> = info
                    .notes
                    .lines()
                    .map(|x| x.trim().trim_start_matches(['-', '*', '•']).trim().to_string())
                    .filter(|x| !x.is_empty())
                    .take(6)
                    .collect();
                if l.is_empty() {
                    l.push("Fixes and improvements".into());
                }
                (format!("New in v{}", info.latest), l)
            }
            _ => (format!("New in v{}", http::APP_VERSION), WHATS_NEW.iter().map(|s| s.to_string()).collect()),
        };
        let shown = egui::Area::new(egui::Id::new("whats-new"))
            .order(egui::Order::Foreground)
            .pivot(egui::Align2::LEFT_BOTTOM)
            .fixed_pos(egui::pos2(self.notes_left, anchor.top() - 8.0))
            .show(ui.ctx(), |ui| {
                egui::Frame::new()
                    .fill(SURFACE_2)
                    .stroke(egui::Stroke::new(1.0, BORDER))
                    .corner_radius(ROUND)
                    .inner_margin(egui::Margin::same(12))
                    .show(ui, |ui| {
                        ui.set_max_width(260.0);
                        ui.label(egui::RichText::new(title).size(13.0).color(INK).strong());
                        ui.add_space(4.0);
                        for l in &lines {
                            ui.label(egui::RichText::new(format!("•  {l}")).size(12.0).color(TEXT));
                        }
                    });
            });
        // Any click outside the box closes it (a click on the link itself toggles it above).
        let outside = ui.ctx().input(|i| {
            i.pointer.any_click() && i.pointer.interact_pos().is_some_and(|p| !anchor.contains(p) && !shown.response.rect.contains(p))
        });
        if outside {
            self.notes_open = false;
        }
    }
}

/// What's new in THIS build, shown by the footer's "What's new" link. Plain words, 3–4 short lines.
/// Rewrite it with every version bump (Cargo.toml, build.rs, http.rs, installer .iss).
const WHATS_NEW: &[&str] = &[
    "Less lag on Wi-Fi, steadier connection",
    "Finer, smoother sticks with GamepadOS 2.2.0",
    "Keeps your player number on a new network",
    "Faster vibration with USB debugging",
];

/// Where "the first-time tip was dismissed" is remembered (next to the pairing key).
fn tip_file() -> Option<std::path::PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|d| std::path::PathBuf::from(d).join("GamepadServer").join("tip-qr-button.seen"))
}

impl App {
    fn dismiss_tip(&mut self) {
        if !self.tip_seen {
            self.tip_seen = true;
            if let Some(p) = tip_file() {
                let _ = std::fs::create_dir_all(p.parent().unwrap_or(std::path::Path::new(".")));
                let _ = std::fs::write(p, b"1");
            }
        }
    }

    /// A small bubble under the QR button with an arrow pointing up at it: "Show the QR code again here".
    fn qr_tip(&mut self, ui: &mut egui::Ui, btn: egui::Rect) {
        let w = 210.0;
        let top = btn.max.y + 10.0;
        let right = btn.max.x + 6.0;
        let rect = egui::Rect::from_min_max(egui::pos2(right - w, top), egui::pos2(right, top + 66.0));
        let p = ui.ctx().layer_painter(egui::LayerId::new(egui::Order::Foreground, egui::Id::new("qr-tip")));
        p.rect(rect, 12.0, SURFACE_2, egui::Stroke::new(1.0, ORANGE), egui::StrokeKind::Inside);
        let tip = btn.center_bottom() + egui::vec2(0.0, 2.0);
        p.add(egui::Shape::convex_polygon(vec![tip, egui::pos2(tip.x - 7.0, top + 0.5), egui::pos2(tip.x + 7.0, top + 0.5)], SURFACE_2, egui::Stroke::NONE));
        p.line_segment([tip, egui::pos2(tip.x - 7.0, top)], egui::Stroke::new(1.0, ORANGE));
        p.line_segment([tip, egui::pos2(tip.x + 7.0, top)], egui::Stroke::new(1.0, ORANGE));
        p.text(rect.min + egui::vec2(12.0, 10.0), egui::Align2::LEFT_TOP, "Show the QR code again here", egui::FontId::proportional(13.0), INK);
        let got = egui::Rect::from_min_size(rect.min + egui::vec2(12.0, 36.0), egui::vec2(60.0, 22.0));
        p.text(got.left_center(), egui::Align2::LEFT_CENTER, "Got it", egui::FontId::proportional(13.0), ORANGE);
        let r = ui.interact(rect, egui::Id::new("qr-tip-click"), egui::Sense::click());
        if r.clicked() {
            self.dismiss_tip();
        }
        if r.hovered() {
            ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
        }
    }
}

// ── small widgets in the phone app's style ───────────────────────────────────────────────────────────────────

/// Connected GamepadOS players on one line: "P1 Akhil   P2 Guest".
fn players_line(ui: &mut egui::Ui, players: &[crate::player::PlayerRow]) {
    let font = egui::FontId::proportional(14.0);
    let mut job = egui::text::LayoutJob::default();
    for (i, p) in players.iter().enumerate() {
        if i > 0 {
            job.append("    ", 0.0, egui::TextFormat { font_id: font.clone(), color: INK, ..Default::default() });
        }
        let name: String = p.name.clone().unwrap_or_else(|| "Phone".to_owned()).chars().take(14).collect();
        job.append(&format!("P{} ", p.slot + 1), 0.0, egui::TextFormat { font_id: font.clone(), color: ORANGE, ..Default::default() });
        job.append(&name, 0.0, egui::TextFormat { font_id: font.clone(), color: INK, ..Default::default() });
    }
    ui.label(job);
}

/// Plain small link text (no underline until hovered).
/// "LIVE 1080p · 30 fps" over the picture, at `at`; the frame rate is what the PC actually receives.
fn live_pill(painter: &egui::Painter, at: egui::Pos2, p: &crate::camera::remote::PhoneState, alpha: f32) {
    #[cfg(windows)]
    let got = crate::camera::stream::status().fps.round() as u32;
    #[cfg(not(windows))]
    let got = p.fps;
    let text = format!("LIVE  {}p · {} fps", p.quality, if got > 0 { got } else { p.fps });
    let ink = INK.gamma_multiply(alpha);
    let g = painter.layout_no_wrap(text, egui::FontId::proportional(11.0), ink);
    let pill = egui::Rect::from_min_size(at, g.size() + egui::vec2(26.0, 10.0));
    painter.rect_filled(pill, 999.0, egui::Color32::from_rgba_unmultiplied(9, 6, 5, (190.0 * alpha) as u8));
    painter.circle_filled(pill.left_center() + egui::vec2(10.0, 0.0), 3.5, ORANGE.gamma_multiply(alpha));
    painter.galley(pill.min + egui::vec2(18.0, 5.0), g, ink);
}

/// "4:05" or "1:02:03".
fn hms(d: Duration) -> String {
    let s = d.as_secs();
    if s >= 3600 { format!("{}:{:02}:{:02}", s / 3600, s / 60 % 60, s % 60) } else { format!("{}:{:02}", s / 60, s % 60) }
}

/// "12 s", "3 min", "2 h".
fn ago(d: Duration) -> String {
    let s = d.as_secs();
    if s < 60 { format!("{s} s") } else if s < 3600 { format!("{} min", s / 60) } else { format!("{} h", s / 3600) }
}

fn link(ui: &mut egui::Ui, text: &str) -> egui::Response {
    let r = ui.add(egui::Label::new(egui::RichText::new(text).size(12.0).color(MUTED)).sense(egui::Sense::click()));
    if r.hovered() {
        ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
    }
    r
}

/// A rounded pill button; `main` = the orange one.
fn pill_button(ui: &mut egui::Ui, text: &str, main: bool) -> egui::Response {
    let rt = egui::RichText::new(text).size(13.0).color(if main { PAPER } else { INK });
    let mut b = egui::Button::new(if main { rt.family(semi()) } else { rt }).corner_radius(999.0);
    if main {
        b = b.fill(ORANGE);
    }
    ui.add(b)
}

/// A settings row (2026-12-03): the label on the left, the control right-aligned, at least 40 px tall.
fn setting_row(ui: &mut egui::Ui, label: &str, add: impl FnOnce(&mut egui::Ui)) {
    ui.horizontal(|ui| {
        ui.set_min_height(40.0);
        ui.label(egui::RichText::new(label).size(13.0).color(TEXT));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), add);
    });
}

fn mix(a: egui::Color32, b: egui::Color32, t: f32) -> egui::Color32 {
    let l = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * t).round() as u8;
    egui::Color32::from_rgb(l(a.r(), b.r()), l(a.g(), b.g()), l(a.b(), b.b()))
}

/// A segmented control: one bar, the chosen item filled. `locked[i]` dims an item with a small padlock (still
/// clickable, so the caller can say why). Returns the item clicked.
fn segmented(ui: &mut egui::Ui, id: &str, labels: &[&str], selected: Option<usize>, locked: &[bool]) -> Option<usize> {
    let font = egui::FontId::proportional(12.5);
    let (pad, h) = (11.0, 30.0);
    let galleys: Vec<_> = labels.iter().map(|t| ui.painter().layout_no_wrap(t.to_string(), font.clone(), egui::Color32::PLACEHOLDER)).collect();
    let lock = |i: usize| locked.get(i).copied().unwrap_or(false);
    let widths: Vec<f32> = galleys.iter().enumerate().map(|(i, g)| g.size().x + pad * 2.0 + if lock(i) { 11.0 } else { 0.0 }).collect();
    let (rect, _) = ui.allocate_exact_size(egui::vec2(widths.iter().sum::<f32>() + 6.0, h), egui::Sense::hover());
    let painter = ui.painter().clone();
    painter.rect(rect, 9.0, ART, egui::Stroke::new(1.0, BORDER), egui::StrokeKind::Inside);
    let mut x = rect.min.x + 3.0;
    let mut clicked = None;
    for (i, g) in galleys.into_iter().enumerate() {
        let r = egui::Rect::from_min_size(egui::pos2(x, rect.min.y + 3.0), egui::vec2(widths[i], h - 6.0));
        let resp = ui.interact(r, ui.id().with((id, i)), egui::Sense::click());
        let on = selected == Some(i) && !lock(i);
        if on { painter.rect_filled(r, 7.0, ORANGE); } else if resp.hovered() { painter.rect_filled(r, 7.0, SURFACE_2); }
        let ink = if on { PAPER } else if lock(i) { MUTED } else { INK };
        painter.galley(egui::pos2(r.min.x + pad, r.center().y - g.size().y / 2.0), g, ink);
        if lock(i) { draw_lock(&painter, egui::pos2(r.max.x - pad - 2.0, r.center().y), MUTED); }
        if resp.hovered() { ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand); }
        if resp.clicked() { clicked = Some(i); }
        x += widths[i];
    }
    clicked
}

/// An on/off row: the label on the left, a switch on the right (a padlock before it when it needs Premium).
/// Returns true when tapped.
fn toggle_row(ui: &mut egui::Ui, label: &str, hint: &str, on: bool, locked: bool) -> bool {
    let mut tapped = false;
    setting_row(ui, label, |ui| {
        let (rect, resp) = ui.allocate_exact_size(egui::vec2(38.0, 22.0), egui::Sense::click());
        let t = ui.ctx().animate_bool_responsive(resp.id, on && !locked);
        let painter = ui.painter();
        painter.rect_filled(rect, 11.0, mix(SURFACE_2, ORANGE, t));
        let knob = egui::pos2(egui::lerp(rect.min.x + 11.0..=rect.max.x - 11.0, t), rect.center().y);
        painter.circle_filled(knob, 8.0, if locked { MUTED } else { INK });
        if locked {
            let (lr, _) = ui.allocate_exact_size(egui::vec2(16.0, 22.0), egui::Sense::hover());
            draw_lock(ui.painter(), lr.center(), MUTED);
        }
        if resp.hovered() { ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand); }
        tapped = resp.on_hover_text(hint).clicked();
    });
    tapped
}

/// A compact stepper bar: [ − | value | + ] (2026-12-03, was three round buttons).
fn stepper(ui: &mut egui::Ui, value: &str, can_dec: bool, can_inc: bool) -> (bool, bool) {
    let (h, side) = (30.0, 30.0);
    let g = ui.painter().layout_no_wrap(value.to_owned(), egui::FontId::proportional(12.5), INK);
    let mid = (g.size().x + 18.0).max(76.0);
    let (rect, _) = ui.allocate_exact_size(egui::vec2(side * 2.0 + mid, h), egui::Sense::hover());
    let painter = ui.painter().clone();
    painter.rect(rect, 9.0, ART, egui::Stroke::new(1.0, BORDER), egui::StrokeKind::Inside);
    let press = |r: egui::Rect, sign: &str, enabled: bool, key: &str| {
        let resp = ui.interact(r, ui.id().with(("step", value.to_owned(), key.to_owned())), if enabled { egui::Sense::click() } else { egui::Sense::hover() });
        if enabled && resp.hovered() { painter.rect_filled(r.shrink(3.0), 7.0, SURFACE_2); ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand); }
        painter.text(r.center(), egui::Align2::CENTER_CENTER, sign, egui::FontId::proportional(15.0), if enabled { INK } else { BORDER });
        enabled && resp.clicked()
    };
    let dec = press(egui::Rect::from_min_size(rect.min, egui::vec2(side, h)), "−", can_dec, "dec");
    let inc = press(egui::Rect::from_min_size(egui::pos2(rect.max.x - side, rect.min.y), egui::vec2(side, h)), "+", can_inc, "inc");
    painter.galley(egui::pos2(rect.center().x - g.size().x / 2.0, rect.center().y - g.size().y / 2.0), g, INK);
    (dec, inc)
}

#[derive(Clone, Copy)]
enum Icon { Switch, Flash, Wide, Tall, Moon, Qr, Expand, Shrink }

/// A square rounded icon button, drawn with lines (no icon font needed). `on` = highlighted (e.g. flashlight on).
fn icon_button(ui: &mut egui::Ui, icon: Icon, on: bool, side: f32) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(egui::vec2(side, side), egui::Sense::click());
    let hover = resp.hovered();
    let fill = if on { ORANGE } else if hover { SURFACE_2 } else { SURFACE };
    let ink = if on { PAPER } else { INK };
    let p = ui.painter();
    p.rect(rect, side * 0.3, fill, egui::Stroke::new(1.0, if hover && !on { ORANGE } else { BORDER }), egui::StrokeKind::Inside);
    let c = rect.center();
    let s = side * 0.22; // icon half-size
    let st = egui::Stroke::new(1.8, ink);
    match icon {
        Icon::Switch => {
            // Two curved arrows going round: "turn the camera around".
            for (start, end, tip) in [(200.0f32, 340.0f32, 340.0f32), (20.0, 160.0, 160.0)] {
                let pts: Vec<egui::Pos2> = (0..=12).map(|i| {
                    let a = (start + (end - start) * i as f32 / 12.0).to_radians();
                    c + egui::vec2(a.cos(), a.sin()) * s
                }).collect();
                p.add(egui::Shape::line(pts, st));
                let a = tip.to_radians();
                let at = c + egui::vec2(a.cos(), a.sin()) * s;
                let tangent = egui::vec2(-a.sin(), a.cos());
                let normal = egui::vec2(a.cos(), a.sin());
                p.add(egui::Shape::convex_polygon(vec![at + tangent * 4.0, at - normal * 3.5, at + normal * 3.5], ink, egui::Stroke::NONE));
            }
        }
        Icon::Flash => {
            let pts = vec![c + egui::vec2(1.5, -s * 1.1), c + egui::vec2(-s * 0.7, s * 0.15), c + egui::vec2(-0.5, s * 0.15),
                           c + egui::vec2(-1.5, s * 1.1), c + egui::vec2(s * 0.7, -s * 0.15), c + egui::vec2(0.5, -s * 0.15)];
            p.add(egui::Shape::closed_line(pts, st));
        }
        Icon::Wide => { p.rect_stroke(egui::Rect::from_center_size(c, egui::vec2(s * 2.2, s * 1.3)), 3.0, st, egui::StrokeKind::Middle); }
        Icon::Tall => { p.rect_stroke(egui::Rect::from_center_size(c, egui::vec2(s * 1.3, s * 2.2)), 3.0, st, egui::StrokeKind::Middle); }
        Icon::Moon => {
            // Filled crescent: a disc with a second disc in the button colour biting into it.
            p.circle_filled(c, s * 0.95, ink);
            p.circle_filled(c + egui::vec2(s * 0.5, -s * 0.35), s * 0.8, fill);
        }
        Icon::Expand | Icon::Shrink => {
            // Four corner brackets: pointing out (enter full screen) or in (leave it).
            let q = s * 0.85;
            let l = s * 0.45;
            let out = matches!(icon, Icon::Expand);
            for (dx, dy) in [(-1.0f32, -1.0f32), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)] {
                // Expand: the bracket sits at the outer corner, arms pointing back in. Shrink: near the centre,
                // arms pointing out.
                let (k, sx, sy) = if out { (c + egui::vec2(dx * q, dy * q), -dx, -dy) } else { (c + egui::vec2(dx * q * 0.4, dy * q * 0.4), dx, dy) };
                p.add(egui::Shape::line(vec![k + egui::vec2(sx * l, 0.0), k, k + egui::vec2(0.0, sy * l)], st));
            }
        }
        Icon::Qr => {
            let q = s * 0.55;
            for (dx, dy) in [(-1.0f32, -1.0f32), (1.0, -1.0), (-1.0, 1.0)] {
                p.rect_stroke(egui::Rect::from_center_size(c + egui::vec2(dx, dy) * q, egui::vec2(q * 1.3, q * 1.3)), 1.5, egui::Stroke::new(1.4, ink), egui::StrokeKind::Middle);
            }
            p.rect_filled(egui::Rect::from_center_size(c + egui::vec2(q, q), egui::vec2(q * 0.6, q * 0.6)), 1.0, ink);
        }
    }
    if hover {
        ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
    }
    resp
}

/// Small padlock: a rounded body and a shackle.
fn draw_lock(p: &egui::Painter, c: egui::Pos2, color: egui::Color32) {
    p.rect_filled(egui::Rect::from_center_size(c + egui::vec2(0.0, 2.0), egui::vec2(8.0, 6.0)), 1.5, color);
    let pts: Vec<egui::Pos2> = (0..=10).map(|i| {
        let a = (180.0 + 180.0 * i as f32 / 10.0f32).to_radians();
        c + egui::vec2(0.0, -1.0) + egui::vec2(a.cos() * 2.6, a.sin() * 3.0)
    }).collect();
    p.add(egui::Shape::line(pts, egui::Stroke::new(1.4, color)));
}

impl App {
    /// Feedback as a page of its own, in the app's look (replaces the old floating box).
    fn feedback_screen(&mut self, ui: &mut egui::Ui, ctx: &egui::Context) {
        ui.add_space(16.0);
        ui.label(egui::RichText::new("Feedback").size(22.0).color(INK).family(semi()));
        ui.label(egui::RichText::new("We read every message. Add your email so we can reply.").size(13.0).color(MUTED));
        ui.add_space(14.0);
        let field = |ui: &mut egui::Ui, label: &str| { ui.label(egui::RichText::new(label).size(12.0).color(MUTED)); };
        field(ui, "Your email");
        ui.add(egui::TextEdit::singleline(&mut self.feedback_email).desired_width(f32::INFINITY).margin(egui::vec2(10.0, 8.0)).hint_text("you@example.com"));
        ui.add_space(10.0);
        field(ui, "Message");
        ui.add(egui::TextEdit::multiline(&mut self.feedback_message).desired_rows(7).desired_width(f32::INFINITY).margin(egui::vec2(10.0, 8.0)).hint_text("What happened, or what would make it better?"));
        ui.add_space(8.0);
        if !self.feedback_status.is_empty() {
            ui.label(egui::RichText::new(&self.feedback_status).size(12.0).color(if self.feedback_ok { GOOD } else { BAD }));
            ui.add_space(4.0);
        }
        ui.horizontal(|ui| {
            let send = ui.add_enabled(!self.feedback_sending,
                egui::Button::new(egui::RichText::new(if self.feedback_sending { "Sending…" } else { "Send" }).color(PAPER).family(semi()))
                    .fill(ORANGE).corner_radius(999.0).min_size(egui::vec2(110.0, 38.0)));
            if send.clicked() {
                // Same checks (and messages) as before, before spending a network round-trip.
                if !http::looks_like_email(&self.feedback_email) {
                    self.feedback_ok = false;
                    self.feedback_status = "Please enter a valid email.".into();
                } else if self.feedback_message.trim().chars().count() < http::MIN_FEEDBACK_LEN {
                    self.feedback_ok = false;
                    self.feedback_status = format!("Please write at least {} characters.", http::MIN_FEEDBACK_LEN);
                } else {
                    self.start_feedback_send(ctx);
                }
            }
            ui.add_space(8.0);
            if link(ui, "Cancel").clicked() {
                self.feedback_open = false;
                self.feedback_status.clear();
            }
        });
        // Sent: back to the main screen (the footer shows the thank-you for a moment).
        if self.feedback_ok {
            self.feedback_open = false;
            self.feedback_email.clear();
            self.feedback_message.clear();
            self.feedback_ok = false;
            self.notice = Some(("Thanks! Your feedback was sent.".into(), std::time::Instant::now()));
        }
    }
}

/// Start the Inno installer elevated via `ShellExecuteW(runas)`.
///
/// `/SILENT` shows the installer's own slim progress bar; the installer then
/// closes this server (via `AppMutex` + `CloseApplications=force` — see
/// `singleton.rs`) and relaunches the new build itself.
#[cfg(windows)]
fn launch_installer_elevated(path: &std::path::Path) -> Result<(), String> {
    #[link(name = "shell32")]
    unsafe extern "system" {
        fn ShellExecuteW(
            hwnd: isize,
            lpOperation: *const u16,
            lpFile: *const u16,
            lpParameters: *const u16,
            lpDirectory: *const u16,
            nShowCmd: i32,
        ) -> isize;
    }
    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let op = wide("runas");
    let file = wide(&path.to_string_lossy());
    let params = wide("/SILENT");
    // SAFETY: all four pointers are null-terminated UTF-16 buffers that outlive
    // the call.
    let rc = unsafe {
        ShellExecuteW(0, op.as_ptr(), file.as_ptr(), params.as_ptr(), std::ptr::null(), 1)
    };
    // ShellExecuteW returns >32 on success. The common failure is the user
    // declining UAC (SE_ERR_ACCESSDENIED, 5) — not an error worth alarming
    // about, so it gets a plain-language message and the server keeps running.
    if rc > 32 {
        Ok(())
    } else if rc == 5 {
        Err("Update cancelled — administrator approval is required.".into())
    } else {
        Err(format!("Couldn't start the installer (code {rc})."))
    }
}

#[cfg(not(windows))]
fn launch_installer_elevated(_path: &std::path::Path) -> Result<(), String> {
    Err("Updates are Windows-only.".into())
}

/// Decode a PNG into egui's RGBA icon format.
///
/// `image` is pulled in with **png only** (no default features): the crate
/// otherwise drags in decoders for a dozen formats we will never open, and this
/// binary decodes exactly one image, once, at startup.
fn image_from_png(bytes: &[u8]) -> Option<egui::IconData> {
    let img = image::load_from_memory_with_format(bytes, image::ImageFormat::Png).ok()?;
    let rgba = img.to_rgba8();
    let (width, height) = rgba.dimensions();
    Some(egui::IconData { rgba: rgba.into_raw(), width, height })
}

/// The taskbar / title-bar icon.
///
/// Same `app_icon.png` the Python server used, embedded at compile time so there
/// is no file to lose at runtime. Must match the exe icon set in `build.rs` and
/// the installer's `SetupIconFile` — three places, one image.
fn load_window_icon() -> egui::IconData {
    const PNG: &[u8] = include_bytes!("../assets/app_icon.png");
    match image_from_png(PNG) {
        Some(icon) => icon,
        None => {
            // A missing icon is cosmetic; never let it stop the server starting.
            eprintln!("warn: could not decode the window icon");
            egui::IconData { rgba: vec![0; 4], width: 1, height: 1 }
        }
    }
}

/// Guard so the process really dies when the window closes.
///
/// This is the **1.1.17 fix** carried over: closing the window used to leave a
/// background process alive, which then produced a bogus "already running"
/// popup on the next launch (and, with the singleton in place, would now block
/// startup outright). The server runs on a detached worker thread, so returning
/// from the event loop is NOT enough on its own.
pub static SHOULD_EXIT: AtomicBool = AtomicBool::new(false);

/// Run the window. Returns when it closes.
pub fn run(
    status: Arc<Status>,
    qr_payload: String,
    pairing_key: String,
    lan_ip: String,
    lan_ip_by_hand: bool,
) -> Result<(), String> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            // Tall enough for the big QR and for the CamOS controls, with no scrolling (owner, 2026-11-22).
            .with_inner_size(QR_WINDOW)
            .with_min_inner_size(QR_WINDOW)
            .with_resizable(false)
            // with_resizable(false) alone does NOT grey out the maximize button on
            // Windows -- the caption button stays lit and clickable, and clicking it
            // snaps the frame to the full screen around a fixed-size 380x420 layout,
            // leaving the QR marooned in a large empty window. Disable the button
            // itself so the affordance matches what the window can actually do.
            .with_maximize_button(false)
            .with_title("OSapp Server")
            .with_icon(load_window_icon()),
        ..Default::default()
    };
    let r = eframe::run_native(
        "OSapp Server",
        options,
        Box::new(move |cc| Ok(Box::new(App::new(cc, status, qr_payload, pairing_key, lan_ip, lan_ip_by_hand)))),
    )
    .map_err(|e| format!("could not open the server window: {e}"));

    SHOULD_EXIT.store(true, Ordering::Relaxed);
    r
}

#[cfg(test)]
mod tests {
    use super::*;
    use eframe::App as _;

    /// The window, without opening it.
    fn window(lan_ip: &str) -> (App, egui::Context) {
        let ctx = egui::Context::default();
        let cc = eframe::CreationContext::_new_kittest(ctx.clone());
        (App::new(&cc, Status::new(), format!("{lan_ip},7777,abcd1234"), "abcd1234".into(), lan_ip.into(), true), ctx)
    }

    /// Draw it once, while the mouse does this: every text on it, and where.
    fn draw(app: &mut App, ctx: &egui::Context, events: Vec<egui::Event>) -> Vec<(String, egui::Rect)> {
        fn collect(shape: egui::Shape, to: &mut Vec<(String, egui::Rect)>) {
            match shape {
                egui::Shape::Vec(all) => all.into_iter().for_each(|s| collect(s, to)),
                egui::Shape::Text(t) if !t.galley.text().is_empty() => to.push((t.galley.text().to_string(), t.visual_bounding_rect())),
                _ => {}
            }
        }
        let input = egui::RawInput { screen_rect: Some(egui::Rect::from_min_size(egui::Pos2::ZERO, QR_WINDOW)), events, ..Default::default() };
        let mut all = Vec::new();
        for s in ctx.run_ui(input, |ui| app.ui(ui, &mut eframe::Frame::_new_kittest())).shapes {
            collect(s.shape, &mut all);
        }
        all
    }

    fn click(app: &mut App, ctx: &egui::Context, text: &str) {
        let all = draw(app, ctx, vec![]);
        let pos = all.iter().find(|(t, _)| t == text).unwrap_or_else(|| panic!("no \"{text}\" in {all:?}")).1.center();
        let button = |pressed| egui::Event::PointerButton { pos, button: egui::PointerButton::Primary, pressed, modifiers: Default::default() };
        draw(app, ctx, vec![egui::Event::PointerMoved(pos), button(true)]);
        draw(app, ctx, vec![button(false)]);
    }

    /// The window is narrow, and egui does not mind texts on top of each other (the thank-you note was, until 2.4.2).
    #[test]
    fn no_text_around_the_qr_runs_into_another() {
        let states: [(&str, fn(&mut App)); 9] = [
            ("at the start", |a| a.update_state = UpdateState::Idle),
            ("checking", |a| a.update_state = UpdateState::Checking),
            ("up to date", |_| {}),
            ("an update is there", |a| a.update_state = UpdateState::Available),
            ("updating", |a| (a.update_state, a.dl_done, a.dl_total) = (UpdateState::Downloading, 100, 100)),
            ("check failed", |a| a.update_state = UpdateState::CheckFailed),
            ("update failed", |a| a.update_state = UpdateState::Failed),
            ("feedback sent", |a| a.notice = Some(("Thanks! Your feedback was sent.".into(), std::time::Instant::now()))),
            ("no network", |a| a.lan_ip = NO_NETWORK.into()),
        ];
        for (state, set) in states {
            let (mut app, ctx) = window("192.168.100.100");
            app.update_state = UpdateState::UpToDate; // the longest of the usual lines
            set(&mut app);
            draw(&mut app, &ctx, vec![]); // the first drawing only measures
            let all = draw(&mut app, &ctx, vec![]);
            assert!(all.len() >= 3, "{state}: only {all:?}");
            for (i, (text, at)) in all.iter().enumerate() {
                assert!(at.left() >= 0.0 && at.right() <= QR_WINDOW.x && at.bottom() <= QR_WINDOW.y, "{state}: \"{text}\" leaves the window: {at:?}");
                for (other, there) in &all[i + 1..] {
                    assert!(!at.shrink(1.0).intersects(there.shrink(1.0)), "{state}: \"{text}\" and \"{other}\" run into each other");
                }
            }
        }
    }

    /// Opened without internet: nothing is said, and the check runs again by itself until it gets through. Only
    /// somebody who clicked "Check for updates" is told that it failed.
    #[test]
    fn a_failed_check_is_told_only_to_who_asked() {
        let (mut app, ctx) = window(NO_NETWORK);
        fn tell(app: &mut App, ctx: &egui::Context, m: Msg) {
            app.tx.send(m).unwrap();
            app.drain_messages(ctx);
        }
        let failed = || Msg::Update(Box::new(UpdateInfo { error: Some((http::ErrorKind::Offline, String::new())), ..Default::default() }));
        let found = || Msg::Update(Box::new(UpdateInfo { available: true, latest: "9.9.9".into(), ..Default::default() }));
        let shows = |app: &mut App, text: &str| draw(app, &ctx, vec![]).iter().any(|(t, _)| t == text);

        assert!(app.update_state == UpdateState::Checking, "the one at the start");
        assert!(shows(&mut app, "Checking…"));
        tell(&mut app, &ctx, failed());
        assert!(app.update_state == UpdateState::Idle, "nobody asked: nothing is said");
        app.check_again = Some(std::time::Instant::now());
        app.drain_messages(&ctx);
        assert!(app.update_state == UpdateState::Idle, "no network: no use trying");

        // The network comes, the internet a little later.
        tell(&mut app, &ctx, Msg::LanIp("192.0.2.7".into()));
        assert!(app.update_state == UpdateState::Checking, "at once");
        assert!(!shows(&mut app, "Checking…"), "quietly");
        tell(&mut app, &ctx, failed());
        assert!(app.update_state == UpdateState::Idle && app.check_again.unwrap() > std::time::Instant::now() + CHECK_AGAIN / 2);
        app.check_again = Some(std::time::Instant::now());
        app.drain_messages(&ctx);
        assert!(app.update_state == UpdateState::Checking, "and again after a while");

        // A click during a quiet check: from now on it is told.
        click(&mut app, &ctx, "Check for updates");
        assert!(shows(&mut app, "Checking…"));
        tell(&mut app, &ctx, failed());
        assert!(shows(&mut app, "Couldn't check for updates"));
        assert!(app.check_wait > CHECK_AGAIN * 10, "each wait is longer");

        // It got through: nothing left to repeat.
        click(&mut app, &ctx, "Try again");
        tell(&mut app, &ctx, found());
        tell(&mut app, &ctx, Msg::LanIp("192.0.2.8".into()));
        assert!(shows(&mut app, "Install update") && app.check_again.is_none());

        // The download failed: the version is asked for again, another one may be live by now.
        tell(&mut app, &ctx, Msg::DownloadDone(Err("checksum mismatch".into())));
        assert!(shows(&mut app, "Update failed"));
        click(&mut app, &ctx, "Try again");
        assert!(app.update_state == UpdateState::Checking);
    }
}
