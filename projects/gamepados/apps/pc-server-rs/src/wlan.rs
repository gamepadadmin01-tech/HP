//! Wi-Fi "streaming mode" while a phone is connected (added 2026-10-05, 2.1.4).
//!
//! ## Why
//!
//! With the PC on Wi-Fi (typically joined to the controller phone's own
//! hotspot), Windows does two things that wreck a game controller:
//!
//!   * **Background scans.** About once a minute the Wi-Fi card leaves the
//!     channel to look for other networks. Nothing arrives for 100-300 ms, then
//!     everything that was held arrives at once.
//!   * **Power save.** Between packets the card naps; the access point (here:
//!     the phone) keeps our packets until it wakes.
//!
//! Both turn a steady 125 Hz input stream into silence-then-a-pile, which is
//! what made taps go missing and a held throttle stutter. Windows has a
//! documented per-interface switch for each: `wlan_intf_opcode_background_scan_enabled`
//! (FALSE) and `wlan_intf_opcode_media_streaming_mode` (TRUE) — the same knobs
//! game-streaming tools use. We set them only while at least one UDP phone is
//! connected, and put the ORIGINAL values back afterwards.
//!
//! ## When the PC's own Wi-Fi reconnects (2.4.2)
//!
//! Windows drops both settings by itself when the card loses its connection (documented at WLAN_INTF_OPCODE). They
//! used to be set only at the moment a phone connected, so after a short drop during play the scans and the naps were
//! back for the rest of the session. Now Windows tells us about every new connection (`is_new_connection`) and the
//! worker sets them again. Nothing is asked of the Wi-Fi card in between.
//!
//! ## Safety rules
//!
//!   * **wlanapi.dll is loaded at runtime**, never linked: a PC without the Wi-Fi
//!     API (some Windows Server / N installs) must still start the server.
//!   * **Never on the receive thread.** Every call here can take tens of ms; a
//!     worker thread does the work, the receive loop only flips a flag.
//!   * **Always restore.** Microsoft does not document whether closing the
//!     handle undoes these settings, so we restore the values we read first,
//!     ourselves. The originals are also written to `wlan_restore.txt` before
//!     anything is changed; if the server is killed mid-session, the next start
//!     finds that file and restores them.
//!   * **Best effort.** A refusal (ERROR_ACCESS_DENIED, a driver that ignores the
//!     hint) is logged once and otherwise ignored. On this project's dev PC the
//!     default permissions grant both to normal users (checked 2026-10-05 with
//!     WlanGetSecuritySettings: Builtin Users have WLAN_WRITE_ACCESS).
//!   * **Dry-run never touches Wi-Fi** (it is the automated test mode) unless
//!     `GAMEPAD_WLAN=1` is set, which exists only to verify this module.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::Duration;

/// The receive loop's handle on the worker. `set_wanted` is cheap: it only
/// sends when the wanted state actually changes.
pub struct WlanTuner {
    tx: Option<Sender<bool>>,
    last: std::cell::Cell<bool>,
}

impl WlanTuner {
    /// Start the worker. `enabled = false` (dry-run) gives an inert tuner.
    pub fn start(enabled: bool) -> WlanTuner {
        if !enabled || !cfg!(windows) {
            return WlanTuner { tx: None, last: std::cell::Cell::new(false) };
        }
        let (tx, rx) = channel::<bool>();
        let spawned = std::thread::Builder::new().name("wlan-tuner".into()).spawn(move || {
            // A previous run that was killed mid-session left its originals.
            imp::restore_leftover();
            let mut phone = false;
            loop {
                // With a phone connected, see once a second whether Windows reported a new Wi-Fi connection.
                let told = if phone {
                    rx.recv_timeout(Duration::from_secs(1))
                } else {
                    rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
                };
                match told {
                    Ok(on) => {
                        phone = on;
                        if on { imp::apply() } else { imp::restore() }
                    }
                    Err(RecvTimeoutError::Timeout) => {
                        if RECONNECTED.swap(false, Ordering::Relaxed) {
                            imp::apply();
                        }
                    }
                    Err(RecvTimeoutError::Disconnected) => break,
                }
            }
            imp::restore();
        });
        WlanTuner {
            tx: spawned.ok().map(|_| tx),
            last: std::cell::Cell::new(false),
        }
    }

    /// `true` while at least one UDP phone is connected.
    pub fn set_wanted(&self, on: bool) {
        if self.last.get() == on {
            return;
        }
        self.last.set(on);
        if let Some(tx) = &self.tx {
            let _ = tx.send(on);
        }
    }
}

/// Put the original Wi-Fi settings back NOW, from any thread. Called on the
/// window-close path just before `process::exit`, which would otherwise kill
/// the worker before it could restore. Nothing is changed any more after this.
pub fn restore_now() {
    CLOSING.store(true, Ordering::SeqCst);
    #[cfg(windows)]
    imp::restore();
}

/// The server is ending: the worker must not set anything again between our `restore` and the exit.
static CLOSING: AtomicBool = AtomicBool::new(false);

/// Set on a Windows thread when the PC's Wi-Fi has (re)connected, read by the worker.
static RECONNECTED: AtomicBool = AtomicBool::new(false);

/// Does this Windows notice mean "the Wi-Fi is connected (again)"? wlanapi.h: source 8 is the connection manager
/// (code 10 = connection complete), source 16 the card itself (4 = connected, 6 = moved to another access point).
fn is_new_connection(source: u32, code: u32) -> bool {
    matches!((source, code), (8, 10) | (16, 4) | (16, 6))
}

/// Settings currently changed by us: the client handle and, per interface,
/// (guid, original background-scan, original streaming-mode). Empty on a PC that is on a cable.
struct Applied {
    handle: isize,
    changed: Vec<([u8; 16], Option<u32>, Option<u32>)>,
}

static APPLIED: Mutex<Option<Applied>> = Mutex::new(None);

fn restore_file() -> std::path::PathBuf {
    crate::pairing::config_dir().join("wlan_restore.txt")
}

fn hex(g: &[u8; 16]) -> String {
    g.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(s: &str) -> Option<[u8; 16]> {
    if s.len() != 32 {
        return None;
    }
    let mut g = [0u8; 16];
    for (i, b) in g.iter_mut().enumerate() {
        *b = u8::from_str_radix(s.get(i * 2..i * 2 + 2)?, 16).ok()?;
    }
    Some(g)
}

fn opt(v: Option<u32>) -> String {
    v.map_or("-".to_string(), |x| x.to_string())
}

fn unopt(s: &str) -> Option<u32> {
    s.parse().ok()
}

#[cfg(windows)]
mod imp {
    use super::{hex, is_new_connection, opt, restore_file, unhex, unopt, Applied, APPLIED, CLOSING, RECONNECTED};
    use core::ffi::c_void;
    use std::sync::atomic::Ordering;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn LoadLibraryW(name: *const u16) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> *const c_void;
    }

    const OP_BACKGROUND_SCAN: i32 = 2; // wlan_intf_opcode_background_scan_enabled
    const OP_MEDIA_STREAMING: i32 = 3; // wlan_intf_opcode_media_streaming_mode
    const STATE_CONNECTED: u32 = 1; // wlan_interface_state_connected
    const NOTICES: u32 = 8 | 16; // WLAN_NOTIFICATION_SOURCE_ACM | WLAN_NOTIFICATION_SOURCE_MSM

    /// The start of `WLAN_NOTIFICATION_DATA`; interface and details follow, we do not read them.
    #[repr(C)]
    struct Notice {
        source: u32,
        code: u32,
    }

    /// Runs on a thread of Windows. It must not wait for anything (WlanCloseHandle waits for IT): a note, nothing else.
    unsafe extern "system" fn on_notice(notice: *const Notice, _: *const c_void) {
        #[cfg(test)]
        super::tests::NOTICED.fetch_add(1, Ordering::Relaxed);
        // SAFETY: Windows passes a valid WLAN_NOTIFICATION_DATA for the duration of the call.
        if let Some(n) = unsafe { notice.as_ref() }
            && is_new_connection(n.source, n.code)
        {
            RECONNECTED.store(true, Ordering::Relaxed);
        }
    }

    type OpenHandle = unsafe extern "system" fn(u32, *const c_void, *mut u32, *mut isize) -> u32;
    type CloseHandle = unsafe extern "system" fn(isize, *const c_void) -> u32;
    type EnumInterfaces = unsafe extern "system" fn(isize, *const c_void, *mut *mut u8) -> u32;
    type QueryInterface = unsafe extern "system" fn(
        isize,
        *const [u8; 16],
        i32,
        *const c_void,
        *mut u32,
        *mut *mut c_void,
        *mut i32,
    ) -> u32;
    type SetInterface =
        unsafe extern "system" fn(isize, *const [u8; 16], i32, u32, *const c_void, *const c_void) -> u32;
    type FreeMemory = unsafe extern "system" fn(*mut c_void);
    type OnNotice = unsafe extern "system" fn(*const Notice, *const c_void);
    type RegisterNotices =
        unsafe extern "system" fn(isize, u32, i32, Option<OnNotice>, *const c_void, *const c_void, *mut u32) -> u32;

    struct Api {
        open: OpenHandle,
        close: CloseHandle,
        enum_if: EnumInterfaces,
        query: QueryInterface,
        set: SetInterface,
        free: FreeMemory,
        notices: RegisterNotices,
    }

    fn api() -> Option<&'static Api> {
        static API: std::sync::OnceLock<Option<Api>> = std::sync::OnceLock::new();
        API.get_or_init(|| unsafe {
            let name: Vec<u16> = "wlanapi.dll\0".encode_utf16().collect();
            let m = LoadLibraryW(name.as_ptr());
            if m == 0 {
                eprintln!("wifi    : Wi-Fi API not available on this PC — nothing to tune");
                return None;
            }
            let f = |n: &[u8]| {
                let p = GetProcAddress(m, n.as_ptr());
                if p.is_null() { None } else { Some(p) }
            };
            Some(Api {
                open: std::mem::transmute::<*const c_void, OpenHandle>(f(b"WlanOpenHandle\0")?),
                close: std::mem::transmute::<*const c_void, CloseHandle>(f(b"WlanCloseHandle\0")?),
                enum_if: std::mem::transmute::<*const c_void, EnumInterfaces>(f(b"WlanEnumInterfaces\0")?),
                query: std::mem::transmute::<*const c_void, QueryInterface>(f(b"WlanQueryInterface\0")?),
                set: std::mem::transmute::<*const c_void, SetInterface>(f(b"WlanSetInterface\0")?),
                free: std::mem::transmute::<*const c_void, FreeMemory>(f(b"WlanFreeMemory\0")?),
                notices: std::mem::transmute::<*const c_void, RegisterNotices>(f(b"WlanRegisterNotification\0")?),
            })
        })
        .as_ref()
    }

    fn open(a: &Api) -> Option<isize> {
        let mut ver = 0u32;
        let mut h: isize = 0;
        let rc = unsafe { (a.open)(2, std::ptr::null(), &mut ver, &mut h) };
        (rc == 0).then_some(h)
    }

    /// GUIDs of Wi-Fi interfaces that are currently connected.
    fn connected(a: &Api, h: isize) -> Vec<[u8; 16]> {
        let mut out = Vec::new();
        let mut list: *mut u8 = std::ptr::null_mut();
        if unsafe { (a.enum_if)(h, std::ptr::null(), &mut list) } != 0 || list.is_null() {
            return out;
        }
        // WLAN_INTERFACE_INFO_LIST: u32 count, u32 index, then items of
        // { GUID (16), WCHAR[256] description (512), u32 state } = 532 bytes.
        unsafe {
            let n = (list as *const u32).read_unaligned() as usize;
            for i in 0..n.min(16) {
                let item = list.add(8 + i * 532);
                let mut g = [0u8; 16];
                std::ptr::copy_nonoverlapping(item, g.as_mut_ptr(), 16);
                let state = (item.add(528) as *const u32).read_unaligned();
                if state == STATE_CONNECTED {
                    out.push(g);
                }
            }
            (a.free)(list as *mut c_void);
        }
        out
    }

    fn query(a: &Api, h: isize, g: &[u8; 16], op: i32) -> Option<u32> {
        let mut size = 0u32;
        let mut data: *mut c_void = std::ptr::null_mut();
        let rc = unsafe {
            (a.query)(h, g, op, std::ptr::null(), &mut size, &mut data, std::ptr::null_mut())
        };
        if rc != 0 || data.is_null() {
            return None;
        }
        let v = if size >= 4 { unsafe { (data as *const u32).read_unaligned() } } else { 0 };
        unsafe { (a.free)(data) };
        Some(v)
    }

    fn set(a: &Api, h: isize, g: &[u8; 16], op: i32, v: u32) -> u32 {
        unsafe { (a.set)(h, g, op, 4, &v as *const u32 as *const c_void, std::ptr::null()) }
    }

    /// `wlan_intf_opcode_current_connection`: WLAN_CONNECTION_ATTRIBUTES. The association attributes start at
    /// byte 520 (state 4 + mode 4 + 256-wchar profile name 512); inside them the SSID is 36 bytes, BssType 4,
    /// BSSID 6 (+2 pad), PhyType 4, PhyIndex 4, then SignalQuality, RxRate, TxRate (kbps) at 576/580/584.
    pub fn link_snapshot() -> Option<crate::recorder::Link> {
        let a = api()?;
        let h = open(a)?;
        let mut out = None;
        if let Some(g) = connected(a, h).first() {
            let mut size = 0u32;
            let mut data: *mut c_void = std::ptr::null_mut();
            let rc = unsafe { (a.query)(h, g, 7, std::ptr::null(), &mut size, &mut data, std::ptr::null_mut()) };
            if rc == 0 && !data.is_null() {
                if size >= 588 {
                    unsafe {
                        let p = data as *const u8;
                        let bssid = (p.add(560) as *const u32).read_unaligned();
                        let sig = (p.add(576) as *const u32).read_unaligned();
                        let rx = (p.add(580) as *const u32).read_unaligned();
                        let tx = (p.add(584) as *const u32).read_unaligned();
                        out = Some(crate::recorder::Link { signal_pct: sig, rx_mbps: rx / 1000, tx_mbps: tx / 1000, bssid });
                    }
                }
                unsafe { (a.free)(data) };
            }
        }
        unsafe { (a.close)(h, std::ptr::null()) };
        out
    }

    /// What the PC's Wi-Fi card says right now (for the link test's report).
    pub fn tuning_text() -> String {
        let Some(a) = api() else { return "no Wi-Fi API".into() };
        let Some(h) = open(a) else { return "Wi-Fi API refused".into() };
        let ifs = connected(a, h);
        let text = match ifs.first() {
            None => "PC not on Wi-Fi".to_string(),
            Some(g) => {
                let show = |v: Option<u32>, on: &str, off: &str| match v {
                    Some(0) => off.to_string(),
                    Some(_) => on.to_string(),
                    None => "unknown".to_string(),
                };
                format!(
                    "background scan {}, streaming mode {}",
                    show(query(a, h, g, OP_BACKGROUND_SCAN), "ON", "off (tuned)"),
                    show(query(a, h, g, OP_MEDIA_STREAMING), "on (tuned)", "OFF")
                )
            }
        };
        unsafe { (a.close)(h, std::ptr::null()) };
        text
    }

    /// A phone connected, or the PC's Wi-Fi came back while one is: stop background scans, ask for streaming mode, on
    /// every Wi-Fi card that is connected.
    pub fn apply() {
        let Some(a) = api() else { return };
        let mut guard = APPLIED.lock().unwrap_or_else(|e| e.into_inner());
        if CLOSING.load(Ordering::SeqCst) {
            return;
        }
        let applied = match &mut *guard {
            Some(applied) => applied,
            none => {
                let Some(h) = open(a) else { return };
                // From now on Windows tells us about new connections, until the handle is closed.
                unsafe {
                    (a.notices)(h, NOTICES, 1, Some(on_notice), std::ptr::null(), std::ptr::null(), std::ptr::null_mut())
                };
                none.insert(Applied { handle: h, changed: Vec::new() })
            }
        };
        let h = applied.handle;
        for g in connected(a, h) {
            let was = (query(a, h, &g, OP_BACKGROUND_SCAN), query(a, h, &g, OP_MEDIA_STREAMING));
            let why = if applied.changed.iter().any(|(known, ..)| *known == g) {
                "the PC's Wi-Fi reconnected" // `was` is Windows' doing now, not the original
            } else {
                super::power::apply();
                applied.changed.push((g, was.0, was.1));
                // Write the originals down BEFORE changing anything, so a crash between
                // here and the restore can still be undone by the next start.
                let text: String = applied
                    .changed
                    .iter()
                    .map(|(g, b, m)| format!("{} {} {}\n", hex(g), opt(*b), opt(*m)))
                    .collect();
                let _ = std::fs::create_dir_all(crate::pairing::config_dir());
                let _ = std::fs::write(restore_file(), text);
                "phone connected"
            };
            let scan = set(a, h, &g, OP_BACKGROUND_SCAN, 0);
            let stream = set(a, h, &g, OP_MEDIA_STREAMING, 1);
            eprintln!(
                "wifi    : {why} -> background scan off ({}), streaming mode on ({}) [was scan={} stream={}]",
                if scan == 0 { "ok".to_string() } else { format!("refused, error {scan}") },
                if stream == 0 { "ok".to_string() } else { format!("refused, error {stream}") },
                opt(was.0),
                opt(was.1),
            );
        }
    }

    /// Phone gone / server closing: put every original value back.
    pub fn restore() {
        super::power::restore();
        let Some(a) = api() else { return };
        let mut guard = APPLIED.lock().unwrap_or_else(|e| e.into_inner());
        let Some(applied) = guard.take() else { return };
        for (g, b, m) in &applied.changed {
            if let Some(v) = b {
                set(a, applied.handle, g, OP_BACKGROUND_SCAN, *v);
            }
            if let Some(v) = m {
                set(a, applied.handle, g, OP_MEDIA_STREAMING, *v);
            }
        }
        unsafe { (a.close)(applied.handle, std::ptr::null()) };
        if applied.changed.is_empty() {
            return; // PC on a cable: nothing was changed
        }
        let _ = std::fs::remove_file(restore_file());
        eprintln!("wifi    : no phone connected -> original Wi-Fi settings restored");
    }

    /// What Windows does by itself when the Wi-Fi connection drops: both settings back, while we still think they are set.
    #[cfg(test)]
    pub fn lose_the_settings() {
        let (Some(a), guard) = (api(), APPLIED.lock().unwrap_or_else(|e| e.into_inner())) else { return };
        for (g, ..) in guard.iter().flat_map(|applied| &applied.changed) {
            let h = guard.as_ref().map_or(0, |applied| applied.handle);
            set(a, h, g, OP_BACKGROUND_SCAN, 1);
            set(a, h, g, OP_MEDIA_STREAMING, 0);
        }
    }

    /// The server was killed while a phone was connected: undo it now.
    pub fn restore_leftover() {
        super::power::restore_leftover();
        let Ok(text) = std::fs::read_to_string(restore_file()) else { return };
        let Some(a) = api() else { return };
        let Some(h) = open(a) else { return };
        for line in text.lines() {
            let mut it = line.split_whitespace();
            let (Some(g), Some(b), Some(m)) = (it.next(), it.next(), it.next()) else { continue };
            let Some(g) = unhex(g) else { continue };
            if let Some(v) = unopt(b) {
                set(a, h, &g, OP_BACKGROUND_SCAN, v);
            }
            if let Some(v) = unopt(m) {
                set(a, h, &g, OP_MEDIA_STREAMING, v);
            }
        }
        unsafe { (a.close)(h, std::ptr::null()) };
        let _ = std::fs::remove_file(restore_file());
        eprintln!("wifi    : restored Wi-Fi settings left by a previous run that did not close cleanly");
    }
}

/// The power plan's "Wireless Adapter Settings > Power Saving Mode" (added 2026-12-21). Even in streaming mode
/// the Wi-Fi driver follows this plan setting between packets; at anything but Maximum Performance the PC's radio
/// may doze and hold our replies. Set to Maximum Performance (0) for plugged-in AND battery while a phone is
/// connected; the originals are written to `power_restore.txt` first and put back afterwards (or by the next start
/// after a crash). The Wi-Fi driver's own vendor properties are NOT touched. Uses powrprof.dll, loaded at runtime,
/// so no `powercfg` window flashes and a PC without it still starts.
///
/// Until 2.4.2 the id of the settings group was wrong, so this never did anything on any PC. It is right now, and
/// therefore OFF: it changes the player's power plan, and nobody has measured yet what it is worth. Windows' own
/// defaults are Maximum Performance when plugged in and Medium Power Saving on battery, so only a laptop on battery
/// can gain. To measure it: a TEST build with the empty file `wifi_power.on` next to it (`linktest::switched_on`).
/// The two restore functions run in every build, so a PC left changed by a test build is put back.
#[cfg(windows)]
mod power {
    use core::ffi::c_void;
    use std::sync::Mutex;

    #[repr(C)]
    #[derive(Clone, Copy)]
    pub struct Guid {
        d1: u32,
        d2: u16,
        d3: u16,
        d4: [u8; 8],
    }

    // `powercfg /q`: SUB 19cbb8fa-5279-450e-9fac-8a3d5fedd0c1, SETTING 12bbebe6-58d6-4636-95bb-3217ef867c1a.
    const SUB_WIRELESS: Guid = Guid { d1: 0x19cbb8fa, d2: 0x5279, d3: 0x450e, d4: [0x9f, 0xac, 0x8a, 0x3d, 0x5f, 0xed, 0xd0, 0xc1] };
    const WIRELESS_POWER: Guid = Guid { d1: 0x12bbebe6, d2: 0x58d6, d3: 0x4636, d4: [0x95, 0xbb, 0x32, 0x17, 0xef, 0x86, 0x7c, 0x1a] };
    const MAX_PERFORMANCE: u32 = 0;

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn LoadLibraryW(name: *const u16) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> *const c_void;
        fn LocalFree(p: *mut c_void) -> *mut c_void;
    }

    type GetActive = unsafe extern "system" fn(isize, *mut *mut Guid) -> u32;
    type SetActive = unsafe extern "system" fn(isize, *const Guid) -> u32;
    type ReadIdx = unsafe extern "system" fn(isize, *const Guid, *const Guid, *const Guid, *mut u32) -> u32;
    type WriteIdx = unsafe extern "system" fn(isize, *const Guid, *const Guid, *const Guid, u32) -> u32;

    struct Api {
        get_active: GetActive,
        set_active: SetActive,
        read_ac: ReadIdx,
        read_dc: ReadIdx,
        write_ac: WriteIdx,
        write_dc: WriteIdx,
    }

    fn api() -> Option<&'static Api> {
        static API: std::sync::OnceLock<Option<Api>> = std::sync::OnceLock::new();
        API.get_or_init(|| unsafe {
            let name: Vec<u16> = "powrprof.dll\0".encode_utf16().collect();
            let m = LoadLibraryW(name.as_ptr());
            if m == 0 {
                return None;
            }
            let f = |n: &[u8]| {
                let p = GetProcAddress(m, n.as_ptr());
                if p.is_null() { None } else { Some(p) }
            };
            Some(Api {
                get_active: std::mem::transmute::<*const c_void, GetActive>(f(b"PowerGetActiveScheme\0")?),
                set_active: std::mem::transmute::<*const c_void, SetActive>(f(b"PowerSetActiveScheme\0")?),
                read_ac: std::mem::transmute::<*const c_void, ReadIdx>(f(b"PowerReadACValueIndex\0")?),
                read_dc: std::mem::transmute::<*const c_void, ReadIdx>(f(b"PowerReadDCValueIndex\0")?),
                write_ac: std::mem::transmute::<*const c_void, WriteIdx>(f(b"PowerWriteACValueIndex\0")?),
                write_dc: std::mem::transmute::<*const c_void, WriteIdx>(f(b"PowerWriteDCValueIndex\0")?),
            })
        })
        .as_ref()
    }

    /// (scheme, original AC, original DC) while changed by us.
    static SAVED: Mutex<Option<(Guid, u32, u32)>> = Mutex::new(None);

    fn file() -> std::path::PathBuf {
        crate::pairing::config_dir().join("power_restore.txt")
    }

    fn guid_text(g: &Guid) -> String {
        let mut s = format!("{:08x}{:04x}{:04x}", g.d1, g.d2, g.d3);
        for b in g.d4 {
            s.push_str(&format!("{b:02x}"));
        }
        s
    }

    fn guid_parse(s: &str) -> Option<Guid> {
        if s.len() != 32 {
            return None;
        }
        let n = |a: usize, b: usize| u32::from_str_radix(s.get(a..b)?, 16).ok();
        let mut d4 = [0u8; 8];
        for (i, b) in d4.iter_mut().enumerate() {
            *b = n(16 + i * 2, 18 + i * 2)? as u8;
        }
        Some(Guid { d1: n(0, 8)?, d2: n(8, 12)? as u16, d3: n(12, 16)? as u16, d4 })
    }

    fn write(a: &Api, scheme: &Guid, ac: u32, dc: u32) -> (u32, u32) {
        unsafe {
            let r1 = (a.write_ac)(0, scheme, &SUB_WIRELESS, &WIRELESS_POWER, ac);
            let r2 = (a.write_dc)(0, scheme, &SUB_WIRELESS, &WIRELESS_POWER, dc);
            // Re-activating the scheme is what makes Windows apply an edited value now.
            (a.set_active)(0, scheme);
            (r1, r2)
        }
    }

    pub fn apply() {
        if !crate::linktest::switched_on("wifi_power.on") {
            return;
        }
        let Some(a) = api() else { return };
        let mut saved = SAVED.lock().unwrap_or_else(|e| e.into_inner());
        if saved.is_some() {
            return;
        }
        let scheme = unsafe {
            let mut p: *mut Guid = std::ptr::null_mut();
            if (a.get_active)(0, &mut p) != 0 || p.is_null() {
                return;
            }
            let g = *p;
            LocalFree(p as *mut c_void);
            g
        };
        let (mut ac, mut dc) = (u32::MAX, u32::MAX);
        let ok = unsafe {
            (a.read_ac)(0, &scheme, &SUB_WIRELESS, &WIRELESS_POWER, &mut ac) == 0
                && (a.read_dc)(0, &scheme, &SUB_WIRELESS, &WIRELESS_POWER, &mut dc) == 0
        };
        if !ok {
            eprintln!("power   : could not read the Wi-Fi power-saving setting — left as it is");
            return;
        }
        if ac == MAX_PERFORMANCE && dc == MAX_PERFORMANCE {
            eprintln!("power   : Wi-Fi power saving already at Maximum Performance");
            return;
        }
        // Write the originals down BEFORE changing anything (crash-safe, like wlan_restore.txt).
        let _ = std::fs::create_dir_all(crate::pairing::config_dir());
        let _ = std::fs::write(file(), format!("{} {ac} {dc}\n", guid_text(&scheme)));
        let (r1, r2) = write(a, &scheme, MAX_PERFORMANCE, MAX_PERFORMANCE);
        if r1 == 0 || r2 == 0 {
            *saved = Some((scheme, ac, dc));
        } else {
            let _ = std::fs::remove_file(file());
        }
        eprintln!(
            "power   : phone connected -> Wi-Fi power saving = Maximum Performance (plugged in {}, battery {}) [was {ac}/{dc}]",
            if r1 == 0 { "ok".to_string() } else { format!("refused, error {r1}") },
            if r2 == 0 { "ok".to_string() } else { format!("refused, error {r2}") },
        );
    }

    pub fn restore() {
        let Some(a) = api() else { return };
        let Some((scheme, ac, dc)) = SAVED.lock().unwrap_or_else(|e| e.into_inner()).take() else { return };
        write(a, &scheme, ac, dc);
        let _ = std::fs::remove_file(file());
        eprintln!("power   : no phone connected -> Wi-Fi power saving restored ({ac}/{dc})");
    }

    pub fn restore_leftover() {
        let Ok(text) = std::fs::read_to_string(file()) else { return };
        let Some(a) = api() else { return };
        let mut it = text.split_whitespace();
        if let (Some(g), Some(ac), Some(dc)) = (it.next(), it.next(), it.next()) {
            if let (Some(g), Ok(ac), Ok(dc)) = (guid_parse(g), ac.parse::<u32>(), dc.parse::<u32>()) {
                write(a, &g, ac, dc);
                eprintln!("power   : restored Wi-Fi power saving left by a previous run ({ac}/{dc})");
            }
        }
        let _ = std::fs::remove_file(file());
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        /// Reading only. A wrong id made the whole thing do nothing for four days, unnoticed.
        #[test]
        fn windows_knows_this_setting() {
            let a = api().expect("powrprof.dll");
            let mut active: *mut Guid = std::ptr::null_mut();
            assert_eq!(unsafe { (a.get_active)(0, &mut active) }, 0);
            let mut plugged_in = u32::MAX;
            let found = unsafe { (a.read_ac)(0, active, &SUB_WIRELESS, &WIRELESS_POWER, &mut plugged_in) };
            unsafe { LocalFree(active as *mut c_void) };
            assert_eq!(found, 0, "Windows has no such setting: wrong id?");
            assert!(plugged_in <= 3, "0 = maximum performance … 3 = maximum power saving, got {plugged_in}");
        }

        #[test]
        fn guid_text_round_trips() {
            let t = guid_text(&WIRELESS_POWER);
            assert_eq!(t, "12bbebe658d6463695bb3217ef867c1a");
            assert_eq!(guid_text(&guid_parse(&t).unwrap()), t);
        }
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn tuning_text() -> String {
        "not Windows".into()
    }
    pub fn apply() {}
    pub fn restore() {}
    pub fn restore_leftover() {}
    pub fn link_snapshot() -> Option<crate::recorder::Link> {
        None
    }
}

/// Background scan / streaming mode as the card reports them now. Takes a few ms: never on the receive thread.
pub fn tuning_text() -> String {
    imp::tuning_text()
}

/// The PC's current Wi-Fi link (signal, speeds, access point) for the connection recorder. Windows only; `None`
/// when there is no Wi-Fi or the API is missing. Takes a few ms: call it from a background thread, never the
/// receive thread.
pub fn link_snapshot() -> Option<crate::recorder::Link> {
    imp::link_snapshot()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guid_hex_round_trips() {
        let g: [u8; 16] = [0, 1, 2, 0xab, 0xcd, 0xef, 9, 10, 11, 12, 13, 14, 15, 0xfe, 0x7f, 0x80];
        assert_eq!(unhex(&hex(&g)), Some(g));
        assert_eq!(unhex("zz"), None);
    }

    #[test]
    fn unknown_original_is_left_alone() {
        assert_eq!(unopt(&opt(None)), None, "an unreadable original must not be 'restored' to 0");
        assert_eq!(unopt(&opt(Some(1))), Some(1));
    }

    #[test]
    fn a_new_wifi_connection_is_recognised_and_nothing_else() {
        for (source, code) in [(8, 10), (16, 4), (16, 6)] {
            assert!(is_new_connection(source, code));
        }
        // Scan complete, disconnected, connecting; moving, signal changed, disconnected; the same numbers of others.
        for (source, code) in [(8, 7), (8, 21), (8, 9), (16, 5), (16, 8), (16, 10), (8, 4), (8, 6), (4, 10), (32, 10)] {
            assert!(!is_new_connection(source, code), "{source}/{code}");
        }
    }

    /// Notices from Windows since the start (`live`).
    pub static NOTICED: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

    /// The real thing, on a PC that is on Wi-Fi and has no phone connected: sets both settings as for a phone, loses them
    /// as after a dropped connection, and must get them back by itself. About a minute; everything is restored.
    /// `cargo test --lib wlan::tests::live -- --ignored --nocapture`
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn live() {
        let pause = |ms| std::thread::sleep(Duration::from_millis(ms));
        const TUNED: &str = "background scan off (tuned), streaming mode on (tuned)";
        let before = tuning_text();
        assert_ne!(before, TUNED, "is a phone connected?");
        let t = WlanTuner::start(true);
        t.set_wanted(true);
        pause(1500);
        assert_eq!(tuning_text(), TUNED);
        imp::lose_the_settings();
        assert_ne!(tuning_text(), TUNED);
        pause(2500);
        assert_ne!(tuning_text(), TUNED, "without a notice from Windows nothing is asked of the card");
        RECONNECTED.store(true, Ordering::Relaxed);
        pause(1800);
        assert_eq!(tuning_text(), TUNED, "set again after the reconnect");
        // Do Windows' notices reach us at all? It reports every finished network search, about one a minute.
        let waiting = std::time::Instant::now();
        while NOTICED.load(Ordering::Relaxed) == 0 && waiting.elapsed() < Duration::from_secs(75) {
            pause(250);
        }
        eprintln!("notices: {} within {:?}", NOTICED.load(Ordering::Relaxed), waiting.elapsed());
        t.set_wanted(false);
        pause(1500);
        assert_eq!(tuning_text(), before, "as it was");
        assert!(!restore_file().exists());
        assert!(NOTICED.load(Ordering::Relaxed) > 0, "Windows never told us anything");
    }

    #[test]
    fn inert_tuner_does_nothing() {
        let t = WlanTuner::start(false);
        t.set_wanted(true);
        t.set_wanted(false);
    }
}
