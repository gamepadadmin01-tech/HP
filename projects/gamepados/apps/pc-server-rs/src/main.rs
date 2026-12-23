//! GamepadOS PC server (Rust) — the full server: UDP + WebSocket + GRX,
//! ViGEm output, pairing QR, and the status window (v2.0.1).
//!
//! Proven in real use 2026-07-21: several hours of continuous F1 gameplay
//! against a real phone. The Python server is the documented rollback,
//! preserved byte-verified at `releases/archive/pc-server-python-2026-07-21/`.
//!
//! Default launch (no flags) opens the window and drives real pads. `--dry-run`
//! is the test harness mode: headless, no ViGEm, exempt from the singleton
//! guard — see `parse_args`.
//!
//! ⚠️ Only ONE process may bind UDP 7777 — two servers on one port would mean
//! two virtual pads (the exact 2026-07-21 double-pad bug). The singleton mutex
//! (`singleton.rs`) enforces this against both Rust and Python instances.

// GUI subsystem: launching from a shortcut/Explorer must open ONLY the server
// window — a console flashing up next to it reads as broken to users. The
// consequences are handled explicitly:
//   * Dev terminal: `attach_parent_console()` below re-attaches stdout/stderr,
//     so `cargo run`-style use still prints.
//   * Redirected launches (regression-check.sh, Start-Process with
//     -RedirectStandardOutput): the inherited handles are non-NULL, so prints
//     land in the file exactly as before — the test harness is unaffected.
//   * Plain Explorer launch: prints go nowhere (Rust discards writes to the
//     NULL handle), which is why every FATAL path below ALSO raises a
//     MessageBox — an error a user can't see is an app that "just doesn't open".
#![cfg_attr(windows, windows_subsystem = "windows")]

use std::net::UdpSocket;
use std::time::{Duration, Instant};

use pc_server_rs::net::{AuthConfig, NullSink, Server};

const DEFAULT_PORT: u16 = 7777;
const IDLE_TICK: Duration = Duration::from_secs(1);
/// Read timeout — bounds how long we block before servicing the idle tick.
const READ_TIMEOUT: Duration = Duration::from_millis(200);

#[derive(Clone)]
struct Args {
    port: u16,
    /// None = load/create the persisted pairing key (the normal path).
    key: Option<u32>,
    lan_ip: Option<String>,
    tether_subnets: Vec<String>,
    dry_run: bool,
    verbose: bool,
    /// Disable the USB-debugging WebSocket bridge (UDP only).
    no_ws: bool,
    /// Skip printing the pairing QR (pointless over USB tether).
    no_qr: bool,
    /// Show the server window. Default ON — that is how the shipped exe is
    /// launched (a shortcut, no console). `--dry-run` forces it OFF, because
    /// every automated test drives that mode and must not spawn windows.
    gui: bool,
}

fn usage() -> ! {
    eprintln!(
        "\
GamepadOS PC server (Rust) — UDP transport, Phase 2

USAGE:
  pc-server-rs --dry-run [OPTIONS]

OPTIONS:
All options are OPTIONAL — with no arguments the server auto-detects its LAN
IP and USB-tether adapters, and reuses the persisted pairing key.

  --port <N>           UDP port to bind (default {DEFAULT_PORT})
  --key <HEX>          override the pairing token (default: the persisted key
                       shared with the Python server, so paired phones keep
                       working without a re-scan)
  --lan-ip <IP>        override LAN IPv4 detection
  --tether-subnet <P>  override USB-tether detection, e.g. 10.66.39 (repeatable)
  --no-ws              disable the USB-debugging WebSocket bridge
  --no-qr              don't print the pairing QR (unnecessary over USB tether)
  --no-gui             run headless, with no server window (implied by
                       --dry-run; the window is otherwise shown by default)
  --dry-run            exercise the protocol WITHOUT creating a virtual pad
  --verbose            log every accepted frame
  -h, --help           this text

Without --dry-run this drives a real virtual Xbox 360 pad via ViGEmBus.
UDP transport only: the Python server still owns WebSocket/AOA/GRX, and only
one process may bind udp/7777 at a time."
    );
    std::process::exit(2)
}

fn parse_args() -> Args {
    let mut a = Args {
        port: DEFAULT_PORT,
        key: None,
        lan_ip: None,
        tether_subnets: Vec::new(),
        dry_run: false,
        verbose: false,
        no_ws: false,
        no_qr: false,
        gui: true,
    };
    let mut it = std::env::args().skip(1);
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--port" => {
                a.port = it.next().and_then(|v| v.parse().ok()).unwrap_or_else(|| usage())
            }
            "--key" => {
                let v = it.next().unwrap_or_else(|| usage());
                a.key = Some(
                    u32::from_str_radix(v.trim_start_matches("0x"), 16)
                        .unwrap_or_else(|_| usage()),
                )
            }
            "--lan-ip" => a.lan_ip = it.next(),
            "--tether-subnet" => a.tether_subnets.push(it.next().unwrap_or_else(|| usage())),
            "--dry-run" => a.dry_run = true,
            "--no-ws" => a.no_ws = true,
            "--no-qr" => a.no_qr = true,
            "--no-gui" => a.gui = false,
            "--verbose" => a.verbose = true,
            "-h" | "--help" => usage(),
            other => {
                eprintln!("unknown argument: {other}");
                usage()
            }
        }
    }
    // `--dry-run` ALWAYS implies headless, regardless of flag order. Every
    // automated test drives dry-run (tools/regression-check.sh starts three of
    // them), and a test run that opens windows — or worse, blocks waiting for an
    // event loop on a headless CI box — is useless.
    if a.dry_run {
        a.gui = false;
    }
    a
}

/// Largest frame the drain carries: a GRX-encrypted input frame (41 B).
/// Handshake frames are bigger but are never coalesced — see below.
const MAX_INPUT_FRAME: usize = pc_server_rs::grx::WIRE_LEN;

/// One received input frame: peer address, payload, payload length, and the
/// **local address it arrived on**.
///
/// That last field is what makes the reply leave by the same interface the
/// request came in on. Without it a wildcard-bound socket answers from whatever
/// source the route table picks, which a VPN or a second adapter can get wrong —
/// and the phone drops ACKs that do not come from the address it dialled. See
/// `pktinfo` for the whole story.
type Frame = (
    std::net::SocketAddr,
    [u8; MAX_INPUT_FRAME],
    usize,
    Option<pc_server_rs::pktinfo::LocalAddr>,
);

/// Most input frames one drain keeps. A phone sends at most ~200 a second, so
/// even a half-second Wi-Fi pile is well under this; the cap only bounds memory
/// against a flood.
const MAX_BATCH: usize = 256;

/// Collect EVERY input frame of the drain (changed 2026-10-05).
///
/// Until 2.1.4 this was `upsert`, which kept only the last frame per source.
/// That lost taps over Wi-Fi: a press and its release that arrived in the same
/// pile left only the release. `Server::handle_batch` now sees all of them,
/// picks the newest by timestamp, and still writes the press.
///
/// Accepts both the 20-byte cleartext frame and the 41-byte GRX frame.
/// **Handshake frames are deliberately excluded** — they are a state machine,
/// not a sample, and are processed one by one before the input.
fn push_frame(
    frames: &mut Vec<Frame>,
    addr: std::net::SocketAddr,
    data: &[u8],
    local: Option<pc_server_rs::pktinfo::LocalAddr>,
) {
    let n = data.len();
    if n != pc_server_rs::wire::PAYLOAD_SIZE && n != pc_server_rs::grx::WIRE_LEN {
        return;
    }
    if frames.len() >= MAX_BATCH {
        frames.remove(0);
    }
    let mut b = [0u8; MAX_INPUT_FRAME];
    b[..n].copy_from_slice(data);
    frames.push((addr, b, n, local));
}

/// Re-attach to the parent process's console, if there is one.
///
/// A `windows_subsystem = "windows"` binary starts with NULL std handles. When
/// launched from a terminal, AttachConsole(ATTACH_PARENT_PROCESS) wires them to
/// that terminal so the printed lines appear. When launched from Explorer there
/// is no parent console and the call fails — silently, by design. Crucially it
/// does NOT clobber handles that are already valid, so output redirected by a
/// parent (the regression runner) keeps flowing to the redirect target.
#[cfg(windows)]
fn attach_parent_console() {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn AttachConsole(dwProcessId: u32) -> i32;
    }
    const ATTACH_PARENT_PROCESS: u32 = u32::MAX;
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}

/// False when nobody can see what the server prints: a player release started from its shortcut. The 5-second
/// health lines are then not worked out at all.
static OUTPUT_SEEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

/// Decide where the printed lines go. Every line uses the ERROR output (`eprintln!`): Windows gives a program
/// started from the taskbar no usable normal output, and `println!` lines then vanish without an error (found
/// 2026-12-23: that is why server.log was incomplete).
///
/// * A file someone redirected us to, or else a real console (a developer's terminal): there.
/// * TEST build started from its shortcut: server.log in `pc_server_rs::test_log_dir` (kept under 1 MB, the
///   previous one as server.old.log).
/// * Player release started from its shortcut: nowhere. Players get no log file (owner, 2026-12-23).
///
/// An INHERITED PIPE is never kept: started from another app (2026-12-21: next to the Claude app) the server gets
/// that app's pipe. Nobody reads it, so once it is full every printed line would wait for ever. The automated tests
/// do read theirs; they use --dry-run, which never comes here.
#[cfg(windows)]
fn set_up_output() {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetStdHandle(id: u32) -> isize;
        fn SetStdHandle(id: u32, handle: isize) -> i32;
        fn GetFileType(handle: isize) -> u32;
        fn GetConsoleMode(handle: isize, mode: *mut u32) -> i32;
    }
    const STD_OUTPUT_HANDLE: u32 = -11i32 as u32;
    const STD_ERROR_HANDLE: u32 = -12i32 as u32;
    const FILE_TYPE_DISK: u32 = 1;
    // SAFETY: plain handle queries/sets; a log file's handle is intentionally leaked for the process lifetime.
    unsafe {
        let given = [GetStdHandle(STD_ERROR_HANDLE), GetStdHandle(STD_OUTPUT_HANDLE)];
        let file = given.into_iter().find(|&h| h != 0 && h != -1 && GetFileType(h) == FILE_TYPE_DISK);
        let console = given.into_iter().find(|&h| GetConsoleMode(h, &mut 0) != 0);
        if let Some(h) = file.or(console) {
            SetStdHandle(STD_ERROR_HANDLE, h);
            return;
        }
        let log = open_server_log();
        SetStdHandle(STD_OUTPUT_HANDLE, log.unwrap_or(0)); // 0 = "no output": prints are dropped at once
        SetStdHandle(STD_ERROR_HANDLE, log.unwrap_or(0));
        if log.is_none() {
            OUTPUT_SEEN.store(false, std::sync::atomic::Ordering::Relaxed);
        }
    }
    eprintln!("\n=== OSapp Server {} started {} ===", env!("CARGO_PKG_VERSION"), pc_server_rs::camera::stream::now_text());
}

/// Versions up to 2.4.0 wrote log files on every PC. A player release deletes what they left behind (owner,
/// 2026-12-23: only test servers have log files). By name: the pairing key, the settings and the recordings are in the
/// same folder.
fn delete_old_logs() {
    let Some(local) = std::env::var_os("LOCALAPPDATA") else { return };
    let dir = std::path::PathBuf::from(local).join("GamepadServer");
    for log in ["server", "camos", "connection-record"] {
        let _ = std::fs::remove_file(dir.join(format!("{log}.log")));
        let _ = std::fs::remove_file(dir.join(format!("{log}.old.log")));
    }
}

/// server.log of a TEST build, opened for adding lines. `None` in a player release.
#[cfg(windows)]
fn open_server_log() -> Option<isize> {
    use std::os::windows::io::IntoRawHandle;
    let dir = pc_server_rs::test_log_dir()?;
    let path = dir.join("server.log");
    if std::fs::metadata(&path).map(|m| m.len() > 1_000_000).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("server.old.log"));
    }
    let file = std::fs::OpenOptions::new().create(true).append(true).open(&path).ok()?;
    Some(file.into_raw_handle() as isize)
}

/// Modal error box for the paths a windowless launch would otherwise swallow.
/// Mirrors the Python server, which used tkinter messageboxes for the same two
/// cases (already-running, driver missing).
#[cfg(windows)]
fn message_box(title: &str, text: &str) {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, utype: u32) -> i32;
    }
    const MB_ICONINFORMATION: u32 = 0x40;
    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let (t, c) = (wide(text), wide(title));
    // SAFETY: both buffers are valid null-terminated UTF-16 for the call's duration.
    unsafe {
        MessageBoxW(0, t.as_ptr(), c.as_ptr(), MB_ICONINFORMATION);
    }
}

/// Yes/No prompt. Returns true for Yes.
#[cfg(windows)]
fn ask_yes_no(title: &str, text: &str) -> bool {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, utype: u32) -> i32;
    }
    const MB_YESNO: u32 = 0x4;
    const MB_ICONQUESTION: u32 = 0x20;
    const IDYES: i32 = 6;
    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let (t, c) = (wide(text), wide(title));
    // SAFETY: both buffers are valid null-terminated UTF-16 for the call's duration.
    unsafe { MessageBoxW(0, t.as_ptr(), c.as_ptr(), MB_YESNO | MB_ICONQUESTION) == IDYES }
}

/// The bundled driver package, installed next to this exe.
///
/// The installer keeps it on disk precisely so this exists: without it a driver
/// problem is a dead end that requires the user to find a GitHub release page.
#[cfg(windows)]
fn bundled_driver_path() -> Option<std::path::PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let p = exe.parent()?.join("ViGEmBus_1.22.0_x64_x86_arm64.exe");
    if p.exists() { Some(p) } else { None }
}

/// Run the bundled driver installer, elevated, and wait for it.
///
/// Installing a kernel driver needs administrator rights, and this server runs
/// non-elevated by design (the installer launches it with `runasoriginaluser`).
/// So the repair is handed to ShellExecute with the "runas" verb, which raises
/// the normal Windows consent prompt rather than us trying to hold privileges we
/// should not have. Returns true only if the installer ran to completion.
#[cfg(windows)]
fn repair_driver(installer: &std::path::Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    #[repr(C)]
    struct ShellExecuteInfoW {
        cb_size: u32,
        f_mask: u32,
        hwnd: isize,
        lp_verb: *const u16,
        lp_file: *const u16,
        lp_parameters: *const u16,
        lp_directory: *const u16,
        n_show: i32,
        h_inst_app: isize,
        lp_id_list: *mut core::ffi::c_void,
        lp_class: *const u16,
        hkey_class: isize,
        dw_hot_key: u32,
        h_icon_or_monitor: isize,
        h_process: isize,
    }
    #[link(name = "shell32")]
    unsafe extern "system" {
        fn ShellExecuteExW(info: *mut ShellExecuteInfoW) -> i32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn WaitForSingleObject(h: isize, ms: u32) -> u32;
        fn CloseHandle(h: isize) -> i32;
    }
    const SEE_MASK_NOCLOSEPROCESS: u32 = 0x0000_0040;
    const SEE_MASK_NOASYNC: u32 = 0x0000_0100;
    const SW_SHOWNORMAL: i32 = 1;

    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let verb = wide("runas"); // elevate
    let file: Vec<u16> = installer
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    // /qn = silent. /norestart so we never reboot the machine out from under them.
    let params = wide("/qn /norestart");

    let mut info = ShellExecuteInfoW {
        cb_size: core::mem::size_of::<ShellExecuteInfoW>() as u32,
        f_mask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: 0,
        lp_verb: verb.as_ptr(),
        lp_file: file.as_ptr(),
        lp_parameters: params.as_ptr(),
        lp_directory: std::ptr::null(),
        n_show: SW_SHOWNORMAL,
        h_inst_app: 0,
        lp_id_list: std::ptr::null_mut(),
        lp_class: std::ptr::null(),
        hkey_class: 0,
        dw_hot_key: 0,
        h_icon_or_monitor: 0,
        h_process: 0,
    };
    // SAFETY: every pointer field either points at a live null-terminated buffer
    // that outlives the call, or is null. cb_size matches the struct we declared.
    let ok = unsafe { ShellExecuteExW(&mut info) } != 0;
    if !ok || info.h_process == 0 {
        return false; // user declined the elevation prompt, or launch failed
    }
    // 5 minutes is far longer than a driver install needs; it exists so a stuck
    // installer cannot hang the server forever.
    unsafe {
        WaitForSingleObject(info.h_process, 300_000);
        CloseHandle(info.h_process);
    }
    true
}

#[cfg(not(windows))]
fn message_box(_title: &str, _text: &str) {}

fn main() -> std::io::Result<()> {
    #[cfg(windows)]
    attach_parent_console();

    let args = parse_args();
    if !args.dry_run {
        #[cfg(windows)]
        set_up_output();
        if !pc_server_rs::TEST_BUILD {
            delete_old_logs();
        }
    }

    // Single-instance guard FIRST — before the bind, so a duplicate launch gets
    // the real reason instead of a confusing "port in use". This also shares its
    // mutex name with the Python server and the Inno installer; see
    // `singleton.rs` before changing anything about it.
    //
    // `--dry-run` is deliberately EXEMPT. The guard exists to stop two servers
    // fighting over a virtual pad and udp/7777; a dry-run server creates no pad
    // and binds a spare port. Without this exemption `tools/regression-check.sh`
    // — which starts dry-run servers on 7788/7789/7794 — would fail outright
    // whenever the real server happened to be running, turning the regression
    // suite into something you can only run on an idle machine.
    // `GAMEPAD_UI_DEMO` (a layout check that shows sample data and closes itself, ui.rs) is exempt too: it runs
    // beside the real server on a spare `--port`.
    if !args.dry_run
        && std::env::var_os("GAMEPAD_UI_DEMO").is_none()
        && pc_server_rs::singleton::claim() == pc_server_rs::singleton::Claim::AlreadyRunning
    {
        let msg = "OSapp Server is already running.\n\n\
                   Find its existing window (the one showing the QR code) — there's \
                   no need to open it a second time.";
        eprintln!("{msg}");
        // A shortcut launch has no console, so the eprintln above is invisible
        // there — without this box a second double-click looks like the app
        // silently refusing to open.
        message_box("OSapp Server", msg);
        // Exit 0, not an error: this is the guard working as designed, and a
        // non-zero code would make the installer's post-install launch look
        // like a failed install.
        return Ok(());
    }

    let sock = UdpSocket::bind(("0.0.0.0", args.port)).inspect_err(|e| {
        let msg = format!(
            "OSapp Server could not start: another program on this PC is using its network port (UDP {}).\n\n\
             Close that program, or restart the PC, and open OSapp Server again.\n\n({e})",
            args.port
        );
        eprintln!("{msg}");
        if !args.dry_run {
            // "Open OSapp Server again" has to work while this box is still open.
            pc_server_rs::singleton::release();
            message_box("OSapp Server", &msg);
        }
    })?;
    sock.set_read_timeout(Some(READ_TIMEOUT))?;

    // ── Socket/process tuning (see winperf.rs) ───────────────────────────────
    // NOTE: this did NOT fix the RTT jitter it was written for — drain-to-newest
    // did (see `upsert`). What remains is kept for robustness (buffer sizing,
    // priority) and for untested Wi-Fi QoS (DSCP), not for latency.
    let prio_ok = pc_server_rs::winperf::set_high_priority();
    let ecoqos_off = pc_server_rs::winperf::disable_power_throttling();
    let (rcv_ok, snd_ok, tos_ok) = pc_server_rs::winperf::tune_socket(&sock);

    // Auto-detect what wasn't passed explicitly, so the server runs with no
    // flags at all. An explicit flag always wins (useful for testing).
    let auto_detect_tether = args.tether_subnets.is_empty();
    let lan_ip = args
        .lan_ip
        .clone()
        .unwrap_or_else(pc_server_rs::netdetect::lan_ip);
    let tether_subnets = if auto_detect_tether {
        pc_server_rs::netdetect::tether_subnets()
    } else {
        args.tether_subnets.clone()
    };

    // Pairing key: reuse the SAME persisted key the Python server uses, so a
    // phone that is already paired keeps working with no re-scan.
    let (key_hex, key_hash) = match args.key {
        Some(k) => (format!("{k:08x}"), k),
        None => {
            let k = pc_server_rs::pairing::load_or_create_key().unwrap_or_else(|e| {
                eprintln!("FATAL: {e}");
                std::process::exit(1);
            });
            let h = pc_server_rs::pairing::expected_hash(&k).unwrap_or_else(|| {
                eprintln!("FATAL: pairing key {k} is not valid hex");
                std::process::exit(1);
            });
            (k, h)
        }
    };

    // Ask the OS for the mask on OUR LAN address instead of assuming /24. On a
    // wider LAN (a /20 campus range, say) the /24 guess declares same-wire peers
    // "off-LAN", and off-LAN is the branch that accepts auth token 0 — see
    // `net::is_offlan`. None here simply restores the old /24 behaviour.
    let lan_prefix_len = pc_server_rs::netdetect::prefix_len_for(&lan_ip);

    let auth = AuthConfig {
        expected_hash: key_hash,
        lan_ip: Some(lan_ip.clone()),
        lan_prefix_len,
        tether_subnets: tether_subnets.clone(),
    };

    eprintln!(
        "GamepadOS Rust server ({}) on udp/{}",
        if args.dry_run { "DRY RUN — no virtual pad" } else { "ViGEm virtual pad" },
        args.port
    );
    eprintln!(
        "  pairing : {} {}",
        if args.key.is_some() { "(from --key)".to_string() } else { pc_server_rs::pairing::key_path().display().to_string() },
        if args.key.is_some() { String::new() } else { format!("[{} chars]", key_hex.len()) }
    );
    let qr_payload = pc_server_rs::pairing::qr_payload(&lan_ip, args.port, &key_hex);
    eprintln!("  qr      : {qr_payload}");
    eprintln!(
        "  lan-ip  : {lan_ip} {}",
        if args.lan_ip.is_some() { "(from --lan-ip)" } else { "(auto-detected)" }
    );
    eprintln!(
        "  tether  : {:?} {}",
        tether_subnets,
        if auto_detect_tether { "(auto-detected)" } else { "(from --tether-subnet)" }
    );
    eprintln!(
        "  tuning  : highprio={} no-throttle={} rcvbuf={} sndbuf={} dscp={}",
        prio_ok, ecoqos_off, rcv_ok, snd_ok, tos_ok
    );

    // GRX bootstraps off the EXISTING pairing key — both ends already hold it
    // (it's in the QR), so enabling encrypted input needs no pairing change.
    // A phone without GRX simply never handshakes and the legacy cleartext path
    // runs unchanged, so this is safe to leave on.
    let grx_psk = pc_server_rs::grx::psk_from_pairing_key(&key_hex);
    eprintln!("  grx     : enabled (encrypted input; legacy cleartext still accepted)");

    // CamOS phone webcam (src/camera/). Fully independent of the gamepad: its own
    // port and threads, and a failure here (Windows 10, helper DLL not
    // registered) is reported and otherwise ignored — the gamepad must never
    // depend on the camera. Dry-run servers (tests) skip it.
    // Started on its own thread so neither the gamepad nor the window ever waits
    // on Windows' camera service.
    #[cfg(windows)]
    if !args.dry_run {
        let cam_key = key_hex.clone();
        let _ = std::thread::Builder::new().name("camos-start".into()).spawn(move || {
            match pc_server_rs::camera::vcam::start() {
                Ok(()) => eprintln!("  camera  : \"{}\" ready", pc_server_rs::camera::vcam::CAMERA_NAME),
                Err(e) => eprintln!("  camera  : unavailable — {e}"),
            }
            match pc_server_rs::camera::stream::start(cam_key) {
                Ok(()) => eprintln!("  camera  : CamOS phones connect on tcp/{}", pc_server_rs::camera::CAMERA_PORT),
                Err(e) => eprintln!("  camera  : could not listen — {e}"),
            }
        });
    }

    // Print the scannable code unless suppressed. A phone on Wi-Fi CANNOT pair
    // any other way: manual connect sends auth token 0, which is only accepted
    // from an off-LAN or tether source. Over USB tether this is unnecessary,
    // which is why it can be turned off.
    if !args.no_qr {
        match pc_server_rs::qr::render(&qr_payload) {
            Some(code) => {
                eprintln!("\nScan with GamepadOS on your phone (Wi-Fi pairing):\n");
                eprintln!("{code}");
            }
            None => eprintln!("warn: could not render the pairing QR"),
        }
    }

    // Status bridge: written by the server loop, read by the window. Lock-free
    // by design — see `status.rs`.
    let status = pc_server_rs::status::Status::new();

    if !args.gui {
        // Headless: the server owns the main thread, exactly as before the GUI
        // existed. This is the path every test and script uses.
        return start_server(sock, auth, grx_psk, args, auto_detect_tether, status);
    }

    // GUI mode. eframe must own the main thread (platform event loops require
    // it), so the server moves to a worker.
    {
        let status_srv = std::sync::Arc::clone(&status);
        let args_srv = args.clone();
        std::thread::Builder::new()
            .name("gamepad-server".into())
            .spawn(move || {
                if let Err(e) =
                    start_server(sock, auth, grx_psk, args_srv, auto_detect_tether, status_srv)
                {
                    eprintln!("server thread stopped: {e}");
                }
            })
            .expect("could not start the server thread");
    }

    if let Err(e) = pc_server_rs::ui::run(status, qr_payload, key_hex, lan_ip) {
        // A window failure must NOT take the server down — a running gamepad
        // with no window still works, and is far better than no gamepad. This
        // is the headless fallback rather than an exit.
        let msg = format!(
            "OSapp Server is running, but Windows could not open its window.\n\n\
             A phone that was connected before can still play. Updating the graphics driver usually brings the window \
             back. To stop the server, end \"OSapp Server\" in Task Manager.\n\n({e})"
        );
        eprintln!("{msg}");
        message_box("OSapp Server", &msg);
        loop {
            std::thread::sleep(Duration::from_secs(3600));
        }
    }

    // The window closed. Exit the PROCESS, not just the event loop: the server
    // runs on a detached thread that would otherwise keep the process (and the
    // singleton mutex, and udp/7777) alive invisibly. That leak is the 1.1.17
    // "already running" bug, and with the mutex in place it would now block the
    // next launch outright.
    //
    // Put the PC's Wi-Fi settings back first: exit() kills the wlan worker
    // before it could do it (wlan.rs).
    pc_server_rs::wlan::restore_now();
    std::process::exit(0);
}

/// Build the output sink and run the receive loop.
///
/// Split out of `main` so the GUI and headless paths share ONE implementation —
/// the alternative is two copies of the sink selection that silently drift.
fn start_server(
    sock: UdpSocket,
    auth: AuthConfig,
    grx_psk: [u8; 32],
    args: Args,
    auto_detect_tether: bool,
    status: std::sync::Arc<pc_server_rs::status::Status>,
) -> std::io::Result<()> {
    // `run` is generic over the sink, so each variant is monomorphised — no
    // dynamic dispatch on the packet path.
    if args.dry_run {
        eprintln!("  NOTE    : decodes + ACKs real phone traffic; drives nothing.");
        let mut srv = Server::new(NullSink::default(), auth);
        srv.grx_psk = Some(grx_psk);
        run(sock, srv, &args, auto_detect_tether, status)
    } else {
        #[cfg(windows)]
        {
            // Try, and if the driver is the problem, FIX IT rather than report it.
            //
            // A virtual gamepad on Windows needs a kernel-mode driver — that cannot be
            // linked into this exe, so the dependency itself is unavoidable. What IS
            // avoidable is making the user deal with it. The installer now leaves the
            // driver package next to this exe for exactly this purpose: offer the
            // repair, run it elevated, retry. The user sees one consent prompt and then
            // a working server, instead of an error telling them to go and find a
            // GitHub release page.
            let sink = match pc_server_rs::vigem::ViGEmSink::connect() {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("FATAL: {e}");
                    let repaired = match bundled_driver_path() {
                        Some(installer) => ask_yes_no(
                            "OSapp Server",
                            "The controller driver needs to be installed or repaired before \
                             OSapp Server can create a virtual gamepad.\n\n\
                             Fix this now? Windows will ask for permission.",
                        ) && repair_driver(&installer),
                        None => false,
                    };
                    // Retry once. A fresh connect is the only honest test that the
                    // repair worked — the installer's exit code says nothing about
                    // whether Windows actually loaded the driver afterwards.
                    let second = if repaired {
                        pc_server_rs::vigem::ViGEmSink::connect()
                    } else {
                        Err(e)
                    };
                    match second {
                        Ok(s) => s,
                        Err(e2) => {
                            eprintln!("FATAL after repair attempt: {e2}");
                            let msg = format!(
                                "Cannot start:\n\n{e2}\n\n\
                                 If the driver was just installed, restarting this PC \
                                 usually finishes the job."
                            );
                            // Headless exits; GUI keeps the window alive so the message
                            // can be read and the feedback/update buttons still work.
                            if args.gui {
                                status.set_fatal_error(msg);
                                return Err(std::io::Error::other("ViGEmBus failed to connect"));
                            } else {
                                message_box("OSapp Server", &msg);
                                std::process::exit(1);
                            }
                        }
                    }
                }
            };
            eprintln!("  ViGEmBus : connected — a virtual Xbox 360 pad appears per phone.");
            let mut srv = Server::new(sink, auth);
            srv.grx_psk = Some(grx_psk);
            srv.recorder.enable(); // connection-record.log (recorder.rs): observation only, TEST builds only
            run(sock, srv, &args, auto_detect_tether, status)
        }
        #[cfg(not(windows))]
        {
            eprintln!("FATAL: virtual pads require Windows + ViGEmBus. Use --dry-run.");
            std::process::exit(1);
        }
    }
}

/// The receive loop. Generic over the sink so the dry-run and ViGEm builds
/// share exactly one implementation — no risk of the tested path and the real
/// path drifting apart.
fn run<S: pc_server_rs::net::PadSink + Send + 'static>(
    sock: UdpSocket,
    server: Server<S>,
    args: &Args,
    auto_detect_tether: bool,
    status: std::sync::Arc<pc_server_rs::status::Status>,
) -> std::io::Result<()> {
    // UDP and the WebSocket bridge MUST share one Server: `MAX_PADS` is global
    // and a phone can switch transports, so two independent pad managers would
    // hand out two virtual pads for one device — the double-pad bug.
    // The mutex is uncontended in practice (~20 ns) and is taken once per drained
    // batch, not per datagram, so it does not show up in the handle-time figures.
    let shared = std::sync::Arc::new(std::sync::Mutex::new(server));
    if !args.no_ws {
        // The tunnel must exist before the phone can dial ws://127.0.0.1.
        pc_server_rs::adbreverse::start_adb_reverse_watcher(args.port);
        pc_server_rs::ws::start_ws_bridge(std::sync::Arc::clone(&shared), args.port);
    }
    run_udp(sock, shared, args, auto_detect_tether, status)
}

/// Look for USB-tether adapters every 5 s, so plugging the cable in AFTER the server started still enables keyless
/// pairing. On a thread of its own since 2.4.1: a scan takes 1.3-13 ms, and on the receive thread no input was read
/// meanwhile. The server is locked only when something changed.
fn start_tether_scan<S: pc_server_rs::net::PadSink + Send + 'static>(shared: std::sync::Arc<std::sync::Mutex<Server<S>>>) {
    let _ = std::thread::Builder::new().name("tether-scan".into()).spawn(move || {
        let Ok(mut known) = shared.lock().map(|s| s.auth.tether_subnets.clone()) else { return };
        loop {
            std::thread::sleep(Duration::from_secs(5));
            let fresh = pc_server_rs::netdetect::tether_subnets();
            if fresh != known {
                eprintln!("tether adapters changed: {fresh:?}");
                let Ok(mut s) = shared.lock() else { return };
                s.auth.tether_subnets = fresh.clone();
                known = fresh;
            }
        }
    });
}

fn run_udp<S: pc_server_rs::net::PadSink + Send + 'static>(
    sock: UdpSocket,
    shared: std::sync::Arc<std::sync::Mutex<Server<S>>>,
    args: &Args,
    auto_detect_tether: bool,
    status: std::sync::Arc<pc_server_rs::status::Status>,
) -> std::io::Result<()> {
    // The loop is bound and about to serve; the window can stop saying so.
    status.set_running(true);
    // Automatic link test (linktest.rs): only a TEST build with %LOCALAPPDATA%\GamepadServer\link_test.on (or
    // GAMEPAD_LINKTEST=1 for the local self-check). Without it 0xE8 messages are ignored entirely.
    let lt_on = pc_server_rs::TEST_BUILD
        && (pc_server_rs::linktest::flag_present() || std::env::var("GAMEPAD_LINKTEST").is_ok_and(|v| v == "1"));
    if lt_on {
        if let Ok(mut s) = shared.lock() {
            s.linktest.set_enabled(true);
        }
        eprintln!("  linktest: ENABLED (link_test.on) — a phone can run an automatic link test; its pads are not written");
    }
    let mut tests: Vec<(std::net::SocketAddr, Vec<u8>, Option<pc_server_rs::pktinfo::LocalAddr>)> = Vec::new();
    if auto_detect_tether {
        start_tether_scan(std::sync::Arc::clone(&shared));
    }
    let mut buf = [0u8; 2048];
    // Playtime capability tickets, demuxed out of the same UDP socket the input
    // frames arrive on.
    //
    // WHY UDP AND NOT THE WEBSOCKET. The first cut of this put ticket handling
    // in ws.rs. That bridge binds 127.0.0.1 and is only reachable through
    // `adb reverse`, i.e. USB debugging — and the Android engine opens exactly
    // one socket, SOCK_DGRAM. So Wi-Fi and tether users, the entire population
    // this is meant to police, never touched it. Tickets ride the UDP socket
    // because that is the only channel every user actually has.
    //
    // Gates are keyed by `session_key` — the same IP string the sessions map
    // uses — so a lapsed gate maps straight onto the session it must end.
    let mut gates = pc_server_rs::ticket::TicketRegistry::new();
    let mut tickets: Vec<(String, [u8; pc_server_rs::ticket::TICKET_LEN])> = Vec::new();
    // Player NAME frames (player.rs) collected during a drain; applied after the input, like tickets.
    let mut names: Vec<(String, [u8; pc_server_rs::player::NAME_FRAME_LEN])> = Vec::new();
    let mut last_tick = Instant::now();
    let mut last_report = Instant::now();
    // ── Self-instrumentation (the Phase 0 lesson applied to the server) ──────
    // Measures OUR share of the round-trip: from the moment recv_from returns a
    // packet to the moment the ACK has been handed to the kernel. If this is
    // tens of microseconds, the remaining RTT is USB/IP stack + phone, and
    // further server micro-optimisation buys nothing — better to know than to
    // guess. `drained` tracks how many datagrams were queued behind the newest,
    // which is the direct signal of whether we are falling behind.
    // Skipped when nobody can see the lines (OUTPUT_SEEN).
    let stats = OUTPUT_SEEN.load(std::sync::atomic::Ordering::Relaxed);
    let mut handle_ns: Vec<u64> = Vec::with_capacity(if stats { 8192 } else { 0 });
    let mut drained_total: u64 = 0;
    let mut drained_max: usize = 0;
    // Reused across batches — no per-packet allocation on the hot path.
    let mut frames: Vec<Frame> = Vec::with_capacity(64);
    // Phones whose frames are in the current batch, in first-arrival order.
    let mut sources: Vec<std::net::IpAddr> = Vec::with_capacity(4);
    // When a held-back release (the 20 ms minimum press) is due, if any. The
    // read timeout shrinks to it so the release is written on time even when
    // the phone goes quiet; Windows' ~15.6 ms timer tick can make it a little
    // late, which only lengthens a tap slightly.
    let mut due: Option<Instant> = None;
    let mut cur_timeout = READ_TIMEOUT;
    // Windows Wi-Fi streaming mode while a phone is connected (wlan.rs). Runs
    // on its own thread: the Wi-Fi API can take tens of ms per call.
    // Dry-run is the automated test mode and must never touch the PC's Wi-Fi;
    // GAMEPAD_WLAN=1 exists only to verify wlan.rs itself.
    let wlan = pc_server_rs::wlan::WlanTuner::start(
        !args.dry_run || std::env::var("GAMEPAD_WLAN").is_ok_and(|v| v == "1"),
    );
    // Introduce the PC to every device on its Wi-Fi, so a phone can find it even when the PC's Wi-Fi card
    // sleeps through broadcasts (2026-12-09: the owner's father's phone, "PC not answering"). See announce.rs.
    pc_server_rs::announce::start(!args.dry_run || std::env::var("GAMEPAD_ANNOUNCE").is_ok_and(|v| v == "1"));
    // The receive thread outranks ordinary work, but the PROCESS stays
    // ABOVE_NORMAL so the game is never outranked (winperf.rs).
    let thread_prio_ok = pc_server_rs::winperf::raise_receive_thread();
    eprintln!("  thread  : receive-thread priority raised={thread_prio_ok}");
    // Handshake frames collected during a drain. They are a state machine, not a
    // sample, so they are processed individually and never coalesced.
    let mut handshakes: Vec<(
        std::net::SocketAddr,
        Vec<u8>,
        Option<pc_server_rs::pktinfo::LocalAddr>,
    )> = Vec::new();

    // Capture each datagram's arrival address so every reply can leave from it.
    // Falls back to plain recv_from/send_to if the OS will not play along, so
    // this can only make the reply path more correct, never less.
    let replier = pc_server_rs::pktinfo::Replier::new(&sock);
    eprintln!(
        "  replies : {}",
        if replier.active() {
            "pinned to the arrival address (VPN/multi-adapter safe)"
        } else {
            "route-chosen source — a VPN or second adapter may break the phone's ACK path"
        }
    );

    loop {
        let want_timeout = match due {
            Some(d) => d
                .saturating_duration_since(Instant::now())
                .clamp(Duration::from_millis(1), READ_TIMEOUT),
            None => READ_TIMEOUT,
        };
        if want_timeout != cur_timeout {
            sock.set_read_timeout(Some(want_timeout)).ok();
            cur_timeout = want_timeout;
        }
        match replier.recv_from(&sock, &mut buf) {
            Ok((n, addr, local)) => {
                // ── DRAIN THE QUEUE (was "drain to newest" until 2.1.4) ────────
                // CRITICAL FOR LATENCY, measured 2026-07-21: processing and
                // ACKing every queued datagram made the phone's RTT read ~3.5 ms
                // with bumps to 4.5, versus ~2.45 ms solid for the Python server.
                // The phone recomputes its RTT EMA on EVERY ack it receives, so
                // ACKing a backlog of already-stale packets drags that average
                // up — each old frame reports the time it spent queued.
                // Only the newest frame per source is ACKed. Since 2.1.4 the
                // older frames are still READ, so a tap whose press and release
                // arrive in one Wi-Fi pile is not lost (Server::handle_batch).
                frames.clear();
                handshakes.clear();
                tickets.clear();
                names.clear();
                tests.clear();
                // Sorts one datagram: handshake, ticket, or input frame.
                let mut sort = |data: &[u8], addr, local| {
                    if lt_on && pc_server_rs::linktest::looks_like_test(data) {
                        tests.push((addr, data.to_vec(), local));
                    } else if pc_server_rs::grx::is_handshake(data) {
                        handshakes.push((addr, data.to_vec(), local));
                    } else if pc_server_rs::ticket::looks_like_ticket(data) {
                        // One integer compare for an input frame — see the doc
                        // comment on looks_like_ticket. Verification happens AFTER
                        // the drain, never here.
                        let mut t = [0u8; pc_server_rs::ticket::TICKET_LEN];
                        t.copy_from_slice(data);
                        tickets.push((pc_server_rs::net::session_key(&addr), t));
                    } else if pc_server_rs::player::looks_like_name(data) {
                        // The player's name for the window (player.rs). Parsed after the drain.
                        let mut f = [0u8; pc_server_rs::player::NAME_FRAME_LEN];
                        f.copy_from_slice(data);
                        names.push((pc_server_rs::net::session_key(&addr), f));
                    } else {
                        push_frame(&mut frames, addr, data, local);
                    }
                };
                sort(&buf[..n], addr, local);
                sock.set_nonblocking(true).ok();
                // WouldBlock ends the loop: the queue is drained.
                while let Ok((n2, a2, l2)) = replier.recv_from(&sock, &mut buf) {
                    sort(&buf[..n2], a2, l2);
                }
                sock.set_nonblocking(false).ok();

                let t_start = Instant::now();
                let now = t_start;
                let drained = frames.len();
                let mut server = shared
                    .lock()
                    .map_err(|_| std::io::Error::other("server mutex poisoned"))?;
                // Handshakes first: a CONFIRM in the same batch as input must be
                // applied before that input, or the session isn't established yet
                // and the frames are dropped.
                for (a, hsdata, local) in handshakes.iter() {
                    let r = server.handle_datagram(hsdata, *a, now);
                    if let Some(hs) = &r.hs {
                        let _ = replier.send_to(&sock, hs, *a, *local);
                    }
                }
                // Link-test control before the input, so a BEGIN already covers frames in the same pile.
                for (a, tdata, local) in tests.iter() {
                    if let Some(r) = server.handle_test(tdata, *a, now) {
                        let _ = replier.send_to(&sock, &r, *a, *local);
                    }
                }
                sources.clear();
                for f in frames.iter() {
                    if !sources.contains(&f.0.ip()) {
                        sources.push(f.0.ip());
                    }
                }
                for ip in sources.iter() {
                    let group: Vec<&[u8]> =
                        frames.iter().filter(|f| f.0.ip() == *ip).map(|f| &f.1[..f.2]).collect();
                    // Reply to where this phone's NEWEST frame came from: a phone
                    // roaming between adapters must be answered on the new one.
                    let Some(last) = frames.iter().rev().find(|f| f.0.ip() == *ip) else {
                        continue;
                    };
                    let (a, local) = (&last.0, &last.3);
                    let replies = server.handle_batch(&group, *a, now);
                    // Rumble first, ACK last — same order as the Python server,
                    // so the pad write is never delayed behind the ACK syscall.
                    //
                    // Every reply goes back out from `local`, the address this
                    // phone's frame arrived on. The phone drops anything from a
                    // different source (its anti-spoof guard), so answering from
                    // a route-chosen address is the same as not answering.
                    if let Some(hs) = &replies.hs {
                        let _ = replier.send_to(&sock, hs, *a, *local);
                    }
                    if let Some(rmb) = replies.rmb {
                        let _ = replier.send_to(&sock, &rmb, *a, *local);
                    }
                    if let Some(ack) = replies.ack {
                        let _ = replier.send_to(&sock, &ack, *a, *local);
                    }
                    if args.verbose && replies.ack.is_some() {
                        eprintln!("frame from {a} -> ACK (batch of {drained})");
                    }
                }
                // ── Player names (after the input, so they never delay a frame) ──
                for (key, frame) in names.iter() {
                    if let Some(n) = pc_server_rs::player::parse_name(frame) {
                        server.set_player_name(key, n, now);
                    }
                }
                // ── Playtime ────────────────────────────────────────────────
                // Ed25519 verification happens HERE — once per ticket, roughly
                // once a minute per phone — never per input frame. Deliberately
                // after the input above, so a ticket can never delay a frame.
                for (key, frame) in tickets.iter() {
                    match gates.offer(key, frame, now) {
                        Ok(t) => {
                            if args.verbose {
                                eprintln!("playtime: {key} ticket seq {} ({}s)", t.seq, t.ttl.as_secs());
                            }
                        }
                        Err(e) => eprintln!("playtime: {key} ticket rejected ({e:?})"),
                    }
                }
                // A registry with nothing armed short-circuits here, so every
                // build shipped before the billing release does no work at all.
                if gates.any_armed() {
                    for key in gates.expired(now) {
                        if let Some(sess) = server.sessions.remove(&key) {
                            server.sink.release(sess.slot);
                            eprintln!("playtime: {key} out of time — pad released");
                        }
                        gates.forget(&key);
                    }
                    // Forget phones that have gone away, so a long-running
                    // server does not accumulate a gate per device ever seen.
                    let live: Vec<String> = server.sessions.keys().cloned().collect();
                    gates.retain(|k| live.iter().any(|l| l == k));
                }

                due = server.next_due();
                drop(server);
                if stats && handle_ns.len() < 8192 {
                    handle_ns.push(t_start.elapsed().as_nanos() as u64);
                }
                drained_total += drained as u64;
                if drained > drained_max {
                    drained_max = drained;
                }
            }
            Err(e) => {
                // Read timeout is the normal idle path, not an error.
                let k = e.kind();
                if k != std::io::ErrorKind::WouldBlock && k != std::io::ErrorKind::TimedOut {
                    eprintln!("recv error: {e}");
                }
            }
        }

        let now = Instant::now();
        if due.is_some_and(|d| now >= d) {
            if let Ok(mut s) = shared.lock() {
                s.flush_due(now);
                due = s.next_due();
            }
        }
        if now.duration_since(last_tick) >= IDLE_TICK {
            last_tick = now;
            if let Ok(mut s) = shared.lock() {
                s.idle_tick(now);
                // The neutral reset may have cleared a held-back release.
                due = s.next_due();
                wlan.set_wanted(s.sessions.udp_count() > 0);
                pc_server_rs::announce::set_phones_connected(s.sessions.count() > 0);
                // Publish the live device count for the window. Done HERE, on
                // the tick we already hold the lock for, so the GUI costs the
                // input path nothing.
                //
                // Devices = UDP sessions + live wired links. A wired phone is
                // its standing WS connection (open on every app screen), NOT
                // its session — a phone parked on the dashboard has a link but
                // no session yet, and must still count. Using sessions.count()
                // here was the "phone connected but window shows 0" bug: it
                // both missed linked-idle phones and would double-count a
                // streaming one against live_links().
                status.set_devices(s.sessions.udp_count() + pc_server_rs::ws::live_links());
                status.set_players(s.players());
            }
        }
        if stats && now.duration_since(last_report) >= Duration::from_secs(5) {
            last_report = now;
            let snap = shared.lock().ok().map(|mut s| {
                let t = s.telemetry();
                s.max_gap_ms = 0; // "longest silence" is per stats line
                t
            });
            if let Some(t) = snap {
              if t.packets_ok > 0 || t.packets_rejected > 0 {
                let grx = if t.grx_established > 0 || t.grx_ok > 0 {
                    format!(" grx=[established={} ok={} dropped={}]",
                            t.grx_established, t.grx_ok, t.grx_dropped)
                } else {
                    String::new()
                };
                eprintln!(
                    "sessions={} {:?} ok={} stale={} rejected={} pad_writes={}{}",
                    t.sessions, t.clients, t.packets_ok, t.packets_stale,
                    t.packets_rejected, t.pad_writes, grx
                );
                // Wi-Fi health. A playing phone sends at least every 33 ms, so
                // silences past 100 ms are the network. merged = taps saved from
                // a pile; held = presses kept 20 ms so the game could see them.
                eprintln!(
                    "  wifi: gaps>50ms={} >100ms={} >250ms={} longest={}ms (last 5 s) | \
                     merged={} held={} neutral_resets={}",
                    t.gaps_50, t.gaps_100, t.gaps_250, t.max_gap_ms,
                    t.merged_presses, t.held_releases, t.neutralized
                );
                if !handle_ns.is_empty() {
                    handle_ns.sort_unstable();
                    let n = handle_ns.len();
                    let pct = |q: f64| handle_ns[((n as f64 * q) as usize).min(n - 1)];
                    let sum: u64 = handle_ns.iter().sum();
                    eprintln!(
                        "  our handle time: n={} avg={:.1}us p50={:.1}us p95={:.1}us max={:.1}us  \
                         | batches drained: avg={:.2} max={}",
                        n,
                        sum as f64 / n as f64 / 1000.0,
                        pct(0.50) as f64 / 1000.0,
                        pct(0.95) as f64 / 1000.0,
                        *handle_ns.last().unwrap() as f64 / 1000.0,
                        drained_total as f64 / n as f64,
                        drained_max
                    );
                    handle_ns.clear();
                    drained_total = 0;
                    drained_max = 0;
                }
              }
            }
        }
    }
}
