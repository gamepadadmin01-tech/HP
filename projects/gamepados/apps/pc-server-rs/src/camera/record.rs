//! CCTV recording and motion (owner, 2026-12-01).
//!
//! * Recording (free): the window's Record button saves the phone's video to `Videos\CamOS` (or the folder the user
//!   picks), cut into 10-minute files, without re-compressing it (mp4.rs). Old recordings are deleted automatically
//!   by age and total size, so the disk never fills; only files named like CamOS's own recordings are ever deleted.
//! * Motion (Pro, the phone decides who is Pro): a Windows notification with its sound when something moves
//!   (motion.rs; at most one per 30 s), and "record on motion": a clip that starts a few seconds BEFORE the motion
//!   and ends 15 s after the last of it.
//!
//! Recording follows the stream: while the Record button is on it keeps going across reconnects (a new file each
//! time), and it stops when the user presses it again. Nothing is uploaded anywhere. The phone keeps showing its
//! "streaming" notification the whole time: this is a visible camera, never a hidden one.
//!
//! Disk work happens on a thread of its own, so a slow disk can never hold up the picture.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, SyncSender, TrySendError, sync_channel};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use serde_json::{Value, json};

use super::motion::{self, AlertGate, Detector, Sensitivity};
use super::mp4::{self, Fmp4};

/// Files are cut every 10 minutes (at the next key frame).
pub const SEGMENT: Duration = Duration::from_secs(10 * 60);
/// Motion clips include up to this much from before the motion (back to the nearest full picture).
const PRE_ROLL: Duration = Duration::from_secs(5);
/// …and run this long after the last motion.
const POST_ROLL: Duration = Duration::from_secs(15);
/// The pre-roll memory never holds more than this.
const RING_MAX_BYTES: usize = 48 * 1024 * 1024;
const ALERT_COOLDOWN_MS: u64 = 30_000;
/// Recordings are kept until the user deletes them (owner, 2026-12-02: "don't delete the older files, there is no
/// need"). 0 = keep forever / no size limit; the user may still choose a limit. The disk is protected by pausing
/// recording when it is nearly full (MIN_FREE_BYTES), never by deleting.
pub const DEFAULT_KEEP_DAYS: u32 = 0;
pub const DEFAULT_MAX_GB: u32 = 0;
/// Below this much free space on the recordings drive, recording pauses with a message (nothing is deleted).
pub const MIN_FREE_BYTES: u64 = 2_000_000_000;

// ───────────────────────── settings (kept in %LOCALAPPDATA%\GamepadServer\cctv.json) ─────────────────────────

#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    /// Empty = the default, Videos\CamOS.
    pub folder: String,
    pub keep_days: u32,
    pub max_gb: u32,
    pub alerts: bool,
    pub motion_record: bool,
    pub sensitivity: Sensitivity,
}

impl Default for Settings {
    fn default() -> Self {
        Self { folder: String::new(), keep_days: DEFAULT_KEEP_DAYS, max_gb: DEFAULT_MAX_GB, alerts: false, motion_record: false, sensitivity: Sensitivity::Medium }
    }
}

impl Settings {
    pub fn from_json(v: &Value) -> Self {
        let d = Self::default();
        let n = |k: &str, lo: u64, hi: u64, def: u32| v.get(k).and_then(Value::as_u64).map(|x| x.clamp(lo, hi) as u32).unwrap_or(def);
        Self {
            folder: v.get("folder").and_then(Value::as_str).unwrap_or("").chars().take(400).collect(),
            keep_days: n("keepDays", 0, 365, d.keep_days),
            max_gb: n("maxGb", 0, 10_000, d.max_gb),
            alerts: v.get("alerts").and_then(Value::as_bool).unwrap_or(false),
            motion_record: v.get("motionRecord").and_then(Value::as_bool).unwrap_or(false),
            sensitivity: Sensitivity::from_name(v.get("sensitivity").and_then(Value::as_str).unwrap_or("medium")),
        }
    }
    pub fn to_json(&self) -> Value {
        json!({ "folder": self.folder, "keepDays": self.keep_days, "maxGb": self.max_gb, "alerts": self.alerts,
            "motionRecord": self.motion_record, "sensitivity": self.sensitivity.name() })
    }
    /// The folder recordings go to.
    pub fn dir(&self) -> PathBuf {
        if self.folder.trim().is_empty() { default_dir() } else { PathBuf::from(self.folder.trim()) }
    }
}

pub fn default_dir() -> PathBuf {
    videos_dir().join("CamOS")
}

#[cfg(windows)]
fn videos_dir() -> PathBuf {
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{FOLDERID_Videos, KF_FLAG_DEFAULT, SHGetKnownFolderPath};
    // The real Videos folder (it may have been moved, e.g. into OneDrive).
    unsafe {
        if let Ok(p) = SHGetKnownFolderPath(&FOLDERID_Videos, KF_FLAG_DEFAULT, None) {
            let s = p.to_string().unwrap_or_default();
            CoTaskMemFree(Some(p.0 as *const _));
            if !s.is_empty() { return PathBuf::from(s); }
        }
    }
    std::env::var_os("USERPROFILE").map(|h| PathBuf::from(h).join("Videos")).unwrap_or_else(|| PathBuf::from("."))
}

#[cfg(not(windows))]
fn videos_dir() -> PathBuf {
    std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Videos")).unwrap_or_else(|| PathBuf::from("."))
}

fn settings_path() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("GamepadServer").join("cctv.json"))
}

static SETTINGS: Mutex<Option<Settings>> = Mutex::new(None);

pub fn settings() -> Settings {
    let mut g = SETTINGS.lock().unwrap_or_else(|e| e.into_inner());
    if g.is_none() {
        let s = settings_path().and_then(|p| std::fs::read(p).ok()).and_then(|b| serde_json::from_slice::<Value>(&b).ok())
            .map(|v| Settings::from_json(&v)).unwrap_or_default();
        *g = Some(s);
    }
    g.clone().unwrap_or_default()
}

pub fn set_settings(s: Settings) {
    if let Some(p) = settings_path() {
        if let Some(d) = p.parent() { let _ = std::fs::create_dir_all(d); }
        let _ = std::fs::write(p, serde_json::to_vec_pretty(&s.to_json()).unwrap_or_default());
    }
    *SETTINGS.lock().unwrap_or_else(|e| e.into_inner()) = Some(s);
    send(Msg::Settings);
}

// ───────────────────────── file names and clean-up (pure, unit-tested) ─────────────────────────

/// "CamOS 2026-12-01 20-15-07.mp4", or "CamOS motion 2026-12-01 20-15-07.mp4" for a motion clip. Local time, so the
/// names sort in time order and read naturally in Explorer.
pub fn file_name(t: (u16, u16, u16, u16, u16, u16), motion: bool) -> String {
    let (y, mo, d, h, mi, s) = t;
    format!("CamOS {}{y:04}-{mo:02}-{d:02} {h:02}-{mi:02}-{s:02}.mp4", if motion { "motion " } else { "" })
}

/// Only files CamOS itself named are ever deleted by the clean-up.
pub fn is_ours(name: &str) -> bool {
    let Some(rest) = name.strip_prefix("CamOS ") else { return false };
    let rest = rest.strip_prefix("motion ").unwrap_or(rest);
    let Some(stamp) = rest.strip_suffix(".mp4") else { return false };
    // "2026-12-01 20-15-07" (an optional " (2)" when two started in the same second)
    let core = stamp.split(" (").next().unwrap_or("");
    core.len() == 19 && core.chars().enumerate().all(|(i, c)| match i { 4 | 7 | 13 | 16 => c == '-', 10 => c == ' ', _ => c.is_ascii_digit() })
}

/// A recording on disk: name, size in bytes, age in seconds.
#[derive(Clone, Debug)]
pub struct OnDisk { pub name: String, pub bytes: u64, pub age_secs: u64 }

/// Which recordings to delete: everything older than `keep_days`, then the oldest until the rest fits `max_bytes`.
/// 0 = no limit (the default: nothing is ever deleted). `writing` (the file being recorded now) and other people's
/// files are never touched.
pub fn to_delete(files: &[OnDisk], keep_days: u32, max_bytes: u64, writing: Option<&str>) -> Vec<String> {
    if keep_days == 0 && max_bytes == 0 { return Vec::new(); }
    let mut ours: Vec<&OnDisk> = files.iter().filter(|f| is_ours(&f.name) && Some(f.name.as_str()) != writing).collect();
    ours.sort_by(|a, b| b.age_secs.cmp(&a.age_secs)); // oldest first
    let limit = if keep_days == 0 { u64::MAX } else { keep_days as u64 * 86_400 };
    let max_bytes = if max_bytes == 0 { u64::MAX } else { max_bytes };
    let mut gone = Vec::new();
    let mut total: u64 = files.iter().filter(|f| is_ours(&f.name)).map(|f| f.bytes).sum();
    for f in ours {
        if f.age_secs > limit || total > max_bytes {
            gone.push(f.name.clone());
            total = total.saturating_sub(f.bytes);
        }
    }
    gone
}

fn clean_up(dir: &Path, s: &Settings, writing: Option<&str>) {
    let Ok(rd) = std::fs::read_dir(dir) else { return };
    let now = SystemTime::now();
    let files: Vec<OnDisk> = rd.flatten().filter_map(|e| {
        let m = e.metadata().ok()?;
        if !m.is_file() { return None; }
        let age = m.modified().ok().and_then(|t| now.duration_since(t).ok()).map(|d| d.as_secs()).unwrap_or(0);
        Some(OnDisk { name: e.file_name().to_string_lossy().into_owned(), bytes: m.len(), age_secs: age })
    }).collect();
    for name in to_delete(&files, s.keep_days, s.max_gb as u64 * 1_000_000_000, writing) {
        match std::fs::remove_file(dir.join(&name)) {
            Ok(()) => super::stream::log(&format!("recording clean-up: deleted {name}")),
            Err(e) => super::stream::log(&format!("recording clean-up: could not delete {name}: {e}")),
        }
    }
}

/// When a motion clip should end: `POST_ROLL` after the last motion.
pub fn motion_clip_running(last_motion: Option<Instant>, now: Instant) -> bool {
    last_motion.map(|t| now.duration_since(t) < POST_ROLL).unwrap_or(false)
}

// ───────────────────────── what the window shows ─────────────────────────

#[derive(Clone, Debug, Default)]
pub struct Status {
    /// The Record button is on.
    pub manual: bool,
    /// A file is being written now, since when, and its name.
    pub writing: bool,
    pub since: Option<Instant>,
    pub file: String,
    pub motion_clip: bool,
    /// Motion was seen in the last 2 s (the window's "Motion" badge).
    pub motion_now: bool,
    pub last_alert: Option<Instant>,
    pub error: String,
}

static STATUS: Mutex<Status> = Mutex::new(Status {
    manual: false, writing: false, since: None, file: String::new(), motion_clip: false, motion_now: false, last_alert: None, error: String::new(),
});

pub fn status() -> Status {
    STATUS.lock().map(|s| s.clone()).unwrap_or_default()
}

fn with_status(f: impl FnOnce(&mut Status)) {
    if let Ok(mut s) = STATUS.lock() { f(&mut s); }
}

/// The Record button.
pub fn set_manual(on: bool) {
    with_status(|s| { s.manual = on; if on { s.error.clear(); } });
    send(Msg::Settings);
}

/// Is this phone Pro? Only the phone decides (its state message; remote.rs).
fn pro() -> bool {
    super::remote::state().map(|p| p.premium).unwrap_or(false)
}

/// The phone's security camera asked this PC to save its clips (it chose PC, or Automatic; 2026-12-03).
pub fn phone_cctv() -> Option<super::remote::Cctv> {
    super::remote::state().and_then(|p| p.cctv).filter(|c| c.saves_here())
}

/// The settings that apply now: the PC window's, except that the phone's security camera, when it saves here, brings
/// its own choices (record on motion, sensitivity). Folder, keep-days and size limit always stay the PC's.
pub fn effective_settings() -> Settings {
    let mut s = settings();
    if let Some(c) = phone_cctv() {
        s.motion_record = c.motion;
        s.sensitivity = Sensitivity::from_name(&c.sensitivity);
    }
    s
}

/// Recording by hand: the PC window's Record button, or the phone's Record-now when it saves here.
fn manual_now() -> bool {
    status().manual || phone_cctv().map(|c| c.manual).unwrap_or(false)
}

// ───────────────────────── the recorder thread ─────────────────────────

enum Msg {
    /// A new stream: encoded size and the quarter turns the picture needs (direct 60 fps mode).
    Start { w: u32, h: u32, quarters: u8 },
    End,
    Frame { au: Vec<u8>, pts_us: u64 },
    Motion,
    Settings,
}

static TX: OnceLock<SyncSender<Msg>> = OnceLock::new();

fn send(m: Msg) {
    let tx = TX.get_or_init(|| {
        let (tx, rx) = sync_channel(900); // ~15 s of 60 fps
        let _ = std::thread::Builder::new().name("camos-record".into()).spawn(move || run(rx));
        tx
    });
    if let Err(TrySendError::Full(_)) = tx.try_send(m) {
        // The disk is far behind: this picture is dropped and the recorder waits for the next full picture.
        DROPPED.store(true, std::sync::atomic::Ordering::Relaxed);
    }
}
static DROPPED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Called by stream.rs when a phone starts streaming.
pub fn stream_start(w: u32, h: u32, quarters: u8) {
    *DETECT.lock().unwrap_or_else(|e| e.into_inner()) = None;
    send(Msg::Start { w, h, quarters });
}

pub fn stream_end() {
    send(Msg::End);
    with_status(|s| s.motion_now = false);
}

/// Every encoded picture, as it arrived from the phone (before decoding). Copied only when something needs it.
pub fn on_frame(au: &[u8], pts_us: u64) {
    let wanted = manual_now() || (pro() && effective_settings().motion_record);
    if wanted { send(Msg::Frame { au: au.to_vec(), pts_us }); }
}

struct Detect { det: Detector, gate: AlertGate, last_check: Instant, last_motion: Option<Instant>, scene: String }

/// What changes the whole picture on purpose (mirror, lens, zoom, quality, shape, look, light): when any of it changes,
/// motion detection starts over with its 2 s settling time instead of calling the change "motion".
fn scene_key() -> String {
    super::remote::state().map(|p| format!("{}|{}|{:.2}|{}|{}|{}|{}|{}|{}", p.flip_out, p.front, p.zoom, p.quality, p.portrait, p.look, p.ev, p.low_light, p.blur))
        .unwrap_or_default()
}
static DETECT: Mutex<Option<Detect>> = Mutex::new(None);
static EPOCH: OnceLock<Instant> = OnceLock::new();

/// Every decoded picture (NV12, upright). About 5 a second are checked for motion, only when a Pro feature needs it.
pub fn on_picture(w: u32, h: u32, nv12: &[u8]) {
    let st = effective_settings();
    if !(st.alerts || st.motion_record) || !pro() { return; }
    let now = Instant::now();
    let mut g = DETECT.lock().unwrap_or_else(|e| e.into_inner());
    let d = g.get_or_insert_with(|| Detect { det: Detector::default(), gate: AlertGate::new(ALERT_COOLDOWN_MS), last_check: now.checked_sub(Duration::from_secs(1)).unwrap_or(now), last_motion: None, scene: String::new() });
    if now.duration_since(d.last_check) < Duration::from_millis(motion::CHECK_EVERY_MS) { return; }
    d.last_check = now;
    let scene = scene_key();
    if scene != d.scene {
        if !d.scene.is_empty() { super::stream::log("motion: a camera setting changed; motion detection settles again"); }
        d.scene = scene;
        d.det.reset();
    }
    let Some(cells) = motion::grid(w as usize, h as usize, nv12) else { return };
    let moving = d.det.feed(&cells, st.sensitivity);
    if moving {
        d.last_motion = Some(now);
        let ms = now.duration_since(*EPOCH.get_or_init(Instant::now)).as_millis() as u64;
        if st.alerts && d.gate.allow(ms) {
            super::stream::log(&format!("motion alert ({:.1} % of the picture changed)", d.det.last_share * 100.0));
            with_status(|s| s.last_alert = Some(now));
            #[cfg(windows)]
            super::alert::motion();
        }
        if st.motion_record { send(Msg::Motion); }
    }
    let recent = d.last_motion.map(|t| now.duration_since(t) < Duration::from_secs(2)).unwrap_or(false);
    drop(g);
    with_status(|s| s.motion_now = recent);
}

struct Writer {
    f: Fmp4<std::io::BufWriter<std::fs::File>>,
    name: String,
    started: Instant,
    sps: Vec<u8>,
    motion: bool,
}

struct Ring { frames: VecDeque<(mp4::Au, u64, Instant)>, bytes: usize }

impl Ring {
    fn push(&mut self, au: mp4::Au, pts: u64, now: Instant) {
        self.bytes += au.data.len();
        self.frames.push_back((au, pts, now));
        // Keep from the newest key frame that is at least PRE_ROLL old; drop everything before it.
        let cut = self.frames.iter().rposition(|(a, _, t)| a.key && now.duration_since(*t) >= PRE_ROLL);
        if let Some(i) = cut { for _ in 0..i { if let Some((a, _, _)) = self.frames.pop_front() { self.bytes -= a.data.len(); } } }
        while self.bytes > RING_MAX_BYTES {
            match self.frames.pop_front() { Some((a, _, _)) => self.bytes -= a.data.len(), None => break }
        }
        // Never start with anything but a key frame.
        while self.frames.front().map(|(a, _, _)| !a.key).unwrap_or(false) {
            if let Some((a, _, _)) = self.frames.pop_front() { self.bytes -= a.data.len(); }
        }
    }
    fn clear(&mut self) { self.frames.clear(); self.bytes = 0; }
}

fn run(rx: Receiver<Msg>) {
    let mut stream: Option<(u32, u32, u8)> = None;
    let mut writer: Option<Writer> = None;
    let mut ring = Ring { frames: VecDeque::new(), bytes: 0 };
    let mut params: (Option<Vec<u8>>, Option<Vec<u8>>) = (None, None);
    let mut last_motion: Option<Instant> = None;
    let mut cut_pending = false;
    // "Long ago", without going back before the clock's own start: that would end the program.
    let ago = |s: u64| Instant::now().checked_sub(Duration::from_secs(s)).unwrap_or_else(Instant::now);
    let mut last_key_ask = ago(5);
    let mut last_cleanup = ago(3600);
    let mut retry_after: Option<Instant> = None;
    let mut need_key = true;

    let ask_key = |last: &mut Instant| {
        if last.elapsed() >= Duration::from_secs(1) {
            super::remote::write_raw(&[super::proto::REQUEST_KEYFRAME]);
            *last = Instant::now();
        }
    };
    let close = |w: &mut Option<Writer>| {
        if let Some(wr) = w.take() {
            let secs = wr.started.elapsed().as_secs();
            match wr.f.finish() {
                Ok(_) => super::stream::log(&format!("recording saved: {} ({} min {} s)", wr.name, secs / 60, secs % 60)),
                Err(e) => super::stream::log(&format!("recording {} ended with an error: {e}", wr.name)),
            }
        }
        with_status(|s| { s.writing = false; s.since = None; s.file.clear(); s.motion_clip = false; });
    };

    while let Ok(msg) = rx.recv() {
        let now = Instant::now();
        let st = effective_settings();
        let manual = manual_now();
        let motion_on = st.motion_record && pro();
        match msg {
            Msg::Start { w, h, quarters } => {
                close(&mut writer);
                ring.clear();
                params = (None, None);
                stream = Some((w, h, quarters));
                need_key = true;
                continue;
            }
            Msg::End => {
                close(&mut writer);
                ring.clear();
                stream = None;
                continue;
            }
            Msg::Motion => { last_motion = Some(now); continue; }
            Msg::Settings => {
                if writer.is_some() && !manual && !(motion_on && motion_clip_running(last_motion, now)) { close(&mut writer); }
                if !motion_on { ring.clear(); }
                continue;
            }
            Msg::Frame { au, pts_us } => {
                let Some((w, h, quarters)) = stream else { continue };
                let a = mp4::split_au(&au);
                if a.sps.is_some() { params.0 = a.sps.clone(); }
                if a.pps.is_some() { params.1 = a.pps.clone(); }
                if DROPPED.swap(false, std::sync::atomic::Ordering::Relaxed) { need_key = true; ring.clear(); }
                if need_key {
                    if !a.key { ask_key(&mut last_key_ask); continue; }
                    need_key = false;
                    // A gap: the file goes on from this full picture (players show a short jump).
                }
                let clip = motion_on && motion_clip_running(last_motion, now);
                let want = manual || clip;
                if motion_on { ring.push(mp4::Au { sps: None, pps: None, data: a.data.clone(), key: a.key }, pts_us, now); }

                // The picture size or setup changed mid-file (it shouldn't without a reconnect): new file.
                if let (Some(wr), Some(sps)) = (&writer, &a.sps) { if &wr.sps != sps { close(&mut writer); } }
                if writer.is_some() && !want { close(&mut writer); }
                if let Some(wr) = &writer {
                    if wr.started.elapsed() >= SEGMENT { cut_pending = true; ask_key(&mut last_key_ask); }
                    if cut_pending && a.key { close(&mut writer); cut_pending = false; }
                }

                if writer.is_none() && want {
                    if retry_after.map(|t| now < t).unwrap_or(false) { continue; }
                    let (Some(sps), Some(pps)) = (params.0.clone(), params.1.clone()) else { ask_key(&mut last_key_ask); continue };
                    // A motion clip starts from the pre-roll; a manual recording from a full picture.
                    let backlog: Vec<(mp4::Au, u64)> = if !manual && clip && ring.frames.front().map(|f| f.0.key).unwrap_or(false) {
                        ring.frames.iter().map(|(x, p, _)| (mp4::Au { sps: None, pps: None, data: x.data.clone(), key: x.key }, *p)).collect()
                    } else if a.key { Vec::new() } else { ask_key(&mut last_key_ask); continue };
                    let dir = st.dir();
                    if last_cleanup.elapsed() >= Duration::from_secs(600) { clean_up(&dir, &st, None); last_cleanup = now; }
                    match open(&dir, w, h, quarters, &sps, &pps, !manual) {
                        Ok(mut wr) => {
                            let mut ok = true;
                            let from_ring = !backlog.is_empty();
                            for (x, p) in backlog { if wr.f.push(x.data, p, x.key).is_err() { ok = false; break; } }
                            let file = wr.name.clone();
                            let is_motion = wr.motion;
                            writer = Some(wr);
                            with_status(|s| { s.writing = true; s.since = Some(now); s.file = file.clone(); s.motion_clip = is_motion; s.error.clear(); });
                            super::stream::log(&format!("recording to {}{}", dir.join(&file).display(), if from_ring { " (with the seconds before the motion)" } else { "" }));
                            clean_up(&dir, &st, Some(&file));
                            last_cleanup = now;
                            retry_after = None;
                            if from_ring { if !ok { close(&mut writer); } continue; } // this picture is already in the backlog
                        }
                        Err(e) => {
                            let msg = format!("Can't record to {}: {e}", dir.display());
                            super::stream::log(&msg);
                            with_status(|s| s.error = msg);
                            retry_after = Some(now + Duration::from_secs(10));
                            continue;
                        }
                    }
                }
                if let Some(wr) = writer.as_mut() {
                    if let Err(e) = wr.f.push(a.data, pts_us, a.key) {
                        let msg = format!("Recording stopped: {e} (is the disk full?)");
                        super::stream::log(&msg);
                        with_status(|s| s.error = msg);
                        close(&mut writer);
                        retry_after = Some(now + Duration::from_secs(10));
                    }
                }
            }
        }
    }
}

/// Free space on the drive that holds `dir` (None if Windows can't say).
#[cfg(windows)]
fn free_bytes(dir: &Path) -> Option<u64> {
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows::core::HSTRING;
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(dir.as_os_str()), Some(&mut free), None, None) }.ok()?;
    Some(free)
}
#[cfg(not(windows))]
fn free_bytes(_dir: &Path) -> Option<u64> { None }

fn open(dir: &Path, w: u32, h: u32, quarters: u8, sps: &[u8], pps: &[u8], motion: bool) -> std::io::Result<Writer> {
    std::fs::create_dir_all(dir)?;
    if let Some(free) = free_bytes(dir) {
        if free < MIN_FREE_BYTES {
            return Err(std::io::Error::other(format!("the disk is almost full ({:.1} GB free). Free some space or pick another folder; nothing was deleted", free as f64 / 1e9)));
        }
    }
    let t = local_time();
    let mut name = file_name(t, motion);
    let mut k = 2;
    while dir.join(&name).exists() {
        name = file_name(t, motion).replace(".mp4", &format!(" ({k}).mp4"));
        k += 1;
    }
    let f = std::fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name))?;
    let f = Fmp4::create(std::io::BufWriter::with_capacity(1 << 20, f), w, h, quarters, sps, pps)?;
    Ok(Writer { f, name, started: Instant::now(), sps: sps.to_vec(), motion })
}

#[cfg(windows)]
fn local_time() -> (u16, u16, u16, u16, u16, u16) {
    #[repr(C)]
    #[derive(Default)]
    struct St { y: u16, mo: u16, _dow: u16, d: u16, h: u16, mi: u16, s: u16, ms: u16 }
    #[link(name = "kernel32")]
    unsafe extern "system" { fn GetLocalTime(t: *mut St); }
    let mut t = St::default();
    unsafe { GetLocalTime(&mut t) };
    (t.y, t.mo, t.d, t.h, t.mi, t.s)
}

#[cfg(not(windows))]
fn local_time() -> (u16, u16, u16, u16, u16, u16) {
    let s = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    (1970, 1, 1 + (s / 86_400 % 28) as u16, (s / 3600 % 24) as u16, (s / 60 % 60) as u16, (s % 60) as u16)
}

/// Opens the recordings folder in Explorer (creating it first).
pub fn open_folder() {
    let dir = settings().dir();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::process::Command::new("explorer").arg(&dir).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_sort_by_time_and_are_recognised() {
        let a = file_name((2026, 12, 1, 9, 5, 7), false);
        assert_eq!(a, "CamOS 2026-12-01 09-05-07.mp4");
        let b = file_name((2026, 12, 1, 20, 15, 0), true);
        assert_eq!(b, "CamOS motion 2026-12-01 20-15-00.mp4");
        assert!(is_ours(&a) && is_ours(&b));
        assert!(is_ours("CamOS 2026-12-01 09-05-07 (2).mp4"));
        for other in ["holiday.mp4", "CamOS notes.txt", "CamOS 2026-12-01.mp4", "CamOS 2026-12-01 09-05-07.mkv", "camos 2026-12-01 09-05-07.mp4", "CamOS motion birthday.mp4"] {
            assert!(!is_ours(other), "{other} must never be deleted");
        }
        assert!(file_name((2026, 1, 2, 3, 4, 5), false) < file_name((2026, 1, 2, 3, 4, 6), false));
    }

    fn f(name: &str, gb: u64, days: u64) -> OnDisk { OnDisk { name: name.into(), bytes: gb * 1_000_000_000, age_secs: days * 86_400 + 60 } }

    #[test]
    fn nothing_is_deleted_by_default() {
        let files = [f("CamOS 2025-01-01 10-00-00.mp4", 900, 700), f("CamOS motion 2026-11-01 10-00-00.mp4", 50, 30)];
        assert!(to_delete(&files, DEFAULT_KEEP_DAYS, DEFAULT_MAX_GB as u64 * 1_000_000_000, None).is_empty());
        // Only a size limit chosen: age doesn't matter.
        assert_eq!(to_delete(&files, 0, 100_000_000_000, None), vec!["CamOS 2025-01-01 10-00-00.mp4"]);
    }

    #[test]
    fn clean_up_by_age() {
        let files = [f("CamOS 2026-11-01 10-00-00.mp4", 1, 30), f("CamOS 2026-11-28 10-00-00.mp4", 1, 3), f("my video.mp4", 5, 400)];
        assert_eq!(to_delete(&files, 7, 100_000_000_000, None), vec!["CamOS 2026-11-01 10-00-00.mp4"]);
    }

    #[test]
    fn clean_up_by_size_oldest_first_never_the_current_file() {
        let files = [
            f("CamOS 2026-11-29 10-00-00.mp4", 4, 2),
            f("CamOS motion 2026-11-30 10-00-00.mp4", 4, 1),
            f("CamOS 2026-12-01 10-00-00.mp4", 4, 0),
            f("family.mp4", 50, 0),
        ];
        // 12 GB of ours, limit 7 GB: the two oldest go (other people's 50 GB file doesn't count and stays).
        assert_eq!(to_delete(&files, 30, 7_000_000_000, None), vec!["CamOS 2026-11-29 10-00-00.mp4", "CamOS motion 2026-11-30 10-00-00.mp4"]);
        // The file being written is never deleted, even when it alone is over the limit.
        assert_eq!(to_delete(&files[2..3], 30, 1_000_000_000, Some("CamOS 2026-12-01 10-00-00.mp4")), Vec::<String>::new());
        assert!(to_delete(&files, 30, 100_000_000_000, None).is_empty());
    }

    #[test]
    fn settings_have_safe_defaults_and_limits() {
        let s = Settings::from_json(&json!({ "keepDays": 0, "maxGb": 999_999, "sensitivity": "high", "alerts": true }));
        assert_eq!((s.keep_days, s.max_gb, s.sensitivity, s.alerts, s.motion_record), (0, 10_000, Sensitivity::High, true, false));
        assert_eq!((Settings::default().keep_days, Settings::default().max_gb), (0, 0), "kept forever by default");
        let d = Settings::from_json(&json!("nonsense"));
        assert_eq!(d, Settings::default());
        assert_eq!(Settings::from_json(&d.to_json()), d);
        assert!(d.dir().ends_with("CamOS"));
    }

    #[test]
    fn motion_clips_end_after_the_post_roll() {
        let t = Instant::now();
        assert!(!motion_clip_running(None, t));
        assert!(motion_clip_running(Some(t), t + Duration::from_secs(14)));
        assert!(!motion_clip_running(Some(t), t + Duration::from_secs(15)));
    }

    #[test]
    fn pre_roll_starts_at_a_key_frame_and_is_bounded() {
        let t0 = Instant::now();
        let mut r = Ring { frames: VecDeque::new(), bytes: 0 };
        let au = |key| mp4::Au { sps: None, pps: None, data: vec![0; 1000], key };
        // 12 s at 10 fps, a key frame every 2 s.
        for k in 0..120u64 { r.push(au(k % 20 == 0), k * 100_000, t0 + Duration::from_millis(k * 100)); }
        let (first, _, at) = r.frames.front().unwrap();
        assert!(first.key, "a clip must start with a full picture");
        let span = t0 + Duration::from_millis(119 * 100) - *at;
        assert!(span >= PRE_ROLL && span < PRE_ROLL + Duration::from_secs(2), "about 5-7 s kept, not everything ({span:?})");
        assert_eq!(r.bytes, r.frames.len() * 1000);
    }
}
