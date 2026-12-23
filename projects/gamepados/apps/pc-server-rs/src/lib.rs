//! GamepadOS PC server — Rust. **Full replacement for the Python server.**
//!
//! Scope history: this began (2026-07-21) as a UDP-hot-path-only port, with
//! Python keeping WebSocket/AOA/GRX. That is **no longer accurate** — WebSocket
//! (`ws`), GRX encrypted input (`grx`), pairing, QR and the adb-reverse watcher
//! are all implemented and proven against the real Android build. AOA was
//! deliberately **dropped**, not ported: the Python implementation had never
//! moved a packet either (it logs `AOA: no accessory yet`), so there was nothing
//! working to preserve.
//!
//! Adoption status (2026-07-21): proven over several hours of continuous F1
//! gameplay against a real phone — the gate that had been blocking the release.
//! What remains before it can *ship* is packaging, not protocol: see `singleton`
//! for the installer contract.
//!
//! The Python server is preserved, byte-verified, at
//! `releases/archive/pc-server-python-2026-07-21/` — see its `_PRESERVED_README.md`.
//! It stays the documented rollback until the Rust build has real-world soak
//! time beyond this one machine.

/// True only in a TEST build (`cargo build --release --features test-build`). Log files exist in test builds only:
/// a player release writes none at all (owner, 2026-12-23), and `installer/build-installer.ps1` refuses to pack a
/// test build. Every place that writes a log file asks `test_log_dir` for the folder.
pub const TEST_BUILD: bool = cfg!(feature = "test-build");

/// Where a TEST build writes its log files: `%LOCALAPPDATA%\GamepadServer\test-logs`. A folder of its own, because a
/// player release deletes the log files that versions up to 2.4.0 left one folder up (main.rs). `None` in a player
/// release: nothing to write to.
pub fn test_log_dir() -> Option<std::path::PathBuf> {
    if !TEST_BUILD {
        return None;
    }
    let dir = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("GamepadServer").join("test-logs");
    let _ = std::fs::create_dir_all(&dir);
    Some(dir)
}

pub mod adbreverse;
pub mod announce;
pub mod camera;
pub mod grx;
pub mod http;
pub mod linktest;
pub mod net;
pub mod netdetect;
pub mod pairing;
pub mod pktinfo;
pub mod player;
pub mod qr;
pub mod recorder;
pub mod session;
pub mod singleton;
pub mod status;
pub mod ticket;
pub mod ui;
#[cfg(windows)]
pub mod vigem;
pub mod winperf;
pub mod wire;
pub mod wlan;
pub mod ws;
