//! Connection recorder (added 2026-12-13, for the "controller stalls in F1 25 over Wi-Fi" investigation).
//!
//! A light, always-safe observer of the input stream. It never changes what reaches the game: it only reads
//! numbers the receive loop already has and writes ONE short line when something looks wrong, plus one summary
//! line a minute, to `connection-record.log` in `crate::test_log_dir` (kept under 2 MB, previous file as
//! `connection-record.old.log`).
//!
//! TEST builds only (`crate::TEST_BUILD`): a player release writes no log and sends no router pings.
//!
//! ## What it tells apart
//!
//! Every input frame carries the phone's own clock (`ts`, nanoseconds). Comparing it with when the frame arrived
//! gives three separate numbers per second:
//!
//!   * **arrival gap** — the longest silence between two frames arriving here.
//!   * **phone gap** — the longest silence between two frames *as the phone stamped them*. If the phone itself
//!     stopped sending (busy or throttled phone, app paused), this is big too.
//!   * **delay above normal** — how much longer than its usual trip a frame took (arrival time minus the
//!     phone's stamp, against the lowest value seen in the last minute; the two clocks differ by a constant,
//!     which cancels). Big with a small phone gap = the packets were *held in the network or by the PC's Wi-Fi
//!     card* and then delivered in a pile — the "slow, then smooth" pattern.
//!
//! The reading of each stall is written next to the numbers, with the Wi-Fi signal and link speed of the PC's
//! card (sampled by a background thread every 5 s — never on the receive thread).
//!
//! Since 2.4.3 also one **PLAY** line every 5 s while a phone is being used (about 60 KB for half an hour), so a long play
//! can be read afterwards without anyone watching: tools/phone-tests/play-report.py puts the phone's side next to it.
//!
//! Cost on the receive thread: a handful of integer operations per frame; one short line only on a stall (at most
//! one per second) and once a minute. The file is written by a thread of its own.

use std::io::Write;
use std::time::{Duration, Instant};

/// A second counts as a stall when its worst arrival gap, phone gap or delay-above-normal reaches this.
const STALL_MS: u64 = 60;
/// Log files above this size are rolled over.
const MAX_FILE: u64 = 2_000_000;
/// The "normal" trip time is the lowest seen in the last `WINDOWS * WINDOW` (a minute).
const WINDOW: Duration = Duration::from_secs(10);
const WINDOWS: usize = 6;
/// One PLAY line covers this long, and is written only when at least this many frames a second came (30 = nobody touches it).
const PLAY: Duration = Duration::from_secs(5);
const PLAY_MIN_PER_S: u64 = 45;

/// What one stalled second looks like, worked out from the three numbers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    /// The phone itself sent nothing for that long (its gap matches the arrival gap).
    PhoneStopped,
    /// The phone kept sending but frames were held on the way and arrived late or together.
    HeldOnTheWay,
    /// Only a small excess; worth knowing, not alarming.
    Mild,
}

pub fn judge(arrival_gap: u64, phone_gap: u64, delay_above: u64) -> Verdict {
    let worst = arrival_gap.max(delay_above);
    if worst < STALL_MS {
        // Only the phone's own gap is large: it paused, and nothing was lost on the way.
        return if phone_gap >= STALL_MS { Verdict::PhoneStopped } else { Verdict::Mild };
    }
    if phone_gap * 2 >= arrival_gap && phone_gap >= STALL_MS {
        Verdict::PhoneStopped
    } else if delay_above >= STALL_MS || arrival_gap >= STALL_MS {
        Verdict::HeldOnTheWay
    } else {
        Verdict::Mild
    }
}

fn verdict_text(v: Verdict) -> &'static str {
    match v {
        Verdict::PhoneStopped => "PHONE stopped sending",
        Verdict::HeldOnTheWay => "frames HELD on the way (network / PC Wi-Fi card)",
        Verdict::Mild => "mild",
    }
}

/// The PC card's Wi-Fi link, as last sampled.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Link {
    pub signal_pct: u32,
    pub rx_mbps: u32,
    pub tx_mbps: u32,
    /// First four bytes of the access point's address — only to notice a roam.
    pub bssid: u32,
}

fn link_slot() -> &'static std::sync::Mutex<Option<Link>> {
    static SLOT: std::sync::OnceLock<std::sync::Mutex<Option<Link>>> = std::sync::OnceLock::new();
    SLOT.get_or_init(|| std::sync::Mutex::new(None))
}

/// The PC's Wi-Fi link as last sampled (None: no Wi-Fi, or the recorder is off). Used by the link test.
pub fn current_link() -> Option<Link> {
    link_slot().try_lock().ok().and_then(|g| *g)
}

/// Router-ping totals since start (probes, lost, slow >= 100 ms) and the slowest since `take_ping_max` was last
/// called. Kept for the link test (linktest.rs), which subtracts two readings.
static PING_N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static PING_LOST: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static PING_SLOW: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static PING_MAX: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

pub fn ping_totals() -> (u64, u64, u64) {
    use std::sync::atomic::Ordering::Relaxed;
    (PING_N.load(Relaxed), PING_LOST.load(Relaxed), PING_SLOW.load(Relaxed))
}

pub fn take_ping_max() -> u32 {
    PING_MAX.swap(0, std::sync::atomic::Ordering::Relaxed)
}

#[cfg_attr(not(windows), allow(dead_code))]
fn count_ping(rtt_ms: u32, ok: bool) {
    use std::sync::atomic::Ordering::Relaxed;
    PING_N.fetch_add(1, Relaxed);
    if !ok {
        PING_LOST.fetch_add(1, Relaxed);
    }
    if rtt_ms >= 100 {
        PING_SLOW.fetch_add(1, Relaxed);
    }
    PING_MAX.fetch_max(rtt_ms, Relaxed);
}

fn link_text() -> String {
    match link_slot().try_lock().ok().and_then(|g| *g) {
        Some(l) => format!("Wi-Fi {}% rx {} tx {} Mbps", l.signal_pct, l.rx_mbps, l.tx_mbps),
        None => "Wi-Fi n/a".to_string(),
    }
}

/// Note one line (with the local time) for the record file. Never waits for the disk: a thread of its own writes it.
pub fn write_line(line: &str) {
    if !crate::TEST_BUILD {
        return;
    }
    static OUT: std::sync::OnceLock<std::sync::mpsc::Sender<String>> = std::sync::OnceLock::new();
    let out = OUT.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel::<String>();
        let _ = std::thread::Builder::new().name("conn-rec-file".into()).spawn(move || {
            for line in rx {
                append(&line);
            }
        });
        tx
    });
    // now_text is "YYYY-MM-DD HH:MM:SS.mmm"; the date only matters at the top of a session. Taken here, not when the
    // disk gets to it.
    let t = crate::camera::stream::now_text();
    let _ = out.send(format!("{}  {line}", t.get(11..).unwrap_or(&t)));
}

/// Append one finished line to the record file. Never panics; a failure just loses the line.
fn append(line: &str) {
    let Some(dir) = crate::test_log_dir() else { return };
    let path = dir.join("connection-record.log");
    if std::fs::metadata(&path).map(|m| m.len() > MAX_FILE).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("connection-record.old.log"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "{line}");
    }
}

/// Samples the PC's Wi-Fi link every 5 s on its own thread and says so when the access point changes.
fn start_link_sampler() {
    let _ = std::thread::Builder::new().name("conn-rec-link".into()).spawn(|| {
        let mut last_bssid = None;
        loop {
            let snap = crate::wlan::link_snapshot();
            if let Ok(mut g) = link_slot().lock() {
                *g = snap;
            }
            if let Some(l) = snap {
                if let Some(prev) = last_bssid {
                    if prev != l.bssid {
                        write_line(&format!("ROAM    the PC's Wi-Fi card moved to another access point ({}% signal)", l.signal_pct));
                    }
                }
                last_bssid = Some(l.bssid);
            }
            std::thread::sleep(Duration::from_secs(5));
        }
    });
}

/// The PC's own Wi-Fi card against the router, 10 times a second (added 2026-12-13 after the first 4-hour F1 recording
/// showed ~0.5 s freezes where a whole pile of frames arrived together). If the router's replies freeze at the same
/// moment, the hold is the PC's Wi-Fi card (or the router); if the router answers normally while the phone's frames
/// are held, the hold is on the phone's side of the link. One tiny packet each way per probe; own thread.
#[cfg(windows)]
mod probe {
    use super::write_line;
    use std::time::{Duration, Instant};

    #[link(name = "iphlpapi")]
    unsafe extern "system" {
        fn IcmpCreateFile() -> isize;
        fn IcmpCloseHandle(h: isize) -> i32;
        fn IcmpSendEcho(h: isize, dest: u32, data: *const u8, size: u16, opts: *const u8, reply: *mut u8, reply_size: u32, timeout_ms: u32) -> u32;
        fn GetBestRoute(dest: u32, src: u32, row: *mut u8) -> u32;
    }

    /// The default gateway: the next hop Windows would use for an outside address (MIB_IPFORWARDROW.dwForwardNextHop).
    fn gateway() -> Option<u32> {
        let mut row = [0u8; 64];
        let rc = unsafe { GetBestRoute(u32::from_ne_bytes([8, 8, 8, 8]), 0, row.as_mut_ptr()) };
        if rc != 0 {
            return None;
        }
        let hop = u32::from_ne_bytes([row[12], row[13], row[14], row[15]]);
        (hop != 0).then_some(hop)
    }

    pub fn start() {
        let _ = std::thread::Builder::new().name("conn-rec-ping".into()).spawn(|| {
            let h = unsafe { IcmpCreateFile() };
            if h == -1 || h == 0 {
                return;
            }
            let mut gw = gateway();
            let mut gw_checked = Instant::now();
            let payload = [0u8; 16];
            let mut reply = [0u8; 256];
            let (mut sec_start, mut sec_max, mut sec_lost, mut sec_n) = (Instant::now(), 0u32, 0u32, 0u32);
            let (mut min_start, mut min_n, mut min_slow, mut min_lost, mut min_max) = (Instant::now(), 0u32, 0u32, 0u32, 0u32);
            loop {
                if gw_checked.elapsed() > Duration::from_secs(30) {
                    gw = gateway();
                    gw_checked = Instant::now();
                }
                let t = Instant::now();
                if let Some(g) = gw {
                    let n = unsafe { IcmpSendEcho(h, g, payload.as_ptr(), payload.len() as u16, std::ptr::null(), reply.as_mut_ptr(), reply.len() as u32, 1000) };
                    let ok = n > 0 && u32::from_ne_bytes([reply[4], reply[5], reply[6], reply[7]]) == 0;
                    // ICMP's own timer is in whole milliseconds and reads 0 for a sub-millisecond reply; use ours too.
                    let rtt = if ok {
                        (u32::from_ne_bytes([reply[8], reply[9], reply[10], reply[11]])).max(t.elapsed().as_millis() as u32)
                    } else {
                        1000
                    };
                    super::count_ping(rtt, ok);
                    sec_n += 1;
                    min_n += 1;
                    sec_max = sec_max.max(rtt);
                    min_max = min_max.max(rtt);
                    if !ok {
                        sec_lost += 1;
                        min_lost += 1;
                    }
                    if rtt >= 100 {
                        min_slow += 1;
                    }
                }
                if sec_start.elapsed() >= Duration::from_secs(1) {
                    if sec_max >= 100 || sec_lost > 0 {
                        write_line(&format!(
                            "PING    router replies: slowest {:>4} ms, {} of {} lost  (PC Wi-Fi card <-> router)",
                            sec_max, sec_lost, sec_n
                        ));
                    }
                    sec_start = Instant::now();
                    sec_max = 0;
                    sec_lost = 0;
                    sec_n = 0;
                }
                if min_start.elapsed() >= Duration::from_secs(60) {
                    write_line(&format!(
                        "pingmin {} probes | slow(>=100 ms) {} | lost {} | slowest {} ms",
                        min_n, min_slow, min_lost, min_max
                    ));
                    min_start = Instant::now();
                    min_n = 0;
                    min_slow = 0;
                    min_lost = 0;
                    min_max = 0;
                }
                let spent = t.elapsed();
                if spent < Duration::from_millis(100) {
                    std::thread::sleep(Duration::from_millis(100) - spent);
                }
            }
            #[allow(unreachable_code)]
            unsafe {
                IcmpCloseHandle(h);
            }
        });
    }
}

#[cfg(not(windows))]
mod probe {
    pub fn start() {}
}

/// One second's worth of numbers.
#[derive(Clone, Copy, Default)]
struct Bucket {
    frames: u64,
    arrival_gap_ms: u64,
    phone_gap_ms: u64,
    delay_above_ms: u64,
    biggest_pile: u64,
}

/// What one PLAY line is made of.
#[derive(Default)]
struct Play {
    frames: u64,
    piles: u64,
    biggest: u64,
    gap_ms: u64,
    pads: u64,
    /// How late each pile was, in 0.1 ms.
    late: Vec<u32>,
}

impl Play {
    fn line(&mut self, secs: f64, load: Option<u32>, link: &str) -> Option<String> {
        if self.piles == 0 || (self.frames as f64) < PLAY_MIN_PER_S as f64 * secs {
            return None;
        }
        self.late.sort_unstable();
        let n = self.late.len();
        let at = |q: f64| f64::from(self.late.get(((n as f64 * q) as usize).min(n.saturating_sub(1))).copied().unwrap_or(0)) / 10.0;
        let waiting = self.frames as f64 / self.piles as f64;
        Some(format!(
            "PLAY    {:>3.0} frames/s | waiting {:.2} max {} | late typical {:.1} p95 {:.1} ms | longest gap {} ms | pad {:.0}/s | PC busy {}% | {}{}",
            self.frames as f64 / secs, waiting, self.biggest, at(0.5), at(0.95), self.gap_ms, self.pads as f64 / secs,
            load.map_or("?".into(), |l| l.to_string()), link, if waiting >= 2.5 { " | SLOW" } else { "" }
        ))
    }
}

/// How busy the whole processor was since the last call, in percent.
#[cfg(windows)]
fn pc_busy(last: &mut (u64, u64)) -> Option<u32> {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemTimes(idle: *mut u64, kernel: *mut u64, user: *mut u64) -> i32;
    }
    let (mut idle, mut kernel, mut user) = (0u64, 0u64, 0u64);
    if unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) } == 0 {
        return None;
    }
    let all = kernel + user; // the kernel time includes the idle time
    let (d_idle, d_all) = (idle.saturating_sub(last.0), all.saturating_sub(last.1));
    *last = (idle, all);
    (d_all > 0).then(|| (100 - (d_idle * 100 / d_all).min(100)) as u32)
}
#[cfg(not(windows))]
fn pc_busy(_: &mut (u64, u64)) -> Option<u32> {
    None
}

pub struct Recorder {
    on: bool,
    play: Play,
    play_started: Instant,
    busy: (u64, u64),
    t0: Instant,
    /// The phone this is following (a second phone resets the baselines).
    ip: String,
    second: u64,
    cur: Bucket,
    // lowest (arrival − phone stamp) per 10 s window, in nanoseconds relative to t0
    mins: [i64; WINDOWS],
    win_idx: usize,
    win_started: Instant,
    // one-minute summary
    minute_started: Instant,
    min_frames: u64,
    min_worst_gap: u64,
    min_stalls: u64,
    min_worst_delay: u64,
}

impl Recorder {
    pub fn new() -> Self {
        let now = Instant::now();
        Recorder {
            on: false,
            play: Play::default(),
            play_started: now,
            busy: (0, 0),
            t0: now,
            ip: String::new(),
            second: 0,
            cur: Bucket::default(),
            mins: [i64::MAX; WINDOWS],
            win_idx: 0,
            win_started: now,
            minute_started: now,
            min_frames: 0,
            min_worst_gap: 0,
            min_stalls: 0,
            min_worst_delay: 0,
        }
    }

    /// Switch it on (the real server does; automated tests and dry-runs leave it off). Nothing in a player release.
    pub fn enable(&mut self) {
        if self.on || !crate::TEST_BUILD {
            return;
        }
        self.on = true;
        start_link_sampler();
        probe::start();
        write_line(&format!(
            "---- connection recorder started (OSapp Server {}) {} ---- a line is written for every second with a gap or delay of {STALL_MS} ms or more",
            env!("CARGO_PKG_VERSION"), crate::camera::stream::now_text()
        ));
    }

    fn reset_baseline(&mut self, now: Instant) {
        self.mins = [i64::MAX; WINDOWS];
        self.win_idx = 0;
        self.win_started = now;
        self.cur = Bucket::default();
    }

    /// One accepted input frame (or the newest of a pile).
    /// `arrival_gap_ms`: silence since the previous accepted frame; `phone_gap_ms`: the same on the phone's clock;
    /// `phone_ts_ns`: the phone's stamp; `pile`: how many frames arrived together.
    pub fn observe(&mut self, now: Instant, ip: &str, arrival_gap_ms: Option<u64>, phone_gap_ms: Option<u64>, phone_ts_ns: u64, pile: u64) {
        if !self.on {
            return;
        }
        if self.ip != ip {
            self.ip = ip.to_string();
            self.reset_baseline(now);
        }
        // Roll the minimum-trip-time windows.
        if now.duration_since(self.win_started) >= WINDOW {
            self.win_idx = (self.win_idx + 1) % WINDOWS;
            self.mins[self.win_idx] = i64::MAX;
            self.win_started = now;
        }
        let rel = now.duration_since(self.t0).as_nanos() as i64 - phone_ts_ns as i64;
        if rel < self.mins[self.win_idx] {
            self.mins[self.win_idx] = rel;
        }
        let normal = self.mins.iter().copied().min().unwrap_or(rel);
        // A clock jump (new stream) makes this huge; ignore anything past 10 s as "not a delay".
        let above_ns = rel - normal;
        let above_ms = if (0..10_000_000_000).contains(&above_ns) { (above_ns / 1_000_000) as u64 } else { 0 };

        self.roll_second(now);
        let b = &mut self.cur;
        b.frames += 1;
        b.arrival_gap_ms = b.arrival_gap_ms.max(arrival_gap_ms.unwrap_or(0));
        b.phone_gap_ms = b.phone_gap_ms.max(phone_gap_ms.unwrap_or(0));
        b.delay_above_ms = b.delay_above_ms.max(above_ms);
        b.biggest_pile = b.biggest_pile.max(pile);

        let p = &mut self.play;
        p.frames += pile;
        p.piles += 1;
        p.biggest = p.biggest.max(pile);
        p.gap_ms = p.gap_ms.max(arrival_gap_ms.unwrap_or(0));
        if p.late.len() < 4096 && (0..10_000_000_000).contains(&above_ns) {
            p.late.push((above_ns / 100_000) as u32);
        }
    }

    /// The game's gamepad changed.
    pub fn pad_written(&mut self) {
        self.play.pads += 1;
    }

    /// Close the current second if it has ended, writing a line when it was a stall.
    fn roll_second(&mut self, now: Instant) {
        let sec = now.duration_since(self.t0).as_secs();
        if sec == self.second {
            return;
        }
        let b = self.cur;
        self.cur = Bucket::default();
        self.second = sec;
        if b.frames == 0 {
            return;
        }
        self.min_frames += b.frames;
        self.min_worst_gap = self.min_worst_gap.max(b.arrival_gap_ms);
        self.min_worst_delay = self.min_worst_delay.max(b.delay_above_ms);
        let worst = b.arrival_gap_ms.max(b.phone_gap_ms).max(b.delay_above_ms);
        if worst >= STALL_MS {
            self.min_stalls += 1;
            let v = judge(b.arrival_gap_ms, b.phone_gap_ms, b.delay_above_ms);
            write_line(&format!(
                "STALL   arrival gap {:>4} ms | phone gap {:>4} ms | delay above normal {:>4} ms | pile {} | {} frames/s | {} | {}",
                b.arrival_gap_ms, b.phone_gap_ms, b.delay_above_ms, b.biggest_pile, b.frames, link_text(), verdict_text(v)
            ));
        }
    }

    /// Call about once a second (the server's idle tick): closes a quiet second and writes the minute summary.
    pub fn tick(&mut self, now: Instant) {
        if !self.on {
            return;
        }
        self.roll_second(now);
        let span = now.duration_since(self.play_started);
        if span >= PLAY {
            self.play_started = now;
            let load = pc_busy(&mut self.busy);
            if let Some(line) = self.play.line(span.as_secs_f64(), load, &format!("{} AP {:08x}", link_text(), current_link().map_or(0, |l| l.bssid))) {
                write_line(&line);
            }
            self.play = Play::default();
        }
        if now.duration_since(self.minute_started) >= Duration::from_secs(60) {
            self.minute_started = now;
            if self.min_frames > 0 {
                write_line(&format!(
                    "minute  {} frames ({}/s) | stall seconds {} | worst arrival gap {} ms | worst delay above normal {} ms | {}",
                    self.min_frames, self.min_frames / 60, self.min_stalls, self.min_worst_gap, self.min_worst_delay, link_text()
                ));
            }
            self.min_frames = 0;
            self.min_stalls = 0;
            self.min_worst_gap = 0;
            self.min_worst_delay = 0;
        }
    }
}

impl Default for Recorder {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_play_line_says_slow_only_when_frames_wait() {
        let mut p = Play { frames: 1000, piles: 950, biggest: 3, gap_ms: 19, pads: 900, late: (0..900).map(|i| i % 100).collect() };
        let l = p.line(5.0, Some(97), "Wi-Fi 87%").unwrap();
        assert!(l.starts_with("PLAY    200 frames/s | waiting 1.05 max 3 | late typical 5.0 p95 9.5 ms | longest gap 19 ms | pad 180/s | PC busy 97% | Wi-Fi 87%"), "{l}");
        assert!(!l.contains("SLOW"));
        let mut p = Play { frames: 1000, piles: 220, ..Default::default() };
        assert!(p.line(5.0, None, "").unwrap().ends_with("SLOW"));
        let mut p = Play { frames: 150, piles: 150, ..Default::default() };
        assert!(p.line(5.0, None, "").is_none(), "nobody touches the phone: no line");
    }

    #[test]
    fn a_silent_phone_is_the_phones_fault() {
        assert_eq!(judge(300, 290, 0), Verdict::PhoneStopped);
    }

    #[test]
    fn frames_held_in_transit_are_the_networks() {
        // The phone kept sending (small phone gap) but the frames arrived 250 ms late and together.
        assert_eq!(judge(260, 12, 250), Verdict::HeldOnTheWay);
        assert_eq!(judge(10, 10, 120), Verdict::HeldOnTheWay);
    }

    #[test]
    fn small_numbers_are_mild() {
        assert_eq!(judge(30, 20, 15), Verdict::Mild);
    }

    #[test]
    fn it_does_nothing_until_enabled() {
        let mut r = Recorder::new();
        let now = Instant::now();
        r.observe(now, "192.168.1.9", Some(500), Some(10), 1, 1);
        r.tick(now + Duration::from_secs(61));
        assert_eq!(r.min_frames, 0);
    }

    #[test]
    fn delay_above_normal_is_measured_against_the_lowest_trip() {
        let mut r = Recorder::new();
        r.on = true; // no thread, no file: unit test of the numbers only
        let t0 = r.t0;
        // Frames stamped by the phone every 8 ms, arriving with a steady 5 ms trip...
        for i in 0..100u64 {
            let ts = i * 8_000_000;
            r.observe(t0 + Duration::from_nanos(ts + 5_000_000), "p", Some(8), Some(8), ts, 1);
        }
        assert!(r.cur.delay_above_ms <= 1, "steady trips are normal: {}", r.cur.delay_above_ms);
        // ...then one frame held for 200 ms.
        let ts = 100 * 8_000_000;
        r.observe(t0 + Duration::from_nanos(ts + 205_000_000), "p", Some(213), Some(8), ts, 1);
        assert!(r.cur.delay_above_ms >= 199 && r.cur.delay_above_ms <= 201, "{}", r.cur.delay_above_ms);
    }
}
