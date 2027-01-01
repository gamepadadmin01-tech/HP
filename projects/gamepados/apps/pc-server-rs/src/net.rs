//! UDP transport: frame handling + the receive loop.
//!
//! `handle_frame` is deliberately **allocation-free and socket-free** so the
//! entire protocol path can be unit-tested without opening a port. The socket
//! loop below is a thin shell that feeds it bytes and sends back whatever it
//! returns.
//!
//! The order of operations mirrors `server.py handle_frame` EXACTLY, including
//! two things that look wrong but are not:
//!   1. **Rumble is emitted BEFORE the ordering check** — a stale input frame
//!      still carries force-feedback back to the phone.
//!   2. **A stale frame is NOT ACKed** — ACKing it would corrupt the phone's
//!      RTT measurement, which echoes the timestamp we send back.
//! A device that cannot get a pad (MAX_PADS reached) is also never ACKed, so it
//! shows as unconnected rather than silently driving nothing.

use std::net::{IpAddr, SocketAddr};
use std::time::Instant;

use crate::netdetect::slash24;
use crate::session::{Composed, Report, Sender, SessionManager};
use crate::wire::{accept_auth, ack_frame, rmb_frame, Packet, PAYLOAD_SIZE};

/// What to send back for one inbound frame. Fixed-size: no heap traffic on the
/// hot path (this runs up to ~1000×/s per phone).
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Replies {
    pub rmb: Option<[u8; 5]>,
    pub ack: Option<[u8; 11]>,
    /// GRX handshake reply (SERVER_HELLO). Variable length and allocated, but
    /// this happens once per session, never on the input hot path.
    pub hs: Option<Vec<u8>>,
}

/// Abstraction over the virtual gamepad so the protocol layer never depends on
/// ViGEm — makes the whole path testable, and keeps the Windows-only driver
/// code isolated behind one trait.
pub trait PadSink {
    /// Create the physical virtual pad for a NEW session. Returning `false`
    /// means no pad could be created (driver error / limit) and the caller must
    /// abandon the session **without ACKing** — a device that cannot be driven
    /// has to look unconnected rather than silently dead. This mirrors
    /// `server.py`, where the pad is created inside `padmgr.acquire()`.
    fn acquire_pad(&mut self, slot: usize) -> bool;
    /// Write a decoded report to the pad in `slot`. `allow_guide` gates bit 14. `false`: the driver refused it, so
    /// the pad still shows the report before; the caller writes again with the next frame.
    fn write(&mut self, slot: usize, pkt: &Packet, allow_guide: bool) -> bool;
    /// Reset a pad to neutral (anti-stuck), keeping the session alive.
    fn neutralize(&mut self, slot: usize);
    /// Release the pad entirely so it disappears from Windows.
    fn release(&mut self, slot: usize);
    /// Current force-feedback from the game for this slot: (large, small).
    fn rumble(&mut self, slot: usize) -> (u8, u8);
}

/// A pad sink that does nothing — used by tests and by `--dry-run`, so the
/// protocol can be exercised on any machine without ViGEm installed.
#[derive(Debug, Default)]
pub struct NullSink {
    pub writes: usize,
    pub neutralized: usize,
    pub released: usize,
    /// Force-feedback to hand back, for tests.
    pub rumble_value: (u8, u8),
    /// Test hook: simulate a pad that cannot be created.
    pub fail_acquire: bool,
    /// Test hook: simulate a driver that refuses every report.
    pub fail_write: bool,
    pub acquired: usize,
    /// The last frame written, so tests can see WHAT reached the pad.
    pub last: Option<Packet>,
}

impl PadSink for NullSink {
    fn acquire_pad(&mut self, _slot: usize) -> bool {
        if self.fail_acquire {
            return false;
        }
        self.acquired += 1;
        true
    }
    fn write(&mut self, _slot: usize, pkt: &Packet, _allow_guide: bool) -> bool {
        if self.fail_write {
            return false;
        }
        self.writes += 1;
        self.last = Some(*pkt);
        true
    }
    fn neutralize(&mut self, _slot: usize) {
        self.neutralized += 1;
    }
    fn release(&mut self, _slot: usize) {
        self.released += 1;
    }
    fn rumble(&mut self, _slot: usize) -> (u8, u8) {
        self.rumble_value
    }
}

/// Status snapshot for the tray / status output. Plain data, no locks held.
#[derive(Debug, Clone, Default)]
pub struct Telemetry {
    pub sessions: usize,
    pub packets_ok: u64,
    pub packets_stale: u64,
    pub packets_rejected: u64,
    pub pad_writes: u64,
    pub grx_ok: u64,
    pub grx_dropped: u64,
    /// How many phones completed the GRX handshake (encrypted input active).
    pub grx_established: usize,
    /// Session keys — IPs for UDP, `usb:N` for WebSocket.
    pub clients: Vec<String>,
    /// Wi-Fi health (added 2026-10-05). See the matching fields on `Server`.
    pub gaps_50: u64,
    pub gaps_100: u64,
    pub gaps_250: u64,
    pub max_gap_ms: u64,
    pub merged_presses: u64,
    pub held_releases: u64,
    pub neutralized: u64,
}

/// Auth context. Kept as plain data so the policy stays pure and testable.
#[derive(Debug, Clone, Default)]
pub struct AuthConfig {
    /// Token from the pairing QR (`int(key, 16)` on the Python side).
    pub expected_hash: u32,
    /// `/24` prefixes belonging to our USB-tether adapters, e.g. "10.66.39".
    pub tether_subnets: Vec<String>,
}

impl AuthConfig {
    /// May a phone at `ip` that sent `token` play?
    fn accepts(&self, token: u32, ip: &str) -> bool {
        accept_auth(token, self.expected_hash, needs_no_key(ip, &self.tether_subnets))
    }
}

/// Mirrors `server.py is_usb_tether_client`: same `/24` as one of our tether
/// adapters.
pub fn is_usb_tether(client_ip: &str, tether_subnets: &[String]) -> bool {
    match slash24(client_ip) {
        Some(p) => tether_subnets.iter().any(|s| s == p),
        None => false,
    }
}

/// May a device at `ip` connect without the pairing key? Only from this PC itself (USB debugging arrives that way) or
/// over a phone's own USB cable, where nobody else can be. Anyone on a real network needs the key from the QR.
///
/// Until 2.4.2 every address outside the PC's own network passed too, and "own network" was the one the PC had when
/// the server started. After a change of network, or a start before the Wi-Fi was up, everybody on the new network
/// could play without the key.
pub fn needs_no_key(ip: &str, tether_subnets: &[String]) -> bool {
    ip.starts_with("127.") || is_usb_tether(ip, tether_subnets)
}

/// How long a phone's GRX keys are kept after its pad session was dropped, so a
/// phone returning from the background resumes without a rescan (2026-10-05).
pub const GRX_KEEP: std::time::Duration = std::time::Duration::from_secs(600);

pub struct Server<S: PadSink> {
    pub sessions: SessionManager,
    pub sink: S,
    pub auth: AuthConfig,
    /// Frames accepted and written through to a pad.
    pub packets_ok: u64,
    /// Frames rejected by the auth policy.
    pub packets_rejected: u64,
    /// Frames dropped as stale/out-of-order.
    pub packets_stale: u64,
    /// Reports actually written to a pad (i.e. survived dedup).
    pub pad_writes: u64,
    /// GRX pre-shared key, derived from the pairing key. `None` disables the
    /// encrypted path entirely and leaves legacy cleartext behaviour untouched.
    pub grx_psk: Option<[u8; 32]>,
    /// One handshake/session per phone IP.
    grx_sessions: std::collections::HashMap<String, crate::grx::GrxServerSession>,
    /// When each GRX session's phone last held a live pad session (updated on
    /// the idle tick). Keeps the keys for `GRX_KEEP` after the pad is dropped.
    grx_seen: std::collections::HashMap<String, Instant>,
    /// Frames that arrived encrypted and decrypted successfully.
    pub grx_ok: u64,
    /// Encrypted frames dropped (forged / replayed / not yet established).
    pub grx_dropped: u64,
    // ── Wi-Fi health (added 2026-10-05) ─────────────────────────────────────
    // A phone that is playing sends at least every 33 ms, so a longer silence
    // between accepted frames is the network, not the player. These turn "it
    // felt laggy" into numbers on the 5 s stats line.
    /// Silences between accepted frames of one UDP session longer than 50/100/250 ms.
    pub gaps_50: u64,
    pub gaps_100: u64,
    pub gaps_250: u64,
    /// Longest such silence since the last stats line (reset by the caller).
    pub max_gap_ms: u64,
    /// Buttons that were pressed AND released inside one received pile and were
    /// written as a press anyway — before 2.1.4 each of these was a lost input.
    pub merged_presses: u64,
    /// Releases held back so a press stayed visible for `MIN_PRESS`.
    pub held_releases: u64,
    /// Anti-stuck resets after 0.5 s of silence.
    pub neutralized: u64,
    /// Player names the phones sent (crate::player), by session key, with when they were last heard. A phone
    /// with the controller open repeats its name every 5 s; one not heard for NAME_KEEP is forgotten.
    names: std::collections::HashMap<String, (String, Instant)>,
    /// Connection recorder (recorder.rs): off until the real server enables it.
    pub recorder: crate::recorder::Recorder,
    /// Automatic link test (linktest.rs): only in a test build, and only if link_test.on exists at start-up.
    pub linktest: crate::linktest::LinkTest,
    /// The phone address the running link test last heard from.
    lt_ip: String,
}

/// The network a link-test frame came over: the phone's address and the PC's access point.
fn lt_network(ip: &str) -> String {
    match crate::recorder::current_link() {
        Some(l) => format!("phone {ip} | PC Wi-Fi AP {:08x}", l.bssid),
        None => format!("phone {ip} | PC not on Wi-Fi"),
    }
}

/// How long a player name is kept without being repeated (the phone repeats it every 5 s).
pub const NAME_KEEP: std::time::Duration = std::time::Duration::from_secs(30);
/// At most this many names are remembered (only 4 phones can play; the rest is room for phones coming and going).
const MAX_NAMES: usize = 16;

impl<S: PadSink> Server<S> {
    pub fn new(sink: S, auth: AuthConfig) -> Self {
        Self {
            sessions: SessionManager::new(),
            sink,
            auth,
            packets_ok: 0,
            packets_rejected: 0,
            packets_stale: 0,
            pad_writes: 0,
            grx_psk: None,
            grx_sessions: std::collections::HashMap::new(),
            grx_seen: std::collections::HashMap::new(),
            grx_ok: 0,
            grx_dropped: 0,
            gaps_50: 0,
            gaps_100: 0,
            gaps_250: 0,
            max_gap_ms: 0,
            merged_presses: 0,
            held_releases: 0,
            neutralized: 0,
            names: std::collections::HashMap::new(),
            recorder: crate::recorder::Recorder::new(),
            linktest: crate::linktest::LinkTest::default(),
            lt_ip: String::new(),
        }
    }

    /// A link-test control message (linktest.rs). Returns the reply to send back, if any.
    pub fn handle_test(&mut self, data: &[u8], addr: SocketAddr, now: Instant) -> Option<[u8; 10]> {
        if !self.linktest.enabled() {
            return None;
        }
        let m = crate::linktest::parse(data)?;
        let ip = addr.ip().to_string();
        if !self.auth.accepts(m.auth, &ip) {
            self.packets_rejected += 1;
            return None;
        }
        let was = self.linktest.active();
        let net = lt_network(&ip);
        let r = self.linktest.control(
            &m,
            net.clone(),
            now,
            crate::recorder::ping_totals(),
            crate::recorder::take_ping_max(),
            crate::camera::stream::now_text(),
        );
        if self.linktest.active() {
            self.lt_ip = ip.clone();
        }
        if !was && self.linktest.active() {
            let line = format!("LINKTEST begin: test {} variant \"{}\" over {net} (pads are NOT written during the test)", m.test_id, m.label);
            eprintln!("{line}");
            crate::recorder::write_line(&line);
            // Read the card's tuning off this thread: the Wi-Fi API can take tens of ms.
            let _ = std::thread::Builder::new().name("linktest-wifi".into()).spawn(|| {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                crate::linktest::set_tuning(crate::wlan::tuning_text());
            });
        } else if m.cmd == crate::linktest::CMD_VARIANT && self.linktest.active() {
            crate::recorder::write_line(&format!("LINKTEST variant \"{}\"", m.label));
        }
        self.lt_flush();
        r
    }

    /// Write any finished link-test report (rare: once per test).
    fn lt_flush(&mut self) {
        for text in std::mem::take(&mut self.linktest.finished) {
            let when = crate::camera::stream::now_text();
            let line = match crate::linktest::write_report(&text, &when) {
                Some(p) => format!("LINKTEST end: report written to {}", p.display()),
                None => "LINKTEST end: could not write the report file".to_string(),
            };
            eprintln!("{line}");
            crate::recorder::write_line(&line);
        }
    }

    /// Remember the player name a phone sent (crate::player). Keyed like its session, so it attaches to the
    /// phone's pad as soon as (or whenever) that exists.
    pub fn set_player_name(&mut self, key: &str, name: String, now: Instant) {
        if !self.names.contains_key(key) && self.names.len() >= MAX_NAMES {
            // Full of stale entries from phones that came and went: drop the oldest.
            if let Some(oldest) = self.names.iter().min_by_key(|(_, (_, t))| *t).map(|(k, _)| k.clone()) {
                self.names.remove(&oldest);
            }
        }
        self.names.insert(key.to_string(), (name, now));
    }

    /// The phones that are playing (one per pad), with their names, in XInput order (Player 1 first).
    pub fn players(&self) -> Vec<crate::player::PlayerRow> {
        let mut rows: Vec<crate::player::PlayerRow> = self
            .sessions
            .keys()
            .filter_map(|k| {
                let s = self.sessions.get(k)?;
                Some(crate::player::PlayerRow {
                    slot: s.slot,
                    name: self.names.get(k).map(|(n, _)| n.clone()),
                    usb: !crate::session::is_udp_key(k) || is_usb_tether(k, &self.auth.tether_subnets),
                })
            })
            .collect();
        rows.sort_by_key(|r| r.slot);
        rows
    }

    /// Decode one input datagram (GRX-encrypted or cleartext) into a packet,
    /// applying the same checks `handle_datagram` does. No pad is touched.
    /// Handshake frames must NOT come here — the drain separates them first.
    pub fn decode_input(&mut self, data: &[u8], addr: SocketAddr) -> Option<Packet> {
        if self.grx_psk.is_some() && data.len() == crate::grx::WIRE_LEN {
            let ip = addr.ip().to_string();
            let pt = self.grx_open(&ip, data);
            return match pt {
                Some(pt) => {
                    self.grx_ok += 1;
                    Packet::decode(&pt)
                }
                None => {
                    self.grx_dropped += 1;
                    None
                }
            };
        }
        if data.len() != PAYLOAD_SIZE {
            return None;
        }
        let pkt = Packet::decode(data)?;
        if !self.auth.accepts(pkt.auth_token, &addr.ip().to_string()) {
            self.packets_rejected += 1;
            return None;
        }
        Some(pkt)
    }

    /// Every input frame one phone sent that arrived in the same received pile
    /// (added 2026-10-05).
    ///
    /// Before 2.1.4 the drain kept only the LAST frame of a pile. Over Wi-Fi the
    /// PC's card holds packets while it naps or scans and then delivers them all
    /// at once, so a quick tap's press and release often arrived together — and
    /// only the release was written. The game never saw the press. Now every
    /// frame is decoded: the newest by TIMESTAMP (not by arrival order) is the
    /// state, and any button that was pressed somewhere in the pile but is up in
    /// the newest is still written as a press, held for `MIN_PRESS`.
    ///
    /// Still exactly one ACK, for the newest frame, so the phone's RTT reading
    /// is not dragged by the backlog (the reason the drain exists — main.rs).
    pub fn handle_batch(&mut self, frames: &[&[u8]], addr: SocketAddr, now: Instant) -> Replies {
        let mut pkts: Vec<Packet> = Vec::with_capacity(frames.len());
        for f in frames {
            if let Some(p) = self.decode_input(f, addr) {
                pkts.push(p);
            }
        }
        if pkts.is_empty() {
            return Replies::default();
        }
        let ip = addr.ip().to_string();
        self.apply_batch(&ip, addr, &pkts, None, now)
    }

    /// Write any held-back release whose `MIN_PRESS` has run out. Call whenever
    /// the receive loop wakes and `next_due` has passed.
    pub fn flush_due(&mut self, now: Instant) {
        let keys: Vec<String> = self.sessions.keys().cloned().collect();
        for key in keys {
            let Some(sess) = self.sessions.get_mut(&key) else { continue };
            let Some(pkt) = sess.take_due(now) else { continue };
            let (slot, allow_guide) = (sess.slot, sess.allow_guide);
            if sess.should_write(Report::from_packet(&pkt)) && !self.linktest.active() {
                if self.sink.write(slot, &pkt, allow_guide) {
                    self.pad_writes += 1;
                } else {
                    sess.not_written();
                }
            }
        }
    }

    /// The earliest moment a held-back release must be written, if any.
    pub fn next_due(&self) -> Option<Instant> {
        self.sessions
            .keys()
            .filter_map(|k| self.sessions.get(k).and_then(|s| s.pending.map(|(_, at)| at)))
            .min()
    }

    /// Route one inbound datagram. This is the transport entry point: it decides
    /// between a GRX handshake, a GRX-encrypted input frame, and a legacy
    /// cleartext frame — in that order.
    ///
    /// Ordering matters for a reason that already cost a production outage: a
    /// legacy 20-byte frame begins with a little-endian timestamp whose low byte
    /// sweeps 0-255, so roughly 1 in 128 of them *starts* with a handshake byte.
    /// `is_handshake` therefore also requires a plausible length; without that
    /// check a normal input frame was parsed as a handshake and killed the UDP
    /// thread, leaving the port bound but silent until restart.
    pub fn handle_datagram(&mut self, data: &[u8], addr: SocketAddr, now: Instant) -> Replies {
        // 1. GRX handshake
        if self.grx_psk.is_some() && crate::grx::is_handshake(data) {
            return self.handle_grx_handshake(data, addr);
        }
        // 2. GRX encrypted input
        if self.grx_psk.is_some() && data.len() == crate::grx::WIRE_LEN {
            let ip = addr.ip().to_string();
            let pt = self.grx_open(&ip, data);
            return match pt {
                Some(pt) => {
                    self.grx_ok += 1;
                    // No auth-token check: AES-GCM already authenticated this
                    // frame, which is strictly stronger than the token.
                    let Some(pkt) = Packet::decode(&pt) else {
                        return Replies::default();
                    };
                    self.apply_batch(&ip, addr, &[pkt], None, now)
                }
                None => {
                    self.grx_dropped += 1;
                    Replies::default()
                }
            };
        }
        // 3. Legacy cleartext
        self.handle_frame(data, addr, now)
    }

    /// Open one GRX input frame from `ip`. A session that has keys but never got
    /// its CONFIRM is established by the first frame that authenticates (see
    /// `GrxServerSession::open`), so a lost CONFIRM no longer kills the input.
    ///
    /// The keys belong to a phone, not to an address: a phone whose Wi-Fi changed
    /// goes on sealing with the same keys from its new address. Until 2.4.1 those
    /// frames were unreadable here and the player was out for 6 s or more. So a
    /// frame that this address's own keys don't open is tried with the other
    /// phones' keys. The ones that open it (nobody else can have sealed it, and a
    /// recorded frame opens only once) move along to this address.
    fn grx_open(&mut self, ip: &str, data: &[u8]) -> Option<Vec<u8>> {
        if let Some(s) = self.grx_sessions.get_mut(ip) {
            let was = s.established;
            let pt = s.open(data);
            if !was && s.established {
                eprintln!("[GRX] first sealed frame from {ip} authenticated -> session ESTABLISHED (CONFIRM was lost)");
            }
            if pt.is_some() {
                return pt;
            }
        }
        let (from, pt) = self
            .grx_sessions
            .iter_mut()
            .filter(|(k, s)| k.as_str() != ip && s.established)
            .find_map(|(k, s)| s.open(data).map(|pt| (k.clone(), pt)))?;
        let keys = self.grx_sessions.remove(&from)?;
        self.grx_sessions.insert(ip.to_string(), keys);
        self.grx_seen.remove(&from);
        self.grx_seen.insert(ip.to_string(), Instant::now());
        eprintln!("[GRX] {from} goes on from {ip} with the same keys");
        Some(pt)
    }

    fn handle_grx_handshake(&mut self, data: &[u8], addr: SocketAddr) -> Replies {
        let mut out = Replies::default();
        let Some(psk) = self.grx_psk else { return out };
        let ip = addr.ip().to_string();

        match data[0] {
            crate::grx::T_HELLO => {
                // A HELLO for an ALREADY-ESTABLISHED session is ignored. Otherwise
                // a LAN attacker who spoofs a live client's source IP could reset
                // the victim's encrypted session with one packet — reintroducing
                // exactly the spoofed kill-switch that the removed BYE packet
                // avoided. A genuine reconnect arrives from a new session anyway.
                //
                // Narrowed 2026-10-05: only while that phone still holds a LIVE pad
                // session. GRX state is now kept for GRX_KEEP after the pad is
                // dropped (see idle_tick), and a phone coming back after that must
                // be able to start a fresh session — refusing it would leave it on
                // cleartext. A spoofed HELLO for an idle IP disturbs nobody.
                if self.grx_sessions.get(&ip).is_some_and(|s| s.established)
                    && self.sessions.get(&ip).is_some()
                {
                    return out;
                }
                // The phone retrying a HELLO whose SERVER_HELLO was lost: answer
                // with the SAME reply (same ephemeral), so its CONFIRM matches.
                if let Some(reply) = self.grx_sessions.get(&ip).and_then(|s| s.repeat_reply(data)) {
                    eprintln!("[GRX] repeated HELLO from {ip} -> re-sent the same SERVER_HELLO");
                    out.hs = Some(reply);
                    return out;
                }
                let eph = match crate::grx::new_ephemeral() {
                    Ok(e) => e,
                    Err(e) => {
                        eprintln!("GRX: RNG failure, refusing handshake: {e}");
                        return out;
                    }
                };
                let mut sess = crate::grx::GrxServerSession::new(psk, crate::grx::GRX_LTID);
                match sess.handle_hello(data, eph) {
                    Ok(reply) => {
                        eprintln!("[GRX] HELLO from {ip} -> sent SERVER_HELLO");
                        self.grx_sessions.insert(ip, sess);
                        out.hs = Some(reply);
                    }
                    Err(e) => eprintln!("[GRX] handshake refused from {ip}: {e:?}"),
                }
            }
            crate::grx::T_CONFIRM => {
                if let Some(sess) = self.grx_sessions.get_mut(&ip) {
                    match sess.handle_confirm(data) {
                        Ok(()) => eprintln!("[GRX] CONFIRM from {ip} -> session ESTABLISHED"),
                        // Extra copies of the CONFIRM (phone retries) or a replay:
                        // ignored, the live session and its replay window stay as they are.
                        Err(crate::grx::HandshakeError::AlreadyEstablished) => {}
                        Err(e) => {
                            eprintln!("[GRX] confirm FAILED from {ip}: {e:?} (wrong PSK / MITM)");
                            // Only drop a session that never established, for the
                            // same anti-spoofing reason as above.
                            if !sess.established {
                                self.grx_sessions.remove(&ip);
                            }
                        }
                    }
                }
            }
            _ => {}
        }
        out
    }

    /// Process one datagram. Returns the replies to transmit (possibly none).
    pub fn handle_frame(&mut self, data: &[u8], addr: SocketAddr, now: Instant) -> Replies {
        let out = Replies::default();

        // Only exact-length frames are input. (GRX-encrypted frames and the
        // handshake never reach here — handle_datagram routes them first.)
        if data.len() != PAYLOAD_SIZE {
            return out;
        }
        let Some(pkt) = Packet::decode(data) else {
            return out;
        };

        // ── auth (cleartext policy) ──────────────────────────────────────────
        let ip = addr.ip().to_string();
        if !self.auth.accepts(pkt.auth_token, &ip) {
            self.packets_rejected += 1;
            return out;
        }
        self.apply_batch(&ip, addr, &[pkt], None, now)
    }

    /// Handle one 20-byte frame from the **WebSocket** (USB-debugging) transport.
    ///
    /// Deliberately skips the auth-token check, exactly like `server.py`'s WS
    /// handler: the socket arrived through the local `adb reverse` tunnel on
    /// 127.0.0.1, so it is already as trusted as loopback — there is no token to
    /// check because keyless USB pairing is the whole point of this path.
    ///
    /// `key` is the session identity (`"usb:N"`), not an IP, so a phone on the
    /// WebSocket and a phone on UDP can never collide in the session map.
    /// `opened`: when this link was opened.
    pub fn handle_ws_frame(&mut self, key: &str, opened: Instant, data: &[u8], now: Instant) -> Replies {
        let Some(pkt) = Packet::decode(data) else {
            return Replies::default();
        };
        // WS replies go back over the socket, so the stored addr is unused here.
        let dummy: SocketAddr = "0.0.0.0:0".parse().expect("static addr parses");
        self.apply_batch(key, dummy, &[pkt], Some(opened), now)
    }

    /// The shared tail of both transports, for one or more frames from the same
    /// source: session, rumble, ordering, pad write, ACK. Keeping this in one
    /// place is what stops the UDP and WebSocket paths from drifting apart.
    /// `link`: USB debugging only, when that link was opened.
    fn apply_batch(
        &mut self,
        key: &str,
        addr: SocketAddr,
        pkts: &[Packet],
        link: Option<Instant>,
        now: Instant,
    ) -> Replies {
        let mut out = Replies::default();
        let ip = key.to_string();
        if pkts.is_empty() {
            return out;
        }
        // Link test (linktest.rs): count every frame, and never write the pad while it runs.
        let testing = self.linktest.active();
        if testing {
            if ip != self.lt_ip {
                self.lt_ip = ip.clone();
            }
            self.linktest.network_seen(now, lt_network(&ip), crate::recorder::ping_totals(), crate::recorder::take_ping_max());
            self.linktest.observe(now, pkts);
        }
        // The press hold is for UDP (Wi-Fi / tether). The USB-debugging
        // WebSocket streams every 3 ms over a cable and is left exactly as it was.
        let hold = crate::session::is_udp_key(key);

        // ── session (one pad per source) ─────────────────────────────────────
        // No slot available → do NOT ACK: a 5th device must look unconnected.
        // The same while it is not clear yet whether this is a phone we know at
        // a new address (session.rs, `who_is`).
        let is_new = self.sessions.get(&ip).is_none();
        let sender = match link {
            Some(opened) => Sender::Link(opened),
            None => Sender::Clock(pkts.iter().map(|p| p.ts).max().unwrap_or(0)),
        };
        let Some(sess) = self.sessions.acquire(&ip, addr, sender, now) else {
            return out;
        };
        let slot = sess.slot;
        let allow_guide = sess.allow_guide;

        if let Some(from) = self.sessions.moved_from.take() {
            // The same phone at a new address: its pad came along (session.rs logged it), and so does the player's
            // name, which the phone repeats only every 5 s. Not to USB debugging: there the move is a guess.
            if let Some(name) = self.names.remove(&from).filter(|_| hold) {
                self.names.entry(ip.clone()).or_insert(name);
            }
        } else if is_new {
            // A brand-new session must get a REAL pad before we acknowledge it.
            // If the driver refuses, drop the session and stay silent, so the phone
            // reports "not connected" instead of appearing live but driving nothing.
            if !self.sink.acquire_pad(slot) {
                self.sessions.remove(&ip);
                return out;
            }
            eprintln!("Controller session +{ip} (active={})", self.sessions.count());
        }
        if is_new && !hold {
            crate::ws::RUMBLE_BELL.ring(); // the game may be rumbling this pad already
        }
        // Re-borrow after the &mut self.sink call above.
        let Some(sess) = self.sessions.get_mut(&ip) else {
            return out;
        };

        // ── rumble, BEFORE the ordering check (matches server.py) ────────────
        sess.rumble = self.sink.rumble(slot);
        if let Some((l, s)) = sess.should_send_rmb(now, hold) {
            out.rmb = Some(rmb_frame(l, s));
        }

        // ── ordering: stale frames are dropped and NOT ACKed ─────────────────
        // Every frame is judged against the baseline from BEFORE this pile. If
        // the baseline moved frame by frame, a press frame that arrived after
        // its own (newer) release would be thrown away as stale.
        let base = sess.last_ts;
        let mut newest: Option<Packet> = None;
        let mut pressed_in_pile: u16 = 0;
        let mut accepted: u64 = 0;
        for p in pkts {
            if !crate::wire::accept_ordering(base, p.ts) {
                continue;
            }
            accepted += 1;
            pressed_in_pile |= p.buttons;
            // Equal timestamps: the later ARRIVAL wins, as it did before 2.1.4.
            newest = Some(match newest {
                Some(n) if n.ts > p.ts => n,
                _ => *p,
            });
        }
        self.packets_stale += pkts.len() as u64 - accepted;
        let Some(newest) = newest else {
            return out;
        };

        // ── Connection recorder (observation only; see recorder.rs) ──────────
        if hold && !is_new {
            let arrival = now.saturating_duration_since(sess.last_seen).as_millis() as u64;
            let phone = (newest.ts.saturating_sub(base) / 1_000_000).min(10_000);
            // The phone's gap is only meaningful for an ordinary forward step of its own clock.
            let phone = if base != 0 && newest.ts >= base { Some(phone) } else { None };
            self.recorder.observe(now, &ip, Some(arrival), phone, newest.ts, pkts.len() as u64);
        }

        // ── Wi-Fi health: how long was this phone silent? ────────────────────
        if hold && !is_new {
            let gap = now.saturating_duration_since(sess.last_seen).as_millis() as u64;
            if gap > 50 {
                self.gaps_50 += 1;
            }
            if gap > 100 {
                self.gaps_100 += 1;
            }
            if gap > 250 {
                self.gaps_250 += 1;
            }
            if gap > self.max_gap_ms {
                self.max_gap_ms = gap;
            }
        }
        sess.last_ts = newest.ts;
        sess.last_seen = now;

        // ── pad write (deduped) ──────────────────────────────────────────────
        let c = if hold {
            let shown = sess.last_report.map(|r| r.buttons).unwrap_or(0);
            // Pressed somewhere in the pile, up in the newest frame, and never
            // shown on the pad: a tap that would otherwise be lost entirely.
            let lost = pressed_in_pile & !newest.buttons & !shown;
            self.merged_presses += lost.count_ones() as u64;
            sess.compose(newest, lost, now)
        } else {
            Composed { pkt: newest, held: 0 }
        };
        self.held_releases += c.held.count_ones() as u64;
        let write = sess.should_write(Report::from_packet(&c.pkt));
        if write && !testing {
            if self.sink.write(slot, &c.pkt, allow_guide) {
                self.pad_writes += 1;
                self.recorder.pad_written();
            } else {
                sess.not_written();
            }
        }
        self.packets_ok += accepted;

        // ── ACK last: the pad IOCTL must not wait on this syscall ────────────
        // CONTRACT (phone, gamepad-engine.cpp, 2026-12-20): the phone treats "no
        // ACK within 1.5 s of sending sealed frames" as a GRX blackout and falls
        // back to cleartext. So: ACK only frames that decrypted (or passed the
        // cleartext checks), and never send anything for a frame that failed to
        // open. Changing either breaks that fallback.
        // Over UDP at most one every 100 ms (session.rs, `ACK_EVERY`). A link test paces them itself (linktest.rs).
        let due = if testing { self.linktest.ack_due(&ip, now) } else { !hold || sess.ack_due(now) };
        if due {
            out.ack = Some(ack_frame(newest.ts));
        }
        out
    }

    /// Anti-stuck + reap. Call ~1 Hz.
    pub fn idle_tick(&mut self, now: Instant) {
        self.recorder.tick(now);
        if self.linktest.active() {
            let net = lt_network(&self.lt_ip);
            self.linktest.tick(now, net, crate::recorder::ping_totals(), crate::recorder::take_ping_max());
            self.lt_flush();
        }
        self.names.retain(|_, (_, t)| now.saturating_duration_since(*t) < NAME_KEEP);
        for action in self.sessions.idle_tick(now) {
            match action {
                crate::session::IdleAction::Neutralize { slot, key } => {
                    self.sink.neutralize(slot);
                    self.neutralized += 1;
                    // Used to be silent. 0.5 s without input is exactly the
                    // moment a held throttle drops, so it is worth a line.
                    eprintln!("Controller {key}: no input for 0.5 s -> pad reset to neutral");
                }
                crate::session::IdleAction::Drop { slot, key } => {
                    self.sink.release(slot);
                    eprintln!("Controller session -{key} (active={})", self.sessions.count());
                }
            }
        }

        // Evict GRX state for phones that have been gone a while. Without this
        // the handshake map grows for the whole life of the process — every
        // phone that ever connected keeps its keys and replay window resident.
        //
        // Changed 2026-10-05: the keys are KEPT for GRX_KEEP after the pad
        // session is dropped (3 s of silence), no longer evicted at once. A phone
        // left in recents is frozen by Android; when the player came back, its
        // encrypted frames met a server that had already thrown the keys away,
        // were dropped unanswered, and only a QR rescan recovered. Kept, they
        // decrypt, a pad is created again and play resumes by itself. State for
        // an IP that never held a pad (a lone HELLO) is still evicted at once,
        // unless it is just waiting for one (session.rs, `Newcomer::Unsure`).
        if !self.grx_sessions.is_empty() {
            let live: std::collections::HashSet<String> = self
                .sessions
                .keys()
                .filter(|k| !k.starts_with("usb:") && *k != "aoa") // UDP keys are IPs
                .cloned()
                .collect();
            for ip in &live {
                if self.grx_sessions.contains_key(ip) {
                    self.grx_seen.insert(ip.clone(), now);
                }
            }
            let (seen, sessions) = (&self.grx_seen, &self.sessions);
            self.grx_sessions.retain(|ip, _| {
                live.contains(ip)
                    || sessions.is_waiting(ip, now)
                    || seen.get(ip).is_some_and(|t| now.saturating_duration_since(*t) < GRX_KEEP)
            });
            let kept = &self.grx_sessions;
            self.grx_seen.retain(|ip, _| kept.contains_key(ip));
        }
    }

    /// How many GRX handshake states are resident (test/diagnostic hook).
    pub fn grx_session_count(&self) -> usize {
        self.grx_sessions.len()
    }

    /// A snapshot for the status surface / tray. Cheap to build; call at UI rate,
    /// never per packet.
    pub fn telemetry(&self) -> Telemetry {
        Telemetry {
            sessions: self.sessions.count(),
            packets_ok: self.packets_ok,
            packets_stale: self.packets_stale,
            packets_rejected: self.packets_rejected,
            pad_writes: self.pad_writes,
            grx_ok: self.grx_ok,
            grx_dropped: self.grx_dropped,
            grx_established: self.grx_sessions.values().filter(|s| s.established).count(),
            clients: self.sessions.keys().cloned().collect(),
            gaps_50: self.gaps_50,
            gaps_100: self.gaps_100,
            gaps_250: self.gaps_250,
            max_gap_ms: self.max_gap_ms,
            merged_presses: self.merged_presses,
            held_releases: self.held_releases,
            neutralized: self.neutralized,
        }
    }
}

/// Convenience: the IP string used as a session key.
pub fn session_key(addr: &SocketAddr) -> String {
    match addr.ip() {
        IpAddr::V4(v4) => v4.to_string(),
        IpAddr::V6(v6) => v6.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;
    use crate::wire::Packet;

    fn pkt(ts: u64, buttons: u16, token: u32) -> Vec<u8> {
        Packet {
            ts,
            buttons,
            lt: 0,
            rt: 0,
            ls_x: 128,
            ls_y: 128,
            rs_x: 128,
            rs_y: 128,
            auth_token: token,
        }
        .encode()
        .to_vec()
    }

    fn server() -> Server<NullSink> {
        Server::new(
            NullSink::default(),
            AuthConfig {
                expected_hash: 0xABCD_1234,
                tether_subnets: vec!["10.66.39".to_string()],
            },
        )
    }

    fn from(ip: &str) -> SocketAddr {
        format!("{ip}:5000").parse().unwrap()
    }

    /// Only this PC itself and a phone's own cable. Never an address on a real network: the same Wi-Fi, the next part
    /// of a campus network, a network the PC joined after the server started.
    #[test]
    fn only_this_pc_and_a_phones_cable_need_no_key() {
        let subs = vec!["10.66.39".to_string()];
        assert!(needs_no_key("127.0.0.1", &subs));
        assert!(needs_no_key("10.66.39.130", &subs));
        for ip in ["192.168.1.55", "192.168.43.7", "10.66.40.130", "10.0.9.5", "172.20.10.2", "8.8.8.8", ""] {
            assert!(!needs_no_key(ip, &subs), "\"{ip}\" must need the pairing key");
        }
        assert!(!needs_no_key("10.66.39.130", &[]), "no cable plugged in");
    }

    #[test]
    fn valid_frame_acks_and_writes_pad() {
        let mut s = server();
        let r = s.handle_frame(&pkt(100, 0x0001, 0xABCD_1234), from("192.168.1.55"), Instant::now());
        assert!(r.ack.is_some(), "a good frame must be ACKed");
        assert_eq!(&r.ack.unwrap()[0..3], b"ACK");
        assert_eq!(s.sink.writes, 1);
        assert_eq!(s.sessions.count(), 1);
    }

    #[test]
    fn bad_token_on_lan_is_rejected_silently() {
        let mut s = server();
        // No key, or a wrong one, from the PC's own network or from any other (the way in until 2.4.2). Both ways
        // frames come in: one at a time and as a received pile.
        let mut tries = 0;
        for ip in ["192.168.1.55", "10.0.9.5"] {
            for token in [0, 0xDEAD_BEEF] {
                let f = pkt(1, 0, token);
                let one = s.handle_frame(&f, from(ip), Instant::now());
                let pile = s.handle_batch(&[&f], from(ip), Instant::now());
                assert!(one.ack.is_none() && pile.ack.is_none(), "rejected frame must not be ACKed");
                tries += 2;
            }
        }
        assert_eq!(s.sessions.count(), 0, "no pad for an unauthenticated source");
        assert_eq!(s.packets_rejected, tries);
        assert_eq!(s.sink.writes, 0);
    }

    #[test]
    fn keyless_token_zero_accepted_over_usb_tether() {
        let mut s = server();
        let r = s.handle_frame(&pkt(1, 0, 0), from("10.66.39.130"), Instant::now());
        assert!(r.ack.is_some(), "keyless USB-tether pairing must work");
        assert_eq!(s.sessions.count(), 1);
    }

    /// A phone that holds still repeats the same frame. If the driver refused the one with "button up" in it, the
    /// repeat has to go through, or the button stays pressed in the game until the player touches something else.
    #[test]
    fn a_refused_report_is_written_again_with_the_next_frame() {
        let (mut s, a, t0) = (server(), from("192.168.1.55"), Instant::now());
        s.handle_frame(&pkt(1, 0x0001, 0xABCD_1234), a, t0);
        s.sink.fail_write = true;
        s.handle_frame(&pkt(2, 0, 0xABCD_1234), a, t0 + ms(100));
        assert_eq!((s.sink.writes, s.pad_writes), (1, 1), "refused, so not counted");
        assert_eq!(s.sink.last.map(|p| p.buttons), Some(0x0001), "the pad still shows the button");
        s.sink.fail_write = false;
        s.handle_frame(&pkt(3, 0, 0xABCD_1234), a, t0 + ms(110));
        assert_eq!(s.packets_ok, 3);
        assert_eq!(s.sink.last.map(|p| p.buttons), Some(0), "nothing changed on the phone, and still written");
        s.handle_frame(&pkt(4, 0, 0xABCD_1234), a, t0 + ms(120));
        assert_eq!((s.sink.writes, s.pad_writes), (2, 2), "once accepted, not again");
    }

    /// The same for a "button up" that was held back for `MIN_PRESS` and is written by the timer.
    #[test]
    fn a_refused_held_back_release_is_written_again() {
        let (mut s, a, t0) = (server(), from("192.168.1.55"), Instant::now());
        s.handle_batch(&[&pkt(1, 0x0001, 0xABCD_1234)], a, t0);
        s.handle_batch(&[&pkt(2, 0, 0xABCD_1234)], a, t0 + ms(1));
        assert_eq!(s.sink.last.map(|p| p.buttons), Some(0x0001), "too soon after the press: held back");
        let due = s.next_due().expect("a release is waiting");
        s.sink.fail_write = true;
        s.flush_due(due);
        s.sink.fail_write = false;
        assert_eq!(s.sink.last.map(|p| p.buttons), Some(0x0001));
        s.handle_batch(&[&pkt(3, 0, 0xABCD_1234)], a, due + ms(5));
        assert_eq!(s.sink.last.map(|p| p.buttons), Some(0));
    }

    #[test]
    fn stale_frame_is_dropped_and_not_acked() {
        let mut s = server();
        let a = from("192.168.1.55");
        let now = Instant::now();
        assert!(s.handle_frame(&pkt(1000, 0, 0xABCD_1234), a, now).ack.is_some());
        let r = s.handle_frame(&pkt(999, 0, 0xABCD_1234), a, now);
        assert!(r.ack.is_none(), "stale frame must not be ACKed (would poison RTT)");
        assert_eq!(s.packets_stale, 1);
    }

    #[test]
    fn identical_reports_are_deduped_but_still_acked() {
        let mut s = server();
        let a = from("192.168.1.55");
        let now = Instant::now();
        s.handle_frame(&pkt(1, 0x0001, 0xABCD_1234), a, now);
        s.handle_frame(&pkt(2, 0x0001, 0xABCD_1234), a, now); // same inputs, newer ts
        assert_eq!(s.sink.writes, 1, "unchanged report must not re-write the pad");
        let r = s.handle_frame(&pkt(3, 0x0001, 0xABCD_1234), a, now + Duration::from_millis(100));
        assert!(r.ack.is_some(), "deduped frames are still ACKed (keeps RTT/liveness alive)");
    }

    /// The cause of "laggy, then fine again" (1 Jan 2027): an answer to every frame.
    #[test]
    fn a_stream_is_answered_ten_times_a_second_and_every_frame_still_reaches_the_pad() {
        let mut s = server();
        let (a, b) = (from("192.168.1.55"), from("192.168.1.56"));
        let t0 = Instant::now();
        let (mut acks, mut longest, mut last) = (0, 0, 0);
        for ms in (0..3000u64).step_by(5) {
            let now = t0 + Duration::from_millis(ms);
            let ts = 1_000_000_000 + ms * 1_000_000;
            let r = s.handle_frame(&pkt(ts, (ms / 5 % 2) as u16, 0xABCD_1234), a, now);
            if ms == 0 {
                assert!(r.ack.is_some(), "the first frame is answered at once: it is how a phone finds the PC");
            }
            if let Some(x) = r.ack {
                assert_eq!(x[3..11], ts.to_le_bytes(), "it names the newest frame, so the phone's delay number stays true");
                acks += 1;
                longest = longest.max(ms - last);
                last = ms;
            }
            if ms == 1000 {
                assert!(s.handle_frame(&pkt(77, 0, 0xABCD_1234), b, now).ack.is_some(), "a second phone has its own pace");
            }
        }
        assert_eq!((acks, longest), (30, 100));
        assert_eq!(s.packets_ok, 601);
    }

    #[test]
    fn rumble_repeats_are_paced_but_start_stronger_and_stop_are_not() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        let mut ts = 0;
        let mut at = |s: &mut Server<NullSink>, ms: u64, v: (u8, u8)| {
            ts += 1;
            s.sink.rumble_value = v;
            s.handle_frame(&pkt(ts, 0, 0xABCD_1234), a, t0 + Duration::from_millis(ms)).rmb
        };
        assert!(at(&mut s, 0, (40, 0)).is_some(), "start");
        assert!(at(&mut s, 5, (40, 0)).is_none(), "repeat too early");
        assert!(at(&mut s, 10, (255, 0)).is_some(), "a crash over a humming engine");
        assert!(at(&mut s, 90, (255, 0)).is_none());
        assert!(at(&mut s, 110, (255, 0)).is_some(), "repeated before the phone's pulse has ended");
        assert_eq!(at(&mut s, 115, (0, 0)), Some(rmb_frame(0, 0)), "stop");
        assert!(at(&mut s, 120, (0, 0)).is_none());
        assert!(at(&mut s, 125, (40, 0)).is_some(), "the next start does not wait either");
    }

    #[test]
    fn rumble_is_returned_and_stops_with_one_zero_frame() {
        let mut s = server();
        let a = from("192.168.1.55");
        let now = Instant::now();
        s.sink.rumble_value = (200, 40);
        let r = s.handle_frame(&pkt(1, 0, 0xABCD_1234), a, now);
        assert_eq!(r.rmb, Some(rmb_frame(200, 40)));

        s.sink.rumble_value = (0, 0);
        let r = s.handle_frame(&pkt(2, 0, 0xABCD_1234), a, now);
        assert_eq!(r.rmb, Some(rmb_frame(0, 0)), "one final zero stops the motor");
        let r = s.handle_frame(&pkt(3, 0, 0xABCD_1234), a, now);
        assert_eq!(r.rmb, None, "then silence");
    }

    #[test]
    fn wrong_length_frames_ignored() {
        let mut s = server();
        let a = from("192.168.1.55");
        let now = Instant::now();
        assert_eq!(s.handle_frame(&[], a, now), Replies::default());
        assert_eq!(s.handle_frame(&[0u8; 19], a, now), Replies::default());
        assert_eq!(s.handle_frame(&[0u8; 41], a, now), Replies::default(), "GRX frames never go through handle_frame");
        assert_eq!(s.sessions.count(), 0);
    }

    /// GRX state must not accumulate for phones that have gone away, or the
    /// handshake map grows for the whole life of the process.
    #[test]
    fn grx_sessions_are_evicted_when_their_pad_session_dies() {
        use std::time::Duration;
        let mut s = server();
        s.grx_psk = Some([0x11; 32]);
        let a = from("192.168.1.55");
        let t0 = Instant::now();

        // A HELLO creates GRX state even before a pad session exists.
        let mut hello = vec![crate::grx::T_HELLO];
        hello.extend_from_slice(&[7u8; 32]);
        hello.extend_from_slice(&(crate::grx::GRX_LTID.len() as u32).to_le_bytes());
        hello.extend_from_slice(crate::grx::GRX_LTID);
        s.handle_datagram(&hello, a, t0);
        assert_eq!(s.grx_session_count(), 1, "handshake created GRX state");

        // No pad session for that IP -> the idle tick must evict it.
        s.idle_tick(t0 + Duration::from_millis(100));
        assert_eq!(s.grx_session_count(), 0, "orphaned GRX state must be evicted");
    }

    #[test]
    fn telemetry_reports_live_state() {
        let mut s = server();
        let now = Instant::now();
        s.handle_frame(&pkt(1, 0x0001, 0xABCD_1234), from("192.168.1.55"), now);
        let t = s.telemetry();
        assert_eq!(t.sessions, 1);
        assert_eq!(t.packets_ok, 1);
        assert_eq!(t.pad_writes, 1);
        assert_eq!(t.clients, vec!["192.168.1.55".to_string()]);
    }

    #[test]
    fn pad_creation_failure_means_no_session_and_no_ack() {
        // If ViGEm cannot give us a pad, the phone must NOT be told it is
        // connected — otherwise it shows a live link while driving nothing.
        let mut s = server();
        s.sink.fail_acquire = true;
        let r = s.handle_frame(&pkt(1, 0x0001, 0xABCD_1234), from("192.168.1.55"), Instant::now());
        assert!(r.ack.is_none(), "must not ACK when no pad could be created");
        assert_eq!(s.sessions.count(), 0, "failed session must not linger");
        assert_eq!(s.sink.writes, 0);
    }

    #[test]
    fn pad_acquired_once_per_session_not_per_packet() {
        let mut s = server();
        let a = from("192.168.1.55");
        let now = Instant::now();
        for i in 1..=5 {
            s.handle_frame(&pkt(i, 0x0001, 0xABCD_1234), a, now);
        }
        assert_eq!(s.sink.acquired, 1, "pad must be created once, not per packet");
    }

    #[test]
    fn player_names_attach_to_their_phone_in_slot_order() {
        let mut s = server();
        let t0 = Instant::now();
        // Two phones start playing.
        s.handle_frame(&pkt(1, 0, 0xABCD_1234), from("10.9.0.2"), t0);
        s.handle_frame(&pkt(1, 0, 0xABCD_1234), from("10.9.0.3"), t0);
        // The second one sends its name; the first never does.
        s.set_player_name("10.9.0.3", "Akhil".into(), t0);
        let rows = s.players();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].slot, 0);
        assert_eq!(rows[0].name, None, "a phone that sent no name has none");
        assert_eq!(rows[1].name.as_deref(), Some("Akhil"));
        // A name that arrives before the phone has a pad is kept and shows once it does.
        s.set_player_name("10.9.0.4", "Guest".into(), t0);
        s.handle_frame(&pkt(1, 0, 0xABCD_1234), from("10.9.0.4"), t0);
        assert_eq!(s.players()[2].name.as_deref(), Some("Guest"));
    }

    #[test]
    fn player_names_are_forgotten_when_not_repeated() {
        let mut s = server();
        let t0 = Instant::now();
        s.set_player_name("10.9.0.9", "Old".into(), t0);
        s.idle_tick(t0 + NAME_KEEP + std::time::Duration::from_secs(1));
        s.handle_frame(&pkt(1, 0, 0xABCD_1234), from("10.9.0.9"), t0 + NAME_KEEP + std::time::Duration::from_secs(1));
        assert_eq!(s.players()[0].name, None);
    }

    #[test]
    fn player_name_memory_is_bounded() {
        let mut s = server();
        let t0 = Instant::now();
        for i in 0..40u64 {
            s.set_player_name(&format!("10.9.1.{i}"), format!("P{i}"), t0 + std::time::Duration::from_millis(i));
        }
        assert!(s.names.len() <= MAX_NAMES);
        assert!(s.names.contains_key("10.9.1.39"), "the newest is kept");
    }

    #[test]
    fn fifth_device_gets_no_pad_and_no_ack() {
        let mut s = server();
        let now = Instant::now();
        for i in 1..=crate::wire::MAX_PADS {
            let a = from(&format!("192.168.1.{}", 100 + i));
            assert!(s.handle_frame(&pkt(1, 0, 0xABCD_1234), a, now).ack.is_some());
        }
        let fifth = from("192.168.1.200");
        let r = s.handle_frame(&pkt(1, 0, 0xABCD_1234), fifth, now);
        assert!(r.ack.is_none(), "5th device must look unconnected, not silently dead");
        assert_eq!(s.sessions.count(), crate::wire::MAX_PADS);
    }

    #[test]
    fn idle_tick_neutralizes_then_releases_pad() {
        use std::time::Duration;
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&pkt(1, 0x0001, 0xABCD_1234), a, t0);

        s.idle_tick(t0 + Duration::from_millis(800));
        assert_eq!(s.sink.neutralized, 1, "quiet pad must be reset (anti-stuck)");
        assert_eq!(s.sink.released, 0);

        s.idle_tick(t0 + Duration::from_millis(3100));
        assert_eq!(s.sink.released, 1, "long-silent pad must be freed");
        assert_eq!(s.sessions.count(), 0);
    }

    // ── 2.1.4: piles, ordering and the minimum press (added 2026-10-05) ──────

    fn frame(ts: u64, buttons: u16, lt: u8) -> Vec<u8> {
        Packet {
            ts,
            buttons,
            lt,
            rt: 0,
            ls_x: 128,
            ls_y: 128,
            rs_x: 128,
            rs_y: 128,
            auth_token: 0xABCD_1234,
        }
        .encode()
        .to_vec()
    }

    fn ms(n: u64) -> std::time::Duration {
        std::time::Duration::from_millis(n)
    }

    /// THE Wi-Fi bug: a tap whose press and release arrive in one pile used to
    /// leave only the release, so the game never saw the press.
    #[test]
    fn tap_inside_one_pile_still_reaches_the_pad() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0, 0), a, t0); // session up, nothing held
        let (p, r) = (frame(10, 0x1000, 0), frame(20, 0, 0));
        let rep = s.handle_batch(&[&p[..], &r[..]], a, t0 + ms(100));
        assert_eq!(s.sink.last.unwrap().buttons, 0x1000, "the press must be written");
        assert_eq!(s.merged_presses, 1);
        assert_eq!(rep.ack.unwrap(), ack_frame(20), "one ACK, for the newest frame");
        assert_eq!(s.next_due(), Some(t0 + ms(100) + crate::session::MIN_PRESS));

        s.flush_due(t0 + ms(110));
        assert_eq!(s.sink.last.unwrap().buttons, 0x1000, "not before 20 ms");
        s.flush_due(t0 + ms(121));
        assert_eq!(s.sink.last.unwrap().buttons, 0, "then the real release");
        assert_eq!(s.next_due(), None);
    }

    /// The newest frame is chosen by timestamp, not by arrival order. Before,
    /// a reordered pile could keep an old frame and drop the new one.
    #[test]
    fn newest_by_timestamp_wins_over_arrival_order() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        let (newer, older) = (frame(20, 0x0001, 200), frame(10, 0x0001, 50));
        let rep = s.handle_batch(&[&newer[..], &older[..]], a, t0);
        assert_eq!(s.sink.last.unwrap().lt, 200, "the newest state is applied");
        assert_eq!(rep.ack.unwrap(), ack_frame(20));
        assert_eq!(s.packets_stale, 0, "same-pile frames are not stale");
        // Something older than the pile is still stale afterwards.
        assert!(s.handle_frame(&frame(15, 0, 0), a, t0 + ms(5)).ack.is_none());
    }

    #[test]
    fn equal_timestamps_take_the_later_arrival() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0, 0), a, t0);
        let (p, r) = (frame(10, 0x1000, 0), frame(10, 0, 0));
        s.handle_batch(&[&p[..], &r[..]], a, t0 + ms(100));
        assert_eq!(s.sink.last.unwrap().buttons, 0x1000, "press shown first");
        s.flush_due(t0 + ms(121));
        assert_eq!(s.sink.last.unwrap().buttons, 0, "the later arrival is the state");
    }

    #[test]
    fn release_5ms_after_press_waits_until_20ms() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0x0010, 0), a, t0);
        s.handle_frame(&frame(2, 0, 0), a, t0 + ms(5));
        assert_eq!(s.sink.last.unwrap().buttons, 0x0010, "still held at 5 ms");
        assert_eq!(s.held_releases, 1);
        s.handle_frame(&frame(3, 0, 0), a, t0 + ms(12));
        assert_eq!(s.packets_ok, 3);
        assert_eq!(s.sink.last.unwrap().buttons, 0x0010, "still held at 12 ms");
        s.flush_due(t0 + ms(20));
        assert_eq!(s.sink.last.unwrap().buttons, 0, "released at 20 ms");
    }

    #[test]
    fn normal_press_length_is_not_delayed() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0x0010, 0), a, t0);
        s.handle_frame(&frame(2, 0, 0), a, t0 + ms(80));
        assert_eq!(s.sink.last.unwrap().buttons, 0, "an 80 ms press releases at once");
        assert_eq!(s.held_releases, 0);
        assert_eq!(s.next_due(), None);
    }

    #[test]
    fn triggers_are_never_delayed() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0, 255), a, t0);
        s.handle_frame(&frame(2, 0, 0), a, t0 + ms(2));
        assert_eq!(s.sink.last.unwrap().lt, 0, "a trigger follows the phone exactly");
        assert_eq!(s.next_due(), None);
    }

    #[test]
    fn other_input_still_flows_while_a_release_is_held() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0x0010, 0), a, t0);
        s.handle_frame(&frame(2, 0, 180), a, t0 + ms(4));
        let last = s.sink.last.unwrap();
        assert_eq!((last.buttons, last.lt), (0x0010, 180), "button held, trigger live");
    }

    #[test]
    fn neutral_reset_cancels_a_held_release() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0x0010, 0), a, t0);
        s.handle_frame(&frame(2, 0, 0), a, t0 + ms(5));
        assert!(s.next_due().is_some());
        s.idle_tick(t0 + ms(800));
        assert_eq!(s.next_due(), None, "nothing may be written after the reset");
        assert_eq!(s.neutralized, 1);
        let writes = s.sink.writes;
        s.flush_due(t0 + ms(900));
        assert_eq!(s.sink.writes, writes);
    }

    #[test]
    fn usb_websocket_path_is_unchanged() {
        let mut s = server();
        let t0 = Instant::now();
        s.handle_ws_frame("usb:1", t0, &frame(1, 0x0010, 0), t0);
        s.handle_ws_frame("usb:1", t0, &frame(2, 0, 0), t0 + ms(1));
        assert_eq!(s.sink.last.unwrap().buttons, 0, "no hold on the cable path");
        assert_eq!(s.next_due(), None);
    }

    // ── The same phone on another connection (session.rs, `who_is`) ─────────
    /// A phone that was started 28 hours ago.
    const PHONE: u64 = 100_000 * 1_000_000_000;

    #[test]
    fn a_phone_that_moves_takes_its_pad_and_name_along() {
        let mut s = server();
        let t0 = Instant::now();
        s.handle_frame(&frame(PHONE, 0, 0), from("192.168.1.55"), t0);
        s.set_player_name("192.168.1.55", "Ravi".into(), t0);
        let r = s.handle_frame(&frame(PHONE + 200_000_000, 0x0010, 0), from("10.66.39.130"), t0 + ms(200));
        assert!(r.ack.is_some());
        assert_eq!((s.sink.acquired, s.sink.released), (1, 0), "no second pad for Windows");
        assert_eq!(s.sink.last.unwrap().buttons, 0x0010, "the first press on the new connection counts");
        let p = s.players();
        assert_eq!(p.len(), 1);
        assert_eq!((p[0].slot, p[0].name.as_deref(), p[0].usb), (0, Some("Ravi"), true));
    }

    #[test]
    fn a_phone_we_are_not_sure_about_gets_no_answer_and_no_pad() {
        let mut s = server();
        let t0 = Instant::now();
        s.handle_frame(&frame(PHONE, 0, 0), from("192.168.1.55"), t0);
        let writes = s.sink.writes;
        let r = s.handle_frame(&frame(PHONE + 40_000_000, 0x0010, 0), from("10.66.39.130"), t0 + ms(40));
        assert_eq!(r, Replies::default());
        assert_eq!((s.sink.acquired, s.sink.writes, s.sessions.count()), (1, writes, 1));
    }

    /// The phone's side of the encryption: the handshake from address `a`, then the sealer for its frames.
    fn encrypted_phone(s: &mut Server<NullSink>, a: SocketAddr, now: Instant) -> crate::grx::GrxSender {
        use crate::grx::*;
        let psk = s.grx_psk.unwrap();
        let eph = new_ephemeral().unwrap();
        let mut hello = vec![T_HELLO];
        hello.extend_from_slice(&x25519_dalek::PublicKey::from(&eph).to_bytes());
        hello.extend_from_slice(&(GRX_LTID.len() as u32).to_le_bytes());
        hello.extend_from_slice(GRX_LTID);
        let reply = s.handle_datagram(&hello, a, now).hs.expect("a SERVER_HELLO");
        let server_pub: [u8; 32] = reply[1..33].try_into().unwrap();
        let keys = handshake(&eph, &server_pub, &psk, GRX_LTID, true);
        let mut confirm = vec![T_CONFIRM];
        confirm.extend_from_slice(&confirm_tag(&keys.confirm, &keys.transcript, ROLE_CLIENT));
        s.handle_datagram(&confirm, a, now);
        GrxSender::new(&keys.c2s, DIR_C2S)
    }

    /// The phone changes its Wi-Fi and goes on sealing with the same keys from its new address.
    #[test]
    fn an_encrypted_phone_plays_on_at_a_new_address() {
        let mut s = server();
        s.grx_psk = Some([0x11; 32]);
        let (home, home_5g, other) = (from("192.168.1.55"), from("192.168.1.77"), from("192.168.1.56"));
        let t0 = Instant::now();
        let at = |n: u64| PHONE + n * 1_000_000;
        let mut a = encrypted_phone(&mut s, home, t0);
        let mut b = encrypted_phone(&mut s, other, t0);
        let first = a.seal(&frame(at(0), 0, 0)).unwrap();
        assert!(s.handle_datagram(&first, home, t0).ack.is_some());
        assert!(s.handle_datagram(&b.seal(&frame(5 * PHONE, 0, 0)).unwrap(), other, t0).ack.is_some());
        assert_eq!(s.sink.acquired, 2);

        let sealed = a.seal(&frame(at(1500), 0x1000, 0)).unwrap();
        assert!(s.handle_datagram(&sealed, home_5g, t0 + ms(1500)).ack.is_some(), "answered at once");
        assert_eq!((s.sink.acquired, s.sessions.count()), (2, 2), "the same pad");
        assert_eq!(s.sessions.get("192.168.1.77").unwrap().slot, 0, "the same player");
        s.idle_tick(t0 + ms(1600));
        assert!(s.handle_datagram(&a.seal(&frame(at(1700), 0, 0)).unwrap(), home_5g, t0 + ms(1700)).ack.is_some());

        // Neither a recorded frame nor rubbish from somewhere else moves anything.
        let mut forged = sealed.clone();
        forged[20] ^= 1;
        for d in [&first, &sealed, &forged] {
            let r = s.handle_datagram(d, from("192.168.1.99"), t0 + ms(1800));
            assert!(r.ack.is_none());
        }
        assert!(s.handle_datagram(&b.seal(&frame(5 * PHONE + 1_800_000_000, 0, 0)).unwrap(), other, t0 + ms(1800)).ack.is_some());
        assert_eq!((s.sink.acquired, s.sessions.count(), s.grx_session_count()), (2, 2, 2));

        // Longer away than a pad is kept: a new pad, but no new handshake needed.
        s.idle_tick(t0 + ms(2300));
        s.idle_tick(t0 + ms(6000));
        assert_eq!(s.sessions.count(), 0);
        let back = a.seal(&frame(at(6500), 0, 0)).unwrap();
        assert!(s.handle_datagram(&back, home, t0 + ms(6500)).ack.is_some());
        assert_eq!(s.sessions.get("192.168.1.55").unwrap().slot, 0);
    }

    /// The once-a-second clean-up must not throw away the keys of a phone that is just waiting for its pad: every
    /// later frame of it would be unreadable.
    #[test]
    fn a_waiting_phone_keeps_its_encryption_keys() {
        let mut s = server();
        s.grx_psk = Some([0x11; 32]);
        let (wifi, cable) = (from("192.168.1.55"), from("10.66.39.130"));
        let t0 = Instant::now();
        s.handle_frame(&frame(PHONE, 0, 0), cable, t0);
        let mut hello = vec![crate::grx::T_HELLO];
        hello.extend_from_slice(&[7u8; 32]);
        hello.extend_from_slice(&(crate::grx::GRX_LTID.len() as u32).to_le_bytes());
        hello.extend_from_slice(crate::grx::GRX_LTID);
        s.handle_datagram(&hello, wifi, t0 + ms(20));
        s.handle_frame(&frame(PHONE + 30_000_000, 0, 0), wifi, t0 + ms(30)); // heard on the cable 30 ms ago: wait
        assert_eq!(s.sessions.count(), 1);
        s.idle_tick(t0 + ms(40));
        assert_eq!(s.grx_session_count(), 1, "kept while it waits");
        s.idle_tick(t0 + ms(1500));
        assert_eq!(s.grx_session_count(), 0, "gone once nothing more came");
    }

    #[test]
    fn going_to_usb_debugging_keeps_the_pad() {
        let mut s = server();
        let t0 = Instant::now();
        s.handle_frame(&frame(PHONE, 0, 0), from("192.168.1.55"), t0);
        s.set_player_name("192.168.1.55", "Ravi".into(), t0);
        let r = s.handle_ws_frame("usb:1", t0 + ms(690), &frame(1_766_000_000_000, 0x0010, 0), t0 + ms(700));
        assert!(r.ack.is_some());
        assert_eq!((s.sink.acquired, s.sink.released), (1, 0));
        let p = s.players();
        assert_eq!(p.len(), 1);
        assert_eq!((p[0].slot, p[0].name.as_deref(), p[0].usb), (0, None, true));
    }

    #[test]
    fn wifi_gaps_are_counted() {
        let mut s = server();
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        s.handle_frame(&frame(1, 0, 0), a, t0);
        s.handle_frame(&frame(2, 0, 0), a, t0 + ms(30));
        s.handle_frame(&frame(3, 0, 0), a, t0 + ms(150));
        assert_eq!((s.gaps_50, s.gaps_100, s.gaps_250), (1, 1, 0));
        assert_eq!(s.max_gap_ms, 120);
    }

    /// Back from recents: the pad was dropped after 3 s of silence, but the
    /// phone's GRX keys must survive so its encrypted frames still decrypt.
    #[test]
    fn grx_keys_outlive_a_dropped_pad_for_a_while() {
        let mut s = server();
        s.grx_psk = Some([0x11; 32]);
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        let mut hello = vec![crate::grx::T_HELLO];
        hello.extend_from_slice(&[7u8; 32]);
        hello.extend_from_slice(&(crate::grx::GRX_LTID.len() as u32).to_le_bytes());
        hello.extend_from_slice(crate::grx::GRX_LTID);
        s.handle_datagram(&hello, a, t0);
        s.handle_frame(&frame(1, 0, 0), a, t0); // a live pad session
        s.idle_tick(t0 + ms(100));
        assert_eq!(s.grx_session_count(), 1);
        s.idle_tick(t0 + ms(3200)); // pad dropped (3 s of silence)
        assert_eq!(s.sessions.count(), 0);
        assert_eq!(s.grx_session_count(), 1, "keys kept after the pad is dropped");
        s.idle_tick(t0 + GRX_KEEP + ms(5000));
        assert_eq!(s.grx_session_count(), 0, "but not forever");
    }

    /// A phone returning after its pad was dropped may start a FRESH session;
    /// while its pad is live, a HELLO is still ignored (anti-spoof).
    #[test]
    fn hello_replaces_an_established_session_only_when_the_pad_is_gone() {
        let mut s = server();
        s.grx_psk = Some([0x11; 32]);
        let a = from("192.168.1.55");
        let t0 = Instant::now();
        let hello = |b: u8| {
            let mut h = vec![crate::grx::T_HELLO];
            h.extend_from_slice(&[b; 32]);
            h.extend_from_slice(&(crate::grx::GRX_LTID.len() as u32).to_le_bytes());
            h.extend_from_slice(crate::grx::GRX_LTID);
            h
        };
        assert!(s.handle_datagram(&hello(7), a, t0).hs.is_some());
        s.grx_sessions.get_mut("192.168.1.55").unwrap().established = true;
        s.handle_frame(&frame(1, 0, 0), a, t0); // live pad
        assert!(s.handle_datagram(&hello(8), a, t0).hs.is_none(), "live pad: HELLO ignored");
        s.idle_tick(t0 + ms(3200)); // pad dropped, keys kept
        assert!(s.handle_datagram(&hello(9), a, t0 + ms(3300)).hs.is_some(), "pad gone: fresh session");
    }
}
