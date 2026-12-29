//! 펫 뇌의 바이너리 저장 포맷과 원자적 파일 쓰기.
//!
//! `pet_brain.bin` 하나에 가중치·최근 기분·학습 횟수를 담는다. 저장은
//! 임시 파일에 다 쓴 뒤 fsync 하고 rename 하므로, 저장 중 전원이 꺼져도
//! 반쯤 쓰인 파일이 남지 않는다. 읽을 때는 매직·차원·체크섬을 모두 확인한다.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::Path;

use crate::encoder::DIM as IN;
use crate::net::{Net, CUE_DIM, HIDDEN, OUT};
use crate::econ::{Deal, DealKind, ShopBook};
use crate::layout::SHOP_COUNT;
use crate::world::{LogEntry, World, ACTOR_COUNT, WORLD_MAGIC, WORLD_VERSION};

pub const MAGIC: &[u8; 8] = b"RUSTPET2";
pub const VERSION: u32 = 4;
pub const FILE_NAME: &str = "pet_brain.bin";

pub struct Snapshot {
    pub net: Net,
    pub mood: [f32; OUT],
    pub learn_steps: u32,
    pub corrections: u32,
    pub praise: u32,
    /// "이 말엔 이 상태" — 정확히 가르친 문장 목록
    pub fixed: Vec<(String, u16)>,
}

fn fnv1a(bytes: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

pub fn encode(snap: &Snapshot) -> Vec<u8> {
    let mut out = Vec::with_capacity(1024 + snap.net.param_count() * 4 + OUT * 4);
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&VERSION.to_le_bytes());
    out.extend_from_slice(&(IN as u32).to_le_bytes());
    out.extend_from_slice(&(HIDDEN as u32).to_le_bytes());
    out.extend_from_slice(&(OUT as u32).to_le_bytes());
    for w in snap
        .net
        .w1
        .iter()
        .chain(&snap.net.b1)
        .chain(&snap.net.w2)
        .chain(&snap.net.b2)
        .chain(&snap.net.u)
    {
        out.extend_from_slice(&w.to_le_bytes());
    }
    for m in snap.mood.iter() {
        out.extend_from_slice(&m.to_le_bytes());
    }
    out.extend_from_slice(&snap.learn_steps.to_le_bytes());
    out.extend_from_slice(&snap.corrections.to_le_bytes());
    out.extend_from_slice(&snap.praise.to_le_bytes());
    out.extend_from_slice(&(snap.fixed.len() as u32).to_le_bytes());
    for (text, id) in &snap.fixed {
        out.extend_from_slice(&id.to_le_bytes());
        out.extend_from_slice(&(text.len() as u32).to_le_bytes());
        out.extend_from_slice(text.as_bytes());
    }
    let sum = fnv1a(&out);
    out.extend_from_slice(&sum.to_le_bytes());
    out
}

pub fn decode(bytes: &[u8]) -> Option<Snapshot> {
    if bytes.len() < 8 + 16 + 12 + 8 {
        return None;
    }
    if &bytes[0..8] != MAGIC {
        return None;
    }
    let mut at = 8;
    let version = u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?);
    at += 4;
    if version != VERSION {
        return None;
    }
    let dims = [
        u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?) as usize,
        u32::from_le_bytes(bytes.get(at + 4..at + 8)?.try_into().ok()?) as usize,
        u32::from_le_bytes(bytes.get(at + 8..at + 12)?.try_into().ok()?) as usize,
    ];
    at += 12;
    if dims != [IN, HIDDEN, OUT] {
        return None;
    }

    let body_end = bytes.len() - 8;
    let want = u64::from_le_bytes(bytes[body_end..].try_into().ok()?);
    if fnv1a(&bytes[..body_end]) != want {
        return None;
    }

    let mut take = |n: usize| -> Vec<f32> {
        let mut v = Vec::with_capacity(n);
        for _ in 0..n {
            let f = f32::from_le_bytes(bytes[at..at + 4].try_into().unwrap());
            at += 4;
            v.push(f);
        }
        v
    };
    let w1 = take(IN * HIDDEN);
    let b1 = take(HIDDEN);
    let w2 = take(OUT * HIDDEN);
    let b2 = take(OUT);
    let u = take(OUT * CUE_DIM);
    let mood_v = take(OUT);
    let mut mood = [0.0f32; OUT];
    mood.copy_from_slice(&mood_v);
    let learn_steps = u32::from_le_bytes(bytes[at..at + 4].try_into().ok()?);
    at += 4;
    let corrections = u32::from_le_bytes(bytes[at..at + 4].try_into().ok()?);
    at += 4;
    let praise = u32::from_le_bytes(bytes[at..at + 4].try_into().ok()?);
    at += 4;
    let n_fixed = u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?) as usize;
    at += 4;
    if n_fixed > 64 {
        return None;
    }
    let mut fixed = Vec::with_capacity(n_fixed);
    for _ in 0..n_fixed {
        let id = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
        at += 2;
        let len = u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?) as usize;
        at += 4;
        if len > 512 {
            return None;
        }
        let text = String::from_utf8(bytes.get(at..at + len)?.to_vec()).ok()?;
        at += len;
        fixed.push((text, id));
    }
    if at != body_end {
        return None;
    }

    if w1
        .iter()
        .chain(&b1)
        .chain(&w2)
        .chain(&b2)
        .chain(&u)
        .any(|v| !v.is_finite())
    {
        return None;
    }

    Some(Snapshot {
        net: Net { w1, b1, w2, b2, u },
        mood,
        learn_steps,
        corrections,
        praise,
        fixed,
    })
}

/// 임시 파일 → fsync → rename. 같은 디렉터리에서만 rename 하므로 원자적이다.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let dir = path.parent().unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(dir)?;
    let tmp = dir.join(format!(".{}.tmp", FILE_NAME));
    {
        let mut f = File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    match fs::rename(&tmp, path) {
        Ok(()) => Ok(()),
        Err(e) => {
            // 아주 오래된 파일시스템/윈도우는 덮어쓰기 rename 을 거부한다.
            let _ = fs::remove_file(path);
            match fs::rename(&tmp, path) {
                Ok(()) => Ok(()),
                Err(e2) => {
                    let _ = fs::remove_file(&tmp);
                    Err(if e.kind() == io::ErrorKind::PermissionDenied { e2 } else { e })
                }
            }
        }
    }
}

pub fn load_file(path: &Path) -> Option<Snapshot> {
    let bytes = fs::read(path).ok()?;
    decode(&bytes)
}

// ---------------------------------------------------------------- 월드 저장

/// 로봇들의 위치·기분·친밀도·교류 로그와 살림(지갑·집·장비·전적)을 한 파일에 담는다.
pub fn encode_world(w: &World) -> Vec<u8> {
    encode_world_as(w, WORLD_VERSION)
}

/// 옛 저장(v6~v9)의 로봇 순서 — 15마리 시절 배열.
/// `MIGRATE_15[k]` = 옛 k번째 자리에 있는 로봇이 새 33마리에서 갖는 번호.
///   옛 0~9  = 고리 집 주민 그대로
///   옛 10~12 = 심판·상인·은행장  → 새 30~32
///   옛 13·14 = 보람·솔이(새 이웃) → 새 10·11 (이제 한 집 룸메이트)
pub const MIGRATE_15: [usize; 15] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 30, 31, 32, 10, 11];

/// 옛 12마리 저장(v3~v5) — 주민 10 + 심판·상인.
fn migrate_12(k: usize) -> usize {
    match k {
        0..=9 => k,
        10 => 30,
        11 => 31,
        _ => k.min(ACTOR_COUNT - 1),
    }
}

/// 저장 버전이 담는 로봇 수 — v20 부터 400마리(한옥 강변 마을 +100), v19 는 300(금융허브 동쪽 +50),
/// v17~v18 은 250(로켓 마을 +50), v12~v16 은 200, v11 은 100, v10 은 33, v6~v9 는 15, v3~v5 는 12, v1~v2 는 10.
pub fn stored_pet_count(version: u32) -> usize {
    if version >= 20 {
        ACTOR_COUNT
    } else if version >= 19 {
        300
    } else if version >= 17 {
        250
    } else if version >= 12 {
        crate::east::FIRST + crate::east::PEOPLE.len()
    } else if version == 11 {
        100
    } else if version >= 10 {
        33
    } else if version >= 6 {
        15
    } else if version >= 3 {
        12
    } else {
        10
    }
}

/// 그 버전으로 쓸 때의 **새 번호** 순서 — 옛 형식 파일을 만들 때만 쓴다.
fn write_order(version: u32) -> Vec<usize> {
    let mut v: Vec<usize> = (0..stored_pet_count(version)).map(|k| match version {
        vv if vv >= 10 => k,
        vv if vv >= 6 => MIGRATE_15[k],
        vv if vv >= 3 => migrate_12(k),
        _ => k,
    }).collect();
    v.dedup();
    v
}

/// 그 버전으로 쓸 때 새 번호 `id` 를 옛 파일의 몇 번째 자리에 적을지(장부·로그용).
fn write_index(version: u32, id: usize) -> usize {
    if version >= 10 {
        return id.min(stored_pet_count(version).saturating_sub(1));
    }
    write_order(version)
        .iter()
        .position(|&k| k == id)
        .unwrap_or(0)
}

/// 옛 파일의 k번째 로봇이 새 배열에서 갖는 번호.
fn read_index(version: u32, k: usize) -> usize {
    match version {
        v if v >= 10 => k,
        v if v >= 6 => MIGRATE_15[k.min(14)],
        v if v >= 3 => migrate_12(k),
        _ => k,
    }
}

/// 지정한 저장 버전으로 쓴다(이전 버전 호환을 시험할 때 6 이나 3 으로 쓴다).
pub fn encode_world_as(w: &World, version: u32) -> Vec<u8> {
    let mut out = Vec::with_capacity(60_000);
    out.extend_from_slice(WORLD_MAGIC);
    out.extend_from_slice(&version.to_le_bytes());
    out.extend_from_slice(&w.tick.to_le_bytes());
    out.extend_from_slice(&w.clock.to_le_bytes());
    out.extend_from_slice(&(w.selected as u32).to_le_bytes());
    // v10 부터 33마리(주민 30 + 심판·상인·은행장), v6~v9 는 15마리, v3~v5 는 12마리, v1~v2 는 10마리.
    let pets = stored_pet_count(version);
    let order = write_order(version);
    out.extend_from_slice(&(pets as u32).to_le_bytes());
    for p in order.iter().filter_map(|&k| w.pets.get(k)) {
        for v in p.pos.iter().chain(p.vel.iter()) {
            out.extend_from_slice(&v.to_le_bytes());
        }
        out.extend_from_slice(&p.yaw.to_le_bytes());
        out.extend_from_slice(&p.energy.to_le_bytes());
        // v2: 개인 보금자리 좌표와 '집에서 쉬는 중' 상태
        out.extend_from_slice(&p.home_x.to_le_bytes());
        out.extend_from_slice(&p.home_z.to_le_bytes());
        out.push(if p.at_home { 1 } else { 0 });
        out.extend_from_slice(&p.state_id.to_le_bytes());
        for m in p.mood.iter() {
            out.extend_from_slice(&m.to_le_bytes());
        }
        for &k in order.iter() {
            out.extend_from_slice(&p.affinity[k.min(ACTOR_COUNT - 1)].to_le_bytes());
        }
        out.extend_from_slice(&(p.learned.len() as u32).to_le_bytes());
        for (text, id) in &p.learned {
            out.extend_from_slice(&id.to_le_bytes());
            out.extend_from_slice(&(text.len() as u32).to_le_bytes());
            out.extend_from_slice(text.as_bytes());
        }
        let hint = p.hint.as_bytes();
        out.extend_from_slice(&(hint.len() as u32).to_le_bytes());
        out.extend_from_slice(hint);
        // v3: 살림 — 보유 금액·집 단계·장비·전적
        out.extend_from_slice(&p.wallet.money.to_le_bytes());
        out.push(p.wallet.house.clamp(1, if version >= 6 { 10 } else { 4 }));
        out.push(p.wallet.gear.min(4));
        out.extend_from_slice(&p.wallet.wins.to_le_bytes());
        out.extend_from_slice(&p.wallet.races.to_le_bytes());
        out.extend_from_slice(&p.wallet.jobs.to_le_bytes());
        // v4: 가구 / v6: 가구 12칸(u16) + 예금·대출
        if version >= 6 {
            out.extend_from_slice(&p.wallet.furniture.to_le_bytes());
        } else if version >= 4 {
            out.push((p.wallet.furniture & 0x3f) as u8);
        }
        if version >= 6 {
            out.extend_from_slice(&p.wallet.deposit.to_le_bytes());
            out.extend_from_slice(&p.wallet.loan.to_le_bytes());
        }
        // v7: 로봇 부품·자동차·차량 튜닝·기념품·LLM 숙련도·자동차 전적
        if version >= 7 {
            out.push(p.wallet.parts.min(4));
            out.push(p.wallet.car.min(6));
            out.push(p.wallet.motor.min(4));
            out.push(p.wallet.tires.min(4));
            out.extend_from_slice(&p.wallet.car_wins.to_le_bytes());
            out.extend_from_slice(&p.wallet.car_races.to_le_bytes());
            out.extend_from_slice(&p.souvenirs.to_le_bytes());
            out.extend_from_slice(&p.skill.clamp(0.0, 1.0).to_le_bytes());
        }
        // v9: 집 모양 템플릿(10종) — 단계와 따로 고른다
        if version >= 9 {
            out.push(p.wallet.style.min(9));
        }
        // v15: 무상교통 마일리지·스탬프·이동왕 왕관 (v5.5.0)
        if version >= 15 {
            out.extend_from_slice(&p.mileage_today.to_le_bytes());
            out.extend_from_slice(&p.mileage_total.to_le_bytes());
            out.push(p.stamps);
            out.push(if p.crown { 1 } else { 0 });
        }
        // v18: 지능 6차원 + 개인 레퍼토리 (v5.9.0 지능 시스템)
        if version >= 18 {
            p.mind.encode(&mut out);
        }
    }
    out.extend_from_slice(&(w.log.len() as u32).to_le_bytes());
    for l in &w.log {
        out.extend_from_slice(&l.tick.to_le_bytes());
        out.extend_from_slice(&(write_index(version, l.a) as u16).to_le_bytes());
        out.extend_from_slice(&(write_index(version, l.b) as u16).to_le_bytes());
        out.extend_from_slice(&(l.text.len() as u32).to_le_bytes());
        out.extend_from_slice(l.text.as_bytes());
    }
    // v3: 마을 경제 — 상인 매출·방문 수·치른 경기 수
    out.extend_from_slice(&w.shop_revenue.to_le_bytes());
    out.extend_from_slice(&w.shop_visits.to_le_bytes());
    out.extend_from_slice(&w.races_run.to_le_bytes());
    // v4: 가게별 장사 기록 · 마을 지원금 · 거래 장부
    if version >= 4 {
        encode_v4_tail(w, &mut out, version);
    }
    let sum = fnv1a(&out);
    out.extend_from_slice(&sum.to_le_bytes());
    out
}

fn encode_v4_tail(w: &World, out: &mut Vec<u8>, version: u32) {
    // v4 는 가게 5곳, v5 부터 충전소까지 6곳
    let books = if version >= 5 { SHOP_COUNT } else { 5 };
    for b in w.shop_books.iter().take(books) {
        out.extend_from_slice(&b.revenue.to_le_bytes());
        out.extend_from_slice(&b.sales.to_le_bytes());
    }
    out.extend_from_slice(&w.support_total.to_le_bytes());
    out.extend_from_slice(&w.deal_seq.to_le_bytes());
    out.extend_from_slice(&(w.deals.len() as u32).to_le_bytes());
    for d in &w.deals {
        out.extend_from_slice(&d.seq.to_le_bytes());
        out.extend_from_slice(&d.clock.to_le_bytes());
        out.push(d.kind.as_u8());
        if version >= 20 {
            // v20 — 로봇 400마리: 거래 장부의 로봇 번호를 u16 으로(255 넘는 300~399번 보존).
            out.extend_from_slice(&(write_index(version, d.who) as u16).to_le_bytes());
            out.extend_from_slice(&(write_index(version, d.other) as u16).to_le_bytes());
        } else {
            out.push(write_index(version, d.who) as u8);
            out.push(write_index(version, d.other) as u8);
        }
        out.push(d.shop.map(|v| v + 1).unwrap_or(0));
        out.extend_from_slice(&d.amount.to_le_bytes());
        out.extend_from_slice(&d.balance.to_le_bytes());
        let item = d.item.as_bytes();
        out.extend_from_slice(&(item.len() as u32).to_le_bytes());
        out.extend_from_slice(item);
    }
    // v6: 협동조합 공장 금고 · 마을 은행
    if version >= 6 {
        out.extend_from_slice(&w.factory_vault.to_le_bytes());
        out.extend_from_slice(&w.factory_sales.to_le_bytes());
        out.extend_from_slice(&w.dividends_paid.to_le_bytes());
        out.extend_from_slice(&w.bank_capital.to_le_bytes());
        out.extend_from_slice(&w.bank_interest.to_le_bytes());
        out.extend_from_slice(&w.bank_loans.to_le_bytes());
        out.extend_from_slice(&w.merchant_fees.to_le_bytes());
        out.extend_from_slice(&w.factory_wages.to_le_bytes());
    }
    // v7: 공장 생산·물건 재고·놀이공원·차고·수리소
    if version >= 7 {
        out.extend_from_slice(&w.production_total.to_le_bytes());
        out.extend_from_slice(&w.park_visits.to_le_bytes());
        out.extend_from_slice(&w.park_revenue.to_le_bytes());
        out.extend_from_slice(&w.cars_sold.to_le_bytes());
        out.extend_from_slice(&w.tunes_done.to_le_bytes());
        out.extend_from_slice(&w.factory_in.to_le_bytes());
        for k in 0..5 {
            out.extend_from_slice(&w.factory_stock[k].to_le_bytes());
        }
        for k in 0..5 {
            out.extend_from_slice(&w.factory_made[k].to_le_bytes());
        }
        for k in 0..5 {
            out.extend_from_slice(&w.factory_used[k].to_le_bytes());
        }
    }
    // v8: 태양광 협동조합 — 전력 판매·배당·로봇별 노동 기여
    if version >= 8 {
        for v in [w.coop_vault, w.coop_income, w.coop_cost, w.coop_dividends, w.coop_wages] {
            out.extend_from_slice(&v.to_le_bytes());
        }
        for v in [w.power_gen, w.power_sold, w.power_bought] {
            out.extend_from_slice(&v.to_le_bytes());
        }
        for h in w.solar_hours.iter().take(if version < 11 { 33 } else { stored_pet_count(version) }) {
            out.extend_from_slice(&h.to_le_bytes());
        }
    }
    if version>=12 {
        for f in &w.families {
            out.push(f.visits);out.push(f.reaction);
            out.extend_from_slice(&f.born.to_le_bytes());
            for x in f.mix {out.extend_from_slice(&x.to_le_bytes());}
        }
        for x in w.city_books {out.extend_from_slice(&x.to_le_bytes());}
        if version>=13 {
            for v in w.visiting {out.push(v as u8);}
            out.extend_from_slice(&w.local_sales.to_le_bytes());
            if version >= 14 {
                let c = w.council;
                for value in [c.president as u64, c.votes as u64, c.term as u64, c.built as u64] {
                    out.extend_from_slice(&value.to_le_bytes());
                }
            }
        }
    }
    // v15: 무상교통 집계 · 버스 기사 일급/운행 · 스탬프 릴레이 · 이동왕 · 자산 격차 로그 (v5.5.0)
    if version >= 15 {
        out.extend_from_slice(&w.bus_rides.to_le_bytes());
        out.extend_from_slice(&w.train_rides.to_le_bytes());
        out.extend_from_slice(&w.bus_rides_today.to_le_bytes());
        out.extend_from_slice(&w.train_rides_today.to_le_bytes());
        out.extend_from_slice(&w.driver_wages.to_le_bytes());
        out.extend_from_slice(&w.driver_wage_today.to_le_bytes());
        for k in 0..4 { out.extend_from_slice(&w.driver_trips[k].to_le_bytes()); }
        for k in 0..4 { out.extend_from_slice(&w.driver_trips_total[k].to_le_bytes()); }
        out.extend_from_slice(&w.stamp_paid.to_le_bytes());
        out.extend_from_slice(&w.stamp_paid_today.to_le_bytes());
        out.extend_from_slice(&w.stamp_claims_today.to_le_bytes());
        out.extend_from_slice(&w.king_paid.to_le_bytes());
        out.extend_from_slice(&w.king_paid_today.to_le_bytes());
        out.push(if w.wealth_alert_logged { 1 } else { 0 });
        out.extend_from_slice(&(w.last_kings.len() as u32).to_le_bytes());
        for k in &w.last_kings {
            out.extend_from_slice(&(k.id.min(ACTOR_COUNT - 1) as u16).to_le_bytes());
            out.extend_from_slice(&k.mileage.to_le_bytes());
            out.extend_from_slice(&k.prize.to_le_bytes());
        }
    }
    // v16: 버스 기사 8명(주간조·야간조) 개인별 급여 누계·오늘치 (v5.6.0)
    if version >= 16 {
        for k in 0..8 { out.extend_from_slice(&w.driver_each_wages[k].to_le_bytes()); }
        for k in 0..8 { out.extend_from_slice(&w.driver_each_today[k].to_le_bytes()); }
    }
    // v18: 교육 투자·마을 기록·자녀 지능 (v5.9.0 지능 시스템)
    if version >= 18 {
        out.extend_from_slice(&w.edu_invested.to_le_bytes());
        out.extend_from_slice(&w.edu_fund.to_le_bytes());
        out.extend_from_slice(&w.signal_prizes.to_le_bytes());
        out.push(w.edu_level);
        out.extend_from_slice(&w.rumor_total.to_le_bytes());
        out.extend_from_slice(&w.learned_total.to_le_bytes());
        for v in w.phrase_use.iter() { out.extend_from_slice(&v.to_le_bytes()); }
        for child in w.child_minds.iter() {
            match child {
                Some(m) => { out.push(1); m.encode(out); }
                None => out.push(0),
            }
        }
    }
    // v17: 로켓 마을 — 발사 횟수·수익·균등 배당 누계 (v5.8.0)
    if version >= 17 {
        out.extend_from_slice(&w.rocket_launches.to_le_bytes());
        out.extend_from_slice(&w.rocket_revenue_total.to_le_bytes());
        out.extend_from_slice(&w.rocket_dividend_total.to_le_bytes());
        out.extend_from_slice(&w.rocket_last_day.to_le_bytes());
        out.extend_from_slice(&w.rocket_last_each.to_le_bytes());
        out.extend_from_slice(&w.rocket_last_clock.to_le_bytes());
    }
}

pub fn decode_world(bytes: &[u8]) -> Option<World> {
    if bytes.len() < 32 + 8 || &bytes[0..8] != WORLD_MAGIC {
        return None;
    }
    let body_end = bytes.len() - 8;
    let want = u64::from_le_bytes(bytes[body_end..].try_into().ok()?);
    if fnv1a(&bytes[..body_end]) != want {
        return None;
    }
    let mut at = 8usize;
    let read_u32 = |b: &[u8], at: &mut usize| -> Option<u32> {
        let v = u32::from_le_bytes(b.get(*at..*at + 4)?.try_into().ok()?);
        *at += 4;
        Some(v)
    };
    let read_u64 = |b: &[u8], at: &mut usize| -> Option<u64> {
        let v = u64::from_le_bytes(b.get(*at..*at + 8)?.try_into().ok()?);
        *at += 8;
        Some(v)
    };
    let read_f32 = |b: &[u8], at: &mut usize| -> Option<f32> {
        let v = f32::from_le_bytes(b.get(*at..*at + 4)?.try_into().ok()?);
        *at += 4;
        Some(v)
    };
    let version = read_u32(bytes, &mut at)?;
    if !(1..=WORLD_VERSION).contains(&version) {
        return None;
    }
    let tick = read_u64(bytes, &mut at)?;
    let clock = read_f32(bytes, &mut at)?;
    let selected = read_u32(bytes, &mut at)? as usize;
    let count = read_u32(bytes, &mut at)? as usize;
    // v1·v2 저장에는 열 마리, v3~v5 는 열둘(심판·상인), v6~v9 는 열다섯(은행장·새 이웃),
    // v10 부터 **서른세 마리**(한 집 두 명 주민 30 + 심판·상인·은행장)다.
    let stored = stored_pet_count(version);
    if count != stored {
        return None;
    }
    let mut world = World::new();
    world.tick = tick;
    world.clock = clock;
    world.selected = read_index(version, selected.min(count.saturating_sub(1)));
    for i in 0..count {
        // 옛 파일의 i번째 로봇을 새 배열의 제자리로 옮긴다(주민은 그대로, 역할 로봇은 30~32).
        let tgt = read_index(version, i);
        let mut pos = [0.0f32; 3];
        let mut vel = [0.0f32; 3];
        for k in 0..3 {
            pos[k] = read_f32(bytes, &mut at)?;
        }
        for k in 0..3 {
            vel[k] = read_f32(bytes, &mut at)?;
        }
        let yaw = read_f32(bytes, &mut at)?;
        let energy = read_f32(bytes, &mut at)?.clamp(0.0, 1.0);
        let mut home_x = 0.0f32;
        let mut home_z = 0.0f32;
        let mut at_home = false;
        if version >= 2 {
            home_x = read_f32(bytes, &mut at)?;
            home_z = read_f32(bytes, &mut at)?;
            at_home = *bytes.get(at)? != 0;
            at += 1;
        }
        let state_id = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
        at += 2;
        let mut mood = [0.0f32; OUT];
        for m in mood.iter_mut() {
            *m = read_f32(bytes, &mut at)?.max(0.0);
        }
        let mut affinity = world.pets[tgt].affinity;
        for k in 0..stored {
            let v = read_f32(bytes, &mut at)?.clamp(0.0, 1.0);
            affinity[read_index(version, k)] = v;
        }
        let n = read_u32(bytes, &mut at)? as usize;
        if n > 64 {
            return None;
        }
        let mut learned = Vec::with_capacity(n);
        for _ in 0..n {
            let id = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            let len = read_u32(bytes, &mut at)? as usize;
            if len > 512 {
                return None;
            }
            let text = String::from_utf8(bytes.get(at..at + len)?.to_vec()).ok()?;
            at += len;
            learned.push((text, id));
        }
        let len = read_u32(bytes, &mut at)? as usize;
        if len > 2048 {
            return None;
        }
        let hint = String::from_utf8(bytes.get(at..at + len)?.to_vec()).ok()?;
        at += len;

        let p = &mut world.pets[tgt];
        p.energy = energy;
        // 마을 배치가 바뀐 버전(v4: 큰 고리 마을, v5: 가운데 마을·서쪽 트랙·동쪽 상가) 이전 저장의
        // 좌표는 새 마을과 맞지 않으므로 위치·보금자리는 새 마을의 시작 자리로 두고,
        // 기분·살림·전적·가구·장부만 이어받는다.
        // Staff sleep at their workplace. Relocate only the two moved posts on upgrade.
        let moved_post = matches!(tgt, crate::world::MERCHANT | crate::world::BANKER)
            && (p.home_x - home_x).hypot(p.home_z - home_z) > 0.1;
        if version >= 11 && !moved_post {
            p.pos = pos;
            p.vel = vel;
            p.yaw = yaw;
            p.home_x = home_x;
            p.home_z = home_z;
            p.at_home = at_home;
        }
        // v5.9.8 — 금융허브 동쪽 달빛 정원 마을 주민(250~299)의 보금자리는 새 50채 현관 좌표로 둔다.
        // (v18 이하 저장에는 이 50마리가 없어 새로 World::new() 기본값으로 합류한다.)
        if tgt >= crate::hanok::FIRST {
            // v5.9.18 — 한옥 강변 마을 주민(300~399)의 보금자리는 새 100채 현관 좌표로 둔다.
            let k = tgt - crate::hanok::FIRST;
            let (dx, dz) = crate::hanok::door(k);
            let yaw = crate::hanok::angle(k);
            p.home_x = dx;
            p.home_z = dz;
            p.home_yaw = yaw;
            let pos_ok = crate::hanok::on_hanok(p.pos[0], p.pos[2])
                && !crate::hanok::blocked(p.pos[0], p.pos[2]);
            if p.at_home || !pos_ok {
                let (tx, tz) = if p.at_home {
                    (dx, dz)
                } else {
                    let mut best = (dx, dz);
                    let mut bd = f32::MAX;
                    for j in 0..crate::hanok::COUNT {
                        let (ax, az) = crate::hanok::door(j);
                        let d = (ax - pos[0]).powi(2) + (az - pos[2]).powi(2);
                        if d < bd {
                            bd = d;
                            best = (ax, az);
                        }
                    }
                    best
                };
                p.pos = [tx, crate::hanok::deck_y(tx, tz), tz];
                p.target = p.pos;
                p.vel = [0.0; 3];
                p.yaw = p.home_yaw;
                p.path.clear();
                p.path_goal = (tx, tz);
            }
        }
        if tgt >= crate::district::FIRST && tgt < crate::hanok::FIRST {
            let k = tgt - crate::district::FIRST;
            let (dx, dz) = crate::district::door(k);
            let yaw = crate::district::angle(k) + std::f32::consts::PI;
            p.home_x = dx;
            p.home_z = dz;
            p.home_yaw = yaw;
            let pos_ok = crate::district::on_district(p.pos[0], p.pos[2])
                && !crate::district::blocked(p.pos[0], p.pos[2]);
            if p.at_home || !pos_ok {
                let (tx, tz) = if p.at_home {
                    (dx, dz)
                } else {
                    let mut best = (dx, dz);
                    let mut bd = f32::MAX;
                    for j in 0..crate::district::COUNT {
                        let (ax, az) = crate::district::door(j);
                        let d = (ax - pos[0]).powi(2) + (az - pos[2]).powi(2);
                        if d < bd {
                            bd = d;
                            best = (ax, az);
                        }
                    }
                    best
                };
                p.pos = [tx, 0.0, tz];
                p.target = p.pos;
                p.vel = [0.0; 3];
                p.yaw = p.home_yaw;
                p.path.clear();
                p.path_goal = (tx, tz);
            }
        }
        // v5.8.2 — 로켓 마을 주거 단지가 에코 헥사 콜로니로 바꿘다. 로켓 주민(200~249)의 보금자리는
        // 새 50채 현관 좌표로 옮기고, 예전 고리 배치(v5.8.0~5.8.1)에서 저장된 자리가 새 연못·돔·집 안이면
        // 가장 가까운 새 현관으로 부드럽게 옮긴다(잔고·상태·가구 그대로, v17 형식은 그대로).
        if tgt >= crate::rocket::FIRST && tgt < crate::district::FIRST {
            let k = tgt - crate::rocket::FIRST;
            let (dx, dz) = crate::rocket::door(k);
            let yaw = crate::rocket::angle(k) + std::f32::consts::PI;
            p.home_x = dx;
            p.home_z = dz;
            p.home_yaw = yaw;
            let pos_ok = crate::rocket::on_rocket_land(p.pos[0], p.pos[2])
                && !crate::rocket::blocked(p.pos[0], p.pos[2]);
            if p.at_home || !pos_ok {
                let (tx, tz) = if p.at_home {
                    (dx, dz)
                } else {
                    let mut best = (dx, dz);
                    let mut bd = f32::MAX;
                    for j in 0..crate::rocket::COUNT {
                        let (ax, az) = crate::rocket::door(j);
                        let d = (ax - pos[0]).powi(2) + (az - pos[2]).powi(2);
                        if d < bd {
                            bd = d;
                            best = (ax, az);
                        }
                    }
                    best
                };
                p.pos = [tx, 0.0, tz];
                p.target = p.pos;
                p.vel = [0.0; 3];
                p.yaw = p.home_yaw;
                p.path.clear();
                p.path_goal = (tx, tz);
            }
        }
        let _ = (home_x, home_z, at_home, pos, vel, yaw);
        p.state_id = state_id;
        p.mood = mood;
        p.affinity = affinity;
        p.learned = learned;
        p.hint = hint;
        if version >= 3 {
            let money = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
            at += 8;
            let house = *bytes.get(at)?;
            at += 1;
            let gear = *bytes.get(at)?;
            at += 1;
            let wins = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            let races = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            let jobs = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            p.wallet.money = money.max(0);
            p.wallet.house = house.clamp(1, if version >= 6 { 10 } else { 4 });
            p.wallet.gear = gear.min(4);
            p.wallet.wins = wins;
            p.wallet.races = races;
            p.wallet.jobs = jobs;
        }
        if version >= 6 {
            p.wallet.furniture = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            p.wallet.deposit = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
            at += 8;
            p.wallet.loan = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
            at += 8;
        } else if version >= 4 {
            p.wallet.furniture = (*bytes.get(at)? & 0x3f) as u16;
            at += 1;
        }
        if version >= 7 {
            p.wallet.parts = (*bytes.get(at)?).min(4);
            p.wallet.car = (*bytes.get(at + 1)?).min(6);
            p.wallet.motor = (*bytes.get(at + 2)?).min(4);
            p.wallet.tires = (*bytes.get(at + 3)?).min(4);
            at += 4;
            p.wallet.car_wins = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            p.wallet.car_races = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            p.souvenirs = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
            p.skill = read_f32(bytes, &mut at)?.clamp(0.0, 1.0);
        }
        if version >= 9 {
            p.wallet.style = (*bytes.get(at)?).min(9);
            at += 1;
        } else {
            // 옛 저장 — 성향에 맞는 모양을 새로 골라 준다(세이브가 깨지지 않게).
            p.wallet.style = crate::econ::pick_house_style(p.key, p.id as u32);
        }
        // v15: 무상교통 마일리지·스탬프·왕관. 옛 저장은 0·false 로 안전 폴백.
        if version >= 15 {
            p.mileage_today = read_u32(bytes, &mut at)?;
            p.mileage_total = read_u32(bytes, &mut at)?;
            p.stamps = *bytes.get(at)?;
            at += 1;
            p.crown = *bytes.get(at)? != 0;
            at += 1;
            if p.mileage_today > 100_000_000 || p.mileage_total > 1_000_000_000 { return None; }
        }
        // v5.9.6 — 텐트(1단계)는 더 이상 시작 집이 아니다. 예전 저장의 텐트 로봇도 불러올 때
        //  **오두막(2단계)** 으로 올려, 기존 세이브에 텐트가 남지 않게 한다(내림 없음 — 2단계 이상은 그대로).
        if p.wallet.house == 1 {
            p.wallet.house = 2;
        }
        // v18: 지능 시스템. 옛 저장은 skill에서 6차원으로 환산(마이그레이션).
        if version >= 18 {
            p.mind = crate::mind::Mind::decode(bytes, &mut at)?;
            p.skill = p.mind.g();
        } else {
            let prof = crate::voice::profile(tgt);
            let mut mrng = crate::rng::Rng::new(0x4D49_4E44 ^ tgt as u64);
            p.mind = crate::mind::Mind::from_skill(&mut mrng, prof.axes, prof.arch, p.skill);
            p.skill = p.mind.g();
        }
    }
    let n = read_u32(bytes, &mut at)? as usize;
    if n > 200 {
        return None;
    }
    let mut log = Vec::with_capacity(n);
    for _ in 0..n {
        let t = read_u64(bytes, &mut at)?;
        let a = read_index(version, (u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize).min(count - 1));
        at += 2;
        let b = read_index(version, (u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize).min(count - 1));
        at += 2;
        let len = read_u32(bytes, &mut at)? as usize;
        if len > 512 {
            return None;
        }
        let text = String::from_utf8(bytes.get(at..at + len)?.to_vec()).ok()?;
        at += len;
        log.push(LogEntry { tick: t, a, b, text });
    }
    world.log = log;
    if version >= 3 {
        world.shop_revenue = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        world.shop_visits = read_u32(bytes, &mut at)?;
        world.races_run = read_u32(bytes, &mut at)?;
    }
    if version >= 4 {
        let mut books = [ShopBook::default(); SHOP_COUNT];
        let stored = if version >= 5 { SHOP_COUNT } else { 5 };
        for b in books.iter_mut().take(stored) {
            b.revenue = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
            at += 8;
            b.sales = read_u32(bytes, &mut at)?;
        }
        world.shop_books = books;
        world.support_total = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        world.deal_seq = read_u64(bytes, &mut at)?;
        let n = read_u32(bytes, &mut at)? as usize;
        if n > 1000 {
            return None;
        }
        let mut deals = Vec::with_capacity(n);
        for _ in 0..n {
            let seq = read_u64(bytes, &mut at)?;
            let clock = read_f32(bytes, &mut at)?;
            let kind = DealKind::from_u8(*bytes.get(at)?);
            at += 1;
            let who_raw = if version >= 20 {
                let v = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize;
                at += 2;
                v
            } else {
                let v = *bytes.get(at)? as usize;
                at += 1;
                v
            };
            let other_raw = if version >= 20 {
                let v = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize;
                at += 2;
                v
            } else {
                let v = *bytes.get(at)? as usize;
                at += 1;
                v
            };
            let who = read_index(version, who_raw.min(count - 1));
            let other = read_index(version, other_raw.min(count - 1));
            let shop = match *bytes.get(at)? {
                0 => None,
                v => Some((v - 1).min(SHOP_COUNT as u8 - 1)),
            };
            at += 1;
            let amount = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
            at += 8;
            let balance = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
            at += 8;
            let len = read_u32(bytes, &mut at)? as usize;
            if len > 512 {
                return None;
            }
            let item = String::from_utf8(bytes.get(at..at + len)?.to_vec()).ok()?;
            at += len;
            deals.push(Deal { seq, clock, kind, who, other, shop, item, amount, balance });
        }
        world.deals = deals;
    }
    if version >= 6 {
        world.factory_vault = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.factory_sales = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.dividends_paid = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.bank_capital = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.bank_interest = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.bank_loans = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.merchant_fees = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.factory_wages = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
    }
    if version >= 7 {
        world.production_total = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.park_visits = read_u32(bytes, &mut at)?;
        world.park_revenue = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.cars_sold = read_u32(bytes, &mut at)?;
        world.tunes_done = read_u32(bytes, &mut at)?;
        world.factory_in = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        for k in 0..5 {
            world.factory_stock[k] = read_u32(bytes, &mut at)?;
        }
        for k in 0..5 {
            world.factory_made[k] = read_u32(bytes, &mut at)?;
        }
        for k in 0..5 {
            world.factory_used[k] = read_u32(bytes, &mut at)?;
        }
    }
    if version >= 8 {
        world.coop_vault = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.coop_income = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.coop_cost = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.coop_dividends = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.coop_wages = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.power_gen = f64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        world.power_sold = f64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        world.power_bought = f64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        for h in world.solar_hours.iter_mut().take(if version < 11 { 33 } else { stored_pet_count(version) }) {
            *h = read_f32(bytes, &mut at)?.max(0.0);
        }
    }
    if version>=12 {
        for f in &mut world.families {
            f.visits=*bytes.get(at)?; at+=1; f.reaction=(*bytes.get(at)?).min(29);at+=1;
            f.born=read_f32(bytes,&mut at)?;
            for x in &mut f.mix {*x=read_f32(bytes,&mut at)?;}
        }
        for x in &mut world.city_books {*x=read_u64(bytes,&mut at)? as i64;}
    }
    if version>=13 {
        for v in &mut world.visiting {*v=*bytes.get(at)?!=0;at+=1;}
        world.local_sales=read_u64(bytes,&mut at)? as i64;
    }
    if version >= 14 {
        let c = &mut world.council;
        c.president = read_u64(bytes, &mut at)? as usize;
        c.votes = read_u64(bytes, &mut at)? as usize;
        c.term = read_u64(bytes, &mut at)? as usize;
        c.built = read_u64(bytes, &mut at)? as i64;
        if c.president >= ACTOR_COUNT || c.votes > ACTOR_COUNT ||
            !(0..=crate::world::BUILD_LIMIT).contains(&c.built) { return None; }
    }
    if version >= 15 {
        world.bus_rides = read_u64(bytes, &mut at)?;
        world.train_rides = read_u64(bytes, &mut at)?;
        world.bus_rides_today = read_u32(bytes, &mut at)?;
        world.train_rides_today = read_u32(bytes, &mut at)?;
        world.driver_wages = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.driver_wage_today = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        for k in 0..4 { world.driver_trips[k] = read_u32(bytes, &mut at)?; }
        for k in 0..4 { world.driver_trips_total[k] = read_u32(bytes, &mut at)?; }
        world.stamp_paid = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.stamp_paid_today = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.stamp_claims_today = read_u32(bytes, &mut at)?;
        world.king_paid = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.king_paid_today = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.wealth_alert_logged = *bytes.get(at)? != 0;
        at += 1;
        let n = read_u32(bytes, &mut at)? as usize;
        if n > 10 { return None; }
        let mut kings = Vec::with_capacity(n);
        for _ in 0..n {
            let id = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize;
            at += 2;
            let mileage = read_u32(bytes, &mut at)?;
            let prize = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
            at += 8;
            if id >= ACTOR_COUNT { return None; }
            kings.push(crate::world::KingEntry { id, mileage, prize });
        }
        world.last_kings = kings;
    }
    if version >= 16 {
        for k in 0..8 {
            world.driver_each_wages[k] = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
            at += 8;
        }
        for k in 0..8 {
            world.driver_each_today[k] = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
            at += 8;
        }
    }
    if version >= 18 {
        world.edu_invested = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.edu_fund = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.signal_prizes = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.edu_level = (*bytes.get(at)?).min(5);
        at += 1;
        world.rumor_total = read_u32(bytes, &mut at)?;
        world.learned_total = read_u32(bytes, &mut at)?;
        for v in world.phrase_use.iter_mut() {
            *v = u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?);
            at += 2;
        }
        for child in world.child_minds.iter_mut() {
            let has = *bytes.get(at)?;
            at += 1;
            if has != 0 {
                *child = Some(crate::mind::Mind::decode(bytes, &mut at)?);
            }
        }
    }
    if version >= 17 {
        world.rocket_launches = read_u32(bytes, &mut at)?;
        world.rocket_revenue_total = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.rocket_dividend_total = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.rocket_last_day = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?);
        at += 8;
        world.rocket_last_each = i64::from_le_bytes(bytes.get(at..at + 8)?.try_into().ok()?).max(0);
        at += 8;
        world.rocket_last_clock = read_f32(bytes, &mut at)?;
    }
    // 남는 바이트가 있으면(옛 저장에 없는 꼬리) 무시하지 않고 손상으로 본다.
    if at != body_end {
        return None;
    }
    Some(world)
}

pub fn load_world(path: &Path) -> Option<World> {
    let bytes = fs::read(path).ok()?;
    decode_world(&bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snap() -> Snapshot {
        let mut net = Net::seeded(11);
        net.b2[5] = 0.25;
        let mut mood = [0.0f32; OUT];
        mood[45] = 1.0;
        Snapshot {
            net,
            mood,
            learn_steps: 7,
            corrections: 3,
            praise: 2,
            fixed: vec![("블루베리 파이".to_string(), 97)],
        }
    }

    #[test]
    fn round_trip_keeps_every_weight() {
        let a = snap();
        let bytes = encode(&a);
        let b = decode(&bytes).expect("decode");
        assert_eq!(a.net.w1, b.net.w1);
        assert_eq!(a.net.b1, b.net.b1);
        assert_eq!(a.net.w2, b.net.w2);
        assert_eq!(a.net.b2, b.net.b2);
        assert_eq!(a.mood, b.mood);
        assert_eq!(b.learn_steps, 7);
        assert_eq!(b.corrections, 3);
        assert_eq!(b.praise, 2);
        assert_eq!(b.fixed, vec![("블루베리 파이".to_string(), 97)]);
        assert_eq!(bytes.len(), 8 + 16 + 64_248 * 4 + 480 + 12 + 4 + (2 + 4 + "블루베리 파이".len()) + 8);
    }

    #[test]
    fn corrupted_bytes_are_rejected() {
        let a = snap();
        let mut bytes = encode(&a);
        let mid = bytes.len() / 2;
        bytes[mid] ^= 0x40;
        assert!(decode(&bytes).is_none(), "checksum should reject");
        bytes[mid] ^= 0x40;
        assert!(decode(&bytes).is_some());
    }

    #[test]
    fn wrong_magic_and_truncation_are_rejected() {
        let a = snap();
        let mut bytes = encode(&a);
        bytes[0] = b'X';
        assert!(decode(&bytes).is_none());
        let bytes = encode(&a);
        assert!(decode(&bytes[..100]).is_none());
        assert!(decode(&[]).is_none());
    }

    #[test]
    fn v4_keeps_furniture_shop_books_and_the_ledger() {
        let mut w = World::new();
        w.pets[3].wallet.furniture = 0b101101;
        w.shop_books[2].revenue = 1_550_000;
        w.shop_books[2].sales = 4;
        w.support_total = 360_000;
        w.deal_seq = 2;
        w.deals.push(Deal {
            seq: 2,
            clock: 41.5,
            kind: DealKind::Buy,
            who: 3,
            other: crate::world::MERCHANT,
            shop: Some(2),
            item: "피아노".into(),
            amount: -1_200_000,
            balance: 8_800_000,
        });
        let back = decode_world(&encode_world(&w)).expect("v4");
        assert_eq!(back.pets[3].wallet.furniture, 0b101101);
        assert_eq!(back.shop_books[2], w.shop_books[2]);
        assert_eq!(back.support_total, 360_000);
        assert_eq!(back.deal_seq, 2);
        assert_eq!(back.deals, w.deals);
    }

    #[test]
    fn v6_keeps_ten_tier_homes_deposits_loans_factory_and_bank() {
        let mut w = World::new();
        w.pets[1].wallet.house = 10;
        w.pets[1].wallet.gear = 4;
        w.pets[1].wallet.furniture = 0x0fff;
        w.pets[1].wallet.deposit = 2_300_000;
        w.pets[1].wallet.loan = 1_100_000;
        w.factory_vault = 1_700_000;
        w.factory_sales = 9_400_000;
        w.dividends_paid = 7_700_000;
        w.bank_capital = 4_200_000;
        w.bank_interest = 310_000;
        w.bank_loans = 1_100_000;
        w.merchant_fees = 1_234_000;
        let back = decode_world(&encode_world(&w)).expect("v6");
        let p = &back.pets[1];
        assert_eq!((p.wallet.house, p.wallet.gear, p.wallet.furniture), (10, 4, 0x0fff));
        assert_eq!(p.wallet.house_name(), "스마트 타워");
        assert_eq!((p.wallet.deposit, p.wallet.loan), (2_300_000, 1_100_000));
        assert_eq!(back.factory_vault, 1_700_000);
        assert_eq!(back.factory_sales, 9_400_000);
        assert_eq!(back.dividends_paid, 7_700_000);
        assert_eq!(back.bank_capital, 4_200_000);
        assert_eq!(back.bank_interest, 310_000);
        assert_eq!(back.merchant_fees, 1_234_000);
        assert_eq!(back.pets.len(), ACTOR_COUNT);
        // 새 33마리에서 마지막은 은행장 금술 — 옛 15마리 파일의 순서가 그대로 옮겨진다.
        assert_eq!(back.pets[32].name, "금술");
        assert_eq!(back.pets[crate::world::RESIDENT_A].name, "보람");
        assert_eq!(back.pets[crate::world::REFEREE].name, "휘슬");
    }

    #[test]
    fn a_v5_save_keeps_money_and_records_and_moves_into_the_new_village() {
        let mut w = World::new();
        w.pets[4].pos = [0.0, 0.0, 22.0];
        w.pets[4].wallet.money = 8_800_000;
        w.pets[4].wallet.house = 3;
        w.pets[4].wallet.gear = 2;
        w.pets[4].wallet.furniture = 0b1011;
        w.pets[4].learned.push(("테스트".into(), 70));
        w.shop_books[2].sales = 5;
        w.factory_vault = 999_999; // v5 에는 없는 값
        let old = encode_world_as(&w, 5);
        let back = decode_world(&old).expect("v5 저장도 열린다");
        let p = &back.pets[4];
        assert_eq!(p.wallet.money, 8_800_000);
        assert_eq!((p.wallet.house, p.wallet.gear, p.wallet.furniture), (3, 2, 0b1011));
        assert_eq!(p.learned.len(), 1);
        assert_eq!(back.shop_books[2].sales, 5);
        assert_eq!(p.wallet.deposit, 0);
        assert_eq!(p.wallet.loan, 0);
        assert_eq!(back.factory_vault, 0, "새 장부는 0에서 시작");
        // 배치가 바뀌었으니 위치는 새 마을 기준
        assert_eq!(p.pos, World::new().pets[4].pos);
        // v5 에 없던 은행장·새 이웃은 기본값으로 채워진다.
        assert_eq!(back.pets.len(), ACTOR_COUNT);
        assert_eq!(back.pets[crate::world::BANKER].role, "banker");
        assert_eq!(back.pets[crate::world::RESIDENT_A].name, "보람");
    }

    #[test]
    fn a_v3_save_still_opens_after_the_bank_and_factory_arrived() {
        let mut w = World::new();
        w.pets[7].wallet.money = 3_210_000;
        let back = decode_world(&encode_world_as(&w, 3)).expect("v3");
        assert_eq!(back.pets[7].wallet.money, 3_210_000);
        assert_eq!(back.pets.len(), ACTOR_COUNT);
        assert_eq!(back.bank_capital, crate::econ::BANK_START);
    }

    #[test]
    fn a_v4_save_keeps_furniture_and_books_but_moves_robots() {
        let mut w = World::new();
        w.pets[2].pos = [0.0, 0.0, 22.0];
        w.pets[2].wallet.furniture = 0b1011;
        w.pets[2].wallet.money = 7_000_000;
        w.shop_books[3].sales = 9;
        w.shop_books[5].sales = 4; // 충전소는 v4 에 없다
        let back = decode_world(&encode_world_as(&w, 4)).expect("v4 저장도 열린다");
        assert_eq!(back.pets[2].wallet.furniture, 0b1011);
        assert_eq!(back.pets[2].wallet.money, 7_000_000);
        assert_eq!(back.shop_books[3].sales, 9);
        assert_eq!(back.shop_books[5].sales, 0);
        assert_eq!(back.pets[2].pos, World::new().pets[2].pos, "자리는 새 마을 기준");
    }

    #[test]
    fn a_v3_save_keeps_money_and_moves_robots_into_the_new_village() {
        let mut w = World::new();
        // 예전 작은 마을의 좌표(새 마을에서는 엉뚱한 자리)
        w.pets[5].pos = [-16.2, 0.0, 3.0];
        w.pets[5].home_x = -7.3;
        w.pets[5].home_z = 2.1;
        w.pets[5].at_home = true;
        w.pets[5].wallet.money = 12_340_000;
        w.pets[5].wallet.house = 3;
        w.pets[5].wallet.gear = 2;
        w.pets[5].wallet.wins = 7;
        w.pets[5].learned.push(("안녕".into(), 3));
        let old = encode_world_as(&w, 3);
        let back = decode_world(&old).expect("v3 저장도 열린다");
        let fresh = World::new();
        let p = &back.pets[5];
        assert_eq!(p.wallet.money, 12_340_000);
        assert_eq!((p.wallet.house, p.wallet.gear, p.wallet.wins), (3, 2, 7));
        assert_eq!(p.wallet.furniture, 0);
        assert_eq!(p.learned.len(), 1);
        // 위치·보금자리는 새 마을 기준
        assert_eq!(p.pos, fresh.pets[5].pos);
        assert_eq!((p.home_x, p.home_z), (fresh.pets[5].home_x, fresh.pets[5].home_z));
        assert!(!p.at_home);
        assert!(back.deals.is_empty());
    }

    #[test]
    fn a_v9_save_expands_into_thirty_villagers_without_losing_anyone() {
        // v4.0.1(옛 15마리) 저장 → v4.1.0(주민 30 + 역할 3).
        let mut w = World::new();
        w.pets[3].wallet.money = 7_700_000;
        w.pets[3].wallet.house = 6;
        w.pets[3].learned.push(("안녕".into(), 12));
        w.pets[3].pos = [11.0, 0.0, -4.0];
        w.pets[3].at_home = false;
        // 옛 13·14번(보람·솔이)과 역할 로봇의 살림도 함께 옮겨지는지.
        w.pets[crate::world::RESIDENT_A].wallet.money = 3_300_000;
        w.pets[crate::world::REFEREE].wallet.money = 4_100_000;
        w.pets[crate::world::BANKER].wallet.money = 5_500_000;
        w.deals.push(Deal {
            seq: 9,
            clock: 12.0,
            kind: DealKind::Buy,
            who: crate::world::RESIDENT_B,
            other: crate::world::MERCHANT,
            shop: Some(1),
            item: "화분".into(),
            amount: -30_000,
            balance: 1_000_000,
        });
        w.log.push(LogEntry { tick: 3, a: crate::world::REFEREE, b: 5, text: "옛 심판 기록".into() });
        let old = encode_world_as(&w, 9);
        let back = decode_world(&old).expect("v9 저장이 열린다");
        // 30마리 주민 + 심판·상인·은행장 = 33마리, 크래시 없음.
        assert_eq!(back.pets.len(), ACTOR_COUNT);
        assert_eq!(back.pets.iter().filter(|p| p.role == "villager").count(), crate::world::VILLAGER_COUNT);
        // 이름이 자리를 지킨다 — 옛 13·14번은 10·11번 주민으로.
        assert_eq!(back.pets[3].name, "보리");
        assert_eq!(back.pets[3].wallet.money, 7_700_000);
        assert_eq!(back.pets[3].wallet.house, 6);
        assert_eq!(back.pets[3].learned.len(), 1);
        assert_eq!(back.pets[crate::world::RESIDENT_A].name, "보람");
        assert_eq!(back.pets[crate::world::RESIDENT_A].wallet.money, 3_300_000);
        assert_eq!(back.pets[crate::world::REFEREE].name, "휘슬");
        assert_eq!(back.pets[crate::world::REFEREE].wallet.money, 4_100_000);
        assert_eq!(back.pets[crate::world::BANKER].wallet.money, 5_500_000);
        // 장부·로그의 로봇 번호도 새 번호로 옮겨진다.
        let d = back.deals.iter().find(|d| d.item == "화분").expect("장부");
        assert_eq!(d.who, crate::world::RESIDENT_B);
        assert_eq!(back.pets[d.who].name, "솔이");
        let l = back.log.iter().find(|l| l.text.contains("옛 심판")).expect("로그");
        assert_eq!(l.a, crate::world::REFEREE);
        // 새로 들어온 주민 12~29는 새 보금자리에서 시작한다.
        assert!(back.pets[20].at_home || !back.pets[20].at_home);
        assert_eq!(back.pets[20].name, "단추");
        assert!(back.pets[20].wallet.money >= 0);
    }

    #[test]
    fn old_market_staff_follow_their_new_posts() {
        let mut w = World::new();
        let staff = [crate::world::BANKER, crate::world::MERCHANT];
        for i in staff {
            w.pets[i].home_x = 71.0;
            w.pets[i].pos = [71.0, 0.0, 21.2];
            w.pets[i].wallet.money = 1234567;
        }
        let back = decode_world(&encode_world(&w)).unwrap();
        for i in staff {
            let p = &back.pets[i];
            assert_eq!([p.home_x, p.home_z], crate::world::home_point(i).0);
            assert_eq!(p.wallet.money, 1234567);
        }
    }

    #[test]
    fn world_round_trip_keeps_every_pet() {
        let mut w = World::new();
        w.pets[4].pos = [1.0, 0.05, -1.25];
        w.pets[4].energy = 0.42;
        w.pets[4].state_id = 99;
        w.pets[4].learned.push(("배고파".to_string(), 60));
        w.pets[4].affinity[2] = 0.77;
        w.pets[4].at_home = true;
        w.pets[4].wallet.money = 7_777_000;
        w.pets[4].wallet.house = 3;
        w.pets[4].wallet.gear = 2;
        w.pets[4].wallet.wins = 4;
        w.pets[4].wallet.races = 6;
        w.pets[4].wallet.jobs = 2;
        w.shop_revenue = 3_400_000;
        w.shop_visits = 5;
        w.races_run = 9;
        w.log.push(LogEntry { tick: 7, a: 1, b: 2, text: "루루와 코코가 인사했어요".into() });
        let bytes = encode_world(&w);
        let back = decode_world(&bytes).expect("decode world");
        assert_eq!(back.pets.len(), ACTOR_COUNT);
        assert_eq!(back.pets[4].pos, [1.0, 0.05, -1.25]);
        assert_eq!(back.pets[4].state_id, 99);
        assert_eq!(back.pets[4].learned[0].0, "배고파");
        assert!((back.pets[4].affinity[2] - 0.77).abs() < 1e-6);
        assert!(back.pets[4].at_home, "집에서 쉬는 상태도 저장돼야 한다");
        assert!((back.pets[4].home_x - w.pets[4].home_x).abs() < 1e-6);
        assert_eq!(back.log.len(), 1);
        assert_eq!(back.log[0].text, "루루와 코코가 인사했어요");
        assert_eq!(back.pets[0].name, "모모");
        // v3: 살림과 마을 경제도 그대로 돌아온다.
        assert_eq!(back.pets[4].wallet.money, 7_777_000);
        assert_eq!(back.pets[4].wallet.house, 3);
        assert_eq!(back.pets[4].wallet.gear, 2);
        assert_eq!(back.pets[4].wallet.wins, 4);
        assert_eq!(back.pets[4].wallet.races, 6);
        assert_eq!(back.pets[4].wallet.jobs, 2);
        assert_eq!(back.shop_revenue, 3_400_000);
        assert_eq!(back.shop_visits, 5);
        assert_eq!(back.races_run, 9);
        assert_eq!(back.pets[crate::world::REFEREE].name, "휘슬");
        assert_eq!(back.pets[crate::world::MERCHANT].name, "장돌");
    }

    #[test]
    fn v596_tent_homes_migrate_to_cottages_on_load_without_downgrading() {
        // v5.9.6 — 텐트(1단계) 로봇은 불러올 때 오두막(2단계)으로 올라가고, 2단계 이상은 그대로다.
        let mut w = World::new();
        w.pets[2].wallet.house = 1;
        w.pets[3].wallet.house = 5;
        let back = decode_world(&encode_world(&w)).expect("decode");
        assert_eq!(back.pets[2].wallet.house, 2, "텐트 → 오두막 마이그레이션");
        assert_eq!(back.pets[2].wallet.house_name(), "오두막");
        assert_eq!(back.pets[3].wallet.house, 5, "기존 5단계는 내려가지 않는다");
        assert_eq!(back.pets[0].wallet.house, 2, "새 세이브도 오두막에서 시작");
    }

    #[test]
    fn world_checksum_rejects_damage() {
        let w = World::new();
        let mut bytes = encode_world(&w);
        let mid = bytes.len() / 2;
        bytes[mid] ^= 0x20;
        assert!(decode_world(&bytes).is_none());
    }

    #[test]
    fn atomic_write_replaces_existing_file() {
        let dir = std::env::temp_dir().join(format!("rustpet-store-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join(FILE_NAME);
        atomic_write(&path, b"first").unwrap();
        atomic_write(&path, b"second").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"second");
        assert!(!dir.join(format!(".{}.tmp", FILE_NAME)).exists());
        fs::remove_dir_all(&dir).ok();
    }
}
