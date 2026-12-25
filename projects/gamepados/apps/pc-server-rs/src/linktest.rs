//! Automatic link test (added 2026-12-21): measure the phone -> PC link without anyone playing a game.
//!
//! ## Why
//!
//! Every network change used to be judged by the owner playing F1 for half an hour. Now the phone app runs a
//! scripted "F1-like" input pattern through the REAL engine path (real 20-byte frames, sealed or cleartext, real
//! ACKs), and this module counts what arrives and writes a report per VARIANT (the phone setting under test) and per
//! NETWORK (which access point / phone address the frames came over).
//!
//! ## Wire contract (agreed with the GamepadOS app session, 2026-12-21)
//!
//! Input frames are unchanged. Bookkeeping travels in a small separate CONTROL message, all integers little-endian:
//!
//! ```text
//! TEST  = 0xE8 | ver=1 | cmd u8 | auth_token u32 | test_id u32 | variant u8 | sent_frames u32 | taps_sent u32
//!         | label_len u8 | label UTF-8 (<= 32 bytes)
//!         cmd: 1 BEGIN, 2 VARIANT (switch; label = variant name), 3 STATS (~1/s), 4 END
//!         sent_frames / taps_sent: cumulative since BEGIN, all variants together
//! REPLY = 0xE9 | cmd u8 | test_id u32 | rx_frames u32   (frames the PC has received in this test)
//! ```
//!
//! The scripted tap is one dedicated button bit (`TAP_BIT`); a tap is identified by the timestamp of its press frame.
//! Round-trip time needs nothing new: every batch is already ACKed at once with the newest frame's timestamp.
//!
//! ## Safety
//!
//! * Only active when `%LOCALAPPDATA%\GamepadServer\link_test.on` exists at start-up. Without it every 0xE8
//!   message is ignored, so a shipped server is unaffected.
//! * While a test runs, frames are counted and ACKed but NEVER written to the virtual pad: nothing is pressed in
//!   Windows. A test ends on END or after `SILENCE_END` with no frames and no control messages.
//! * The control message carries the same pairing hash as a cleartext frame and is checked the same way.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::time::{Duration, Instant};

pub const T_TEST: u8 = 0xE8;
pub const T_TEST_REPLY: u8 = 0xE9;
pub const VER: u8 = 1;
/// Fixed part of a TEST message, before the label.
pub const FIXED_LEN: usize = 1 + 1 + 1 + 4 + 4 + 1 + 4 + 4 + 1;
pub const MAX_LABEL: usize = 32;
pub const CMD_BEGIN: u8 = 1;
pub const CMD_VARIANT: u8 = 2;
pub const CMD_STATS: u8 = 3;
pub const CMD_END: u8 = 4;
/// The scripted tap's button bit: Y = bit 3 (wire::BUTTON_MAP). Agreed with the app session 2026-12-21.
/// NOT bit 15: that is the phone's FINE_FLAG (fine-stick bits ride in the timestamp's low 16 bits).
pub const TAP_BIT: u16 = 0x0008;
/// A test with no frames and no control messages for this long is over (phone gone, app closed).
pub const SILENCE_END: Duration = Duration::from_secs(10);
/// Variants that make the PC answer less often, to measure whether ACKs cost Wi-Fi airtime (asked for by the app
/// session, 2026-12-22). Every other label ACKs each pile as always. The phone's encrypted-session watchdog needs an
/// ACK inside 1.5 s, so 100 ms is safe.
fn ack_every(variant: &str) -> Option<Duration> {
    match variant {
        "adaptive-ack30" => Some(Duration::from_millis(33)),
        "adaptive-ack10" => Some(Duration::from_millis(100)),
        _ => None,
    }
}
/// Gap buckets for the histogram, in ms.
const BUCKETS: [u64; 5] = [30, 60, 100, 250, 500];

/// Is the link test switched on? Checked once at start-up.
pub fn flag_present() -> bool {
    switched_on("link_test.on")
}

/// Switches for TEST builds: the empty file `name` next to the server's .exe (a test build in its own folder) or in
/// `%LOCALAPPDATA%\GamepadServer`. Always off in a player release.
pub fn switched_on(name: &str) -> bool {
    if !crate::TEST_BUILD {
        return false;
    }
    let beside_exe = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join(name)));
    let in_appdata = std::env::var_os("LOCALAPPDATA").map(|d| std::path::PathBuf::from(d).join("GamepadServer").join(name));
    [beside_exe, in_appdata].into_iter().flatten().any(|p| p.exists())
}

/// Cheap check for the receive loop's sorter. Length 21..=53 and a 0xE8 first byte: never a 20-byte input frame,
/// and a GRX data frame (41 bytes) starts with its version byte (1), not 0xE8.
pub fn looks_like_test(d: &[u8]) -> bool {
    d.len() >= FIXED_LEN && d.len() <= FIXED_LEN + MAX_LABEL && d[0] == T_TEST && d[1] == VER
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TestMsg {
    pub cmd: u8,
    pub auth: u32,
    pub test_id: u32,
    pub variant: u8,
    pub sent: u32,
    pub taps: u32,
    pub label: String,
}

fn u32le(b: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]])
}

pub fn parse(d: &[u8]) -> Option<TestMsg> {
    if !looks_like_test(d) {
        return None;
    }
    let cmd = d[2];
    if !(CMD_BEGIN..=CMD_END).contains(&cmd) {
        return None;
    }
    let n = d[FIXED_LEN - 1] as usize;
    if n > MAX_LABEL || d.len() != FIXED_LEN + n {
        return None;
    }
    let label = String::from_utf8_lossy(&d[FIXED_LEN..]).chars().filter(|c| !c.is_control()).collect();
    Some(TestMsg { cmd, auth: u32le(d, 3), test_id: u32le(d, 7), variant: d[11], sent: u32le(d, 12), taps: u32le(d, 16), label })
}

/// Build a TEST message (the phone's side; used by tests and by the local self-check).
pub fn encode(m: &TestMsg) -> Vec<u8> {
    let label = m.label.as_bytes();
    let label = &label[..label.len().min(MAX_LABEL)];
    let mut v = vec![T_TEST, VER, m.cmd];
    v.extend_from_slice(&m.auth.to_le_bytes());
    v.extend_from_slice(&m.test_id.to_le_bytes());
    v.push(m.variant);
    v.extend_from_slice(&m.sent.to_le_bytes());
    v.extend_from_slice(&m.taps.to_le_bytes());
    v.push(label.len() as u8);
    v.extend_from_slice(label);
    v
}

pub fn reply(cmd: u8, test_id: u32, rx: u32) -> [u8; 10] {
    let mut r = [0u8; 10];
    r[0] = T_TEST_REPLY;
    r[1] = cmd;
    r[2..6].copy_from_slice(&test_id.to_le_bytes());
    r[6..10].copy_from_slice(&rx.to_le_bytes());
    r
}

/// A gap that sits on a Wi-Fi beacon step: within ±8 ms of n × 102.4 ms (n = 1..5).
pub fn is_beacon_step(gap_ms: u64) -> bool {
    (1..=5).any(|n| (gap_ms as f64 - 102.4 * n as f64).abs() <= 8.0)
}

/// Numbers for one (variant, network) pair, merged over every time that pair was active.
#[derive(Clone, Debug, Default)]
pub struct Block {
    pub active: Duration,
    pub sent: u64,
    pub taps_sent: u64,
    pub rx: u64,
    /// ACKs sent back (fewer than piles only in the `ack_every` variants).
    pub acks: u64,
    pub dups: u64,
    pub stale: u64,
    pub piles: u64,
    pub pile_max: u64,
    /// Piles of 1, 2-4, 5-15, 16+ frames.
    pub pile_hist: [u64; 4],
    /// Arrival gaps between piles above each of `BUCKETS`.
    pub gaps: [u64; 5],
    pub beacon_steps: u64,
    pub max_gap_ms: u64,
    /// (arrival − phone time) in µs for every new frame's minimum and each tap press; relative delay = x − min.
    pub min_diff_us: Option<i64>,
    pub tap_diffs_us: Vec<i64>,
    pub ping_n: u64,
    pub ping_lost: u64,
    pub ping_slow: u64,
    pub ping_max: u32,
}

/// The test in progress.
struct Run {
    test_id: u32,
    started: Instant,
    started_text: String,
    variant: String,
    network: String,
    /// When the current (variant, network) stretch began, and the counters at that moment.
    seg_start: Instant,
    seg_sent0: u32,
    seg_taps0: u32,
    seg_ping0: (u64, u64, u64),
    /// Slowest router ping seen in this stretch (the caller hands over "slowest since you last asked").
    seg_ping_max: u32,
    last_sent: u32,
    last_taps: u32,
    last_heard: Instant,
    last_pile: Option<Instant>,
    max_ts: u64,
    last_buttons: u16,
    rx_total: u32,
    blocks: BTreeMap<(String, String), Block>,
    order: Vec<(String, String)>,
}

/// The PC's Wi-Fi tuning as read just after BEGIN, on its own thread (wlan::tuning_text can take tens of ms).
static TUNING: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

pub fn set_tuning(text: String) {
    if let Ok(mut g) = TUNING.lock() {
        *g = text;
    }
}

fn tuning() -> String {
    TUNING.lock().map(|g| g.clone()).unwrap_or_default()
}

/// The link-test state that lives in the server.
#[derive(Default)]
pub struct LinkTest {
    enabled: bool,
    run: Option<Run>,
    /// When each phone was last ACKed during the test (only `ack_due` uses it).
    last_ack: BTreeMap<String, Instant>,
    /// Finished reports waiting to be written by the caller (file I/O stays off the hot path's lock where possible).
    pub finished: Vec<String>,
}

impl LinkTest {
    pub fn set_enabled(&mut self, on: bool) {
        self.enabled = on;
    }
    pub fn enabled(&self) -> bool {
        self.enabled
    }
    /// True while a test runs: frames must not reach the virtual pad.
    pub fn active(&self) -> bool {
        self.run.is_some()
    }

    /// May this pile be ACKed? Always yes outside a test and for ordinary variants.
    pub fn ack_due(&mut self, ip: &str, now: Instant) -> bool {
        let Some(r) = self.run.as_ref() else { return true };
        if let Some(every) = ack_every(&r.variant) {
            if self.last_ack.get(ip).is_some_and(|t| now.saturating_duration_since(*t) < every) {
                return false;
            }
        }
        self.last_ack.insert(ip.to_string(), now);
        if let Some(b) = self.block() {
            b.acks += 1;
        }
        true
    }

    fn block(&mut self) -> Option<&mut Block> {
        let r = self.run.as_mut()?;
        let key = (r.variant.clone(), r.network.clone());
        if !r.blocks.contains_key(&key) {
            r.order.push(key.clone());
        }
        Some(r.blocks.entry(key).or_default())
    }

    /// Close the current stretch: add its time, sent counts and pings to its block.
    fn close_segment(&mut self, now: Instant, ping: (u64, u64, u64), ping_max: u32) {
        let Some(r) = self.run.as_mut() else { return };
        let ping_max = r.seg_ping_max.max(ping_max);
        r.seg_ping_max = 0;
        let dur = now.saturating_duration_since(r.seg_start);
        let sent = r.last_sent.saturating_sub(r.seg_sent0) as u64;
        let taps = r.last_taps.saturating_sub(r.seg_taps0) as u64;
        let p0 = r.seg_ping0;
        r.seg_start = now;
        r.seg_sent0 = r.last_sent;
        r.seg_taps0 = r.last_taps;
        r.seg_ping0 = ping;
        if let Some(b) = self.block() {
            b.active += dur;
            b.sent += sent;
            b.taps_sent += taps;
            b.ping_n += ping.0.saturating_sub(p0.0);
            b.ping_lost += ping.1.saturating_sub(p0.1);
            b.ping_slow += ping.2.saturating_sub(p0.2);
            b.ping_max = b.ping_max.max(ping_max);
        }
    }

    /// A control message that already passed the pairing check. Returns the reply to send.
    pub fn control(&mut self, m: &TestMsg, network: String, now: Instant, ping: (u64, u64, u64), ping_max: u32, now_text: String) -> Option<[u8; 10]> {
        if !self.enabled {
            return None;
        }
        match m.cmd {
            CMD_BEGIN => {
                if self.run.as_ref().is_some_and(|r| r.test_id == m.test_id) {
                    // BEGIN is sent 3 times; only the first one starts the test.
                    self.run.as_mut().unwrap().last_heard = now;
                } else {
                    if self.run.is_some() {
                        self.finish(now, ping, ping_max, "a new test started");
                    }
                    self.run = Some(Run {
                        test_id: m.test_id,
                        started: now,
                        started_text: now_text,
                        variant: if m.label.is_empty() { format!("variant {}", m.variant) } else { m.label.clone() },
                        network,
                        seg_start: now,
                        seg_sent0: m.sent,
                        seg_taps0: m.taps,
                        seg_ping0: ping,
                        seg_ping_max: 0,
                        last_sent: m.sent,
                        last_taps: m.taps,
                        last_heard: now,
                        last_pile: None,
                        max_ts: 0,
                        last_buttons: 0,
                        rx_total: 0,
                        blocks: BTreeMap::new(),
                        order: Vec::new(),
                    });
                    set_tuning(String::new());
                    self.block();
                }
            }
            CMD_VARIANT | CMD_STATS => {
                let r = self.run.as_mut().filter(|r| r.test_id == m.test_id)?;
                r.last_heard = now;
                r.last_sent = r.last_sent.max(m.sent);
                r.last_taps = r.last_taps.max(m.taps);
                if m.cmd == CMD_VARIANT {
                    let label = if m.label.is_empty() { format!("variant {}", m.variant) } else { m.label.clone() };
                    if label != r.variant {
                        self.close_segment(now, ping, ping_max);
                        self.run.as_mut().unwrap().variant = label;
                        self.block();
                    }
                }
            }
            CMD_END => {
                let r = self.run.as_mut().filter(|r| r.test_id == m.test_id);
                match r {
                    Some(r) => {
                        r.last_sent = r.last_sent.max(m.sent);
                        r.last_taps = r.last_taps.max(m.taps);
                        let rx = r.rx_total;
                        self.finish(now, ping, ping_max, "the phone ended it");
                        return Some(reply(m.cmd, m.test_id, rx));
                    }
                    // A repeated END after the report was written: just confirm it.
                    None => return Some(reply(m.cmd, m.test_id, 0)),
                }
            }
            _ => return None,
        }
        let rx = self.run.as_ref().map_or(0, |r| r.rx_total);
        Some(reply(m.cmd, m.test_id, rx))
    }


    /// One received pile of input frames from `ip`, all decoded (in arrival order).
    pub fn observe(&mut self, now: Instant, pkts: &[crate::wire::Packet]) {
        let Some(r) = self.run.as_mut() else { return };
        r.last_heard = now;
        let gap = r.last_pile.map(|t| now.saturating_duration_since(t).as_millis() as u64);
        r.last_pile = Some(now);
        let since_start_us = now.saturating_duration_since(r.started).as_micros() as i64;
        // A FINE_FLAG frame carries fine-stick bits below bit 16 of its timestamp (<= 65 µs: harmless for order and
        // delay). The test (and the tap check) must not depend on that flag.
        let mut sorted: Vec<&crate::wire::Packet> = pkts.iter().collect();
        sorted.sort_by_key(|p| p.ts);
        let (mut new, mut dups, mut stale) = (0u64, 0u64, 0u64);
        let mut taps: Vec<i64> = Vec::new();
        let mut min_diff: Option<i64> = None;
        for p in sorted {
            if p.ts > r.max_ts {
                new += 1;
                r.max_ts = p.ts;
                // Phone clock in µs against ours: only differences of this number mean anything.
                let diff = since_start_us - (p.ts / 1_000) as i64;
                min_diff = Some(min_diff.map_or(diff, |m: i64| m.min(diff)));
                if p.buttons & TAP_BIT != 0 && r.last_buttons & TAP_BIT == 0 {
                    taps.push(diff);
                }
                r.last_buttons = p.buttons;
            } else if p.ts == r.max_ts {
                dups += 1;
            } else {
                stale += 1;
            }
        }
        r.rx_total = r.rx_total.saturating_add(new as u32);
        let pile = pkts.len() as u64;
        let Some(b) = self.block() else { return };
        b.rx += new;
        b.dups += dups;
        b.stale += stale;
        b.piles += 1;
        b.pile_max = b.pile_max.max(pile);
        b.pile_hist[match pile {
            0..=1 => 0,
            2..=4 => 1,
            5..=15 => 2,
            _ => 3,
        }] += 1;
        if let Some(g) = gap {
            for (i, lim) in BUCKETS.iter().enumerate() {
                if g > *lim {
                    b.gaps[i] += 1;
                }
            }
            if g > 60 && is_beacon_step(g) {
                b.beacon_steps += 1;
            }
            b.max_gap_ms = b.max_gap_ms.max(g);
        }
        if let Some(m) = min_diff {
            b.min_diff_us = Some(b.min_diff_us.map_or(m, |x| x.min(m)));
        }
        b.tap_diffs_us.extend(taps);
    }

    /// 1 Hz: notice a network change (new block) and a silent phone (end of test).
    pub fn tick(&mut self, now: Instant, network: String, ping: (u64, u64, u64), ping_max: u32) {
        let Some(r) = self.run.as_mut() else { return };
        r.seg_ping_max = r.seg_ping_max.max(ping_max);
        let ping_max = 0;
        if now.saturating_duration_since(r.last_heard) >= SILENCE_END {
            self.finish(now, ping, ping_max, "the phone went silent for 10 s");
            return;
        }
        if network != r.network {
            self.close_segment(now, ping, ping_max);
            if let Some(r) = self.run.as_mut() {
                r.network = network;
            }
            self.block();
        }
    }

    /// A new network seen on an input pile (the phone's address changed): same handling as `tick`.
    pub fn network_seen(&mut self, now: Instant, network: String, ping: (u64, u64, u64), ping_max: u32) {
        // The slowest ping was handed over (and reset) by the caller: keep it, or it is lost (report 2026-12-21
        // showed "slow 4 | slowest 3 ms").
        if let Some(r) = self.run.as_mut() {
            r.seg_ping_max = r.seg_ping_max.max(ping_max);
        }
        let ping_max = 0;
        if self.run.as_ref().is_some_and(|r| r.network != network) {
            self.close_segment(now, ping, ping_max);
            if let Some(r) = self.run.as_mut() {
                r.network = network;
            }
            self.block();
        }
    }

    fn finish(&mut self, now: Instant, ping: (u64, u64, u64), ping_max: u32, why: &str) {
        self.close_segment(now, ping, ping_max);
        self.last_ack.clear();
        if let Some(r) = self.run.take() {
            self.finished.push(render(&r, now, why));
        }
    }
}

fn pct(a: u64, b: u64) -> String {
    if b == 0 { "-".into() } else { format!("{:.1}%", a as f64 * 100.0 / b as f64) }
}

fn percentile(v: &mut [i64], p: f64) -> i64 {
    if v.is_empty() {
        return 0;
    }
    v.sort_unstable();
    let i = ((v.len() - 1) as f64 * p).round() as usize;
    v[i]
}

fn render(r: &Run, now: Instant, why: &str) -> String {
    let mut s = String::new();
    let total = now.saturating_duration_since(r.started).as_secs();
    let _ = writeln!(s, "OSapp Server link test {} (test id {})", r.started_text, r.test_id);
    let _ = writeln!(s, "Length {} min {} s; ended because {}.", total / 60, total % 60, why);
    let t = tuning();
    let _ = writeln!(s, "PC Wi-Fi tuning at the start: {}", if t.is_empty() { "not read" } else { &t });
    let _ = writeln!(s, "Gaps are between arrivals at the PC. 'Beacon steps' = gaps within 8 ms of 102.4/204.8/307.2… ms.");
    let _ = writeln!(s, "Tap delay = how much later than its best case a scripted tap arrived (no clock sync needed).\n");
    for key in &r.order {
        let Some(b) = r.blocks.get(key) else { continue };
        let secs = b.active.as_secs_f64().max(0.001);
        let mut taps: Vec<i64> = b.tap_diffs_us.iter().map(|d| d - b.min_diff_us.unwrap_or(*d)).collect();
        let (p50, p95, max) = (percentile(&mut taps, 0.5), percentile(&mut taps, 0.95), taps.iter().copied().max().unwrap_or(0));
        let lost = b.sent.saturating_sub(b.rx);
        let _ = writeln!(s, "=== {} | {} ===", key.0, key.1);
        let _ = writeln!(s, "  time            {:.0} s", secs);
        let _ = writeln!(s, "  frames          sent {} | received {} ({:.0}/s vs {:.0}/s) | lost {} ({}) | duplicates {} | stale {}",
            b.sent, b.rx, b.sent as f64 / secs, b.rx as f64 / secs, lost, pct(lost, b.sent), b.dups, b.stale);
        let _ = writeln!(s, "  answers (ACKs)  {} ({:.0}/s)", b.acks, b.acks as f64 / secs);
        let _ = writeln!(s, "  gaps            >30 {} | >60 {} | >100 {} | >250 {} | >500 {} | longest {} ms | beacon steps {}",
            b.gaps[0], b.gaps[1], b.gaps[2], b.gaps[3], b.gaps[4], b.max_gap_ms, b.beacon_steps);
        let _ = writeln!(s, "  piles           {} arrivals: 1 frame {} | 2-4 {} | 5-15 {} | 16+ {} | biggest {}",
            b.piles, b.pile_hist[0], b.pile_hist[1], b.pile_hist[2], b.pile_hist[3], b.pile_max);
        let _ = writeln!(s, "  taps            sent {} | seen {} ({}) | delay p50 {:.1} ms | p95 {:.1} ms | worst {:.1} ms",
            b.taps_sent, b.tap_diffs_us.len(), pct(b.tap_diffs_us.len() as u64, b.taps_sent),
            p50 as f64 / 1000.0, p95 as f64 / 1000.0, max as f64 / 1000.0);
        let _ = writeln!(s, "  PC -> router    {} pings | slow(>=100 ms) {} | lost {} | slowest {} ms\n",
            b.ping_n, b.ping_slow, b.ping_lost, b.ping_max);
    }
    s
}

/// Write a finished report next to the server log. Returns the file name.
pub fn write_report(text: &str, now_text: &str) -> Option<std::path::PathBuf> {
    let dir = crate::test_log_dir()?;
    // now_text = "YYYY-MM-DD HH:MM:SS.mmm" -> "YYYYMMDD-HHMMSS"
    let stamp: String = now_text.chars().take(19).filter(|c| c.is_ascii_digit() || *c == ' ').collect::<String>().replace(' ', "-");
    let path = dir.join(format!("link-test-{stamp}.txt"));
    std::fs::write(&path, text).ok()?;
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wire::Packet;

    fn msg(cmd: u8, sent: u32, taps: u32, label: &str) -> TestMsg {
        TestMsg { cmd, auth: 7, test_id: 42, variant: 1, sent, taps, label: label.into() }
    }
    fn pkt(ts_ms: u64, buttons: u16) -> Packet {
        Packet { ts: ts_ms * 1_000_000, buttons, lt: 0, rt: 0, ls_x: 128, ls_y: 128, rs_x: 128, rs_y: 128, auth_token: 7 }
    }
    const P: (u64, u64, u64) = (0, 0, 0);

    #[test]
    fn message_round_trips_and_never_matches_an_input_frame() {
        let m = msg(CMD_VARIANT, 1000, 20, "steady8");
        let b = encode(&m);
        assert_eq!(parse(&b), Some(m));
        assert!(!looks_like_test(&[T_TEST; 20]), "a 20-byte input frame is never a test message");
        let mut grx = [0u8; 41];
        grx[0] = 1;
        assert!(!looks_like_test(&grx));
        let mut bad = b.clone();
        bad.push(0);
        assert_eq!(parse(&bad), None, "label length must match");
    }

    #[test]
    fn beacon_steps_are_recognised() {
        assert!(is_beacon_step(102) && is_beacon_step(205) && is_beacon_step(300));
        assert!(!is_beacon_step(80) && !is_beacon_step(150));
    }

    #[test]
    fn only_the_ack_variants_answer_less_often() {
        let mut lt = LinkTest::default();
        lt.set_enabled(true);
        let t0 = Instant::now();
        // 1 s of piles every 5 ms from one phone; how many get an answer?
        let run = |lt: &mut LinkTest, start: u64| {
            (0..200).filter(|i| lt.ack_due("p", t0 + Duration::from_millis(start + i * 5))).count()
        };
        assert_eq!(run(&mut lt, 0), 200, "no test running: every pile");
        lt.control(&msg(CMD_BEGIN, 0, 0, "adaptive"), "n".into(), t0, P, 0, String::new());
        assert_eq!(run(&mut lt, 1000), 200);
        lt.control(&msg(CMD_VARIANT, 0, 0, "adaptive-ack30"), "n".into(), t0, P, 0, String::new());
        assert_eq!(run(&mut lt, 3000), 29, "every 35 ms: the first pile at or after 33 ms");
        assert!(lt.ack_due("other phone", t0 + Duration::from_millis(3996)), "each phone has its own clock");
        lt.control(&msg(CMD_VARIANT, 0, 0, "adaptive-ack10"), "n".into(), t0, P, 0, String::new());
        assert_eq!(run(&mut lt, 5000), 10);
        lt.control(&msg(CMD_VARIANT, 0, 0, "adaptive-red3"), "n".into(), t0, P, 0, String::new());
        assert_eq!(run(&mut lt, 7000), 200);
        lt.control(&msg(CMD_VARIANT, 0, 0, "adaptive-ack10"), "n".into(), t0, P, 0, String::new());
        lt.control(&msg(CMD_END, 0, 0, ""), "n".into(), t0, P, 0, String::new());
        assert_eq!(run(&mut lt, 9000), 200, "test over: every pile again");
        assert!(lt.finished.pop().unwrap().contains("answers (ACKs)  200"));
    }

    #[test]
    fn the_fine_flag_is_not_a_tap() {
        let mut lt = LinkTest::default();
        lt.set_enabled(true);
        let t0 = Instant::now();
        lt.control(&msg(CMD_BEGIN, 0, 0, "v"), "n".into(), t0, P, 0, String::new());
        lt.observe(t0 + Duration::from_millis(8), &[pkt(8, 0x8000)]);
        lt.observe(t0 + Duration::from_millis(16), &[pkt(16, 0x8000 | TAP_BIT)]);
        lt.control(&msg(CMD_END, 2, 1, ""), "n".into(), t0 + Duration::from_millis(20), P, 0, String::new());
        let rep = lt.finished.pop().unwrap();
        assert!(rep.contains("taps            sent 1 | seen 1"), "{rep}");
    }

    #[test]
    fn disabled_test_ignores_everything() {
        let mut lt = LinkTest::default();
        let t0 = Instant::now();
        assert_eq!(lt.control(&msg(CMD_BEGIN, 0, 0, "a"), "net".into(), t0, P, 0, "x".into()), None);
        assert!(!lt.active());
    }

    #[test]
    fn a_short_test_counts_frames_gaps_taps_and_variants() {
        let mut lt = LinkTest::default();
        lt.set_enabled(true);
        let t0 = Instant::now();
        let ms = |n: u64| t0 + Duration::from_millis(n);
        assert!(lt.control(&msg(CMD_BEGIN, 0, 0, "adaptive"), "net A".into(), t0, P, 0, "2026-12-21 16:00:00.000".into()).is_some());
        assert!(lt.active());
        // Repeated BEGIN does not restart.
        lt.control(&msg(CMD_BEGIN, 0, 0, "adaptive"), "net A".into(), t0, P, 0, String::new());
        lt.observe(ms(8), &[pkt(8, 0)]);
        lt.observe(ms(16), &[pkt(16, TAP_BIT)]); // tap, on time
        lt.observe(ms(120), &[pkt(24, 0), pkt(32, TAP_BIT), pkt(32, TAP_BIT)]); // 104 ms gap (beacon step), tap 88 ms late, a duplicate
        lt.observe(ms(128), &[pkt(20, 0)]); // stale
        lt.control(&msg(CMD_STATS, 5, 2, ""), "net A".into(), ms(130), P, 0, String::new());
        lt.control(&msg(CMD_VARIANT, 5, 2, "steady8"), "net A".into(), ms(200), P, 0, String::new());
        lt.observe(ms(208), &[pkt(208, 0)]);
        let r = lt.control(&msg(CMD_END, 7, 2, ""), "net A".into(), ms(300), P, 0, String::new()).unwrap();
        assert_eq!(r[0], T_TEST_REPLY);
        assert!(!lt.active());
        let rep = lt.finished.pop().unwrap();
        assert!(rep.contains("=== adaptive | net A ==="), "{rep}");
        assert!(rep.contains("=== steady8 | net A ==="), "{rep}");
        assert!(rep.contains("sent 5 | received 4"), "{rep}");
        assert!(rep.contains("duplicates 1 | stale 1"), "{rep}");
        assert!(rep.contains(">100 1"), "{rep}");
        assert!(rep.contains("beacon steps 1"), "{rep}");
        assert!(rep.contains("taps            sent 2 | seen 2"), "{rep}");
        assert!(rep.contains("worst 88.0 ms"), "{rep}");
    }

    #[test]
    fn silence_ends_the_test_and_a_network_change_starts_a_new_block() {
        let mut lt = LinkTest::default();
        lt.set_enabled(true);
        let t0 = Instant::now();
        lt.control(&msg(CMD_BEGIN, 0, 0, "v"), "net A".into(), t0, P, 0, String::new());
        lt.observe(t0 + Duration::from_millis(8), &[pkt(8, 0)]);
        lt.network_seen(t0 + Duration::from_secs(1), "net B".into(), P, 0);
        lt.observe(t0 + Duration::from_secs(1), &[pkt(1000, 0)]);
        lt.tick(t0 + Duration::from_secs(12), "net B".into(), P, 0);
        assert!(!lt.active());
        let rep = lt.finished.pop().unwrap();
        assert!(rep.contains("=== v | net A ===") && rep.contains("=== v | net B ==="), "{rep}");
        assert!(rep.contains("went silent"), "{rep}");
    }
}
