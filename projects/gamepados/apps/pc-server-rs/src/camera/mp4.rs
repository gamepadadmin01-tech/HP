//! Saving the phone's video as MP4 without re-compressing it (CCTV recording, owner 2026-12-01).
//!
//! The phone already sends H.264. This file only re-packs it: the pictures are copied byte for byte into a
//! "fragmented" MP4 — a small header, then a short index + the pictures for every second or so. Two reasons:
//!   * almost no work for the PC (no encoder, no decoder), whatever the quality;
//!   * a power cut or crash mid-recording loses at most the last second: everything already written plays.
//! Plays in Windows Media Player / Films & TV, VLC, browsers and phones.
//!
//! Pure code (writes to any `Write`), unit-tested below.

use std::io::{self, Write};

/// One second's worth of pictures per fragment at most (a new key frame also starts one).
const FRAGMENT_US: u64 = 1_000_000;
/// The MP4 clock: 90 000 ticks a second (the usual video clock).
const TIMESCALE: u32 = 90_000;
/// Used when two pictures' times make no sense (a gap or a jump back): 1/30 s.
const DEFAULT_TICKS: u32 = TIMESCALE / 30;

/// The NAL units (H.264's building blocks) in an Annex-B access unit (start codes 00 00 01 / 00 00 00 01).
pub fn annexb_nals(au: &[u8]) -> Vec<&[u8]> {
    let mut starts = Vec::new();
    let mut i = 0;
    while i + 3 <= au.len() {
        if au[i] == 0 && au[i + 1] == 0 && au[i + 2] == 1 {
            starts.push(i + 3);
            i += 3;
        } else {
            i += 1;
        }
    }
    let mut out = Vec::with_capacity(starts.len());
    for (k, &s) in starts.iter().enumerate() {
        let mut e = if k + 1 < starts.len() { starts[k + 1] - 3 } else { au.len() };
        // A 4-byte start code leaves a trailing zero on the previous unit.
        while e > s && au[e - 1] == 0 && k + 1 < starts.len() { e -= 1; }
        if e > s { out.push(&au[s..e]); }
    }
    out
}

/// What one access unit holds, ready for MP4: its parameter sets (if any), the picture data with 4-byte lengths
/// instead of start codes, and whether it is a key frame (IDR) a file may start with.
#[derive(Debug, Default, PartialEq)]
pub struct Au {
    pub sps: Option<Vec<u8>>,
    pub pps: Option<Vec<u8>>,
    pub data: Vec<u8>,
    pub key: bool,
}

pub fn split_au(au: &[u8]) -> Au {
    let mut r = Au::default();
    for n in annexb_nals(au) {
        match n[0] & 0x1f {
            7 => r.sps = Some(n.to_vec()),
            8 => r.pps = Some(n.to_vec()),
            9 => {} // access unit delimiter: not needed in MP4
            t => {
                if t == 5 { r.key = true; }
                r.data.extend_from_slice(&(n.len() as u32).to_be_bytes());
                r.data.extend_from_slice(n);
            }
        }
    }
    r
}

fn bx(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
    let mut v = Vec::with_capacity(body.len() + 8);
    v.extend_from_slice(&((body.len() + 8) as u32).to_be_bytes());
    v.extend_from_slice(kind);
    v.extend_from_slice(body);
    v
}

fn full(kind: &[u8; 4], version: u8, flags: u32, body: &[u8]) -> Vec<u8> {
    let mut b = Vec::with_capacity(body.len() + 4);
    b.push(version);
    b.extend_from_slice(&flags.to_be_bytes()[1..]);
    b.extend_from_slice(body);
    bx(kind, &b)
}

fn cat(parts: &[&[u8]]) -> Vec<u8> {
    parts.concat()
}

/// The display matrix: `quarters` clockwise turns players apply to show the picture upright (direct 60 fps mode
/// sends the camera's own orientation; the PC window turns it, so the file says the same).
fn matrix(quarters: u8, w: u32, h: u32) -> [u8; 36] {
    let one = 0x0001_0000i32;
    let (a, b, c, d, tx, ty) = match quarters & 3 {
        1 => (0, one, -one, 0, (h as i32) << 16, 0),
        2 => (-one, 0, 0, -one, (w as i32) << 16, (h as i32) << 16),
        3 => (0, -one, one, 0, 0, (w as i32) << 16),
        _ => (one, 0, 0, one, 0, 0),
    };
    let vals = [a, b, 0, c, d, 0, tx, ty, 0x4000_0000];
    let mut m = [0u8; 36];
    for (k, v) in vals.iter().enumerate() { m[k * 4..k * 4 + 4].copy_from_slice(&v.to_be_bytes()); }
    m
}

/// The decoder's setup record (avcC) built from the stream's SPS and PPS.
pub fn avcc(sps: &[u8], pps: &[u8]) -> Vec<u8> {
    let mut b = vec![1, sps.get(1).copied().unwrap_or(66), sps.get(2).copied().unwrap_or(0), sps.get(3).copied().unwrap_or(31), 0xff, 0xe1];
    b.extend_from_slice(&(sps.len() as u16).to_be_bytes());
    b.extend_from_slice(sps);
    b.push(1);
    b.extend_from_slice(&(pps.len() as u16).to_be_bytes());
    b.extend_from_slice(pps);
    // High profiles carry four more fields (4:2:0, 8-bit — what every phone sends).
    if matches!(sps.get(1), Some(100 | 110 | 122 | 144)) { b.extend_from_slice(&[0xfd, 0xf8, 0xf8, 0]); }
    bx(b"avcC", &b)
}

fn header(w: u32, h: u32, quarters: u8, sps: &[u8], pps: &[u8]) -> Vec<u8> {
    let ftyp = bx(b"ftyp", &cat(&[b"isom", &0x200u32.to_be_bytes(), b"isom", b"iso6", b"avc1", b"mp41"]));
    let unity = matrix(0, w, h);
    let mvhd = full(b"mvhd", 0, 0, &cat(&[
        &[0u8; 8], &1000u32.to_be_bytes(), &0u32.to_be_bytes(), &0x0001_0000u32.to_be_bytes(), &0x0100u16.to_be_bytes(),
        &[0u8; 10], &unity, &[0u8; 24], &2u32.to_be_bytes(),
    ]));
    let tkhd = full(b"tkhd", 0, 3, &cat(&[
        &[0u8; 8], &1u32.to_be_bytes(), &[0u8; 4], &0u32.to_be_bytes(), &[0u8; 8], &[0u8; 2], &[0u8; 2], &[0u8; 2], &[0u8; 2],
        &matrix(quarters, w, h), &(w << 16).to_be_bytes(), &(h << 16).to_be_bytes(),
    ]));
    let mdhd = full(b"mdhd", 0, 0, &cat(&[&[0u8; 8], &TIMESCALE.to_be_bytes(), &0u32.to_be_bytes(), &0x55c4u16.to_be_bytes(), &[0u8; 2]]));
    let hdlr = full(b"hdlr", 0, 0, &cat(&[&[0u8; 4], b"vide", &[0u8; 12], b"CamOS\0"]));
    let vmhd = full(b"vmhd", 0, 1, &[0u8; 8]);
    let dinf = bx(b"dinf", &full(b"dref", 0, 0, &cat(&[&1u32.to_be_bytes(), &full(b"url ", 0, 1, &[])])));
    let mut compressor = [0u8; 32];
    compressor[0] = 5;
    compressor[1..6].copy_from_slice(b"CamOS");
    let avc1 = bx(b"avc1", &cat(&[
        &[0u8; 6], &1u16.to_be_bytes(), &[0u8; 16], &(w as u16).to_be_bytes(), &(h as u16).to_be_bytes(),
        &0x0048_0000u32.to_be_bytes(), &0x0048_0000u32.to_be_bytes(), &[0u8; 4], &1u16.to_be_bytes(), &compressor,
        &0x0018u16.to_be_bytes(), &0xffffu16.to_be_bytes(), &avcc(sps, pps),
    ]));
    let stsd = full(b"stsd", 0, 0, &cat(&[&1u32.to_be_bytes(), &avc1]));
    let empty = 0u32.to_be_bytes();
    let stbl = bx(b"stbl", &cat(&[
        &stsd, &full(b"stts", 0, 0, &empty), &full(b"stsc", 0, 0, &empty),
        &full(b"stsz", 0, 0, &[0u8; 8]), &full(b"stco", 0, 0, &empty),
    ]));
    let minf = bx(b"minf", &cat(&[&vmhd, &dinf, &stbl]));
    let mdia = bx(b"mdia", &cat(&[&mdhd, &hdlr, &minf]));
    let trak = bx(b"trak", &cat(&[&tkhd, &mdia]));
    let trex = full(b"trex", 0, 0, &cat(&[&1u32.to_be_bytes(), &1u32.to_be_bytes(), &[0u8; 12]]));
    let mvex = bx(b"mvex", &trex);
    let moov = bx(b"moov", &cat(&[&mvhd, &trak, &mvex]));
    cat(&[&ftyp, &moov])
}

struct Sample {
    data: Vec<u8>,
    pts_us: u64,
    key: bool,
}

/// A fragmented MP4 being written. Feed it access units (already `split_au`'d) in order; `finish` writes the last
/// fragment. The first sample must be a key frame (the recorder guarantees it).
pub struct Fmp4<W: Write> {
    w: W,
    seq: u32,
    decode_ticks: u64,
    pending: Vec<Sample>,
    last_ticks: u32,
    /// Bytes written so far (for the size limit and the window).
    pub bytes: u64,
}

impl<W: Write> Fmp4<W> {
    pub fn create(mut w: W, width: u32, height: u32, quarters: u8, sps: &[u8], pps: &[u8]) -> io::Result<Self> {
        let h = header(width, height, quarters, sps, pps);
        w.write_all(&h)?;
        w.flush()?;
        Ok(Self { w, seq: 0, decode_ticks: 0, pending: Vec::new(), last_ticks: DEFAULT_TICKS, bytes: h.len() as u64 })
    }

    pub fn push(&mut self, data: Vec<u8>, pts_us: u64, key: bool) -> io::Result<()> {
        if let Some(first) = self.pending.first() {
            if key || pts_us.saturating_sub(first.pts_us) >= FRAGMENT_US {
                self.flush_fragment(Some(pts_us))?;
            }
        }
        self.pending.push(Sample { data, pts_us, key });
        Ok(())
    }

    pub fn finish(mut self) -> io::Result<W> {
        self.flush_fragment(None)?;
        self.w.flush()?;
        Ok(self.w)
    }

    /// Ticks between two pictures, or the last good gap when the times jump (reconnect, clock change).
    fn ticks(&self, from_us: u64, to_us: u64) -> u32 {
        if to_us <= from_us || to_us - from_us > 2_000_000 { return self.last_ticks; }
        (((to_us - from_us) * TIMESCALE as u64 + 500_000) / 1_000_000).max(1) as u32
    }

    fn flush_fragment(&mut self, next_pts: Option<u64>) -> io::Result<()> {
        if self.pending.is_empty() { return Ok(()); }
        let samples = std::mem::take(&mut self.pending);
        let mut durs = Vec::with_capacity(samples.len());
        for k in 0..samples.len() {
            let to = if k + 1 < samples.len() { Some(samples[k + 1].pts_us) } else { next_pts };
            let d = match to { Some(t) => self.ticks(samples[k].pts_us, t), None => self.last_ticks };
            self.last_ticks = d;
            durs.push(d);
        }
        self.seq += 1;
        let mut entries = Vec::with_capacity(samples.len() * 12);
        for (s, d) in samples.iter().zip(&durs) {
            entries.extend_from_slice(&d.to_be_bytes());
            entries.extend_from_slice(&(s.data.len() as u32).to_be_bytes());
            // Key frame: depends on nothing. Others: depend on earlier pictures, not a sync point.
            entries.extend_from_slice(&(if s.key { 0x0200_0000u32 } else { 0x0101_0000u32 }).to_be_bytes());
        }
        let build = |offset: i32| {
            let mfhd = full(b"mfhd", 0, 0, &self.seq.to_be_bytes());
            let tfhd = full(b"tfhd", 0, 0x02_0000, &1u32.to_be_bytes());
            let tfdt = full(b"tfdt", 1, 0, &self.decode_ticks.to_be_bytes());
            let trun = full(b"trun", 0, 0x0701, &cat(&[&(samples.len() as u32).to_be_bytes(), &offset.to_be_bytes(), &entries]));
            let traf = bx(b"traf", &cat(&[&tfhd, &tfdt, &trun]));
            bx(b"moof", &cat(&[&mfhd, &traf]))
        };
        let size = build(0).len();
        let moof = build(size as i32 + 8);
        let payload: usize = samples.iter().map(|s| s.data.len()).sum();
        self.w.write_all(&moof)?;
        self.w.write_all(&((payload + 8) as u32).to_be_bytes())?;
        self.w.write_all(b"mdat")?;
        for s in &samples { self.w.write_all(&s.data)?; }
        self.w.flush()?;
        self.bytes += (moof.len() + 8 + payload) as u64;
        self.decode_ticks += durs.iter().map(|&d| d as u64).sum::<u64>();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SPS: &[u8] = &[0x67, 100, 0, 31, 0xac, 0xd9];
    const PPS: &[u8] = &[0x68, 0xeb, 0xe3];

    fn key_au() -> Vec<u8> {
        cat(&[&[0, 0, 0, 1], SPS, &[0, 0, 0, 1], PPS, &[0, 0, 0, 1, 0x65, 1, 2, 3]])
    }

    /// Top-level boxes: (type, size).
    fn boxes(b: &[u8]) -> Vec<(String, usize)> {
        let mut out = Vec::new();
        let mut i = 0;
        while i + 8 <= b.len() {
            let n = u32::from_be_bytes(b[i..i + 4].try_into().unwrap()) as usize;
            out.push((String::from_utf8_lossy(&b[i + 4..i + 8]).into_owned(), n));
            assert!(n >= 8 && i + n <= b.len(), "box overruns the file");
            i += n;
        }
        assert_eq!(i, b.len(), "boxes cover the file exactly");
        out
    }

    fn find(b: &[u8], kind: &[u8; 4]) -> usize {
        b.windows(4).position(|w| w == kind).expect("box present")
    }

    #[test]
    fn splits_annexb_into_units() {
        let au_bytes = key_au();
        let n = annexb_nals(&au_bytes);
        assert_eq!(n.len(), 3);
        assert_eq!(n[0], SPS);
        assert_eq!(n[1], PPS);
        assert_eq!(n[2], &[0x65, 1, 2, 3][..]);
        // A 4-byte start code's extra zero is not left on the end of the unit before it.
        assert_eq!(annexb_nals(&[0, 0, 1, 0x41, 5, 0, 0, 0, 1, 0x41, 6]), vec![&[0x41, 5][..], &[0x41, 6][..]]);
        let au = split_au(&key_au());
        assert!(au.key);
        assert_eq!(au.sps.as_deref(), Some(SPS));
        assert_eq!(au.pps.as_deref(), Some(PPS));
        assert_eq!(&au.data[..4], &(n[2].len() as u32).to_be_bytes(), "length prefix instead of a start code");
        let p = split_au(&[0, 0, 1, 0x41, 9, 9]);
        assert!(!p.key && p.sps.is_none());
    }

    #[test]
    fn writes_header_fragments_and_timing() {
        let au = split_au(&key_au());
        let mut f = Fmp4::create(Vec::new(), 1280, 720, 0, SPS, PPS).unwrap();
        // 45 pictures at 30 fps: a key frame, then 44 others → a 1-second fragment + the rest.
        f.push(au.data.clone(), 0, true).unwrap();
        for k in 1..45u64 { f.push(vec![0, 0, 0, 2, 0x41, 7], k * 33_333, false).unwrap(); }
        let out = f.finish().unwrap();
        let tops: Vec<String> = boxes(&out).into_iter().map(|(t, _)| t).collect();
        assert_eq!(tops, ["ftyp", "moov", "moof", "mdat", "moof", "mdat"]);
        // avcC carries the SPS and PPS; High profile adds its 4 extra bytes.
        let a = find(&out, b"avcC");
        assert_eq!(&out[a + 4..a + 10], &[1, 100, 0, 31, 0xff, 0xe1]);
        // The first fragment: one second = 31 pictures (0 … 1.0 s), the key frame marked as a sync sample, 3000 ticks each.
        let t = find(&out, b"trun");
        let count = u32::from_be_bytes(out[t + 8..t + 12].try_into().unwrap());
        assert_eq!(count, 31);
        let first = t + 16;
        assert_eq!(u32::from_be_bytes(out[first..first + 4].try_into().unwrap()), 3000);
        assert_eq!(u32::from_be_bytes(out[first + 8..first + 12].try_into().unwrap()), 0x0200_0000);
        assert_eq!(u32::from_be_bytes(out[first + 20..first + 24].try_into().unwrap()), 0x0101_0000);
        // The data offset points just past the moof's own header + mdat's header, at the first picture.
        let moof = find(&out, b"moof") - 4;
        let offset = i32::from_be_bytes(out[t + 12..t + 16].try_into().unwrap()) as usize;
        assert_eq!(&out[moof + offset..moof + offset + au.data.len()], &au.data[..]);
        // The second fragment starts where the first ended: 31 × 3000 ticks.
        let moof2 = moof + 8 + find(&out[moof + 8..], b"moof");
        let second = moof2 + find(&out[moof2..], b"tfdt");
        assert_eq!(u64::from_be_bytes(out[second + 8..second + 16].try_into().unwrap()), 93_000);
    }

    #[test]
    fn a_new_key_frame_starts_a_fragment_and_jumps_are_smoothed() {
        let mut f = Fmp4::create(Vec::new(), 640, 480, 0, SPS, PPS).unwrap();
        f.push(vec![1], 0, true).unwrap();
        f.push(vec![2], 33_333, false).unwrap();
        f.push(vec![3], 66_666, true).unwrap();      // key frame: cut here
        f.push(vec![4], 5_000_000, false).unwrap();  // a 5 s jump (reconnect): a new fragment, and not a 5-second picture
        let out = f.finish().unwrap();
        assert_eq!(boxes(&out).iter().filter(|(t, _)| t == "moof").count(), 3);
        let second_trun = find(&out, b"trun") + 4 + find(&out[find(&out, b"trun") + 4..], b"trun");
        let d0 = u32::from_be_bytes(out[second_trun + 16..second_trun + 20].try_into().unwrap());
        assert_eq!(d0, 3000, "the jump is not stretched into a 5-second picture");
    }

    #[test]
    fn rotation_is_written_for_direct_mode() {
        let m = matrix(1, 1920, 1080);
        assert_eq!(i32::from_be_bytes(m[4..8].try_into().unwrap()), 0x0001_0000);
        assert_eq!(i32::from_be_bytes(m[12..16].try_into().unwrap()), -0x0001_0000);
        assert_eq!(matrix(0, 10, 10), matrix(4, 10, 10));
    }
}
