// rocket.js : v5.8.0 🚀 로켓 마을 — 미래시 동쪽 강 건너 새 부지
//
//  · 동쪽 강(EAST_RIVER) 건너 로켓 마을 대지(1018..1350, -300..210)를 새로 연다.
//  · 4구역: ① 발사대·착륙 패드(재사용 부스터+타워+화염·연기) ② 주거 단지(50채·광장)
//           ③ 선착장·역사·곤돌라 승강장(교통 허브) ④ 관제·지원 시설(미래시 연구단지 연계)
//  · 하루 1회 재사용 로켓 발사·수직 착륙: 카운트다운 → 점화 → 상승 → 상공·우주 연결 → 하강 → 역추진 착륙.
//    시각·좌표·식은 러스트 `rocket.rs` 와 1:1 이다(스냅숏 w.clock 을 dt 로 이어 그린다).
//  · 교통: 유람선(페리) 2척 · 평행식 곤돌라 4캐빈 · 로켓 마을 버스 정류장(4차선 도로) · 외곽 순환열차
//    로켓마을역(loop.js 가 선로·역사를 세운다).
//  · 움직이는 로켓·곤돌라·유람선은 모두 castShadow=false + 공유 blobShadow(잔상 그림자 0).
(function (M, T) {
  'use strict';
  const V = T.Vector3, box = M.box, cyl = M.cyl, group = M.group, rbox = M.rbox, tau = Math.PI * 2;

  // ── 좌표·시각 상수 — rust-pet/src/rocket.rs 와 같은 값 ──────────────────────────
  const R = {
    EAST_RIVER: [[1004, -380], [1000, -260], [998, -150], [1000, -40], [1004, 60], [1010, 160], [1016, 260]],
    HALF: 14,
    X0: 1018, X1: 1350, Z0: -300, Z1: 210, CORNER: 18,
    LAUNCH: [1262, -180], LAUNCH_R: 15, LANDING: [1192, -84], LANDING_R: 14, TOWER: [1280, -168],
    DOME: [1140, -215], HANGAR: [1190, -248],
    VX: 1108, VZ: 40, PLAZA: 19, INNER: 42, OUTER: 62, INNER_HOUSES: 30, COUNT: 50,
    TRAIN: [1066, -212],
    GONDOLA_FROM: [934, -150], GONDOLA_TO: [1056, -150], GONDOLA_H: 12, GONDOLA_CABINS: 4,
    FERRY_FROM: [982, 34], FERRY_TO: [1020, 136],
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

  /** 러스트 rocket::ferry_pose — 유람선 2척(서로 반대 위상) 왕복. */
  function ferryPose(clock, k) {
    const pts = [[1002, 44], [1002.5, 62], [1004.5, 86], [1007, 112], [1009, 130]];
    function route(u) {
      const n = pts.length - 1, f = Math.max(0, Math.min(1, u)) * n, i = Math.min(n - 1, Math.floor(f)), w = f - i;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * w, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * w];
    }
    const DWELL = 8, RUN = 22, period = 2 * (DWELL + RUN);
    const t = (((clock + (k % 2 ? period * 0.5 : 0)) % period) + period) % period;
    let u, dir;
    if (t < DWELL) { u = 0; dir = 1; }
    else if (t < DWELL + RUN) { u = (t - DWELL) / RUN; dir = 1; }
    else if (t < DWELL + RUN + DWELL) { u = 1; dir = -1; }
    else { u = 1 - (t - (DWELL + RUN + DWELL)) / RUN; dir = -1; }
    const a = route(u), b = route(Math.max(0, Math.min(1, u + dir * 0.02)));
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const yaw = (Math.abs(dx) + Math.abs(dz) < 1e-4) ? (dir > 0 ? Math.PI : 0) : Math.atan2(dx, dz);
    return { x: a[0], z: a[1], yaw: yaw, u: u };
  }

  /** 러스트 rocket::gondola_pose — 평행 두 줄 와이어 위 4대 캐빈. */
  function gondolaPose(clock, k) {
    const a = R.GONDOLA_FROM, b = R.GONDOLA_TO;
    const lane = (k % 2 === 0) ? 1.6 : -1.6;
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    const nx = -dz / len, nz = dx / len;
    const DWELL = 6, RUN = 24, period = 2 * (DWELL + RUN);
    const phase = Math.floor(k / 2) * 0.5;
    const t = (((clock + phase * period) % period) + period) % period;
    let u, dir;
    if (t < DWELL) { u = 0; dir = 1; }
    else if (t < DWELL + RUN) { u = (t - DWELL) / RUN; dir = 1; }
    else if (t < DWELL + RUN + DWELL) { u = 1; dir = -1; }
    else { u = 1 - (t - (DWELL + RUN + DWELL)) / RUN; dir = -1; }
    const s = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
    const x = a[0] + dx * s + nx * lane, z = a[1] + dz * s + nz * lane;
    const y = R.GONDOLA_H - Math.sin(Math.PI * s) * 5;
    const yaw = dir > 0 ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
    return { x: x, y: y, z: z, yaw: yaw, s: s };
  }
  function homeAngle(k) {
    return k < R.INNER_HOUSES ? (k + 0.5) * tau / R.INNER_HOUSES : ((k - R.INNER_HOUSES) + 0.5) * tau / (R.COUNT - R.INNER_HOUSES) + 0.13;
  }
  function ringRadius(k) { return k < R.INNER_HOUSES ? R.INNER : R.OUTER; }
  function rocketHome(k) { const a = homeAngle(k), r = ringRadius(k); return [R.VX + r * Math.sin(a), R.VZ + r * Math.cos(a)]; }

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

  // ── 상태 ─────────────────────────────────────────────────────────────────────
  let booster = null, flame = null, flameCore = null, smoke = null, beam = null, halo = null, glowBall = null, burst = null;
  let rocketRoot = null, cabins = [], ferries = [], lastClock = -1, elapsed = 0;
  let smokeOn = 0;
  const smokePuffs = [];
  const cur = { clk: 0, phase: 'idle', progress: 0, throttle: 0, x: 0, y: 0, z: 0 };

  // ── 유람선(페리) ─────────────────────────────────────────────────────────────
  function ferryBoat(k) {
    const g = group(M.actors, 0, 0, 0, 0);
    rbox(g, 3.6, 1.1, 10, .35, NAVY, 0, .5, 0);
    rbox(g, 3.8, .5, 10.2, .25, WHITE, 0, 1.12, 0);
    rbox(g, 3.3, .85, 7.6, .22, TEAL, 0, 1.75, 0);
    box(g, 3.36, .5, 7.2, 0x9fd3e8, 0, 1.86, 0, { shadow: false });
    rbox(g, 3.7, .26, 8.2, .12, WHITE, 0, 2.32, 0);
    rbox(g, 2.3, 1.1, 3.0, .25, WHITE, 0, 2.9, -1.4);
    box(g, 2.0, .5, .1, 0x6fc3e0, 0, 3.0, .12, { shadow: false });
    box(g, 2.6, .18, 3.2, TEAL, 0, 3.5, -1.4);
    cyl(g, .42, .55, 1.5, TEAL, 0, 3.3, -3.0);
    cyl(g, .05, .09, 1.1, WHITE, 0, 4.4, 1.2);
    // 뱃머리 창과 구명튜브
    for (const s of [-1, 1]) {
      M.sph(g, .2, 0xff5a32, s * 1.72, 1.5, -1.8);
      M.sph(g, .2, 0xff5a32, s * 1.72, 1.5, 1.2);
      box(g, .08, .7, 2.0, 0x9fd3e8, s * 1.67, 1.9, -1.4, { shadow: false });
    }
    rbox(g, 3.2, .36, 3.0, .14, WHITE, 0, 1.25, 3.4);
    coneBow(g);
    M.textPlane(g, [k === 0 ? '로켓 페리 1호' : '로켓 페리 2호'], 2.5, 0, 3.0, 1.62, { color: '#fff', bg: '#123248', px: 76 });
    M.bakeRig(g, []);
    M.noShadowCast(g);
    M.blobShadow(g, 6.6, 12.6, .055);
    M.actors.add(g);
    return g;
  }
  function coneBow(g) {
    const m = new T.Mesh(M.coneGeo(1.75, 2.2, 4), M.mat(NAVY, { rough: .7 }));
    m.rotation.x = Math.PI / 2; m.rotation.y = Math.PI / 4;
    m.scale.set(1, 1, 0.75);
    m.position.set(0, 1.05, 5.8);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }

  // ── 곤돌라 캐빈 — 로컬 y=0 이 와이어 집게, 몸통은 아래로 매달린다 ──────────────
  function gondolaCabin(k) {
    const g = group(M.actors, 0, 0, 0, 0);
    box(g, .16, 1.3, .16, DARK, 0, -.65, 0);
    box(g, .9, .22, .5, GOLD, 0, -.05, 0);
    // 몸통: 위 지붕·유리 띠·아래 하체
    rbox(g, 2.5, .34, 3.3, .12, k % 2 ? TEAL : BLUE, 0, -1.45, 0);
    box(g, 2.3, 1.25, 3.1, 0x9fd3e8, 0, -2.2, 0, { shadow: false });
    rbox(g, 2.5, 1.0, 3.05, .18, k % 2 ? TEAL : BLUE, 0, -3.05, 0);
    for (const s of [-1, 1]) {
      box(g, .12, 1.25, .16, WHITE, s * 1.18, -2.2, 1.48);
      box(g, .12, 1.25, .16, WHITE, s * 1.18, -2.2, -1.48);
    }
    box(g, 2.34, .12, 3.14, WHITE, 0, -1.56, 0);
    rbox(g, 1.0, .18, 1.0, .08, GOLD, 0, -3.62, 0);
    M.textPlane(g, ['로켓 곤돌라 ' + (k + 1)], 2.0, 0, -3.02, 1.56, { color: '#fff', bg: '#123248', px: 66 });
    M.bakeRig(g, []);
    M.noShadowCast(g);
    M.blobShadow(g, 3.4, 4.2, -3.72);
    M.actors.add(g);
    return g;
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

  // ── 정적 구조물: 발사대·착륙장·관제·격납고·탱크·주거·승강장·선착장 ─────────────
  function buildRocket() {
    const far = M.far;
    // 1) 동쪽 강 — 북에서 남으로 미래시·로켓 마을 사이를 흐른다
    (function eastRiver() {
      const curve = new T.CatmullRomCurve3(R.EAST_RIVER.map(function (p) { return new V(p[0], 0, p[1]); }), false, 'catmullrom', 0.5);
      const pts = [], n = 110;
      for (let i = 0; i <= n; i++) { const q = curve.getPoint(i / n); pts.push([q.x, q.z]); }
      M.ribbon(far, pts, R.HALF + 2.4, 0.012, SAND, { rough: 1 });
      M.ribbon(far, pts, R.HALF + 0.5, 0.03, 0xa6e0ee, { rough: .5 });
      const water = M.ribbon(far, pts, R.HALF, 0.045, 0x5fb6d4, { rough: .16, metal: .42 });
      water.material.transparent = true; water.material.opacity = 0.95;
      M.WATER = M.WATER || { lake: { x: 0, z: 0, rx: 1, rz: 1 }, lines: [], bridges: [] };
      for (let i = 1; i < pts.length; i++) M.WATER.lines.push({ a: pts[i - 1], b: pts[i], half: R.HALF });
    })();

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
      // 밝은 잔디 둔덕 몇 개
      for (const [ex, ez, rx, rz] of [[1100, -40, 60, 42], [1250, -180, 46, 44], [1220, 130, 44, 30]]) {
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
      M.textPlane(zoneA, ['로켓 마을 · Rocket Village'], 16, 1118, 5.2, -70, { color: '#fff', bg: '#123248', px: 92 });
      cyl(zoneA, .22, .3, 5, DARK, 1110, 2.5, -70, { seg: 6 });
      cyl(zoneA, .22, .3, 5, DARK, 1126, 2.5, -70, { seg: 6 });
    })();
    M.bakeStatic(zoneA, []);

    // 4) ② 주거 단지 — 50채 + 광장
    const zoneB = group(far, 0, 0, 0, 0);
    (function village() {
      // 광장 바닥·분수
      cyl(zoneB, R.PLAZA, R.PLAZA + .4, .22, STONE, R.VX, .11, R.VZ, { seg: 44 });
      const pr = new T.Mesh(new T.TorusGeometry(R.PLAZA - 1.2, .26, 6, 44), M.mat(GOLD)); pr.rotation.x = Math.PI / 2; pr.position.set(R.VX, .26, R.VZ); zoneB.add(pr);
      cyl(zoneB, 4.2, 4.6, .5, CONCRETE, R.VX, .3, R.VZ, { seg: 24 });
      const wtr = cyl(zoneB, 3.7, 3.7, .12, 0x5fb6d4, R.VX, .58, R.VZ, { seg: 24 });
      cyl(zoneB, .5, .7, 1.8, STONE, R.VX, 1.4, R.VZ, { seg: 10 });
      M.sph(zoneB, .7, GOLD, R.VX, 2.6, R.VZ);
      // 광장 둘레 벤치 8 · 가로등 8
      for (let i = 0; i < 8; i++) {
        const a = i * tau / 8 + .2, bx = R.VX + Math.sin(a) * 15.2, bz = R.VZ + Math.cos(a) * 15.2;
        box(zoneB, 2.0, .28, .55, WOOD, bx, .55, bz, { ry: a + Math.PI });
        box(zoneB, .2, .5, .46, DARK, bx - Math.sin(a) * .0, .28, bz);
        const la = i * tau / 8 + .6, lx = R.VX + Math.sin(la) * 16.5, lz = R.VZ + Math.cos(la) * 16.5;
        cyl(zoneB, .12, .17, 3.0, 0x5b5148, lx, 1.5, lz, { seg: 7 });
        box(zoneB, .4, .38, .4, 0xffe7a6, lx, 3.15, lz);
      }
      M.textPlane(zoneB, ['로켓 마을 광장'], 8.4, R.VX, 4.4, R.VZ - 18.8, { color: '#fff', bg: '#123248', px: 90, ry: Math.PI });
      // 집 50채 — 안쪽 고리 30 · 바깥 고리 20, 현관이 광장을 본다
      for (let k = 0; k < R.COUNT; k++) {
        const [hx, hz] = rocketHome(k), a = homeAngle(k), ry = a + Math.PI;
        const g = group(zoneB, hx, 0, hz, ry);
        const c = HOUSE_COLORS[k % HOUSE_COLORS.length], tall = k % 5 === 0;
        box(g, 5.3, .34, 4.7, STONE, 0, .17, 0);
        box(g, 5.0, tall ? 4.6 : 3.0, 4.3, c, 0, tall ? 2.6 : 1.8, 0);
        box(g, 1.35, 2.35, .18, DARK, 0, 1.35, 2.2);
        box(g, .8, 1.5, .1, 0x7fc4e8, 0, 1.45, 2.3);
        for (const s of [-1, 1]) box(g, 1.05, 1.0, .12, 0x9fd3e8, s * 1.65, 2.0, 2.18);
        // 지붕(4각 뿔) — 4면 피라미드
        const roof = new T.Mesh(M.coneGeo(1, 1, 4), M.mat(k % 3 ? 0x3f6f8f : 0x9c5a40, { rough: .8 }));
        roof.rotation.y = Math.PI / 4; roof.scale.set(5.4, tall ? 2.4 : 2.0, 4.7);
        roof.position.set(0, (tall ? 5.2 : 3.8) + (tall ? 1.2 : 1.0), 0);
        g.add(roof);
        const t = new T.Mesh(new T.TorusGeometry(1.3, .42, 6, 14), M.mat(0xffd578));
        t.position.set(0, .3, 2.45); g.add(t);
        // 문 앞 번호판
        M.textPlane(g, ['로켓 ' + (k + 1) + '호'], 1.35, 0, 2.62, 2.3, { color: '#fff', bg: '#123248', px: 66 });
        // 태양광 한 장씩
        if (k % 2 === 0) box(g, 3.2, .12, 1.7, 0x274566, 0, (tall ? 6.5 : 4.85), -.4, { rx: .3 });
        // 집 사이 화단·나무
        if (k % 3 === 0) treeLow(zoneB, hx + Math.sin(a + 1.57) * 5.0, hz + Math.cos(a + 1.57) * 5.0, k % 2 ? .85 : .7, k % 2 === 0, k % 4 ? 0x5fae5a : 0xe8a6b8);
      }
      // 고리 산책로(안·바깥 고리 테) · 광장 → 안쪽 고리 길 4
      function ringPts(cx, cz, r, n) { const o = []; for (let i = 0; i < n; i++) { const a = i / n * tau; o.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); } return o; }
      M.ribbon(zoneB, ringPts(R.VX, R.VZ, R.INNER - 6.0, 72), 1.5, .12, 0xf3ead6, { closed: true, rough: .95 });
      M.ribbon(zoneB, ringPts(R.VX, R.VZ, R.OUTER + 5.5, 54), 1.3, .12, 0xf3ead6, { closed: true, rough: .95 });
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + Math.PI / 4;
        M.ribbon(zoneB, [[R.VX + Math.sin(a) * R.PLAZA, R.VZ + Math.cos(a) * R.PLAZA], [R.VX + Math.sin(a) * (R.INNER - 6), R.VZ + Math.cos(a) * (R.INNER - 6)]], 1.7, .115, 0xf3ead6, { rough: .95 });
      }
      // 광장 → 발사 관람 광장 / 승강장 / 선착장 길
      M.ribbon(zoneB, [[R.VX + 4, R.VZ - R.PLAZA], [1130, -20], [1160, -70], [1190, -110], [1205, -135], [R.VIEW[0], R.VIEW[1]]], 2.0, .12, 0xf3ead6, { rough: .95 });
      M.ribbon(zoneB, [[R.VX - 14, R.VZ - 12], [1070, -30], [1054, -90], [R.GONDOLA_TO[0], R.GONDOLA_TO[1] + 8]], 1.9, .12, 0xf3ead6, { rough: .95 });
      M.ribbon(zoneB, [[R.VX - 16, R.VZ + 8], [1060, 70], [1036, 108], [R.FERRY_TO[0] - 4, R.FERRY_TO[1] - 6]], 1.9, .12, 0xf3ead6, { rough: .95 });
    })();
    M.bakeStatic(zoneB, []);

    // 5) ③ 교통 허브 — 곤돌라 승강장·유람선 선착장·버스 정류장·다리·역 → ④ 관제 연결 길
    const zoneC = group(far, 0, 0, 0, 0);
    (function hub() {
      // 곤돌라 승강장 2곳: 미래시 쪽(서) · 로켓 마을 쪽(동)
      function gondolaStation(cx, cz, title, side) {
        box(zoneC, 13, .5, 15, CONCRETE, cx, .25, cz);
        box(zoneC, 11, 1.0, 12, STONE, cx, 1.0, cz);
        // 승강장 지붕 · 기둥 4
        rbox(zoneC, 12.4, .5, 13.6, .2, side ? TEAL : BLUE, cx, 6.6, cz);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(zoneC, .24, .3, 5.4, WHITE, cx + sx * 5.2, 3.7, cz + sz * 5.9, { seg: 8 });
        // 와이어 지지 타워 2 (높이 GONDOLA_H=12) — 수평 빔
        const dir = side ? -1 : 1;
        for (const sz of [-1.6, 1.6]) {
          cyl(zoneC, .34, .46, R.GONDOLA_H, NAVY, cx + dir * 5.5, R.GONDOLA_H / 2, cz + sz, { seg: 8 });
        }
        box(zoneC, 1.2, .5, 4.2, GOLD, cx + dir * 5.5, R.GONDOLA_H, cz);
        box(zoneC, 4.5, .36, 3.8, WHITE, cx + dir * 5.5, R.GONDOLA_H - .8, cz);
        M.textPlane(zoneC, [title], 8.4, cx, 8.4, cz + (side ? -6.95 : 6.95), { color: '#fff', bg: '#123248', px: 82, ry: side ? Math.PI : 0 });
        // 계단
        for (let i = 0; i < 4; i++) box(zoneC, 4.2, .24, .7, STONE, cx, .9 - i * .22, cz + (side ? -7.6 - i * .6 : 7.6 + i * .6));
      }
      gondolaStation(R.GONDOLA_FROM[0], R.GONDOLA_FROM[1], '미래시 동쪽 곤돌라 승강장', 0);
      gondolaStation(R.GONDOLA_TO[0], R.GONDOLA_TO[1], '로켓 마을 곤돌라 승강장', 1);
      // 평행 와이어 두 줄 — 가는 줄(+1.6) · 오는 줄(-1.6), 처짐 5m
      (function cables() {
        const a = R.GONDOLA_FROM, b = R.GONDOLA_TO;
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
        for (const lane of [1.6, -1.6]) {
          const pts = [];
          for (let i = 0; i <= 20; i++) {
            const s = i / 20;
            pts.push(new V(a[0] + dx * s + nx * lane, R.GONDOLA_H - Math.sin(Math.PI * s) * 5, a[1] + dz * s + nz * lane));
          }
          const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, .11, 4, false), M.mat(0x2f3a44, { rough: .6, metal: .4 }));
          tube.castShadow = false; tube.receiveShadow = false; zoneC.add(tube);
        }
      })();
      // 유람선 선착장 2곳 — 강물 안으로 뻗은 나무 부두
      function pier(cx, cz, dir, title, yaw) {
        const g = group(zoneC, cx, 0, cz, yaw);
        for (let j = 0; j < 12; j++) {
          box(g, 4.6, .3, 1.15, j % 3 ? WOOD : 0xcf9a63, 0, .78, dir * j);
          if (j % 3 === 0) for (const s of [-1, 1]) cyl(g, .16, .22, 1.8, NAVY, s * 2.1, .55, dir * j, { seg: 6 });
        }
        // 대합실 지붕 2기둥
        for (const s of [-1, 1]) cyl(g, .18, .24, 3.4, WHITE, s * 2.1, 2.7, dir * 2.2, { seg: 7 });
        box(g, 5.8, .3, 4.4, TEAL, 0, 4.5, dir * 2.2);
        M.textPlane(g, [title], 6.8, 0, 4.3, dir * 2.2 + .01, { color: '#fff', bg: '#123248', px: 86 });
        return g;
      }
      pier(R.FERRY_FROM[0] + 6, R.FERRY_FROM[1] + 2, 1, '강변 선착장', Math.PI / 2);
      pier(R.FERRY_TO[0] - 5, R.FERRY_TO[1] - 3, 1, '로켓 마을 선착장', Math.PI / 2);
      // 버스 정류장 (4차선 외곽 도로 남쪽 — 로켓 마을 접근선)
      const [sx, sz] = R.BUS_STOP;
      box(zoneC, 10, .3, 4.2, CONCRETE, sx, .16, sz - 1.2);
      for (const s of [-1, 1]) cyl(zoneC, .16, .2, 3.2, NAVY, sx + s * 4.2, 1.7, sz - 2.4, { seg: 7 });
      rbox(zoneC, 9.6, .3, 3.6, .12, TEAL, sx, 3.4, sz - 1.8);
      box(zoneC, 6.4, .22, .9, WOOD, sx, .62, sz - 2.5);
      M.textPlane(zoneC, ['🚀 로켓 마을 정류장'], 7.2, sx, 2.5, sz - 3.55, { color: '#fff', bg: '#123248', px: 84, ry: Math.PI });
      // 4차선 버스 도로 다리 — 동쪽 강을 z=-110.5(가는 길) · z=-94(오는 길)로 건넌다
      box(zoneC, 37, .55, 31, 0x9fa29c, 999, -.1, -102.2);
      for (const zz of [-117.9, -86.5]) {
        box(zoneC, 37, .32, .34, WHITE, 999, .52, zz);
        for (let i = 0; i < 12; i++) box(zoneC, .26, .75, .26, 0x7d8792, 982 + i * 3.1, .34, zz);
      }
      for (const [px, pz] of [[989, -104], [1009, -104], [989, -116], [1009, -116], [989, -90], [1009, -90]]) {
        cyl(zoneC, 1.1, 1.3, 1.2, 0xb3b0a6, px, -.45, pz, { seg: 10 });
      }
      // 미래시 연구단지 ↔ 로켓 마을 관제 센터 연결 길(다리 위 인도)
      M.ribbon(zoneC, [[942, -136], [962, -138], [984, -140], [1010, -141], [1036, -142], [1070, -150]], 1.8, .13, 0xf3ead6, { rough: .95 });
      // 강 건너 인도 다리(연구단지 ↔ 로켓 마을 북쪽)
      box(zoneC, 34, .4, 4.2, 0xd7d0c0, 999, .12, -140);
      for (const s of [-1, 1]) box(zoneC, 34, .28, .22, WHITE, 999, .62, -140 + s * 2.0);
      // 로켓 마을 둘레 낮은 울타리 대신 소나무 숲 띠
      const seed = [7];
      function rnd() { seed[0] = (seed[0] * 16807) % 2147483647; return seed[0] / 2147483647; }
      const blocked = (x, z) => {
        if (Math.hypot(x - R.LAUNCH[0], z - R.LAUNCH[1]) < 24) return true;
        if (Math.hypot(x - R.LANDING[0], z - R.LANDING[1]) < 21) return true;
        if (Math.hypot(x - R.VX, z - R.VZ) < 72) return true;
        if (Math.hypot(x - R.DOME[0], z - R.DOME[1]) < 20) return true;
        if (Math.abs(x - R.HANGAR[0]) < 28 && Math.abs(z - R.HANGAR[1]) < 18) return true;
        if (Math.hypot(x - R.GONDOLA_TO[0], z - R.GONDOLA_TO[1]) < 12) return true;
        if (Math.hypot(x - R.VIEW[0], z - R.VIEW[1]) < 15) return true;
        if (x > 974 && x < 1160 && z > -124 && z < -82) return true; // 버스 길·정류장
        return false;
      };
      for (let i = 0; i < 210; i++) {
        const x = R.X0 + 5 + rnd() * (R.X1 - R.X0 - 10), z = R.Z0 + 5 + rnd() * (R.Z1 - R.Z0 - 10);
        if (!isLand(x, z) || blocked(x, z)) continue;
        if (x < 1060 && z > -40) continue; // 서쪽 강변은 비움
        treeLow(zoneC, x, z, .75 + rnd() * .8, rnd() < .6, rnd() < .5 ? 0x3f7f4a : 0x5a9c56);
      }
    })();
    M.bakeStatic(zoneC, []);

    // 6) 움직이는 것들 — 재사용 부스터 · 불꽃 · 연기 · 빔 · 곤돌라 캐빈 · 유람선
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
    for (let k = 0; k < 2; k++) ferries.push(ferryBoat(k));

    rocketRoot = group(M.actors, 0, 0, 0, 0); // (검사용 빈 그룹)
    M.rocketBooster = booster;
    M.rocketGondola = cabins;
    M.rocketFerries = ferries;
    updateRocket(R.COUNTDOWN + 1, 0);
    updateGondola(0); updateFerry(0);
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
  function updateFerry(clk) {
    for (let k = 0; k < ferries.length; k++) {
      const q = ferryPose(clk, k), g = ferries[k];
      g.position.set(q.x, .07 + .04 * Math.sin(clk * 1.4 + k), q.z);
      g.rotation.y = q.yaw;
      g.rotation.z = Math.sin(clk * 1.1 + k * 2) * .012;
    }
  }

  /** 프레임마다 — 스냅숏 시계를 dt 로 이어 로켓·곤돌라·유람선을 움직인다. */
  function rocketFrame(w, dt) {
    if (!w) return;
    if (lastClock !== w.clock) { elapsed = 0; lastClock = w.clock; }
    elapsed = Math.min(.6, elapsed + Math.min(Math.max(dt || 0, 0), .1));
    const clk = lastClock + elapsed;
    updateRocket(clk, dt);
    updateGondola(clk);
    updateFerry(clk);
  }

  /** 검사용 — 지금 로켓 상태(발사 단계·위치·불꽃). */
  M.rocketState = function () {
    return { clk: cur.clk, phase: cur.phase, progress: cur.progress, throttle: cur.throttle, x: cur.x, y: cur.y, z: cur.z };
  };
  M.rocketPoseAt = function (clk) { const p = rocketPose(clk); return { x: p[0], y: p[1], z: p[2], phase: launchState(clk).phase, tilt: rocketTilt(clk) }; };
  M.rocket = R;
  R.launchState = launchState; R.rocketPose = rocketPose; R.ferryPose = ferryPose; R.gondolaPose = gondolaPose; R.rocketHome = rocketHome; R.isLand = isLand;
  M.rocketParts = { booster: function () { return booster; }, flame: function () { return flame; }, smoke: function () { return smoke; }, beam: function () { return beam; }, halo: function () { return halo; } };
  M.buildRocket = buildRocket;
  M.rocketFrame = rocketFrame;
  M.rocketBoosterAt = function () { return booster ? { x: booster.position.x, y: booster.position.y, z: booster.position.z } : null; };
  M.gondolaCabinAt = function (k) { const g = cabins[k]; return g ? { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y } : null; };
  M.ferryAt = function (k) { const g = ferries[k]; return g ? { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y } : null; };
})(window.MV, window.THREE);
