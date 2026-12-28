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
    TRAIN: [1066, -212],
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
    TOUCH: 1252, DONE: 1256, DONE_SHOW: 1270, ASCENT_TOP: 560, SPACE_TOP: 1300
  };
  const PHASES = ['idle', 'countdown', 'ignition', 'ascent', 'space', 'descent', 'landing', 'done'];

  /** 러스트 rocket::launch_state 와 같은 식 — clock(게임 초, 06:00 = 0). */
  function launchState(clock) {
    const c = Math.max(0, clock || 0);
    const day = Math.floor(c / R.DAY);
    const t = ((c % R.DAY) + R.DAY) % R.DAY;
    let phase, progress, launchDay;
    if (t < R.COUNTDOWN) { phase = 'idle'; progress = t / R.COUNTDOWN; launchDay = day - 1; }
    else if (t < R.IGNITION) { phase = 'countdown'; progress = (t - R.COUNTDOWN) / (R.IGNITION - R.COUNTDOWN); launchDay = day; }
    else if (t < R.ASCENT) { phase = 'ignition'; progress = (t - R.IGNITION) / (R.ASCENT - R.IGNITION); launchDay = day; }
    else if (t < R.SPACE) { phase = 'ascent'; progress = (t - R.ASCENT) / (R.SPACE - R.ASCENT); launchDay = day; }
    else if (t < R.DESCENT) { phase = 'space'; progress = (t - R.SPACE) / (R.DESCENT - R.SPACE); launchDay = day; }
    else if (t < R.TOUCH) { phase = 'descent'; progress = (t - R.DESCENT) / (R.TOUCH - R.DESCENT); launchDay = day; }
    else if (t < R.DONE) { phase = 'landing'; progress = (t - R.TOUCH) / (R.DONE - R.TOUCH); launchDay = day; }
    else if (t < R.DONE_SHOW) { phase = 'done'; progress = (t - R.DONE) / (R.DONE_SHOW - R.DONE); launchDay = day; }
    else { phase = 'idle'; progress = (t - R.DONE_SHOW) / (R.DAY - R.DONE_SHOW); launchDay = day; }
    const untilIgnition = t < R.IGNITION ? R.IGNITION - t : R.DAY - t + R.IGNITION;
    return { t: t, day: day, phase: phase, progress: Math.max(0, Math.min(1, progress)), untilIgnition: untilIgnition, launchDay: launchDay };
  }

  /** 러스트 rocket::rocket_pose 와 같은 식 — (x, y, z). */
  function rocketPose(clock) {
    const l = launchState(clock), u = l.progress, pad = R.LAUNCH, land = R.LANDING;
    switch (l.phase) {
      case 'idle': return l.t < R.COUNTDOWN ? [pad[0], 0, pad[1]] : [land[0], 0, land[1]];
      case 'countdown': case 'ignition': return [pad[0], 0, pad[1]];
      case 'ascent': return [pad[0], R.ASCENT_TOP * Math.pow(u, 1.8), pad[1]];
      case 'space': return [pad[0], R.ASCENT_TOP + (R.SPACE_TOP - R.ASCENT_TOP) * u, pad[1]];
      case 'descent': {
        const k = u * u * (3 - 2 * u);
        return [pad[0] + (land[0] - pad[0]) * k, 30 + (R.SPACE_TOP - 30) * Math.pow(1 - u, 1.5), pad[1] + (land[1] - pad[1]) * k];
      }
      case 'landing': return [land[0], 30 * (1 - u), land[1]];
      default: return [land[0], 0, land[1]];
    }
  }
  function rocketTilt(clock) {
    const l = launchState(clock);
    if (l.phase === 'descent') return (1 - l.progress) * 0.18;
    if (l.phase === 'ignition') return (1 - l.progress) * 0.03;
    return 0;
  }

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
  let booster = null, flame = null, flameCore = null, smoke = null, beam = null, halo = null, glowBall = null, burst = null;
  let rocketRoot = null, cabins = [], lastClock = -1, elapsed = 0;
  let smokeOn = 0;
  const smokePuffs = [];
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

  // ── 재사용 로켓 부스터 (로컬 y=0 이 엔진 끝·착륙 패드 접촉면) ──────────────────
  function makeBooster() {
    const g = group(M.actors, 0, 0, 0, 0);
    // 엔진 3기
    for (const [ex, ez] of [[0, 0], [-.95, .35], [.95, .35]]) {
      cyl(g, .42, .78, 1.7, DARK, ex, 1.0, ez, { seg: 12 });
    }
    cyl(g, 2.25, 2.25, 2.0, 0x8e9aa6, 0, 2.8, 0, { seg: 16 });
    // 몸통(스테인리스) — 엔진 위 3 ~ 33
    cyl(g, 2.2, 2.2, 30, STEEL, 0, 18, 0, { seg: 18 });
    // 검정 인터스테이지 띠 + 상단 띠
    cyl(g, 2.24, 2.24, 2.6, 0x3a4652, 0, 25.5, 0, { seg: 18 });
    cyl(g, 2.24, 2.24, .5, RED, 0, 9, 0, { seg: 18 });
    cyl(g, 2.24, 2.24, .5, NAVY, 0, 20, 0, { seg: 18 });
    // 노즈 콘(위쪽 절반만) — 위로 길쭉한 재사용 부스터
    M.cone(g, 2.2, 7.5, WHITE, 0, 36.75, 0, { seg: 18 });
    cyl(g, .55, .7, 1.2, DARK, 0, 41.2, 0, { seg: 10 });
    // 격자 날개 4장(상단) · 착륙 다리 4개(접힌 자세)
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4 + Math.PI / 4, sx = Math.sin(a), sz = Math.cos(a);
      box(g, 1.6, 1.3, .16, 0x4a5560, sx * 2.7, 30.5, sz * 2.7, { ry: a });
      box(g, .32, 8.5, .42, 0x505b66, sx * 2.35, 5.0, sz * 2.35, { ry: a, rz: 0 });
      box(g, .75, .5, .75, 0x2f3a44, sx * 2.3, .45, sz * 2.3, { ry: a });
    }
    // 별·마크 — 한국 국기 느낌의 작은 표식 대신 귀여운 캐릭터 얼굴 창
    box(g, 1.5, 1.5, .12, 0xffe7a4, 0, 16, 2.21, { shadow: false });
    box(g, .34, .42, .1, DARK, -.32, 16.15, 2.28, { shadow: false });
    box(g, .34, .42, .1, DARK, .32, 16.15, 2.28, { shadow: false });
    box(g, .8, .16, .1, DARK, 0, 15.55, 2.28, { shadow: false });
    M.bakeRig(g, []);
    M.noShadowCast(g);
    M.blobShadow(g, 8.5, 8.5, .06);
    M.actors.add(g);
    return g;
  }

  function buildFlame() {
    const fg = group(booster, 0, 0, 0, 0);
    // 밝은 낮 하늘에서도 주황·노랑이 또렷하게 읽히도록 일반 알파 혼합(MeshBasic, 깊이 쓰기 없음)으로 그린다.
    const matO = new T.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .92, depthWrite: false });
    const matC = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: .95, depthWrite: false });
    const outer = new T.Mesh(M.coneGeo(2.0, 14, 12), matO);
    outer.rotation.x = Math.PI; outer.position.y = -7.2;
    const core = new T.Mesh(M.coneGeo(1.05, 9, 10), matC);
    core.rotation.x = Math.PI; core.position.y = -4.6;
    outer.castShadow = false; core.castShadow = false;
    outer.renderOrder = 8; core.renderOrder = 8;
    fg.add(outer); fg.add(core);
    fg.visible = false;
    return { fg: fg, outer: outer, core: core };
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

  // ── v5.9.6 🏦 강굽이 금융허브 — 상류 강 S자 굽이 안쪽 반도(중심 890,590 · 반지름 135m) ──
  //  · 강 중심선에서 건물 90m+·반지름 135m 도로에서도 70m+ 이격, 철도 190m+·버스길 400m+·곤돌라 330m+ 이격.
  //  · 불투명 Standard 두 종(청록/하늘 유리 · 은회 강철)만 써서 정점 색 굽기로 호출을 묶는다.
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
    // 2) 순환도로(반지름 135m) + 안쪽 흰 경계선 + 보행로 5 + 벤치 4
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring, 72), 3.6, .05, 0x566170, { closed: true, rough: .9 });
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring - 3.2, 72), .22, .062, 0xf4f1e6, { closed: true, rough: .9 });
    M.ribbon(parent, circlePoints(CX, CZ, HUB.ring + 3.2, 72), .22, .062, 0xf4f1e6, { closed: true, rough: .9 });
    for (const deg of [28, 82, 145, 228, 334]) {
      const a = deg * Math.PI / 180;
      M.ribbon(parent, [[CX + Math.sin(a) * (R + .5), CZ + Math.cos(a) * (R + .5)], [CX + Math.sin(a) * (HUB.ring - 4), CZ + Math.cos(a) * (HUB.ring - 4)]], 1.7, .06, 0xf0eadb, { rough: .95 });
    }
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

    // 4) 가장자리 잔디 pockets 4 + 가로수 26(마천루·도로 피해) + 안내판
    for (const [ox, oz, rx, rz] of [[-98, 44, 22, 15], [66, 96, 22, 14], [104, -66, 20, 13], [-70, -78, 22, 13]]) {
      const m = new T.Mesh(new T.CircleGeometry(1, 28), M.mat(GRASS2, { rough: .98 }));
      m.rotation.x = -Math.PI / 2; m.position.set(CX + ox, .028, CZ + oz); m.scale.set(rx, rz, 1);
      m.castShadow = false; m.receiveShadow = true; parent.add(m);
    }
    const TW = [[890, 538, 24], [800, 600, 22], [975, 560, 18], [940, 665, 20], [820, 680, 22], [890, 690, 18]];
    const nearT = function (x, z, m) { return TW.some(function (t) { return Math.hypot(x - t[0], z - t[1]) < t[2] + m; }); };
    for (let i = 0; i < 30; i++) {
      const a = i * tau / 30 + .1, rr = 108 + (i % 3) * 8;
      const x = CX + Math.sin(a) * rr, z = CZ + Math.cos(a) * rr;
      if (nearT(x, z, 7)) continue;
      treeLow(parent, x, z, .78 + (i % 4) * .12, i % 3 === 0, i % 2 ? 0x4f9c52 : 0x5fae5a);
    }
    for (const s of [-1, 1]) cyl(parent, .16, .2, 4.2, WOOD, 964 + s * 2.6, 2.1, 462, { seg: 6 });
    M.textPlane(parent, ['🏦 금융허브', 'Financial Hub'], 7.4, 964, 4.1, 462, { color: '#fff', bg: '#123248', px: 84 });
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
      const plate = new T.Mesh(new T.ShapeGeometry(shape, 8), M.mat(GRASS, { rough: .98 }));
      plate.rotation.x = -Math.PI / 2; plate.position.y = 0.01;
      plate.receiveShadow = true; plate.castShadow = false;
      far.add(plate);
      // 밝은 잔디 둔덕 몇 개 — v5.8.2: 에코 헥사 콜로니 바탕 원 + 발사대·남동쪽 둔덕
      for (const [ex, ez, rx, rz] of [[1128, 36, 104, 104], [1250, -180, 46, 44], [1220, 150, 40, 28]]) {
        const m = new T.Mesh(new T.CircleGeometry(1, 40), M.mat(GRASS2, { rough: .98 }));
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
      // 타워 (빨강·흰색 격자) — TOWER
      const [tx, tz] = R.TOWER;
      const TH = 48;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(zoneA, .34, .42, TH, RED, tx + sx * 2.3, TH / 2, tz + sz * 2.3, { seg: 8 });
      for (let y = 3; y <= TH; y += 4.5) {
        box(zoneA, 5.0, .24, .3, WHITE, tx, y, tz - 2.3);
        box(zoneA, 5.0, .24, .3, WHITE, tx, y, tz + 2.3);
        box(zoneA, .3, .24, 5.0, WHITE, tx - 2.3, y, tz);
        box(zoneA, .3, .24, 5.0, WHITE, tx + 2.3, y, tz);
        if (y + 4.5 <= TH) {
          const sweep = Math.atan2(4.5, 4.6);
          box(zoneA, 6.4, .2, .22, 0xf0ece0, tx, y + 2.25, tz - 2.3, { rz: sweep });
          box(zoneA, 6.4, .2, .22, 0xf0ece0, tx, y + 2.25, tz + 2.3, { rz: -sweep });
          box(zoneA, .22, .2, 6.4, 0xf0ece0, tx - 2.3, y + 2.25, tz, { rx: sweep });
          box(zoneA, .22, .2, 6.4, 0xf0ece0, tx + 2.3, y + 2.25, tz, { rx: -sweep });
        }
      }
      // 타워 상단 크레인 팔(발사대 쪽) · 피뢰침 · 작업 발코니
      box(zoneA, 12.5, .5, .8, RED, tx - 5.0, TH + .4, tz);
      box(zoneA, .5, .5, .5, DARK, tx - 11, TH - .2, tz);
      cyl(zoneA, .08, .1, 6, WHITE, tx + 2.4, TH + 3, tz + 2.4, { seg: 6 });
      box(zoneA, 6.0, .28, 6.0, WHITE, tx, TH + .2, tz);
      for (let y = 14; y <= 42; y += 14) {
        box(zoneA, 6.6, .22, 6.6, 0x7d8792, tx, y, tz);
        for (const s of [-1, 1]) box(zoneA, 6.6, .9, .12, 0xc7cdd4, tx, y + .55, tz + s * 3.2);
      }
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
        const m = new T.Mesh(new T.CircleGeometry(1, 28), M.mat(GRASS2, { rough: .98 }));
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
    M.bakeStatic(zoneE, []);

    // 6) 움직이는 것들 — 재사용 부스터 · 불꽃 · 연기 · 빔 · 곤돌라 캐빈
    booster = makeBooster();
    const f = buildFlame(); flame = f.fg; flameCore = f.core;
    smoke = buildSmoke();
    // 우주 연결 빔(발사대 → 하늘) — additive 투명
    const beamMat = new T.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
    beam = new T.Mesh(new T.CylinderGeometry(1.4, 2.4, 1250, 10, 1, true), beamMat);
    beam.position.set(R.LAUNCH[0], 625, R.LAUNCH[1]); beam.visible = false; beam.renderOrder = 4;
    M.actors.add(beam);
    // 상공 우주 연결 고리(halo)
    halo = group(M.actors, R.LAUNCH[0], R.SPACE_TOP, R.LAUNCH[1], 0);
    const hring = new T.Mesh(new T.TorusGeometry(9, .55, 8, 36), new T.MeshBasicMaterial({ color: 0x8ff3ff, transparent: true, opacity: .85, depthWrite: false, blending: T.AdditiveBlending }));
    hring.rotation.x = Math.PI / 2; halo.add(hring);
    const hring2 = new T.Mesh(new T.TorusGeometry(5.5, .35, 8, 28), new T.MeshBasicMaterial({ color: 0xfff0a8, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending }));
    hring2.rotation.x = Math.PI / 2; halo.add(hring2);
    glowBall = new T.Mesh(new T.SphereGeometry(3.2, 14, 10), new T.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending }));
    halo.add(glowBall);
    halo.visible = false;
    // 발사대·착륙장 지면 화염 섬광(점화·역추진 순간에 패드 위로 퍼지는 주황 빛)
    burst = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: .45, depthWrite: false }));
    burst.visible = false; burst.renderOrder = 7;   // 연기(3) 위에 그려 불빛이 뭉개지지 않게
    M.actors.add(burst);

    for (let k = 0; k < R.GONDOLA_CABINS; k++) cabins.push(gondolaCabin(k));

    rocketRoot = group(M.actors, 0, 0, 0, 0); // (검사용 빈 그룹)
    M.rocketBooster = booster;
    M.rocketGondola = cabins;
    updateRocket(R.COUNTDOWN + 1, 0);
    updateGondola(0);
    return M.rocket;
  }

  function isLand(x, z) {
    const r = R.CORNER;
    if (x < R.X0 || x > R.X1 || z < R.Z0 || z > R.Z1) return false;
    const cx = Math.max(R.X0 + r, Math.min(R.X1 - r, x)), cz = Math.max(R.Z0 + r, Math.min(R.Z1 - r, z));
    return Math.hypot(x - cx, z - cz) <= r;
  }

  // ── 발사 순간 애니메이션 — 시각 식으로만 정해진다(프레임률 무관) ────────────────
  function updateRocket(clk, dt) {
    if (!booster) return;
    const l = launchState(clk), p = rocketPose(clk), tilt = rocketTilt(clk);
    cur.clk = clk; cur.phase = l.phase; cur.progress = l.progress; cur.x = p[0]; cur.y = p[1]; cur.z = p[2];
    booster.position.set(p[0], p[1] + .46, p[2]);   // 비행 전에는 받침대(1.05 높이 위 .46)에 자리
    booster.rotation.z = tilt;
    // 불꽃 세기
    let throttle = 0;
    if (l.phase === 'ignition') throttle = .35 + .65 * l.progress;
    else if (l.phase === 'ascent') throttle = 1.0;
    else if (l.phase === 'space') throttle = Math.max(0, .55 * (1 - l.progress * 1.4));
    else if (l.phase === 'landing') throttle = (.5 + .8 * l.progress) * (l.progress > .93 ? Math.max(0, (1 - l.progress) / .07) : 1);
    cur.throttle = throttle;
    flame.visible = throttle > .02;
    // 땅(발사대 받침대·착륙 패드)에 닿아 있으면 불꽃이 지면 아래로 묻히지 않게 짧고 밝게 압축한다.
    const onPad = l.phase === 'ignition' || (l.phase === 'landing' && l.progress > .72) || (l.phase === 'done' && l.progress < .2);
    if (flame.visible) {
      const flick = .92 + .08 * Math.sin(clk * 41) + .05 * Math.sin(clk * 67);
      if (onPad) {
        // 패드 받침대(높이 1.6m) 위로 불길이 둥글게 퍼진 모습 — 부스터 반지름(2.2m)보다 넓게.
        flame.scale.set(2.5 + throttle * .5, .16 + throttle * .08, 2.5 + throttle * .5);
        flameCore.scale.set(throttle * flick * 1.5, .12 + throttle * .07, throttle * flick * 1.5);
        flame.position.y = 3.4;
      } else {
        flame.scale.set(.75 + throttle * .4, throttle * flick * (l.phase === 'landing' ? .7 : 1.15), .75 + throttle * .4);
        flameCore.scale.set(throttle * flick, throttle * flick * 1.1, throttle * flick);
        flame.position.y = 1.1;
      }
    }
    // 지면 화염 섬광 — 점화(발사대) · 역추진 착륙(착륙장)
    const burstOn = onPad && throttle > .05;
    burst.visible = burstOn;
    if (burstOn) {
      const at = l.phase === 'ignition' ? R.LAUNCH : R.LANDING;
      const bs = 4.2 + throttle * 3.0 + .35 * Math.sin(clk * 37);
      burst.position.set(at[0], 1.1, at[1]);
      burst.scale.set(bs, bs * .5, bs);
      burst.material.opacity = .38 + throttle * .34;
    }
    // 연기 — 점화·상승 초반(발사대) · 착륙 직전(착륙장)
    let smokePower = 0, sx = p[0], sz = p[2], baseY = p[1];
    if (l.phase === 'ignition') { smokePower = .4 + .6 * l.progress; sx = R.LAUNCH[0]; sz = R.LAUNCH[1]; baseY = 0; }
    else if (l.phase === 'ascent' && l.progress < .5) { smokePower = 1 - l.progress * 2; sx = R.LAUNCH[0]; sz = R.LAUNCH[1]; baseY = 0; }
    else if (l.phase === 'landing') { smokePower = .4 + .6 * l.progress; sx = R.LANDING[0]; sz = R.LANDING[1]; baseY = 0; }
    else if (l.phase === 'done' && l.progress < .6) { smokePower = .5 * (1 - l.progress / .6); sx = R.LANDING[0]; sz = R.LANDING[1]; baseY = 0; }
    smoke.visible = smokePower > .02;
    if (smoke.visible) {
      for (let i = 0; i < smokePuffs.length; i++) {
        const pf = smokePuffs[i];
        const prog = (clk * .22 + pf.ph) % 1;
        const rad = pf.r0 * (0.6 + prog * 1.5) * (0.5 + smokePower * .8);
        pf.m.position.set(sx + Math.sin(pf.a) * rad, baseY + 1.2 + prog * (5 + pf.up) * smokePower + pf.up * .4, sz + Math.cos(pf.a) * rad);
        const sc = (1.6 + prog * 4.2) * (0.5 + smokePower * .8);
        pf.m.scale.set(sc, sc * .82, sc);
        pf.m.visible = prog < .92;
        pf.m.material.opacity = (pf.m.material === smokePuffs[0].m.material ? .46 : .34) * (1 - prog) * smokePower;
      }
      smoke.position.set(0, 0, 0);
    }
    // 빔(점화~상공) · 우주 연결 고리(space)
    const beamOn = l.phase === 'ignition' || l.phase === 'ascent' || l.phase === 'space';
    beam.visible = beamOn;
    if (beamOn) {
      const k = l.phase === 'ignition' ? l.progress : (l.phase === 'ascent' ? 1 : 1 - l.progress);
      beam.material.opacity = .12 + .16 * k;
      beam.position.x = R.LAUNCH[0]; beam.position.z = R.LAUNCH[1];
    }
    halo.visible = l.phase === 'space' || (l.phase === 'descent' && l.progress < .25);
    if (halo.visible) {
      halo.position.set(p[0], Math.max(p[1] + 26, 620), p[2]);
      halo.rotation.y = clk * .8;
      const pulse = 1 + .08 * Math.sin(clk * 6);
      halo.scale.setScalar(pulse);
      halo.children[0].rotation.z = clk * 1.1;
      halo.children[1].rotation.z = -clk * 1.7;
    }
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
    if (lastClock !== w.clock) { elapsed = 0; lastClock = w.clock; }
    elapsed = Math.min(.6, elapsed + Math.min(Math.max(dt || 0, 0), .1));
    const clk = lastClock + elapsed;
    updateRocket(clk, dt);
    updateGondola(clk);
  }

  /** 검사용 — 지금 로켓 상태(발사 단계·위치·불꽃). */
  M.rocketState = function () {
    return { clk: cur.clk, phase: cur.phase, progress: cur.progress, throttle: cur.throttle, x: cur.x, y: cur.y, z: cur.z };
  };
  M.rocketPoseAt = function (clk) { const p = rocketPose(clk); return { x: p[0], y: p[1], z: p[2], phase: launchState(clk).phase, tilt: rocketTilt(clk) }; };
  M.rocket = R;
  R.launchState = launchState; R.rocketPose = rocketPose; R.gondolaPose = gondolaPose; R.gondolaY = gondolaY; R.rocketHome = rocketHome; R.isLand = isLand;
  // v5.8.2 — 에코 헥사 콜로니 검사용 접근점(화면 동작에는 쓰지 않는다)
  R.rocketDoor = rocketDoor; R.homeAngle = homeAngle; R.podAngle = podAngle; R.podCenter = podCenter;
  R.greenhouseCenter = greenhouseCenter; R.hubHouseCenter = hubHouseCenter; R.hubHouseAngle = hubHouseAngle;
  R.flankRocketPos = flankRocketPos; R.fountainPos = fountainPos; R.colonyBlocked = colonyBlocked; R.hexPoints = hexPoints;
  M.rocketParts = { booster: function () { return booster; }, flame: function () { return flame; }, smoke: function () { return smoke; }, beam: function () { return beam; }, halo: function () { return halo; } };
  M.buildRocket = buildRocket;
  M.rocketFrame = rocketFrame;
  M.rocketBoosterAt = function () { return booster ? { x: booster.position.x, y: booster.position.y, z: booster.position.z } : null; };
  M.gondolaCabinAt = function (k) { const g = cabins[k]; return g ? { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y } : null; };
})(window.MV, window.THREE);
