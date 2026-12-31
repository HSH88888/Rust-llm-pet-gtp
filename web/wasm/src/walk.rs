//! 🚶 로봇 걷기 (v5.12.0) — 벽은 비켜 가고, 턱은 오르내리고, 물과 허공에서는 멈춘다.
//!
//!  바닥 지도(walk.dat)는 실제 3D 마을을 0.5m 칸으로 잰 것이다(tools/bake-walk.cjs).
//!  칸 값: 0..=200 바닥 높이(cm) · 201..=252 는 2.05m 부터 5cm 씩 · 253 허공 · 254 물 · 255 벽. 층 0 = 땅, 층 1 = 우주 마을.
//!  약 1,900만 칸이라 32×32 타일로 나누고, 한 가지 값뿐인 타일은 값 하나로 줄여 들고 있는다.

const T: usize = 32;
pub const CELL: f64 = 0.5;
pub const VOID: u8 = 253;
pub const WALL: u8 = 255;
/// 로봇 몸통 반지름 · 한 번에 오를 수 있는 턱 · 내려설 수 있는 턱(m)
pub const BODY: f64 = 0.38;
pub const UP: f64 = 0.52;
/// 우주 마을은 원판과 통로 사이에 70cm 턱이 있다
pub const UP_SPACE: f64 = 0.75;
const DOWN: f64 = 1.3;

#[derive(Clone, Copy)]
enum Tile { Flat(u8), Full(u32) }

struct Layer { x0: f64, z0: f64, w: usize, h: usize, tiles: Vec<Tile>, cells: Vec<u8> }
impl Layer {
    fn at(&self, x: f64, z: f64) -> u8 {
        let (i, j) = ((x - self.x0) / CELL, (z - self.z0) / CELL);
        if !(i >= 0.0 && j >= 0.0 && i < self.w as f64 && j < self.h as f64) { return VOID; }
        let (i, j) = (i as usize, j as usize);
        match self.tiles.get(j / T * self.w.div_ceil(T) + i / T) {
            Some(Tile::Flat(v)) => *v,
            Some(Tile::Full(k)) => self.cells[*k as usize + (j % T) * T + i % T],
            None => VOID,
        }
    }
}

/// 풀린 바이트를 조각조각 받아 타일로 만든다.
#[derive(Default)]
pub struct Ground { layers: Vec<Layer>, buf: Vec<u8>, want: Vec<(f64, f64, usize, usize)>, head: bool, bad: bool, done: bool }

/// 칸 값 → 바닥 높이(m)
pub fn high(v: u8) -> f64 { if v > 200 { 2.0 + (v - 200) as f64 * 0.05 } else { v as f64 / 100.0 } }

impl Ground {
    pub fn ready(&self) -> bool { self.done }
    /// 층의 (x0, z0, 가로 칸, 세로 칸)
    pub fn size(&self, layer: usize) -> Option<(f64, f64, usize, usize)> { self.layers.get(layer).map(|l| (l.x0, l.z0, l.w, l.h)) }
    pub fn cell(&self, layer: usize, x: f64, z: f64) -> u8 { self.layers.get(layer).map_or(VOID, |l| l.at(x, z)) }

    /// 조각을 받는다. 0 = 더 필요, 1 = 다 됐다, -1 = 이상한 파일
    pub fn feed(&mut self, b: &[u8]) -> i32 {
        if self.bad { return -1; }
        if self.done { return 1; }
        self.buf.extend_from_slice(b);
        if !self.head {
            if self.buf.len() < 8 { return 0; }
            let n = u16::from_le_bytes([self.buf[6], self.buf[7]]) as usize;
            if &self.buf[..4] != b"WALK" || self.buf[4] != 1 || n == 0 || n > 4 { self.bad = true; return -1; }
            if self.buf.len() < 8 + n * 16 { return 0; }
            for k in 0..n {
                let v = |j: usize| i32::from_le_bytes(self.buf[8 + k * 16 + j * 4..][..4].try_into().unwrap());
                if !(1..=20_000).contains(&v(2)) || !(1..=20_000).contains(&v(3)) { self.bad = true; return -1; }
                self.want.push((v(0) as f64, v(1) as f64, v(2) as usize, v(3) as usize));
            }
            self.buf.drain(..8 + n * 16);
            self.head = true;
        }
        let mut used = 0;
        loop {
            let full = self.layers.last().is_none_or(|l| l.tiles.len() >= l.w.div_ceil(T) * l.h.div_ceil(T));
            if full {
                let Some(&(x0, z0, w, h)) = self.want.get(self.layers.len()) else { self.done = true; break };
                self.layers.push(Layer { x0, z0, w, h, tiles: Vec::new(), cells: Vec::new() });
            }
            let l = self.layers.last_mut().unwrap();
            let rows = T.min(l.h - l.tiles.len() / l.w.div_ceil(T) * T);
            let Some(band) = self.buf.get(used..used + rows * l.w) else { break };
            for tx in 0..l.w.div_ceil(T) {
                let get = |i: usize, j: usize| if j < rows && tx * T + i < l.w { band[j * l.w + tx * T + i] } else { VOID };
                let first = get(0, 0);
                if (0..T * T).all(|k| get(k % T, k / T) == first) { l.tiles.push(Tile::Flat(first)); } else {
                    l.tiles.push(Tile::Full(l.cells.len() as u32));
                    l.cells.extend((0..T * T).map(|k| get(k % T, k / T)));
                }
            }
            used += rows * l.w;
        }
        self.buf.drain(..used);
        if self.done { self.buf = Vec::new(); 1 } else { 0 }
    }

    /// 그 자리의 바닥 높이(m). 벽·물·허공이면 None
    pub fn floor(&self, layer: usize, x: f64, z: f64) -> Option<f64> {
        let v = self.layers.get(layer)?.at(x, z);
        (v < VOID).then_some(high(v))
    }

    /// 바닥 높이 `from` 에 서 있던 로봇이 (x, z) 에 설 수 있으면 그 바닥 높이
    pub fn stand(&self, layer: usize, x: f64, z: f64, from: f64) -> Option<f64> {
        let up = if layer == 1 { UP_SPACE } else { UP };
        let f = self.floor(layer, x, z)?;
        if f - from > up || from - f > DOWN { return None; }
        let l = &self.layers[layer];
        for k in 0..8 {
            let a = k as f64 * std::f64::consts::FRAC_PI_4;
            let v = l.at(x + a.sin() * BODY, z + a.cos() * BODY);
            // 턱에서 내려설 때는 방금 서 있던 높이까지는 몸에 닿아도 된다 — 안 그러면 좁은 난간 위에 갇힌다(v5.14.0)
            if v == WALL || (v < VOID && high(v) - f.max(from) > up) { return None; }
        }
        Some(f)
    }

    /// (x, z) 에서 (dx, dz) 만큼 걷는다 → (x, z, 바닥 높이). 막히면 벽을 따라 미끄러진다.
    pub fn step(&self, layer: usize, x: f64, z: f64, floor: f64, dx: f64, dz: f64) -> (f64, f64, f64) {
        let (mut x, mut z, mut f) = (x, z, floor);
        let len = dx.hypot(dz);
        if !len.is_finite() || len < 1e-6 { return (x, z, self.floor(layer, x, z).unwrap_or(f)); }
        let n = (len / 0.2).ceil().clamp(1.0, 200.0);
        let (ux, uz, s) = (dx / len, dz / len, len / n);
        for _ in 0..n as usize {
            // 이미 벽 속에 끼어 있으면(순간 이동 등) 나올 때까지는 막지 않는다
            if self.stand(layer, x, z, f).is_none() && self.floor(layer, x, z).is_none_or(|v| (v - f).abs() < 1e-3) {
                let (nx, nz) = (x + ux * s, z + uz * s);
                match self.layers.get(layer).map(|l| l.at(nx, nz)) {
                    Some(v) if v < VOID && high(v) - f <= 1.0 => { f = high(v); }
                    Some(WALL) if self.layers[layer].at(x, z) == WALL => {}
                    _ => break,
                }
                (x, z) = (nx, nz);
                continue;
            }
            let slide = |x: f64, z: f64, f: f64, side: f64| [0.0f64, 22.0, 45.0, 66.0, 82.0, 96.0].into_iter().find_map(|deg| {
                let (sn, cs) = (deg * side).to_radians().sin_cos();
                let (vx, vz) = (ux * cs - uz * sn, ux * sn + uz * cs);
                let g = s * cs.abs().max(0.25);
                let (nx, nz) = (x + vx * g, z + vz * g);
                self.stand(layer, nx, nz, f).map(|v| (nx, nz, v))
            });
            // 막혔으면 양쪽으로 3m 쯤 미리 가 보고, 앞으로 더 나아가는 쪽으로 비켜 간다
            let side = if self.stand(layer, x + ux * s, z + uz * s, f).is_some() { 1.0 } else {
                let ahead = |side: f64| {
                    let (mut p, mut far) = ((x, z, f), 0.0f64);
                    for _ in 0..((3.0 / s) as usize).min(60) { match slide(p.0, p.1, p.2, side) { Some(q) => p = q, None => break } far = far.max((p.0 - x) * ux + (p.1 - z) * uz); }
                    far
                };
                if ahead(1.0) >= ahead(-1.0) { 1.0 } else { -1.0 }
            };
            let moved = match slide(x, z, f, side) {
                // 뒤로 밀려나기만 하면(벽에 정면) 제자리에 선다
                Some(q) if (q.0 - x) * ux + (q.1 - z) * uz > -s * 0.2 => { (x, z, f) = q; true }
                _ => false,
            };
            if !moved { break; }
        }
        (x, z, f)
    }

    /// (x, z) 에서 가장 가까운, 둘레 1m 가 트인 자리. `reach` m 안에 없으면 None
    pub fn near(&self, layer: usize, x: f64, z: f64, reach: f64) -> Option<(f64, f64, f64)> {
        let mut r = 0.0;
        while r <= reach {
            let n = ((r * 6.3) as usize).max(1);
            for k in 0..n {
                let a = k as f64 / n as f64 * std::f64::consts::TAU;
                let (px, pz) = (x + a.sin() * r, z + a.cos() * r);
                let Some(f) = self.floor(layer, px, pz) else { continue };
                if f > 1.2 { continue; }
                if (0..8).all(|j| { let b = j as f64 * std::f64::consts::FRAC_PI_4; self.stand(layer, px + b.sin(), pz + b.cos(), f).is_some_and(|g| f - g < UP) }) { return Some((px, pz, f)); }
            }
            r += 1.0;
        }
        None
    }

    /// `tall` = 둘레 벽의 높이(m) — 여느 집은 4, 역 둘레는 15.
    /// 로봇 뒤 `dist` 에 둔 카메라와 로봇 사이를 건물이 가리면, 가리지 않는 거리로 당긴다.
    pub fn camera(&self, layer: usize, x: f64, z: f64, az: f64, el: f64, dist: f64, tall: f64) -> f64 {
        let Some(l) = self.layers.get(layer) else { return dist };
        let (c, t) = (el.cos().max(0.05), el.tan().max(0.0));
        let end = (dist * c).min(40.0);
        let (mut s, mut run) = (1.0, 0);
        while s < end {
            if 1.1 + s * t > tall { break; }
            if l.at(x + az.sin() * s, z + az.cos() * s) == WALL { run += 1; if run >= 2 { return ((s - 0.9) / c).max(2.4).min(dist); } } else { run = 0; }
            s += 0.25;
        }
        // 높은 기둥·역 건물 속에 카메라가 들어가면 그 앞까지 당긴다
        let inside = |s: f64| l.at(x + az.sin() * s, z + az.cos() * s) == WALL;
        let mut e = end;
        while e > 2.0 && inside(e) { e -= 0.25; }
        if e < end { (e / c - 0.6).max(2.4).min(dist) } else { dist }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// 40×40m 시험 마당: 벽(x 10..11) · 낮은 턱(x 20.., 30cm) · 높은 턱(x 26.., 120cm) · 물(z 30..) · 기둥(5, 5)
    fn yard(chunk: usize) -> Ground {
        let (w, h) = (80usize, 75usize);
        let mut b = b"WALK\x01\0\x01\0".to_vec();
        for v in [0i32, 0, w as i32, h as i32] { b.extend(v.to_le_bytes()); }
        for j in 0..h { for i in 0..w {
            let (x, z) = (i as f64 / 2.0, j as f64 / 2.0);
            b.push(if z >= 30.0 { 254 } else if (10.0..11.0).contains(&x) && z < 20.0 || (x == 5.0 && z == 5.0) { 255 } else if x >= 26.0 { 150 } else if x >= 20.0 { 30 } else { 0 });
        } }
        let mut g = Ground::default();
        let mut r = 0;
        for c in b.chunks(chunk) { r = g.feed(c); }
        assert_eq!(r, 1);
        assert!(g.ready());
        g
    }
    #[test]
    fn walls_steps_water() {
        for c in [7, 1000, 1 << 20] {
            let g = yard(c);
            let (x, z, _) = g.step(0, 8.0, 10.0, 0.0, 6.0, 0.0);
            assert!(x < 10.0 && z > 9.0, "벽을 못 뚫는다 {x} {z}");
            let (x, z, _) = g.step(0, 8.0, 10.0, 0.0, 8.0, 8.0);
            assert!(x < 10.0 && z > 13.0, "벽을 따라 미끄러진다 {x} {z}");
            let (x, _, f) = g.step(0, 18.0, 10.0, 0.0, 4.0, 0.0);
            assert!((x - 22.0).abs() < 1e-6 && f == 0.3, "낮은 턱은 오른다");
            assert!(g.step(0, 22.0, 10.0, 0.3, 9.0, 0.0).0 < 26.0, "높은 턱은 못 오른다");
            assert!(g.step(0, 15.0, 28.0, 0.0, 0.0, 9.0).1 < 30.0, "물에서 멈춘다");
            assert!(g.step(0, 1.0, 1.0, 0.0, -9.0, 0.0).0 >= 0.0, "마을 밖으로 못 나간다");
        }
    }
    #[test]
    fn goes_around_a_pole_and_gets_unstuck() {
        let g = yard(4096);
        let (mut x, mut z, mut f) = (5.2, 1.0, 0.0);
        for _ in 0..200 { (x, z, f) = g.step(0, x, z, f, 0.0, 0.1); }
        assert!(z > 10.0 && (x - 5.2f64).abs() < 2.0, "기둥을 비켜 간다 {x} {z}");
        let (x, _, _) = g.step(0, 10.5, 10.0, 0.0, -3.0, 0.0);
        assert!(x < 10.0, "벽 속에 있으면 빠져나온다 {x}");
    }
    #[test]
    fn getting_off_and_camera() {
        let g = yard(4096);
        let (x, z, f) = g.near(0, 15.0, 35.0, 20.0).unwrap();
        assert!(z < 30.0 && f == 0.0 && (x - 15.0).abs() < 3.0);
        assert!(g.near(0, 500.0, 500.0, 5.0).is_none());
        assert!(g.camera(0, 13.0, 10.0, -std::f64::consts::FRAC_PI_2, 0.3, 8.5, 4.0) < 3.0);
        assert_eq!(g.camera(0, 15.0, 10.0, std::f64::consts::FRAC_PI_2, 0.3, 8.5, 4.0), 8.5);
    }
    #[test]
    fn junk_and_missing_map() {
        assert_eq!(Ground::default().feed(b"nope nope nope nope"), -1);
        let g = Ground::default();
        assert_eq!(g.step(0, 1.0, 1.0, 0.0, 1.0, 0.0).0, 1.0);
        assert_eq!(g.camera(0, 0.0, 0.0, 0.0, 0.3, 8.0, 4.0), 8.0);
        assert!(g.floor(3, f64::NAN, 0.0).is_none());
        assert_eq!(yard(99).step(0, 5.0, 15.0, 0.0, f64::NAN, 1.0).0, 5.0);
    }
    /// 실제 마을 지도 — 시작 자리 7곳이 모두 트여 있고, 우주 마을은 통로로 6곳까지 걸어갈 수 있다.
    #[test]
    fn real_village() {
        let Ok(raw) = std::fs::read(std::env::var("WALK_RAW").unwrap_or_default()) else { return };
        let mut g = Ground::default();
        assert_eq!(g.feed(&raw), 1);
        println!("메모리 {} 바이트", g.layers.iter().map(|l| l.cells.len() + l.tiles.len() * 8).sum::<usize>());
        for (n, l, x, z) in [("해솔", 0, 28.0, 1.5), ("미래", 0, 686.1, -95.2), ("허브", 0, 906.0, 590.0), ("달빛", 0, 1200.0, 618.4), ("로켓", 0, 1148.0, 36.0), ("한옥", 0, 1136.0, 930.0), ("우주", 1, 1233.6, -48.1)] {
            let q = g.near(l, x, z, 6.0).unwrap_or_else(|| panic!("{n} 시작 자리가 막혔다"));
            println!("{n} {:?} → {q:?}", g.floor(l, x, z));
            // 번지기 — 걸어서 닿는 넓이
            let mut seen = std::collections::HashSet::new();
            let mut st = vec![((q.0 * 1.0).round() as i32, (q.1 * 1.0).round() as i32, q.2)];
            while let Some((i, j, f)) = st.pop() {
                if !seen.insert((i, j)) || seen.len() > 3_000_000 { continue; }
                for (a, b) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                    let mid = self::Ground::stand(&g, l, i as f64 + a as f64 * 0.5, j as f64 + b as f64 * 0.5, f);
                    if let Some(m) = mid { if let Some(v) = g.stand(l, (i + a) as f64, (j + b) as f64, m) { st.push((i + a, j + b, v)); } }
                }
            }
            let has = |x: f64, z: f64| (-4..=4).any(|a| (-4..=4).any(|b| seen.contains(&(x as i32 + a, z as i32 + b))));
            println!("  닿는 넓이 {}㎡", seen.len());
            if l == 1 { for a in [30.0f64, 90.0, 150.0, 210.0, 270.0, 330.0] { let yaw = std::env::var("HAB_YAW").unwrap().parse::<f64>().unwrap(); let t = a.to_radians() + yaw; assert!(has(1205.0 + t.sin() * 185.0, -60.0 + t.cos() * 185.0), "{a}° 날개에 못 간다"); } }
            else { for (m, x, z) in [("해솔", 28.0, 1.5), ("미래", 686.1, -95.2), ("허브", 906.0, 590.0), ("달빛", 1200.0, 618.4), ("로켓", 1148.0, 36.0), ("한옥", 1136.0, 930.0), ("한옥 강남", 1000.0, 960.0), ("수덕사", 420.0, 390.0)] { if !has(x, z) { println!("  ✗ {n} → {m} 걸어서 못 간다"); } } }
        }
    }
}
