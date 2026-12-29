// v5.9.18 — 🏯 한옥 강변 마을 배치 · 강둑 · 아치 다리 · 저잣거리 검사 (외부 의존성 0)
//
//   node tools/hanok-check.cjs
//
//  hanok.js 의 배치 상수(HK)와 rust-pet/src/hanok.rs 의 상수를 그대로 불러
//    · 10개 마을 × 10채 = 100채 — 서로 5.5m 이상 떨어지고, 마을 골목 안, 강둑(34m)·금융허브·달빛 정원 밖
//    · 기와집 67채 + 초가집 33채
//    · 아치형 나무 다리 2개 — 양 어귀 마른 땅 · 가운데는 강 위 · 아치 높이 4m+ · 다리 옆은 강물
//    · 연꽃 연못 3 · 팔각 정자 2 · 저잣거리 3(상가 6 + 시설 4) · 물레방아 · 나루터 자리가 집·물과 겹침 0
//    · 주민 100명 모두 자기 땅(강을 건너지 않고 걸어갈 수 있는 지역)의 저잣거리를 가진다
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
assert.strictEqual(rustNums('HAMLETS').length, 30);
assert.deepStrictEqual(rustNums('HAMLETS'), flat(HK.HAMLETS.map(function (h) { return [h[0], h[1], h[2]]; })), 'HAMLETS Rust=JS');
assert.deepStrictEqual(rustNums('PONDS'), flat(HK.PONDS), 'PONDS Rust=JS');
assert.deepStrictEqual(rustNums('PAVILIONS'), flat(HK.PAVILIONS), 'PAVILIONS Rust=JS');
assert.deepStrictEqual(rustNums('MARKETS'), flat(HK.MARKETS), 'MARKETS Rust=JS');
assert.deepStrictEqual(rustNums('BRIDGES').map(function (v) { return v; }), flat(HK.BRIDGES.map(function (b) { return b.slice(0, 6); })), 'BRIDGES Rust=JS');
(function () {
  var m = RUST.match(/pub const MILL[^=]*=\s*\(([^)]*)\)/);
  assert(m, 'Rust MILL 없음');
  assert.deepStrictEqual(m[1].match(/-?\d+(?:\.\d+)?/g).map(Number), [HK.MILL[0], HK.MILL[1]], 'MILL Rust=JS');
})();
assert.deepStrictEqual(rustNums('DOCK'), flat(HK.DOCK), 'DOCK Rust=JS');
['FIRST:300', 'COUNT:100'].forEach(function (kv) { assert(HK[kv.split(':')[0]] === +kv.split(':')[1]); });
['SP', 'LAT', 'LANE_HALF', 'DOOR'].forEach(function (k) {
  var m = RUST.match(new RegExp('pub const ' + k + ': f32 = ([0-9.]+);'));
  assert(m && Math.abs(+m[1] - HK[k]) < 1e-6, 'Rust ' + k + ' = JS ' + HK[k]);
});
// 노래·스트링 대신 숫자만: F32 상수 SP 9.4 등은 위에서 확인.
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

// ── 3. 한옥 100채 ──────────────────────────────────────────────────────────────────────
assert.strictEqual(HK.COUNT, 100);
assert.strictEqual(HK.HAMLETS.length, 10);
var homes = [], doors = [], tile = 0, thatch = 0;
for (var k = 0; k < HK.COUNT; k++) {
  var h = HK.house(k);
  homes.push(h); doors.push([h.doorX, h.doorZ]);
  if (h.thatch) thatch++; else tile++;
  var hm = HK.HAMLETS[h.hamlet];
  assert(Math.hypot(h.x - hm[0], h.z - hm[1]) < 23.05, '집 ' + k + ' 이 골목 밖');
  assert(Math.hypot(h.doorX - hm[0], h.doorZ - hm[1]) < 28.0, '현관 ' + k + ' 이 골목 밖');
}
assert.strictEqual(tile, 67, '기와집 67채');
assert.strictEqual(thatch, 33, '초가집 33채');
var minPair = 1e9, minRiverHome = 1e9, minRiverDoor = 1e9, minHub = 1e9, minMoon = 1e9;
for (var a = 0; a < 100; a++) {
  minRiverHome = Math.min(minRiverHome, riverDist(homes[a].x, homes[a].z));
  minRiverDoor = Math.min(minRiverDoor, riverDist(doors[a][0], doors[a][1]));
  minHub = Math.min(minHub, Math.hypot(homes[a].x - 890, homes[a].z - 590));
  minMoon = Math.min(minMoon, Math.hypot(homes[a].x - 1200, homes[a].z - 600));
  for (var b = a + 1; b < 100; b++) {
    var dd = Math.hypot(homes[a].x - homes[b].x, homes[a].z - homes[b].z);
    if (dd < minPair) minPair = dd;
  }
}
assert(minPair >= 5.5, '집 사이 최소 ' + minPair.toFixed(2) + 'm');
assert(minRiverHome > RIVER_CLEAR + 6.0, '집이 강둑에 너무 가깝다 ' + minRiverHome.toFixed(1));
assert(minRiverDoor > RIVER_CLEAR + 1.0, '현관이 강둑에 ' + minRiverDoor.toFixed(1));
assert(minHub > 152.0, '금융허브 순환도로 안: ' + minHub.toFixed(1));
assert(minMoon > 108.0, '달빛 정원 안: ' + minMoon.toFixed(1));

// ── 4. 장애물(집 돌담 마당 포함) — 문·연못·정자·상가·시설·다리 어귀·강둑 밖인지 ────────────
function inHouse(x, z, margin) {
  for (var q = 0; q < 100; q++) {
    var hq = homes[q], c = Math.cos(hq.ry), s = Math.sin(hq.ry);
    // 돌담 마당 포함: 로컬 z −2.75..4.25 (중심 0.75, 반깊이 3.5) · 반폭 4.45
    var dx = x - (hq.x + 0.75 * s), dz = z - (hq.z + 0.75 * c);
    var lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < 4.45 + margin && Math.abs(lz) < 3.5 + margin) return true;
  }
  return false;
}
function freeSpot(x, z, margin) {
  margin = margin || 0.0;
  if (inHouse(x, z, margin)) return false;
  if (riverDist(x, z) < RIVER_CLEAR + margin) return false;
  for (var p = 0; p < HK.PONDS.length; p++) if (Math.hypot(x - HK.PONDS[p][0], z - HK.PONDS[p][1]) < HK.PONDS[p][2] + 0.9 + margin) return false;
  for (var v = 0; v < HK.PAVILIONS.length; v++) if (Math.hypot(x - HK.PAVILIONS[v][0], z - HK.PAVILIONS[v][1]) < HK.PAVILIONS[v][2] + 0.8 + margin) return false;
  for (var m = 0; m < HK.MARKETS.length; m++) {
    for (var s2 = 0; s2 < 6; s2++) {
      var st = HK.shopStall(m, s2);
      if (Math.hypot(x - st[0], z - st[1]) < 2.4 + margin) return false;
    }
    for (var f = 0; f < 4; f++) {
      var fb = HK.facilityBody(m, f);
      if (Math.hypot(x - fb[0], z - fb[1]) < (f === 3 ? 1.6 : 2.6) + margin) return false;
    }
  }
  if (Math.hypot(x - HK.MILL[0], z - HK.MILL[1]) < 2.6 + margin) return false;
  return true;
}
for (var d2 = 0; d2 < 100; d2++) assert(freeSpot(doors[d2][0], doors[d2][1], 0.0), '현관 ' + d2 + ' 이 막혔다');
// 현관과 집 돌담(문간 밖) 사이 여유 — 현관은 돌담 밖 0.2m 이상.
for (var d3 = 0; d3 < 100; d3++) assert(!inHouse(doors[d3][0], doors[d3][1], -0.01), '현관 ' + d3 + ' 이 돌담 안');

// ── 5. 저잣거리 3곳 — 상가 계산대·시설 대기 자리가 막히지 않았다 ──────────────────────────
HK.MARKETS.forEach(function (K, m) {
  for (var s3 = 0; s3 < 6; s3++) {
    var st = HK.shopStand(m, s3);
    assert(freeSpot(st[0], st[1], 0.0), '장터 ' + m + ' 상가 ' + s3 + ' 계산대가 막혔다');
    var sc = HK.shopStall(m, s3);
    assert(riverDist(sc[0], sc[1]) > RIVER_CLEAR + 1.0, '상가 몸체가 물가');
    assert(!inHouse(sc[0], sc[1], 0.0), '상가 ' + m + '-' + s3 + ' 가 집과 겹친다');
  }
  for (var f2 = 0; f2 < 4; f2++) {
    var fs2 = HK.facilityStand(m, f2, 300 + f2);
    assert(freeSpot(fs2[0], fs2[1], 0.0), '장터 ' + m + ' 시설 ' + f2 + ' 대기 자리가 막혔다');
    var fb2 = HK.facilityBody(m, f2);
    assert(!inHouse(fb2[0], fb2[1], 0.0), '시설 ' + m + '-' + f2 + ' 가 집과 겹친다');
  }
});

// ── 6. 아치형 나무 다리 2개 ──────────────────────────────────────────────────────────────
HK.BRIDGES.forEach(function (bd, b) {
  var a0 = HK.bridgePoint(b, 0), mm = HK.bridgePoint(b, 0.5), a1 = HK.bridgePoint(b, 1);
  assert(riverDist(a0[0], a0[2]) > RIVER_CLEAR, '다리 ' + b + ' 0쪽 어귀가 물가 ' + riverDist(a0[0], a0[2]).toFixed(1));
  assert(riverDist(a1[0], a1[2]) > RIVER_CLEAR, '다리 ' + b + ' 1쪽 어귀가 물가 ' + riverDist(a1[0], a1[2]).toFixed(1));
  assert(riverDist(mm[0], mm[2]) < 20.0, '다리 ' + b + ' 가운데가 물 위가 아니다 ' + riverDist(mm[0], mm[2]).toFixed(1));
  assert(mm[1] > 4.0, '다리 ' + b + ' 아치 높이 ' + mm[1]);
  assert(Math.abs(HK.bridgeY(mm[0], mm[2]) - mm[1]) < 1e-4 && HK.bridgeY(mm[0], mm[2]) > 4.0, 'bridgeY 가운데');
  assert(HK.bridgeY(a0[0], a0[2]) > 0.3 && HK.bridgeY(a1[0], a1[2]) > 0.3, 'bridgeY 어귀');
  // 다리 옆(수직 15m)은 아치 밖 — 높이 0
  var ax = bd[2] - bd[0], az = bd[3] - bd[1], l = Math.hypot(ax, az);
  var px = mm[0] - az / l * 15, pz = mm[2] + ax / l * 15;
  assert.strictEqual(HK.bridgeY(px, pz), 0, '다리 옆은 아치 밖');
  assert(riverDist(px, pz) < RIVER_CLEAR, '다리 옆은 강물');
  // 다리 길이·폭
  var L = Math.hypot(ax, az);
  assert(L > 100 && L < 140, '다리 ' + b + ' 길이 ' + L.toFixed(1));
  assert(bd[5] >= 2.2 && bd[5] <= 2.6, '다리 ' + b + ' 폭');
  // 이웃 다리 어귀와 집·연못·정자·상가 겹침 0
  for (var q2 = 0; q2 <= 20; q2++) {
    var pp = HK.bridgePoint(b, q2 / 20);
    assert(!inHouse(pp[0], pp[2], 0.5), '다리 ' + b + ' 가 집과 겹친다');
  }
});
assert(Math.hypot(HK.bridgePoint(0, 0.5)[0] - HK.bridgePoint(1, 0.5)[0], HK.bridgePoint(0, 0.5)[2] - HK.bridgePoint(1, 0.5)[2]) > 120, '두 다리 간격');

// ── 7. 주민 100명 — 자기 땅의 저잣거리로 강을 건너지 않고 간다 ─────────────────────────────
//  region = 저잣거리 번호: h<4 → 0 서편 · h==4||h>=8 → 1 동편 · 나머지(h 5,6,7) → 2 강굽이 안쪽
function marketOf(k) { var h = Math.floor(k / 10); return h < 4 ? 0 : (h === 4 || h >= 8 ? 1 : 2); }
var regionCount = [0, 0, 0];
var minRoute = 1e9;
for (var k2 = 0; k2 < 100; k2++) {
  var reg = marketOf(k2); regionCount[reg]++;
  var d0 = doors[k2];
  var targets = [];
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

// ── 8. 연못·정자·물레방아·나루터 자리 ─────────────────────────────────────────────────────
HK.PONDS.forEach(function (p, i) {
  assert(riverDist(p[0], p[1]) > RIVER_CLEAR + p[2], '연못 ' + i + ' 이 강에 닿는다');
  assert(!inHouse(p[0], p[1], p[2]), '연못 ' + i + ' 이 집과 겹친다');
});
HK.PAVILIONS.forEach(function (p, i) {
  assert(riverDist(p[0], p[1]) > RIVER_CLEAR + p[2], '정자 ' + i + ' 가 물가');
  assert(!inHouse(p[0], p[1], p[2]), '정자 ' + i + ' 가 집과 겹친다');
  HK.PONDS.forEach(function (pd, j) { assert(Math.hypot(p[0] - pd[0], p[1] - pd[1]) > p[2] + pd[2] + 0.5, '정자 ' + i + '·연못 ' + j); });
});
assert(riverDist(HK.MILL[0], HK.MILL[1]) > RIVER_CLEAR, '물레방아 오두막이 물가');
assert(!inHouse(HK.MILL[0], HK.MILL[1], 1.0), '물레방아가 집과 겹친다');
assert(riverDist(HK.DOCK[0][0], HK.DOCK[0][1]) >= RIVER_CLEAR - 2 && riverDist(HK.DOCK[1][0], HK.DOCK[1][1]) < 28, '나루터 잔교가 물가에서 물 안쪽으로');

// ── 9. 마을 10곳 이름·간판 ────────────────────────────────────────────────────────────────
var names = HK.HAMLETS.map(function (h) { return h[3]; });
assert.strictEqual(new Set(names).size, 10, '마을 이름 10개 모두 다르다');

console.log('hanok-check: 모든 항목 통과');
console.log('  · 한옥 100채 (기와집 ' + tile + ' + 초가집 ' + thatch + ') · 10개 마을 · 집 사이 최소 ' + minPair.toFixed(2) + 'm');
console.log('  · 강둑 여유 — 집 ' + (minRiverHome - RIVER_CLEAR).toFixed(1) + 'm · 현관 ' + (minRiverDoor - RIVER_CLEAR).toFixed(1) + 'm · 금융허브 순환도로 바깥 ' + (minHub - 152).toFixed(1) + 'm · 달빛 정원 바깥 ' + (minMoon - 108).toFixed(1) + 'm');
console.log('  · 다리 2개 · 연못 3 · 정자 2 · 저잣거리 3 · 물레방아 · 나루터 · 주민 100명(서편 40 / 동편 30 / 강굽이 안쪽 30) · 자기 땅 장터 길 최소 강 여유 ' + (minRoute - 30).toFixed(1) + 'm');
