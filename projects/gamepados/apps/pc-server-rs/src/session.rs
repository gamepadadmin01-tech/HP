//! Session / virtual-pad lifecycle — one pad per source IP.
//!
//! Pure logic: no sockets, no ViGEm, no clock of its own (callers pass `now`),
//! so every rule below is unit-testable. Behaviour mirrors `server.py`'s
//! `PadManager` + `idle_tick` exactly; the numbers are not arbitrary:
//!
//!   * **> 0.5 s quiet** → reset that pad to neutral once (anti-stuck). Without
//!     this a dropped connection leaves the last input latched — e.g. a held
//!     throttle keeps the car accelerating forever.
//!   * **> 3.0 s quiet** → drop the session and free the pad, so the controller
//!     actually disappears from Windows on disconnect.
//!   * **MAX_PADS (4)** is an XInput hard limit. When full, `acquire` returns
//!     `None` and the caller must **not** ACK — a 5th device has to look
//!     unconnected rather than silently drive nothing.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::time::{Duration, Instant};

use crate::wire::{Packet, MAX_PADS};

/// Quiet for longer than this → reset the pad to neutral (once).
pub const NEUTRAL_AFTER: Duration = Duration::from_millis(500);
/// Quiet for longer than this → drop the session entirely.
pub const DROP_AFTER: Duration = Duration::from_secs(3);

/// Shortest time a button press stays visible on the pad (added 2026-10-05).
///
/// A game reads XInput once per frame (~16.7 ms at 60 fps). Over Wi-Fi a
/// press and its release can reach us together — the PC's Wi-Fi card holds
/// packets while it naps or scans and then hands them over in one pile — and a
/// release written a millisecond after its press is a press the game never
/// saw. 20 ms is longer than one 60 fps frame, so every press is read at least
/// once. Only BUTTONS are held: triggers and sticks are never delayed.
pub const MIN_PRESS: Duration = Duration::from_millis(20);

/// A known phone's new address takes over its pad once the old address has been quiet for this long. A connected
/// phone is heard from at least every 33 ms, so its last packets have arrived by then.
pub const MOVE_MIN_QUIET: Duration = Duration::from_millis(100);
/// How far a new address's clock may be off from a known phone's clock and still be that phone (nanoseconds).
const SAME_CLOCK_NS: u64 = 1_000_000_000;
/// A frame can be this old and still arrive: Wi-Fi that stalled hands its queue over later (nanoseconds).
const LATE_NS: u64 = 10_000_000_000;
/// After a phone's UDP engine stopped, its last frames are here within this time.
const LAST_FRAMES: Duration = Duration::from_millis(200);
/// Longest time a new address gets no answer while it is unclear whether it is a phone we know. Must stay under the
/// phone's own 1.5 s "no answers, stop encrypting" limit (gamepad-engine.cpp).
pub const WAIT_MAX: Duration = Duration::from_millis(600);
/// An unanswered address not heard for this long is forgotten.
const WAIT_FORGET: Duration = Duration::from_secs(1);
/// At most this many unanswered addresses are remembered (only 4 phones can play).
const MAX_WAITING: usize = 8;

/// The older rule for phones without a usable clock: a silence in this band means "it moved", not "it's mid-game".
pub const MIGRATE_MIN_QUIET: Duration = Duration::from_millis(500);
pub const MIGRATE_MAX_QUIET: Duration = Duration::from_millis(3500);
/// Over UDP a phone is answered at most this often (2.4.3). Measured 1 Jan 2027 on a laptop with a Realtek RTL8852BE, phone
/// sending ~170 frames a second: with an answer to EVERY frame the PC handed the frames over in bundles every ~23 ms, for
/// seconds to minutes; with one per 100 ms, or none, every ~9 ms (tools/phone-tests/who-holds-the-packets/reply-pace.py). Every 30 ms
/// still does it half the time. The phone needs one per 1.5 s (encryption watchdog) and per 2.5 s ("connected").
pub const ACK_EVERY: Duration = Duration::from_millis(100);
/// A hit this much stronger than the last one sent does not wait (the phone uses the same step).
const RUMBLE_STRONGER: u8 = 32;
/// Steady rumble is repeated just before the phone's pulse for it ends (20 to 100 ms, longer when stronger), at most every 45 ms.
fn rumble_repeat(strong: u8) -> Duration {
    Duration::from_millis((10 + u64::from(strong) * 80 / 255).max(45))
}

/// Every UDP frame carries the phone's own clock: nanoseconds since that phone started, the same clock on Wi-Fi and
/// on a cable. No two phones show the same value, so it tells whether a new address is a phone we know.
///
/// It says nothing below 10 s (test scripts count from 0), above 1e18 (a calendar clock in nanoseconds) and from
/// 1.6e12 to 2.0e12 (a calendar clock in milliseconds; for a real phone that is minute 27 to 33 after a restart).
fn usable_clock(ts: u64) -> bool {
    (10_000_000_000..1_000_000_000_000_000_000).contains(&ts) && !(1_600_000_000_000..2_000_000_000_000).contains(&ts)
}

/// UDP sessions are keyed by IP. WebSocket ("usb:N") and AOA sessions are not,
/// and must NEVER lose their pad to another address — a WS session sits
/// legitimately idle on the dashboard, so taking its pad would let two
/// transports drive one controller.
pub fn is_udp_key(k: &str) -> bool {
    !k.starts_with("usb:") && k != "aoa"
}

/// `/24` of an IP-style key.
fn key_subnet(k: &str) -> &str {
    k.rsplit_once('.').map(|(h, _)| h).unwrap_or(k)
}

/// The subset of a packet that actually reaches the driver. Used as the dedup
/// baseline: an identical report is skipped so we never issue a needless IOCTL.
/// Note it excludes `ts` and `auth_token` — those don't affect pad state.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Report {
    pub buttons: u16,
    pub lt: u8,
    pub rt: u8,
    pub ls_x: u8,
    pub ls_y: u8,
    pub rs_x: u8,
    pub rs_y: u8,
    /// Fine stick bits (app 2.2.0+, `wire::FINE_FLAG`); 0 for older phones.
    /// Without this a movement smaller than one byte step was never written.
    pub fine: u16,
}

impl Report {
    pub fn from_packet(p: &Packet) -> Report {
        Report {
            buttons: p.buttons,
            lt: p.lt,
            rt: p.rt,
            ls_x: p.ls_x,
            ls_y: p.ls_y,
            rs_x: p.rs_x,
            rs_y: p.rs_y,
            fine: p.fine_bits(),
        }
    }
}

#[derive(Debug)]
pub struct Session {
    /// Source IP string — the identity of one phone.
    pub key: String,
    /// XInput slot 0..MAX_PADS. Lowest free slot wins so player 1 stays player 1.
    pub slot: usize,
    /// Where to send ACK/RMB replies.
    pub addr: SocketAddr,
    pub last_ts: u64,
    pub last_seen: Instant,
    pub last_report: Option<Report>,
    pub last_rmb_sent: (u8, u8),
    /// When the last rumble frame and the last ACK went out over UDP (see `ACK_EVERY`).
    pub last_rmb_at: Option<Instant>,
    pub last_ack_at: Option<Instant>,
    /// Latest force-feedback values received from the game for this pad.
    pub rumble: (u8, u8),
    pub is_neutral: bool,
    /// Per-session escape hatch for the Guide button (bit 14).
    pub allow_guide: bool,
    /// When each button bit was last WRITTEN to the pad as newly pressed.
    /// Drives the `MIN_PRESS` hold.
    pub press_at: [Option<Instant>; 16],
    /// The real newest input, waiting because one or more of its releases
    /// came too soon after the press. Written by `flush_due` at `.1`.
    pub pending: Option<(Packet, Instant)>,
}

/// What `Session::compose` decided to put on the pad.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Composed {
    /// The frame to write (the real input, plus any buttons still being held).
    pub pkt: Packet,
    /// Buttons kept down only because their press is younger than `MIN_PRESS`.
    pub held: u16,
}

impl Session {
    /// Decide what the pad should show for the real input `want`, keeping
    /// every button down for at least `MIN_PRESS` after it was written as
    /// pressed. `extra` forces buttons down that were pressed AND released
    /// inside one received pile (they never reached the pad otherwise).
    ///
    /// Sets or clears `pending`; the caller writes `pkt` through `should_write`.
    pub fn compose(&mut self, want: Packet, extra: u16, now: Instant) -> Composed {
        let shown = self.last_report.map(|r| r.buttons).unwrap_or(0);
        let mut held: u16 = 0;
        let mut due: Option<Instant> = None;
        for bit in 0..16 {
            let m = 1u16 << bit;
            if shown & m != 0 && want.buttons & m == 0 && extra & m == 0 {
                if let Some(t) = self.press_at[bit] {
                    let until = t + MIN_PRESS;
                    if until > now {
                        held |= m;
                        due = Some(due.map_or(until, |d| d.min(until)));
                    }
                }
            }
        }
        let mut pkt = want;
        pkt.buttons |= extra | held;
        // Newly pressed on the pad: start their hold clocks now.
        let rising = pkt.buttons & !shown;
        for bit in 0..16 {
            if rising & (1u16 << bit) != 0 {
                self.press_at[bit] = Some(now);
                if extra & (1u16 << bit) != 0 {
                    let until = now + MIN_PRESS;
                    due = Some(due.map_or(until, |d| d.min(until)));
                }
            }
        }
        self.pending = due.map(|d| (want, d));
        Composed { pkt, held }
    }

    /// If the held-back real input is due, return it re-composed (it may still
    /// hold other buttons whose press is younger). `None` when nothing is due.
    pub fn take_due(&mut self, now: Instant) -> Option<Packet> {
        let (want, at) = self.pending?;
        if at > now {
            return None;
        }
        Some(self.compose(want, 0, now).pkt)
    }

    /// Ordering guard + bookkeeping. Returns `false` if the frame is stale and
    /// must be dropped **without** ACKing (matches `server.py handle_frame`).
    pub fn accept_ts(&mut self, ts: u64) -> bool {
        if !crate::wire::accept_ordering(self.last_ts, ts) {
            return false;
        }
        self.last_ts = ts;
        true
    }

    /// Dedup gate: `true` when this report differs and must be written to the
    /// driver. Updates the baseline and clears the neutral flag.
    pub fn should_write(&mut self, r: Report) -> bool {
        self.is_neutral = false;
        if self.last_report == Some(r) {
            return false;
        }
        self.last_report = Some(r);
        true
    }

    /// The driver refused the report that `should_write` let through: it is not on the pad, so do not take it for
    /// shown. The next frame writes again even if the phone's input is still the same.
    pub fn not_written(&mut self) {
        self.last_report = None;
    }

    /// Whether to emit an RMB frame this packet: while either motor is non-zero, plus one final zero frame to stop it.
    /// `paced` (UDP, 2.4.3): a start, a clearly stronger hit and the stop go out at once; the repeats that keep a
    /// steady rumble alive wait `rumble_repeat` (see `ACK_EVERY` for why).
    pub fn should_send_rmb(&mut self, now: Instant, paced: bool) -> Option<(u8, u8)> {
        let (strong, was) = (self.rumble.0.max(self.rumble.1), self.last_rmb_sent.0.max(self.last_rmb_sent.1));
        if strong == 0 && was == 0 {
            return None;
        }
        let repeat = strong != 0 && was != 0 && strong <= was.saturating_add(RUMBLE_STRONGER);
        if paced && repeat && self.last_rmb_at.is_some_and(|t| now.saturating_duration_since(t) < rumble_repeat(strong)) {
            return None;
        }
        self.last_rmb_sent = self.rumble;
        self.last_rmb_at = Some(now);
        Some(self.rumble)
    }

    /// Whether this phone's newest frame is answered now (UDP only). The first frame of a connection always is.
    pub fn ack_due(&mut self, now: Instant) -> bool {
        if self.last_ack_at.is_some_and(|t| now.saturating_duration_since(t) < ACK_EVERY) {
            return false;
        }
        self.last_ack_at = Some(now);
        true
    }

    /// Clear dedup + mark neutral (used by the anti-stuck reset).
    pub fn mark_neutral(&mut self) {
        self.last_report = None;
        self.is_neutral = true;
        // A neutral pad holds nothing; a held-back release must not resurrect
        // input after the anti-stuck reset.
        self.pending = None;
        self.press_at = [None; 16];
    }
}

/// What the caller must do to the physical/virtual pad after an idle tick.
#[derive(Debug, PartialEq, Eq)]
pub enum IdleAction {
    /// Reset this slot's pad to neutral (session stays alive).
    Neutralize { slot: usize, key: String },
    /// Free this slot's pad and forget the session.
    Drop { slot: usize, key: String },
}

/// What a frame tells about the phone that sent it.
#[derive(Debug, Clone, Copy)]
pub enum Sender {
    /// UDP: the phone's clock (the newest one in the received pile).
    Clock(u64),
    /// USB debugging: when this link was opened.
    Link(Instant),
}

/// Who is behind an address that has no session yet?
enum Newcomer {
    /// A phone we don't know: it gets a pad of its own.
    New,
    /// A phone we know, now at another address: it keeps its pad. `same_clock`: its clock goes on, so frames still on
    /// their way from the old address are recognised as old.
    Moved { from: String, same_clock: bool },
    /// Probably a phone we know, but its old address was heard a moment ago. No answer until that is clear.
    Unsure,
}

#[derive(Debug, Default)]
pub struct SessionManager {
    sessions: HashMap<String, Session>,
    used: [bool; MAX_PADS],
    /// Set when the most recent `acquire` gave a known phone's pad to its new
    /// address: the old key. The caller reads it, so that a move isn't logged as
    /// a brand-new session — these logs are the primary diagnostic for double-pad
    /// bugs, so they have to be honest — and the player's name can follow.
    pub moved_from: Option<String>,
    /// Addresses that get no answer yet (`Newcomer::Unsure`): when a frame of theirs was first and last ignored.
    waiting: HashMap<String, (Instant, Instant)>,
}

impl SessionManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn count(&self) -> usize {
        self.sessions.len()
    }

    /// Sessions on the UDP transport only (keys that are IPs, not `usb:N`).
    ///
    /// Exists for the status window's device count, which is
    /// `udp_count() + ws::live_links()`: a wired phone is represented by its
    /// standing WebSocket connection whether or not it currently has a session,
    /// so counting WS *sessions* here as well would count that phone twice.
    pub fn udp_count(&self) -> usize {
        self.sessions.keys().filter(|k| is_udp_key(k)).count()
    }

    pub fn get(&self, key: &str) -> Option<&Session> {
        self.sessions.get(key)
    }

    pub fn get_mut(&mut self, key: &str) -> Option<&mut Session> {
        self.sessions.get_mut(key)
    }

    /// Live session keys (IPs for UDP, `usb:N` for WebSocket).
    pub fn keys(&self) -> impl Iterator<Item = &String> {
        self.sessions.keys()
    }

    /// The session of this source. A source without one gets the pad it had at its previous address, or a free pad.
    /// `None` = no pad (all 4 in use, or not sure yet who this is) — caller must not ACK.
    pub fn acquire(&mut self, key: &str, addr: SocketAddr, sender: Sender, now: Instant) -> Option<&mut Session> {
        self.moved_from = None;
        if !self.sessions.contains_key(key) {
            match self.who_is(key, sender, now) {
                Newcomer::Moved { from, same_clock } => self.rebind(from, key, same_clock, now),
                Newcomer::Unsure if self.keep_waiting(key, now) => return None,
                Newcomer::Unsure | Newcomer::New => self.create(key, addr, now)?,
            }
            self.waiting.remove(key);
        }
        let s = self.sessions.get_mut(key)?;
        s.addr = addr; // phone may change source port across reconnects
        Some(s)
    }

    /// A phone gets a new address when it goes from Wi-Fi to a cable, or to another network. It has to KEEP its
    /// **ViGEm pad and therefore its XInput slot**: with a second pad it is parked as player 2, and games only listen
    /// to player 1 — exactly the "buttons work on wireless but not wired" symptom.
    ///
    /// Taking a pad from a phone that is using it would be worse, so the evidence must be good:
    /// * **the phone's clock** (`usable_clock`) settles it whenever there is one, for any number of phones and even
    ///   with all 4 pads in use (since 2.4.1; before, the silence rule below had to guess and a quick change got a
    ///   second pad)
    /// * **USB debugging** has another clock (calendar milliseconds). There: exactly one phone, on UDP, and it went
    ///   quiet before this link was opened (the app stops its UDP engine first) and more than 0.5 s ago. A phone that
    ///   is still heard after that is another player
    /// * **no clock at all**: exactly one phone, on UDP, in a DIFFERENT `/24` (the same one means two phones on one
    ///   router), quiet for 0.5-3.5 s
    /// * a pad is never taken FROM a WebSocket phone
    fn who_is(&self, key: &str, sender: Sender, now: Instant) -> Newcomer {
        let quiet = |s: &Session| now.saturating_duration_since(s.last_seen);
        let only = self.only_udp_session();
        let ts = match sender {
            Sender::Clock(ts) => ts,
            Sender::Link(opened) => {
                return match only {
                    Some(s) if s.last_seen > opened + LAST_FRAMES => Newcomer::New,
                    Some(s) if quiet(s) > NEUTRAL_AFTER => Newcomer::Moved { from: s.key.clone(), same_clock: false },
                    Some(_) => Newcomer::Unsure,
                    None => Newcomer::New,
                };
            }
        };
        if usable_clock(ts) {
            let phones = || self.sessions.values().filter(|s| is_udp_key(&s.key));
            // The known phone whose clock, moved on by its silence, is closest to this one. Some seconds BEHIND a
            // phone's last frame is that phone too: a late one.
            let known = phones()
                .filter(|s| usable_clock(s.last_ts))
                .map(|s| (ts.abs_diff(s.last_ts.saturating_add(quiet(s).as_nanos() as u64)), s))
                .filter(|(off, s)| *off <= SAME_CLOCK_NS || (ts <= s.last_ts && s.last_ts - ts <= LATE_NS))
                .min_by_key(|(off, _)| *off);
            if let Some((_, s)) = known {
                // An older clock is a late frame from the phone's previous address: that must not become a pad either.
                return if ts > s.last_ts && quiet(s) >= MOVE_MIN_QUIET {
                    Newcomer::Moved { from: s.key.clone(), same_clock: true }
                } else {
                    Newcomer::Unsure
                };
            }
            if phones().all(|s| usable_clock(s.last_ts)) {
                return Newcomer::New;
            }
        }
        match only {
            Some(s)
                if key_subnet(&s.key) != key_subnet(key)
                    && quiet(s) > MIGRATE_MIN_QUIET
                    && quiet(s) < MIGRATE_MAX_QUIET =>
            {
                Newcomer::Moved { from: s.key.clone(), same_clock: false }
            }
            _ => Newcomer::New,
        }
    }

    /// The one and only session, if that is a UDP one.
    fn only_udp_session(&self) -> Option<&Session> {
        let s = self.sessions.values().next()?;
        (self.sessions.len() == 1 && is_udp_key(&s.key)).then_some(s)
    }

    /// Is this address waiting for its pad (`Newcomer::Unsure`)? Its encryption keys must be kept meanwhile.
    pub fn is_waiting(&self, key: &str, now: Instant) -> bool {
        self.waiting.get(key).is_some_and(|(_, last)| now.saturating_duration_since(*last) < WAIT_FORGET)
    }

    /// One more frame from an address we are not sure about. `false` once this went on for `WAIT_MAX`: a phone we know
    /// would have been recognised by then, so this is another one.
    fn keep_waiting(&mut self, key: &str, now: Instant) -> bool {
        self.waiting.retain(|_, (_, last)| now.saturating_duration_since(*last) < WAIT_FORGET);
        if let Some((first, last)) = self.waiting.get_mut(key) {
            *last = now;
            return now.saturating_duration_since(*first) < WAIT_MAX;
        }
        if self.waiting.len() < MAX_WAITING {
            self.waiting.insert(key.to_string(), (now, now));
        }
        true
    }

    /// Hand the pad of session `from` to the address `key`: same slot, same rumble. The connection itself starts clean.
    fn rebind(&mut self, from: String, key: &str, same_clock: bool, now: Instant) {
        let Some(mut s) = self.sessions.remove(&from) else { return };
        s.key = key.to_string();
        if !same_clock {
            s.last_ts = 0; // new stream -> new ordering base
        }
        s.last_report = None; // force the first report through the dedup gate
        s.pending = None;
        s.press_at = [None; 16];
        s.last_seen = now;
        self.sessions.insert(key.to_string(), s);
        eprintln!("Controller session {from} -> {key} (same phone, new connection; pad + XInput slot kept)");
        self.moved_from = Some(from);
    }

    /// A new session on the lowest free slot. `None` => all 4 in use.
    fn create(&mut self, key: &str, addr: SocketAddr, now: Instant) -> Option<()> {
        let slot = self.used.iter().position(|u| !u)?;
        self.used[slot] = true;
        self.sessions.insert(
            key.to_string(),
            Session {
                key: key.to_string(),
                slot,
                addr,
                last_ts: 0,
                last_seen: now,
                last_report: None,
                last_rmb_sent: (0, 0),
                last_rmb_at: None,
                last_ack_at: None,
                rumble: (0, 0),
                is_neutral: true,
                allow_guide: true,
                press_at: [None; 16],
                pending: None,
            },
        );
        Some(())
    }

    /// Drop a session immediately (freeing its slot), e.g. on explicit teardown.
    pub fn remove(&mut self, key: &str) -> Option<Session> {
        let s = self.sessions.remove(key)?;
        self.used[s.slot] = false;
        Some(s)
    }

    /// Anti-stuck neutralise + reap. Call ~1 Hz. Returns the pad actions to
    /// perform; dropped sessions are already removed from the manager.
    pub fn idle_tick(&mut self, now: Instant) -> Vec<IdleAction> {
        let mut actions = Vec::new();
        let mut to_drop = Vec::new();

        for (key, s) in self.sessions.iter_mut() {
            let gap = now.saturating_duration_since(s.last_seen);
            if gap > DROP_AFTER {
                to_drop.push(key.clone());
            } else if gap > NEUTRAL_AFTER && !s.is_neutral {
                s.mark_neutral();
                actions.push(IdleAction::Neutralize {
                    slot: s.slot,
                    key: key.clone(),
                });
            }
        }
        for key in to_drop {
            if let Some(s) = self.sessions.remove(&key) {
                self.used[s.slot] = false;
                actions.push(IdleAction::Drop { slot: s.slot, key });
            }
        }
        actions
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    impl SessionManager {
        /// A source that tells nothing about its phone: no clock, or a link opened just now.
        fn plain(&mut self, key: &str, addr: SocketAddr, now: Instant) -> Option<&mut Session> {
            let sender = if is_udp_key(key) { Sender::Clock(0) } else { Sender::Link(now) };
            self.acquire(key, addr, sender, now)
        }
    }

    fn addr(n: u8) -> SocketAddr {
        format!("10.0.0.{n}:5000").parse().unwrap()
    }

    /// The status window's device count uses `udp_count() + ws::live_links()`.
    /// This pins the udp_count half: WS-transport sessions (usb:N) must be
    /// EXCLUDED here, because a wired phone is already counted by its standing
    /// link — including its session too would double-count it.
    #[test]
    fn udp_count_excludes_ws_transport_sessions() {
        let mut t = SessionManager::new();
        let now = Instant::now();
        assert!(t.plain("usb:1", addr(2), now).is_some());
        assert!(t.plain("10.0.0.1", addr(1), now).is_some());
        assert_eq!(t.count(), 2, "both sessions exist");
        assert_eq!(t.udp_count(), 1, "but only the IP-keyed one is UDP");
    }

    #[test]
    fn one_pad_per_source_and_slot_is_stable() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        let slot_a = m.plain("10.0.0.1", addr(1), t).unwrap().slot;
        let slot_again = m.plain("10.0.0.1", addr(1), t).unwrap().slot;
        assert_eq!(slot_a, slot_again, "same IP must reuse its pad");
        assert_eq!(m.count(), 1, "same IP must not create a second session");

        let slot_b = m.plain("10.0.0.2", addr(2), t).unwrap().slot;
        assert_ne!(slot_a, slot_b);
        assert_eq!(m.count(), 2);
    }

    #[test]
    fn enforces_max_pads_and_reuses_freed_slot() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        for i in 0..MAX_PADS {
            assert!(
                m.plain(&format!("10.0.0.{i}"), addr(i as u8), t).is_some(),
                "pad {i} should fit"
            );
        }
        // 5th device: no pad, caller must not ACK.
        assert!(m.plain("10.0.0.99", addr(99), t).is_none());
        assert_eq!(m.count(), MAX_PADS);

        let freed = m.remove("10.0.0.2").unwrap().slot;
        let reused = m.plain("10.0.0.99", addr(99), t).unwrap().slot;
        assert_eq!(freed, reused, "freed slot should be reused");
    }

    #[test]
    fn acquire_updates_addr_on_reconnect() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        m.plain("10.0.0.1", addr(1), t).unwrap();
        let new: SocketAddr = "10.0.0.1:60001".parse().unwrap();
        let s = m.plain("10.0.0.1", new, t).unwrap();
        assert_eq!(s.addr, new, "reply addr must follow the phone's new source port");
    }

    #[test]
    fn idle_neutralizes_once_then_drops() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        {
            let s = m.plain("10.0.0.1", addr(1), t0).unwrap();
            s.should_write(Report { buttons: 1, lt: 0, rt: 0, ls_x: 128, ls_y: 128, rs_x: 128, rs_y: 128, fine: 0 });
            assert!(!s.is_neutral);
        }
        // still fresh -> nothing
        assert!(m.idle_tick(t0 + Duration::from_millis(200)).is_empty());

        // past 0.5s -> neutralize once
        let a = m.idle_tick(t0 + Duration::from_millis(800));
        assert_eq!(a.len(), 1);
        assert!(matches!(a[0], IdleAction::Neutralize { .. }));

        // still quiet but already neutral -> no repeat
        assert!(m.idle_tick(t0 + Duration::from_millis(900)).is_empty());

        // past 3s -> drop, slot freed
        let a = m.idle_tick(t0 + Duration::from_millis(3100));
        assert_eq!(a.len(), 1);
        assert!(matches!(a[0], IdleAction::Drop { .. }));
        assert_eq!(m.count(), 0);
    }

    /// The happy path: one phone hops Wi-Fi -> USB tether and KEEPS its pad,
    /// so it stays player 1 instead of being parked as player 2.
    #[test]
    fn single_phone_transport_switch_keeps_its_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        let slot = m.plain("192.168.1.55", addr(1), t0).unwrap().slot;
        m.get_mut("192.168.1.55").unwrap().last_ts = 9999;

        // Phone reappears on the tether subnet after a ~1s switch gap.
        let t1 = t0 + Duration::from_millis(1000);
        let s = m.plain("10.66.39.130", addr(2), t1).unwrap();
        assert_eq!(s.slot, slot, "must KEEP the same pad/XInput slot");
        assert_eq!(s.last_ts, 0, "new stream needs a fresh ordering base");
        assert!(s.last_report.is_none(), "dedup baseline must be cleared");
        assert_eq!(m.count(), 1, "must rebind, not create a second session");
    }

    #[test]
    fn migration_refuses_when_a_second_device_is_present() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        m.plain("192.168.1.55", addr(1), t0).unwrap();
        m.plain("192.168.1.56", addr(2), t0).unwrap();
        let t1 = t0 + Duration::from_millis(1000);
        m.plain("10.66.39.130", addr(3), t1).unwrap();
        assert_eq!(m.count(), 3, "with 2 devices present a newcomer gets its OWN pad");
    }

    #[test]
    fn migration_refuses_same_subnet_two_phones_on_one_router() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        m.plain("192.168.1.55", addr(1), t0).unwrap();
        let t1 = t0 + Duration::from_millis(1000);
        m.plain("192.168.1.77", addr(2), t1).unwrap();
        assert_eq!(m.count(), 2, "same /24 = a second phone, never a transport switch");
    }

    #[test]
    fn migration_refuses_while_the_phone_is_still_playing() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        m.plain("192.168.1.55", addr(1), t0).unwrap();
        // Only 100ms quiet — an active phone pings every ~16ms, so this is NOT a switch.
        let t1 = t0 + Duration::from_millis(100);
        m.plain("10.66.39.130", addr(2), t1).unwrap();
        assert_eq!(m.count(), 2, "an actively-playing session must not be stolen");
    }

    #[test]
    fn migration_refuses_after_the_window_closes() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        m.plain("192.168.1.55", addr(1), t0).unwrap();
        let t1 = t0 + Duration::from_millis(4000); // past 3.5s
        m.plain("10.66.39.130", addr(2), t1).unwrap();
        assert_eq!(m.count(), 2, "too late to be a switch — allocate fresh");
    }

    /// A WebSocket session sits idle on the dashboard legitimately; stealing its
    /// pad would let two transports drive one controller.
    #[test]
    fn a_pad_is_never_taken_from_a_websocket_phone() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        m.plain("usb:1", addr(1), t0).unwrap();
        let t1 = t0 + Duration::from_millis(1000);
        m.plain("10.66.39.130", addr(2), t1).unwrap();
        assert_eq!(m.count(), 2, "a WS session must never be migrated away");

        // A phone clock in the newcomer's frames makes no difference.
        let mut m = SessionManager::new();
        m.plain("usb:1", addr(1), t0).unwrap();
        m.acquire("10.66.39.130", addr(2), Sender::Clock(PHONE_A), t1).unwrap();
        assert_eq!(m.count(), 2);
    }

    // ── The phone's clock decides who is who (2.4.1) ────────────────────────
    /// Two phones' clocks: nanoseconds since each was started (about 28 hours, and 2.5 hours).
    const PHONE_A: u64 = 100_000 * 1_000_000_000;
    const PHONE_B: u64 = 9_000 * 1_000_000_000;

    fn ms(n: u64) -> Duration {
        Duration::from_millis(n)
    }

    /// One frame from `key`, `at` ms into the test, by the phone whose clock read `phone` at the start. Returns the
    /// slot it drives, or None when it gets no pad.
    fn frame(m: &mut SessionManager, t0: Instant, key: &str, phone: u64, at: u64) -> Option<usize> {
        let now = t0 + ms(at);
        let ts = phone + at * 1_000_000;
        let s = m.acquire(key, addr(1), Sender::Clock(ts), now)?;
        if s.accept_ts(ts) {
            s.last_seen = now;
        }
        Some(s.slot)
    }

    /// The same over USB debugging, on the link `key` that was opened `opened` ms into the test.
    fn usb(m: &mut SessionManager, t0: Instant, key: &str, opened: u64, at: u64) -> Option<usize> {
        let now = t0 + ms(at);
        let s = m.acquire(key, addr(1), Sender::Link(t0 + ms(opened)), now)?;
        s.last_seen = now;
        Some(s.slot)
    }

    #[test]
    fn a_quick_change_of_address_keeps_the_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        let slot = frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        // 200 ms later on the cable. The older rule wanted 500 ms of silence and made a second pad.
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, 200), Some(slot));
        assert_eq!(m.count(), 1, "the same phone, not a second one");
        assert_eq!(m.moved_from.as_deref(), Some("192.168.1.55"));
        assert_eq!(m.get("10.66.39.130").unwrap().last_ts, PHONE_A + 200_000_000, "its clock goes on");
        // The next frame is an ordinary one.
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, 210), Some(slot));
        assert!(m.moved_from.is_none());
    }

    #[test]
    fn a_new_address_waits_until_the_old_one_is_quiet() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, 40), None, "heard 40 ms ago: not yet");
        assert_eq!(m.count(), 1, "and no second pad meanwhile");
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, 105), Some(0));
        assert_eq!(m.count(), 1);
    }

    #[test]
    fn late_frames_from_the_old_address_make_no_second_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        frame(&mut m, t0, "10.66.39.130", PHONE_A, 300).unwrap();
        // The Wi-Fi held frames stamped at 20 ms and hands them over much later.
        for at in [310, 1_800, 6_000] {
            assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, at), Some(0), "the phone plays on");
            let late = m.acquire("192.168.1.55", addr(1), Sender::Clock(PHONE_A + 20_000_000), t0 + ms(at));
            assert!(late.is_none(), "no answer to a late frame at {at} ms");
            assert_eq!(m.count(), 1);
        }
    }

    #[test]
    fn going_back_to_the_first_address_keeps_the_pad_too() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        for (at, key) in [(0, "192.168.1.55"), (200, "10.66.39.130"), (400, "192.168.1.55"), (600, "10.66.39.130")] {
            assert_eq!(frame(&mut m, t0, key, PHONE_A, at), Some(0), "{at} ms");
        }
        assert_eq!(m.count(), 1);
    }

    #[test]
    fn a_second_phone_gets_its_own_pad_at_once() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        // The first phone is silent for 1 s (bad Wi-Fi) when the second one joins from another network. Silence alone
        // looked like a move, and the second phone took over the first one's pad.
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_B, 1000), Some(1));
        assert_eq!(frame(&mut m, t0, "192.168.1.55", PHONE_A, 1010), Some(0), "player 1 stays player 1");
        assert_eq!(m.count(), 2);
    }

    #[test]
    fn a_move_with_two_phones_keeps_both_numbers() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        frame(&mut m, t0, "192.168.1.56", PHONE_B, 0).unwrap();
        frame(&mut m, t0, "192.168.1.56", PHONE_B, 690).unwrap();
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A, 700), Some(0), "player 1 moved to the cable");
        assert_eq!(frame(&mut m, t0, "192.168.1.56", PHONE_B, 700), Some(1), "player 2 is not touched");
        assert_eq!(m.count(), 2);
    }

    #[test]
    fn a_move_works_with_all_four_pads_in_use() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        for i in 0..MAX_PADS as u64 {
            frame(&mut m, t0, &format!("192.168.1.{i}"), PHONE_A + i * PHONE_B, 0).unwrap();
        }
        assert_eq!(frame(&mut m, t0, "10.66.39.130", PHONE_A + 2 * PHONE_B, 700), Some(2));
        assert_eq!(m.count(), MAX_PADS);
        // A fifth phone still gets nothing.
        assert_eq!(frame(&mut m, t0, "10.66.39.131", PHONE_A + 9 * PHONE_B, 700), None);
    }

    #[test]
    fn a_new_address_on_the_same_router_keeps_the_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        assert_eq!(frame(&mut m, t0, "192.168.1.77", PHONE_A, 900), Some(0));
        assert_eq!(m.count(), 1);
    }

    /// Should two phones ever show the same clock, the second one is not locked out: it only waits a moment.
    #[test]
    fn an_unsure_address_gets_its_own_pad_after_the_wait() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        for at in (0..=700).step_by(10) {
            assert_eq!(frame(&mut m, t0, "192.168.1.55", PHONE_A, at), Some(0));
            let twin = frame(&mut m, t0, "192.168.1.56", PHONE_A, at);
            assert_eq!(twin, if at < 600 { None } else { Some(1) }, "{at} ms");
        }
    }

    #[test]
    fn the_wait_starts_over_after_a_silence() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        // A stray frame now and then from an old address never adds up to a wait.
        for at in (0..=6000).step_by(10) {
            frame(&mut m, t0, "192.168.1.55", PHONE_A, at).unwrap();
            if at % 1500 == 0 {
                assert_eq!(frame(&mut m, t0, "10.0.0.9", PHONE_A, at), None, "{at} ms");
            }
        }
        assert_eq!(m.count(), 1);
    }

    #[test]
    fn clocks_that_say_nothing_use_the_silence_rule() {
        // Test scripts count from 0; very old apps may stamp calendar time in ms or in ns.
        for t in [5_000_000_000, 1_766_000_000_000, 1_766_000_000_000_000_000] {
            assert!(!usable_clock(t), "{t}");
            let mut m = SessionManager::new();
            let t0 = Instant::now();
            frame(&mut m, t0, "192.168.1.55", t, 0).unwrap();
            assert_eq!(frame(&mut m, t0, "10.66.39.130", t, 200), Some(1), "200 ms is too soon to call it a move");
            let mut m = SessionManager::new();
            frame(&mut m, t0, "192.168.1.55", t, 0).unwrap();
            assert_eq!(frame(&mut m, t0, "10.66.39.130", t, 900), Some(0));
            assert_eq!(m.count(), 1);
        }
    }

    // ── To USB debugging: another clock, so silence decides ─────────────────
    #[test]
    fn a_phone_that_goes_to_usb_debugging_keeps_its_pad() {
        for at in [700, 1500, 3400] {
            let mut m = SessionManager::new();
            let t0 = Instant::now();
            frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
            assert_eq!(usb(&mut m, t0, "usb:1", at, at), Some(0), "{at} ms");
            assert_eq!(m.count(), 1);
        }
    }

    #[test]
    fn a_very_quick_change_to_usb_debugging_waits_for_the_silence() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 0).unwrap();
        for at in (30..=500).step_by(3) {
            assert_eq!(usb(&mut m, t0, "usb:1", 30, at), None, "{at} ms");
        }
        assert_eq!(usb(&mut m, t0, "usb:1", 30, 503), Some(0));
        assert_eq!(m.count(), 1);
    }

    #[test]
    fn a_second_phone_on_usb_debugging_gets_its_own_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        for at in 0..=300 {
            assert_eq!(frame(&mut m, t0, "192.168.1.55", PHONE_A, at), Some(0), "player 1 plays on");
            let own = usb(&mut m, t0, "usb:1", 0, at);
            assert_eq!(own, if at <= 200 { None } else { Some(1) }, "{at} ms");
        }
        // With more than one phone there is nothing to guess: a pad at once.
        assert_eq!(usb(&mut m, t0, "usb:2", 301, 301), Some(2));
    }

    /// The app keeps the link open on every screen and sends only from the controller screen. Player 1 was heard after
    /// this link was opened, so it cannot be player 1: no wait, and no taking over during a Wi-Fi hiccup.
    #[test]
    fn a_phone_on_an_old_link_never_takes_player_1s_pad() {
        let mut m = SessionManager::new();
        let t0 = Instant::now();
        frame(&mut m, t0, "192.168.1.55", PHONE_A, 60_000).unwrap();
        assert_eq!(usb(&mut m, t0, "usb:1", 0, 60_700), Some(1), "at once, while player 1 is silent for 0.7 s");
        assert_eq!(frame(&mut m, t0, "192.168.1.55", PHONE_A, 60_710), Some(0), "player 1 stays player 1");
    }

    #[test]
    fn dedup_skips_identical_reports() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        let s = m.plain("10.0.0.1", addr(1), t).unwrap();
        let r = Report { buttons: 5, lt: 10, rt: 0, ls_x: 128, ls_y: 200, rs_x: 128, rs_y: 128, fine: 0 };
        assert!(s.should_write(r), "first report must be written");
        assert!(!s.should_write(r), "identical report must be skipped");
        let r2 = Report { buttons: 7, ..r };
        assert!(s.should_write(r2), "changed report must be written");
    }

    #[test]
    fn stale_frames_rejected_clock_reset_accepted() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        let s = m.plain("10.0.0.1", addr(1), t).unwrap();
        assert!(s.accept_ts(1000));
        assert!(s.accept_ts(1000), "equal timestamp is not stale");
        assert!(!s.accept_ts(999), "older frame must be dropped");
        assert_eq!(s.last_ts, 1000, "stale frame must not move the baseline");
        assert!(s.accept_ts(1001));
        // A backwards jump LARGER than CLOCK_RESET_NS is a phone clock reset,
        // not a stale packet, so it must be accepted and become the new baseline.
        assert!(s.accept_ts(5_000_000_000));
        assert!(
            s.accept_ts(5_000_000_000 - crate::wire::CLOCK_RESET_NS - 1),
            "backwards jump > 1e9 must be treated as a clock reset"
        );
        assert_eq!(s.last_ts, 5_000_000_000 - crate::wire::CLOCK_RESET_NS - 1);
        // ...but a jump of exactly CLOCK_RESET_NS is still just a stale frame.
        let base = s.last_ts;
        assert!(!s.accept_ts(base - crate::wire::CLOCK_RESET_NS));
    }

    #[test]
    fn rmb_sends_while_active_then_one_final_zero() {
        let mut m = SessionManager::new();
        let t = Instant::now();
        let s = m.plain("10.0.0.1", addr(1), t).unwrap();
        assert_eq!(s.should_send_rmb(t, false), None, "idle motors send nothing");

        s.rumble = (200, 50);
        assert_eq!(s.should_send_rmb(t, false), Some((200, 50)));
        assert_eq!(s.should_send_rmb(t, false), Some((200, 50)), "sustains while active");

        s.rumble = (0, 0);
        assert_eq!(s.should_send_rmb(t, false), Some((0, 0)), "one final zero to stop");
        assert_eq!(s.should_send_rmb(t, false), None, "then silence");
    }
}
