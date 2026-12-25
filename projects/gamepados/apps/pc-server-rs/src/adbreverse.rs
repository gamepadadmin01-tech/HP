//! `adb reverse` watcher — the tunnel that makes the USB-debugging transport
//! reachable.
//!
//! The phone dials `ws://127.0.0.1:7777`. That only resolves to us if
//! `adb reverse tcp:7777 tcp:7777` is active for that device, so the server
//! keeps it alive. Ported from `server.py::start_adb_reverse_watcher`.
//!
//! Two behaviours matter:
//! * **Per-serial mapping.** A bare `adb reverse` errors when more than one
//!   device is attached, so each device is mapped by serial — that is what lets
//!   two phones connect over USB simultaneously.
//! * **Gentle cadence.** 5 s while a phone is attached, 10 s when none is (adb
//!   is irrelevant to Wi-Fi pairing), so this costs almost nothing at idle.
//!
//! NOT ported on purpose: Python's `adb kill-server` at exit. That exists only
//! to release the adb binary it unpacks into a PyInstaller temp dir so the temp
//! dir can be deleted — and killing the adb server would disrupt any other adb
//! session the user has open (including a debugger). Uninstalling ends our own
//! copy of it (installer/GamepadServer.iss, StopOurAdb).

use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

/// Serials of attached, authorised devices from `adb devices` output.
///
/// Only `device` state counts — `unauthorized` (no USB-debugging prompt
/// accepted yet) and `offline` cannot accept a reverse mapping.
pub fn parse_devices(out: &str) -> Vec<String> {
    // "List of devices attached" first, then one device per line.
    parse_device_lines(out.lines().skip(1))
}

/// One `adb track-devices` message body: the same `serial<TAB>state` lines as `adb devices`, no header.
pub fn parse_track(payload: &str) -> Vec<String> {
    parse_device_lines(payload.lines())
}

fn parse_device_lines<'a>(lines: impl Iterator<Item = &'a str>) -> Vec<String> {
    lines
        .filter_map(|line| {
            let mut p = line.split_whitespace();
            let serial = p.next()?;
            let state = p.next()?;
            (state == "device" && !serial.is_empty()).then(|| serial.to_string())
        })
        .collect()
}

/// Locate `adb.exe`: next to our binary, a sibling `platform-tools`, the folder
/// the Python server extracts to, then PATH.
pub fn find_adb() -> Option<PathBuf> {
    let mut cands: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            cands.push(dir.join("adb.exe"));
            cands.push(dir.join("platform-tools").join("adb.exe"));
            cands.push(dir.join("..").join("platform-tools").join("adb.exe"));
            // Development builds (apps/pc-server-rs/target/release): the project's own copy in tools/.
            cands.push(dir.join("..").join("..").join("..").join("..").join("tools").join("platform-tools").join("adb.exe"));
        }
    }
    // Where the Python server keeps its extracted copy.
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        cands.push(PathBuf::from(&local).join("GamepadServer").join("adb").join("adb.exe"));
    }
    for c in cands {
        if c.exists() {
            return Some(c);
        }
    }
    // Fall back to PATH — probe it rather than assume.
    let probe = new_command(&PathBuf::from("adb")).arg("version").output();
    match probe {
        Ok(o) if o.status.success() => Some(PathBuf::from("adb")),
        _ => None,
    }
}

/// Build a Command that never flashes a console window (this server may run
/// windowless; Python passes CREATE_NO_WINDOW for the same reason).
fn new_command(adb: &PathBuf) -> Command {
    let mut c = Command::new(adb);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        c.creation_flags(CREATE_NO_WINDOW);
        // The first adb command starts adb's own background server, which keeps a log at %TEMP%\adb.log. Not on a
        // player's PC (`crate::TEST_BUILD`): "NUL" is Windows' bin.
        if !crate::TEST_BUILD {
            c.env("ANDROID_ADB_LOG_PATH", "NUL");
        }
    }
    c
}

/// Map the GamepadOS port and CamOS's camera port from the phone back to this PC.
fn reverse_ports(adb: &PathBuf, serial: &str, port: u16) {
    for p in [port, crate::camera::CAMERA_PORT] {
        let _ = new_command(adb)
            .args(["-s", serial, "reverse", &format!("tcp:{p}"), &format!("tcp:{p}")])
            .output();
    }
}

/// Make Windows end `child` when this program ends, however that happens (window closed, update started, crash, closed
/// by Setup): both are put in a "job", and Windows ends what is in it when its owner is gone. Until 2.4.2 every closed
/// server left its `adb track-devices` running for good.
#[cfg(windows)]
fn end_with_us(child: &std::process::Child) -> bool {
    use std::os::windows::io::AsRawHandle;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::JobObjects::*;
    // One job for the whole run. Never closed by us: that is what ends the child.
    static JOB: std::sync::OnceLock<Option<isize>> = std::sync::OnceLock::new();
    let job = JOB.get_or_init(|| {
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        // The second flag keeps out what the child starts itself: adb's background server, which other programs
        // (Android Studio) may be using too.
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK;
        // SAFETY: a new job of our own, and a limits structure of the type and size that this class takes.
        unsafe {
            let job = CreateJobObjectW(None, None).ok()?;
            SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32).ok()?;
            Some(job.0 as isize)
        }
    });
    // SAFETY: both handles are open: the job for as long as we run, the child for as long as it is borrowed.
    job.is_some_and(|job| unsafe { AssignProcessToJobObject(HANDLE(job as *mut _), HANDLE(child.as_raw_handle())) }.is_ok())
}

/// Run `adb track-devices` until it ends, mapping the ports for every device the moment it becomes
/// usable. The stream is a 4-hex-digit length followed by that many bytes of `serial<TAB>state` lines.
fn track_devices(adb: &PathBuf, port: u16) {
    use std::io::Read;
    let Ok(mut child) = new_command(adb)
        .arg("track-devices")
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
    else {
        return;
    };
    #[cfg(windows)]
    end_with_us(&child);
    let Some(mut out) = child.stdout.take() else {
        let _ = child.kill();
        return;
    };
    let mut ready: Vec<String> = Vec::new();
    loop {
        let mut len_hex = [0u8; 4];
        if out.read_exact(&mut len_hex).is_err() {
            break;
        }
        let Some(len) = std::str::from_utf8(&len_hex).ok().and_then(|h| usize::from_str_radix(h, 16).ok()) else {
            break;
        };
        let mut body = vec![0u8; len];
        if out.read_exact(&mut body).is_err() {
            break;
        }
        let now = parse_track(&String::from_utf8_lossy(&body));
        for serial in now.iter().filter(|s| !ready.contains(s)) {
            reverse_ports(adb, serial, port);
            eprintln!("adb: {serial} connected over USB — tunnel ready");
        }
        ready = now;
    }
    let _ = child.kill();
    let _ = child.wait();
}

/// Keep `adb reverse tcp:port tcp:port` alive for every attached device.
/// No-ops (with one log line) if adb isn't available — Wi-Fi/tether are
/// unaffected, only the USB-debugging transport needs this.
pub fn start_adb_reverse_watcher(port: u16) {
    let Some(adb) = find_adb() else {
        eprintln!("  adb     : not found — USB-debugging transport unavailable (Wi-Fi/tether unaffected)");
        return;
    };
    eprintln!("  adb     : {} (reverse tcp:{port} kept alive)", adb.display());

    // 2026-12-09 (2.3.0): a freshly plugged-in phone was only noticed after up to 30 s, because the idle
    // check below backs off to 30 s. `adb track-devices` is ONE long-lived adb process that prints the
    // device list the moment it changes (plug-in, "Allow USB debugging" accepted, unplug) — instant, and
    // no process spawns at all while nothing changes. The polling loop stays as the fallback.
    {
        let adb = adb.clone();
        std::thread::spawn(move || {
            let mut failures = 0u32;
            loop {
                let started = std::time::Instant::now();
                track_devices(&adb, port);
                // adb's own server restarted (another adb version on the PC can do that) or track-devices
                // isn't supported: try again shortly; after repeated instant failures, leave it to polling.
                failures = if started.elapsed() < Duration::from_secs(5) { failures + 1 } else { 0 };
                if failures >= 5 {
                    eprintln!("adb: live device watch unavailable — checking every few seconds instead");
                    return;
                }
                std::thread::sleep(Duration::from_secs(2));
            }
        });
    }

    std::thread::spawn(move || {
        let mut announced: Vec<String> = Vec::new();
        // Back-off when nothing is attached. This loop used to spawn `adb devices`
        // every 10s for the whole session even for a user who never plugs a cable in
        // — i.e. every Wi-Fi user, which is most of them. Over a two-hour session that
        // is ~720 process spawns, each with its own disk I/O and adb-daemon chatter,
        // competing with the game the server exists to feed. Users reported the server
        // interfering with the PC while gaming; this is one concrete mechanism.
        //
        // A phone that IS attached still polls at the original 5s. The cost of backing
        // off is only how long a FRESH plug-in takes to be noticed (<= IDLE_POLL_MAX),
        // and the USB-debugging transport is a power-user path that is not
        // latency-critical to establish.
        const IDLE_POLL_MIN: u64 = 10;
        const IDLE_POLL_MAX: u64 = 30;
        let mut idle_secs = IDLE_POLL_MIN;
        loop {
            let mut serials: Vec<String> = Vec::new();
            if let Ok(out) = new_command(&adb).arg("devices").output() {
                serials = parse_devices(&String::from_utf8_lossy(&out.stdout));
                for serial in &serials {
                    // The GamepadOS port, and CamOS's camera port so CamOS also streams over USB debugging.
                    reverse_ports(&adb, serial, port);
                }
            }
            if serials != announced {
                if serials.is_empty() {
                    eprintln!("adb: no devices attached");
                } else {
                    eprintln!("adb: reverse tunnel active for {serials:?}");
                }
                announced = serials.clone();
            }
            // Only poll often when a phone is actually there; otherwise ease off so an
            // all-Wi-Fi session isn't paying a process spawn every 10s indefinitely.
            let wait = if serials.is_empty() {
                let w = idle_secs;
                idle_secs = (idle_secs * 2).min(IDLE_POLL_MAX);
                w
            } else {
                idle_secs = IDLE_POLL_MIN; // a cable appeared — be responsive again
                5
            };
            std::thread::sleep(Duration::from_secs(wait));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn a_long_running_child_is_tied_to_this_program() {
        let mut child = new_command(&PathBuf::from("ping")).args(["-n", "30", "127.0.0.1"]).stdout(std::process::Stdio::null()).spawn().unwrap();
        let tied = end_with_us(&child);
        let _ = child.kill();
        let _ = child.wait();
        assert!(tied);
    }

    #[test]
    fn track_messages_have_no_header_and_skip_unauthorised() {
        let body = "DAIFEYGEKB89V4QG\tdevice\n10BF4Y2T7L008EE\tunauthorized\nHA1GEZK4\tdevice\n";
        assert_eq!(parse_track(body), vec!["DAIFEYGEKB89V4QG".to_string(), "HA1GEZK4".to_string()]);
        assert!(parse_track("").is_empty());
    }

    #[test]
    fn parses_authorised_devices_only() {
        let out = "List of devices attached\n\
                   DAIFEYGEKB89V4QG\tdevice\n\
                   10BF4Y2T7L008EE\tdevice\n\
                   \n";
        assert_eq!(
            parse_devices(out),
            vec!["DAIFEYGEKB89V4QG", "10BF4Y2T7L008EE"]
        );
    }

    #[test]
    fn ignores_unauthorised_and_offline_devices() {
        // An unauthorised phone (USB-debugging prompt not accepted) cannot take
        // a reverse mapping — trying anyway just logs errors every 5s.
        let out = "List of devices attached\n\
                   AAAA\tunauthorized\n\
                   BBBB\toffline\n\
                   CCCC\tdevice\n";
        assert_eq!(parse_devices(out), vec!["CCCC"]);
    }

    #[test]
    fn handles_empty_and_malformed_output() {
        assert!(parse_devices("List of devices attached\n\n").is_empty());
        assert!(parse_devices("").is_empty());
        assert!(parse_devices("List of devices attached\ngarbage\n").is_empty());
    }
}
