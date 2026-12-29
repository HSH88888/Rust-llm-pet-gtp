// hanok.js : v5.9.18 🏯 한옥 강변 마을 — 금융허브·달빛 정원 남쪽 S자 강굽이 양쪽 100채
//
//  · 자율 주민 100명(번호 300~399)의 보금자리다 — 좌표·집 배치는 러스트 `hanok.rs` 와 1:1.
//  · 10개 마을(한옥 마을) × 10채 = 100채. 서편 5개(금융허브·달빛 정원 쪽 강변) + 동편 5개(강 건너 동쪽 대지).
//      서편: 버들마을(850,754) · 연꽃마을(935,792) · 금송마을(1012,762) · 달빛마을(1060,676) · 대숲마을(1278,790)
//      동편: 나루마을(1120,902) · 기와마을(1098,1002) · 초가마을(880,1015) · 정자마을(1272,1078) · 봉황마을(1400,1078)
//  · 마을마다 골목(크림색 돌길) 양쪽으로 5채씩 마주 보고 앉은 한옥(기와집 67채) + 초가집 33채(3채 중 1채) — 돌담 마당·기와 처마.
//  · 우아한 아치형 나무 다리 2개 — 「달빛 다리」(1118,706 ↔ 1122,834 · 서편 ↔ 강 안쪽 반도) · 「강변 아치교」(1168,976 ↔ 1288,976 · 반도 ↔ 동쪽 대지).
//  · 연꽃 연못 3 · 팔각 정자 2 · 물레방아 · 나루터 · 저잣거리 2(서편·동편 · 상가 6 + 차고·수리소·은행·충전) · 벚꽃·소나무·대나무 군락.
//  · 드로우콜: 기와/초가 지붕은 캔버스 타일 텍스처 InstancedMesh 2개(굽지 않고 그대로), 나머지 정적 조각은 전부 한 덩어리로 굽는다(M.bakeStatic).
(function (M, T) {
  'use strict';
  var V = T.Vector3, tau = Math.PI * 2;
  var box = M.box, cyl = M.cyl, group = M.group, rbox = M.rbox, sph = M.sph, cone = M.cone;

  // ── 1. 배치 상수 — rust-pet/src/hanok.rs 와 같은 값 ─────────────────────────────────────
  var HK = {
    FIRST: 300, COUNT: 100, PER: 10,
    // 마을 10곳: [중심 x, 중심 z, 골목 방향(도), 이름]
    HAMLETS: [
      [850, 754, 6, '버들마을'], [935, 792, 2, '연꽃마을'], [1012, 762, -12, '금송마을'],
      [1060, 676, 90, '달빛마을'], [1278, 790, 90, '대숲마을'],
      [1120, 902, 90, '나루마을'], [1098, 1002, 90, '기와마을'], [880, 1015, 0, '초가마을'],
      [1272, 1078, 90, '정자마을'], [1400, 1078, 0, '봉황마을']
    ],
    SP: 9.4, LAT: 5.55, LANE_HALF: 24, DOOR: 4.45,
    // 연꽃 연못 [x, z, 반지름]
    PONDS: [[925, 758, 8.0], [1130, 986, 8.0], [1340, 1140, 7.6]],
    // 팔각 정자 [x, z, 반지름]
    PAVILIONS: [[944, 741, 4.4], [1127, 846, 4.6]],
    MILL: [1008, 938], DOCK: [[940, 924], [940, 884]],
    // 저잣거리 3곳 [중심 x, 중심 z, 방향(1 = 골목이 z축, 0 = x축)] — 서편 · 동편 · 강변(반도·남쪽 둑)
    MARKETS: [[1033, 706, 1], [1310, 1018, 0], [985, 972, 0]],
    // 아치형 나무 다리 [x0, z0, x1, z1, 아치 높이, 반폭, 이름]
    BRIDGES: [[1118, 706, 1122, 834, 4.6, 2.3, '달빛 다리'], [1168, 976, 1288, 976, 5.6, 2.5, '강변 아치교']],
    // S자 강굽이 상류 물줄기 제어점(core.js waterLine 과 같은 값 — 안내·검사용)
    RIVER: [[461, 22], [560, 88], [610, 237], [594, 416], [671, 622], [760, 770], [880, 880], [1020, 850], [1120, 760], [1210, 820], [1240, 950], [1160, 1060], [1080, 1150], [1140, 1250], [1290, 1310], [1440, 1280], [1550, 1350], [1560, 1500]]
  };

  /** 집 k(0..99) 의 좌표·방향·현관 — 러스트 hanok::house 와 1:1. */
  HK.house = function (k) {
    k = ((k | 0) % HK.COUNT + HK.COUNT) % HK.COUNT;
    var h = Math.floor(k / HK.PER), j = k % HK.PER, H = HK.HAMLETS[h];
    var phi = H[2] * Math.PI / 180, dx = Math.cos(phi), dz = Math.sin(phi), px = -dz, pz = dx;
    var idx = j >> 1, side = (j & 1) ? 1 : -1;
    var t = (idx - 2) * HK.SP, lat = side * HK.LAT;
    var x = H[0] + dx * t + px * lat, z = H[1] + dz * t + pz * lat;
    var fx = -side * px, fz = -side * pz;
    return { x: x, z: z, ry: Math.atan2(fx, fz), doorX: x + fx * HK.DOOR, doorZ: z + fz * HK.DOOR,
      hamlet: h, idx: idx, side: side, thatch: (k % 3 === 2) };
  };
  /** 마을 h 의 골목 방향 단위벡터. */
  HK.laneDir = function (h) { var a = HK.HAMLETS[h][2] * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };

  /** 다리 b 의 포물선 아치 위 점(y = 0.35 + arch·4u(1-u)). */
  HK.bridgePoint = function (b, u) {
    var bd = HK.BRIDGES[b];
    return [bd[0] + (bd[2] - bd[0]) * u, 0.35 + bd[4] * 4 * u * (1 - u), bd[1] + (bd[3] - bd[1]) * u];
  };
  /** (x,z) 가 다리 위면 그 아치 높이, 아니면 0. */
  HK.bridgeY = function (x, z) {
    var y = 0;
    for (var b = 0; b < HK.BRIDGES.length; b++) {
      var bd = HK.BRIDGES[b], ax = bd[2] - bd[0], az = bd[3] - bd[1], L2 = ax * ax + az * az;
      var t = ((x - bd[0]) * ax + (z - bd[1]) * az) / L2;
      if (t < 0 || t > 1) continue;
      var lat = Math.abs((x - bd[0]) * az - (z - bd[1]) * ax) / Math.sqrt(L2);
      if (lat > bd[5] - 0.15) continue;
      y = Math.max(y, 0.35 + bd[4] * 4 * t * (1 - t));
    }
    return y;
  };

  /** 저잣거리 m 의 상가 shop(0..5) 계산대 앞 자리(손님이 서는 곳). */
  HK.shopStand = function (m, shop) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (shop - 2.5) * 6.5;
    return [K[0] + dirx * t + px * 0.75, K[1] + dirz * t + pz * 0.75];
  };
  /** 저잣거리 m 의 상가 shop 몸체 중심. */
  HK.shopStall = function (m, shop) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (shop - 2.5) * 6.5;
    return [K[0] + dirx * t + px * 3.7, K[1] + dirz * t + pz * 3.7];
  };
  /** 저잣거리 m 의 시설 f(0 차고 · 1 수리소 · 2 은행 · 3 충전) 대기 자리. k = 주민 번호(서는 자리 흔들림). */
  HK.facilityStand = function (m, f, k) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (f - 1.5) * 8.5, j = (((k | 0) % 4) - 1.5) * 0.55;
    return [K[0] + dirx * (t + j) - px * 1.0, K[1] + dirz * (t + j) - pz * 1.0];
  };
  /** 저잣거리 m 의 시설 f 몸체 중심. */
  HK.facilityBody = function (m, f) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (f - 1.5) * 8.5;
    return [K[0] + dirx * t - px * 3.9, K[1] + dirz * t - pz * 3.9];
  };

  // ── 2. 골목·연결 길 (크림색 돌길) ─────────────────────────────────────────────────────
  //  [제어점들, 반폭, 색]
  var PATH_COL = 0xd9c9a8, PATH_COL2 = 0xcdbb98;
  var CONNECT = [
    [[890, 738], [896, 754], [903, 772], [910, 788], [912, 792]],                 // 금융허브 남쪽 → 연꽃마을 골목
    [[874, 756], [885, 772], [900, 785], [911, 791]],                              // 버들마을 ↔ 연꽃마을
    [[959, 793], [970, 786], [980, 777], [988, 767]],                              // 연꽃마을 ↔ 금송마을
    [[1033, 738], [1034, 748], [1035, 757]],                                       // 서편 저잣거리 ↔ 금송마을
    [[1033, 676], [1043, 676], [1052, 676], [1060, 676]],                          // 서편 저잣거리 ↔ 달빛마을
    [[1060, 652], [1048, 640], [1036, 622], [1028, 600]],                          // 달빛마을 ↔ 달빛 정원 입구 길
    [[1060, 690], [1080, 697], [1100, 703], [1118, 708]],                          // 달빛마을 ↔ 달빛 다리 북쪽
    [[1122, 838], [1121, 852], [1120, 864], [1120, 878]],                          // 달빛 다리 남쪽 ↔ 나루마을
    [[1120, 926], [1124, 942], [1124, 958], [1112, 972], [1101, 978]],             // 나루마을 ↔ 기와마을
    [[1122, 952], [1145, 962], [1161, 969], [1168, 978]],                          // 나루마을 ↔ 강변 아치교 서쪽
    [[1288, 978], [1294, 996], [1305, 1012], [1310, 1018]],                        // 강변 아치교 동쪽 ↔ 동편 저잣거리
    [[1300, 1018], [1292, 1036], [1284, 1050], [1276, 1058]],                      // 동편 저잣거리 ↔ 정자마을
    [[1322, 1018], [1346, 1034], [1362, 1054], [1374, 1070], [1376, 1078]],        // 동편 저잣거리 ↔ 봉황마을
    [[1098, 1026], [1060, 1022], [1020, 1018], [960, 1016], [910, 1014], [904, 1015]],  // 기와마을 ↔ 초가마을
    [[1272, 1102], [1288, 1126], [1310, 1138], [1331, 1140]],                      // 정자마을 ↔ 봉황 연못
    [[1349, 1140], [1368, 1122], [1376, 1100], [1378, 1082]],                      // 봉황 연못 ↔ 봉황마을
    [[1278, 814], [1290, 836], [1300, 870], [1302, 906], [1296, 946], [1288, 976]], // 대숲마을 ↔ 강변 아치교 동쪽
    [[1118, 708], [1119, 696], [1119, 684]],                                       // 달빛 다리 북쪽 ↔ 연꽃 연못가
    [[985, 976], [986, 992], [990, 1008], [996, 1014]]                              // 강변 저잣거리 ↔ 기와마을·초가마을 길
  ];
  var PATHS = [];   // 검사·나무 심기용 전 표본

  // ── 3. 작은 도우미 ────────────────────────────────────────────────────────────────────
  function seededRnd(seed) {
    var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }
  function curveOpen(ctrl, n) {
    var c = new T.CatmullRomCurve3(ctrl.map(function (p) { return new V(p[0], 0, p[1]); }));
    return c.getPoints(n || Math.max(10, ctrl.length * 8)).map(function (p) { return [p.x, p.z]; });
  }
  function blobLoop(cx, cz, rAvg, n, seed, wob, sx, sz) {
    var out = [], ph1 = (seed % 17) * .37, ph2 = (seed % 29) * .51, ph3 = (seed % 41) * .23;
    for (var i = 0; i < n; i++) {
      var a = i / n * tau;
      var r = rAvg * (1 + wob * (0.55 * Math.sin(a * 2 + ph1) + 0.30 * Math.sin(a * 3 + ph2) + 0.15 * Math.sin(a * 5 + ph3)));
      out.push([cx + Math.sin(a) * r * (sx || 1), cz + Math.cos(a) * r * (sz || 1)]);
    }
    return out;
  }
  function flatMat(color, po, extra) {
    var o = { rough: .96 };
    if (extra) for (var k in extra) o[k] = extra[k];
    if (po) o.polyOffset = po;
    return M.mat(color, o);
  }
  function flatShape(parent, pts, y, material) {
    var shape = new T.Shape();
    pts.forEach(function (p, i) { if (i) shape.lineTo(p[0], -p[1]); else shape.moveTo(p[0], -p[1]); });
    var m = new T.Mesh(new T.ShapeGeometry(shape), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y;
    m.receiveShadow = true; m.castShadow = false;
    parent.add(m);
    return m;
  }
  function flatPath(parent, ctrl, halfW, y, color, closed, n, po) {
    var pts = closed ? ctrl : curveOpen(ctrl, n);
    M.ribbon(parent, pts, halfW, y, null, { material: flatMat(color, po || [-2, -2]), closed: !!closed });
    return pts;
  }
  function segDist(x, z, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    var t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
  }
  function distToPaths(x, z) {
    var m = 1e9;
    for (var i = 0; i < PATHS.length; i++) {
      var p = PATHS[i];
      for (var j = 0; j + 1 < p.pts.length; j++) {
        var d = segDist(x, z, p.pts[j][0], p.pts[j][1], p.pts[j + 1][0], p.pts[j + 1][1]) - p.half;
        if (d < m) m = d;
      }
    }
    return m;
  }

  // ── 4. 지붕 텍스처 (기와 · 초가) ────────────────────────────────────────────────────────
  function tileTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#3d4854'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRnd(5918);
    // 세로 기와 골 — 16px 마다 도드라진 수키와 줄
    for (var x = 0; x < 256; x += 16) {
      g.fillStyle = 'rgba(20,26,34,0.75)'; g.fillRect(x, 0, 5, 256);
      g.fillStyle = 'rgba(120,140,160,0.55)'; g.fillRect(x + 5, 0, 4, 256);
      g.fillStyle = 'rgba(70,84,98,0.55)'; g.fillRect(x + 9, 0, 7, 256);
    }
    // 가로 암키와 줄 — 28px 마다 이음 자국
    for (var y = 0; y < 256; y += 28) {
      g.fillStyle = 'rgba(16,22,30,0.55)'; g.fillRect(0, y, 256, 4);
      g.fillStyle = 'rgba(140,158,176,0.30)'; g.fillRect(0, y + 4, 256, 2);
    }
    for (var k = 0; k < 90; k++) {
      var px = Math.floor(rnd() * 256), py = Math.floor(rnd() * 256);
      g.fillStyle = rnd() < .5 ? 'rgba(190,205,220,0.10)' : 'rgba(10,14,20,0.12)';
      g.fillRect(px, py, 3 + Math.floor(rnd() * 6), 2);
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function thatchTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#c9a65b'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRnd(5919);
    for (var i = 0; i < 520; i++) {
      var x = rnd() * 256, y0 = rnd() * 256, len = 20 + rnd() * 60;
      g.strokeStyle = rnd() < .5 ? 'rgba(120,88,30,0.35)' : 'rgba(236,212,150,0.42)';
      g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (rnd() - .5) * 5, y0 + len); g.stroke();
    }
    for (var y = 0; y < 256; y += 42) {
      g.fillStyle = 'rgba(98,70,22,0.35)'; g.fillRect(0, y, 256, 3);
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // ── 5. 기와 지붕(곡선 처마) · 초가 지붕(우진각) 지오메트리 ────────────────────────────
  function roofTileGeo() {
    var HW = 4.75, HD = 3.35, RIDGE = 1.95, DROP = 1.82, LIFT = 0.46, NU = 5, NV = 6;
    var pos = [], uv = [], idx = [];
    function push(s, u, v) {
      var x = s * HW * u, z = v * HD;
      var y = RIDGE * (1 - Math.pow(u, 0.82)) + LIFT * Math.pow(u, 3) * Math.pow(Math.abs(v), 4);
      pos.push(x, y, z); uv.push(u * 3.0, (v * 0.5 + 0.5) * 2.6);
    }
    [1, -1].forEach(function (s) {
      var base = pos.length / 3;
      for (var iu = 0; iu <= NU; iu++) for (var iv = 0; iv <= NV; iv++) push(s, iu / NU, iv / NV * 2 - 1);
      for (var iu2 = 0; iu2 < NU; iu2++) for (var iv2 = 0; iv2 < NV; iv2++) {
        var a = base + iu2 * (NV + 1) + iv2, b = a + (NV + 1), c = a + 1, d = b + 1;
        if (s > 0) { idx.push(a, c, b, b, c, d); } else { idx.push(a, b, c, b, d, c); }
      }
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function roofThatchGeo() {
    var HW = 4.35, HD = 3.25, RIDGE = 1.72, RL = 1.45, LIFT = 0.14;
    var A = [-HW, LIFT, -HD], B = [HW, LIFT, -HD], C = [HW, LIFT, HD], D = [-HW, LIFT, HD];
    var R0 = [0, RIDGE, -RL], R1 = [0, RIDGE, RL];
    var pos = [], uv = [];
    function tri(p, q, r) { [p, q, r].forEach(function (v) { pos.push(v[0], v[1], v[2]); uv.push((v[0] + v[2]) * 0.22, (v[1] + v[2]) * 0.22); }); }
    function quad(p, q, r, s) { tri(p, q, r); tri(p, r, s); }
    quad(A, D, R1, R0);       // 왼쪽 경사
    quad(B, R0, R1, C);       // 오른쪽 경사
    tri(D, C, R1);            // 앞쪽 휩
    tri(B, A, R0);            // 뒤쪽 휩
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return geo;
  }
  function instRoofs(zone, geo, mat, list) {
    if (!list.length) return null;
    var m = new T.InstancedMesh(geo, mat, list.length);
    var q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(), mm = new T.Matrix4();
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      e.set(0, it.ry || 0, 0); q.setFromEuler(e);
      v.set(it.x, it.y, it.z); s.set(it.s, it.s, it.s);
      mm.compose(v, q, s); m.setMatrixAt(i, mm);
    }
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = true; m.receiveShadow = true;
    zone.add(m);
    return m;
  }

  // ── 6. 한옥 한 채 (기와집 / 초가집) — 로컬 +Z 가 현관(마당) ───────────────────────────
  var WOOD = 0x7c5230, WOOD_D = 0x5f3d22, STONE_W = 0xd5cab6, CAP_D = 0x3f4a56;
  var TILE_WALLS = [0xf3ead4, 0xf0e5cc, 0xf6eedb, 0xeee2c4, 0xf2e8d2];
  var THATCH_WALLS = [0xead9b6, 0xe7d3ab, 0xeedebf, 0xe4cfa4];
  var TILE_BODY = [0x7a4f2e, 0x80552f, 0x6f4728, 0x85603a];

  function houseWalls(g, k, halfW, frontZ, gateHalf) {
    // 돌담 마당 — 앞 돌담(문간 2쪽) + 좌우 돌담 + 기와 담장 머리
    var W = halfW;
    var fa = gateHalf, segW = W - fa;
    for (var s = -1; s <= 1; s += 2) {
      var cx = s * (fa + segW / 2);
      box(g, segW, .74, .4, STONE_W, cx, .37, frontZ);
      box(g, segW + .1, .14, .56, CAP_D, cx, .81, frontZ);
      box(g, .4, .68, 4.25, STONE_W, s * W, .34, frontZ - 2.13);
      box(g, .58, .13, 4.3, CAP_D, s * W, .75, frontZ - 2.13);
    }
    // 문간 기둥 (나무)
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      box(g, .2, 1.5, .2, WOOD, s2 * fa, .75, frontZ);
      box(g, .46, .12, .56, CAP_D, s2 * fa, 1.54, frontZ);
    }
  }

  function hanokHouse(g, k, H) {
    var thatch = H.thatch;
    if (!thatch) {
      var plaster = TILE_WALLS[k % 5], woodC = TILE_BODY[k % 4];
      var W = 6.6, D = 4.4, BASE = 0.42, WH = 2.4, top = BASE + WH;      // top 2.82
      box(g, 7.4, BASE, 5.0, 0xd8d0bf, 0, BASE / 2, 0);                    // 돌 기단
      box(g, 2.0, .2, 1.0, 0xe6dfd0, 0, .1, 3.05);                          // 현관 섬돌
      box(g, W, WH, D, plaster, 0, BASE + WH / 2, 0);                       // 회벽
      // 기둥 4 + 창방(들보)
      for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2)
        box(g, .28, WH + .16, .28, woodC, sx * W / 2, BASE + WH / 2 + .04, sz * D / 2);
      box(g, W + .5, .26, .28, woodC, 0, top - .05, D / 2);
      box(g, W + .5, .26, .28, woodC, 0, top - .05, -D / 2);
      for (var s3 = -1; s3 <= 1; s3 += 2) box(g, .28, .26, D + .5, woodC, s3 * W / 2, top - .05, 0);
      // 현관 문틀 · 문 · 창살
      box(g, .22, 2.25, .18, woodC, -.68, BASE + 1.12, D / 2 + .04);
      box(g, .22, 2.25, .18, woodC, .68, BASE + 1.12, D / 2 + .04);
      box(g, 1.9, .24, .2, woodC, 0, BASE + 2.2, D / 2 + .04);
      box(g, 1.12, 2.02, .1, WOOD_D, 0, BASE + 1.01, D / 2 + .05, { shadow: false });
      box(g, .62, .86, .04, 0xf7ecc9, 0, BASE + 1.55, D / 2 + .11, { shadow: false });
      for (var b = -1; b <= 1; b++) box(g, .045, .86, .05, WOOD_D, b * .2, BASE + 1.55, D / 2 + .13, { shadow: false });
      box(g, .62, .045, .05, WOOD_D, 0, BASE + 1.55, D / 2 + .13, { shadow: false });
      // 앞 창문 좌우 — 창살 창
      for (var s4 = -1; s4 <= 1; s4 += 2) {
        box(g, 1.56, 1.14, .12, 0xf8f2e3, s4 * 2.02, BASE + 1.42, D / 2 + .03);
        box(g, 1.24, .84, .05, 0xfbf0cd, s4 * 2.02, BASE + 1.42, D / 2 + .09, { shadow: false });
        for (var q = -1; q <= 1; q++) box(g, .05, .84, .05, woodC, s4 * 2.02 + q * .3, BASE + 1.42, D / 2 + .12, { shadow: false });
        box(g, 1.24, .05, .05, woodC, s4 * 2.02, BASE + 1.42, D / 2 + .12, { shadow: false });
      }
      // 옆 창문
      for (var s5 = -1; s5 <= 1; s5 += 2) {
        box(g, .1, .84, 1.3, 0xf8f2e3, s5 * (W / 2 + .02), BASE + 1.45, -.3);
        box(g, .05, .62, 1.0, 0xfbf0cd, s5 * (W / 2 + .07), BASE + 1.45, -.3, { shadow: false });
        box(g, .05, .62, .05, woodC, s5 * (W / 2 + .1), BASE + 1.45, -.3, { shadow: false });
        box(g, .05, .05, 1.0, woodC, s5 * (W / 2 + .1), BASE + 1.45, -.3, { shadow: false });
      }
      // 박공벽(삼각 프리즘) — 회벽 + 나무 들보
      var gs = new T.Shape(); gs.moveTo(-W / 2, 0); gs.lineTo(W / 2, 0); gs.lineTo(0, 1.82); gs.closePath();
      var gable = new T.Mesh(new T.ExtrudeGeometry(gs, { depth: D, bevelEnabled: false }), M.mat(plaster, { rough: .92 }));
      gable.position.set(0, top, -D / 2); gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
      box(g, .22, .22, D + .14, woodC, 0, top + .06, 0);
      houseWalls(g, k, 4.25, 3.95, .85);
      return { kind: 'tile', y: top + .02, s: 0.94 + (k % 4) * 0.03 };
    }
    // ── 초가집 — 흙벽 + 우진각 볏짚 지붕 ──
    var mud = THATCH_WALLS[k % 4], wc = 0x6b4526;
    var W2 = 6.0, D2 = 4.0, B2 = 0.34, WH2 = 2.05, top2 = B2 + WH2;
    box(g, 6.8, B2, 4.6, 0xcfc3ab, 0, B2 / 2, 0);
    box(g, 1.9, .18, 1.0, 0xded4bf, 0, .09, 2.85);
    box(g, W2, WH2, D2, mud, 0, B2 + WH2 / 2, 0);
    // 나무 기둥 4 + 들보
    for (var ax = -1; ax <= 1; ax += 2) for (var az = -1; az <= 1; az += 2)
      box(g, .24, WH2 + .1, .24, wc, ax * W2 / 2, B2 + WH2 / 2, az * D2 / 2);
    box(g, W2 + .4, .22, .24, wc, 0, top2 - .04, D2 / 2);
    box(g, W2 + .4, .22, .24, wc, 0, top2 - .04, -D2 / 2);
    // 문 + 창 (작은 나무 울타리 창)
    box(g, .18, 1.95, .16, wc, -.58, B2 + 1.0, D2 / 2 + .04);
    box(g, .18, 1.95, .16, wc, .58, B2 + 1.0, D2 / 2 + .04);
    box(g, 1.4, .2, .18, wc, 0, B2 + 1.95, D2 / 2 + .04);
    box(g, .96, 1.78, .1, WOOD_D, 0, B2 + .9, D2 / 2 + .05, { shadow: false });
    box(g, 1.1, .8, .06, 0xf6e8c1, 2.0, B2 + 1.25, D2 / 2 + .06, { shadow: false });
    box(g, .06, .8, .06, wc, 2.0, B2 + 1.25, D2 / 2 + .1, { shadow: false });
    box(g, 1.1, .06, .06, wc, 2.0, B2 + 1.25, D2 / 2 + .1, { shadow: false });
    box(g, 1.1, .8, .06, 0xf6e8c1, -2.0, B2 + 1.25, D2 / 2 + .06, { shadow: false });
    box(g, .06, .8, .06, wc, -2.0, B2 + 1.25, D2 / 2 + .1, { shadow: false });
    box(g, 1.1, .06, .06, wc, -2.0, B2 + 1.25, D2 / 2 + .1, { shadow: false });
    // 초가 박공 채운 벽(작은 삼각)
    var gs2 = new T.Shape(); gs2.moveTo(-W2 / 2, 0); gs2.lineTo(W2 / 2, 0); gs2.lineTo(0, 1.15); gs2.closePath();
    var gb2 = new T.Mesh(new T.ExtrudeGeometry(gs2, { depth: D2, bevelEnabled: false }), M.mat(mud, { rough: .95 }));
    gb2.position.set(0, top2, -D2 / 2); gb2.castShadow = true; gb2.receiveShadow = true; g.add(gb2);
    // 볏짚 용마루 덮개
    box(g, .62, .42, 3.35, 0xb08e48, 0, top2 + 1.56, 0);
    sph(g, .34, 0xa9863f, 0, top2 + 1.62, 1.68, { wseg: 6, hseg: 4 });
    sph(g, .34, 0xa9863f, 0, top2 + 1.62, -1.68, { wseg: 6, hseg: 4 });
    houseWalls(g, k, 4.2, 3.9, .82);
    return { kind: 'thatch', y: top2 - .06, s: 0.95 + (k % 4) * 0.03 };
  }

  // ── 7. 연꽃 연못 ───────────────────────────────────────────────────────────────────────
  function buildPond(zone, i, px, pz, r) {
    var pts = blobLoop(px, pz, r, 44, 31 + i * 7, .06);
    flatShape(zone, pts, .166, flatMat(0x5fc6ee, [-3, -3], { rough: .12, metal: .16 }));
    M.ribbon(zone, pts, .8, .2, null, { material: flatMat(0xb3a88f, [-2, -2]), closed: true });
    M.ribbon(zone, pts.map(function (p) { return [px + (p[0] - px) * .66, pz + (p[1] - pz) * .66]; }), .14, .178, null, { material: flatMat(0xd9f6ff, [-4, -4]), closed: true });
    var rnd = seededRnd(700 + i * 13);
    // 연잎 14장 + 연꽃 6송이
    for (var k = 0; k < 14; k++) {
      var a = rnd() * tau, rr = Math.sqrt(rnd()) * (r - 1.6);
      var x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr;
      cyl(zone, .62 + rnd() * .25, .62 + rnd() * .25, .04, k % 3 ? 0x4f9c52 : 0x5fb060, x, .185, z, { seg: 9, shadow: false });
      if (k % 5 === 0) {
        cyl(zone, .05, .05, .34, 0x4f8f48, x, .33, z, { seg: 5, shadow: false });
        sph(zone, .2, k % 2 ? 0xff9dc6 : 0xffc0dc, x, .54, z, { wseg: 6, hseg: 4, shadow: false });
        sph(zone, .09, 0xffe27a, x, .66, z, { wseg: 5, hseg: 4, shadow: false });
      }
    }
    // 물가 바위 몇 개
    for (var q = 0; q < 5; q++) {
      var aa = rnd() * tau;
      sph(zone, .55 + rnd() * .5, 0x9aa0a6, px + Math.cos(aa) * (r + .7), .28, pz + Math.sin(aa) * (r + .7), { wseg: 6, hseg: 4 });
    }
  }

  // ── 8. 팔각 정자 ──────────────────────────────────────────────────────────────────────
  function buildPavilion(zone, px, pz, r) {
    cyl(zone, r + .7, r + .95, .34, 0xd9d0be, px, .17, pz, { seg: 8 });
    cyl(zone, r - .15, r - .15, .14, 0xc9a26c, px, .42, pz, { seg: 8 });
    for (var i = 0; i < 8; i++) {
      var a = i * tau / 8 + Math.PI / 8;
      var qx = px + Math.sin(a) * (r - .45), qz = pz + Math.cos(a) * (r - .45);
      cyl(zone, .17, .2, 2.7, 0x8a4f2c, qx, 1.85, qz, { seg: 6 });
      if (i % 8 !== 3 && i % 8 !== 4) {
        var a2 = (i + 1) * tau / 8 + Math.PI / 8;
        var rx = px + Math.sin(a2) * (r - .45), rz = pz + Math.cos(a2) * (r - .45);
        var mx = (qx + rx) / 2, mz = (qz + rz) / 2, L = Math.hypot(rx - qx, rz - qz);
        box(zone, .09, .1, L * .96, 0x7a4a2a, mx, 1.15, mz, { ry: Math.atan2(rx - qx, rz - qz), shadow: false });
        box(zone, .07, .08, L * .96, 0x7a4a2a, mx, .68, mz, { ry: Math.atan2(rx - qx, rz - qz), shadow: false });
      }
    }
    // 팔각 이층 기와 지붕 + 금빛 꼭지
    cyl(zone, r * .3, r + 1.05, 2.1, 0x36404c, px, 4.15, pz, { seg: 8 });
    cyl(zone, .05, r * .72, 1.25, 0x3d4854, px, 5.55, pz, { seg: 8 });
    sph(zone, .3, 0xf3c24e, px, 6.3, pz, { wseg: 7, hseg: 5 });
    cyl(zone, .5, .62, .35, 0x2f3944, px, 3.2, pz, { seg: 8 });
  }

  // ── 9. 저잣거리 — 초가/기와 상가 6칸 + 차고·수리소·은행·충전 ───────────────────────────
  var STALL_NAMES = ['한옥 장비', '댓돌 건축', '소반 가구', '마을 마트', '찻집 카페', '해님 충전소'];
  var STALL_COLS = [0xf0c76a, 0xe99a7a, 0x9db8e8, 0x93d2cf, 0xeaa6c1, 0xc6a4e0];
  function buildMarket(zone, m) {
    var K = HK.MARKETS[m];
    var dx = K[2] ? 0 : 1, dz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    // 골목 돌길
    var a = [K[0] - dx * 30, K[1] - dz * 30], b = [K[0] + dx * 30, K[1] + dz * 30];
    PATHS.push({ pts: [a, b], half: 2.0 });
    M.ribbon(zone, [a, b], 2.05, .166, null, { material: flatMat(PATH_COL, [-2, -2]) });
    M.ribbon(zone, [a, b], .24, .172, null, { material: flatMat(0xc2ad86, [-4, -4]) });
    var ryStall = Math.atan2(-px, -pz);    // 상가 정면(-perp 쪽 = 골목)을 본다
    for (var s = 0; s < 6; s++) {
      var st = HK.shopStall(m, s), col = STALL_COLS[s];
      var g = group(zone, st[0], 0, st[1], ryStall);
      box(g, 4.2, .2, 3.5, 0xe3d9c4, 0, .1, 0);
      // 기둥 4 + 진열대 + 물건
      for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2)
        box(g, .16, 2.3, .16, WOOD, sx * 1.9, 1.25, sz * 1.5);
      box(g, 3.5, .85, .95, 0xa97745, 0, .62, 1.15);
      for (var q = -1; q <= 1; q++) sph(g, .26, [0xffd166, 0xff8fa3, 0x8fd0e6][(q + 3) % 3], q * .95, 1.27, 1.15, { wseg: 6, hseg: 4, shadow: false });
      box(g, 3.3, .08, .8, col, 0, 1.3, -1.25, { shadow: false });
      // 볏짚 차양 지붕
      box(g, 4.9, .2, 4.1, 0xc9a65b, 0, 2.72, 0, { rx: .06 });
      box(g, 4.9, .2, 4.1, 0xb5944c, 0, 3.02, 0, { rx: -.28 });
      box(g, .5, .26, 3.7, 0xa9863f, 0, 3.22, 0);
      // 차양 앞 가리개 천
      box(g, 3.9, .5, .06, col, 0, 2.35, 1.72, { shadow: false });
    }
    // 시설 4 — 차고 · 수리소 · 은행 · 충전
    var F_NAMES = ['차고', '수리소', '은행', '충전'], F_COLS = [0x5c7a9e, 0x8b6f52, 0xc9a86a, 0x4f9bc9];
    var ryKiosk = Math.atan2(px, pz);   // 시설 정면(+perp = 골목)을 본다
    for (var f = 0; f < 4; f++) {
      var fb = HK.facilityBody(m, f);
      var kg = group(zone, fb[0], 0, fb[1], ryKiosk);
      if (f === 3) {
        cyl(kg, 1.3, 1.45, .26, 0xdcd3c0, 0, .13, 0, { seg: 16 });
        cyl(kg, .34, .42, 2.4, 0xf1eadb, 0, 1.4, 0, { seg: 10 });
        sph(kg, .34, 0x5fd6ff, 0, 2.76, 0, { wseg: 10, hseg: 7, material: M.mat(0x6fd8ff, { emissive: 0x2aa9e0, emissiveIntensity: 1.1, rough: .35 }) });
        box(kg, 1.5, .14, 2.4, 0x3d8fd6, 0, 2.95, 0, { shadow: false });
      } else {
        box(kg, 4.6, .24, 3.6, 0xdcd3c0, 0, .12, 0);
        box(kg, 4.0, 1.95, 3.0, [0xdbe3ea, 0xe6dfd0, 0xf3eee2][f], 0, 1.22, 0);
        for (var s6 = -1; s6 <= 1; s6 += 2) box(kg, .2, 2.0, .2, WOOD, s6 * 1.95, 1.25, 1.45);
        box(kg, 4.4, .22, 3.4, 0x36404c, 0, 2.32, 0, { rx: .05 });
        box(kg, 4.4, .22, 3.4, 0x3d4854, 0, 2.62, -.25, { rx: -.3 });
        box(kg, 2.2, .5, .1, F_COLS[f], 0, 2.05, 1.55, { shadow: false });
        box(kg, 4.1, .52, .8, F_COLS[f], 0, 1.02, 1.78, { rz: 0, rx: .26, shadow: false });
        if (f === 0) { box(kg, 1.3, 1.0, 1.7, 0x8fa9c4, 0, .7, .4); }
        if (f === 1) { for (var t2 = 0; t2 < 3; t2++) cyl(kg, .16, .16, .6, 0x7b8794, -.9 + t2 * .5, .3, 1.5, { seg: 6 }); }
        if (f === 2) { box(kg, 1.6, 1.1, .12, 0x86c5d8, 0, 1.5, 1.52, { shadow: false }); }
      }
    }
    // 저잣거리 간판
    var sx0 = K[0] + dx * 25.8 + px * 2.6, sz0 = K[1] + dz * 25.8 + pz * 2.6;
    cyl(zone, .14, .17, 3.4, WOOD, sx0 - px * 1.7, 1.7, sz0 - pz * 1.7, { seg: 6 });
    cyl(zone, .14, .17, 3.4, WOOD, sx0 + px * 1.7, 1.7, sz0 + pz * 1.7, { seg: 6 });
    M.textPlane(zone, ['🏯 ' + ['서편', '동편', '강변'][m % 3] + ' 한옥 장터'], 6.2, sx0, 3.15, sz0, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: Math.atan2(-dx, -dz) });
  }

  // ── 10. 아치형 나무 다리 ──────────────────────────────────────────────────────────────
  function buildBridge(zone, b) {
    var bd = HK.BRIDGES[b], x0 = bd[0], z0 = bd[1], x1 = bd[2], z1 = bd[3], arch = bd[4], hw = bd[5], name = bd[6];
    var ax = x1 - x0, az = z1 - z0, L = Math.hypot(ax, az), yaw = Math.atan2(ax, az);
    var N = 18;
    var ply = [0xa97745, 0x9b6c3e];
    for (var i = 0; i < N; i++) {
      var u0 = i / N, u1 = (i + 1) / N;
      var p0 = HK.bridgePoint(b, u0), p1 = HK.bridgePoint(b, u1);
      var mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2, my = (p0[1] + p1[1]) / 2;
      var segL = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + .02;
      var pitch = Math.atan2(p1[1] - p0[1], Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
      var g = group(zone, mx, my, mz, yaw);
      box(g, hw * 2, .2, segL, ply[i % 2], 0, -.1, 0, { rx: -pitch });
      // 양쪽 장선(아치형 들보)
      for (var s = -1; s <= 1; s += 2) {
        box(g, .3, .5, segL, 0x7a4f2c, s * (hw - .15), -.32, 0, { rx: -pitch });
        // 난간 기둥 + 손잡이
        box(g, .17, 1.1, .17, 0x8a5a34, s * (hw - .16), .55, -segL / 2 + .12);
        box(g, .2, .14, segL, 0x9a6a3c, s * (hw - .16), 1.06, 0, { rx: -pitch, shadow: false });
        box(g, .13, .1, segL, 0x8a5a34, s * (hw - .16), .62, 0, { rx: -pitch, shadow: false });
      }
    }
    // 끝 기둥(난간 마무리) + 등불
    var uL = HK.bridgePoint(b, 0), uR = HK.bridgePoint(b, 1);
    for (var e = 0; e < 2; e++) {
      var pp = e ? uR : uL;
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        var lx = pp[0] + Math.cos(yaw) * s2 * (hw - .16), lz = pp[2] - Math.sin(yaw) * s2 * (hw - .16);
        box(zone, .3, 2.5, .3, 0x7a4f2c, lx, pp[1] + 1.2, lz);
        box(zone, .5, .16, .5, 0x36404c, lx, pp[1] + 2.5, lz);
        sph(zone, .26, 0xffe08a, lx, pp[1] + 2.72, lz, { wseg: 8, hseg: 6, material: M.mat(0xffe08a, { emissive: 0xffb347, emissiveIntensity: .9, rough: .4 }) });
      }
    }
    // 다리 중간 기둥(물속 교각) — 1/3 · 2/3 지점
    var piers = b === 0 ? [0.28, 0.72] : [0.3, 0.7];
    for (var q = 0; q < piers.length; q++) {
      var uq = piers[q], pq = HK.bridgePoint(b, uq), bottom = pq[1] - .55;
      box(zone, hw * 2 - .6, bottom + .3, 1.5, 0x9a8f7c, pq[0], (bottom + .3) / 2 - .2, pq[2], { ry: yaw });
      box(zone, hw * 2 - .3, .3, 1.9, 0xc2b8a2, pq[0], bottom - .05, pq[2], { ry: yaw });
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        var bxp = pq[0] + Math.cos(yaw) * s3 * (hw - .5), bzp = pq[2] - Math.sin(yaw) * s3 * (hw - .5);
        cyl(zone, .45, .6, bottom + 1.4, 0x8a8172, bxp, (bottom + 1.4) / 2 - .1, bzp, { seg: 8 });
      }
    }
    // 다리 끝 받침 + 표지판
    for (var e2 = 0; e2 < 2; e2++) {
      var ue = e2 ? 1 : 0, pe = HK.bridgePoint(b, ue);
      box(zone, hw * 2 + 1.2, .5, 2.6, 0xc9bfa9, pe[0] + (e2 ? ax : -ax) / L * 1.0, .22, pe[2] + (e2 ? az : -az) / L * 1.0, { ry: yaw });
      var sgx = pe[0] + (e2 ? ax : -ax) / L * 4.4 + Math.cos(yaw) * (hw + 1.3), sgz = pe[2] + (e2 ? az : -az) / L * 4.4 - Math.sin(yaw) * (hw + 1.3);
      cyl(zone, .12, .15, 3.1, WOOD, sgx - Math.cos(yaw) * 1.4, 1.55, sgz + Math.sin(yaw) * 1.4, { seg: 6 });
      cyl(zone, .12, .15, 3.1, WOOD, sgx + Math.cos(yaw) * 1.4, 1.55, sgz - Math.sin(yaw) * 1.4, { seg: 6 });
      M.textPlane(zone, ['🌉 ' + name], 4.6, sgx, 2.85, sgz, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: yaw + (e2 ? Math.PI : 0) });
    }
  }

  // ── 11. 물레방아 · 나루터 ─────────────────────────────────────────────────────────────
  function buildMill(zone) {
    var mx = HK.MILL[0], mz = HK.MILL[1];
    // 방앗간 오두막 (초가)
    box(zone, 3.6, .35, 3.2, 0xcfc3ab, mx, .175, mz);
    box(zone, 3.0, 1.9, 2.6, 0xe9d8b2, mx, 1.28, mz);
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2)
      box(zone, .18, 2.0, .18, WOOD, mx + sx * 1.45, 1.3, mz + sz * 1.25);
    box(zone, 3.9, .22, 3.4, 0xc9a65b, mx, 2.35, mz, { rx: .12 });
    box(zone, 3.9, .22, 3.4, 0xb5944c, mx, 2.66, mz - .3, { rx: -.32 });
    box(zone, .02, .8, 1.0, 0xf6e8c1, mx + 1.52, 1.4, mz, { shadow: false });
    // 물레바퀴 — 물가(남쪽)에 세운 나무 바퀴 (수면에 반쯤 잠김)
    var wx = mx - 3.4, wz = mz - 13.0;
    var wheel = new T.Mesh(new T.TorusGeometry(1.62, .17, 6, 20), M.mat(0x6f4a2a, { rough: .9 }));
    wheel.position.set(wx, 1.35, wz); wheel.rotation.y = Math.PI / 2; wheel.castShadow = true; zone.add(wheel);
    for (var i = 0; i < 8; i++) {
      var a = i * tau / 8;
      box(zone, .13, 3.1, .13, 0x8a5f36, wx, 1.35, wz, { rx: a });
      box(zone, .5, .9, .09, 0x9a6a3c, wx + Math.sin(a) * .85, 1.35 + Math.cos(a) * .85, wz + Math.sin(a) * 0, { rx: 0, rz: 0 });
      // 물받이 통 8개 — 바퀴 둘레
      var px = wx, py = 1.35 + Math.cos(a) * 1.62, pz2 = wz + Math.sin(a) * 1.62;
      box(zone, .62, .2, .34, 0x7a4f2c, px, py, pz2, { rx: -a });
    }
    cyl(zone, .16, .16, 4.4, 0x6f4a2a, wx, 1.35, wz, { rz: Math.PI / 2, seg: 7 });
    // 물길 목조 도랑
    box(zone, 1.0, .24, 8.5, 0x9a6a3c, wx, 1.25, wz + 5.6);
    for (var p = 0; p < 3; p++) cyl(zone, .16, .18, 2.4, 0x7a4f2c, wx - .4 + p * .4, 1.15, wz + 2.2 + p * 2.6, { seg: 6 });
  }
  function buildDock(zone) {
    var a = HK.DOCK[0], b = HK.DOCK[1];
    var dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    var mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    box(zone, 2.0, .16, L, 0xb98755, mx, .34, mz, { ry: ry });
    for (var i = 0; i <= 6; i++) {
      var t = i / 6 - .5;
      box(zone, 2.08, .05, .14, 0x8f6338, mx + Math.sin(ry) * L * t, .43, mz + Math.cos(ry) * L * t, { ry: ry, shadow: false });
    }
    for (var e of [-.46, .46]) for (var s of [-.46, .46]) {
      cyl(zone, .13, .15, 1.0, 0x7d5735, mx + Math.sin(ry) * L * e + Math.cos(ry) * 2.0 * s, .5, mz + Math.cos(ry) * L * e - Math.sin(ry) * 2.0 * s, { seg: 6 });
    }
    // 나룻배 — 작은 목선 한 척 (다리 동쪽에 정박)
    var bx = a[0] + 3.0, bz = a[1] - 7.5;
    var hull = new T.Mesh(new T.SphereGeometry(1, 10, 6), M.mat(0x8a5a34, { rough: .9 }));
    hull.scale.set(.85, .34, 1.9); hull.position.set(bx, .26, bz); hull.castShadow = true; zone.add(hull);
    box(zone, .9, .1, .8, 0xb98755, bx, .56, bz - .3, { shadow: false });
    box(zone, .9, .09, .5, 0xb98755, bx, .56, bz + .9, { shadow: false });
    box(zone, .12, .5, .12, 0x7a4f2c, bx, .75, bz - 1.0);
    // 나루터 안내판
    cyl(zone, .12, .15, 2.8, WOOD, a[0] + 2.0, 1.4, a[1] + 1.2, { seg: 6 });
    M.textPlane(zone, ['⛵ 나루터'], 2.8, a[0] + 2.0, 2.5, a[1] + 1.2, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: 0.2 });
  }

  // ── 12. 나무 · 대나무 ─────────────────────────────────────────────────────────────────
  function parkTree(g, x, z, s, kind, seed) {
    cyl(g, .2 * s, .32 * s, 1.9 * s, 0x7a5638, x, .95 * s, z, { seg: 6 });
    if (kind === 1) {
      cone(g, 1.65 * s, 2.7 * s, 0x3c7d49, x, 2.55 * s, z, { seg: 7 });
      cone(g, 1.25 * s, 2.2 * s, 0x4a8f52, x, 3.85 * s, z, { seg: 7 });
      cone(g, .85 * s, 1.7 * s, 0x5a9f5c, x, 5.0 * s, z, { seg: 7 });
      return;
    }
    var pal = kind === 2 ? [0xffb7d3, 0xff9fc4, 0xffd0e2]
      : kind === 3 ? [0xf3a44c, 0xe8863a, 0xf8bd5e]
      : [0x5fae5a, 0x74bf68, 0x4f9c52];
    var big = sph(g, 1.62 * s, pal[0], x, 3.1 * s, z, { wseg: 7, hseg: 5 });
    big.scale.y = 1.05;
    var a1 = (seed || 0) * .71, a2 = a1 + 2.3;
    var s1 = sph(g, 1.08 * s, pal[1], x + Math.sin(a1) * .95 * s, 3.55 * s, z + Math.cos(a1) * .95 * s, { wseg: 6, hseg: 4 });
    s1.scale.y = .92;
    var s2 = sph(g, .86 * s, pal[2], x + Math.sin(a2) * 1.0 * s, 2.55 * s, z + Math.cos(a2) * 1.0 * s, { wseg: 6, hseg: 4 });
    s2.scale.y = .9;
    if (kind === 2) {
      sph(g, .26 * s, 0xffe6f0, x - Math.sin(a1) * 1.5 * s, 4.25 * s, z - Math.cos(a1) * 1.5 * s, { wseg: 5, hseg: 4, shadow: false });
      sph(g, .22 * s, 0xfff2f8, x + Math.sin(a2) * 1.55 * s, 4.05 * s, z + Math.cos(a2) * 1.55 * s, { wseg: 5, hseg: 4, shadow: false });
    }
  }
  function bambooClump(g, x, z, s, seed) {
    var rnd = seededRnd(seed);
    for (var i = 0; i < 9; i++) {
      var a = rnd() * tau, r = rnd() * 1.3;
      var bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, h = (4.2 + rnd() * 1.8) * s;
      cyl(g, .07 * s, .1 * s, h, i % 2 ? 0x6aa84f : 0x7ab655, bx, h / 2, bz, { seg: 5 });
      sph(g, .62 * s, i % 2 ? 0x8fc46a : 0x7bb661, bx + (rnd() - .5) * .5, h + .1, bz + (rnd() - .5) * .5, { wseg: 6, hseg: 4 });
      sph(g, .42 * s, 0x9ccf74, bx + (rnd() - .5) * .9, h - .7, bz + (rnd() - .5) * .9, { wseg: 5, hseg: 4, shadow: false });
    }
  }
  function flowerBedAt(g, x, z, rx, rz, seed, cols) {
    flatShape(g, blobLoop(x, z, 1, 20, seed, .05, rx, rz), .158, flatMat(0x6e5539, [-2, -2], { rough: 1 }));
    var fg = M.flowers(g, x, z, Math.min(rx, rz) * .70 / 2.6, Math.max(10, Math.round(rx * rz * 1.25)),
      cols || [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff], seed);
    fg.position.y = .16; fg.scale.setScalar(2.4);
  }

  // ── 13. 마을 짓기 ─────────────────────────────────────────────────────────────────────
  function build() {
    if (HK.built) return HK.group;
    HK.built = true;
    PATHS.length = 0;
    var zone = group(M.far, 0, 0, 0, 0);
    HK.group = zone;

    // (1) 마을 골목길 + 연결 길
    for (var h = 0; h < HK.HAMLETS.length; h++) {
      var H = HK.HAMLETS[h], d = HK.laneDir(h);
      var a = [H[0] - d[0] * HK.LANE_HALF, H[1] - d[1] * HK.LANE_HALF];
      var b = [H[0] + d[0] * HK.LANE_HALF, H[1] + d[1] * HK.LANE_HALF];
      M.ribbon(zone, [a, b], 1.78, .166, null, { material: flatMat(PATH_COL, [-2, -2]) });
      M.ribbon(zone, [a, b], .2, .172, null, { material: flatMat(0xc2ad86, [-4, -4]) });
      PATHS.push({ pts: [a, b], half: 1.78 });
    }
    CONNECT.forEach(function (c) {
      var pts = flatPath(zone, c, 1.55, .164, PATH_COL, false, Math.max(14, c.length * 8), [-2, -2]);
      PATHS.push({ pts: pts, half: 1.55 });
    });

    // (2) 연못 · 정자 · 물레방아 · 나루터
    for (var p = 0; p < HK.PONDS.length; p++) buildPond(zone, p, HK.PONDS[p][0], HK.PONDS[p][1], HK.PONDS[p][2]);
    for (var v = 0; v < HK.PAVILIONS.length; v++) buildPavilion(zone, HK.PAVILIONS[v][0], HK.PAVILIONS[v][1], HK.PAVILIONS[v][2]);
    buildMill(zone); buildDock(zone);

    // (3) 저잣거리 3곳 — 서편 · 동편 · 강변
    for (var mk = 0; mk < HK.MARKETS.length; mk++) buildMarket(zone, mk);

    // (4) 아치형 나무 다리 2개
    buildBridge(zone, 0); buildBridge(zone, 1);

    // (5) 한옥 100채 — 지붕은 InstancedMesh(기와/초가)로 따로
    var tileList = [], thatchList = [];
    for (var k = 0; k < HK.COUNT; k++) {
      var hs = HK.house(k);
      var g = group(zone, hs.x, 0, hs.z, hs.ry);
      var rf = hanokHouse(g, k, hs);
      (rf.kind === 'tile' ? tileList : thatchList).push({ x: hs.x, y: rf.y, z: hs.z, ry: hs.ry, s: rf.s });
      // 마을 이름 간판 — 마을 첫 집(k%10===0) 옆
      if (k % HK.PER === 0) {
        var Hh = HK.HAMLETS[hs.hamlet], dd = HK.laneDir(hs.hamlet);
        var px2 = -dd[1], pz2 = dd[0];
        var sx = Hh[0] - dd[0] * (HK.LANE_HALF + 2.2) + px2 * 2.4, sz = Hh[1] - dd[1] * (HK.LANE_HALF + 2.2) + pz2 * 2.4;
        cyl(zone, .13, .16, 3.2, WOOD, sx - px2 * 1.5, 1.6, sz - pz2 * 1.5, { seg: 6 });
        cyl(zone, .13, .16, 3.2, WOOD, sx + px2 * 1.5, 1.6, sz + pz2 * 1.5, { seg: 6 });
        M.textPlane(zone, ['🏯 ' + Hh[3]], 4.4, sx, 2.95, sz, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 88, ry: Math.atan2(dd[0], dd[1]) });
      }
    }
    var tileMat = new T.MeshStandardMaterial({ color: 0xffffff, map: tileTexture(), roughness: .82, metalness: .05, side: T.DoubleSide });
    var thatchMat = new T.MeshStandardMaterial({ color: 0xffffff, map: thatchTexture(), roughness: .95, metalness: .0, side: T.DoubleSide });
    HK.roofTile = instRoofs(zone, roofTileGeo(), tileMat, tileList);
    HK.roofThatch = instRoofs(zone, roofThatchGeo(), thatchMat, thatchList);

    // (6) 강변 한옥 마을 입구 간판 (금융허브 남쪽 길목)
    cyl(zone, .16, .2, 3.8, WOOD, 892, 1.9, 735, { seg: 6 });
    cyl(zone, .16, .2, 3.8, WOOD, 899, 1.9, 743, { seg: 6 });
    M.textPlane(zone, ['🏯 한옥 강변 마을'], 6.4, 895.5, 3.6, 739, { color: '#fff6e2', bg: 'rgba(52,38,24,0.88)', px: 88, ry: -0.68 });

    // (7) 나무 심기 — 집·길·물·언덕·특수 시설을 피해 벚꽃·소나무·활엽수·단풍 + 대나무 군락
    var hills = M.buildHills ? M.buildHills() : [];
    var housePts = [];
    for (var hk = 0; hk < HK.COUNT; hk++) { var hh = HK.house(hk); housePts.push([hh.x, hh.z]); }
    function hillBlocked(x, z) {
      for (var q = 0; q < hills.length; q++) {
        var hl = hills[q], dx = x - hl.x, dz = z - hl.z, c = Math.cos(-hl.ang), s = Math.sin(-hl.ang);
        var lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.sqrt((lx / hl.R) * (lx / hl.R) + (lz / hl.r2) * (lz / hl.r2)) < 1.02) return true;
      }
      return false;
    }
    function freeForTree(x, z, m) {
      if (x < 782 || x > 1465 || z < 645 || z > 1232) return false;
      if (M.inWater(x, z, 3.4)) return false;
      if (hillBlocked(x, z)) return false;
      if (Math.hypot(x - 890, z - 590) < 154 || Math.hypot(x - 1200, z - 600) < 110) return false;
      if (x > 1018 && x < 1128 && z > 546 && z < 622) return false;
      for (var q = 0; q < housePts.length; q++) if (Math.hypot(x - housePts[q][0], z - housePts[q][1]) < 9.2 + m) return false;
      for (var q2 = 0; q2 < HK.PONDS.length; q2++) if (Math.hypot(x - HK.PONDS[q2][0], z - HK.PONDS[q2][1]) < HK.PONDS[q2][2] + 2.2 + m) return false;
      for (var q3 = 0; q3 < HK.PAVILIONS.length; q3++) if (Math.hypot(x - HK.PAVILIONS[q3][0], z - HK.PAVILIONS[q3][1]) < HK.PAVILIONS[q3][2] + 2.0 + m) return false;
      for (var mk = 0; mk < HK.MARKETS.length; mk++) {
        var KK = HK.MARKETS[mk], ddx = x - KK[0], ddz = z - KK[1];
        var along = KK[2] ? ddz : ddx, across = KK[2] ? ddx : ddz;
        if (Math.abs(along) < 32 + m && Math.abs(across) < 7.2 + m) return false;
      }
      for (var br = 0; br < HK.BRIDGES.length; br++) {
        var bd2 = HK.BRIDGES[br];
        if (segDist(x, z, bd2[0], bd2[1], bd2[2], bd2[3]) < 5.5 + m) return false;
      }
      if (Math.hypot(x - HK.MILL[0], z - HK.MILL[1]) < 10 + m) return false;
      if (segDist(x, z, HK.DOCK[0][0], HK.DOCK[0][1], HK.DOCK[1][0], HK.DOCK[1][1]) < 5 + m) return false;
      if (distToPaths(x, z) < 2.9 + m) return false;
      return true;
    }
    HK.freeForTree = freeForTree;
    var planted = [];
    function plantTree(x, z, s, kind, seed) {
      parkTree(zone, x, z, s, kind, seed); planted.push([x, z]);
    }
    // (7a) 강변 벚꽃길 — S자 강굽이 물가 바깥(모래 둑 밖 4~7m)을 따라 벚꽃·소나무를 번갈아
    (function riverside() {
      var curve = new T.CatmullRomCurve3(HK.RIVER.map(function (q2) { return new V(q2[0], 0, q2[1]); }));
      var pts = curve.getPoints(260);
      var n = 0;
      for (var i = 0; i < pts.length && n < 64; i++) {
        var p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
        var tx = p1.x - p0.x, tz = p1.z - p0.z, tl = Math.hypot(tx, tz) || 1;
        var nx = -tz / tl, nz = tx / tl;
        for (var side = -1; side <= 1; side += 2) {
          if ((i + (side > 0 ? 1 : 0)) % 3 !== 0) continue;       // 3표본마다 좌우 번갈아
          for (var off of [36.5, 40.5]) {
            var x = pts[i].x + nx * off * side, z = pts[i].z + nz * off * side;
            if (!freeForTree(x, z, 0)) continue;
            var kind = (n % 5 === 3) ? 1 : 2;
            plantTree(x, z, 1.0 + (n % 4) * 0.08, kind, n * 11 + 5);
            n++;
            break;
          }
        }
      }
    })();
    // (7b) 마을 둘레 숲 — 씨앗 고정 난수로 150그루쯤
    (function scatter() {
      var rnd = seededRnd(5918);
      var kinds = [2, 2, 2, 1, 1, 0, 0, 3];
      var tries = 0, made = 0;
      while (made < 130 && tries < 5200) {
        tries++;
        var x = 782 + rnd() * 683, z = 645 + rnd() * 587;
        if (!freeForTree(x, z, 0)) continue;
        var kind = kinds[Math.floor(rnd() * kinds.length)];
        plantTree(x, z, .95 + rnd() * .45, kind, made * 17 + 3);
        made++;
      }
      // 대나무 군락 16곳 — 셋째 종류
      var bam = 0, tb = 0;
      while (bam < 16 && tb < 3800) {
        tb++;
        var bx = 782 + rnd() * 683, bz = 645 + rnd() * 587;
        if (!freeForTree(bx, bz, 1.2)) continue;
        bambooClump(zone, bx, bz, .95 + rnd() * .3, 900 + bam * 7);
        planted.push([bx, bz]);
        bam++;
      }
    })();
    HK.planted = planted;

    // (8) 꽃밭 몇 곳 — 연못·정자·길가
    [[984, 812, 2.6, 1.9, 611], [1119, 872, 2.2, 1.8, 612], [1210, 1036, 2.6, 1.8, 613], [1302, 1006, 2.2, 1.6, 614], [955, 762, 1.8, 1.4, 615]].forEach(function (q3) {
      if (freeForTree(q3[0], q3[1], 0) || distToPaths(q3[0], q3[1]) > 1.0) flowerBedAt(zone, q3[0], q3[1], q3[2], q3[3], q3[4]);
    });

    // (9) 정적 전부 굽기 — 기와·초가 지붕(텍스처 InstancedMesh)은 굽지 않고 그대로 남는다
    var baked = M.bakeStatic(zone, []);
    HK.bake = baked;
    return zone;
  }

  HK.build = build;
  HK.parkTree = parkTree;
  M.hanok = HK;
  M.buildHanok = build;
})(window.MV, window.THREE);
