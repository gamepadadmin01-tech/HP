//! Developer check for CCTV recording (camera/mp4.rs), not shipped: re-pack a real H.264 stream the way the
//! recorder does, so a real player (ffmpeg / ffprobe) can confirm the file plays.
//!
//!   cargo run --example mp4_check -- in.h264 out.mp4 [fps]
//!
//! `in.h264` must be Annex-B with access-unit delimiters (ffmpeg: -x264-params aud=1), like the phone's stream
//! (one picture per message, parameter sets on key frames).

use pc_server_rs::camera::mp4::{Fmp4, split_au};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (input, output) = (&args[1], &args[2]);
    let fps: u64 = args.get(3).and_then(|s| s.parse().ok()).unwrap_or(30);
    let data = std::fs::read(input).expect("read input");
    // Split into access units at each delimiter (00 00 00 01 09).
    let mut starts: Vec<usize> = data.windows(5).enumerate()
        .filter(|(_, w)| w[..4] == [0, 0, 0, 1] && w[4] & 0x1f == 9).map(|(i, _)| i).collect();
    starts.push(data.len());
    let aus: Vec<&[u8]> = starts.windows(2).map(|w| &data[w[0]..w[1]]).collect();
    let first = split_au(aus[0]);
    let (sps, pps) = (first.sps.clone().expect("first AU has an SPS"), first.pps.clone().expect("and a PPS"));
    let file = std::io::BufWriter::new(std::fs::File::create(output).expect("create output"));
    let mut f = Fmp4::create(file, 1280, 720, 0, &sps, &pps).expect("header");
    let mut keys = 0;
    for (k, au) in aus.iter().enumerate() {
        let a = split_au(au);
        if a.key { keys += 1; }
        // A little jitter, like timestamps from a phone over Wi-Fi.
        let jitter = if k % 3 == 1 { 2_000 } else { 0 };
        f.push(a.data, k as u64 * 1_000_000 / fps + jitter, a.key).expect("write");
    }
    let bytes = f.bytes;
    f.finish().expect("finish");
    println!("{} pictures ({keys} key frames) -> {output} ({bytes} bytes)", aus.len());
}
