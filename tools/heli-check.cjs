// v5.9.15 — 🚁 관광 헬기 경로 · 고도 · 순환 검사 (외부 의존성 0)
//
//   node tools/heli-check.cjs
//
//  heli.js 의 경로(닫힌 Catmull-Rom 곡선)와 시간표를 그대로 불러
//    · H 헬리패드(940,665) 옥상에서 수직 이륙 → 순환 → 수직 착륙 → 정차의 연속 순환
//    · 경유지 순서 — 맨해튼 · 금융허브 중앙역 · 로켓마을 · 하늘공항 · 수덕사 · 윤슬호
//    · 맨해튼 102동(실측 최고 222.9m) · 금융허브 마천루 · 메카질라(103m) · 공항 관제탑 · 정상 곤돌라 케이블
//      (경유점 높이 48m 안팎)과의 여유 25m 이상 · 겹침/관통 0
//    · 2기 반 주기 엇갈림 · 프레임당 이동·고도 변화의 연속성(NaN 없음)
//  을 검증한다. 소리를 내지 않고 DOM 도 쓰지 않는다(순수 계산만).
'use strict';

var fs = require('fs');
var assert = require('assert');
var T = require(__dirname + '/../android/app/src/main/assets/three.min.js');
var M = {};
global.window = { MV: M, THREE: T };
eval(fs.readFileSync(__dirname + '/../android/app/src/main/assets/heli.js', 'utf8'));
var H = M.heli;
assert(H, 'MV.heli export missing');

// ── 맨해튼 102동 스카이라인 실측(Playwright · InstancedMesh 정점 상자) — 90m 이상 34개(나머지는 그보다 낮다)
//   [x0, z0, x1, z1, 꼭대기 y]
var MAN = [
  [1189, 421, 1191, 423, 223], [1159, 421, 1161, 423, 209], [1129, 421, 1131, 423, 192],
  [1189, 463, 1191, 465, 176], [1219, 421, 1221, 423, 167], [1159, 369, 1161, 371, 155],
  [1148, 368, 1172, 392, 153], [889, 537, 891, 539, 146], [1189, 379, 1191, 381, 144],
  [829, 379, 831, 381, 136], [1129, 463, 1131, 465, 133], [829, 337, 831, 339, 130],
  [1099, 412, 1101, 414, 124], [1099, 379, 1101, 381, 123], [1089, 412, 1111, 413, 122],
  [1089, 411, 1111, 433, 122], [1129, 379, 1131, 381, 120], [859, 379, 861, 381, 117],
  [1159, 453, 1161, 455, 116], [1149, 453, 1171, 475, 115], [1099, 463, 1101, 465, 114],
  [1219, 379, 1221, 381, 114], [529, 631, 531, 633, 112], [799, 379, 801, 381, 102],
  [1126, 372, 1136, 384, 101], [1219, 463, 1221, 465, 100], [1159, 337, 1161, 339, 98],
  [859, 337, 861, 339, 98], [974, 559, 976, 561, 96], [1189, 337, 1191, 339, 96],
  [799, 421, 801, 423, 95], [799, 463, 801, 465, 95], [799, 337, 801, 339, 90], [859, 421, 861, 423, 90]
];
// ── 그 밖의 높은 구조물 — 원(중심 x, z, 반지름, 꼭대기 y, 이름)
var OBS = [
  [890, 538, 16, 152, '금융허브 중앙 랜드마크(144m+첨탑)'],
  [800, 600, 12, 95, '은행 타워'], [975, 560, 11, 95, '거래소 타워'],
  [820, 680, 13, 87, '오피스 타워'], [890, 690, 10, 79, '핀테크 타워'],
  [940, 665, 8, 56.2, '증권 타워(H 헬리패드)'],
  [1280, -168, 8, 104, '메카질라 캐치 타워'], [1262, -180, 16, 135, '스타쉽 발사대 기둥'],
  [1140, -215, 18, 22, '로켓 마을 돔/격납고'],
  [1445, -152, 6, 39, '하늘공항 관제탑'], [1562, -95, 16, 14, '하늘공항 터미널'],
  [1478, -191, 14, 14, '격납고 A'], [1512, -191, 14, 14, '격납고 B'], [1546, -191, 14, 14, '격납고 C'],
  [415, 380, 45, 22, '수덕사'],
  [1045, 114, 12, 14, '정상 곤돌라 아래 승강장']
];
// 정상 곤돌라 케이블 (1045,114) → (102,377) — rocket.js gondolaY 와 같은 식
var GLEN = Math.hypot(102 - 1045, 377 - 114);
var GPROF = [[0, 5.7], [0.26, 32.0], [0.55, 54.0], [0.88, 186.0], [0.9918, 312.5], [1, 313.5]];
var GSAG = [0.022, 0.040, 0.035, 0.030, 0.012];
function gondolaY(t) {
  if (t <= 0) return 5.7; if (t >= 1) return 313.5;
  for (var i = 0; i < GPROF.length - 1; i++) if (t <= GPROF[i + 1][0]) {
    var u = (t - GPROF[i][0]) / (GPROF[i + 1][0] - GPROF[i][0]);
    var span = (GPROF[i + 1][0] - GPROF[i][0]) * GLEN;
    return GPROF[i][1] + (GPROF[i + 1][1] - GPROF[i][1]) * u - GSAG[i] * span * 4 * u * (1 - u);
  }
  return 313.5;
}
function cableY(x, z) {
  var dx = 102 - 1045, dz = 377 - 114;
  var t = ((x - 1045) * dx + (z - 114) * dz) / (dx * dx + dz * dz);
  if (t < 0 || t > 1) return 999;
  if (Math.hypot(x - (1045 + dx * t), z - (114 + dz * t)) > 12) return 999;
  return gondolaY(t);
}

// ── 1) 기본 치수 ───────────────────────────────────────────────────────────────
assert(H.curveLen > 4800 && H.curveLen < 6000, 'curve length ' + H.curveLen);
assert(Math.abs(H.PAD.x - 940) < 1e-6 && Math.abs(H.PAD.z - 665) < 1e-6, 'H pad must be 증권 타워 옥상 (940,665)');
assert(H.DWELL_T >= 5 && H.TOUR_SPEED >= 25 && H.TOUR_SPEED <= 40, 'dwell/speed');
assert(H.cycleT > H.tourT && H.tourT > 120, 'cycle/tour ' + H.cycleT + ' ' + H.tourT);

// ── 2) 경유지 순서 — 맨해튼 · 금융허브 중앙역 · 로켓마을 · 하늘공항 · 수덕사 · 윤슬호 ──
assert.deepStrictEqual(H.STOPS.map(function (s) { return s.name; }),
  ['맨해튼', '금융허브 중앙역', '로켓마을', '하늘공항', '수덕사', '윤슬호'], 'stop order');
for (var i = 1; i < H.STOPS.length; i++) assert(H.STOPS[i].u > H.STOPS[i - 1].u, 'stops ascending');
assert.deepStrictEqual(H.remaining(0.01), ['맨해튼', '금융허브 중앙역', '로켓마을', '하늘공항', '수덕사', '윤슬호']);
assert.deepStrictEqual(H.remaining(H.STOPS[4].u + 0.01), ['윤슬호']);
assert.deepStrictEqual(H.remaining(H.STOPS[5].u + 0.01), []);

// ── 3) 곡선 시작·끝 = H 헬리패드 바로 위(수직 이륙·착륙) ─────────────────────────
var p0 = H.curve.getPointAt(0), p1 = H.curve.getPointAt(1);
assert(Math.hypot(p0.x - 940, p0.z - 665) < 1.0, 'u=0 must be over H pad: ' + p0.x + ',' + p0.z);
assert(Math.abs(p0.y - H.CLIMB_Y) < 0.5, 'u=0 altitude ' + p0.y);
assert(Math.hypot(p1.x - 940, p1.z - 665) < 1.0 && Math.abs(p1.y - H.CLIMB_Y) < 0.5, 'u=1 returns over H pad');

// ── 4) 순환 단계 — 정차(패드) → 수직 이륙 → 순환 비행 → 수직 착륙 → 정차 ─────────
var d0 = H.poseAt(0, 0);
assert.strictEqual(d0.phase, 'dwell');
assert(Math.abs(d0.x - 940) < 1e-6 && Math.abs(d0.y - 56.15) < 1e-6 && Math.abs(d0.z - 665) < 1e-6, 'dwell on pad');
var lift = H.poseAt(0, H.clockAt(0, 'lift', 0.5));
assert.strictEqual(lift.phase, 'lift');
assert(Math.abs(lift.x - 940) < 1e-6 && Math.abs(lift.z - 665) < 1e-6, 'vertical climb (x,z unchanged)');
assert(lift.y > 56 && lift.y < H.CLIMB_Y, 'lift altitude ' + lift.y);
var tq = H.clockAt(0, 'tour', 0.5);
var tour = H.poseAt(0, tq);
assert.strictEqual(tour.phase, 'tour');
assert(Math.abs(tour.u - 0.5) < 0.01, 'u at mid tour ' + tour.u);
assert(Math.abs(tour.speed - H.TOUR_SPEED * 1.0) < 1.5, 'cruise speed ' + tour.speed);
var land = H.poseAt(0, H.clockAt(0, 'land', 0.5));
assert.strictEqual(land.phase, 'land');
assert(Math.abs(land.x - 940) < 1e-6 && Math.abs(land.z - 665) < 1e-6, 'vertical descent (x,z unchanged)');
assert(land.y > 56 && land.y < H.CLIMB_Y, 'land altitude ' + land.y);
var back = H.poseAt(0, H.cycleT - 1e-6);
assert.strictEqual(back.phase, 'land');
var after = H.poseAt(0, H.cycleT + 0.01);
assert.strictEqual(after.phase, 'dwell');

// ── 5) 2기 반 주기 엇갈림 ───────────────────────────────────────────────────────
var s0 = H.poseAt(0, 0), s1 = H.poseAt(1, 0);
assert.strictEqual(s0.phase, 'dwell');
assert.strictEqual(s1.phase, 'tour');
var phases = {};
for (var c = 0; c < H.cycleT; c += 0.25) { var ph = H.poseAt(0, c).phase; phases[ph] = (phases[ph] || 0) + 1; }
assert(phases.dwell && phases.lift && phases.tour && phases.land, 'all phases visited');

// ── 6) 프레임당 이동·고도 연속성(60fps · 1.5바퀴) ───────────────────────────────
var dt = 1 / 60, maxStep = 0, maxDy = 0, prev = null;
for (var t = 0; t < H.cycleT * 1.5; t += dt) {
  var q = H.poseAt(0, t);
  assert(isFinite(q.x) && isFinite(q.y) && isFinite(q.z) && isFinite(q.yaw) && isFinite(q.pitch) && isFinite(q.roll), 'NaN pose at ' + t);
  if (prev) {
    var step = Math.hypot(q.x - prev.x, q.z - prev.z), dy = Math.abs(q.y - prev.y);
    if (step > maxStep) maxStep = step;
    if (dy > maxDy) maxDy = dy;
  }
  prev = q;
}
assert(maxStep < 1.1, 'per-frame horizontal step ' + maxStep + ' m');
assert(maxDy < 0.9, 'per-frame altitude step ' + maxDy + ' m');
assert(Math.abs(H.poseAt(0, tq).roll) < 0.5 && Math.abs(H.poseAt(0, tq).pitch) < 0.35, 'attitude sane');

// ── 7) 고도 여유 — 맨해튼 · 구조물 · 정상 곤돌라 케이블 ─────────────────────────
var minMan = 1e9, minObs = 1e9, minCab = 1e9, minManAt = null, minObsAt = null, minCabAt = null;
var N = 2600;
for (var k = 0; k < N; k++) {
  var u = k / N, p = H.curve.getPointAt(u);
  for (var a = 0; a < MAN.length; a++) {
    var b = MAN[a];
    if (p.x < b[0] - 13 || p.x > b[2] + 13 || p.z < b[1] - 13 || p.z > b[3] + 13) continue;
    var cm = p.y - b[4];
    if (cm < minMan) { minMan = cm; minManAt = [u, p.x, p.y, p.z]; }
  }
  for (var o = 0; o < OBS.length; o++) {
    var ob = OBS[o];
    if (Math.hypot(p.x - ob[0], p.z - ob[1]) < ob[2] + 12) {
      var co = p.y - ob[3];
      if (co < minObs) { minObs = co; minObsAt = [u, ob[4], p.x, p.y, p.z]; }
    }
  }
  var cy = cableY(p.x, p.z);
  if (cy < 999) { var cc = p.y - cy; if (cc < minCab) { minCab = cc; minCabAt = [u, p.x, p.y, p.z, cy]; } }
}
assert(minMan >= 25, 'Manhattan clearance ' + minMan + ' at ' + JSON.stringify(minManAt));
assert(minObs >= 25, 'obstacle clearance ' + minObs + ' at ' + JSON.stringify(minObsAt));
assert(minCab >= 25, 'gondola cable clearance ' + minCab + ' at ' + JSON.stringify(minCabAt));

// ── 8) HUD 문구용 — 다음 경유지 안내 ────────────────────────────────────────────
assert(H.STOP_NAMES.indexOf('맨해튼') === 0 && H.STOP_NAMES.indexOf('윤슬호') === 5, 'stop names');

console.log(JSON.stringify({
  ok: true, curveLen: Math.round(H.curveLen), tourT: +H.tourT.toFixed(1), cycleT: +H.cycleT.toFixed(1),
  helis: H.HELI_N, stops: H.STOPS.map(function (s) { return [s.name, +s.u.toFixed(3)]; }),
  maxStepPerFrame: +maxStep.toFixed(3), maxDyPerFrame: +maxDy.toFixed(3),
  minManhattanClearance: +minMan.toFixed(1), minObstacleClearance: +minObs.toFixed(1), minCableClearance: +minCab.toFixed(1),
  minManAt: minManAt && minManAt.map(function (v) { return +v.toFixed(1); }),
  minObsAt: minObsAt, minCabAt: minCabAt && minCabAt.map(function (v) { return +v.toFixed(1); })
}));
