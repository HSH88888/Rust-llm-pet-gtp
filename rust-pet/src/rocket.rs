//! v5.8.0 — 🚀 로켓 마을: 미래시 동쪽 강 건너 새 부지.
//!
//! * **자율 주민 50명**(번호 200~249) — 기존 200마리 뒤에 붙어 번호를 바꾸지 않는다.
//! * **하루 1회 재사용 로켓 발사·수직 착륙** — 게임 하루(7,200초, 06:00 시작)의 10:00(t=1200)에
//!   카운트다운(50초) → 점화(6초) → 상승(20초) → 상공·우주 연결(8초) → 하강(18초) → 역추진 착륙(4초).
//!   착륙이 끝나는 순간(t=1256) **수익 1억 원 → 250명 전원 완전 동등 균등 배당(1인당 40만 원)**.
//! * **교통 4종** — 외곽 순환열차 연장(로켓마을역) · 유람선(페리) 2척 · 자율주행 4차선 버스 확장(로켓 마을 정류장) ·
//!   평행식 곤돌라(미래시 동쪽 승강장 ↔ 로켓 마을 승강장).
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
    ("나루별", "느긋한 선착장지기", "로켓 마을 선착장지기로 유람선을 맞아요"),
    ("케이블", "활기찬 곤돌라기사", "로켓 마을에서 곤돌라기사로 강을 건너요"),
    ("역마루", "친절한 역무원", "로켓마을역에서 순환열차를 안내해요"),
    ("뱃사공", "대담한 유람선선장", "로켓 마을 유람선을 몰아 강을 건너요"),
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
    ("부두별", "친절한 부두지기", "로켓 마을 선착장 부두를 지켜요"),
    ("강바람", "활기찬 뱃길지기", "로켓 마을 뱃길을 살펴요"),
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

/// 동쪽 강 — 미래시와 로켓 마을 사이를 남북으로 흐른다. `half` 는 반폭.
pub const EAST_RIVER: [(f32, f32); 7] = [
    (1004.0, -380.0),
    (1000.0, -260.0),
    (998.0, -150.0),
    (1000.0, -40.0),
    (1004.0, 60.0),
    (1010.0, 160.0),
    (1016.0, 260.0),
];
pub const EAST_RIVER_HALF: f32 = 14.0;

/// 로켓 마을 대지(둥근 사각형) — 강 동쪽.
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
/// ② 로켓 마을 주거 단지 — 광장 중심과 두 고리(안 30채 · 바깥 20채 = 50채)
pub const VILLAGE_CX: f32 = 1108.0;
pub const VILLAGE_CZ: f32 = 40.0;
pub const VILLAGE_PLAZA_R: f32 = 19.0;
pub const INNER_RING: f32 = 42.0;
pub const OUTER_RING: f32 = 62.0;
pub const INNER_HOUSES: usize = 30;
/// ③ 교통 허브
pub const TRAIN_STATION: (f32, f32) = (1066.0, -212.0);
pub const GONDOLA_MIRAE: (f32, f32) = (934.0, -150.0);
pub const GONDOLA_ROCKET: (f32, f32) = (1056.0, -150.0);
pub const GONDOLA_TOWER_H: f32 = 12.0;
/// 유람선 선착장 — 미래시 강변 선착장 ↔ 로켓 마을 선착장
pub const FERRY_MIRAE_STAND: (f32, f32) = (982.0, 34.0);
pub const FERRY_ROCKET_STAND: (f32, f32) = (1020.0, 136.0);
/// 자율주행 4차선 버스 정류장 (로켓 마을 접근선 큰길가)
pub const BUS_STOP: (f32, f32) = (1122.0, -119.0);
/// 로켓 마을 발사대 광장(주민 관람 자리)
pub const VIEW_DECK: (f32, f32) = (1210.0, -150.0);

/// 로켓 마을 주민 k(0~49)의 집 방위 — 안쪽 고리 30채, 바깥 고리 20채.
pub fn angle(k: usize) -> f32 {
    if k < INNER_HOUSES {
        (k as f32 + 0.5) * TAU / INNER_HOUSES as f32
    } else {
        ((k - INNER_HOUSES) as f32 + 0.5) * TAU / (COUNT - INNER_HOUSES) as f32 + 0.13
    }
}

pub fn ring_radius(k: usize) -> f32 {
    if k < INNER_HOUSES { INNER_RING } else { OUTER_RING }
}

/// 집 k 의 중심과 현관 앞(광장을 바라보는 쪽) 자리.
pub fn home(k: usize) -> (f32, f32) {
    let a = angle(k);
    let r = ring_radius(k);
    (VILLAGE_CX + r * a.sin(), VILLAGE_CZ + r * a.cos())
}

pub fn door(k: usize) -> (f32, f32) {
    let a = angle(k);
    let r = ring_radius(k) - 3.4;
    (VILLAGE_CX + r * a.sin(), VILLAGE_CZ + r * a.cos())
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
/// 발사 수익 — 하루 1억 원을 전원(250명)에게 **완전 동등 균등 배당**(1인당 40만 원).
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

// ---------------------------------------------------------------- 교통 4종

/// 교통 4종 이름 — 스냅샷·시험 공용.
pub const TRANSIT_KINDS: [&str; 4] = ["train", "ferry", "bus", "gondola"];

/// ① 외곽 순환열차 — 로켓마을역 정차 위치(역사·승강장 중심).
pub fn train_station() -> (f32, f32) { TRAIN_STATION }

/// ② 유람선(페리) — 미래시 강변 선착장 ↔ 로켓 마을 선착장을 강물 안으로 왕복한다.
///    `k` = 0·1 두 척(서로 반대 위상). 반환값: (x, z, yaw).
pub fn ferry_pose(clock: f32, k: usize) -> (f32, f32, f32) {
    //水道 안쪽 항로 — 동쪽 강 중심선을 따라 선착장 사이를 오간다.
    let route = |u: f32| -> (f32, f32) {
        // u 0 = 미래시 선착장 쪽(북), 1 = 로켓 마을 선착장 쪽(남)
        let pts = [(1002.0, 44.0), (1002.5, 62.0), (1004.5, 86.0), (1007.0, 112.0), (1009.0, 130.0)];
        let n = pts.len() - 1;
        let f = u.clamp(0.0, 1.0) * n as f32;
        let i = (f.floor() as usize).min(n - 1);
        let w = f - i as f32;
        let a = pts[i];
        let b = pts[i + 1];
        (a.0 + (b.0 - a.0) * w, a.1 + (b.1 - a.1) * w)
    };
    // 한쪽 끝 정박 8초 · 항해 22초 · 반대쪽 정박 8초 · 항해 22초 = 한 주기 60초
    const DWELL: f32 = 8.0;
    const RUN: f32 = 22.0;
    let period = 2.0 * (DWELL + RUN);
    let t = (clock + if k % 2 == 0 { 0.0 } else { period * 0.5 }).rem_euclid(period);
    let (u, dir) = if t < DWELL {
        (0.0, 1.0)
    } else if t < DWELL + RUN {
        ((t - DWELL) / RUN, 1.0)
    } else if t < DWELL + RUN + DWELL {
        (1.0, -1.0)
    } else {
        (1.0 - (t - (DWELL + RUN + DWELL)) / RUN, -1.0)
    };
    let (x, z) = route(u);
    let (nx, nz) = route((u + dir * 0.02).clamp(0.0, 1.0));
    let yaw = if (nx - x).abs() + (nz - z).abs() < 1e-4 {
        if dir > 0.0 { std::f32::consts::PI } else { 0.0 }
    } else {
        (nx - x).atan2(nz - z)
    };
    (x, z, yaw)
}

/// ③ 자율주행 4차선 버스 정류장 — 로켓 마을 접근선.
pub fn bus_stop() -> (f32, f32) { BUS_STOP }

/// ④ 평행식 곤돌라(케이블카) — 미래시 동쪽 승강장 ↔ 로켓 마을 승강장 직결.
///    `k` = 캐빈 번호(4대). 반환값: (x, y, z, yaw). 공중 와이어는 두 줄(평행)이다.
pub const GONDOLA_CABINS: usize = 4;
pub fn gondola_pose(clock: f32, k: usize) -> (f32, f32, f32, f32) {
    let a = GONDOLA_MIRAE;
    let b = GONDOLA_ROCKET;
    // 케이블는 두 줄 — 캐빈이 가는 줄(0)과 오는 줄(1)이 1.6m 나란히 평행하다.
    let lane = if k % 2 == 0 { 1.6 } else { -1.6 };
    let dx = b.0 - a.0;
    let dz = b.1 - a.1;
    let len = (dx * dx + dz * dz).sqrt();
    let (nx, nz) = (-dz / len, dx / len);
    // 왕복 — 0.0 미래시 출발 → 1.0 로켓 마을 → 되돌아온다. 정박 6초 · 편도 24초.
    const DWELL: f32 = 6.0;
    const RUN: f32 = 24.0;
    let period = 2.0 * (DWELL + RUN);
    let phase = (k / 2) as f32 * 0.5; // 같은 줄의 두 캐빈은 반 주기씩 떨어져 있다
    let t = (clock + phase * period + if k % 2 == 0 { 0.0 } else { 0.0 }).rem_euclid(period);
    let (u, dir) = if t < DWELL {
        (0.0, 1.0)
    } else if t < DWELL + RUN {
        ((t - DWELL) / RUN, 1.0)
    } else if t < DWELL + RUN + DWELL {
        (1.0, -1.0)
    } else {
        (1.0 - (t - (DWELL + RUN + DWELL)) / RUN, -1.0)
    };
    let s = u * u * (3.0 - 2.0 * u) * 0.35 + u * 0.65;
    let x = a.0 + dx * s + nx * lane;
    let z = a.1 + dz * s + nz * lane;
    // 와이어 처짐 — 양 끝은 승강장 높이(12m), 가운데는 5m 처진다.
    let sag = (std::f32::consts::PI * s).sin() * 5.0;
    let y = GONDOLA_TOWER_H - sag;
    let yaw = if dir > 0.0 { dx.atan2(dz) } else { (-dx).atan2(-dz) };
    (x, y, z, yaw)
}

/// 지금 시각의 교통 요약 — 스냅샷 `transit.rocket` 에 들어간다.
pub fn transit_summary_json(clock: f32) -> String {
    let ts = train_station();
    let (fx0, fz0, _) = ferry_pose(clock, 0);
    let (fx1, fz1, _) = ferry_pose(clock, 1);
    let (gx, gy, gz, gyaw) = gondola_pose(clock, 0);
    format!(
        "{{\"train\":{{\"station\":\"로켓마을역\",\"x\":{:.1},\"z\":{:.1},\"stops\":4}},\"ferry\":{{\"count\":2,\"docks\":[{{\"name\":\"강변 선착장\",\"x\":{:.1},\"z\":{:.1}}},{{\"name\":\"로켓 마을 선착장\",\"x\":{:.1},\"z\":{:.1}}}],\"boats\":[{{\"x\":{:.2},\"z\":{:.2}}},{{\"x\":{:.2},\"z\":{:.2}}}]}},\"gondola\":{{\"cabins\":{},\"from\":{{\"name\":\"미래시 동쪽 승강장\",\"x\":{:.1},\"z\":{:.1}}},\"to\":{{\"name\":\"로켓 마을 승강장\",\"x\":{:.1},\"z\":{:.1}}},\"lead\":{{\"x\":{:.2},\"y\":{:.2},\"z\":{:.2},\"yaw\":{:.3}}}}},\"busStop\":{{\"name\":\"로켓 마을 정류장\",\"x\":{:.1},\"z\":{:.1},\"speed\":{:.1}}}}}",
        ts.0, ts.1,
        FERRY_MIRAE_STAND.0, FERRY_MIRAE_STAND.1, FERRY_ROCKET_STAND.0, FERRY_ROCKET_STAND.1,
        fx0, fz0, fx1, fz1,
        GONDOLA_CABINS,
        GONDOLA_MIRAE.0, GONDOLA_MIRAE.1, GONDOLA_ROCKET.0, GONDOLA_ROCKET.1,
        gx, gy, gz, gyaw,
        BUS_STOP.0, BUS_STOP.1, crate::world::BUS_SPEED
    )
}

/// 동쪽 강 중심선까지 거리 — 배가 물 위에 있는지 시험한다.
pub fn east_river_distance(x: f32, z: f32) -> f32 {
    let mut best = f32::MAX;
    for i in 0..EAST_RIVER.len() - 1 {
        let (ax, az) = EAST_RIVER[i];
        let (bx, bz) = EAST_RIVER[i + 1];
        let (dx, dz) = (bx - ax, bz - az);
        let l2 = dx * dx + dz * dz;
        let t = (((x - ax) * dx + (z - az) * dz) / l2).clamp(0.0, 1.0);
        let px = ax + dx * t;
        let pz = az + dz * t;
        best = best.min((x - px).hypot(z - pz));
    }
    best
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
        assert_eq!(ACTOR_COUNT, 250);
        assert_eq!(FIRST + COUNT, 250);
        let w = World::new();
        assert_eq!(w.pets.len(), 250);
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
    fn rocket_dividend_is_equal_for_all_250_and_totals_one_hundred_million() {
        let mut w = World::new();
        let each = REVENUE / ACTOR_COUNT as i64;
        assert_eq!(each, 400_000);
        assert_eq!(each * ACTOR_COUNT as i64, 100_000_000, "250 × 40만 = 1억");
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
        assert_eq!(w.rocket_last_each, 400_000);
        let paid: i64 = w.pets.iter().enumerate().map(|(i, p)| p.wallet.money - before[i]).sum();
        assert_eq!(paid, 100_000_000, "250명 전원이 받은 합계 = 정확히 1억");
        for (i, p) in w.pets.iter().enumerate() {
            assert_eq!(p.wallet.money - before[i], 400_000, "{}번은 똑같이 40만 원", i);
        }
        // 250줄 모두 균등 배당 장부에 남는다(같은 종류 rocket).
        let rocket_lines = w.deals.iter().filter(|d| d.kind == crate::econ::DealKind::Rocket).count();
        assert_eq!(rocket_lines, 250);
        assert!(w.deals.iter().filter(|d| d.kind == crate::econ::DealKind::Rocket).all(|d| d.amount == 400_000));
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
        assert_eq!(paid2, 100_000_000, "이튿날도 250명 × 40만 원");
        // 미래시 연구단지 연계 — 정비·충전·연구 힌트·로그.
        assert!(w.log.iter().any(|l| l.text.contains("미래시") && l.text.contains("재정비")), "미래시 역할 연계 로그");
    }

    #[test]
    fn four_transport_links_connect_rocket_village() {
        assert_eq!(TRANSIT_KINDS, ["train", "ferry", "bus", "gondola"]);
        // ① 기차역 — 로켓 마을 땅 안, 강 동쪽.
        let (tx, tz) = train_station();
        assert!(on_rocket_land(tx, tz), "로켓마을역 ({tx},{tz})");
        assert!(tx > LAND_X0 + EAST_RIVER_HALF && east_river_distance(tx, tz) > EAST_RIVER_HALF);
        // ② 유람선 — 두 척이 강물 안에서만 다니고 왕복한다.
        let mut seen_a = (f32::MAX, f32::MIN);
        for k in 0..2 {
            for s in 0..180 {
                let (x, z, yaw) = ferry_pose(s as f32, k);
                let d = east_river_distance(x, z);
                assert!(d < EAST_RIVER_HALF - 2.5, "유람선이 물가로 나갔다: {d}");
                assert!(yaw.is_finite());
                if k == 0 { seen_a = (seen_a.0.min(z), seen_a.1.max(z)); }
            }
        }
        assert!(seen_a.1 - seen_a.0 > 70.0, "유람선이 두 선착장 사이를 오간다");
        // 서로 다른 자리(위상 반대).
        let (a0x, a0z, _) = ferry_pose(30.0, 0);
        let (a1x, a1z, _) = ferry_pose(30.0, 1);
        assert!((a0x - a1x).hypot(a0z - a1z) > 20.0, "두 척이 떨어져 운행");
        // ③ 버스 — 대순환 노선이 로켓 마을 정류장에 닿는다.
        let stop = bus_stop();
        assert!(on_rocket_land(stop.0, stop.1));
        let nearest = crate::world::bus_route_points().iter().map(|p| (p.0 - stop.0).hypot(p.2 - stop.1)).fold(f32::MAX, f32::min);
        assert!(nearest < 16.0, "버스 노선이 로켓 마을 정류장에서 {nearest}m");
        // ④ 곤돌라 — 미래시 동쪽 승강장 ↔ 로켓 마을 승강장 직결, 왕복.
        assert!(on_rocket_land(GONDOLA_ROCKET.0, GONDOLA_ROCKET.1));
        assert!(east_river_distance(GONDOLA_ROCKET.0, GONDOLA_ROCKET.1) > EAST_RIVER_HALF);
        assert!(east_river_distance(GONDOLA_MIRAE.0, GONDOLA_MIRAE.1) > EAST_RIVER_HALF);
        assert!(GONDOLA_MIRAE.0 < 1000.0 && GONDOLA_ROCKET.0 > 1000.0, "강을 사이에 두고 마주 본다");
        let mut xs = (f32::MAX, f32::MIN);
        for s in 0..120 {
            let (x, y, z, yaw) = gondola_pose(s as f32 * 0.6, 0);
            xs = (xs.0.min(x), xs.1.max(x));
            assert!(y >= GONDOLA_TOWER_H - 5.1 && y <= GONDOLA_TOWER_H + 0.01, "와이어 높이 {y}");
            assert!(yaw.is_finite() && z.is_finite());
        }
        assert!(xs.0 < GONDOLA_MIRAE.0 + 3.0 && xs.1 > GONDOLA_ROCKET.0 - 3.0, "미래시 ↔ 로켓 마을 왕복");
        let j = transit_summary_json(1234.0);
        for key in ["\"train\"", "\"ferry\"", "\"gondola\"", "\"busStop\""] { assert!(j.contains(key), "{key}"); }
    }

    #[test]
    fn v16_save_migrates_to_250_preserving_all_200_assets_and_state() {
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
        let mut back = crate::store::decode_world(&bytes).expect("v16 → v5.8.0");
        assert_eq!(back.pets.len(), 250, "신규 50마리가 안전하게 합류");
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
        // 새 형식(v17) 왕복도 그대로.
        back.rocket_launches = 3;
        back.rocket_revenue_total = 300_000_000;
        back.rocket_last_each = 400_000;
        back.rocket_last_day = 2;
        back.pets[249].wallet.money = 44_400_000;
        let round = crate::store::decode_world(&crate::store::encode_world(&back)).expect("v17");
        assert_eq!(round.pets.len(), 250);
        assert_eq!(round.rocket_launches, 3);
        assert_eq!(round.rocket_revenue_total, 300_000_000);
        assert_eq!(round.rocket_last_day, 2);
        assert_eq!(round.pets[249].wallet.money, 44_400_000);
        assert_eq!(round.pets[0].wallet.money, back.pets[0].wallet.money);
    }
}
