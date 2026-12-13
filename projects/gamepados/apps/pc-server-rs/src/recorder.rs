//! Connection recorder (added 2026-12-13, for the "controller stalls in F1 25 over Wi-Fi" investigation).
//!
//! A light, always-safe observer of the input stream. It never changes what reaches the game: it only reads
//! numbers the receive loop already has and writes ONE short line when something looks wrong, plus one summary
//! line a minute, to `%LOCALAPPDATA%\GamepadServer\connection-record.log` (kept under 2 MB, previous file as
//! `connection-record.old.log`).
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
//! Cost on the receive thread: a handful of integer operations per frame; a file write only on a stall (at most
//! one per second) and once a minute.

use std::io::Write;
use std::time::{Duration, Instant};

/// A second counts as a stall when its worst arrival gap, phone gap or delay-above-normal reaches this.
const STALL_MS: u64 = 60;
/// Log files above this size are rolled over.
const MAX_FILE: u64 = 2_000_000;
/// The "normal" trip time is the lowest seen in the last `WINDOWS * WINDOW` (a minute).
const WINDOW: Duration = Duration::from_secs(10);
const WINDOWS: usize = 6;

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

fn link_text() -> String {
    match link_slot().try_lock().ok().and_then(|g| *g) {
        Some(l) => format!("Wi-Fi {}% rx {} tx {} Mbps", l.signal_pct, l.rx_mbps, l.tx_mbps),
        None => "Wi-Fi n/a".to_string(),
    }
}

fn dir() -> Option<std::path::PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|d| std::path::PathBuf::from(d).join("GamepadServer"))
}

/// Append one line (with the local time) to the record file. Never panics; a failure just loses the line.
pub fn write_line(line: &str) {
    let Some(dir) = dir() else { return };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("connection-record.log");
    if std::fs::metadata(&path).map(|m| m.len() > MAX_FILE).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("connection-record.old.log"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let t = crate::camera::stream::now_text();
        // now_text is "YYYY-MM-DD HH:MM:SS.mmm"; the date only matters at the top of a session.
        let short = t.get(11..).unwrap_or(&t);
        let _ = writeln!(f, "{short}  {line}");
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

/// One second's worth of numbers.
#[derive(Clone, Copy, Default)]
struct Bucket {
    frames: u64,
    arrival_gap_ms: u64,
    phone_gap_ms: u64,
    delay_above_ms: u64,
    biggest_pile: u64,
}

pub struct Recorder {
    on: bool,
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

    /// Switch it on (the real server does; automated tests and dry-runs leave it off).
    pub fn enable(&mut self) {
        if self.on {
            return;
        }
        self.on = true;
        start_link_sampler();
        write_line(&format!(
            "---- connection recorder started (OSapp Server {}) ---- a line is written for every second with a gap or delay of {STALL_MS} ms or more",
            env!("CARGO_PKG_VERSION")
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
