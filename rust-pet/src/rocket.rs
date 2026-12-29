//! v5.8.2 — 🚀 로켓 마을: 미래시 동쪽 새 부지(옛 직선 운하 없음 — 평지).
//! v5.8.2 — ② 주거 단지를 **에코 헥사 콜로니**로 바꿨다: 중심 유리 천문 돔·태양광 날개·미니 로켓 분수 광장,
//!   그 둘레에 6개 헥사 마당(마당마다 연못 하나 + 흰 캡슐 모듈 집 8채 = 48채)과 중심가 사택 2채 = 50채.
//!
//! * **자율 주민 50명**(번호 200~249) — 기존 200마리 뒤에 붙어 번호를 바꾸지 않는다.
//! * **하루 1회 재사용 로켓 발사·수직 착륙** — 게임 하루(7,200초, 06:00 시작)의 10:00(t=1200)에
//!   카운트다운(50초) → 점화(6초) → 상승(20초) → 상공·우주 연결(8초) → 하강(18초) → 역추진 착륙(4초).
//!   착륙이 끝나는 순간(t=1256) **수익 1억 원 → 250명 전원 완전 동등 균등 배당(1인당 40만 원)**.
//! * **교통 3종** — 외곽 순환열차 연장(로켓마을역) · 자율주행 4차선 버스(로켓 마을 정류장, 평지 도로) ·
//!   평행식 곤돌라(미래시 동쪽 승강장 ↔ 로켓 마을 승강장). v5.8.1 에서 미래시↔로켓 마을 직선 운하와
//!   유람선 2척·선착장은 없앴다.
//! * 좌표는 화면(`rocket.js` · `loop.js` · `mirae.js`)과 **같은 값**을 쓴다. 러스트는 판단·상태만,
//!   Three.js 가 그 스냅숏을 그린다(외부 크레이트 0개).

use std::f32::consts::TAU;

/// 로켓 마을 주민 번호의 시작 — 기존 200마리(0~199)를 그대로 둔다.
pub const FIRST: usize = 200;
pub const COUNT: usize = 50;

/// 로켓 마을 주민 50명 — (이름, 성향+하는 일, 한 줄 소개).
pub const PEOPLE: [(&str, &str, &str); COUNT] = [
    ("하람", "용감한 발사관제사", "로켓 마을에서 발사관제사로 일하며 재사용 로켓을 띄워요"),
    ("로운", "꼼꼼한 추진정비사", "로켓 마을에서 추진정비사로 일하며 부스터를 손봐요"),
    ("궤온", "명랑한 궤도기술자", "로켓 마을에서 궤도기술자로 일하며 착륙을 맞춰요"),
    ("솔라", "차분한 로켓기사", "로켓 마을에서 로켓기사로 일하며 하늘을 오가요"),
    ("연료", "부지런한 연료기사", "로켓 마을에서 연료기사로 일하며 추진제를 채워요"),
    ("달빛", "다정한 관제연구원", "로켓 마을에서 관제연구원으로 일하며 비행을 살펴요"),
    ("전류", "호기심많은 배터리기술자", "로켓 마을에서 배터리기술자로 일하며 충전을 맡아요"),
    ("부품", "섬세한 부품연구원", "로켓 마을에서 부품연구원으로 일하며 새 부품을 연구해요"),
    ("나루별", "느긋한 곤돌라역지기", "로켓 마을 곤돌라 승강장을 지켜요"),
    ("케이블", "활기찬 곤돌라기사", "로켓 마을과 미래시를 곤돌라로 오가요"),
    ("역마루", "친절한 역무원", "로켓마을역에서 순환열차를 안내해요"),
    ("철길", "대담한 열차기관사", "로켓 마을 순환열차를 살펴요"),
    ("안전", "신중한 안전관리자", "로켓 마을에서 발사 안전을 지켜요"),
    ("구름손", "총명한 기상분석가", "로켓 마을에서 날씨를 읽어 발사 때를 알려요"),
    ("전파", "재빠른 통신기사", "로켓 마을에서 관제 통신을 이어요"),
    ("정비", "든든한 재정비기사", "로켓 마을에서 부스터를 다시 정비해요"),
    ("발사대", "씩씩한 발사대지기", "로켓 마을 발사대를 지켜요"),
    ("착륙", "꼼꼼한 착륙유도원", "로켓 마을에서 수직 착륙을 유도해요"),
    ("궤적", "차분한 궤도분석가", "로켓 마을에서 비행 궤적을 그려요"),
    ("별길", "다정한 항로설계사", "로켓 마을에서 하늘 길을 설계해요"),
    ("온도", "신중한 열관리사", "로켓 마을에서 발사대 열을 관리해요"),
    ("유리", "반짝이는 관제돔지기", "로켓 마을 관제 돔을 지켜요"),
    ("격납", "부지런한 격납고지기", "로켓 마을 격납고를 관리해요"),
    ("조립", "손재주좋은 조립기사", "로켓 마을에서 부스터를 조립해요"),
    ("시험", "꼼꼼한 시험연구원", "로켓 마을에서 발사 시험을 해요"),
    ("추진", "활기찬 추진연구원", "로켓 마을에서 엔진을 연구해요"),
    ("열쇠", "믿음직한 계기기사", "로켓 마을에서 계기를 살펴요"),
    ("신호", "재빠른 신호수", "로켓 마을에서 발사 신호를 보내요"),
    ("발자국", "느긋한 광장지기", "로켓 마을 광장을 돌봐요"),
    ("초롱별", "다정한 주민대표", "로켓 마을 주민들의 이야기를 들어요"),
    ("하늘길", "씩씩한 등대지기", "로켓 마을 등대를 지켜요"),
    ("배터리", "호기심많은 충전기사", "로켓 마을에서 배터리를 충전해요"),
    ("연구", "차분한 부품연구사", "로켓 마을에서 내열 부품을 연구해요"),
    ("용광", "대담한 용접기사", "로켓 마을에서 부스터 외벽을 이어요"),
    ("바람손", "명랑한 풍향관측원", "로켓 마을에서 풍향을 재요"),
    ("별지기", "다정한 천문관측원", "로켓 마을에서 별을 살펴요"),
    ("궤도차", "느긋한 수송기사", "로켓 마을에서 부품을 나릅니다"),
    ("연결", "꼼꼼한 교통안내원", "로켓 마을 교통 허브를 안내해요"),
    ("부두별", "친절한 정류장지기", "로켓 마을 버스 정류장을 지켜요"),
    ("강바람", "활기찬 들길지기", "로켓 마을 들길과 공원을 살펴요"),
    ("대기", "신중한 대기연구원", "로켓 마을에서 대기를 관측해요"),
    ("점화", "씩씩한 점화기사", "로켓 마을에서 점화를 맡아요"),
    ("역전", "차분한 전력기사", "로켓 마을에서 전력을 관리해요"),
    ("물탱크", "부지런한 급수기사", "로켓 마을에서 물을 대요"),
    ("거울", "꼼꼼한 광학기사", "로켓 마을에서 태양광 거울을 닦아요"),
    ("중계", "재빠른 중계기사", "로켓 마을에서 신호를 중계해요"),
    ("발진", "용감한 발진기사", "로켓 마을에서 발진을 도와요"),
    ("안착", "다정한 착륙지기", "로켓 마을 착륙장을 지켜요"),
    ("별농장", "느긋한 온실지기", "로켓 마을 온실을 돌봐요"),
    ("로켓손", "명랑한 주민기사", "로켓 마을에서 이웃을 도와요"),
];

// ---------------------------------------------------------------- 배치 (미래시 rocket.js 와 같은 값)

/// 로켓 마을 대지(둥근 사각형) — 미래시 동쪽(옛 직선 운하는 v5.8.1 에서 없앴다).
pub const LAND_X0: f32 = 1018.0;
pub const LAND_X1: f32 = 1350.0;
pub const LAND_Z0: f32 = -300.0;
pub const LAND_Z1: f32 = 210.0;
pub const LAND_CORNER: f32 = 18.0;

/// ① 발사대·착륙 패드
pub const LAUNCH_PAD: (f32, f32) = (1262.0, -180.0);
pub const LAUNCH_PAD_R: f32 = 15.0;
/// 재사용 부스터가 내려앉는 수직 착륙 패드
pub const LANDING_PAD: (f32, f32) = (1192.0, -84.0);
pub const LANDING_PAD_R: f32 = 14.0;
/// 발사대 타워(탑승 타워)
pub const TOWER: (f32, f32) = (1280.0, -168.0);
/// ④ 관제·지원 시설 — 미래시 연구단지와 연계
pub const CONTROL_DOME: (f32, f32) = (1140.0, -215.0);
pub const HANGAR: (f32, f32) = (1190.0, -248.0);
/// ② 에코 헥사 콜로니 — 중심 유리 천문 돔 + 6개 헥사 마당(마당마다 8채 = 48채) + 중심가 2채 = 50채.
///   좌표는 화면 `rocket.js` 의 `R` 상수와 1:1 이다(v5.8.2).
pub const VILLAGE_CX: f32 = 1128.0;
pub const VILLAGE_CZ: f32 = 36.0;
/// 헥사 마당 6개 — 마을 중심에서 63m 떨어져 60° 간격, 첫 마당은 30°(남동쪽) 방위.
pub const POD_COUNT: usize = 6;
pub const POD_DIST: f32 = 63.0;
pub const POD_ANGLE0: f32 = std::f32::consts::PI / 6.0;
/// 마당 울타리 육각형의 외접 반지름(안쪽 반지름 22.2m)
pub const POD_HEX_R: f32 = 25.6;
/// 마당 한가운데 연못과 그 둘레 산책로
pub const POD_POND_R: f32 = 5.0;
pub const POD_POND_RIM: f32 = 0.5;
pub const POD_WALK_R: f32 = 7.6;
/// 마당 중심에서 집 중심까지 — 8채가 45° 간격, 입구에서 ±22.5° 비켜 선다.
pub const HOUSE_RING: f32 = 16.5;
pub const HOUSES_PER_POD: usize = 8;
pub const POD_HOUSES: usize = POD_COUNT * HOUSES_PER_POD; // 48채
/// 중심 돔 광장 좌우(남쪽 대각)의 천문 관측 사택 2채 — 합계 50채
pub const HUB_HOUSES: usize = 2;
pub const HUB_HOUSE_R: f32 = 33.0;
pub const HUB_HOUSE_A: f32 = 16.0 * std::f32::consts::PI / 180.0;
/// 중심 유리 천문 돔 기단·광장·바깥 순환 산책로·미니 온실
pub const DOME_R: f32 = 15.6;
pub const PLAZA_R: f32 = 28.0;
pub const RING_R: f32 = 92.0;
pub const GREENHOUSE_COUNT: usize = 6;
pub const GREENHOUSE_R: f32 = 101.0;
pub const GREENHOUSE_BODY: f32 = 2.4;
/// 돔 남쪽 미니 로켓 분수와 돔 좌우를 지키는 미니 로켓 조각상 2개
pub const FOUNTAIN_OFFSET: f32 = 21.8;
pub const FOUNTAIN_R: f32 = 4.4;
/// 중심 허브 장애물 — 유리 돔(남쪽 입구·계단 포함)과 그 앞 분수를 **남쪽으로 볼록한 캡슐 하나**로 막는다.
/// (원 두 개를 따로 막으면 겹치는 틈에서 밀어내기가 엇갈려 로봇이 끼었다 — v5.8.2)
pub const HUB_CAPSULE_R: f32 = 17.2;
pub const HUB_CAPSULE_S: f32 = 10.0;
pub const FLANK_ROCKET_A: f32 = 138.0 * std::f32::consts::PI / 180.0;
pub const FLANK_ROCKET_R: f32 = 20.5;
pub const FLANK_ROCKET_BODY: f32 = 1.5;
/// 집 중심에서 현관 앞 자리까지(안쪽으로)
pub const DOOR_OFFSET: f32 = 3.4;
/// ③ 교통 허브 · 🚡 v5.9.3 장거리 정상 곤돌라 — 에코 헥사 콜로니 서쪽 가장자리 승강장 ↔ 솔빛산 정상 승강장.
///  (v5.8.0 의 짧은 평행식 곤돌라 (934,-150)↔(1056,-150) 은 없앴다.)
/// v5.9.8 — 외곽 철도 대순환으로 옮긴 로켓마을역 — 로켓 마을 북쪽 새 선로 위(화면 loop.js 노드 8 과 같은 좌표).
pub const TRAIN_STATION: (f32, f32) = (1190.0, -356.0);
/// v5.9.10 — 🚉 금융허브 중앙역(외곽 순환열차 6번째 역) — 금융허브 순환도로(890,590 · r135) 북서 가장자리,
///   철도가 순환도로에 가장 바짝 붙는 선로 위(화면 loop.js HUB_STOP_D=2888.2 · point(2888.2,0)).
pub const HUB_STATION: (f32, f32) = (817.65, 460.57);
pub const GONDOLA_LOW: (f32, f32) = (1045.0, 114.0);
pub const GONDOLA_HIGH: (f32, f32) = (102.0, 377.0);
/// 예전 이름 — 로켓 마을(에코 헥사 콜로니) 쪽 승강장. v5.8.2 로켓 주민 산책지가 이 자리를 쓴다.
pub const GONDOLA_ROCKET: (f32, f32) = GONDOLA_LOW;
/// 두 승강장 중심의 케이블 높이(세계 y) — 아래 승강장 바닥 1.45m 위 5.7m · 정상 승강장 바닥 308.3m 위 313.5m
pub const GONDOLA_LOW_Y: f32 = 5.7;
pub const GONDOLA_HIGH_Y: f32 = 313.5;
/// 오르는 줄(+2.2m) · 내려오는 줄(−2.2m)
pub const GONDOLA_LANE: f32 = 2.2;
/// 정차 10초 · 편도 90초(약 10.8 m/s)
pub const GONDOLA_DWELL: f32 = 10.0;
pub const GONDOLA_RUN: f32 = 90.0;
/// 지지 타워 3개 [t(0~1), 케이블 높이(세계 y)] — 들판 2 · 산허리 1
pub const GONDOLA_TOWERS: [(f32, f32); 3] = [(0.26, 32.0), (0.55, 54.0), (0.88, 186.0)];
/// 정상 승강장 입구 포털 [t, 케이블 높이] — 마지막 케이블을 승강장 높이로 나란히 들여보낸다
pub const GONDOLA_PORTAL: (f32, f32) = (0.9918, 312.5);
/// 구간별 처짐 계수(구간 길이 × k = 4u(1-u) 최대 처짐) — 아래 승강장→타워1→타워2→타워3→포털→정상 승강장
pub const GONDOLA_SAG: [f32; 5] = [0.022, 0.040, 0.035, 0.030, 0.012];
/// 자율주행 4차선 버스 정류장 (로켓 마을 접근선 큰길가)
pub const BUS_STOP: (f32, f32) = (1122.0, -119.0);
/// 로켓 마을 발사대 광장(주민 관람 자리)
pub const VIEW_DECK: (f32, f32) = (1210.0, -150.0);

/// 헥사 마당 p(0~5)의 방위 — 30° + p×60° (0 = 남쪽 +z, 90° = 동쪽 +x).
pub fn pod_angle(p: usize) -> f32 {
    POD_ANGLE0 + p as f32 * TAU / POD_COUNT as f32
}

/// 헥사 마당 p 의 중심.
pub fn pod_center(p: usize) -> (f32, f32) {
    let a = pod_angle(p);
    (VILLAGE_CX + POD_DIST * a.sin(), VILLAGE_CZ + POD_DIST * a.cos())
}

/// 마당 밖 미니 유리 온실 j(0~5)의 중심 — 마당과 같은 6방위, 반지름 GREENHOUSE_R.
pub fn greenhouse_center(j: usize) -> (f32, f32) {
    let a = pod_angle(j);
    (VILLAGE_CX + GREENHOUSE_R * a.sin(), VILLAGE_CZ + GREENHOUSE_R * a.cos())
}

/// 중심가 사택 i(0 = 동쪽, 1 = 서쪽)의 방위와 중심 — 광장 남쪽 대각으로 마주 본다.
pub fn hub_house_angle(i: usize) -> f32 {
    if i == 0 { HUB_HOUSE_A } else { -HUB_HOUSE_A }
}

pub fn hub_house_center(i: usize) -> (f32, f32) {
    let a = hub_house_angle(i);
    (VILLAGE_CX + HUB_HOUSE_R * a.sin(), VILLAGE_CZ + HUB_HOUSE_R * a.cos())
}

/// 미니 로켓 조각상 side(0 = 동쪽 138°, 1 = 서쪽 222°)의 자리.
pub fn flank_rocket(side: usize) -> (f32, f32) {
    let a = if side == 0 { FLANK_ROCKET_A } else { -FLANK_ROCKET_A };
    (VILLAGE_CX + FLANK_ROCKET_R * a.sin(), VILLAGE_CZ + FLANK_ROCKET_R * a.cos())
}

/// 돔 남쪽 미니 로켓 분수의 자리.
pub fn fountain() -> (f32, f32) {
    (VILLAGE_CX, VILLAGE_CZ + FOUNTAIN_OFFSET)
}

/// 집 k(0~49)가 바라보는 쪽의 방위 — 마당 중심(중심가 2채는 마을 중심)에서 집을 향하는 각.
/// k = 0..47 은 마당 p = k/8 의 8채(입구에서 ±22.5°, 45° 간격), 48·49 는 중심가 사택.
pub fn angle(k: usize) -> f32 {
    if k < POD_HOUSES {
        let p = k / HOUSES_PER_POD;
        let j = k % HOUSES_PER_POD;
        pod_angle(p) + std::f32::consts::PI + std::f32::consts::PI / HOUSES_PER_POD as f32
            + j as f32 * TAU / HOUSES_PER_POD as f32
    } else {
        hub_house_angle(k - POD_HOUSES)
    }
}

/// 집 k 가 속한 울타리의 중심(마당 중심 또는 마을 중심)과 그 반지름.
pub fn pivot(k: usize) -> ((f32, f32), f32) {
    if k < POD_HOUSES {
        (pod_center(k / HOUSES_PER_POD), HOUSE_RING)
    } else {
        ((VILLAGE_CX, VILLAGE_CZ), HUB_HOUSE_R)
    }
}

/// 집 k 의 중심과 현관 앞(마당 연못·광장을 바라보는 쪽) 자리.
pub fn home(k: usize) -> (f32, f32) {
    let ((cx, cz), r) = pivot(k);
    let a = angle(k);
    (cx + r * a.sin(), cz + r * a.cos())
}

pub fn door(k: usize) -> (f32, f32) {
    let ((cx, cz), r) = pivot(k);
    let a = angle(k);
    let rd = r - DOOR_OFFSET;
    (cx + rd * a.sin(), cz + rd * a.cos())
}

/// 중심 허브 캡슐까지의 거리 — 돔 중심에서 남쪽 입구·분수 쪽으로 10m 뻗은 선분에서 잰다.
pub fn hub_distance(x: f32, z: f32) -> f32 {
    let cz = z.clamp(VILLAGE_CZ, VILLAGE_CZ + HUB_CAPSULE_S);
    (x - VILLAGE_CX).hypot(z - cz)
}

/// 이 자리가 연못·돔·집·온실 같은 구조물 안인가(로봇이 설 수 없는 자리).
/// 화면 `rocket.js` 가 세우는 구조물과 같은 반지름 목록이다.
pub fn blocked(x: f32, z: f32) -> bool {
    for k in 0..COUNT {
        let (hx, hz) = home(k);
        if (x - hx).hypot(z - hz) < 2.8 { return true; }
    }
    for p in 0..POD_COUNT {
        let (px, pz) = pod_center(p);
        if (x - px).hypot(z - pz) < POD_POND_R + POD_POND_RIM + 0.2 { return true; }
    }
    // 중심 허브(돔 + 남쪽 입구·계단 + 분수 캡슐) · 좌우 미니 로켓 · 미니 온실
    if hub_distance(x, z) < HUB_CAPSULE_R { return true; }
    for side in 0..2 {
        let (sx, sz) = flank_rocket(side);
        if (x - sx).hypot(z - sz) < FLANK_ROCKET_BODY + 0.2 { return true; }
    }
    for j in 0..GREENHOUSE_COUNT {
        let (gx, gz) = greenhouse_center(j);
        if (x - gx).hypot(z - gz) < GREENHOUSE_BODY + 0.4 { return true; }
    }
    false
}

/// 로봇 몸(반지름 0.36m)을 구조물 밖으로 부드럽게 밀어낸다 — 원통 사이를 미끄러져 돈다.
pub fn push_out(p: &mut [f32; 3]) {
    const BODY: f32 = 0.36;
    fn one(p: &mut [f32; 3], cx: f32, cz: f32, r: f32) {
        let dx = p[0] - cx;
        let dz = p[2] - cz;
        let d = (dx * dx + dz * dz).sqrt();
        let min = r + BODY;
        if d < min {
            if d < 1e-4 {
                p[0] = cx + min;
            } else {
                p[0] = cx + dx / d * min;
                p[2] = cz + dz / d * min;
            }
        }
    }
    for _ in 0..2 {
        for k in 0..COUNT {
            let (hx, hz) = home(k);
            one(p, hx, hz, 2.8);
        }
        for pd in 0..POD_COUNT {
            let (px, pz) = pod_center(pd);
            one(p, px, pz, POD_POND_R + POD_POND_RIM + 0.2);
        }
        let cz = p[2].clamp(VILLAGE_CZ, VILLAGE_CZ + HUB_CAPSULE_S);
        one(p, VILLAGE_CX, cz, HUB_CAPSULE_R);
        for side in 0..2 {
            let (sx, sz) = flank_rocket(side);
            one(p, sx, sz, FLANK_ROCKET_BODY + 0.2);
        }
        for j in 0..GREENHOUSE_COUNT {
            let (gx, gz) = greenhouse_center(j);
            one(p, gx, gz, GREENHOUSE_BODY + 0.4);
        }
    }
}

// ---------------------------------------------------------------- 로켓 하루 1회 발사 사이클

/// 게임 하루 = 7,200초(06:00 시작). 발사는 매일 10:00(t=1200).
pub const DAY: f32 = 7200.0;
pub const COUNTDOWN_START: f32 = 1150.0; // 발사 50초 전 카운트다운 시작
pub const IGNITION: f32 = 1200.0;        // 점화·이륙
pub const ASCENT: f32 = 1206.0;          // 상승
pub const SPACE: f32 = 1226.0;           // 상공 · 우주 연결
pub const DESCENT: f32 = 1234.0;         // 부스터 하강
pub const LANDING: f32 = 1252.0;         // 역추진 불꽃 · 수직 착륙
pub const DONE: f32 = 1256.0;            // 착륙 완료 → 수익 정산·배당
pub const DONE_SHOW: f32 = 1270.0;       // 완료 연출 끝
/// 발사 수익 — 하루 1억 원을 전원(300명)에게 **완전 동등 균등 배당**(1인당 333,333원 + 나머지 100원은 앞 번호부터 1원씩).
pub const REVENUE: i64 = 100_000_000;
/// 상승·우주 고도(m)
pub const ASCENT_TOP: f32 = 560.0;
pub const SPACE_TOP: f32 = 1300.0;

/// 발사 단계 — 화면·장부·배너가 함께 읽는다.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Idle,
    Countdown,
    Ignition,
    Ascent,
    Space,
    Descent,
    Landing,
    Done,
}

impl Phase {
    pub fn key(self) -> &'static str {
        match self {
            Phase::Idle => "idle",
            Phase::Countdown => "countdown",
            Phase::Ignition => "ignition",
            Phase::Ascent => "ascent",
            Phase::Space => "space",
            Phase::Descent => "descent",
            Phase::Landing => "landing",
            Phase::Done => "done",
        }
    }
    pub fn label(self) -> &'static str {
        match self {
            Phase::Idle => "대기",
            Phase::Countdown => "카운트다운",
            Phase::Ignition => "점화",
            Phase::Ascent => "상승",
            Phase::Space => "상공·우주",
            Phase::Descent => "하강",
            Phase::Landing => "역추진 착륙",
            Phase::Done => "착륙 완료",
        }
    }
}

/// 지금 시각의 발사 상태 — `clock`(게임 초) 안에서 하루 1회 결정론적으로 돈다.
#[derive(Clone, Copy, Debug)]
pub struct Launch {
    /// 게임 하루 안의 시각(0..7200, 06:00 = 0)
    pub t: f32,
    /// 이번 발사가 속한 날 번호(clock / 7200)
    pub day: i64,
    pub phase: Phase,
    /// 단계 안 진행도 0..1
    pub progress: f32,
    /// 점화(이륙)까지 남은 초 — 카운트다운 중이면 0..50, 지나면 다음 발사까지의 초
    pub until_ignition: f32,
    /// 이번 발사(오늘)가 이미 정산됐는지 판단할 때 쓰는 날 번호
    pub launch_day: i64,
}

/// `clock` 의 발사 단계. 하루 1회 — 10:00 발사.
pub fn launch_state(clock: f32) -> Launch {
    let c = clock.max(0.0);
    let day = (c / DAY).floor() as i64;
    let t = c.rem_euclid(DAY);
    let (phase, progress, launch_day) = if t < COUNTDOWN_START {
        // 자정 이후 ~ 다음 발사 전: 어제 착륙해 둔 부스터가 착륙 패드에 서 있다.
        (Phase::Idle, t / COUNTDOWN_START, day - 1)
    } else if t < IGNITION {
        (Phase::Countdown, (t - COUNTDOWN_START) / (IGNITION - COUNTDOWN_START), day)
    } else if t < ASCENT {
        (Phase::Ignition, (t - IGNITION) / (ASCENT - IGNITION), day)
    } else if t < SPACE {
        (Phase::Ascent, (t - ASCENT) / (SPACE - ASCENT), day)
    } else if t < DESCENT {
        (Phase::Space, (t - SPACE) / (DESCENT - SPACE), day)
    } else if t < LANDING {
        (Phase::Descent, (t - DESCENT) / (LANDING - DESCENT), day)
    } else if t < DONE {
        (Phase::Landing, (t - LANDING) / (DONE - LANDING), day)
    } else if t < DONE_SHOW {
        (Phase::Done, (t - DONE) / (DONE_SHOW - DONE), day)
    } else {
        (Phase::Idle, (t - DONE_SHOW) / (DAY - DONE_SHOW), day)
    };
    let until_ignition = if t < IGNITION { IGNITION - t } else { DAY - t + IGNITION };
    Launch { t, day, phase, progress: progress.clamp(0.0, 1.0), until_ignition, launch_day }
}

/// 부스터 위치 — (x, y, z). 화면은 이 값을 이어 그린다.
pub fn rocket_pose(clock: f32) -> (f32, f32, f32) {
    let l = launch_state(clock);
    let u = l.progress;
    let pad = LAUNCH_PAD;
    let land = LANDING_PAD;
    match l.phase {
        Phase::Idle => {
            if l.t < COUNTDOWN_START {
                // 오늘 발사 전: 발사대 위
                (pad.0, 0.0, pad.1)
            } else {
                // 오늘 착륙을 마치고 착륙 패드에 서 있다
                (land.0, 0.0, land.1)
            }
        }
        Phase::Countdown | Phase::Ignition => (pad.0, 0.0, pad.1),
        Phase::Ascent => {
            let y = ASCENT_TOP * u.powf(1.8);
            (pad.0, y, pad.1)
        }
        Phase::Space => {
            let y = ASCENT_TOP + (SPACE_TOP - ASCENT_TOP) * u;
            (pad.0, y, pad.1)
        }
        Phase::Descent => {
            let k = u * u * (3.0 - 2.0 * u);
            let x = pad.0 + (land.0 - pad.0) * k;
            let z = pad.1 + (land.1 - pad.1) * k;
            let y = 30.0 + (SPACE_TOP - 30.0) * (1.0 - u).powf(1.5);
            (x, y, z)
        }
        Phase::Landing => {
            let y = 30.0 * (1.0 - u);
            (land.0, y, land.1)
        }
        Phase::Done => (land.0, 0.0, land.1),
    }
}

/// 부스터 기울기 — 하강 중 살짝 기울었다가 수직으로 선다.
pub fn rocket_tilt(clock: f32) -> f32 {
    let l = launch_state(clock);
    match l.phase {
        Phase::Descent => (1.0 - l.progress) * 0.18,
        Phase::Ignition => (1.0 - l.progress) * 0.03,
        _ => 0.0,
    }
}

// ---------------------------------------------------------------- 교통 3종 (v5.8.1 — 유람선·운하 제거)

/// 교통 3종 이름 — 스냅샷·시험 공용.
pub const TRANSIT_KINDS: [&str; 3] = ["train", "bus", "gondola"];

/// ① 외곽 순환열차 — 로켓마을역 정차 위치(역사·승강장 중심).
pub fn train_station() -> (f32, f32) { TRAIN_STATION }

/// ② 자율주행 4차선 버스 정류장 — 로켓 마을 접근선(평지 4차선 도로).
pub fn bus_stop() -> (f32, f32) { BUS_STOP }

/// ③ 장거리 정상 곤돌라(케이블카) — 에코 헥사 콜로니 승강장 ↔ 솔빛산 정상 승강장, 약 980m.
///    `k` = 캐빈 번호(6대). 반환값: (x, y, z, yaw). 두 줄(±2.2m) 위를 번갈아 오르내리고,
///    승강장에서 10초 동안 180° 회차한다. `rocket.js` 의 gondolaPose 와 같은 식이다.
pub const GONDOLA_CABINS: usize = 6;
/// 두 승강장 중심 사이 거리(약 980.2m)
pub fn gondola_len() -> f32 {
    (GONDOLA_HIGH.0 - GONDOLA_LOW.0).hypot(GONDOLA_HIGH.1 - GONDOLA_LOW.1)
}
/// 케이블 높이(세계 y). t = 0(에코 헥사 콜로니 승강장) ~ 1(솔빛산 정상 승강장). 구간마다 포물선 처짐.
pub fn gondola_y(t: f32) -> f32 {
    if t <= 0.0 { return GONDOLA_LOW_Y; }
    if t >= 1.0 { return GONDOLA_HIGH_Y; }
    let mut pts: Vec<(f32, f32)> = Vec::with_capacity(GONDOLA_TOWERS.len() + 4);
    pts.push((0.0, GONDOLA_LOW_Y));
    pts.extend_from_slice(&GONDOLA_TOWERS);
    pts.push(GONDOLA_PORTAL);
    pts.push((1.0, GONDOLA_HIGH_Y));
    for i in 0..pts.len() - 1 {
        let (t0, y0) = pts[i];
        let (t1, y1) = pts[i + 1];
        if t <= t1 {
            let u = (t - t0) / (t1 - t0);
            let span = (t1 - t0) * gondola_len();
            return y0 + (y1 - y0) * u - GONDOLA_SAG[i] * span * 4.0 * u * (1.0 - u);
        }
    }
    GONDOLA_HIGH_Y
}
pub fn gondola_pose(clock: f32, k: usize) -> (f32, f32, f32, f32) {
    let a = GONDOLA_LOW;
    let b = GONDOLA_HIGH;
    let (dx, dz) = (b.0 - a.0, b.1 - a.1);
    let len = gondola_len();
    let (nx, nz) = (-dz / len, dx / len);
    let period = 2.0 * (GONDOLA_DWELL + GONDOLA_RUN);
    let n = GONDOLA_CABINS as f32;
    let ph = (clock + (k % GONDOLA_CABINS) as f32 * period / n).rem_euclid(period);
    let yaw_up = dx.atan2(dz);
    let (u, dir, lane, yaw) = if ph < GONDOLA_DWELL {
        // 아래 승강장 회차 — 내려온 줄(−)에서 오르는 줄(+)로
        let q = ph / GONDOLA_DWELL;
        (0.0, 1.0, -1.0 + 2.0 * q, yaw_up + std::f32::consts::PI * (1.0 - q))
    } else if ph < GONDOLA_DWELL + GONDOLA_RUN {
        // 오르기
        ((ph - GONDOLA_DWELL) / GONDOLA_RUN, 1.0, 1.0, yaw_up)
    } else if ph < 2.0 * GONDOLA_DWELL + GONDOLA_RUN {
        // 정상 승강장 회차 — 오른 줄(+)에서 내려오는 줄(−)로
        let q = (ph - GONDOLA_DWELL - GONDOLA_RUN) / GONDOLA_DWELL;
        (1.0, -1.0, 1.0 - 2.0 * q, yaw_up + std::f32::consts::PI * q)
    } else {
        // 내려오기
        (1.0 - (ph - 2.0 * GONDOLA_DWELL - GONDOLA_RUN) / GONDOLA_RUN, -1.0, -1.0, yaw_up + std::f32::consts::PI)
    };
    let _ = dir;
    let s = u * u * (3.0 - 2.0 * u) * 0.30 + u * 0.70;
    let t0 = 5.0 / len;
    let t1 = 1.0 - t0;
    let t = t0 + (t1 - t0) * s;
    let x = a.0 + dx * t + nx * lane * GONDOLA_LANE;
    let z = a.1 + dz * t + nz * lane * GONDOLA_LANE;
    let y = gondola_y(t);
    (x, y, z, yaw)
}

/// 지금 시각의 교통 요약 — 스냅샷 `transit.rocket` 에 들어간다.
pub fn transit_summary_json(clock: f32) -> String {
    let ts = train_station();
    let (gx, gy, gz, gyaw) = gondola_pose(clock, 0);
    format!(
        "{{\"train\":{{\"station\":\"로켓마을역\",\"x\":{:.1},\"z\":{:.1},\"stops\":6}},\"gondola\":{{\"cabins\":{},\"from\":{{\"name\":\"에코 헥사 콜로니 승강장\",\"x\":{:.1},\"z\":{:.1}}},\"to\":{{\"name\":\"솔빛산 정상 승강장\",\"x\":{:.1},\"z\":{:.1}}},\"lead\":{{\"x\":{:.2},\"y\":{:.2},\"z\":{:.2},\"yaw\":{:.3}}}}},\"busStop\":{{\"name\":\"로켓 마을 정류장\",\"x\":{:.1},\"z\":{:.1},\"speed\":{:.1}}}}}",
        ts.0, ts.1,
        GONDOLA_CABINS,
        GONDOLA_LOW.0, GONDOLA_LOW.1, GONDOLA_HIGH.0, GONDOLA_HIGH.1,
        gx, gy, gz, gyaw,
        BUS_STOP.0, BUS_STOP.1, crate::world::BUS_SPEED
    )
}

/// 로켓 마을 땅 안인가(둥근 사각형 — 화면 `rocket.js` 와 같은 모양).
pub fn on_rocket_land(x: f32, z: f32) -> bool {
    let r = LAND_CORNER;
    if x < LAND_X0 || x > LAND_X1 || z < LAND_Z0 || z > LAND_Z1 {
        return false;
    }
    let cx = x.clamp(LAND_X0 + r, LAND_X1 - r);
    let cz = z.clamp(LAND_Z0 + r, LAND_Z1 - r);
    (x - cx).hypot(z - cz) <= r
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::{World, ACTOR_COUNT};

    #[test]
    fn fifty_rocket_residents_join_after_the_original_200() {
        // v5.9.8 — 로켓 마을 50(200~249) + 금융허브 동쪽 달빛 정원 마을 50(250~299) = 300마리.
        // v5.9.18 — 한옥 강변 마을 100(300~399) 합류 = 총 400마리.
        assert_eq!(ACTOR_COUNT, 400);
        assert_eq!(FIRST + COUNT, 250);
        assert_eq!(crate::district::FIRST + crate::district::COUNT, 300);
        assert_eq!(crate::hanok::FIRST + crate::hanok::COUNT, 400);
        let w = World::new();
        assert_eq!(w.pets.len(), 400);
        let mut names = std::collections::HashSet::new();
        for (k, &(name, _, _)) in PEOPLE.iter().enumerate() {
            assert_eq!(w.pets[FIRST + k].name, name);
            assert!(names.insert(name), "중복 이름 {name}");
        }
        // 집 50채는 모두 제자리가 다르고 로켓 마을 땅 안에 있다.
        let mut homes = std::collections::HashSet::new();
        for k in 0..COUNT {
            let (hx, hz) = home(k);
            let (dx, dz) = door(k);
            assert!(on_rocket_land(hx, hz), "집 {k} ({hx},{hz})");
            assert!(on_rocket_land(dx, dz), "현관 {k}");
            assert!(homes.insert(((hx * 10.0) as i32, (hz * 10.0) as i32)));
            assert_eq!((w.pets[FIRST + k].home_x, w.pets[FIRST + k].home_z), (dx, dz));
        }
        // v5.8.2 — 6개 헥사 마당 × 8채(48) + 중심가 사택 2채 = 50채.
        assert_eq!(POD_COUNT * HOUSES_PER_POD + HUB_HOUSES, COUNT);
    }

    #[test]
    fn eco_hexa_colony_has_six_hex_pods_two_hub_houses_and_no_overlap() {
        assert_eq!(COUNT, 50);
        assert_eq!(POD_COUNT, 6);
        assert_eq!(POD_HOUSES, 48);
        assert_eq!(POD_HOUSES + HUB_HOUSES, COUNT);
        // 6개 헥사 마당은 마을 중심에서 63m, 60° 간격으로 정육각형을 이룬다.
        for p in 0..POD_COUNT {
            let (px, pz) = pod_center(p);
            let (qx, qz) = pod_center((p + 1) % POD_COUNT);
            assert!(on_rocket_land(px, pz), "마당 {p}");
            assert!(((px - VILLAGE_CX).hypot(pz - VILLAGE_CZ) - POD_DIST).abs() < 1e-3);
            assert!(((px - qx).hypot(pz - qz) - POD_DIST).abs() < 1e-3, "이웃한 마당 간격 = 63m 정육각형");
            assert!((px - VILLAGE_CX).hypot(pz - VILLAGE_CZ) - POD_HEX_R > PLAZA_R, "마당이 광장과 겹친다");
            // 마당 안 8채: 마당 중심에서 HOUSE_RING, 45° 간격, 입구에서 ±22.5° 비켜, 연못·울타리와 겹침 0.
            let mut angs = Vec::new();
            for j in 0..HOUSES_PER_POD {
                let k = p * HOUSES_PER_POD + j;
                let (hx, hz) = home(k);
                let (dx, dz) = door(k);
                let rh = (hx - px).hypot(hz - pz);
                assert!((rh - HOUSE_RING).abs() < 1e-3);
                assert!(((dx - px).hypot(dz - pz) - (HOUSE_RING - DOOR_OFFSET)).abs() < 1e-3);
                assert!(rh - 2.8 > POD_POND_R + POD_POND_RIM + 1.0, "집 {k} 이 연못과 겹친다");
                assert!(rh + 2.8 < POD_HEX_R, "집 {k} 이 울타리 밖");
                assert!(!blocked(dx, dz), "현관 {k} 이 막혔다");
                assert!(on_rocket_land(hx, hz) && on_rocket_land(dx, dz));
                angs.push(angle(k).rem_euclid(TAU));
            }
            angs.sort_by(|a, b| a.partial_cmp(b).unwrap());
            for j in 1..HOUSES_PER_POD {
                assert!((angs[j] - angs[j - 1] - TAU / HOUSES_PER_POD as f32).abs() < 1e-3, "집 간격 45°");
            }
            let entry = (pod_angle(p) + std::f32::consts::PI).rem_euclid(TAU);
            // 입구 길(마당 중심 쪽)에서 가장 가까운 집이 정확히 ±22.5° — 입구를 막지 않는다.
            let mut nearest = f32::MAX;
            for a in &angs {
                let d = (a - entry).rem_euclid(TAU);
                nearest = nearest.min(d.min(TAU - d));
            }
            assert!((nearest - std::f32::consts::FRAC_PI_8).abs() < 1e-2, "입구에서 {nearest}");
            // 마당 입구 길 — 광장 가장자리(r=28)에서 마당 안쪽 연못 산책로(r=54.2)까지 집에 막히지 않는다.
            for i in 1..20 {
                let r = PLAZA_R + (POD_DIST - POD_WALK_R - PLAZA_R) * i as f32 / 20.0;
                let x = VILLAGE_CX + r * pod_angle(p).sin();
                let z = VILLAGE_CZ + r * pod_angle(p).cos();
                assert!(!blocked(x, z), "마당 {p} 입구 길이 막혔다 (r={r:.1})");
            }
        }
        // 중심가 사택 2채 — 좌우 대칭, 광장 밖·마당과 겹침 0.
        let (e0x, _) = hub_house_center(0);
        let (e1x, _) = hub_house_center(1);
        assert!((e0x - VILLAGE_CX + (e1x - VILLAGE_CX)).abs() < 1e-3, "좌우 대칭");
        for k in POD_HOUSES..COUNT {
            let (hx, hz) = home(k);
            let (dx, dz) = door(k);
            let rh = (hx - VILLAGE_CX).hypot(hz - VILLAGE_CZ);
            assert!((rh - HUB_HOUSE_R).abs() < 1e-3);
            assert!(rh > PLAZA_R + 2.0);
            assert!(!blocked(dx, dz), "중심가 현관 {k}");
            assert!(blocked(hx, hz) && on_rocket_land(hx, hz));
        }
        // 50채 모두 서로 5.5m 이상 떨어진다(집끼리 겹침 0).
        for a in 0..COUNT {
            for b in (a + 1)..COUNT {
                let (ax, az) = home(a);
                let (bx, bz) = home(b);
                assert!((ax - bx).hypot(az - bz) >= 5.5, "집 {a}·{b} 겹침");
            }
        }
        // 연못 6·유리 돔·미니 로켓 분수·좌우 미니 로켓·온실 6 — 모두 로켓 마을 땅 안, 장애물.
        for p in 0..POD_COUNT {
            let (px, pz) = pod_center(p);
            assert!(blocked(px, pz) && on_rocket_land(px, pz), "연못 {p}");
            let (gx, gz) = greenhouse_center(p);
            assert!(blocked(gx, gz) && on_rocket_land(gx, gz), "온실 {p}");
        }
        assert!(blocked(VILLAGE_CX, VILLAGE_CZ), "돔 중심");
        let (fx, fz) = fountain();
        assert!(blocked(fx, fz) && on_rocket_land(fx, fz), "분수");
        for side in 0..2 {
            let (sx, sz) = flank_rocket(side);
            assert!(blocked(sx, sz) && on_rocket_land(sx, sz), "미니 로켓 {side}");
        }
        // 기존 시설과 겹침 0 — 발사대·착륙장·전망 광장·버스 정류장·역·곤돌라 승강장·격납고·관제 돔.
        let others = [
            ("발사대", LAUNCH_PAD, LAUNCH_PAD_R + 4.0),
            ("착륙장", LANDING_PAD, LANDING_PAD_R + 4.0),
            ("전망 광장", VIEW_DECK, 13.0),
            ("버스 정류장", BUS_STOP, 11.0),
            ("로켓마을역", TRAIN_STATION, 16.0),
            ("곤돌라 승강장", GONDOLA_ROCKET, 11.0),
            ("격납고", HANGAR, 22.0),
            ("관제 돔", CONTROL_DOME, 15.0),
        ];
        for k in 0..COUNT {
            let (hx, hz) = home(k);
            for (name, c, r) in others {
                assert!((hx - c.0).hypot(hz - c.1) > r, "집 {k} 이 {name} 과 겹친다");
            }
        }
        // 버스 4차선 길(대순환 노선) 위에 집·마당·순환 산책로가 서지 않는다.
        let bus = crate::world::bus_route_points();
        for p in 0..POD_COUNT {
            let (px, pz) = pod_center(p);
            for q in bus.iter() {
                assert!((px - q.0).hypot(pz - q.2) > POD_HEX_R + 4.0, "마당 {p} 이 버스길 위");
            }
        }
        // 바깥 순환 산책로(반지름 92m)와 마당 연못 둘레 산책로는 어느 점도 막히지 않는다.
        for i in 0..180 {
            let a = i as f32 * TAU / 180.0;
            let x = VILLAGE_CX + RING_R * a.sin();
            let z = VILLAGE_CZ + RING_R * a.cos();
            assert!(on_rocket_land(x, z), "순환 산책로가 땅 밖 ({x:.1},{z:.1})");
            assert!(!blocked(x, z), "순환 산책로가 막혔다 ({x:.1},{z:.1})");
            for q in bus.iter() {
                assert!((x - q.0).hypot(z - q.2) > 8.0, "순환 산책로가 버스길과 겹친다");
            }
        }
        for p in 0..POD_COUNT {
            let (px, pz) = pod_center(p);
            for i in 0..36 {
                let a = i as f32 * TAU / 36.0;
                assert!(!blocked(px + POD_WALK_R * a.sin(), pz + POD_WALK_R * a.cos()), "마당 {p} 연못 산책로 막힘");
            }
        }
    }

    #[test]
    fn rocket_residents_walk_the_hex_colony_without_entering_ponds_or_walls() {
        // 30분(1초 틱 1,800번) 동안 로켓 주민 50명이 새 헥사 콜로니 안에서만 걷고,
        // 연못·유리 돔·집·온실·분수 안으로 들어가지 않는지 확인한다.
        let mut w = World::new();
        let mut away = 0usize;
        let mut in_pod = [0usize; POD_COUNT];
        let mut pond_walk = 0usize;
        for _ in 0..1800 {
            w.tick(1.0);
            for i in FIRST..crate::district::FIRST {
                let p = &w.pets[i];
                // v5.9.8 — 상가 거리(서쪽 땅 바로 밖) · 옮긴 로켓마을역(북쪽 선로)으로 오가는 길은 허용하되,
                //  로켓 마을 땅 위에 있을 때는 연못·돔·집·온실 안으로 들어가면 안 된다.
                let on = on_rocket_land(p.pos[0], p.pos[2]);
                if on {
                    assert!(!blocked(p.pos[0], p.pos[2]), "{i}번이 연못·돔·집·온실 안: {:?} ({})", p.pos, p.hint);
                } else {
                    let moving = p.mode != crate::world::Mode::Idle
                        || p.hint.contains("가는 중") || p.hint.contains("기다리는") || p.hint.contains("구경");
                    // 상가 거리(에코 헥사 콜로니 서쪽 땅 바로 밖) · 옮긴 로켓마을역 앞(북쪽 선로)도 생활 구역이다.
                    let street = p.pos[0] > 974.0 && p.pos[0] < 1018.8 && p.pos[2] > -128.0 && p.pos[2] < 124.0;
                    let station = p.pos[0] > 1055.0 && p.pos[0] < 1325.0 && p.pos[2] <= -296.0 && p.pos[2] > -388.0;
                    assert!(moving || street || station, "{i}번 로켓 주민이 땅 밖에 멈춰 있다: {:?} ({})", p.pos, p.hint);
                }
            }
            for k in 0..COUNT {
                let p = &w.pets[FIRST + k];
                if (p.pos[0] - p.home_x).hypot(p.pos[2] - p.home_z) > 6.0 { away += 1; }
                for pod in 0..POD_COUNT {
                    let (px, pz) = pod_center(pod);
                    let d = (p.pos[0] - px).hypot(p.pos[2] - pz);
                    if d < POD_WALK_R + 2.2 {
                        in_pod[pod] += 1;
                        if d > POD_POND_R + POD_POND_RIM + 0.3 && d < POD_WALK_R + 0.8 { pond_walk += 1; }
                    }
                }
            }
        }
        assert!(away > 100, "로켓 주민이 집을 떠나 걷지 않았다: {away}");
        assert!(in_pod.iter().all(|&n| n > 0), "모든 헥사 마당이 산책로로 쓰여야 한다: {in_pod:?}");
        assert!(pond_walk > 50, "연못 둘레 산책로를 걷는 장면이 적다: {pond_walk}");
    }

    #[test]
    fn old_ring_v17_save_maps_rocket_homes_into_the_hex_colony() {
        // v5.8.1 까지의 v17 세이브: 로켓 주민의 집은 (1108,40) 둘레 두 고리(42m·62m)에 있었다.
        let mut old = World::new();
        for k in 0..COUNT {
            let i = FIRST + k;
            let a = if k < 30 { (k as f32 + 0.5) * TAU / 30.0 } else { ((k - 30) as f32 + 0.5) * TAU / 20.0 + 0.13 };
            let r = if k < 30 { 42.0 } else { 62.0 };
            let (hx, hz) = (1108.0 + (r - 3.4) * a.sin(), 40.0 + r * a.cos());
            old.pets[i].home_x = hx;
            old.pets[i].home_z = hz;
            old.pets[i].pos = [hx, 0.0, hz];
            old.pets[i].at_home = k % 3 == 0;
            old.pets[i].wallet.money = 5_000_000 + k as i64;
        }
        let bytes = crate::store::encode_world_as(&old, 17);
        let back = crate::store::decode_world(&bytes).expect("v17 로드");
        assert_eq!(back.pets.len(), 400);
        for k in 0..COUNT {
            let p = &back.pets[FIRST + k];
            let (dx, dz) = door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz), "집 {k}");
            assert!(on_rocket_land(p.pos[0], p.pos[2]) && !blocked(p.pos[0], p.pos[2]), "{k}번 자리가 막혔다: {:?}", p.pos);
            if p.at_home {
                assert_eq!((p.pos[0], p.pos[2]), (dx, dz), "집에 있던 로봇은 새 현관으로");
            }
            // 잔고는 그대로, 새 연못·돔에 갇히거나 다른 도시로 튀지 않는다.
            assert_eq!(p.wallet.money, 5_000_000 + k as i64);
            assert!(on_rocket_land(p.pos[0], p.pos[2]));
        }
    }

    #[test]
    fn rocket_launches_once_a_day_through_every_phase_and_lands_vertically() {
        // 하루를 1초씩 훑어 단계 순서를 확인한다.
        let mut seen: Vec<&'static str> = Vec::new();
        let mut ignitions = 0;
        let mut prev = launch_state(0.0).phase;
        let mut apex = 0.0f32;
        for s in 0..(DAY as usize) {
            let l = launch_state(s as f32);
            if l.phase != prev {
                seen.push(l.phase.key());
                if l.phase == Phase::Ignition { ignitions += 1; }
                prev = l.phase;
            }
            let (_, y, _) = rocket_pose(s as f32);
            apex = apex.max(y);
        }
        assert_eq!(ignitions, 1, "하루 1회 발사");
        assert_eq!(seen, vec!["countdown", "ignition", "ascent", "space", "descent", "landing", "done", "idle"]);
        assert!((apex - SPACE_TOP).abs() < 30.0, "상공 고도 {apex}");
        // 발사 전에는 발사대, 착륙 뒤에는 착륙 패드에 서 있다(수직 착륙).
        let (x0, y0, z0) = rocket_pose(100.0);
        assert_eq!((x0, y0, z0), (LAUNCH_PAD.0, 0.0, LAUNCH_PAD.1));
        let (x1, y1, z1) = rocket_pose(DONE + 5.0);
        assert_eq!((x1, y1, z1), (LANDING_PAD.0, 0.0, LANDING_PAD.1));
        // 하강 중에는 발사대 → 착륙 패드 사이를 부드럽게 옮겨 간다.
        let (mx, my, mz) = rocket_pose((DESCENT + LANDING) * 0.5);
        assert!(mx > LANDING_PAD.0 && mx < LAUNCH_PAD.0);
        assert!(mz > LAUNCH_PAD.1 && mz < LANDING_PAD.1);
        assert!(my > 0.0);
        // 카운트다운이 줄어든다.
        assert!((launch_state(COUNTDOWN_START).until_ignition - 50.0).abs() < 0.01);
        assert!((launch_state(1199.0).until_ignition - 1.0).abs() < 0.01);
    }

    #[test]
    fn rocket_dividend_is_equal_for_all_400_and_totals_one_hundred_million() {
        let mut w = World::new();
        // v5.9.18 — 400마리: 1인당 250,000원(나눠떨어짐 · 나머지 0) 합계는 정확히 1억 원.
        let each = REVENUE / ACTOR_COUNT as i64;
        let rem = REVENUE - each * ACTOR_COUNT as i64;
        assert_eq!(each, 250_000);
        assert_eq!(rem, 0);
        assert_eq!(each * ACTOR_COUNT as i64 + rem, 100_000_000, "400 × 250,000 = 1억");
        // 카운트다운 시작(로그) → 착륙 완료(배당) 를 차례로 넘긴다 — 배당 한 순간의 변화만 정확히 잰다.
        w.clock = COUNTDOWN_START + 0.1;
        w.rocket_tick(0.2);
        assert_eq!(w.rocket_launches, 0, "아직 착륙 전");
        assert!(w.log.iter().any(|l| l.text.contains("카운트다운")), "카운트다운 로그");
        w.clock = IGNITION + 0.1;
        w.rocket_tick(0.2);
        assert!(w.log.iter().any(|l| l.text.contains("점화")), "점화 로그");
        let before: Vec<i64> = w.pets.iter().map(|p| p.wallet.money).collect();
        let created0 = w.money_created();
        w.clock = DONE + 0.1;
        w.rocket_tick(0.2);
        assert_eq!(w.rocket_launches, 1, "하루 한 번");
        assert_eq!(w.rocket_revenue_total, 100_000_000);
        assert_eq!(w.rocket_dividend_total, 100_000_000);
        assert_eq!(w.rocket_last_each, 250_000);
        let paid: i64 = w.pets.iter().enumerate().map(|(i, p)| p.wallet.money - before[i]).sum();
        assert_eq!(paid, 100_000_000, "400명 전원이 받은 합계 = 정확히 1억");
        for (i, p) in w.pets.iter().enumerate() {
            let want = if (i as i64) < rem { 250_001 } else { 250_000 };
            assert_eq!(p.wallet.money - before[i], want, "{}번 배당", i);
        }
        // 400줄 모두 균등 배당 장부에 남는다(같은 종류 rocket · 250,000원).
        let rocket_lines = w.deals.iter().filter(|d| d.kind == crate::econ::DealKind::Rocket).count();
        assert_eq!(rocket_lines, 400);
        assert!(w.deals.iter().filter(|d| d.kind == crate::econ::DealKind::Rocket).all(|d| d.amount == 250_000));
        assert_eq!(w.money_created() - created0, 100_000_000, "로켓 수익은 마을 밖에서 들어온 새 돈");
        assert!(w.log.iter().any(|l| l.text.contains("로켓 발사 완료") && l.text.contains("균등 배당")), "로그");
        // 같은 날 두 번 더 굴려도 두 번 배당하지 않는다.
        for _ in 0..10 { w.clock += 1.0; w.rocket_tick(1.0); }
        assert_eq!(w.rocket_launches, 1);
        // 다음 날 또 한 번 발사·배당 — 1인당 40만 원씩 두 번째.
        let before2: Vec<i64> = w.pets.iter().map(|p| p.wallet.money).collect();
        w.clock = DAY + DONE + 0.1;
        w.rocket_tick(0.2);
        assert_eq!(w.rocket_launches, 2);
        assert_eq!(w.rocket_revenue_total, 200_000_000);
        let paid2: i64 = w.pets.iter().enumerate().map(|(i, p)| p.wallet.money - before2[i]).sum();
        assert_eq!(paid2, 100_000_000, "이튿날도 400명 전원 균등 = 정확히 1억");
        // 미래시 연구단지 연계 — 정비·충전·연구 힌트·로그.
        assert!(w.log.iter().any(|l| l.text.contains("미래시") && l.text.contains("재정비")), "미래시 역할 연계 로그");
    }

    #[test]
    fn three_transport_links_connect_rocket_village_without_the_old_canal() {
        assert_eq!(TRANSIT_KINDS, ["train", "bus", "gondola"], "v5.8.1 — 유람선·운하 제거");
        // ① 기차역 — v5.9.8 외곽 철도 대순환으로 로켓 마을 북쪽 가장자리 바로 밖 새 선로 위로 옮겼다.
        let (tx, tz) = train_station();
        assert!(tx > LAND_X0 && tx < LAND_X1 && tz < LAND_Z0 && tz > LAND_Z0 - 80.0, "로켓마을역 ({tx},{tz})");
        // ② 버스 — 대순환 노선이 로켓 마을 정류장에 닿는다.
        let stop = bus_stop();
        assert!(on_rocket_land(stop.0, stop.1));
        let nearest = crate::world::bus_route_points().iter().map(|p| (p.0 - stop.0).hypot(p.2 - stop.1)).fold(f32::MAX, f32::min);
        assert!(nearest < 16.0, "버스 노선이 로켓 마을 정류장에서 {nearest}m");
        // ③ 곤돌라 — 에코 헥사 콜로니 승강장 ↔ 솔빛산 정상 승강장, 약 980m 장거리 케이블카(v5.9.3).
        assert!(on_rocket_land(GONDOLA_LOW.0, GONDOLA_LOW.1));
        assert!(gondola_len() > 950.0 && gondola_len() < 1010.0, "장거리 {:.1}m", gondola_len());
        assert!(GONDOLA_HIGH_Y > 300.0 && GONDOLA_HIGH_Y < 320.0, "정상 승강장 높이 {GONDOLA_HIGH_Y}");
        let mut xs = (f32::MAX, f32::MIN);
        let mut ys = (f32::MAX, f32::MIN);
        let mut lanes = [0.0f32; 2];
        for k in 0..GONDOLA_CABINS {
            for s in 0..400 {
                let (x, y, z, yaw) = gondola_pose(k as f32 * 7.0 + s as f32 * 0.5, k);
                xs = (xs.0.min(x), xs.1.max(x));
                ys = (ys.0.min(y), ys.1.max(y));
                assert!(yaw.is_finite() && z.is_finite());
            }
            let (_, _, _, _) = gondola_pose(0.0, k);
        }
        // 두 줄 위를 오르내린다 — 같은 시각에 캐빈마다 줄(±2.2m)이 다르다.
        for k in 0..GONDOLA_CABINS {
            let (x, _, z, _) = gondola_pose(37.0, k);
            let t = ((x - GONDOLA_LOW.0) * (GONDOLA_HIGH.0 - GONDOLA_LOW.0) + (z - GONDOLA_LOW.1) * (GONDOLA_HIGH.1 - GONDOLA_LOW.1)) / (gondola_len() * gondola_len());
            let nx = -(GONDOLA_HIGH.1 - GONDOLA_LOW.1) / gondola_len();
            let nz = (GONDOLA_HIGH.0 - GONDOLA_LOW.0) / gondola_len();
            let off = (x - GONDOLA_LOW.0) * nx + (z - GONDOLA_LOW.1) * nz;
            let lane = if off > 0.0 { 0 } else { 1 };
            lanes[lane] += 1.0;
            let _ = t;
        }
        assert!(lanes[0] > 0.0 && lanes[1] > 0.0, "두 줄에 캐빈이 나뉘어 있다");
        assert!(xs.0 < GONDOLA_HIGH.0 + 12.0 && xs.1 > GONDOLA_LOW.0 - 12.0, "승강장 ↔ 정상 왕복");
        assert!(ys.0 >= GONDOLA_LOW_Y - 0.1 && ys.1 <= GONDOLA_HIGH_Y + 0.1, "케이블 높이 {:.1}..{:.1}", ys.0, ys.1);
        let j = transit_summary_json(1234.0);
        for key in ["\"train\"", "\"gondola\"", "\"busStop\""] { assert!(j.contains(key), "{key}"); }
        // v5.9.10 — 외곽 순환열차 정거장 6곳(윤슬호역·미래시역·로켓마을역·하늘공항역·금융허브 중앙역·솔빛산역).
        assert!(j.contains("\"stops\":6"), "stops 6: {j}");
        assert!((HUB_STATION.0 - 817.65).abs() < 0.01 && (HUB_STATION.1 - 460.57).abs() < 0.01);
        assert!(!j.contains("ferry") && !j.contains("선착장"), "유람선 항목이 남지 않는다");
    }

    #[test]
    fn long_gondola_pose_matches_the_screen_engine() {
        // rocket.js gondolaPose 와 같은 좌표 — 화면(Three.js)과 러스트가 한 식을 쓴다(v5.9.3).
        let cases = [
            (51.8f32, 0usize, 611.048f32, 37.39f32, 232.744f32, -1.2988f32),
            (145.5, 0, 461.449, 74.265, 279.035, 1.8428),
            (105.0, 0, 106.816, 312.787, 375.657, 0.272),
        ];
        for (clk, k, x, y, z, yaw) in cases {
            let (px, py, pz, pyaw) = gondola_pose(clk, k);
            assert!(
                (px - x).abs() < 0.02 && (py - y).abs() < 0.02 && (pz - z).abs() < 0.02 && (pyaw - yaw).abs() < 0.002,
                "clock {clk} k {k}: ({px:.3},{py:.3},{pz:.3},{pyaw:.4}) vs ({x},{y},{z},{yaw})"
            );
        }
    }

    #[test]
    fn night_hours_keep_24h_schedule_but_summary_has_no_night_banner() {
        // v5.8.1 — "로봇 마을은 밤을 없애 줘라": 시계·일과는 24시간 그대로(밤 시각 판정 유지),
        //  화면은 늘 낮이고 상단 배너에 "밤 · 새 일과 경기는 아침에 시작해요" 문구가 없어야 한다.
        let mut w = World::new();
        w.time_override = None;   // 테스트 기본 13시 고정을 풀고 clock 이 시계를 정하게 한다
        for (clock, hour) in [(6000.0f32, 2.0f32), (5250.0, 23.5), (300.0, 7.0), (2400.0, 14.0)] {
            w.clock = clock;
            assert!((w.hour() - hour).abs() < 0.01, "clock {clock} → 시각 {}", w.hour());
            let s = w.summary();
            assert!(!s.contains("밤"), "밤 시각 {hour} 배너에 밤 문구: {s}");
            assert!(!s.contains("새 일과"), "밤 시각 {hour} 배너에 일과 문구: {s}");
            assert!(s.contains("400마리 생활 중"), "요약 유지: {s}");
        }
        // 밤 판정 자체는 그대로 — 일과(경기·새 일거리)는 예전처럼 밤에 쉰다.
        w.clock = 6000.0; // 02:00
        assert!(w.night());
        w.clock = 2400.0; // 14:00
        assert!(!w.night());
        // 10:00 로켓 발사 시각은 그대로다.
        w.clock = 1200.0;
        assert!((w.hour() - 10.0).abs() < 0.01);
        assert_eq!(launch_state(w.clock).phase, Phase::Ignition);
    }

    #[test]
    fn v16_save_migrates_to_250_and_v18_to_300_and_v19_to_400_preserving_assets_and_state() {
        let mut old = World::new();
        old.clock = 999.0;
        old.pets[7].wallet.money = 13_579_000;
        old.pets[150].wallet.deposit = 2_500_000;
        old.pets[199].wallet.house = 7;
        old.pets[44].affinity[100] = 0.77;
        old.bus_rides = 12;
        old.driver_each_wages[3] = 30_000;
        // v16 세이브는 로켓 마을 이전 — 200마리만 담는다.
        let bytes = crate::store::encode_world_as(&old, 16);
        assert_eq!(crate::store::stored_pet_count(16), 200);
        assert_eq!(crate::store::stored_pet_count(17), 250);
        assert_eq!(crate::store::stored_pet_count(18), 250);
        assert_eq!(crate::store::stored_pet_count(19), 300);
        assert_eq!(crate::store::stored_pet_count(20), 400);
        let mut back = crate::store::decode_world(&bytes).expect("v16 → v5.9.8");
        assert_eq!(back.pets.len(), 400, "로켓 50 + 달빛 정원 50 + 한옥 강변 100마리가 안전하게 합류");
        assert_eq!(back.pets[7].wallet.money, 13_579_000);
        assert_eq!(back.pets[150].wallet.deposit, 2_500_000);
        assert_eq!(back.pets[199].wallet.house, 7);
        assert_eq!(back.pets[44].affinity[100], 0.77);
        assert_eq!(back.bus_rides, 12);
        assert_eq!(back.driver_each_wages[3], 30_000);
        // 새 50마리는 로켓 마을 집 앞에 서 있고 지갑·이름이 정상이다.
        for k in 0..COUNT {
            let p = &back.pets[FIRST + k];
            let (dx, dz) = door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz));
            assert_eq!(p.wallet.money, crate::econ::START_MONEY);
            assert_eq!(p.name, PEOPLE[k].0);
        }
        assert_eq!(back.rocket_launches, 0);
        // v5.9.8 — 새 50마리(250~299)는 달빛 정원 마을 현관 앞에 서 있고 지갑·집은 기본값(오두막)이다.
        for k in 0..crate::district::COUNT {
            let p = &back.pets[crate::district::FIRST + k];
            let (dx, dz) = crate::district::door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz));
            assert_eq!(p.wallet.money, crate::econ::START_MONEY);
            assert_eq!(p.wallet.house, 2, "v5.9.6 오두막(2단계) 시작");
            assert_eq!(p.name, crate::district::PEOPLE[k].0);
        }
        // v5.9.18 — 새 100마리(300~399)는 한옥 강변 마을 현관 앞에 서 있고 지갑·집은 기본값(오두막)이다.
        for k in 0..crate::hanok::COUNT {
            let p = &back.pets[crate::hanok::FIRST + k];
            let (dx, dz) = crate::hanok::door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz));
            assert_eq!(p.wallet.money, crate::econ::START_MONEY);
            assert_eq!(p.wallet.house, 2, "오두막(2단계) 시작");
            assert_eq!(p.name, crate::hanok::PEOPLE[k].0);
            assert!(crate::hanok::on_hanok(p.pos[0], p.pos[2]));
        }
        // v18 저장(250마리)을 열면 기존 250마리의 돈·집은 그대로, 새 50마리만 합류한다.
        let mut v18 = World::new();
        v18.pets[7].wallet.money = 7_777_000;
        v18.pets[199].wallet.house = 6;
        v18.pets[249].wallet.money = 2_222_000;
        // v18 은 250마리까지 담는다.
        let b18 = crate::store::encode_world_as(&v18, 18);
        let back18 = crate::store::decode_world(&b18).expect("v18 → 5.9.8");
        assert_eq!(back18.pets.len(), 400);
        assert_eq!(back18.pets[7].wallet.money, 7_777_000);
        assert_eq!(back18.pets[199].wallet.house, 6);
        assert_eq!(back18.pets[249].wallet.money, 2_222_000);
        assert_eq!(back18.pets[250].name, crate::district::PEOPLE[0].0);
        assert_eq!((back18.pets[250].home_x, back18.pets[250].home_z), crate::district::door(0));
        // v19 저장(300마리)을 열면 기존 300마리의 돈·집은 그대로, 한옥 주민 100마리가 새로 합류한다.
        let mut v19 = World::new();
        v19.pets[7].wallet.money = 6_666_000;
        v19.pets[299].wallet.money = 3_333_000;
        let b19 = crate::store::encode_world_as(&v19, 19);
        let back19 = crate::store::decode_world(&b19).expect("v19 → 5.9.18");
        assert_eq!(back19.pets.len(), 400);
        assert_eq!(back19.pets[7].wallet.money, 6_666_000);
        assert_eq!(back19.pets[299].wallet.money, 3_333_000);
        assert_eq!(back19.pets[300].name, crate::hanok::PEOPLE[0].0);
        assert_eq!((back19.pets[300].home_x, back19.pets[300].home_z), crate::hanok::door(0));
        // 새 형식(v20) 왕복도 그대로 — 300~399번 거래 장부 번호도 u16 으로 보존된다.
        back.rocket_launches = 3;
        back.rocket_revenue_total = 300_000_000;
        back.rocket_last_each = 250_000;
        back.rocket_last_day = 2;
        back.pets[249].wallet.money = 44_400_000;
        back.pets[299].wallet.money = 55_500_000;
        back.pets[345].wallet.money = 66_600_000;
        back.deals.push(crate::econ::Deal { seq: 9, clock: 123.0, kind: crate::econ::DealKind::Rocket, who: 345, other: 345, shop: None, item: "한옥 주민 거래".into(), amount: 250_000, balance: 66_600_000 });
        let round = crate::store::decode_world(&crate::store::encode_world(&back)).expect("v20");
        assert_eq!(round.pets.len(), 400);
        assert_eq!(round.rocket_launches, 3);
        assert_eq!(round.rocket_revenue_total, 300_000_000);
        assert_eq!(round.rocket_last_day, 2);
        assert_eq!(round.pets[249].wallet.money, 44_400_000);
        assert_eq!(round.pets[299].wallet.money, 55_500_000);
        assert_eq!(round.pets[345].wallet.money, 66_600_000);
        let d345 = round.deals.iter().find(|d| d.seq == 9).expect("한옥 주민 거래 장부");
        assert_eq!((d345.who, d345.other), (345, 345), "255 넘는 번호도 u16 으로 보존");
        assert_eq!(round.pets[0].wallet.money, back.pets[0].wallet.money);
    }
}
