//! v5.9.8 — 🏡 금융허브 동쪽 신규 주거지 「달빛 정원 마을」 — 자율 주민 50명(번호 250~299).
//!
//! * 금융허브(중심 890,590 · 순환도로 r 135) **바로 동쪽** 평지 — 중심 (1200,600).
//! * 중심 연못 분수 공원(반지름 20m) 둘레에 **5개 마당(클러스터)** — 마당마다 10채씩 = **50채**.
//!   마당 중심은 마을 중심에서 72m · 72° 간격, 집은 마당 중심에서 21m · 36° 간격(현관은 17m 안쪽, 마당을 본다).
//! * 서쪽 입구 거리(허브 순환도로 동쪽 → 마을)에 작은 상가 6칸 · 차고 · 은행 · 수리소를 둔다.
//! * 좌표는 화면 `rocket.js` 의 `D` 상수와 1:1 이다. 러스트는 판단·상태만, Three.js 가 그린다.

pub const FIRST: usize = 250;
pub const COUNT: usize = 50;

/// 마을 중심 — 금융허브(890,590) 동쪽 310m.
pub const CX: f32 = 1200.0;
pub const CZ: f32 = 600.0;
/// 마당(클러스터) 5개 — 중심에서 72m · 72° 간격, 첫 마당은 15°.
pub const CLUSTERS: usize = 5;
pub const CLUSTER_R: f32 = 72.0;
pub const CLUSTER_A0: f32 = 15.0 * std::f32::consts::PI / 180.0;
pub const HOUSES_PER_CLUSTER: usize = 10;
pub const HOUSE_RING: f32 = 21.0;
pub const DOOR_OFFSET: f32 = 4.0;
/// 마당 한가운데 작은 정원(연못·화단) 반지름.
pub const COURTYARD_R: f32 = 6.2;
/// 중심 분수 공원 반지름과 분수.
pub const PARK_R: f32 = 20.0;
pub const FOUNTAIN_R: f32 = 3.6;
/// v5.9.11 — 중심 공원의 굽은 연못(석재 테두리 · 나무 잔교) 최대 반지름 — 화면 `rocket.js` 연못과 같은 크기.
///  예전 작은 분수(FOUNTAIN_R 3.6) 자리를 큰 연못이 대신한다.
pub const POND_R: f32 = 11.5;
/// 입구 상가 거리 — 허브 순환도로에서 마을로 들어오는 길(z=590) 남쪽에 6칸.
pub const SHOP_X: [f32; 6] = [1042.0, 1055.0, 1068.0, 1081.0, 1094.0, 1107.0];
pub const SHOP_Z: f32 = 604.0;
/// 입구 길 북쪽 작은 시설 — 차고 · 은행 · 수리소 · 충전 기둥.
pub const GARAGE: (f32, f32) = (1052.0, 574.0);
pub const BANK: (f32, f32) = (1070.0, 574.0);
pub const TUNE: (f32, f32) = (1088.0, 574.0);
pub const CHARGE: (f32, f32) = (1108.0, 574.0);
/// 지하철·열차 새 역(하늘공항역) — 공항 터미널 남쪽, 레일 위. (화면 loop.js 와 같은 값)
pub const AIRPORT_STATION: (f32, f32) = (1565.0, -21.0);

/// 50명의 이름 · 성격 · 한 줄 소개 — 기존 200 + 로켓 50 과 겹치지 않는 새 이름.
pub const PEOPLE: [(&str, &str, &str); COUNT] = [
    ("가을빛", "포근한 정원지기", "달빛 정원 마을에서 꽃과 나무를 돌보며 살아요"),
    ("겨울나무", "해맑은 꽃집사", "조용한 오솔길을 천천히 걷는 걸 좋아해요"),
    ("봄바람", "상냥한 산책벗", "이웃에게 웃음 소식을 전해요"),
    ("여름물", "차분한 우물지기", "새로운 길을 찾아 친구들을 안내해요"),
    ("소나기", "다정한 별보미", "깜짝 놀이로 이웃을 웃겨요"),
    ("이슬비", "명랑한 달빛지기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("무지개", "씩씩한 노을지기", "산책하며 떠오른 생각을 시로 남겨요"),
    ("햇무리", "느긋한 새벽지기", "달빛 정원 마을에서 햇빛을 연구해요"),
    ("달무리", "수줍은 민들레지기", "친구와 기록을 겨루며 힘을 내요"),
    ("별무리", "엉뚱한 들꽃벗", "이웃에게 재미난 소식을 전해요"),
    ("물결이", "꼼꼼한 연못지기", "그늘에서 쉬며 느린 산책을 즐겨요"),
    ("너울", "대담한 분수지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
    ("산들바람", "포근한 책읽기", "새로운 길을 찾아 친구들을 안내해요"),
    ("하늬바람", "해맑은 이야기손", "친구와 기록을 겨루며 힘을 내요"),
    ("들꽃", "상냥한 소식지기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("민들레", "차분한 바람벗", "깜짝 놀이로 이웃을 웃겨요"),
    ("제비꽃", "다정한 구름벗", "산책하며 떠오른 생각을 시로 남겨요"),
    ("봉선화", "명랑한 등불지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
    ("나팔꽃", "씩씩한 다리지기", "그늘에서 쉬며 느린 산책을 즐겨요"),
    ("코스모스", "느긋한 화분지기", "이웃에게 재미난 소식을 전해요"),
    ("은행잎", "수줍은 풀잎지기", "새로운 길을 찾아 친구들을 안내해요"),
    ("단풍잎", "엉뚱한 잎새벗", "친구와 기록을 겨루며 힘을 내요"),
    ("솔방울", "꼼꼼한 열매지기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("도토리", "대담한 산들벗", "깜짝 놀이로 이웃을 웃겨요"),
    ("밤송이", "포근한 한낮지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
    ("옥수수", "해맑은 아침지기", "이웃에게 재미난 소식을 전해요"),
    ("벼꽃", "상냥한 저녁지기", "그늘에서 쉬며 느린 산책을 즐겨요"),
    ("노을빛", "차분한 샘물지기", "산책하며 떠오른 생각을 시로 남겨요"),
    ("아침빛", "다정한 돌길지기", "새로운 길을 찾아 친구들을 안내해요"),
    ("저녁별", "명랑한 초롱지기", "친구와 기록을 겨루며 힘을 내요"),
    ("샛별이", "씩씩한 꿈지기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("북두칠", "느긋한 햇살지기", "새로운 길을 찾아 친구들을 안내해요"),
    ("은하수", "수줍은 노래벗", "산책하며 떠오른 생각을 시로 남겨요"),
    ("유성", "엉뚱한 그림벗", "친구와 기록을 겨루며 힘을 내요"),
    ("혜성", "꼼꼼한 편지지기", "이웃에게 재미난 소식을 전해요"),
    ("달토끼", "대담한 문장지기", "깜짝 놀이로 이웃을 웃겨요"),
    ("청솔", "포근한 요리지기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("백송", "해맑은 간식지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
    ("주목", "상냥한 차한잔지기", "그늘에서 쉬며 느린 산책을 즐겨요"),
    ("매화", "차분한 목공지기", "산책하며 떠오른 생각을 시로 남겨요"),
    ("난초", "다정한 단추지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
    ("국화", "명랑한 실뜨기", "새로운 길을 찾아 친구들을 안내해요"),
    ("동백", "씩씩한 인형지기", "이웃에게 재미난 소식을 전해요"),
    ("소나무", "느긋한 공놀이벗", "그늘에서 쉬며 느린 산책을 즐겨요"),
    ("대나무", "수줍은 달리기벗", "친구와 기록을 겨루며 힘을 내요"),
    ("풀잎", "엉뚱한 느림보벗", "깜짝 놀이로 이웃을 웃겨요"),
    ("이끼", "꼼꼼한 잠꾸러기", "작은 변화도 놓치지 않고 살펴봐요"),
    ("도란", "대담한 일찍지기", "친구와 기록을 겨루며 힘을 내요"),
    ("소란", "포근한 꼬마지기", "산책하며 떠오른 생각을 시로 남겨요"),
    ("가닥", "해맑은 큰형지기", "매일 꽃밭을 돌보며 보람을 느껴요"),
];

fn tau() -> f32 {
    std::f32::consts::TAU
}

/// 마당 c 의 중심 방위.
pub fn cluster_angle(c: usize) -> f32 {
    CLUSTER_A0 + c.min(CLUSTERS - 1) as f32 * tau() / CLUSTERS as f32
}

/// 마당 c 의 중심 좌표.
pub fn cluster_center(c: usize) -> (f32, f32) {
    let a = cluster_angle(c);
    (CX + CLUSTER_R * a.sin(), CZ + CLUSTER_R * a.cos())
}

/// 집 k 의 마당.
pub fn cluster_of(k: usize) -> usize {
    (k / HOUSES_PER_CLUSTER).min(CLUSTERS - 1)
}

/// 집 k 의 마당 안 방위 — 마당 입구(마을 중심 쪽)에서 ±18° 비켜 36° 간격.
pub fn angle(k: usize) -> f32 {
    let c = cluster_of(k);
    let j = k % HOUSES_PER_CLUSTER;
    // 입구 방향은 마당 중심에서 마을 중심을 바라보는 쪽(cluster_angle + π).
    // 그 입구에서 ±18° 비켜 첫 집을 두면 길이 트인다.
    cluster_angle(c) + std::f32::consts::PI
        + (j as f32 + 0.5) * tau() / HOUSES_PER_CLUSTER as f32
}

/// 집 k 의 중심 좌표.
pub fn home(k: usize) -> (f32, f32) {
    let k = k.min(COUNT - 1);
    let (px, pz) = cluster_center(cluster_of(k));
    let a = angle(k);
    (px + HOUSE_RING * a.sin(), pz + HOUSE_RING * a.cos())
}

/// 집 k 의 현관 앞 자리(마당 안쪽).
pub fn door(k: usize) -> (f32, f32) {
    let k = k.min(COUNT - 1);
    let (px, pz) = cluster_center(cluster_of(k));
    let a = angle(k);
    (px + (HOUSE_RING - DOOR_OFFSET) * a.sin(), pz + (HOUSE_RING - DOOR_OFFSET) * a.cos())
}

/// 중심 분수 공원 안인가.
pub fn in_park(x: f32, z: f32, r: f32) -> bool {
    (x - CX).hypot(z - CZ) < r
}

/// 신규 주거지 부지 안인가 — 마을 중심 반지름 112m 또는 입구 상가 거리.
pub fn on_district(x: f32, z: f32) -> bool {
    if (x - CX).hypot(z - CZ) < 136.0 {
        return true;
    }
    // 입구 거리(허브 순환도로 동쪽 → 마을 서쪽)와 상가·시설·입구 광장 자리(여유 포함).
    (1020.0..=1152.0).contains(&x) && (534.0..=658.0).contains(&z)
}

/// 장애물에 겹치면 밖으로 부드럽게 민다 — 분수·마당 정원·집·입구 시설.
pub fn push_out(p: &mut [f32; 3]) {
    let (mut x, mut z) = (p[0], p[2]);
    fn circle(x: &mut f32, z: &mut f32, cx: f32, cz: f32, r: f32) {
        let dx = *x - cx;
        let dz = *z - cz;
        let d = dx.hypot(dz);
        if d < r && d > 1e-4 {
            *x = cx + dx / d * r;
            *z = cz + dz / d * r;
        }
    }
    // v5.9.11 — 중심 연못(굽은 연못 · 최대 반지름 POND_R 11.5m) — 예전 작은 분수 자리
    circle(&mut x, &mut z, CX, CZ, POND_R + 0.8);
    // 마당 정원
    for c in 0..CLUSTERS {
        let (px, pz) = cluster_center(c);
        circle(&mut x, &mut z, px, pz, COURTYARD_R + 0.9);
    }
    // 집 50채
    for k in 0..COUNT {
        let (hx, hz) = home(k);
        circle(&mut x, &mut z, hx, hz, 2.9);
    }
    p[0] = x;
    p[2] = z;
}

/// 막힌 자리인가(현관·산책로 테스트용).
pub fn blocked(x: f32, z: f32) -> bool {
    let mut q = [x, 0.0, z];
    let before = (q[0], q[2]);
    push_out(&mut q);
    (q[0] - before.0).abs() > 1e-4 || (q[2] - before.1).abs() > 1e-4
}

/// 상가 k(0..6) 의 계산대 앞 자리 — 입구 거리 남쪽 진열창 앞.
pub fn shop_counter(shop: usize) -> (f32, f32) {
    (SHOP_X[shop.min(5)], SHOP_Z - 5.0)
}

/// 상가 k 의 몸체 중심(디스플레이 등이 보는 자리).
pub fn shop_center(shop: usize) -> (f32, f32) {
    (SHOP_X[shop.min(5)], SHOP_Z)
}

/// 차고 대기 자리 — 입구 거리 북쪽 작은 차고 앞.
pub fn garage_stand(k: usize) -> (f32, f32) {
    (GARAGE.0 - 4.0 + (k % 4) as f32 * 2.6, GARAGE.1 + 7.6)
}

/// 수리소 대기 자리.
pub fn tune_stand(k: usize) -> (f32, f32) {
    (TUNE.0 - 4.0 + (k % 4) as f32 * 2.6, TUNE.1 + 7.6)
}

/// 은행 대기 자리.
pub fn bank_stand(k: usize) -> (f32, f32) {
    (BANK.0 - 3.2 + (k % 4) as f32 * 2.2, BANK.1 + 7.6)
}

/// 충전 기둥 앞.
pub fn charge_stand(k: usize) -> (f32, f32) {
    (CHARGE.0 - 2.0 + (k % 3) as f32 * 2.0, CHARGE.1 + 7.6)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fifty_district_residents_have_unique_names_homes_and_clear_plots() {
        assert_eq!(FIRST + COUNT, crate::world::ACTOR_COUNT);
        assert_eq!(PEOPLE.len(), COUNT);
        let names: std::collections::HashSet<&str> = PEOPLE.iter().map(|p| p.0).collect();
        assert_eq!(names.len(), COUNT, "이름 중복");
        let w = crate::world::World::new();
        let mut old: std::collections::HashSet<&str> = (0..FIRST).map(|i| w.pets[i].name).collect();
        for k in 0..COUNT {
            assert!(old.insert(PEOPLE[k].0), "기존 이름과 겹침 {}", PEOPLE[k].0);
            let p = &w.pets[FIRST + k];
            assert_eq!(p.name, PEOPLE[k].0);
            let (hx, hz) = home(k);
            let (dx, dz) = door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz));
            assert!(on_district(hx, hz) && on_district(dx, dz));
            assert!(!blocked(dx, dz), "현관 {k} 이 막혔다");
            // 금융허브 순환도로(중심 890,590 · r 135) 밖.
            assert!((hx - 890.0).hypot(hz - 590.0) > 160.0);
            // 강 북쪽(남쪽 물줄기 위)이 아니다.
            assert!(hz < 720.0);
        }
        // 집 50채 모두 서로 5.5m 이상 떨어진다.
        for a in 0..COUNT {
            for b in (a + 1)..COUNT {
                let (ax, az) = home(a);
                let (bx, bz) = home(b);
                assert!((ax - bx).hypot(az - bz) >= 5.5, "집 {a}·{b} 겹침");
            }
        }
        // 마당 5개는 72° 간격 72m.
        for c in 0..CLUSTERS {
            let (px, pz) = cluster_center(c);
            assert!(((px - CX).hypot(pz - CZ) - CLUSTER_R).abs() < 1e-3);
            let (qx, qz) = cluster_center((c + 1) % CLUSTERS);
            assert!((px - qx).hypot(pz - qz) > 70.0, "마당 간격");
            assert!(blocked(px + 1.0, pz), "마당 정원");
        }
        assert!(blocked(CX + 1.0, CZ), "중심 분수");
        // 상가 6칸은 입구 거리 남쪽, 서로 13m 간격.
        for s in 0..6 {
            let (x, z) = shop_counter(s);
            assert!(on_district(x, z), "상가 {s}");
            if s > 0 {
                assert!((x - SHOP_X[s - 1] - 13.0).abs() < 1e-3);
            }
            let _ = z;
        }
        // 기본 집은 v5.9.6 의 오두막(2단계), 시작 돈은 1,000만 원.
        assert_eq!(w.pets[FIRST].wallet.house, 2);
        assert_eq!(w.pets[FIRST].wallet.money, crate::econ::START_MONEY);
    }
}
