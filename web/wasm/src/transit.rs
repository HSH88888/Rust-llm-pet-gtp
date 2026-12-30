//! 🚏 탈것과 놀이기구 (v5.13.0) — 시간표 · 타고 내릴 때 · 범퍼카 운전 · 승강기 · 가림 계산.
//!
//!  시각은 모두 마을 시계(초)다. 시계가 같으면 어느 화면에서나 같은 자리가 나온다.
use std::f64::consts::{PI, TAU};

fn wrap(a: f64, m: f64) -> f64 { let r = a.rem_euclid(m); if r.is_finite() { r } else { 0.0 } }

/// 정류장마다 서는 순환 노선 — 거리는 노선을 따라 잰 m
#[derive(Clone, Default)]
pub struct Line { len: f64, v: f64, a: f64, dwell: f64, stops: Vec<f64> }
impl Line {
    pub fn new(len: f64, v: f64, a: f64, dwell: f64) -> Self { Line { len: len.max(1.0), v: v.max(0.1), a: a.max(0.1), dwell: dwell.max(0.0), stops: Vec::new() } }
    pub fn add(&mut self, d: f64) { self.stops.push(wrap(d, self.len)); self.stops.sort_by(f64::total_cmp); self.stops.dedup_by(|a, b| (*a - *b).abs() < 1.0); }
    /// dir 이 음수면 거꾸로 도는 차 — 노선을 뒤집어 같은 계산을 한다
    fn side(&self, back: bool) -> Vec<f64> {
        if !back { return self.stops.clone(); }
        let mut s: Vec<f64> = self.stops.iter().map(|d| wrap(self.len - d, self.len)).collect();
        s.sort_by(f64::total_cmp);
        s
    }
    fn leg(&self, l: f64) -> f64 { if l >= self.v * self.v / self.a { l / self.v + self.v / self.a } else { 2.0 * (l / self.a).sqrt() } }
    /// 길이 l 인 구간을 t 초 달린 거리(부드럽게 출발하고 부드럽게 선다)
    fn run(&self, l: f64, t: f64) -> f64 {
        let whole = self.leg(l);
        if t >= whole { return l; }
        let up = (self.v / self.a).min(whole / 2.0);
        if t < up { self.a * t * t / 2.0 } else if t > whole - up { l - self.a * (whole - t).powi(2) / 2.0 } else { self.a * up * up / 2.0 + self.v * (t - up) }
    }
    fn gap(&self, s: &[f64], i: usize) -> f64 { if s.len() == 1 { self.len } else { wrap(s[(i + 1) % s.len()] - s[i], self.len) } }
    pub fn period(&self) -> f64 {
        if self.stops.is_empty() { return self.len / self.v; }
        (0..self.stops.len()).map(|i| self.dwell + self.leg(self.gap(&self.stops, i))).sum()
    }
    /// t 초에 달리는 자리
    pub fn at(&self, back: bool, t: f64) -> f64 {
        let s = self.side(back);
        let mut d = if s.is_empty() { self.v * t } else {
            let (mut u, mut d) = (wrap(t, self.period()), s[0]);
            for i in 0..s.len() {
                if u < self.dwell { d = s[i]; break; }
                u -= self.dwell;
                let (g, w) = (self.gap(&s, i), self.leg(self.gap(&s, i)));
                if u < w { d = s[i] + self.run(g, u); break; }
                u -= w;
            }
            d
        };
        if back { d = self.len - d; }
        wrap(d, self.len)
    }
    /// 정류장 stop(거리)에 몇 초 뒤 서는가 — 서 있으면 0, 그런 정류장이 없으면 -1
    pub fn eta(&self, back: bool, t: f64, stop: f64) -> f64 {
        let s = self.side(back);
        let want = wrap(if back { self.len - stop } else { stop }, self.len);
        let mut when = 0.0;
        for i in 0..s.len() {
            if (s[i] - want).abs() < 1.0 {
                let u = wrap(t, self.period());
                return if u >= when && u < when + self.dwell - 0.6 { 0.0 } else { wrap(when - u, self.period()) };
            }
            when += self.dwell + self.leg(self.gap(&s, i));
        }
        -1.0
    }
}

/// ✈️ 비행기는 유도로에서 멈추지 않았다 — 원래 시각표에 "탑승구에서 12초 서기"를 끼워 넣는다.
const GATE_EASE: f64 = 3.0;
pub const GATE_STAY: f64 = 12.0;
pub const GATE_EXTRA: f64 = GATE_STAY + GATE_EASE * 2.0;
pub fn gate_time(t: f64, period: f64, gate: f64) -> f64 {
    let (u, a) = (wrap(t, period + GATE_EXTRA), GATE_EASE);
    let x = u - (gate - a);
    if x < 0.0 { u } else if x < 2.0 * a { gate - a + x - x * x / (4.0 * a) } else if x < 2.0 * a + GATE_STAY { gate } else if x < 4.0 * a + GATE_STAY { gate + (x - 2.0 * a - GATE_STAY).powi(2) / (4.0 * a) } else { u - GATE_EXTRA }
}
pub fn gate_eta(t: f64, period: f64, gate: f64) -> f64 {
    let (p, open) = (period + GATE_EXTRA, gate + GATE_EASE);
    let u = wrap(t, p);
    if u >= open && u < open + GATE_STAY - 1.0 { 0.0 } else { wrap(open - u, p) }
}

/// 놀이기구 — 화면(fair.js)과 같은 차례
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Fair { Coaster, Ferris, Carousel, Bumper, Viking, Drop, Ferry }
impl Fair {
    pub const ALL: [Fair; 7] = [Fair::Coaster, Fair::Ferris, Fair::Carousel, Fair::Bumper, Fair::Viking, Fair::Drop, Fair::Ferry];
    pub fn seats(self) -> usize { match self { Fair::Coaster | Fair::Ferry => 4, Fair::Ferris | Fair::Viking => 12, Fair::Drop => 10, _ => 8 } }
    /// (한 바퀴, 타고 내릴 수 있는 때의 시작, 길이) — 늘 탈 수 있는 것은 None
    fn window(self) -> Option<(f64, f64, f64)> {
        match self { Fair::Coaster => Some((23.7, 0.0, 5.0)), Fair::Viking => Some((60.0, 0.0, 13.0)), Fair::Drop => Some((26.0, 14.0, 11.5)), Fair::Ferry => Some((60.0, 54.0, 15.0)), _ => None }
    }
    /// 그 자리에 몇 초 뒤 타거나 내릴 수 있는가
    pub fn eta(self, clock: f64, seat: usize) -> f64 {
        if self == Fair::Ferris {
            // 바퀴는 1초에 0.16 라디안 돈다. 칸이 맨 아래(-90°)를 지날 때 타고 내린다.
            let a = wrap(seat as f64 / 12.0 * TAU - clock * 0.16 + PI / 2.0, TAU);
            return if !(0.16..=TAU - 0.16).contains(&a) { 0.0 } else { (a - 0.16) / 0.16 };
        }
        match self.window() { None => 0.0, Some((p, from, long)) => { let u = wrap(clock - from, p); if u < long { 0.0 } else { p - u } } }
    }
    /// 비어 있는 자리 가운데 가장 먼저 탈 수 있는 것 (자리, 초)
    pub fn board(self, clock: f64, busy: u32) -> Option<(usize, f64)> {
        (0..self.seats()).filter(|k| busy >> k & 1 == 0).map(|k| (k, self.eta(clock, k))).min_by(|a, b| a.1.total_cmp(&b.1))
    }
}

/// 바이킹 흔들림 (각도, 각속도) — 60초마다 14초 쉬며 손님을 태운다
pub fn viking(clock: f64) -> (f64, f64) {
    let u = wrap(clock, 60.0);
    let s = |x: f64| { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) };
    let k = s((u - 14.0) / 10.0) * s((60.0 - u) / 11.0);
    let w = TAU / 7.5;
    (k * ((u - 14.0) * w).sin(), k * w * ((u - 14.0) * w).cos())
}

/// 범퍼카 운전 → (vx, vz, 방향). gas·turn 은 -1..1, 오른쪽이 +
pub fn bumper(vx: f64, vz: f64, face: f64, gas: f64, turn: f64, dt: f64) -> (f64, f64, f64) {
    let dt = dt.clamp(0.0, 0.1);
    let (gas, turn) = (gas.clamp(-1.0, 1.0), turn.clamp(-1.0, 1.0));
    let face = face - turn * 2.3 * dt * if gas < -0.1 { -1.0 } else { 1.0 };
    let (sn, cs) = face.sin_cos();
    let (mut go, mut slip) = (vx * sn + vz * cs, vx * cs - vz * sn);
    go += (gas * if gas < 0.0 { 2.4 } else { 4.8 } - go) * (1.0 - (-2.4 * dt).exp());
    slip *= (-2.0 * dt).exp();
    let v = (go * sn + slip * cs, go * cs - slip * sn);
    let l = v.0.hypot(v.1).max(1e-9);
    let k = (5.2 / l).min(1.0);
    (v.0 * k, v.1 * k, face)
}

/// 승강기 — t 초에 (문까지 0..1, 높이 0..1, 승강장으로 나간 만큼 0..1, 끝났나)
pub fn lift(t: f64) -> (f64, f64, f64, bool) {
    let s = |x: f64| { let x = x.clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) };
    (s(t / 0.9), s((t - 0.9) / 2.6), s((t - 3.5) / 1.0), t >= 4.5)
}

/// 산등성이가 카메라와 로봇 사이를 가리면 가리지 않는 거리로 당긴다. h = 로봇에서 카메라 쪽으로 고르게 잰 땅 높이
pub fn sight(h: &[f64], y: f64, el: f64, dist: f64) -> f64 {
    let n = h.len();
    for (i, g) in h.iter().enumerate() {
        let r = dist * (i + 1) as f64 / n as f64;
        if g + 0.7 > y + el.sin() * r { return (dist * i as f64 / n as f64).max(2.4).min(dist); }
    }
    dist
}

#[cfg(test)]
mod tests {
    use super::*;
    fn bus() -> Line { let mut l = Line::new(3334.66, 15.0, 2.5, 8.0); for d in [62.0, 402.0, 754.0, 1392.0, 1572.0, 1814.0, 2168.0, 3124.0] { l.add(d); } l }
    #[test]
    fn buses_stop_everywhere_and_never_jump() {
        let l = bus();
        for back in [false, true] {
            let (mut t, mut last, mut still) = (0.0, l.at(back, 0.0), vec![0.0; 8]);
            while t < l.period() * 2.0 {
                t += 0.1;
                let d = l.at(back, t);
                let step = wrap(d - last + l.len / 2.0, l.len) - l.len / 2.0;
                assert!(step.abs() < 1.55 && if back { step <= 1e-6 } else { step >= -1e-6 }, "{t} {step}");
                if step.abs() < 1e-9 { let i = l.stops.iter().position(|s| (s - d).abs() < 1e-6).expect("정류장에만 선다"); still[i] += 0.1; }
                last = d;
            }
            assert!(still.iter().all(|s| (*s - 16.0f64).abs() < 0.5), "{still:?}");
        }
    }
    #[test]
    fn eta_tells_the_truth() {
        let l = bus();
        for back in [false, true] { for k in 0..60 { let t = k as f64 * 7.3; for &s in &l.stops {
            let e = l.eta(back, t, s);
            assert!((l.at(back, t + e + 0.01) - s).abs() < 0.01, "{t} {s} {e}");
        } } }
        assert_eq!(l.eta(false, 0.0, 999.0), -1.0);
    }
    #[test]
    fn plane_waits_at_the_gate() {
        let (p, g) = (129.7, 115.0);
        let (mut t, mut last, mut still) = (0.0, 0.0, 0.0);
        while t < p + GATE_EXTRA - 0.05 { t += 0.05; let o = gate_time(t, p, g); assert!(o >= last - 1e-9 && o - last < 0.0501); if o - last < 1e-9 { still += 0.05; } last = o; }
        assert!((still - GATE_STAY).abs() < 0.2 && (last - p).abs() < 0.2);
        for k in 0..200 { let t = k as f64 * 1.7; assert!((gate_time(t + gate_eta(t, p, g) + 0.01, p, g) - g).abs() < 1e-3); }
    }
    #[test]
    fn fair_windows() {
        for f in Fair::ALL { for k in 0..300 { let c = k as f64 * 0.77; for s in 0..f.seats() { let e = f.eta(c, s); assert!((0.0..60.0).contains(&e)); assert!(f.eta(c + e + 0.01, s) == 0.0, "{f:?} {c} {s} {e}"); } } assert!(f.board(3.0, u32::MAX).is_none()); assert_ne!(f.board(3.0, 1).unwrap().0, 0); }
        for k in 0..130 { assert!(viking(k as f64 * 0.1).0 == 0.0, "쉬는 동안 배가 선다"); }
        assert!((0..600).any(|k| viking(k as f64 * 0.1).0.abs() > 0.95));
    }
    #[test]
    fn bumper_car_drives() {
        let (mut x, mut z, mut v) = (0.0, 0.0, (0.0, 0.0, 0.0));
        for _ in 0..40 { v = bumper(v.0, v.1, v.2, 1.0, 0.0, 0.05); x += v.0 * 0.05; z += v.1 * 0.05; }
        assert!(z > 5.0 && x.abs() < 1e-9 && v.1 <= 5.2);
        for _ in 0..12 { v = bumper(v.0, v.1, v.2, 1.0, 1.0, 0.05); }
        assert!(v.2 < -1.0 && v.0 < 0.0, "앞(+z)을 볼 때 오른쪽은 -x");
    }
    #[test]
    fn hills_and_lift() {
        assert_eq!(sight(&[0.0; 10], 1.2, 0.35, 8.5), 8.5);
        assert!(sight(&[0.0, 0.0, 0.0, 6.0, 6.0], 1.2, 0.35, 8.5) < 5.2);
        assert_eq!(lift(0.0), (0.0, 0.0, 0.0, false));
        assert_eq!(lift(9.0), (1.0, 1.0, 1.0, true));
    }
}
