//! Motion detection for CCTV use (Pro, owner 2026-12-01). Runs on the PC on pictures it already decodes for the
//! window, so the phone does no extra work and gets no warmer.
//!
//! How it works, in plain words: about 5 times a second the picture is shrunk to a 64×36 grid of brightness
//! values and compared with a slowly-updated "empty room" picture. Motion = enough grid cells changed by enough,
//! two checks in a row. A change of the whole picture's brightness (a cloud, the camera adjusting its exposure) is
//! subtracted first; almost every cell changing at once (a light switched on, the phone moved) is not motion — the
//! empty-room picture is simply re-learned. Pure code, unit-tested below.

pub const GRID_W: usize = 64;
pub const GRID_H: usize = 36;
/// Checks per second (one every 200 ms).
pub const CHECK_EVERY_MS: u64 = 200;
/// The first 2 s after a start are skipped: the camera is still settling its exposure.
const WARMUP_CHECKS: u32 = 10;
/// More of the picture than this changing at once is a lighting change or a moved phone, not motion.
const WHOLE_PICTURE: f32 = 0.70;
/// The picture differs from the room but nothing has moved for this many checks (2 s): it is the new room (a chair
/// moved and left, the phone bumped, the picture mirrored). Learn it instead of calling it motion forever
/// (owner, 2026-12-02: mirroring the picture kept "motion" and recording on).
const STILL_CHECKS: u32 = 10;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Sensitivity { Low, Medium, High }

impl Sensitivity {
    /// (how much one cell must change, out of 255; what share of the cells must change)
    fn thresholds(self) -> (f32, f32) {
        match self {
            Sensitivity::Low => (30.0, 0.04),
            Sensitivity::Medium => (22.0, 0.02),
            Sensitivity::High => (15.0, 0.008),
        }
    }
    pub fn name(self) -> &'static str {
        match self { Sensitivity::Low => "low", Sensitivity::Medium => "medium", Sensitivity::High => "high" }
    }
    pub fn from_name(s: &str) -> Self {
        match s { "low" => Sensitivity::Low, "high" => Sensitivity::High, _ => Sensitivity::Medium }
    }
}

/// The 64×36 brightness grid of a picture (the luma plane: the first `w*h` bytes of NV12, row length `w`).
/// Every 4th pixel of each cell is read: plenty for a grid this coarse, and cheap.
pub fn grid(w: usize, h: usize, luma: &[u8]) -> Option<Vec<u8>> {
    if w < GRID_W || h < GRID_H || luma.len() < w * h { return None; }
    let mut out = Vec::with_capacity(GRID_W * GRID_H);
    for gy in 0..GRID_H {
        let (y0, y1) = (gy * h / GRID_H, (gy + 1) * h / GRID_H);
        for gx in 0..GRID_W {
            let (x0, x1) = (gx * w / GRID_W, (gx + 1) * w / GRID_W);
            let (mut sum, mut n) = (0u32, 0u32);
            let mut y = y0;
            while y < y1 {
                let row = &luma[y * w..y * w + w];
                let mut x = x0;
                while x < x1 { sum += row[x] as u32; n += 1; x += 4; }
                y += 4;
            }
            out.push(if n > 0 { (sum / n) as u8 } else { 0 });
        }
    }
    Some(out)
}

#[derive(Default)]
pub struct Detector {
    background: Vec<f32>,
    /// The previous check's grid: motion means something is MOVING, not just different from the room.
    prev: Vec<u8>,
    checks: u32,
    streak: u32,
    still: u32,
    /// The share of the picture that changed at the last check (for the log / a meter).
    pub last_share: f32,
}

impl Detector {
    pub fn reset(&mut self) { *self = Self::default(); }

    /// One check. True = motion now (two moving checks in a row).
    pub fn feed(&mut self, cells: &[u8], sens: Sensitivity) -> bool {
        if self.background.len() != cells.len() {
            self.background = cells.iter().map(|&c| c as f32).collect();
            self.prev = cells.to_vec();
            self.checks = 0;
            self.streak = 0;
            self.still = 0;
            return false;
        }
        self.checks += 1;
        let n = cells.len() as f32;
        // The whole picture getting brighter or darker together is not motion.
        let shift = cells.iter().zip(&self.background).map(|(&c, &b)| c as f32 - b).sum::<f32>() / n;
        let (cell_thr, share_thr) = sens.thresholds();
        let changed = cells.iter().zip(&self.background).filter(|&(&c, &b)| (c as f32 - b - shift).abs() > cell_thr).count();
        let share = changed as f32 / n;
        self.last_share = share;
        // How much changed since the last check (0.2 s ago), with its own brightness shift removed.
        let pshift = cells.iter().zip(&self.prev).map(|(&c, &p)| c as f32 - p as f32).sum::<f32>() / n;
        let moved = cells.iter().zip(&self.prev).filter(|&(&c, &p)| (c as f32 - p as f32 - pshift).abs() > cell_thr).count() as f32 / n;
        self.prev.clear();
        self.prev.extend_from_slice(cells);
        let relearn = |bg: &mut Vec<f32>| for (b, &c) in bg.iter_mut().zip(cells) { *b = c as f32; };
        if share > WHOLE_PICTURE {
            // Light switched on / phone moved: learn the new picture straight away.
            relearn(&mut self.background);
            self.streak = 0;
            self.still = 0;
            return false;
        }
        let different = share >= share_thr;
        // Different from the room, but still: count; after 2 s it becomes the room.
        self.still = if different && moved < share_thr * 0.5 { self.still + 1 } else { 0 };
        if self.still >= STILL_CHECKS {
            relearn(&mut self.background);
            self.streak = 0;
            self.still = 0;
            return false;
        }
        let moving = self.checks > WARMUP_CHECKS && different;
        // The empty-room picture follows slowly (slower still while something moves, so a person walking through
        // is not learned as part of the room; someone who stays still fades in over ~half a minute).
        let k = if moving { 0.01 } else { 0.08 };
        for (b, &c) in self.background.iter_mut().zip(cells) { *b += (c as f32 - *b) * k; }
        self.streak = if moving { self.streak + 1 } else { 0 };
        self.streak >= 2
    }
}

/// Alerts at most once per `cooldown_ms` (default 30 s), so a person walking around is one alert, not twenty.
pub struct AlertGate {
    pub cooldown_ms: u64,
    last: Option<u64>,
}

impl AlertGate {
    pub fn new(cooldown_ms: u64) -> Self { Self { cooldown_ms, last: None } }
    /// Motion at `now_ms`: should the user be alerted?
    pub fn allow(&mut self, now_ms: u64) -> bool {
        if let Some(t) = self.last { if now_ms.saturating_sub(t) < self.cooldown_ms { return false; } }
        self.last = Some(now_ms);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn room() -> Vec<u8> { (0..GRID_W * GRID_H).map(|i| 60 + (i % 7) as u8 * 10).collect() }

    /// A "person": a block of cells much brighter than the room.
    fn with_person(at: usize, size: usize) -> Vec<u8> {
        let mut c = room();
        for y in 0..size { for x in 0..size { let i = (5 + y) * GRID_W + at + x; c[i] = c[i].saturating_add(90); } }
        c
    }

    fn settled(sens: Sensitivity) -> Detector {
        let mut d = Detector::default();
        for _ in 0..20 { assert!(!d.feed(&room(), sens)); }
        d
    }

    #[test]
    fn grid_reads_the_picture() {
        let (w, h) = (640, 360);
        let mut luma = vec![10u8; w * h];
        for y in 0..h / 2 { for x in 0..w { luma[y * w + x] = 200; } }
        let g = grid(w, h, &luma).unwrap();
        assert_eq!(g.len(), GRID_W * GRID_H);
        assert_eq!(g[0], 200);
        assert_eq!(g[GRID_W * GRID_H - 1], 10);
        assert!(grid(32, 32, &luma).is_none(), "too small");
    }

    #[test]
    fn a_still_room_is_never_motion() {
        let mut d = settled(Sensitivity::High);
        // A little sensor noise everywhere.
        for k in 0..50 {
            let noisy: Vec<u8> = room().iter().enumerate().map(|(i, &c)| c.wrapping_add(((i + k) % 5) as u8)).collect();
            assert!(!d.feed(&noisy, Sensitivity::High));
        }
    }

    #[test]
    fn a_person_is_motion_after_two_checks() {
        let mut d = settled(Sensitivity::Medium);
        let p = with_person(10, 8); // 64 of 2304 cells = 2.8 %
        assert!(!d.feed(&p, Sensitivity::Medium), "one check is not enough (a flicker)");
        assert!(d.feed(&with_person(12, 8), Sensitivity::Medium));
    }

    #[test]
    fn sensitivity_changes_what_counts() {
        let small = with_person(20, 4); // 16 cells = 0.7 %
        let mut low = settled(Sensitivity::Low);
        let mut high = settled(Sensitivity::High);
        let (mut l, mut h) = (false, false);
        for _ in 0..3 { l |= low.feed(&small, Sensitivity::Low); h |= high.feed(&small, Sensitivity::High); }
        assert!(!l, "low ignores something this small");
        let small2 = with_person(20, 5); // 25 cells = 1.1 %
        for _ in 0..3 { h |= high.feed(&small2, Sensitivity::High); }
        assert!(h, "high catches it");
    }

    #[test]
    fn lights_on_and_exposure_are_not_motion() {
        let mut d = settled(Sensitivity::High);
        // The whole picture brighter by 40: subtracted.
        let brighter: Vec<u8> = room().iter().map(|&c| c + 40).collect();
        for _ in 0..5 { assert!(!d.feed(&brighter, Sensitivity::High)); }
        // Everything different at once (light switched on in a dark room): re-learned, not motion.
        let mut d = settled(Sensitivity::High);
        let other: Vec<u8> = (0..GRID_W * GRID_H).map(|i| if i % 2 == 0 { 250 } else { 5 }).collect();
        for _ in 0..3 { assert!(!d.feed(&other, Sensitivity::High)); }
        assert!(!d.feed(&other, Sensitivity::High), "the new picture is the room now");
    }

    #[test]
    fn no_motion_while_the_camera_settles() {
        let mut d = Detector::default();
        d.feed(&room(), Sensitivity::High);
        for _ in 0..5 { assert!(!d.feed(&with_person(10, 10), Sensitivity::High)); }
    }

    #[test]
    fn a_new_still_scene_is_learned_not_endless_motion() {
        // The picture mirrored / a chair moved and left: different from the room, but nothing moves any more.
        let mut d = settled(Sensitivity::Medium);
        let mirrored: Vec<u8> = (0..GRID_H).flat_map(|y| { let r = room(); (0..GRID_W).rev().map(move |x| r[y * GRID_W + x]).collect::<Vec<_>>() }).collect();
        let mut moving_checks = 0;
        for _ in 0..40 { if d.feed(&mirrored, Sensitivity::Medium) { moving_checks += 1; } }
        assert!(moving_checks <= 10, "at most ~2 s of motion, then it is the room ({moving_checks} checks)");
        for _ in 0..20 { assert!(!d.feed(&mirrored, Sensitivity::Medium), "learned: no more motion"); }
        // Someone walking through afterwards is still caught.
        let walker = |x: usize| { let mut c = mirrored.clone(); for y in 0..8 { for k in 0..8 { let i = (5 + y) * GRID_W + x + k; c[i] = c[i].saturating_add(90); } } c };
        let caught = (0..6).any(|s| d.feed(&walker(4 + s * 6), Sensitivity::Medium));
        assert!(caught, "a moving person after the change is motion");
    }

    #[test]
    fn a_person_moving_keeps_counting_as_motion() {
        let mut d = settled(Sensitivity::Medium);
        let mut hits = 0;
        for s in 0..30 { if d.feed(&with_person(2 + (s % 12) * 4, 8), Sensitivity::Medium) { hits += 1; } }
        assert!(hits >= 25, "walking around for 6 s stays motion ({hits})");
    }

    #[test]
    fn cooldown_between_alerts() {
        let mut g = AlertGate::new(30_000);
        assert!(g.allow(1_000));
        assert!(!g.allow(5_000));
        assert!(!g.allow(30_999));
        assert!(g.allow(31_000));
        assert!(!g.allow(31_200));
    }

    #[test]
    fn sensitivity_names_round_trip() {
        for s in [Sensitivity::Low, Sensitivity::Medium, Sensitivity::High] { assert_eq!(Sensitivity::from_name(s.name()), s); }
        assert_eq!(Sensitivity::from_name("nonsense"), Sensitivity::Medium);
    }
}
