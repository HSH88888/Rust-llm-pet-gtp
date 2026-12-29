// v5.9.16 — 🌉 미래시 4차선 연결로(큰다리 길 ↔ 작은다리 길) 검사 — 외부 의존성 0
//
//   node tools/roadlink-check.cjs
//
//  android/app/src/main/assets/mirae.js 의 busLane() 에 들어 있는 연결로 제어점(linkCtrl)과 BUS_ROUTE_WP 를 그대로 읽어
//    · 양 끝이 두 4차선 도로 중심선에 정확히 닿고, 그 사이 구간이 끊김 없는 부드러운 곡선인지(급회전·NaN 없음)
//    · 빈터의 강가 나무 줄 · 분수 마당 d=5(548,-33 · r27) · 미래시 대공원 잔디(x≥554) · 버스 차고지 · 4차선 본길과
//      겹침 없이 지나가는지(반폭 6.5m 기준 최소 여유)
//    · 합류부(본길 반폭 6.5m 안)에서만 가장자리·중앙선을 생략하고, 가운데 구간에는 마킹이 그려지는지
//  를 확인한다. mirae.js 는 브라우저 전용이라 파일 안의 값을 그대로 파싱해 검증한다.
'use strict';
var fs = require('fs');
var assert = require('assert');
var T = require(__dirname + '/../android/app/src/main/assets/three.min.js');
var SRC = fs.readFileSync(__dirname + '/../android/app/src/main/assets/mirae.js', 'utf8');

var mc = SRC.match(/const linkCtrl=(\[\[[^\]]*\](?:,\[[^\]]*\])*\]);/);
assert(mc, 'linkCtrl not found in mirae.js');
var ctrl = JSON.parse(mc[1]);
var ROAD_HALF = parseFloat(SRC.match(/ROAD_HALF\s*=\s*([\d.]+)/)[1]);
assert(ROAD_HALF === 6.5, 'ROAD_HALF ' + ROAD_HALF);

// BUS_ROUTE_WP — 지상 구간(y<=0.171)만 이어 붙여 본길 중심선 조각을 만든다(JS 와 같은 규칙).
var mb = SRC.match(/const BUS_ROUTE_WP=\[([\s\S]*?)\];/);
assert(mb, 'BUS_ROUTE_WP not found');
var wps = [];
mb[1].replace(/\[(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\]/g, function (_, x, y, z) { wps.push([+x, +y, +z]); });
assert(wps.length > 300, 'waypoints ' + wps.length);
var runs = [], run = [];
for (var i = 0; i < wps.length; i++) {
  if (wps[i][1] <= 0.171) run.push([wps[i][0], wps[i][2]]);
  else { if (run.length > 1) runs.push(run); run = []; }
}
if (run.length > 1) runs.push(run);
function routeDist(x, z) {
  var m = 1e9;
  for (var r = 0; r < runs.length; r++) {
    var a = runs[r];
    for (var i = 1; i < a.length; i++) {
      var dx = a[i][0] - a[i - 1][0], dz = a[i][1] - a[i - 1][1], l2 = dx * dx + dz * dz || 1;
      var t = Math.max(0, Math.min(1, ((x - a[i - 1][0]) * dx + (z - a[i - 1][1]) * dz) / l2));
      m = Math.min(m, Math.hypot(x - (a[i - 1][0] + dx * t), z - (a[i - 1][1] + dz * t)));
    }
  }
  return m;
}
function segDist(x, z, a, b) {
  var dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  var t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
}

// 연결로 중심선(JS 와 같은 Catmull-Rom — getPoints(44))
var curve = new T.CatmullRomCurve3(ctrl.map(function (p) { return new T.Vector3(p[0], 0, p[1]); }));
var link = curve.getPoints(44).map(function (v) { return [v.x, v.z]; });
link.forEach(function (p) { assert(isFinite(p[0]) && isFinite(p[1]), 'NaN in link'); });

// 1) 양 끝이 두 본길 중심선 위에 앉는다 + 시작 방향은 큰다리 길(z=-110)에서 남쪽으로 빠지고, 끝은 작은다리 길 곡선(z=-50→-30)에 합류
var A = link[0], B = link[link.length - 1];
assert(routeDist(A[0], A[1]) < 0.35, 'start not on big-bridge road: ' + routeDist(A[0], A[1]).toFixed(2));
assert(routeDist(B[0], B[1]) < 0.35, 'end not on small-bridge road: ' + routeDist(B[0], B[1]).toFixed(2));
assert(A[1] <= -109.5 && A[1] >= -111.5, 'start z ' + A[1]);
assert(B[1] <= -35 && B[1] >= -38, 'end z ' + B[1]);
assert(B[0] > 512 && B[0] < 515.5, 'end x ' + B[0]);
// 합류부(본길 반폭 안)는 양 끝에만 — 가운데 구간(마킹 구간)이 길어야 한다
var mid = link.filter(function (p) { return routeDist(p[0], p[1]) > ROAD_HALF + 0.06; });
var len = 0, midLen = 0;
for (var i = 1; i < link.length; i++) len += Math.hypot(link[i][0] - link[i - 1][0], link[i][1] - link[i - 1][1]);
// 가운데 구간이 하나로 이어져 있는지(중간에 본길에 다시 닿지 않는다)
var idxs = link.map(function (p, k) { return routeDist(p[0], p[1]) > ROAD_HALF + 0.06 ? k : -1; }).filter(function (k) { return k >= 0; });
for (var q = 1; q < idxs.length; q++) assert(idxs[q] === idxs[q - 1] + 1, 'marking run is not contiguous');
for (var q2 = 1; q2 < mid.length; q2++) midLen += Math.hypot(mid[q2][0] - mid[q2 - 1][0], mid[q2][1] - mid[q2 - 1][1]);
assert(idxs[0] > 0 && idxs[idxs.length - 1] < link.length - 1, 'mouths at both ends');
assert(mid.length >= 20 && midLen > 40, 'marking span too short ' + midLen.toFixed(1));
// 급회전 없음(이음매 각도 < 9°)
var maxTurn = 0;
for (var k = 2; k < link.length; k++) {
  var ax = link[k - 1][0] - link[k - 2][0], az = link[k - 1][1] - link[k - 2][1];
  var bx = link[k][0] - link[k - 1][0], bz = link[k][1] - link[k - 1][1];
  var ang = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz))))) * 180 / Math.PI;
  maxTurn = Math.max(maxTurn, ang);
}
assert(maxTurn < 9, 'max turn ' + maxTurn.toFixed(1));

// 2) 겹침 0 — 반폭 6.5m 로 부풀려 확인
function minDistTo(x, z) { var m = 1e9; for (var i = 1; i < link.length; i++) m = Math.min(m, segDist(x, z, link[i - 1], link[i])); return m; }
var gaps = {};
// 분수 마당 d=5 — quarter(5) 중심 (548,-33) · 기단 r27 · 집 고리 r23+현관(3.6)+깊이 → 26.6m
gaps.fountainPad = minDistTo(548, -33) - ROAD_HALF - 27;
gaps.fountainHouses = minDistTo(548, -33) - ROAD_HALF - 26.6;
assert(gaps.fountainPad > 1.0, 'fountain pad gap ' + gaps.fountainPad);
// 옆 분수 마당 d=6 (614,-33 r27) · 위 줄 마당 d=0..4 (z=-187 r27)
gaps.neighbourPad = Math.min(minDistTo(614, -33), minDistTo(548, -187)) - ROAD_HALF - 27;
assert(gaps.neighbourPad > 40, 'neighbour pad gap ' + gaps.neighbourPad);
// 미래시 대공원 잔디(x 554..832, z -156..-65) — 연결로 동쪽 가장자리와의 여유
var maxX = Math.max.apply(null, link.map(function (p) { return p[0]; }));
gaps.parkLawn = 554 - (maxX + ROAD_HALF);
assert(gaps.parkLawn > 5, 'park lawn gap ' + gaps.parkLawn);
// 강가 나무 줄(mirae.js line 1251 과 같은 식) — 38그루
var minTree = 1e9, minTreeAt = null;
for (var g = 0; g < 38; g++) {
  var gz = -199 + g * 3.2; if (Math.abs(gz + 110) < 11) continue;
  var gx = 445 + Math.sin(g * 1.7) * 10 + g * 1.4;
  var d = minDistTo(gx, gz) - ROAD_HALF;
  if (d < minTree) { minTree = d; minTreeAt = [+gx.toFixed(1), +gz.toFixed(1)]; }
}
gaps.riverTrees = minTree;
assert(gaps.riverTrees > 0.5, 'river tree gap ' + minTree.toFixed(2) + ' at ' + minTreeAt);
// 미래 버스 차고지(516,-128 · 캐노피 x 505.7..526.3, z -136.1..-122.3) — 큰다리 길 북쪽이라 닿지 않는다
var minZ = Math.min.apply(null, link.map(function (p) { return p[1]; }));
gaps.busDepot = (minZ - ROAD_HALF) - (-122.3);
assert(gaps.busDepot > 5, 'bus depot gap ' + gaps.busDepot);
// 큰다리 길(z=-110) 곡선의 차고지 쪽 여유 — 합류부 너머로의 거리
// 두 본길과의 겹침 구간 길이(합류부) — 짧아야 자연스럽다
var mouthA = 0, mouthB = 0;
for (var i2 = 1; i2 < link.length; i2++) {
  var dd = Math.hypot(link[i2][0] - link[i2 - 1][0], link[i2][1] - link[i2 - 1][1]);
  if (routeDist(link[i2][0], link[i2][1]) <= ROAD_HALF + 0.06) {
    if (i2 < idxs[0]) mouthA += dd; else mouthB += dd;
  }
}
assert(mouthA < 10, 'mouth A too long ' + mouthA.toFixed(1));
assert(mouthB < 24, 'mouth B too long ' + mouthB.toFixed(1));
// 연결로 높이층(.194/.199/.205)이 본길(.182/.187/.193)보다 12mm 위 — 합류부에서 본길 차선을 덮고 겹침 Z-fighting 없음
assert(SRC.indexOf('laneRibbons(link,linkMid,.194)') > 0, 'link ribbon height step missing');
assert(/laneRibbons\(a,a,\.182\)/.test(SRC), 'main road ribbon call changed');
// 점선은 한 인스턴스로 모은다(그리기 호출 절약) — busLane 안에 M.inst 가 하나만 있어야 한다
var busLaneSrc = SRC.slice(SRC.indexOf('function busLane()'), SRC.indexOf('function road(pts'));
assert((busLaneSrc.match(/M\.inst\(/g) || []).length === 1, 'dashes not merged into one instanced mesh');

console.log(JSON.stringify({
  ctrl: ctrl, samples: link.length, length: +len.toFixed(1), markingLength: +midLen.toFixed(1),
  start: [+A[0].toFixed(1), +A[1].toFixed(1)], end: [+B[0].toFixed(1), +B[1].toFixed(1)],
  maxTurnDeg: +maxTurn.toFixed(2), mouthA: +mouthA.toFixed(1), mouthB: +mouthB.toFixed(1),
  gaps: Object.fromEntries(Object.entries(gaps).map(function (e) { return [e[0], +e[1].toFixed(1)]; })),
  nearestTree: minTreeAt
}, null, 1));
console.log('roadlink-check: 모든 항목 통과');
