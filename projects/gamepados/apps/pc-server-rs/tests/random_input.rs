//! Random, damaged, repeated and late input must never crash the server, and must never leave a controller behind.
//!
//! The release build ends the whole program on any panic (`panic = "abort"`), in the middle of a game. So everything
//! that reads bytes from the network is fed here with bytes no phone would send. `cargo test` builds with overflow
//! checks on, so a sum that would silently wrap in the release fails here too.
//!
//! The runs are repeatable: same seeds, same bytes. A longer run: `RANDOM_INPUT_ROUNDS=40 cargo test --test random_input`.

use std::collections::HashSet;
use std::net::SocketAddr;
use std::time::{Duration, Instant};

use pc_server_rs::camera::{motion, mp4, proto, remote, turn, udp};
use pc_server_rs::net::{AuthConfig, NullSink, Server};
use pc_server_rs::wire::Packet;
use pc_server_rs::{grx, player, ticket};

/// xorshift64*: small, repeatable, good enough to stir bytes.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next() % n.max(1) as u64) as usize
    }
    fn chance(&mut self, percent: usize) -> bool {
        self.below(100) < percent
    }
    fn bytes(&mut self, n: usize) -> Vec<u8> {
        (0..n).map(|_| self.next() as u8).collect()
    }
    /// Flip bits, cut off, lengthen or empty a message.
    fn damage(&mut self, data: &mut Vec<u8>) {
        match self.below(5) {
            0 => {
                for _ in 0..=self.below(4) {
                    if !data.is_empty() {
                        let i = self.below(data.len());
                        data[i] ^= 1 << self.below(8);
                    }
                }
            }
            1 => data.truncate(self.below(data.len() + 1)),
            2 => {
                let more = self.below(60);
                let extra = self.bytes(more);
                data.extend(extra);
            }
            3 => {
                let first = data.first().copied().unwrap_or(0);
                let n = self.below(600);
                *data = self.bytes(n);
                if let Some(b) = data.first_mut() {
                    *b = first; // still sorted as the same kind of message
                }
            }
            _ => {
                if data.len() >= 8 {
                    let at = self.below(data.len() - 7);
                    let v = [0u64, u64::MAX, 1 << 63, u32::MAX as u64][self.below(4)];
                    data[at..at + 8].copy_from_slice(&v.to_le_bytes());
                }
            }
        }
    }
}

fn rounds() -> usize {
    std::env::var("RANDOM_INPUT_ROUNDS").ok().and_then(|v| v.parse().ok()).unwrap_or(1)
}

const KEY: u32 = 0x777a_51b3;

/// A phone as the server sees it: a clock, an address it may change, and encryption keys once it shook hands.
struct Phone {
    clock_off: u64,
    ip: [u8; 4],
    secret: Option<x25519_dalek::StaticSecret>,
    sender: Option<grx::GrxSender>,
}

impl Phone {
    fn addr(&self) -> SocketAddr {
        SocketAddr::from((self.ip, 5000))
    }
    fn frame(&self, rng: &mut Rng, t: Duration) -> Vec<u8> {
        let mut ts = self.clock_off + t.as_nanos() as u64;
        if rng.chance(5) {
            ts = [0, 1, u64::MAX, ts.wrapping_sub(20_000_000_000), ts + 5_000_000_000, 1_700_000_000_000][rng.below(6)];
        }
        let b = rng.bytes(8);
        Packet {
            ts,
            buttons: rng.next() as u16,
            lt: b[0],
            rt: b[1],
            ls_x: b[2],
            ls_y: b[3],
            rs_x: b[4],
            rs_y: b[5],
            auth_token: if rng.chance(90) { KEY } else { [0, rng.next() as u32][rng.below(2)] },
        }
        .encode()
        .to_vec()
    }
}

/// Somebody on the network who has not seen the QR code tries to play: no key, a guessed one, or a handshake made with
/// the wrong one.
fn stranger_tries(srv: &mut Server<NullSink>, rng: &mut Rng, t: Duration, now: Instant) {
    let ip = [[192, 168, 1, 200], [10, 0, 9, 5], [10, 66, 40, 7], [172, 20, 10, 9]][rng.below(4)];
    let mut me = Phone { clock_off: 5, ip, secret: None, sender: None };
    let mut f = me.frame(rng, t);
    let token = [0, rng.next() as u32][rng.below(2)];
    f[16..20].copy_from_slice(&token.to_le_bytes());
    if rng.chance(30) {
        let secret = grx::new_ephemeral().unwrap();
        let mut hello = vec![grx::T_HELLO];
        hello.extend(x25519_dalek::PublicKey::from(&secret).to_bytes());
        hello.extend((grx::GRX_LTID.len() as u32).to_le_bytes());
        hello.extend(grx::GRX_LTID);
        if let Some(sh) = srv.handle_datagram(&hello, me.addr(), now).hs {
            let their: [u8; 32] = sh[1..33].try_into().unwrap();
            let guess = grx::psk_from_pairing_key("00000000");
            let keys = grx::handshake(&secret, &their, &guess, grx::GRX_LTID, true);
            let mut confirm = vec![grx::T_CONFIRM];
            confirm.extend(grx::confirm_tag(&keys.confirm, &keys.transcript, grx::ROLE_CLIENT));
            srv.handle_datagram(&confirm, me.addr(), now);
            me.sender = Some(grx::GrxSender::new(&keys.c2s, grx::DIR_C2S));
        }
        f = me.sender.as_mut().map_or(f.clone(), |s| s.seal(&f).unwrap());
    }
    let pile = [f.as_slice(), f.as_slice()];
    srv.handle_batch(&pile[..1 + rng.below(2)], me.addr(), now);
    let key = pc_server_rs::net::session_key(&me.addr());
    assert!(srv.sessions.get(&key).is_none(), "a device without the key got a controller ({key}, token {token:#x})");
}

/// UDP, encrypted UDP and USB debugging together, with phones that come, go, change address and send rubbish, while
/// time jumps ahead and strangers try to join. After every step: at most 4 controllers, no slot used twice, and exactly
/// as many virtual pads plugged in as there are connected phones.
#[test]
fn phone_link_survives_anything() {
    let psk = grx::psk_from_pairing_key("777a51b3");
    for round in 0..rounds() {
        for seed in 1..=6u64 {
            let mut rng = Rng(seed * 7919 + round as u64 * 104_729 + 1);
            let auth = AuthConfig { expected_hash: KEY, tether_subnets: vec!["10.66.39".into()] };
            let mut srv = Server::new(NullSink::default(), auth);
            srv.grx_psk = Some(psk);
            let start = Instant::now();
            let mut t = Duration::from_secs(100);
            let mut last_tick = t;
            let mut phones: Vec<Phone> = (0..7)
                .map(|i| Phone {
                    clock_off: rng.next() % 900_000_000_000_000,
                    ip: [[192, 168, 1, 50 + i], [10, 66, 39, i + 2], [192, 168, 43, i + 1], [127, 0, 0, i + 1]][rng.below(4)],
                    secret: None,
                    sender: None,
                })
                .collect();
            let mut heard: Vec<Vec<u8>> = Vec::new(); // recorded messages, played back later
            let mut usb: Vec<(String, Instant)> = Vec::new();
            let mut usb_seq = 0;
            let mut moved = 0;

            for step in 0..6000 {
                t += Duration::from_micros(match rng.below(200) {
                    0 => 700_000,
                    1 => 4_000_000,
                    2 if rng.chance(10) => 700_000_000,
                    _ => rng.below(20_000) as u64,
                });
                let now = start + t;
                let who = rng.below(phones.len());
                if rng.chance(1) {
                    phones[who].ip[3] = 60 + rng.below(100) as u8; // a new address, the same clock and keys
                }
                let addr = phones[who].addr();
                if rng.chance(5) {
                    stranger_tries(&mut srv, &mut rng, t, now);
                }

                match rng.below(12) {
                    // A handshake, complete or not, sometimes damaged.
                    0 => {
                        let secret = grx::new_ephemeral().unwrap();
                        let mut hello = vec![grx::T_HELLO];
                        hello.extend(x25519_dalek::PublicKey::from(&secret).to_bytes());
                        hello.extend((grx::GRX_LTID.len() as u32).to_le_bytes());
                        hello.extend(grx::GRX_LTID);
                        if rng.chance(25) {
                            rng.damage(&mut hello);
                        }
                        let r = srv.handle_datagram(&hello, addr, now);
                        if let Some(sh) = r.hs {
                            assert_eq!((sh.len(), sh[0]), (65, grx::T_SHELLO));
                            let their: [u8; 32] = sh[1..33].try_into().unwrap();
                            let keys = grx::handshake(&secret, &their, &psk, grx::GRX_LTID, true);
                            let mut confirm = vec![grx::T_CONFIRM];
                            confirm.extend(grx::confirm_tag(&keys.confirm, &keys.transcript, grx::ROLE_CLIENT));
                            if rng.chance(15) {
                                rng.damage(&mut confirm);
                            }
                            if rng.chance(85) {
                                srv.handle_datagram(&confirm, addr, now);
                            }
                            phones[who].sender = Some(grx::GrxSender::new(&keys.c2s, grx::DIR_C2S));
                            phones[who].secret = Some(secret);
                        }
                    }
                    // USB debugging: a link opens, sends input or rubbish, and closes like ws.rs closes it.
                    1 => {
                        if usb.len() < 3 && rng.chance(20) {
                            usb_seq += 1;
                            usb.push((format!("usb:{usb_seq}"), now));
                        }
                        if !usb.is_empty() {
                            let i = rng.below(usb.len());
                            let (key, opened) = usb[i].clone();
                            let mut f = phones[who].frame(&mut rng, t);
                            if rng.chance(20) {
                                rng.damage(&mut f);
                            }
                            srv.handle_ws_frame(&key, opened, &f, now);
                            if rng.chance(5) {
                                usb.remove(i);
                                if let Some(s) = srv.sessions.remove(&key) {
                                    pc_server_rs::net::PadSink::release(&mut srv.sink, s.slot);
                                }
                            }
                        }
                    }
                    // Names, tickets and pure noise.
                    2 => {
                        let mut f = if rng.chance(50) { player::name_frame("Ravi 🎮").to_vec() } else { rng.bytes(ticket::TICKET_LEN) };
                        if rng.chance(50) {
                            rng.damage(&mut f);
                        }
                        if player::looks_like_name(&f) {
                            if let Some(n) = player::parse_name(&f) {
                                assert!(n.chars().count() <= player::MAX_NAME_CHARS);
                                srv.set_player_name(&pc_server_rs::net::session_key(&addr), n, now);
                            }
                        }
                        if ticket::looks_like_ticket(&f) {
                            let _ = ticket::verify(&f);
                        }
                        srv.handle_datagram(&f, addr, now);
                    }
                    // Input: one to several frames in one pile, plain or encrypted, some old, some damaged.
                    _ => {
                        let mut pile: Vec<Vec<u8>> = Vec::new();
                        for _ in 0..=rng.below(5) {
                            let mut f = phones[who].frame(&mut rng, t);
                            if let Some(s) = phones[who].sender.as_mut() {
                                f = s.seal(&f).unwrap();
                            }
                            if rng.chance(10) && !heard.is_empty() {
                                f = heard[rng.below(heard.len())].clone();
                            }
                            if rng.chance(10) {
                                rng.damage(&mut f);
                            }
                            if heard.len() < 400 {
                                heard.push(f.clone());
                            } else {
                                let i = rng.below(400);
                                heard[i] = f.clone();
                            }
                            pile.push(f);
                        }
                        let refs: Vec<&[u8]> = pile.iter().map(|f| f.as_slice()).collect();
                        let key = pc_server_rs::net::session_key(&addr);
                        let (had, plugged) = (srv.sessions.get(&key).is_some(), srv.sink.acquired);
                        let r = srv.handle_batch(&refs, addr, now);
                        // Connected at a new address without a new pad: the phone kept its player number.
                        moved += (!had && srv.sessions.get(&key).is_some() && srv.sink.acquired == plugged) as u32;
                        if r.ack.is_some() {
                            assert!(
                                srv.sessions.get(&key).is_some(),
                                "answered a phone that has no controller"
                            );
                        }
                    }
                }

                if srv.next_due().is_some_and(|d| d <= now) {
                    srv.flush_due(now);
                }
                if t - last_tick >= Duration::from_secs(1) {
                    last_tick = t;
                    srv.idle_tick(now);
                    srv.telemetry();
                }

                let slots: Vec<usize> = srv.players().iter().map(|p| p.slot).collect();
                let distinct: HashSet<usize> = slots.iter().copied().collect();
                assert!(slots.len() <= 4 && slots.iter().all(|s| *s < 4), "seed {seed} step {step}: slots {slots:?}");
                assert_eq!(distinct.len(), slots.len(), "seed {seed} step {step}: two phones on one controller {slots:?}");
                assert_eq!(slots.len(), srv.sessions.count());
                assert_eq!(
                    srv.sink.acquired - srv.sink.released,
                    srv.sessions.count(),
                    "seed {seed} step {step}: virtual pads and connected phones differ"
                );
            }

            // The run must really have played, or it proves nothing.
            let did = srv.telemetry();
            assert!(
                did.packets_ok > 2000 && did.grx_ok > 2000 && did.pad_writes > 1000 && did.merged_presses > 1000
                    && did.held_releases > 200 && did.neutralized > 15 && did.packets_rejected > 8 && did.grx_dropped > 1000
                    && srv.sink.acquired > 30 && moved > 4,
                "seed {seed}: too little happened: {did:?}, {} pads, {moved} moved",
                srv.sink.acquired
            );

            // Everybody leaves: nothing may stay behind.
            for (key, _) in &usb {
                if let Some(s) = srv.sessions.remove(key) {
                    pc_server_rs::net::PadSink::release(&mut srv.sink, s.slot);
                }
            }
            let end = start + t + Duration::from_secs(4);
            srv.idle_tick(end);
            assert_eq!((srv.sessions.count(), srv.sink.acquired), (0, srv.sink.released), "a pad stayed plugged in");
            srv.idle_tick(end + Duration::from_secs(700));
            assert_eq!(srv.grx_session_count(), 0, "encryption keys of phones that left were kept for ever");
        }
    }
}

/// The camera's network messages: greeting, "where is my PC", frame headers, settings, video pieces.
#[test]
fn camera_messages_survive_anything() {
    let mut rng = Rng(0xCA11);
    let nonce = [7u8; 16];
    for _ in 0..60_000 * rounds() {
        let hello = proto::ClientHello {
            width: rng.next() as u16,
            height: rng.next() as u16,
            fps: rng.next() as u8,
            name: "Phone".into(),
            check: false,
            udp: true,
            rotate: rng.below(4) as u8,
            mirror: rng.chance(50),
            mark: rng.chance(50),
            fit: rng.below(4) as u8,
        };
        let mut m = proto::build_client_hello("777a51b3", &nonce, &hello);
        if rng.chance(50) {
            rng.damage(&mut m);
        }
        if m.len() >= proto::CLIENT_HELLO_FIXED {
            let fixed: [u8; proto::CLIENT_HELLO_FIXED] = m[..proto::CLIENT_HELLO_FIXED].try_into().unwrap();
            let name = &m[proto::CLIENT_HELLO_FIXED..];
            if let Ok(h) = proto::verify_client_hello_from("777a51b3", &nonce, &fixed, name, rng.chance(50)) {
                assert!((160..=3840).contains(&h.width) && (120..=2160).contains(&h.height));
                assert!(h.width % 2 == 0 && h.height % 2 == 0 && h.rotate < 4);
            }
        }
        let mut d = proto::build_discover(Some("777a51b3"), &nonce).to_vec();
        rng.damage(&mut d);
        let _ = proto::check_discover("777a51b3", &d);

        let head: [u8; proto::FRAME_HEADER_LEN] = rng.bytes(proto::FRAME_HEADER_LEN).try_into().unwrap();
        if let Ok(h) = proto::parse_frame_header(&head) {
            assert!(h.len > 0 && h.len <= proto::MAX_FRAME);
        }

        let mut state = br#"{"quality":1080,"fps":60,"zoom":1.5,"zoomMin":1,"zoomMax":8,"ev":-3,"fpsOptions":[15,30,60],"cctv":{"mode":"always","days":7,"gb":10,"dir":"C:\\x"},"name":"a","cam":"b"}"#.to_vec();
        rng.damage(&mut state);
        let _ = remote::parse_state(&state);
    }
}

/// Video pieces over Wi-Fi: lost, doubled, out of order, damaged, from another picture; time jumps.
#[test]
fn video_pieces_survive_anything() {
    let token = [9u8; 8];
    for seed in 1..=(8 * rounds() as u64) {
        let mut rng = Rng(seed * 31_337);
        let mut re = udp::Reassembler::new();
        let start = Instant::now();
        let mut t = Duration::ZERO;
        let mut frame = rng.next() as u32 / 2;
        let mut seq = frame;
        let (mut shown, mut asked, mut full) = (0, 0, 0);
        for _ in 0..400 {
            let key = rng.chance(15);
            let count = 1 + rng.below(if key { 60 } else { 8 }) as u16;
            let pieces: Vec<Vec<u8>> = (0..count).map(|i| {
                let n = if i + 1 == count { 1 + rng.below(udp::MAX_CHUNK) } else { udp::MAX_CHUNK };
                rng.bytes(n)
            }).collect();
            let total: usize = pieces.iter().map(|p| p.len()).sum();
            let mut packets: Vec<Vec<u8>> = Vec::new();
            for (i, p) in pieces.iter().enumerate() {
                seq = seq.wrapping_add(1);
                packets.push(udp::build_video(&token, &udp::Chunk {
                    flags: if key { udp::FLAG_KEY } else { 0 }, frame, idx: i as u16, count, pts_us: rng.next() >> 20, seq, data: p,
                }));
            }
            if count >= 2 && rng.chance(60) {
                let k = 2 + rng.below(8) as u8;
                for g in 0..count.div_ceil(k as u16) {
                    let lo = g as usize * k as usize;
                    let hi = (lo + k as usize).min(count as usize);
                    let xor = udp::xor_pieces(pieces[lo..hi].iter().map(|p| p.as_slice()));
                    seq = seq.wrapping_add(1);
                    packets.push(udp::build_parity(&token, &udp::Parity {
                        flags: if key { udp::FLAG_KEY } else { 0 }, frame, group: g, count, pts_us: 0, seq,
                        total: if rng.chance(95) { total as u32 } else { rng.next() as u32 }, k, xor: &xor,
                    }));
                }
            }
            for _ in 0..rng.below(6) {
                if packets.len() > 1 {
                    let (a, b) = (rng.below(packets.len()), rng.below(packets.len()));
                    packets.swap(a, b);
                }
            }
            for p in &mut packets {
                if rng.chance(8) {
                    continue; // lost
                }
                if rng.chance(4) {
                    // Damaged, but with the right token, so it gets past the first check.
                    rng.damage(p);
                    if p.len() >= 8 {
                        p[..8].copy_from_slice(&token);
                    }
                }
                for _ in 0..1 + rng.below(20) / 19 {
                    if let Some(c) = udp::parse_video(&token, p) {
                        re.push(&c);
                    } else if let Some(s) = udp::parse_parity(&token, p) {
                        re.push_parity(&s);
                    }
                }
                let _ = udp::parse_nack(&token, p);
                let _ = udp::parse_report(&token, p);
            }
            t += Duration::from_millis(if rng.chance(3) { 900 } else { rng.below(40) as u64 });
            for ev in re.poll(start + t) {
                match ev {
                    udp::Event::Frame { .. } => shown += 1,
                    udp::Event::Nack { missing, .. } => {
                        asked += 1;
                        for part in missing.chunks(udp::NACK_MAX) {
                            assert!(udp::parse_nack(&token, &udp::build_nack(&token, frame, part)).is_some());
                        }
                    }
                    udp::Event::NeedKey => full += 1,
                }
            }
            re.take_report();
            // The phone counts its pictures one by one (UdpLink.kt); now and then some never leave it.
            frame = frame.wrapping_add(if rng.chance(2) { 1 + rng.below(30) as u32 } else { 1 });
        }
        assert!(shown > 10 && asked > 80 && full > 6, "seed {seed}: too little happened: {shown} shown, {asked} asked, {full} full");
    }
}

/// Pictures of every odd size through the turning, shrinking, watermark and motion code, and random video data
/// through the recording code.
#[test]
fn pictures_and_recordings_survive_anything() {
    let mut rng = Rng(0x9171);
    for _ in 0..250 * rounds() {
        let (w, h) = (2 * (1 + rng.below(400)) as u32, 2 * (1 + rng.below(300)) as u32);
        let len = (w * h * 3 / 2) as usize;
        let mut pic: Vec<u8> = (0..len).map(|i| (i % 251) as u8).collect();
        if rng.chance(10) {
            pic.truncate(rng.below(len + 1)); // a cut-off picture must be refused, not read past its end
            let _ = turn::turn_nv12(w, h, &pic, rng.below(5) as u8, rng.chance(50));
            continue;
        }
        let (mut fw, mut fh, mut out) = (w, h, pic);
        if let Some((a, b, o)) = turn::turn_nv12(w, h, &out, rng.below(4) as u8, rng.chance(50)) {
            assert_eq!(o.len(), (a * b * 3 / 2) as usize);
            (fw, fh, out) = (a, b, o);
        }
        let (bw, bh) = [(1280, 720), (854, 480), (480, 854), (u32::MAX, u32::MAX), (100, 60)][rng.below(5)];
        let (a, b, mut o) = turn::fit_nv12(fw, fh, out, bw, bh);
        assert_eq!(o.len(), (a * b * 3 / 2) as usize, "{fw}x{fh} into {bw}x{bh} gave {a}x{b}");
        assert!(a > 0 && b > 0 && a % 2 == 0 && b % 2 == 0, "{fw}x{fh} into {bw}x{bh} gave {a}x{b}");
        turn::watermark_nv12(a, b, &mut o);
        let mut det = motion::Detector::default();
        for _ in 0..5 {
            if let Some(cells) = motion::grid(a as usize, b as usize, &o) {
                det.feed(&cells, motion::Sensitivity::High);
            }
            let i = rng.below(o.len());
            o[i..].fill(rng.next() as u8);
        }
    }
    for _ in 0..6000 * rounds() {
        let n = rng.below(300);
        let mut au = rng.bytes(n);
        for _ in 0..rng.below(6) {
            if au.len() > 5 {
                let at = rng.below(au.len() - 4);
                au[at..at + 4].copy_from_slice(&[0, 0, 0, 1]);
            }
        }
        let _ = mp4::annexb_nals(&au);
        let parts = mp4::split_au(&au);
        let (sps, pps) = (rng.below(70), rng.below(70));
        let (sps, pps) = (rng.bytes(sps), rng.bytes(pps));
        let _ = mp4::avcc(&sps, &pps);
        if rng.chance(10) {
            let mut f = mp4::Fmp4::create(Vec::new(), rng.next() as u32 % 5000, rng.next() as u32 % 5000, rng.below(4) as u8, &sps, &pps).unwrap();
            for _ in 0..rng.below(40) {
                let n = rng.below(50);
                f.push(rng.bytes(n), rng.next() >> rng.below(64), rng.chance(20)).unwrap();
            }
            f.finish().unwrap();
        }
        drop(parts);
    }
}
