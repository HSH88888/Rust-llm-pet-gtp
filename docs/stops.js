/*!
 * 러스트 펫 GTP v5.13.0 — 🚏 정류장 짓기 (stops.js)
 *
 *  · 버스 정류장 7곳(+ 로켓마을의 원래 정류장) · 금융허브 셔틀버스 2대와 정류장 · 공항 탑승구 · 선착장 계단
 *  · 버스와 비행기가 정류소에 서는 시간표는 러스트(transit.rs)가 계산한다.
 *  · 여기 모양을 바꾸면 tools/bake-walk.cjs 로 걷기 지도를 다시 굽는다.
 */
(function () {
  'use strict';
  var M = window.MV, T = window.THREE, RP = window.RustPet;
  if (!M || !T || !RP || !M.busRouteInfo || !M.airportPath) return;
  var I = M.busRouteInfo, DWELL = 8, OFF = 9.4;
  var TEAL = 0x178f86, NAVY = 0x163452, IVORY = 0xf4efe2, WOOD = 0xc08a55;

  /** 도로 위 거리 d 의 자리와 진행 방향 {x, z, hx, hz} */
  function road(d) { var a = I.at(d), b = I.at(d + 1), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return { x: a[0], z: a[2], hx: (b[0] - a[0]) / l, hz: (b[2] - a[2]) / l }; }
  /** 지붕·의자·표지판 — 앞(+z)이 찻길을 본다 */
  function shelter(x, z, yaw, name, icon) {
    var g = M.group(M.far, x, 0, z, yaw);
    M.box(g, 7, 0.14, 2.8, IVORY, 0, 0.07, 0);
    [-3, 3].forEach(function (u) { M.cyl(g, 0.09, 0.09, 2.8, NAVY, u, 1.45, -0.9, { seg: 8 }); });
    M.box(g, 6.8, 0.16, 2.3, TEAL, 0, 2.9, -0.2);
    M.box(g, 5.8, 1.5, 0.08, 0x9fd4e0, 0, 1.35, -1.0);
    M.box(g, 3.4, 0.1, 0.5, WOOD, -0.6, 0.55, -0.6);
    M.box(g, 3.0, 0.42, 0.1, NAVY, -0.6, 0.3, -0.6);
    M.textPlane(g, [icon + ' ' + name + ' 정류장'], 5.4, 0, 3.4, 0.9, { color: '#fff', bg: '#163452', px: 88 });
    // 찻길 옆 둥근 표지판 — 멀리서도 보인다
    M.cyl(g, 0.07, 0.07, 3.4, 0xe8ecef, 4.1, 1.7, 1.0, { seg: 8 });
    var disc = M.cyl(g, 0.62, 0.62, 0.1, 0xffd23f, 4.1, 3.5, 1.0, { seg: 20, rx: Math.PI / 2 });
    if (disc) disc.castShadow = false;
    M.textPlane(g, [icon], 0.8, 4.1, 3.5, 1.08, { px: 90 });
    return g;
  }

  // ── 버스 정류장 — [이름, 노선 위 거리(m), 이쪽 편에 둔다]
  var BUS = [];
  [['놀이공원·항구', 62, [-60, -60]], ['해솔 강변', 390, [200, -90]], ['미래시', 754, [690, -110]], ['연구단지', 1392, [882, -110]], ['로켓마을', 1572, null],
    ['미래시 동쪽', 1814, [882, -40]], ['새봄마을', 2168, [713, 108]], ['해솔마을', 3124, [22, 1]]].forEach(function (s) {
    var p = road(s[1]), rx = -p.hz, rz = p.hx, side = 1, x, z;
    if (s[2]) {
      side = Math.hypot(p.x + rx * OFF - s[2][0], p.z + rz * OFF - s[2][1]) < Math.hypot(p.x - rx * OFF - s[2][0], p.z - rz * OFF - s[2][1]) ? 1 : -1;
      x = p.x + rx * OFF * side; z = p.z + rz * OFF * side;
      shelter(x, z, Math.atan2(-rx * side, -rz * side), s[0], '🚌');
    } else { x = M.rocket.BUS_STOP[0]; z = M.rocket.BUS_STOP[1] - 1; }      // 로켓마을에는 처음부터 정류장이 서 있다
    // 서는 자리 — 정류장 앞 보도
    BUS.push({ name: s[0], d: s[1], x: x, z: z, sx: s[2] ? x - rx * side * 1.9 : x, sz: s[2] ? z - rz * side * 1.9 : z + 2.2 });
  });

  // ── 🚐 금융허브 셔틀 — 새봄마을(순환도로 바깥 차선) → 서쪽 연결로 → 허브 순환도로 북쪽 → 동쪽 연결로 → 새봄마을
  var loopPts = (function () {
    var out = [], put = function (x, z, o) { out.push([x, z, o]); };
    var curve = function (pts) { return new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], 0, p[1]); })).getSpacedPoints(160); };
    curve(M.hubRoads[0]).forEach(function (p) { put(p.x, p.z, 1.9); });
    for (var a = -90; a <= 45; a += 1) put(890 + 135 * Math.sin(a * Math.PI / 180), 590 - 135 * Math.cos(a * Math.PI / 180), 1.9);
    curve(M.hubRoads[1]).reverse().forEach(function (p) { put(p.x, p.z, 1.9); });
    var near = function (x, z) { var b = 1e9, k = 0; for (var d = 0; d < I.len; d += 2) { var p = I.at(d), q = Math.hypot(p[0] - x, p[2] - z); if (p[1] < 0.3 && q < b) { b = q; k = d; } } return k; };
    for (var d = near(833, 62) + 8, e = near(671, 124) - 8; d < e; d += 3) { var p = I.at(d); put(p[0], p[2], 4.7); }
    // 고르게 다시 잰다 → 모서리를 둥글린다
    var line = [], n = out.length, S = [0], i;
    for (i = 0; i < n; i++) { var u = out[i], v = out[(i + 1) % n]; S.push(S[i] + Math.hypot(u[0] - v[0], u[1] - v[1])); }
    var L = S[n], N = Math.round(L / 2), j = 0;
    for (i = 0; i < N; i++) { var s = L * i / N; while (S[j + 1] < s) j++; var f = (s - S[j]) / Math.max(1e-6, S[j + 1] - S[j]), A = out[j], B = out[(j + 1) % n]; line.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]); }
    for (var r = 0; r < 3; r++) line = line.map(function (_, k) { var q = [0, 0, 0]; for (var w = -4; w <= 4; w++) { var c = line[(k + w + N) % N]; q[0] += c[0] / 9; q[1] += c[1] / 9; q[2] += c[2] / 9; } return q; });
    return line;
  })();
  var SN = loopPts.length, SS = [0];
  for (var si = 0; si < SN; si++) { var su = loopPts[si], sv = loopPts[(si + 1) % SN]; SS.push(SS[si] + Math.hypot(su[0] - sv[0], su[1] - sv[1])); }
  var SLEN = SS[SN];
  function shuttleAt(d) {
    d = ((d % SLEN) + SLEN) % SLEN;
    var k = Math.min(SN - 1, Math.floor(d / SLEN * SN)); while (k > 0 && SS[k] > d) k--; while (k < SN - 1 && SS[k + 1] < d) k++;
    var a = loopPts[k], b = loopPts[(k + 1) % SN], f = (d - SS[k]) / Math.max(1e-6, SS[k + 1] - SS[k]);
    var p = loopPts[(k + SN - 2) % SN], q = loopPts[(k + 3) % SN], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, hx = (q[0] - p[0]) / l, hz = (q[1] - p[1]) / l, o = a[2] + (b[2] - a[2]) * f;
    return { x: a[0] + (b[0] - a[0]) * f - hz * o, z: a[1] + (b[1] - a[1]) * f + hx * o, yaw: Math.atan2(-hz, hx) };
  }
  function shuttleD(x, z) { var b = 1e9, k = 0; loopPts.forEach(function (p, i) { var q = Math.hypot(p[0] - x, p[1] - z); if (q < b) { b = q; k = i; } }); return SS[k]; }
  var HUB = [];
  (function () {                                    // 새봄마을 버스 정류장에서 24m 옆 — 버스와 헷갈리지 않게 따로 세운다
    var p = road(2192), rx = -p.hz, rz = p.hx, s = Math.hypot(p.x + rx * OFF - 713, p.z + rz * OFF - 108) < Math.hypot(p.x - rx * OFF - 713, p.z - rz * OFF - 108) ? 1 : -1;
    shelter(p.x + rx * s * OFF, p.z + rz * s * OFF, Math.atan2(-rx * s, -rz * s), '새봄마을 셔틀', '🚐');
    HUB.push({ name: '새봄마을', d: shuttleD(p.x, p.z), x: p.x + rx * s * OFF, z: p.z + rz * s * OFF, sx: p.x + rx * s * (OFF - 1.9), sz: p.z + rz * s * (OFF - 1.9) });
  })();
  shelter(890, 461.4, Math.PI, '금융허브', '🚐');
  HUB.push({ name: '금융허브', d: shuttleD(890, 455), x: 890, z: 461.4, sx: 890, sz: 459.6 });
  M.shuttles = [0, 1].map(function (k) {
    var src = M.buses[k].g, g = src.clone(true), at = src.children.indexOf(M.buses[k].driver && M.buses[k].driver.group);
    if (at >= 0) g.children[at].visible = false;
    M.textPlane(g, ['🚐 금융허브 셔틀'], 4.2, 0, 4.1, 0, { color: '#fff', bg: '#7a3fa0', px: 80 });
    (src.parent || M.far).add(g);
    return { g: g, k: k + 4, name: '금융허브 셔틀 ' + (k + 1) + '호' };
  });

  // ── ✈️ 탑승구 — 유도로 옆. 비행기가 여기 앞에서 12초 선다
  var GATE = { name: '하늘공항 탑승구', x: 1423, z: -40, sx: 1416, sz: -40 };
  (function () {
    var g = M.group(M.far, GATE.x, 0, GATE.z, -Math.PI / 2);
    M.box(g, 12, 0.14, 8, IVORY, 0, 0.07, 0);
    [[-5, -2], [5, -2], [-5, 2], [5, 2]].forEach(function (p) { M.cyl(g, 0.12, 0.14, 3.4, NAVY, p[0], 1.8, p[1], { seg: 8 }); });
    M.box(g, 11.6, 0.2, 5.6, 0x2f7fbf, 0, 3.6, 0);
    M.textPlane(g, ['✈️ 비행기 타는 곳'], 8, 0, 4.4, 2.6, { color: '#fff', bg: '#163452', px: 92 });
    M.textPlane(g, ['✈️ 비행기 타는 곳'], 8, 0, 4.4, -2.6, { color: '#fff', bg: '#163452', px: 92, ry: Math.PI });
    [-3, 0, 3].forEach(function (x) { M.box(g, 2.2, 0.12, 0.6, WOOD, x, 0.55, -1.2); M.box(g, 2.0, 0.4, 0.12, NAVY, x, 0.32, -1.2); });
    M.ribbon(M.far, [[1550, -58], [1500, -56], [1455, -48], [1428, -41]], 2, 0.1, 0xffe3b9);
    var s = M.group(M.far, 1546, 0, -52, Math.PI / 2);
    [-2.4, 2.4].forEach(function (x) { M.cyl(s, 0.1, 0.12, 3, NAVY, x, 1.5, 0, { seg: 8 }); });
    M.textPlane(s, ['← 비행기 타는 곳'], 6, 0, 2.9, 0.1, { color: '#fff', bg: '#2f7fbf', px: 92 });
    M.textPlane(s, ['비행기 타는 곳 →'], 6, 0, 2.9, -0.1, { color: '#fff', bg: '#2f7fbf', px: 92, ry: Math.PI });
  })();

  // ── ⛴ 선착장 계단 — 갑판(0.82m)에 걸어서 올라간다
  function steps(p, x, z, yaw, w) { var g = M.group(p.g, x, 0, z, yaw); [0.56, 0.28].forEach(function (h, i) { M.box(g, w, h, 0.9, 0xce9259, 0, h / 2, 0.45 + i * 0.9); }); }
  var piers = M.tour.ports.map(function (p, i) {
    var y = p.g.rotation.y, end = [6.5, 28.5, 34.5][i];
    if (i === 0) { steps(p, 10, 3, Math.PI / 2, 5); steps(p, -10, 3, -Math.PI / 2, 5); } else steps(p, 0, end, 0, 4);
    var lz = i === 0 ? 3 : i === 1 ? end - 4 : end + 2.5,       // 미래항은 계단 끝이 찻길이라 갑판 위에 내린다
         lx = i === 0 ? 13.2 : 0;
    p.g.updateMatrixWorld(true);
    return { sx: p.g.position.x + Math.cos(y) * lx + Math.sin(y) * lz, sz: p.g.position.z - Math.sin(y) * lx + Math.cos(y) * lz };
  });

  // ── 시간표 잇기 — 엔진(러스트)이 열린 뒤
  var AP = M.airportPath, gateT = 0;
  (function () { var lo = 0, r = AP.range.taxi; for (var t = 0; t < AP.P; t += 0.02) { var s = AP.sAtTime(t); if (s > r[0] && s < r[1] && AP.posAt(s)[1] >= GATE.z) { lo = t; break; } } gateT = lo; })();
  var PHASE = [0, 0.5, 0.25, 0.75], live = false, ph = 0, sp = 0;
  function hook() {
    var R = RP.transit;
    R.lineNew(0, I.len, I.speed, 2.5, DWELL); BUS.forEach(function (s) { R.lineStop(0, s.d); }); ph = R.linePeriod(0);
    R.lineNew(1, SLEN, 12, 2.2, DWELL); HUB.forEach(function (s) { R.lineStop(1, s.d); }); sp = R.linePeriod(1);
    M.busDist = function (k, clock) { return R.lineAt(0, k > 1, clock + PHASE[k] * ph); };
    M.airExtra = R.gateExtra(); M.airWarp = function (t) { return R.gateTime(t, AP.P, gateT); };
    M.vikingSwing = R.viking;
    live = true;
  }
  if (RP.isReady()) hook(); else RP.on('open', hook);
  var tick0 = M.loop.tick;
  M.loop.tick = function (dt) {
    tick0.call(M.loop, dt);
    if (!live) return;
    M.shuttles.forEach(function (b, i) {
      var q = shuttleAt(RP.transit.lineAt(1, false, (M.sharedClock || 0) + i * sp / 2));
      b.g.position.set(q.x, 0.17, q.z);
      var d = Math.atan2(Math.sin(q.yaw - b.g.rotation.y), Math.cos(q.yaw - b.g.rotation.y));
      b.g.rotation.y += Math.abs(d) > 1 ? d : d * Math.min(1, dt * 8);
    });
  };

  window.PetStops = {
    bus: BUS, hub: HUB, gate: GATE, piers: piers,
    busEta: function (k, d, clock) { return live ? RP.transit.lineEta(0, k > 1, clock + PHASE[k] * ph, d) : -1; },
    hubEta: function (k, d, clock) { return live ? RP.transit.lineEta(1, false, clock + k * sp / 2, d) : -1; },
    gateEta: function (k, clock) { return live ? RP.transit.gateEta(clock + k * (AP.P + M.airExtra) / 2, AP.P, gateT) : -1; }
  };
})();
