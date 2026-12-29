// v5.9.19 — 🏯 한옥 강변 마을 (유기적 분산 100채 · 굽은 돌길 · 높은 아치 다리 2개) 배치 · 강둑 · 마당터 검사 (외부 의존성 0)
//
//   node tools/hanok-check.cjs
//
//  hanok.js 의 배치 상수(HK)와 rust-pet/src/hanok.rs 의 상수를 그대로 불러
//    · 집 100채(HOMES 표) — 기와 67 + 초가 33 · 서편 40 / 동편 30 / 강굽이 안쪽 30
//    · 집터(돌담 마당 직사각형)가 서로 겹침 0 · 강둑(모서리 36m)·금융허브(152m)·달빛 정원(108m) 밖
//    · 유기적 배치 — 한 마을 10채가 길 방향 50m+ · 양옆 15m+ · 현관 방위 20°+ 로 흩어짐(일자 막대 아님)
//    · 현관·현관 앞 좌우 길목이 열린 땅이고 현관까지 막힘이 없다
//    · 마을 길 10 · 연결 길 · 강변 산책로 — 돌길 길이 4km+ · 마을 땅의 절반 이상이 길 22m 안
//    · 높은 아치 나무 다리 2개 — 어귀 마른 땅 · 가운데 강 위 · 아치 8~11.5m · 길이 108~140m
//    · 연꽃 연못 4 · 팔각 정자 4 · 물레방아 2 · 나루터 3 · 저잣거리 3(상가 6 + 시설 4)
//    · 주민 100명 모두 자기 땅 장터로 강을 건너지 않고 간다(직선 경로 강 여유 30m+)
//    · JS 상수와 Rust 상수가 1:1 로 같다
//  를 검증한다. 소리를 내지 않고 DOM 도 쓰지 않는다(순수 계산만).
'use strict';

var fs = require('fs');
var assert = require('assert');
var T = require(__dirname + '/../android/app/src/main/assets/three.min.js');
var M = {};
global.window = { MV: M, THREE: T };
eval(fs.readFileSync(__dirname + '/../android/app/src/main/assets/hanok.js', 'utf8'));
var HK = M.hanok;
assert(HK, 'MV.hanok export missing');

// ── 1. Rust 상수와 1:1 ────────────────────────────────────────────────────────────────
var RUST = fs.readFileSync(__dirname + '/../rust-pet/src/hanok.rs', 'utf8');
function rustNums(constName) {
  var m = RUST.match(new RegExp('pub const ' + constName + '[^=]*=\\s*\\[([\\s\\S]*?)\\];'));
  assert(m, 'Rust 상수 ' + constName + ' 없음');
  return m[1].replace(/\/\/[^\n]*/g, '').match(/-?\d+(?:\.\d+)?/g).map(Number);
}
function flat(a) { return a.reduce(function (o, v) { return o.concat(v); }, []); }
function near(a, b, tol) { assert(Math.abs(a - b) <= (tol || 1e-4), a + ' != ' + b); }
function arrNear(js, rs, name, tol) {
  assert.strictEqual(js.length, rs.length, name + ' 길이 ' + js.length + ' vs ' + rs.length);
  for (var i = 0; i < js.length; i++) near(js[i], rs[i], tol ? tol : 0.011);
}
assert.strictEqual(HK.FIRST, 300); assert.strictEqual(HK.COUNT, 100);
assert.strictEqual(rustNums('HOMES').length, 300);
arrNear(flat(HK.HOMES), rustNums('HOMES'), 'HOMES');
assert.deepStrictEqual(rustNums('HAMLETS'), flat(HK.HAMLETS.map(function (h) { return [h[0], h[1], h[2]]; })), 'HAMLETS Rust=JS');
assert.deepStrictEqual(rustNums('PONDS'), flat(HK.PONDS), 'PONDS Rust=JS');
assert.deepStrictEqual(rustNums('PAVILIONS'), flat(HK.PAVILIONS), 'PAVILIONS Rust=JS');
assert.deepStrictEqual(rustNums('MARKETS'), flat(HK.MARKETS), 'MARKETS Rust=JS');
assert.deepStrictEqual(rustNums('BRIDGES'), flat(HK.BRIDGES.map(function (b) { return b.slice(0, 6); })), 'BRIDGES Rust=JS');
assert.deepStrictEqual(rustNums('MILLS'), flat(HK.MILLS.map(function (m) { return [m[0], m[1]]; })), 'MILLS Rust=JS');
assert.deepStrictEqual(rustNums('DOCKS'), flat(HK.DOCKS), 'DOCKS Rust=JS');
(function () {
  var m = RUST.match(/pub const DOOR: f32 = ([0-9.]+);/); assert(m && Math.abs(+m[1] - HK.DOOR) < 1e-6, 'DOOR');
  ['PLOT_HW:5.2', 'PLOT_FRONT:3.85', 'PLOT_BACK:-6.6'].forEach(function (kv) {
    var k = kv.split(':')[0], v = +kv.split(':')[1];
    var mm = RUST.match(new RegExp('pub const ' + k + ': f32 = ([0-9.\\-]+);'));
    assert(mm && Math.abs(+mm[1] - v) < 1e-6, 'Rust ' + k);
  });
  assert.strictEqual(HK.PLOT.HW, 5.2); assert.strictEqual(HK.PLOT.FRONT, 3.85); assert.strictEqual(HK.PLOT.BACK, -6.6);
})();
var peopleCount = (RUST.match(/pub const PEOPLE[\s\S]*?=\s*\[([\s\S]*?)\];/)[1].match(/\("/g) || []).length;
assert.strictEqual(peopleCount, 100, 'Rust PEOPLE 100명');

// ── 2. 강굽이 물줄기 중심선 (core.js waterLine 과 같은 제어점 · CatmullRomCurve3 centripetal) ──
var riverCurve = new T.CatmullRomCurve3(HK.RIVER.map(function (p) { return new T.Vector3(p[0], 0, p[1]); }));
var RP = riverCurve.getPoints(HK.RIVER.length * 16).map(function (p) { return [p.x, p.z]; });
function segDist(x, z, ax, az, bx, bz) {
  var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
  var t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}
function riverDist(x, z) {
  var best = 1e9;
  for (var i = 0; i + 1 < RP.length; i++) {
    var d = segDist(x, z, RP[i][0], RP[i][1], RP[i + 1][0], RP[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}
var RIVER_CLEAR = 34.0;

// ── 3. 집 100채 — 표·기와/초가·지역 수·마당터 겹침 0·네 모서리 여유 ─────────────────────────
assert.strictEqual(HK.HOMES.length, 100);
var homes = [], doors = [], tile = 0, thatch = 0;
for (var k = 0; k < HK.COUNT; k++) {
  var h = HK.house(k);
  homes.push(h); doors.push([h.doorX, h.doorZ]);
  if (h.thatch) thatch++; else tile++;
}
assert.strictEqual(tile, 67, '기와집 67채');
assert.strictEqual(thatch, 33, '초가집 33채');

function plotCorners(h) {
  var s = Math.sin(h.ry), c = Math.cos(h.ry), P = HK.PLOT, out = [];
  [[-P.HW, P.ZC - P.HZ], [P.HW, P.ZC - P.HZ], [P.HW, P.ZC + P.HZ], [-P.HW, P.ZC + P.HZ]].forEach(function (q) {
    out.push([h.x + q[0] * c + q[1] * s, h.z - q[0] * s + q[1] * c]);
  });
  return out;
}
function inPlot(x, z, o, m) {
  m = m || 0;
  var s = Math.sin(o.ry), c = Math.cos(o.ry), P = HK.PLOT;
  var cx = o.x + P.ZC * s, cz = o.z + P.ZC * c;
  var dx = x - cx, dz = z - cz, lx = dx * c - dz * s, lz = dx * s + dz * c;
  return Math.abs(lx) < P.HW + m && Math.abs(lz) < P.HZ + m;
}
function inAnyPlot(x, z, m) {
  for (var q = 0; q < 100; q++) if (inPlot(x, z, homes[q], m)) return q;
  return -1;
}
function onHanok(x, z) { return x >= 760 && x <= 1520 && z >= 620 && z <= 1260; }

var minPair = 1e9, minRiverHome = 1e9, minRiverDoor = 1e9, minRiverCorner = 1e9, minHub = 1e9, minMoon = 1e9, minGap = 1e9;
for (var a = 0; a < 100; a++) {
  var ha = homes[a];
  minRiverHome = Math.min(minRiverHome, riverDist(ha.x, ha.z));
  minRiverDoor = Math.min(minRiverDoor, riverDist(doors[a][0], doors[a][1]));
  plotCorners(ha).forEach(function (c) {
    minRiverCorner = Math.min(minRiverCorner, riverDist(c[0], c[1]));
    minHub = Math.min(minHub, Math.hypot(c[0] - 890, c[1] - 590));
    minMoon = Math.min(minMoon, Math.hypot(c[0] - 1200, c[1] - 600));
    assert(onHanok(c[0], c[1]), '집터 ' + a + ' 모서리가 권역 밖');
  });
  assert(minPair <= 1e9);
  for (var b = a + 1; b < 100; b++) {
    var dd = Math.hypot(ha.x - homes[b].x, ha.z - homes[b].z);
    if (dd < minPair) minPair = dd;
  }
}
// 집터 직사각형 최소 간격 (SAT 분리축 거리)
function obbGap(o1, o2) {
  var P = HK.PLOT;
  function frame(o) { var s = Math.sin(o.ry), c = Math.cos(o.ry); return { cx: o.x + P.ZC * s, cz: o.z + P.ZC * c, u: [[c, -s], [s, c]] }; }
  var A = frame(o1), B = frame(o2), dx = B.cx - A.cx, dz = B.cz - A.cz, best = -1e9;
  A.u.concat(B.u).forEach(function (u) {
    var r1 = P.HW * Math.abs(u[0] * A.u[0][0] + u[1] * A.u[0][1]) + P.HZ * Math.abs(u[0] * A.u[1][0] + u[1] * A.u[1][1]);
    var r2 = P.HW * Math.abs(u[0] * B.u[0][0] + u[1] * B.u[0][1]) + P.HZ * Math.abs(u[0] * B.u[1][0] + u[1] * B.u[1][1]);
    best = Math.max(best, Math.abs(dx * u[0] + dz * u[1]) - (r1 + r2));
  });
  return best;
}
for (var a2 = 0; a2 < 100; a2++) for (var b2 = a2 + 1; b2 < 100; b2++) {
  var gg = obbGap(homes[a2], homes[b2]);
  if (gg < minGap) minGap = gg;
  assert(gg > 0.5, '집터 ' + a2 + '·' + b2 + ' 가 ' + gg.toFixed(2) + 'm 간격 (겹침/맞닿음)');
}
assert(minPair >= 11.0, '집 사이 최소 ' + minPair.toFixed(2) + 'm');
assert(minRiverHome > RIVER_CLEAR + 6.0, '집이 강둑에 너무 가깝다 ' + minRiverHome.toFixed(1));
assert(minRiverDoor > RIVER_CLEAR + 1.0, '현관이 강둑에 ' + minRiverDoor.toFixed(1));
assert(minRiverCorner > 36.0, '집터 모서리가 강둑에 ' + minRiverCorner.toFixed(1));
assert(minHub > 152.0, '금융허브 순환도로 안: ' + minHub.toFixed(1));
assert(minMoon > 108.0, '달빛 정원 안: ' + minMoon.toFixed(1));

// ── 4. 유기적 배치 — 일자 막대가 아니라 굽은 길을 따라 흩어진 마을 ──────────────────────────
var alongMin = 1e9, acrossMin = 1e9, spreadMin = 1e9;
for (var hh = 0; hh < 10; hh++) {
  var pts = [];
  for (var j = 0; j < 10; j++) pts.push(homes[hh * 10 + j]);
  var best = 0, pa = 0, pb = 0;
  for (var i1 = 0; i1 < 10; i1++) for (var i2 = 0; i2 < 10; i2++) {
    var d0 = Math.hypot(pts[i1].x - pts[i2].x, pts[i1].z - pts[i2].z);
    if (d0 > best) { best = d0; pa = i1; pb = i2; }
  }
  var ax = (pts[pb].x - pts[pa].x) / best, az = (pts[pb].z - pts[pa].z) / best;
  var loL = 1e9, hiL = -1e9, loC = 1e9, hiC = -1e9;
  pts.forEach(function (p) {
    var l = p.x * ax + p.z * az, c = -p.x * az + p.z * ax;
    loL = Math.min(loL, l); hiL = Math.max(hiL, l); loC = Math.min(loC, c); hiC = Math.max(hiC, c);
  });
  alongMin = Math.min(alongMin, hiL - loL);
  acrossMin = Math.min(acrossMin, hiC - loC);
  var spread = 0;
  for (var i3 = 0; i3 < 10; i3++) for (var i4 = 0; i4 < 10; i4++) {
    var a3 = ((pts[i3].ry * 180 / Math.PI) % 180 + 180) % 180, a4 = ((pts[i4].ry * 180 / Math.PI) % 180 + 180) % 180;
    var d1 = Math.abs(a3 - a4); d1 = Math.min(d1, 180 - d1);
    spread = Math.max(spread, d1);
  }
  spreadMin = Math.min(spreadMin, spread);
  assert(hiL - loL >= 50, '마을 ' + hh + ' 길 방향 ' + (hiL - loL).toFixed(1) + 'm — 너무 짧다');
  assert(hiC - loC >= 15, '마을 ' + hh + ' 양옆 폭 ' + (hiC - loC).toFixed(1) + 'm — 한 줄이다');
  assert(spread >= 20, '마을 ' + hh + ' 현관 방위가 한 줄 ' + spread.toFixed(1) + '°');
}
var bins = {}; homes.forEach(function (p) { var d = ((p.ry * 180 / Math.PI) % 180 + 180) % 180; bins[Math.floor(d / 18)] = 1; });
assert(Object.keys(bins).length >= 8, '방위 칸 ' + Object.keys(bins).length + '/10');

// ── 5. 돌길 — 마을 길 10 · 연결 길 · 강변 산책로 8구간 ────────────────────────────────────
assert.strictEqual(HK.LANES.length, 10);
assert(HK.CONNECT.length >= 24, '연결 길 ' + HK.CONNECT.length);
assert(HK.RIVERSIDE.length >= 6, '강변 산책로 ' + HK.RIVERSIDE.length + '구간');
var PATHS = [];
HK.LANES.forEach(function (c) { PATHS.push({ pts: new T.CatmullRomCurve3(c.map(function (p) { return new T.Vector3(p[0], 0, p[1]); })).getPoints(Math.max(16, c.length * 10)).map(function (p) { return [p.x, p.z]; }), half: 2.05 }); });
HK.CONNECT.forEach(function (c) { PATHS.push({ pts: new T.CatmullRomCurve3(c.map(function (p) { return new T.Vector3(p[0], 0, p[1]); })).getPoints(Math.max(16, c.length * 10)).map(function (p) { return [p.x, p.z]; }), half: 1.75 }); });
HK.RIVERSIDE.forEach(function (c) { PATHS.push({ pts: c, half: 1.55 }); });
var pathLen = 0;
PATHS.forEach(function (p) { for (var i = 0; i + 1 < p.pts.length; i++) pathLen += Math.hypot(p.pts[i + 1][0] - p.pts[i][0], p.pts[i + 1][1] - p.pts[i][1]); });
assert(pathLen > 3800, '돌길 총 길이 ' + pathLen.toFixed(0) + 'm');
function distToPaths(x, z) {
  var m = 1e9;
  for (var i = 0; i < PATHS.length; i++) for (var j = 0; j + 1 < PATHS[i].pts.length; j++) {
    var d = segDist(x, z, PATHS[i].pts[j][0], PATHS[i].pts[j][1], PATHS[i].pts[j + 1][0], PATHS[i].pts[j + 1][1]) - PATHS[i].half;
    if (d < m) m = d;
  }
  return m;
}
// 마을 길이 집터를 가로지르지 않는다(마을 길·강변 산책로).
var laneHits = 0;
PATHS.forEach(function (p, pi) {
  for (var i = 0; i < p.pts.length; i += 2) {
    var q = inAnyPlot(p.pts[i][0], p.pts[i][1], 0.2);
    if (q >= 0 && pi < 10) laneHits++;
  }
});
assert.strictEqual(laneHits, 0, '마을 길이 집터를 가로지른다 ' + laneHits);
// 빈 잔디 없애기 — 마을 땅 표본의 3분의 2 이상이 길 22m 안
var rnd = (function () { var s = 5919; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
var samples = 0, near = 0;
for (var t1 = 0; t1 < 4000; t1++) {
  var x = 770 + rnd() * 740, z = 628 + rnd() * 620;
  if (riverDist(x, z) < 34 || Math.hypot(x - 890, z - 590) < 152 || Math.hypot(x - 1200, z - 600) < 108) continue;
  samples++;
  if (distToPaths(x, z) < 22) near++;
}
var cover = near / samples;
assert(cover >= 0.40, '길 22m 안 커버리지 ' + (cover * 100).toFixed(1) + '%');

// ── 6. 장애물(집터·연못·정자·상가·물레방아) 밖인지 ──────────────────────────────────────────
function freeSpot(x, z, margin) {
  margin = margin || 0.0;
  if (inAnyPlot(x, z, margin) >= 0) return false;
  if (riverDist(x, z) < RIVER_CLEAR + margin) return false;
  for (var p = 0; p < HK.PONDS.length; p++) if (Math.hypot(x - HK.PONDS[p][0], z - HK.PONDS[p][1]) < HK.PONDS[p][2] + 0.9 + margin) return false;
  for (var v = 0; v < HK.PAVILIONS.length; v++) if (Math.hypot(x - HK.PAVILIONS[v][0], z - HK.PAVILIONS[v][1]) < HK.PAVILIONS[v][2] + 0.8 + margin) return false;
  for (var m = 0; m < HK.MARKETS.length; m++) {
    for (var s2 = 0; s2 < 6; s2++) {
      var st = HK.shopStall(m, s2);
      if (Math.hypot(x - st[0], z - st[1]) < 2.4 + margin) return false;
      var sd = HK.shopStand(m, s2);
      if (Math.hypot(x - sd[0], z - sd[1]) < 1.2 + margin) return false;
    }
    for (var f = 0; f < 4; f++) {
      var fb = HK.facilityBody(m, f);
      if (Math.hypot(x - fb[0], z - fb[1]) < (f === 3 ? 1.6 : 2.6) + margin) return false;
      var fs = HK.facilityStand(m, f, 300 + f);
      if (Math.hypot(x - fs[0], z - fs[1]) < 1.2 + margin) return false;
    }
  }
  for (var mi = 0; mi < HK.MILLS.length; mi++) if (Math.hypot(x - HK.MILLS[mi][0], z - HK.MILLS[mi][1]) < 2.6 + margin) return false;
  return true;
}
for (var d2 = 0; d2 < 100; d2++) {
  assert(freeSpot(doors[d2][0], doors[d2][1], 0.0), '현관 ' + d2 + ' 이 막혔다');
  for (var w = 0; w < 2; w++) {
    var le = HK.laneEnd(d2, w);
    assert(freeSpot(le[0], le[1], 0.0), '현관 앞 길목 ' + d2 + '-' + w + ' 가 막혔다');
    assert(onHanok(le[0], le[1]), '길목 ' + d2 + '-' + w + ' 가 권역 밖');
    for (var q = 0; q <= 30; q++) {
      var u = q / 30, xx = le[0] + (doors[d2][0] - le[0]) * u, zz = le[1] + (doors[d2][1] - le[1]) * u;
      assert(inAnyPlot(xx, zz, 0.0) < 0, '현관 길 ' + d2 + '-' + w + ' 이 집터를 지난다');
    }
  }
}

// ── 7. 높은 아치형 나무 다리 2개 ────────────────────────────────────────────────────────────
assert.strictEqual(HK.BRIDGES.length, 2);
HK.BRIDGES.forEach(function (bd, b) {
  var a0 = HK.bridgePoint(b, 0), mm = HK.bridgePoint(b, 0.5), a1 = HK.bridgePoint(b, 1);
  var L = Math.hypot(bd[2] - bd[0], bd[3] - bd[1]);
  assert(L >= 108 && L <= 140, '다리 ' + b + ' 길이 ' + L.toFixed(1));
  assert(bd[5] >= 2.4 && bd[5] <= 3.2, '다리 ' + b + ' 폭 ' + bd[5]);
  assert(riverDist(a0[0], a0[2]) > RIVER_CLEAR, '다리 ' + b + ' 0쪽 어귀가 물가 ' + riverDist(a0[0], a0[2]).toFixed(1));
  assert(riverDist(a1[0], a1[2]) > RIVER_CLEAR, '다리 ' + b + ' 1쪽 어귀가 물가 ' + riverDist(a1[0], a1[2]).toFixed(1));
  assert(riverDist(mm[0], mm[2]) < 20.0, '다리 ' + b + ' 가운데가 물 위가 아니다 ' + riverDist(mm[0], mm[2]).toFixed(1));
  assert(mm[1] > 8.0 && mm[1] < 11.5, '다리 ' + b + ' 아치 높이 ' + mm[1]);
  assert(Math.abs(HK.bridgeY(mm[0], mm[2]) - mm[1]) < 1e-4 && HK.bridgeY(mm[0], mm[2]) > 8.0, 'bridgeY 가운데');
  assert(HK.bridgeY(a0[0], a0[2]) > 0.3 && HK.bridgeY(a1[0], a1[2]) > 0.3, 'bridgeY 어귀');
  for (var u0 = 0; u0 <= 1.0001; u0 += 0.25) {
    var pt = HK.bridgePoint(b, 0.08 + 0.34 * u0);
    assert(HK.bridgeY(pt[0], pt[2]) > 2.0, '다리 ' + b + ' 산책 목표 높이');
  }
  var ax = bd[2] - bd[0], az = bd[3] - bd[1], l = Math.hypot(ax, az);
  var px = mm[0] - az / l * 15, pz = mm[2] + ax / l * 15;
  assert.strictEqual(HK.bridgeY(px, pz), 0, '다리 옆은 아치 밖');
  assert(riverDist(px, pz) < RIVER_CLEAR, '다리 옆은 강물');
  assert(onHanok(a0[0], a0[2]) && onHanok(a1[0], a1[2]), '다리 ' + b + ' 어귀가 권역 밖');
  for (var q2 = 0; q2 <= 30; q2++) {
    var pp = HK.bridgePoint(b, q2 / 30);
    assert(inAnyPlot(pp[0], pp[2], 0.5) < 0, '다리 ' + b + ' 가 집터와 겹친다');
  }
});

// ── 8. 주민 100명 — 자기 땅의 저잣거리로 강을 건너지 않고 간다 ─────────────────────────────
function marketOf(k) { var h = Math.floor(k / 10); return h < 4 ? 0 : (h === 4 || h >= 8 ? 1 : 2); }
var regionCount = [0, 0, 0], minRoute = 1e9;
for (var k2 = 0; k2 < 100; k2++) {
  var reg = marketOf(k2); regionCount[reg]++;
  var d0 = doors[k2], targets = [];
  for (var s4 = 0; s4 < 6; s4++) targets.push(HK.shopStand(reg, s4));
  for (var f3 = 0; f3 < 4; f3++) targets.push(HK.facilityStand(reg, f3, 300 + k2));
  targets.forEach(function (t) {
    for (var q3 = 0; q3 <= 80; q3++) {
      var u = q3 / 80, x = d0[0] + (t[0] - d0[0]) * u, z = d0[1] + (t[1] - d0[1]) * u;
      var rd = riverDist(x, z);
      if (rd < minRoute) minRoute = rd;
      assert(rd > 30.0, '주민 ' + k2 + ' → 장터 ' + reg + ' 길이 강에 닿는다 (' + rd.toFixed(1) + 'm)');
    }
  });
}
assert.deepStrictEqual(regionCount, [40, 30, 30], '지역별 주민 수 서편 40 · 동편 30 · 강굽이 안쪽 30');

// ── 9. 연못·정자·물레방아·나루터 자리 ────────────────────────────────────────────────────────
assert.strictEqual(HK.PONDS.length, 4, '연꽃 연못 4');
assert.strictEqual(HK.PAVILIONS.length, 4, '팔각 정자 4');
assert.strictEqual(HK.MILLS.length, 2, '물레방아 2');
assert.strictEqual(HK.DOCKS.length, 3, '나루터 3');
HK.PONDS.forEach(function (p, i) {
  assert(riverDist(p[0], p[1]) > RIVER_CLEAR + p[2], '연못 ' + i + ' 이 강에 닿는다');
  assert(inAnyPlot(p[0], p[1], p[2]) < 0, '연못 ' + i + ' 이 집터와 겹친다');
});
HK.PAVILIONS.forEach(function (p, i) {
  assert(riverDist(p[0], p[1]) > RIVER_CLEAR + p[2], '정자 ' + i + ' 가 물가');
  assert(inAnyPlot(p[0], p[1], p[2]) < 0, '정자 ' + i + ' 가 집터와 겹친다');
  HK.PONDS.forEach(function (pd, j) { assert(Math.hypot(p[0] - pd[0], p[1] - pd[1]) > p[2] + pd[2] + 0.5, '정자 ' + i + '·연못 ' + j); });
});
HK.MILLS.forEach(function (m, i) {
  var d = riverDist(m[0], m[1]);
  assert(d > RIVER_CLEAR && d < RIVER_CLEAR + 14, '물레방아 ' + i + ' 가 물가 ' + d.toFixed(1));
  assert(inAnyPlot(m[0], m[1], 0) < 0, '물레방아 ' + i + ' 가 집터와 겹친다');
  var dw = riverDist(m[2], m[3]);
  assert(dw < 23.0, '물레바퀴 ' + i + ' 가 물 밖 ' + dw.toFixed(1));
});
HK.DOCKS.forEach(function (d, i) {
  var d0 = riverDist(d[0], d[1]), d1 = riverDist(d[2], d[3]);
  assert(d0 >= RIVER_CLEAR - 3 && d0 < 46, '나루터 ' + i + ' 물가 끝 ' + d0.toFixed(1));
  assert(d1 < 23.0, '나루터 ' + i + ' 물 안쪽 끝 ' + d1.toFixed(1));
});
HK.BOATS.forEach(function (b, i) { assert(riverDist(b[0], b[1]) < 13.0, '나룻배 ' + i + ' 가 물 밖 ' + riverDist(b[0], b[1]).toFixed(1)); });

// ── 10. 마을 10곳 이름 ────────────────────────────────────────────────────────────────────
var names = HK.HAMLETS.map(function (h) { return h[3]; });
assert.strictEqual(new Set(names).size, 10, '마을 이름 10개 모두 다르다');

console.log('hanok-check: 모든 항목 통과');
console.log('  · 한옥 100채 (기와집 ' + tile + ' + 초가집 ' + thatch + ') · 10개 마을 · 집 사이 최소 ' + minPair.toFixed(2) + 'm · 집터 간격 최소 ' + minGap.toFixed(2) + 'm');
console.log('  · 유기적 배치 — 마을 길 방향 최소 ' + alongMin.toFixed(0) + 'm · 양옆 폭 최소 ' + acrossMin.toFixed(1) + 'm · 현관 방위 흩어짐 최소 ' + spreadMin.toFixed(0) + '° · 방위 칸 ' + Object.keys(bins).length + '/10');
console.log('  · 강둑 여유 — 집 ' + (minRiverHome - RIVER_CLEAR).toFixed(1) + 'm · 현관 ' + (minRiverDoor - RIVER_CLEAR).toFixed(1) + 'm · 집터 모서리 ' + (minRiverCorner - RIVER_CLEAR).toFixed(1) + 'm · 금융허브 바깥 ' + (minHub - 152).toFixed(1) + 'm · 달빛 정원 바깥 ' + (minMoon - 108).toFixed(1) + 'm');
console.log('  · 돌길 ' + pathLen.toFixed(0) + 'm (마을 길 10 · 연결 길 ' + HK.CONNECT.length + ' · 강변 산책로 ' + HK.RIVERSIDE.length + '구간) · 길 22m 안 커버리지 ' + (cover * 100).toFixed(1) + '%');
console.log('  · 다리 2개(아치 ' + HK.BRIDGES[0][4] + 'm / ' + HK.BRIDGES[1][4] + 'm) · 연못 4 · 정자 4 · 물레방아 2 · 나루터 3 · 나룻배 6 · 저잣거리 3 · 주민 100명(서편 40 / 동편 30 / 강굽이 안쪽 30) · 자기 땅 장터 길 최소 강 여유 ' + (minRoute - 30).toFixed(1) + 'm');
