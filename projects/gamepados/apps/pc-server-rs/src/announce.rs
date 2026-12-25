//! The PC introduces itself to every device on its Wi-Fi (added 2026-12-09, 2.3.0; one call at a time since 2.4.2).
//!
//! ## Why (measured on the owner's PC and phones, 2026-12-09)
//!
//! Before a phone can send anything to the PC it must learn the PC's hardware address, so it shouts
//! "who has 192.168.1.40?" to the whole network (an ARP request, a broadcast). Many PC Wi-Fi cards sleep
//! through broadcasts to save power — the owner's Realtek RTL8852BE ("Leisure Power Save") never answered
//! them. The phone then reports "No route to host" and the app says "PC not answering", although the PC
//! and the server are fine and other phones (which learned the PC earlier) keep working. That was
//! "my father's phone never found the PC" and "GamepadOS connects after two or three tries".
//!
//! The cure works the other way round: a phone that is asked "who has <you>?" stores the asker's address.
//! After switching a phone's Wi-Fi off and on, 3 of 3 connections failed; after one such call from the PC
//! 3 of 3 succeeded at once.
//!
//! ## Never many calls at once (2.4.2, measured 2026-12-25)
//!
//! Until 2.4.1 a round asked 64 addresses at the same instant, once a second for 12 s, then paused (10 s, or 60 s
//! with a phone connected), and a running round went on when a phone connected. The access point has to repeat every
//! call to all devices, one by one, and holds everything else meanwhile: in the 25 ms after each burst the router's
//! answers took 17 ms instead of 3, some up to 190 ms. A player felt it as "laggy at the start of the connection,
//! then very good, then laggy again".
//!
//! Now it is one address at a time, with a pause after each (`Pace`):
//!   * nobody connected: one every 100 ms (a home network in about 25 s; the first time in about 10 s)
//!   * a phone connected: nothing for the first 15 s, then one a second
//!   * a phone just left: it may be back in a moment, so the slow pace stays for 30 s
//!
//! Windows repeats an unanswered call by itself, and it sends the repeats of ALL addresses together, twice, a second
//! apart. So an even spread alone is not enough: there must also be few open calls while someone plays.
//!
//! ## What one call is
//!
//! A 1-byte UDP packet to the discard port. Windows does the rest, depending on what it knows about the address
//! (`action_for`):
//!   * **nothing**: it has to ask "who has …?" first. This is the introduction; the packet itself is dropped.
//!   * **known, but not confirmed lately** (Stale): it re-checks the device directly, which introduces the PC again.
//!   * **confirmed recently** (Reachable, Delay, Probe) or fixed: no call at all.
//!
//! An entry that works is never removed. (`ResolveIpNetEntry2`, used until 2.4.1, first deletes the entry; measured
//! 2026-12-09, getting a live phone back can take 4 s, and meanwhile the PC cannot send to it.)
//!
//! Devices that were here in the last day and are gone (a phone whose Wi-Fi dropped, or that was out all day) take
//! every second turn, so a returning phone knows the PC again within seconds, also while another one plays.
//!
//! Never in dry-run (the automated test mode), never off Windows. No admin rights needed.

use std::net::Ipv4Addr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

/// Between two calls while no phone is connected: someone may be trying to connect right now.
const EVERY_IDLE: Duration = Duration::from_millis(100);
/// The first time over the network, after the start or after joining another network.
const EVERY_FIRST: Duration = Duration::from_millis(40);
/// While a phone is connected (gaming or streaming).
const EVERY_BUSY: Duration = Duration::from_secs(1);
/// A new connection gets the Wi-Fi for itself this long.
const QUIET_START: Duration = Duration::from_secs(15);
/// After the last phone left, stay at `EVERY_BUSY` this long.
const STAY_SLOW: Duration = Duration::from_secs(30);
/// Windows is still repeating the last call to an address for about 2 s: asking again earlier does nothing.
const ASK_AGAIN: Duration = Duration::from_secs(3);
/// How long a device that is gone gets the extra turns, and for how many devices.
const REMEMBER: Duration = Duration::from_secs(24 * 60 * 60);
const MAX_KNOWN: usize = 16;
/// How often the list of network adapters is read again.
const READ_ADAPTERS: Duration = Duration::from_secs(10);

static PHONES_CONNECTED: AtomicBool = AtomicBool::new(false);

/// Called from the receive loop's idle tick with "is any GamepadOS phone connected" (main.rs, next to the Wi-Fi
/// tuner). A live CamOS stream counts too (checked here).
pub fn set_phones_connected(on: bool) {
    PHONES_CONNECTED.store(on, Ordering::Relaxed);
}

fn busy() -> bool {
    PHONES_CONNECTED.load(Ordering::Relaxed) || crate::camera::stream::status().live
}

/// When the next call may go out. Pure: the caller passes the time.
#[derive(Debug, Default)]
struct Pace {
    /// A phone is connected since then.
    busy_since: Option<Instant>,
    slow_until: Option<Instant>,
    last_call: Option<Instant>,
}

impl Pace {
    /// How long to wait before the next call; zero = now. `first`: this network was not covered once yet.
    fn wait(&mut self, busy: bool, first: bool, now: Instant) -> Duration {
        if busy {
            self.busy_since.get_or_insert(now);
            self.slow_until = Some(now + STAY_SLOW);
        } else {
            self.busy_since = None;
        }
        let every = match self.slow_until {
            Some(t) if now < t => EVERY_BUSY,
            _ if first => EVERY_FIRST,
            _ => EVERY_IDLE,
        };
        let quiet_until = self.busy_since.map_or(now, |t| t + QUIET_START);
        let next = self.last_call.map_or(now, |t| t + every).max(quiet_until);
        next.saturating_duration_since(now)
    }

    fn called(&mut self, now: Instant) {
        self.last_call = Some(now);
    }
}

/// Windows `NL_NEIGHBOR_STATE`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Neighbour {
    Unreachable,
    Incomplete,
    Probe,
    Delay,
    Stale,
    Reachable,
    Permanent,
}

impl Neighbour {
    pub fn from_raw(v: u32) -> Neighbour {
        match v {
            1 => Neighbour::Incomplete,
            2 => Neighbour::Probe,
            3 => Neighbour::Delay,
            4 => Neighbour::Stale,
            5 => Neighbour::Reachable,
            6 => Neighbour::Permanent,
            _ => Neighbour::Unreachable,
        }
    }
}

/// What to do about one address.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    /// Unknown to Windows: the call makes it ask the whole network "who has …?".
    Introduce,
    /// Known but unconfirmed: the call makes Windows re-check that device directly.
    Nudge,
    /// Recently confirmed, or a fixed entry: leave it alone.
    Leave,
}

pub fn action_for(state: Option<Neighbour>) -> Action {
    match state {
        None | Some(Neighbour::Unreachable) | Some(Neighbour::Incomplete) => Action::Introduce,
        Some(Neighbour::Stale) => Action::Nudge,
        Some(_) => Action::Leave,
    }
}

/// One address on the network of one adapter.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Spot {
    if_index: u32,
    own: Ipv4Addr,
    host: Ipv4Addr,
}

/// A device that was here since the start.
#[derive(Debug)]
struct Known {
    spot: Spot,
    seen: Instant,
    asked: Option<Instant>,
}

/// Whose turn it is: over all addresses again and again, and every second turn a device that was here and is gone.
#[derive(Debug, Default)]
struct Turns {
    next: usize,
    known: Vec<Known>,
    known_turn: bool,
    /// Devices found on the way so far, and in the last complete pass.
    found: usize,
    pub last_pass: Option<usize>,
}

impl Turns {
    /// Another network: start over, quickly (`last_pass` is `None` again).
    fn restart(&mut self) {
        self.next = 0;
        self.found = 0;
        self.last_pass = None;
    }

    /// The address to call now. `None` when every address is a confirmed device.
    fn pick(&mut self, spots: &[Spot], state: impl Fn(&Spot) -> Option<Neighbour>, now: Instant) -> Option<Spot> {
        self.known_turn = !self.known_turn;
        if self.known_turn {
            self.known.retain(|k| now.saturating_duration_since(k.seen) < REMEMBER);
            let gone = self
                .known
                .iter_mut()
                .filter(|k| k.asked.is_none_or(|t| now.saturating_duration_since(t) >= ASK_AGAIN))
                .filter(|k| spots.contains(&k.spot) && action_for(state(&k.spot)) == Action::Introduce)
                .min_by_key(|k| k.asked);
            if let Some(k) = gone {
                k.asked = Some(now);
                return Some(k.spot);
            }
        }
        for _ in 0..spots.len() {
            if self.next >= spots.len() {
                self.last_pass = Some(std::mem::take(&mut self.found));
                self.next = 0;
            }
            let spot = spots[self.next];
            self.next += 1;
            let action = action_for(state(&spot));
            if action != Action::Introduce {
                self.found += 1;
                self.saw(spot, now);
            }
            if action != Action::Leave {
                return Some(spot);
            }
        }
        None
    }

    fn saw(&mut self, spot: Spot, now: Instant) {
        if let Some(k) = self.known.iter_mut().find(|k| k.spot == spot) {
            (k.seen, k.asked) = (now, None);
            return;
        }
        if self.known.len() >= MAX_KNOWN {
            let Some(oldest) = (0..self.known.len()).min_by_key(|i| self.known[*i].seen) else { return };
            self.known.swap_remove(oldest);
        }
        self.known.push(Known { spot, seen: now, asked: None });
    }
}

/// The host addresses to cover for an adapter at `own`/`prefix`, excluding `own`, the network and the
/// broadcast address. Subnets larger than a /24 are narrowed to the /24 around `own` (a /16 would be
/// 65 000 addresses); /31 and /32 have no neighbours to introduce ourselves to.
pub fn hosts_to_cover(own: Ipv4Addr, prefix: u8) -> Vec<Ipv4Addr> {
    let prefix = if (1..24).contains(&prefix) { 24 } else { prefix };
    if prefix == 0 || prefix >= 31 {
        return Vec::new();
    }
    let own_u = u32::from(own);
    let mask = u32::MAX << (32 - prefix as u32);
    let network = own_u & mask;
    let broadcast = network | !mask;
    ((network + 1)..broadcast).filter(|&h| h != own_u).map(Ipv4Addr::from).collect()
}

/// Only home-network-like adapters: private address, sane prefix, and not a VPN, virtual switch or USB tether.
pub fn adapter_wanted(desc: &str, ip: &str, prefix: u8) -> bool {
    let Ok(addr) = ip.parse::<Ipv4Addr>() else { return false };
    addr.is_private()
        && (16..=30).contains(&prefix)
        && !crate::netdetect::is_tunnel_desc(desc)
        && !crate::netdetect::is_virtual_desc(desc)
        && !crate::netdetect::is_tether_desc(desc)
}

/// Start the background introductions. `enabled = false` (dry-run) or a non-Windows build does nothing.
pub fn start(enabled: bool) {
    if !enabled || !cfg!(windows) {
        return;
    }
    let _ = std::thread::Builder::new().name("lan-announce".into()).spawn(|| {
        let mut pace = Pace::default();
        let mut turns = Turns::default();
        let mut net = imp::Net::default();
        let mut told = 0usize;
        loop {
            let wait = pace.wait(busy(), turns.last_pass.is_none(), Instant::now());
            if !wait.is_zero() {
                // At most 1 s, so a phone that connects or leaves is noticed.
                std::thread::sleep(wait.min(Duration::from_secs(1)));
                continue;
            }
            pace.called(Instant::now());
            if net.refresh() {
                turns.restart();
            }
            if net.spots.is_empty() {
                // No home network (yet): nobody to call, so no reason to wake up 25 times a second.
                std::thread::sleep(Duration::from_secs(1));
                continue;
            }
            if let Some(spot) = turns.pick(&net.spots, imp::state, Instant::now()) {
                net.call(&spot);
            }
            // Say it once when the number of devices changes, not every time.
            if let Some(n) = turns.last_pass.filter(|n| *n != told) {
                eprintln!("Wi-Fi: introduced this PC to {n} device(s) on the network");
                told = n;
            }
        }
    });
}

#[cfg(windows)]
mod imp {
    use super::{adapter_wanted, hosts_to_cover, Neighbour, Spot, READ_ADAPTERS};
    use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};
    use std::time::Instant;

    /// `MIB_IPNET_ROW2` is 88 bytes on 64-bit Windows: `SOCKADDR_INET` (28) at 0, `InterfaceIndex` at 28,
    /// `InterfaceLuid` at 32, `PhysicalAddress[32]` at 40, `PhysicalAddressLength` at 72, `State` at 76.
    #[repr(C, align(8))]
    struct Row([u8; 88]);
    const OFF_ADDR: usize = 4; // sin_addr inside SOCKADDR_IN
    const OFF_IFINDEX: usize = 28;
    const OFF_STATE: usize = 76;
    const AF_INET: u16 = 2;

    #[link(name = "iphlpapi")]
    unsafe extern "system" {
        fn GetIpNetEntry2(row: *mut Row) -> u32;
    }

    /// What Windows knows about this address (its neighbour table). `None`: nothing.
    pub fn state(spot: &Spot) -> Option<Neighbour> {
        let mut row = Row([0; 88]);
        row.0[0..2].copy_from_slice(&AF_INET.to_ne_bytes());
        row.0[OFF_ADDR..OFF_ADDR + 4].copy_from_slice(&spot.host.octets());
        row.0[OFF_IFINDEX..OFF_IFINDEX + 4].copy_from_slice(&spot.if_index.to_ne_bytes());
        // SAFETY: `row` is a zeroed MIB_IPNET_ROW2 with family, address and interface index set, which is all
        // GetIpNetEntry2 needs; it only fills in the same 88 bytes.
        let found = unsafe { GetIpNetEntry2(&mut row) } == 0;
        found.then(|| {
            let raw = row.0[OFF_STATE..OFF_STATE + 4].try_into().map(u32::from_ne_bytes).unwrap_or(0);
            Neighbour::from_raw(raw)
        })
    }

    /// The networks to cover, and a socket on each (opened by the first call, see `call`).
    #[derive(Default)]
    pub struct Net {
        read_at: Option<Instant>,
        pub spots: Vec<Spot>,
        socks: Vec<(Ipv4Addr, UdpSocket)>,
    }

    impl Net {
        /// Read the adapters again when it is time. `true` when the PC is on another network now.
        pub fn refresh(&mut self) -> bool {
            if self.read_at.is_some_and(|t| t.elapsed() < READ_ADAPTERS) {
                return false;
            }
            self.read_at = Some(Instant::now());
            let mut spots = Vec::new();
            for (desc, ip, prefix, if_index) in crate::netdetect::adapters_with_index() {
                if !adapter_wanted(&desc, &ip, prefix) {
                    continue;
                }
                let Ok(own) = ip.parse::<Ipv4Addr>() else { continue };
                spots.extend(hosts_to_cover(own, prefix).into_iter().map(|host| Spot { if_index, own, host }));
            }
            if spots == self.spots {
                return false;
            }
            self.socks.clear();
            self.spots = spots;
            true
        }

        /// Call one address. The socket is opened here, not in `refresh`: right after joining a network Windows still
        /// checks the PC's new address and refuses to open one on it. Then the next call tries again; opened only once,
        /// the PC would never introduce itself on that network. After a failed send it is closed for the same reason:
        /// the PC's address may have gone and come back.
        pub fn call(&mut self, spot: &Spot) {
            let at = self.socks.iter().position(|(own, _)| *own == spot.own).or_else(|| {
                let sock = UdpSocket::bind(SocketAddrV4::new(spot.own, 0)).ok()?;
                self.socks.push((spot.own, sock));
                Some(self.socks.len() - 1)
            });
            let Some(at) = at else { return };
            if self.socks[at].1.send_to(&[0u8], SocketAddrV4::new(spot.host, 9)).is_err() {
                self.socks.swap_remove(at);
            }
        }

        #[cfg(test)]
        pub fn open_sockets(&self) -> usize {
            self.socks.len()
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::{Neighbour, Spot};

    pub fn state(_: &Spot) -> Option<Neighbour> {
        None
    }

    #[derive(Default)]
    pub struct Net {
        pub spots: Vec<Spot>,
    }

    impl Net {
        pub fn refresh(&mut self) -> bool {
            false
        }
        pub fn call(&mut self, _: &Spot) {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_slash24_covers_every_host_but_ourselves() {
        let hosts = hosts_to_cover(Ipv4Addr::new(192, 168, 1, 40), 24);
        assert_eq!(hosts.len(), 253);
        assert!(!hosts.contains(&Ipv4Addr::new(192, 168, 1, 40)));
        assert!(!hosts.contains(&Ipv4Addr::new(192, 168, 1, 0)));
        assert!(!hosts.contains(&Ipv4Addr::new(192, 168, 1, 255)));
        assert!(hosts.contains(&Ipv4Addr::new(192, 168, 1, 35)));
    }

    #[test]
    fn big_subnets_are_narrowed_to_our_slash24() {
        let hosts = hosts_to_cover(Ipv4Addr::new(10, 0, 7, 9), 16);
        assert_eq!(hosts.len(), 253);
        assert!(hosts.iter().all(|h| h.octets()[2] == 7));
    }

    #[test]
    fn tiny_subnets_have_nobody_to_introduce() {
        assert!(hosts_to_cover(Ipv4Addr::new(192, 168, 1, 1), 31).is_empty());
        assert!(hosts_to_cover(Ipv4Addr::new(192, 168, 1, 1), 32).is_empty());
        assert_eq!(hosts_to_cover(Ipv4Addr::new(192, 168, 1, 1), 30).len(), 1);
    }

    #[test]
    fn working_entries_are_never_touched() {
        // The rule that keeps a live phone safe: only unknown or failed entries are re-resolved.
        assert_eq!(action_for(None), Action::Introduce);
        assert_eq!(action_for(Some(Neighbour::Incomplete)), Action::Introduce);
        assert_eq!(action_for(Some(Neighbour::Unreachable)), Action::Introduce);
        assert_eq!(action_for(Some(Neighbour::Stale)), Action::Nudge);
        for live in [Neighbour::Reachable, Neighbour::Delay, Neighbour::Probe, Neighbour::Permanent] {
            assert_eq!(action_for(Some(live)), Action::Leave);
        }
    }

    #[test]
    fn only_home_network_adapters_are_used() {
        assert!(adapter_wanted("Realtek RTL8852BE WiFi 6 802.11ax PCIe Adapter", "192.168.1.40", 24));
        assert!(!adapter_wanted("Realtek RTL8852BE WiFi 6 802.11ax PCIe Adapter", "8.8.8.8", 24));
        assert!(!adapter_wanted("Realtek RTL8852BE WiFi 6 802.11ax PCIe Adapter", "192.168.1.40", 31));
        assert!(!adapter_wanted("Remote NDIS based Internet Sharing Device", "192.168.42.10", 24));
    }

    const MS: Duration = Duration::from_millis(1);

    /// Runs the thread's own loop on an invented clock; returns the times of the calls. `busy(t)`: is a phone there?
    fn calls(pace: &mut Pace, t0: Instant, until: Duration, first: bool, busy: impl Fn(Duration) -> bool) -> Vec<u128> {
        let (mut now, mut out) = (t0, Vec::new());
        while now - t0 < until {
            let wait = pace.wait(busy(now - t0), first, now);
            if wait.is_zero() {
                pace.called(now);
                out.push((now - t0).as_millis());
            } else {
                now += wait.min(Duration::from_secs(1));
            }
        }
        out
    }

    #[test]
    fn calls_never_come_together_and_cover_a_home_network_in_half_a_minute() {
        let t0 = Instant::now();
        let idle = calls(&mut Pace::default(), t0, Duration::from_secs(60), false, |_| false);
        assert!(idle.windows(2).all(|w| w[1] - w[0] >= 100), "one at a time, 100 ms apart");
        assert!(idle[252] < 30_000, "a /24 took {} ms", idle[252]);
        let first = calls(&mut Pace::default(), t0, Duration::from_secs(60), true, |_| false);
        assert!(first.windows(2).all(|w| w[1] - w[0] >= 40));
        assert!(first[252] < 12_000, "the first time took {} ms", first[252]);
    }

    #[test]
    fn a_new_connection_has_the_wifi_for_itself_and_play_sees_one_call_a_second() {
        let s = |n: u64| Duration::from_secs(n);
        // A phone connects 5 s after the start and plays for 2 minutes.
        let t = calls(&mut Pace::default(), Instant::now(), s(300), true, |t| t >= s(5) && t < s(125));
        // One more call can slip out while the thread still sleeps; it looks again within 1 s.
        assert!(t.iter().all(|t| !(6_000..20_000).contains(t)), "calls in the first 15 s of a connection: {t:?}");
        let play: Vec<_> = t.iter().filter(|t| (20_000..125_000).contains(*t)).collect();
        assert!(play.windows(2).all(|w| w[1] - w[0] >= 1_000));
        assert!((95..=106).contains(&play.len()), "still about one a second for a second player: {}", play.len());
        // It left: slow for another 30 s, then the quick pace again.
        let left = t.iter().filter(|t| (126_000..154_000).contains(*t)).count();
        assert!((25..=29).contains(&left), "{left}");
        assert!(t.iter().filter(|t| (160_000..170_000).contains(*t)).count() > 200);
    }

    #[test]
    fn leaving_and_coming_back_starts_no_rush() {
        let s = |n: u64| Duration::from_secs(n);
        // Out of the app from 60 s to 70 s, as when answering a message.
        let t = calls(&mut Pace::default(), Instant::now(), s(120), false, |t| !(s(60)..s(70)).contains(&t));
        assert!(t.windows(2).all(|w| w[1] - w[0] >= 1_000), "{t:?}");
        assert!(t.iter().all(|t| !(71_000..85_000).contains(t)), "the way back is a new connection: quiet again");
    }

    fn spots(n: u8) -> Vec<Spot> {
        let own = Ipv4Addr::new(192, 168, 1, 200);
        (1..=n).map(|i| Spot { if_index: 3, own, host: Ipv4Addr::new(192, 168, 1, i) }).collect()
    }

    /// `known(last byte)` = what Windows knows about that address.
    fn asks(turns: &mut Turns, all: &[Spot], n: usize, from: Instant, known: impl Fn(u8) -> Option<Neighbour>) -> Vec<u8> {
        (0..n as u32)
            .filter_map(|i| turns.pick(all, |s| known(s.host.octets()[3]), from + 100 * MS * i))
            .map(|s| s.host.octets()[3])
            .collect()
    }

    #[test]
    fn every_address_gets_its_turn_and_confirmed_devices_are_left_alone() {
        let (all, mut turns) = (spots(10), Turns::default());
        let known = |a| match a {
            2 | 3 => Some(Neighbour::Reachable),
            5 => Some(Neighbour::Stale),
            7 => Some(Neighbour::Unreachable),
            _ => None,
        };
        assert_eq!(asks(&mut turns, &all, 8, Instant::now(), known), [1, 4, 5, 6, 7, 8, 9, 10]);
        assert_eq!(turns.last_pass, None, "the quick first pass is still running");
        assert_eq!(asks(&mut turns, &all, 1, Instant::now(), known), [1]);
        assert_eq!(turns.last_pass, Some(3), "three devices found");
        turns.restart();
        assert_eq!(turns.last_pass, None);
        assert_eq!(asks(&mut turns, &all, 2, Instant::now(), known), [1, 4], "another network: from the beginning");
    }

    #[test]
    fn nobody_left_to_ask() {
        let (all, mut turns) = (spots(3), Turns::default());
        assert!(asks(&mut turns, &all, 5, Instant::now(), |_| Some(Neighbour::Reachable)).is_empty());
        assert!(asks(&mut turns, &[], 5, Instant::now(), |_| None).is_empty());
    }

    #[test]
    fn a_phone_that_was_here_is_asked_every_few_seconds_when_it_is_gone() {
        let (all, mut turns, t0) = (spots(250), Turns::default(), Instant::now());
        // One pass with phone 40 on the network, then it leaves.
        asks(&mut turns, &all, 260, t0, |a| (a == 40).then_some(Neighbour::Reachable));
        let gone_at = t0 + Duration::from_secs(60);
        let asked = asks(&mut turns, &all, 100, gone_at, |_| None);
        let n = asked.iter().filter(|a| **a == 40).count();
        assert!((3..=5).contains(&n), "asked {n} times in 10 s, every 3 s is right");
        assert!(asked.len() == 100 && asked.iter().filter(|a| **a != 40).count() >= 95, "the others keep their turns");
        // A day later it is an address like any other.
        let later = asks(&mut turns, &all, 100, t0 + REMEMBER + Duration::from_secs(120), |_| None);
        assert!(later.iter().filter(|a| **a == 40).count() <= 1);
    }

    #[test]
    fn many_devices_do_not_fill_the_memory() {
        let (all, mut turns) = (spots(100), Turns::default());
        asks(&mut turns, &all, 400, Instant::now(), |_| Some(Neighbour::Stale));
        assert_eq!(turns.known.len(), MAX_KNOWN);
    }

    /// Right after joining a network the PC's own address cannot be used yet. The introductions must start as soon as
    /// it can, not stay off until the next change of network.
    #[cfg(windows)]
    #[test]
    fn an_address_that_is_not_ready_yet_is_tried_again() {
        let home = Ipv4Addr::LOCALHOST;
        // 192.0.2.1 is a documentation address: never this PC's own, so Windows refuses it like one still in the check.
        let not_ready = Spot { if_index: 1, own: Ipv4Addr::new(192, 0, 2, 1), host: home };
        let ready = Spot { if_index: 1, own: home, host: home };
        let mut net = imp::Net::default();
        net.call(&not_ready);
        assert_eq!(net.open_sockets(), 0, "refused: nothing is kept that would stop the next try");
        net.call(&ready);
        net.call(&ready);
        assert_eq!(net.open_sockets(), 1, "opened once, then used again");
    }

    /// Not a check: makes the real calls on this PC's network for 50 s (25 s idle, then 25 s "a phone is connected"), to
    /// be watched from outside with the Wi-Fi card's counters and pings.
    /// `cargo test --lib announce::tests::live -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn live() {
        start(true);
        std::thread::sleep(Duration::from_secs(25));
        let mut net = imp::Net::default();
        net.refresh();
        let here: Vec<_> = net.spots.iter().filter_map(|s| Some((s.host, imp::state(s)?))).collect();
        let here: Vec<_> = here.iter().filter(|(_, n)| action_for(Some(*n)) != Action::Introduce).collect();
        eprintln!("known to Windows after 25 s: {here:?}");
        set_phones_connected(true);
        std::thread::sleep(Duration::from_secs(25));
        set_phones_connected(false);
    }
}
