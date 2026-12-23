//! The PC introduces itself to every device on its Wi-Fi (added 2026-12-09, 2.3.0).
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
//! Measured: after switching a phone's Wi-Fi off and on, 3 of 3 connections to the PC failed. One
//! `ResolveIpNetEntry2` from the PC to that phone (the PC asks "who has <phone>?" — and a phone that
//! receives a request ABOUT ITSELF stores the asker's address) → 3 of 3 succeeded at once. Repeated twice.
//! It needs no admin rights.
//!
//! ## What it does, every round (every ~10 s while no phone is connected, every ~60 s while one is)
//!
//!   * For each real LAN adapter (no VPN, virtual switch or USB tether — on a tether the phone IS the
//!     router), it reads Windows' own neighbour table for that adapter.
//!   * **Addresses Windows does not know** (no entry, or a failed one): `ResolveIpNetEntry2`, which sends
//!     an ARP request. This is the introduction. Done on a small pool of threads, because an empty
//!     address takes ~3 s to give up on.
//!   * **Addresses Windows knows but hasn't confirmed lately** (Stale): one 1-byte UDP packet to the
//!     discard port. Windows then re-checks that device with a unicast ARP request, which introduces the
//!     PC to it again — without forgetting the device first.
//!   * **Addresses confirmed recently** (Reachable, Delay, Probe, Permanent) are left alone. We never
//!     flush an entry that works: measured 2026-12-09, re-resolving a live phone can take 4 s, and during
//!     that time the PC could not send to it (TCP acks for CamOS, rumble for GamepadOS).
//!
//! Cost: one ARP request (42 bytes) per empty address per round, sent by Windows' own retry logic — a few
//! hundred tiny frames every ~30 s on a /24, the same as any device scanner. Never in dry-run (the
//! automated test mode), never off Windows.

use std::net::Ipv4Addr;
use std::time::Duration;

/// Pause between rounds while no phone is connected — someone may be trying to connect right now.
/// Measured 2026-12-09 with a 30 s pause: a phone that had just rejoined the Wi-Fi reached the PC after 31–32 s.
pub const ROUND_EVERY_IDLE: Duration = Duration::from_secs(10);
/// Pause while a phone is connected (gaming or streaming): keep the Wi-Fi quiet, a newcomer waits a little longer.
pub const ROUND_EVERY_BUSY: Duration = Duration::from_secs(60);
/// Threads resolving empty addresses at once. Each mostly waits (~3 s per empty address), so a /24 round takes
/// about 253 / 64 × 3 s ≈ 12 s.
const WORKERS: usize = 64;

static PHONES_CONNECTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Called from the receive loop's idle tick with "is any GamepadOS phone connected" (main.rs, next to the Wi-Fi
/// tuner). A live CamOS stream counts too (checked here).
pub fn set_phones_connected(on: bool) {
    PHONES_CONNECTED.store(on, std::sync::atomic::Ordering::Relaxed);
}

fn busy() -> bool {
    PHONES_CONNECTED.load(std::sync::atomic::Ordering::Relaxed) || crate::camera::stream::status().live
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

/// What a round does for one address.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    /// Unknown to Windows: send an ARP request (`ResolveIpNetEntry2`).
    Introduce,
    /// Known but unconfirmed: a 1-byte UDP packet makes Windows re-check it with a unicast ARP request.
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

/// The host addresses to cover for an adapter at `own`/`prefix`, excluding `own`, the network and the
/// broadcast address. Subnets larger than a /24 are narrowed to the /24 around `own` (a /16 would be
/// 65 000 requests a round); /31 and /32 have no neighbours to introduce ourselves to.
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
        let mut last_seen = 0usize;
        loop {
            let seen = imp::round();
            // Say it once when the number of devices changes, not every round.
            if seen != last_seen {
                eprintln!("Wi-Fi: introduced this PC to {seen} device(s) on the network");
                last_seen = seen;
            }
            // Wait in 1 s steps, so the quick pace comes back as soon as the last phone leaves.
            let mut waited = Duration::ZERO;
            while waited < if busy() { ROUND_EVERY_BUSY } else { ROUND_EVERY_IDLE } {
                std::thread::sleep(Duration::from_secs(1));
                waited += Duration::from_secs(1);
            }
        }
    });
}

#[cfg(windows)]
mod imp {
    use super::{action_for, adapter_wanted, hosts_to_cover, Action, Neighbour, WORKERS};
    use std::collections::HashMap;
    use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};

    /// `MIB_IPNET_ROW2` is 88 bytes on 64-bit Windows: `SOCKADDR_INET` (28) at 0, `InterfaceIndex` at 28,
    /// `InterfaceLuid` at 32, `PhysicalAddress[32]` at 40, `PhysicalAddressLength` at 72, `State` at 76.
    const ROW_SIZE: usize = 88;
    const OFF_ADDR: usize = 4; // sin_addr inside SOCKADDR_IN
    const OFF_IFINDEX: usize = 28;
    const OFF_STATE: usize = 76;
    const AF_INET: u16 = 2;

    #[link(name = "iphlpapi")]
    unsafe extern "system" {
        fn GetIpNetTable2(family: u16, table: *mut *mut u8) -> u32;
        fn FreeMibTable(memory: *mut u8);
        fn ResolveIpNetEntry2(row: *mut u8, source: *const u8) -> u32;
    }

    /// Windows' neighbour entries for one interface: address → state.
    fn neighbours(if_index: u32) -> HashMap<Ipv4Addr, Neighbour> {
        let mut out = HashMap::new();
        let mut table: *mut u8 = std::ptr::null_mut();
        // SAFETY: GetIpNetTable2 allocates the table; we only read inside its NumEntries rows and free it
        // with FreeMibTable. Rows start at offset 8 (NumEntries u32 + padding to the row's 8-byte alignment).
        unsafe {
            if GetIpNetTable2(AF_INET, &mut table) != 0 || table.is_null() {
                return out;
            }
            let n = std::ptr::read_unaligned(table as *const u32) as usize;
            for i in 0..n {
                let row = table.add(8 + i * ROW_SIZE);
                if std::ptr::read_unaligned(row as *const u16) != AF_INET {
                    continue;
                }
                if std::ptr::read_unaligned(row.add(OFF_IFINDEX) as *const u32) != if_index {
                    continue;
                }
                let a = std::slice::from_raw_parts(row.add(OFF_ADDR), 4);
                let state = std::ptr::read_unaligned(row.add(OFF_STATE) as *const u32);
                out.insert(Ipv4Addr::new(a[0], a[1], a[2], a[3]), Neighbour::from_raw(state));
            }
            FreeMibTable(table);
        }
        out
    }

    /// Ask "who has `ip`?" on the interface. True when the device answered.
    fn introduce(ip: Ipv4Addr, if_index: u32) -> bool {
        let mut row = [0u8; ROW_SIZE];
        row[0..2].copy_from_slice(&AF_INET.to_ne_bytes());
        row[OFF_ADDR..OFF_ADDR + 4].copy_from_slice(&ip.octets());
        row[OFF_IFINDEX..OFF_IFINDEX + 4].copy_from_slice(&if_index.to_ne_bytes());
        // SAFETY: `row` is a zeroed MIB_IPNET_ROW2 with family, address and interface index set, which is
        // all ResolveIpNetEntry2 requires; a null source lets Windows pick the interface's own address.
        unsafe { ResolveIpNetEntry2(row.as_mut_ptr(), std::ptr::null()) == 0 }
    }

    /// One round over every wanted adapter. Returns how many devices answered or were nudged.
    pub fn round() -> usize {
        let mut seen = 0;
        for (desc, ip, prefix, if_index) in crate::netdetect::adapters_with_index() {
            if !adapter_wanted(&desc, &ip, prefix) {
                continue;
            }
            let Ok(own) = ip.parse::<Ipv4Addr>() else { continue };
            let known = neighbours(if_index);
            let mut to_introduce = Vec::new();
            let mut to_nudge = Vec::new();
            for host in hosts_to_cover(own, prefix) {
                match action_for(known.get(&host).copied()) {
                    Action::Introduce => to_introduce.push(host),
                    Action::Nudge => to_nudge.push(host),
                    Action::Leave => seen += 1,
                }
            }
            if let Ok(sock) = UdpSocket::bind(SocketAddrV4::new(own, 0)) {
                for host in &to_nudge {
                    let _ = sock.send_to(&[0u8], SocketAddrV4::new(*host, 9));
                }
            }
            seen += to_nudge.len();
            // Split the unknown addresses over a few threads; each mostly waits for silence.
            let chunk = to_introduce.len().div_ceil(WORKERS).max(1);
            let answered: usize = std::thread::scope(|s| {
                let workers: Vec<_> = to_introduce
                    .chunks(chunk)
                    .map(|part| s.spawn(move || part.iter().filter(|h| introduce(**h, if_index)).count()))
                    .collect();
                workers.into_iter().map(|w| w.join().unwrap_or(0)).sum()
            });
            seen += answered;
        }
        seen
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn round() -> usize {
        0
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
}
