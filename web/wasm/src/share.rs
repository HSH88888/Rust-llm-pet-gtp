//! 🤝 같은 마을 보기 (v5.10.0) — 함께 접속한 사람들이 AI 로봇 400마리를 같은 자리에서 보게 한다.
//!
//!  마을지기의 엔진이 `pack` 으로 로봇들의 자리·상태·말을 약 10KB 로 묶어 보내고, 다른 사람의 엔진은
//!  `Follow` 로 받아 **화면에 내보내는 순간에만** 바꿔 끼운다. 내 마을(돈·집·배운 말)은 그대로 자란다.
use rust_pet::states::STATE_COUNT;
use rust_pet::world::{Mode, Ride, World};

const HEAD: [u8; 2] = [0x57, 1];
const PER: usize = 11;
const SAY_MAX: usize = 160;
const XZ0: f32 = -600.0;
const XZ_STEP: f32 = 0.04;
/// 소식 사이 간격(초). 이 시간에 걸쳐 새 자리로 걸어간다.
const GLIDE: f32 = 1.5;
/// 한 번에 이보다 멀리 옮겨 갔으면 걷지 않고 바로 옮긴다(탑승·경기 출발 등)
const JUMP: f32 = 45.0;

fn mode_index(m: Mode) -> u8 {
    match m.key() { "shop" => 1, "job" => 2, "bank" => 3, "garage" => 4, "tune" => 5, "park" => 6, _ => 0 }
}
fn mode_of(i: u8) -> Mode {
    match i { 1 => Mode::Shop, 2 => Mode::Job(0), 3 => Mode::Bank, 4 => Mode::Garage, 5 => Mode::Tune, 6 => Mode::Park, _ => Mode::Idle }
}

pub fn pack(w: &World) -> Vec<u8> {
    let mut o = Vec::with_capacity(10_000);
    o.extend_from_slice(&HEAD);
    o.extend_from_slice(&w.clock.to_le_bytes());
    o.extend_from_slice(&(w.pets.len() as u16).to_le_bytes());
    let xz = |v: f32| (((v - XZ0) / XZ_STEP).round().clamp(0.0, 65535.0) as u16).to_le_bytes();
    for p in &w.pets {
        o.extend_from_slice(&xz(p.pos[0]));
        o.extend_from_slice(&xz(p.pos[2]));
        o.extend_from_slice(&((p.pos[1] * 10.0).round().clamp(-32768.0, 32767.0) as i16).to_le_bytes());
        o.push((p.yaw.rem_euclid(std::f32::consts::TAU) / std::f32::consts::TAU * 256.0) as u32 as u8);
        o.push((p.energy.clamp(0.0, 1.0) * 255.0) as u8);
        o.push(p.state_id as u8);
        o.push(mode_index(p.mode));
        let ride = p.ride.and_then(|r| Ride::ALL.iter().position(|q| *q == r)).map_or(0, |k| k as u8 + 1);
        o.push(p.at_home as u8 | (p.driving as u8) << 1 | ride << 2);
    }
    for (i, p) in w.pets.iter().enumerate().filter(|(_, p)| !p.say.is_empty()) {
        let mut n = p.say.len().min(SAY_MAX);
        while !p.say.is_char_boundary(n) { n -= 1; }
        o.extend_from_slice(&(i as u16).to_le_bytes());
        o.push(n as u8);
        o.extend_from_slice(&p.say.as_bytes()[..n]);
    }
    o
}

#[derive(Clone, Default)]
struct Look { pos: [f32; 3], yaw: f32, energy: f32, state: u16, mode: u8, flags: u8, say: String }

/// 남이 보낸 바이트이므로 하나라도 어긋나면 통째로 버린다.
fn unpack(b: &[u8], pets: usize) -> Option<(f32, Vec<Look>)> {
    if b.get(..2)? != HEAD { return None; }
    let clock = f32::from_le_bytes(b.get(2..6)?.try_into().ok()?);
    let n = u16::from_le_bytes(b.get(6..8)?.try_into().ok()?) as usize;
    if n != pets || !clock.is_finite() || clock < 0.0 { return None; }
    let mut v = Vec::with_capacity(n);
    for r in b.get(8..8 + n * PER)?.chunks_exact(PER) {
        let xz = |k: usize| u16::from_le_bytes([r[k], r[k + 1]]) as f32 * XZ_STEP + XZ0;
        if r[8] as usize >= STATE_COUNT || r[9] > 6 || r[10] >> 2 > 5 { return None; }
        v.push(Look {
            pos: [xz(0), i16::from_le_bytes([r[4], r[5]]) as f32 / 10.0, xz(2)],
            yaw: r[6] as f32 / 256.0 * std::f32::consts::TAU,
            energy: r[7] as f32 / 255.0,
            state: r[8] as u16, mode: r[9], flags: r[10], say: String::new(),
        });
    }
    let mut t = &b[8 + n * PER..];
    while !t.is_empty() {
        let i = u16::from_le_bytes([*t.first()?, *t.get(1)?]) as usize;
        let len = *t.get(2)? as usize;
        let s = std::str::from_utf8(t.get(3..3 + len)?).ok()?;
        v.get_mut(i)?.say = s.chars().filter(|c| !c.is_control()).collect();
        t = &t[3 + len..];
    }
    Some((clock, v))
}

pub struct Follow {
    from: Vec<[f32; 3]>,
    to: Vec<Look>,
    clock: f32,
    age: f32,
    /// 방금 내가 말을 걸었으면 잠깐은 내 로봇들의 대답을 보여 준다(초)
    pub hold: f32,
}
impl Follow {
    /// 새 소식을 받는다. 처음이면 바로 그 자리에서 시작한다. 이상한 소식이면 false.
    pub fn take(cur: &mut Option<Follow>, bytes: &[u8], pets: usize) -> bool {
        let Some((clock, to)) = unpack(bytes, pets) else { return false };
        let from = match cur { Some(f) => (0..pets).map(|i| f.at(i)).collect(), None => to.iter().map(|l| l.pos).collect() };
        let hold = cur.as_ref().map_or(0.0, |f| f.hold);
        *cur = Some(Follow { from, to, clock, age: 0.0, hold });
        true
    }
    pub fn tick(&mut self, dt: f32) { self.age += dt; self.hold = (self.hold - dt).max(0.0); }

    fn at(&self, i: usize) -> [f32; 3] {
        let (a, b) = (self.from[i], self.to[i].pos);
        let far = (a[0] - b[0]).hypot(a[2] - b[2]) > JUMP || (a[1] - b[1]).abs() > JUMP;
        let k = if far { 1.0 } else { (self.age / GLIDE).clamp(0.0, 1.0) };
        [0, 1, 2].map(|j| a[j] + (b[j] - a[j]) * k)
    }

    /// 바꿔 끼운 채로 `f` 를 부르고 곧바로 되돌린다.
    pub fn show<T>(&self, w: &mut World, f: impl FnOnce(&World) -> T) -> T {
        let clock = std::mem::replace(&mut w.clock, self.clock + self.age);
        // 내 마을에서만 벌어지는 경기·시상식·신호 대화는 함께 볼 때 감춘다
        let (race, grand, cer) = (w.race.take(), w.grand_prix.take(), w.ceremony.take());
        let talks = std::mem::take(&mut w.talks);
        let mut keep = Vec::with_capacity(w.pets.len());
        for (i, p) in w.pets.iter_mut().enumerate() {
            let l = &self.to[i];
            let mine = self.hold > 0.0;
            keep.push((
                std::mem::replace(&mut p.pos, self.at(i)),
                std::mem::replace(&mut p.yaw, l.yaw),
                std::mem::replace(&mut p.energy, l.energy),
                if mine { p.state_id } else { std::mem::replace(&mut p.state_id, l.state) },
                std::mem::replace(&mut p.mode, mode_of(l.mode)),
                std::mem::replace(&mut p.at_home, l.flags & 1 > 0),
                std::mem::replace(&mut p.driving, l.flags & 2 > 0),
                std::mem::replace(&mut p.ride, (l.flags >> 2 > 0).then(|| Ride::from_index((l.flags >> 2) as usize - 1))),
                if mine { None } else { Some(std::mem::replace(&mut p.say, l.say.clone())) },
                if mine { None } else { Some(std::mem::take(&mut p.hint)) },
                p.errand.take(),
            ));
        }
        let out = f(w);
        for (p, k) in w.pets.iter_mut().zip(keep) {
            (p.pos, p.yaw, p.energy, p.state_id, p.mode, p.at_home, p.driving, p.ride) = (k.0, k.1, k.2, k.3, k.4, k.5, k.6, k.7);
            if let Some(s) = k.8 { p.say = s; }
            if let Some(h) = k.9 { p.hint = h; }
            p.errand = k.10;
        }
        w.clock = clock;
        (w.race, w.grand_prix, w.ceremony, w.talks) = (race, grand, cer, talks);
        out
    }

    /// 함께 보기를 끝내거나 내가 마을지기가 될 때 — 로봇들이 순간 이동하지 않게 보던 자리에서 이어 간다.
    pub fn settle(self, w: &mut World) {
        for i in 0..w.pets.len() {
            if w.racing(i) { continue; }
            let pos = self.at(i);
            let l = &self.to[i];
            let p = &mut w.pets[i];
            (p.pos, p.yaw, p.energy, p.at_home) = (pos, l.yaw, l.energy, l.flags & 1 > 0);
            (p.mode, p.ride, p.driving, p.homebound) = (Mode::Idle, None, false, false);
            (p.errand, p.plan, p.bank_op) = (None, None, None);
            (p.vel, p.target) = ([0.0; 3], pos);
            p.path.clear();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rust_pet::json::world_json;

    fn two() -> (World, World) {
        let (mut a, mut b) = (World::in_memory(), World::in_memory());
        a.catch_up(180.0);
        b.catch_up(20.0);
        (a, b)
    }

    #[test]
    fn guest_sees_the_keepers_village_and_keeps_own() {
        let (a, mut b) = two();
        let msg = pack(&a);
        assert!(msg.len() < 24_000, "{}", msg.len());
        let before = world_json(&b);
        let mut f = None;
        assert!(Follow::take(&mut f, &msg, b.pets.len()));
        let f = f.unwrap();
        f.show(&mut b, |w| {
            for (p, q) in w.pets.iter().zip(&a.pets) {
                assert!((p.pos[0] - q.pos[0]).abs() < 0.03 && (p.pos[2] - q.pos[2]).abs() < 0.03, "{} {:?} {:?}", p.name, p.pos, q.pos);
                assert_eq!((p.state_id, p.at_home, p.driving, p.ride, p.mode.key()), (q.state_id, q.at_home, q.driving, q.ride, q.mode.key()));
                assert!(q.say.starts_with(&p.say));
            }
            assert!(world_json(w).len() > 100_000);
        });
        assert!(before == world_json(&b), "내 마을이 그대로여야 한다");
    }

    #[test]
    fn walks_smoothly_between_news() {
        let (mut a, b) = two();
        let mut f = None;
        Follow::take(&mut f, &pack(&a), b.pets.len());
        let (x0, id) = (a.pets[3].pos[0], 3);
        a.pets[id].pos[0] = x0 + 3.0;
        Follow::take(&mut f, &pack(&a), b.pets.len());
        let g = f.as_mut().unwrap();
        g.tick(GLIDE / 2.0);
        assert!((g.at(id)[0] - x0 - 1.5).abs() < 0.05);
        g.tick(9.0);
        assert!((g.at(id)[0] - x0 - 3.0).abs() < 0.05);
    }

    #[test]
    fn settle_then_life_goes_on() {
        let (a, mut b) = two();
        let mut f = None;
        Follow::take(&mut f, &pack(&a), b.pets.len());
        f.unwrap().settle(&mut b);
        assert!((b.pets[7].pos[0] - a.pets[7].pos[0]).abs() < 0.03 || b.racing(7));
        b.catch_up(120.0);
        assert!(b.pets.iter().all(|p| p.pos.iter().all(|v| v.is_finite())));
    }

    #[test]
    fn broken_news_is_thrown_away() {
        let (a, b) = two();
        let good = pack(&a);
        let n = b.pets.len();
        let mut f = None;
        for cut in [0, 1, 5, 7, 100, 8 + n * PER - 1, good.len() - 1] { assert!(!Follow::take(&mut f, &good[..cut], n), "{cut}"); }
        for (at, v) in [(0, 9), (6, 1), (8 + 8, 250), (8 + 9, 99), (8 + 10, 255), (5, 0xff)] {
            let mut m = good.clone();
            m[at] = v;
            assert!(!Follow::take(&mut f, &m, n), "{at}");
        }
        assert!(f.is_none());
        // 아무 바이트나 와도 멈추지 않는다
        let mut s = 7u32;
        for _ in 0..3000 {
            let mut m = good.clone();
            for _ in 0..4 { s = s.wrapping_mul(1664525).wrapping_add(1013904223); let k = s as usize % m.len(); m[k] = (s >> 24) as u8; }
            Follow::take(&mut f, &m, n);
        }
    }
}
