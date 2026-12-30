// rocket.js : v5.8.2 🚀 로켓 마을 — 미래시 동쪽 새 부지 · ② 주거 단지 = 에코 헥사 콜로니
//
//  · v5.8.2 — ② 로켓 마을 주거 단지(50채)를 **에코 헥사 콜로니**로 다시 지었다:
//    중심 유리 천문 돔(16갈비 + 가로 테 4 + 남쪽 아치 입구 + 안의 천체 망원경) · 돔 좌우 태양광 날개 4개 ·
//    남쪽 미니 로켓 분수 · 좌우 미니 로켓 조각상 2개 · 원형 광장(반지름 28m)·
//    6개 헥사 마당(마당마다 연못 하나 + 흰 캡슐 모듈 집 8채 = 48채) + 중심가 사택 2채 = 50채 ·
//    바깥 순환 산책로(반지름 92m) · 마당 사이 미니 유리 온실 6 · 동쪽 정원·놀이터·남쪽 정원 · 나무.
//  · v5.8.1 — 미래시와 로켓 마을 사이 직선 운하(EAST_RIVER)·유람선 2척·선착장·버스 다리는 없앴다.
//  · 로켓 마을 대지(1018..1350, -300..210).
//  · 4구역: ① 발사대·착륙 패드(재사용 부스터+타워+화염·연기) ② 에코 헥사 콜로니(50채)
//           ③ 역사·곤돌라 승강장·버스 정류장(교통 허브) ④ 관제·지원 시설(미래시 연구단지 연계)
//  · 좌표·집 배치는 러스트 `rocket.rs` 와 1:1 이다(집 k 의 현관 자리 = rocket::door(k)).
//  · 움직이는 로켓·곤돌라는 모두 castShadow=false + 공유 blobShadow(잔상 그림자 0).
(function (M, T) {
  'use strict';
  const V = T.Vector3, box = M.box, cyl = M.cyl, group = M.group, rbox = M.rbox, tau = Math.PI * 2;

  // ── 좌표·시각 상수 — rust-pet/src/rocket.rs 와 같은 값 ──────────────────────────
  const R = {
    X0: 1018, X1: 1350, Z0: -300, Z1: 210, CORNER: 18,
    LAUNCH: [1262, -180], LAUNCH_R: 15, LANDING: [1192, -84], LANDING_R: 14, TOWER: [1280, -168],
    DOME: [1140, -215], HANGAR: [1190, -248],
    // v5.8.2 — ② 에코 헥사 콜로니: 중심 유리 천문 돔 + 헥사 마당 6개(8채씩 48) + 중심가 사택 2채 = 50채
    VILLAGE_CX: 1128, VILLAGE_CZ: 36,
    POD_COUNT: 6, POD_DIST: 63, POD_ANGLE0: Math.PI / 6, POD_HEX_R: 25.6,
    POND_R: 5.0, POND_RIM: .5, POD_WALK_R: 7.6, HOUSE_RING: 16.5, HOUSES_PER_POD: 8, POD_HOUSES: 48,
    HUB_HOUSES: 2, HUB_HOUSE_R: 33, HUB_HOUSE_A: 16 * Math.PI / 180,
    DOME_R: 15.6, PLAZA_R: 28, RING_R: 92, GREENHOUSE_R: 101, GREENHOUSE_BODY: 2.4, GREENHOUSE_COUNT: 6,
    FOUNTAIN_OFFSET: 21.8, FOUNTAIN_R: 4.4, HUB_CAPSULE_R: 17.2, HUB_CAPSULE_S: 10.0, FLANK_ROCKET_A: 138 * Math.PI / 180, FLANK_ROCKET_R: 20.5, FLANK_ROCKET_BODY: 1.5,
    DOOR_OFFSET: 3.4, COUNT: 50,
    TRAIN: [1190, -356],   // v5.9.8 — 새 외곽 철도 위 로켓마을역(로켓 마을 북쪽)
    // v5.9.3 — 🚡 장거리 정상 곤돌라: 에코 헥사 콜로니 서쪽 가장자리 승강장 ↔ 솔빛산 정상 승강장.
    //  (v5.8.0 의 짧은 평행식 곤돌라 (934,-150)↔(1056,-150) 은 없앴다.)
    GONDOLA_FROM: [1045, 114], GONDOLA_TO: [102, 377],
    GONDOLA_LOW_Y: 5.7, GONDOLA_HIGH_Y: 313.5,     // 두 승강장 중심의 케이블 높이(세계 y)
    GONDOLA_CABINS: 6, GONDOLA_LANE: 2.2,           // 오르는 줄(+2.2m) · 내려오는 줄(−2.2m) — 6대가 번갈아 오르내린다
    // 지지 타워 3개 [t(0~1), 케이블 높이(세계 y)] — 들판 2 · 산허리 1
    GONDOLA_TOWERS: [[0.26, 32.0], [0.55, 54.0], [0.88, 186.0]],
    // 정상 승강장 입구 포털(높은 문) [t, 케이블 높이] — 마지막 케이블을 승강장 높이로 나란히 들여보낸다
    GONDOLA_PORTAL: [0.9918, 312.5],
    // 구간별 처짐 계수(구간 길이 × k = 4u(1-u) 최대 처짐) — 아래 승강장→타워1→타워2→타워3→포털→정상 승강장
    GONDOLA_SAG: [0.022, 0.040, 0.035, 0.030, 0.012],
    GONDOLA_DWELL: 10, GONDOLA_RUN: 90,             // 정차 10초 · 편도 90초(약 10.8 m/s)
    BUS_STOP: [1122, -119], VIEW: [1210, -150],
    DAY: 7200, COUNTDOWN: 1150, IGNITION: 1200, ASCENT: 1206, SPACE: 1226, DESCENT: 1234,
    TOUCH: 1252, DONE: 1256, DONE_SHOW: 1270, ASCENT_TOP: 560, SPACE_TOP: 2100
  };
  const PHASES = ['idle', 'countdown', 'ignition', 'ascent', 'space', 'descent', 'landing', 'done'];

  // ═══════════════════════════════════════════════════════════════════════════
  // v5.9.16 — 🌍 전용 궤도 발사장(궤도 발사대): 메카질라 타워(1280,-168) ↔ 하늘공항 활주로(x 1370..1392) 사이 빈터.
  //   · 콘크리트 발사 패드 (1320,-162 · r 16.5) · 화염 덕트(남쪽 z −152..−126) · 전용 급유·탑승 타워 (1320,-188 · 62m,
  //     보도교·급유 암 포함) · 액체 연료 탱크 2기(구형 1299,-138 · 원통 1299,-152)+배관 · 소형 관제 부스 (1338,-126)
  //     · `🌍 궤도 발사장` 표지판 (1320,-112).
  //   · 겹침 0: 활주로 서쪽 가장자리 1370(여유 28m+) · 메카질라 기단(1280±5.4 · 여유 25m+) · 에코 헥사 원(r 106 · 여유 40m+)
  //     · 흰 보행로(x ≤ 1232 · 여유 60m+) · 기존 발사대·착륙장·태양광 판(z ≤ −224) · 순환열차 선로(z ≤ −306).
  //   · 「궤도 비행 전용 로켓」은 orbit.js 가 이 발사대 위에 항상 세워 두고, 클릭(피킹)하면 🌍 궤도 비행에 탑승한다.
  // ═══════════════════════════════════════════════════════════════════════════
  const OS = {
    PAD: [1320, -162], PAD_R: 16.5, MOUNT_Y: 1.6,
    TOWER: [1320, -188], TOWER_H: 62,
    TRENCH: [1320, -139, 9, 26],
    TANK_A: [1299, -138, 4.4], TANK_B: [1299, -152, 3.1, 11],
    BOOTH: [1338, -126, 7, 3.6, 5], SIGN: [1320, -112],
    APRON: [1292, 1349, -206, -104],
    EXCLUDE: [1288, -246, 1352, -98]
  };
  R.ORBIT_SITE = OS; M.orbitSite = OS;   // orbit.js 가 발사대 좌표를 읽는다(로켓 정지 높이 = MOUNT_Y + 0.1)

  // ── v5.9.16 🌍 전용 궤도 발사장 정적 시설 → zoneA(기존 발사대와 같은 굽기 덩어리, 추가 드로우콜 0) ──
  function buildOrbitSite(zone) {
    const [px, pz] = OS.PAD, PR = OS.PAD_R, CONC_L = 0xc9cdd2, CONC_D = 0x8e97a0, STEEL_D = 0x4b5560, STEEL_L = 0x95a1ad, BLU = 0x2b63b8, CYAN = 0x8fd6ff;
    // 0) 콘크리트 발사장 슬래브 — 윗면 y 0.10 (잔디 판 y 0.01 위 — 겹침 없음, 3D 상자라 Z-fighting 없음)
    const [ax0, ax1, az0, az1] = OS.APRON;
    box(zone, ax1 - ax0, .1, az1 - az0, 0x9aa3ac, (ax0 + ax1) / 2, .05, (az0 + az1) / 2, { shadow: false });
    // 슬래브 바깥 테두리 — 밝은 콘크리트 연석 4줄 + 노란 안전선(y 0.14 · 양수 polygonOffset [1,1])
    box(zone, ax1 - ax0, .16, .7, 0xd5d8db, (ax0 + ax1) / 2, .08, az0 + .35, { shadow: false });
    box(zone, ax1 - ax0, .16, .7, 0xd5d8db, (ax0 + ax1) / 2, .08, az1 - .35, { shadow: false });
    box(zone, .7, .16, az1 - az0, 0xd5d8db, ax0 + .35, .08, (az0 + az1) / 2, { shadow: false });
    box(zone, .7, .16, az1 - az0, 0xd5d8db, ax1 - .35, .08, (az0 + az1) / 2, { shadow: false });
    for (const s of [-1, 1]) {
      box(zone, 3.6, .05, .42, 0xf2c94c, px + s * 9.6, .13, pz, { ry: Math.PI / 2, shadow: false, polyOffset: [1, 1] });
    }
    // 1) 콘크리트 발사 패드 — 2겹 원판(짙은 테두리 + 밝은 윗판) · 금빛 링 · 흰 방사선 8 · 발사 받침대·클램프 4
    cyl(zone, PR, PR + .35, .5, CONC_D, px, .25, pz, { seg: 56 });
    cyl(zone, PR - 1.1, PR - .9, .62, 0xd5d8db, px, .31, pz, { seg: 56 });
    const oring = new T.Mesh(new T.TorusGeometry(PR - 3.1, .30, 6, 56), M.mat(GOLD));
    oring.rotation.x = Math.PI / 2; oring.position.set(px, .66, pz); zone.add(oring);
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8 + Math.PI / 8;
      box(zone, 1.7, .06, 6.2, 0xf4f1e6, px + Math.sin(a) * 9.3, .64, pz + Math.cos(a) * 9.3, { ry: a, shadow: false, polyOffset: [1, 1] });
    }
    box(zone, 10.5, 1.1, 10.5, 0xb7b0a2, px, 1.05, pz);
    for (const [ox, oz] of [[-3.1, 0], [3.1, 0], [0, -3.1], [0, 3.1]]) box(zone, 1.0, 1.4, 1.0, DARK, px + ox, 2.2, pz + oz);
    box(zone, 2.6, .18, 2.6, 0x2a323c, px, 1.69, pz, { shadow: false });   // 엔진 받침 접시 — 로켓 엔진 끝(y 1.7)이 여기 선다
    for (const [ox, oz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
      cyl(zone, .16, .2, 2.6, 0x8c96a1, px + ox, 2.7, pz + oz, { seg: 5 });
      box(zone, .5, .32, .5, 0xfff2b8, px + ox, 4.1, pz + oz, { shadow: false });
    }
    // 2) 화염 덕트(트렌치) — 남쪽으로 뻗은 배기로: 어두운 바닥 · 콘크리트 양벽 · 끝 턱 · 쇠살대 덮개
    const [tjx, tjz, tjw, tjl] = OS.TRENCH;
    box(zone, tjw, .34, tjl, 0x39424d, tjx, .15, tjz, { shadow: false });
    for (const s of [-1, 1]) box(zone, .55, 1.15, tjl, 0xb9bdc2, tjx + s * (tjw / 2 + .27), .62, tjz);
    box(zone, tjw + 1.25, 1.15, .55, 0xb9bdc2, tjx, .62, tjz + tjl / 2 + .27);
    for (let i = 0; i < 7; i++) box(zone, tjw - 1.2, .1, .32, 0x6d7783, tjx, .52, tjz - tjl / 2 + 1.8 + i * 1.2, { shadow: false });
    for (const s of [-1, 1]) box(zone, .3, 1.5, 3.2, 0xe0483f, tjx + s * (tjw / 2 + .27), .62, tjz + tjl / 2 - 1.5, { shadow: false });
    // 3) 전용 급유·탑승 타워 (1320,-188) — 강철 격자 62m · 크레인 · 피뢰침 · 보도교(크루 액세스 암) · 급유 암
    const [tx0, tz0] = OS.TOWER, TH = OS.TOWER_H, h3 = 2.6;
    box(zone, 8.6, 1.3, 8.6, 0xb7b0a2, tx0, .65, tz0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(zone, .62, TH, .62, 0x7b8794, tx0 + sx * h3, TH / 2 + 1.3, tz0 + sz * h3);
    box(zone, 1.6, 1.6, 1.6, STEEL_L, tx0, 1.1, tz0);
    const cor = (y) => [[tx0 - h3, y, tz0 - h3], [tx0 + h3, y, tz0 - h3], [tx0 + h3, y, tz0 + h3], [tx0 - h3, y, tz0 + h3]];
    for (let y = 7.4; y + 6.4 <= TH + 1.4; y += 6.4) {
      for (const s of [-1, 1]) { box(zone, h3 * 2 + .4, .36, .3, 0x7b8794, tx0, y, tz0 + s * h3); box(zone, .3, .36, h3 * 2 + .4, 0x7b8794, tx0 + s * h3, y, tz0); }
      const a0 = cor(y), a1 = cor(y + 6.4);
      for (let f = 0; f < 4; f++) { const b0 = a0[f], b1 = a0[(f + 1) % 4], c0 = a1[f], c1 = a1[(f + 1) % 4]; strut(zone, b0, c1, .2, STEEL_L); strut(zone, b1, c0, .2, STEEL_L); }
    }
    box(zone, 7.0, .7, 7.0, STEEL_D, tx0, TH + 1.65, tz0);
    box(zone, 1.2, 7.5, 1.2, 0x7b8794, tx0, TH + 5.8, tz0);
    box(zone, 10.0, .5, .6, 0x7b8794, tx0 - 3.4, TH + 9.3, tz0);
    cyl(zone, .1, .18, 6, STEEL_L, tx0, TH + 12.4, tz0, { seg: 6 });
    box(zone, .8, .45, .8, GOLD, tx0, TH + 15.6, tz0);
    for (const y of [20, 40, 56]) box(zone, 5.6, .28, 5.6, STEEL_D, tx0, y, tz0);
    // 보도교(크루 액세스 암) — 타워 남쪽 면 → 로켓 상단(연결부) y 39 · 흰 방 + 난간 · 아래 급유 암 y 20 + 호스
    const armY = 39, armZ0 = tz0 + h3, armZ1 = pz - 5.0, armL = armZ1 - armZ0, armC = (armZ0 + armZ1) / 2;
    box(zone, 2.2, .32, armL, 0xdfe4e8, tx0, armY, armC);
    for (const s of [-1, 1]) box(zone, .1, .78, armL, 0xf4f7fa, tx0 + s * 1.05, armY + .55, armC, { shadow: false });
    box(zone, 2.9, 2.7, 2.5, 0xf4f7fa, tx0, armY + 1.5, armZ1 - .6);
    box(zone, 2.95, .95, 2.55, BLU, tx0, armY + 1.65, armZ1 - .6, { shadow: false });
    for (let i = 0; i < 4; i++) { const zz = armZ0 + 2.2 + i * 4.0; strut(zone, [tx0 - 1.05, armY - 2.2, zz], [tx0 - 1.05, armY, zz + 1.6], .16, 0x7b8794); }
    box(zone, .55, .55, 17.0, 0x9aa5ae, tx0, 20, tz0 + 2.6 + 8.5);
    cyl(zone, .16, .16, 4.6, 0x56636f, tx0 + .2, 17.8, pz - 5.6, { seg: 6 });
    // 4) 액체 연료 탱크 2기 + 배관 — 구형(1299,-138 r4.4) · 원통형(1299,-152 r3.1 h11)
    const [sax, saz, sar] = OS.TANK_A;
    M.sph(zone, sar, WHITE, sax, 4.2 + sar * .55, saz, { wseg: 18, hseg: 12 });
    const sband = new T.Mesh(new T.TorusGeometry(sar * .93, .22, 6, 24), M.mat(CYAN));
    sband.rotation.x = Math.PI / 2; sband.position.set(sax, 4.2 + sar * .55, saz); zone.add(sband);
    for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .4; cyl(zone, .18, .22, 4.4, 0x8e9aa6, sax + Math.sin(a) * sar * .72, 2.2, saz + Math.cos(a) * sar * .72, { seg: 6 }); }
    const [sbx, sbz, sbr, sbh] = OS.TANK_B;
    cyl(zone, sbr, sbr, sbh, 0xf1f4f7, sbx, sbh / 2 + .2, sbz, { seg: 20 });
    M.sph(zone, sbr, 0xf1f4f7, sbx, sbh + .2, sbz, { wseg: 16, hseg: 8, sy: .42 });
    cyl(zone, sbr + .05, sbr + .05, 1.5, BLU, sbx, sbh * .68, sbz, { seg: 20 });
    cyl(zone, sbr * .5, sbr * .5, .55, 0x9aa5ae, sbx, sbh + .2 + sbr * .42 + .22, sbz, { seg: 12 });
    for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .2; cyl(zone, .12, .14, 1.7, 0x8e9aa6, sbx + Math.sin(a) * sbr * .7, .85, sbz + Math.cos(a) * sbr * .7, { seg: 5 }); }
    function pipe(x0, z0, x1, z1, y, w, h, color) {
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
      box(zone, w, h, len, color, (x0 + x1) / 2, y, (z0 + z1) / 2, { ry: Math.atan2(dx, dz), shadow: false });
    }
    pipe(sax, saz - sar + .2, sax, sbz + sbr - .2, .42, .55, .42, 0x9aa5ae);                // 탱크 A ↔ B
    pipe(sax, saz, px - 7.6, pz + 12.4, .34, .7, .34, 0x9aa5ae);                           // 탱크 A → 발사대 서남 가장자리
    pipe(sbx + sbr - .2, sbz, px - 8.2, pz + 6.4, .30, .6, .30, 0x8794a0);                 // 탱크 B → 발사대 서쪽 가장자리
    cyl(zone, .5, .5, .9, 0x8e9aa6, px - 8.2, .55, pz + 6.4, { seg: 10 });
    // 5) 소형 관제 부스 (1338,-126) — 7×3.6×5 흰 상자 + 통유리 띠 + 파랑 처마 + 안테나 접시
    const [bx0, bz0, bw, bh0, bd] = OS.BOOTH;
    box(zone, bw + 1.0, .3, bd + 1.0, 0x8e97a0, bx0, .2, bz0);
    rbox(zone, bw, bh0, bd, .45, 0xf1f4f6, bx0, bh0 / 2 + .35, bz0);
    box(zone, bw + .04, 1.05, bd + .04, 0x86cfe8, bx0, bh0 * .62 + .35, bz0, { shadow: false });
    box(zone, bw + .5, .3, bd + .5, BLU, bx0, bh0 + .5, bz0);
    box(zone, 1.5, 2.1, .12, 0x2f5d86, bx0 - 1.4, 1.45, bz0 + bd / 2 + .04, { shadow: false });
    cyl(zone, .12, .16, 3.2, 0x8e9aa6, bx0 + 2.2, bh0 + 2.1, bz0 - 1.4, { seg: 6 });
    const dish = M.sph(zone, 1.15, 0xf4f7fa, bx0 + 2.2, bh0 + 3.9, bz0 - 1.4, { wseg: 12, hseg: 8 });
    dish.scale.set(1, .45, 1); dish.rotation.x = -.6;
    // 6) 🌍 궤도 발사장 표지판 (1320,-112) — 기둥 2 · 파랑 널판 + 글자판
    const [sgx, sgz] = OS.SIGN;
    for (const s of [-1, 1]) cyl(zone, .2, .26, 5.4, DARK, sgx + s * 5.2, 2.7, sgz, { seg: 6 });
    box(zone, 11.6, .35, .5, BLU, sgx, 5.65, sgz);
    M.textPlane(zone, ['🌍 궤도 발사장'], 11.0, sgx, 4.5, sgz + .08, { color: '#fff', bg: '#123248', px: 92 });
    // 7) 발사장 조명탑 4 (발사대 밖 네 모서리 · 8m)
    for (const [ox, oz] of [[-20, -14], [20, -14], [20, 14], [-20, 14]]) {
      cyl(zone, .22, .3, 8, 0x6f7b88, px + ox, 4, pz + oz, { seg: 6 });
      box(zone, .85, .5, .85, 0xfff2b8, px + ox, 8.2, pz + oz, { shadow: false });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // v5.9.9 — 🚀 스타쉽(Starship 상단) + 슈퍼헤비(Super Heavy 부스터) + 메카질라 캐치 타워
  //   & 🛸 에코 헥사 궤도 거주지 — 2기가 60초씩 엇갈려 도는 120초 연속 사이클.
  //   · 항상 1기는 우주 거주지 도킹 패드에 머물고, 다른 1기는 발사→2단 분리→부스터 젓가락 캐치
  //     → (상단은 도킹 · 앞 상단은 출발해 역추진 착륙) 를 반복한다.
  //   · 러스트 rocket.rs 의 하루 1회 발사·배당 정산은 그대로 두고(경제·세이브 불변), 화면 연출만 바뀐다.
  // ═══════════════════════════════════════════════════════════════════════════
  const CYCLE = 120, STAGGER = 60;
  const STACK_BASE = 0.46, BOOSTER_H = 38, SHIP_H = 34;
  const SEP_Y = 300, CATCH_Y = 44, ARM_DY = 30;
  const HAB = [1205, 1800, -60];           // v5.9.12 — 🛸 에코 헥사 궤도 거주지 중심(세계 좌표) 1,000m → 1,800m (더 깊은 검정 우주 속으로)
  const HAB_DOCK_Y = HAB[1] - 18;          // 도킹 패드 윗면(세계 y) = 1,782
  const HAB_DOCK_R = 152, HAB_APPROACH_R = 200;   // v5.9.17 — 10배 우주 도시 바깥 도킹 항만(기존 54 · 88)
  const HDX = R.LAUNCH[0] - HAB[0], HDZ = R.LAUNCH[1] - HAB[2], HDL = Math.hypot(HDX, HDZ);
  const HUX = HDX / HDL, HUZ = HDZ / HDL;             // 거주지 중심 → 발사대(로컬 +Z)
  const HAB_YAW = Math.atan2(HUX, HUZ);
  const DOCK = [HAB[0] + HUX * HAB_DOCK_R, HAB_DOCK_Y, HAB[2] + HUZ * HAB_DOCK_R];
  const HAB_PERPX = -HUZ, HAB_PERPZ = HUX;
  // v5.9.17 — 🛸 우주 마을 10배 확장 「에코 헥사 스카이 시티」 상수 (buildHabitat · buildSpaceDyn · M.spaceCity 가 함께 쓴다)
  const HAB_DOME_R = 96, HAB_PLAT_R = 104, DOME_TOP = .4 + HAB_DOME_R * .72;
  const WING_R = 225, WING_DOME_R = 44, WING_PLAT_R = 50, WING_TOP = .3 + WING_DOME_R * .78;
  const WING_DEFS = [
    { k: 'observ', a: 30,  name: '🔭 심우주 천문대' },
    { k: 'solar',  a: 90,  name: '☀ 태양광 발전 윙' },
    { k: 'garden', a: 150, name: '🏘 에코 가든 주거 돔' },
    { k: 'hotel',  a: 210, name: '🏨 우주 호텔 · 전망 라운지' },
    { k: 'farm',   a: 270, name: '🌱 수경재배 스마트팜' },
    { k: 'eva',    a: 330, name: '👩‍🚀 EVA · 도킹 항만' }
  ];
  // v5.9.9 — 젓가락이 부스터를 잡는 자리(타워에서 발사대 쪽 9.85m) — 발사대 중심에서 11.8m 비켜서
  //   다른 1기가 발사되는 동안에도 잡힌 부스터와 비켜선다.
  const TOUCH = (function () {
    const dx = R.LAUNCH[0] - R.TOWER[0], dz = R.LAUNCH[1] - R.TOWER[1], L = Math.hypot(dx, dz);
    return [R.TOWER[0] + dx / L * 9.85, R.TOWER[1] + dz / L * 9.85];
  })();
  R.TOUCH = TOUCH; R.ARM_LEN = 11.4;
  R.CYCLE = CYCLE; R.STAGGER = STAGGER; R.HAB = HAB; R.HAB_DOCK_Y = HAB_DOCK_Y; R.HAB_YAW = HAB_YAW;
  R.DOCK = DOCK; R.BOOSTER_H = BOOSTER_H; R.SHIP_H = SHIP_H; R.SEP_Y = SEP_Y; R.CATCH_Y = CATCH_Y;

  function clamp01(u) { return u < 0 ? 0 : (u > 1 ? 1 : u); }
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  function modulo(x, m) { return ((x % m) + m) % m; }
  /** 로켓 k(0·1)의 사이클 안 시각 τ(0..120) — 60초 엇갈려 계속 돈다. */
  function rocketTau(clock, k) { return modulo((clock || 0) + k * STAGGER, CYCLE); }
  /** 도킹 패드에서 바깥으로 frac 만큼 나온 접근 레인(k=0·1 은 좌우 ±7m 로 비켜선다). */
  function lanePoint(k, frac) {
    const r = HAB_DOCK_R + (HAB_APPROACH_R - HAB_DOCK_R) * frac;
    const lat = (k === 0 ? 1 : -1) * 7 * frac;
    return [HAB[0] + HUX * r + HAB_PERPX * lat, HAB_DOCK_Y + 14 * frac, HAB[2] + HUZ * r + HAB_PERPZ * lat];
  }
  /** 슈퍼헤비 부스터 높이(엔진 끝, 세계 y) — τ 안에서. */
  function boosterY(tau) {
    if (tau < 2.5) return STACK_BASE;
    if (tau < 22) return STACK_BASE + (SEP_Y - STACK_BASE) * Math.pow((tau - 2.5) / 19.5, 1.55);
    if (tau < 46) { const u = (tau - 22) / 24; return CATCH_Y + (SEP_Y - CATCH_Y) * Math.pow(1 - u, 1.7); }
    if (tau < 50) { const u = clamp01((tau - 46) / 2.4); return CATCH_Y - 1.3 * Math.sin(Math.PI * u) * (1 - u); }
    if (tau < 84) return CATCH_Y;
    if (tau < 94) return CATCH_Y + (STACK_BASE - CATCH_Y) * ease((tau - 84) / 10);
    return STACK_BASE;
  }
  /** 부스터 자세 — 발사 → 2단 분리 뒤 한 바퀴 뒤집어(2π) 격자 날개를 펴고 역추진 하강 → 젓가락 캐치 → 하강 → 발사대 장전. */
  function boosterPose(tau) {
    const pad = R.LAUNCH, y = boosterY(tau);
    let flip = 0, flame = 0, fins = 0, phase, x = pad[0], z = pad[1];
    if (tau < 22) {
      phase = tau < 2.5 ? 'countdown' : (tau < 5 ? 'ignition' : 'ascent');
      flame = tau < 2.5 ? 0 : (tau < 5 ? (tau - 2.5) / 2.5 : 1);
    } else if (tau < 46) {
      phase = tau < 30 ? 'boostback' : 'descent';
      flip = tau < 28 ? Math.PI * 2 * ease((tau - 22) / 6) : 0;
      flame = tau < 24 ? 0.25 * ((tau - 22) / 2) : 0.85;
      fins = clamp01((tau - 24) / 3);
      const s = ease((tau - 22) / 24);
      x = pad[0] + (TOUCH[0] - pad[0]) * s; z = pad[1] + (TOUCH[1] - pad[1]) * s;
    } else if (tau < 50) {
      phase = 'caught'; flame = Math.max(0, 1 - (tau - 46) / 2.2) * 0.8; fins = 1;
      x = TOUCH[0]; z = TOUCH[1];
    } else if (tau < 84) {
      phase = 'caught'; flame = 0; fins = 1;
      x = TOUCH[0]; z = TOUCH[1];
    } else if (tau < 94) {
      phase = 'lowered'; flame = 0; fins = 1 - ease((tau - 84) / 6);
      x = TOUCH[0]; z = TOUCH[1];
    } else if (tau < 102) {
      // 젓가락이 내려놓은 뒤 발사 받침대(발사대 중심)로 장전된다
      phase = 'pad'; flame = 0; fins = 0;
      const s = ease((tau - 94) / 8);
      x = TOUCH[0] + (pad[0] - TOUCH[0]) * s; z = TOUCH[1] + (pad[1] - TOUCH[1]) * s;
    } else {
      phase = 'pad'; flame = 0; fins = 0;
    }
    return { x: x, y: y, z: z, flip: flip, flame: flame, fins: fins, phase: phase };
  }
  /** 스타쉽 상단 자세 — 부스터 위 → 2단 분리 → 궤도 거주지 도킹(44~100초 머문다) → 출발·역추진 착륙. */
  function shipPose(tau, k) {
    const pad = R.LAUNCH, land = R.LANDING, ap = lanePoint(k, 1);
    let x, y, z, tilt = 0, flame = 0, phase = 'countdown';
    if (tau < 22) {
      x = pad[0]; z = pad[1]; y = boosterY(tau) + BOOSTER_H;
      if (tau < 2.5) { phase = 'countdown'; flame = 0; }
      else if (tau < 5) { phase = 'ignition'; flame = (tau - 2.5) / 2.5; }
      else { phase = 'ascent'; flame = 1; }
    } else if (tau < 40) {
      phase = 'docking';
      const u = (tau - 22) / 18, s = ease(u);
      x = pad[0] + (ap[0] - pad[0]) * s; z = pad[1] + (ap[2] - pad[1]) * s;
      y = (SEP_Y + BOOSTER_H) + (ap[1] - (SEP_Y + BOOSTER_H)) * s + Math.sin(Math.PI * u) * 10;
      flame = u < 0.72 ? 1 - u * 0.7 : Math.max(0, (1 - u) / 0.28) * 0.5;
    } else if (tau < 44) {
      phase = 'docking';
      const u = (tau - 40) / 4, s = ease(u), d = lanePoint(k, 1 - s);
      x = d[0]; y = d[1]; z = d[2]; flame = (1 - s) * 0.45;
    } else if (tau < 100) {
      phase = 'docked'; x = DOCK[0]; y = DOCK[1]; z = DOCK[2]; flame = 0;
    } else if (tau < 104) {
      phase = 'departure';
      const u = (tau - 100) / 4, s = ease(u), d = lanePoint(k, s);
      x = d[0]; y = d[1]; z = d[2]; flame = s * 0.5;
    } else if (tau < 108) {
      phase = 'descent';
      const u = (tau - 104) / 4, f = 0.35 * ease(u);
      x = ap[0] + (land[0] - ap[0]) * f; z = ap[2] + (land[1] - ap[2]) * f;
      // v5.9.12 — 1,800m 궤도에서 내려오는 거리에 맞춰 하강 고도를 나눠 부드럽게(1,796 → 900 → 70 → 0.42)
      y = ap[1] + (900 - ap[1]) * ease(u); tilt = 1.35 * ease(u); flame = 0.2;
    } else if (tau < 113) {
      phase = 'descent';
      const u = (tau - 108) / 5, f = 0.35 + 0.57 * ease(u);
      x = ap[0] + (land[0] - ap[0]) * f; z = ap[2] + (land[1] - ap[2]) * f;
      y = 900 + (70 - 900) * ease(u); tilt = 1.35 * (1 - ease(u)); flame = 0.45 + 0.55 * ease(u);
    } else if (tau < 117) {
      phase = 'landing';
      const u = (tau - 113) / 4, f = 0.92 + 0.08 * ease(u);
      x = ap[0] + (land[0] - ap[0]) * f; z = ap[2] + (land[1] - ap[2]) * f;
      y = 70 + (0.42 - 70) * ease(u); flame = (1 - u * 0.72);
    } else {
      phase = 'landed'; x = land[0]; y = 0.42; z = land[1]; flame = 0;
    }
    return { x: x, y: y, z: z, tilt: tilt, flame: flame, phase: phase };
  }
  /** 메카질라 젓가락 팔 — 붙잡기 창(τ 38~98) 안에서만 발사대 쪽. 나머지는 낮게 열어 대기. */
  function armPose(tau) {
    const LOW_Y = STACK_BASE + ARM_DY, HIGH_Y = CATCH_Y + ARM_DY;
    let open, y;
    if (tau < 38) { open = 0.30; y = LOW_Y; }
    else if (tau < 42) { open = 0.30 + (0.16 - 0.30) * ease((tau - 38) / 4); y = LOW_Y + (HIGH_Y - LOW_Y) * ease((tau - 38) / 4); }
    else if (tau < 46) { open = 0.16 * (1 - ease((tau - 42) / 4)); y = HIGH_Y; }
    else if (tau < 84) { open = 0; y = HIGH_Y; }
    else if (tau < 94) { open = 0; y = boosterY(tau) + ARM_DY; }
    else if (tau < 98) { open = 0.30 * ease((tau - 94) / 4); y = LOW_Y; }
    else { open = 0.30; y = LOW_Y; }
    return { open: open, y: y };
  }
  /** 젓가락을 지금 쓰는 로켓 — 60초 엇갈림이라 창(τ 38~98)이 겹치지 않는다. */
  function armRocket(clock) { const t0 = rocketTau(clock, 0); return (t0 >= 38 && t0 < 98) ? 0 : 1; }
  /** 발사대·캐치 관람 카메라가 쫓을 로켓 — 발사·캐치·하강 중인 쪽, 없으면 타워에 붙잡힌 쪽. */
  function watchRocket(clock) {
    const t = [rocketTau(clock, 0), rocketTau(clock, 1)];
    for (let k = 0; k < 2; k++) { const u = t[k]; if (u < 22 || (u >= 38 && u < 50) || (u >= 84 && u < 98)) return k; }
    for (let k = 0; k < 2; k++) { const u = t[k]; if (u >= 46 && u < 94) return k; }
    return t[0] < 60 ? 0 : 1;
  }
  /** 1인칭 로켓 탑승 카메라가 따라갈 로켓 — 지금 상승~도킹 중인 쪽, 없으면 막 출발해 착륙·재발사하는 쪽. */
  function rideRocket(clock) { const t0 = rocketTau(clock, 0); return (t0 <= 44 || t0 >= 104) ? 0 : 1; }
  /** 다음 발사(점화 τ=2.5)까지 남은 초. */
  function untilNextLaunch(clock) {
    let best = CYCLE;
    for (let k = 0; k < 2; k++) { const u = modulo(2.5 - rocketTau(clock, k), CYCLE); if (u < best) best = u; }
    return best;
  }
  const PHASE_LABEL = { countdown: '카운트다운', ignition: '점화', ascent: '상승', boostback: '2단 분리·역추진', descent: '하강', caught: '젓가락 캐치', lowered: '발사대 하강', pad: '발사대 대기', docking: '우주 도킹 상승', docked: '우주 거주지 도킹', departure: '도킹 출발', landing: '역추진 착륙', landed: '착륙 완료' };

  // ── 🚡 v5.9.3 장거리 정상 곤돌라 궤도 — 아래 승강장(0) → 정상 승강장(1) ─────────────────
  const G_LEN = Math.hypot(R.GONDOLA_TO[0] - R.GONDOLA_FROM[0], R.GONDOLA_TO[1] - R.GONDOLA_FROM[1]);
  const G_PROFILE = [[0, R.GONDOLA_LOW_Y]].concat(R.GONDOLA_TOWERS).concat([R.GONDOLA_PORTAL, [1, R.GONDOLA_HIGH_Y]]);
  const G_T0 = 5.0 / G_LEN, G_T1 = 1 - G_T0;     // 승강장 중심에서 5m 안쪽(불휠 자리)부터 케이블이 보인다
  R.GONDOLA_LEN = G_LEN; R.GONDOLA_T0 = G_T0; R.GONDOLA_T1 = G_T1; R.GONDOLA_PROFILE = G_PROFILE;
  /** 케이블 높이(세계 y) — t: 0(에코 헥사 콜로니 승강장) ~ 1(솔빛산 정상 승강장). 구간마다 포물선 처짐. */
  function gondolaY(t) {
    const P = G_PROFILE, K = R.GONDOLA_SAG;
    if (t <= 0) return P[0][1];
    if (t >= 1) return P[P.length - 1][1];
    for (let i = 0; i < P.length - 1; i++) {
      if (t <= P[i + 1][0]) {
        const u = (t - P[i][0]) / (P[i + 1][0] - P[i][0]);
        const span = (P[i + 1][0] - P[i][0]) * G_LEN;
        return P[i][1] + (P[i + 1][1] - P[i][1]) * u - K[i] * span * 4 * u * (1 - u);
      }
    }
    return P[P.length - 1][1];
  }
  /** 러스트 rocket::gondola_pose — 장거리 정상 곤돌라 6대. 두 줄(+lane 오르기 · −lane 내려오기) 위를 돌고,
   *  승강장에서 10초 동안 180° 회차하며 줄을 바꿔 탄다. */
  function gondolaPose(clock, k) {
    const a = R.GONDOLA_FROM, b = R.GONDOLA_TO;
    const dx = b[0] - a[0], dz = b[1] - a[1], nx = -dz / G_LEN, nz = dx / G_LEN;
    const DWELL = R.GONDOLA_DWELL, RUN = R.GONDOLA_RUN, period = 2 * (DWELL + RUN), n = R.GONDOLA_CABINS;
    const ph = ((((clock || 0) + (k % n) * period / n) % period) + period) % period;
    const yawUp = Math.atan2(dx, dz);
    let u, dir, lane, yaw;
    if (ph < DWELL) {                       // 아래 승강장 회차 — 내려온 줄(−)에서 오르는 줄(+)로
      const q = ph / DWELL; u = 0; dir = 1; lane = -1 + 2 * q; yaw = yawUp + Math.PI * (1 - q);
    } else if (ph < DWELL + RUN) {          // 오르기
      u = (ph - DWELL) / RUN; dir = 1; lane = 1; yaw = yawUp;
    } else if (ph < 2 * DWELL + RUN) {      // 정상 승강장 회차 — 오른 줄(+)에서 내려오는 줄(−)로
      const q = (ph - DWELL - RUN) / DWELL; u = 1; dir = -1; lane = 1 - 2 * q; yaw = yawUp + Math.PI * q;
    } else {                                // 내려오기
      u = 1 - (ph - 2 * DWELL - RUN) / RUN; dir = -1; lane = -1; yaw = yawUp + Math.PI;
    }
    const s = u * u * (3 - 2 * u) * 0.30 + u * 0.70;       // 승강장 출발·도착은 완만하게
    const t = G_T0 + (G_T1 - G_T0) * s;
    const x = a[0] + dx * t + nx * lane * R.GONDOLA_LANE;
    const z = a[1] + dz * t + nz * lane * R.GONDOLA_LANE;
    return { x: x, y: gondolaY(t), z: z, yaw: yaw, t: t, s: s, dir: dir, phase: ph };
  }
  // ── 에코 헥사 콜로니 배치 (v5.8.2) — rust-pet/src/rocket.rs 와 같은 식 ──────────────
  function podAngle(p) { return R.POD_ANGLE0 + p * tau / R.POD_COUNT; }
  function podCenter(p) { const a = podAngle(p); return [R.VILLAGE_CX + R.POD_DIST * Math.sin(a), R.VILLAGE_CZ + R.POD_DIST * Math.cos(a)]; }
  function greenhouseCenter(j) { const a = podAngle(j); return [R.VILLAGE_CX + R.GREENHOUSE_R * Math.sin(a), R.VILLAGE_CZ + R.GREENHOUSE_R * Math.cos(a)]; }
  function hubHouseAngle(i) { return i === 0 ? R.HUB_HOUSE_A : -R.HUB_HOUSE_A; }
  function hubHouseCenter(i) { const a = hubHouseAngle(i); return [R.VILLAGE_CX + R.HUB_HOUSE_R * Math.sin(a), R.VILLAGE_CZ + R.HUB_HOUSE_R * Math.cos(a)]; }
  function flankRocketPos(side) { const a = side === 0 ? R.FLANK_ROCKET_A : -R.FLANK_ROCKET_A; return [R.VILLAGE_CX + R.FLANK_ROCKET_R * Math.sin(a), R.VILLAGE_CZ + R.FLANK_ROCKET_R * Math.cos(a)]; }
  function fountainPos() { return [R.VILLAGE_CX, R.VILLAGE_CZ + R.FOUNTAIN_OFFSET]; }
  /** 집 k(0~49)가 바라보는 방향 — 마당(pod) 중심(중심가 2채는 마을 중심)에서 집을 향하는 각. */
  function homeAngle(k) {
    if (k < R.POD_HOUSES) {
      const p = Math.floor(k / R.HOUSES_PER_POD), j = k % R.HOUSES_PER_POD;
      return podAngle(p) + Math.PI + Math.PI / R.HOUSES_PER_POD + j * tau / R.HOUSES_PER_POD;
    }
    return hubHouseAngle(k - R.POD_HOUSES);
  }
  function homePivot(k) {
    return k < R.POD_HOUSES
      ? [podCenter(Math.floor(k / R.HOUSES_PER_POD)), R.HOUSE_RING]
      : [[R.VILLAGE_CX, R.VILLAGE_CZ], R.HUB_HOUSE_R];
  }
  function rocketHome(k) { const pv = homePivot(k), a = homeAngle(k); return [pv[0][0] + pv[1] * Math.sin(a), pv[0][1] + pv[1] * Math.cos(a)]; }
  function rocketDoor(k) { const pv = homePivot(k), a = homeAngle(k), r = pv[1] - R.DOOR_OFFSET; return [pv[0][0] + r * Math.sin(a), pv[0][1] + r * Math.cos(a)]; }
  /** 러스트 rocket::blocked 와 같은 장애물 목록 — 로봇이 설 수 없는 자리(연못·돔·집·온실·분수·미니 로켓). */
  function colonyBlocked(x, z) {
    for (let k = 0; k < R.COUNT; k++) { const h = rocketHome(k); if (Math.hypot(x - h[0], z - h[1]) < 2.8) return true; }
    for (let p = 0; p < R.POD_COUNT; p++) { const c = podCenter(p); if (Math.hypot(x - c[0], z - c[1]) < R.POND_R + R.POND_RIM + .2) return true; }
    // 중심 허브(돔 + 남쪽 입구·계단 + 분수)는 남쪽으로 볼록한 캡슐 하나로 막는다(러스트 rocket::hub_distance 와 같은 식).
    const hcz = Math.min(Math.max(z, R.VILLAGE_CZ), R.VILLAGE_CZ + R.HUB_CAPSULE_S);
    if (Math.hypot(x - R.VILLAGE_CX, z - hcz) < R.HUB_CAPSULE_R) return true;
    for (let side = 0; side < 2; side++) { const s = flankRocketPos(side); if (Math.hypot(x - s[0], z - s[1]) < R.FLANK_ROCKET_BODY + .2) return true; }
    for (let j = 0; j < R.GREENHOUSE_COUNT; j++) { const g = greenhouseCenter(j); if (Math.hypot(x - g[0], z - g[1]) < R.GREENHOUSE_BODY + .4) return true; }
    return false;
  }
  function hexPoints(cx, cz, r, rot) { const o = []; for (let i = 0; i < 6; i++) { const a = rot + i * tau / 6; o.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); } return o; }
  function circlePoints(cx, cz, r, n, a0) { const o = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i * tau / n; o.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); } return o; }

  // ── 팔레트 ───────────────────────────────────────────────────────────────────
  const SAND = 0xdccd96, GRASS = 0x7fbd55, GRASS2 = 0x8ccb62, STONE = 0xe9e2d2, CONCRETE = 0xd6d0c2,
    ASPHALT = 0x4d5560, PAD = 0x3f464f, LINE = 0xf4f1e6, GOLD = 0xf3c24e, NAVY = 0x1d3c58, STEEL = 0xd9e0e6,
    WHITE = 0xf6f4ec, RED = 0xd4482a, BLUE = 0x2f7fbf, TEAL = 0x1aa59a, WOOD = 0xb37a46, DARK = 0x2a3440;
  const HOUSE_COLORS = [0xf2a58c, 0x8fd0c4, 0x9bb8ea, 0xc9a8e6, 0xf4d27a, 0xefb0c8, 0x98d8d6, 0xf3c18e, 0xb4dc8e, 0xd6b9ee];

  function treeLow(g, x, z, s, pine, tint) {
    cyl(g, 0.22 * s, 0.32 * s, 1.7 * s, 0x7a5334, x, 0.85 * s, z, { seg: 6 });
    if (pine) {
      M.cone(g, 1.5 * s, 2.6 * s, tint || 0x3f7f4a, x, 2.6 * s, z, { seg: 7 });
      M.cone(g, 1.1 * s, 1.9 * s, 0x4a8f52, x, 3.8 * s, z, { seg: 7 });
    } else {
      const m = M.sph(g, 1.55 * s, tint || 0x5fae5a, x, 3.1 * s, z, { wseg: 7, hseg: 5 });
      m.scale.y = 1.1;
    }
  }

  // ── 에코 헥사 콜로니 도구 (v5.8.2) ──────────────────────────────────────────────
  const HC = { white: 0xf6f4ec, cool: 0xeef2f4, shell: 0xf2f5f6, navy: 0x1d3c58, glass: 0x9fd3e8,
    solar: 0x274566, grid: 0xa9c4dc, green: 0x76b45c, green2: 0x8cc96a, band: 0x2a6b8f, teal: 0x1f8a8a,
    stone: 0xe6e0d0, water: 0x5fc9e8, rib: 0xf4f6f8 };
  const WATER_OPTS = { rough: .12, metal: .14 };
  const GLASS_OPTS = { rough: .18, metal: .1, transparent: true, opacity: .46, side: T.DoubleSide };
  let domeGlassGeo = null, domeRibGeo = null, ghGlassGeo = null, ghRibGeo = null, ghBandGeo = null;

  /** 마당 잔디 판 — 육각형 ShapeGeometry. */
  function hexPlate(g, cx, cz, r, rot, color, y) {
    const pts = hexPoints(cx, cz, r, rot);
    const shape = new T.Shape();
    pts.forEach(function (p, i) { if (i) shape.lineTo(p[0], -p[1]); else shape.moveTo(p[0], -p[1]); });
    const m = new T.Mesh(new T.ShapeGeometry(shape), M.mat(color, { rough: .96 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y;
    m.receiveShadow = true; m.castShadow = false;
    g.add(m);
    return m;
  }

  /** 현대식 정원 벤치 — +z 가 바라보는 쪽. */
  function gardenBench(g, x, z, ry) {
    const b = group(g, x, 0, z, ry);
    box(b, 1.9, .14, .55, WOOD, 0, .56, 0);
    box(b, 1.85, .5, .12, 0xa97745, 0, .92, -.28, { rx: -.16 });
    for (const s of [-1, 1]) {
      box(b, .14, .52, .52, 0x5b6470, s * .78, .28, 0);
      box(b, .1, .58, .1, 0x5b6470, s * .78, .95, -.32, { rx: -.16 });
    }
    return b;
  }

  /** 공원 가로등. */
  function streetLamp(g, x, z) {
    cyl(g, .1, .16, 3.2, 0x4d5864, x, 1.6, z, { seg: 7 });
    box(g, .46, .4, .46, 0xffe7a6, x, 3.35, z);
    box(g, .58, .1, .58, 0x4d5864, x, 3.6, z);
  }

  /** 미니 로켓 조각상 — 돌 받침 + 흰 몸통·빨간 노즈콘·날개 3장. y0 = 광장 윗면. */
  function miniRocket(g, x, z, y0, s) {
    cyl(g, 1.25 * s, 1.45 * s, .5 * s, HC.stone, x, y0 + .25 * s, z, { seg: 18 });
    cyl(g, 1.0 * s, 1.1 * s, .45 * s, HC.white, x, y0 + .72 * s, z, { seg: 18 });
    const b = y0 + .95 * s;
    cyl(g, .58 * s, .72 * s, .5 * s, RED, x, b + .25 * s, z, { seg: 14 });
    cyl(g, .62 * s, .62 * s, 2.3 * s, 0xf6f4ea, x, b + 1.15 * s, z, { seg: 16 });
    cyl(g, .63 * s, .63 * s, .28 * s, NAVY, x, b + 1.5 * s, z, { seg: 16 });
    M.cone(g, .62 * s, 1.15 * s, RED, x, b + 2.87 * s, z, { seg: 16 });
    M.sph(g, .2 * s, GOLD, x, b + 3.52 * s, z, { wseg: 8, hseg: 5 });
    cyl(g, .26 * s, .26 * s, .1, NAVY, x, b + 1.95 * s, z + .58 * s, { rx: Math.PI / 2, seg: 12 });
    cyl(g, .18 * s, .18 * s, .06, HC.glass, x, b + 1.95 * s, z + .63 * s, { rx: Math.PI / 2, seg: 12, shadow: false });
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3 + Math.PI / 3;
      box(g, .12 * s, 1.25 * s, .78 * s, RED, x + Math.sin(a) * .72 * s, b + .62 * s, z + Math.cos(a) * .72 * s, { ry: a });
    }
  }

  /** 돔 좌우 태양광 날개 — 광장 가장자리 위로 기울어 선 캐노피(4기둥, 지면에서 통과 가능). */
  function solarWing(g, a) {
    const rc = 21.5;
    const w = group(g, R.VILLAGE_CX + rc * Math.sin(a), 0, R.VILLAGE_CZ + rc * Math.cos(a), a);
    const pw = group(w, 0, 7.6, 0, 0); pw.rotation.x = .42;
    box(pw, 9.6, .24, 6.2, HC.solar, 0, 0, 0);
    box(pw, 9.9, .28, .26, HC.shell, 0, .04, 3.1); box(pw, 9.9, .28, .26, HC.shell, 0, .04, -3.1);
    box(pw, .26, .28, 6.5, HC.shell, 4.85, .04, 0); box(pw, .26, .28, 6.5, HC.shell, -4.85, .04, 0);
    for (const x of [-2.4, 0, 2.4]) box(pw, .1, .05, 6.0, HC.grid, x, .15, 0, { shadow: false });
    for (const z of [-1.55, 0, 1.55]) box(pw, 9.4, .05, .1, HC.grid, 0, .15, z, { shadow: false });
    for (const sx of [-4.2, 4.2]) {
      cyl(w, .2, .3, 6.3, HC.shell, sx, 3.15, 3.0, { seg: 8 });
      cyl(w, .2, .32, 8.8, HC.shell, sx, 4.4, -3.0, { seg: 8 });
      box(w, .18, .2, 6.7, HC.shell, sx, 7.55, 0, { rx: .42 });
      box(w, 9.0, .22, .6, 0xe3dccb, 0, .11, 3.0);
      box(w, 9.0, .22, .6, 0xe3dccb, 0, .11, -3.0);
    }
  }

  /** 마당 밖 미니 유리 온실 — 반투명 유리 반구 + 흰 갈비 8 + 입구. */
  function miniGreenhouse(g, cx, cz) {
    if (!ghGlassGeo) {
      ghGlassGeo = new T.SphereGeometry(2.2, 14, 6, 0, tau, 0, Math.PI / 2);
      ghRibGeo = new T.TorusGeometry(2.25, .07, 4, 8, Math.PI / 2);
      ghBandGeo = new T.TorusGeometry(2.02, .08, 4, 24);
    }
    cyl(g, 2.5, 2.85, .26, 0xe3dccb, cx, .13, cz, { seg: 20 });
    cyl(g, 2.25, 2.4, .3, HC.white, cx, .41, cz, { seg: 20 });
    const gl = new T.Mesh(ghGlassGeo, M.mat(0x9fd8e6, GLASS_OPTS));
    gl.position.set(cx, .56, cz); gl.scale.y = .92; gl.castShadow = false; gl.receiveShadow = false; g.add(gl);
    for (let i = 0; i < 8; i++) {
      const rb = new T.Mesh(ghRibGeo, M.mat(HC.rib, { rough: .75 }));
      rb.rotation.y = i * tau / 8; rb.position.set(cx, .56, cz); rb.scale.y = .92; rb.castShadow = false; g.add(rb);
    }
    const band = new T.Mesh(ghBandGeo, M.mat(HC.rib, { rough: .75 }));
    band.rotation.x = Math.PI / 2; band.position.set(cx, .56 + 2.2 * .92 * .5, cz); band.castShadow = false; g.add(band);
    const a = Math.atan2(R.VILLAGE_CX - cx, R.VILLAGE_CZ - cz);
    const d = group(g, cx + Math.sin(a) * 2.15, 0, cz + Math.cos(a) * 2.15, a);
    box(d, 1.1, 1.7, .2, HC.white, 0, 1.2, 0);
    box(d, .74, 1.3, .1, HC.glass, 0, 1.15, .1, { shadow: false });
    M.sph(g, .36, GOLD, cx, .56 + 2.2 * .92 + .14, cz, { wseg: 8, hseg: 5 });
  }

  /** 동쪽 놀이터 — 모래밭 + 그네 + 미끄럼틀. */
  function miniPlayground(g, cx, cz) {
    cyl(g, 5.0, 5.3, .2, 0xf0dfb8, cx, .1, cz, { seg: 28 });
    const pr = new T.Mesh(new T.TorusGeometry(4.8, .16, 5, 28), M.mat(0xe3dccb));
    pr.rotation.x = Math.PI / 2; pr.position.set(cx, .22, cz); pr.castShadow = false; g.add(pr);
    const sw = group(g, cx - 1.3, 0, cz - .7, .2);
    for (const s of [-1, 1]) for (const t of [-1, 1]) box(sw, .14, 3.0, .14, WOOD, t * 1.3, 1.5, s * 1.9, { rz: t * .42 });
    box(sw, 3.6, .16, .16, 0x9b6b3f, 0, 3.0, 1.9); box(sw, 3.6, .16, .16, 0x9b6b3f, 0, 3.0, -1.9);
    box(sw, .16, .16, 4.0, 0x9b6b3f, 1.25, 3.02, 0); box(sw, .16, .16, 4.0, 0x9b6b3f, -1.25, 3.02, 0);
    for (const sx of [-.8, .8]) {
      box(sw, .06, 2.2, .06, 0x5b6470, sx, 1.9, 0);
      box(sw, .95, .1, .4, 0xd9644a, sx, .78, 0); box(sw, .95, .07, .4, 0xe8856a, sx, .85, 0);
    }
    const sl = group(g, cx + 1.8, 0, cz + .4, -.5);
    box(sl, 1.3, 1.6, 1.3, HC.shell, 0, .8, 0);
    box(sl, .5, .7, .5, 0x3f4a56, 0, .12, .95); box(sl, .5, .5, .5, 0x3f4a56, 0, .45, .45);
    box(sl, 1.0, .12, 3.0, GOLD, 0, 1.5, 2.2, { rx: .55 });
    for (const s of [-1, 1]) box(sl, .08, .3, 3.0, GOLD, s * .52, 1.62, 2.2, { rx: .55 });
    box(sl, .9, 1.1, .1, HC.shell, 0, 2.1, -.62);
  }

  /** 모듈형 캡슐 하우스 5종 — 흰 몸체 · 남색 틀 창(앞·뒤·옆) · 태양광 지붕 · 옥상 정원/관측 돔/풍력 터빈. */
  function buildHouse(g, k, kind) {
    const band = [HC.navy, HC.band, HC.teal, 0x33557a][k % 4];
    const fz = 2.5;                       // 앞벽(현관 쪽)
    // 공통: 돌 기단 · 현관 섬돌 · 문 틀 · 문 유리 · 손잡이
    box(g, 7.0, .3, 5.5, 0xe3dccb, 0, .15, 0);
    box(g, 2.3, .18, .9, 0xe9e3d4, 0, .09, fz + .5);
    box(g, 1.5, 2.35, .16, HC.navy, 0, 1.48, fz + .05);
    box(g, .98, 1.9, .08, HC.glass, 0, 1.46, fz + .13, { shadow: false });
    box(g, .08, 1.9, .09, HC.white, 0, 1.46, fz + .16, { shadow: false });
    box(g, .08, .28, .1, GOLD, .55, 1.45, fz + .12, { shadow: false });
    // 앞·뒤 창문 띠 (남색 틀 + 하늘빛 유리 + 흰 기둥)
    const bandWin = function (z, flip, y, half) {
      const sg = flip ? -1 : 1;
      box(g, half * 2, .9, .12, HC.navy, 0, y, z);
      box(g, half * 2 - .32, .64, .08, HC.glass, 0, y, z + sg * .05, { shadow: false });
      for (const x of [-half * .56, half * .56]) box(g, .14, .66, .1, HC.white, x, y, z + sg * .08, { shadow: false });
    };
    // 옆벽 창 두 개씩
    const sideWin = function (sx, y) {
      for (const sz of [-1.3, 1.3]) box(g, .1, .72, 1.7, HC.glass, sx * 3.14, y, sz, { shadow: false });
    };
    if (kind === 0) {
      // 0) 캡슐 2층 — 둥근 모서리 본체 + 위층 모듈 + 지붕 태양광 + 루프탑 정원
      rbox(g, 6.3, 3.2, 5.0, 1.0, HC.white, 0, 1.9, 0);
      box(g, 6.36, .22, 5.06, band, 0, .52, 0);
      bandWin(fz, false, 2.05, 2.7); bandWin(-fz, true, 2.05, 2.7); sideWin(-1, 2.05); sideWin(1, 2.05);
      rbox(g, 4.4, 1.7, 3.9, .7, HC.cool, .65, 4.15, -.4);
      box(g, 3.0, .66, .1, HC.navy, .65, 4.2, 1.45);
      box(g, 2.7, .44, .06, HC.glass, .65, 4.2, 1.50, { shadow: false });
      box(g, 3.6, .12, 2.2, HC.solar, .65, 5.12, -.55, { rx: .26 });
      box(g, 3.7, .1, .12, HC.grid, .65, 5.3, -1.57, { rx: .26, shadow: false });
      box(g, 1.9, .3, 1.25, HC.green, -1.9, 3.64, 1.5);
      M.sph(g, .4, HC.green2, -2.3, 4.0, 1.5, { wseg: 7, hseg: 5 });
      M.sph(g, .36, HC.green, -1.5, 3.98, 1.55, { wseg: 7, hseg: 5 });
      M.sph(g, .28, 0xf2a8c2, -1.9, 3.92, 1.1, { wseg: 6, hseg: 4 });
    } else if (kind === 1) {
      // 1) 큐폴라 하우스 — 옥상 관측 돔 + 태양광 + 작은 정원
      rbox(g, 6.3, 3.3, 5.0, .8, HC.white, 0, 1.95, 0);
      box(g, 6.36, .22, 5.06, band, 0, .52, 0);
      bandWin(fz, false, 2.05, 2.7); bandWin(-fz, true, 2.05, 2.7); sideWin(-1, 2.05); sideWin(1, 2.05);
      cyl(g, 2.4, 2.55, .3, HC.cool, 1.25, 3.75, -.6, { seg: 22 });
      const od = M.sph(g, 1.7, 0xeaf2f8, 1.25, 4.08, -.6, { wseg: 16, hseg: 9 }); od.scale.y = .8;
      const oring = new T.Mesh(new T.TorusGeometry(1.73, .15, 6, 22), M.mat(0x4f9bc9));
      oring.rotation.x = Math.PI / 2; oring.position.set(1.25, 4.1, -.6); oring.castShadow = false; g.add(oring);
      box(g, .4, 1.2, .24, HC.navy, 1.25, 4.84, .08, { rx: .5 });
      box(g, 2.2, .12, 1.7, HC.solar, -1.7, 3.82, .95, { rx: .28 });
      box(g, 2.3, .1, .12, HC.grid, -1.7, 3.96, .3, { rx: .28, shadow: false });
      box(g, 1.25, .3, .95, HC.green, -1.75, 3.64, -.3);
      M.sph(g, .33, HC.green2, -2.0, 3.95, -.3, { wseg: 7, hseg: 5 });
      M.sph(g, .29, HC.green, -1.45, 3.93, -.25, { wseg: 7, hseg: 5 });
    } else if (kind === 2) {
      // 2) 솔라 루프 + 루프탑 정원 — 기운 큰 태양광 지붕 + 꽃·덤불
      rbox(g, 6.4, 2.95, 5.0, .6, HC.white, 0, 1.78, 0);
      box(g, 6.46, .22, 5.06, band, 0, .52, 0);
      bandWin(fz, false, 2.05, 2.75); bandWin(-fz, true, 2.05, 2.75); sideWin(-1, 2.05); sideWin(1, 2.05);
      const pw = group(g, 0, 3.62, -.4, 0); pw.rotation.x = .24;
      box(pw, 5.5, .14, 3.2, HC.solar, 0, 0, 0);
      box(pw, 5.66, .2, .16, HC.shell, 0, .05, 1.57); box(pw, 5.66, .2, .16, HC.shell, 0, .05, -1.57);
      box(pw, .16, .2, 3.3, HC.shell, 2.82, .05, 0); box(pw, .16, .2, 3.3, HC.shell, -2.82, .05, 0);
      for (const x of [-1.8, 0, 1.8]) box(pw, .08, .05, 3.1, HC.grid, x, .1, 0, { shadow: false });
      for (const z of [-.8, .8]) box(pw, 5.4, .05, .08, HC.grid, 0, .1, z, { shadow: false });
      box(g, 5.2, .3, .85, HC.green, 0, 3.4, 1.85);
      for (const r of [[-2.0, .4, HC.green2], [-1.0, .34, HC.green], [0, .4, HC.green2], [1.0, .3, 0xf2a8c2], [2.0, .38, HC.green2]]) M.sph(g, r[1], r[2], r[0], 3.74, 1.85, { wseg: 7, hseg: 5 });
    } else if (kind === 3) {
      // 3) 풍력 터빈 하우스 — 둥근 현창 2 + 옥상 미니 풍력 터빈
      rbox(g, 5.8, 3.5, 5.0, .95, HC.cool, 0, 2.05, 0);
      box(g, 5.86, .22, 5.06, band, 0, .52, 0);
      for (const px of [-1.55, 1.55]) {
        cyl(g, .66, .66, .14, HC.navy, px, 2.35, fz - .03, { rx: Math.PI / 2, seg: 16 });
        cyl(g, .48, .48, .08, HC.glass, px, 2.35, fz + .06, { rx: Math.PI / 2, seg: 14, shadow: false });
      }
      for (const s of [-1, 1]) box(g, .1, .72, 2.4, HC.glass, s * 2.94, 2.25, -.1, { shadow: false });
      box(g, 4.6, .9, .12, HC.navy, 0, 2.05, -fz); box(g, 4.3, .64, .08, HC.glass, 0, 2.05, -fz - .05, { shadow: false });
      rbox(g, 3.2, 1.5, 3.3, .55, HC.white, -1.2, 4.4, -.5);
      cyl(g, .07, .11, 3.1, HC.shell, 1.75, 5.3, -.25, { seg: 7 });
      M.sph(g, .25, HC.navy, 1.75, 6.9, -.25, { wseg: 8, hseg: 6 });
      const tb = group(g, 1.75, 6.9, -.25, 0);
      for (let i = 0; i < 3; i++) { const bl = group(tb, 0, 0, 0, 0); bl.rotation.z = i * tau / 3; box(bl, .16, 1.75, .06, HC.shell, 0, .9, 0); }
      box(g, 2.2, .12, 1.5, HC.solar, 1.2, 3.95, .95, { rx: .26 });
      box(g, 2.3, .1, .12, HC.grid, 1.2, 4.08, .38, { rx: .26, shadow: false });
    } else {
      // 4) 테라스 모듈 — 유리 난간 테라스 + 2층 모듈
      rbox(g, 6.4, 3.05, 5.0, .7, HC.white, 0, 1.83, 0);
      box(g, 6.46, .22, 5.06, band, 0, .52, 0);
      bandWin(fz, false, 2.05, 2.75); sideWin(-1, 2.05);
      box(g, .14, 2.8, 3.4, band, 3.18, 1.85, -.3);
      rbox(g, 4.6, 1.9, 3.9, .6, HC.cool, -.65, 4.3, -.5);
      box(g, 2.6, .14, 1.7, 0xe3e9ee, 1.85, 3.42, 1.55);
      box(g, 2.6, .72, .08, HC.glass, 1.85, 3.84, 2.36, { shadow: false });
      box(g, .08, .72, 1.7, HC.glass, 3.12, 3.84, 1.55, { shadow: false });
      for (const x of [.55, 3.12]) box(g, .08, .85, .08, HC.white, x, 3.88, 2.36, { shadow: false });
      box(g, 3.9, .85, .12, HC.navy, -.65, 4.35, 1.44);
      box(g, 3.6, .6, .08, HC.glass, -.65, 4.35, 1.49, { shadow: false });
      for (const x of [-2.0, -.65, .7]) box(g, .12, .62, .1, HC.white, x, 4.35, 1.52, { shadow: false });
      box(g, 4.0, .14, 2.5, HC.solar, -.65, 5.31, -.6, { rx: -.1 });
      box(g, 1.5, .3, .9, HC.green, 1.1, 3.64, .6);
      M.sph(g, .3, HC.green2, 1.35, 3.96, .6, { wseg: 7, hseg: 5 });
      M.sph(g, .26, HC.green, .85, 3.94, .65, { wseg: 7, hseg: 5 });
    }
  }

  // ── 상태 ─────────────────────────────────────────────────────────────────────
  let smoke = null, burst = null, stars = null, starsHalo = null;
  let rocketRoot = null, cabins = [], lastClock = -1, elapsed = 0, timeOverride = null;
  let smokeOn = 0;
  const smokePuffs = [];
  const rockets = [];        // v5.9.9 — 스타쉽 2기 { booster, ship, bFlame, sFlame } · ☁️ 세이브/경제와 무관한 화면 전용
  const arms = [];           // v5.9.9 — 메카질라 젓가락 팔 2개(피봇·회전 그룹)
  let carriage = null;       // v5.9.9 — 타워 캐리지(젓가락을 싣고 오르내린다)
  const cur = { clk: 0, phase: 'idle', progress: 0, throttle: 0, x: 0, y: 0, z: 0 };

  // ── 곤돌라 캐빈 — 로컬 y=0 이 와이어 집게, 몸통은 아래로 매달린다 ──────────────
  //  v5.9.4 — 솔빛산 케이블카(01)의 예쁜 유선형 캐빈을 공유 공장(M.gondolaCabinModel, ridge.js)으로 그대로 재사용한다:
  //   둥근 지붕 · 통유리창 · 하단 번호판 01~06 · 곡선 행거 암. 빨강/청록/파랑 3색 순환.
  //   강/미래시/타워/로켓 마을이 시원하게 보이도록 0.66배・행거 높이 0.40배 — 아래 승강장 케이블 5.7m 에서 바닥 1.85m(승강장 바닥 1.45m).
  const GONDOLA_PAINTS = [0xe03a2e, 0x1aa59a, 0x2f7fbf];   // 빨강 · 청록 · 파랑
  const G_SCALE = 0.66, G_ARM_H = 0.40, G_ARM_W = 0.78;
  const G_GRIP_Y = (-0.78 + 3.28 * G_ARM_H) * G_SCALE;       // 0.351 — 집게 높이(로컬)
  const G_BOTTOM = -(G_GRIP_Y + 4.52 * G_SCALE);              // -3.334 — 캐빈 바닥(로컬) — 승강장 바닥 1.45m 위 2.37m
  function gondolaCabin(k) {
    const g = group(M.actors, 0, 0, 0, 0);
    const car = M.gondolaCabinModel({
      parent: g, paint: GONDOLA_PAINTS[k % 3], label: ('0' + (k + 1)).slice(-2),
      armH: G_ARM_H, armW: G_ARM_W, scaleX: 1.38 * G_SCALE, scaleY: G_SCALE, scaleZ: 1.34 * G_SCALE
    });
    car.position.y = -G_GRIP_Y;      // 집게가 와이어(로컬 y=0)에 물린다
    M.bakeRig(g, []);
    M.noShadowCast(g);
    M.blobShadow(g, 3.6, 3.7, G_BOTTOM - 0.03);
    g.userData.cabin = car;
    g.userData.cabinHalf = { w: 1.47, l: 1.48, top: -(G_GRIP_Y + 0.73 * G_SCALE) };
    M.actors.add(g);
    return g;
  }

  // ── 🚡 v5.9.3 장거리 정상 곤돌라 시설 — 아래 승강장(에코 헥사 콜로니) · 지지 타워 4 · 정상 승강장(솔빛산) · 케이블 두 줄 ──
  function buildLongGondola(zoneC) {
    const a = R.GONDOLA_FROM, b = R.GONDOLA_TO, L = G_LEN, dx = b[0] - a[0], dz = b[1] - a[1];
    const ry = Math.atan2(dx, dz), nx = -dz / L, nz = dx / L;
    function beam(g, p0, p1, r, color, seg) {
      const d = new T.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      const m = cyl(g, r, r, d.length(), color, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, { seg: seg || 6 });
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return m;
    }
    // ① 아래 승강장 — 에코 헥사 콜로니 서쪽 가장자리(사용자 빨간 동그라미 자리). 로컬 +Z 가 산 쪽 케이블 방향.
    //  바닥 1.45m · 케이블 5.7m — 캐빈 바닥이 승강장보다 0.6m 위에 떠서 탈 수 있다.
    (function lowerStation() {
      const g = group(zoneC, a[0], 0, a[1], ry);
      box(g, 15, .3, 18, CONCRETE, 0, .15, 0);                  // 콘크리트 마당
      box(g, 12.4, 1.0, 14, STONE, 0, .95, 0);                  // 석재 승강장 바닥(윗면 1.45)
      for (let i = 0; i < 4; i++) box(g, 4.4, .24, .72, STONE, 0, 1.2 - i * .23, -7.4 - i * .62);   // 콜로니 쪽 계단 4
      for (const sx of [-5.5, 5.5]) for (const sz of [-6.2, 0, 6.2]) cyl(g, .26, .3, 5.6, WHITE, sx, 4.25, sz, { seg: 8 });
      rbox(g, 13.6, .5, 15.8, .26, TEAL, 0, 7.3, 0);            // 둥근 지붕(아래 7.05 — 캐빈 윗면 4.5m 보다 2.5m 위)
      box(g, 9.4, .32, 11.8, WHITE, 0, 7.72, 0);
      for (const sx of [-5.5, 5.5]) box(g, .32, .3, 15.4, BLUE, sx, 7.05, 0);   // 처마 띠
      cyl(g, 2.3, 2.3, .3, 0x9aa4aa, 0, 5.2, 0, { seg: 22 });   // 불휠(케이블이 돌아나가는 바퀴)
      cyl(g, .55, .65, .6, GOLD, 0, 5.25, 0, { seg: 12 });
      M.textPlane(g, ['🚡 해솔 정상 곤돌라'], 9.4, 0, 8.35, -8.06, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
      M.textPlane(g, ['에코 헥사 콜로니 승강장'], 8.4, 6.95, 5.2, 0, { color: '#fff', bg: '#123248', px: 78, ry: Math.PI / 2 });
      for (const s of [-1, 1]) { gardenBench(g, s * 4.4, -8.5, Math.PI); streetLamp(g, s * 6.8, -8.6); }
    })();
    // ② 정상 승강장 — 솔빛산 정상 정자 옆(동쪽). 바닥 308.3m(정자 마당 305m 보다 3m 위 — 계단 10칸).
    //  로컬 −Z 로 케이블이 들어오고 +Z 가 정자 쪽. 입구 포털이 케이블을 승강장 높이(312.5m)로 들여보낸다.
    (function summitStation() {
      const g = group(zoneC, b[0], 0, b[1], ry);
      for (const sx of [-5.3, 5.3]) for (const sz of [-4.0, 1.0, 6.0]) box(g, .9, 37.1, .9, 0xd9d6cc, sx, 288.55, sz);   // 기둥 6 — 산허리(270m)에 박혀 선다
      box(g, 12.0, 1.2, 13.0, STONE, 0, 307.7, .6);              // 승강장 바닥(윗면 308.3)
      for (const sx of [-5.2, 5.2]) for (const sz of [-5.8, 0, 5.8]) cyl(g, .26, .3, 6.35, WHITE, sx, 311.47, sz, { seg: 8 });
      rbox(g, 13.2, .5, 15.2, .26, RED, 0, 314.9, 0);           // 빨간 지붕(정자·옛 케이블카 역과 같은 산꼭대기 색)
      box(g, 8.8, .3, 11.0, WHITE, 0, 315.3, 0);
      cyl(g, 2.3, 2.3, .3, 0x9aa4aa, 0, 313.05, 0, { seg: 22 }); // 불휠
      cyl(g, .55, .65, .6, GOLD, 0, 313.1, 0, { seg: 12 });
      M.textPlane(g, ['🚡 솔빛산 정상 곤돌라'], 10.0, 0, 316.6, -7.76, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
      for (let i = 0; i < 10; i++) box(g, 4.2, .3, .62, STONE, 0, 308.0 - i * .38, 7.35 + i * .58);   // 정자 쪽 계단 10칸
      // 입구 포털(포탈 타워) — 케이블을 승강장 높이로 나란히 들여보내는 문
      const pz = (R.GONDOLA_PORTAL[0] - 1) * L, py = R.GONDOLA_PORTAL[1];
      for (const sx of [-4.6, 4.6]) box(g, .9, py - 282.0, .9, STEEL, sx, (py + 282.0) / 2, pz);
      box(g, 10.6, .5, 1.0, NAVY, 0, py - .35, pz);
      box(g, 1.2, .46, 1.2, GOLD, 0, py - .05, pz);
      for (const lane of [-1, 1]) for (const dz2 of [-1.8, 0, 1.8]) cyl(g, .44, .44, .3, 0x9aa4aa, lane * R.GONDOLA_LANE, py - .36, pz + dz2, { rz: Math.PI / 2, seg: 10 });
    })();
    // ③ 지지 타워 3개 — 들판 2 · 산허리 1. 4기둥 철탑 + 가로 보 + 케이블 받침대(sheave).
    for (let i = 0; i < R.GONDOLA_TOWERS.length; i++) {
      const t = R.GONDOLA_TOWERS[i][0], top = R.GONDOLA_TOWERS[i][1];
      const x = a[0] + dx * t, z = a[1] + dz * t;
      const gy = M.ridgeHeight ? M.ridgeHeight(x, z) : 0;
      const H = top - gy;
      const g = group(zoneC, x, gy, z, ry);
      box(g, 6.4, 4.0, 6.4, CONCRETE, 0, -.8, 0);              // 기단(산허리에서는 경사면에 묻히도록 깊게)
      const bw = 2.35, tw = .95, y0 = .9, y1 = H - 1.4;
      const leg = (sx, sz, y) => { const w = bw + (tw - bw) * (y - y0) / (y1 - y0); return [sx * w, y, sz * w]; };
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(g, leg(sx, sz, y0), leg(sx, sz, y1), .2, STEEL, 6);
      const rings = Math.max(3, Math.round(H / 9));
      for (let r = 1; r <= rings; r++) {
        const y = y0 + (y1 - y0) * r / rings;
        const c0 = leg(-1, -1, y), c1 = leg(1, -1, y), c2 = leg(1, 1, y), c3 = leg(-1, 1, y);
        beam(g, c0, c1, .11, NAVY, 5); beam(g, c1, c2, .11, NAVY, 5); beam(g, c2, c3, .11, NAVY, 5); beam(g, c3, c0, .11, NAVY, 5);
      }
      for (let r = 0; r < rings; r++) {
        const ya = y0 + (y1 - y0) * r / rings, yb = y0 + (y1 - y0) * (r + 1) / rings;
        beam(g, leg(-1, -1, ya), leg(1, -1, yb), .09, STEEL, 5);
        beam(g, leg(1, -1, ya), leg(-1, -1, yb), .09, STEEL, 5);
        beam(g, leg(1, 1, ya), leg(-1, 1, yb), .09, STEEL, 5);
        beam(g, leg(-1, 1, ya), leg(1, 1, yb), .09, STEEL, 5);
      }
      box(g, 7.2, .5, 1.1, NAVY, 0, H - .55, 0);               // 꼭대기 가로 보
      box(g, 1.2, .46, 1.2, GOLD, 0, H - .3, 0);
      for (const lane of [-1, 1]) for (const sz of [-2.2, -.75, .75, 2.2])
        cyl(g, .44, .44, .3, 0x9aa4aa, lane * R.GONDOLA_LANE, H - .36, sz, { rz: Math.PI / 2, seg: 10 });   // sheave 4개 × 2줄
    }
    // ④ 케이블 두 줄 — 승강장 불휠 사이를 궤도 높이 곡선 그대로 따라간다.
    for (const lane of [-1, 1]) {
      const pts = [];
      const N = 260;
      for (let i = 0; i <= N; i++) {
        const t = G_T0 + (G_T1 - G_T0) * i / N;
        pts.push(new V(a[0] + dx * t + nx * lane * R.GONDOLA_LANE, gondolaY(t), a[1] + dz * t + nz * lane * R.GONDOLA_LANE));
      }
      const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 280, .22, 4, false), M.mat(0x1f2933, { rough: .6, metal: .4 }));
      tube.castShadow = false; tube.receiveShadow = false; zoneC.add(tube);
    }
  }

  // ── 공용 막대 빔(좌표 두 점 사이) ─────────────────────────────────────────────
  function strut(g, p0, p1, w, color) {
    const d = new V(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const m = box(g, w, w, d.length(), color, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
    m.quaternion.setFromUnitVectors(new V(0, 0, 1), d.normalize());
    return m;
  }
  // ── 여러 지오메트리를 한 메시로 합치기(반투명 유리 포드·복도용 — bakeStatic 은 투명을 못 합친다) ──
  function mergedNonIndexed(parts) {
    let total = 0; const gs = [];
    for (const [geo, mat4] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (mat4) g.applyMatrix4(mat4);
      gs.push(g); total += g.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    let o = 0;
    for (const g of gs) {
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        pos[o] = p.getX(i); pos[o + 1] = p.getY(i); pos[o + 2] = p.getZ(i);
        nor[o] = n.getX(i); nor[o + 1] = n.getY(i); nor[o + 2] = n.getZ(i);
        o += 3;
      }
      g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.computeBoundingSphere();
    return out;
  }

  // ── v5.9.9 🚀 스타쉽(상단) & 슈퍼헤비(부스터) — 스테인리스 실버 동체·검정 열보호 타일·날개·격자 날개 ──
  //  로컬 y=0 = 엔진 끝. 스타쉽은 귀여운 얼굴 창이 +z(관람객 쪽), 검정 타일은 −z.
  const STAIN = 0xbfc9d4, TILE = 0x262d35, ENG = 0x39424c;
  function makeBooster() {
    const b = group(M.actors, 0, 0, 0, 0);
    for (const [ex, ez] of [[0, 0], [-1.05, .55], [1.05, .55], [-.55, -1.05], [.55, -1.05]]) cyl(b, .32, .62, 2.2, ENG, ex, 1.15, ez, { seg: 10 });
    cyl(b, 2.3, 2.3, 2.6, 0x9aa5b0, 0, 3.1, 0, { seg: 18 });
    cyl(b, 2.2, 2.2, 29.5, STAIN, 0, 19.15, 0, { seg: 20 });
    for (const y of [8, 15, 22, 29]) cyl(b, 2.26, 2.26, .28, 0xdfe6ec, 0, y, 0, { seg: 20, shadow: false });
    cyl(b, 2.3, 2.3, 3.8, TILE, 0, 35.9, 0, { seg: 20 });               // 검정 인터스테이지
    // 격자 날개 4장 — 그룹으로 따로 두어 분리 뒤 부채꼴로 펼친다
    const fins = [];
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4 + Math.PI / 4;
      const fg = group(b, Math.sin(a) * 2.12, 33.1, Math.cos(a) * 2.12, a);
      box(fg, 1.9, 1.5, .16, 0x4c5660, 0, 0, .95);
      box(fg, .26, 1.5, 1.7, 0x39434d, -.6, 0, .95);
      box(fg, .26, 1.5, 1.7, 0x39434d, .6, 0, .95);
      box(fg, 1.9, .24, 1.7, 0x39434d, 0, .32, .95);
      M.bakeRig(fg, []); M.noShadowCast(fg);
      fg.userData.rest = a;
      fins.push(fg);
    }
    box(b, .9, .24, .1, 0xf3c24e, 0, 12, 2.22, { shadow: false });          // 노란 마커
    M.bakeRig(b, []);
    M.noShadowCast(b);
    b.userData.blob = M.blobShadow(b, 8.5, 8.5, .06);
    b.userData.fins = fins;
    M.actors.add(b);
    return b;
  }
  function makeShip() {
    const s = group(M.actors, 0, 0, 0, 0);
    for (const [ex, ez] of [[0, 0], [-1.0, .5], [1.0, .5]]) cyl(s, .36, .66, 1.9, ENG, ex, 1.0, ez, { seg: 10 });
    cyl(s, 2.3, 2.3, 1.9, 0x8f9aa6, 0, 2.9, 0, { seg: 18 });
    cyl(s, 2.2, 2.2, 21.4, STAIN, 0, 14.3, 0, { seg: 20 });
    cyl(s, 2.26, 2.26, .3, 0xdfe6ec, 0, 9, 0, { seg: 20, shadow: false });
    cyl(s, 2.26, 2.26, .3, 0xdfe6ec, 0, 19.5, 0, { seg: 20, shadow: false });
    // 검정 열보호 타일 스트립 — 뒤쪽(−z) 면, 타일 줄 사이가 살짝 보이게
    for (let i = 0; i < 9; i++) box(s, 2.3, 1.92, .16, TILE, 0, 5.35 + i * 2.16, -2.13, { shadow: false });
    // 뾰족한 원뿔 노즈 + 위쪽 타일
    M.cone(s, 2.2, 8.6, STAIN, 0, 29.3, 0, { seg: 20 });
    for (let i = 0; i < 4; i++) { const r = 2.2 * (1 - (i + .7) / 5.4); box(s, r * .92, 1.72, .14, TILE, 0, 26.05 + i * 1.95, -r * .94, { shadow: false }); }
    cyl(s, .26, .32, .7, ENG, 0, 33.7, 0, { seg: 8 });
    // 뒷날개 2 · 앞날개 2 (±x)
    for (const sx of [-1, 1]) {
      box(s, .34, 4.7, 3.3, STAIN, sx * 2.85, 6.4, .2);
      box(s, .36, 1.6, 2.1, TILE, sx * 3.52, 4.2, .2, { shadow: false });
      box(s, .3, 3.7, 2.3, STAIN, sx * 2.36, 24.2, .2);
      box(s, .32, 1.2, 1.5, TILE, sx * 2.36, 22.55, .2, { shadow: false });
    }
    // 귀여운 얼굴 창 — +z (관람객·마을 쪽)
    box(s, 1.5, 1.5, .14, 0xffe7a4, 0, 15.8, 2.2, { shadow: false });
    box(s, .34, .42, .1, ENG, -.32, 15.95, 2.28, { shadow: false });
    box(s, .34, .42, .1, ENG, .32, 15.95, 2.28, { shadow: false });
    box(s, .8, .16, .1, ENG, 0, 15.35, 2.28, { shadow: false });
    box(s, .52, 1.15, .1, 0xf3c24e, 0, 12.3, 2.22, { shadow: false });
    M.bakeRig(s, []);
    M.noShadowCast(s);
    s.userData.blob = M.blobShadow(s, 8.0, 8.0, .05);
    M.actors.add(s);
    return s;
  }
  let flameMatO = null, flameMatC = null;
  function buildFlame(parent) {
    if (!flameMatO) {
      flameMatO = new T.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .92, depthWrite: false });
      flameMatC = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: .95, depthWrite: false });
    }
    const fg = group(parent, 0, 0, 0, 0);
    const outer = new T.Mesh(M.coneGeo(2.0, 14, 12), flameMatO);
    outer.rotation.x = Math.PI; outer.position.y = -7.2;
    const core = new T.Mesh(M.coneGeo(1.05, 9, 10), flameMatC);
    core.rotation.x = Math.PI; core.position.y = -4.6;
    outer.castShadow = false; core.castShadow = false;
    outer.renderOrder = 8; core.renderOrder = 8;
    fg.add(outer); fg.add(core);
    fg.visible = false;
    return { fg: fg, outer: outer, core: core };
  }

  // ── v5.9.9 🏗️ 메카질라 캐치 타워(정적) — 발사대 옆 강철 격자 타워 · 크레인 · 피뢰침 ─────────────
  //  젓가락 팔 2개와 캐리지는 makeMechazilla() 가 움직이는 그룹으로 따로 만든다.
  function buildMechazillaTower(zone) {
    const [tx, tz] = R.TOWER, H = 86, h3 = 3.1;
    const ST = 0x7b8794, ST2 = 0x95a1ad, DKM = 0x4b5560;
    box(zone, 10.8, 1.3, 10.8, 0xb7b0a2, tx, .65, tz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(zone, .78, H, .78, ST, tx + sx * h3, H / 2 + 1.3, tz + sz * h3);
    box(zone, 2.0, 2.0, 2.0, ST2, tx, 1.1, tz);
    const corner = (y) => [[tx - h3, y, tz - h3], [tx + h3, y, tz - h3], [tx + h3, y, tz + h3], [tx - h3, y, tz + h3]];
    for (let y = 8.2; y + 7.2 <= H + 1.5; y += 7.2) {
      for (const s of [-1, 1]) {
        box(zone, h3 * 2 + .5, .42, .34, ST, tx, y, tz + s * h3);
        box(zone, .34, .42, h3 * 2 + .5, ST, tx + s * h3, y, tz);
      }
      const a0 = corner(y), a1 = corner(y + 7.2);
      for (let f = 0; f < 4; f++) {
        const b0 = a0[f], b1 = a0[(f + 1) % 4], c0 = a1[f], c1 = a1[(f + 1) % 4];
        strut(zone, b0, c1, .24, ST2); strut(zone, b1, c0, .24, ST2);
      }
    }
    box(zone, 8.4, .8, 8.4, DKM, tx, H + 1.9, tz);
    box(zone, 6.8, .4, 6.8, ST2, tx, H + 2.5, tz);
    box(zone, 1.4, 9, 1.4, ST, tx, H + 7.0, tz);
    box(zone, 12.5, .55, .7, ST, tx - 4.2, H + 10.4, tz);
    cyl(zone, .12, .2, 7, ST2, tx + 1.4, H + 14.6, tz, { seg: 6 });
    box(zone, .9, .5, .9, 0xf3c24e, tx, H + 15.6, tz);
    for (const y of [24, 48, 72]) box(zone, 7.4, .32, 7.4, DKM, tx, y, tz);
    for (const s of [-1, 1]) for (const q of [-1, 1]) box(zone, .22, H, .22, DKM, tx + s * (h3 + .55), H / 2 + 1.3, tz + q * (h3 + .55));
  }
  function makeMechazilla() {
    const [tx, tz] = R.TOWER;
    const dx = R.LAUNCH[0] - tx, dz = R.LAUNCH[1] - tz, L = Math.hypot(dx, dz);
    const nx = dx / L, nz = dz / L, perpx = nz, perpz = -nx, yaw = Math.atan2(nx, nz);
    carriage = group(M.actors, 0, 0, 0, yaw);
    box(carriage, 8.8, 2.8, 1.9, 0x6f7b88, 0, .9, 0);
    box(carriage, 9.4, .55, 2.4, 0x4b5560, 0, 2.6, 0);
    for (const sx of [-1, 1]) {
      box(carriage, 1.2, 1.4, 2.8, 0x4b5560, sx * 3.5, 1.0, .95);
      box(carriage, .5, .5, .5, 0xf3c24e, sx * 2.8, 1.95, 1.25);
    }
    M.bakeRig(carriage, []); M.noShadowCast(carriage);
    M.actors.add(carriage);
    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? 1 : -1;
      const piv = group(M.actors, 0, 0, 0, yaw);
      const arm = group(piv, 0, 0, 0, 0);
      const AL = R.ARM_LEN;                      // 11.4m — 타워에서 9.85m 지점의 부스터를 감싼다
      box(arm, .95, 1.25, AL, 0x7b8794, 0, 0, AL / 2);
      for (const sy of [-1, 1]) box(arm, .24, .24, AL, 0x919daa, 0, sy * .78, AL / 2);
      for (const sx of [-1, 1]) box(arm, .2, .2, AL, 0x919daa, sx * .55, 0, AL / 2);
      for (let k = 0; k < 4; k++) {
        const zz = 2.3 + k * 2.7;
        box(arm, .18, 1.6, .18, 0x919daa, 0, 0, zz);
        box(arm, 1.05, .2, .2, 0x919daa, 0, 0, zz);
      }
      box(arm, .5, 1.7, 4.2, 0x262d35, -sgn * .62, 0, 6.6);
      box(arm, .3, .95, 4.5, 0xf3c24e, -sgn * .67, 0, 6.6, { shadow: false });
      M.bakeRig(arm, []); M.noShadowCast(arm);
      arms.push({ piv: piv, arm: arm, sgn: sgn, nx: nx, nz: nz, px: perpx, pz: perpz, tx: tx, tz: tz });
    }
  }
  // ── v5.9.17 🛸 에코 헥사 스카이 시티 — 우주 마을 10배 확장 (중앙 대돔 + 방사형 6윙 + 유리 스카이 튜브) ──
  //   · 중앙 유리 대돔(반지름 96m · 높이 69m) + 방사형 6개 위성 윙(반지름 44m · 중심 거리 225m · 60° 간격) + 유리 스카이 튜브 6
  //     → 전체 지름 약 640m (v5.9.12 의 약 200m → 면적 약 10배) · 윙마다 5가지 우주 활동 + 주거 가든
  //   · 정적인 조각은 전부 zoneH → M.bakeStatic(추가 그리기 호출 0) · 투명 유리는 한 메시로 합침(1콜)
  //   · 움직이는 연출(EVA · 호텔 손님 · 왕복 셔틀 · 천문대 접시 · 관측 비콘 · 송전 빔 · 라벨)은 spaceDyn 그룹 하나
  //     — 우주 마을 근처(고도 420m+ · 거리 3,200m 안)에서만 visible (기본 마을 시점 0콜)
  const HAB_C = Math.cos(HAB_YAW), HAB_S = Math.sin(HAB_YAW);
  /** 거주지 로컬(+X 접선 · +Y 위 · +Z 도킹 쪽) → 세계 좌표. */
  function habWorld(lx, ly, lz) { return [HAB[0] + lx * HAB_C + lz * HAB_S, HAB[1] + ly, HAB[2] - lx * HAB_S + lz * HAB_C]; }
  const HAB_GLASS = 0xa8e0f2;
  const HAB_WH = 0xe6ecf1, HAB_WH2 = 0xd3dbe3, HAB_BLU = 0x4f9bc9, HAB_DEEP = 0x2b4a72, HAB_GRN = 0x7fbd55;
  const HAB_HCOL = [0x4f9bc9, 0x1aa59a, 0xf28b5b, 0x9b8ce0, 0xec96b2, 0xf3c24e];
  const HAB_TUBE_Y = 4.0, HAB_TUBE_R = 5.2, HAB_TUBE_R0 = 100, HAB_TUBE_R1 = WING_R - WING_DOME_R + 3;
  const HAB_TUBE_MID = (HAB_TUBE_R0 + HAB_TUBE_R1) / 2, HAB_TUBE_LEN = HAB_TUBE_R1 - HAB_TUBE_R0;
  let habGlowGeo = null;

  function buildHabitat(zoneH) {
    const g = group(zoneH, HAB[0], HAB[1], HAB[2], HAB_YAW);        // 로컬 +Z = 도킹 베이(발사대 방향)
    const WH = HAB_WH, WH2 = HAB_WH2, BLU = HAB_BLU, DEEP = HAB_DEEP, GRN = HAB_GRN, HCOL = HAB_HCOL;
    const seed = [11]; const rnd = () => { seed[0] = (seed[0] * 16807) % 2147483647; return seed[0] / 2147483647; };
    const glassParts = [];                                          // 투명 유리 전부 → 마지막에 한 메시로
    const ledP = M.mat(0x9a63ff, { emissive: 0x8e4dff, emissiveIntensity: 1.15, rough: .4 });
    const ledW = M.mat(0xfff3d2, { emissive: 0xfff0b8, emissiveIntensity: 1.0, rough: .4 });
    const emWarm = M.mat(0xffd28a, { emissive: 0xffa94d, emissiveIntensity: .9, rough: .5 });
    const emCyan = M.mat(0x8fe9ff, { emissive: 0x39c7ff, emissiveIntensity: 1.0, rough: .4 });
    const emRed = M.mat(0xff6b5a, { emissive: 0xff3d2a, emissiveIntensity: 1.0, rough: .4 });

    // ① 중앙 대돔 기단 — 흰 원형 링 + 파란 띠 + 초록 잔디 원판 (반지름 96m · 높이 69m)
    cyl(g, HAB_PLAT_R - 2, HAB_PLAT_R + 2.2, 6.2, WH, 0, -3.1, 0, { seg: 64 });
    cyl(g, HAB_PLAT_R - 5.4, HAB_PLAT_R - 5.4, .7, WH2, 0, .15, 0, { seg: 64 });
    const band = new T.Mesh(new T.TorusGeometry(HAB_PLAT_R - .6, .8, 6, 72), M.mat(BLU, { rough: .5 }));
    band.rotation.x = Math.PI / 2; band.position.y = -.6; band.castShadow = false; g.add(band);
    cyl(g, HAB_DOME_R - .8, HAB_DOME_R - .8, .36, GRN, 0, .5, 0, { seg: 56 });
    // 중앙 분수 광장 + 연못 3
    cyl(g, 22, 22, .3, 0xece5d2, 0, .74, 0, { seg: 34 });
    const fnt = new T.Mesh(new T.TorusGeometry(22, .45, 6, 44), M.mat(0xf4f7fa, { rough: .7 }));
    fnt.rotation.x = Math.PI / 2; fnt.position.y = .95; fnt.castShadow = false; g.add(fnt);
    cyl(g, 10, 10, .26, 0x5fc9e8, 0, .82, 0, { seg: 26 });
    cyl(g, 2.2, 3.0, 3.4, 0xf4f7fa, 0, 2.6, 0, { seg: 12 });
    M.sph(g, 1.4, 0x8fe3ff, 0, 4.6, 0, { wseg: 10, hseg: 6 });
    const pond = cyl(g, 17, 17, .26, 0x5fc9e8, 30, .74, 26, { seg: 30 }); pond.scale.z = .78;
    cyl(g, 9, 9, .26, 0x5fc9e8, -36, .74, -22, { seg: 22 });
    const pond3 = cyl(g, 12, 12, .26, 0x5fc9e8, 8, .74, -46, { seg: 26 }); pond3.scale.x = 1.3;
    // 환상 산책로 2줄
    (function paths() {
      const ring = [], ring2 = [];
      for (let i = 0; i < 64; i++) { const a = i * tau / 64; ring.push([Math.sin(a) * 64, Math.cos(a) * 64]); }
      for (let i = 0; i < 48; i++) { const a = i * tau / 48; ring2.push([Math.sin(a) * 33, Math.cos(a) * 33]); }
      M.ribbon(g, ring, 1.9, .72, 0xf0ead8, { closed: true, rough: .95 });
      M.ribbon(g, ring2, 1.5, .74, 0xf0ead8, { closed: true, rough: .95 });
    })();
    // 미니 캡슐 하우스 16채 — 고리 2줄 (r 49 · r 80)
    const housePos = [];
    for (let i = 0; i < 16; i++) {
      const a = i * tau / 16 + (i < 8 ? .2 : .52), r = i < 8 ? 49 : 80;
      const hx = Math.sin(a) * r, hz = Math.cos(a) * r;
      housePos.push([hx, hz]);
      rbox(g, 11.5, 5.6, 8.4, 2.2, WH, hx, 3.6, hz, { ry: a });
      box(g, 8.6, .7, 6.2, HCOL[i % 6], hx, 6.8, hz, { ry: a });
      box(g, 2.4, 2.9, .22, 0x1d3c58, hx + Math.sin(a) * 4.15, 2.9, hz + Math.cos(a) * 4.15, { ry: a });
      M.sph(g, 1.3, HCOL[i % 6], hx, 7.6, hz, { wseg: 8, hseg: 5 });
    }
    // 미니 나무 46 — 연못·집·광장을 피해
    let tn = 0;
    for (let i = 0; i < 220 && tn < 46; i++) {
      const a = rnd() * tau, r = 26 + rnd() * 62, tx = Math.sin(a) * r, tz = Math.cos(a) * r;
      if (Math.hypot(tx, tz) < 26) continue;
      if (Math.hypot(tx - 30, (tz - 26) * 1.25) < 18.5 || Math.hypot(tx + 36, tz + 22) < 10.5 || Math.hypot(tx - 8, (tz + 46) * .78) < 16) continue;
      let bad = false;
      for (const hp of housePos) if (Math.hypot(tx - hp[0], tz - hp[1]) < 9.5) { bad = true; break; }
      if (bad) continue;
      cyl(g, .5, .72, 3.6, 0x7a5334, tx, 2.6, tz, { seg: 6 });
      M.sph(g, 2.9 + rnd() * 1.3, i % 2 ? 0x5fae5a : 0x4f9c52, tx, 6.6 + rnd() * 1.6, tz, { wseg: 8, hseg: 5 });
      tn++;
    }
    // 미니 로봇 24
    for (let i = 0; i < 24; i++) {
      const a = i * tau / 24 + .5, r = 16 + (i % 5) * 14 + (i % 3) * 2, rx = Math.sin(a) * r, rz = Math.cos(a) * r;
      if (Math.hypot(rx, rz) < 25) continue;
      cyl(g, .75, .95, 2.0, WH, rx, 1.8, rz, { seg: 8 });
      M.sph(g, .82, 0xe8eef2, rx, 3.2, rz, { wseg: 8, hseg: 6 });
      M.sph(g, .26, HCOL[i % 6], rx, 3.36, rz + .66, { wseg: 6, hseg: 4, shadow: false });
    }
    // ② 중앙 유리 대돔 — 반지름 96m 반구(높이 69m) + 흰 갈비 24 + 가로 고리 6 + 꼭대기 큐폴라
    const domeGeo = new T.SphereGeometry(HAB_DOME_R, 44, 22, 0, tau, 0, Math.PI / 2);
    const dm0 = new T.Matrix4().makeScale(1, .72, 1); dm0.setPosition(0, .4, 0);
    glassParts.push([domeGeo, dm0]);
    const ribGeo = new T.TorusGeometry(HAB_DOME_R + .35, .44, 5, 16, Math.PI / 2);
    const ribMat = M.mat(0xedf1f5, { rough: .7 });
    for (let i = 0; i < 24; i++) {
      const rib = new T.Mesh(ribGeo, ribMat);
      rib.rotation.y = i * tau / 24; rib.position.y = .4; rib.scale.y = .72; rib.castShadow = false; g.add(rib);
    }
    const ringGeo = new T.TorusGeometry(1, .055, 5, 64);
    for (const f of [.22, .40, .56, .70, .82, .91]) {
      const rr = HAB_DOME_R * Math.cos(Math.asin(f)) + .35, ty = .4 + HAB_DOME_R * .72 * f;
      const ring = new T.Mesh(ringGeo, ribMat);
      ring.rotation.x = Math.PI / 2; ring.scale.set(rr, rr, 1); ring.position.y = ty; ring.castShadow = false; g.add(ring);
    }
    cyl(g, 8.2, 10.4, 3.0, WH, 0, DOME_TOP + 1.2, 0, { seg: 24 });
    const capGeo = new T.SphereGeometry(7.8, 20, 10, 0, tau, 0, Math.PI / 2);
    const dc0 = new T.Matrix4().makeScale(1, .72, 1); dc0.setPosition(0, DOME_TOP + 2.5, 0);
    glassParts.push([capGeo, dc0]);
    cyl(g, .3, .42, 9.5, 0xf3c24e, 0, DOME_TOP + 8.6, 0, { seg: 8 });
    M.sph(g, .8, 0xf3c24e, 0, DOME_TOP + 14.0, 0, { wseg: 8, hseg: 5 });

    // ③ 방사형 6개 위성 윙 — 공통 기단·유리 돔·스카이 튜브 + 윙별 활동 내용
    const wingDomeGeo = new T.SphereGeometry(WING_DOME_R, 22, 11, 0, tau, 0, Math.PI / 2);
    const wingCapGeo = new T.SphereGeometry(7.4, 16, 8, 0, tau, 0, Math.PI / 2);
    const wRibGeo = new T.TorusGeometry(WING_DOME_R + .3, .34, 5, 12, Math.PI / 2);
    const wRingGeo = new T.TorusGeometry(1, .05, 5, 44);
    const wRibMat = M.mat(0xedf1f5, { rough: .7 });
    const tubeGeo = new T.CylinderGeometry(HAB_TUBE_R, HAB_TUBE_R, HAB_TUBE_LEN, 14, 1, true);
    const tubeRibGeo = new T.TorusGeometry(HAB_TUBE_R + .5, .34, 5, 12, Math.PI);
    function partM(a, px, pz, lx, ly, lz, sx, sy, sz) {
      const A = new T.Matrix4().makeRotationY(a); A.setPosition(px, 0, pz);
      const B = new T.Matrix4().makeScale(sx, sy, sz); B.setPosition(lx, ly, lz);
      return A.multiply(B);
    }

    // ④ 윙별 활동 내용 ---------------------------------------------------------
    function wingFarm(wg) {
      cyl(wg, WING_DOME_R - 1.2, WING_DOME_R - 1.2, .34, 0xd7f0e0, 0, .44, 0, { seg: 30 });
      // 물탱크 타워(뒤쪽 −Z) — 흰 원통 + 파란 띠 + 물방울 돔
      cyl(wg, 5.4, 6.4, 15, WH, 0, 8.2, -22, { seg: 18 });
      cyl(wg, 6.0, 6.0, 2.2, 0x53a8d8, 0, 12.4, -22, { seg: 18 });
      M.sph(wg, 3.6, 0x5fc9e8, 0, 18.6, -22, { wseg: 16, hseg: 8, sy: 1.12 });
      cyl(wg, .5, .5, 2.6, WH2, 0, 16.9, -22, { seg: 8 });
      // 층층 재배 선반 4동 — 5단 · 작물 + 보라/흰 LED 생장등
      for (let r = 0; r < 4; r++) {
        const rx0 = -23.4 + r * 15.6;
        for (const sz of [-1, 1]) for (const sx of [-1, 1]) box(wg, .42, 12.4, .42, 0xf4f7fa, rx0 + sx * 2.7, 6.6, sz * 13.6);
        for (let t = 0; t < 5; t++) {
          const ty = 1.15 + t * 2.35;
          box(wg, 6.0, .26, 28.0, 0xf4f7fa, rx0, ty, 0);
          box(wg, 5.2, .7, 27.0, t % 2 ? 0x59b85a : 0x49a153, rx0, ty + .5, 0);
          box(wg, 1.1, .22, 26.6, null, rx0 - 1.45, ty + 1.9, 0, { material: ledP, shadow: false });
          box(wg, 1.1, .22, 26.6, null, rx0 + 1.45, ty + 1.9, 0, { material: ledW, shadow: false });
        }
        box(wg, .4, .4, 30, 0x6fb7e6, rx0 + 2.9, .85, -1, { shadow: false });
      }
      box(wg, 46, .5, .5, 0x6fb7e6, 0, .85, -15.5, { shadow: false });
      for (let k = 0; k < 4; k++) box(wg, .5, .5, 4.0, 0x6fb7e6, -23.4 + k * 15.6 + 2.9, .85, -13.5, { shadow: false });
      // 옆 수조 2개
      for (const [tx, tz] of [[-27, 24], [27, 24]]) {
        cyl(wg, 4.4, 4.6, 3.0, WH, tx, 1.9, tz, { seg: 14 });
        cyl(wg, 3.8, 3.8, .3, 0x5fc9e8, tx, 3.5, tz, { seg: 14 });
      }
      // 수확 작물 상자 4
      for (let k = 0; k < 4; k++) box(wg, 3.6, 1.6, 3.0, HCOL[k], -6 + (k % 2) * 10, 1.2, 22 + Math.floor(k / 2) * 5.0, { ry: k * .3 });
    }

    function wingSolar(wg) {
      cyl(wg, WING_DOME_R - 1.2, WING_DOME_R - 1.2, .34, 0xd9e0e6, 0, .44, 0, { seg: 30 });
      // 태양광 관제 허브 — 흰 원통 + 파란 띠 + 금빛 링 + 발광 꼭대기
      cyl(wg, 13.5, 15.5, 11.0, WH, 0, 5.8, 0, { seg: 24 });
      cyl(wg, 14.0, 14.0, 1.6, BLU, 0, 9.4, 0, { seg: 24 });
      const hr = new T.Mesh(new T.TorusGeometry(13.9, .5, 6, 34), M.mat(0xf3c24e, { rough: .5, metal: .3 }));
      hr.rotation.x = Math.PI / 2; hr.position.y = 11.0; hr.castShadow = false; wg.add(hr);
      cyl(wg, 8.4, 10.6, 2.4, WH, 0, 12.1, 0, { seg: 22 });
      M.sph(wg, 2.8, null, 0, 14.6, 0, { wseg: 14, hseg: 8, sy: .8, material: emCyan });
      // 변전 설비 4
      for (const [bx, bz] of [[-21, -13], [21, -13], [-21, 13], [21, 13]]) {
        rbox(wg, 5.6, 3.4, 4.2, .7, 0xeef2f5, bx, 2.0, bz, { ry: bx * .02 });
        box(wg, 4.0, .4, .5, 0xf3c24e, bx, 3.6, bz);
        cyl(wg, .24, .3, 2.2, 0x8e9aa6, bx + 1.4, 4.6, bz - 1.0, { seg: 6 });
      }
      // ★ 거대 태양광 어레이 4쌍 — 바깥(+Z) 96m 트러스 + 좌우 패널 8장 (폭 64m)
      box(wg, 1.5, 1.5, 80, 0x7c8794, 0, 3.6, 56);
      for (let z = 18; z <= 94; z += 7.6) {
        box(wg, 9.8, .5, .5, 0x919daa, 0, 3.6, z);
        if (z < 92) strut(wg, [-4.7, 3.6, z], [4.7, 3.6, z + 3.8], .22, 0x919daa);
      }
      for (let k = 0; k < 4; k++) {
        const pz = 26 + k * 20;                 // 26 · 46 · 66 · 86
        for (const s of [-1, 1]) {
          const pg = group(wg, s * 4.6, 3.6, pz, 0);
          pg.rotation.z = -s * .22;
          const pw = 26, pl = 15.4, cx0 = s * (pw / 2 + 1.0);
          box(pg, pw, .55, pl, DEEP, cx0, 0, 0);
          for (const gx of [-10, -5, 0, 5, 10]) box(pg, .28, .14, pl - .3, 0x9fc9ea, cx0 + gx, .34, 0, { shadow: false });
          for (const gz of [-5.2, -1.7, 1.7, 5.2]) box(pg, pw - .4, .14, .28, 0x9fc9ea, cx0, .34, gz, { shadow: false });
          box(pg, 2.8, .9, 2.8, 0xf3c24e, s * 1.3, 0, 0);
          box(pg, .6, .6, pl, 0x9aa5ae, s * 2.0, 0, 0);
        }
      }
      box(wg, 9.0, 1.4, 1.4, 0xf3c24e, 0, 3.6, 97);
      M.sph(wg, .7, null, 0, 5.6, 97, { wseg: 8, hseg: 5, material: emRed });
    }

    function wingGarden(wg) {
      cyl(wg, WING_DOME_R - 1.0, WING_DOME_R - 1.0, .34, GRN, 0, .44, 0, { seg: 30 });
      const gp = cyl(wg, 11, 11, .24, 0x5fc9e8, 7, .72, 12, { seg: 24 }); gp.scale.z = .78;
      const ring = [];
      for (let i = 0; i < 40; i++) { const a = i * tau / 40; ring.push([Math.sin(a) * 30, Math.cos(a) * 30]); }
      M.ribbon(wg, ring, 1.5, .72, 0xf0ead8, { closed: true, rough: .95 });
      const hp = [];
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8 + .3, rr = 27 + (i % 2) * 5.5, hx = Math.sin(a) * rr, hz = Math.cos(a) * rr;
        hp.push([hx, hz]);
        rbox(wg, 9.0, 4.6, 6.6, 1.6, WH, hx, 2.9, hz, { ry: a });
        box(wg, 6.6, .6, 4.6, HCOL[i % 6], hx, 5.4, hz, { ry: a });
        box(wg, 1.7, 2.2, .2, 0x1d3c58, hx + Math.sin(a) * 3.35, 2.5, hz + Math.cos(a) * 3.35, { ry: a });
        M.sph(wg, 1.0, HCOL[i % 6], hx, 6.1, hz, { wseg: 7, hseg: 5 });
      }
      let gt = 0;
      for (let i = 0; i < 120 && gt < 14; i++) {
        const a = rnd() * tau, rr = 14 + rnd() * 26, tx = Math.sin(a) * rr, tz = Math.cos(a) * rr;
        if (Math.hypot(tx - 7, (tz - 12) * 1.28) < 12) continue;
        let bad = false;
        for (const q of hp) if (Math.hypot(tx - q[0], tz - q[1]) < 7.5) { bad = true; break; }
        if (bad) continue;
        cyl(wg, .24, .34, 1.9, 0x7a5334, tx, 1.35, tz, { seg: 5 });
        M.sph(wg, 1.5 + rnd() * .7, i % 2 ? 0x5fae5a : 0x4f9c52, tx, 3.6 + rnd() * .8, tz, { wseg: 7, hseg: 5 });
        gt++;
      }
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8 + .7, rr = 13 + (i % 3) * 6, rx = Math.sin(a) * rr, rz = Math.cos(a) * rr;
        if (Math.hypot(rx - 7, (rz - 12) * 1.28) < 10) continue;
        cyl(wg, .5, .64, 1.4, WH, rx, 1.2, rz, { seg: 7 });
        M.sph(wg, .56, 0xe8eef2, rx, 2.25, rz, { wseg: 7, hseg: 5 });
        M.sph(wg, .18, HCOL[i % 6], rx, 2.34, rz + .45, { wseg: 5, hseg: 4, shadow: false });
      }
    }

    function wingHotel(wg) {
      cyl(wg, WING_DOME_R - 1.0, WING_DOME_R - 1.0, .34, 0xcdb188, 0, .44, 0, { seg: 30 });
      // 중앙 로비 코어 — 따뜻한 흰 기둥 + 금빛 발광 띠 4 + 샹들리에 돔
      cyl(wg, 4.0, 5.0, 31, 0xf7edd9, 0, 15.8, 0, { seg: 18 });
      for (const yy of [5.4, 13.4, 21.4, 29.4]) cyl(wg, 5.1, 5.1, .55, null, 0, yy, 0, { seg: 18, material: emWarm });
      M.sph(wg, 6.4, null, 0, 31.6, 0, { wseg: 16, hseg: 8, sy: .42, material: emWarm });
      // 파노라마 3개 층 — 안뜰 링 데크 + 금빛 난간 + 객실 캡슐 6/5/4칸
      const deckY = [9.2, 17.2, 24.2], deckR = [[19, 34], [11.5, 25], [4.4, 15.5]];
      for (let d = 0; d < 3; d++) {
        const rg = new T.RingGeometry(deckR[d][0], deckR[d][1], 44);
        const dm = new T.Mesh(rg, M.mat(0xecd3a3, { rough: .82, side: T.DoubleSide }));
        dm.rotation.x = -Math.PI / 2; dm.position.y = deckY[d]; dm.castShadow = false; dm.receiveShadow = false; wg.add(dm);
        const tr = new T.Mesh(new T.TorusGeometry(deckR[d][1] - .2, .32, 6, 44), emWarm);
        tr.rotation.x = Math.PI / 2; tr.position.y = deckY[d] + .95; tr.castShadow = false; wg.add(tr);
        const n = 6 - d;
        for (let i = 0; i < n; i++) {
          const a = i * tau / n + d * .45, rr = (deckR[d][0] + deckR[d][1]) / 2;
          const cx = Math.sin(a) * rr, cz = Math.cos(a) * rr;
          rbox(wg, 5.8, 3.6, 4.2, 1.1, 0xfff3da, cx, deckY[d] + 1.9, cz, { ry: a });
          box(wg, 4.2, 1.5, .2, 0x8fd0ff, cx + Math.sin(a) * 2.14, deckY[d] + 2.2, cz + Math.cos(a) * 2.14, { ry: a, shadow: false });
          box(wg, 3.8, .36, 3.0, 0xf2a85e, cx, deckY[d] + 3.86, cz, { ry: a });
        }
      }
      // 로비 라운지 — 소파·테이블·샹들리에 6
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + .5, rr = 16, px = Math.sin(a) * rr, pz = Math.cos(a) * rr;
        rbox(wg, 4.0, 1.1, 1.8, .5, 0xbf8f5e, px, 1.35, pz, { ry: a + Math.PI / 2 });
        cyl(wg, 1.1, 1.1, .6, 0xfaf1e2, px * .78, 1.2, pz * .78, { seg: 10 });
        M.sph(wg, .7, null, px * .8, 6.2 + (i % 2) * 1.6, pz * .8, { wseg: 8, hseg: 5, material: emWarm });
      }
      // 현관 포르티코 — 금빛 아치 2기둥 (바깥 +Z)
      for (const sx of [-1, 1]) {
        cyl(wg, .8, 1.0, 8.0, 0xf3c24e, sx * 7.5, 4.4, 38, { seg: 12 });
        M.sph(wg, .8, null, sx * 7.5, 8.8, 38, { wseg: 8, hseg: 5, material: emWarm });
      }
      box(wg, 18, .9, 1.2, 0xf3c24e, 0, 9.2, 38);
    }

    function wingObserv(wg) {
      cyl(wg, WING_DOME_R - 1.0, WING_DOME_R - 1.0, .34, 0x33445a, 0, .44, 0, { seg: 30 });
      // 관제 콘솔 4
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + .4, rr = 26, cx = Math.sin(a) * rr, cz = Math.cos(a) * rr;
        rbox(wg, 6.6, 1.2, 2.6, .35, 0xe8eef4, cx, 1.1, cz, { ry: a });
        box(wg, 5.8, 1.6, .22, 0x9be0ff, cx - Math.sin(a) * .8, 2.3, cz - Math.cos(a) * .8, { ry: a, shadow: false });
        box(wg, 4.8, .5, 1.2, null, cx, 1.85, cz, { ry: a, material: emCyan, shadow: false });
      }
      // 성도(별지도) 홀로그램 원탁 — 청록 원판(발광)
      cyl(wg, 6.8, 7.6, 1.6, 0xdfe7ee, 0, 1.5, 12, { seg: 18 });
      cyl(wg, 5.6, 5.6, .28, null, 0, 2.5, 12, { seg: 18, material: emCyan });
      // 작은 안테나 접시 3
      for (let i = 0; i < 3; i++) {
        const a = i * tau / 3 + 2.2, rr = 33, ax = Math.sin(a) * rr, az = Math.cos(a) * rr;
        cyl(wg, 1.4, 1.9, 3.0, WH, ax, 1.9, az, { seg: 10 });
        const dsh = M.sph(wg, 2.6, 0xf4f7fa, ax, 4.4, az, { wseg: 12, hseg: 7 });
        dsh.scale.set(1, .42, 1); dsh.rotation.x = -.7; dsh.rotation.y = a;
        cyl(wg, .12, .18, 1.6, 0x8e9aa6, ax + Math.sin(a) * 1.2, 5.6, az + Math.cos(a) * 1.2, { seg: 6 });
      }
      // 돔 한가운데 망원경 받침 기둥 (회전 접시는 동적 그룹) — 유리 꼭대기를 뚫고 올라온다
      cyl(wg, 4.6, 6.4, 13, WH, 0, 28.4, 0, { seg: 18 });
      cyl(wg, 5.6, 5.6, 1.3, BLU, 0, 33.4, 0, { seg: 18 });
      const collar = new T.Mesh(new T.TorusGeometry(8.6, .5, 6, 28), M.mat(0xedf1f5, { rough: .7 }));
      collar.rotation.x = Math.PI / 2; collar.position.y = 33.6; collar.castShadow = false; wg.add(collar);
    }

    function wingEva(wg) {
      cyl(wg, WING_DOME_R - 1.0, WING_DOME_R - 1.0, .34, 0x64748a, 0, .44, 0, { seg: 30 });
      // 노란 안전 원 + 중앙 해치 타워
      const hz = new T.Mesh(new T.TorusGeometry(30, .42, 6, 44), M.mat(0xf2c94c, { rough: .6 }));
      hz.rotation.x = Math.PI / 2; hz.position.y = .72; hz.castShadow = false; wg.add(hz);
      cyl(wg, 4.6, 5.6, 8.0, WH, 0, 4.4, -6, { seg: 18 });
      cyl(wg, 5.0, 5.0, 1.4, BLU, 0, 7.6, -6, { seg: 18 });
      box(wg, 2.2, 3.4, .4, 0x2b3b4e, 0, 3.0, -0.6);
      // 화물 컨테이너 5
      for (let i = 0; i < 5; i++) {
        const a = i * tau / 5 + .8, rr = 25, cx = Math.sin(a) * rr, cz = Math.cos(a) * rr;
        box(wg, 5.6, 3.0, 3.2, HCOL[(i + 2) % 6], cx, 2.0, cz, { ry: a });
        box(wg, 5.7, .3, 3.3, 0xf4f7fa, cx, 3.55, cz, { ry: a });
      }
      // 산소 탱크 2
      for (const sx of [-12, 12]) {
        cyl(wg, 2.6, 2.6, 9, 0xf4f7fa, sx, 5.0, -22, { seg: 14 });
        cyl(wg, 2.7, 2.7, 1.2, BLU, sx, 7.6, -22, { seg: 14 });
      }
      // 관제 부스
      rbox(wg, 6.4, 3.6, 4.4, .8, 0xf1f4f6, 20, 2.2, -12, { ry: -.4 });
      box(wg, 5.2, 1.2, .2, 0x8fd0ff, 19.4, 2.6, -9.9, { ry: -.4, shadow: false });
      // ▣ 바깥(+Z) 도킹 항만 게이트 — 유리 돔 바깥으로 뻗은 부두 + 금빛 착륙 원 (왕복 셔틀 2대가 여기서 이착륙)
      box(wg, 14, 1.2, 16, WH2, 0, .5, 56);
      box(wg, 5.2, 1.4, 8, WH, 0, .9, 44);
      cyl(wg, 8.4, 9.2, 1.0, WH, 0, .9, 58, { seg: 22 });
      const gr = new T.Mesh(new T.TorusGeometry(7.6, .34, 6, 30), M.mat(0xf3c24e, { rough: .5, metal: .3 }));
      gr.rotation.x = Math.PI / 2; gr.position.y = 1.45; gr.castShadow = false; wg.add(gr);
      for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .4; box(wg, .9, .5, 1.6, 0xf2c94c, Math.sin(a) * 8.4, 1.7, 58 + Math.cos(a) * 8.4, { ry: a, shadow: false }); }
      for (const sx of [-1, 1]) { cyl(wg, .18, .26, 5.2, 0x8e9aa6, sx * 6.2, 3.4, 62.6, { seg: 6 }); M.sph(wg, .5, null, sx * 6.2, 6.2, 62.6, { wseg: 8, hseg: 5, material: emRed }); }
      for (const sx of [-1, 1]) strut(wg, [sx * 4.2, .9, 47], [sx * 6.6, .9, 64], .35, WH2);
    }

    const WING_CONTENT = { farm: wingFarm, solar: wingSolar, garden: wingGarden, hotel: wingHotel, observ: wingObserv, eva: wingEva };
    for (let wi = 0; wi < WING_DEFS.length; wi++) {
      const W = WING_DEFS[wi], a = W.a * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a);
      const px = dx * WING_R, pz = dz * WING_R;
      const wg = group(g, px, 0, pz, a);      // 윙 로컬 — +Z 바깥(방사형) · +X 접선
      // 공통 기단 (육각 흰 계단 + 파란 띠 + 테두리)
      cyl(wg, WING_PLAT_R - 1.4, WING_PLAT_R + 2.0, 5.0, WH, 0, -2.5, 0, { seg: 6 });
      cyl(wg, WING_PLAT_R - 4.4, WING_PLAT_R - 4.4, .7, WH2, 0, .18, 0, { seg: 6 });
      const wacc = { observ: 0x8fe9ff, solar: 0x2b63b8, garden: 0x62c48e, hotel: 0xf3c24e, farm: 0x5fbf5a, eva: 0xf2c94c }[W.k] || BLU;
      const wband = new T.Mesh(new T.TorusGeometry(WING_PLAT_R - .4, .6, 6, 6), M.mat(wacc, { rough: .5 }));
      wband.rotation.set(Math.PI / 2, 0, Math.PI / 2); wband.position.y = -.6; wband.castShadow = false; wg.add(wband);
      // 공통 유리 돔(반지름 44m) + 꼭대기 큐폴라 (유리는 glassParts 로)
      glassParts.push([wingDomeGeo, partM(a, px, pz, 0, .3, 0, 1, .78, 1)]);
      cyl(wg, 6.8, 8.6, 2.4, WH, 0, WING_TOP + .9, 0, { seg: 18 });
      glassParts.push([wingCapGeo, partM(a, px, pz, 0, WING_TOP + 2.0, 0, 1, .72, 1)]);
      cyl(wg, .16, .24, 5.0, 0xf3c24e, 0, WING_TOP + 6.6, 0, { seg: 8 });
      M.sph(wg, .55, null, 0, WING_TOP + 9.3, 0, { wseg: 8, hseg: 5, material: wi % 2 ? emCyan : emWarm });
      // 흰 갈비 12 + 가로 고리 2
      for (let i = 0; i < 12; i++) {
        const rib = new T.Mesh(wRibGeo, wRibMat);
        rib.rotation.y = a + i * tau / 12; rib.position.set(px, .3, pz); rib.scale.y = .78; rib.castShadow = false; g.add(rib);
      }
      for (const f of [.42, .74]) {
        const rr = WING_DOME_R * Math.cos(Math.asin(f)) + .3, ty = .3 + WING_DOME_R * .78 * f;
        const ring = new T.Mesh(wRingGeo, wRibMat);
        ring.rotation.x = Math.PI / 2; ring.scale.set(rr, rr, 1); ring.position.set(px, ty, pz); ring.castShadow = false; g.add(ring);
      }
      // 스카이 튜브 — 투명 유리 원통 + 흰 바닥·양옆 벽 + 흰 갈비 아치 8
      const tm = new T.Matrix4().makeRotationY(a); tm.multiply(new T.Matrix4().makeRotationX(Math.PI / 2));
      tm.setPosition(dx * HAB_TUBE_MID, HAB_TUBE_Y, dz * HAB_TUBE_MID);
      glassParts.push([tubeGeo, tm]);
      const perpX = Math.cos(a), perpZ = -Math.sin(a);
      box(g, 10.6, 1.8, HAB_TUBE_LEN, WH, dx * HAB_TUBE_MID, -.2, dz * HAB_TUBE_MID, { ry: a });
      for (const s of [-1, 1]) box(g, .55, 2.6, HAB_TUBE_LEN, WH, dx * HAB_TUBE_MID + perpX * s * 5.0, 2.0, dz * HAB_TUBE_MID + perpZ * s * 5.0, { ry: a, shadow: false });
      for (let k = 0; k < 8; k++) {
        const rr = HAB_TUBE_R0 + 4 + k * ((HAB_TUBE_LEN - 8) / 7);
        const tr = new T.Mesh(tubeRibGeo, wRibMat);
        tr.rotation.y = a; tr.position.set(dx * rr, HAB_TUBE_Y, dz * rr); tr.castShadow = false; g.add(tr);
      }
      WING_CONTENT[W.k](wg);
    }

    // ⑤ 아래쪽 선체 + 은은한 추진 링 2개(발광 additive)
    const underM = M.mat(0xa9c6da, { rough: .58, metal: .1, emissive: 0x5b86a3, emissiveIntensity: .55 });
    cyl(g, 58, 22, 16, null, 0, -12.2, 0, { seg: 40, material: underM });
    cyl(g, 22, 8, 8, null, 0, -24.2, 0, { seg: 26, material: underM });
    if (!habGlowGeo) habGlowGeo = new T.TorusGeometry(1, .085, 6, 36);
    const glowMat = new T.MeshBasicMaterial({ color: 0x8fe9ff, transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending });
    for (const rr of [36, 18]) {
      const gl = new T.Mesh(habGlowGeo, glowMat); gl.rotation.x = Math.PI / 2; gl.scale.set(rr, rr, rr * .8); gl.position.y = rr > 25 ? -21.4 : -27.6; gl.castShadow = false; g.add(gl);
    }

    // ⑥ 스타쉽 도킹 베이 — +Z(발사대 쪽) · 반지름 152m 도킹 플랫폼 + 금빛 링 + 클램프 3 + 대돔↔도킹 베이 경사 다리
    const dz0 = HAB_DOCK_R;
    box(g, 8.0, 1.4, 48.6, WH2, 0, -10.0, 127, { rx: 0.327 });
    for (const s of [-1, 1]) box(g, .5, 1.5, 48.6, 0xf4f7fa, s * 4.05, -9.3, 127, { rx: 0.327, shadow: false });
    cyl(g, 17.0, 18.6, 1.4, WH, 0, -18.7, dz0, { seg: 26 });
    for (const [rr, tube] of [[13.4, .42], [7.4, .3]]) {
      const dr = new T.Mesh(new T.TorusGeometry(rr, tube, 6, 34), M.mat(0xf3c24e, { rough: .5, metal: .3 }));
      dr.rotation.x = Math.PI / 2; dr.position.set(0, -17.94, dz0); dr.castShadow = false; g.add(dr);
    }
    for (let i = 0; i < 3; i++) {
      const ca = i * tau / 3 + .5, cx = Math.sin(ca) * 12.4, cz = dz0 + Math.cos(ca) * 12.4;
      box(g, 1.8, 5.4, 1.8, WH2, cx, -15.2, cz, { ry: ca });
      box(g, 2.2, .8, 2.2, 0xf3c24e, cx, -12.4, cz, { ry: ca });
    }
    for (const s of [-1, 1]) strut(g, [s * 4.2, -16.4, 142], [s * 8.8, -17.8, dz0 + 12], .7, WH2);
    // 간판 — 도킹 베이 쪽 기단 위
    M.textPlane(g, ['🛸 에코 헥사 스카이 시티 · 우주 마을 10배'], 54, 0, 2.4, HAB_PLAT_R + 1.2, { color: '#fff', bg: '#123248', px: 84 });

    // ⑦ 투명 유리 전부 한 메시로 — 대돔·큐폴라·윙 돔 6·스카이 튜브 6 (1콜)
    const glassMesh = new T.Mesh(mergedNonIndexed(glassParts), M.mat(HAB_GLASS, { rough: .14, metal: .1, transparent: true, opacity: .30, side: T.DoubleSide }));
    glassMesh.castShadow = false; glassMesh.receiveShadow = false; g.add(glassMesh);
  }

  // ── v5.9.17 ✨ 우주 마을 동적 연출 — EVA 10기 · 호텔 손님 로봇 8기 · 왕복 셔틀 2대 · 회전 천문대 접시 · 관측 비콘 · 송전 빔 ──
  const EVA_N = 10, GUEST_N = 8, SHUTTLE_N = 2, SHUTTLE_CYCLE = 44;
  let spaceDyn = null, evaMesh = null, evaLine = null, guestMesh = null, shuttles = [], spaceLabels = null;
  let dishYaw = null, dishTilt = null, beaconGrp = null, cometGrp = null, cometY0 = 0;
  let solarBeamMats = [], spaceDynLastClk = -1, spaceLabelsOn = true, spaceGuideOn = false;   // 안내 상세는 접어 두고 칩 줄만 — 📖 안내 로 펼친다
  let EVA_F = null, EVA_CY = 1, EVA_SY = 0, GUEST_F = null, GUEST_CY = 1, GUEST_SY = 0;
  let SHUTTLE_DOCK = null, SHUTTLE_GROUND = null, SHUTTLE_P1 = null, SHUTTLE_P2 = null, SHUTTLE_YAW = 0;
  let _seE = null, _seQ = null, _seP = null, _seS = null, _seM = null;

  function initShuttlePoints() {
    if (SHUTTLE_DOCK) return;
    const a = 330 * Math.PI / 180, lx = Math.sin(a) * (WING_R + 58), lz = Math.cos(a) * (WING_R + 58);
    SHUTTLE_DOCK = habWorld(lx, 16, lz);
    SHUTTLE_GROUND = [R.ORBIT_SITE.PAD[0], 170, R.ORBIT_SITE.PAD[1]];
    // 큐빅 베지어 — 도킹 항만 부두 → 전용 궤도 발사장 위 정지(170m). 가로는 한 방향(부두→발사장)으로만 흐른다:
    //  제어점 P1(부두에서 60% 나온 쪽 · 40m 아래) · P2(발사장 위 420m · 40% 당겨 온 쪽). 황세환 님의 '지구↔우주 왕복 셔틀'.
    const gx = SHUTTLE_GROUND[0] - SHUTTLE_DOCK[0], gz = SHUTTLE_GROUND[2] - SHUTTLE_DOCK[2];
    SHUTTLE_P1 = [SHUTTLE_DOCK[0] + gx * .6, SHUTTLE_DOCK[1] - 40, SHUTTLE_DOCK[2] + gz * .6];
    SHUTTLE_P2 = [SHUTTLE_GROUND[0] - gx * .4, SHUTTLE_GROUND[1] + 420, SHUTTLE_GROUND[2] - gz * .4];
    SHUTTLE_YAW = Math.atan2(SHUTTLE_DOCK[0] - SHUTTLE_GROUND[0], SHUTTLE_DOCK[2] - SHUTTLE_GROUND[2]);
  }
  function _cb(u, a, b, c, d) {
    const v = 1 - u;
    return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
  }
  function _cbtan(u, a, b, c, d) {
    const v = 1 - u;
    return 3 * v * v * (b - a) + 6 * v * u * (c - b) + 3 * u * u * (d - c);
  }
  /** 왕복 셔틀 k(0·1)의 자세 — 44초 주기(22초 엇갈림): 도킹 정차 5s → 지구 상공 하강 16s → 정차 3s → 재상승 16s → 정차 4s. */
  function shuttlePose(clk, k) {
    initShuttlePoints();
    const A = 5, D = 16, G = 3, U = 16, t = modulo((clk || 0) + k * (SHUTTLE_CYCLE / 2), SHUTTLE_CYCLE);
    const dk = SHUTTLE_DOCK, gp = SHUTTLE_GROUND;
    if (t < A || t >= A + D + G + U) {
      const bob = 1.3 * Math.sin((clk || 0) * 1.1 + k * 2.3);
      const td = t < A ? t : t - (A + D + G + U);            // 정차 5초 중 앞 2.5초에 180° 돌아 하강 자세로
      return { x: dk[0], y: dk[1] + bob, z: dk[2], yaw: SHUTTLE_YAW + Math.PI * ease(td / 2.5), pitch: 0, thrust: .06, phase: 'dwell' };
    }
    if (t >= A + D && t < A + D + G) {
      return { x: gp[0], y: gp[1] + .6 * Math.sin((clk || 0) * 1.4), z: gp[2], yaw: SHUTTLE_YAW + Math.PI * (1 - ease((t - A - D) / G)), pitch: 0, thrust: .2, phase: 'ground' };
    }
    let u, down;
    if (t < A + D) { u = ease((t - A) / D); down = true; }
    else { u = 1 - ease((t - A - D - G) / U); down = false; }
    const p1 = SHUTTLE_P1, p2 = SHUTTLE_P2;
    const x = _cb(u, dk[0], p1[0], p2[0], gp[0]), y = _cb(u, dk[1], p1[1], p2[1], gp[1]), z = _cb(u, dk[2], p1[2], p2[2], gp[2]);
    const sx = down ? 1 : -1;
    const tx = _cbtan(u, dk[0], p1[0], p2[0], gp[0]) * sx, ty = _cbtan(u, dk[1], p1[1], p2[1], gp[1]) * sx, tz = _cbtan(u, dk[2], p1[2], p2[2], gp[2]) * sx;
    const hor = Math.hypot(tx, tz) || 1e-6;
    return { x: x, y: y, z: z, yaw: Math.atan2(tx, tz), pitch: Math.max(-1.05, Math.min(1.05, Math.atan2(ty, hor))), thrust: down ? .3 : 1, phase: down ? 'descend' : 'ascend' };
  }

  function buildSpaceDyn() {
    if (spaceDyn) return spaceDyn;
    const grp = group(M.actors, 0, 0, 0, 0); grp.visible = false; grp.name = 'spaceDyn';
    spaceDyn = grp;
    _seE = new T.Euler(); _seQ = new T.Quaternion(); _seP = new T.Vector3(); _seS = new T.Vector3(); _seM = new T.Matrix4();
    // 우주복 로봇 템플릿 — 흰 몸통·헬멧·바이저·배낭·가슴등 → 정점 색 1메시 지오메트리 (EVA·호텔 손님 공용)
    (function robotTpl() {
      const tmp = new T.Group();
      box(tmp, .72, .86, .52, 0xf2f5f8, 0, .12, 0, { shadow: false });
      box(tmp, .46, .34, .12, 0xd7e2ea, 0, .16, .30, { shadow: false });
      box(tmp, .12, .12, .06, 0x7fe9ff, 0, .16, .37, { shadow: false });
      M.sph(tmp, .36, 0xf6f8fb, 0, .80, 0, { wseg: 8, hseg: 6, shadow: false });
      box(tmp, .44, .20, .14, 0x1b2c3e, 0, .80, .27, { shadow: false });
      box(tmp, .50, .62, .24, 0xe3ebf1, 0, .16, -.36, { shadow: false });
      box(tmp, .16, .58, .16, 0xeef3f7, -.45, .12, 0, { shadow: false });
      box(tmp, .16, .58, .16, 0xeef3f7, .45, .12, 0, { shadow: false });
      box(tmp, .22, .58, .22, 0xeef3f7, -.17, -.58, 0, { shadow: false });
      box(tmp, .22, .58, .22, 0xeef3f7, .17, -.58, 0, { shadow: false });
      box(tmp, .06, .5, .06, 0xf3c24e, .28, .86, -.38, { shadow: false });
      M.bakeRig(tmp, []);
      let geo = null; tmp.traverse(function (c) { if (c.isMesh && !geo) geo = c.geometry; });
      const suitMat = M.mat(0xffffff, { vertexColors: true, rough: .72, metal: .02 });
      evaMesh = new T.InstancedMesh(geo, suitMat, EVA_N);
      evaMesh.frustumCulled = false; evaMesh.castShadow = false; evaMesh.receiveShadow = false;
      evaMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      grp.add(evaMesh);
      guestMesh = new T.InstancedMesh(geo, suitMat, GUEST_N);
      guestMesh.frustumCulled = false; guestMesh.castShadow = false; guestMesh.receiveShadow = false;
      guestMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      grp.add(guestMesh);
    })();
    // 생명줄 10줄 — 한 LineSegments 로(1콜)
    const lgeo = new T.BufferGeometry();
    const larr = new Float32Array(EVA_N * 6);
    lgeo.setAttribute('position', new T.Float32BufferAttribute(larr, 3));
    evaLine = new T.LineSegments(lgeo, new T.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: .55, depthWrite: false }));
    evaLine.frustumCulled = false; evaLine.castShadow = false; evaLine.renderOrder = 4; evaLine.userData.arr = larr;
    grp.add(evaLine);
    // EVA 프레임(330° 윙) · 호텔 프레임(210° 윙)
    const ea = 330 * Math.PI / 180, ga = 210 * Math.PI / 180;
    EVA_F = habWorld(Math.sin(ea) * WING_R, 0, Math.cos(ea) * WING_R);
    EVA_CY = Math.cos(HAB_YAW + ea); EVA_SY = Math.sin(HAB_YAW + ea);
    GUEST_F = habWorld(Math.sin(ga) * WING_R, 0, Math.cos(ga) * WING_R);
    GUEST_CY = Math.cos(HAB_YAW + ga); GUEST_SY = Math.sin(HAB_YAW + ga);
    // 왕복 셔틀 2대 — 소형 우주 왕복선(흰 동체·파란 띠·날개·꼬리날개·엔진 2) + 가산 불꽃
    initShuttlePoints();
    for (let k = 0; k < SHUTTLE_N; k++) {
      const sg = new T.Group(); sg.rotation.order = 'YXZ';
      cyl(sg, 1.15, 1.35, 8.0, 0xf6f8fa, 0, 0, .8, { rx: Math.PI / 2, seg: 12, shadow: false });
      M.cone(sg, 1.15, 2.8, 0xf6f8fa, 0, 0, 6.2, { rx: Math.PI / 2, seg: 12, shadow: false });
      cyl(sg, 1.36, 1.36, .7, 0x2f7fbf, 0, 0, 1.6, { rx: Math.PI / 2, seg: 12, shadow: false });
      cyl(sg, 1.36, 1.36, .5, 0xf3c24e, 0, 0, -1.6, { rx: Math.PI / 2, seg: 12, shadow: false });
      box(sg, .95, .55, 1.5, 0x1b2c3e, 0, .55, 3.5, { shadow: false });
      box(sg, 6.2, .22, 2.3, 0xeef3f7, 0, -.18, -1.0, { shadow: false });
      for (const s of [-1, 1]) box(sg, .22, 1.5, 1.3, 0x2f7fbf, s * 3.05, .55, -1.4, { shadow: false });
      box(sg, .22, 2.0, 1.6, 0xeef3f7, 0, .95, -2.3, { shadow: false });
      box(sg, 2.2, .2, 1.0, 0xeef3f7, 0, .1, -2.9, { shadow: false });
      for (const s of [-1, 1]) cyl(sg, .5, .62, 1.8, 0x596069, s * .72, -.12, -4.1, { rx: Math.PI / 2, seg: 10, shadow: false });
      M.bakeRig(sg, []);
      const fg = new T.Group(); fg.position.set(0, 0, -4.7); sg.add(fg);
      const fmat = new T.MeshBasicMaterial({ color: 0x9fe2ff, transparent: true, opacity: .7, depthWrite: false, blending: T.AdditiveBlending });
      const fmat2 = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending });
      const fgeo = new T.ConeGeometry(.95, 3.8, 8, 1, true), fgeo2 = new T.ConeGeometry(.45, 2.2, 8, 1, true);
      for (const s of [-1, 1]) {
        const f1 = new T.Mesh(fgeo, fmat); f1.rotation.x = -Math.PI / 2; f1.position.set(s * .72, -.12, 0); fg.add(f1);
        const f2 = new T.Mesh(fgeo2, fmat2); f2.rotation.x = -Math.PI / 2; f2.position.set(s * .72, -.12, 0); fg.add(f2);
      }
      fg.visible = false;
      grp.add(sg);
      shuttles.push({ g: sg, flame: fg, pose: null });
    }
    // 🔭 심우주 천문대 — 회전하는 대형 전파망원경 접시 + 관측 비콘 빔
    (function observDyn() {
      const a = 30 * Math.PI / 180, P = habWorld(Math.sin(a) * WING_R, 0, Math.cos(a) * WING_R);
      const obs = new T.Group(); obs.position.set(P[0], P[1], P[2]); obs.rotation.y = HAB_YAW + a; grp.add(obs);
      dishYaw = new T.Group(); dishYaw.position.set(0, 39.6, 0); obs.add(dishYaw);
      dishTilt = new T.Group(); dishTilt.rotation.x = .72; dishYaw.add(dishTilt);
      const dgeo = new T.SphereGeometry(18, 24, 10, 0, tau, 0, Math.PI * .38);
      dgeo.rotateX(Math.PI); dgeo.translate(0, 6.6, 0);
      const dish = new T.Mesh(dgeo, M.mat(0xf2f6fa, { rough: .5, metal: .2, side: T.DoubleSide }));
      dish.castShadow = false; dish.receiveShadow = false; dishTilt.add(dish);
      const rim = new T.Mesh(new T.TorusGeometry(16.7, .4, 6, 40), M.mat(0xf3c24e, { rough: .5, metal: .3 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = .05; rim.castShadow = false; dishTilt.add(rim);
      for (let i = 0; i < 3; i++) {
        const b = i * tau / 3 + .5;
        strut(dishTilt, [Math.sin(b) * 15.2, .4, Math.cos(b) * 15.2], [0, 9.6, 0], .22, 0x9aa5ae);
      }
      cyl(dishTilt, .9, .5, 2.0, 0xf3c24e, 0, 9.8, 0, { seg: 10, shadow: false });
      M.bakeRig(dishTilt, []);
      beaconGrp = new T.Group(); beaconGrp.position.set(0, 41, 0); obs.add(beaconGrp);
      const blamp = new T.Mesh(new T.SphereGeometry(1.5, 10, 8), new T.MeshBasicMaterial({ color: 0xcbf3ff }));
      blamp.castShadow = false; beaconGrp.add(blamp);
      const bgeo = new T.CylinderGeometry(.35, 4.6, 190, 10, 1, true); bgeo.translate(0, 95, 0);
      const bmat = new T.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: .10, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
      const beam = new T.Mesh(bgeo, bmat); beam.rotation.z = -Math.PI / 2 + .30; beam.castShadow = false; beaconGrp.add(beam);
    })();
    // ☀ 태양광 발전 윙 — 지구로 내리쬐는 송전 빔 2겹(가산)
    (function solarDyn() {
      const a = 90 * Math.PI / 180, P = habWorld(Math.sin(a) * WING_R, 0, Math.cos(a) * WING_R);
      const sol = new T.Group(); sol.position.set(P[0], P[1] - 10, P[2]); sol.rotation.y = HAB_YAW + a; grp.add(sol);
      const g1 = new T.CylinderGeometry(1.2, 7.0, 300, 12, 1, true); g1.translate(0, -150, 0);
      const m1 = new T.MeshBasicMaterial({ color: 0xaef0ff, transparent: true, opacity: .10, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
      const b1 = new T.Mesh(g1, m1); b1.castShadow = false; sol.add(b1);
      const g2 = new T.CylinderGeometry(.35, 2.2, 300, 10, 1, true); g2.translate(0, -150, 0);
      const m2 = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide });
      const b2 = new T.Mesh(g2, m2); b2.castShadow = false; sol.add(b2);
      solarBeamMats = [m1, m2];
    })();
    // ☄ 관측 대상 혜성 — 별밤 위 밝은 머리 + 가산 꼬리
    (function comet() {
      const a = 40 * Math.PI / 180, lx = Math.sin(a) * 494, lz = Math.cos(a) * 494;
      const cp = habWorld(lx, 161, lz);
      cometGrp = new T.Group(); cometGrp.position.set(cp[0], cp[1], cp[2]); cometY0 = cp[1]; grp.add(cometGrp);
      const head = new T.Mesh(new T.SphereGeometry(4.6, 12, 8), new T.MeshBasicMaterial({ color: 0xe6f7ff }));
      head.castShadow = false; cometGrp.add(head);
      const dir = new T.Vector3(cp[0] - HAB[0], cp[1] - HAB[1], cp[2] - HAB[2]).normalize();
      const tail = new T.Mesh(new T.ConeGeometry(6.5, 70, 10, 1, true), new T.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: .22, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
      tail.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      tail.position.copy(dir).multiplyScalar(35); tail.castShadow = false; cometGrp.add(tail);
    })();
    // 🏷 윙 라벨 스프라이트 6 + 중앙 제목 1 (안내 바의 🏷 라벨 버튼으로 켜고 끈다)
    spaceLabels = new T.Group(); grp.add(spaceLabels);
    if (typeof document !== 'undefined' && M.labelSprite) {
      const mk = function (txt, w, lx, ly, lz, px) {
        const sp = M.labelSprite(txt, w, { px: px || 96, bg: 'rgba(8,24,44,0.86)', color: '#eaf7ff', border: 'rgba(120,214,255,0.65)' });
        const wp = habWorld(lx, ly, lz); sp.position.set(wp[0], wp[1], wp[2]);
        spaceLabels.add(sp);
      };
      for (const W of WING_DEFS) {
        const a = W.a * Math.PI / 180;
        mk(W.name, 58, Math.sin(a) * WING_R, WING_TOP + 17, Math.cos(a) * WING_R, 84);
      }
      mk('🛸 에코 헥사 스카이 시티', 92, 0, DOME_TOP + 26, 0, 96);
    }
    return grp;
  }

  function updateSpaceDyn(clk) {
    if (!spaceDyn) buildSpaceDyn();
    if (!spaceDyn) return;
    const cam = M.camera;
    let on = false, inRide = false;
    if (cam) {
      const dx = cam.position.x - HAB[0], dy = cam.position.y - HAB[1], dz = cam.position.z - HAB[2];
      inRide = !!(M.loop && M.loop.active && M.loop.active());
      on = cam.position.y > 420 && (dx * dx + dy * dy + dz * dz) < 3200 * 3200;
    }
    if (spaceDyn.visible !== on) spaceDyn.visible = on;
    // 안내 바 — 우주 마을을 바라보는 무료 궤도 시점(고도 900m+ · 탑승 중 아님)에서만
    updateSpaceHud(on && !inRide && cam && cam.position.y > 900, clk);
    if (!on) return;
    if (clk === spaceDynLastClk) return;
    spaceDynLastClk = clk;
    const eul = _seE, q = _seQ, pv = _seP, sv = _seS, mat = _seM;
    // ① EVA 우주복 로봇 10기 — 330° 윙 바깥을 생명줄에 매달려 떠다닌다
    const larr = evaLine.userData.arr;
    for (let i = 0; i < EVA_N; i++) {
      const ang = (i / (EVA_N - 1) * 200 - 100) * Math.PI / 180;
      const phi = ang + .16 * Math.sin(clk * .13 + i * 1.7);
      const rr = 56 + (i % 4) * 9 + 4.5 * Math.sin(clk * .19 + i * .8);
      const lx = Math.sin(phi) * rr, lz = Math.cos(phi) * rr;
      const ly = 8 + (i % 5) * 5.4 + 3.2 * Math.sin(clk * .25 + i * 2.1);
      const wx = EVA_F[0] + lx * EVA_CY + lz * EVA_SY, wy = EVA_F[1] + ly, wz = EVA_F[2] - lx * EVA_SY + lz * EVA_CY;
      eul.set(.35 * Math.sin(clk * .31 + i), clk * .22 + i * 1.3, .3 * Math.sin(clk * .23 + i * .7));
      q.setFromEuler(eul); pv.set(wx, wy, wz); sv.set(1.45, 1.45, 1.45);
      mat.compose(pv, q, sv); evaMesh.setMatrixAt(i, mat);
      const ax = Math.sin(phi) * 46.5, az = Math.cos(phi) * 46.5;
      larr[i * 6] = EVA_F[0] + ax * EVA_CY + az * EVA_SY; larr[i * 6 + 1] = EVA_F[1] + 1.0; larr[i * 6 + 2] = EVA_F[2] - ax * EVA_SY + az * EVA_CY;
      larr[i * 6 + 3] = wx; larr[i * 6 + 4] = wy; larr[i * 6 + 5] = wz;
    }
    evaMesh.instanceMatrix.needsUpdate = true;
    evaLine.geometry.attributes.position.needsUpdate = true;
    // ② 호텔 손님 로봇 8기 — 무중력 심에서 둥둥
    for (let i = 0; i < GUEST_N; i++) {
      const ga = i * tau / GUEST_N + .4 + clk * .05 * (i % 2 ? 1 : -1);
      const gr = 12 + (i % 3) * 7 + 2.5 * Math.sin(clk * .21 + i * 1.3);
      const glx = Math.sin(ga) * gr, glz = Math.cos(ga) * gr;
      const gly = 5.5 + (i % 4) * 5.0 + 2.0 * Math.sin(clk * .3 + i * 1.9);
      const wx = GUEST_F[0] + glx * GUEST_CY + glz * GUEST_SY, wy = GUEST_F[1] + gly, wz = GUEST_F[2] - glx * GUEST_SY + glz * GUEST_CY;
      eul.set(.5 * Math.sin(clk * .27 + i * 1.1), clk * .18 + i * .9, .4 * Math.sin(clk * .19 + i));
      q.setFromEuler(eul); pv.set(wx, wy, wz); sv.set(1.0, 1.0, 1.0);
      mat.compose(pv, q, sv); guestMesh.setMatrixAt(i, mat);
    }
    guestMesh.instanceMatrix.needsUpdate = true;
    // ③ 왕복 셔틀 2대 — 도킹 항만 ↔ 지구 상공
    for (let k = 0; k < SHUTTLE_N; k++) {
      const p = shuttlePose(clk, k), sh = shuttles[k];
      sh.pose = p;
      if (!sh.g) continue;
      sh.g.position.set(p.x, p.y, p.z);
      sh.g.rotation.y = p.yaw; sh.g.rotation.x = -p.pitch;
      sh.g.rotation.z = p.phase === 'descend' ? .12 : (p.phase === 'ascend' ? -.08 : 0);
      sh.flame.visible = p.thrust > .25;
      if (sh.flame.visible) { const s = .5 + p.thrust * .75; sh.flame.scale.set(1, 1, s); }
    }
    // ④ 천문대 접시 회전 · 관측 비콘 스캔 · 송전 빔 명멸 · 혜성 부유
    if (dishYaw) { dishYaw.rotation.y = clk * .32; dishTilt.rotation.x = .68 + .22 * Math.sin(clk * .21); }
    if (beaconGrp) beaconGrp.rotation.y = .95 * Math.sin(clk * .27);
    if (solarBeamMats.length) {
      const k1 = .5 + .5 * Math.sin(clk * 1.7);
      solarBeamMats[0].opacity = .07 + .06 * k1; solarBeamMats[1].opacity = .16 + .12 * k1;
    }
    if (cometGrp) cometGrp.position.y = cometY0 + 4 * Math.sin(clk * .4);
    if (spaceLabels) spaceLabels.visible = spaceLabelsOn && !document.body.classList.contains('landing');   // 첫 화면에서는 제목과 겹쳐서 숨긴다
  }

  // ── v5.9.17 🛸 우주 마을 안내 바 (DOM — 웹 · 안드로이드 WebView 공용) ──────────────
  const SPACE_CHIPS = ['🌱 스마트팜', '☀ 태양광 발전', '🏨 우주 호텔', '🔭 심우주 천문대', '👩‍🚀 EVA·도킹 항만', '🏘 가든 주거 돔'];
  const SPACE_GUIDE = [
    ['🌱', '수경재배 스마트팜 돔', '5단 작물 선반 4동 · 보라/흰 LED 생장등 · 물탱크·배관'],
    ['☀', '초대형 태양광 발전 윙', '바깥으로 96m 뻗은 태양광 어레이 4쌍(8장) · 송전 빔 힌트'],
    ['🏨', '무중력 우주 호텔', '통유리 파노라마 객실 3층 · 따뜻한 실내등 · 떠다니는 손님 로봇 8기'],
    ['🔭', '심우주 천문대', '회전하는 대형 전파망원경 접시 · 관측 비콘 빛 · 혜성 스캔'],
    ['👩‍🚀', '우주 유영 EVA · 도킹 항만', '생명줄 우주복 로봇 10기 · 스타쉽 도킹 베이 · 왕복 셔틀 2대'],
    ['🏘', '에코 가든 주거 돔', '캡슐 하우스 8채 · 연못 · 산책로']
  ];
  let spaceHud = null, spaceHudLast = -9, spaceWorldW = null;
  function ensureSpaceHud() {
    if (spaceHud || typeof document === 'undefined') return;
    const st = document.createElement('style');
    st.id = 'spaceHudStyle';
    st.textContent =
      '#spaceHud{position:fixed;left:50%;bottom:12.5%;transform:translateX(-50%);z-index:57;width:min(500px,94vw);'
      + 'background:rgba(6,18,34,.86);border:1px solid rgba(120,214,255,.55);border-radius:16px;padding:8px 11px 9px;'
      + 'color:#e8f6ff;font:600 12px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;'
      + 'box-shadow:0 8px 24px rgba(0,8,22,.55);text-align:center;box-sizing:border-box}'
      + '#spaceHud .sh-t{display:flex;align-items:center;justify-content:center;gap:6px;font-size:13px;color:#dff4ff;flex-wrap:wrap}'
      + '#spaceHud .sh-t b{color:#bfe9ff}'
      + '#spaceHud .sh-b{display:flex;gap:5px}'
      + '#spaceHud .sh-b button{font:700 11.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;border:0;border-radius:14px;padding:5px 9px;background:#9fd6ff;color:#0d2740}'
      + '#spaceHud .sh-b button.off{background:#48627a;color:#cfe2f0}'
      + '#spaceHud .sh-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin-top:6px}'
      + '#spaceHud .sh-chips span{font:700 10.5px/1.3 -apple-system,"Roboto","Noto Sans KR",sans-serif;background:rgba(90,170,230,.2);border:1px solid rgba(120,200,255,.35);border-radius:10px;padding:3px 7px}'
      + '#spaceHud .sh-g{margin-top:6px;text-align:left;font:500 11px/1.45 -apple-system,"Roboto","Noto Sans KR",sans-serif;color:#c9e6f7}'
      + '#spaceHud .sh-p{margin-top:5px;font:600 11px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;color:#ffe6a0}'
      // v5.11.0 — 로봇을 조종할 때는 조이스틱·대화칸을 가리지 않게 왼쪽 위 작은 버튼으로 접어 둔다(누르면 펼침)
      + '#spaceHud .sh-x{display:none}'
      + 'body.multi-driving #spaceHud{left:max(10px,env(safe-area-inset-left));bottom:auto;top:calc(max(8px,env(safe-area-inset-top)) + 92px);transform:none;z-index:28;width:min(430px,calc(100vw - 20px));max-height:46vh;overflow-y:auto}'
      + 'body.multi-driving #spaceHud .sh-x{display:inline-block}'
      + 'body.multi-driving #spaceHud:not(.open){width:auto;padding:0;border-radius:999px}'
      + 'body.multi-driving #spaceHud:not(.open) .sh-t{padding:7px 13px;cursor:pointer}'
      + 'body.multi-driving #spaceHud:not(.open) .sh-long,body.multi-driving #spaceHud:not(.open) .sh-b,body.multi-driving #spaceHud:not(.open) .sh-chips,body.multi-driving #spaceHud:not(.open) .sh-g,body.multi-driving #spaceHud:not(.open) .sh-p{display:none!important}';
    document.head.appendChild(st);
    spaceHud = document.createElement('div');
    spaceHud.id = 'spaceHud';
    spaceHud.innerHTML = '<div class="sh-t"><b>🛸 우주 마을<span class="sh-long"> · 에코 헥사 스카이 시티</span></b><span class="sh-b"><button type="button" data-s="guide">📖 안내</button><button type="button" data-s="labels">🏷 라벨</button><button type="button" class="sh-x" data-s="close">접기</button></span></div>'
      + '<div class="sh-chips">' + SPACE_CHIPS.map(function (c) { return '<span>' + c + '</span>'; }).join('') + '</div>'
      + '<div class="sh-g">' + SPACE_GUIDE.map(function (g) { return '<div><b>' + g[0] + ' ' + g[1] + '</b> — ' + g[2] + '</div>'; }).join('')
      + '<div style="color:#9fc6da">중앙 대돔 반지름 96m · 방사형 6윙 225m · 유리 스카이 튜브 6 · 전체 지름 약 640m (10배 우주 도시)</div></div>'
      + '<div class="sh-p"></div>';
    document.body.appendChild(spaceHud);
    spaceHud.style.display = 'none';
    spaceHud.querySelector('.sh-t b').onclick = function () { spaceHud.classList.toggle('open'); spaceHudLast = -9; };
    const btns = spaceHud.querySelectorAll('button');
    for (let i = 0; i < btns.length; i++) {
      (function (b) {
        b.onclick = function () {
          const what = b.getAttribute('data-s');
          if (what === 'close') spaceHud.classList.remove('open');
          else if (what === 'guide') spaceGuideOn = !spaceGuideOn;
          else if (what === 'labels') { spaceLabelsOn = !spaceLabelsOn; spaceDynLastClk = -1; }
          spaceHudLast = -9;
        };
      })(btns[i]);
    }
  }
  function updateSpaceHud(show, clk) {
    if (show && !spaceHud) ensureSpaceHud();
    if (!spaceHud) return;
    const disp = show ? 'block' : 'none';
    if (spaceHud.style.display !== disp) spaceHud.style.display = disp;
    if (!show) return;
    if (clk - spaceHudLast < .35) return;
    spaceHudLast = clk;
    const g = spaceHud.querySelector('.sh-g'); if (g) g.style.display = spaceGuideOn ? 'block' : 'none';
    const bg = spaceHud.querySelector('button[data-s="guide"]'); if (bg) bg.className = spaceGuideOn ? '' : 'off';
    const bl = spaceHud.querySelector('button[data-s="labels"]'); if (bl) bl.className = spaceLabelsOn ? '' : 'off';
    const pw = spaceWorldW && spaceWorldW.power;
    const p = spaceHud.querySelector('.sh-p');
    if (p) p.textContent = pw
      ? '☀ 궤도 태양광 → 지상 송전 빔 · 지금 지상 전력 자급 ' + Math.round((pw.supplyRate || 0) * 100) + '% (' + Math.round(pw.kw || 0) + 'kW / 수요 ' + Math.round(pw.demand || 0) + 'kW)'
      : '☀ 궤도 태양광 → 지상 송전 빔 → 지상 전력 자급을 도와요';
  }
  // ── v5.9.9 ✨ 궤도 별무리(별밤 배경) + 돔 둘레 은은한 대기 후광 — 거주지 근처 높이일 때만 보인다 ──
  function buildStars() {
    const n = 640, pos = new Float32Array(n * 3), seed = [97];
    const rnd = () => { seed[0] = (seed[0] * 16807) % 2147483647; return seed[0] / 2147483647; };
    for (let i = 0; i < n; i++) {
      const a = rnd() * tau, el = .08 + rnd() * 1.32, r = 560 + rnd() * 900;
      pos[i * 3] = HAB[0] + Math.cos(el) * Math.sin(a) * r;
      pos[i * 3 + 1] = HAB[1] + Math.sin(el) * r;
      pos[i * 3 + 2] = HAB[2] + Math.cos(el) * Math.cos(a) * r;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const mat = new T.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false, transparent: true, opacity: .95, depthWrite: false, fog: false });
    const pts = new T.Points(geo, mat);
    pts.visible = false; pts.castShadow = false; pts.renderOrder = 1;
    M.actors.add(pts);
    starsHalo = new T.Mesh(new T.TorusGeometry(HAB_PLAT_R + 2.5, 1.1, 6, 72), new T.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: .22, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
    starsHalo.rotation.x = Math.PI / 2; starsHalo.position.set(HAB[0], HAB[1] + 2, HAB[2]);
    starsHalo.visible = false; starsHalo.castShadow = false; M.actors.add(starsHalo);
    return pts;
  }

  function buildSmoke() {
    const sg = group(M.actors, 0, 0, 0, 0);
    const geo = new T.SphereGeometry(1, 8, 6);
    const matA = new T.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: .55, depthWrite: false });
    const matB = new T.MeshBasicMaterial({ color: 0xe9e3da, transparent: true, opacity: .42, depthWrite: false });
    for (let i = 0; i < 18; i++) {
      const m = new T.Mesh(geo, i % 2 ? matB : matA);
      m.castShadow = false; m.receiveShadow = false; m.visible = false; m.renderOrder = 3;
      sg.add(m);
      smokePuffs.push({ m: m, a: (i * 2.399) % tau, r0: 4 + (i % 5) * 2.2, up: (i % 4) * 2.4, ph: (i % 7) / 7 });
    }
    return sg;
  }

  // ── v5.9.6 🛍 에코 헥사 콜로니 서쪽 '상가 거리' ───────────────────────────────────
  //  · 서쪽 가장자리 초록 띠(긴 곤돌라 승강장 북쪽 ~ 4차선 도로 모서리) — 긴 곤돌라 케이블은
  //    남쪽 끝(z≈126) 위를 지나므로 건물·가로등은 모두 z ≤ 108(북쪽)에 둔다.
  //  · 4차선 버스길이 서쪽 모서리(z −50..−95)로 휘어 지나므로 가구는 x ≥ 978, z ≥ −76 안.
  //  · 모두 정적 → zoneD 를 bakeStatic 으로 한 덩어리로 굽는다(그리기 호출 최소).
  const SHOP_ROW = [
    { z: 98, name: '에코 카페', col: 0xec96b2, h: 4.6, wall: 0xfbe6ea },
    { z: 66, name: '우주 베이커리', col: 0xf3c24e, h: 3.9, wall: 0xfdf2d8 },
    { z: 34, name: '헥사 마트', col: 0x5fb8e8, h: 4.2, wall: 0xe3f1fb },
    { z: 2, name: '별빛 서점', col: 0x9b8ce0, h: 5.3, wall: 0xeee9fb },
    { z: -30, name: '초록 약국', col: 0x62c48e, h: 3.7, wall: 0xe6f6ec },
    { z: -62, name: '로켓 문구', col: 0xf28b5b, h: 4.1, wall: 0xfdeae0 }
  ];
  function hexaShop(zone, s) {
    const W = 10.4, D = 6.6, H = s.h, dx = -D / 2;        // 로컬 −X 가 정면(서쪽)
    const g = group(zone, 990.5, 0, s.z, 0);
    const base = new T.Color(s.col);
    const wall = M.mat(base.clone().lerp(new T.Color(0xfffaf2), .5), { rough: .9 });
    const band = M.mat(base, { rough: .8 });
    const roofTint = M.mat(base.clone().lerp(new T.Color(0xffffff), .72), { rough: .92 });
    const cream = M.mat(0xfaf4e6, { rough: .85 });
    const glassM = M.mat(0x86c5d8, { rough: .25, metal: .3 });   // 불투명 하늘빛 유리(굽기 가능)
    const roofM = M.mat(0xd9d2c2, { rough: .92 });
    // 기단 · 몸체
    box(g, D + 2.6, .18, W + 2.4, 0xe9e1cf, dx - .4, .09, 0);
    box(g, D, H, W, null, 0, H / 2 + .16, 0, { material: wall });
    box(g, D + .18, .16, W + .18, null, 0, .26, 0, { material: cream });
    // 지붕 슬래브(상점 색으로 물든 지붕) + 간판 벽 + 좌우 난간
    box(g, D + .5, .22, W + .5, null, .06, H + .27, 0, { material: roofTint });
    box(g, .22, 1.0, W + .5, null, dx - .2, H + .84, 0, { material: band });
    box(g, D + .5, .34, .2, null, .06, H + .55, W / 2 + .15, { material: cream });
    box(g, D + .5, .34, .2, null, .06, H + .55, -W / 2 - .15, { material: cream });
    // 옥상 설비 · 작은 꼭대기 구조
    box(g, 1.0, .55, 1.2, 0xc3ccd4, .9, H + .66, -2.2);
    cyl(g, .13, .13, .4, 0xaab3bb, .9, H + 1.1, -2.2, { seg: 6 });
    box(g, 2.6, .28, 2.6, null, .8, H + .52, 1.8, { material: band });
    // 정면 진열창 · 창틀 · 문
    box(g, .16, 2.0, W - 2.4, null, dx - .03, 1.6, -0.55, { material: cream });
    box(g, .1, 1.8, W - 2.8, null, dx - .1, 1.6, -0.55, { material: glassM, shadow: false });
    for (const zz of [-3.2, -1.9, -0.55, 0.8, 2.0]) box(g, .12, 1.8, .1, null, dx - .12, 1.6, zz, { material: cream, shadow: false });
    const dz = W / 2 - 1.3;
    box(g, .18, 2.4, 1.4, null, dx - .03, 1.4, dz, { material: cream });
    box(g, .1, 2.15, 1.1, null, dx - .11, 1.35, dz, { material: glassM, shadow: false });
    box(g, .12, 2.15, .08, null, dx - .13, 1.35, dz, { material: cream, shadow: false });
    box(g, 1.2, .08, 1.8, 0xe3d8bf, dx - .5, .16, dz);
    // 즐무늬 차양 — 정면 위에서 서쪽으로 비스듬히
    const aw = group(g, dx - .05, H - 1.15, 0, 0); aw.rotation.z = .3;
    const stripes = 8, sw = (W - .6) / stripes;
    for (let st = 0; st < stripes; st++) {
      box(aw, 1.45, .08, sw * .96, null, -.6, 0, -W / 2 + .3 + sw * (st + .5),
        { material: st % 2 ? band : cream, shadow: false });
    }
    // 간판 글자 (캔버스 글자판 — 굽지 않고 따로)
    M.textPlane(g, [s.name], 4.8, dx - .36, H + .86, 0, { px: 96, ry: -Math.PI / 2, color: '#fffaf0', pad: .22, bg: 'rgba(48,40,34,0.55)' });
    // 처마 등 2 · 화분 2
    const lampM = M.mat(0xfff0c8, { emissive: 0xffca6e, emissiveIntensity: 1.2, rough: .4 });
    for (const zz of [-2.8, 2.6]) {
      cyl(g, .03, .03, .22, 0x8a9199, dx - .5, H - .42, zz, { seg: 5 });
      M.sph(g, .16, null, dx - .5, H - .62, zz, { wseg: 7, hseg: 5, material: lampM });
    }
    for (const zz of [W / 2 - .5, -W / 2 + .5]) {
      cyl(g, .34, .28, .5, 0xd8c8a8, dx - .75, .3, zz, { seg: 8 });
      M.sph(g, .42, 0x63b262, dx - .75, .85, zz, { wseg: 8, hseg: 6 });
    }
    // 뒷면 창 2
    box(g, .1, 1.1, 2.2, null, D / 2 + .02, 1.7, -2.2, { material: glassM, shadow: false });
    box(g, .1, 1.1, 2.2, null, D / 2 + .02, 1.7, 2.2, { material: glassM, shadow: false });
  }
  function buildHexaShops(zone) {
    // 보행 산책로 — 판석 빛 길(승강장 북쪽 z 108 → 4차선 모서리 z −74) + 승강장 쪽 연결 길
    M.ribbon(zone, [[982, 108], [980, 70], [980, 30], [980, -10], [982, -50], [986, -74]], 2.6, .07, 0xf0e7d2, { rough: .95 });
    M.ribbon(zone, [[982, 108], [996, 110], [1008, 113]], 1.5, .07, 0xf0e7d2, { rough: .95 });
    SHOP_ROW.forEach(function (s) { hexaShop(zone, s); });
    // 가로등 7 · 벤치 3 · 서쪽 가로수 5 · 뒤쪽 소나무 5 · 화단 3
    for (const zz of [104, 76, 44, 12, -20, -54, -74]) streetLamp(zone, 984.8, zz);
    for (const zz of [84, 18, -46]) gardenBench(zone, 978.2, zz, Math.PI / 2);
    for (const zz of [100, 70, 38, 6, -26]) treeLow(zone, 974.6, zz, .82, false, 0x5fae5a);
    for (const zz of [82, 50, 18, -14, -46]) treeLow(zone, 998.2, zz, .74, true, 0x4f9c52);
    for (const zz of [88, 26, -36]) M.flowers(zone, 984.6, zz, .9, 10, [0xffb3d1, 0xfff2a3, 0xffffff], 71 + zz);
    // 거리 안내판 — 남쪽 입구
    for (const s of [-1, 1]) cyl(zone, .12, .15, 3.0, WOOD, 982 + s * 2.3, 1.5, 109.2, { seg: 6 });
    M.textPlane(zone, ['🛍 에코 상가 거리'], 5.4, 982, 2.95, 109.2, { color: '#fff', bg: '#123248', px: 84 });
  }

  // ── v5.9.11 🌳 공유 정원 도구 — 곡선 산책로 · 유기적 잔디/연못(polygonOffset) · 나무 4종 · 목조 정자 · 정원 주택 ──
  //  · 먼 시점(카메라 1,400m+)에서도 바닥 층이 Z-fighting 하지 않게: 바깥 들판(-0.06) 위에 잔디(y .14 · PO -1) →
  //    산책로·흙(y .16 · PO -2) → 물(y .165 · PO -3) → 잔물결·디딤돌(y .17 · PO -4) 순으로 겹쳐 놓는다.
  const PO_LAWN = [-1, -1], PO_PATH = [-2, -2], PO_WATER = [-3, -3], PO_RIM = [-2, -2], PO_RIPPLE = [-4, -4];
  function flatMat(color, po, extra) {
    const o = { rough: .96 };
    if (extra) for (const k in extra) o[k] = extra[k];
    if (po) o.polyOffset = po;
    return M.mat(color, o);
  }
  function seededRnd(seed) {
    let s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }
  function curveOpen(ctrl, n) {
    const c = new T.CatmullRomCurve3(ctrl.map(function (p) { return new V(p[0], 0, p[1]); }));
    return c.getPoints(n || Math.max(10, ctrl.length * 7)).map(function (p) { return [p.x, p.z]; });
  }
  function curveClosed(ctrl, n) {
    const c = new T.CatmullRomCurve3(ctrl.map(function (p) { return new V(p[0], 0, p[1]); }), true);
    return c.getPoints(n || Math.max(44, ctrl.length * 6)).map(function (p) { return [p.x, p.z]; });
  }
  /** 유기적인 잔디·연못 테두리 — 반지름 rAvg 에 사인 3겹 흔들림. */
  function blobLoop(cx, cz, rAvg, n, seed, wob, sx, sz) {
    const out = [];
    const ph1 = (seed % 17) * .37, ph2 = (seed % 29) * .51, ph3 = (seed % 41) * .23;
    for (let i = 0; i < n; i++) {
      const a = i / n * tau;
      const r = rAvg * (1 + wob * (0.55 * Math.sin(a * 2 + ph1) + 0.30 * Math.sin(a * 3 + ph2) + 0.15 * Math.sin(a * 5 + ph3)));
      out.push([cx + Math.sin(a) * r * (sx || 1), cz + Math.cos(a) * r * (sz || 1)]);
    }
    return out;
  }
  function flatShape(parent, pts, y, material) {
    const shape = new T.Shape();
    pts.forEach(function (p, i) { if (i) shape.lineTo(p[0], -p[1]); else shape.moveTo(p[0], -p[1]); });
    const m = new T.Mesh(new T.ShapeGeometry(shape), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y;
    m.receiveShadow = true; m.castShadow = false;
    parent.add(m);
    return m;
  }
  function flatPath(parent, ctrl, halfW, y, color, closed, n, po) {
    const pts = closed ? curveClosed(ctrl, n) : curveOpen(ctrl, n);
    M.ribbon(parent, pts, halfW, y, null, { material: flatMat(color, po || PO_PATH), closed: !!closed });
  }

  /** v5.9.11 🌳 정원 나무 4종 — 0 활엽수 · 1 소나무(층층 원뿔) · 2 벚꽃(분홍) · 3 단풍(주황·호박). */
  function parkTree(g, x, z, s, kind, seed) {
    cyl(g, .2 * s, .32 * s, 1.9 * s, 0x7a5638, x, .95 * s, z, { seg: 6 });
    if (kind === 1) {
      M.cone(g, 1.65 * s, 2.7 * s, 0x3c7d49, x, 2.55 * s, z, { seg: 7 });
      M.cone(g, 1.25 * s, 2.2 * s, 0x4a8f52, x, 3.85 * s, z, { seg: 7 });
      M.cone(g, .85 * s, 1.7 * s, 0x5a9f5c, x, 5.0 * s, z, { seg: 7 });
      return;
    }
    const pal = kind === 2 ? [0xffb7d3, 0xff9fc4, 0xffd0e2]
      : kind === 3 ? [0xf3a44c, 0xe8863a, 0xf8bd5e]
      : [0x5fae5a, 0x74bf68, 0x4f9c52];
    const big = M.sph(g, 1.62 * s, pal[0], x, 3.1 * s, z, { wseg: 7, hseg: 5 });
    big.scale.y = 1.05;
    const a1 = (seed || 0) * .71, a2 = a1 + 2.3;
    const s1 = M.sph(g, 1.08 * s, pal[1], x + Math.sin(a1) * .95 * s, 3.55 * s, z + Math.cos(a1) * .95 * s, { wseg: 6, hseg: 4 });
    s1.scale.y = .92;
    const s2 = M.sph(g, .86 * s, pal[2], x + Math.sin(a2) * 1.0 * s, 2.55 * s, z + Math.cos(a2) * 1.0 * s, { wseg: 6, hseg: 4 });
    s2.scale.y = .9;
    if (kind === 2) {
      M.sph(g, .26 * s, 0xffe6f0, x - Math.sin(a1) * 1.5 * s, 4.25 * s, z - Math.cos(a1) * 1.5 * s, { wseg: 5, hseg: 4, shadow: false });
      M.sph(g, .22 * s, 0xfff2f8, x + Math.sin(a2) * 1.55 * s, 4.05 * s, z + Math.cos(a2) * 1.55 * s, { wseg: 5, hseg: 4, shadow: false });
    }
  }
  function hedgeBox(g, x, z, w, d, ry, h, col) {
    return rbox(g, w, h || .8, d, .28, col || 0x4f9c52, x, (h || .8) / 2 + .02, z, { ry: ry || 0 });
  }
  function bushClump(g, x, z, s, col) {
    const b = M.sph(g, .9 * s, col || 0x5a9c56, x, .55 * s, z, { wseg: 6, hseg: 4 }); b.scale.y = .72;
    const b2 = M.sph(g, .62 * s, 0x6bb262, x + .7 * s, .42 * s, z + .35 * s, { wseg: 6, hseg: 4 }); b2.scale.y = .72;
  }
  /** 타원 화단 — 흙 둔덕(타원) + 꽃(×1.9로 크게) + 돌 테두리. */
  function flowerBedAt(g, x, z, rx, rz, seed, cols) {
    flatShape(g, blobLoop(x, z, 1, 20, seed, .05, rx, rz), .158, flatMat(0x6e5539, PO_PATH, { rough: 1 }));
    const fg = M.flowers(g, x, z, Math.min(rx, rz) * .70 / 2.6, Math.max(12, Math.round(rx * rz * 1.25)),
      cols || [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff], seed);
    fg.position.y = .16; fg.scale.setScalar(2.6);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * tau + .2;
      const st = M.sph(g, .27, 0xd9d0be, x + Math.sin(a) * rx * .94, .17, z + Math.cos(a) * rz * .94, { wseg: 6, hseg: 4 });
      st.scale.y = .7;
    }
  }
  /** 목조 육각 정자 — 돌 기단 · 기둥 6 · 난간 · 2단 지붕 · 금빛 꼭지. */
  function gazeboAt(g, x, z, r, seed) {
    cyl(g, r + .35, r + .55, .34, 0xe3dccb, x, .17, z, { seg: 6 });
    cyl(g, r, r, .12, 0xd7c4a4, x, .40, z, { seg: 6 });
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6 + .26;
      const px = x + Math.sin(a) * (r - .25), pz = z + Math.cos(a) * (r - .25);
      cyl(g, .14, .17, 2.7, WOOD, px, 1.75, pz, { seg: 7 });
      if (i !== 3 && i !== 4) {
        const a2 = (i + 1) * tau / 6 + .26;
        const qx = x + Math.sin(a2) * (r - .25), qz = z + Math.cos(a2) * (r - .25);
        const mx = (px + qx) / 2, mz = (pz + qz) / 2, L = Math.hypot(qx - px, qz - pz);
        const ry2 = Math.atan2(qx - px, qz - pz);
        box(g, .09, .1, L, 0xa97745, mx, 1.05, mz, { ry: ry2, shadow: false });
        box(g, .07, .08, L, 0xa97745, mx, .62, mz, { ry: ry2, shadow: false });
      }
    }
    M.cone(g, r + 1.0, 2.0, 0x9a5b3c, x, 4.15, z, { seg: 6 });
    M.cone(g, r * .62, 1.25, 0xa86743, x, 5.15, z, { seg: 6 });
    M.sph(g, .28, 0xf3c24e, x, 5.95, z, { wseg: 7, hseg: 5 });
  }
  /** 나무 잔교 — (x0,z0) 물가에서 (x1,z1) 연못 안쪽으로. 판자 바닥(상면 .38) · 줄눈 · 기둥 · 난간. */
  function woodDockAt(g, x0, z0, x1, z1, w) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    box(g, w, .16, L, 0xb98755, mx, .30, mz, { ry: ry });
    const n = Math.max(3, Math.round(L / 1.05));
    for (let i = 0; i <= n; i++) {
      const t = i / n - .5;
      box(g, w + .08, .05, .12, 0x8f6338, mx + Math.sin(ry) * L * t, .395, mz + Math.cos(ry) * L * t, { ry: ry, shadow: false });
    }
    for (const e of [-.46, .46]) for (const s of [-.46, .46]) {
      cyl(g, .13, .15, .95, 0x7d5735, mx + Math.sin(ry) * L * e + Math.cos(ry) * w * s, .48, mz + Math.cos(ry) * L * e - Math.sin(ry) * w * s, { seg: 6 });
    }
    for (const s of [-1, 1]) {
      const ox = Math.cos(ry) * (w * .46) * s, oz = -Math.sin(ry) * (w * .46) * s;
      box(g, .09, .1, L * .92, 0xa97745, mx + ox, .86, mz + oz, { ry: ry });
    }
  }

  // ── v5.9.11 🏬 상가 포디움 공용 재질(존 안에서 한 번만 굽힘) ──
  let warmGlassM = null, warmSignM = null;
  function warmGlassMat() {
    if (!warmGlassM) warmGlassM = M.mat(0xffe2a8, { rough: .35, metal: 0, emissive: 0xffb347, emissiveIntensity: .5 });
    return warmGlassM;
  }
  function warmSignMat() {
    if (!warmSignM) warmSignM = M.mat(0xfff3d0, { rough: .4, metal: 0, emissive: 0xffd36a, emissiveIntensity: .8 });
    return warmSignM;
  }
  /** 낮은 유리 상가 포디움 — 로컬 +Z 가 정면(광장 쪽). 돌 기단 · 크림 몸체 · 따뜻한 발광 쇼윈도 · 목조 기둥 · 줄무늬 차양 · 옥상 정원. */
  function retailPodium(parent, x, z, frontW, depth, yaw, seed) {
    const pg = group(parent, x, 0, z, yaw);
    const w = frontW, d = depth;
    const body = 0xf7ead6, trim = 0xbd8f5f, baseC = 0xd8ccb8, roofC = 0xa9744d;
    const awn = [0xe8664a, 0xf0b03f, 0x4f9bc9, 0x1aa59a, 0xec6f95][seed % 5];
    box(pg, w + 1.0, .55, d + 1.0, baseC, 0, .275, 0);
    box(pg, w, 3.65, d, body, 0, .55 + 1.825, 0);
    box(pg, w + .9, .46, d + .9, roofC, 0, 4.42, 0);
    box(pg, w - 2.4, .5, d - 2.4, 0x86c15f, 0, 4.82, 0);
    const wg = warmGlassMat();
    box(pg, w - 1.8, 2.3, .08, null, 0, 2.2, d / 2 + .05, { material: wg, shadow: false });
    box(pg, w - 1.8, 2.3, .08, null, 0, 2.2, -d / 2 - .05, { material: wg, shadow: false });
    box(pg, .08, 2.3, d - 1.8, null, w / 2 + .05, 2.2, 0, { material: wg, shadow: false });
    box(pg, .08, 2.3, d - 1.8, null, -w / 2 - .05, 2.2, 0, { material: wg, shadow: false });
    const nc = Math.max(4, Math.round(w / 4.4));
    for (let i = 0; i <= nc; i++) {
      const px = -w / 2 + i * w / nc;
      box(pg, .3, 3.3, .26, trim, px, 2.35, d / 2 + .1, { shadow: false });
      box(pg, .3, 3.3, .26, trim, px, 2.35, -d / 2 - .1, { shadow: false });
    }
    const nd = Math.max(3, Math.round(d / 4.4));
    for (let i = 0; i <= nd; i++) {
      const pz = -d / 2 + i * d / nd;
      box(pg, .26, 3.3, .3, trim, w / 2 + .1, 2.35, pz, { shadow: false });
      box(pg, .26, 3.3, .3, trim, -w / 2 - .1, 2.35, pz, { shadow: false });
    }
    // 정면 출입문(유리) · 손잡이
    box(pg, 2.4, 2.5, .12, 0xfbf7ee, 0, 1.8, d / 2 + .08);
    box(pg, 2.0, 2.15, .08, 0x8fd0e6, 0, 1.78, d / 2 + .14, { shadow: false });
    box(pg, .09, 2.15, .1, 0xfbf7ee, 0, 1.78, d / 2 + .18, { shadow: false });
    // 줄무늬 차양
    const awW = w - 2.2, segs = 7;
    for (let i = 0; i < segs; i++) {
      box(pg, awW / segs * .97, .1, 1.7, i % 2 ? 0xfbf4e6 : awn, -awW / 2 + (i + .5) * awW / segs, 3.86, d / 2 + .72, { rx: .3, shadow: false });
    }
    // 발광 간판 띠 (문 위)
    box(pg, Math.min(8.0, w * .42), .42, .12, null, 0, 3.28, d / 2 + .16, { material: warmSignMat(), shadow: false });
    // 앞 화분 2 + 옥상 정원 수목 2
    for (const s of [-1, 1]) {
      box(pg, 2.2, .5, .62, 0xb98a5a, s * (w * .5 - 2.4), .5, d / 2 + .72);
      for (let k = 0; k < 3; k++) M.sph(pg, .34, k % 2 ? 0x63b262 : 0x8fd06a, s * (w * .5 - 2.4) + (k - 1) * .62, .9, d / 2 + .72, { wseg: 6, hseg: 4 });
      M.sph(pg, .5, s > 0 ? 0x5fa85a : 0x74b964, s * w * .24, 5.15, -d * .15, { wseg: 6, hseg: 4 });
    }
    return pg;
  }

  // ── v5.9.11 🏡 달빛 정원 마을 — 아늑한 정원 주택 5종 (박공지붕 · 파스텔/원목/세이지/테라코타 · 작은 돌담·채마밭·울타리) ──
  //  · 기존 캡슐 하우스(buildHouse)와 같은 자리·크기(기단 7.0×5.5 · 현관 로컬 +Z 2.5) — 문 좌표·push_out 그대로.
  const GARDEN_PALETTES = [
    { wall: 0xf4ead8, roof: 0xc8643f, trim: 0xfffaf0, door: 0x8a5a36, base: 0xd6c9b4, shut: 0x9c4f3b }, // 크림 + 테라코타
    { wall: 0xc99a62, roof: 0x6f9161, trim: 0xf7eedd, door: 0x5c4530, base: 0xcbbca2, shut: 0x587a4f }, // 원목 + 세이지
    { wall: 0xf6d9c4, roof: 0x6f8fae, trim: 0xfffaf4, door: 0x7b5036, base: 0xd8cdbd, shut: 0x5f7f9c }, // 살구 + 슬레이트
    { wall: 0xb9ccb0, roof: 0x9a6b45, trim: 0xfbf6ea, door: 0x6a4526, base: 0xcfc3b0, shut: 0x7d9a75 }, // 세이지 + 원목
    { wall: 0xf5e2a8, roof: 0xb85a3c, trim: 0xfffbf0, door: 0x8a552f, base: 0xd8cdb6, shut: 0x8f452f }  // 버터옐로 + 테라코타
  ];
  function buildGardenHouse(g, k, kind) {
    const P = GARDEN_PALETTES[kind % 5];
    const W = 6.2, D = 5.0, H = 2.7, fz = 2.5, WF = .3;     // 벽 아래 .3 ~ 위 3.0
    // 돌 기단 · 현관 섬돌
    box(g, 7.0, .3, 5.5, P.base, 0, .15, 0);
    box(g, 2.0, .16, .7, 0xe7e0d2, 0, .1, fz + .5);
    // 벽체 + 모서리 트림
    box(g, W, H, D, P.wall, 0, WF + H / 2, 0);
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) box(g, .3, H, .3, P.trim, sx * W / 2, WF + H / 2, sz * D / 2);
    // 박공벽(삼각 프리즘) — Extrude 로 정면·뒷면이 통째로 막힌다
    const gs = new T.Shape(); gs.moveTo(-W / 2, 0); gs.lineTo(W / 2, 0); gs.lineTo(0, 1.9); gs.closePath();
    const gable = new T.Mesh(new T.ExtrudeGeometry(gs, { depth: D, bevelEnabled: false }), M.mat(P.wall, { rough: .9 }));
    gable.position.set(0, WF + H, -D / 2); gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
    // 박공 경사 지붕면 2장 + 용마루 + 처마 밑 트림
    const slopeAng = Math.atan2(1.9, W / 2), slopeLen = Math.hypot(W / 2, 1.9) + .55;
    for (const s of [-1, 1]) {
      const rf = box(g, slopeLen, .24, D + 1.1, P.roof, s * (W / 4 + .04), WF + H + .95 - .02, 0, { rz: -s * slopeAng });
      rf.castShadow = true;
      box(g, .26, .2, D + 1.14, s > 0 ? P.trim : P.trim, s * (W / 2 + .02), WF + H + .02, 0, { shadow: false });
    }
    box(g, .34, .2, D + 1.16, P.roof, 0, WF + H + 1.98, 0, { shadow: false });
    // 굴뚝 (짝수 집은 왼쪽 · 홀수 집은 오른쪽) + 굴뚝 모자
    const chx = (k % 2 ? 1 : -1) * 1.75;
    box(g, .55, 1.45, .55, 0xa85e46, chx, WF + H + 1.35, -1.3);
    box(g, .68, .14, .68, 0x8e4d39, chx, WF + H + 2.14, -1.3);
    // 현관 — 문틀 · 문 · 노란 손잡이 · 유리 슬릿
    box(g, 1.34, 2.3, .1, P.trim, 0, 1.45, fz + .02);
    box(g, 1.08, 2.06, .12, P.door, 0, 1.38, fz + .07);
    box(g, .1, .94, .06, 0x9fd8ea, .28, 1.62, fz + .14, { shadow: false });
    M.sph(g, .075, GOLD, -.34, 1.38, fz + .16, { wseg: 6, hseg: 4, shadow: false });
    // 앞 창문 2 — 흰 틀 · 하늘빛 유리 · 십자 창살 · 덧문 · 창 앞 꽃상자
    for (const s of [-1, 1]) {
      box(g, 1.16, 1.16, .1, P.trim, s * 1.95, 1.72, fz + .02);
      box(g, .92, .92, .06, 0x8fd0e6, s * 1.95, 1.72, fz + .07, { shadow: false });
      box(g, .07, .92, .08, P.trim, s * 1.95, 1.72, fz + .1, { shadow: false });
      box(g, .92, .07, .08, P.trim, s * 1.95, 1.72, fz + .1, { shadow: false });
      box(g, .32, 1.14, .08, P.shut, s * (1.95 + .76), 1.72, fz + .04, { shadow: false });
      box(g, 1.16, .2, .28, 0x9a6c42, s * 1.95, 1.06, fz + .22);
      for (let q = -1; q <= 1; q++) M.sph(g, .17, q === 0 ? 0xfff2a3 : (s > 0 ? 0xffb3d1 : 0xff9ec4), s * 1.95 + q * .36, 1.24, fz + .24, { wseg: 6, hseg: 4, shadow: false });
    }
    // 다락 원창 + 좌우 옆 창문
    cyl(g, .42, .42, .08, P.trim, 0, WF + H + .82, fz + .02, { rx: Math.PI / 2, seg: 14 });
    cyl(g, .3, .3, .06, 0x9fd8ea, 0, WF + H + .82, fz + .08, { rx: Math.PI / 2, seg: 12, shadow: false });
    for (const s of [-1, 1]) {
      box(g, .1, 1.06, 1.06, P.trim, s * W / 2 + s * .02, 1.7, -.35);
      box(g, .06, .82, .82, 0x8fd0e6, s * W / 2 + s * .07, 1.7, -.35, { shadow: false });
      box(g, .08, .82, .07, P.trim, s * W / 2 + s * .1, 1.7, -.35, { shadow: false });
      box(g, .08, .07, .82, P.trim, s * W / 2 + s * .1, 1.7, -.35, { shadow: false });
    }
    // 일부 집(짝수) — 현관 위 작은 줄무늬 캐노피, (홀수) — 현관 옆 등불
    if (k % 2 === 0) {
      for (let i = 0; i < 5; i++) box(g, 2.5 / 5 * .95, .09, 1.15, i % 2 ? 0xfbf4e6 : [0xe8664a, 0xf0b03f, 0x4f9bc9, 0x1aa59a][kind % 4], -1.25 + (i + .5) * .5, 2.86, fz + .56, { rx: .32, shadow: false });
    } else {
      box(g, .18, .3, .18, 0xffe7a6, -1.02, 2.25, fz + .12, { shadow: false });
      box(g, .22, .08, .22, 0x4d5864, -1.02, 2.42, fz + .12, { shadow: false });
    }
    // 앞뜰 — 작은 돌담 2 (좌우) · 낮은 울타리 · 꽃 · 채마밭 · 뒤뜰 덤불
    for (const s of [-1, 1]) {
      box(g, .42, .56, 2.6, 0xd9cdb9, s * 4.0, .5, .9);            // 작은 돌담
      box(g, .5, .1, 2.7, 0xe7dcc9, s * 4.0, .83, .9, { shadow: false });
      rbox(g, 1.15, .68, .55, .24, 0x4f9c52, s * 2.1, .34, 3.55);  // 낮은 울타리 울타리(산울타리)
    }
    // 채마밭 — 옆의 작은 밭(흙 + 새싹 줄 2×3)
    const vs = (k % 2 ? 1 : -1);
    box(g, 1.5, .12, 1.7, 0x8a6d4c, vs * 4.55, .2, -1.2);
    for (let r = 0; r < 2; r++) for (let q = 0; q < 3; q++) {
      M.sph(g, .17, q % 2 ? 0x6bb262 : 0x86c75d, vs * 4.55 + (r - .5) * .62, .34, -1.2 + (q - 1) * .52, { wseg: 6, hseg: 4, shadow: false });
    }
    box(g, 1.56, .06, .1, 0xe7dcc9, vs * 4.55, .3, -1.2 + .88, { shadow: false });
    box(g, 1.56, .06, .1, 0xe7dcc9, vs * 4.55, .3, -1.2 - .88, { shadow: false });
    // 앞뜰 꽃 두 무더기 + 뒤뜰 덤불
    const fg1 = M.flowers(g, -2.1, 2.98, .2, 7, [0xffb3d1, 0xfff2a3, 0xffffff], k * 3 + 1); fg1.position.y = .05; fg1.scale.setScalar(1.7);
    const fg2 = M.flowers(g, 2.1, 2.98, .2, 7, [0xd7b3ff, 0xfff2a3, 0xffffff], k * 3 + 2); fg2.position.y = .05; fg2.scale.setScalar(1.7);
    bushClump(g, -.4 + vs * .2, -3.15, .58, 0x5a9c56);
  }

  const HUB = { x: 890, z: 590, plaza: 30, ring: 135 };
  function buildFinancialHub(parent) {
    const CX = HUB.x, CZ = HUB.z, R = HUB.plaza;
    const glassA = M.mat(0x8fd3e4, { rough: .35, metal: 0, flat: true });
    const glassB = M.mat(0x9cc0ee, { rough: .35, metal: 0, flat: true });
    const steel = M.mat(0xdfe7ee, { rough: .3, metal: .5, flat: true });
    const whiteM = M.mat(0xf6f8fa, { rough: .85 });
    const goldM = M.mat(0xf3c24e, { rough: .6, metal: .3 });
    const darkM = M.mat(0x3d4c5c, { rough: .85 });
    const slab = function (w, d, y0, y1, x, z, mat) {
      return box(parent, w, y1 - y0, d, null, x, (y0 + y1) / 2, z, { material: mat });
    };
    const bands = function (w, d, y0, y1, step, x, z, mat, t) {
      for (let y = y0 + step; y < y1 - 1; y += step) box(parent, w + t, .7, d + t, null, x, y, z, { material: mat, shadow: false });
    };
    // 1) 중앙 원형 광장 — 석재 바닥 + 금빛 테 2겹 + 방사 줄눈 8 + 분수
    cyl(parent, R, R + .6, .26, 0xe9e4d6, CX, .13, CZ, { seg: 56 });
    const ring1 = new T.Mesh(new T.TorusGeometry(R - 1.6, .28, 6, 56), goldM);
    ring1.rotation.x = Math.PI / 2; ring1.position.set(CX, .29, CZ); ring1.castShadow = false; parent.add(ring1);
    const ring2 = new T.Mesh(new T.TorusGeometry(13.5, .18, 6, 40), whiteM);
    ring2.rotation.x = Math.PI / 2; ring2.position.set(CX, .28, CZ); ring2.castShadow = false; parent.add(ring2);
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8 + tau / 16;
      box(parent, .34, .04, R - 15, 0xf3ecdc, CX + Math.sin(a) * (R + 14) / 2, .27, CZ + Math.cos(a) * (R + 14) / 2, { ry: a, shadow: false });
    }
    cyl(parent, 8.6, 9.2, .5, 0xdcd6c6, CX, .4, CZ, { seg: 36 });
    cyl(parent, 7.4, 7.4, .35, null, CX, .62, CZ, { seg: 32, material: M.mat(0x6fc9e8, { rough: .15, metal: .1 }) });
    const fr = new T.Mesh(new T.TorusGeometry(8.1, .22, 6, 36), goldM);
    fr.rotation.x = Math.PI / 2; fr.position.set(CX, .7, CZ); fr.castShadow = false; parent.add(fr);
    cyl(parent, 1.6, 2.3, 1.0, 0xe6e0d0, CX, 1.15, CZ, { seg: 18 });
    cyl(parent, .5, .95, 5.4, null, CX, 4.6, CZ, { seg: 10, material: glassA });
    M.sph(parent, .75, null, CX, 7.7, CZ, { wseg: 10, hseg: 8, material: goldM });
    for (let i = 0; i < 8; i++) { const a = i * tau / 8; streetLamp(parent, CX + Math.sin(a) * (R - 2.2), CZ + Math.cos(a) * (R - 2.2)); }
    // 2) 순환도로(반지름 135m) + 안쪽 흰 경계선 + 벤치 4
    //  v5.9.11 — 예전 방사형 보행로 5개(y .06 — 새 잔디 y .14 아래로 깔리며 먼 시점에 Z-fighting)는 없앴다. 그 자리는 굽은 산책로가 대신한다.
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring, 72), 3.6, .05, 0x566170, { closed: true, rough: .9 });
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring - 3.2, 72), .22, .062, 0xf4f1e6, { closed: true, rough: .9 });
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring + 3.2, 72), .22, .062, 0xf4f1e6, { closed: true, rough: .9 });
    for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .55; gardenBench(parent, CX + Math.sin(a) * (R - 4.5), CZ + Math.cos(a) * (R - 4.5), a + Math.PI); }

    // 3) 마천루 6채 — 가장 높은 랜드마크(144m) 중심 북쪽 + 은행·거래소·증권·오피스·핀테크
    (function landmarkTower() {                    // 중앙 랜드마크 — 계단식 셋백 + 원뿔 왕관 + 첨탑 (890,538)
      const x = 890, z = 538;
      slab(28, 24, 0, 7, x, z, steel);
      slab(29, 25, 7, 8.4, x, z, whiteM);
      slab(26, .4, 1.2, 5.6, x, z + 12.1, glassA);
      slab(.4, 22, 1.2, 5.6, x - 14.1, z, glassA);
      slab(.4, 22, 1.2, 5.6, x + 14.1, z, glassA);
      slab(18, 18, 8.4, 62, x, z, glassA);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) slab(2.0, 2.0, 8.4, 62, x + sx * 8.4, z + sz * 8.4, whiteM);
      bands(18, 18, 8.4, 62, 7.5, x, z, steel, .7);
      slab(14, 14, 62, 86, x, z, steel);
      slab(14.5, 14.5, 62, 63.4, x, z, whiteM);
      for (const s of [-1, 1]) slab(13, .3, 65, 84, x, z + s * 7.05, glassB);
      slab(.3, 13, 65, 84, x - 7.05, z, glassB);
      slab(.3, 13, 65, 84, x + 7.05, z, glassB);
      bands(14, 14, 62, 86, 8, x, z, whiteM, .5);
      slab(10.5, 10.5, 86, 112, x, z, glassB);
      bands(10.5, 10.5, 86, 112, 6.5, x, z, steel, .5);
      M.cone(parent, 7.4, 15, null, x, 119.5, z, { seg: 4, material: steel, ry: Math.PI / 4, shadow: false });
      cyl(parent, .32, .5, 16, null, x, 135, z, { seg: 8, material: goldM });
      M.sph(parent, 1.05, null, x, 143.4, z, { wseg: 10, hseg: 8, material: goldM });
      slab(12, .3, 5.6, 6.6, x, z + 12.2, goldM);
      slab(.3, 12, 5.6, 6.6, x - 14.2, z, goldM);
    })();
    (function bankTower() {                       // 은행 타워 — 3단 셋백 (800,600)
      const x = 800, z = 600;
      slab(22, 16, 0, 7, x, z, steel);
      slab(23, 17, 7, 8.2, x, z, whiteM);
      slab(.4, 26, 1.4, 5.4, x - 11.1, z, glassA);
      slab(18, .4, 1.4, 5.4, x, z + 8.1, glassA);
      slab(18, .4, 1.4, 5.4, x, z - 8.1, glassA);
      slab(15, 13, 8.2, 44, x, z, glassB);
      bands(15, 13, 8.2, 44, 7, x, z, steel, .6);
      slab(12, 10.5, 44, 68, x, z, glassA);
      bands(12, 10.5, 44, 68, 6.5, x, z, whiteM, .5);
      slab(9, 8, 68, 82, x, z, steel);
      slab(9.4, 8.4, 68, 69.2, x, z, whiteM);
      slab(3.4, .4, 3.0, 4.4, x - 11.2, z, goldM);
      cyl(parent, .18, .3, 12, null, x, 88, z, { seg: 6, material: goldM });
    })();
    (function exchangeTower() {                   // 거래소 타워 — 원통 유리 + 돔 + 첨탑 (975,560)
      const x = 975, z = 560;
      slab(20, 20, 0, 6.5, x, z, steel);
      slab(21, 21, 6.5, 7.8, x, z, whiteM);
      slab(19.5, .4, 1.2, 5.2, x, z + 9.2, glassB);
      slab(19.5, .4, 1.2, 5.2, x, z - 9.2, glassB);
      slab(19.5, .4, 1.2, 5.2, x - 10.2, z, glassB);
      cyl(parent, 6.6, 8.0, 68, null, x, 41.8, z, { seg: 18, material: glassB });
      for (const yy of [20, 34, 48, 62]) {
        const rr = 8.0 - (yy - 7.8) / 68 * 1.4 + .25;
        cyl(parent, rr, rr, .8, null, x, yy, z, { seg: 18, material: steel, shadow: false });
      }
      const dm = new T.Mesh(new T.SphereGeometry(6.6, 16, 8, 0, tau, 0, Math.PI / 2), steel);
      dm.position.set(x, 75.8, z); dm.castShadow = false; dm.receiveShadow = true; parent.add(dm);
      cyl(parent, .22, .35, 12, null, x, 88, z, { seg: 6, material: goldM });
      M.sph(parent, .5, null, x, 94.3, z, { wseg: 8, hseg: 6, material: goldM });
    })();
    (function securitiesTower() {                 // 증권 타워 — 유리 상자 + 옥상 헬리패드 (940,665)
      const x = 940, z = 665;
      slab(20, 18, 0, 6, x, z, steel);
      slab(21, 19, 6, 7.2, x, z, whiteM);
      slab(20.4, .4, 1.2, 4.8, x, z - 9.2, glassA);
      slab(.4, 18.4, 1.2, 4.8, x - 10.2, z, glassA);
      slab(13.5, 13.5, 7.2, 54, x, z, glassA);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) slab(1.6, 1.6, 7.2, 54, x + sx * 6.35, z + sz * 6.35, whiteM);
      bands(13.5, 13.5, 7.2, 54, 8, x, z, steel, .5);
      slab(14.2, 14.2, 54, 55.4, x, z, whiteM);
      cyl(parent, 5.4, 5.6, .36, null, x, 55.7, z, { seg: 24, material: darkM });
      const hp = new T.Mesh(new T.TorusGeometry(4.4, .16, 5, 28), whiteM);
      hp.rotation.x = Math.PI / 2; hp.position.set(x, 55.92, z); hp.castShadow = false; parent.add(hp);
      slab(.55, 3.6, 55.95, 56.1, x - .8, z, whiteM);
      slab(.55, 3.6, 55.95, 56.1, x + .8, z, whiteM);
      slab(2.2, .55, 55.95, 56.1, x, z, whiteM);
      slab(8, .4, 50.4, 51.4, x, z + 7.05, goldM);
    })();
    (function officeTower() {                     // 오피스 타워 — 흰 은회 + 청록 유리 3단 (820,680)
      const x = 820, z = 680;
      slab(24, 20, 0, 6, x, z, steel);
      slab(25, 21, 6, 7.2, x, z, whiteM);
      slab(23.4, .4, 1.2, 4.8, x, z + 10.2, glassB);
      slab(.4, 19.4, 1.2, 4.8, x + 12.2, z, glassB);
      slab(16, 14, 7.2, 38, x, z, whiteM);
      for (const s of [-1, 1]) slab(15, .3, 9, 36, x, z + s * 7.05, glassA);
      slab(.3, 13, 9, 36, x - 8.05, z, glassA);
      slab(.3, 13, 9, 36, x + 8.05, z, glassA);
      slab(12, 10.5, 38, 62, x, z, glassA);
      bands(12, 10.5, 38, 62, 6, x, z, steel, .5);
      slab(8, 7, 62, 76, x, z, steel);
      slab(8.5, 7.5, 76, 77.2, x, z, whiteM);
      cyl(parent, .2, .32, 10, null, x, 82, z, { seg: 6, material: goldM });
    })();
    (function fintechTower() {                    // 핀테크 타워 — 가늘게 좁아지는 꼭대기 (890,690)
      const x = 890, z = 690;
      slab(18, 16, 0, 5.5, x, z, steel);
      slab(19, 17, 5.5, 6.6, x, z, whiteM);
      slab(18.4, .4, 1.2, 4.4, x, z - 8.2, glassA);
      slab(11.5, 11.5, 6.6, 40, x, z, glassB);
      bands(11.5, 11.5, 6.6, 40, 6.5, x, z, whiteM, .5);
      slab(9, 9, 40, 58, x, z, steel);
      slab(9.5, 9.5, 40, 41.3, x, z, whiteM);
      slab(6.5, 6.5, 58, 68, x, z, glassA);
      slab(7, 7, 68, 69.2, x, z, whiteM);
      cyl(parent, .18, .3, 9, null, x, 73.6, z, { seg: 6, material: goldM });
      slab(7, .4, 32, 33, x, z + 6.05, goldM);
    })();

    // 4) v5.9.11 🌳 센트럴 보태니컬 파크 — 밝은 잔디 카펫 + 굽은 산책로 + 굽은 연못·잔교 + 목조 정자 2 + 화단 + 나무 4종
    //  · 예전 연두 잔디 원 4개(y .028 — 바깥 들판과 8.8cm 차이로 먼 시점에서 Z-fighting 줄무늬)는 없앴다.
    flatShape(parent, blobLoop(CX, CZ, 129.2, 84, 7, .004), .14, flatMat(0x4d8f2c, PO_LAWN));

    // 4-1) 굽은 산책로 — 광장 → 6개 마천루 포디움 / 순환도로 → 광장 (6개 방위). 모두 같은 돌빛이라 교차해도 이음매가 없다.
    const PARK_PATHS = [
      [[882, 561], [878, 557]],
      [[860, 590], [842, 598], [826, 601], [818, 600]],
      [[918, 581], [934, 588], [948, 586], [956, 574], [958, 566]],
      [[908, 615], [916, 638], [921, 650], [924, 655]],
      [[871, 614], [858, 642], [842, 664], [828, 664], [825, 663]],
      [[890, 621], [880, 646], [886, 666], [890, 676]],
      [[876, 562], [866, 546], [853, 525], [843, 504], [836, 484], [829, 473]],
      [[908, 564], [914, 546], [924, 524], [940, 504], [954, 488], [965, 483]],
      [[919, 598], [934, 590], [952, 587], [972, 590], [990, 600], [1004, 614], [1013, 629]],
      [[862, 606], [848, 615], [832, 626], [816, 638], [800, 648], [786, 652], [777, 654]],
      [[898, 622], [901, 644], [905, 666], [909, 686], [915, 702], [921, 716]],
      [[880, 621], [866, 640], [854, 660], [850, 680], [852, 698], [848, 712]]
    ];
    PARK_PATHS.forEach(function (p, i) { flatPath(parent, p, i < 6 ? 1.6 : 1.55, .162, 0xb9aa8d, false, 28); });

    // 4-2) 굽은 연못 — 동쪽 정원(중심 952, 614 · 동서 56m × 남북 33m) · 물결 테 · 수련잎 · 남쪽 나무 잔교
    const PCX = 952, PCZ = 614;
    const pondCtrl = [[924, 610], [930, 602], [942, 599], [954, 601], [962, 606], [964, 613], [972, 616], [980, 620], [978, 629], [966, 632], [954, 629], [944, 630], [932, 628], [924, 622]];
    const pondPts = curveClosed(pondCtrl);
    flatShape(parent, pondPts, .165, flatMat(0x5fc6ee, PO_WATER, { rough: .12, metal: .16 }));
    M.ribbon(parent, pondPts, 1.05, .20, null, { material: flatMat(0xb0a58e, PO_RIM), closed: true });
    M.ribbon(parent, pondPts, .16, .176, null, { material: flatMat(0xd9f6ff, PO_RIPPLE), closed: true });
    M.ribbon(parent, pondPts.map(function (p) { return [PCX + (p[0] - PCX) * .68, PCZ + (p[1] - PCZ) * .68]; }), .14, .176, null, { material: flatMat(0xd9f6ff, PO_RIPPLE), closed: true });
    for (const lp of [[-6.5, -1.0, .62], [4.2, 1.6, .55], [8.4, 8.8, .5], [-1.6, 9.0, .44], [-10.2, 2.6, .5]]) {
      cyl(parent, lp[2], lp[2], .04, 0x5aa860, PCX + lp[0], .176, PCZ + lp[1], { seg: 10, shadow: false });
    }
    woodDockAt(parent, 954, 635.2, 952, 624.6, 2.4);

    // 4-3) 화단 10곳 (흙 둔덕 + 꽃 + 돌 테두리)
    const HUB_BEDS = [
      [858, 542, 4.2, 3.2], [924, 572, 3.8, 3.0], [992, 622, 4.4, 3.2], [868, 652, 4.8, 3.2], [922, 500, 4.0, 3.0],
      [976, 664, 4.2, 3.2], [830, 558, 4.4, 3.4], [912, 698, 3.2, 4.4], [1006, 572, 3.6, 4.4], [928, 474, 3.2, 3.6]
    ];
    HUB_BEDS.forEach(function (b, i) { flowerBedAt(parent, b[0], b[1], b[2], b[3], 71 + i * 7, [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff]); });

    // 4-4) 목조 정자 2 + 벤치 · 가로등
    const GAZEBOS = [[854, 500, 3.7], [996, 640, 3.7]];
    gazeboAt(parent, 854, 500, 3.6, 11);
    gazeboAt(parent, 996, 640, 3.6, 22);
    gardenBench(parent, 919, 613, Math.PI / 2);
    gardenBench(parent, 987, 620, -Math.PI / 2);
    gardenBench(parent, 952, 594.5, 0);
    gardenBench(parent, 960, 638.5, Math.PI);
    gardenBench(parent, 846, 511, 2.51);
    gardenBench(parent, 1004, 649, -2.42);
    for (const lp of [[961, 592], [984, 612], [931.4, 621.6], [957.4, 636.2], [870, 532], [930, 512], [1000, 598], [778, 644], [862, 690], [1012, 578]]) streetLamp(parent, lp[0], lp[1]);

    // 4-5) 나무 4종 — 연못 둘레 벚꽃·단풍, 정자 곁 소나무 + 뿌려 심기
    const PODIUMS = [[890, 538, 34, 30, 0], [800, 600, 28, 24, 1.681], [975, 560, 27, 27, -1.231], [940, 665, 27, 26, -2.554], [823, 679, 26, 23, 2.497], [890, 690, 25, 23, Math.PI]];
    function nearPodium(x, z, m) {
      for (const p of PODIUMS) {
        const dx = x - p[0], dz = z - p[1], cs = Math.cos(p[4]), sn = Math.sin(p[4]);
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        if (Math.abs(lx) < p[2] / 2 + m + 1.0 && Math.abs(lz) < p[3] / 2 + m + 1.0) return true;
      }
      return false;
    }
    function nearParkPath(x, z, m) {
      for (const p of PARK_PATHS) for (let i = 0; i + 1 < p.length; i++) if (M.distToSeg(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]) < m) return true;
      return false;
    }
    function inPond(x, z, m) { return Math.hypot((x - PCX) / 30.5, (z - 615) / 17.5) < 1 + (m || 0) / 17.5; }
    function hubFree(x, z, m) {
      const r = Math.hypot(x - CX, z - CZ);
      if (r < R + 3.5 + m || r > 127.5 - m) return false;
      if (nearPodium(x, z, m + 1.2)) return false;
      if (nearParkPath(x, z, 2.6 + m)) return false;
      if (inPond(x, z, 3.0 + m)) return false;
      for (const q of GAZEBOS) if (Math.hypot(x - q[0], z - q[1]) < q[2] + 3.4 + m) return false;
      for (const b of HUB_BEDS) if (Math.abs(x - b[0]) < b[2] + 1.6 + m && Math.abs(z - b[1]) < b[3] + 1.6 + m) return false;
      return true;
    }
    const placedTrees = [];
    const HUB_TREES = [
      [934, 596, 1.02, 2], [940, 588, .88, 2], [972, 636, 1.0, 2], [988, 630, .9, 2], [924, 634, .86, 3], [988, 604, .84, 3],
      [946, 596, .82, 0], [976, 606, .9, 0],
      [845, 507, .95, 1], [858, 494, .8, 1], [988, 648, .95, 1], [1002, 632, .82, 1],
      [862, 554, .9, 2], [874, 536, .84, 2], [898, 468, .95, 3], [918, 486, .86, 3],
      [942, 478, .9, 0], [962, 492, .84, 2], [998, 588, .9, 2], [1010, 572, .8, 0],
      [990, 668, .9, 3], [972, 686, .86, 2], [948, 706, .9, 0], [930, 718, .8, 1],
      [864, 692, .9, 0], [838, 710, .86, 3], [800, 634, .9, 2], [780, 618, .82, 0],
      [764, 574, .9, 1], [784, 552, .86, 2], [808, 564, .8, 0], [836, 572, .84, 3],
      [852, 586, .8, 2], [820, 632, .82, 0], [866, 634, .84, 2], [880, 656, .8, 1],
      [884, 628, .78, 3], [904, 648, .72, 2], [940, 640, .76, 0], [936, 546, .88, 2],
      [952, 528, .8, 0], [972, 540, .78, 3], [878, 492, .82, 0], [960, 474, .84, 1]
    ];
    for (const t of HUB_TREES) {
      if (!hubFree(t[0], t[1], 1.0)) continue;
      let clash = false;
      for (const q of placedTrees) if (Math.hypot(q[0] - t[0], q[1] - t[1]) < 3.6) { clash = true; break; }
      if (clash) continue;
      parkTree(parent, t[0], t[1], t[2] * 1.3, t[3], Math.round(t[0] * 7 + t[1]));
      placedTrees.push([t[0], t[1]]);
    }
    (function scatter() {
      const rnd = seededRnd(20261229);
      const kinds = [0, 2, 3, 1, 0, 2, 3, 0, 1, 2];
      let placed = 0, tries = 0;
      while (placed < 46 && tries < 1800) {
        tries++;
        const a = rnd() * tau, rr = 34 + rnd() * 92;
        const x = CX + Math.sin(a) * rr, z = CZ + Math.cos(a) * rr;
        if (!hubFree(x, z, 2.4)) continue;
        let ok = true;
        for (const q of placedTrees) if (Math.hypot(q[0] - x, q[1] - z) < 5.0) { ok = false; break; }
        if (!ok) continue;
        parkTree(parent, x, z, .95 + rnd() * .55, kinds[Math.floor(rnd() * kinds.length)], placed * 13 + 5);
        placedTrees.push([x, z]); placed++;
      }
    })();
    (function scatterBush() {
      const rnd = seededRnd(8811);
      let n = 0, tries = 0;
      while (n < 26 && tries < 500) {
        tries++;
        const a = rnd() * tau, rr = 36 + rnd() * 88;
        const x = CX + Math.sin(a) * rr, z = CZ + Math.cos(a) * rr;
        if (!hubFree(x, z, 2.0)) continue;
        let ok = true;
        for (const q of placedTrees) if (Math.hypot(q[0] - x, q[1] - z) < 2.8) { ok = false; break; }
        if (!ok) continue;
        bushClump(parent, x, z, 1.05 + rnd() * .4, n % 2 ? 0x5a9c56 : 0x6bb262);
        n++;
      }
    })();

    // 5) v5.9.11 🏬 낮은 유리 상가 포디움 — 6채 마천루 기단을 감싼다 (정면은 광장 쪽)
    retailPodium(parent, 890, 538, 34, 30, 0, 0);
    retailPodium(parent, 800, 600, 28, 24, 1.681, 1);
    retailPodium(parent, 975, 560, 27, 27, -1.231, 2);
    retailPodium(parent, 940, 665, 27, 26, -2.554, 3);
    retailPodium(parent, 823, 679, 26, 23, 2.497, 4);
    retailPodium(parent, 890, 690, 25, 23, Math.PI, 0);

    // 6) 안내판
    for (const s of [-1, 1]) cyl(parent, .16, .2, 4.2, WOOD, 964 + s * 2.6, 2.1, 462, { seg: 6 });
    M.textPlane(parent, ['🏦 금융허브', 'Financial Hub'], 7.4, 964, 4.1, 462, { color: '#fff', bg: '#123248', px: 84 });
  }

  // ════════════════════════════════════════════════════════════════════════════════════════
  // v5.9.13 — 🗽 맨해튼 100동: 금융허브 순환도로 둘레 「바둑판 애비뉴」 스카이라인 (InstancedMesh)
  //  · 기존 금융허브 마천루 6동(센트럴파크 안)은 그대로 두고, 그 바깥 빈 들판에 마천루 96동을 더 세운다
  //    (합계 102동 · 높이 22~174m): ① 북동 애비뉴(주 무대 — 맨해튼 미드타운, 46동) ② 북서 들판·외곽 철도 밖(24동)
  //    ③ 달빛 정원 마을 동쪽 강변(10동) ④ 서쪽 강 건너 강변 반도(16동).
  //  · 겹침 0: 순환도로 바깥(r 146+α) · 금융허브 중앙역 호(r 130~190 · 각 ±0.46rad) · 외곽 철도(중심선 11.5m+α) ·
  //    달빛 정원 마을(r 106+α) · 하늘공항·로켓 마을 부지 · 강/호수(MV.inWater 4m+α) · 허브 연결 도로 3개 ·
  //    4차선 대순환 버스길 · 바깥 언덕(타원 1+α) · 입구 카페 대로(x 1022~1124 · z 550~618) 를 모두 피해 판정한다.
  //  · 공용 창문 격자 캔버스 텍스처(6칸×6층 타일): 낮에는 청회색 유리 커튼월(map)이 반짝이고, 밤(🌙 야경 모드 —
  //    PetApp.setNightMode)에는 emissiveMap 이 켜져 따뜻한 노랑·시안 창문 불빛 + 청록/하양 네온 첨탑·옥상 조명이 빛난다.
  //  · 드로우콜: 창문 커튼월 상자 + 사선 유리 왕관(그림자 포함 +4) · 처마·기단·옥상(trim 상자) 1 · 첨탑·안테나(cone) 1 ·
  //    네온 띠(상자) 1 · 네온 첨탑 소매(cone) 1 · 빨간 항공 장애등(구) 1 · 대로 바닥(평면) 1 = 10콜 이하
  //    (모두 map 이 있는 재질이라 bakeStatic 이 합치지 않고 InstancedMesh 그대로 남는다 — 밤 조명을 직접 끄고 켠다).
  // ════════════════════════════════════════════════════════════════════════════════════════
  function buildManhattan(parent) {
    const HUX = HUB.x, HUZ = HUB.z;                 // 금융허브 중심 (890,590)
    const rnd = seededRnd(20270113);
    // ── 1) 기존 시설 장애물 표본 ────────────────────────────────────────────────────────────
    const rail = M.loop.pathSamples(1600);
    const bus = M.busRouteInfo, busPts = [];
    for (let i = 0; i < 600; i++) { const bp = bus.at(i / 600 * bus.len); busPts.push([bp[0], bp[2]]); }
    const hills = M.buildHills ? M.buildHills() : [];
    const hRoads = HUB_ROADS || [];
    function dSeg(px, pz, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = t < 0 ? 0 : (t > 1 ? 1 : t);
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    }
    function nearPts(pts, x, z) {
      let m = 1e18;
      for (let i = 0; i < pts.length; i++) { const dx = x - pts[i][0], dz = z - pts[i][1], d = dx * dx + dz * dz; if (d < m) m = d; }
      return Math.sqrt(m);
    }
    function hillD(h, x, z) {
      const dx = x - h.x, dz = z - h.z, c = Math.cos(-h.ang), s = Math.sin(-h.ang);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const nx = lx / h.R, nz = lz / h.r2;
      return Math.sqrt(nx * nx + nz * nz);
    }
    const ST_TH = Math.atan2(817.65 - HUX, 460.57 - HUZ);   // 금융허브 중앙역 호의 중심 방위
    function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= tau; while (d < -Math.PI) d += tau; return d; }
    // 막힌 이유(문자열) 또는 null. rad = 건물 반지름(반대각) + 여유.
    function blocked(x, z, rad) {
      const dx = x - HUX, dz = z - HUZ, r = Math.hypot(dx, dz);
      if (r < 146 + rad) return 'hub';                                      // 순환도로 바깥 가장자리(138.6) + 보도
      if (r < 190 + rad && Math.abs(angDiff(Math.atan2(dx, dz), ST_TH)) < 0.46 + rad / 150) return 'station';
      if (nearPts(rail, x, z) < 11.5 + rad) return 'rail';
      if (Math.hypot(x - 1200, z - 600) < 106 + rad) return 'moon';
      if (x > 1336 - rad && x < 1634 + rad && z > -299 - rad && z < 119 + rad) return 'airport';
      if (x > 1014 - rad && x < 1354 + rad && z > -304 - rad && z < 214 + rad) return 'rocket';
      if (x > 1022 - rad && x < 1124 + rad && z > 550 - rad && z < 618 + rad) return 'street';
      if (M.inWater(x, z, 4 + rad)) return 'water';
      for (let q = 0; q < hRoads.length; q++) {
        const rd = hRoads[q];
        for (let k = 0; k + 1 < rd.length; k++) if (dSeg(x, z, rd[k][0], rd[k][1], rd[k + 1][0], rd[k + 1][1]) < 6.5 + rad) return 'road';
      }
      if (nearPts(busPts, x, z) < 10 + rad) return 'bus';
      for (let q = 0; q < hills.length; q++) {
        const h = hills[q], mn = Math.min(h.R, h.r2);
        if (hillD(h, x, z) < 1 + (rad + 12) / mn) return 'hill';
      }
      return null;
    }

    // ── 2) 바둑판 격자 — 30m(거리) × 42m(대로 간격). 후보 자리마다 장애물 판정 ───────────────
    const PU = 30, PV = 42, FW = 21, FD = 24, RAD = Math.hypot(FW / 2, FD / 2) + 0.5;   // RAD ≈ 16.4
    const cand = [];
    for (let i = -16; i <= 18; i++) for (let j = -10; j <= 8; j++) {
      const x = HUX + i * PU, z = HUZ + j * PV;
      if (x < 400 || x > 1480 || z < 190 || z > 860) continue;
      if (blocked(x, z, RAD)) continue;
      const grp = (x < 660 ? 'W' : (x < 965 && z < 480 ? 'N' : (x >= 1300 ? 'E' : 'C')));
      cand.push({ i: i, j: j, x: x, z: z, grp: grp });
    }
    // 구역별 정원과 「맨해튼 중심(마천루 피크)」 — 피크에 가까운 자리부터 고른다.
    const QUOTA = { C: 48, N: 24, E: 8, W: 16 };
    const PEAK = { C: [1165, 420], N: [830, 355], E: [1355, 500], W: [540, 620] };
    const pick = [];
    ['C', 'N', 'E', 'W'].forEach(function (g) {
      const arr = cand.filter(function (c) { return c.grp === g; });
      const pk = PEAK[g];
      arr.forEach(function (c) { c.score = Math.hypot(c.x - pk[0], c.z - pk[1]) + rnd() * 30; });
      arr.sort(function (a, b) { return a.score - b.score; });
      arr.slice(0, QUOTA[g]).forEach(function (c, r) { c.rank = r; pick.push(c); });
    });
    // 높이 — 피크에서 가장 높고 바깥으로 갈수록 낮아지는 계단식 스카이라인 (20m~175m)
    const HC = [174, 163, 153, 146, 138, 130, 122, 115, 109, 103, 98, 93, 89, 85, 81, 77, 73, 70, 67, 64, 61, 58, 55, 52, 50, 48, 46, 44, 42, 40, 38, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 26, 25, 24, 24, 23, 22];
    const HN = [106, 98, 90, 83, 77, 71, 66, 61, 57, 53, 49, 46, 43, 40, 38, 36, 34, 32, 30, 28, 27, 26, 25, 24];
    const HE = [72, 64, 57, 51, 46, 41, 37, 33];
    const HW = [88, 80, 73, 67, 61, 56, 51, 47, 43, 40, 37, 34, 32, 30, 28, 26];
    const HTAB = { C: HC, N: HN, E: HE, W: HW };
    pick.forEach(function (t) { const tb = HTAB[t.grp]; t.h = tb[Math.min(t.rank, tb.length - 1)]; });

    // ── 3) 공용 캔버스 텍스처 — 6칸 × 6층 창문 격자 타일 (1타일 = 19.8m × 22.2m) ────────────
    const TW = 6, TH = 6, TILE_W = 19.8, TILE_H = 22.2, CX = 64, CS = TW * CX;
    const dayTex = (function () {
      const c = document.createElement('canvas'); c.width = c.height = CS;
      const g = c.getContext('2d'), r2 = seededRnd(4411);
      g.fillStyle = '#c3d6e3'; g.fillRect(0, 0, CS, CS);
      for (let cy = 0; cy < TH; cy++) for (let cx = 0; cx < TW; cx++) {
        const x0 = cx * CX, y0 = cy * CX, l = 0.86 + r2() * 0.14;
        g.fillStyle = '#a8c0d2'; g.fillRect(x0, y0 + 53, CX, 11);                     // 층 사이 스팬드럴 띠
        const gr = g.createLinearGradient(x0, y0 + 2, x0 + CX, y0 + 53);             // 유리 판 — 하늘빛 반사
        gr.addColorStop(0, 'rgb(' + Math.round(242 * l) + ',' + Math.round(250 * l) + ',' + Math.round(255 * l) + ')');
        gr.addColorStop(0.55, 'rgb(' + Math.round(206 * l) + ',' + Math.round(231 * l) + ',' + Math.round(246 * l) + ')');
        gr.addColorStop(1, 'rgb(' + Math.round(165 * l) + ',' + Math.round(203 * l) + ',' + Math.round(228 * l) + ')');
        g.fillStyle = gr; g.fillRect(x0 + 2, y0 + 2, CX - 4, 49);
        g.fillStyle = 'rgba(142,168,188,.95)';                                        // 세로 창틀(멀리언)
        g.fillRect(x0, y0, 2, 53); g.fillRect(x0 + 32, y0, 2, 53);
        if (r2() < 0.34) { g.fillStyle = 'rgba(255,255,255,.62)'; g.fillRect(x0 + 5 + r2() * 18, y0 + 6, 12 + r2() * 12, 16 + r2() * 6); }
      }
      const t = new T.CanvasTexture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      const an = (M.renderer && M.renderer.capabilities) ? M.renderer.capabilities.getMaxAnisotropy() : 0;
      if (an) t.anisotropy = Math.min(4, an);
      return t;
    })();
    const nightTex = (function () {
      const c = document.createElement('canvas'); c.width = c.height = CS;
      const g = c.getContext('2d'), r2 = seededRnd(8823);
      g.fillStyle = '#000000'; g.fillRect(0, 0, CS, CS);
      for (let cy = 0; cy < TH; cy++) for (let cx = 0; cx < TW; cx++) {
        if (r2() < 0.40) continue;                                                    // 꺼진 창
        const x0 = cx * CX, y0 = cy * CX, t = r2(), v = 0.72 + r2() * 0.28;
        if (t < 0.50) g.fillStyle = 'rgb(' + Math.round(255 * v) + ',' + Math.round(205 * v) + ',' + Math.round(118 * v) + ')';           // 따뜻한 노랑
        else if (t < 0.76) g.fillStyle = 'rgb(' + Math.round(255 * v) + ',' + Math.round(242 * v) + ',' + Math.round(212 * v) + ')';       // 전구색 흰빛
        else g.fillStyle = 'rgb(' + Math.round(96 * v) + ',' + Math.round(222 * v) + ',' + Math.round(255 * v) + ')';                     // 시안 사무실
        if (r2() < 0.24) g.fillRect(x0 + 4, y0 + 4, CX - 8, 23);                      // 블라인드 반쯤 내린 창
        else { g.fillRect(x0 + 4, y0 + 4, 25, 46); g.fillRect(x0 + 35, y0 + 4, 25, 46); }
      }
      const t = new T.CanvasTexture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      return t;
    })();
    const whiteTex = (function () {
      const c = document.createElement('canvas'); c.width = c.height = 4;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 4, 4);
      return new T.CanvasTexture(c);
    })();
    const asphaltTex = (function () {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'), r2 = seededRnd(7711);
      g.fillStyle = '#c8ccd2'; g.fillRect(0, 0, 64, 64);
      for (let k = 0; k < 420; k++) { const v = 170 + Math.floor(r2() * 60); g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 6) + ',.55)'; g.fillRect(Math.floor(r2() * 64), Math.floor(r2() * 64), 1 + Math.floor(r2() * 2), 1 + Math.floor(r2() * 2)); }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
    })();

    // 공용 재질 — map 이 있는 재질은 bakeStatic 이 합치지 않고 InstancedMesh 그대로 남긴다.
    const matGlass = new T.MeshStandardMaterial({ color: 0xffffff, map: dayTex, emissive: 0xffffff, emissiveMap: nightTex, emissiveIntensity: 0, roughness: 0.38, metalness: 0.04 });
    matGlass.onBeforeCompile = function (sh) {
      // 인스턴스마다 창문 격자가 늘어나지 않게 — aWin = (가로 타일 수, 세로 타일 수, 가로 어긋남, 세로 어긋남)
      sh.vertexShader = 'attribute vec4 aWin;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_UV\n  vUv = vUv * aWin.xy + aWin.zw;\n#endif');
    };
    matGlass.customProgramCacheKey = function () { return 'mhGlass1'; };
    const matTrim = new T.MeshStandardMaterial({ color: 0xffffff, map: whiteTex, roughness: 0.62, metalness: 0.18 });
    const matNeon = new T.MeshBasicMaterial({ color: new T.Color(0.56, 0.62, 0.66), map: whiteTex });   // 낮엔 연한 회청 · 밤엔 밝게
    const matGround = new T.MeshStandardMaterial({ color: 0xffffff, map: asphaltTex, roughness: 0.95, metalness: 0.0 });

    // ── 4) 단위 지오메트리 (아래가 y=0) ─────────────────────────────────────────────────────
    function unitBox() { const g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; }
    function unitCone() { const g = new T.ConeGeometry(1, 1, 4); g.translate(0, 0.5, 0); g.rotateY(Math.PI / 4); return g; }   // 4각 첨탑(밑변 반지름 1)
    function unitSphere() { return new T.SphereGeometry(1, 8, 6); }
    function unitPlane() { const g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; }
    function unitWedge() {
      // 사선 유리 왕관(BoA형) — 밑면 y=0, 북쪽(z=-.5) 꼭대기 y=1 → 남쪽(z=+.5) y=.45 로 기운다.
      const A = [-.5, 0, -.5], B = [.5, 0, -.5], C = [.5, 0, .5], Dv = [-.5, 0, .5];
      const E = [-.5, 1, -.5], F = [.5, 1, -.5], G = [.5, .45, .5], Hh = [-.5, .45, .5];
      const quads = [[A, B, C, Dv, 0], [E, Hh, G, F, 0], [A, E, F, B, 1], [Dv, C, G, Hh, 1], [B, F, G, C, 2], [A, Dv, Hh, E, 2]];
      const pos = [], uv = [];
      quads.forEach(function (q) {
        [q[0], q[1], q[2], q[0], q[2], q[3]].forEach(function (v) {
          pos.push(v[0], v[1], v[2]);
          if (q[4] === 0) uv.push(v[0] + .5, v[2] + .5); else if (q[4] === 1) uv.push(v[0] + .5, v[1]); else uv.push(v[2] + .5, v[1]);
        });
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    }

    // 인스턴스 목록 — 상자: {x,y,z,w,h,d,col} / 콘·구: {x,y,z,r,h,col} / 지면: {x,y,z,len,wid,col}
    const glass = [], slant = [], trim = [], spire = [], neonBox = [], neonCone = [], beacon = [], ground = [];
    const TINTS = [0xd2e4f0, 0xc4dbeb, 0xdcebf4, 0xbcd4e4, 0xe4eef5, 0xcbdce8, 0xc0d6e2, 0xe0dccf, 0xe6e9e4, 0xb2cfe2, 0xcee2ef, 0xa9c9dd];
    const BASE_TINTS = [0xb3c9d8, 0xc0d2de, 0xcfc6b2, 0xadc3d3, 0xc6d5df, 0xb8ccd9];
    const TRIMS = [0xd2dbe2, 0xc3cfd8, 0xb6c3cd, 0xe0d8c4, 0xa9b7c2, 0x9aa9b6];
    const NEONS = [0x7ff0ff, 0xa8f6ff, 0xeaffff, 0x9bffe6, 0xcfe9ff];
    function pickOf(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
    function winTiles(w, h) {
      return [Math.max(1, Math.round(w / TILE_W)), Math.max(1, Math.round(h / TILE_H)), Math.floor(rnd() * 64) / 64, Math.floor(rnd() * 64) / 64];
    }
    function pushGlass(x, y0, z, w, h, d, col) { glass.push({ x: x, y0: y0, z: z, w: w, h: h, d: d, col: col, win: winTiles(w, h) }); }
    function pushSlant(x, y0, z, w, h, d, col) { slant.push({ x: x, y0: y0, z: z, w: w, h: h, d: d, col: col, win: winTiles(w, h) }); }
    function tBox(x, y0, z, w, h, d, col) { trim.push({ x: x, y0: y0, z: z, w: w, h: h, d: d, col: col }); }
    function sCone(x, y0, z, r, h, col) { spire.push({ x: x, y0: y0, z: z, r: r, h: h, col: col }); }
    function nBox(x, y0, z, w, h, d, col) { neonBox.push({ x: x, y0: y0, z: z, w: w, h: h, d: d, col: col }); }
    function nCone(x, y0, z, r, h, col) { neonCone.push({ x: x, y0: y0, z: z, r: r, h: h, col: col }); }
    function bLight(x, y, z, r) { beacon.push({ x: x, y: y, z: z, r: r, col: 0xff2418 }); }

    // ── 5) 마천루 96동 — 복제품 없이 높이·양식·색을 하나씩 정한다 ─────────────────────────────
    const styles = { deco: 0, slant: 0, box: 0, low: 0 };
    pick.forEach(function (t) {
      const w = Math.round((20.4 + rnd() * 2.8) * 2) / 2, d = Math.round((21.4 + rnd() * 3.2) * 2) / 2;
      const x = t.x, z = t.z, h = t.h, tint = pickOf(TINTS);
      t.w = w; t.d = d;
      // 1층 상가 기단(높은 건물만) — 넓은 유리 기단 + 흰 처마
      if (h >= 34) {
        pushGlass(x, 0, z, w + 2.6, 6.2, d + 2.6, pickOf(BASE_TINTS));
        tBox(x, 6.2, z, w + 3.4, 0.55, d + 3.4, 0xc9d5de);
      }
      let style;
      if (h >= 100) style = rnd() < 0.55 ? 'deco' : 'slant';
      else if (h >= 66) { const q = rnd(); style = q < 0.28 ? 'deco' : (q < 0.50 ? 'slant' : 'box'); }
      else if (h >= 34) { const q = rnd(); style = q < 0.16 ? 'deco' : (q < 0.27 ? 'slant' : 'box'); }
      else style = 'low';
      styles[style]++;
      t.style = style;
      const neonCol = pickOf(NEONS);
      if (style === 'deco') {
        // ── 계단식 아르데코 타워(엠파이어형): 4단 셋백 + 금/은 첨탑 + 네온 소매 + 장애등 ──
        const t1 = h * 0.60, t2 = h * 0.80, t3 = h * 0.93;
        pushGlass(x, 0, z, w, t1, d, tint);
        tBox(x, t1, z, w + 1.0, 0.7, d + 1.0, 0xc9d5de);
        pushGlass(x, t1, z, w * 0.78, t2 - t1, d * 0.78, tint);
        tBox(x, t2, z, w * 0.78 + 0.9, 0.6, d * 0.78 + 0.9, 0xc9d5de);
        pushGlass(x, t2, z, w * 0.58, t3 - t2, d * 0.58, tint);
        tBox(x, t3, z, w * 0.58 + 0.8, 0.55, d * 0.58 + 0.8, pickOf(TRIMS));
        pushGlass(x, t3, z, w * 0.42, h - t3, d * 0.42, tint);
        tBox(x, h, z, w * 0.42 + 0.7, 0.75, d * 0.42 + 0.7, rnd() < 0.5 ? 0xf3c24e : 0xe2e9ef);
        const sp = Math.max(9, h * 0.26 + rnd() * 6);
        sCone(x, h + 0.4, z, w * 0.42 * 0.30, sp, rnd() < 0.5 ? 0xf3c24e : 0xdfe7ee);
        if (h >= 58) nCone(x, h + 0.5, z, w * 0.42 * 0.42, sp * 0.70, neonCol);
        bLight(x, h + 0.4 + sp + 0.8, z, 1.05);
        nBox(x, t3 - 0.2, z, w * 0.58 + 1.3, 0.5, d * 0.58 + 1.3, neonCol);
      } else if (style === 'slant') {
        // ── 사선 유리 커튼월 왕관(BoA형): 상부가 북쪽으로 솟은 사선 지붕 + 꼭대기 네온 라인 ──
        const sh = h * 0.85;
        pushGlass(x, 0, z, w, sh, d, tint);
        tBox(x, sh - 0.35, z, w + 0.9, 0.7, d + 0.9, pickOf(TRIMS));
        pushSlant(x, sh, z, w, h - sh + 0.05, d, tint);
        nBox(x, h - 0.3, z - d * 0.44, w + 0.3, 0.5, 0.8, neonCol);
        bLight(x, h + 0.6, z - d * 0.44, 0.95);
      } else {
        // ── 박스형 유리 오피스: 처마 + 옥상 기계실 + 안테나 + 네온 옥상 띠 ──
        const capH = style === 'low' ? Math.max(1.2, h * 0.06) : 1.0;
        pushGlass(x, 0, z, w, h - capH, d, tint);
        tBox(x, h - capH, z, w + 1.2, 0.9, d + 1.2, pickOf(TRIMS));
        tBox(x + (rnd() - 0.5) * w * 0.24, h - 0.15, z + (rnd() - 0.5) * d * 0.24, w * (style === 'low' ? 0.38 : 0.5), style === 'low' ? 1.5 + rnd() * 1.4 : 2.6 + rnd() * 1.8, d * (style === 'low' ? 0.38 : 0.5), pickOf(TRIMS));
        if (h >= 64) {
          const antH = h * 0.10 + 5 + rnd() * 7;
          sCone(x, h + 3.2, z, 0.55, antH, 0xd7dee5);
          bLight(x, h + 3.2 + antH + 0.6, z, 0.95);
        } else if (h >= 22 && rnd() < (style === 'low' ? 0.35 : 0.45)) {
          sCone(x, h + 1.2, z, 0.3, 4.5 + rnd() * 3.5, 0xcbd5dd);
          if (h >= 40) bLight(x, h + 1.2 + 7.4, z, 0.55);
          else if (rnd() < 0.4) bLight(x + w * 0.26, h + 2.6, z - d * 0.26, 0.55);
        } else if (h >= 38) bLight(x + w * 0.26, h + 2.7, z - d * 0.26, 0.6);
        if (h >= 74 || (h >= 52 && rnd() < 0.42)) nBox(x, h - 2.4, z, w + 1.7, 0.6, d + 1.7, neonCol);
      }
    });

    // ── 6) 기존 금융허브 마천루 6동 — 옥상 조명 띠 · 네온 첨탑 소매 · 빨간 장애등 ────────────
    //  (칸막이 상자는 새 인스턴스일 뿐 — 새 그리기 호출은 늘지 않는다)
    nBox(HUB.x, 111.4, 538, 12.2, 0.6, 12.2, 0x9ff4ff);          // 중앙 랜드마크(144m) — 최상단 유리 셋백 띠
    nCone(HUB.x, 127.2, 538, 1.35, 13.6, 0xeaffff);              //   금빛 첨탑을 감싸는 하얀 네온 소매
    bLight(HUB.x, 145.2, 538, 1.1);
    nBox(800, 81.4, 600, 10.3, 0.55, 9.3, 0x7ff0ff);             // 은행 타워
    bLight(800, 94.7, 600, 0.95);
    nBox(975, 74.6, 560, 14.8, 0.5, 14.8, 0x9bffe6);             // 거래소 타워(돔 아래)
    bLight(975, 95.5, 560, 0.9);
    nBox(940, 53.7, 665, 15.3, 0.5, 15.3, 0xeaffff);             // 증권 타워(헬리패드 테)
    bLight(945.2, 57.4, 659.8, 0.8);
    nBox(820, 75.7, 680, 9.8, 0.5, 8.8, 0x7ff0ff);               // 오피스 타워
    bLight(820, 87.6, 680, 0.9);
    nBox(890, 68.1, 690, 8.3, 0.5, 8.3, 0xa8f6ff);               // 핀테크 타워
    bLight(890, 78.8, 690, 0.9);

    // ── 7) 대로 바닥 — 줄(j)마다 바로 남쪽 경계에 아스팔트 대로 + 가장자리 흰 선 + 중앙 노란 점선 ──
    const rows = {};
    pick.forEach(function (t) { (rows[t.j] = rows[t.j] || []).push(t); });
    Object.keys(rows).forEach(function (jk) {
      const j = +jk, arr = rows[jk].slice().sort(function (a, b) { return a.i - b.i; });
      let a = 0;
      while (a < arr.length) {
        let b = a;
        while (b + 1 < arr.length && arr[b + 1].i === arr[b].i + 1) b++;
        if (b > a) {
          const x0 = arr[a].x - 12.5, x1 = arr[b].x + 12.5, cz = HUZ + (j + 0.5) * PV, len = x1 - x0, cx = (x0 + x1) / 2;
          ground.push({ x: cx, y: 0.04, z: cz, len: len, wid: 14, col: 0x6e7a88 });
          for (const s of [-1, 1]) tBox(cx, 0.04, cz + s * 6.0, len - 1.6, 0.09, 0.45, 0xeef0ea);
          for (let dx = -len / 2 + 3.4; dx < len / 2 - 3.4; dx += 7.2) tBox(cx + dx, 0.04, cz, 2.6, 0.1, 0.34, 0xf5c93f);
        }
        a = b + 1;
      }
    });
    // 건물마다 보도 슬래브(아스팔트 위 0.18m)
    pick.forEach(function (t) {
      tBox(t.x, 0, t.z, t.w + 3.2, 0.18, t.d + 3.0, (Math.abs(Math.round(t.x + t.z)) % 3 === 0) ? 0xb0aca2 : 0xbab4a8);
    });

    // ── 8) InstancedMesh 굽기 ────────────────────────────────────────────────────────────────
    function makeIM(geo, mat, items, opt) {
      opt = opt || {};
      const m = new T.InstancedMesh(geo, mat, items.length);
      const mtx = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(), c = new T.Color();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        let sx, sy, sz;
        if (opt.kind === 'cone') { sx = it.r / 0.7071; sz = sx; sy = it.h; v.set(it.x, it.y0, it.z); }
        else if (opt.kind === 'sphere') { sx = sy = sz = it.r; v.set(it.x, it.y, it.z); }
        else if (opt.kind === 'plane') { sx = it.len; sy = 1; sz = it.wid; v.set(it.x, it.y, it.z); }
        else { sx = it.w; sy = it.h; sz = it.d; v.set(it.x, it.y0, it.z); }
        e.set(0, 0, 0); q.setFromEuler(e);
        sc.set(sx, sy, sz);
        mtx.compose(v, q, sc); m.setMatrixAt(i, mtx);
        if (it.col !== undefined) { c.setHex(it.col); m.setColorAt(i, c); }
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = opt.shadow !== false; m.receiveShadow = opt.receive !== false;
      m.userData.skyline = true;
      parent.add(m);
      return m;
    }
    function attachWin(geo, items) {
      const arr = new Float32Array(items.length * 4);
      for (let i = 0; i < items.length; i++) { const q = items[i].win; arr[i * 4] = q[0]; arr[i * 4 + 1] = q[1]; arr[i * 4 + 2] = q[2]; arr[i * 4 + 3] = q[3]; }
      geo.setAttribute('aWin', new T.InstancedBufferAttribute(arr, 4));
    }
    const gBox = unitBox();
    attachWin(gBox, glass);
    makeIM(gBox, matGlass, glass, { shadow: true });
    const gWedge = unitWedge();
    attachWin(gWedge, slant);
    makeIM(gWedge, matGlass, slant, { shadow: true });
    makeIM(unitBox(), matTrim, trim, { shadow: false });
    makeIM(unitCone(), matTrim, spire, { shadow: false, kind: 'cone' });
    makeIM(unitBox(), matNeon, neonBox, { shadow: false, receive: false });
    makeIM(unitCone(), matNeon, neonCone, { shadow: false, receive: false, kind: 'cone' });
    makeIM(unitSphere(), matNeon, beacon, { shadow: false, receive: false, kind: 'sphere' });
    makeIM(unitPlane(), matGround, ground, { shadow: false, receive: true, kind: 'plane' });

    // ── 9) 밤 조명 — 낮(0)엔 꺼짐 · 야경 모드(1)에서 창문 불빛·네온 첨탑·장애등이 켜진다 ────────
    let nightK = 0;
    M.setSkylineNight = function (k) {
      k = k ? 1 : 0; nightK = k;
      matGlass.emissiveIntensity = k ? 1.55 : 0;
      if (matNeon && matNeon.color && matNeon.color.setRGB) matNeon.color.setRGB(k ? 1.5 : 0.56, k ? 1.5 : 0.62, k ? 1.5 : 0.66);
    };
    M.skylineNight = function () { return nightK; };
    M.skyline = {
      towers: pick.map(function (t) { return { x: t.x, z: t.z, h: t.h, w: t.w, d: t.d, style: t.style, grp: t.grp }; }),
      total: pick.length + 6, newTowers: pick.length, styles: styles,
      groups: { C: QUOTA.C, N: QUOTA.N, E: QUOTA.E, W: QUOTA.W },
      hMin: 20, hMax: 175,
      instances: { glass: glass.length, slant: slant.length, trim: trim.length, spire: spire.length, neonBox: neonBox.length, neonCone: neonCone.length, beacon: beacon.length, ground: ground.length }
    };
  }

  // ── v5.9.8 🏡 금융허브 동쪽 신규 주거지 「달빛 정원 마을」 — rust-pet/src/district.rs 와 1:1 ─────────
  //  · 중심 (1200,600) · 분수 공원(r 20) · 마당 5개(중심에서 72m · 72° 간격, 15° 시작) · 마당마다 집 10채 = 50채
  //  · 입구 거리(허브 순환도로 동쪽 1025,590 → 마을 1112,590): 남쪽 상가 6칸 · 북쪽 차고·은행·수리소·충전 기둥
  const D = {
    CX: 1200, CZ: 600, CLUSTERS: 5, CLUSTER_R: 72, A0: 15 * Math.PI / 180, HPC: 10,
    HOUSE_RING: 21, DOOR_OFFSET: 4, COURTYARD_R: 6.2, PARK_R: 20, FOUNTAIN_R: 3.6,
    SHOP_X: [1042, 1055, 1068, 1081, 1094, 1107], SHOP_Z: 604,
    GARAGE: [1052, 574], BANK: [1070, 574], TUNE: [1088, 574], CHARGE: [1108, 574],
    AIRPORT_STATION: [1565, -21],
    SHOP_NAMES: ['씽씽 장비', '뚝딱 건축', '포근 가구', '냠냠 마트', '달콤 카페', '번쩍 충전소']
  };
  function moonClusterAngle(c) { return D.A0 + (c % D.CLUSTERS) * tau / D.CLUSTERS; }
  function moonClusterCenter(c) { const a = moonClusterAngle(c); return [D.CX + D.CLUSTER_R * Math.sin(a), D.CZ + D.CLUSTER_R * Math.cos(a)]; }
  function moonAngle(k) { const c = Math.floor(k / D.HPC) % D.CLUSTERS, j = k % D.HPC; return moonClusterAngle(c) + Math.PI + (j + .5) * tau / D.HPC; }
  function moonHome(k) { const p = moonClusterCenter(Math.floor(k / D.HPC)); const a = moonAngle(k); return [p[0] + D.HOUSE_RING * Math.sin(a), p[1] + D.HOUSE_RING * Math.cos(a)]; }
  function moonDoor(k) { const p = moonClusterCenter(Math.floor(k / D.HPC)); const a = moonAngle(k); return [p[0] + (D.HOUSE_RING - D.DOOR_OFFSET) * Math.sin(a), p[1] + (D.HOUSE_RING - D.DOOR_OFFSET) * Math.cos(a)]; }

  // ── v5.9.8 🛣️ 허브 연결 도로 3개 — 미래시 남쪽 순환도로 → 금융허브 순환도로(서 · 북동), 순환도로 동쪽 → 달빛 정원 마을 ──
  const ROAD_W = { half: 4.0, edge: 3.45, center: .17 };
  const HUB_ROADS = [
    // 서쪽 연결로 — 미래시 남쪽 순환도로(671,124) → 강 동쪽을 따라 남하 → 금융허브 순환도로 서쪽(755,590)
    [[671, 124], [680, 165], [690, 250], [701, 340], [712, 430], [726, 495], [742, 548], [755, 590]],
    // 동쪽 연결로 — 미래시 동쪽 순환도로(833,62) → 남하 → 금융허브 순환도로 북동쪽(985,495)
    [[833, 62], [852, 112], [874, 180], [900, 252], [932, 335], [960, 396], [980, 445], [988, 480], [985, 495]],
    // 달빛 정원 마을 연결로 — 금융허브 순환도로 동쪽(1025,590) → 마을 입구(1112,590)
    [[1022, 590], [1050, 589], [1082, 589], [1112, 590]]
  ];
  function buildHubRoads(zone) {
    function paved(pts) {
      const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], 0, p[1])));
      const sp = curve.getPoints(72).map(v => [v.x, v.z]);
      const off = function (arr, o) {
        return arr.map(function (p, i) {
          const q = arr[Math.max(0, i - 1)], r = arr[Math.min(arr.length - 1, i + 1)];
          const tx = r[0] - q[0], tz = r[1] - q[1], l = Math.hypot(tx, tz) || 1;
          return [p[0] - tz / l * o, p[1] + tx / l * o];
        });
      };
      M.ribbon(zone, sp, ROAD_W.half, .056, 0x566170, { rough: .92 });
      M.ribbon(zone, sp, ROAD_W.half - .35, .062, 0x5d6b78, { rough: .9 });
      for (const s of [-1, 1]) {
        M.ribbon(zone, off(sp, s * ROAD_W.edge), .13, .069, 0xf4f2e8, { rough: .85 });
        M.ribbon(zone, off(sp, s * ROAD_W.center), .075, .069, 0xf5c93f, { rough: .85 });
      }
    }
    HUB_ROADS.forEach(paved);
    // 연결로 안내판 2개(남쪽으로 가는 길목 — 북쪽을 본다)
    for (const s of [-1, 1]) cyl(zone, .13, .17, 3.4, WOOD, 707 + s * 2.3, 1.7, 300, { seg: 6 });
    M.textPlane(zone, ['🏦 금융허브'], 5.4, 707, 3.3, 300, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
    for (const s of [-1, 1]) cyl(zone, .13, .17, 3.4, WOOD, 962 + s * 2.3, 1.7, 372, { seg: 6 });
    M.textPlane(zone, ['🏦 금융허브'], 5.4, 962, 3.3, 372, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
  }
  // 철도 교각 자리 — 연결 도로·허브 순환도로·마을 입구 거리 위에는 기둥을 세우지 않는다(loop.js build 가 부른다).
  M.pierClear = function (x, z, margin) {
    const m = margin || 0;
    for (const road of HUB_ROADS) {
      for (let i = 0; i + 1 < road.length; i++) {
        if (M.distToSeg(x, z, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]) < ROAD_W.half + m) return false;
      }
    }
    if (Math.abs(Math.hypot(x - 890, z - 590) - 135) < 3.2 + m) return false;
    if (x > 1028 && x < 1132 && z > 556 && z < 614) return false;
    return true;
  };

  // ── v5.9.11 🏡 달빛 정원 마을 리모델링 — 5개 똑같은 초록 원(폴카도트)을 버리고 유기적인 정원 마을로 ──
  //  · 집 50채 좌표·현관(moonHome·moonDoor)과 rust district::push_out 은 그대로 — 겉모습만 풍성하게 바꾼다.
  //  · 중심: 굽은 돌 테 연못(r≈11m) + 나무 잔교 + 목조 정자 + 둘레 산책로(r 18.4) + 벚꽃·단풍·소나무·활엽수
  //  · 그 바깥 유기적 정원 산책로(r≈30.6) → 5개 마당 · 입구 길 연결 / 마당 사이마다 작은 정원 길 + 화단
  //  · 마당: 유기적 잔디 블롭(색·모양이 조금씩 다름) · 정원 연못 · 정원 주택 5종(박공지붕·돌담·채마밭·울타리)
  function buildMoonlightDistrict(zone) {
    const CX = D.CX, CZ = D.CZ;
    const LAWN_COLS = [0x4d8f2c, 0x519331, 0x498a28, 0x4f912d, 0x458526];
    const PATH_COL = 0xb9aa8d;

    // (0) 입구 대로 — 카페·상가 거리 정비: 양쪽 인도 · 가로수(벚꽃·단풍·활엽수·소나무) · 화분 · 벤치 · 카페 파라솔 · 가로등
    flatPath(zone, [[1030, 580.6], [1105, 580.6]], 3.2, .172, 0xb3a488, false, 6);
    flatPath(zone, [[1030, 598.2], [1105, 598.2]], 3.7, .172, 0xb3a488, false, 6);
    // 북쪽 인도 — 나무·가로등·화분
    for (const [tx, kd, sc] of [[1046, 2, 1.25], [1060, 3, 1.15], [1088, 2, 1.25], [1098, 0, 1.1]]) parkTree(zone, tx, 580.2, sc, kd, tx);
    for (const lx of [1034, 1076, 1102]) streetLamp(zone, lx, 583.9);
    for (const [px, fl] of [[1053, 0], [1070, 1], [1106, 2]]) {
      box(zone, 2.0, .56, .7, 0xb98a5a, px, .44, 582.2);
      for (let q = -1; q <= 1; q++) M.sph(zone, .32, q === 0 ? [0xffb3d1, 0xfff2a3, 0xd7b3ff][fl] : (q < 0 ? 0x63b262 : 0x8fd06a), px + q * .58, .86, 582.2, { wseg: 6, hseg: 4 });
    }
    gardenBench(zone, 1040, 584.2, 0);
    // 남쪽 인도 — 나무·가로등·카페 파라솔·벤치
    for (const [tx, kd, sc] of [[1032, 2, 1.2], [1060, 3, 1.15], [1086, 2, 1.25]]) parkTree(zone, tx, 599.4, sc, kd, tx + 3);
    for (const lx of [1042, 1078, 1102]) streetLamp(zone, lx, 596.9);
    const PARASOL_COLS = [0xe8664a, 0xf0b03f, 0x1aa59a];
    for (let i = 0; i < 3; i++) {
      const px = [1052, 1068, 1090][i], pz = 598.7, pc = PARASOL_COLS[i];
      cyl(zone, .07, .09, 2.5, 0x7b5a3a, px, 1.25, pz, { seg: 6 });
      M.cone(zone, 1.4, .62, pc, px, 2.62, pz, { seg: 8 });
      M.cone(zone, .55, .3, 0xfbf4e6, px, 3.02, pz, { seg: 8 });
      cyl(zone, .5, .58, .08, 0xf3ead8, px, .86, pz, { seg: 12 });
      cyl(zone, .08, .1, .8, 0x8a9199, px, .42, pz, { seg: 6 });
      for (const s of [-1, 1]) box(zone, .46, .42, .46, 0xb98a5a, px + s * .78, .32, pz, { ry: s * .3 });
    }
    gardenBench(zone, 1048, 595.5, Math.PI);
    gardenBench(zone, 1094, 595.4, Math.PI);
    // 입구 광장 (1112,590) 돌 광장 — 살짝 두껍게 올려 바닥과 겹치지 않게
    cyl(zone, 7.0, 7.4, .26, STONE, 1112, .13, 590, { seg: 28 });
    // 입구 길 — 1112,590 → 공원 산책로(1180,600) (인도와 같은 돌빛 산책로)
    flatPath(zone, [[1112, 590], [1136, 591], [1158, 594], [1174, 597], [1180, 600]], 3.0, .166, PATH_COL, false, 24);
    for (const s of [-1, 1]) { gardenBench(zone, 1128, 590 + s * 3.8, s > 0 ? Math.PI : 0); streetLamp(zone, 1146, 590 + s * 3.9); }
    for (const [tx, tz, kd, sc] of [[1122, 583.2, 2, 1.15], [1122, 597.2, 3, 1.1], [1164, 588.6, 2, 1.12], [1166, 602.2, 0, 1.08]]) parkTree(zone, tx, tz, sc, kd, Math.round(tx + tz));
    flowerBedAt(zone, 1142, 597.4, 2.4, 1.6, 301, [0xffb3d1, 0xfff2a3, 0xffffff]);
    flowerBedAt(zone, 1168, 589.6, 2.2, 1.5, 302, [0xd7b3ff, 0xfff2a3, 0xffffff]);

    // (1) 중심 공원 — 굽은 연못(석재 테두리) · 나무 잔교 · 목조 정자 · 둘레 산책로 · 나무 8 + 화단 + 벤치 + 가로등
    flatShape(zone, blobLoop(CX, CZ, 20.8, 54, 31, .035), .14, flatMat(0x4f9230, PO_LAWN));
    const pondCtrl = [[0, 10.4], [6.4, 10.1], [10.3, 6.4], [10.9, .2], [8.5, -5.6], [3.6, -9.0], [-2.0, -8.2], [-5.6, -10.5], [-10.1, -7.0], [-11.5, -.4], [-9.4, 6.1], [-5.0, 9.4]]
      .map(function (p) { return [CX + p[0], CZ + p[1]]; });
    const pondPts = curveClosed(pondCtrl);
    flatShape(zone, pondPts, .165, flatMat(0x5fc6ee, PO_WATER, { rough: .12, metal: .16 }));
    M.ribbon(zone, pondPts, .95, .20, null, { material: flatMat(0xb0a58e, PO_RIM), closed: true });
    M.ribbon(zone, pondPts, .15, .178, null, { material: flatMat(0xd9f6ff, PO_RIPPLE), closed: true });
    M.ribbon(zone, pondPts.map(function (p) { return [CX + (p[0] - CX) * .68, CZ + (p[1] - CZ) * .68]; }), .13, .178, null, { material: flatMat(0xd9f6ff, PO_RIPPLE), closed: true });
    for (const lp of [[-4.5, 3.6, .6], [3.8, 4.6, .5], [6.2, -1.4, .55], [-3.2, -3.4, .45], [1.2, 6.2, .42]]) {
      cyl(zone, lp[2], lp[2], .04, 0x5aa860, CX + lp[0], .178, CZ + lp[1], { seg: 10, shadow: false });
    }
    woodDockAt(zone, CX, CZ + 10.8, CX, CZ + 3.2, 2.4);
    gazeboAt(zone, 1218, 618, 3.4, 51);
    // 둘레 산책로(r 18.4 · 폭 4.8)
    M.ribbon(zone, circlePoints(CX, CZ, 18.4, 64), 2.4, .162, null, { material: flatMat(PATH_COL, PO_PATH), closed: true });
    // 공원 안 나무 8그루 [각도°, 종류]
    for (const [deg, kd] of [[32, 2], [68, 3], [106, 2], [146, 0], [190, 2], [236, 3], [285, 1], [322, 2]]) {
      const a = deg * Math.PI / 180;
      parkTree(zone, CX + Math.sin(a) * 14.4, CZ + Math.cos(a) * 14.4, 1.05 + (deg % 5) * .05, kd, deg);
    }
    // 공원 화단 4 + 벤치 4 + 가로등 6
    for (const [deg, seed] of [[52, 311], [122, 312], [198, 313], [282, 314]]) {
      const a = deg * Math.PI / 180;
      flowerBedAt(zone, CX + Math.sin(a) * 15.0, CZ + Math.cos(a) * 15.0, 1.8, 1.4, seed, [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff]);
    }
    for (const deg of [87, 168, 213, 303]) {
      const a = deg * Math.PI / 180;
      gardenBench(zone, CX + Math.sin(a) * 16.7, CZ + Math.cos(a) * 16.7, a + Math.PI);
    }
    for (const deg of [15, 80, 140, 200, 260, 320]) {
      const a = deg * Math.PI / 180;
      streetLamp(zone, CX + Math.sin(a) * 20.4, CZ + Math.cos(a) * 20.4);
    }

    // (2) 유기적 정원 산책로(중심에서 ~30.6 ± 3m) — 공원과 5개 마당을 하나의 정원 도시로 잇는다
    const promCtrl = [];
    for (let k = 0; k < 14; k++) { const a = k / 14 * tau; const rr = 30.6 + 3.0 * Math.sin(k * 1.9 + .7); promCtrl.push([CX + Math.sin(a) * rr, CZ + Math.cos(a) * rr]); }
    flatPath(zone, promCtrl, 1.55, .162, PATH_COL, true, 70);

    // (3) 마당 5곳 — 유기적 잔디(폴카도트 원 제거) · 정원 연못 · 산책로 · 정원 주택 10채
    const HOUSE_POS = [];
    for (let k = 0; k < D.CLUSTERS * D.HPC; k++) HOUSE_POS.push(moonHome(k));
    const spokeSegs = [];
    for (let c = 0; c < D.CLUSTERS; c++) {
      const pc = moonClusterCenter(c), px = pc[0], pz = pc[1], ca = moonClusterAngle(c);
      flatShape(zone, blobLoop(px, pz, 27.0, 52, 101 + c * 17, .085), .14, flatMat(LAWN_COLS[c % 5], PO_LAWN));
      M.ribbon(zone, circlePoints(px, pz, 10.6, 44), 1.35, .164, null, { material: flatMat(PATH_COL, PO_PATH), closed: true });
      // 마당 정원 — 돌 테 + 하늘빛 연못 + 금빛 테 + 2단 작은 분수
      cyl(zone, D.COURTYARD_R + .6, D.COURTYARD_R + .9, .34, 0xe3dccb, px, .17, pz, { seg: 28 });
      cyl(zone, D.COURTYARD_R - 1.1, D.COURTYARD_R - 1.1, .22, null, px, .34, pz, { seg: 24, material: M.mat(0x6fc9e8, { rough: .15, metal: .1 }) });
      const cr = new T.Mesh(new T.TorusGeometry(D.COURTYARD_R - .45, .15, 6, 28), M.mat(GOLD));
      cr.rotation.x = Math.PI / 2; cr.position.set(px, .36, pz); cr.castShadow = false; zone.add(cr);
      cyl(zone, 1.5, 1.8, .5, 0xdcd6c6, px, .62, pz, { seg: 14 });
      cyl(zone, 1.15, 1.15, .12, null, px, .93, pz, { seg: 14, material: M.mat(0x8fd8ee, { rough: .15 }) });
      cyl(zone, .32, .46, 1.15, 0xe6e0d0, px, 1.4, pz, { seg: 10 });
      cyl(zone, .62, .62, .1, null, px, 2.02, pz, { seg: 12, material: M.mat(0x8fd8ee, { rough: .15 }) });
      M.sph(zone, .3, GOLD, px, 2.32, pz, { wseg: 8, hseg: 6 });
      // 입구 안내판 · 가로등 2 · 벤치 2
      const cin = ca + Math.PI;
      M.textPlane(zone, ['달빛 ' + (c + 1) + '정원'], 2.8, px + Math.sin(cin) * 12.3, 2.35, pz + Math.cos(cin) * 12.3, { color: '#fff', bg: '#123248', px: 76, ry: cin });
      for (const s of [-1, 1]) streetLamp(zone, px + Math.sin(cin + s * .42) * 12.6, pz + Math.cos(cin + s * .42) * 12.6);
      gardenBench(zone, px + Math.sin(ca + 1.15) * 12.4, pz + Math.cos(ca + 1.15) * 12.4, ca + 1.15 + Math.PI);
      gardenBench(zone, px + Math.sin(ca - 1.15) * 12.4, pz + Math.cos(ca - 1.15) * 12.4, ca - 1.15 + Math.PI);
      // 집 10채 — 입구에서 ±18° 비켜 36° 간격, 정원 주택 5종 순환
      for (let j = 0; j < D.HPC; j++) {
        const k = c * D.HPC + j, h = moonHome(k), a = moonAngle(k);
        const g = group(zone, h[0], 0, h[1], a + Math.PI);
        buildGardenHouse(g, k, (k * 3 + c) % 5);
        // 현관 앞 디딤돌 길 — 마당 산책로(r 11.4) → 현관(17.0)
        const ax = Math.sin(a), az = Math.cos(a);
        flatPath(zone, [[px + ax * 11.4, pz + az * 11.4], [px + ax * 14.4, pz + az * 14.4], [px + ax * 17.0, pz + az * 17.0]], .8, .168, 0xc9bca2, false, 8, PO_RIPPLE);
        // 집 사이 정원 — 나무 · 덤불 · 꽃 (짝수 칸마다)
        if (j % 2 === 0) {
          const ba = a + Math.PI / D.HPC, tb = c * 50 + j;
          parkTree(zone, px + Math.sin(ba) * 15.4, pz + Math.cos(ba) * 15.4, .92 + ((j + c) % 3) * .1, [2, 3, 0, 1, 2][j % 5], tb);
          bushClump(zone, px + Math.sin(ba + .06) * 13.4, pz + Math.cos(ba + .06) * 13.4, 1.0, 0x5a9c56);
          const fg = M.flowers(zone, px + Math.sin(ba - .08) * 13.6, pz + Math.cos(ba - .08) * 13.6, .55, 10, [0xffb3d1, 0xfff2a3, 0xffffff], tb);
          fg.position.y = .14; fg.scale.setScalar(1.8);
        }
      }
      // (4) 공원 산책로 ↔ 마당 입구 연결 길 (S자 굽이)
      const dx = Math.sin(ca), dz = Math.cos(ca), ppx = Math.cos(ca), ppz = -Math.sin(ca);
      const sw = (c % 2 ? 1 : -1);
      const ctrl = [
        [CX + dx * 20.9, CZ + dz * 20.9],
        [CX + dx * 30 + ppx * sw * 3.4, CZ + dz * 30 + ppz * sw * 3.4],
        [CX + dx * 42 - ppx * sw * 2.6, CZ + dz * 42 - ppz * sw * 2.6],
        [pc[0] - dx * 13.6 + ppx * sw * 1.2, pc[1] - dz * 13.6 + ppz * sw * 1.2],
        [pc[0] - dx * 11.4, pc[1] - dz * 11.4]
      ];
      flatPath(zone, ctrl, 1.55, .164, PATH_COL, false, 34);
      for (let q = 0; q + 1 < ctrl.length; q++) spokeSegs.push([ctrl[q][0], ctrl[q][1], ctrl[q + 1][0], ctrl[q + 1][1]]);
    }

    // (5) 마당 사이 정원 길 + 작은 정원 (5개 골목) — 마을을 하나로 잇는 꽃길
    const pocketSegs = [], pocketSpots = [];
    for (let g = 0; g < D.CLUSTERS; g++) {
      const am = D.A0 + (g + .5) * tau / D.CLUSTERS;
      const gx = CX + 58.2 * Math.sin(am), gz = CZ + 58.2 * Math.cos(am);
      const pc1 = moonClusterCenter(g), pc2 = moonClusterCenter((g + 1) % D.CLUSTERS);
      const dir1 = Math.atan2(gx - pc1[0], gz - pc1[1]), dir2 = Math.atan2(gx - pc2[0], gz - pc2[1]);
      const P1 = [pc1[0] + 24.8 * Math.sin(dir1), pc1[1] + 24.8 * Math.cos(dir1)];
      const P2 = [pc2[0] + 24.8 * Math.sin(dir2), pc2[1] + 24.8 * Math.cos(dir2)];
      const mr = (g % 2 ? 63.0 : 53.5);      // 골목 중간이 바깥/안쪽으로 번갈아 굽는다
      const mid = [CX + mr * Math.sin(am), CZ + mr * Math.cos(am)];
      const ctrl = [P1, [P1[0] * .32 + mid[0] * .68, P1[1] * .32 + mid[1] * .68], mid, [P2[0] * .32 + mid[0] * .68, P2[1] * .32 + mid[1] * .68], P2];
      flatPath(zone, ctrl, 1.35, .164, PATH_COL, false, 30);
      for (let q = 0; q + 1 < ctrl.length; q++) pocketSegs.push([ctrl[q][0], ctrl[q][1], ctrl[q + 1][0], ctrl[q + 1][1]]);
      // 골목 곁 작은 정원 — 화단 1 · 나무 2 · 벤치 1 · 가로등 1 (번갈아 안/바깥쪽)
      const perr = (g % 2 ? -1 : 1);
      const ox = Math.cos(am) * perr, oz = -Math.sin(am) * perr;
      const bx = mid[0] + ox * 4.6, bz = mid[1] + oz * 4.6;
      const seed = 500 + g * 11;
      flowerBedAt(zone, bx, bz, 3.0, 3.0, seed, [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff]);
      parkTree(zone, bx + ox * 4.4 + 2.4, bz + oz * 4.4 - 2.0, 1.15, [2, 3, 0, 1, 2][g % 5], seed + 1);
      parkTree(zone, bx + ox * 4.4 - 2.6, bz + oz * 4.4 + 2.2, 1.05, [3, 2, 1, 0, 3][g % 5], seed + 2);
      gardenBench(zone, bx - ox * 4.0, bz - oz * 4.0, Math.atan2(-ox, -oz));
      streetLamp(zone, bx + ox * 6.6, bz + oz * 6.6);
      pocketSpots.push([bx, bz, 5.2]);
    }

    // (6) 마을 둘레 정원 숲 — 집·길·마당·정원을 피해 나무 4종을 뿌려 심는다
    const planted = [];
    for (const h of HOUSE_POS) planted.push([h[0], h[1], 5.6]);
    for (const p of pocketSpots) planted.push([p[0], p[1], p[2]]);
    function moonFree(x, z, m) {
      const rC = Math.hypot(x - CX, z - CZ);
      if (rC < 37.0 + m || rC > 106.0 - m) return false;
      if (rC > 25.0 && rC < 36.8) return false;                    // 정원 산책로 띠
      for (const p of [pc0, pc1, pc2, pc3, pc4]) if (Math.hypot(x - p[0], z - p[1]) < 30.5 + m) return false;
      if (nearPocket(x, z, 2.8 + m)) return false;
      for (const s of spokeSegs) if (M.distToSeg(x, z, s[0], s[1], s[2], s[3]) < 2.8 + m) return false;
      if (x > 1026 && x < 1190 && z > 566 && z < 616) return false; // 입구 대로·상가
      for (const q of planted) if (Math.hypot(x - q[0], z - q[1]) < q[2] + m) return false;
      return true;
    }
    function nearPocket(x, z, m) {
      for (const s of pocketSegs) if (M.distToSeg(x, z, s[0], s[1], s[2], s[3]) < m) return true;
      return false;
    }
    // 마당 중심 5곳 (moonFree 안에서 쓴다)
    const pc0 = moonClusterCenter(0), pc1 = moonClusterCenter(1), pc2 = moonClusterCenter(2), pc3 = moonClusterCenter(3), pc4 = moonClusterCenter(4);
    (function scatterForest() {
      const rnd = seededRnd(5911);
      const kinds = [2, 3, 0, 2, 1, 3, 0, 2];
      let n = 0, tries = 0;
      while (n < 52 && tries < 2200) {
        tries++;
        const a = rnd() * tau, rr = 37 + rnd() * 68;
        const x = CX + Math.sin(a) * rr, z = CZ + Math.cos(a) * rr;
        if (!moonFree(x, z, 2.2)) continue;
        parkTree(zone, x, z, 1.0 + rnd() * .5, kinds[Math.floor(rnd() * kinds.length)], n * 17 + 3);
        planted.push([x, z, 5.0]);
        n++;
      }
    })();

    // (7) 상가 6칸 — 입구 거리 남쪽(진열창이 북쪽 거리를 본다) · 화려한 줄무늬 차양 + 화분
    const stallCols = [0xf4d27a, 0xf2a58c, 0x9bb8ea, 0x98d8d6, 0xefb0c8, 0xc9a8e6];
    for (let s = 0; s < 6; s++) {
      const sx = D.SHOP_X[s], sz = D.SHOP_Z + .3;
      const col = stallCols[s];
      box(zone, 8.8, .18, 5.0, 0xe9e1cf, sx, .09, sz + .6);
      box(zone, 8.2, 3.1, 4.2, 0xfbf6ea, sx, 1.73, sz + .3);
      box(zone, 8.7, .24, 4.6, col, sx, 3.36, sz + .3);
      box(zone, 5.6, 1.9, .12, 0x86c5d8, sx - .9, 1.9, sz - 1.83, { shadow: false });
      for (const ox of [-3.75, 1.95, -.9]) box(zone, .13, 1.9, .16, 0xfaf4e6, sx + ox, 1.9, sz - 1.86, { shadow: false });
      box(zone, 1.5, 2.3, .16, 0x2f5878, sx + 3.0, 1.5, sz - 1.86);
      box(zone, 2.6, .9, .7, null, sx - 1.2, .55, sz - 2.35, { material: M.mat(col, { rough: .85 }) });
      for (let st = 0; st < 7; st++) box(zone, 8.8 / 7 * .96, .09, 1.75, st % 2 ? 0xfaf4e6 : col, sx - 4.4 + (st + .5) * 8.8 / 7, 3.2, sz - 2.7, { rx: .26, shadow: false });
      M.textPlane(zone, [D.SHOP_NAMES[s]], 4.4, sx, 4.0, sz - 1.92, { color: '#fffaf0', bg: 'rgba(30,52,66,0.82)', px: 88, ry: Math.PI });
      for (const ox of [-3.4, 3.4]) cyl(zone, .05, .05, .3, 0x8a9199, sx + ox, 2.9, sz - 2.35, { seg: 5 });
      cyl(zone, .32, .27, .42, 0xd8c8a8, sx + 3.0, .3, sz - 2.62, { seg: 8 });
      M.sph(zone, .36, 0x63b262, sx + 3.0, .78, sz - 2.62, { wseg: 7, hseg: 5 });
    }
    // 입구 거리 북쪽 시설 — 차고 · 은행 · 수리소 · 충전 기둥(문이 남쪽 거리를 본다)
    function kiosk(cx, cz, w, d, h, wall, roof, label, col) {
      box(zone, w + .8, .16, d + .8, 0xe9e1cf, cx, .08, cz);
      box(zone, w, h, d, wall, cx, h / 2 + .15, cz);
      box(zone, w + .5, .22, d + .5, roof, cx, h + .3, cz);
      // 작은 차양 띠 + 문 + 창
      const sw2 = w * .82, segs = 5;
      for (let st = 0; st < segs; st++) box(zone, sw2 / segs * .95, .08, .95, st % 2 ? 0xfaf4e6 : col, cx - sw2 / 2 + (st + .5) * sw2 / segs, 2.55, cz + d / 2 + .42, { rx: .3, shadow: false });
      box(zone, w * .5, .9, .1, 0x86c5d8, cx - w * .16, 1.55, cz + d / 2 + .02, { shadow: false });
      box(zone, w * .18, 1.9, .12, 0x2f5878, cx + w * .3, 1.1, cz + d / 2 + .04);
      M.textPlane(zone, [label], Math.min(w * .92, 6.4), cx, h + .78, cz + d / 2 * .5, { color: '#fff', bg: '#123248', px: 84 });
      for (const ox of [-w * .42, w * .42]) { cyl(zone, .28, .24, .36, 0xd8c8a8, cx + ox, .3, cz + d / 2 + .58, { seg: 8 }); M.sph(zone, .32, 0x63b262, cx + ox, .72, cz + d / 2 + .58, { wseg: 6, hseg: 5 }); }
    }
    kiosk(D.GARAGE[0], D.GARAGE[1], 8.0, 4.4, 3.4, 0xdbe3ea, 0x5c7a9e, '🚗 차고', 0x4f9bc9);
    kiosk(D.BANK[0], D.BANK[1], 6.4, 4.4, 3.2, 0xf3eee2, 0xc9a86a, '🏦 은행', 0xf0b03f);
    kiosk(D.TUNE[0], D.TUNE[1], 8.0, 4.4, 3.4, 0xe6dfd0, 0x8b6f52, '🛠 수리소', 0xe8664a);
    cyl(zone, 1.6, 1.8, .3, 0xe3dccb, D.CHARGE[0], .15, D.CHARGE[1], { seg: 18 });
    cyl(zone, .45, .55, 2.6, 0xf3eee2, D.CHARGE[0], 1.4, D.CHARGE[1], { seg: 12 });
    M.sph(zone, .42, 0x5fd6ff, D.CHARGE[0], 2.9, D.CHARGE[1], { wseg: 10, hseg: 7, material: M.mat(0x6fd8ff, { emissive: 0x2aa9e0, emissiveIntensity: 1.1, rough: .35 }) });
    box(zone, 1.8, .18, 3.0, 0x3d8fd6, D.CHARGE[0], 3.05, D.CHARGE[1], { shadow: false });
    M.textPlane(zone, ['⚡ 충전'], 2.4, D.CHARGE[0], 3.72, D.CHARGE[1] + 1.1, { color: '#fff', bg: '#123248', px: 80 });
    // 마을 안내판 — 입구 길 남쪽
    for (const s of [-1, 1]) cyl(zone, .14, .18, 3.8, WOOD, 1033 + s * 2.3, 1.9, 599.4, { seg: 6 });
    M.textPlane(zone, ['🏡 달빛 정원 마을'], 6.6, 1033, 3.7, 599.4, { color: '#fff', bg: '#123248', px: 84, ry: -Math.PI / 2 });
  }

  // ── v5.9.7 ✈️ 하늘공항 — 동쪽 평지(외곽 철도 동쪽 · 바깥 둥근 언덕 서쪽) ──────────────────────
  //  · 활주로 x 1370..1392(중심 1381) · z −262..+82 (344m) — 남→북 이륙·착륙
  //  · 유도로 x 1397.5..1406.5(중심 1402) · 남/북 U턴 패드 · 주기장 x 1455..1572 · z −182..−52
  //  · 여객 터미널(1552..1572 × −128..−62 · 아치 지붕) · 동쪽 진입 광장(1572..1598) · 관제탑 (1445,−152)
  //  · 격납고 3동 (x 1464..1560 · z −200..−182 · 가운데 동에 작은 비행기) · 주기 비행기 2대(1528,−112 / −80)
  //  · 이격: 철도 중심선 28m+ · 로켓 마을 대지 20m+ · 바깥 언덕 타원 2.5m+ (1.08배 흔들림 밖) · 버스길 233m+
  const A = {
    RW_X: 1381, RW_HALF: 11, RW_N: -262, RW_S: 82,
    TAXI_X: 1402, TAXI_HALF: 4.5, TAXI_N: -232, TAXI_S: 62,
    APRON: [1455, 1572, -182, -52],
    PAD_N: [1392, 1406.5, -136, -108], PAD_S: [1392, 1406.5, 46, 72],
    LINK: [1406.5, 1455, -104, -96],
    TERM: { x0: 1552, x1: 1572, z0: -128, z1: -62, cx: 1562, cz: -95 },
    PLAZA: [1572, 1598, -126, -64],
    TOWER: [1445, -152],
    HANGAR_X: [1478, 1512, 1546], HANGAR_Z: -191,
    STAND_A: [1528, -112], STAND_B: [1528, -80]
  };
  const AIR_ASPHALT = 0x4a5563, AIR_TAXI = 0x566171, AIR_APRON = 0x7d8a96, AIR_WHITE = 0xf8f8f2,
    AIR_YELLOW = 0xf2c94c, AIR_STONE = 0x9b958a, AIR_PLAZA = 0x8f8879, AIR_GLASS = 0x86cfe8, AIR_JOINT = 0x66717c;

  // ── v5.9.7 ✈️ 저폴리 여객기 — 흰 동체 + 파랑/산호빛 리버리 · 뒤로 쓸린 날개 · 프로펠러 2 · 접는 랜딩기어 ──
  //  기수 +Z · 바닥 y=0. 동체·날개·꼬리는 정점 색으로 구워 1메시, 기어 1메시, 프로펠러 각 1메시.
  function makeAirliner(livery) {
    const L = livery || { body: 0xf7f9fb, stripe: 0x2f7fbf, accent: 0xa9d3ec, tail: 0x2f7fbf };
    const g = new T.Group();
    g.rotation.order = 'YXZ';
    const FY = 2.35;
    // 동체 — 원통 + 기수 원뿔대 + 꼬리 원뿔대
    const fus = new T.CylinderGeometry(1.22, 1.22, 12.6, 12); fus.rotateX(Math.PI / 2);
    const fm = new T.Mesh(fus, M.mat(L.body, { rough: .85 })); fm.position.set(0, FY, 0); g.add(fm);
    const nose = new T.CylinderGeometry(0.5, 1.22, 3.4, 12); nose.rotateX(Math.PI / 2);
    const nm = new T.Mesh(nose, M.mat(L.body, { rough: .85 })); nm.position.set(0, FY, 8.0); g.add(nm);
    const tip = M.sph(g, 0.5, L.body, 0, FY, 9.7, { wseg: 9, hseg: 7, shadow: false }); tip.scale.z = 0.7;
    const tail = new T.CylinderGeometry(1.22, 0.42, 4.6, 12); tail.rotateX(Math.PI / 2);
    const tm = new T.Mesh(tail, M.mat(L.body, { rough: .85 })); tm.position.set(0, FY + 0.16, -8.6); g.add(tm);
    const tt = M.sph(g, 0.42, L.body, 0, FY + 0.32, -10.9, { wseg: 8, hseg: 6, shadow: false }); tt.scale.z = 1.2;
    // 코크핏 앞유리 · 옆 리버리 띠 · 창문 띠
    box(g, 1.55, .62, .5, 0x27425f, 0, FY + .55, 7.55, { rx: -.42, shadow: false });
    for (const s of [-1, 1]) {
      box(g, .08, .52, 12.4, L.stripe, s * 1.2, FY - .32, .2, { shadow: false });
      box(g, .07, .44, 8.8, 0x3c5874, s * 1.235, FY + .42, .9, { shadow: false });
    }
    // 날개(뒤로 쓸림) + 윙렛 · 수평 꼬리날개 · 수직 핀
    for (const s of [-1, 1]) {
      box(g, 8.4, .24, 2.9, L.accent, s * 5.5, FY - .08, -0.35, { ry: s * .30, shadow: false });
      box(g, .5, .78, 1.9, L.stripe, s * 9.65, FY + .48, -1.55, { ry: s * .30, rz: s * -.22, shadow: false });
      box(g, 3.1, .18, 1.35, L.accent, s * 1.85, FY + .34, -9.25, { ry: s * .22, shadow: false });
    }
    box(g, .26, 3.0, 2.0, L.tail, 0, FY + 2.25, -9.15, { rx: -.34, shadow: false });
    box(g, .3, .7, 2.1, L.body, 0, FY + .9, -9.3, { rx: -.34, shadow: false });
    // 엔진 나셀 2개(날개 아래) + 프로펠러 그룹(3잎 — 따로 회전)
    const props = [];
    for (const s of [-1, 1]) {
      const ex = s * 3.55, ey = FY - .72, ez = .8;
      const nc = new T.CylinderGeometry(.62, .56, 2.7, 10); nc.rotateX(Math.PI / 2);
      const ncm = new T.Mesh(nc, M.mat(L.stripe, { rough: .85 })); ncm.position.set(ex, ey, ez); g.add(ncm);
      const inl = M.sph(g, .58, 0x31465c, ex, ey, ez + 1.35, { wseg: 9, hseg: 7, shadow: false }); inl.scale.z = .5;
      const pg = group(g, ex, ey, ez + 1.6, 0);
      const sp = new T.CylinderGeometry(.06, .34, .82, 8); sp.rotateX(Math.PI / 2);
      const spm = new T.Mesh(sp, M.mat(WHITE, { rough: .85 })); spm.position.z = .22; pg.add(spm);
      for (let b = 0; b < 3; b++) box(pg, .22, 2.35, .07, 0x2e343c, 0, 0, 0, { rz: b * tau / 3, shadow: false });
      props.push(pg);
    }
    // 랜딩기어 그룹 — 앞바퀴 1 + 주바퀴 2 (비행 중에는 visible=false)
    const gear = group(g, 0, 0, 0, 0);
    box(gear, .2, 1.25, .2, 0x9aa5ae, 0, .95, 5.3, { shadow: false });
    for (const s of [-1, 1]) cyl(gear, .36, .36, .24, 0x2b3036, s * .28, .36, 5.3, { rz: Math.PI / 2, seg: 10 });
    for (const s of [-1, 1]) {
      box(gear, .22, 1.35, .22, 0x9aa5ae, s * 1.85, .95, -1.3, { shadow: false });
      for (const t of [-1, 1]) cyl(gear, .42, .42, .3, 0x2b3036, s * 1.85 + t * .24, .42, -1.3, { rz: Math.PI / 2, seg: 10 });
    }
    g.traverse(function (o) { if (o.isMesh) o.receiveShadow = true; });   // 굽기 버킷 통일(원통 조각도 상자와 같은 메시로)
    M.noShadowCast(g);
    M.bakeRig(g, []);      // 동체·날개 1메시 · 기어 1메시 · 프로펠러 각 1메시
    return { g: g, gear: gear, props: props };
  }

  // ── v5.9.7 ✈️ 하늘공항 정적 단지 — buildRocket() 의 zoneF → bakeStatic 1덩어리 ────────────────
  function buildAirport(zone) {
    const TX = A.TERM.cx, TZ = A.TERM.cz;
    // 1) 바닥 슬래브 — 윗면 y 0.06 (활주로 아스팔트 · 유도로 · U턴 패드 · 연결로 · 주기장 콘크리트 · 광장)
    function slab(x0, x1, z0, z1, color) {
      return box(zone, x1 - x0, .08, z1 - z0, color, (x0 + x1) / 2, .02, (z0 + z1) / 2, { shadow: false });
    }
    slab(A.RW_X - A.RW_HALF, A.RW_X + A.RW_HALF, A.RW_N, A.RW_S, AIR_ASPHALT);
    slab(1397.5, 1406.5, -108, 46, AIR_TAXI);
    slab(A.PAD_N[0], A.PAD_N[1], A.PAD_N[2], A.PAD_N[3], AIR_TAXI);
    slab(A.PAD_S[0], A.PAD_S[1], A.PAD_S[2], A.PAD_S[3], AIR_TAXI);
    slab(A.LINK[0], A.LINK[1], A.LINK[2], A.LINK[3], AIR_TAXI);
    slab(A.APRON[0], A.APRON[1], A.APRON[2], A.APRON[3], AIR_APRON);
    slab(A.PLAZA[0], A.PLAZA[1], A.PLAZA[2], A.PLAZA[3], AIR_PLAZA);
    slab(1576, 1596, -176, -162, AIR_APRON);          // 연료 탱크 터
    // 주기장 이음줄 — 살짝 짙은 회색 줄 (콘크리트 판 느낌)
    for (const zz of [-156, -130, -78]) box(zone, A.APRON[1] - A.APRON[0] - 1, .02, .28, AIR_JOINT, (A.APRON[0] + A.APRON[1]) / 2, .068, zz, { shadow: false });
    for (const xx of [1483, 1511, 1543]) box(zone, .28, .02, A.APRON[3] - A.APRON[2] - 1, AIR_JOINT, xx, .068, (A.APRON[2] + A.APRON[3]) / 2, { shadow: false });

    // 2) 활주로·유도로 표시 — 흰 가장자리 선 · 중심 점선 · 임계점 피아노 건반 · 조준점 · 접지대 · 유도로 황색 선
    function mark(cx, cz, w, d, color) { return box(zone, w, .06, d, color || AIR_WHITE, cx, .09, cz, { shadow: false }); }
    for (const s of [-1, 1]) mark(A.RW_X + s * (A.RW_HALF - 0.8), (A.RW_N + A.RW_S) / 2, .6, A.RW_S - A.RW_N - 2, AIR_WHITE);
    for (let z = -232; z <= 44; z += 34) mark(A.RW_X, z, 1.3, 20, AIR_WHITE);
    for (const s of [-1, 1]) {                        // 임계점 피아노 건반 8개씩
      for (let k = 0; k < 8; k++) {
        mark(A.RW_X + (k - 3.5) * 2.3, A.RW_N + 8, 1.35, 14, AIR_WHITE);
        mark(A.RW_X + (k - 3.5) * 2.3, A.RW_S - 8, 1.35, 14, AIR_WHITE);
      }
      // 조준점(굵은 막대 쌍) · 접지대 표시(작은 막대 쌍)
      mark(A.RW_X + s * 3.9, -186, 3.6, 12, AIR_WHITE);
      mark(A.RW_X + s * 3.9, 17, 3.6, 12, AIR_WHITE);
      for (const zz of [-234, -218, -202, 54, 38, 22]) mark(A.RW_X + s * 5.6, zz, 1.8, 6, AIR_WHITE);
    }
    mark(A.TAXI_X, -32, .35, 204, AIR_YELLOW);                       // 유도로 중심선
    mark((A.LINK[0] + A.LINK[1]) / 2, (A.LINK[2] + A.LINK[3]) / 2, A.LINK[1] - A.LINK[0], .35, AIR_YELLOW);
    mark(1508, -112, 78, .35, AIR_YELLOW); mark(1508, -80, 78, .35, AIR_YELLOW);
    mark(1468, -96, .35, 32, AIR_YELLOW);

    // 3) 활주로 등 · 가장자리 등 — 반투명 아닌 발광 재질(같은 재질끼리 구워 1콜)
    const greenM = M.mat(0x8bf59c, { emissive: 0x35d65b, emissiveIntensity: 1.1, rough: .4 });
    const redM = M.mat(0xff7b6e, { emissive: 0xd23a2c, emissiveIntensity: 1.1, rough: .4 });
    const amberM = M.mat(0xffe08a, { emissive: 0xe8a92a, emissiveIntensity: 1.0, rough: .4 });
    for (const zz of [A.RW_N + 0.6, A.RW_S - 0.6]) {
      for (let k = -3; k <= 3; k++) box(zone, .55, .34, .55, null, A.RW_X + k * 3.0, .23, zz, { material: greenM, shadow: false });
    }
    for (const zz of [A.RW_N - 0.5, A.RW_S + 0.5]) {
      for (const s of [-1, 1]) box(zone, .6, .34, .6, null, A.RW_X + s * (A.RW_HALF - 0.3), .23, zz, { material: redM, shadow: false });
    }
    for (let z = -246; z <= 66; z += 32) {
      for (const s of [-1, 1]) box(zone, .38, .3, .38, null, A.RW_X + s * (A.RW_HALF + 0.9), .21, z, { material: amberM, shadow: false });
    }

    // 4) 여객 터미널 — 밝은 흰 몸체 · 서쪽 통유리 커튼월 · 아치형 배럴 지붕 · 진입 캐노피 · 지붕 간판
    const T0 = A.TERM;
    box(zone, 24, .4, 70, AIR_STONE, TX - 0.5, .2, TZ, { shadow: false });                       // 기단
    rbox(zone, 18, 8.0, 60, .5, 0xf6f8fa, TX, 4.4, TZ);                                        // 본체
    box(zone, .35, 5.6, 54, AIR_GLASS, T0.x0 + .9, 4.2, TZ, { rough: .3, metal: 0, shadow: false });   // 서쪽 유리 커튼월
    box(zone, .3, 4.6, 48, AIR_GLASS, T0.x1 - .9, 4.4, TZ, { rough: .3, metal: 0, shadow: false });   // 동쪽 창
    for (let k = 0; k < 10; k++) box(zone, .5, 5.8, .5, 0xf6f8fa, T0.x0 + .78, 4.2, TZ - 24.3 + k * 5.4, { shadow: false });
    box(zone, .62, 1.0, 58, 0x3d8fd6, T0.x0 + .62, 8.5, TZ, { shadow: false });               // 처마 하늘빛 띠
    // 아치형 배럴 지붕
    (function barrelRoof() {
      const r = 9.6, len = 61, geo = new T.CylinderGeometry(r, r, len, 18, 1, false, Math.PI / 2, Math.PI);
      geo.rotateX(Math.PI / 2);
      const roof = new T.Mesh(geo, M.mat(0xe3f2f8, { rough: .85 }));
      roof.position.set(TX, 8.4, TZ); roof.scale.y = .52; roof.castShadow = false; roof.receiveShadow = true; zone.add(roof);
      for (const zz of [-24, 0, 24]) {
        const rib = new T.Mesh(new T.TorusGeometry(r + .12, .16, 5, 18, Math.PI), M.mat(0xbfe3ef, { rough: .85 }));
        rib.position.set(TX, 8.4, TZ + zz); rib.scale.y = .52; rib.castShadow = false; zone.add(rib);
      }
    })();
    // 서쪽 진입 캐노피(기둥 2) + 지붕 간판
    rbox(zone, 8.2, .38, 38, .1, 0xf4f7f9, T0.x0 - 4.2, 7.6, TZ);
    for (const zz of [-14, 14]) cyl(zone, .32, .38, 7.4, 0xe3e9ee, T0.x0 - 7.6, 3.7, TZ + zz, { seg: 8 });
    box(zone, .3, 2.7, .3, 0xe3e9ee, T0.x0 - 5.4, 9.1, TZ - 10, { shadow: false });
    box(zone, .3, 2.7, .3, 0xe3e9ee, T0.x0 - 5.4, 9.1, TZ + 10, { shadow: false });
    box(zone, .28, 2.7, 20, 0x1d3c58, T0.x0 - 5.4, 10.8, TZ, { shadow: false });
    M.textPlane(zone, ['✈ 하늘공항'], 15.6, T0.x0 - 5.58, 10.8, TZ, { px: 96, ry: -Math.PI / 2, color: '#fffdf5', bg: 'rgba(24,58,92,0.92)', pad: .28 });
    // 서쪽 입구 문 2곳 · 동쪽 정문 · 광장 간판
    for (const zz of [-11, 11]) {
      box(zone, .3, 3.0, 3.2, 0x2f5878, T0.x0 + .82, 1.8, TZ + zz, { shadow: false });
      box(zone, .34, .3, 3.4, 0xf6f8fa, T0.x0 + .8, 3.45, TZ + zz, { shadow: false });
    }
    box(zone, .3, 3.2, 6.4, 0x2f5878, T0.x1 - .82, 1.9, TZ, { shadow: false });
    rbox(zone, 6, .34, 10, .1, 0xf4f7f9, T0.x1 + 3.0, 5.0, TZ);
    for (const zz of [-4.2, 4.2]) cyl(zone, .26, .3, 4.9, 0xe3e9ee, T0.x1 + 5.4, 2.45, TZ + zz, { seg: 7 });
    for (const s of [-1, 1]) cyl(zone, .14, .18, 3.8, WOOD, 1595, 1.9, TZ + s * 4.5, { seg: 6 });
    M.textPlane(zone, ['✈ 하늘공항'], 11.5, 1595, 3.8, TZ, { px: 96, ry: Math.PI / 2, color: '#fff', bg: '#1d3c58', pad: .28 });
    // 탑승교 2 — 터미널 서쪽 벽 → 주기장 비행기 문
    for (const zz of [A.STAND_A[1] + 1.5, A.STAND_B[1] + 1.5]) {
      box(zone, 26, 2.3, 2.3, 0xe6ecf0, 1538, 4.5, zz);
      box(zone, 1.2, 2.5, 2.7, 0x3d8fd6, 1526.2, 4.4, zz);
      box(zone, .5, 2.3, 2.5, 0xf4f7f9, 1548, 4.5, zz);
      for (const xx of [1534, 1542]) { cyl(zone, .18, .22, 3.4, 0xb9c4cc, xx, 1.7, zz - 0.9, { seg: 6 }); cyl(zone, .18, .22, 3.4, 0xb9c4cc, xx, 1.7, zz + 0.9, { seg: 6 }); }
    }
    // 광장 화단 4 · 가로등 6 · 나무 6
    for (const [px, pz] of [[1580, -120], [1592, -120], [1580, -70], [1592, -70]]) {
      box(zone, 2.6, .5, 2.6, 0xd8c8a8, px, .31, pz);
      M.sph(zone, .78, 0x63b262, px, .95, pz, { wseg: 8, hseg: 6 });
      M.flowers(zone, px + 1.5, pz, .55, 7, [0xffb3d1, 0xfff2a3, 0xffffff], px * 3 + pz);
    }
    for (const zz of [-122, -104, -86, -68]) streetLamp(zone, 1588, zz);
    streetLamp(zone, 1470, -56); streetLamp(zone, 1530, -56);
    for (const [tx, tz, ts, tp] of [[1582, -114, .62, 0], [1592, -108, .58, 1], [1582, -76, .62, 0], [1592, -82, .58, 1], [1602, -140, .8, 1], [1604, -168, .75, 1]]) {
      treeLow(zone, tx, tz, ts, tp, tp ? 0x4f9c52 : 0x5fae5a);
    }

    // 5) 관제탑 (1445,−152) — 가늘게 좁아지는 흰 탑신 + 빨강/흰 경고 띠 + 8각 유리 캡 + 레이더 접시
    (function tower() {
      const x = A.TOWER[0], z = A.TOWER[1];
      cyl(zone, 5.0, 5.6, 1.4, AIR_STONE, x, .74, z, { seg: 16 });
      cyl(zone, 2.0, 2.75, 25, 0xf2f5f7, x, 14.0, z, { seg: 14 });
      for (const yy of [7.0, 14.6, 22.2]) cyl(zone, 2.28 + (22.2 - yy) * .022, 2.42 + (22.2 - yy) * .022, 2.1, 0xe0483f, x, yy, z, { seg: 14 });
      cyl(zone, 4.1, 4.3, 1.0, 0xdbe3e8, x, 27.0, z, { seg: 16 });
      cyl(zone, 2.7, 3.5, 3.0, AIR_GLASS, x, 29.0, z, { seg: 8, rough: .3, metal: 0, shadow: false });
      for (let k = 0; k < 8; k++) { const a = k * tau / 8; box(zone, .22, 3.0, .22, 0xf6f8fa, x + Math.sin(a) * 3.0, 29.0, z + Math.cos(a) * 3.0, { ry: a, shadow: false }); }
      cyl(zone, 4.3, 4.4, .5, 0xf6f8fa, x, 30.75, z, { seg: 16 });
      M.cone(zone, 4.1, 1.9, 0x3d8fd6, x, 32.0, z, { seg: 16, shadow: false });
      cyl(zone, .09, .12, 5.4, 0xdbe3e8, x, 35.2, z, { seg: 6 });
      const dish = M.sph(zone, 1.5, 0xf4f7f9, x + 1.1, 37.0, z + .3, { wseg: 12, hseg: 8, shadow: false }); dish.scale.set(1, .38, 1); dish.rotation.x = -.7;
      cyl(zone, .06, .08, 1.6, 0xdbe3e8, x + .7, 36.4, z + .2, { seg: 5 });
      M.sph(zone, .3, 0xff7b6e, x, 38.1, z, { wseg: 7, hseg: 5, shadow: false });
    })();

    // 6) 격납고 3동 — 아치형 골판지붕 · 남쪽 활짝 열린 미닫이문 (가운데 동에 작은 비행기 반쯤)
    (function hangars() {
      const HZ = A.HANGAR_Z, R0 = 14;
      function hangar(cx) {
        box(zone, 28, .14, 18, 0xc9c5ba, cx, .09, HZ, { shadow: false });                     // 바닥
        box(zone, 28, 6.5, .6, 0xe3e9ee, cx, 3.3, HZ - 8.7);                                  // 뒤벽
        for (const s of [-1, 1]) box(zone, .6, 6.5, 18, 0xe3e9ee, cx + s * 13.7, 3.3, HZ);    // 좌우 벽
        box(zone, 24, 6.1, .25, 0x2b333f, cx, 3.2, HZ - 8.35, { shadow: false });             // 어두운 안쪽
        const geo = new T.CylinderGeometry(R0, R0, 18.4, 14, 1, false, Math.PI / 2, Math.PI);
        geo.rotateX(Math.PI / 2);
        const roof = new T.Mesh(geo, M.mat(0xdfe6ea, { rough: .85 }));
        roof.position.set(cx, 6.5, HZ); roof.scale.y = .5; roof.castShadow = false; roof.receiveShadow = true; zone.add(roof);
        for (const zz of [-7, -3.5, 0, 3.5, 7]) {
          const rib = new T.Mesh(new T.TorusGeometry(R0 + .12, .16, 5, 16, Math.PI), M.mat(0xbfc9d1, { rough: .85 }));
          rib.position.set(cx, 6.5, HZ + zz); rib.scale.y = .5; rib.castShadow = false; zone.add(rib);
        }
        box(zone, 28.4, .55, .5, 0xf6f8fa, cx, 6.8, HZ + 8.9, { shadow: false });             // 앞 처마 띠
        for (const s of [-1, 1]) box(zone, 8.6, 5.9, .34, 0x4a7fb4, cx + s * 9.2, 3.05, HZ + 8.85, { shadow: false });   // 열린 미닫이문
        box(zone, 0.28, 5.6, 0.3, 0xf6f8fa, cx, 3.0, HZ + 8.95, { shadow: false });
      }
      A.HANGAR_X.forEach(function (cx) { hangar(cx); });
    })();

    // 7) 주기 비행기 2대(흰/파랑 · 흰/산호) + 격납고 안 작은 비행기 (정적 → 굽는다)
    (function parkedPlanes() {
      const livery = [
        { body: 0xf7f9fb, stripe: 0x2f7fbf, accent: 0xa9d3ec, tail: 0x2f7fbf },
        { body: 0xfff8f4, stripe: 0xe8664a, accent: 0xf6b8a6, tail: 0xe8664a }
      ];
      [[A.STAND_A, 0], [A.STAND_B, 1]].forEach(function (st) {
        const air = makeAirliner(livery[st[1]]);
        air.g.position.set(st[0][0], 0, st[0][1]);
        air.g.rotation.y = -Math.PI / 2;      // 기수 서쪽(활주로 쪽)
        air.g.scale.setScalar(.92);
        zone.add(air.g);
      });
      const small = makeAirliner(livery[0]);
      small.g.position.set(1512, 0, -186.6);
      small.g.scale.setScalar(.5);            // 기수 남쪽(+z) — 가운데 격납고 문 밖으로 살짝
      zone.add(small.g);
    })();

    // 8) 연료 탱크 2 · 수하물 카트 3 + 견인차 · 풍향계 2
    (function fuelAndCarts() {
      for (const [fx, col] of [[1581, 0xf2f5f7], [1587.5, 0xe3e9ee]]) {
        cyl(zone, 2.3, 2.3, 4.4, col, fx, 2.3, -170, { seg: 14 });
        M.sph(zone, 2.3, col, fx, 4.5, -170, { wseg: 14, hseg: 7, shadow: false }).scale.y = .55;
        cyl(zone, 2.36, 2.36, .7, 0xe0483f, fx, 3.3, -170, { seg: 14, shadow: false });
        cyl(zone, .1, .12, 1.2, 0x9aa5ae, fx, 5.7, -170, { seg: 5 });
      }
      box(zone, 2.8, .08, 1.6, 0xb9c4cc, 1583, .2, -170, { shadow: false });
      // 수하물 트레일러 3 + 노랑 견인차 (남쪽 주기장 가장자리)
      const cy = -57;
      box(zone, 2.6, 1.2, 2.0, 0xf2c94c, 1520, .95, cy);                                     // 견인차
      box(zone, 1.5, 1.0, 1.8, 0x3d8fd6, 1521.3, 1.7, cy, { shadow: false });
      for (const [ox, col] of [[-3.2, 0x3d8fd6], [-5.6, 0xe8664a], [-8.0, 0x5fa85f]]) {
        box(zone, 2.1, .95, 1.9, col, 1520 + ox, .82, cy, { shadow: false });
        box(zone, 1.7, .5, 1.5, 0xd8b98a, 1520 + ox, 1.5, cy, { shadow: false });
        for (const s of [-1, 1]) cyl(zone, .26, .26, .2, 0x2b3036, 1520 + ox, .28, cy + s * .85, { rx: Math.PI / 2, seg: 8 });
      }
      // 풍향계 2 — 활주로 남/북 끝 서쪽 잔디
      for (const [wx, wz] of [[1362, 70], [1362, -246]]) {
        cyl(zone, .13, .17, 5.4, 0xf2f5f7, wx, 2.7, wz, { seg: 7 });
        for (let k = 0; k < 3; k++) cyl(zone, .2, .2, .6, k === 1 ? 0xe0483f : 0xf2f5f7, wx, 1.0 + k * .75, wz, { seg: 7, shadow: false });
        M.cone(zone, .62, 1.8, 0xe8664a, wx + 1.2, 5.3, wz, { rz: -Math.PI / 2, seg: 8, shadow: false });
        M.cone(zone, .44, 1.3, 0xf6f8fa, wx + 2.3, 5.3, wz, { rz: -Math.PI / 2, seg: 8, shadow: false });
        M.cone(zone, .3, .9, 0xe8664a, wx + 3.05, 5.3, wz, { rz: -Math.PI / 2, seg: 8, shadow: false });
      }
    })();
  }

  // ── v5.9.7 ✈️ 비행기 이착륙·선회 회로 — 한 바퀴 3,225.6m · 약 129.6초 (2대가 반 주기 64.8초 어긋나게) ──
  //  ①활주로 활주(남→북) ②이륙·상승(NE 좌선회) ③북쪽 횡단 → NW 선회 ④서쪽 횡단(미래시 상공 185m)
  //  ⑤SW 선회 ⑥남쪽 횡단 ⑦최종 선회(FA) ⑧최종 접근·착륙(남단→북쪽) ⑨롤아웃 → 오른쪽 U턴
  //  ⑩유도로 남하 ⑪남단 U턴 → 다시 활주로 정렬. 위치는 시각 t 식만으로 정해진다(프레임률 무관).
  //  · 고도 185m — 로켓 발사·착륙 패드에서 180m+, 금융허브(144m)·바깥 언덕(최고 112.8m)·솔빛산/케이블권 밖.
  const AIR_PATH = (function buildAirPath() {
    function line(p0, p1) {
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.max(2, Math.ceil(L / 2)), o = [];
      for (let i = 0; i <= n; i++) o.push([p0[0] + (p1[0] - p0[0]) * i / n, p0[1] + (p1[1] - p0[1]) * i / n]);
      return o;
    }
    function arc(cx, cz, r, a0, a1) {
      const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 2)), o = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
      return o;
    }
    const RW = A.RW_X, TX = A.TAXI_X, NE_R = 70, NW_R = 170, SW_R = 170, FA_R = 80, UT_R = 10.5, UT_Z = 62;
    const CCX = 700, N_Z = -300 - NE_R, W_X = CCX - NW_R, Z_SW = 110, S_Z = Z_SW + SW_R, FA_X0 = 1301, FA_CZ = S_Z - FA_R;
    const legs = [
      ['roll', line([RW, 62], [RW, -120])],
      ['climb0', line([RW, -120], [RW, -300])],
      ['turnNE', arc(RW - NE_R, -300, NE_R, 0, -Math.PI / 2)],
      ['north', line([RW - NE_R, N_Z], [CCX, N_Z])],
      ['turnNW', arc(CCX, N_Z + NW_R, NW_R, -Math.PI / 2, -Math.PI)],
      ['west', line([W_X, N_Z + NW_R], [W_X, Z_SW])],
      ['turnSW', arc(CCX, Z_SW, SW_R, -Math.PI, -Math.PI * 1.5)],
      ['south', line([CCX, S_Z], [FA_X0, S_Z])],
      ['turnFA', arc(FA_X0, FA_CZ, FA_R, Math.PI / 2, 0)],
      ['final', line([RW, FA_CZ], [RW, -25])],
      ['rollout', line([RW, -25], [RW, -122])],
      ['exit', arc((RW + TX) / 2, -122, (TX - RW) / 2, Math.PI, 2 * Math.PI)],
      ['taxi', line([TX, -122], [TX, UT_Z])],
      ['uturn', arc(TX - UT_R, UT_Z, UT_R, 0, Math.PI)]
    ];
    const pts = [], name = [];
    legs.forEach(function (lg) {
      const p = lg[1], st = pts.length ? 1 : 0;
      for (let i = st; i < p.length; i++) { pts.push(p[i]); name.push(lg[0]); }
    });
    const N = pts.length - 1, S = [0];
    for (let i = 1; i <= N; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = S[N], range = {};
    for (let i = 0; i < N; i++) { const nm = name[i]; if (!range[nm]) range[nm] = [S[i], S[i + 1]]; else range[nm][1] = S[i + 1]; }
    const sAt = function (nm, f) { const r = range[nm]; return r[0] + (r[1] - r[0]) * f; };
    // 속도 — 활주 5→33.6 m/s(+3.0 m/s²) · 순항 36 · 최종 30→27 · 착륙 후 27→8 · 유도로 8.5 · U턴 6
    const V_START = 5, V_TAXI = 8.5, V_UT = 6, V_TD = 27, V_ROUT = 8, V_CRUISE = 36, V_FA = 30;
    const vRot = Math.sqrt(V_START * V_START + 2 * 3.0 * (range.roll[1] - range.roll[0]));
    const spdKnots = [
      [0, V_START], [range.roll[1], vRot], [sAt('north', 0.5), V_CRUISE],
      [range.turnFA[0], V_CRUISE], [range.turnFA[1], V_FA], [sAt('final', 0.75), V_TD],
      [range.rollout[0], V_TD], [range.rollout[1], V_ROUT], [range.exit[0], 7.5],
      [range.taxi[0], V_TAXI], [range.taxi[1], 7], [range.uturn[0], V_UT], [L, V_START]
    ];
    function speedAt(s) {
      if (s < 0) s = 0; if (s > L) s = L;
      for (let i = 0; i < spdKnots.length - 1; i++) {
        const a = spdKnots[i], b = spdKnots[i + 1];
        if (s <= b[0]) { const d = b[0] - a[0]; return d < 1e-9 ? b[1] : a[1] + (b[1] - a[1]) * (s - a[0]) / d; }
      }
      return spdKnots[spdKnots.length - 1][1];
    }
    const STEP = 0.5, M = Math.ceil(L / STEP), ts = new Float32Array(M + 1);
    for (let i = 0; i < M; i++) {
      const v = 0.5 * (speedAt(i * STEP) + speedAt((i + 1) * STEP));
      ts[i + 1] = ts[i] + STEP / Math.max(v, 0.5);
    }
    const P = ts[M];
    function sAtTime(t) {
      let tt = t % P; if (tt < 0) tt += P;
      let lo = 0, hi = M;
      while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (ts[mid] <= tt) lo = mid; else hi = mid; }
      const t0 = ts[lo], t1 = ts[lo + 1];
      return (lo + (t1 - t0 < 1e-9 ? 0 : (tt - t0) / (t1 - t0))) * STEP;
    }
    // 고도 — 활주 0 → 이륙 상승 → NW 선회 끝 185m(순항) → 서쪽 0.75 지점까지 185 → 착륙까지 직선 활공(약 6.9°)
    const altKnots = [
      [0, 0], [range.roll[1], 0], [range.climb0[1], 30], [range.turnNE[1], 44],
      [range.turnNW[0], 130], [range.turnNW[1], 185], [sAt('west', 0.75), 185],
      [range.rollout[0], 0], [L, 0]
    ];
    function altAt(s) {
      if (s < 0) s = 0; if (s > L) s = L;
      for (let i = 0; i < altKnots.length - 1; i++) {
        const a = altKnots[i], b = altKnots[i + 1];
        if (s <= b[0]) { const d = b[0] - a[0]; return d < 1e-9 ? b[1] : a[1] + (b[1] - a[1]) * (s - a[0]) / d; }
      }
      return 0;
    }
    function posAt(s) {
      let ss = s % L; if (ss < 0) ss += L;
      let lo = 0, hi = N;
      while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (S[mid] <= ss) lo = mid; else hi = mid; }
      const d = S[hi] - S[lo], k = d < 1e-9 ? 0 : (ss - S[lo]) / d;
      return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * k, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * k, lo];
    }
    return { pts: pts, name: name, N: N, S: S, L: L, range: range, P: P, STEP: STEP, M: M, speedAt: speedAt, sAtTime: sAtTime, altAt: altAt, posAt: posAt };
  })();

  const airportPlanes = [];
  let airportOverride = null, curAir = 0;

  /** 시각 t(초)의 비행기 자세 — 위치·방향·피치·뱅크·기어·프로펠러. */
  function airportPose(t) {
    if (M.airWarp) t = M.airWarp(t);
    const AP = AIR_PATH, s = AP.sAtTime(t), p = AP.posAt(s);
    const x = p[0], z = p[1], idx = Math.min(p[2], AP.N - 1), nm = AP.name[idx];
    const y = AP.altAt(s), v = AP.speedAt(s);
    function yawAt(ss) { const a = AP.posAt(ss - 1.6), b = AP.posAt(ss + 1.6); return Math.atan2(b[0] - a[0], b[1] - a[1]); }
    const yaw = yawAt(s);
    function wrap(a) { while (a > Math.PI) a -= tau; while (a < -Math.PI) a += tau; return a; }
    const dYaw = wrap(yawAt(s + 3) - yawAt(s - 3));
    const pitch = Math.atan2(AP.altAt(s + 3) - AP.altAt(s - 3), 6);
    let roll = -Math.atan2(v * v * (dYaw / 6), 9.8);
    const cap = y < 0.6 ? 0.10 : 0.58;          // 지상에서는 살짝만 · 공중 최대 33°
    roll = Math.max(-cap, Math.min(cap, roll));
    let gear = false;
    if (nm === 'roll' || nm === 'rollout' || nm === 'exit' || nm === 'taxi' || nm === 'uturn') gear = true;
    else if (nm === 'climb0') gear = y < 6;
    else if (nm === 'final') gear = y < 32;
    return { x: x, y: y, z: z, yaw: yaw, pitch: pitch, roll: roll, speed: v, s: s, leg: nm, gear: gear };
  }

  function updateAirplanes(clk, dt) {
    if (!airportPlanes.length) return;
    const P = AIR_PATH.P + (M.airExtra || 0);      // v5.13.0 — 탑승구에서 서는 시간만큼 길어진다
    curAir = airportOverride !== null ? airportOverride : clk;
    for (let k = 0; k < airportPlanes.length; k++) {
      const air = airportPlanes[k];
      const t = curAir + k * P / 2;
      const q = airportPose(t);
      air.g.position.set(q.x, q.y, q.z);
      air.g.rotation.set(q.pitch, q.yaw, q.roll);
      air.gear.visible = q.gear;
      for (let j = 0; j < air.props.length; j++) air.props[j].rotation.z = (t * (46 + j * 5)) % tau;
      const near = q.y < 28;
      air.blob.visible = near;
      if (near) {
        const sc = 1 - 0.3 * (q.y / 28);
        air.blob.position.set(q.x, q.y < 0.5 ? 0.105 : 0.085, q.z);
        air.blob.scale.set(15 * sc, 18 * sc, 1);
      }
      air.pose = q;
    }
  }

  function buildAirliners() {
    const liveries = [
      { body: 0xf7f9fb, stripe: 0x2f7fbf, accent: 0xa9d3ec, tail: 0x2f7fbf },    // 흰 몸통 + 하늘파랑
      { body: 0xfff8f4, stripe: 0xe8664a, accent: 0xf6b8a6, tail: 0xe8664a }     // 흰 몸통 + 산호빛
    ];
    airportPlanes.length = 0;
    for (let k = 0; k < 2; k++) {
      const air = makeAirliner(liveries[k]);
      air.g.scale.setScalar(.92);
      M.actors.add(air.g);
      const blob = M.blobShadow(M.actors, 15, 18, 0.1);
      airportPlanes.push({ g: air.g, gear: air.gear, props: air.props, blob: blob, pose: null });
    }
    updateAirplanes(AIR_PATH.P * 0.30, 0);
  }

  // ── 정적 구조물: 발사대·착륙장·관제·격납고·탱크·주거·승강장·선착장 ─────────────
  function buildRocket() {
    const far = M.far;
    // 1) v5.8.1 — 직선 운하(EAST_RIVER)는 없앴다. 그 자리는 들판 잔디와 평지 4차선 도로다.

    // 2) 로켓 마을 대지(둥근 사각형 잔디 판)
    (function land() {
      const rim = M.roundedRectPoints(R.X0 - 2.4, R.X1 + 2.4, R.Z0 - 2.4, R.Z1 + 2.4, R.CORNER + 2.4, 2.6);
      M.ribbon(far, rim, 2.6, 0.008, SAND, { closed: true, rough: 1 });
      const pts = M.roundedRectPoints(R.X0, R.X1, -R.Z1, -R.Z0, R.CORNER, 2.6);
      const shape = new T.Shape();
      pts.forEach(function (p, i) { if (i) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]); });
      // v5.9.12 — 양수 polygonOffset: 아래층을 뒤로 밀어 **아스팔트 도로·차선·발사대·착륙장이 항상 위**로 그려지게 한다.
      //  (v5.9.11 의 음수 [-1,-1]/[-2,-2] 는 먼 시점에서 잔디 판을 도로 앞으로 끌어당겨 버스 회차로·패드를 덮었다)
      const plate = new T.Mesh(new T.ShapeGeometry(shape, 8), M.mat(GRASS, { rough: .98, polyOffset: [2, 2] }));
      plate.rotation.x = -Math.PI / 2; plate.position.y = 0.01;
      plate.receiveShadow = true; plate.castShadow = false;
      far.add(plate);
      // 밝은 잔디 둔덕 몇 개 — v5.8.2: 에코 헥사 콜로니 바탕 원 + 발사대·남동쪽 둔덕 (판보다 덜 뒤로 — 판 위에 보인다)
      for (const [ex, ez, rx, rz] of [[1128, 36, 104, 104], [1250, -180, 46, 44], [1220, 150, 40, 28]]) {
        const m = new T.Mesh(new T.CircleGeometry(1, 40), M.mat(GRASS2, { rough: .98, polyOffset: [1, 1] }));
        m.rotation.x = -Math.PI / 2; m.position.set(ex, 0.016, ez); m.scale.set(rx, rz, 1);
        m.receiveShadow = true; m.castShadow = false; far.add(m);
      }
    })();

    // 3) ① 발사대·착륙 패드·타워·관제·격납고 (전부 구워 1덩어리로)
    const zoneA = group(far, 0, 0, 0, 0);
    (function launchComplex() {
      // 발사대
      const [lx, lz] = R.LAUNCH;
      cyl(zoneA, R.LAUNCH_R, R.LAUNCH_R + .3, .5, PAD, lx, .25, lz, { seg: 48 });
      const ring = new T.Mesh(new T.TorusGeometry(R.LAUNCH_R - 3.2, .28, 6, 48), M.mat(GOLD));
      ring.rotation.x = Math.PI / 2; ring.position.set(lx, .56, lz); zoneA.add(ring);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + Math.PI / 4;
        box(zoneA, 6.5, .06, .42, LINE, lx + Math.sin(a) * 8.2, .56, lz + Math.cos(a) * 8.2, { ry: a });
      }
      // 발사 받침대 · 클램프 4
      box(zoneA, 9.5, 1.1, 9.5, 0xb7b0a2, lx, 1.05, lz);
      for (const [ox, oz] of [[-2.9, 0], [2.9, 0], [0, -2.9], [0, 2.9]]) box(zoneA, 1.0, 1.5, 1.0, DARK, lx + ox, 2.2, lz + oz);
      // 화염 도랑 — 남쪽으로 뻗은 배기로
      box(zoneA, 8.5, .28, 22, 0x39424d, lx, .16, lz + 24);
      for (const s of [-1, 1]) box(zoneA, .5, 1.1, 22, 0xb7b0a2, lx + s * 4.4, .7, lz + 24);
      // v5.9.9 — 🏗️ 메카질라 캐치 타워(강철 격자 · 크레인 · 피뢰침) — 옛 빨강·흰 타워 자리 그대로
      buildMechazillaTower(zoneA);
      // 발사대 조명탑 4
      for (const [ox, oz] of [[-20, 12], [20, 12], [-20, -14], [20, -14]]) {
        cyl(zoneA, .24, .34, 9, 0x6f7b88, lx + ox, 4.5, lz + oz, { seg: 6 });
        box(zoneA, .9, .55, .9, 0xfff2b8, lx + ox, 9.2, lz + oz);
      }
      // 착륙 패드 — 동심원 · 헬리패드식 표식
      const [dx, dz] = R.LANDING;
      cyl(zoneA, R.LANDING_R, R.LANDING_R + .3, .34, PAD, dx, .17, dz, { seg: 48 });
      for (const [r, w] of [[11.5, .42], [8.2, .34], [4.6, .3]]) {
        const t = new T.Mesh(new T.TorusGeometry(r, w * .5, 6, 44), M.mat(LINE));
        t.rotation.x = Math.PI / 2; t.position.set(dx, .4, dz); zoneA.add(t);
      }
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4;
        box(zoneA, 3.4, .05, .5, GOLD, dx + Math.sin(a) * 6.4, .4, dz + Math.cos(a) * 6.4, { ry: a });
      }
      const lpad = M.sph(zoneA, 1.2, GOLD, dx, .3, dz); lpad.scale.y = .16;
      // 패드 조명등 4
      for (const [ox, oz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
        cyl(zoneA, .16, .22, 4.2, 0x6f7b88, dx + ox, 2.1, dz + oz, { seg: 6 });
        box(zoneA, .6, .4, .6, 0xfff2b8, dx + ox, 4.4, dz + oz);
      }
      // 관제·지원 시설 — 관제 돔
      const [cx, cz] = R.DOME;
      cyl(zoneA, 13, 13.4, 4, CONCRETE, cx, 2, cz, { seg: 32 });
      const dome = M.sph(zoneA, 12, WHITE, cx, 4, cz, { wseg: 24, hseg: 14 }); dome.scale.y = .72;
      const band = new T.Mesh(new T.TorusGeometry(11.9, .42, 6, 40), M.mat(0x7fc4e8)); band.rotation.x = Math.PI / 2; band.position.set(cx, 5.4, cz); zoneA.add(band);
      for (const [ox, oz] of [[-5, -6], [5, -6], [-6, 5], [6, 5]]) box(zoneA, 1.8, 1.2, .14, 0x2f6a8a, cx + ox, 6.2, cz + oz, { ry: Math.atan2(ox, oz) });
      // 안테나 접시
      cyl(zoneA, .22, .3, 5, 0x8e9aa6, cx + 4, 12.2, cz - 3, { seg: 8 });
      const dish = M.sph(zoneA, 2.3, WHITE, cx + 4, 15.6, cz - 3, { wseg: 14, hseg: 8 }); dish.scale.set(1, .42, 1); dish.rotation.x = -.7;
      cyl(zoneA, .08, .1, 3, DARK, cx - 5, 12.6, cz + 2, { seg: 6 });
      M.textPlane(zoneA, ['관제 센터'], 7.5, cx, 3.6, cz + 13.45, { color: '#fff', bg: '#123248', px: 84 });
      // 격납고 — 조립동
      const [hx, hz] = R.HANGAR;
      box(zoneA, 48, .9, 26, CONCRETE, hx, .45, hz);
      rbox(zoneA, 45, 17, 22, .8, 0xeef1f0, hx, 9.4, hz);
      rbox(zoneA, 46, 3.2, 23, .9, BLUE, hx, 1.9, hz);
      box(zoneA, 17, 12.5, .5, 0x2c3a47, hx, 7.1, hz + 11.1);
      for (let i = -3; i <= 3; i++) box(zoneA, .22, 12.5, .62, 0x56636f, hx + i * 2.4, 7.1, hz + 11.2);
      box(zoneA, 19, 1.2, .7, GOLD, hx, 13.9, hz + 11.2);
      rbox(zoneA, 30, 2.6, 20, .9, 0xdfe6ea, hx, 18.8, hz);
      M.textPlane(zoneA, ['로켓 조립 격납고'], 14, hx, 16.0, hz + 11.2, { color: '#fff', bg: '#123248', px: 88 });
      // 연료 탱크 3 + 배관
      for (const [ox, oz, r] of [[1170, -128, 3.0], [1178, -134, 2.4], [1163, -137, 2.2]]) {
        M.sph(zoneA, r, WHITE, ox, 4.2 + r * .3, oz, { wseg: 12, hseg: 8 });
        for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .4; cyl(zoneA, .16, .2, 4.2, 0x8e9aa6, ox + Math.sin(a) * r * .7, 2.1, oz + Math.cos(a) * r * .7, { seg: 6 }); }
      }
      box(zoneA, .3, .3, 14, 0x9aa5ae, 1168, .5, -122, { ry: .5 });
      // 태양광 판 6
      for (let i = 0; i < 6; i++) {
        const sx = 1306 + (i % 2) * 5.2, sz = -236 + Math.floor(i / 2) * 5.6;
        box(zoneA, 4.2, .16, 2.6, 0x274566, sx, 1.1, sz, { rx: .32 });
        cyl(zoneA, .1, .12, 1.2, 0x7d8792, sx, .6, sz, { seg: 5 });
      }
      // 발사 관람 광장
      const [vx, vz] = R.VIEW;
      cyl(zoneA, 12, 12.4, .28, STONE, vx, .14, vz, { seg: 28 });
      const vring = new T.Mesh(new T.TorusGeometry(11.6, .16, 6, 30), M.mat(GOLD)); vring.rotation.x = Math.PI / 2; vring.position.set(vx, .32, vz); zoneA.add(vring);
      M.textPlane(zoneA, ['🚀 발사 관람 광장'], 8, vx, 2.4, vz - 8.5, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + .2;
        box(zoneA, 1.8, .3, .5, WOOD, vx + Math.sin(a) * 9.6, .62, vz + Math.cos(a) * 9.6, { ry: a });
        box(zoneA, .18, .5, .42, DARK, vx + Math.sin(a) * 9.6, .35, vz + Math.cos(a) * 9.6, { ry: a });
      }
      // 안내판
      M.textPlane(zoneA, ['로켓 마을 · Rocket Village', '🌿 에코 헥사 콜로니'], 16, 1118, 5.6, -70, { color: '#fff', bg: '#123248', px: 92 });
      cyl(zoneA, .22, .3, 5.6, DARK, 1110, 2.8, -70, { seg: 6 });
      cyl(zoneA, .22, .3, 5.6, DARK, 1126, 2.8, -70, { seg: 6 });
      // v5.9.16 — 🌍 전용 궤도 발사장(콘크리트 패드·화염 덕트·급유·탑승 타워·탱크 2기·관제 부스·표지판) — 같은 zoneA 에 굽는다
      buildOrbitSite(zoneA);
    })();
    M.bakeStatic(zoneA, []);

    // 4) ② 에코 헥사 콜로니 (v5.8.2) — 중심 유리 천문 돔 허브 + 헥사 마당 6개(연못 · 집 8채) + 중심가 사택 2채 = 50채
    const zoneB = group(far, 0, 0, 0, 0);
    (function colony() {
      const CX = R.VILLAGE_CX, CZ = R.VILLAGE_CZ;

      // (a) 중심 광장 — 원형 석재 광장 + 금빛 테 2겹 + 12방위 방사 석재 줄
      cyl(zoneB, R.PLAZA_R, R.PLAZA_R + .5, .24, STONE, CX, .12, CZ, { seg: 56 });
      const pr1 = new T.Mesh(new T.TorusGeometry(R.PLAZA_R - 1.1, .26, 6, 56), M.mat(GOLD));
      pr1.rotation.x = Math.PI / 2; pr1.position.set(CX, .26, CZ); pr1.castShadow = false; zoneB.add(pr1);
      const pr2 = new T.Mesh(new T.TorusGeometry(R.PLAZA_R - 5.2, .16, 6, 56), M.mat(0xf7f2e4));
      pr2.rotation.x = Math.PI / 2; pr2.position.set(CX, .25, CZ); pr2.castShadow = false; zoneB.add(pr2);
      for (let i = 0; i < 12; i++) {
        const a = i * tau / 12, r0 = 17.4, r1 = R.PLAZA_R - 2.0, rm = (r0 + r1) / 2;
        box(zoneB, .34, .03, r1 - r0, 0xf3ead6, CX + Math.sin(a) * rm, .245, CZ + Math.cos(a) * rm, { ry: a, shadow: false });
      }

      // (b) 중심 기단 — 2단 석재 계단 위 흰 원통 기단 + 하늘빛 띠 + 기둥 16
      cyl(zoneB, R.DOME_R + 1.4, R.DOME_R + 1.7, .42, HC.stone, CX, .45, CZ, { seg: 48 });
      cyl(zoneB, R.DOME_R, R.DOME_R + .25, 2.5, 0xf6f4ee, CX, 1.85, CZ, { seg: 48 });
      const dband = new T.Mesh(new T.TorusGeometry(R.DOME_R + .16, .14, 6, 48), M.mat(0x4f9bc9));
      dband.rotation.x = Math.PI / 2; dband.position.set(CX, 2.75, CZ); dband.castShadow = false; zoneB.add(dband);
      for (let i = 0; i < 16; i++) {
        const a = i * tau / 16;
        box(zoneB, .42, 2.5, .42, HC.shell, CX + Math.sin(a) * (R.DOME_R + .16), 1.85, CZ + Math.cos(a) * (R.DOME_R + .16), { ry: a });
      }

      // (c) 유리 천문 돔 — 반투명 유리 반구 + 16갈비 + 가로 테 4 + 큐폴라·금빛 첨탑 + 안의 천체 망원경
      const DR = 14.4, DH = 12.9, DY = 3.1;
      if (!domeGlassGeo) {
        domeGlassGeo = new T.SphereGeometry(DR, 22, 10, 0, tau, 0, Math.PI / 2);
        domeRibGeo = new T.TorusGeometry(DR + .08, .11, 4, 12, Math.PI / 2);
      }
      const glass = new T.Mesh(domeGlassGeo, M.mat(0x8fd8e8, { rough: .16, metal: .12, transparent: true, opacity: .5, side: T.DoubleSide }));
      glass.position.set(CX, DY, CZ); glass.scale.y = DH / DR; glass.castShadow = false; glass.receiveShadow = false; zoneB.add(glass);
      for (let i = 0; i < 16; i++) {
        const rib = new T.Mesh(domeRibGeo, M.mat(HC.rib, { rough: .75 }));
        rib.rotation.y = i * tau / 16; rib.position.set(CX, DY, CZ); rib.scale.y = DH / DR; rib.castShadow = false; zoneB.add(rib);
      }
      for (const f of [.26, .5, .72, .9]) {
        const rr = DR * Math.cos(Math.asin(f)) + .08, ty = DY + DH * f;
        const band = new T.Mesh(new T.TorusGeometry(rr, .12, 4, 44), M.mat(HC.rib, { rough: .75 }));
        band.rotation.x = Math.PI / 2; band.position.set(CX, ty, CZ); band.castShadow = false; zoneB.add(band);
      }
      cyl(zoneB, 1.9, 2.2, .55, 0xf6f4ee, CX, DY + DH + .12, CZ, { seg: 18 });
      M.sph(zoneB, .36, GOLD, CX, DY + DH + .74, CZ, { wseg: 8, hseg: 6 });
      cyl(zoneB, .1, .16, 2.4, GOLD, CX, DY + DH + 1.6, CZ, { seg: 8 });
      // 돔 안 — 원형 마루·단상·천체 망원경(유리 너머로 비친다)
      cyl(zoneB, 11.6, 11.6, .16, 0xe9e4d6, CX, DY + .06, CZ, { seg: 36 });
      cyl(zoneB, 3.6, 3.9, .3, 0xd9d3c4, CX, DY + .18, CZ, { seg: 24 });
      cyl(zoneB, .55, .85, 2.0, 0xe9edf0, CX, DY + 1.3, CZ, { seg: 12 });
      const scope = group(zoneB, CX, DY + 4.0, CZ, 0); scope.rotation.x = .9;
      cyl(scope, .62, .84, 4.2, 0xd5dde4, 0, .95, 0, { seg: 14 });
      cyl(scope, .9, .9, .32, GOLD, 0, 2.9, 0, { seg: 14 });
      cyl(scope, .9, .9, .26, NAVY, 0, -.95, 0, { seg: 14 });
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + .3;
        cyl(zoneB, .55, .65, .42, 0xb9d8c2, CX + Math.sin(a) * 9.4, DY + .28, CZ + Math.cos(a) * 9.4, { seg: 10 });
        M.sph(zoneB, .5, HC.green2, CX + Math.sin(a) * 9.4, DY + .72, CZ + Math.cos(a) * 9.4, { wseg: 7, hseg: 5 });
      }

      // (d) 남쪽 입구 — 아치 포탈 + 하늘빛 유리문 + 계단 2
      const enZ = CZ + R.DOME_R;
      box(zoneB, 6.4, 5.6, 2.2, 0xf6f4ee, CX, 3.04, enZ - .1);
      box(zoneB, 7.2, .55, 2.6, HC.stone, CX, 5.9, enZ - .1);
      box(zoneB, 3.9, 4.1, .3, NAVY, CX, 2.65, enZ + 1.02);
      box(zoneB, 3.1, 3.5, .16, HC.glass, CX, 2.55, enZ + 1.12, { shadow: false });
      box(zoneB, .12, 3.5, .18, HC.white, CX, 2.55, enZ + 1.15, { shadow: false });
      box(zoneB, 4.8, .24, 1.2, HC.stone, CX, .36, enZ + 2.1);
      box(zoneB, 5.4, .18, .9, 0xece6d8, CX, .30, enZ + 2.9);

      // (e) 돔 앞 미니 로켓 분수 — 두 겹 원형 물그릇 + 금빛 테 + 가운데 미니 로켓
      (function fountain() {
        const f = fountainPos(), fx = f[0], fz = f[1];
        cyl(zoneB, R.FOUNTAIN_R, R.FOUNTAIN_R + .3, .16, HC.stone, fx, .32, fz, { seg: 36 });
        cyl(zoneB, R.FOUNTAIN_R - .38, R.FOUNTAIN_R - .38, .3, HC.water, fx, .43, fz, { seg: 32, material: M.mat(HC.water, WATER_OPTS) });
        const fring = new T.Mesh(new T.TorusGeometry(R.FOUNTAIN_R - .28, .16, 6, 36), M.mat(GOLD));
        fring.rotation.x = Math.PI / 2; fring.position.set(fx, .58, fz); fring.castShadow = false; zoneB.add(fring);
        const fring2 = new T.Mesh(new T.TorusGeometry(R.FOUNTAIN_R - 1.25, .07, 5, 30), M.mat(0xd9f6ff));
        fring2.rotation.x = Math.PI / 2; fring2.position.set(fx, .585, fz); fring2.castShadow = false; zoneB.add(fring2);
        miniRocket(zoneB, fx, fz, .24, 1.0);
      })();

      // (f) 돔 좌우 미니 로켓 조각상 2개
      for (const side of [0, 1]) { const s = flankRocketPos(side); miniRocket(zoneB, s[0], s[1], .24, .86); }

      // (g) 태양광 날개 4개 — 동·서 양쪽 60°·120°·240°·300° 방위
      for (const deg of [60, 120, 240, 300]) solarWing(zoneB, deg * Math.PI / 180);

      // (h) 중심가 사택 2채 (로켓 49·50호) — 광장 남동·남서 대각, 문이 광장을 본다
      for (let hi = 0; hi < R.HUB_HOUSES; hi++) {
        const c = hubHouseCenter(hi), g = group(zoneB, c[0], 0, c[1], hubHouseAngle(hi) + Math.PI);
        buildHouse(g, R.POD_HOUSES + hi, 1 + hi);
        M.textPlane(g, ['로켓 ' + (R.POD_HOUSES + hi + 1) + '호'], 1.4, 0, 2.95, 2.62, { color: '#fff', bg: '#123248', px: 66 });
      }

      // (i) 헥사 마당 6개 — 잔디 판·울타리·연못·산책로·집 8채·벤치·나무·화단·가로등
      for (let p = 0; p < R.POD_COUNT; p++) {
        const pc = podCenter(p), px = pc[0], pz = pc[1], pa = podAngle(p);
        const inA = pa + Math.PI;                       // 마당 입구 방향(마을 중심 쪽)
        hexPlate(zoneB, px, pz, R.POD_HEX_R - .35, pa + Math.PI / 6, 0xa0d67c, .035);
        // 육각 울타리 산책로 — 흰 테두리 띠
        M.ribbon(zoneB, hexPoints(px, pz, R.POD_HEX_R, pa + Math.PI / 6), .9, .13, 0xf4efe2, { closed: true, rough: .95 });
        // 마당 입구 길 — 광장 가장자리 → 연못 산책로
        M.ribbon(zoneB, [[CX + R.PLAZA_R * Math.sin(pa), CZ + R.PLAZA_R * Math.cos(pa)], [px - R.POD_WALK_R * Math.sin(pa), pz - R.POD_WALK_R * Math.cos(pa)]], 1.9, .14, 0xf3ead6, { rough: .95 });
        // 연못 — 석재 기단 링 + 하늘빛 반사 물 + 잔물결 링
        cyl(zoneB, R.POND_R + R.POND_RIM, R.POND_R + R.POND_RIM, .16, HC.stone, px, .08, pz, { seg: 32 });
        cyl(zoneB, R.POND_R, R.POND_R, .3, HC.water, px, .15, pz, { seg: 32, material: M.mat(HC.water, WATER_OPTS) });
        const prim = new T.Mesh(new T.TorusGeometry(R.POND_R + R.POND_RIM * .55, R.POND_RIM * .55, 6, 32), M.mat(HC.stone));
        prim.rotation.x = Math.PI / 2; prim.position.set(px, .30, pz); prim.castShadow = false; zoneB.add(prim);
        const wring = new T.Mesh(new T.TorusGeometry(R.POND_R - .5, .07, 5, 32), M.mat(0xd9f6ff));
        wring.rotation.x = Math.PI / 2; wring.position.set(px, .305, pz); wring.castShadow = false; zoneB.add(wring);
        // 연못 둘레 산책로(원형 띠) + 입구 양쪽 가로등
        M.ribbon(zoneB, circlePoints(px, pz, R.POD_WALK_R, 40), 1.35, .125, 0xf3ead6, { closed: true, rough: .95 });
        for (const s of [-1, 1]) {
          const la = inA + s * .27;
          streetLamp(zoneB, px + Math.sin(la) * 10.2, pz + Math.cos(la) * 10.2);
        }
        // 벤치 4 (집 사이 칸) — 연못을 본다
        for (let j = 0; j < 4; j++) {
          const a = inA + (j + .5) * tau / 4;
          gardenBench(zoneB, px + Math.sin(a) * 10.9, pz + Math.cos(a) * 10.9, a + Math.PI);
        }
        // 작은 나무 3 + 화단 (나머지 집 사이 칸)
        for (let j = 1; j < 4; j++) {
          const a = inA + j * tau / 4;
          const tx = px + Math.sin(a) * 13.2, tz = pz + Math.cos(a) * 13.2;
          treeLow(zoneB, tx, tz, .66 + (j % 2) * .12, j === 2, j === 2 ? 0x4f9c52 : 0x5fae5a);
          M.flowers(zoneB, tx + Math.sin(a + 1.2) * 1.6, tz + Math.cos(a + 1.2) * 1.6, 1.05, 12, [0xffb3d1, 0xfff2a3, 0xffffff], p * 7 + j);
        }
        // 집 8채 — 입구에서 ±22.5° 비켜 45° 간격, 문이 연못을 본다
        for (let j = 0; j < R.HOUSES_PER_POD; j++) {
          const k = p * R.HOUSES_PER_POD + j;
          const h = rocketHome(k), a = homeAngle(k);
          const g = group(zoneB, h[0], 0, h[1], a + Math.PI);
          buildHouse(g, k, (k * 7 + p * 2) % 5);
          M.textPlane(g, ['로켓 ' + (k + 1) + '호'], 1.4, 0, 2.95, 2.62, { color: '#fff', bg: '#123248', px: 66 });
        }
      }

      // (j) 바깥 순환 산책로(반지름 92m) + 6개 바깥 길목(30° 간격) — 광장 ↔ 마당 사이
      M.ribbon(zoneB, circlePoints(CX, CZ, R.RING_R, 96), 1.9, .12, 0xf3ead6, { closed: true, rough: .95 });
      for (let g6 = 0; g6 < 6; g6++) {
        const a = g6 * tau / 6;
        M.ribbon(zoneB, [[CX + R.PLAZA_R * Math.sin(a), CZ + R.PLAZA_R * Math.cos(a)], [CX + R.RING_R * Math.sin(a), CZ + R.RING_R * Math.cos(a)]], 1.9, .12, 0xf3ead6, { rough: .95 });
      }

      // (k) 순환 산책로 밖 연결 길 — 발사 관람 광장(북동) · 버스 승강장(북서) · 남서 공원 길 · 북쪽 안내판
      M.ribbon(zoneB, [[CX + R.RING_R * Math.sin(140 * Math.PI / 180), CZ + R.RING_R * Math.cos(140 * Math.PI / 180)], [1210, -46], [1228, -72], [1232, -100], [1224, -130], [R.VIEW[0], R.VIEW[1]]], 1.9, .12, 0xf3ead6, { rough: .95 });
      // v5.9.3 — 예전 곤돌라 승강장 자리는 걸어서 교통 허브(버스 정류장·역)로 내려가는 길만 남긴다.
      M.ribbon(zoneB, [[CX + R.RING_R * Math.sin(240 * Math.PI / 180), CZ + R.RING_R * Math.cos(240 * Math.PI / 180)], [1050, -55], [1054, -90], [1052, -132]], 1.9, .12, 0xf3ead6, { rough: .95 });
      M.ribbon(zoneB, [[CX + R.RING_R * Math.sin(300 * Math.PI / 180), CZ + R.RING_R * Math.cos(300 * Math.PI / 180)], [1036, 108], [1026, 150], [1030, 186]], 1.9, .12, 0xf3ead6, { rough: .95 });
      M.ribbon(zoneB, [[CX, CZ - R.RING_R], [1122, -66]], 1.9, .12, 0xf3ead6, { rough: .95 });
      // 남쪽 정원 광장(반지름 8.6) — 화단·벤치 4·가로등 4
      const SG = [CX, CZ + R.RING_R + 22];   // (1128, 150)
      M.ribbon(zoneB, [[CX, CZ + R.RING_R], SG], 2.2, .12, 0xf3ead6, { rough: .95 });
      cyl(zoneB, 8.6, 8.9, .2, STONE, SG[0], .1, SG[1], { seg: 36 });
      const sgr = new T.Mesh(new T.TorusGeometry(7.6, .2, 6, 36), M.mat(GOLD));
      sgr.rotation.x = Math.PI / 2; sgr.position.set(SG[0], .24, SG[1]); sgr.castShadow = false; zoneB.add(sgr);
      cyl(zoneB, 2.5, 2.8, .5, HC.stone, SG[0], .45, SG[1], { seg: 20 });
      M.flowers(zoneB, SG[0], SG[1], 2.1, 30, [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff], 3);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + Math.PI / 4;
        gardenBench(zoneB, SG[0] + Math.sin(a) * 6.2, SG[1] + Math.cos(a) * 6.2, a + Math.PI);
      }
      for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .05; streetLamp(zoneB, SG[0] + Math.sin(a) * 7.9, SG[1] + Math.cos(a) * 7.9); }
      treeLow(zoneB, SG[0] - 5.4, SG[1] - 4.6, .9, false, 0x5fae5a);
      treeLow(zoneB, SG[0] + 5.2, SG[1] + 4.8, .85, true, 0x4f9c52);
      M.ribbon(zoneB, [[SG[0], SG[1]], [1085, 172], [1050, 182], [1030, 186]], 1.9, .12, 0xf3ead6, { rough: .95 });

      // (l) 동쪽 정원 광장(1256, 36) — 순환 산책로 90° 점에서 연결
      const EG = [1256, 36];
      M.ribbon(zoneB, [[CX + R.RING_R, CZ], [EG[0] - 8.2, EG[1]]], 1.8, .12, 0xf3ead6, { rough: .95 });
      cyl(zoneB, 8.4, 8.7, .2, STONE, EG[0], .1, EG[1], { seg: 32 });
      const egr = new T.Mesh(new T.TorusGeometry(7.4, .2, 6, 32), M.mat(GOLD));
      egr.rotation.x = Math.PI / 2; egr.position.set(EG[0], .24, EG[1]); egr.castShadow = false; zoneB.add(egr);
      cyl(zoneB, 2.2, 2.5, .46, HC.stone, EG[0], .42, EG[1], { seg: 18 });
      M.flowers(zoneB, EG[0], EG[1], 1.85, 24, [0xfff2a3, 0xffb3d1, 0xffffff], 11);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + Math.PI / 4;
        gardenBench(zoneB, EG[0] + Math.sin(a) * 6.0, EG[1] + Math.cos(a) * 6.0, a + Math.PI);
      }
      for (let i = 0; i < 4; i++) { const a = i * tau / 4 + .1; streetLamp(zoneB, EG[0] + Math.sin(a) * 7.7, EG[1] + Math.cos(a) * 7.7); }
      treeLow(zoneB, EG[0] - 5.0, EG[1] + 5.0, .85, false, 0x5fae5a);
      treeLow(zoneB, EG[0] + 5.1, EG[1] - 4.8, .8, true, 0x4f9c52);

      // (m) 동쪽 놀이터(1252, 82) — 순환 산책로 60° 점(1207.7, 82)에서 연결
      const PG = [1252, 82];
      M.ribbon(zoneB, [[CX + R.RING_R * Math.sin(Math.PI / 3), CZ + R.RING_R * Math.cos(Math.PI / 3)], [PG[0] - 5.0, PG[1]]], 1.8, .12, 0xf3ead6, { rough: .95 });
      miniPlayground(zoneB, PG[0], PG[1]);
      gardenBench(zoneB, PG[0] - 4.2, PG[1] + 4.6, .8);
      gardenBench(zoneB, PG[0] + 4.4, PG[1] - 4.6, -.8);

      // (n) 마당 밖 미니 유리 온실 6개 — 마당과 같은 6방위, 바깥 순환 산책로 101m
      for (let j = 0; j < R.GREENHOUSE_COUNT; j++) { const c = greenhouseCenter(j); miniGreenhouse(zoneB, c[0], c[1]); }

      // (o) 바깥 고리 숲 — 순환 산책로 바깥~온실 사이(반지름 95.5~104.5)
      (function ringTrees() {
        const seed = [29];
        const rnd = function () { seed[0] = (seed[0] * 16807) % 2147483647; return seed[0] / 2147483647; };
        const segs = [];
        for (let g6 = 0; g6 < 6; g6++) { const a = g6 * tau / 6; segs.push([CX + R.PLAZA_R * Math.sin(a), CZ + R.PLAZA_R * Math.cos(a), CX + R.RING_R * Math.sin(a), CZ + R.RING_R * Math.cos(a)]); }
        for (let p = 0; p < R.POD_COUNT; p++) { const a = podAngle(p); segs.push([CX + R.PLAZA_R * Math.sin(a), CZ + R.PLAZA_R * Math.cos(a), CX + (R.POD_DIST - R.POD_WALK_R) * Math.sin(a), CZ + (R.POD_DIST - R.POD_WALK_R) * Math.cos(a)]); }
        const outs = [
          [CX, CZ + R.RING_R, SG[0], SG[1]], [SG[0], SG[1], 1085, 172], [1085, 172, 1050, 182], [1050, 182, 1030, 186],
          [CX, CZ - R.RING_R, 1122, -66],
          [CX + R.RING_R * Math.sin(240 * Math.PI / 180), CZ + R.RING_R * Math.cos(240 * Math.PI / 180), 1050, -55],
          [CX + R.RING_R * Math.sin(300 * Math.PI / 180), CZ + R.RING_R * Math.cos(300 * Math.PI / 180), 1036, 108],
          [CX + R.RING_R * Math.sin(140 * Math.PI / 180), CZ + R.RING_R * Math.cos(140 * Math.PI / 180), 1210, -46],
          [CX + R.RING_R, CZ, EG[0] - 8.2, EG[1]],
          [CX + R.RING_R * Math.sin(Math.PI / 3), CZ + R.RING_R * Math.cos(Math.PI / 3), PG[0] - 5.0, PG[1]]
        ];
        const near = function (x, z) {
          for (const s of segs) if (M.distToSeg(x, z, s[0], s[1], s[2], s[3]) < 4.3) return true;
          for (const s of outs) if (M.distToSeg(x, z, s[0], s[1], s[2], s[3]) < 4.0) return true;
          if (Math.abs(Math.hypot(x - CX, z - CZ) - R.RING_R) < 4.0) return true;
          if (Math.hypot(x - EG[0], z - EG[1]) < 10.5) return true;
          if (Math.hypot(x - PG[0], z - PG[1]) < 8.5) return true;
          if (Math.hypot(x - SG[0], z - SG[1]) < 11.5) return true;
          for (let j = 0; j < R.GREENHOUSE_COUNT; j++) { const c = greenhouseCenter(j); if (Math.hypot(x - c[0], z - c[1]) < 5.2) return true; }
          if (Math.hypot(x - R.GONDOLA_FROM[0], z - R.GONDOLA_FROM[1]) < 14.5) return true; // v5.9.3 정상 곤돌라 아래 승강장
          return false;
        };
        for (let i = 0; i < 84; i++) {
          const a = rnd() * tau, rr = 95.5 + rnd() * 9.0;
          const x = CX + Math.sin(a) * rr, z = CZ + Math.cos(a) * rr;
          if (!isLand(x, z) || near(x, z)) continue;
          treeLow(zoneB, x, z, .62 + rnd() * .55, rnd() < .45, rnd() < .5 ? 0x4f9c52 : 0x5fae5a);
        }
      })();
    })();
    M.bakeStatic(zoneB, []);

    // 5) ③ 교통 허브 — 곤돌라 승강장·버스 정류장·평지 도로·역 → ④ 관제 연결 길 (v5.8.1: 선착장·다리 제거)
    const zoneC = group(far, 0, 0, 0, 0);
    (function hub() {
      // 🚡 v5.9.3 — 장거리 정상 곤돌라 건설(아래 승강장·지지 타워 4·정상 승강장·케이블 2줄)
      buildLongGondola(zoneC);
      // 버스 정류장 (4차선 외곽 도로 남쪽 — 로켓 마을 접근선)
      const [sx, sz] = R.BUS_STOP;
      box(zoneC, 10, .3, 4.2, CONCRETE, sx, .16, sz - 1.2);
      for (const s of [-1, 1]) cyl(zoneC, .16, .2, 3.2, NAVY, sx + s * 4.2, 1.7, sz - 2.4, { seg: 7 });
      rbox(zoneC, 9.6, .3, 3.6, .12, TEAL, sx, 3.4, sz - 1.8);
      box(zoneC, 6.4, .22, .9, WOOD, sx, .62, sz - 2.5);
      M.textPlane(zoneC, ['🚀 로켓 마을 정류장'], 7.2, sx, 2.5, sz - 3.55, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
      // v5.8.1 — 옛 운하 자리를 건너던 버스 다리(콘크리트 판·흰 난간·교각)는 없앴다.
      //  미래시 동쪽 끝(977,-112) → 로켓 마을(1026,-110.5) 4차선 도로는 mirae.js 버스길이 y=0.17 평지로 이어 그린다.
      // 미래시 연구단지 ↔ 로켓 마을 관제 센터 연결 산책길(평지)
      M.ribbon(zoneC, [[942, -136], [962, -138], [984, -140], [1010, -141], [1036, -142], [1070, -150]], 1.8, .13, 0xf3ead6, { rough: .95 });
      // 로켓 마을 둘레 낮은 울타리 대신 소나무 숲 띠
      const seed = [7];
      function rnd() { seed[0] = (seed[0] * 16807) % 2147483647; return seed[0] / 2147483647; }
      const blocked = (x, z) => {
        if (Math.hypot(x - R.LAUNCH[0], z - R.LAUNCH[1]) < 24) return true;
        if (x > OS.EXCLUDE[0] && x < OS.EXCLUDE[2] && z > OS.EXCLUDE[1] && z < OS.EXCLUDE[3]) return true;   // v5.9.16 🌍 전용 궤도 발사장 터
        if (Math.hypot(x - R.LANDING[0], z - R.LANDING[1]) < 21) return true;
        if (Math.hypot(x - R.VILLAGE_CX, z - R.VILLAGE_CZ) < 106) return true; // v5.8.2 에코 헥사 콜로니 전체(순환 산책로·온실)
        if (Math.hypot(x - R.GONDOLA_FROM[0], z - R.GONDOLA_FROM[1]) < 13.5) return true; // v5.9.3 정상 곤돌라 아래 승강장
        if (M.distToSeg(x, z, R.GONDOLA_FROM[0], R.GONDOLA_FROM[1], 984, 131) < 8) return true; // 승강장을 떠나는 케이블 아래
        if (Math.hypot(x - R.DOME[0], z - R.DOME[1]) < 20) return true;
        if (Math.abs(x - R.HANGAR[0]) < 28 && Math.abs(z - R.HANGAR[1]) < 18) return true;
        if (Math.hypot(x - R.VIEW[0], z - R.VIEW[1]) < 15) return true;
        if (x > 974 && x < 1160 && z > -124 && z < -82) return true; // 버스 길·정류장
        if (Math.hypot(x - 1171, z - 131) < 11) return true;        // 연료 탱크
        if (x > 1296 && z > -246 && z < -216) return true;          // 태양광 판
        if (Math.hypot(x - 1256, z - 36) < 11.5) return true;       // 동쪽 정원
        if (Math.hypot(x - 1252, z - 82) < 9.5) return true;        // 동쪽 놀이터
        if (Math.hypot(x - 1128, z - 150) < 12) return true;        // 남쪽 정원
        // 순환 산책로 밖 연결 길들
        if (M.distToSeg(x, z, 1128, 128, 1128, 150) < 4.5) return true;
        if (M.distToSeg(x, z, 1128, 150, 1085, 172) < 4.5 || M.distToSeg(x, z, 1085, 172, 1050, 182) < 4.5 || M.distToSeg(x, z, 1050, 182, 1030, 186) < 4.5) return true;
        if (M.distToSeg(x, z, 1030, 186, 1026, 150) < 4.5 || M.distToSeg(x, z, 1026, 150, 1036, 108) < 4.5 || M.distToSeg(x, z, 1036, 108, 1048.3, 82) < 4.5) return true;
        if (M.distToSeg(x, z, 1056, -142, 1054, -90) < 4.5 || M.distToSeg(x, z, 1054, -90, 1050, -55) < 4.5 || M.distToSeg(x, z, 1050, -55, 1048.3, -10) < 4.5) return true;
        if (M.distToSeg(x, z, 1210, -150, 1224, -130) < 4.5 || M.distToSeg(x, z, 1224, -130, 1232, -100) < 4.5 || M.distToSeg(x, z, 1232, -100, 1228, -72) < 4.5 || M.distToSeg(x, z, 1228, -72, 1210, -46) < 4.5 || M.distToSeg(x, z, 1210, -46, 1187, -34.5) < 4.5) return true;
        if (M.distToSeg(x, z, 942, -136, 1070, -150) < 4.5) return true;
        return false;
      };
      for (let i = 0; i < 210; i++) {
        const x = R.X0 + 5 + rnd() * (R.X1 - R.X0 - 10), z = R.Z0 + 5 + rnd() * (R.Z1 - R.Z0 - 10);
        if (!isLand(x, z) || blocked(x, z)) continue;
        if (x < 1060 && z > -40) continue; // 서쪽 가장자리는 비움
        treeLow(zoneC, x, z, .75 + rnd() * .8, rnd() < .6, rnd() < .5 ? 0x3f7f4a : 0x5a9c56);
      }
      // v5.8.1 — 옛 운하 자리(미래시와 로켓 마을 사이 x 978..1016)의 잔디 둔덕·나무 — v5.9.3 부터는 새 정상 곤돌라 아래 공원이다.
      //  버스길(z -119..-84) · 순환열차 선(z -232..-204) · 산책길은 비운다.
      for (const [gx, gz, grx, grz] of [[995, -40, 13, 26], [990, 22, 12, 24], [996, 84, 11, 22], [992, 168, 13, 24], [994, -172, 13, 16]]) {
        const m = new T.Mesh(new T.CircleGeometry(1, 28), M.mat(GRASS2, { rough: .98, polyOffset: [1, 1] }));
        m.rotation.x = -Math.PI / 2; m.position.set(gx, .014, gz); m.scale.set(grx, grz, 1);
        m.receiveShadow = true; m.castShadow = false; zoneC.add(m);
      }
      for (let i = 0; i < 46; i++) {
        const x = 981 + rnd() * 33, z = -300 + rnd() * 500;
        if (z > -126 && z < -78) continue;                 // 4차선 버스길
        if (z > -246 && z < -196) continue;                // 순환열차 선로
        if (Math.abs(z + 140 + (x - 942) * 0.11) < 5) continue; // 연구단지 산책길
        if (x > 1010 && z > 40 && z < 200) continue;
        if (M.distToSeg(x, z, 1045, 114, 984, 131) < 7) continue;  // v5.9.3 정상 곤돌라 케이블 아래
        if (x > 960 && x < 1016 && z > -86 && z < 116) continue;   // v5.9.6 상가 거리 터(나무는 새로 심는다)
        treeLow(zoneC, x, z, .7 + rnd() * .7, rnd() < .55, rnd() < .5 ? 0x3f7f4a : 0x5a9c56);
      }
    })();
    M.bakeStatic(zoneC, []);

    // 7) v5.9.6 — 🛍 에코 헥사 콜로니 서쪽 상가 거리 + 🏦 강굽이 금융허브 (둘 다 정적 → 각각 한 덩어리로 굽는다)
    const zoneD = group(far, 0, 0, 0, 0);
    buildHexaShops(zoneD);
    M.bakeStatic(zoneD, []);
    const zoneE = group(far, 0, 0, 0, 0);
    buildFinancialHub(zoneE);
    buildManhattan(zoneE);          // v5.9.13 🗽 맨해튼 100동 — 창문 텍스처(InstancedMesh)는 굽지 않고 그대로 남는다
    M.bakeStatic(zoneE, []);

    // 8) v5.9.7 — ✈️ 동쪽 평지 하늘공항 (활주로·유도로·주기장·여객 터미널·관제탑·격납고 3동·주기 비행기) → 정적 1덩어리
    const zoneF = group(far, 0, 0, 0, 0);
    buildAirport(zoneF);
    M.bakeStatic(zoneF, []);

    // 9) v5.9.8 — 🏡 금융허브 동쪽 달빛 정원 마을 + 연결 도로 3개 → 정적 1덩어리
    const zoneG = group(far, 0, 0, 0, 0);
    buildHubRoads(zoneG);
    buildMoonlightDistrict(zoneG);
    M.bakeStatic(zoneG, []);

    // 10) v5.9.9 — 🛸 에코 헥사 궤도 거주지(중심 유리 돔 + 헥사 포드 6 + 태양광 날개 + 도킹 베이) → 정적 1덩어리
    const zoneH = group(far, 0, 0, 0, 0);
    buildHabitat(zoneH);
    M.bakeStatic(zoneH, []);

    // 6) 움직이는 것들 — 스타쉽 2기(부스터+상단+불꽃) · 메카질라 젓가락 · 연기 · 별무리 · 곤돌라 캐빈
    for (let k = 0; k < 2; k++) {
      const b = makeBooster(), s = makeShip();
      const bf = buildFlame(b), sf = buildFlame(s);
      bf.fg.position.y = 1.1; sf.fg.position.y = 1.6;
      rockets.push({ booster: b, ship: s, bFlame: bf, sFlame: sf });
    }
    makeMechazilla();
    smoke = buildSmoke();
    stars = buildStars();
    // 발사대·착륙장 지면 화염 섬광(점화·역추진 순간에 패드 위로 퍼지는 주황 빛)
    burst = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: .45, depthWrite: false }));
    burst.visible = false; burst.renderOrder = 7;   // 연기(3) 위에 그려 불빛이 뭉개지지 않게
    M.actors.add(burst);

    for (let k = 0; k < R.GONDOLA_CABINS; k++) cabins.push(gondolaCabin(k));
    // v5.9.7 — ✈️ 움직이는 여객기 2대(이착륙·선회) + 공유 바닥 그림자
    buildAirliners();

    rocketRoot = group(M.actors, 0, 0, 0, 0); // (검사용 빈 그룹)
    M.rocketBooster = rockets[0].booster;
    M.rocketBoosters = rockets.map(function (r) { return r.booster; });
    M.rocketShips = rockets.map(function (r) { return r.ship; });
    M.rocketGondola = cabins;
    M.habitat = { center: HAB, dock: DOCK, dockY: HAB_DOCK_Y, radius: HAB_DOME_R, cityRadius: 340, yaw: HAB_YAW,
      domeR: HAB_DOME_R, wingR: WING_R, wingDomeR: WING_DOME_R, dockR: HAB_DOCK_R, approachR: HAB_APPROACH_R,
      wings: WING_DEFS.map(function (W) { const a = W.a * Math.PI / 180, p = habWorld(Math.sin(a) * WING_R, 0, Math.cos(a) * WING_R); return { k: W.k, name: W.name, deg: W.a, x: p[0], y: p[1], z: p[2] }; }) };
    M.spaceCity = {
      center: HAB, domeR: HAB_DOME_R, platR: HAB_PLAT_R, domeTop: DOME_TOP, wingR: WING_R, wingDomeR: WING_DOME_R, wingPlatR: WING_PLAT_R,
      wingTop: WING_TOP, tubeY: HAB_TUBE_Y, tubeR: HAB_TUBE_R, tubeR0: HAB_TUBE_R0, tubeR1: HAB_TUBE_R1,
      dockR: HAB_DOCK_R, approachR: HAB_APPROACH_R, evaN: EVA_N, guestN: GUEST_N, shuttleN: SHUTTLE_N, shuttleCycle: SHUTTLE_CYCLE,
      wings: WING_DEFS.map(function (W) { const a = W.a * Math.PI / 180, p = habWorld(Math.sin(a) * WING_R, 0, Math.cos(a) * WING_R); return { k: W.k, name: W.name, deg: W.a, x: p[0], y: p[1], z: p[2] }; }),
      habWorld: habWorld, shuttlePose: shuttlePose,
      evaAt: function (clk) {
        if (!spaceDyn) buildSpaceDyn();
        const o = [];
        for (let i = 0; i < EVA_N; i++) {
          const ang = (i / (EVA_N - 1) * 200 - 100) * Math.PI / 180;
          const phi = ang + .16 * Math.sin(clk * .13 + i * 1.7);
          const rr = 56 + (i % 4) * 9 + 4.5 * Math.sin(clk * .19 + i * .8);
          const lx = Math.sin(phi) * rr, lz = Math.cos(phi) * rr;
          const ly = 8 + (i % 5) * 5.4 + 3.2 * Math.sin(clk * .25 + i * 2.1);
          o.push([EVA_F[0] + lx * EVA_CY + lz * EVA_SY, EVA_F[1] + ly, EVA_F[2] - lx * EVA_SY + lz * EVA_CY, Math.sin(phi) * 46.5, Math.cos(phi) * 46.5]);
        }
        return o;
      },
      dyn: function () { if (!spaceDyn) buildSpaceDyn(); return spaceDyn; }
    };
    updateRocket(0, 0);
    updateGondola(0);
    return M.rocket;
  }

  function isLand(x, z) {
    const r = R.CORNER;
    if (x < R.X0 || x > R.X1 || z < R.Z0 || z > R.Z1) return false;
    const cx = Math.max(R.X0 + r, Math.min(R.X1 - r, x)), cz = Math.max(R.Z0 + r, Math.min(R.Z1 - r, z));
    return Math.hypot(x - cx, z - cz) <= r;
  }

  /** 불꽃 크기·밝기 — throttle 0..1, scale 은 기종 배율(부스터 1 · 스타쉽 0.72). */
  function setFlame(fl, throttle, flick, scale) {
    const on = throttle > .02;
    fl.fg.visible = on;
    if (!on) return;
    const t = Math.max(0, Math.min(1.15, throttle));
    fl.fg.scale.set((.62 + t * .34) * scale, t * flick * 1.05 * scale, (.62 + t * .34) * scale);
    fl.fg.rotation.z = 0;
  }

  // ── v5.9.9 스타쉽 2기 연속 사이클 — 시각 식으로만 정해진다(프레임률 무관) ─────────────
  function updateRocket(clk, dt) {
    if (!rockets.length) return;
    const tau = [rocketTau(clk, 0), rocketTau(clk, 1)];
    let smokePower = 0, sx = R.LAUNCH[0], sz = R.LAUNCH[1];
    let burstOn = false, bth = 0, bx = R.LAUNCH[0], bz = R.LAUNCH[1];
    for (let k = 0; k < 2; k++) {
      const rk = rockets[k], t = tau[k];
      const bp = boosterPose(t), sp = shipPose(t, k);
      rk.booster.position.set(bp.x, bp.y, bp.z);
      rk.booster.rotation.z = bp.flip;
      const fins = rk.booster.userData.fins;
      for (let i = 0; i < fins.length; i++) {
        const fg = fins[i], a = fg.userData.rest;
        fg.scale.setScalar(.35 + .65 * bp.fins);
        fg.position.set(Math.sin(a) * (2.02 + .42 * bp.fins), 33.1, Math.cos(a) * (2.02 + .42 * bp.fins));
      }
      rk.ship.position.set(sp.x, sp.y, sp.z);
      rk.ship.rotation.x = sp.tilt;
      const flick = .92 + .08 * Math.sin(clk * 41 + k) + .05 * Math.sin(clk * 67);
      setFlame(rk.bFlame, bp.flame, flick, 1.0);
      setFlame(rk.sFlame, sp.flame, flick, 0.72);
      rk.booster.userData.blob.visible = bp.y < 5;
      rk.ship.userData.blob.visible = sp.y < 5;
      // 연기·섬광 기회 — 점화·이륙 초반(발사대) · 착륙 직전(착륙장)
      if (t >= 2.5 && t < 11) {
        const p = t < 5 ? .5 + .5 * (t - 2.5) / 2.5 : Math.max(0, 1 - (t - 5) / 6);
        if (p > smokePower) { smokePower = p; sx = R.LAUNCH[0]; sz = R.LAUNCH[1]; }
      }
      if (t >= 113.5 && t < 119) {
        const p = t < 117 ? .5 + .5 * (t - 113.5) / 3.5 : Math.max(0, 1 - (t - 117) / 2) * .6;
        if (p > smokePower) { smokePower = p; sx = R.LANDING[0]; sz = R.LANDING[1]; }
      }
      if (t >= 2.5 && t < 7) { bth = Math.max(bth, t < 5 ? .35 + .65 * (t - 2.5) / 2.5 : 1 - (t - 5) / 2); burstOn = true; bx = R.LAUNCH[0]; bz = R.LAUNCH[1]; }
      if (t >= 114 && t < 117.6) { bth = Math.max(bth, .5 + .5 * (t - 114) / 3.6); burstOn = true; bx = R.LANDING[0]; bz = R.LANDING[1]; }
    }
    // ② 메카질라 젓가락 팔 · 캐리지
    const ka = armRocket(clk), ap = armPose(tau[ka]);
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i];
      a.piv.position.set(a.tx + a.nx * 3.25 + a.px * a.sgn * 2.8, ap.y, a.tz + a.nz * 3.25 + a.pz * a.sgn * 2.8);
      a.arm.rotation.y = a.sgn * ap.open;
    }
    carriage.position.set(arms[0].tx + arms[0].nx * 3.45, ap.y, arms[0].tz + arms[0].nz * 3.45);
    // ③ 지면 화염 섬광
    burst.visible = burstOn;
    if (burstOn) {
      const bs = 4.2 + bth * 3.0 + .35 * Math.sin(clk * 37);
      burst.position.set(bx, 1.1, bz);
      burst.scale.set(bs, bs * .5, bs);
      burst.material.opacity = .34 + bth * .32;
    }
    // ④ 연기 — 점화·상승 초반(발사대) · 착륙 직전(착륙장)
    smoke.visible = smokePower > .02;
    if (smoke.visible) {
      for (let i = 0; i < smokePuffs.length; i++) {
        const pf = smokePuffs[i];
        const prog = (clk * .22 + pf.ph) % 1;
        const rad = pf.r0 * (0.6 + prog * 1.5) * (0.5 + smokePower * .8);
        pf.m.position.set(sx + Math.sin(pf.a) * rad, 1.2 + prog * (5 + pf.up) * smokePower + pf.up * .4, sz + Math.cos(pf.a) * rad);
        const sc = (1.6 + prog * 4.2) * (0.5 + smokePower * .8);
        pf.m.scale.set(sc, sc * .82, sc);
        pf.m.visible = prog < .92;
        pf.m.material.opacity = (pf.m.material === smokePuffs[0].m.material ? .46 : .34) * (1 - prog) * smokePower;
      }
    }
    cur.clk = clk;
    const wk = watchRocket(clk), bp0 = boosterPose(tau[wk]), sp0 = shipPose(tau[wk], wk);
    cur.phase = (bp0.phase === 'caught' || bp0.phase === 'lowered' || bp0.phase === 'boostback' || bp0.phase === 'descent' || bp0.phase === 'pad') ? bp0.phase : sp0.phase;
    cur.throttle = bp0.flame; cur.x = bp0.x; cur.y = bp0.y; cur.z = bp0.z;
    if (M.updateMonks) M.updateMonks(clk);
  }
  function updateGondola(clk) {
    for (let k = 0; k < cabins.length; k++) {
      const q = gondolaPose(clk, k), g = cabins[k];
      g.position.set(q.x, q.y, q.z);
      g.rotation.y = q.yaw;
      g.rotation.z = Math.sin(clk * 1.3 + k) * .025;
    }
  }
  /** 프레임마다 — 스냅숏 시계를 dt 로 이어 로켓·곤돌라를 움직인다. */
  function rocketFrame(w, dt) {
    if (!w) return;
    spaceWorldW = w;            // v5.9.17 — 우주 마을 안내 바의 ☀ 지상 전력 자급 표시에 쓴다
    if (lastClock !== w.clock) { elapsed = 0; lastClock = w.clock; }
    elapsed = Math.min(.6, elapsed + Math.min(Math.max(dt || 0, 0), .1));
    const clk = timeOverride !== null ? timeOverride : lastClock + elapsed;
    M.sharedClock = clk;        // v5.12.0 — 열차·유람선·헬기도 같은 시계를 쓴다
    updateRocket(clk, dt);
    updateGondola(clk);
    updateAirplanes(clk, dt);
    updateSpaceDyn(clk);        // v5.9.17 — 🛸 우주 마을 동적 연출(EVA · 호텔 손님 · 왕복 셔틀 · 천문대 접시 · 비콘 · 송전 빔) + 안내 바
    // v5.9.9 — 궤도 별무리·후광: 카메라가 거주지 근처 높이(로켓 탑승 상승~우주 시점)일 때만 켠다
    const cam = M.camera;
    if (stars && cam) {
      const near = Math.hypot(cam.position.x - HAB[0], cam.position.y - HAB[1], cam.position.z - HAB[2]) < 3200;   // v5.9.17 — 10배 도시 조망(약 1,100m 거리)까지
      const on = cam.position.y > 260 && near;
      stars.visible = on;
      if (starsHalo) { starsHalo.visible = on; if (on) starsHalo.scale.setScalar(1 + .02 * Math.sin(clk * 1.6)); }
    }
    // v5.9.11 — 🌌 하늘 돔(2,600m) 위쪽 검정 우주 별무리 반짝임 + 높은 고도에서는 아래쪽 하늘빛(반구광 groundColor)을 밝은 푸른빛으로
    if (M.twinkleStars) M.twinkleStars(clk);
    if (M.hemi && cam) {
      const hi = Math.max(0, Math.min(1, (cam.position.y - 200) / 450));
      if (M._hemiHi !== hi) {
        M._hemiHi = hi;
        M.hemi.groundColor.setRGB(0.427 + 0.153 * hi, 0.353 + 0.37 * hi, 0.298 + 0.58 * hi);
      }
      // 고도가 높으면 반구광을 살짝 밝혀 – 우주 거주지 아래쪽 선체·포드가 푸른 지구빛을 받게
      // v5.9.12 — 우주에서 내려오면 반구광 세기를 원래 0.5 로 되돌린다(내려온 뒤 마을이 하얗게 타던 버그 수정)
      if (hi > 0) {
        M.hemi.intensity = Math.max(M.hemi.intensity, 0.5 + 0.22 * hi);   // v5.9.17 — 0.5→1.0 은 10배 도시의 흰 외벽·실내가 하얗게 타 버려 0.72 로 낮춘다
        M._hemiUp = 1;
      } else if (M._hemiUp) {
        M._hemiUp = 0; M.hemi.intensity = 0.5;
      }
    }
  }

  /** 검사·탑승용 — 지금 스타쉽 사이클 상태(관람 로켓·탑승 로켓·도킹 중 상단·젓가락). */
  M.rocketState = function () {
    const clk = cur.clk;
    const t = [rocketTau(clk, 0), rocketTau(clk, 1)];
    const wk = watchRocket(clk), rk = rideRocket(clk);
    const bp = boosterPose(t[wk]), sp = shipPose(t[wk], wk);
    const rsp = shipPose(t[rk], rk), rbp = boosterPose(t[rk]);
    let docked = -1;
    for (let k = 0; k < 2; k++) { if (shipPose(t[k], k).phase === 'docked') docked = k; }
    const phase = (bp.phase === 'caught' || bp.phase === 'lowered' || bp.phase === 'boostback' || bp.phase === 'descent' || bp.phase === 'pad') ? bp.phase : sp.phase;
    return {
      clk: clk, tau: t, watchK: wk, rideK: rk, phase: phase, label: PHASE_LABEL[phase] || phase, progress: 0, throttle: rbp.flame,
      x: bp.x, y: bp.y, z: bp.z,
      ship: { x: rsp.x, y: rsp.y, z: rsp.z, tilt: rsp.tilt, flame: rsp.flame, phase: rsp.phase, k: rk },
      booster: { x: bp.x, y: bp.y, z: bp.z, flip: bp.flip, flame: bp.flame, fins: bp.fins, phase: bp.phase, k: wk },
      watchShip: { x: sp.x, y: sp.y, z: sp.z, tilt: sp.tilt, flame: sp.flame, phase: sp.phase, k: wk },
      arms: armPose(t[armRocket(clk)]), docked: docked, untilNext: untilNextLaunch(clk)
    };
  };
  M.rocketPoseAt = function (clk) {
    const k = watchRocket(clk), bp = boosterPose(rocketTau(clk, k)), sp = shipPose(rocketTau(clk, k), k);
    return { x: bp.x, y: bp.y, z: bp.z, phase: sp.phase, tilt: bp.flip, ship: sp, booster: bp };
  };
  M.rocketSetTime = function (t) { timeOverride = (t === null || t === undefined) ? null : t; if (timeOverride !== null) { updateRocket(timeOverride, 0); updateSpaceDyn(timeOverride); } return timeOverride; };
  M.rocket = R;
  R.rocketTau = rocketTau; R.shipPose = shipPose; R.boosterPose = boosterPose; R.armPose = armPose; R.armRocket = armRocket;
  R.rideRocket = rideRocket; R.watchRocket = watchRocket; R.untilNextLaunch = untilNextLaunch; R.lanePoint = lanePoint;
  R.gondolaPose = gondolaPose; R.gondolaY = gondolaY; R.rocketHome = rocketHome; R.isLand = isLand;
  // v5.8.2 — 에코 헥사 콜로니 검사용 접근점(화면 동작에는 쓰지 않는다)
  R.rocketDoor = rocketDoor; R.homeAngle = homeAngle; R.podAngle = podAngle; R.podCenter = podCenter;
  R.greenhouseCenter = greenhouseCenter; R.hubHouseCenter = hubHouseCenter; R.hubHouseAngle = hubHouseAngle;
  R.flankRocketPos = flankRocketPos; R.fountainPos = fountainPos; R.colonyBlocked = colonyBlocked; R.hexPoints = hexPoints;
  M.rocketParts = {
    booster: function () { return rockets[0] && rockets[0].booster; },
    boosterAt: function (k) { return rockets[k] && rockets[k].booster; },
    shipAt: function (k) { return rockets[k] && rockets[k].ship; },
    ships: function () { return rockets.map(function (r) { return r.ship; }); },
    smoke: function () { return smoke; }, stars: function () { return stars; }, arms: function () { return arms; }
  };
  M.buildRocket = buildRocket;
  M.rocketFrame = rocketFrame;
  // v5.9.7 — ✈️ 하늘공항 검사용 접근점(화면 동작에는 쓰지 않는다)
  M.airport = A;
  M.airportPlanes = airportPlanes;
  M.airportPoseAt = function (t, k) { return airportPose((t || 0) + (k || 0) * (AIR_PATH.P + (M.airExtra || 0)) / 2); };
  M.airportPath = AIR_PATH;
  M.airportState = function () { return { P: AIR_PATH.P + (M.airExtra || 0), L: AIR_PATH.L, t: curAir, range: AIR_PATH.range, override: airportOverride, planes: airportPlanes.map(function (a) { return a.pose; }) }; };
  M.airportSetTime = function (t) { airportOverride = (t === null || t === undefined) ? null : t; if (airportPlanes.length) updateAirplanes(curAir, 0); return airportOverride; };
  M.airportPathSamples = function (n) { const nn = n || 360, o = []; for (let i = 0; i < nn; i++) { const s = AIR_PATH.L * i / nn, p = AIR_PATH.posAt(s); o.push([p[0], AIR_PATH.altAt(s), p[1], AIR_PATH.name[p[2]]]); } return o; };
  M.airportLiveries = ['하늘파랑', '산호빛'];
  // v5.9.8 — 🏡 달빛 정원 마을 · 연결 도로 검사용 접근점
  M.district = D;
  M.districtHomes = function (k) { return moonHome(k); };
  M.districtDoors = function (k) { return moonDoor(k); };
  M.hubRoads = HUB_ROADS;
  M.rocketBoosterAt = function () { return booster ? { x: booster.position.x, y: booster.position.y, z: booster.position.z } : null; };
  M.gondolaCabinAt = function (k) { const g = cabins[k]; return g ? { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y } : null; };
})(window.MV, window.THREE);
