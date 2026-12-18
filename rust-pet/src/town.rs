//! 마을 살림(v4.8) — 건설 로봇·집 짓기 의뢰·도로·대통령 선거·마을 금고.
//!
//! ```text
//!   집을 올리고 싶은 로봇 ── 공사비를 맡기고 의뢰 ──▶ 의뢰 목록 ◀── 도로 의뢰(마을 금고)
//!                                                     │
//!                         한가한 건설 로봇이 가장 오래된 의뢰를 맡는다
//!                                                     ▼
//!                     현장으로 걸어가 시간을 들여 짓는다(진척 0 → 1)
//!                                                     ▼
//!         다 지으면: 집 단계 +1 / 도로 개통  ·  공사비 = 건설 로봇 55% + 공장(자재) 35% + 마을 금고 10%
//!
//!   선거(6시간마다): 인기 많은 주민 3명이 공약을 내고, 주민들은 친밀도·자기 형편·공약을 들은
//!   기분(러스트 뇌)으로 투표한다. 당선된 대통령의 공약이 마을 규칙(이자·복지·도로 예산)이 된다.
//! ```
//!
//! 판단·계산은 전부 여기(러스트)에 있다. 화면(civic.js)은 결과를 그리기만 한다.

use crate::econ;

/// 건설 로봇이 되는 주민 수.
pub const BUILDER_COUNT: usize = 3;
/// 공사비 나눔(만분율) — 건설 로봇 · 공장(자재) · 마을 금고.
pub const BUILDER_SHARE_BPS: i64 = 5_500;
pub const MATERIAL_SHARE_BPS: i64 = 3_500;
/// 집 한 단계 공사 시간(초) = 기본 + 단계 × 추가.
pub const HOUSE_BUILD_BASE: f32 = 240.0;
pub const HOUSE_BUILD_PER_LEVEL: f32 = 90.0;
/// 도로 1m 공사 시간(초)·값.
pub const ROAD_SECONDS_PER_M: f32 = 8.0;
pub const ROAD_PRICE_PER_M: i64 = 60_000;
/// 이 거리(m) 안에서 개통한 도로를 걸으면 빨라진다.
pub const ROAD_NEAR: f32 = 2.2;
pub const ROAD_BOOST: f32 = 1.35;
/// 선거 주기(초)와 첫 선거 시각.
pub const ELECTION_PERIOD: f32 = 6.0 * 3600.0;
pub const FIRST_ELECTION: f32 = 600.0;
/// 후보 수.
pub const CANDIDATES: usize = 3;
/// 마을 세금 — 상가 매출 중 공장 몫에서 떼어 마을 금고로(만분율).
pub const TAX_BPS: i64 = 200;
/// 복지 공약 — 이 재산(현금+예금−빚) 아래 주민에게 금고에서 나눠 준다.
pub const WELFARE_LINE: i64 = 1_500_000;
/// 대통령 수당(선거 주기마다 금고에서).
pub const PRESIDENT_PAY: i64 = 300_000;

/// 대통령 공약.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Policy {
    /// 복지 — 마을 금고로 형편이 어려운 주민을 돕는다
    Welfare,
    /// 도로 — 마을 금고를 도로 공사에 모두 쓴다
    Roads,
    /// 저금리 — 대출 이자를 절반으로
    LowRate,
    /// 저축 — 예금 이자를 1.6배로
    Savers,
}

impl Policy {
    pub const ALL: [Policy; 4] = [Policy::Welfare, Policy::Roads, Policy::LowRate, Policy::Savers];

    pub fn as_u8(self) -> u8 {
        match self {
            Policy::Welfare => 0,
            Policy::Roads => 1,
            Policy::LowRate => 2,
            Policy::Savers => 3,
        }
    }

    pub fn from_u8(v: u8) -> Policy {
        match v {
            1 => Policy::Roads,
            2 => Policy::LowRate,
            3 => Policy::Savers,
            _ => Policy::Welfare,
        }
    }

    pub fn key(self) -> &'static str {
        match self {
            Policy::Welfare => "welfare",
            Policy::Roads => "roads",
            Policy::LowRate => "lowrate",
            Policy::Savers => "savers",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Policy::Welfare => "복지",
            Policy::Roads => "도로 건설",
            Policy::LowRate => "저금리 대출",
            Policy::Savers => "저축 이자",
        }
    }

    /// 유세 문장 — 주민의 뇌가 이 말을 듣고 기분으로 반응한다.
    pub fn slogan(self) -> &'static str {
        match self {
            Policy::Welfare => "힘든 친구들을 마을이 같이 도와줄게요 걱정하지 마요",
            Policy::Roads => "새 길을 쭉 깔아서 어디든 신나게 빨리 가게 해 줄게요",
            Policy::LowRate => "빚 이자를 확 낮춰서 숨 좀 돌리게 해 줄게요",
            Policy::Savers => "아껴 모은 돈에 이자를 듬뿍 붙여 줄게요 뿌듯하게",
        }
    }

    /// 예금·대출 하루 이율(만분율).
    pub fn deposit_day_bps(self) -> i64 {
        match self {
            Policy::Savers => econ::DEPOSIT_DAY_BPS * 8 / 5,
            _ => econ::DEPOSIT_DAY_BPS,
        }
    }

    pub fn loan_day_bps(self) -> i64 {
        match self {
            Policy::LowRate => econ::LOAN_DAY_BPS / 2,
            _ => econ::LOAN_DAY_BPS,
        }
    }

    /// 마을 금고 중 도로에 쓰는 몫(만분율).
    pub fn road_budget_bps(self) -> i64 {
        match self {
            Policy::Roads => 10_000,
            Policy::Welfare => 2_000,
            _ => 4_000,
        }
    }
}

/// 의뢰 종류.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OrderKind {
    /// 의뢰한 로봇의 집을 `level` 단계로
    House { level: u8 },
    /// 도로 번호
    Road { road: usize },
}

/// 공사 의뢰 하나 — 공사비는 맡겨 둔 상태(escrow)다.
#[derive(Clone, Debug, PartialEq)]
pub struct Order {
    pub id: u32,
    /// 의뢰한 로봇(도로는 대통령 또는 마을 = None)
    pub client: Option<usize>,
    pub kind: OrderKind,
    pub price: i64,
    pub builder: Option<usize>,
    /// 공사 진척 0..1
    pub progress: f32,
    /// 의뢰한 시각
    pub since: f32,
    /// 건설 로봇이 현장까지 걸은 시간(저장 안 함) — 길이 막혀 못 닿으면 그 자리에서 짓는다
    pub walk: f32,
}

impl Order {
    pub fn seconds(&self, roads: &[Road]) -> f32 {
        match self.kind {
            OrderKind::House { level } => HOUSE_BUILD_BASE + HOUSE_BUILD_PER_LEVEL * level as f32,
            OrderKind::Road { road } => roads.get(road).map(|r| r.length() * ROAD_SECONDS_PER_M).unwrap_or(60.0),
        }
    }
}

/// 도로 한 구간 — 마을에 이미 있는 오솔길(꺾은선)을 따라 포장한다.
#[derive(Clone, Debug, PartialEq)]
pub struct Road {
    pub pts: Vec<(f32, f32)>,
    pub name: &'static str,
    /// 포장한 길이 비율 0..1 (공사 중이면 그만큼만 깔림)
    pub built: f32,
    /// 이 길 근처를 걸은 누적 시간(초) — 많이 다니는 길부터 깐다
    pub traffic: f32,
    /// 지금 공사 의뢰가 걸려 있는가
    pub ordered: bool,
}

fn seg_dist(x: f32, z: f32, a: (f32, f32), b: (f32, f32), t_max: f32) -> f32 {
    let (dx, dz) = (b.0 - a.0, b.1 - a.1);
    let len2 = dx * dx + dz * dz;
    let t = if len2 <= 1e-6 { 0.0 } else { (((x - a.0) * dx + (z - a.1) * dz) / len2).clamp(0.0, t_max) };
    (x - (a.0 + dx * t)).hypot(z - (a.1 + dz * t))
}

impl Road {
    pub fn length(&self) -> f32 {
        self.pts.windows(2).map(|w| (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1)).sum()
    }

    pub fn price(&self) -> i64 {
        (self.length() as i64).max(1) * ROAD_PRICE_PER_M
    }

    /// 길 위 `t`(0..1, 길이 비율) 지점.
    pub fn point_at(&self, t: f32) -> (f32, f32) {
        let total = self.length();
        if self.pts.is_empty() {
            return (0.0, 0.0);
        }
        let mut left = total * t.clamp(0.0, 1.0);
        for w in self.pts.windows(2) {
            let l = (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1);
            if left <= l && l > 0.0 {
                let f = left / l;
                return (w[0].0 + (w[1].0 - w[0].0) * f, w[0].1 + (w[1].1 - w[0].1) * f);
            }
            left -= l;
        }
        *self.pts.last().unwrap()
    }

    /// 점에서 이 길(깔린 부분만 `built_only`)까지 거리.
    pub fn distance(&self, x: f32, z: f32, built_only: bool) -> f32 {
        let total = self.length();
        let mut left = if built_only { total * self.built.clamp(0.0, 1.0) } else { total };
        if left <= 0.0 {
            return f32::INFINITY;
        }
        let mut best = f32::INFINITY;
        for w in self.pts.windows(2) {
            let l = (w[1].0 - w[0].0).hypot(w[1].1 - w[0].1);
            if l <= 0.0 {
                continue;
            }
            let t_max = (left / l).min(1.0);
            best = best.min(seg_dist(x, z, w[0], w[1], t_max));
            left -= l;
            if left <= 0.0 {
                break;
            }
        }
        best
    }

    /// 공사 현장 — 지금 깔고 있는 끝.
    pub fn work_point(&self) -> (f32, f32) {
        self.point_at(self.built)
    }
}

/// 선거 결과 한 줄.
#[derive(Clone, Debug, PartialEq)]
pub struct Candidate {
    pub who: usize,
    pub policy: Policy,
    pub votes: u32,
}

/// 마을 살림 전체.
#[derive(Clone, Debug)]
pub struct Town {
    /// 마을 금고(세금·도로 예산·복지)
    pub vault: i64,
    pub builders: Vec<usize>,
    pub orders: Vec<Order>,
    pub roads: Vec<Road>,
    pub president: Option<usize>,
    pub policy: Policy,
    /// 몇 번째 선거까지 치렀나
    pub term: u32,
    pub next_election: f32,
    pub last_vote: Vec<Candidate>,
    pub order_seq: u32,
    pub houses_built: u32,
    pub roads_built: u32,
    /// 건설 로봇이 번 공사비 누계
    pub builder_income: i64,
    pub tax_total: i64,
    pub welfare_total: i64,
}

impl Town {
    /// 새 마을 — 도로 후보는 마을 오솔길(`lines`)을 30m 안팎 구간으로 나눈 것,
    /// 이름은 가장 가까운 큰 시설(`landmarks`)에서 딴다.
    pub fn new(builders: Vec<usize>, lines: &[Vec<(f32, f32)>], landmarks: &[(&'static str, f32, f32)]) -> Town {
        Town {
            vault: 0,
            builders,
            orders: Vec::new(),
            roads: road_plan(lines, landmarks),
            president: None,
            policy: Policy::Welfare,
            term: 0,
            next_election: FIRST_ELECTION,
            last_vote: Vec::new(),
            order_seq: 0,
            houses_built: 0,
            roads_built: 0,
            builder_income: 0,
            tax_total: 0,
            welfare_total: 0,
        }
    }

    pub fn is_builder(&self, i: usize) -> bool {
        self.builders.contains(&i)
    }

    /// 이 로봇이 맡은 의뢰.
    pub fn job_of(&self, builder: usize) -> Option<usize> {
        self.orders.iter().position(|o| o.builder == Some(builder))
    }

    /// 아직 아무도 맡지 않은 가장 오래된 의뢰.
    pub fn open_order(&self) -> Option<usize> {
        self.open_order_for(false)
    }

    /// 아직 아무도 맡지 않은 가장 오래된 의뢰 — `roads_first` 면 도로 의뢰부터(도로 전담 건설 로봇).
    pub fn open_order_for(&self, roads_first: bool) -> Option<usize> {
        let pick = |want_road: Option<bool>| {
            self.orders
                .iter()
                .enumerate()
                .filter(|(_, o)| o.builder.is_none())
                .filter(|(_, o)| want_road.map_or(true, |r| matches!(o.kind, OrderKind::Road { .. }) == r))
                .min_by(|a, b| a.1.since.partial_cmp(&b.1.since).unwrap_or(std::cmp::Ordering::Equal))
                .map(|(k, _)| k)
        };
        if roads_first {
            pick(Some(true)).or_else(|| pick(None))
        } else {
            pick(None)
        }
    }

    /// 이 로봇의 집 공사가 걸려 있는가.
    pub fn house_order_of(&self, client: usize) -> Option<&Order> {
        self.orders.iter().find(|o| o.client == Some(client) && matches!(o.kind, OrderKind::House { .. }))
    }

    pub fn add_order(&mut self, client: Option<usize>, kind: OrderKind, price: i64, now: f32) -> u32 {
        self.order_seq += 1;
        if let OrderKind::Road { road } = kind {
            if let Some(r) = self.roads.get_mut(road) {
                r.ordered = true;
            }
        }
        self.orders.push(Order { id: self.order_seq, client, kind, price, builder: None, progress: 0.0, since: now, walk: 0.0 });
        self.order_seq
    }

    /// 도로 위 속도 배율.
    pub fn road_boost(&self, x: f32, z: f32) -> f32 {
        if self.roads.iter().any(|r| r.built > 0.0 && r.distance(x, z, true) <= ROAD_NEAR) {
            ROAD_BOOST
        } else {
            1.0
        }
    }

    /// 걷는 로봇이 지나간 길의 통행량을 센다.
    pub fn note_walk(&mut self, x: f32, z: f32, dt: f32) {
        let mut best: Option<(usize, f32)> = None;
        for (k, r) in self.roads.iter().enumerate() {
            let d = r.distance(x, z, false);
            if d <= 6.0 && best.map_or(true, |(_, bd)| d < bd) {
                best = Some((k, d));
            }
        }
        if let Some((k, _)) = best {
            self.roads[k].traffic += dt;
        }
    }

    /// 다음에 깔 도로 — 아직 다 안 깔렸고 의뢰도 없는 길 중 통행량이 가장 많은 길.
    pub fn next_road(&self) -> Option<usize> {
        self.roads
            .iter()
            .enumerate()
            .filter(|(_, r)| r.built < 1.0 && !r.ordered)
            .max_by(|a, b| {
                (a.1.traffic / a.1.length().max(1.0))
                    .partial_cmp(&(b.1.traffic / b.1.length().max(1.0)))
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .map(|(k, _)| k)
    }

    /// 공사비 나눔 — (건설 로봇, 공장 자재, 마을 금고).
    pub fn split(price: i64) -> (i64, i64, i64) {
        let price = price.max(0);
        let builder = price * BUILDER_SHARE_BPS / 10_000;
        let material = price * MATERIAL_SHARE_BPS / 10_000;
        (builder, material, price - builder - material)
    }
}

/// 도로 후보 — 오솔길 꺾은선을 약 30m 구간으로 나눈다(짧은 끝토막은 앞 구간에 붙인다).
pub fn road_plan(lines: &[Vec<(f32, f32)>], landmarks: &[(&'static str, f32, f32)]) -> Vec<Road> {
    const CHUNK: f32 = 30.0;
    let mut roads = Vec::new();
    for line in lines {
        let mut cur: Vec<(f32, f32)> = Vec::new();
        let mut len = 0.0f32;
        let mut pieces: Vec<Vec<(f32, f32)>> = Vec::new();
        for (k, &p) in line.iter().enumerate() {
            if let Some(&q) = cur.last() {
                len += (p.0 - q.0).hypot(p.1 - q.1);
            }
            cur.push(p);
            if len >= CHUNK && k + 1 < line.len() {
                pieces.push(std::mem::take(&mut cur));
                cur.push(p);
                len = 0.0;
            }
        }
        if cur.len() >= 2 {
            if len < 8.0 && !pieces.is_empty() {
                pieces.last_mut().unwrap().extend(cur.into_iter().skip(1));
            } else {
                pieces.push(cur);
            }
        }
        for pts in pieces {
            if pts.len() < 2 {
                continue;
            }
            let mut r = Road { pts, name: "마을 길", built: 0.0, traffic: 0.0, ordered: false };
            if r.length() < 2.0 {
                continue;
            }
            let (mx, mz) = r.point_at(0.5);
            r.name = landmarks
                .iter()
                .min_by(|a, b| {
                    (a.1 - mx).hypot(a.2 - mz).partial_cmp(&(b.1 - mx).hypot(b.2 - mz)).unwrap_or(std::cmp::Ordering::Equal)
                })
                .map(|l| l.0)
                .unwrap_or("마을 길");
            roads.push(r);
        }
    }
    roads
}

/// 후보가 내놓을 공약 — 자기 형편과 성향에서 나온다.
pub fn pick_policy(net_worth: i64, loan: i64, has_car: bool, seed: usize) -> Policy {
    if net_worth < WELFARE_LINE * 2 {
        Policy::Welfare
    } else if loan > 0 {
        Policy::LowRate
    } else if has_car || seed % 3 == 0 {
        Policy::Roads
    } else {
        Policy::Savers
    }
}

/// 주민 한 명이 공약 하나에 주는 점수(형편에 맞는가).
pub fn policy_fit(policy: Policy, net_worth: i64, loan: i64, deposit: i64) -> f32 {
    match policy {
        Policy::Welfare => {
            if net_worth < WELFARE_LINE * 2 {
                0.8
            } else {
                0.1
            }
        }
        Policy::Roads => 0.35,
        Policy::LowRate => {
            if loan > 0 {
                0.7
            } else {
                0.05
            }
        }
        Policy::Savers => {
            if deposit > 3_000_000 {
                0.6
            } else {
                0.15
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn town() -> Town {
        let lines = vec![vec![(0.0, 0.0), (20.0, 0.0), (40.0, 0.0)], vec![(0.0, -5.0), (0.0, -30.0)]];
        Town::new(vec![4, 15, 26], &lines, &[("은행 길", 40.0, 0.0), ("상가 길", 0.0, -30.0)])
    }

    #[test]
    fn plan_follows_paths_in_chunks_named_after_landmarks() {
        let t = town();
        assert_eq!(t.roads.len(), 2, "40m 길은 짧은 끝토막을 붙여 한 구간, 25m 길 하나");
        assert!((t.roads[0].length() - 40.0).abs() < 0.01);
        assert_eq!(t.roads[0].price(), 40 * ROAD_PRICE_PER_M);
        assert_eq!(t.roads[1].name, "상가 길");
        let long = road_plan(&[vec![(0.0, 0.0), (35.0, 0.0), (70.0, 0.0), (105.0, 0.0)]], &[("x", 0.0, 0.0)]);
        assert_eq!(long.len(), 3);
    }

    #[test]
    fn only_built_part_of_a_road_speeds_you_up() {
        let mut t = town();
        assert_eq!(t.road_boost(30.0, 0.5), 1.0);
        t.roads[0].built = 0.5;
        assert_eq!(t.road_boost(10.0, 0.5), ROAD_BOOST);
        assert_eq!(t.road_boost(35.0, 0.5), 1.0, "아직 안 깔린 쪽");
        assert_eq!(t.roads[0].work_point(), (20.0, 0.0));
    }

    #[test]
    fn busiest_road_is_built_first_and_not_ordered_twice() {
        let mut t = town();
        for _ in 0..50 {
            t.note_walk(0.5, -20.0, 1.0);
        }
        let k = t.next_road().unwrap();
        assert_eq!(t.roads[k].name, "상가 길");
        t.add_order(None, OrderKind::Road { road: k }, t.roads[k].price(), 1.0);
        assert_ne!(t.next_road(), Some(k));
    }

    #[test]
    fn oldest_open_order_goes_first_and_split_adds_up() {
        let mut t = town();
        t.add_order(Some(1), OrderKind::House { level: 3 }, 900_000, 5.0);
        t.add_order(Some(2), OrderKind::House { level: 2 }, 400_000, 2.0);
        assert_eq!(t.open_order(), Some(1));
        t.add_order(None, OrderKind::Road { road: 0 }, 300_000, 9.0);
        assert_eq!(t.open_order_for(true), Some(2), "도로 전담은 도로부터");
        assert_eq!(t.open_order_for(false), Some(1));
        t.orders.pop();
        t.roads[0].ordered = false;
        t.orders[1].builder = Some(4);
        assert_eq!(t.open_order(), Some(0));
        assert_eq!(t.job_of(4), Some(1));
        let (b, m, v) = Town::split(1_000_000);
        assert_eq!(b + m + v, 1_000_000);
        assert_eq!(b, 550_000);
        assert!(t.house_order_of(1).is_some());
    }

    #[test]
    fn policies_change_rates_and_round_trip() {
        assert!(Policy::Savers.deposit_day_bps() > Policy::Welfare.deposit_day_bps());
        assert!(Policy::LowRate.loan_day_bps() < Policy::Roads.loan_day_bps());
        for p in Policy::ALL {
            assert_eq!(Policy::from_u8(p.as_u8()), p);
        }
        assert_eq!(pick_policy(100_000, 0, false, 0), Policy::Welfare);
        assert!(policy_fit(Policy::Welfare, 100_000, 0, 0) > policy_fit(Policy::Welfare, 90_000_000, 0, 0));
    }
}
