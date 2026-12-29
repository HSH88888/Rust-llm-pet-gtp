// Shared coordinates with mirae.js. Children are dependants, outside the adult
// wallet and actor index space, so old IDs never change.
#[derive(Clone,Copy,Default)]
pub struct Family {
    pub visits:u8,
    pub born:f32,
    pub reaction:u8,
    pub mix:[f32;6],
}
fn city_resident(i:usize)->bool { (44..56).contains(&i) || i>=100 }
type Point=(f32,f32);
// Stops follow gaps between front doors on the park walk in mirae.js.
const STOP_ANGLES:[f32;4]=[1.,3.,6.,9.];
#[derive(Clone,Copy,Default,PartialEq,Debug)]
enum Outing { #[default] Decide, Walk, Charge, Shop, Play, Social, Home, Park }
#[derive(Clone,Copy,Default)]
struct Choice {
    goal:Outing,
    point:Point,
    until:f32,
    arrived:bool,
    park_leg:u8,
}
fn walk_lane(i:usize)->f32 { (i%10) as f32*0.22-0.99 }

// ---------------------------------------------------------------- v5.6.0 24시간 대순환 버스 · 주간/야간 교대 · 야간수당
// (v5.5.0 무상교통 · 차고지 · 버스 기사 4명의 왕복 운행을 대순환 노선으로 교체)

/// 주간조 버스 기사 4명 — 해솔 2명(56·57) · 미래시 2명(112·113). 06:00~22:00(게임 16시간) 근무.
pub const BUS_DRIVERS: [usize; 4] = [56, 57, 112, 113];
/// v5.6.0 — 야간조 버스 기사 4명 — 해솔 2명(54·55) · 미래시 2명(114·115). 22:00~06:00(게임 8시간) 근무, 야간수당 +50%.
/// 8명 모두 일반 주민이며 경주·그랑프리·무료 나들이 대상에서 빠진다.
pub const BUS_NIGHT_DRIVERS: [usize; 4] = [54, 55, 114, 115];
/// 버스 4대 이름 — 0·1 시계 방향, 2·3 반시계 방향. 24시간 대순환(해솔 ↔ 미래시)을 돈다.
pub fn bus_name(k: usize) -> &'static str {
    ["해솔 1호 · 대순환", "미래 1호 · 대순환", "해솔 2호 · 대순환", "미래 2호 · 대순환"][k.min(3)]
}
/// 버스 차고지 기준점 — mirae.js 의 해솔·미래 버스 차고지와 같은 좌표(차고지는 24시간 운행 중에도 그대로 남는다).
pub const HAESOL_DEPOT: Point = (206.0, -128.0);
pub const MIRAE_DEPOT: Point = (516.0, -128.0);
/// 버스별 차고지 베이 — 같은 도시 차고지의 두 칸(mirae.js DEPOT_SLOTS 와 1:1).
pub fn depot_slot(k: usize) -> Point {
    match k { 0 => (206.0, -128.0), 2 => (206.0, -131.4), 1 => (516.0, -128.0), _ => (516.0, -131.4) }
}
/// 다리 좌표 — mirae.js 의 bridges() 와 같다(해솔 끝 240 · 미래 끝 500, 큰다리 z=-110 · 작은다리 z=-50).
const BRIDGE_X0: f32 = 240.0;
const BRIDGE_X1: f32 = 500.0;
fn bridge_deck(x: f32, high: bool) -> f32 {
    let u = ((x - 240.0).min(500.0 - x) - 15.0) / 60.0;
    let u = u.clamp(0.0, 1.0);
    let base = if high { 2.8 } else { 0.74 };
    base + (9.0 - base) * u * u * (3.0 - 2.0 * u)
}

// ---- 대순환 노선 — 사용자가 그린 빨간 큰 고리(해솔 외곽 → 큰다리 → 미래시 서쪽·북쪽 → 연구단지 바깥 → 새봄마을 감싸는 남쪽 굽이 → 작은다리 → 해솔 외곽)
/// 대순환 노선 중심선 제어점 (x, y, z) — v5.7.2: 해솔마을 외곽을 완만한 곡선으로 한 바퀴 돌아 큰다리(z=-110)로 미래시에 건너가
/// 미래시 서쪽(유선형으로 휘어 오름) → 위쪽 5개 마을 바깥(북쪽) → 5개 연구단지(882,-110 중심 반지름 58m)를 바깥으로 감싸 돌고
/// → 동쪽 → 아래쪽 5개 마을 바깥 → 새봄마을(713,108)을 반지름 46m 로 감싸는 남쪽 굽이 → 작은다리(z=-50)로 해솔마을에 돌아온다.
/// 중앙공원 밴드(x 550..832, z -157..-64)는 보행자 전용 대공원이라 노선이 들어가지 않는다(mirae.js centralPark).
/// 다리 위 y 는 bridge_deck() 값, 램프는 직선(큰다리 미래 끝 4.4m 간격)과 곡선 필렛(작은다리 미래 끝), 땅 위는 0.17(버스 바퀴가 닿는 노면 높이).
/// v5.9.4 — 미래시 쪽 두 다리 진입부를 원호 필렛(R 14.25 · 13.5)으로 외곽 도로에 접선 합류, 서쪽 빈 도로의 솟음(0.22~0.52)을 지면으로.
/// 버스는 이 중심선에서 진행 방향 오른쪽으로 BUS_LANE_OFFSET(1.7m) 만큼 비켜 달린다(bus_pose).
pub const BUS_ROUTE_WP: [(f32, f32, f32); 386] = [
    (-110.00, 0.17, 0.00), (-110.20, 0.17, -9.00), (-110.10, 0.17, -18.00), (-109.50, 0.17, -27.00), (-108.70, 0.17, -35.90),
    (-107.30, 0.17, -44.80), (-104.00, 0.17, -53.10), (-99.40, 0.17, -60.90), (-94.20, 0.17, -68.20), (-89.00, 0.17, -75.60),
    (-84.00, 0.17, -83.10), (-79.50, 0.17, -90.90), (-75.50, 0.17, -98.90), (-70.80, 0.17, -106.50), (-63.90, 0.17, -112.30),
    (-56.60, 0.17, -117.60), (-48.80, 0.17, -122.10), (-40.70, 0.17, -125.90), (-32.30, 0.17, -129.10), (-23.60, 0.17, -131.30),
    (-14.70, 0.17, -132.80), (-5.70, 0.17, -133.80), (3.30, 0.17, -134.30), (12.30, 0.17, -134.30), (21.20, 0.17, -133.80),
    (30.20, 0.17, -132.70), (39.00, 0.17, -130.90), (47.80, 0.17, -128.90), (56.40, 0.17, -126.40), (64.60, 0.17, -122.70),
    (72.60, 0.17, -118.50), (81.20, 0.17, -116.30), (89.90, 0.17, -118.50), (97.90, 0.17, -122.50), (106.10, 0.17, -126.10),
    (114.90, 0.17, -127.80), (123.90, 0.17, -128.00), (132.80, 0.17, -126.70), (141.70, 0.17, -125.20), (150.50, 0.17, -123.50),
    (159.30, 0.17, -121.60), (168.10, 0.17, -119.50), (176.80, 0.17, -117.50), (185.70, 0.17, -116.00), (194.40, 0.17, -113.60),
    (203.10, 0.17, -111.60), (212.00, 0.17, -110.00), (216.00, 0.55, -110.00), (220.00, 0.92, -110.00), (224.00, 1.30, -110.00),
    (228.00, 1.67, -110.00), (232.00, 2.05, -110.00), (236.00, 2.42, -110.00), (240.00, 2.80, -110.00), (247.00, 2.80, -110.00),
    (253.00, 2.80, -110.00), (259.00, 2.88, -110.00), (265.00, 3.26, -110.00), (271.00, 3.89, -110.00), (277.00, 4.69, -110.00),
    (283.00, 5.59, -110.00), (289.00, 6.52, -110.00), (295.00, 7.39, -110.00), (301.00, 8.14, -110.00), (307.00, 8.70, -110.00),
    (313.00, 8.98, -110.00), (318.00, 9.00, -110.00), (330.00, 9.00, -110.00), (345.00, 9.00, -110.00), (360.00, 9.00, -110.00),
    (375.00, 9.00, -110.00), (390.00, 9.00, -110.00), (405.00, 9.00, -110.00), (415.00, 9.00, -110.00), (422.00, 9.00, -110.00),
    (427.00, 8.98, -110.00), (432.00, 8.77, -110.00), (437.00, 8.36, -110.00), (442.00, 7.79, -110.00), (447.00, 7.11, -110.00),
    (452.00, 6.36, -110.00), (457.00, 5.59, -110.00), (462.00, 4.83, -110.00), (467.00, 4.14, -110.00), (472.00, 3.55, -110.00),
    (477.00, 3.10, -110.00), (482.00, 2.85, -110.00), (487.00, 2.80, -110.00), (492.00, 2.80, -110.00), (496.00, 2.80, -110.00),
    (500.00, 2.80, -110.00), (506.11, 2.27, -110.00), (512.22, 1.75, -110.00), (518.33, 1.22, -110.00), (524.43, 0.70, -110.00),
    (530.54, 0.17, -110.00), (535.49, 0.17, -110.89), (539.82, 0.17, -113.43), (543.00, 0.17, -117.33), (544.62, 0.17, -122.08),
    (544.50, 0.17, -127.10), (542.70, 0.17, -135.90), (538.50, 0.17, -143.80), (533.10, 0.17, -150.90), (526.70, 0.17, -157.30),
    (520.20, 0.17, -163.50), (514.60, 0.17, -170.50), (510.90, 0.17, -178.70), (508.80, 0.17, -187.40), (507.60, 0.17, -196.30),
    (506.90, 0.17, -205.20), (506.60, 0.17, -214.20), (506.30, 0.17, -223.20), (506.60, 0.17, -232.20), (508.70, 0.17, -240.90),
    (513.00, 0.17, -248.80), (519.50, 0.17, -254.90), (527.40, 0.17, -259.20), (536.10, 0.17, -261.50), (544.90, 0.17, -262.90),
    (553.90, 0.17, -263.70), (562.90, 0.17, -264.10), (571.90, 0.17, -264.20), (580.90, 0.17, -264.10), (589.80, 0.17, -263.90),
    (598.80, 0.17, -263.50), (607.80, 0.17, -263.10), (616.80, 0.17, -262.70), (625.70, 0.17, -262.10), (634.70, 0.17, -261.60),
    (643.70, 0.17, -260.90), (652.60, 0.17, -260.20), (661.60, 0.17, -259.50), (670.60, 0.17, -258.90), (679.50, 0.17, -258.20),
    (688.50, 0.17, -257.60), (697.50, 0.17, -257.00), (706.40, 0.17, -256.40), (715.40, 0.17, -255.90), (724.40, 0.17, -255.40),
    (733.40, 0.17, -254.90), (742.30, 0.17, -254.50), (751.30, 0.17, -254.10), (760.30, 0.17, -253.70), (769.30, 0.17, -253.40),
    (778.30, 0.17, -253.10), (787.20, 0.17, -252.90), (796.20, 0.17, -252.50), (805.20, 0.17, -252.20), (814.20, 0.17, -251.70),
    (823.10, 0.17, -251.10), (832.10, 0.17, -250.30), (840.90, 0.17, -248.50), (849.00, 0.17, -244.60), (857.00, 0.17, -240.60),
    (865.00, 0.17, -236.50), (872.90, 0.17, -232.10), (880.70, 0.17, -227.60), (888.50, 0.17, -223.30), (896.20, 0.17, -218.50),
    (903.30, 0.17, -213.10), (910.20, 0.17, -207.40), (916.80, 0.17, -201.30), (923.50, 0.17, -195.20), (928.60, 0.17, -187.90),
    (934.10, 0.17, -180.90), (940.80, 0.17, -175.00), (946.50, 0.17, -168.10), (950.80, 0.17, -160.20), (954.00, 0.17, -151.80),
    (956.70, 0.17, -143.30), (960.10, 0.17, -134.90), (964.70, 0.17, -127.20), (968.70, 0.17, -119.20), (972.50, 0.17, -114.50),
    (977.00, 0.17, -112.00), (984.00, 0.17, -111.00), (994.00, 0.17, -110.50), (1008.00, 0.17, -110.50), (1026.00, 0.17, -110.50),
    (1046.00, 0.17, -110.50), (1066.00, 0.17, -111.00), (1084.00, 0.17, -113.00), (1100.00, 0.17, -115.50), (1114.00, 0.17, -116.00),
    (1126.00, 0.17, -113.00), (1134.00, 0.17, -106.00), (1137.00, 0.17, -97.00), (1133.00, 0.17, -89.00), (1122.00, 0.17, -85.50),
    (1108.00, 0.17, -85.50), (1092.00, 0.17, -87.00), (1074.00, 0.17, -90.00), (1054.00, 0.17, -92.50), (1032.00, 0.17, -94.00),
    (1012.00, 0.17, -94.50), (996.00, 0.17, -94.30), (984.00, 0.17, -93.50), (976.50, 0.17, -90.50), (972.00, 0.17, -85.50),
    (969.80, 0.17, -79.00), (967.50, 0.17, -72.00), (966.40, 0.17, -66.40), (963.30, 0.17, -58.00), (958.10, 0.17, -50.70),
    (951.70, 0.17, -44.40), (944.70, 0.17, -38.70), (937.40, 0.17, -33.50), (929.90, 0.17, -28.60), (922.00, 0.17, -24.20),
    (914.00, 0.17, -20.20), (905.70, 0.17, -16.70), (897.20, 0.17, -13.80), (888.50, 0.17, -11.90), (879.50, 0.17, -11.10),
    (870.60, 0.17, -11.40), (862.00, 0.17, -8.70), (855.40, 0.17, -2.80), (852.40, 0.17, 5.60), (851.50, 0.17, 14.50),
    (850.70, 0.17, 23.20), (847.60, 0.17, 31.70), (844.30, 0.17, 40.00), (840.30, 0.17, 48.10), (835.40, 0.17, 55.60),
    (830.00, 0.17, 62.80), (824.20, 0.17, 69.60), (818.20, 0.17, 76.30), (811.80, 0.17, 82.60), (805.20, 0.17, 88.70),
    (798.50, 0.17, 94.70), (791.60, 0.17, 100.50), (784.50, 0.17, 106.00), (777.10, 0.17, 111.10), (769.80, 0.17, 116.40),
    (762.80, 0.17, 122.00), (756.20, 0.17, 128.20), (750.50, 0.17, 135.10), (744.40, 0.17, 141.60), (737.20, 0.17, 147.10),
    (729.20, 0.17, 151.00), (720.50, 0.17, 153.40), (711.60, 0.17, 154.00), (702.70, 0.17, 152.80), (694.20, 0.17, 149.90),
    (686.40, 0.17, 145.50), (679.60, 0.17, 139.70), (674.10, 0.17, 132.50), (670.00, 0.17, 124.50), (667.70, 0.17, 115.90),
    (667.00, 0.17, 106.90), (667.60, 0.17, 98.00), (666.70, 0.17, 89.10), (664.40, 0.17, 80.40), (661.10, 0.17, 72.00),
    (656.70, 0.17, 64.20), (650.60, 0.17, 57.70), (642.90, 0.17, 53.00), (634.40, 0.17, 50.30), (625.60, 0.17, 51.40),
    (616.90, 0.17, 53.10), (608.00, 0.17, 52.00), (599.20, 0.17, 50.00), (591.60, 0.17, 45.30), (585.10, 0.17, 39.10),
    (578.90, 0.17, 32.60), (573.60, 0.17, 25.40), (569.30, 0.17, 17.50), (565.60, 0.17, 9.30), (559.10, 0.17, 3.20),
    (550.20, 0.17, 2.20), (541.30, 0.17, 1.40), (532.80, 0.17, -1.60), (525.40, 0.17, -6.60), (519.30, 0.17, -13.20),
    (515.40, 0.17, -21.20), (513.00, 0.17, -30.00), (513.50, 0.17, -36.50), (512.84, 0.28, -40.67), (510.92, 0.40, -44.44),
    (507.94, 0.51, -47.42), (504.17, 0.63, -49.34), (500.00, 0.74, -50.00), (492.00, 0.74, -50.00), (487.00, 0.74, -50.00),
    (482.00, 0.80, -50.00), (477.00, 1.14, -50.00), (472.00, 1.74, -50.00), (467.00, 2.52, -50.00), (462.00, 3.45, -50.00),
    (457.00, 4.46, -50.00), (452.00, 5.49, -50.00), (447.00, 6.48, -50.00), (442.00, 7.39, -50.00), (437.00, 8.14, -50.00),
    (432.00, 8.69, -50.00), (427.00, 8.97, -50.00), (422.00, 9.00, -50.00), (415.00, 9.00, -50.00), (405.00, 9.00, -50.00),
    (390.00, 9.00, -50.00), (375.00, 9.00, -50.00), (360.00, 9.00, -50.00), (345.00, 9.00, -50.00), (330.00, 9.00, -50.00),
    (318.00, 9.00, -50.00), (313.00, 8.97, -50.00), (307.00, 8.60, -50.00), (301.00, 7.86, -50.00), (295.00, 6.86, -50.00),
    (289.00, 5.69, -50.00), (283.00, 4.46, -50.00), (277.00, 3.26, -50.00), (271.00, 2.19, -50.00), (265.00, 1.35, -50.00),
    (259.00, 0.84, -50.00), (253.00, 0.74, -50.00), (247.00, 0.74, -50.00), (243.00, 0.74, -50.00), (240.00, 0.74, -50.00),
    (236.00, 0.60, -50.00), (232.00, 0.46, -50.00), (228.00, 0.31, -50.00), (224.00, 0.17, -50.00), (215.80, 0.17, -46.80),
    (211.90, 0.17, -38.80), (216.60, 0.17, -31.20), (221.00, 0.17, -23.30), (223.30, 0.17, -14.60), (223.40, 0.17, -5.60),
    (221.10, 0.17, 3.20), (216.80, 0.17, 11.10), (211.30, 0.17, 18.30), (211.90, 0.17, 26.80), (217.90, 0.17, 33.60),
    (219.50, 0.17, 42.30), (219.20, 0.17, 51.40), (218.80, 0.17, 60.40), (218.60, 0.17, 69.40), (217.10, 0.17, 78.30),
    (214.10, 0.17, 86.90), (209.10, 0.17, 94.40), (202.50, 0.17, 100.60), (195.20, 0.17, 105.90), (187.30, 0.17, 110.30),
    (178.90, 0.17, 113.40), (170.10, 0.17, 115.60), (161.10, 0.17, 116.90), (152.10, 0.17, 117.70), (143.10, 0.17, 118.30),
    (134.00, 0.17, 118.60), (125.00, 0.17, 118.80), (115.90, 0.17, 118.80), (106.90, 0.17, 118.60), (97.90, 0.17, 118.20),
    (88.80, 0.17, 117.90), (79.80, 0.17, 117.60), (70.70, 0.17, 117.20), (61.70, 0.17, 116.90), (52.70, 0.17, 116.60),
    (43.60, 0.17, 116.30), (34.60, 0.17, 115.90), (25.50, 0.17, 115.40), (16.50, 0.17, 114.70), (7.50, 0.17, 114.00),
    (-1.50, 0.17, 113.10), (-10.50, 0.17, 112.20), (-19.50, 0.17, 111.10), (-28.40, 0.17, 109.90), (-37.40, 0.17, 108.50),
    (-46.30, 0.17, 106.90), (-55.10, 0.17, 105.00), (-63.90, 0.17, 102.80), (-72.50, 0.17, 100.10), (-81.00, 0.17, 96.90),
    (-89.20, 0.17, 93.10), (-97.00, 0.17, 88.50), (-103.90, 0.17, 82.60), (-110.10, 0.17, 76.10), (-114.00, 0.17, 68.00),
    (-114.20, 0.17, 59.00), (-113.30, 0.17, 50.00), (-111.90, 0.17, 41.10), (-110.80, 0.17, 32.10), (-110.20, 0.17, 23.00),
    (-110.00, 0.17, 14.00),
];
/// 대순환 버스 4대 — 0·1 시계 방향(+), 2·3 반시계 방향(−). 24시간 쉬지 않는다.
pub const BUS_COUNT: usize = 4;
/// 버스 순항 속도(m/s) — 한 바퀴 3,062m 를 약 9.3분에 돈다(하루 약 12.9바퀴).
pub const BUS_SPEED: f32 = 15.0;
/// 버스별 출발 위상(한 바퀴 기준) — 시계 방향 두 대는 반 바퀴, 반시계 방향 두 대는 1/4·3/4 지점에서 출발해 네 대가 고르게 퍼진다.
pub const BUS_PHASE: [f32; 4] = [0.0, 0.5, 0.25, 0.75];

/// 버스 k 의 진행 방향(+1 시계 · −1 반시계).
pub fn bus_dir(k: usize) -> f32 { if k < 2 { 1.0 } else { -1.0 } }

/// 대순환 노선의 촘촘한 표본(닫힌 Catmull-Rom, 구간마다 10표본)과 누적 거리 — 러스트와 JS(mirae.js)가 같은 식을 쓴다.
struct BusRoute {
    pts: Vec<(f32, f32, f32)>,
    cum: Vec<f32>,
    len: f32,
}
fn bus_route() -> &'static BusRoute {
    static ROUTE: std::sync::OnceLock<BusRoute> = std::sync::OnceLock::new();
    ROUTE.get_or_init(|| {
        const SEG: usize = 10;
        let n = BUS_ROUTE_WP.len();
        let mut pts = Vec::with_capacity(n * SEG);
        for i in 0..n {
            let p0 = BUS_ROUTE_WP[(i + n - 1) % n];
            let p1 = BUS_ROUTE_WP[i];
            let p2 = BUS_ROUTE_WP[(i + 1) % n];
            let p3 = BUS_ROUTE_WP[(i + 2) % n];
            for k in 0..SEG {
                let t = k as f32 / SEG as f32;
                let t2 = t * t;
                let t3 = t2 * t;
                let f = |a: f32, b: f32, c: f32, d: f32| {
                    0.5 * ((2.0 * b) + (-a + c) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2
                        + (-a + 3.0 * b - 3.0 * c + d) * t3)
                };
                pts.push((
                    f(p0.0, p1.0, p2.0, p3.0),
                    f(p0.1, p1.1, p2.1, p3.1),
                    f(p0.2, p1.2, p2.2, p3.2),
                ));
            }
        }
        let mut cum = Vec::with_capacity(pts.len() + 1);
        cum.push(0.0);
        for i in 0..pts.len() {
            let a = pts[i];
            let b = pts[(i + 1) % pts.len()];
            let d = ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2) + (a.2 - b.2).powi(2)).sqrt();
            cum.push(cum[i] + d);
        }
        let len = *cum.last().unwrap();
        BusRoute { pts, cum, len }
    })
}
impl BusRoute {
    /// 노선 거리 s(0..한 바퀴)에서의 (x, y, z).
    fn at(&self, s: f32) -> (f32, f32, f32) {
        let s = s.rem_euclid(self.len);
        let i = match self.cum.binary_search_by(|c| c.partial_cmp(&s).unwrap_or(std::cmp::Ordering::Less)) {
            Ok(i) => i.min(self.pts.len() - 1),
            Err(i) => i.saturating_sub(1),
        };
        let seg = (self.cum[i + 1] - self.cum[i]).max(1e-4);
        let f = (s - self.cum[i]) / seg;
        let a = self.pts[i];
        let b = self.pts[(i + 1) % self.pts.len()];
        (a.0 + (b.0 - a.0) * f, a.1 + (b.1 - a.1) * f, a.2 + (b.2 - a.2) * f)
    }
}
/// 대순환 노선 한 바퀴 길이(m).
pub fn bus_route_len() -> f32 { bus_route().len }
/// 대순환 노선 표본 점들 — 시험·검증용(v5.8.0 로켓 마을 정류장 연결 확인).
pub fn bus_route_points() -> &'static [(f32, f32, f32)] { &bus_route().pts }
/// 버스 k 가 지금까지 달린 거리(한 바퀴 기준 누적, clock 이 흐르면 늘어난다).
pub fn bus_travel(k: usize, clock: f32) -> f64 {
    let l = bus_route().len as f64;
    BUS_SPEED as f64 * clock as f64 + BUS_PHASE[k.min(3)] as f64 * l
}
/// 버스 k 의 현재 노선 거리 s(0..L) — 시계 방향은 그대로, 반시계 방향은 거꾸로.
pub fn bus_s(k: usize, clock: f32) -> f32 {
    let l = bus_route().len as f64;
    let e = (bus_travel(k, clock).rem_euclid(l)) as f32;
    if bus_dir(k) < 0.0 { (bus_route().len - e).rem_euclid(bus_route().len) } else { e }
}
/// 버스 k 가 완주한 누적 바퀴 수(운행 횟수 집계용).
pub fn bus_laps(k: usize, clock: f32) -> i64 { (bus_travel(k, clock) / bus_route().len as f64).floor() as i64 }

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BusPose {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub yaw: f32,
    /// 24시간 운행 — 언제나 달린다(교대 준비 시간에도 멈추지 않는다).
    pub service: bool,
    /// 차고지 주차는 없다(24시간 연속 운행).
    pub parked: bool,
    /// v5.7.0 — 로봇 기사 없이 🤖 자율주행 중인가(기사 교대 준비 30분).
    pub autonomous: bool,
}
/// v5.7.2 — 외곽 순환 도로는 왕복 2차선 = 편도 2차선(총 4차선)이다. 노면 반폭 6.5m · 차선 3.05m(mirae.js ROAD_HALF·LANE_W).
pub const BUS_ROAD_HALF: f32 = 6.5;
pub const BUS_LANE_W: f32 = 3.05;
/// 셔틀은 중앙선에서 진행 방향 **오른쪽** 편도 첫 차선의 가운데(1.7m)로 달린다 — 시계·반시계가 마주쳐도 서로 반대 차선이라 정면충돌이 없다.
pub const BUS_LANE_OFFSET: f32 = 1.7;

/// 버스 k 의 지금 자리 — 24시간 대순환 노선 위를 쉬지 않고 돈다.
/// 중심선 점에서 진행 방향 오른쪽(-hz, hx)으로 BUS_LANE_OFFSET 만큼 비켜 선다(우측통행, mirae.js busPoseAt 과 1:1).
pub fn bus_pose(k: usize, clock: f32) -> BusPose {
    let k = k.min(3);
    let r = bus_route();
    let s = bus_s(k, clock);
    let a = r.at(s);
    let b = r.at(s + bus_dir(k) * 0.45);
    let (dx, dz) = (b.0 - a.0, b.2 - a.2);
    let l = (dx * dx + dz * dz).sqrt().max(1e-4);
    let (hx, hz) = (dx / l, dz / l);
    let yaw = (-dz).atan2(dx);
    BusPose {
        x: a.0 - hz * BUS_LANE_OFFSET,
        y: a.1,
        z: a.2 + hx * BUS_LANE_OFFSET,
        yaw,
        service: true,
        parked: false,
        autonomous: bus_shift_is_handover_gap(clock),
    }
}

/// 버스 기사인가(주간조 4명 + 야간조 4명).
pub fn is_bus_driver(i: usize) -> bool { BUS_DRIVERS.contains(&i) || BUS_NIGHT_DRIVERS.contains(&i) }
/// 이 로봇이 맡은 버스 번호(주간조·야간조 모두 0..3).
pub fn driver_bus_of(i: usize) -> Option<usize> {
    BUS_DRIVERS.iter().position(|&d| d == i).or_else(|| BUS_NIGHT_DRIVERS.iter().position(|&d| d == i))
}
/// 기사 개인 번호(0~3 주간조 · 4~7 야간조) — 개인별 급여 배열 인덱스.
pub fn driver_slot(i: usize) -> Option<usize> {
    BUS_DRIVERS.iter().position(|&d| d == i).or_else(|| BUS_NIGHT_DRIVERS.iter().position(|&d| d == i).map(|k| k + 4))
}
/// 그 시각의 근무조 — 06:00~22:00 은 주간조, 22:00~06:00 은 야간조.
/// v5.9.11 — 🌙 밤 산책용 결정적 해시 난수(0..1) — 공용 rocket_rng 를 건드리지 않아 낮의 경제·순서가 그대로다.
pub(crate) fn night_hash(i: usize, salt: u32, now: f32) -> f32 {
    let mut x = (i as u32).wrapping_mul(0x9E37_79B1)
        ^ salt.wrapping_mul(0x85EB_CA6B)
        ^ ((now * 100.0) as u32).wrapping_mul(0x27D4_EB2D);
    x ^= x >> 15; x = x.wrapping_mul(0x2C1B_3C6D);
    x ^= x >> 12; x = x.wrapping_mul(0x297A_2D39);
    x ^= x >> 15;
    (x & 0x00FF_FFFF) as f32 / 16_777_216.0
}

pub fn bus_shift_is_night(clock: f32) -> bool { clock.rem_euclid(7200.0) >= 4800.0 }
/// v5.7.0 — 기사 교대 준비(🤖 자율주행) 시간 — 게임 30분(150초).
/// 주간조는 21:30~22:00, 야간조는 05:30~06:00 에 자리를 비운다. 그동안 버스에는 로봇 기사가 없고
/// 버스가 스스로(자율주행) 같은 속도로 대순환 노선을 돈다. 기사 급여는 이 시간에 지급되지 않는다.
pub const BUS_HANDOVER_SECONDS: f32 = 150.0;
/// 지금이 기사 교대 준비(자율주행) 시간인가.
pub fn bus_shift_is_handover_gap(clock: f32) -> bool {
    let t = clock.rem_euclid(7200.0);
    (t >= 4800.0 - BUS_HANDOVER_SECONDS && t < 4800.0) || t >= 7200.0 - BUS_HANDOVER_SECONDS
}
/// 지금 버스에 로봇 기사가 없어 자율주행으로 도는 시각인가.
pub fn bus_is_autonomous(clock: f32) -> bool { bus_shift_is_handover_gap(clock) }
/// 지금 그 버스를 맡은 근무조 기사(0..3) — 교대 준비 시간에는 버스에 타고 있지 않다.
pub fn bus_driver_on_duty(k: usize, clock: f32) -> usize {
    let k = k.min(3);
    if bus_shift_is_night(clock) { BUS_NIGHT_DRIVERS[k] } else { BUS_DRIVERS[k] }
}
/// 이 로봇이 지금 버스를 몰고 있는가(근무조이고 교대 준비 시간이 아닐 때).
pub fn driver_on_duty(i: usize, clock: f32) -> bool {
    if bus_shift_is_handover_gap(clock) { return false; }
    let night = bus_shift_is_night(clock);
    if night { BUS_NIGHT_DRIVERS.contains(&i) } else { BUS_DRIVERS.contains(&i) }
}
impl World {
    /// 이 로봇이 지금 버스를 몰고 있는가(근무조인 기사, 교대 준비 시간에는 아니다).
    pub fn driving_bus(&self, i: usize) -> bool {
        driver_on_duty(i, self.clock)
    }
    /// v5.7.0 — 버스 k 가 지금 로봇 기사 없이 🤖 자율주행 중인가.
    /// 기사 교대 준비 시간이거나, 근무조 기사 자리가 없는 세계(옛 저장·축소 세계)면 자율주행이다.
    pub fn bus_autonomous(&self, k: usize) -> bool {
        let i = bus_driver_on_duty(k, self.clock);
        bus_shift_is_handover_gap(self.clock) || i >= self.pets.len()
    }
    /// 지금 버스 k 에 타고 있는 로봇 기사 — 없으면 None(자율주행).
    pub fn bus_driver_aboard(&self, k: usize) -> Option<usize> {
        if self.bus_autonomous(k) { None } else { Some(bus_driver_on_duty(k, self.clock)) }
    }
}

impl World {
    fn choose_outing(&mut self,i:usize)->Choice {
        let p=&self.pets[i];
        let (cx,cz)=crate::east::center(crate::east::district(i-33));
        let r=self.rng.f32();
        let wants_savings=p.wallet.money < econ::RESERVE+p.wallet.next_gear_cost().unwrap_or(0);
        let games=0.09+0.27*econ::race_urge(p.key)+0.08*p.mind.effect(crate::mind::CREATE)+if wants_savings {0.15}else{0.};
        let social=0.12+0.19*econ::cafe_urge(p.key);
        let shop=0.04+0.075*econ::shop_urge(p.key);
        let goal=if p.stay_until>self.clock || p.energy<0.14 || (self.night() && self.rng.f32()<0.15*econ::home_urge(p.key)) {
            Outing::Home
        } else if p.energy<0.43 {
            Outing::Charge
        } else if solo_mood(dominant(&p.mood)) && r<0.45 {
            Outing::Home
        } else if p.energy>0.56 && self.rng.f32()<0.14 {
            return Choice {goal:Outing::Park, point:(cx+walk_lane(i),cz+(-110.-cz).signum()*18.5), ..Choice::default()};
        } else if r<games && self.clock>=p.job_ready {
            Outing::Play
        } else if r<games+social {
            Outing::Social
        } else if r<games+social+shop && self.clock>=p.shop_ready && p.wallet.money>econ::RESERVE+10000 {
            Outing::Shop
        } else {Outing::Walk};
        let index=match goal {Outing::Charge=>0,Outing::Shop=>1,Outing::Play=>2,_=>3};
        let mut a=STOP_ANGLES[index]*std::f32::consts::TAU/10.+self.rng.range(-0.087,0.087);
        if goal==Outing::Walk { a=self.rng.range(0.,std::f32::consts::TAU); }
        if goal==Outing::Social {
            // Visit a friend staying in this park, or meet someone at the communal table.
            let mut best=0.2;
            for other in i/10*10..i/10*10+10 {
                if i==other || !city_resident(other) {continue;}
                let friend=&self.pets[other];
                let (x,z)=(friend.pos[0]-cx,friend.pos[2]-cz);
                if !friend.at_home && x.hypot(z)<20. && p.affinity[other]>best {
                    best=p.affinity[other];a=x.atan2(z)+0.045;
                }
            }
        }
        let radius=self.rng.range(17.9,18.88);
        let point=if goal==Outing::Home {(p.home_x,p.home_z)}else{(cx+radius*a.sin(),cz+radius*a.cos())};
        Choice {goal,point,..Choice::default()}
    }

    fn local_life(&mut self,i:usize,dt:f32){
        if self.talking(i) {return;}
        let now=self.clock;

        if self.pets[i].at_home {
            let p=&mut self.pets[i];
            p.energy=(p.energy+dt*0.012).min(1.);
            if now<p.stay_until || p.energy<0.83 {return;}
            p.at_home=false;
            self.choices[i]=Choice::default();
        }
        // A reload outside the neighbourhood resumes the walk back to the gate.
        let (hx,hz)=crate::east::center(crate::east::district(i-33));
        if self.choices[i].goal==Outing::Decide && (self.pets[i].pos[2]-hz).abs()>26. {
            self.choices[i]=Choice{goal:Outing::Park,park_leg:3,point:(hx+walk_lane(i),-110.+(hz+110.).signum()*15.),..Choice::default()};
        }
        if self.choices[i].park_leg>0 {
            self.park_walk(i,dt,hx,hz);
            return;
        }
        let c=self.choices[i];
        if c.arrived {
            if now<c.until {return;}
            if c.goal==Outing::Play { self.finish_signal_game(i); }
            self.choices[i]=Choice::default();
            return;
        }
        if c.goal==Outing::Decide {
            self.choices[i]=self.choose_outing(i);
        }
        let c=self.choices[i];
        let (cx,cz)=crate::east::center(crate::east::district(i-33));
        let p=&mut self.pets[i];
        let (x,z)=(p.pos[0],p.pos[2]);
        let speed=DESIGNS[i].speed.clamp(0.8,1.8);
        // Walk the shorter arc, never take a straight shortcut through a house.
        let a=(x-cx).atan2(z-cz);
        let radius=(x-cx).hypot(z-cz);
        let dest=(c.point.0-cx,c.point.1-cz);
        let delta=(dest.0.atan2(dest.1)-a+std::f32::consts::PI).rem_euclid(std::f32::consts::TAU)-std::f32::consts::PI;
        let step=speed*dt;
        let new_a=a+delta.clamp(-step/18.5,step/18.5);
        let new_r=radius+(dest.0.hypot(dest.1)-radius).clamp(-step,step);
        let (nx,nz)=(cx+new_r*new_a.sin(),cz+new_r*new_a.cos());
        p.pos=[nx,0.,nz];
        p.target=[c.point.0,0.,c.point.1];
        p.yaw=(nx-x).atan2(nz-z);
        p.vel=[(nx-x)/dt,0.,(nz-z)/dt];
        p.energy=(p.energy-dt*0.00085).max(0.);
        let hint=match c.goal {
            Outing::Park=>"중앙공원에 가는 중",
            Outing::Home=>"집으로 돌아가는 중",Outing::Charge=>"충전 쉼터로 이동 중",
            Outing::Play=>"신호 게임을 하러 가요",Outing::Social=>"친구를 만나러 가요",
            Outing::Shop=>"생활 상점을 구경하러 가요",_=>"공원 산책 중"
        };
        // v5.8.0 — 미래시 연구단지(100~149)는 로켓 부스터 재정비·배터리 충전·부품 연구도 맡는다.
        p.hint=if (100..150).contains(&i) {
            format!("{} · {}",hint,["🛠️ 로켓 부스터 재정비","🔋 로켓 배터리 충전","🔬 로켓 부품 연구"][i%3])
        } else { hint.into() };
        if (nx-c.point.0).hypot(nz-c.point.1)>0.68 {return;}
        p.vel=[0.;3];
        let stop=&mut self.choices[i];
        if c.goal==Outing::Park {
            stop.park_leg=1;
            stop.point=(cx+walk_lane(i),-110.+(cz+110.).signum()*15.);
            return;
        }
        stop.arrived=true;
        stop.until=now+self.rng.range(2.,6.);
        match c.goal {
            Outing::Home=>{
                p.at_home=true;p.home_since=now;p.stay_until=p.stay_until.max(now+40.);
                p.hint="집에서 쉬고 있어요".into();
            }
            Outing::Charge=>{
                p.energy=(p.energy+0.56).min(1.);p.hint="충전 쉼터에서 쉬는 중".into();
            }
            Outing::Social=>p.hint="친구와 인사하는 중".into(),
            Outing::Play=>{p.hint="신호 기억 게임 중".into();stop.until=now+7.;}
            Outing::Shop=>{
                let reserve=econ::RESERVE;
                let item=econ::plan_snack(&p.wallet,p.energy)
                    .or_else(|| if self.rng.f32()<0.045 {econ::plan_purchase(&p.wallet,reserve)}
                              else {econ::plan_drink(&p.wallet,i)});
                if let Some(item)=item.filter(|v|p.wallet.money-v.price()>=reserve){
                    let before=p.wallet.money;
                    p.errand=Some(item);
                    self.finish_shopping(i);
                    self.local_sales+=before-self.pets[i].wallet.money;
                    self.pets[i].shop_ready=now+420.;
                }else{p.hint="생활 상점을 구경했어요".into();}
            }
            _=>p.hint="산책로에서 풍경을 보는 중".into()
        }
        // v5.5.0 — 친구를 만나 인사하면 교류 마일리지(스탬프 '교류').
        if c.goal==Outing::Social {
            self.add_mileage(i, econ::MILEAGE_SOCIAL);
            self.stamp_bit(i, 4);
        }
    }

    // No entry fee or loss. Completion improves skill, successful recall can
    // earn a prize from the existing shared fund without creating new cash.
    // Neighbourhood gate -> path beside the lawn -> bench -> gate.
    fn park_walk(&mut self, i:usize, dt:f32, x:f32, z:f32) {
        let c=&mut self.choices[i];
        let p=&mut self.pets[i];
        if self.clock<c.until { return; }
        let side=(z+110.).signum();
        let dx=c.point.0-p.pos[0];
        let dz=c.point.1-p.pos[2];
        let dist=dx.hypot(dz);
        let step=(dt*DESIGNS[i].speed.clamp(0.8,1.8)/dist.max(0.001)).min(1.);
        p.target=[c.point.0,0.,c.point.1];
        p.yaw=dx.atan2(dz);
        p.vel=[dx*step/dt,0.,dz*step/dt];
        p.pos=[p.pos[0]+dx*step,0.,p.pos[2]+dz*step];
        p.energy=(p.energy-dt*0.0007).max(0.);
        p.hint="미래시 중앙공원 산책 중".into();
        if dist*(1.-step)>0.55 {return;}
        p.vel=[0.;3];
        match c.park_leg {
            1=>{
                c.point=(x+self.rng.range(-18.,18.),-110.+side*15.);
                c.park_leg=2;
            }
            2=>{
                p.hint="중앙공원에서 쉬는 중".into();
                p.energy=(p.energy+0.08).min(1.);
                set_state(p,11*VARIANT_COUNT+1,0.6);
                c.until=self.clock+self.rng.range(8.,20.);
                c.point=(x+walk_lane(i),-110.+side*15.);
                c.park_leg=3;
            }
            3=>{c.point=(x+walk_lane(i),z-side*18.5);c.park_leg=4;}
            _=>*c=Choice::default(),
        }
    }
    fn finish_signal_game(&mut self,i:usize){
        let p=&mut self.pets[i];
        let accuracy=0.74+0.18*p.mind.effect(crate::mind::MEMORY)+0.06*p.energy;
        let hits=(0..5).filter(|_|self.rng.f32()<accuracy).count();
        p.job_ready=self.clock+120.;
        p.mind.grow(crate::mind::MEMORY,0.01); p.mind.grow(crate::mind::LEARN,0.005); p.skill=p.mind.g();
        p.energy=(p.energy-0.025).max(0.);
        let prize=if hits>=4 {self.factory_vault.clamp(0,if hits==5 {1200}else{600})}else{0};
        p.hint=format!("신호 기억 게임 {hits}/5 · 상금 {prize}원");
        if prize>0 {
            self.factory_vault-=prize;
            self.signal_prizes+=prize;
            p.wallet.money+=prize;
            self.record(DealKind::Race,i,i,None,"신호 기억 게임 상금".into(),prize);
        }
    }
}


// ---------------------------------------------------------------- v5.8.0 🚀 로켓 마을 — 자율 주민 · 발사 · 균등 배당
// ---------------------------------------------------------------- v5.9.8 🏡 달빛 정원 마을(금융허브 동쪽) + 소비·업그레이드 연결

/// 상가 거리 위치 — 로켓 마을은 에코 헥사 콜로니 서쪽 상가 거리(v5.9.6), 달빛 정원 마을은 입구 상가 6칸.
/// (shop: 0 장비 · 1 건축 · 2 가구 · 3 마트 · 4 카페 · 5 충전소 — rocket.js SHOP_ROW 와 같은 순서)
fn community_shop_counter(i: usize, shop: usize) -> Point {
    let shop = shop.min(5);
    if i >= crate::hanok::FIRST {
        crate::hanok::shop_stand(crate::hanok::market_of(i), shop)
    } else if i >= crate::district::FIRST {
        crate::district::shop_counter(shop)
    } else {
        // v5.9.6 상가 거리 6채: z = 98(에코 카페)·66(우주 베이커리)·34(헥사 마트)·2(별빛 서점)·−30(초록 약국)·−62(로켓 문구)
        let z = [-62.0, 2.0, -30.0, 34.0, 98.0, 66.0][shop];
        (984.2, z)
    }
}
/// 상가 거리 몸체 쪽(바라보는 자리).
fn community_shop_center(i: usize, shop: usize) -> Point {
    let (x, z) = community_shop_counter(i, shop);
    if i >= crate::hanok::FIRST {
        crate::hanok::shop_stall(crate::hanok::market_of(i), shop)
    } else if i >= crate::district::FIRST { crate::district::shop_center(shop) } else { (x + 6.0, z) }
}
/// 차고 대기 자리(차 사러).
fn community_garage_stand(i: usize, k: usize) -> Point {
    if i >= crate::hanok::FIRST {
        crate::hanok::facility_stand(crate::hanok::market_of(i), 0, k)
    } else if i >= crate::district::FIRST {
        crate::district::garage_stand(k)
    } else {
        (981.5 + (k % 3) as f32 * 2.4, 112.0)
    }
}
/// 수리소 대기 자리(부품·모터·타이어).
fn community_tune_stand(i: usize, k: usize) -> Point {
    if i >= crate::hanok::FIRST {
        crate::hanok::facility_stand(crate::hanok::market_of(i), 1, k)
    } else if i >= crate::district::FIRST {
        crate::district::tune_stand(k)
    } else {
        (981.5 + (k % 3) as f32 * 2.4, -71.0)
    }
}
/// 은행 대기 자리.
fn community_bank_stand(i: usize, k: usize) -> Point {
    if i >= crate::hanok::FIRST {
        crate::hanok::facility_stand(crate::hanok::market_of(i), 2, k)
    } else if i >= crate::district::FIRST {
        crate::district::bank_stand(k)
    } else {
        (996.5 + (k % 3) as f32 * 2.2, 111.0)
    }
}
/// 충전 기둥 대기 자리.
fn community_charge_stand(i: usize, k: usize) -> Point {
    if i >= crate::hanok::FIRST {
        crate::hanok::facility_stand(crate::hanok::market_of(i), 3, k)
    } else if i >= crate::district::FIRST {
        crate::district::charge_stand(k)
    } else {
        (996.5 + (k % 3) as f32 * 2.2, -70.0)
    }
}

impl World {
    /// v5.9.8 — 공동 주거지 주민(로켓 마을 200~249 · 달빛 정원 마을 250~299)이
    /// 상가·차고·수리소·은행에 다녀오는 심부름. Mode 가 Idle 이 아니면 그곳으로 걸어가 도착 모드로 바꾼다.
    /// (true = 이번 틱을 심부름에 썼다 — 세부 계산은 하지 않는다.)
    fn community_mode_walk(&mut self, i: usize, dt: f32) -> bool {
        let mode = self.pets[i].mode;
        if mode == Mode::Idle {
            return false;
        }
        let speed = (DESIGNS[i].speed + 0.55).min(1.35);
        let (tx, tz, wait, next) = match mode {
            Mode::ToShop => {
                let shop = self.pets[i].errand.map(|e| e.shop()).unwrap_or(0);
                let (x, z) = community_shop_counter(i, shop);
                (x, z, 1.6f32, Mode::Shop)
            }
            Mode::Shop => {
                let p = &mut self.pets[i];
                p.vel = [0.0; 3];
                p.driving = false;
                if p.errand == Some(Purchase::Charge) {
                    p.energy = (p.energy + dt * 0.065).min(1.0);
                    p.mode_until = if p.energy >= 0.96 { self.clock } else { self.clock + 1.0 };
                }
                return true;
            }
            Mode::ToGarage => {
                let (x, z) = community_garage_stand(i, i);
                (x, z, 2.0f32, Mode::Garage)
            }
            Mode::Garage => {
                let p = &mut self.pets[i];
                p.vel = [0.0; 3];
                p.driving = false;
                return true;
            }
            Mode::ToTune => {
                let (x, z) = community_tune_stand(i, i);
                (x, z, 2.4f32, Mode::Tune)
            }
            Mode::Tune => {
                let p = &mut self.pets[i];
                p.vel = [0.0; 3];
                p.driving = false;
                return true;
            }
            Mode::ToBank => {
                let (x, z) = community_bank_stand(i, i);
                (x, z, 1.6f32, Mode::Bank)
            }
            Mode::Bank => {
                let p = &mut self.pets[i];
                p.vel = [0.0; 3];
                return true;
            }
            // 주민은 알바·놀이공원에 가지 않는다 — mode 가 잘못 남았으면 되돌린다.
            _ => {
                self.pets[i].mode = Mode::Idle;
                return false;
            }
        };
        let hint = match next {
            Mode::Shop => "가게에 가는 중이에요",
            Mode::Garage => "차고에 차를 보러 가는 중이에요",
            Mode::Tune => "수리소에 부품을 맡기러 가는 중이에요",
            _ => "은행에 들르는 중이에요",
        }.to_string();
        let (ox, oz, dx, dz, d, step, moved) = {
            let p = &mut self.pets[i];
            let dx = tx - p.pos[0];
            let dz = tz - p.pos[2];
            let d = dx.hypot(dz);
            let step = (speed * dt).min(d.max(0.0001));
            let (ox, oz) = (p.pos[0], p.pos[2]);
            if d > 0.001 {
                p.pos[0] = ox + dx / d * step;
                p.pos[2] = oz + dz / d * step;
                if i >= crate::hanok::FIRST { crate::hanok::push_out(&mut p.pos); p.pos[1] = crate::hanok::deck_y(p.pos[0], p.pos[2]); } else if i >= crate::district::FIRST { crate::district::push_out(&mut p.pos); } else { crate::rocket::push_out(&mut p.pos); }
                p.yaw = dx.atan2(dz);
            }
            let moved = (p.pos[0] - ox).hypot(p.pos[2] - oz);
            p.target = [tx, 0.0, tz];
            p.vel = [(p.pos[0] - ox) / dt.max(0.001), 0.0, (p.pos[2] - oz) / dt.max(0.001)];
            p.energy = (p.energy - dt * 0.00085).max(0.0);
            p.hint = hint.clone();
            (ox, oz, dx, dz, d, step, moved)
        };
        let _ = (ox, oz, dx, dz);
        // 장애물에 밀려 못 나아가면 — 옆으로 비켜 돌아간다(짝·홀 로봇이 반대쪽).
        if d > 1.0 && moved < step * 0.4 {
            let p = &mut self.pets[i];
            p.blocked += dt;
            let side = if i % 2 == 0 { 1.0 } else { -1.0 };
            let (ux, uz) = (dx / d, dz / d);
            // v5.9.18 — 한옥 주민은 돌담 마당(직사각형) 모서리를 4초 안에 돌아 나갈 수 있게 옆걸음이 조금 더 크다.
            let side_step = if i >= crate::hanok::FIRST { step * 1.8 } else { step };
            p.pos[0] += -uz * side * side_step;
            p.pos[2] += ux * side * side_step;
            if i >= crate::hanok::FIRST { crate::hanok::push_out(&mut p.pos); p.pos[1] = crate::hanok::deck_y(p.pos[0], p.pos[2]); } else if i >= crate::district::FIRST { crate::district::push_out(&mut p.pos); } else { crate::rocket::push_out(&mut p.pos); }
            if p.blocked > 4.0 {
                p.blocked = 0.0;
                p.mode = Mode::Idle;
                p.shop_ready = self.clock + 30.0;
                p.plan = None;
                p.errand = None;
                p.hint = "심부름 길이 막혀서 돌아왔어요".into();
            }
            return true;
        }
        self.pets[i].blocked = (self.pets[i].blocked - dt * 1.5).max(0.0);
        if d - step <= 0.6 || d < 0.8 {
            let arrive_hint = match next {
                Mode::Shop => format!("{} 앞에 섰어요", SHOPS[self.pets[i].errand.map(|e| e.shop()).unwrap_or(0)].name),
                Mode::Garage => "차고에 도착했어요".into(),
                Mode::Tune => "수리소에 도착했어요".into(),
                _ => "은행 창구에 섰어요".into(),
            };
            let p = &mut self.pets[i];
            p.vel = [0.0; 3];
            p.pos[0] = tx;
            p.pos[2] = tz;
            p.mode = next;
            p.mode_until = self.clock + wait;
            p.hint = arrive_hint;
        }
        true
    }

    /// v5.9.8 — Decide 순간에 소비·업그레이드를 먼저 고민한다.
    /// ① 차·모터·타이어·부품 업그레이드(plan_upgrade) ② 집·장비·가구 큰 살림(plan_purchase) ③ 은행.
    /// 잡히면 mode 를 세우고 true — 다음 틱부터 community_mode_walk 가 데려간다.
    fn community_try_errand(&mut self, i: usize) -> bool {
        let now = self.clock;
        if self.night() || now < self.pets[i].shop_ready {
            return false;
        }
        let r = if i >= crate::hanok::FIRST { self.hanok_rng.f32() } else { self.rocket_rng.f32() };
        let w = self.pets[i].wallet;
        let skill = self.pets[i].mind.effect(mind::PLAN);
        // ① 차고·수리소 — 차·모터·타이어·부품
        if let Some(plan) = econ::plan_upgrade(&w, skill, econ::RESERVE).filter(|_| r < 0.34) {
            self.start_plan(i, plan);
            return true;
        }
        // ② 상가 큰 살림 — 집·장비·가구
        if let Some(item) = econ::plan_purchase(&w, econ::RESERVE).filter(|_| r < 0.52) {
            let name = self.pets[i].name;
            let p = &mut self.pets[i];
            p.mode = Mode::ToShop;
            p.errand = Some(item);
            p.plan = None;
            p.at_home = false;
            p.hint = format!("{}는 '{}'을 사러 가요", name, item.name());
            return true;
        }
        // ③ 은행 — 빚 갚기 · 모자란 살림 대출 · 남는 돈 예금
        if r < 0.56 {
            let op = if let Some(amount) = econ::plan_repay(&w) {
                Some(BankOp::Repay(amount))
            } else if let Some(amount) = econ::plan_loan(&w, econ::RESERVE) {
                Some(BankOp::Borrow(amount))
            } else {
                econ::plan_deposit(&w).map(BankOp::Deposit)
            };
            if let Some(op) = op {
                let name = self.pets[i].name;
                let label = match op { BankOp::Deposit(_) => "예금", BankOp::Borrow(_) => "대출", BankOp::Repay(_) => "상환" };
                let p = &mut self.pets[i];
                p.mode = Mode::ToBank;
                p.bank_op = Some(op);
                p.errand = None;
                p.at_home = false;
                p.hint = format!("{}는 은행에 {}하러 가요", name, label);
                return true;
            }
        }
        false
    }

    /// 도착한 가게에서 간식·음료(또는 큰 살림 하나)를 사고 finish_shopping 으로 정산한다.
    fn community_shop_buy(&mut self, i: usize) {
        let reserve = econ::RESERVE;
        let item = econ::plan_snack(&self.pets[i].wallet, self.pets[i].energy)
            .or_else(|| {
                if if i >= crate::hanok::FIRST { self.hanok_rng.f32() } else { self.rocket_rng.f32() } < 0.045 {
                    econ::plan_purchase(&self.pets[i].wallet, reserve)
                } else {
                    econ::plan_drink(&self.pets[i].wallet, i)
                }
            });
        if let Some(item) = item.filter(|v| self.pets[i].wallet.money - v.price() >= reserve) {
            self.pets[i].errand = Some(item);
            self.finish_shopping(i);
        } else {
            self.pets[i].hint = "생활 상점을 구경했어요".into();
        }
    }

    /// 로켓 마을 주민(200~249)의 생활 — 집에서 쉬다가 광장·발사대 전망대·곤돌라 승강장·상가 거리·기차역을 오가고,
    /// v5.9.8 부터는 상가·차고·수리소·은행에서 실제로 집·차·부품·가구를 산다.
    fn rocket_life(&mut self, i: usize, dt: f32) {
        use crate::rocket;
        if self.talking(i) { return; }
        let now = self.clock;
        // v5.9.8 — 소비·업그레이드 심부름 중이면 그곳으로 먼저 다녀온다.
        if self.community_mode_walk(i, dt) { return; }
        if self.pets[i].at_home {
            let p = &mut self.pets[i];
            p.energy = (p.energy + dt * 0.012).min(1.0);
            if now < p.stay_until || p.energy < 0.83 { return; }
            p.at_home = false;
            self.choices[i] = Choice::default();
        }
        let c = self.choices[i];
        if c.arrived {
            if now < c.until { return; }
            self.choices[i] = Choice::default();
            return;
        }
        if c.goal == Outing::Decide {
            // v5.9.18 — 로켓 마을을 거니는 것만으로도 기분이 맑아진다(한옥 주민과 같은 보정).
            Self::hanok_lift_mood(&mut self.pets[i], 11, 2, 0.20);
            // v5.9.8 — 먼저 소비·업그레이드·은행을 고민한다.
            if self.community_try_errand(i) { return; }
            // 전용 난수(rocket_rng) — 기존 200마리의 난수 흐름을 바꾸지 않는다.
            let r = self.rocket_rng.f32();
            let t = now.rem_euclid(rocket::DAY);
            let (goal, point) = if self.night() || self.pets[i].energy < 0.25 || r < 0.10 {
                (Outing::Home, (self.pets[i].home_x, self.pets[i].home_z))
            } else if t >= rocket::COUNTDOWN_START - 120.0 && t <= rocket::DONE_SHOW {
                // 발사 구경 — 발사대 전망 광장에 모여 로켓을 올려다본다.
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = self.rocket_rng.range(2.0, 11.0);
                (Outing::Park, (rocket::VIEW_DECK.0 + rad * a.sin(), rocket::VIEW_DECK.1 + rad * a.cos()))
            } else if r < 0.46 {
                // v5.8.2 — 에코 헥사 콜로니 산책 — 6개 헥사 마당의 연못 둘레 산책로
                let pod = self.rocket_rng.below(rocket::POD_COUNT);
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = rocket::POD_WALK_R + self.rocket_rng.range(-0.6, 0.6);
                let (cx, cz) = rocket::pod_center(pod);
                (Outing::Walk, (cx + rad * a.sin(), cz + rad * a.cos()))
            } else if r < 0.64 {
                // 발사대 전망 광장
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = self.rocket_rng.range(2.0, 11.0);
                (Outing::Park, (rocket::VIEW_DECK.0 + rad * a.sin(), rocket::VIEW_DECK.1 + rad * a.cos()))
            } else if r < 0.76 {
                // 곤돌라 승강장 앞
                (Outing::Social, (rocket::GONDOLA_ROCKET.0 + self.rocket_rng.range(3.0, 9.0), rocket::GONDOLA_ROCKET.1 + self.rocket_rng.range(-5.0, 5.0)))
            } else if r < 0.90 {
                // v5.9.8 — 에코 헥사 콜로니 서쪽 상가 거리 6채 앞 (생활 상점)
                let shop = self.rocket_rng.below(6);
                let (sx, sz) = community_shop_counter(i, shop);
                (Outing::Shop, (sx + self.rocket_rng.range(-1.6, 1.6), sz + self.rocket_rng.range(1.0, 2.6)))
            } else {
                // 로켓마을역 (v5.9.8 — 새 외곽 철도 위로 옮긴 역)
                (Outing::Charge, (rocket::TRAIN_STATION.0 + self.rocket_rng.range(-6.0, 6.0), rocket::TRAIN_STATION.1 + self.rocket_rng.range(8.0, 13.0)))
            };
            self.choices[i] = Choice { goal, point, until: 0.0, arrived: false, park_leg: 0 };
        }
        let c = self.choices[i];
        let speed = DESIGNS[i].speed.clamp(0.8, 1.8);
        let (arrived, hint);
        let mut stuck = false;
        {
            let p = &mut self.pets[i];
            let dx = c.point.0 - p.pos[0];
            let dz = c.point.1 - p.pos[2];
            let d = dx.hypot(dz);
            let step = (speed * dt).min(d);
            if d > 0.001 {
                let (ox, oz) = (p.pos[0], p.pos[2]);
                let nx = ox + dx / d * step;
                let nz = oz + dz / d * step;
                p.pos = [nx, 0.0, nz];
                // v5.8.2 — 에코 헥사 콜로니의 연못·돔·집·온실은 원통 사이를 미끄러져 지나간다.
                rocket::push_out(&mut p.pos);
                let moved = (p.pos[0] - ox).hypot(p.pos[2] - oz);
                if moved < step * 0.4 && d > 1.0 {
                    // 목표가 장애물 바로 뒤라 밀리기만 하면 — 접선 방향으로 비켜 돌아간다(짝수·홀수 로봇이 반대쪽으로).
                    p.blocked += dt;
                    let side = if i % 2 == 0 { 1.0 } else { -1.0 };
                    p.pos[0] += -dz / d * side * step;
                    p.pos[2] += dx / d * side * step;
                    rocket::push_out(&mut p.pos);
                } else {
                    p.blocked = (p.blocked - dt * 1.5).max(0.0);
                }
                if p.blocked > 3.0 {
                    p.blocked = 0.0;
                    stuck = true;
                }
                p.yaw = dx.atan2(dz);
                p.vel = [dx / d * speed, 0.0, dz / d * speed];
            }
            p.target = [c.point.0, 0.0, c.point.1];
            p.energy = (p.energy - dt * 0.00085).max(0.0);
            let t = now.rem_euclid(rocket::DAY);
            let launching = t >= rocket::COUNTDOWN_START && t <= rocket::DONE_SHOW;
            p.hint = match c.goal {
                Outing::Home => "로켓 마을 집으로 돌아가는 중",
                Outing::Walk => "헥사 마당 연못 산책 중",
                Outing::Park if launching => "🚀 재사용 로켓 발사를 구경하는 중",
                Outing::Park => "발사대 전망 광장으로 가는 중",
                Outing::Social => "곤돌라 승강장 쪽으로 가는 중",
                Outing::Shop => "에코 상가 거리로 가는 중",
                Outing::Charge => "로켓마을역으로 가는 중",
                _ => "로켓 마을을 거니는 중",
            }.into();
            if d - step > 0.6 {
                if stuck { let v = &mut self.choices[i]; *v = Choice::default(); }
                return;
            }
            p.vel = [0.0; 3];
            p.blocked = 0.0;
            arrived = true;
            hint = p.hint.clone();
        }
        if arrived {
            let stop = &mut self.choices[i];
            stop.arrived = true;
            stop.until = now + self.rocket_rng.range(3.0, 7.0);
            match c.goal {
                Outing::Home => {
                    let p = &mut self.pets[i];
                    p.at_home = true; p.home_since = now; p.stay_until = p.stay_until.max(now + 30.0);
                    p.hint = "로켓 마을 집에서 쉬고 있어요".into();
                }
                Outing::Charge => {
                    let p = &mut self.pets[i];
                    p.energy = (p.energy + 0.4).min(1.0);
                    p.hint = "로켓마을역에서 열차를 기다리는 중".into();
                }
                Outing::Park => {
                    self.pets[i].hint = "🚀 발사대를 바라보는 중".into();
                    stop.until = now + self.rocket_rng.range(6.0, 14.0);
                }
                Outing::Shop => self.community_shop_buy(i),
                _ => { self.pets[i].hint = hint.clone(); }
            }
        }
    }

    /// v5.9.11 — 🌙 밤(22시~6시)에도 달빛 산책을 나서는 주민인가 — 결정적 3명 중 1명(전역 번호 i % 3 == 0) · 기력 0.35 이상.
    ///  나머지 3분의 2는 예전처럼 집에서 쉰다.
    fn moonlit_stroller(&self, i: usize) -> bool {
        i % 3 == 0 && self.pets[i].energy >= 0.35
    }

    /// v5.9.8 — 달빛 정원 마을 주민(250~299)의 생활.
    /// 집에서 쉬다가 중앙 분수 공원·마당 정원·입구 상가 거리·금융허브 광장·발사대 전망 광장을 오가고,
    /// 로켓 주민과 똑같이 상가·차고·수리소·은행에서 실제로 집·차·부품·가구를 산다.
    fn district_life(&mut self, i: usize, dt: f32) {
        use crate::district;
        if self.talking(i) { return; }
        let now = self.clock;
        if self.community_mode_walk(i, dt) { return; }
        if self.pets[i].at_home {
            let p = &mut self.pets[i];
            p.energy = (p.energy + dt * 0.012).min(1.0);
            if now < p.stay_until || p.energy < 0.83 { return; }
            p.at_home = false;
            self.choices[i] = Choice::default();
        }
        let c = self.choices[i];
        if c.arrived {
            if now < c.until { return; }
            self.choices[i] = Choice::default();
            return;
        }
        if c.goal == Outing::Decide {
            // v5.9.18 — 달빛 정원을 거니는 것만으로도 기분이 맑아진다(한옥 주민과 같은 보정).
            Self::hanok_lift_mood(&mut self.pets[i], 11, 2, 0.20);
            if self.community_try_errand(i) { return; }
            let r = self.rocket_rng.f32();
            let t = now.rem_euclid(crate::rocket::DAY);
            let (goal, point) = if self.pets[i].energy < 0.25 || r < 0.12 {
                (Outing::Home, (self.pets[i].home_x, self.pets[i].home_z))
            } else if self.night() {
                // v5.9.11 — 🌙 새벽 야간 산책: 밤에도 약 30%의 주민(결정적 i % 3 == 0)은 집에 틀어박히지 않고
                //  중심 연못 공원 · 마당 정원 · 입구 거리를 조용히 거닌다(예전엔 50명 전원이 집으로 들어갔다).
                if self.moonlit_stroller(i) {
                    // 공용 rocket_rng 는 건드리지 않는 결정적 해시 — 낮의 경제·순서가 그대로다.
                    let tau = std::f32::consts::TAU;
                    let h1 = night_hash(i, 1, now);
                    let h2 = night_hash(i, 2, now);
                    let h3 = night_hash(i, 3, now);
                    if h1 < 0.52 {
                        let a = h3 * tau;
                        let rad = district::POND_R + 3.4 + h2 * (district::PARK_R - 2.0 - (district::POND_R + 3.4));
                        (Outing::Walk, (district::CX + rad * a.sin(), district::CZ + rad * a.cos()))
                    } else if h1 < 0.80 {
                        let cidx = ((h2 * district::CLUSTERS as f32) as usize).min(district::CLUSTERS - 1);
                        let a = h3 * tau;
                        let rad = district::COURTYARD_R + 2.8 + h2 * 6.2;
                        let (px, pz) = district::cluster_center(cidx);
                        (Outing::Walk, (px + rad * a.sin(), pz + rad * a.cos()))
                    } else {
                        // 입구 거리·상가 앞 인도
                        let shop = ((h2 * 6.0) as usize).min(5);
                        let (sx, sz) = district::shop_counter(shop);
                        let k = (h1 - 0.8) / 0.2;
                        (Outing::Walk, (sx + (h3 - 0.5) * 5.0, sz + (k - 0.5) * 4.2))
                    }
                } else {
                    (Outing::Home, (self.pets[i].home_x, self.pets[i].home_z))
                }
            } else if r < 0.44 {
                // 중앙 분수 공원 산책 — 연못 둘레
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = self.rocket_rng.range(district::POND_R + 3.4, district::PARK_R - 2.0);
                (Outing::Walk, (district::CX + rad * a.sin(), district::CZ + rad * a.cos()))
            } else if r < 0.68 {
                // 마당 정원 산책 — 5개 마당의 정원 둘레
                let cidx = self.rocket_rng.below(district::CLUSTERS);
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = district::COURTYARD_R + self.rocket_rng.range(2.8, 9.0);
                let (px, pz) = district::cluster_center(cidx);
                (Outing::Walk, (px + rad * a.sin(), pz + rad * a.cos()))
            } else if r < 0.82 {
                // 입구 상가 거리 앞
                let shop = self.rocket_rng.below(6);
                let (sx, sz) = district::shop_counter(shop);
                (Outing::Shop, (sx + self.rocket_rng.range(-2.0, 2.0), sz + self.rocket_rng.range(0.6, 2.2)))
            } else if r < 0.90 && t >= crate::rocket::COUNTDOWN_START - 120.0 && t <= crate::rocket::DONE_SHOW {
                // 로켓 발사 구경 — 특별한 날에만 전망 광장으로
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = self.rocket_rng.range(2.0, 11.0);
                (Outing::Park, (crate::rocket::VIEW_DECK.0 + rad * a.sin(), crate::rocket::VIEW_DECK.1 + rad * a.cos()))
            } else if r < 0.94 {
                // 금융허브 광장 구경 — 가끔 분수 광장
                let a = self.rocket_rng.range(0.0, std::f32::consts::TAU);
                let rad = self.rocket_rng.range(4.5, 13.0);
                (Outing::Social, (890.0 + rad * a.sin(), 590.0 + rad * a.cos()))
            } else {
                // 충전 기둥 앞
                (Outing::Charge, (district::CHARGE.0 + self.rocket_rng.range(-2.0, 2.0), district::CHARGE.1 + 8.4 + self.rocket_rng.range(-0.8, 0.8)))
            };
            self.choices[i] = Choice { goal, point, until: 0.0, arrived: false, park_leg: 0 };
        }
        let c = self.choices[i];
        let speed = DESIGNS[i].speed.clamp(0.8, 1.8);
        let (arrived, hint);
        let mut stuck = false;
        {
            let p = &mut self.pets[i];
            let dx = c.point.0 - p.pos[0];
            let dz = c.point.1 - p.pos[2];
            let d = dx.hypot(dz);
            let step = (speed * dt).min(d);
            if d > 0.001 {
                let (ox, oz) = (p.pos[0], p.pos[2]);
                let nx = ox + dx / d * step;
                let nz = oz + dz / d * step;
                p.pos = [nx, 0.0, nz];
                // 달빛 정원 마을의 분수·마당 정원·집·상가 시설은 원통 사이를 미끄러져 지나간다.
                district::push_out(&mut p.pos);
                let moved = (p.pos[0] - ox).hypot(p.pos[2] - oz);
                if moved < step * 0.4 && d > 1.0 {
                    p.blocked += dt;
                    let side = if i % 2 == 0 { 1.0 } else { -1.0 };
                    p.pos[0] += -dz / d * side * step;
                    p.pos[2] += dx / d * side * step;
                    district::push_out(&mut p.pos);
                } else {
                    p.blocked = (p.blocked - dt * 1.5).max(0.0);
                }
                if p.blocked > 3.0 {
                    p.blocked = 0.0;
                    stuck = true;
                }
                p.yaw = dx.atan2(dz);
                p.vel = [dx / d * speed, 0.0, dz / d * speed];
            }
            p.target = [c.point.0, 0.0, c.point.1];
            p.energy = (p.energy - dt * 0.00085).max(0.0);
            let t = now.rem_euclid(crate::rocket::DAY);
            let launching = t >= crate::rocket::COUNTDOWN_START && t <= crate::rocket::DONE_SHOW;
            p.hint = match c.goal {
                Outing::Home => "달빛 정원 마을 집으로 돌아가는 중",
                Outing::Walk => "달빛 정원 산책 중",
                Outing::Park if launching => "🚀 재사용 로켓 발사를 구경하는 중",
                Outing::Park => "발사대 전망 광장으로 가는 중",
                Outing::Social => "금융허브 광장 쪽으로 가는 중",
                Outing::Shop => "입구 상가 거리로 가는 중",
                Outing::Charge => "충전 기둥으로 가는 중",
                _ => "달빛 정원 마을을 거니는 중",
            }.into();
            if d - step > 0.6 {
                if stuck { let v = &mut self.choices[i]; *v = Choice::default(); }
                return;
            }
            p.vel = [0.0; 3];
            p.blocked = 0.0;
            arrived = true;
            hint = p.hint.clone();
        }
        if arrived {
            let stop = &mut self.choices[i];
            stop.arrived = true;
            stop.until = now + self.rocket_rng.range(3.0, 7.0);
            match c.goal {
                Outing::Home => {
                    let p = &mut self.pets[i];
                    p.at_home = true; p.home_since = now; p.stay_until = p.stay_until.max(now + 30.0);
                    p.hint = "달빛 정원 마을 집에서 쉬고 있어요".into();
                }
                Outing::Charge => {
                    let p = &mut self.pets[i];
                    p.energy = (p.energy + 0.4).min(1.0);
                    p.hint = "충전 기둥에서 배터리를 채우는 중".into();
                }
                Outing::Park => {
                    self.pets[i].hint = "🚀 발사대를 바라보는 중".into();
                    stop.until = now + self.rocket_rng.range(6.0, 14.0);
                }
                Outing::Shop => self.community_shop_buy(i),
                _ => { self.pets[i].hint = hint.clone(); }
            }
        }
    }

    /// 한옥 주민의 기분을 좋은 쪽으로 조금 기울인다(world::blend 와 같은 식) — 집에서 쉬고 경치를 보면 마음이 놓인다.
    fn hanok_lift_mood(p: &mut crate::world::Pet, e: usize, v: usize, k: f32) {
        let out = crate::model::OUT;
        let vc = crate::states::VARIANT_COUNT;
        for m in p.mood.iter_mut().take(out) { *m *= 1.0 - k; }
        p.mood[(e.min(29)) * vc + (v % vc)] += k;
        let sum: f32 = p.mood.iter().sum();
        if sum > 0.0 { for m in p.mood.iter_mut() { *m /= sum; } }
    }

    /// v5.9.18 — 🏯 한옥 강변 마을 주민(300~399)의 생활.
    /// 집에서 쉬다가 자기 땅(강을 건너지 않고 걸어갈 수 있는 지역)의 마을 골목·연꽃 연못·팔각 정자·저잣거리·
    /// 강변 산책길·아치형 나무 다리 위를 오간다. 달빛 정원 마을처럼 상가·차고·수리소·은행에서 실제로
    /// 집·차·부품·가구를 사고 업그레이드한다.
    /// 밤(22~06시)에는 3명 중 1명(결정적 i % 3 == 0 · 기력 0.35↑)이 강변을 조용히 산책한다.
    fn hanok_life(&mut self, i: usize, dt: f32) {
        use crate::hanok;
        if self.talking(i) { return; }
        let now = self.clock;
        if self.community_mode_walk(i, dt) { return; }
        if self.pets[i].at_home {
            let p = &mut self.pets[i];
            p.pos[1] = 0.0;
            p.energy = (p.energy + dt * 0.012).min(1.0);
            // 한옥 집에서 쉬면 기운이 차고 기분도 포근해진다(집·가구가 좋을수록 더).
            let comfort = crate::voice::home_comfort(p.wallet.house, p.wallet.furniture_count());
            Self::hanok_lift_mood(p, 11, 2, (dt * (0.020 + 0.080 * comfort)).min(0.32));
            if now < p.stay_until || p.energy < 0.83 { return; }
            p.at_home = false;
            self.choices[i] = Choice::default();
        }
        let c = self.choices[i];
        if c.arrived {
            if now < c.until { return; }
            self.choices[i] = Choice::default();
            return;
        }
        if c.goal == Outing::Decide {
            if self.community_try_errand(i) { return; }
            let r = self.hanok_rng.f32();
            // 한옥 강변 마을을 거니는 것만으로도 마음이 한결 맑아진다 — 다음 목적지를 고를 때마다 기분이 좋은 쪽으로.
            Self::hanok_lift_mood(&mut self.pets[i], 11, 2, 0.20);
            // 자기 땅(강을 건너지 않고 걸어갈 수 있는 지역) = 자기 저잣거리 번호 그대로다.
            let reg = hanok::market_of(i);
            let (goal, point, leg): (Outing, (f32, f32), u8) = if self.pets[i].energy < 0.25 || r < 0.12 {
                (Outing::Home, (self.pets[i].home_x, self.pets[i].home_z), 0)
            } else if self.night() {
                // 🌙 새벽 강변 산책 — 밤에도 약 3분의 1(결정적 i % 3 == 0)이 강변 길목·집 어귀·아치 다리 위를 거닌다.
                //  공용 rocket_rng 는 건드리지 않고 결정적 해시만 쓴다 — 낮의 경제·순서가 그대로다.
                if self.moonlit_stroller(i) {
                    let h1 = night_hash(i, 1, now);
                    let h2 = night_hash(i, 2, now);
                    let h3 = night_hash(i, 3, now);
                    if h1 < 0.58 {
                        let sp = hanok::region_spots(reg);
                        let k = ((h2 * sp.len() as f32) as usize).min(sp.len() - 1);
                        (Outing::Walk, sp[k], 0)
                    } else if h1 < 0.80 {
                        let hs = hanok::region_hamlets(reg);
                        let h = hs[((h2 * hs.len() as f32) as usize).min(hs.len() - 1)];
                        let k = (h * hanok::PER + ((h3 * hanok::PER as f32) as usize).min(hanok::PER - 1)).min(hanok::COUNT - 1);
                        (Outing::Walk, hanok::door(k), 0)
                    } else {
                        // 아치 다리 위 산책 — 먼저 다리 어귀(마른 땅)로 간 뒤 아치 위로 오른다.
                        let bl = hanok::region_bridges(reg);
                        let pick = ((h2 * bl.len() as f32) as usize).min(bl.len() - 1);
                        let (b, end) = bl[pick];
                        let ep = hanok::bridge_point(b, if end == 0 { 0.0 } else { 1.0 });
                        (Outing::Walk, (ep.0, ep.2), 10 + pick as u8)
                    }
                } else {
                    (Outing::Home, (self.pets[i].home_x, self.pets[i].home_z), 0)
                }
            } else if r < 0.36 {
                // 마을 골목 산책 — 같은 땅의 마을 중 한 곳의 집 어귀로(돌담·기와 사이 골목길).
                let hs = hanok::region_hamlets(reg);
                let h = hs[self.hanok_rng.below(hs.len())];
                let k = (h * hanok::PER + self.hanok_rng.below(hanok::PER)).min(hanok::COUNT - 1);
                (Outing::Walk, hanok::door(k), 0)
            } else if r < 0.54 {
                // 연꽃 연못 둘레 산책 (자기 땅의 연못)
                let p = hanok::POND_OF_REGION[reg.min(2)];
                let a = self.hanok_rng.range(0.0, std::f32::consts::TAU);
                let rad = hanok::PONDS[p].2 + 1.6 + self.hanok_rng.range(0.0, 2.0);
                (Outing::Walk, (hanok::PONDS[p].0 + rad * a.sin(), hanok::PONDS[p].1 + rad * a.cos()), 0)
            } else if r < 0.66 {
                if let Some(p) = hanok::pavilion_of_region(reg) {
                    // 팔각 정자 앞 — 강바람 쐬기
                    let a = self.hanok_rng.range(0.0, std::f32::consts::TAU);
                    let rad = hanok::PAVILIONS[p].2 + 1.1 + self.hanok_rng.range(0.0, 1.6);
                    (Outing::Social, (hanok::PAVILIONS[p].0 + rad * a.sin(), hanok::PAVILIONS[p].1 + rad * a.cos()), 0)
                } else {
                    // 동편 대지에는 정자가 없다 — 대신 강변 아치교 어귀 길목에서 강바람을 쐰다.
                    let sp = hanok::region_spots(reg);
                    (Outing::Walk, sp[self.hanok_rng.below(sp.len())], 0)
                }
            } else if r < 0.78 {
                // 아치형 나무 다리 위 산책 — 보행! 먼저 다리 어귀(마른 땅)로 간 뒤 아치 위로 오른다.
                let bl = hanok::region_bridges(reg);
                let pick = self.hanok_rng.below(bl.len());
                let (b, end) = bl[pick];
                let ep = hanok::bridge_point(b, if end == 0 { 0.0 } else { 1.0 });
                (Outing::Walk, (ep.0, ep.2), 10 + pick as u8)
            } else if r < 0.90 {
                // 자기 땅 저잣거리 구경 — 상가 앞
                let m = reg;
                let shop = self.hanok_rng.below(6);
                let (sx, sz) = hanok::shop_stand(m, shop);
                (Outing::Shop, (sx + self.hanok_rng.range(-0.5, 0.5), sz + self.hanok_rng.range(-0.5, 0.5)), 0)
            } else if r < 0.96 {
                // 강변 산책길 · 나루터 · 물레방아 (같은 땅 길목)
                let sp = hanok::region_spots(reg);
                (Outing::Walk, sp[self.hanok_rng.below(sp.len())], 0)
            } else {
                // 충전 기둥 앞
                let (sx, sz) = hanok::facility_stand(reg, 3, i);
                (Outing::Charge, (sx + self.hanok_rng.range(-1.2, 1.2), sz + self.hanok_rng.range(-1.2, 1.2)), 0)
            };
            // 길이 막혀 빙글빙글 도는 것을 막는 시한부 — 예상 시간의 2.6배 + 18초.
            let sp0 = DESIGNS[i].speed.clamp(0.8, 1.8);
            let dd0 = (point.0 - self.pets[i].pos[0]).hypot(point.1 - self.pets[i].pos[2]);
            let deadline = now + dd0 / sp0 * 2.6 + 18.0;
            self.choices[i] = Choice { goal, point, until: deadline, arrived: false, park_leg: leg };
        }
        let c = self.choices[i];
        let speed = DESIGNS[i].speed.clamp(0.8, 1.8);
        let arrived;
        let mut stuck = false;
        {
            let p = &mut self.pets[i];
            let dx = c.point.0 - p.pos[0];
            let dz = c.point.1 - p.pos[2];
            let d = dx.hypot(dz);
            let step = (speed * dt).min(d);
            if d > 0.001 {
                let (ox, oz) = (p.pos[0], p.pos[2]);
                let nx = ox + dx / d * step;
                let nz = oz + dz / d * step;
                p.pos[0] = nx; p.pos[2] = nz;
                // 집 돌담·연못·정자·상가·강둑은 밀어내고, 아치 다리 위에서는 아치 높이를 따라 걷는다.
                hanok::push_out(&mut p.pos);
                let moved = (p.pos[0] - ox).hypot(p.pos[2] - oz);
                if moved < step * 0.4 && d > 1.0 {
                    p.blocked += dt;
                    let side = if i % 2 == 0 { 1.0 } else { -1.0 };
                    // 돌담 마당 모서리를 4초 안에 돌아 나가도록 옆걸음을 크게(1.8배).
                    let side_step = step * 1.8;
                    p.pos[0] += -dz / d * side * side_step;
                    p.pos[2] += dx / d * side * side_step;
                    hanok::push_out(&mut p.pos);
                } else {
                    p.blocked = (p.blocked - dt * 1.5).max(0.0);
                }
                if p.blocked >= 4.0 {
                    p.blocked = 0.0;
                    stuck = true;
                }
                p.pos[1] = hanok::deck_y(p.pos[0], p.pos[2]);
                p.yaw = dx.atan2(dz);
                p.vel = [dx / d * speed, 0.0, dz / d * speed];
            }
            p.target = [c.point.0, 0.0, c.point.1];
            // 한옥 마을은 커서 걸음이 길다 — 기력 소모를 조금 덜하게(0.00085 → 0.00055).
            p.energy = (p.energy - dt * 0.00055).max(0.0);
            let on_bridge = hanok::deck_y(p.pos[0], p.pos[2]) > 0.5;
            p.hint = match c.goal {
                Outing::Home => "한옥 마을 집으로 돌아가는 중",
                Outing::Walk if on_bridge => "🌉 아치형 나무 다리 위를 걸어요",
                Outing::Walk => "한옥 강변 마을을 거니는 중",
                Outing::Park => "강변 풍경을 바라보는 중",
                Outing::Social => "팔각 정자 앞으로 가는 중",
                Outing::Shop => "한옥 장터로 가는 중",
                Outing::Charge => "충전 기둥으로 가는 중",
                _ => "한옥 마을을 거니는 중",
            }.into();
            let overdue = c.until > 0.0 && now > c.until;
            if d - step > 0.6 {
                if stuck || overdue {
                    // 막혔거나 시한을 넘겼다 — 집으로 가는 길이면 골목 어귀(열린 길목)를 거쳐 들어간다.
                    let (px, pz) = (p.pos[0], p.pos[2]);
                    let (hx, hz) = (p.home_x, p.home_z);
                    if c.goal == Outing::Home {
                        let k = hanok::k_of(i);
                        let ch = &mut self.choices[i];
                        ch.arrived = false;
                        match c.park_leg {
                            0 => {
                                let e0 = hanok::lane_end(k, 0);
                                let e1 = hanok::lane_end(k, 1);
                                let near = if (px - e0.0).hypot(pz - e0.1) <= (px - e1.0).hypot(pz - e1.1) { 0usize } else { 1 };
                                ch.point = hanok::lane_end(k, near);
                                ch.park_leg = 30 + near as u8;
                                ch.until = now + 30.0;
                            }
                            30 | 31 => {
                                let other = 1 - (c.park_leg - 30) as usize;
                                ch.point = hanok::lane_end(k, other);
                                ch.park_leg = 30 + other as u8;
                                ch.until = now + 30.0;
                            }
                            32 => {
                                // 골목 어귀 → 현관도 오래 걸렸다 — 문 앞에 다 온 것으로 친다(빙글빙글 도는 것 방지).
                                p.at_home = true; p.home_since = now; p.stay_until = p.stay_until.max(now + 30.0);
                                p.pos[0] = hx; p.pos[2] = hz; p.pos[1] = 0.0;
                                p.vel = [0.0; 3]; p.blocked = 0.0;
                                p.hint = "한옥 마을 집에서 쉬고 있어요".into();
                                Self::hanok_lift_mood(p, 11, 1, 0.25);
                                *ch = Choice::default();
                            }
                            _ => { *ch = Choice::default(); }
                        }
                    } else {
                        let v = &mut self.choices[i]; *v = Choice::default();
                    }
                }
                return;
            }
            p.vel = [0.0; 3];
            p.blocked = 0.0;
            p.pos[1] = hanok::deck_y(p.pos[0], p.pos[2]);
            arrived = true;
        }
        if arrived && c.goal == Outing::Home && (30..32).contains(&c.park_leg) {
            // 골목 어귀에 닿았다 — 이제 골목을 따라 우리 집 문간으로.
            let (hx, hz) = (self.pets[i].home_x, self.pets[i].home_z);
            let ch = &mut self.choices[i];
            ch.point = (hx, hz);
            ch.park_leg = 32;
            ch.arrived = false;
            ch.until = now + 30.0;
            return;
        }
        if arrived && c.goal == Outing::Walk && (10..20).contains(&c.park_leg) {
            // 아치 다리 어귀에 닿았다 — 이제 다리 위 아치로 올라간다(같은 땅 쪽 절반).
            let pick = (c.park_leg - 10) as usize;
            let u0 = self.hanok_rng.f32();
            let pt = hanok::bridge_stroll(i, pick, u0);
            let ch = &mut self.choices[i];
            ch.point = pt;
            ch.park_leg = 20 + pick as u8;
            ch.arrived = false;
            ch.until = now + 30.0;
            self.pets[i].hint = "🌉 아치형 나무 다리로 올라가는 중".into();
            return;
        }
        if arrived {
            let stop = &mut self.choices[i];
            stop.arrived = true;
            stop.until = now + self.hanok_rng.range(3.0, 7.0);
            match c.goal {
                Outing::Home => {
                    let p = &mut self.pets[i];
                    p.at_home = true; p.home_since = now; p.stay_until = p.stay_until.max(now + 30.0);
                    p.pos[0] = p.home_x; p.pos[2] = p.home_z; p.pos[1] = 0.0;
                    p.hint = "한옥 마을 집에서 쉬고 있어요".into();
                    Self::hanok_lift_mood(p, 11, 1, 0.25);
                }
                Outing::Charge => {
                    let p = &mut self.pets[i];
                    p.energy = (p.energy + 0.4).min(1.0);
                    p.hint = "충전 기둥에서 배터리를 채우는 중".into();
                }
                Outing::Park => {
                    let p = &mut self.pets[i];
                    p.hint = "강변 풍경을 바라보는 중".into();
                    Self::hanok_lift_mood(p, 7, 2, 0.22);
                    stop.until = now + self.hanok_rng.range(6.0, 14.0);
                }
                Outing::Social => {
                    let p = &mut self.pets[i];
                    p.hint = "팔각 정자 앞에서 쉬는 중".into();
                    Self::hanok_lift_mood(p, 11, 2, 0.22);
                    stop.until = now + self.hanok_rng.range(5.0, 11.0);
                }
                Outing::Shop => self.community_shop_buy(i),
                _ => {
                    let on_bridge = hanok::deck_y(self.pets[i].pos[0], self.pets[i].pos[2]) > 0.5;
                    let p = &mut self.pets[i];
                    p.hint = if on_bridge { "🌉 아치 다리 위에서 강바람을 쐬는 중" } else { "한옥 마을 풍경을 보는 중" }.into();
                    // 강바람·연못·정자 풍경 — 기분이 맑아진다.
                    Self::hanok_lift_mood(p, 7, 2, 0.22);
                    stop.until = now + self.hanok_rng.range(3.0, 7.0);
                }
            }
        }
    }

    /// v5.8.0 — 하루 1회 로켓 발사 연출(로그)과 착륙 완료 시 **1억 원 균등 배당**(v5.9.8 300명 × 333,333원 + 나머지 100원).
    pub(crate) fn rocket_tick(&mut self, dt: f32) {
        use crate::rocket;
        let clock = self.clock;
        let prev = clock - dt;
        let crossed = |at: f32| ((clock - at) / rocket::DAY).floor() > ((prev - at) / rocket::DAY).floor();
        let day_of = |at: f32| ((clock - at) / rocket::DAY).floor() as i64;
        if crossed(rocket::COUNTDOWN_START) {
            self.rocket_log_day = day_of(rocket::COUNTDOWN_START);
            self.push_log(MERCHANT, MERCHANT, "🚀 로켓 마을 — 발사 카운트다운 시작 · 재사용 부스터 점검 완료 (미래시 연구단지 재정비·배터리 충전·부품 연구)".to_string());
        }
        if crossed(rocket::IGNITION) {
            self.push_log(MERCHANT, MERCHANT, "🔥 로켓 점화 — 재사용 부스터 이륙 · 상승".to_string());
        }
        if crossed(rocket::DONE) {
            let d = day_of(rocket::DONE);
            if self.rocket_last_day < d {
                let n = self.pets.len();
                let each = rocket::REVENUE / n.max(1) as i64;
                // v5.9.8 — 300마리: 나눠떨어지지 않는 나머지(100원)는 앞 번호부터 1원씩 더해 **합계는 정확히 1억 원**.
                let rem = rocket::REVENUE - each * n as i64;
                let mut paid = 0i64;
                for i in 0..n {
                    let give = each + if (i as i64) < rem { 1 } else { 0 };
                    self.pets[i].wallet.money += give;
                    self.record(DealKind::Rocket, i, i, None, "🚀 로켓 발사 수익 균등 배당 (1인당)".to_string(), give);
                    paid += give;
                }
                self.rocket_launches += 1;
                self.rocket_revenue_total += rocket::REVENUE;
                self.rocket_dividend_total += paid;
                self.rocket_last_day = d;
                self.rocket_last_each = each;
                self.rocket_last_clock = clock;
                for i in 200..n {
                    self.pets[i].hint = "🎉 로켓 수직 착륙 완료 · 오늘의 균등 배당을 받았어요".to_string();
                }
                self.push_log(MERCHANT, MERCHANT, format!(
                    "🚀 로켓 발사 완료 · 수직 착륙 — 오늘 수익 {} · {}명 전원 완전 균등 배당 1인당 {} ({}×{}={})",
                    econ::short_money(rocket::REVENUE), n, econ::short_money(each), n, econ::short_money(each), econ::short_money(paid)
                ));
                self.push_log(MERCHANT, MERCHANT, "🛠️ 미래시 연구단지 — 재사용 로켓 부스터 재정비 · 배터리 충전 · 부품 연구 완료 (다음 발사 준비)".to_string());
            }
        }
    }
}

// ---------------------------------------------------------------- v5.5.0 자율 나들이(무상 버스·열차)
/// 자율 타 도시 나들이 — 스크립트로 묶어 두지 않고 스스로 떠나고 돌아온다(저장하지 않음).
#[derive(Clone, Copy)]
struct CityTrip {
    /// 0 출발 정류장으로 · 1 탑승 · 2 타 도시 방문 중 · 3 귀가 정류장으로 · 4 복귀 탑승
    leg: u8,
    bus: bool,
    from_mirae: bool,
    leg_start: f32,
    dest: Point,
    partner: i16,
}
const TRIP_RIDE_SECS: f32 = 40.0;
const TRIP_VISIT_SECS: f32 = 150.0;

/// 정류장 좌표 — 다리 입구 도로변(탑승 차선). from_mirae 쪽은 서쪽 차선, 해솔 쪽은 동쪽 차선.
fn trip_stop(from_mirae: bool, bus: bool, returning: bool) -> Point {
    let x = if from_mirae { BRIDGE_X1 } else { BRIDGE_X0 };
    let base = if bus { -50.0 } else { -110.0 };
    let lane = if from_mirae { -BUS_LANE_OFFSET } else { BUS_LANE_OFFSET };
    if returning { (BRIDGE_X0 + BRIDGE_X1 - x, base - lane) } else { (x, base + lane) }
}

impl World {
    fn neighbors(&self)->Vec<(usize,Vec<usize>)>{
        let mut cells=std::collections::HashMap::<(i32,i32),Vec<usize>>::new();
        let mut out=Vec::new();
        for (i,p) in self.pets.iter().enumerate(){
            if p.at_home || p.pos[1]>1. || self.driving_bus(i) {continue}
            let x=(p.pos[0]/2.).floor() as i32;
            let z=(p.pos[2]/2.).floor() as i32;
            let mut near=Vec::new();
            for dx in -1..=1 {for dz in -1..=1 {
                if let Some(ids)=cells.get(&(x+dx,z+dz)){near.extend_from_slice(ids);}
            }}
            if !near.is_empty(){out.push((i,near));}
            cells.entry((x,z)).or_default().push(i);
        }
        out
    }
    fn city_tick(&mut self,dt:f32){
        let t=self.clock.rem_euclid(7200.);
        let h=(t/300.) as usize;
        let u=t-h as f32*300.;
        // 매시 정각 — 나들이를 떠날 로봇이 스스로 정한다(강제 아님).
        if h<15 && u<dt && !self.night() { self.maybe_start_trips(); }
        for i in (44..56).chain(100..200) {
            if self.driving_bus(i) { continue; } // 운행 중 기사는 transit_tick 이 버스 자리에 둔다
            if self.trips[i].is_some() { self.city_trip_tick(i,dt); continue; }
            // v5.5.0 — 44~55(해솔) · 100~199(미래시) 모두 자율 이동만 한다(스크립트 강제 없음).
            if i>=100 { self.local_life(i,dt); }
            else if !self.talking(i) { self.walk(i,dt); }
        }
        // v5.8.0 — 로켓 마을 자율 주민 50명(200~249)은 자기 마을(광장·발사대 전망·승강장·상가 거리·기차역)을 산책한다.
        for i in crate::rocket::FIRST..crate::district::FIRST {
            if !self.talking(i) { self.rocket_life(i, dt); }
        }
        // v5.9.8 — 금융허브 동쪽 달빛 정원 마을 주민 50명(250~299)은 새 주거지와 금융허브 광장을 오간다.
        for i in crate::district::FIRST..crate::hanok::FIRST {
            if !self.talking(i) { self.district_life(i, dt); }
        }
        // v5.9.18 — 한옥 강변 마을 주민 100명(300~399)은 S자 강굽이 양쪽 마을·연못·정자·아치 다리·저잣거리를 오간다.
        for i in crate::hanok::FIRST..ACTOR_COUNT {
            if !self.talking(i) { self.hanok_life(i, dt); }
        }
        // 짝꿍(해솔 44+k ↔ 미래 100+k)이 실제로 가까이 마주치면 그때 친밀도·교류.
        for k in 0..12 { self.pair_meet(k); }
    }

    fn maybe_start_trips(&mut self) {
        let mut started: Vec<usize> = Vec::new();
        for i in (44..56).chain(100..200) {
            if self.trips[i].is_some() || is_bus_driver(i) { continue; }
            let p = &self.pets[i];
            if p.at_home || p.energy < 0.42 || self.talking(i) { continue; }
            let k = if i < 56 { i - 44 } else { i - 100 };
            let chance = if k < 12 { 0.10 } else { 0.02 };
            if self.rng.f32() < chance {
                started.push(i);
            }
        }
        for i in started {
            let k = if i < 56 { i - 44 } else { i - 100 };
            let paired = k < 12;
            let partner: i16 = if paired { if i < 56 { (100 + k) as i16 } else { (44 + k) as i16 } } else { -1 };
            let from_mirae = i >= 100;
            let dest = if partner >= 0 {
                let q = &self.pets[partner as usize];
                (q.home_x, q.home_z)
            } else if from_mirae { (226.0, -80.0) } else { (548.0, -81.0) };
            let bus = self.rng.f32() < 0.6;
            self.trips[i] = Some(CityTrip { leg: 0, bus, from_mirae, leg_start: self.clock, dest, partner });
            self.pets[i].at_home = false;
            self.pets[i].stay_until = 0.0;
            self.choices[i] = Choice::default();
        }
    }

    /// 정류장까지 곧장 걷는다(자율 나들이 — 길찾기 경유점 없이 다리 입구로).
    fn trip_walk(&mut self, i: usize, tx: f32, tz: f32, speed: f32, dt: f32) {
        let p = &mut self.pets[i];
        let dx = tx - p.pos[0];
        let dz = tz - p.pos[2];
        let d = dx.hypot(dz);
        let step = (speed * dt).min(d);
        if d > 0.001 {
            p.pos[0] += dx / d * step;
            p.pos[2] += dz / d * step;
            p.yaw = dx.atan2(dz);
            p.vel = [dx / d * speed, 0., dz / d * speed];
        }
        p.pos[1] = 0.0;
        p.target = [tx, 0., tz];
        p.energy = (p.energy - dt * 0.0007).max(0.2);
        p.at_home = false;
    }

    fn city_trip_tick(&mut self, i: usize, dt: f32) {
        let Some(trip) = self.trips[i] else { return };
        let clock = self.clock;
        let speed = (DESIGNS[i].speed.clamp(1.1, 2.2) * 1.9).max(2.2);
        match trip.leg {
            0 | 3 => {
                let returning = trip.leg == 3;
                let (tx, tz) = trip_stop(trip.from_mirae, trip.bus, returning);
                self.trip_walk(i, tx, tz, speed, dt);
                let d = (self.pets[i].pos[0] - tx).hypot(self.pets[i].pos[2] - tz);
                {
                    let p = &mut self.pets[i];
                    p.hint = if returning {
                        "무료 버스·열차 타러 돌아가는 정류장으로".into()
                    } else if trip.bus {
                        "무료 버스 타러 정류장으로".into()
                    } else {
                        "무료 열차 타러 정류장으로".into()
                    };
                }
                if d < 1.0 {
                    let t = self.trips[i].as_mut().unwrap();
                    t.leg = if returning { 4 } else { 1 };
                    t.leg_start = clock;
                    // 무상교통 — 요금은 0원, 탑승 횟수와 마일리지만 쌓인다.
                    if trip.bus {
                        self.bus_rides = self.bus_rides.saturating_add(1);
                        self.bus_rides_today = self.bus_rides_today.saturating_add(1);
                    } else {
                        self.train_rides = self.train_rides.saturating_add(1);
                        self.train_rides_today = self.train_rides_today.saturating_add(1);
                    }
                    self.add_mileage(i, if trip.bus { econ::MILEAGE_BUS } else { econ::MILEAGE_TRAIN });
                    self.stamp_bit(i, 2);
                }
            }
            1 | 4 => {
                let returning = trip.leg == 4;
                let u = ((clock - trip.leg_start) / TRIP_RIDE_SECS).clamp(0.0, 1.0);
                let high = !trip.bus;
                let base = if high { -110.0 } else { -50.0 };
                // v5.8.0 — 같은 시각 같은 차로를 타는 주민끼리 완전히 겹쳐 보이지 않게 좌석을 조금씩 어긋나게 둔다.
                let lane = (if trip.from_mirae { -BUS_LANE_OFFSET } else { BUS_LANE_OFFSET }) + ((i % 3) as f32 - 1.0) * 0.9;
                let xa = if trip.from_mirae { BRIDGE_X1 } else { BRIDGE_X0 };
                let xb = if trip.from_mirae { BRIDGE_X0 } else { BRIDGE_X1 };
                let (x0, x1, z) = if returning { (xb, xa, base - lane) } else { (xa, xb, base + lane) };
                let x = x0 + (x1 - x0) * u;
                let y = bridge_deck(x, high) + if trip.bus { 0.5 } else { 0.45 };
                {
                    let p = &mut self.pets[i];
                    p.pos = [x, y, z];
                    p.target = p.pos;
                    p.yaw = if x1 > x0 { std::f32::consts::FRAC_PI_2 } else { -std::f32::consts::FRAC_PI_2 };
                    p.vel = [(x1 - x0) / TRIP_RIDE_SECS, 0., 0.];
                    p.energy = (p.energy - dt * 0.00003).clamp(0.2, 1.0);
                    p.hint = if returning {
                        if trip.bus { "무상 버스 타고 집으로" } else { "무상 열차 타고 집으로" }
                    } else if trip.bus { "무상 버스 타고 다른 도시로" } else { "무상 열차 타고 다른 도시로" }.into();
                }
                if u >= 1.0 {
                    let (ex, ez) = trip_stop(trip.from_mirae, trip.bus, returning);
                    if returning {
                        self.trips[i] = None;
                        let p = &mut self.pets[i];
                        p.pos = [ex, 0.0, ez];
                        p.vel = [0.; 3];
                        p.hint = "무료 나들이를 마치고 돌아왔어요".into();
                    } else {
                        let t = self.trips[i].as_mut().unwrap();
                        t.leg = 2;
                        t.leg_start = clock;
                        self.pets[i].pos = [ex, 0.0, ez];
                        self.pets[i].vel = [0.; 3];
                        self.arrive_other_city(i, trip);
                    }
                }
            }
            _ => {
                // 2: 타 도시 방문 — 짝꿍이 있으면 그 곁으로 걸어가 인사한다(고정 좌표 아님).
                let mut target = trip.dest;
                if trip.partner >= 0 {
                    let k = trip.partner as usize;
                    let q = &self.pets[k];
                    if !q.at_home && q.pos[1] < 1.0 && self.trips[k].is_none() {
                        target = (q.pos[0], q.pos[2]);
                    }
                }
                let p = &self.pets[i];
                let d = (p.pos[0] - target.0).hypot(p.pos[2] - target.1);
                if d < 2.2 {
                    // 목적지 곁을 천천히 맴돈다 — 서서 굳어 있지 않게.
                    let a = clock * 0.55 + i as f32;
                    target = (target.0 + 2.0 * a.cos(), target.1 + 2.0 * a.sin());
                }
                self.trip_walk(i, target.0, target.1, speed, dt);
                {
                    let p = &mut self.pets[i];
                    p.hint = if trip.from_mirae { "해솔마을 무료 나들이 중" } else { "미래시 무료 나들이 중" }.into();
                }
                let low = self.pets[i].energy < 0.3;
                if clock - trip.leg_start >= TRIP_VISIT_SECS || low {
                    let t = self.trips[i].as_mut().unwrap();
                    t.leg = 3;
                    t.leg_start = clock;
                }
            }
        }
    }

    fn arrive_other_city(&mut self, i: usize, trip: CityTrip) {
        let arriving_haesol = trip.from_mirae; // 미래시 주민이 해솔마을에 왔다
        self.add_mileage(i, econ::MILEAGE_VISIT);
        self.stamp_bit(i, 1);
        {
            let p = &mut self.pets[i];
            p.hint = if arriving_haesol { "해솔마을에 무료 나들이 왔어요" } else { "미래시에 무료 나들이 왔어요" }.into();
        }
        // 그 도시 특산품을 산다 — 무상교통으로 아낀 돈으로. 그린 등급 할인이 실제 구매가에 붙는다.
        let base = if arriving_haesol { 7_500 } else { 2_300 };
        let price = econ::discount_price(base, econ::mileage_discount_bps(self.pets[i].mileage_total));
        let urge = econ::shop_urge(self.pets[i].key);
        if self.rng.f32() < 0.55 * urge && self.pets[i].wallet.money >= price {
            self.pets[i].wallet.money -= price;
            self.factory_vault += price;
            self.factory_in += price;
            let book = if arriving_haesol { 1 } else { 2 };
            self.city_books[book] += price;
            let item = if arriving_haesol { "해솔 특산품" } else { "미래 부품 상점" };
            self.record(DealKind::Buy, i, MERCHANT, None, item.into(), -price);
            let name = self.pets[i].name;
            let place = if arriving_haesol { "해솔마을" } else { "미래시" };
            self.push_log(i, MERCHANT, format!("{}가 {}에서 '{}'을 샀어요 · {}", name, place, item, econ::short_money(price)));
        }
    }

    fn add_mileage(&mut self, i: usize, points: u32) {
        let p = &mut self.pets[i];
        p.mileage_today = p.mileage_today.saturating_add(points);
        p.mileage_total = p.mileage_total.saturating_add(points);
    }

    /// 오늘의 스탬프(방문 + 탑승 + 교류)를 모두 모은 선착순 20명에게 소액 보너스 — 금고 여력 안에서.
    fn stamp_bit(&mut self, i: usize, bit: u8) {
        self.pets[i].stamps |= bit;
        if self.pets[i].stamps & 0b111 != 0b111 || self.pets[i].stamps & 8 != 0 {
            return;
        }
        if self.stamp_claims_today >= econ::STAMP_LIMIT {
            return;
        }
        let bonus = econ::vault_capped(self.factory_vault, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
        if bonus <= 0 {
            return;
        }
        self.factory_vault -= bonus;
        self.pets[i].wallet.money += bonus;
        self.pets[i].stamps |= 8;
        self.stamp_paid += bonus;
        self.stamp_paid_today += bonus;
        self.stamp_claims_today += 1;
        let name = self.pets[i].name;
        self.record(DealKind::Stamp, i, MERCHANT, None, "일일 스탬프 릴레이 보너스".into(), bonus);
        self.push_log(
            i,
            i,
            format!(
                "{}: 일일 스탬프 릴레이 달성! {} (선착순 {}/{})",
                name,
                econ::short_money(bonus),
                self.stamp_claims_today,
                econ::STAMP_LIMIT
            ),
        );
    }

    /// 짝꿍 두 로봇(해솔 44+k ↔ 미래 100+k)이 실제로 가까이 마주치면 친밀도·교류.
    fn pair_meet(&mut self, k: usize) {
        if k >= 12 { return; }
        let (a, b) = (44 + k, 100 + k);
        if a >= self.pets.len() || b >= self.pets.len() { return; }
        if self.pets[a].at_home || self.pets[b].at_home { return; }
        if self.pets[a].pos[1] > 1.0 || self.pets[b].pos[1] > 1.0 { return; }
        let dx = self.pets[a].pos[0] - self.pets[b].pos[0];
        let dz = self.pets[a].pos[2] - self.pets[b].pos[2];
        if dx.hypot(dz) > 2.5 { return; }
        if self.clock < self.pair_meet_at[k] { return; }
        self.pair_meet_at[k] = self.clock + 420.0;
        for (i, j) in [(a, b), (b, a)] {
            let p = &mut self.pets[i];
            p.affinity[j] = (p.affinity[j] + 0.18).min(1.0);
            set_state(p, 2 * VARIANT_COUNT, 0.86);
        }
        let (na, nb) = (self.pets[a].name, self.pets[b].name);
        self.pets[a].hint = format!("{}를 만나 교류했어요", nb);
        self.pets[b].hint = format!("{}를 만나 교류했어요", na);
        let f = &mut self.families[k];
        f.visits = f.visits.saturating_add(1);
        let born_now = f.visits >= 3 && f.born == 0. && self.pets[a].affinity[b].min(self.pets[b].affinity[a]) >= 0.7;
        if born_now {
            let profiles = crate::persona::roster();
            for e in 0..6 { f.mix[e] = (profiles[a].mix[e] + profiles[b].mix[e]) * 0.5; }
            f.born = self.clock;
        }
        if born_now {
            // 6단계 세대 전승: 시작 10개 + 부모 말 일부만 물려받는다.
            let prof = crate::voice::profile(a);
            let child = crate::mind::Mind::inherit(
                &mut self.rng, prof.axes, prof.arch,
                [&self.pets[a].mind.clone(), &self.pets[b].mind.clone()],
            );
            let (ciq, cknown) = (child.iq(), child.known_count);
            if k < self.child_minds.len() { self.child_minds[k] = Some(child); }
            self.push_log(a, b, format!("{}와 {}의 아이 별솔{} 탄생 · IQ {} · 아는 말 {}개", na, nb, k + 1, ciq, cknown));
        }
        self.add_mileage(a, econ::MILEAGE_INTERACT);
        self.add_mileage(b, econ::MILEAGE_INTERACT);
        self.stamp_bit(a, 4);
        self.stamp_bit(b, 4);
    }

    /// 자정(24:00 · t=5400) 정산 — 오늘의 이동·교류왕 Top 10 · 일일 기록 초기화.
    /// (v5.6.0 — 버스 기사 급여는 자정이 아니라 **근무조가 끝나는 교대 시각**(22:00 주간조 · 06:00 야간조)에 정산한다.)
    fn settle_midnight(&mut self) {
        // 오늘의 이동·교류왕 Top 10 — 마일리지 순. 상금은 금고의 8% 한도 안에서 비례 감액.
        let mut order: Vec<usize> = (0..self.pets.len()).filter(|&i| self.pets[i].mileage_today > 0).collect();
        order.sort_by(|&a, &b| {
            self.pets[b].mileage_today.cmp(&self.pets[a].mileage_today)
                .then(self.pets[b].mileage_total.cmp(&self.pets[a].mileage_total))
                .then(a.cmp(&b))
        });
        let top: Vec<usize> = order.into_iter().take(10).collect();
        for p in self.pets.iter_mut() { p.crown = false; }
        let base_total: i64 = econ::KING_PRIZES.iter().sum();
        let pool = econ::vault_capped(self.factory_vault, base_total, econ::KING_VAULT_BPS);
        let mut kings: Vec<KingEntry> = Vec::with_capacity(top.len());
        let mut paid_king = 0i64;
        for (rank, &i) in top.iter().enumerate() {
            let mileage = self.pets[i].mileage_today;
            let prize = (econ::KING_PRIZES[rank] * pool / base_total).max(0).min(self.factory_vault);
            if prize > 0 {
                self.factory_vault -= prize;
                self.pets[i].wallet.money += prize;
                self.king_paid += prize;
                self.king_paid_today += prize;
                paid_king += prize;
                self.record(DealKind::King, i, MERCHANT, None, format!("오늘의 이동·교류왕 {}위 상금", rank + 1), prize);
            }
            self.pets[i].crown = true;
            kings.push(KingEntry { id: i, mileage, prize });
        }
        if let Some(first) = kings.first() {
            let name = self.pets[first.id].name;
            self.push_log(
                MERCHANT,
                MERCHANT,
                format!(
                    "자정 정산 — 오늘의 이동·교류왕 1위 {} ({}마일 · {}원) · 상금 {}",
                    name,
                    first.mileage,
                    first.prize,
                    econ::short_money(paid_king)
                ),
            );
        } else {
            self.push_log(
                MERCHANT,
                MERCHANT,
                "자정 정산 — 오늘의 이동왕 없음".to_string(),
            );
        }
        self.last_kings = kings;
        // 오늘 기록 초기화.
        for p in self.pets.iter_mut() {
            p.mileage_today = 0;
            p.stamps = 0;
        }
        self.bus_rides_today = 0;
        self.train_rides_today = 0;
        self.driver_trips = [0; 4];
        self.stamp_claims_today = 0;
        self.stamp_paid_today = 0;
        self.driver_wage_today = 0;
        self.driver_each_today = [0; 8];
        self.king_paid_today = 0;
        self.mind_midnight();
    }

    /// v5.6.0 — 근무조가 끝날 때(22:00 주간조 · 06:00 야간조) 그 조 4명의 급여를 금고 여력 안에서 정산한다.
    /// 야간조는 야간근무 수당 +50%(상한 30,000원 · 금고 225bps) — 주간조(20,000원 · 150bps)와 똑같이 `vault_capped`.
    fn end_bus_shift(&mut self, night: bool) {
        let (crew, cap, bps, label) = if night {
            (BUS_NIGHT_DRIVERS, econ::BUS_DRIVER_NIGHT_CAP, econ::BUS_DRIVER_NIGHT_VAULT_BPS, "야간조")
        } else {
            (BUS_DRIVERS, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS, "주간조")
        };
        let mut total_wage = 0i64;
        for k in 0..4 {
            let i = crew[k];
            let slot = if night { k + 4 } else { k };
            if i >= self.pets.len() { continue; }
            let wage = econ::vault_capped(self.factory_vault, cap, bps);
            if wage <= 0 { continue; }
            self.factory_vault -= wage;
            self.pets[i].wallet.money += wage;
            self.driver_wages += wage;
            self.driver_wage_today += wage;
            self.driver_each_wages[slot] += wage;
            self.driver_each_today[slot] += wage;
            total_wage += wage;
            let trips = self.driver_trips[k];
            let who = self.pets[i].name;
            let item = if night {
                format!("버스 야간수당 · {} (+50%)", bus_name(k))
            } else {
                format!("버스 주간 일급 · {}", bus_name(k))
            };
            self.record(DealKind::Wage, i, MERCHANT, None, item, wage);
            self.push_log(
                i,
                MERCHANT,
                format!("{}: {} 버스 급여 {} (오늘 {}바퀴 운행)", who, label, econ::short_money(wage), trips),
            );
            self.pets[i].hint = if night {
                format!("🌙 야간조 운행 마침 · 야간수당 {} 받고 퇴근", econ::short_money(wage))
            } else {
                format!("☀️ 주간조 운행 마침 · 일급 {} 받고 퇴근", econ::short_money(wage))
            };
        }
        // 다음 근무조가 버스를 그대로 이어받는다 — 버스 4대는 24시간 멈추지 않는다.
        let (next, next_label) = if night { (BUS_DRIVERS, "주간조") } else { (BUS_NIGHT_DRIVERS, "야간조") };
        for k in 0..4 {
            let i = next[k];
            if i < self.pets.len() {
                self.pets[i].at_home = false;
                self.pets[i].hint = format!("🚌 {} 출근 · {} 인계받음", next_label, bus_name(k));
            }
        }
        let (out, inc) = if night { ("야간조", "주간조") } else { ("주간조", "야간조") };
        self.push_log(
            MERCHANT,
            MERCHANT,
            format!(
                "🔄 버스 기사 교대 — {} 퇴근 → {} 출근 · 4대 24시간 대순환 계속 · 급여 {}",
                out,
                inc,
                econ::short_money(total_wage)
            ),
        );
    }

    /// v5.6.0 — 대순환 버스 운행 집계 · 근무조 교대·급여 · 기사 위치 · 자산 격차 경고(1분마다).
    fn transit_tick(&mut self, dt: f32) {
        let clock = self.clock;
        let prev = clock - dt;
        let t = clock.rem_euclid(7200.);
        let pt = prev.rem_euclid(7200.);
        // 한 바퀴 완주 = 1회 운행.
        for k in 0..BUS_COUNT {
            let d = bus_laps(k, clock) - bus_laps(k, prev);
            if d > 0 {
                let d = d.min(4) as u32;
                self.driver_trips[k] = self.driver_trips[k].saturating_add(d);
                self.driver_trips_total[k] = self.driver_trips_total[k].saturating_add(d);
            }
        }
        // 교대 — 22:00(t=4800): 주간조 퇴근 · 06:00(7200 경계): 야간조 퇴근.
        if ((clock - 4800.0) / 7200.0).floor() > ((prev - 4800.0) / 7200.0).floor() {
            self.end_bus_shift(false);
        }
        if (clock / 7200.0).floor() > (prev / 7200.0).floor() {
            self.end_bus_shift(true);
        }
        // 자정 정산(24:00).
        if t >= 5400.0 && pt < 5400.0 {
            self.settle_midnight();
        }
        // 지금 근무조 4명 — 24시간 대순환 버스 자리에 함께 움직인다.
        // v5.7.0 — 교대 준비 30분(21:30~22:00 · 05:30~06:00)에는 기사가 버스에 타지 않는다.
        //            버스는 그대로 달리고(🤖 자율주행) 기사 급여는 이 시간에 지급되지 않는다.
        let night_now = bus_shift_is_night(clock);
        let gap = bus_shift_is_handover_gap(clock);
        let prev_gap = bus_shift_is_handover_gap(prev);
        let crew = if night_now { BUS_NIGHT_DRIVERS } else { BUS_DRIVERS };
        if gap && !prev_gap {
            self.push_log(
                MERCHANT,
                MERCHANT,
                "🤖 버스 4대 자율주행 전환 — 로봇 기사 교대 준비 30분 (기사 미탑승 · 급여 없음 · 무상교통 0원)".to_string(),
            );
        }
        for k in 0..BUS_COUNT {
            let i = crew[k];
            if i >= self.pets.len() { continue; }
            let trips = self.driver_trips[k];
            if gap {
                // 기사는 버스를 내리고 준비 시간을 보낸다 — 버스는 자율주행으로 계속 돈다.
                let p = &mut self.pets[i];
                p.hint = format!("🤖 자율주행 중 — 잠시 기사 없이 {} 스스로 달린다 (오늘 {}바퀴)", bus_name(k), trips);
                continue;
            }
            let pose = bus_pose(k, clock);
            let p = &mut self.pets[i];
            p.at_home = false;
            p.vel = [0.0; 3];
            p.pos = [pose.x, pose.y + 0.85, pose.z];
            p.target = p.pos;
            p.yaw = pose.yaw;
            p.energy = (p.energy - dt * 0.00002).clamp(0.3, 1.0);
            p.hint = if night_now {
                format!("🌙 야간조 버스 기사 · {} 운전 중 · 야간수당 +50% (오늘 {}바퀴)", bus_name(k), trips)
            } else {
                format!("🚌 주간조 버스 기사 · {} 운전 중 (오늘 {}바퀴)", bus_name(k), trips)
            };
        }
        // 자산 격차 10배 경고 — 넘어설 때 로그에 1회.
        if self.clock >= self.next_wealth_check_at {
            self.next_wealth_check_at = self.clock + 60.0;
            let (r10, rmm, alert) = self.wealth_spread();
            if alert && !self.wealth_alert_logged {
                self.wealth_alert_logged = true;
                self.push_log(
                    BANKER,
                    BANKER,
                    format!(
                        "⚠️ 자산 격차 {:.1}배 초과 — 상위 10% ÷ 하위 10% (최고 ÷ 최저 {:.1}배) · 경제 점검 필요",
                        r10, rmm
                    ),
                );
            } else if !alert {
                self.wealth_alert_logged = false;
            }
        }
    }

    pub fn city_json(&self)->String {
        let mut activities=[0usize;7];
        for i in 100..200 {
            let index=if self.pets[i].at_home {0}
            else if self.trips[i].is_some() {6}
            else { match self.choices[i].goal {
                Outing::Charge=>1, Outing::Shop=>2, Outing::Play=>3, Outing::Social=>4, _=>5
            }};
            activities[index]+=1;
        }
        let kids=self.families.iter().enumerate().filter(|(_,f)|f.born>0.).map(|(k,f)|{
            let style=(0..6).max_by(|&a,&b|f.mix[a].total_cmp(&f.mix[b])).unwrap();
            format!(r#"{{"k":{},"born":{},"style":"{}","mix":{:?},"reaction":"{}"}}"#,k,f.born,crate::persona::STYLE_NAMES[style],f.mix,crate::states::EMOTIONS[f.reaction as usize])
        }).collect::<Vec<_>>().join(",");
        let c=self.council;
        let president=if c.term==0 {-1} else {c.president as i32};
        let name=if c.term==0 {"선거 준비 중"} else {self.pets[c.president].name};
        let (term,votes,built,stage)=(c.term,c.votes,c.built,c.built/STAGE_COST);
        let work=WORKS.get(stage as usize).unwrap_or(&"완공");
        format!(r#""city":{{"president":{president},"leader":"{name}","term":{term},"votes":{votes},"built":{built},"stage":{stage},"work":"{work}","books":{:?},"living":{},"activities":{:?},"children":[{}]}},"#,self.city_books,self.local_sales,activities,kids)
    }
}

#[cfg(test)]
mod twin_tests{
    use super::*;
    #[test]
    fn twins_keep_471_and_inherit(){
        let mut w=World::new();
        w.pets[99].wallet.money=1234567;w.pets[2].affinity[99]=0.91;w.solar_hours[99]=12.;
        let mut w=crate::store::decode_world(&crate::store::encode_world_as(&w,11)).unwrap();
        assert_eq!(w.pets.len(),ACTOR_COUNT);assert_eq!(w.pets[99].wallet.money,1234567);
        assert_eq!(w.pets[2].affinity[99],0.91);assert_eq!(w.solar_hours[99],12.);
        let initial=w.total_money()-w.money_created();
        // v5.5.0 — 스크립트 대신 실제로 마주치면 친밀도가 오르고, 세 번 만나면 별솔이 태어난다.
        for round in 0..3 {
            w.trips.fill(None);
            w.clock = 1000.0 + round as f32 * 500.0;
            w.pets[44].at_home = false; w.pets[100].at_home = false;
            w.pets[44].pos = [600.0, 0.0, -80.0];
            w.pets[100].pos = [600.2, 0.0, -79.9];
            w.tick(0.05);
        }
        assert_eq!(w.families[0].visits, 3);
        assert!(w.families[0].born > 0.);
        let profiles=crate::persona::roster();
        for e in 0..6 {assert_eq!(w.families[0].mix[e],(profiles[44].mix[e]+profiles[100].mix[e])*0.5);}
        assert!(w.pets[44].affinity[100] >= 0.7);
        // 무료 나들이와 무상교통은 돈을 새로 만들지 않는다(옮겨질 뿐).
        let back=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(back.families[0].born, w.families[0].born);
        assert!((w.total_money()-w.money_created()-initial).abs()<=2);
    }
    #[test]
    fn free_choice_and_visit_save_round_trip() {
        let mut w=World::new();
        w.clock=299.5;
        w.pets[100].energy=0.21;
        w.tick(0.5);
        assert!(!w.visiting[0]);
        assert_eq!(w.choices[100].goal,Outing::Charge);
        w.visiting[2]=true;w.local_sales=12500;
        let restored=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(restored.visiting,w.visiting);assert_eq!(restored.local_sales,12500);
        let old=crate::store::decode_world(&crate::store::encode_world_as(&w,12)).unwrap();
        assert_eq!(old.visiting,[false;12]);
        assert_eq!(old.pets[100].wallet.money,w.pets[100].wallet.money);
    }

    #[test]
    fn night_walk_returns_from_park() {
        let mut w=World::new();
        w.clock=6000.;
        let i=152;
        let p=&mut w.pets[i];
        p.at_home=true;
        p.energy=1.;
        p.stay_until=0.;
        // A resident may choose another rest, but must be able to leave before sunrise.
        for _ in 0..360 {
            w.clock+=0.5;
            w.local_life(i,0.5);
            if !w.pets[i].at_home {break;}
        }
        assert!(!w.pets[i].at_home);
        w.choices[i]=Choice{goal:Outing::Park,point:(548.,-51.5),..Choice::default()};
        let mut reached=false;
        for _ in 0..800 {
            w.clock+=0.5;
            w.local_life(i,0.5);
            reached |= (w.pets[i].pos[2]+95.).abs()<0.7;
            if w.choices[i].goal==Outing::Decide {break;}
        }
        assert!(reached);
        assert_eq!(w.choices[i].park_leg,0);
        assert!((w.pets[i].pos[2]+51.5).abs()<0.8);
    }

    #[test]
    fn playground_and_charger_only_act_after_arrival(){
        let mut w=World::new();
        w.clock=1500.;
        w.factory_vault=10000;
        let i=134;
        let balance=w.total_money();
        for goal in [Outing::Play,Outing::Charge] {
            let p=&mut w.pets[i];p.energy=0.5;
            let point=(p.home_x,p.home_z);
            w.choices[i]=Choice{goal,point,..Choice::default()};
            let before=p.skill;
            w.local_life(i,0.5);
            if goal==Outing::Play {
                assert_eq!(before,w.pets[i].skill);
                w.clock+=8.;
                w.local_life(i,0.5);
                assert!(w.pets[i].skill>before);
                assert_eq!(balance,w.total_money());
            }else{assert!(w.pets[i].energy>0.9);}
        }
        assert_eq!(w.pets[i].wallet.jobs,0);
    }

    #[test]
    fn mirae_afternoon_has_no_frozen_or_stacked_residents() {
        // Day 2, 13:31. The simulation starts at 06:00, five seconds per minute.
        let mut w=World::new();
        w.catch_up(7200.+451.*5.);
        assert!(w.pets[100..].iter().all(|p|p.wallet.jobs==0));
        let start:Vec<_>=w.pets.iter().map(|p| p.pos).collect();
        let mut travel=vec![0.0f32;w.pets.len()];
        for _ in 0..40 {
            w.tick(0.5);
            for i in 100..200 {
                let p=w.pets[i].pos;
                travel[i]=travel[i].max((p[0]-start[i][0]).hypot(p[2]-start[i][2]));
            }
        }
        let moving=travel[100..].iter().filter(|&&d| d>1.).count();
        let stacked=(100..200).filter(|&i| (100..i).any(|j| {
            (start[i][0]-start[j][0]).hypot(start[i][2]-start[j][2])<0.01
        })).count();
        eprintln!("13:31 +20s: moving={moving}, stacked={stacked}");
        assert!(moving>=80);
        assert_eq!(stacked,0);
    }

    // ---------------------------------------------------------------- v5.5.0 무상교통 · 자율 이동
    #[test]
    fn city_residents_are_no_longer_scripted_onto_the_plaza_or_bridge() {
        // 옛 스크립트(visiting · commute_place · lerp_city)가 남긴 문구·강제 좌표가 없어야 한다.
        let mut w = World::new();
        let old_hints = [
            "교류 광장에서 친구 맞이", "환승역으로 이동", "도시 순환버스 탑승",
            "해솔 미래선 열차 탑승", "해솔 관광과 교류", "미래시 관광과 교류", "귀가편 대기",
        ];
        for step in 0..900 {
            w.tick(1.0);
            assert!(w.visiting.iter().all(|v| !*v), "visiting 강제가 되살아났다");
            for i in (44..56).chain(100..112) {
                let h = w.pets[i].hint.as_str();
                assert!(!old_hints.contains(&h), "{}: 옛 스크립트 힌트 {h}", w.pets[i].name);
            }
            let _ = step;
        }
        // 한 사람도 새 스크립트 없이 각자 자율 로직으로 움직인다 — 선택(choices)도 스스로 고른다.
        let roaming = (100..200).filter(|&i| !matches!(w.choices[i].goal, Outing::Decide)).count();
        assert!(roaming >= 60, "자율 선택 로직이 도는 로봇 {roaming}");
    }

    #[test]
    fn free_trips_charge_zero_won_and_earn_mileage() {
        let mut w = World::new();
        w.factory_vault = 0; // 금고가 비어 있어도 무상 탑승은 그대로
        let i = 100;
        w.clock = 400.0; // t=400 (06:00 기준 07:20) — 시간 경계 아님
        w.pets[i].at_home = false;
        w.pets[i].energy = 0.8;
        let (sx, sz) = trip_stop(true, true, false); // 미래시 → 해솔 무상 버스 정류장
        w.pets[i].pos = [sx, 0.0, sz];
        w.choices[i] = Choice::default();
        let money_before = w.pets[i].wallet.money;
        let initial = w.total_money() - w.money_created();
        w.trips[i] = Some(CityTrip { leg: 0, bus: true, from_mirae: true, leg_start: w.clock, dest: (226.0, -80.0), partner: -1 });
        w.tick(0.5);
        // 탑승 — 요금 0원(잔고 그대로), 탑승 횟수·마일리지·스탬프만 쌓인다.
        assert_eq!(w.pets[i].wallet.money, money_before, "무상교통인데 돈이 빠졌다");
        assert_eq!(w.bus_rides_today, 1);
        assert_eq!(w.bus_rides, 1);
        assert_eq!(w.city_books[0], 0, "교통 수입은 0원이어야 한다");
        assert_eq!(w.pets[i].mileage_today, econ::MILEAGE_BUS);
        assert_eq!(w.pets[i].stamps & 2, 2);
        // 다리를 건너 타 도시에 닿으면 방문 마일리지·스탬프.
        for _ in 0..120 { w.tick(0.5); if w.trips[i].map(|t| t.leg).unwrap_or(0) == 2 { break; } }
        assert_eq!(w.trips[i].map(|t| t.leg), Some(2), "무료 나들이가 도착하지 못했다: {:?}", w.pets[i].hint);
        assert!(w.pets[i].mileage_today >= econ::MILEAGE_BUS + econ::MILEAGE_VISIT);
        assert_eq!(w.pets[i].stamps & 1, 1);
        assert_eq!(w.city_books[0], 0);
        // 돌아오기까지 — 요금은 여전히 0원, 다른 도시 특산품 구매만 잔고에서 나간다.
        for _ in 0..600 { w.tick(0.5); if w.trips[i].is_none() { break; } }
        assert!(w.trips[i].is_none(), "무료 나들이가 돌아오지 못했다: {:?}", w.pets[i].hint);
        assert_eq!(w.city_books[0], 0);
        assert!(w.bus_rides >= 2, "복귀 탑승도 무상 버스로 집계");
        // 무상교통은 돈을 옮기지도 새로 만들지도 않는다(공장 생산만 새 돈).
        assert_eq!(w.total_money() - w.money_created(), initial);
    }

    #[test]
    fn driver_wage_and_king_prizes_never_exceed_the_vault() {
        // 금고가 0이면 아무도 받지 못한다(마이너스·무한 발행 금지) — 교대 급여 정산도 마찬가지.
        let mut w = World::new();
        let cash0 = w.total_money();
        w.end_bus_shift(false);
        w.end_bus_shift(true);
        w.settle_midnight();
        assert_eq!(w.driver_wages, 0);
        assert_eq!(w.king_paid, 0);
        assert_eq!(w.factory_vault, 0);
        assert_eq!(w.total_money(), cash0);

        // 주간조(22:00 교대) — 금고 1,000,000원: 1인 1.5% 한도(최대 20,000원) 안에서 지급.
        w.factory_vault = 1_000_000;
        for k in 0..12 { w.pets[44 + k].mileage_today = 100 - k as u32 * 5; w.pets[100 + k].mileage_today = 90 - k as u32 * 5; }
        for k in 0..4 { w.driver_trips[k] = 16; }
        let before = w.total_money();
        let made = w.money_created();
        w.end_bus_shift(false);
        let mut vault = 1_000_000i64;
        let mut expect_day = 0i64;
        let mut first_wage = 0i64;
        for k in 0..4 {
            let wge = econ::vault_capped(vault, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS);
            if k == 0 { first_wage = wge; }
            vault -= wge;
            expect_day += wge;
        }
        assert!(first_wage > 0 && first_wage <= 20_000);
        assert_eq!(w.driver_wages, expect_day);
        assert_eq!(w.pets[BUS_DRIVERS[0]].wallet.money, econ::START_MONEY + first_wage);
        assert_eq!(w.driver_each_wages[0], first_wage);

        // 야간조(06:00 교대) — 같은 금고에서 +50% 야간수당(금고 225bps · 상한 30,000원).
        let vault_before_night = w.factory_vault;
        w.end_bus_shift(true);
        let mut vault_n = vault_before_night;
        let mut expect_night = 0i64;
        let mut first_night = 0i64;
        for k in 0..4 {
            let wge = econ::vault_capped(vault_n, econ::BUS_DRIVER_NIGHT_CAP, econ::BUS_DRIVER_NIGHT_VAULT_BPS);
            if k == 0 { first_night = wge; }
            vault_n -= wge;
            expect_night += wge;
        }
        assert!(first_night > 0);
        let same_vault_day = econ::vault_capped(vault_before_night, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS);
        assert_eq!(first_night, same_vault_day * 3 / 2, "야간조는 같은 금고 기준 주간조의 +50% 수당");
        assert!(first_night <= econ::BUS_DRIVER_NIGHT_CAP);
        assert_eq!(w.driver_wages, expect_day + expect_night);
        assert_eq!(w.driver_each_wages[4], first_night);
        assert_eq!(w.pets[BUS_NIGHT_DRIVERS[0]].wallet.money, econ::START_MONEY + first_night);
        // 큰 금액이면 상한에 닿는다 — 주간 20,000원 · 야간 30,000원.
        assert_eq!(econ::vault_capped(10_000_000, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS), 20_000);
        assert_eq!(econ::vault_capped(10_000_000, econ::BUS_DRIVER_NIGHT_CAP, econ::BUS_DRIVER_NIGHT_VAULT_BPS), 30_000);
        // 장부에 야간수당 줄이 명확히 남는다.
        assert!(w.deals.iter().any(|d| d.kind == DealKind::Wage && d.item.contains("버스 야간수당")));
        assert!(w.deals.iter().any(|d| d.kind == DealKind::Wage && d.item.contains("버스 주간 일급")));
        assert!(w.factory_vault >= 0);

        // 이동왕 Top 10 — 금고의 8% 한도 안에서 비례 감액, 1위가 가장 많이.
        let vault_after = w.factory_vault;
        let pool = econ::vault_capped(vault_after, econ::KING_PRIZES.iter().sum(), econ::KING_VAULT_BPS);
        let base_total: i64 = econ::KING_PRIZES.iter().sum();
        let expect_king: i64 = econ::KING_PRIZES.iter().map(|b| b * pool / base_total).sum();
        w.settle_midnight();
        assert_eq!(w.king_paid, expect_king);
        assert!(w.king_paid <= pool);
        assert_eq!(w.last_kings.len(), 10);
        assert!(w.last_kings[0].prize >= w.last_kings[9].prize);
        assert!(w.last_kings[0].prize <= econ::KING_PRIZES[0]);
        let crown_count = w.pets.iter().filter(|p| p.crown).count();
        assert_eq!(crown_count, 10);
        assert!(w.pets.iter().all(|p| p.mileage_today == 0), "오늘 마일리지는 자정에 초기화");
        // 엔진 밖 돈은 생기지 않았고 금고는 음수가 아니다(옮겨졌을 뿐).
        assert_eq!(w.factory_vault, vault_after - w.king_paid);
        assert!(w.factory_vault >= 0);
        assert_eq!(w.total_money(), before);
        assert_eq!(w.money_created(), made);
        // 장부 기록이 남는다(급여 8줄 + 상금 10줄).
        assert_eq!(w.deals.iter().filter(|d| d.kind == DealKind::Wage).count(), 8);
        assert!(w.deals.iter().any(|d| d.kind == DealKind::Wage && d.amount == first_wage));
        assert!(w.deals.iter().any(|d| d.kind == DealKind::King));
        // 금고가 작아도 비례해서만 지급한다.
        let mut small = World::new();
        small.factory_vault = 50_000;
        small.pets[44].mileage_today = 30;
        let small_before = small.total_money();
        small.end_bus_shift(false);
        let mut sv = 50_000i64;
        let mut sw = 0i64;
        for _ in 0..4 { let g = econ::vault_capped(sv, 20_000, 150); sv -= g; sw += g; }
        assert_eq!(small.driver_wages, sw);
        let small_pool = econ::vault_capped(small.factory_vault, econ::KING_PRIZES.iter().sum(), 800);
        let small_expect: i64 = econ::KING_PRIZES.iter().take(1).map(|b| b * small_pool / base_total).sum();
        small.settle_midnight();
        assert_eq!(small.king_paid, small_expect);
        assert!(small.factory_vault >= 0);
        assert_eq!(small.total_money(), small_before);
    }

    #[test]
    fn stamp_relay_is_first_twenty_and_vault_linked() {
        let mut w = World::new();
        w.factory_vault = 2_000_000;
        let bonus = econ::vault_capped(2_000_000, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
        assert!(bonus > 0 && bonus <= econ::STAMP_BONUS_CAP);
        let before = w.total_money();
        let mut vault = 2_000_000i64;
        let mut expect = 0i64;
        for _ in 0..econ::STAMP_LIMIT {
            let b = econ::vault_capped(vault, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
            vault -= b;
            expect += b;
        }
        for i in 0..30 {
            w.pets[i].stamps = 0b110; // 방문·탑승은 이미 했다
            w.stamp_bit(i, 1);
        }
        assert_eq!(w.stamp_claims_today, econ::STAMP_LIMIT);
        assert_eq!(w.stamp_paid, expect);
        assert!(w.stamp_paid <= bonus * econ::STAMP_LIMIT as i64);
        assert!(w.pets[0].stamps & 8 == 8);
        assert!(w.pets[19].stamps & 8 == 8);
        assert!(w.pets[20].stamps & 8 == 0, "선착순 20명 밖은 받지 못한다");
        assert_eq!(w.total_money(), before);
        assert_eq!(w.money_created(), 0);
        // 금고가 비면 보너스도 0(선착순 자리도 소모하지 않는다).
        let mut poor = World::new();
        poor.factory_vault = 0;
        for i in 0..5 { poor.pets[i].stamps = 0b110; poor.stamp_bit(i, 1); }
        assert_eq!(poor.stamp_claims_today, 0);
        assert_eq!(poor.stamp_paid, 0);
        assert!(poor.factory_vault >= 0);
    }

    #[test]
    fn wealth_gap_over_ten_times_logs_once_and_alerts() {
        // 평범한 마을 — 10배 미만이라 경고 없음.
        let mut calm = World::new();
        let (r10, rm, alert) = calm.wealth_spread();
        assert!(r10 < 10.0 && !alert, "기본 마을 격차 {r10} / {rm}");
        for _ in 0..5 { calm.tick(0.5); }
        assert!(!calm.log.iter().any(|l| l.text.contains("자산 격차")));
        // 격차를 10배 이상으로 벌리면 경고 배지 + 로그 1회.
        let mut w = World::new();
        for i in 0..20 { w.pets[i].wallet.money = 0; w.pets[i].wallet.deposit = 0; w.pets[i].wallet.house = 1; }
        for i in 20..80 { w.pets[i].wallet.money = 90_000_000; }
        let (r10, rm, alert) = w.wealth_spread();
        assert!(r10 >= 10.0 && alert, "격차 {r10} / {rm}");
        for _ in 0..30 { w.tick(0.5); }
        let logs = w.log.iter().filter(|l| l.text.contains("자산 격차")).count();
        assert_eq!(logs, 1, "경고 로그는 1회만");
        assert!(w.wealth_alert_logged);
        let j = crate::json::world_json(&w);
        assert!(j.contains("\"wealth_alert\":true"), "장부 JSON 경고 플래그");
        assert!(j.contains("\"wealth_ratio_top10_bot10\":"));
        assert!(j.contains("\"wealth_ratio_max_min\":"));
    }

    #[test]
    fn v15_save_round_trip_and_old_save_defaults() {
        let mut w = World::new();
        w.bus_rides = 7; w.train_rides = 3; w.bus_rides_today = 2; w.train_rides_today = 1;
        w.driver_wages = 90_000; w.driver_wage_today = 20_000;
        w.driver_trips = [1, 2, 3, 4]; w.driver_trips_total = [5, 6, 7, 8];
        w.stamp_paid = 5_000; w.stamp_paid_today = 5_000; w.stamp_claims_today = 1;
        w.king_paid = 42_000; w.king_paid_today = 42_000;
        w.wealth_alert_logged = true;
        w.last_kings.push(KingEntry { id: 44, mileage: 120, prize: 42_000 });
        w.pets[44].mileage_today = 33; w.pets[44].mileage_total = 410; w.pets[44].stamps = 0b111; w.pets[44].crown = true;
        let back = crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!((back.bus_rides, back.train_rides, back.bus_rides_today, back.train_rides_today), (7, 3, 2, 1));
        assert_eq!((back.driver_wages, back.driver_wage_today), (90_000, 20_000));
        assert_eq!(back.driver_trips, [1, 2, 3, 4]);
        assert_eq!(back.driver_trips_total, [5, 6, 7, 8]);
        assert_eq!((back.stamp_paid, back.stamp_paid_today, back.stamp_claims_today), (5_000, 5_000, 1));
        assert_eq!((back.king_paid, back.king_paid_today), (42_000, 42_000));
        assert!(back.wealth_alert_logged);
        assert_eq!(back.last_kings, w.last_kings);
        assert_eq!((back.pets[44].mileage_today, back.pets[44].mileage_total, back.pets[44].stamps, back.pets[44].crown), (33, 410, 0b111, true));
        // 구버전(v14) 세이브 — 새 필드는 안전한 기본값으로.
        let old = crate::store::decode_world(&crate::store::encode_world_as(&w, 14)).unwrap();
        assert_eq!((old.bus_rides, old.train_rides, old.driver_wages, old.king_paid), (0, 0, 0, 0));
        assert!(old.last_kings.is_empty());
        assert!(!old.pets[44].crown);
        assert_eq!((old.pets[44].mileage_today, old.pets[44].mileage_total, old.pets[44].stamps), (0, 0, 0));
        assert_eq!(old.pets[44].wallet.money, w.pets[44].wallet.money);
    }

    #[test]
    fn green_grade_discount_applies_to_real_shop_purchase() {
        let mut w = World::new();
        let i = 5;
        w.pets[i].mileage_total = econ::MILEAGE_GOLD; // 골드 15% 할인
        w.pets[i].shop_ready = 0.0;
        w.pets[i].mode = Mode::Shop;
        w.pets[i].errand = Some(Purchase::Charge);
        w.pets[i].energy = 0.4;
        let base = econ::Purchase::Charge.price();
        let want = econ::discount_price(base, econ::DISCOUNT_GOLD_BPS);
        assert!(want < base);
        let before = w.pets[i].wallet.money;
        w.finish_shopping(i);
        let spent = before - w.pets[i].wallet.money;
        assert_eq!(spent, want, "실제 구매가에 할인이 반영");
        assert_eq!(w.bank_capital, econ::BANK_START);
        assert_eq!(w.money_created(), 0);
        // 할인 전에는 정가.
        let mut plain = World::new();
        plain.pets[i].mode = Mode::Shop;
        plain.pets[i].errand = Some(Purchase::Charge);
        plain.pets[i].energy = 0.4;
        let b0 = plain.pets[i].wallet.money;
        plain.finish_shopping(i);
        assert_eq!(b0 - plain.pets[i].wallet.money, base);
    }

    // ---------------------------------------------------------------- v5.6.0 24시간 대순환 버스 · 주간/야간 교대
    #[test]
    fn grand_circular_route_crosses_both_bridges_and_covers_both_cities() {
        let l = bus_route_len();
        assert!(l > 3000.0 && l < 4000.0, "대순환 한 바퀴 {l}m");
        let r = bus_route();
        let (mut hi, mut lo) = (0usize, 0usize);
        let mut top = 0.0f32;
        for p in &r.pts {
            let (x, y, z) = *p;
            if (z + 110.0).abs() < 0.5 && x > 240.0 && x < 500.0 { hi += 1; }
            if (z + 50.0).abs() < 0.5 && x > 240.0 && x < 500.0 { lo += 1; }
            if y < 0.5 {
                // 뭍에서 강 한가운데(다리 밖)를 지나면 안 된다.
                assert!(!(x > 400.0 && x < 480.0 && z > -170.0 && z < -120.0), "강 위 {x},{z}");
                assert!(!(x > 440.0 && x < 500.0 && z > -30.0 && z < 20.0), "강 위 {x},{z}");
            }
            top = top.max(y);
        }
        assert!(hi > 100 && lo > 100, "큰다리 {hi} · 작은다리 {lo} 표본");
        assert!((top - 9.0).abs() < 0.05, "다리 정상 높이 {top}");
        // 해솔 서쪽과 미래시 동쪽을 모두 돈다.
        assert!(r.pts.iter().any(|p| p.0 < -105.0 && p.2.abs() < 45.0), "해솔 서쪽 순환");
        // v5.7.0 — 외곽 큰 고리: 미래시 위쪽 5개 마을 바깥 → 연구단지(882,-110) 바깥을 크게 감싸고 →
        //          새봄마을(713,108) 굽이 → 아래쪽 마을과 수족관 사이 → 작은다리. 중앙공원 큰길은 지나지 않는다.
        assert!(r.pts.iter().any(|p| p.0 > 600.0 && p.2 < -258.0), "위쪽 마을 북쪽 외곽");
        assert!(r.pts.iter().any(|p| p.0 > 955.0 && p.2 > -170.0 && p.2 < -120.0), "연구단지 동쪽 바깥");
        assert!(r.pts.iter().any(|p| p.0 > 880.0 && p.2 < -195.0), "연구단지 북쪽 바깥");
        assert!(r.pts.iter().any(|p| p.0 > 900.0 && p.2 > -35.0), "연구단지 남동쪽 바깥");
        assert!(r.pts.iter().any(|p| p.0 > 680.0 && p.0 < 745.0 && p.2 > 150.0), "새봄마을 남쪽 굽이");
        assert!(r.pts.iter().any(|p| p.0 > 660.0 && p.0 < 680.0 && p.2 > 95.0 && p.2 < 120.0), "새봄마을 서쪽 굽이");
        assert!(r.pts.iter().any(|p| p.0 > 640.0 && p.0 < 690.0 && p.2 > 45.0 && p.2 < 70.0), "아래쪽 마을 남쪽 외곽");
        assert!(!r.pts.iter().any(|p| p.0 > 560.0 && p.0 < 830.0 && p.2 > -133.0 && p.2 < -87.0), "중앙공원 잔디는 지나지 않는다");
        assert!(!r.pts.iter().any(|p| p.0 > 686.0 && p.0 < 740.0 && p.2 > 81.0 && p.2 < 135.0 && p.1 < 0.5), "새봄마을 섬 안은 지나지 않는다");
        // 4대 — 0·1 시계, 2·3 반시계. 24시간 언제나 운행 중이고 같은 방향끼리 반 바퀴씩 떨어져 있다.
        for k in 0..4 { assert_eq!(bus_dir(k) > 0.0, k < 2); }
        for &clock in &[0.0f32, 30.0, 2400.0, 4799.0, 4800.0, 5400.0, 7199.0, 7200.0, 10000.0] {
            for k in 0..4 {
                let p = bus_pose(k, clock);
                assert!(p.service && !p.parked, "clock {clock} 버스 {k} 24시간 운행");
                assert!(p.x.is_finite() && p.y.is_finite() && p.z.is_finite() && p.yaw.is_finite());
            }
            let d01 = (bus_s(0, clock) - bus_s(1, clock)).abs();
            assert!((d01.min(l - d01) - l * 0.5).abs() < 2.0, "bus0/1 간격 {d01}");
            let d23 = (bus_s(2, clock) - bus_s(3, clock)).abs();
            assert!((d23.min(l - d23) - l * 0.5).abs() < 2.0, "bus2/3 간격 {d23}");
        }
        assert!(bus_s(0, 10.0) > bus_s(0, 0.0));
        assert!(bus_s(2, 10.0) < bus_s(2, 0.0));
        // 다리 위 높이는 실제 다리 면과 어긋나지 않는다(바퀴가 파묻히지 않게 ±12cm 안).
        for k in 0..4 {
            for i in 0..420 {
                let p = bus_pose(k, i as f32 * 1.4);
                if (p.z + 110.0).abs() < BUS_LANE_OFFSET + 0.6 && p.x > 255.0 && p.x < 485.0 {
                    assert!((p.y - bridge_deck(p.x, true)).abs() < 0.12, "큰다리 높이 {} vs {}", p.y, bridge_deck(p.x, true));
                }
                if (p.z + 50.0).abs() < BUS_LANE_OFFSET + 0.6 && p.x > 255.0 && p.x < 485.0 {
                    assert!((p.y - bridge_deck(p.x, false)).abs() < 0.12, "작은다리 높이 {} vs {}", p.y, bridge_deck(p.x, false));
                }
            }
        }
    }

    #[test]
    fn day_and_night_crews_rotate_every_shift_and_buses_never_stop() {
        let mut w = World::new();
        w.time_override = None;
        // 06:00 시작 — 주간조 4명이 운전, 야간조 4명은 쉰다.
        w.tick(0.5);
        for k in 0..4 { assert!(w.driving_bus(BUS_DRIVERS[k])); assert!(!w.driving_bus(BUS_NIGHT_DRIVERS[k])); }
        assert!(w.pets[BUS_DRIVERS[0]].hint.contains("주간조"));
        assert!(w.pets[BUS_DRIVERS[0]].hint.contains("운전 중"));
        // 22:00 직전까지 주간조.
        w.clock = 4799.0;
        w.tick(1.0);
        assert!(bus_shift_is_night(w.clock));
        // 22:00 교대 — 주간조 퇴근 · 야간조 출근(야간수당 안내).
        for k in 0..4 { assert!(!w.driving_bus(BUS_DRIVERS[k])); assert!(w.driving_bus(BUS_NIGHT_DRIVERS[k])); }
        assert!(w.pets[BUS_NIGHT_DRIVERS[0]].hint.contains("야간조"));
        assert!(w.pets[BUS_NIGHT_DRIVERS[0]].hint.contains("야간수당"));
        for k in 0..4 { let p = bus_pose(k, w.clock); assert!(p.service && !p.parked, "교대 순간에도 버스 정지 없음"); }
        // 야간조 기사는 자기 버스 자리에 타 있다.
        let pose = bus_pose(0, w.clock);
        assert!((w.pets[BUS_NIGHT_DRIVERS[0]].pos[0] - pose.x).abs() < 0.01);
        assert!((w.pets[BUS_NIGHT_DRIVERS[0]].pos[2] - pose.z).abs() < 0.01);
        // 06:00 교대 — 야간조 퇴근 · 주간조 출근.
        w.clock = 7199.0;
        w.tick(1.0);
        assert!(!bus_shift_is_night(w.clock));
        for k in 0..4 { assert!(w.driving_bus(BUS_DRIVERS[k])); assert!(!w.driving_bus(BUS_NIGHT_DRIVERS[k])); }
        assert!(w.pets[BUS_DRIVERS[0]].hint.contains("주간조"));
        // 8명 모두 버스 기사이고 서로 겹치지 않는다.
        let mut all: Vec<usize> = BUS_DRIVERS.iter().chain(BUS_NIGHT_DRIVERS.iter()).copied().collect();
        all.sort_unstable(); all.dedup();
        assert_eq!(all.len(), 8);
        assert!(all.iter().all(|&i| is_bus_driver(i)));
        assert_eq!(driver_slot(BUS_DRIVERS[0]), Some(0));
        assert_eq!(driver_slot(BUS_NIGHT_DRIVERS[3]), Some(7));
        // 야간조 2명은 해솔(44..56)·2명은 미래시(>=100) 사람.
        assert!(BUS_NIGHT_DRIVERS[0] >= 44 && BUS_NIGHT_DRIVERS[0] < 56);
        assert!(BUS_NIGHT_DRIVERS[1] >= 44 && BUS_NIGHT_DRIVERS[1] < 56);
        assert!(BUS_NIGHT_DRIVERS[2] >= 100 && BUS_NIGHT_DRIVERS[3] >= 100);
        // 하루 동안 버스별 완주(운행) 횟수가 쌓인다 — 자정 전까지 한 바퀴=1회.
        let mut w2 = World::new();
        w2.time_override = None;
        w2.catch_up(5399.0);
        for k in 0..4 {
            let exp = (BUS_SPEED * 5399.0 / bus_route_len() + BUS_PHASE[k]).floor() as u32;
            assert_eq!(w2.driver_trips[k], exp, "bus {k} 운행 횟수");
            assert!(exp >= 8, "하루 8바퀴 이상: {exp}");
        }
    }

    #[test]
    fn driverless_handover_gap_runs_buses_autonomously_without_driver_wage() {
        // v5.7.0 — 기사 교대 준비 30분(21:30~22:00 · 05:30~06:00)에는 로봇 기사가 버스에 없다.
        //            버스는 멈추지 않고 같은 속도로 🤖 자율주행하고, 그 시간에는 기사 급여가 나가지 않는다.
        let mut w = World::new();
        w.time_override = None;
        // 21:20 — 아직 주간조가 운전 중.
        w.clock = 4640.0;
        w.tick(0.5);
        assert!(!bus_shift_is_handover_gap(w.clock));
        for k in 0..4 {
            assert!(!w.bus_autonomous(k));
            assert_eq!(w.bus_driver_aboard(k), Some(BUS_DRIVERS[k]));
            assert!(w.driving_bus(BUS_DRIVERS[k]));
        }
        // 21:30:10 — 교대 준비 시작: 기사는 내리고 버스는 자율주행.
        let clock_before = w.clock;
        let before = bus_s(0, w.clock);
        let vault_before = w.factory_vault;
        let wages_before = w.driver_wages;
        w.clock = 4651.0;
        w.tick(0.5);
        assert!(bus_shift_is_handover_gap(w.clock) && bus_is_autonomous(w.clock));
        for k in 0..4 {
            assert!(w.bus_autonomous(k), "bus {k} 자율주행");
            assert_eq!(w.bus_driver_aboard(k), None, "bus {k} 기사 없음");
            assert!(!w.driving_bus(BUS_DRIVERS[k]));
            let p = bus_pose(k, w.clock);
            assert!(p.service && !p.parked && p.autonomous, "자율주행 중에도 운행 계속");
            assert!(w.pets[BUS_DRIVERS[k]].hint.contains("자율주행"));
            let d = (w.pets[BUS_DRIVERS[k]].pos[0] - p.x).abs() + (w.pets[BUS_DRIVERS[k]].pos[2] - p.z).abs();
            assert!(w.clock > 4651.0 && d >= 0.0);
        }
        // 자율주행 중에도 버스는 같은 속도로 노선을 돈다(멈추지 않는다).
        let l = bus_route_len();
        let moved = (bus_s(0, w.clock) - before).rem_euclid(l);
        assert!((moved - BUS_SPEED * (w.clock - clock_before)).abs() < 1.5, "자율주행 속도 유지 {moved}");
        assert_eq!(w.factory_vault, vault_before, "자율주행 시간에는 급여가 나가지 않는다");
        assert_eq!(w.driver_wages, wages_before);
        // 05:30~06:00 도 자율주행 — 야간조 기사가 내린다.
        let mut w2 = World::new();
        w2.time_override = None;
        w2.clock = 7111.0; // 05:31:51
        w2.tick(0.5);
        assert!(bus_shift_is_handover_gap(w2.clock));
        for k in 0..4 {
            assert!(w2.bus_autonomous(k));
            assert_eq!(w2.bus_driver_aboard(k), None);
            assert!(!w2.driving_bus(BUS_NIGHT_DRIVERS[k]));
            assert!(bus_pose(k, w2.clock).service);
        }
        // 06:00 — 주간조 출근: 다시 기사가 탄다.
        w2.clock = 7200.5;
        w2.tick(0.5);
        for k in 0..4 {
            assert!(!w2.bus_autonomous(k));
            assert_eq!(w2.bus_driver_aboard(k), Some(BUS_DRIVERS[k]));
            assert!(w2.driving_bus(BUS_DRIVERS[k]));
        }
        // 기사 자리가 없는 세계에서는 그 버스가 자율주행으로 계속 돈다 — 배정 기사 인덱스가 범위 밖이면 자율주행.
        let mut tiny = World::new();
        tiny.pets.truncate(112); // 미래시 기사 자리(112..115)가 없는 축소 세계
        tiny.clock = 100.0;
        assert!(tiny.bus_autonomous(2) && tiny.bus_autonomous(3));
        assert!(!tiny.bus_autonomous(0) && !tiny.bus_autonomous(1));
    }

    #[test]
    fn night_allowance_is_fifty_percent_more_and_vault_capped() {
        // 금고가 비면 한 푼도 내지 못한다(교대 정산 모두).
        let mut w = World::new();
        w.end_bus_shift(false);
        w.end_bus_shift(true);
        assert_eq!(w.driver_wages, 0);
        assert!(w.factory_vault >= 0);
        // 금고 1,000,000 — 한 명씩 남은 금고의 1.5%(주간) · 2.25%(야간 +50%) 안에서 지급.
        w.factory_vault = 1_000_000;
        let before = w.total_money();
        w.end_bus_shift(false);
        let mut v = 1_000_000i64;
        let mut day_expect = 0i64;
        for _ in 0..4 { let g = econ::vault_capped(v, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS); v -= g; day_expect += g; }
        assert_eq!(w.driver_wages, day_expect);
        let v_after_day = w.factory_vault;
        w.end_bus_shift(true);
        let night_each = w.driver_each_wages[4];
        assert_eq!(night_each, econ::vault_capped(v_after_day, econ::BUS_DRIVER_NIGHT_CAP, econ::BUS_DRIVER_NIGHT_VAULT_BPS));
        let same_vault_day = econ::vault_capped(v_after_day, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS);
        assert_eq!(night_each, same_vault_day * 3 / 2, "야간조는 같은 금고 기준 주간조 +50%");
        let mut vn = v_after_day;
        let mut night_expect = 0i64;
        for _ in 0..4 { let g = econ::vault_capped(vn, econ::BUS_DRIVER_NIGHT_CAP, econ::BUS_DRIVER_NIGHT_VAULT_BPS); vn -= g; night_expect += g; }
        assert_eq!(w.driver_wage_today, day_expect + night_expect);
        assert!(w.factory_vault >= 0);
        assert_eq!(w.total_money(), before, "급여는 금고에서 지갑으로 옮겨졌을 뿐");
        // 금고가 넉넉하면 상한 — 주간 20,000원 · 야간 30,000원.
        let mut rich = World::new();
        rich.factory_vault = 10_000_000;
        rich.end_bus_shift(false);
        rich.end_bus_shift(true);
        assert_eq!(rich.driver_each_wages[0], econ::BUS_DRIVER_DAILY_CAP);
        assert_eq!(rich.driver_each_wages[4], econ::BUS_DRIVER_NIGHT_CAP);
        assert_eq!(econ::BUS_DRIVER_NIGHT_CAP, 30_000);
        assert_eq!(rich.driver_wages, 4 * 20_000 + 4 * 30_000);
        assert!(rich.factory_vault >= 0);
        // 금고가 아주 작아도 음수가 되지 않고 비례 지급.
        let mut poor = World::new();
        poor.factory_vault = 1_000;
        poor.end_bus_shift(false);
        poor.end_bus_shift(true);
        assert!(poor.factory_vault >= 0);
        assert!(poor.driver_wages <= 1_000);
    }

    #[test]
    fn v16_driver_each_pays_save_round_trip() {
        let mut w = World::new();
        w.driver_each_wages = [1, 2, 3, 4, 5, 6, 7, 8];
        w.driver_each_today = [8, 7, 6, 5, 4, 3, 2, 1];
        let back = crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(back.driver_each_wages, [1, 2, 3, 4, 5, 6, 7, 8]);
        assert_eq!(back.driver_each_today, [8, 7, 6, 5, 4, 3, 2, 1]);
        // v15 옛 저장은 0 으로 안전하게 읽힌다.
        let old = crate::store::decode_world(&crate::store::encode_world_as(&w, 15)).unwrap();
        assert_eq!(old.driver_each_wages, [0; 8]);
    }
    // ---------------------------------------------------------------- v5.7.2 유선형 4차선 외곽 도로 · 우측통행 차선
    #[test]
    fn four_lane_ring_keeps_buses_in_their_right_hand_lane() {
        let r = bus_route();
        let l = r.len;
        assert!(l > 2900.0 && l < 3700.0, "대순환 한 바퀴 {l}m"); // v5.8.0 — 로켓 마을 경유 확장
        // 왕복 2차선 = 4차선: 편도 두 차선(중앙선 0.15m + 2×3.05m)이 노면(반폭 6.5m) 안에 들어간다.
        //   우측 차선 가운데 1.7m + 바퀴 반폭 1.43m = 3.13m < 점선 자리 3.2m.
        assert!(BUS_LANE_OFFSET + 1.43 < 0.15 + BUS_LANE_W, "바퀴가 차선 안");
        assert!(2.0 * (0.15 + 2.0 * BUS_LANE_W) <= 2.0 * BUS_ROAD_HALF + 0.8, "왕복 2차선 = 4차선 폭");
        for &clock in &[0.0f32, 123.0, 2000.0, 4800.0, 7300.0] {
            for k in 0..4 {
                let p = bus_pose(k, clock);
                let s = bus_s(k, clock);
                let a = r.at(s);
                let b = r.at(s + bus_dir(k) * 0.45);
                let (dx, dz) = (b.0 - a.0, b.2 - a.2);
                let ll = (dx * dx + dz * dz).sqrt().max(1e-4);
                let (hx, hz) = (dx / ll, dz / ll);
                // 오른쪽 = (-hz, hx) — 중심선 점 a 에서 p 까지의 측방 성분이 늘 +1.7m(우측통행).
                let lat = (p.x - a.0) * (-hz) + (p.z - a.2) * hx;
                assert!((lat - BUS_LANE_OFFSET).abs() < 1e-3, "버스 {k} 측방 {lat}");
                assert!(((p.x - a.0).powi(2) + (p.z - a.2).powi(2)).sqrt() - BUS_LANE_OFFSET < 1e-3);
                // 바퀴(반폭 1.43)가 노면(반폭 6.5) 안에 들어간다 — 반대 방향 차선을 넘지 않는다.
                assert!(BUS_LANE_OFFSET + 1.43 < BUS_ROAD_HALF);
                assert!(lat > 0.0, "우측통행");
            }
            // 같은 자리를 마주 지나는 시계·반시계 버스는 차선 폭(3.4m)만큼 떨어져 정면충돌이 없다.
            for i in 0..2 {
                for j in 2..4 {
                    let ds = (bus_s(i, clock) - bus_s(j, clock)).abs();
                    let ds = ds.min(l - ds);
                    if ds < 3.0 {
                        let a = bus_pose(i, clock);
                        let b = bus_pose(j, clock);
                        let d = ((a.x - b.x).powi(2) + (a.z - b.z).powi(2)).sqrt();
                        assert!((d - 2.0 * BUS_LANE_OFFSET).abs() < 0.25, "마주 오는 버스 간격 {d}");
                    }
                }
            }
        }
        // 유선형 — 선로 표본 곳곳이 완만하게 휘고(반지름 8m 보다 급한 꺾임 없음), 직선 각진 구간이 사라졌다.
        let n = r.pts.len();
        let mut sharp = 0usize;
        for i in 0..n {
            let a = r.pts[i];
            let b = r.pts[(i + 1) % n];
            let c = r.pts[(i + 2) % n];
            let (v1x, v1z) = (b.0 - a.0, b.2 - a.2);
            let (v2x, v2z) = (c.0 - b.0, c.2 - b.2);
            let l1 = (v1x * v1x + v1z * v1z).sqrt();
            if l1 < 1e-5 { continue; }
            let ang = (v1x * v2z - v1z * v2x).atan2(v1x * v2x + v1z * v2z).abs();
            if ang > 1e-5 && l1 / ang < 8.0 { sharp += 1; }
        }
        assert!(sharp <= 40, "급격한 꺾임 표본 {sharp}개");
        // 중앙 대공원 잔디(x 554..832, z -156..-64)는 노선이 들어가지 않는다.
        assert!(!r.pts.iter().any(|p| p.0 > 554.0 && p.0 < 832.0 && p.2 > -156.0 && p.2 < -64.0), "대공원은 지나지 않는다");
        // 두 다리 위에서도 중심선은 z=-110 · -50 을 지킨다(다리 폭 13.8m).
        assert!(r.pts.iter().any(|p| (p.2 + 110.0).abs() < 0.05 && p.0 > 300.0 && p.0 < 400.0));
        assert!(r.pts.iter().any(|p| (p.2 + 50.0).abs() < 0.05 && p.0 > 300.0 && p.0 < 400.0));
    }
}

#[cfg(test)]
mod district_life_tests {
    use super::*;

    /// v5.9.8 — 5,000만 원을 가진 로켓 마을(215) · 달빛 정원 마을(265) 주민이
    /// 실제로 상가·차고·수리소에 다녀와 차·부품·집(오두막 2단계 → 3단계)·가구를 사고 잔고가 줄어든다.
    #[test]
    fn rocket_and_district_residents_with_fifty_million_actually_spend_and_upgrade() {
        let mut w = World::new();
        assert_eq!(w.hour(), 13.0, "기본은 낮 13시 고정");
        let ids = [215usize, 265usize];
        for &i in &ids {
            let p = &mut w.pets[i];
            p.wallet.money = 50_000_000;
            p.wallet.house = 2;
            p.wallet.car = 0; p.wallet.motor = 0; p.wallet.tires = 0; p.wallet.parts = 0;
            p.wallet.gear = 0; p.wallet.furniture = 0; p.wallet.loan = 0; p.wallet.deposit = 0;
            p.energy = 1.0;
            p.at_home = false;
            p.mode = Mode::Idle;
            p.errand = None;
            p.plan = None;
            p.shop_ready = 0.0;
            p.stay_until = 0.0;
            p.blocked = 0.0;
            w.choices[i] = Choice::default();
        }
        let start = [w.pets[215].wallet.money, w.pets[265].wallet.money];
        let mut seen: [std::collections::HashSet<&'static str>; 2] =
            [std::collections::HashSet::new(), std::collections::HashSet::new()];
        let mut ticks = 0usize;
        let done = |w: &World, i: usize| {
            let wl = &w.pets[i].wallet;
            // 내 돈으로 실제 50만 원 넘게 쓴 뒤에만 '다 됐다' — 대출로 먼저 산 경우에도 기다린다(v5.9.11).
            let spent = 50_000_000 - (wl.money + wl.deposit + wl.loan);
            wl.car > 0 && wl.house > 2 && wl.parts > 0 && spent > 500_000
        };
        while ticks < 4500 && !(done(&w, 215) && done(&w, 265)) {
            w.tick(3.0);
            ticks += 1;
            for (k, &i) in ids.iter().enumerate() {
                let m = w.pets[i].mode;
                let tag = match m {
                    Mode::ToShop | Mode::Shop => Some("shop"),
                    Mode::ToGarage | Mode::Garage => Some("garage"),
                    Mode::ToTune | Mode::Tune => Some("tune"),
                    Mode::ToBank | Mode::Bank => Some("bank"),
                    _ => None,
                };
                if let Some(t) = tag { seen[k].insert(t); }
                // 심부름 중에는 실제로 그 목표 자리 근처에 서 있어야 한다.
                if m == Mode::Shop {
                    let (sx, sz) = community_shop_counter(i, w.pets[i].errand.map(|e| e.shop()).unwrap_or(0));
                    assert!((w.pets[i].pos[0] - sx).abs() < 1.0 && (w.pets[i].pos[2] - sz).abs() < 1.0,
                        "{}번 상가 도착 자리 {:?} vs ({sx},{sz})", i, w.pets[i].pos);
                }
                if m == Mode::Garage {
                    assert!(w.pets[i].plan.map(|p| p.at_garage()).unwrap_or(false), "{}번 차고 계획", i);
                }
            }
        }
        for (k, &i) in ids.iter().enumerate() {
            let wl = &w.pets[i].wallet;
            assert!(seen[k].contains("shop"), "{i}번 상가 방문: {:?}", seen[k]);
            assert!(seen[k].contains("garage"), "{i}번 차고 방문: {:?}", seen[k]);
            assert!(seen[k].contains("tune"), "{i}번 수리소 방문: {:?}", seen[k]);
            // 실제로 쓴 돈 = 시작 잔고 − (남은 현금 + 예금) — 예금은 저축이라 빼고 센다.
            let spent = start[k] - (wl.money + wl.deposit) - wl.loan;
            assert!(spent > 500_000, "{i}번은 실제로 돈을 썼다: {spent}원 (차 {} 집 {} 부품 {})", wl.car, wl.house, wl.parts);
            assert!(wl.car >= 1, "{i}번 차 구입");
            assert!(wl.house > 2, "{i}번 집 업그레이드(오두막 → 3단계): {}", wl.house);
            assert!(wl.parts > 0, "{i}번 로봇 부품 업그레이드: {}", wl.parts);
        }
    }

    /// v5.9.11 — 🌙 새벽 04:00 에도 달빛 정원 마을의 약 30%(결정적 i % 3 == 0 · 17명)는 집에 틀어박히지 않고
    /// 중심 연못 공원·마당 정원·입구 거리를 조용히 거닌다. 나머지는 집에서 쉬고, 경제·기력은 그대로다.
    #[test]
    fn moonlit_strollers_keep_the_village_alive_at_dawn() {
        let mut w = World::new();
        w.time_override = Some(4.0);   // 테스트는 13시 고정 — 새벽 04:00 으로 덮어쓴다
        assert!(w.night(), "04시는 밤");
        let first = crate::district::FIRST;
        let total = crate::district::COUNT;
        let mut roles = std::collections::HashSet::new();
        for i in first..first + total {
            let p = &mut w.pets[i];
            p.at_home = false; p.energy = 1.0; p.mode = Mode::Idle; p.errand = None; p.plan = None;
            p.shop_ready = 0.0; p.stay_until = 0.0; p.blocked = 0.0;
            p.pos = [p.home_x, 0.0, p.home_z];
            w.choices[i] = Choice::default();
            if w.moonlit_stroller(i) { roles.insert(i); }
        }
        // 달빛 산책조 = 정확히 3명 중 1명(250~299 중 i % 3 == 0 → 16명 · 32%)
        let expect = (first..first + total).filter(|i| i % 3 == 0).count();
        assert_eq!(roles.len(), expect, "산책조 {}", roles.len());
        assert!(expect >= 15 && expect <= 18, "약 30%: {expect}");
        assert!(roles.iter().all(|&i| i % 3 == 0));
        let mut ticked = 0;
        while ticked < 70 {
            w.tick(3.0);
            ticked += 1;
        }
        let mut seen_strolling: std::collections::HashSet<usize> = std::collections::HashSet::new();
        let mut max_out = 0usize;
        let mut max_others_home = 0usize;
        for _ in 0..40 {
            w.tick(3.0);
            let mut out_now = 0usize;
            let mut others_home = 0usize;
            for i in first..first + total {
                let p = &w.pets[i];
                let walking = !p.at_home && matches!(w.choices[i].goal, Outing::Walk);
                if roles.contains(&i) {
                    if walking { out_now += 1; seen_strolling.insert(i); }
                } else if p.at_home {
                    others_home += 1;
                }
            }
            max_out = max_out.max(out_now);
            max_others_home = max_others_home.max(others_home);
        }
        assert!(seen_strolling.len() >= 13, "새벽 04시에 산책한 산책조 {}명 ({}명 중)", seen_strolling.len(), roles.len());
        assert!(max_out >= 11, "한 시점에 거니는 산책조 최대 {}명", max_out);
        assert!(max_others_home >= 20, "나머지는 집에서 쉰다 (최대 {}명)", max_others_home);
        // 산책조는 실제로 마을 안(연못 공원·정원 길·입구 거리 반경)에 있고 연못·집 안으로 밀려들지 않는다.
        for i in seen_strolling.iter().copied() {
            let p = &w.pets[i];
            assert!(crate::district::on_district(p.pos[0], p.pos[2]), "산책조 {i} 위치 {:?}", p.pos);
            assert!(!crate::district::blocked(p.pos[0], p.pos[2]), "산책조 {i} 가 연못·집 안에");
            // 밤 산책은 체력을 소모하되 고갈되지는 않는다(낮의 경제·기력 규칙 그대로).
            assert!(w.pets[i].energy > 0.2, "산책조 {i} 기력 {}", w.pets[i].energy);
        }
    }
}

#[cfg(test)]
mod hanok_life_tests {
    use super::*;

    /// 이 자리가 장애물·강둑에 얼마나 밀리는가 — 0이면 제자리, 0.8m 넘으면 안에 파묻혔다.
    fn pushed(pos: [f32; 3]) -> f32 {
        let mut q = [pos[0], 0.0, pos[2]];
        let (x0, z0) = (q[0], q[2]);
        crate::hanok::push_out(&mut q);
        (q[0] - x0).hypot(q[2] - z0)
    }

    /// v5.9.18 — 5,000만 원을 가진 한옥 강변 마을 주민(서편 315 · 강변 358 · 동편 385)이
    /// 자기 땅의 저잣거리 상가·차고·수리소에 실제로 다녀와 차·부품·집(오두막 2단계 → 3단계)·가구를 사고 잔고가 줄어든다.
    #[test]
    fn hanok_residents_with_fifty_million_actually_spend_and_upgrade() {
        let mut w = World::new();
        assert_eq!(w.hour(), 13.0, "기본은 낮 13시 고정");
        let ids = [315usize, 358usize, 385usize];
        assert_eq!(crate::hanok::market_of(315), 0, "서편 장터");
        assert_eq!(crate::hanok::market_of(358), 2, "강변 장터");
        assert_eq!(crate::hanok::market_of(385), 1, "동편 장터");
        for &i in &ids {
            let p = &mut w.pets[i];
            p.wallet.money = 50_000_000;
            p.wallet.house = 2;
            p.wallet.car = 0; p.wallet.motor = 0; p.wallet.tires = 0; p.wallet.parts = 0;
            p.wallet.gear = 0; p.wallet.furniture = 0; p.wallet.loan = 0; p.wallet.deposit = 0;
            p.energy = 1.0;
            p.at_home = false;
            p.mode = Mode::Idle;
            p.errand = None;
            p.plan = None;
            p.shop_ready = 0.0;
            p.stay_until = 0.0;
            p.blocked = 0.0;
            w.choices[i] = Choice::default();
        }
        let start = [w.pets[315].wallet.money, w.pets[358].wallet.money, w.pets[385].wallet.money];
        let done = |w: &World, i: usize| {
            let wl = &w.pets[i].wallet;
            let spent = 50_000_000 - (wl.money + wl.deposit + wl.loan);
            wl.car > 0 && wl.house > 2 && wl.parts > 0 && spent > 500_000
        };
        let mut ticks = 0usize;
        while ticks < 5000 && !ids.iter().all(|&i| done(&w, i)) {
            w.tick(3.0);
            ticks += 1;
            for &i in &ids {
                let p = &w.pets[i];
                assert!(crate::hanok::on_hanok(p.pos[0], p.pos[2]), "주민 {i} 가 한옥 마을 밖으로: {:?} ({})", p.pos, p.hint);
                if crate::hanok::deck_y(p.pos[0], p.pos[2]) <= 0.0 {
                    assert!(pushed(p.pos) < 0.8, "주민 {i} 가 집·연못·강 안: {:?} ({})", p.pos, p.hint);
                }
            }
        }
        if ticks >= 5000 {
            for &i in &ids {
                let wl = &w.pets[i].wallet;
                eprintln!("FAIL i={i} car {} house {} parts {} spent {} mode {:?} hint {} pos {:?}", wl.car, wl.house, wl.parts, 50_000_000 - (wl.money + wl.deposit + wl.loan), w.pets[i].mode, w.pets[i].hint, w.pets[i].pos);
            }
        }
        for (idx, &i) in ids.iter().enumerate() {
            let wl = &w.pets[i].wallet;
            let spent = 50_000_000 - (wl.money + wl.deposit + wl.loan);
            assert!(ticks < 5000, "주민 {i} 가 제때 살림을 끝내지 못했다 (차 {} 집 {} 부품 {} spent {})", wl.car, wl.house, wl.parts, spent);
            assert!(spent > 500_000, "주민 {i} 실제 지출 {spent}원");
            assert!(wl.car >= 1, "주민 {i} 차 구입");
            assert!(wl.house > 2, "주민 {i} 집 업그레이드: {}", wl.house);
            assert!(wl.parts > 0, "주민 {i} 부품 업그레이드: {}", wl.parts);
            assert!(wl.money < start[idx], "주민 {i} 잔고가 줄었다");
        }
    }

    /// v5.9.18 — 🌙 새벽 04:00, 한옥 강변 마을 주민 100명 중 약 30%(결정적 i % 3 == 0 · 34명)는
    /// 집에 틀어박히지 않고 강변 길목·집 어귀·아치 다리 위를 조용히 거닌다. 나머지는 집에서 쉰다.
    #[test]
    fn night_strollers_walk_the_hanok_riverbank_at_dawn() {
        let mut w = World::new();
        w.time_override = Some(4.0);
        assert!(w.night(), "04시는 밤");
        let first = crate::hanok::FIRST;
        let total = crate::hanok::COUNT;
        let mut roles = std::collections::HashSet::new();
        for i in first..first + total {
            let p = &mut w.pets[i];
            p.at_home = false; p.energy = 1.0; p.mode = Mode::Idle; p.errand = None; p.plan = None;
            p.shop_ready = 0.0; p.stay_until = 0.0; p.blocked = 0.0;
            p.pos = [p.home_x, 0.0, p.home_z];
            w.choices[i] = Choice::default();
            if w.moonlit_stroller(i) { roles.insert(i); }
        }
        let expect = (first..first + total).filter(|i| i % 3 == 0).count();
        assert_eq!(roles.len(), expect, "밤 산책조 {}", roles.len());
        assert!(expect >= 30 && expect <= 36, "약 30%: {expect}");
        assert!(roles.iter().all(|&i| i % 3 == 0));
        let mut ticked = 0;
        while ticked < 70 { w.tick(3.0); ticked += 1; }
        let mut seen_strolling: std::collections::HashSet<usize> = std::collections::HashSet::new();
        let mut max_out = 0usize;
        let mut max_others_home = 0usize;
        for _ in 0..40 {
            w.tick(3.0);
            let mut out_now = 0usize;
            let mut others_home = 0usize;
            for i in first..first + total {
                let p = &w.pets[i];
                let walking = !p.at_home && matches!(w.choices[i].goal, Outing::Walk);
                if roles.contains(&i) {
                    if walking { out_now += 1; seen_strolling.insert(i); }
                } else if p.at_home {
                    others_home += 1;
                }
            }
            max_out = max_out.max(out_now);
            max_others_home = max_others_home.max(others_home);
        }
        assert!(seen_strolling.len() >= 24, "새벽 04시에 산책한 산책조 {}명 ({}명 중)", seen_strolling.len(), roles.len());
        assert!(max_out >= 18, "한 시점에 거니는 산책조 최대 {}명", max_out);
        assert!(max_others_home >= 40, "나머지는 집에서 쉰다 (최대 {}명)", max_others_home);
        for i in seen_strolling.iter().copied() {
            let p = &w.pets[i];
            assert!(crate::hanok::on_hanok(p.pos[0], p.pos[2]), "산책조 {i} 위치 {:?}", p.pos);
            if crate::hanok::deck_y(p.pos[0], p.pos[2]) <= 0.0 {
                assert!(pushed(p.pos) < 0.8, "산책조 {i} 가 집·연못·강 안에: {:?} ({})", p.pos, p.hint);
            }
            assert!(w.pets[i].energy > 0.2, "산책조 {i} 기력 {}", w.pets[i].energy);
        }
    }

    /// v5.9.18 — 낮에 한옥 주민들이 아치형 나무 다리 위를 실제로 걸어 다닌다(아치 높이 y 가 오른다).
    #[test]
    fn hanok_residents_walk_over_the_arch_wooden_bridges() {
        let mut w = World::new();
        let first = crate::hanok::FIRST;
        let mut climbers = std::collections::HashSet::new();
        let mut max_y = 0.0f32;
        let mut ticks = 0usize;
        while ticks < 420 && climbers.len() < 6 {
            w.tick(3.0);
            ticks += 1;
            for i in first..first + crate::hanok::COUNT {
                let p = &w.pets[i];
                let y = crate::hanok::deck_y(p.pos[0], p.pos[2]);
                if y > 0.0 {
                    assert!((p.pos[1] - y).abs() < 0.05, "주민 {i} 다리 위 높이 {} vs 아치 {}", p.pos[1], y);
                } else {
                    assert!(p.pos[1].abs() < 0.05, "주민 {i} 땅 위 높이 {}", p.pos[1]);
                }
                if p.pos[1] > 2.0 { climbers.insert(i); max_y = max_y.max(p.pos[1]); }
            }
        }
        assert!(climbers.len() >= 6, "다리 위를 걸은 주민 {}명", climbers.len());
        assert!(max_y > 3.0, "아치 높이 최대 {max_y}");
    }

    /// v5.9.18 — 모든 주민이 강을 건너지 않고 걸어갈 수 있는 저잣거리(같은 땅)에서 장을 본다 —
    /// 집 현관에서 자기 저잣거리 상가·시설까지 직선 거리가 강둑(34m) 밖으로 이어진다.
    #[test]
    fn every_hanok_resident_has_a_market_on_their_own_bank() {
        for k in 0..crate::hanok::COUNT {
            let i = crate::hanok::FIRST + k;
            let m = crate::hanok::market_of(i);
            let (dx, dz) = crate::hanok::door(k);
            let mut targets: Vec<(f32, f32)> = (0..6).map(|s| crate::hanok::shop_stand(m, s)).collect();
            for f in 0..4 { targets.push(crate::hanok::facility_stand(m, f, i)); }
            for (tx, tz) in targets {
                let n = 80;
                let mut min_d = f32::MAX;
                for q in 0..=n {
                    let u = q as f32 / n as f32;
                    let x = dx + (tx - dx) * u;
                    let z = dz + (tz - dz) * u;
                    min_d = min_d.min(crate::hanok::river_dist(x, z));
                }
                assert!(min_d > 30.0, "주민 {k} → 장터 {m} 가는 길이 강에 닿는다 ({min_d:.1}m)");
            }
        }
    }
}
