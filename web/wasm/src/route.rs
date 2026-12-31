//! 🧭 길 안내 (v5.14.0) — 걷는 길 찾기 · 버스와 열차까지 묶은 가장 빠른 길 · 어디까지 왔나.
//!
//!  걷기 지도(0.5m)를 1m 칸으로 줄여 물결처럼 거리를 퍼뜨린다(Dial). 비용은 1m = 5, 벽 곁은 조금 더 비싸다.
//!  탈것은 "정류소에 몇 초 뒤 닿는가"만 받아 두면 시간표가 되풀이되므로 갈아타는 시각까지 셈할 수 있다.
use crate::walk::{Ground, BODY, CELL, UP, UP_SPACE, VOID, WALL, high};

const NO: u16 = u16::MAX;
const BLOCK: u8 = 255;
/// 한 걸음의 가장 비싼 값(7 + 30)보다 하나 큰 물결 고리
const RING: usize = 38;
const DIRS: [(i32, i32, u16); 8] = [(1, 0, 5), (-1, 0, 5), (0, 1, 5), (0, -1, 5), (1, 1, 7), (1, -1, 7), (-1, 1, 7), (-1, -1, 7)];

/// 한 층을 1m 칸으로 — 칸 값은 바닥 높이(walk.dat 와 같은 값), 설 수 없으면 255
struct Coarse { layer: usize, x0: f64, z0: f64, w: i32, h: i32, up: f64, v: Vec<u8>, tight: Vec<u8>, shut: Vec<u8>, row: i32 }
impl Coarse {
    fn new(g: &Ground, layer: usize) -> Option<Coarse> {
        let (x0, z0, w, h) = g.size(layer)?;
        let (w, h) = ((w as f64 * CELL) as i32, (h as f64 * CELL) as i32);
        let n = (w * h) as usize;
        Some(Coarse { layer, x0, z0, w, h, up: if layer == 1 { UP_SPACE } else { UP }, v: vec![BLOCK; n], tight: vec![0; n], shut: vec![0; n], row: 0 })
    }
    /// 지도를 rows 줄만큼 더 만든다 → 다 됐나. 한꺼번에 하면 화면이 멈칫하므로 조금씩 부른다. 세 번 훑는다
    fn build(&mut self, g: &Ground, rows: i32) -> bool {
        let (w, h, layer) = (self.w, self.h, self.layer);
        for _ in 0..rows {
            if self.row >= h * 3 { break; }
            let j = self.row % h;
            for i in 0..w {
                let k = (j * w + i) as usize;
                match self.row / h {
                    // ① 설 수 있는 칸인가 — tight 2 는 턱 위(돌아가는 편이 낫다)
                    0 => {
                        let (x, z) = self.pos(i, j);
                        let c = g.cell(layer, x, z);
                        if c >= VOID { continue; }
                        let (f, mut bump) = (high(c), false);
                        let free = (0..8).all(|k| {
                            let a = k as f64 * std::f64::consts::FRAC_PI_4;
                            let q = g.cell(layer, x + a.sin() * BODY, z + a.cos() * BODY);
                            bump |= q < VOID && (high(q) - f).abs() > 0.3;
                            q != WALL && (q >= VOID || high(q) - f <= self.up)
                        });
                        if free { self.v[k] = c; if bump { self.tight[k] = 2; } }
                    }
                    // ② tight 1 은 벽이나 턱 곁
                    1 => {
                        if self.v[k] == BLOCK || self.tight[k] != 0 { continue; }
                        let near = DIRS.iter().any(|d| { let q = self.at(i + d.0, j + d.1); q == BLOCK || self.tight[((j + d.1) * w + i + d.0) as usize] == 2 || (high(q) - high(self.v[k])).abs() > 0.3 });
                        if near { self.tight[k] = 1; }
                    }
                    // ③ 그런 곳에서는 로봇이 정말 그리로 발을 디딜 수 있는지 걸려 본다 (못 가는 쪽마다 한 비트)
                    _ => {
                        if self.tight[k] == 0 { continue; }
                        let a = self.pos(i, j);
                        for (n, d) in DIRS.iter().enumerate() {
                            if !self.pass((i, j), (d.0, d.1)) { continue; }
                            let mut f = high(self.v[k]);
                            let ok = (1..=4).all(|q| { let t = q as f64 / 4.0; match g.stand(layer, a.0 + d.0 as f64 * t, a.1 + d.1 as f64 * t, f) { Some(v) => { f = v; true } None => false } });
                            if !ok { self.shut[k] |= 1 << n; }
                        }
                    }
                }
            }
            self.row += 1;
        }
        self.row >= h * 3
    }
    fn node(&self, x: f64, z: f64) -> (i32, i32) { ((x - self.x0).floor() as i32, (z - self.z0).floor() as i32) }
    fn at(&self, i: i32, j: i32) -> u8 { if i < 0 || j < 0 || i >= self.w || j >= self.h { BLOCK } else { self.v[(j * self.w + i) as usize] } }
    fn pos(&self, i: i32, j: i32) -> (f64, f64) { (self.x0 + i as f64 + 0.5, self.z0 + j as f64 + 0.5) }
    /// a 칸에서 b 칸으로 갈 수 있나 (오르막 턱·내리막 턱, 대각선은 양옆도 트여야)
    fn pass(&self, a: (i32, i32), d: (i32, i32)) -> bool {
        let (p, q) = (self.at(a.0, a.1), self.at(a.0 + d.0, a.1 + d.1));
        if p == BLOCK || q == BLOCK { return false; }
        if d.0 != 0 && d.1 != 0 && (self.at(a.0 + d.0, a.1) == BLOCK || self.at(a.0, a.1 + d.1) == BLOCK) { return false; }
        let r = high(q) - high(p);
        if r > self.up || r < -1.2 { return false; }
        let bit = match d { (1, 0) => 0, (-1, 0) => 1, (0, 1) => 2, (0, -1) => 3, (1, 1) => 4, (1, -1) => 5, (-1, 1) => 6, _ => 7 };
        self.shut[(a.1 * self.w + a.0) as usize] >> bit & 1 == 0
    }
    fn cost(&self, i: i32, j: i32, base: u16) -> u16 { base + [0, 2, 30][self.tight[(j * self.w + i) as usize] as usize] }
    /// s 에서 far 비용까지 거리를 퍼뜨린다. back 이면 "그리로 가는" 거리
    fn flood(&self, s: (i32, i32), back: bool, far: usize) -> Vec<u16> {
        let mut d = vec![NO; self.v.len()];
        if self.at(s.0, s.1) == BLOCK { return d; }
        let mut ring: Vec<Vec<(i32, i32)>> = vec![Vec::new(); RING];
        d[(s.1 * self.w + s.0) as usize] = 0;
        ring[0].push(s);
        let (mut now, mut idle) = (0usize, 0);
        while idle < RING && now <= far {
            let list = std::mem::take(&mut ring[now % RING]);
            if list.is_empty() { idle += 1; now += 1; continue; }
            idle = 0;
            for c in list {
                if d[(c.1 * self.w + c.0) as usize] as usize != now { continue; }
                for (x, z, k) in DIRS {
                    let n = (c.0 + x, c.1 + z);
                    if !(if back { self.pass(n, (-x, -z)) } else { self.pass(c, (x, z)) }) { continue; }
                    let e = now + self.cost(n.0, n.1, k) as usize;
                    let q = &mut d[(n.1 * self.w + n.0) as usize];
                    if e < *q as usize { *q = e as u16; ring[e % RING].push(n); }
                }
            }
            now += 1;
        }
        d
    }
    /// 거리 지도 d 위에서 (x, z) 에 가장 가까운, 닿을 수 있는 칸
    fn snap(&self, d: Option<&[u16]>, x: f64, z: f64, reach: f64) -> Option<(i32, i32)> {
        let (ci, cj) = self.node(x, z);
        let r = reach as i32;
        let mut best = None;
        for j in -r..=r { for i in -r..=r {
            let (a, b) = (ci + i, cj + j);
            if self.at(a, b) == BLOCK || d.is_some_and(|d| d[(b * self.w + a) as usize] == NO) { continue; }
            let far = i * i + j * j;
            if far <= r * r && best.is_none_or(|(f, _)| far < f) { best = Some((far, (a, b))); }
        } }
        best.map(|b| b.1)
    }
    fn get(&self, d: &[u16], n: (i32, i32)) -> f64 { d[(n.1 * self.w + n.0) as usize] as f64 / 5.0 }
    /// 두 자리 사이가 곧게 트였나
    fn clear(&self, a: (f64, f64), b: (f64, f64)) -> bool {
        let n = ((b.0 - a.0).hypot(b.1 - a.1) / 0.5).ceil().max(1.0) as i32;
        let mut p = self.node(a.0, a.1);
        for k in 1..=n {
            let t = k as f64 / n as f64;
            let q = self.node(a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t);
            if q == p { continue; }
            if !self.pass(p, (q.0 - p.0, q.1 - p.1)) || self.tight[(q.1 * self.w + q.0) as usize] > 0 { return false; }
            p = q;
        }
        true
    }
    /// 거리 지도를 거꾸로 밟아 길을 얻고, 트인 곳은 곧게 편다
    fn trace(&self, d: &[u16], to: (i32, i32)) -> Vec<(f64, f64)> {
        let (mut c, mut out) = (to, vec![self.pos(to.0, to.1)]);
        loop {
            let now = d[(c.1 * self.w + c.0) as usize];
            if now == 0 || now == NO { break; }
            let k = self.cost(c.0, c.1, 0);
            let Some(p) = DIRS.iter().map(|q| ((c.0 - q.0, c.1 - q.1), (q.0, q.1), q.2)).find(|(p, q, w)| self.pass(*p, *q) && d[(p.1 * self.w + p.0) as usize].checked_add(w + k) == Some(now)) else { break };
            c = p.0;
            out.push(self.pos(c.0, c.1));
        }
        out.reverse();
        let (mut path, mut i) = (vec![out[0]], 0);
        while i + 1 < out.len() {
            let mut j = (i + 40).min(out.len() - 1);
            while j > i + 1 && !self.clear(out[i], out[j]) { j -= 1; }
            path.push(out[j]);
            i = j;
        }
        path
    }
}

#[derive(Clone, Copy)]
struct Stop { id: usize, layer: usize, x: f64, z: f64, t: f64, off: bool }
struct Line { period: f64, headway: f64, stops: Vec<Stop> }
/// 길 한 토막 — ride 가 None 이면 걷기. from·to 는 정류소 번호(출발지·목적지는 usize::MAX)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Leg { pub ride: Option<usize>, pub from: usize, pub to: usize, pub secs: f64, pub wait: f64, pub meters: f64 }

#[derive(Default)]
pub struct Router {
    maps: [Option<Coarse>; 2],
    lines: Vec<Line>,
    pub legs: Vec<Leg>,
    pub walk: Vec<(f64, f64)>,
    pub first: Vec<(f64, f64)>,
    pub walk_m: f64,
    pub total: f64,
    path: Vec<(f64, f64)>,
    along: Vec<f64>,
    seg: usize,
}
fn modulo(a: f64, m: f64) -> f64 { if m > 0.0 { a.rem_euclid(m) } else { 0.0 } }
/// 타기 전 여유(초) — 정류소에 서서 버튼을 누르고 승강기를 타는 시간
const READY: f64 = 7.0;

impl Router {
    pub fn clear(&mut self) { self.lines.clear(); }
    pub fn line(&mut self, period: f64, headway: f64) -> usize { self.lines.push(Line { period, headway, stops: Vec::new() }); self.lines.len() - 1 }
    /// layer 에 2 를 더하면 타기만 하고 내리지 않는 곳
    pub fn stop(&mut self, line: usize, id: usize, layer: usize, x: f64, z: f64, t: f64) { if let Some(l) = self.lines.get_mut(line) { l.stops.push(Stop { id, layer: layer & 1, x, z, t, off: layer & 2 == 0 }); } }
    /// 길 찾기 지도를 미리 조금씩 만들어 둔다 → 두 층 다 됐나
    pub fn warm(&mut self, g: &Ground, rows: i32) -> bool {
        (0..2).all(|l| { if self.maps[l].is_none() { self.maps[l] = Coarse::new(g, l); } self.maps[l].as_mut().is_none_or(|m| m.build(g, rows)) })
    }
    fn map(&mut self, g: &Ground, layer: usize) -> bool {
        if self.maps[layer].is_none() { self.maps[layer] = Coarse::new(g, layer); }
        self.maps[layer].as_mut().is_some_and(|m| m.build(g, i32::MAX))
    }

    /// a 에서 b 로 가는 길을 셈한다. (층, x, z). 결과: walk_m(걸어서 m, 못 가면 -1) · total(가장 빠른 길 초, 없으면 -1) · legs
    pub fn plan(&mut self, g: &Ground, a: (usize, f64, f64), b: (usize, f64, f64), speed: f64) -> bool {
        self.legs.clear(); self.walk.clear(); self.first.clear(); self.walk_m = -1.0; self.total = -1.0;
        let (la, lb) = (a.0.min(1), b.0.min(1));
        if !self.map(g, la) || !self.map(g, lb) { return false; }
        let (ma, mb) = (self.maps[la].as_ref().unwrap(), self.maps[lb].as_ref().unwrap());
        let Some(s) = ma.snap(None, a.1, a.2, 12.0) else { return false };
        let da = ma.flood(s, false, NO as usize - 10);
        // 걸어서 닿는 땅에서 목적지를 먼저 찾고, 없으면(섬·우주) 그냥 가까운 땅
        let near = if la == lb { ma.snap(Some(&da), b.1, b.2, 40.0) } else { None };
        let free = mb.snap(None, b.1, b.2, 40.0);
        let gap = |n: (i32, i32)| { let p = mb.pos(n.0, n.1); (p.0 - b.1).hypot(p.1 - b.2) };
        // 바로 옆 땅이 있는데 걸어서는 30m 넘게 떨어진 곳까지만 닿으면 탈것이 필요한 곳이다
        let end = match (near, free) { (Some(n), Some(f)) if gap(n) <= gap(f) + 30.0 => n, (_, Some(f)) => f, _ => return false };
        if la == lb && ma.get(&da, end) < 13_000.0 && da[(end.1 * ma.w + end.0) as usize] != NO {
            self.walk = ma.trace(&da, end);
            self.walk_m = length(&self.walk);
        }
        let speed = speed.max(0.5);
        let db = mb.flood(end, true, 3500);      // 내릴 정류소는 700m 안에서만 찾는다
        let n = self.lines.iter().flat_map(|l| &l.stops).map(|s| s.id + 1).max().unwrap_or(0);
        let mut place: Vec<Option<Stop>> = vec![None; n];
        for s in self.lines.iter().flat_map(|l| &l.stops) { place[s.id] = Some(*s); }
        let foot = |m: &Coarse, d: &[u16], s: &Stop| m.snap(Some(d), s.x, s.z, 14.0).map(|c| (m.get(d, c), c));
        let start: Vec<Option<(f64, (i32, i32))>> = place.iter().map(|s| s.filter(|s| s.layer == la).and_then(|s| foot(ma, &da, &s))).collect();
        let goal: Vec<Option<f64>> = place.iter().map(|s| s.filter(|s| s.layer == lb).and_then(|s| foot(mb, &db, &s)).map(|v| v.0)).collect();
        // 정류소마다 가장 이른 도착 — (시각, 어디서, 어떻게)
        let mut best: Vec<f64> = start.iter().map(|s| s.map_or(f64::INFINITY, |s| s.0 / speed)).collect();
        let mut via: Vec<Option<Leg>> = start.iter().enumerate().map(|(k, s)| s.map(|s| Leg { ride: None, from: usize::MAX, to: k, secs: s.0 / speed, wait: 0.0, meters: s.0 })).collect();
        let mut done = vec![false; n];
        while let Some(i) = (0..n).filter(|&i| !done[i] && best[i].is_finite()).min_by(|a, b| best[*a].total_cmp(&best[*b])) {
            done[i] = true;
            let (now, here) = (best[i], place[i].unwrap());
            for (k, l) in self.lines.iter().enumerate() {
                let Some(on) = l.stops.iter().find(|s| s.id == i) else { continue };
                let wait = READY + modulo(on.t - now - READY, l.headway);
                for off in l.stops.iter().filter(|s| s.id != i && s.off) {
                    let ride = modulo(off.t - on.t, l.period);
                    let t = now + wait + ride + 4.0;
                    if t < best[off.id] && !done[off.id] { best[off.id] = t; via[off.id] = Some(Leg { ride: Some(k), from: i, to: off.id, secs: ride, wait, meters: 0.0 }); }
                }
            }
            if via[i].is_none_or(|l| l.ride.is_none()) { continue; }      // 걸어온 정류소에서 또 걷는 것은 처음부터 걷는 것과 같다
            for j in 0..n {
                let Some(s) = place[j].filter(|s| j != i && !done[j] && s.layer == here.layer) else { continue };
                let m = (s.x - here.x).hypot(s.z - here.z) * 1.3;
                if m < 500.0 && now + m / speed < best[j] { best[j] = now + m / speed; via[j] = Some(Leg { ride: None, from: i, to: j, secs: m / speed, wait: 0.0, meters: m }); }
            }
        }
        let on_foot = if self.walk_m >= 0.0 { self.walk_m / speed } else { f64::INFINITY };
        let last = (0..n).filter_map(|i| goal[i].map(|m| (best[i] + m / speed, i, m))).filter(|q| q.0.is_finite()).min_by(|a, b| a.0.total_cmp(&b.0));
        if let Some((t, i, m)) = last {
            let (mut legs, mut c) = (vec![Leg { ride: None, from: i, to: usize::MAX, secs: m / speed, wait: 0.0, meters: m }], i);
            while let Some(l) = via[c] { legs.push(l); if l.from == usize::MAX || legs.len() > 12 { break; } c = l.from; }
            legs.reverse();
            // 걷기만 해도 그만큼 빠르거나 탈것이 하나도 없으면 걷는다
            if t + 5.0 < on_foot && legs.iter().any(|l| l.ride.is_some()) {
                if let Some((_, cell)) = start[legs[0].to] { self.first = ma.trace(&da, cell); }
                self.legs = legs;
                self.total = t;
            }
        }
        if self.legs.is_empty() && self.walk_m >= 0.0 {
            self.legs.push(Leg { ride: None, from: usize::MAX, to: usize::MAX, secs: on_foot, wait: 0.0, meters: self.walk_m });
            self.total = on_foot;
        }
        self.total >= 0.0
    }

    /// 따라갈 길을 정한다 — walk 면 걸어서만
    pub fn follow(&mut self, walk: bool) -> f64 {
        self.path = if walk || self.first.is_empty() { self.walk.clone() } else { self.first.clone() };
        self.along = vec![0.0];
        for w in self.path.windows(2) { self.along.push(self.along.last().unwrap() + (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1)); }
        self.seg = 0;
        *self.along.last().unwrap()
    }
    pub fn path(&self) -> &[(f64, f64)] { &self.path }
    /// 지금 자리 → (남은 m, 길에서 벗어난 m, 길을 따라 온 m)
    pub fn progress(&mut self, x: f64, z: f64) -> (f64, f64, f64) {
        if self.path.len() < 2 { let d = self.path.first().map_or(0.0, |p| (p.0 - x).hypot(p.1 - z)); return (d, d, 0.0); }
        let near = |i: usize| {
            let (a, b) = (self.path[i], self.path[i + 1]);
            let (dx, dz) = (b.0 - a.0, b.1 - a.1);
            let t = (((x - a.0) * dx + (z - a.1) * dz) / (dx * dx + dz * dz).max(1e-9)).clamp(0.0, 1.0);
            ((a.0 + dx * t - x).hypot(a.1 + dz * t - z), self.along[i] + (self.along[i + 1] - self.along[i]) * t)
        };
        // 지나온 토막 바로 앞뒤를 먼저 보고, 많이 벗어났으면 전체에서 다시 찾는다
        let pick = |r: std::ops::Range<usize>| r.map(|i| (near(i), i)).min_by(|a, b| a.0.0.total_cmp(&b.0.0)).unwrap();
        let n = self.path.len() - 1;
        let mut q = pick(self.seg.saturating_sub(1)..(self.seg + 5).min(n));
        if q.0.0 > 8.0 { q = pick(0..n); }
        self.seg = q.1;
        (self.along[n] - q.0.1, q.0.0, q.0.1)
    }
    /// 길을 따라 s m 되는 자리와 방향 (x, z, 각도)
    pub fn point(&self, s: f64) -> Option<(f64, f64, f64)> {
        if self.path.len() < 2 || s > *self.along.last()? { return None; }
        let i = self.along.partition_point(|a| *a <= s.max(0.0)).clamp(1, self.path.len() - 1) - 1;
        let (a, b) = (self.path[i], self.path[i + 1]);
        let t = (s.max(0.0) - self.along[i]) / (self.along[i + 1] - self.along[i]).max(1e-9);
        Some((a.0 + (b.0 - a.0) * t, a.1 + (b.1 - a.1) * t, (b.0 - a.0).atan2(b.1 - a.1)))
    }
}
fn length(p: &[(f64, f64)]) -> f64 { p.windows(2).map(|w| (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1)).sum() }

#[cfg(test)]
mod tests {
    use super::*;
    /// 60×60m 마당, x=30 에 벽, z=50 쪽에 문 하나. 오른쪽 끝 5m 는 물.
    fn yard() -> Ground {
        let (w, h) = (120usize, 120usize);
        let mut b = b"WALK".to_vec(); b.extend([1, 0, 1, 0]);
        for v in [0i32, 0, w as i32, h as i32] { b.extend(v.to_le_bytes()); }
        for j in 0..h { for i in 0..w { b.push(if i >= 110 { 254 } else if (60..62).contains(&i) && !(98..104).contains(&j) { 255 } else { 0 }); } }
        let mut g = Ground::default(); assert_eq!(g.feed(&b), 1); g
    }
    fn walk(g: &Ground, r: &mut Router, layer: usize, a: (f64, f64)) -> (f64, f64) {
        let mut p = (a.0, a.1, g.floor(layer, a.0, a.1).unwrap_or(0.0));
        for _ in 0..60_000 {
            let (left, _, s) = r.progress(p.0, p.1);
            if left < 1.5 { break; }
            let q = r.point((s + 1.6).min(s + left)).unwrap();
            let (dx, dz) = (q.0 - p.0, q.1 - p.1); let l = dx.hypot(dz).max(1e-6);
            p = g.step(layer, p.0, p.1, p.2, dx / l * 0.12, dz / l * 0.12);
        }
        (p.0, p.1)
    }
    #[test]
    fn goes_through_the_gate() {
        let (g, mut r) = (yard(), Router::default());
        assert!(r.plan(&g, (0, 10.0, 10.0), (0, 45.0, 10.0), 5.0));
        assert!(r.walk_m > 80.0 && r.walk_m < 110.0, "{}", r.walk_m);
        r.follow(true);
        let e = walk(&g, &mut r, 0, (10.0, 10.0));
        assert!((e.0 - 45.0).hypot(e.1 - 10.0) < 2.5, "{e:?}");
        assert!(r.point(1e6).is_none());
    }
    #[test]
    fn takes_the_bus_when_faster() {
        let (g, mut r) = (yard(), Router::default());
        let k = r.line(100.0, 50.0);
        r.stop(k, 0, 0, 12.0, 10.0, 5.0); r.stop(k, 1, 0, 44.0, 10.0, 8.0);
        assert!(r.plan(&g, (0, 10.0, 10.0), (0, 45.0, 10.0), 1.0));
        assert_eq!(r.legs.iter().map(|l| l.ride).collect::<Vec<_>>(), [None, Some(0), None]);
        assert!(r.total < 75.0 && r.legs[1].wait >= READY);
        assert!(r.follow(false) < 4.0, "정류소까지만 걷는다");
        assert!(r.plan(&g, (0, 10.0, 10.0), (0, 45.0, 10.0), 9.0));
        assert_eq!(r.legs.len(), 1, "빨리 걸으면 걷는 편이 낫다");
    }
    #[test]
    fn real_village_routes() {
        let Ok(p) = std::env::var("WALK_RAW") else { return };
        let mut g = Ground::default();
        for c in std::fs::read(p).unwrap().chunks(1 << 20) { g.feed(c); }
        let mut r = Router::default();
        let home = (28.0, 1.5);
        for (n, x, z) in [("놀이공원", 48.8, -84.5), ("내 집", 22.0, 14.5), ("미래시", 686.0, -95.0), ("금융허브", 906.0, 590.0), ("달빛", 1200.0, 618.0), ("로켓", 1148.0, 36.0), ("한옥", 1136.0, 930.0), ("공항", 1416.0, -40.0), ("정상", 80.0, 383.0), ("수덕사", 425.0, 392.0), ("해솔항", -111.0, -44.0), ("미래항", 559.0, 23.0)] {
            let t = std::time::Instant::now();
            assert!(r.plan(&g, (0, home.0, home.1), (0, x, z), 5.0), "{n}");
            assert!(r.walk_m > 0.0, "{n} 걸어서 못 간다");
            let ms = t.elapsed().as_millis();
            r.follow(true);
            let e = walk(&g, &mut r, 0, home);
            let d = *r.path().last().unwrap();
            println!("{n}: {:.0}m · {ms}ms · 꺾임 {} · 끝에서 {:.1}m", r.walk_m, r.path().len(), (e.0 - d.0).hypot(e.1 - d.1));
            assert!((e.0 - d.0).hypot(e.1 - d.1) < 3.0, "{n} 에 걸어서 닿지 못했다 {e:?} {d:?}");
        }
        // 정류소마다 — 광장까지, 그리고 다른 정류소까지 실제로 걸어가진다
        let stops = [(0.0, -352.0), (669.0, -277.0), (1189.0, -356.0), (1564.0, -20.0), (817.0, 460.0), (78.0, 705.0), (-93.0, -55.0), (186.0, -108.0), (552.0, -121.0), (951.0, -136.0), (1122.0, -117.0), (949.0, -52.0), (696.0, 142.0), (14.0, 107.0), (681.0, 130.0), (890.0, 459.0), (-112.0, -57.0), (559.0, 22.0), (537.0, 380.0), (940.0, 665.0), (530.0, 632.0), (434.0, 449.0), (66.0, 398.0), (162.0, 28.0), (253.0, -151.0), (854.0, -130.0), (1470.0, -30.0), (1262.0, -23.0), (1280.0, 464.0), (1045.0, 114.0), (102.0, 377.0), (1416.0, -40.0), (1216.0, -84.0), (1262.0, -180.0)];
        let mut bad = 0;
        for (k, a) in stops.iter().enumerate() {
            let Some(a) = g.near(0, a.0, a.1, 20.0).map(|p| (p.0, p.1)) else { println!("설 자리 없음 {a:?}"); continue };
            for b in [home, stops[(k + 1) % stops.len()], stops[(k * 7 + 3) % stops.len()]] {
                if !r.plan(&g, (0, a.0, a.1), (0, b.0, b.1), 5.0) || r.walk_m < 0.0 { bad += 1; println!("길 없음 {a:?} → {b:?}"); continue; }
                r.follow(true);
                let (e, d) = (walk(&g, &mut r, 0, a), *r.path().last().unwrap());
                if (e.0 - d.0).hypot(e.1 - d.1) > 3.0 { bad += 1; println!("못 감 {a:?} → {b:?} 멈춘 곳 {e:?}"); }
            }
        }
        assert_eq!(bad, 0);
        assert!(!r.plan(&g, (0, home.0, home.1), (1, 1205.0, -20.0), 5.0), "탈것 없이는 우주에 못 간다");
    }
}
