//! Receiving the phone's video on TCP :7780.
//!
//! One phone at a time (a webcam has one picture). A second phone gets a polite
//! "busy" and the app says so. The handshake is in `proto.rs` and comes first: only
//! a phone that has proven its key (or is on the cable) can take the camera. After
//! it, every message is one squeezed H.264 frame, handed straight to the decoder
//! and then to the virtual camera.
//!
//! Runs on its own threads — nothing here can slow the gamepad path.

use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use super::{CAMERA_PORT, decode::H264Decoder, preview, proto, remote, turn, udp, vcam};

/// What the server window shows on the "Phone camera" card.
#[derive(Clone, Debug, Default)]
pub struct CamStatus {
    pub live: bool,
    pub device: String,
    pub width: u32,
    pub height: u32,
    pub fps: f32,
    pub last_error: String,
}

static STATUS: Mutex<CamStatus> = Mutex::new(CamStatus {
    live: false,
    device: String::new(),
    width: 0,
    height: 0,
    fps: 0.0,
    last_error: String::new(),
});

/// The phone that has the camera now (`None` = free), and a handle to close its connection.
struct Current {
    ip: std::net::IpAddr,
    /// Over USB debugging every phone arrives as 127.0.0.1: the name tells two of them apart.
    name: String,
    conn: TcpStream,
}
static CURRENT: Mutex<Option<Current>> = Mutex::new(None);

/// A phone says who it is within this time, all of it.
const HELLO_TIME: Duration = Duration::from_secs(5);
/// Devices that have connected and not said who they are yet: more than this many at once are hung up on.
const MAX_GREETING: usize = 16;
static GREETING: AtomicUsize = AtomicUsize::new(0);

pub fn status() -> CamStatus {
    STATUS.lock().map(|s| s.clone()).unwrap_or_default()
}

fn set_error(e: impl Into<String>) {
    let e = e.into();
    log(&e);
    if let Ok(mut s) = STATUS.lock() {
        s.last_error = e;
    }
}

/// The local date and time as written in the logs (also used for server.log's start line, main.rs).
pub fn now_text() -> String {
    local_time()
}

/// Every CamOS connect, stop and error. A TEST build also writes it to camos.log in `crate::test_log_dir` (kept under
/// 1 MB, the previous one as camos.old.log): a server started from its shortcut has no console, so a dropped stream
/// left no reason behind (owner, 2026-11-23: "keeps on disconnecting, I don't know why").
pub fn log(line: &str) {
    eprintln!("camos: {line}");
    let Some(dir) = crate::test_log_dir() else { return };
    let path = dir.join("camos.log");
    if std::fs::metadata(&path).map(|m| m.len() > 1_000_000).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("camos.old.log"));
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "{} {line}", local_time());
    }
}

#[cfg(windows)]
fn local_time() -> String {
    #[repr(C)]
    #[derive(Default)]
    struct SystemTime { y: u16, mo: u16, _dow: u16, d: u16, h: u16, mi: u16, s: u16, ms: u16 }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetLocalTime(t: *mut SystemTime);
    }
    let mut t = SystemTime::default();
    // SAFETY: GetLocalTime only fills the struct we pass; it has the SYSTEMTIME layout (eight u16).
    unsafe { GetLocalTime(&mut t) };
    format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03}", t.y, t.mo, t.d, t.h, t.mi, t.s, t.ms)
}

#[cfg(not(windows))]
fn local_time() -> String {
    format!("{:?}", std::time::SystemTime::now())
}

/// Start listening for the CamOS phone app. `key` is the same 8-character
/// pairing key GamepadOS uses, so one QR scan pairs both apps.
pub fn start(key: String) -> Result<(), String> {
    super::media_available()?;
    let l = TcpListener::bind(("0.0.0.0", CAMERA_PORT)).map_err(|e| format!("tcp/{CAMERA_PORT}: {e}"))?;
    start_discovery(key.clone());
    std::thread::Builder::new()
        .name("camos-listen".into())
        .spawn(move || {
            for conn in l.incoming() {
                let Ok(c) = conn else { continue };
                if GREETING.fetch_add(1, Ordering::SeqCst) >= MAX_GREETING {
                    GREETING.fetch_sub(1, Ordering::SeqCst);
                    continue;
                }
                let key = key.clone();
                if std::thread::Builder::new().name("camos-phone".into()).spawn(move || phone(c, &key)).is_err() {
                    GREETING.fetch_sub(1, Ordering::SeqCst);
                }
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// One connection, from the greeting to the end. The camera is taken only after the greeting: until 2.4.2 it was taken
/// by just connecting, so a device without the key could keep the phone out.
fn phone(mut c: TcpStream, key: &str) {
    let peer = c.peer_addr().map(|a| a.to_string()).unwrap_or_default();
    let greeted = greet(&mut c, key);
    GREETING.fetch_sub(1, Ordering::SeqCst);
    let (hello, cable) = match greeted {
        Ok(Some(h)) => h,
        Ok(None) => return,
        Err(e) => return set_error(format!("phone {peer}: {e}")),
    };
    if !take_camera(&c, &hello.name) {
        let _ = c.write_all(&proto::server_ack(proto::STATUS_BUSY));
        return;
    }
    if hello.check {
        // The phone's "is this PC ready?" check after pairing: key proven, nothing to stream.
        let _ = c.write_all(&proto::server_ack(proto::STATUS_OK));
        eprintln!("camos: {} checked this PC (ready)", hello.name);
    } else {
        match serve(&mut c, hello, cable) {
            Ok(()) => log(&format!("phone {peer} stopped streaming")),
            Err(e) => set_error(format!("phone {peer}: {e}")),
        }
        if let Ok(mut s) = STATUS.lock() {
            s.live = false;
            s.fps = 0.0;
        }
        preview::clear();
        vcam::clear();
        super::record::stream_end();
        remote::detach();
    }
    if let Ok(mut g) = CURRENT.lock() {
        *g = None;
    }
}

/// Give the camera to this phone; false = another phone has it. When the SAME phone connects again while its old stream
/// is still closing (Stop → home screen check, or a Wi-Fi blip), the old one is closed and the phone is let in, instead
/// of being told "busy with another phone" (owner, 2026-11-22).
fn take_camera(c: &TcpStream, name: &str) -> bool {
    let Ok(ip) = c.peer_addr().map(|a| a.ip()) else { return false };
    let give_up = Instant::now() + Duration::from_millis(1500);
    let mut closing = false;
    loop {
        {
            let Ok(mut g) = CURRENT.lock() else { return false };
            match g.as_ref() {
                None => {
                    let Ok(conn) = c.try_clone() else { return false };
                    *g = Some(Current { ip, name: name.to_string(), conn });
                    return true;
                }
                Some(cur) if cur.ip == ip && cur.name == name => {
                    if !closing {
                        log(&format!("{name} ({ip}) came back (reconnect): closing its old stream"));
                        let _ = cur.conn.shutdown(std::net::Shutdown::Both);
                        closing = true;
                    }
                }
                Some(_) => return false,
            }
        }
        if Instant::now() >= give_up {
            return false;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// A phone on the USB cable: the adb tunnel (arrives as 127.0.0.1) or a USB-tether address. Like GamepadOS, the
/// cable itself is the trust: no pairing key needed.
pub fn on_the_cable(ip: std::net::IpAddr) -> bool {
    crate::net::needs_no_key(&ip.to_string(), &crate::netdetect::tether_subnets())
}

/// Answer "where is my PC?" broadcasts on UDP 7780 (proto.rs). A phone that proves the pairing key gets an answer
/// from any network (Wi-Fi after the PC's address changed); a phone without the key only on the USB cable.
fn start_discovery(key: String) {
    let sock = match std::net::UdpSocket::bind(("0.0.0.0", CAMERA_PORT)) {
        Ok(s) => s,
        Err(e) => { eprintln!("camos: discovery off (udp/{CAMERA_PORT}: {e})"); return; }
    };
    let name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "PC".into());
    let _ = std::thread::Builder::new().name("camos-discover".into()).spawn(move || {
        let mut buf = [0u8; 64];
        loop {
            let Ok((n, from)) = sock.recv_from(&mut buf) else { continue };
            let answer = match proto::check_discover(&key, &buf[..n]) {
                Some(proto::Discover::Keyed(nonce)) => Some(nonce),
                Some(proto::Discover::Keyless(nonce)) if on_the_cable(from.ip()) => Some(nonce),
                _ => None,
            };
            if let Some(nonce) = answer {
                let _ = sock.send_to(&proto::build_discover_reply(&nonce, CAMERA_PORT, &name), from);
            }
        }
    });
}

/// `read_exact` with one deadline for all of it. A plain read timeout starts again with every byte that arrives.
fn read_exact_by(c: &mut TcpStream, mut buf: &mut [u8], deadline: Instant) -> std::io::Result<()> {
    while !buf.is_empty() {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(ErrorKind::TimedOut.into());
        }
        c.set_read_timeout(Some(left))?;
        match c.read(buf) {
            Ok(0) => return Err(ErrorKind::UnexpectedEof.into()),
            Ok(n) => buf = &mut buf[n..],
            Err(e) if e.kind() == ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
    Ok(())
}

/// Who is this, and may it use the camera? Gives its hello and whether it is on the USB cable. `None` = it only knocked
/// (read our greeting, then hung up): the CamOS app looking for the USB-debugging tunnel. Normal, not an error.
fn greet(c: &mut TcpStream, key: &str) -> Result<Option<(proto::ClientHello, bool)>, String> {
    let deadline = Instant::now() + HELLO_TIME;
    c.set_nodelay(true).ok();

    // 1. Challenge.
    let mut nonce = [0u8; 16];
    crate::pairing::os_random(&mut nonce)?;
    c.write_all(&proto::server_hello(&nonce)).map_err(|e| e.to_string())?;

    // 2. The phone's answer.
    let mut fixed = [0u8; proto::CLIENT_HELLO_FIXED];
    match read_exact_by(c, &mut fixed, deadline) {
        Ok(()) => {}
        Err(e) if matches!(e.kind(), ErrorKind::UnexpectedEof | ErrorKind::ConnectionReset | ErrorKind::ConnectionAborted) => return Ok(None),
        Err(e) => return Err(format!("hello: {e}")),
    }
    let mut name = vec![0u8; proto::name_len(&fixed)];
    read_exact_by(c, &mut name, deadline).map_err(|e| format!("hello name: {e}"))?;
    let cable = c.peer_addr().map(|a| on_the_cable(a.ip())).unwrap_or(false);
    match proto::verify_client_hello_from(key, &nonce, &fixed, &name, cable) {
        Ok(h) => Ok(Some((h, cable))),
        Err(st) => {
            let _ = c.write_all(&proto::server_ack(st));
            Err(if st == proto::STATUS_BAD_KEY {
                "wrong pairing key — scan the QR again".into()
            } else {
                "bad hello".into()
            })
        }
    }
}

/// Stream from a phone that has the camera, until it stops.
fn serve(c: &mut TcpStream, hello: proto::ClientHello, cable: bool) -> Result<(), String> {
    c.set_read_timeout(Some(Duration::from_secs(5))).ok();
    c.write_all(&proto::server_ack(proto::STATUS_OK)).map_err(|e| e.to_string())?;
    // Smooth Wi-Fi mode (udp.rs): the phone asked, and it is not on the USB cable (the cable stays on TCP).
    let udp = if hello.udp && !cable { open_udp() } else { None };
    if hello.udp {
        let grant = udp.as_ref().and_then(|(s, t)| s.local_addr().ok().map(|a| (a.port(), *t)));
        c.write_all(&proto::udp_grant(grant)).map_err(|e| e.to_string())?;
    }
    log(&format!("{} ({}) streaming {}x{} @{}{}", hello.name, c.peer_addr().map(|a| a.ip().to_string()).unwrap_or_default(),
        hello.width, hello.height, hello.fps,
        if cable { " over the USB cable" } else if udp.is_some() { " over Wi-Fi (UDP)" } else { " over Wi-Fi (TCP)" }));
    // Direct 60 fps (Premium): the picture arrives as the camera sensor sees it and is turned upright here.
    let turning = Post { quarters: hello.rotate, mirror: hello.mirror, mark: hello.mark, fit: hello.fit };
    if !turning.is_nothing() {
        log(&format!("direct mode: turning the picture {}° clockwise{}{}{}", hello.rotate as u32 * 90,
            if hello.mirror { ", mirrored" } else { "" },
            if hello.mark { ", free-plan watermark stamped here" } else { "" },
            match hello.fit { 1 => ", fitted to 720p", 2 => ", fitted to 480p", _ => "" }));
    }
    let (up_w, up_h) = if hello.rotate % 2 == 1 { (hello.height, hello.width) } else { (hello.width, hello.height) };
    if let Ok(mut s) = STATUS.lock() {
        *s = CamStatus { live: true, device: hello.name.clone(), width: up_w as u32, height: up_h as u32, fps: 0.0, last_error: String::new() };
    }

    // 3. Frames.
    // From here on everything sent to the phone goes through remote::write_raw (one lock), because the window can
    // send requests on the same socket at any moment.
    remote::attach(c);
    remote::write_raw(&[proto::REQUEST_KEYFRAME]);
    // CCTV recording / motion (record.rs): a new stream, its encoded size and the turn it needs.
    super::record::stream_start(hello.width as u32, hello.height as u32, hello.rotate);
    let (w, h) = (hello.width as u32, hello.height as u32);
    let started = Instant::now();
    let Some((sock, token)) = udp else {
        let mut dec = H264Decoder::new().map_err(|e| format!("H.264 decoder: {e}"))?;
        return control_loop(c, started, Some((&mut dec, w, h)), turning);
    };
    // UDP mode: the video arrives on its own thread; this one keeps the TCP connection (settings, "still here"
    // pings) and notices when the phone leaves.
    let phone = c.peer_addr().map_err(|e| e.to_string())?.ip();
    let tcp = c.try_clone().map_err(|e| e.to_string())?;
    let stop = std::sync::Arc::new(AtomicBool::new(false));
    let stop2 = stop.clone();
    let video = std::thread::Builder::new()
        .name("camos-udp".into())
        .spawn(move || {
            let r = udp_loop(sock, token, phone, w, h, &stop2, turning);
            if r.is_err() {
                // However the video ended: closing the connection makes the phone notice, and come back.
                let _ = tcp.shutdown(std::net::Shutdown::Both);
            }
            r
        })
        .map_err(|e| e.to_string())?;
    let r = control_loop(c, started, None, turning);
    stop.store(true, Ordering::SeqCst);
    let v = video.join().unwrap_or_else(|_| Err("video thread stopped unexpectedly".into()));
    // A video-side reason (UDP silent, decoder failing) explains the end better than "connection closed".
    v.and(r)
}

/// The phone adds a line about its camera to every state message ("cam": which mode, size, frame-rate range, what
/// the camera really gives). Written to camos.log when it changes, at most every 5 s, so a "60 fps shows 30"
/// report can be explained from the log alone (owner, 2026-11-23).
fn log_camera_facts(payload: &[u8], last: &mut Option<(String, Instant)>) {
    let Ok(v) = serde_json::from_slice::<serde_json::Value>(payload) else { return };
    let Some(line) = v.get("cam").and_then(|c| c.as_str()) else { return };
    let line: String = line.chars().filter(|c| !c.is_control()).take(240).collect();
    let due = last.as_ref().is_none_or(|(prev, at)| *prev != line && at.elapsed() >= Duration::from_secs(5));
    if due {
        log(&format!("phone camera: {line}"));
        *last = Some((line, Instant::now()));
    }
}

/// A UDP socket for one phone's video, and the token its packets must carry.
fn open_udp() -> Option<(std::net::UdpSocket, [u8; 8])> {
    let sock = std::net::UdpSocket::bind(("0.0.0.0", 0)).map_err(|e| log(&format!("UDP mode off: {e}"))).ok()?;
    crate::winperf::tune_socket(&sock); // 1 MB buffers: a 1080p key frame arrives as ~300 packets at once
    sock.set_read_timeout(Some(Duration::from_millis(10))).ok()?;
    let mut token = [0u8; 8];
    crate::pairing::os_random(&mut token).ok()?;
    Some((sock, token))
}

/// Frames delivered: to the window preview and to "CamOS Camera", with the frame rate the window shows.
struct Sink {
    frames: u32,
    window: Instant,
    errors: u32,
    /// Waiting for a full picture: at the start, and after a broken or skipped one. Asked for again every second until
    /// one has come (until 2.4.2 an ask within a second of the last one was dropped: a frozen picture for up to 10 s).
    want_key: bool,
    last_key_ask: Instant,
    /// What the PC does to each picture in direct 60 fps mode (nothing otherwise).
    turning: Post,
}

/// Direct 60 fps: the phone can't touch the picture, so the PC turns it upright and, on the free plan, shrinks it to
/// the plan's size and stamps the watermark (proto.rs hello flags; turn.rs).
#[derive(Clone, Copy)]
struct Post {
    quarters: u8,
    mirror: bool,
    mark: bool,
    fit: u8,
}

impl Post {
    fn is_nothing(&self) -> bool {
        self.quarters == 0 && !self.mirror && !self.mark && self.fit == 0
    }

    fn apply(&self, w: u32, h: u32, nv12: Vec<u8>) -> (u32, u32, Vec<u8>) {
        let (w, h, nv12) = if self.quarters != 0 || self.mirror {
            match turn::turn_nv12(w, h, &nv12, self.quarters, self.mirror) {
                Some(t) => t,
                None => (w, h, nv12),
            }
        } else {
            (w, h, nv12)
        };
        let (bw, bh) = match self.fit { 1 => (1280, 720), 2 => (854, 480), _ => (u32::MAX, u32::MAX) };
        let (bw, bh) = if h > w { (bh, bw) } else { (bw, bh) };
        let (w, h, mut nv12) = turn::fit_nv12(w, h, nv12, bw, bh);
        if self.mark {
            turn::watermark_nv12(w, h, &mut nv12);
        }
        (w, h, nv12)
    }
}

impl Sink {
    fn new(turning: Post) -> Self {
        Sink { frames: 0, window: Instant::now(), errors: 0, want_key: true, last_key_ask: Instant::now(), turning }
    }

    /// `key`: this is a full picture.
    fn decode(&mut self, dec: &mut H264Decoder, data: &[u8], pts_us: u64, key: bool, w: u32, h: u32) -> Result<(), String> {
        let frames = &mut self.frames;
        let post = self.turning;
        let mut on_frame = |fw: u32, fh: u32, nv12: Vec<u8>| {
            *frames += 1;
            let (fw, fh, nv12) = if post.is_nothing() { (fw, fh, nv12) } else { post.apply(fw, fh, nv12) };
            preview::offer(fw, fh, &nv12);
            super::record::on_picture(fw, fh, &nv12);
            vcam::publish(fw, fh, nv12);
        };
        // CCTV recording gets the picture exactly as the phone sent it (no re-compressing; record.rs).
        super::record::on_frame(data, pts_us);
        if let Err(e) = dec.decode(data, pts_us, w, h, &mut on_frame) {
            self.errors += 1;
            eprintln!("camos: decode error {e} (#{})", self.errors);
            // A broken frame poisons everything until the next key frame.
            self.ask_key();
            // Only broken frames IN A ROW end the stream (30 = about a second of nothing usable). The old total
            // count never reset, so a long call on weak Wi-Fi eventually stopped for no current reason.
            if self.errors > 30 {
                return Err(format!("decoder keeps failing: {e}"));
            }
        } else {
            self.errors = 0;
            if key {
                self.want_key = false;
            }
        }
        Ok(())
    }

    fn ask_key(&mut self) {
        self.want_key = true;
        if self.key_ask_due() {
            remote::write_raw(&[proto::REQUEST_KEYFRAME]);
        }
    }

    /// Key-frame asks are limited to one a second: asking on every broken frame made the phone send full pictures
    /// back to back on weak Wi-Fi, which is what kept 1080p from ever recovering.
    fn key_ask_due(&mut self) -> bool {
        let due = self.want_key && self.last_key_ask.elapsed() >= Duration::from_secs(1);
        if due {
            self.last_key_ask = Instant::now();
        }
        due
    }

    fn tick(&mut self) {
        if self.key_ask_due() {
            remote::write_raw(&[proto::REQUEST_KEYFRAME]);
        }
        if self.window.elapsed() >= Duration::from_secs(1) {
            let fps = self.frames as f32 / self.window.elapsed().as_secs_f32();
            if let Ok(mut s) = STATUS.lock() {
                s.fps = fps;
            }
            self.frames = 0;
            self.window = Instant::now();
        }
    }
}

/// The TCP side: video frames (TCP mode, `video` = decoder + size), the phone's state, "still here" pings.
fn control_loop(c: &mut TcpStream, started: Instant, mut video: Option<(&mut H264Decoder, u32, u32)>, turning: Post) -> Result<(), String> {
    let mut sink = Sink::new(turning);
    let mut hdr = [0u8; proto::FRAME_HEADER_LEN];
    let mut payload = Vec::new();
    let mut last_cam: Option<(String, Instant)> = None;
    loop {
        match c.read_exact(&mut hdr) {
            Ok(()) => {}
            // The phone closing the connection (Stop, app closed, Wi-Fi gone) is a normal end.
            Err(e) if matches!(e.kind(), std::io::ErrorKind::UnexpectedEof | std::io::ErrorKind::ConnectionReset | std::io::ErrorKind::ConnectionAborted) => {
                log(&format!("connection closed ({:?}) after {:.0} s", e.kind(), started.elapsed().as_secs_f32()));
                return Ok(());
            }
            Err(e) if matches!(e.kind(), std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock) => {
                return Err(format!("nothing arrived from the phone for 5 s (Wi-Fi stalled) after {:.0} s of streaming", started.elapsed().as_secs_f32()));
            }
            Err(e) => return Err(format!("stream: {e}")),
        }
        let fh = proto::parse_frame_header(&hdr)?;
        if fh.flags & (proto::FLAG_STATE | proto::FLAG_PING) != 0 && fh.len > proto::MAX_STATE {
            return Err(format!("state message too large ({} bytes)", fh.len));
        }
        payload.resize(fh.len, 0);
        c.read_exact(&mut payload).map_err(|e| format!("frame: {e}"))?;
        if fh.flags & proto::FLAG_STATE != 0 {
            // The phone's settings and what its plan allows, for the window's controls. Not video.
            let first = remote::state().is_none();
            remote::on_state(&payload);
            if first {
                // Heat Manager "Balanced": tell the phone straight away whether an app is using the camera, and at what
                // frame rate (it also learns that this PC can tell it). Until 2.4.2 this was sent before the phone's
                // first message, when `send` still throws everything away: 60 fps stayed 30 with OBS already open.
                let _ = remote::send(&super::vcam::app_json());
            }
            log_camera_facts(&payload, &mut last_cam);
            continue;
        }
        if fh.flags & proto::FLAG_PING != 0 {
            continue;
        }
        if let Some((dec, w, h)) = video.as_mut() {
            sink.decode(dec, &payload, fh.pts_us, fh.flags & proto::FLAG_KEY != 0, *w, *h)?;
            sink.tick();
        }
    }
}

/// UDP mode: receive the pieces, put pictures back together (udp.rs), ask for missing pieces, report losses to
/// the phone twice a second, decode. Ends when told to, or with an error after 5 s without video.
fn udp_loop(sock: std::net::UdpSocket, token: [u8; 8], phone: std::net::IpAddr, w: u32, h: u32, stop: &AtomicBool, turning: Post) -> Result<(), String> {
    crate::winperf::raise_receive_thread();
    let mut dec = H264Decoder::new().map_err(|e| format!("H.264 decoder: {e}"))?;
    let mut re = udp::Reassembler::new();
    let mut sink = Sink::new(turning);
    let mut buf = vec![0u8; 2048];
    let mut phone_addr: Option<std::net::SocketAddr> = None;
    let started = Instant::now();
    let mut last_rx = Instant::now();
    let mut last_report = Instant::now();
    let (mut total_rx, mut total_lost, mut total_skipped, mut nacks) = (0u64, 0u64, 0u64, 0u64);
    let result = loop {
        if stop.load(Ordering::SeqCst) {
            break Ok(());
        }
        match sock.recv_from(&mut buf) {
            Ok((n, from)) if from.ip() == phone => {
                if let Some(chunk) = udp::parse_video(&token, &buf[..n]) {
                    re.push(&chunk);
                    last_rx = Instant::now();
                    phone_addr = Some(from);
                } else if let Some(spare) = udp::parse_parity(&token, &buf[..n]) {
                    re.push_parity(&spare);
                    last_rx = Instant::now();
                    phone_addr = Some(from);
                }
            }
            Ok(_) => {} // someone else: ignored
            Err(e) if matches!(e.kind(), std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock) => {}
            // Windows reports "the phone's port is closed" (an ICMP answer to our NACK/report) as an error on
            // the NEXT receive; that is not fatal, the phone may simply be reconnecting.
            Err(e) if e.kind() == std::io::ErrorKind::ConnectionReset => {}
            // ...and a packet bigger than `buf` as error 10040. The phone's are never that big: a stranger's.
            Err(e) if e.raw_os_error() == Some(10040) => {}
            Err(e) => break Err(format!("udp: {e}")),
        }
        let now = Instant::now();
        let mut failed = None;
        for ev in re.poll(now) {
            match ev {
                udp::Event::Frame { data, pts_us, key } => {
                    if let Err(e) = sink.decode(&mut dec, &data, pts_us, key, w, h) {
                        failed = Some(e);
                        break;
                    }
                }
                udp::Event::Nack { frame, missing } => {
                    if let Some(a) = phone_addr {
                        nacks += 1;
                        if missing.is_empty() {
                            let _ = sock.send_to(&udp::build_nack(&token, frame, &[]), a);
                        }
                        for part in missing.chunks(udp::NACK_MAX) {
                            let _ = sock.send_to(&udp::build_nack(&token, frame, part), a);
                        }
                    }
                }
                udp::Event::NeedKey => sink.ask_key(),
            }
        }
        if let Some(e) = failed {
            break Err(e);
        }
        if now.duration_since(last_report) >= Duration::from_millis(500) {
            last_report = now;
            let r = re.take_report();
            total_rx += r.received as u64;
            total_lost += r.lost as u64;
            total_skipped += r.skipped as u64;
            if let Some(a) = phone_addr {
                let _ = sock.send_to(&udp::build_report(&token, &r), a);
            }
        }
        if now.duration_since(last_rx) > Duration::from_secs(5) {
            break Err(if phone_addr.is_none() {
                "no video arrived over UDP (Wi-Fi may block it; the phone falls back to TCP)".into()
            } else {
                format!("no video over UDP for 5 s (Wi-Fi stalled) after {:.0} s", started.elapsed().as_secs_f32())
            });
        }
        sink.tick();
    };
    let sent = total_rx + total_lost;
    log(&format!(
        "UDP: {total_rx} packets, {total_lost} lost ({:.1} %), {} rebuilt from spares, {nacks} asks to resend, {total_skipped} pictures skipped",
        if sent > 0 { total_lost as f64 * 100.0 / sent as f64 } else { 0.0 },
        re.recovered()
    ));
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A connection to ourselves: the phone's end and the PC's. (127.0.0.1 = on the cable: no key needed.)
    fn connect() -> (TcpStream, TcpStream) {
        let l = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let phone = TcpStream::connect(l.local_addr().unwrap()).unwrap();
        phone.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        (phone, l.accept().unwrap().0)
    }

    /// Serve one connection as `start` does.
    fn serve_phone(pc: TcpStream) -> std::thread::JoinHandle<()> {
        GREETING.fetch_add(1, Ordering::SeqCst);
        std::thread::spawn(move || phone(pc, "secret"))
    }

    /// A phone asks "is this PC ready?": the PC's answer.
    fn ask(name: &str) -> u8 {
        let (mut phone, pc) = connect();
        let served = serve_phone(pc);
        let mut greeting = [0u8; proto::SERVER_HELLO_LEN];
        phone.read_exact(&mut greeting).unwrap();
        let nonce = greeting[5..21].try_into().unwrap();
        let hello = proto::ClientHello { width: 1280, height: 720, fps: 30, name: name.into(), check: true, udp: false, rotate: 0, mirror: false, mark: false, fit: 0 };
        phone.write_all(&proto::build_client_hello("", &nonce, &hello)).unwrap();
        let mut ack = [0u8; 5];
        phone.read_exact(&mut ack).unwrap();
        served.join().unwrap();
        ack[4]
    }

    /// One test, because there is only one camera.
    #[test]
    fn the_camera_goes_only_to_a_phone_that_said_hello_and_stays_with_it() {
        // A device that connects and says nothing keeps nobody out.
        let (silent, pc) = connect();
        let knocked = serve_phone(pc);
        assert_eq!(ask("A"), proto::STATUS_OK);
        drop(silent);
        knocked.join().unwrap();

        // A streams. A knock, and another phone behind the same address (two phones on USB debugging), change nothing.
        let (mut a, a_pc) = connect();
        assert!(take_camera(&a_pc, "A"));
        let (knock, pc) = connect();
        let knocked = serve_phone(pc);
        drop(knock);
        knocked.join().unwrap();
        assert_eq!(ask("B"), proto::STATUS_BUSY);
        a.set_read_timeout(Some(Duration::from_millis(50))).unwrap();
        let still_open = a.read(&mut [0u8; 1]).unwrap_err().kind();
        assert!(matches!(still_open, ErrorKind::TimedOut | ErrorKind::WouldBlock), "{still_open:?}");

        // A comes back while its old connection still hangs: that one is closed (the app then hangs up on its side too)
        // and A is let in.
        let hang_up = std::thread::spawn(move || {
            a.set_read_timeout(None).unwrap();
            let _ = a.read(&mut [0u8; 1]);
        });
        let old = std::thread::spawn(move || {
            let mut a_pc = a_pc;
            let _ = a_pc.read(&mut [0u8; 1]);
            *CURRENT.lock().unwrap() = None;
        });
        assert_eq!(ask("A"), proto::STATUS_OK);
        hang_up.join().unwrap();
        old.join().unwrap();
        assert!(CURRENT.lock().unwrap().is_none());
        assert_eq!(GREETING.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn a_hello_that_trickles_in_runs_out_of_time() {
        let (mut phone, mut pc) = connect();
        let trickle = std::thread::spawn(move || {
            while phone.write_all(b"x").is_ok() {
                std::thread::sleep(Duration::from_millis(100));
            }
        });
        let t0 = Instant::now();
        let e = read_exact_by(&mut pc, &mut [0u8; 1000], t0 + Duration::from_millis(500)).unwrap_err();
        assert!(matches!(e.kind(), ErrorKind::TimedOut | ErrorKind::WouldBlock), "{e}");
        assert!(t0.elapsed() < Duration::from_secs(3));
        drop(pc);
        trickle.join().unwrap();
    }

    /// By this the phone chooses 30 or 60 fps (Heat Manager "Balanced").
    #[test]
    fn a_phone_hears_at_the_start_whether_an_app_uses_the_camera() {
        let _turn = remote::ONE_PHONE.lock().unwrap_or_else(|e| e.into_inner());
        let (mut phone, mut pc) = connect();
        remote::attach(&pc);
        let turning = Post { quarters: 0, mirror: false, mark: false, fit: 0 };
        let served = std::thread::spawn(move || control_loop(&mut pc, Instant::now(), None, turning));
        let state = b"\0\0\0\x10\0\0\0\0\0\0\0\0\x08{\"premium\":true}";
        let told = proto::remote_command(&super::super::vcam::app_json()).unwrap();
        let mut got = vec![0u8; told.len()];
        phone.write_all(state).unwrap();
        phone.read_exact(&mut got).unwrap();
        assert_eq!(got, told);
        // Once, not after each of the phone's messages.
        phone.write_all(state).unwrap();
        phone.set_read_timeout(Some(Duration::from_millis(100))).unwrap();
        assert!(phone.read(&mut [0u8; 1]).is_err());
        drop(phone);
        served.join().unwrap().unwrap();
        remote::detach();
    }

    #[test]
    fn a_full_picture_is_asked_for_until_one_has_come() {
        let mut s = Sink::new(Post { quarters: 0, mirror: false, mark: false, fit: 0 });
        let a_second = Duration::from_millis(1001);
        assert!(!s.key_ask_due(), "the stream has just asked for its first one");
        s.last_key_ask -= a_second;
        assert!(s.key_ask_due(), "none has come: again");
        assert!(!s.key_ask_due(), "but once a second");
        s.want_key = false; // one was decoded
        s.last_key_ask -= a_second;
        assert!(!s.key_ask_due());
        // The next loss comes right after an ask: too early to ask now, but not forgotten.
        s.last_key_ask = Instant::now();
        s.ask_key();
        s.last_key_ask -= a_second;
        assert!(s.key_ask_due());
    }
}
