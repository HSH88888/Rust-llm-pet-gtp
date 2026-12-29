// v5.9.17 — 🛸 우주 마을 10배 확장 「에코 헥사 스카이 시티」 배치 · 이격 · 궤도/셔틀 경로 · 연출 검사 (외부 의존성 0)
//
//   node tools/spacecity-check.cjs
//
//  rocket.js 의 상수(중앙 대돔 96m · 방사형 6윙 225m · 유리 스카이 튜브 · 도킹 152/200m)를 그대로 읽어
//    · 10배 규모(면적비 ≥ 9) · 6윙 60° 간격 · 윙↔윙 · 튜브↔돔/윙 · 도킹 베이 겹침 0
//    · 궤도 비행 전용 로켓 경로(orbit.js worldPose)와 도시 여유
//    · EVA 10기 궤적(윙 유리 돔 밖 · 중앙 대돔 밖 · 도킹 베이/스타쉽 비켜섬)
//    · 왕복 셔틀 2대 경로(도킹 항만 ↔ 전용 궤도 발사장 위 · 끊김 없음 · 22초 엇갈림 · 구조물 비켜섬)
//  를 계산으로 검증한다. DOM·WebGL 없이 순수 계산만 한다.
'use strict';

var fs = require('fs');
var assert = require('assert');
var path = require('path');
var ROOT = path.join(__dirname, '..');
var SRC = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/rocket.js'), 'utf8');

// ── 1. 상수 — rocket.js 원문에서 그대로 확인 ────────────────────────────────
function has(re) { assert(re.test(SRC), 'rocket.js 에 없음: ' + re); }
has(/const HAB = \[1205, 1800, -60\];/);
has(/const HAB_DOCK_R = 152, HAB_APPROACH_R = 200;/);
has(/const HAB_DOME_R = 96, HAB_PLAT_R = 104/);
has(/const WING_R = 225, WING_DOME_R = 44, WING_PLAT_R = 50/);
has(/const HAB_TUBE_Y = 4\.0, HAB_TUBE_R = 5\.2, HAB_TUBE_R0 = 100, HAB_TUBE_R1 = WING_R - WING_DOME_R \+ 3;/);
['observ', 'solar', 'garden', 'hotel', 'farm', 'eva'].forEach(function (k) { has(new RegExp("\\{ k: '" + k + "',\\s+a: \\d+")); });
has(/grp\.visible = false; grp\.name = 'spaceDyn'/);
has(/const EVA_N = 10, GUEST_N = 8, SHUTTLE_N = 2, SHUTTLE_CYCLE = 44;/);
has(/function shuttlePose\(clk, k\)/);
has(/M\.spaceCity = \{/);

const HAB = [1205, 1800, -60];
const YAW = Math.atan2(1262 - HAB[0], -180 - HAB[2]);
const CY = Math.cos(YAW), SY = Math.sin(YAW);
function habWorld(lx, ly, lz) { return [HAB[0] + lx * CY + lz * SY, HAB[1] + ly, HAB[2] - lx * SY + lz * CY]; }
const D2R = Math.PI / 180;
const DOME_R = 96, PLAT_R = 104, DOME_TOP = .4 + DOME_R * .72;
const WING_R = 225, WING_DOME_R = 44, WING_PLAT_R = 50, WING_TOP = .3 + WING_DOME_R * .78;
const TUBE_R = 5.2, TUBE_R0 = 100, TUBE_R1 = WING_R - WING_DOME_R + 3;
const DOCK_R = 152, APPROACH_R = 200, DOCK_Y = HAB[1] - 18;
const WINGS = [
  { k: 'observ', a: 30 }, { k: 'solar', a: 90 }, { k: 'garden', a: 150 },
  { k: 'hotel', a: 210 }, { k: 'farm', a: 270 }, { k: 'eva', a: 330 }
];
function wingLocal(a, r) { return [Math.sin(a * D2R) * r, Math.cos(a * D2R) * r]; }
function wingWorld(w, r) { var p = wingLocal(w.a, r || WING_R); return habWorld(p[0], 0, p[1]); }
function hdist(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

// ── 2. 10배 규모 · 6윙 배치 ────────────────────────────────────────────────
const OLD_R = 100;                                   // v5.9.16 도시 바깥 반지름(태양광 날개 끝 99 · 포드 87)
const CITY_R = 340;                                  // v5.9.17 도시 바깥 반지름(태양광 어레이 끝 ~323 · 여유)
assert(DOME_R >= 46 * 2, 'central dome doubled: ' + DOME_R);
const areaRatio = Math.pow(CITY_R / OLD_R, 2);
assert(areaRatio >= 9, 'area ratio ~10x: ' + areaRatio);
for (var i = 0; i < WINGS.length; i++) {
  var w = WINGS[i], w2 = WINGS[(i + 1) % WINGS.length];
  var A = wingLocal(w.a, WING_R), B = wingLocal(w2.a, WING_R);
  var gap = hdist(A[0], A[1], B[0], B[1]) - 2 * (WING_PLAT_R + 2.0);
  assert(gap > 100, 'wing ' + w.k + '↔' + w2.k + ' platform gap ' + gap.toFixed(1));
}
for (var k2 = 0; k2 < WINGS.length; k2++) assert(WINGS[k2].a === 30 + k2 * 60, '60° spacing ' + WINGS[k2].k);
// 도시가 궤도 별무리(반지름 560m~)보다 한참 안쪽
assert(CITY_R < 560 - 100, 'city inside star halo: ' + CITY_R);

// ── 3. 튜브 · 도킹 베이 ────────────────────────────────────────────────────
assert(TUBE_R0 >= DOME_R && TUBE_R0 <= PLAT_R - 2 + 1e-9, 'tube starts inside base ring / outside glass: ' + TUBE_R0);
assert(TUBE_R1 >= WING_R - WING_DOME_R, 'tube reaches wing dome: ' + TUBE_R1);
assert(TUBE_R < Math.sin(30 * D2R) * TUBE_R1 - 10, 'tube clears neighbour tube');
// 도킹 플랫폼(반지름 18.6) ↔ 에바 윙 플랫폼 / 중앙 대돔
var dockPt = habWorld(0, -18, DOCK_R);
var evaW = wingWorld(WINGS[5], WING_R);
var dockGapWing = hdist(dockPt[0], dockPt[2], evaW[0], evaW[2]) - 18.6 - (WING_PLAT_R + 2);
assert(dockGapWing > 30, 'dock↔eva wing gap ' + dockGapWing.toFixed(1));
assert(DOCK_R - 18.6 > PLAT_R + 2 + 20, 'dock clears central platform: ' + (DOCK_R - 18.6 - (PLAT_R + 2)));
assert(APPROACH_R > DOCK_R + 40, 'approach lane length ' + (APPROACH_R - DOCK_R));

// ── 4. 궤도 비행 전용 로켓 경로(orbit.js) 여유 ──────────────────────────────
var T = require(path.join(ROOT, 'android/app/src/main/assets/three.min.js'));
var M = {}; global.window = { MV: M, THREE: T };
eval(fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/orbit.js'), 'utf8'));
var O = M.orbit, TL = O.timeline;
var habMinBand = 1e9, habMinCity = 1e9;
['liftoff', 'pitchover', 'fall', 'touch'].forEach(function (ph) {
  var Tm = { liftoff: TL.LO_T, pitchover: TL.PO_T, fall: TL.FALL_T, touch: TL.TOUCH_T }[ph];
  for (var t = 0; t <= Tm; t += 0.02) {
    var p = O.worldPose(ph, t);
    if (p.y > 1500 && p.y < 2100) habMinBand = Math.min(habMinBand, hdist(p.x, p.z, HAB[0], HAB[2]));
    if (p.y > HAB[1] - 36 && p.y < HAB[1] + DOME_TOP + 12) habMinCity = Math.min(habMinCity, hdist(p.x, p.z, HAB[0], HAB[2]));
  }
});
assert(habMinBand > 250, 'orbit-check band clearance ' + habMinBand);
assert(habMinCity > CITY_R + 150, 'orbit path clears city by ' + (habMinCity - CITY_R).toFixed(0) + 'm (band ' + habMinCity.toFixed(0) + ')');
// 태양광 어레이 끝(윙 solar 90° · 안쪽 +97m) ↔ 궤도 경로(밴드 최근접점)
var solW = wingWorld(WINGS[1], WING_R + 97);
var bandMin = 1e9;
['pitchover', 'fall'].forEach(function (ph) {
  var Tm = ph === 'pitchover' ? TL.PO_T : TL.FALL_T;
  for (var t = 0; t <= Tm; t += 0.02) {
    var q = O.worldPose(ph, t);
    if (q.y > 1400 && q.y < 2200) bandMin = Math.min(bandMin, hdist(q.x, q.z, solW[0], solW[2]));
  }
});
assert(bandMin > 120, 'solar array tip ↔ orbit path ' + bandMin.toFixed(0));

// ── 5. EVA 10기 궤적 — 윙 밖을 돌며 구조물을 피한다 ─────────────────────────
function evaAt(clk) {
  var o = [];
  for (var i = 0; i < 10; i++) {
    var ang = (i / 9 * 200 - 100) * D2R;
    var phi = ang + .16 * Math.sin(clk * .13 + i * 1.7);
    var rr = 56 + (i % 4) * 9 + 4.5 * Math.sin(clk * .19 + i * .8);
    var lx = Math.sin(phi) * rr, lz = Math.cos(phi) * rr;
    var ly = 8 + (i % 5) * 5.4 + 3.2 * Math.sin(clk * .25 + i * 2.1);
    // 에바 윙 로컬 → 거주지 로컬 → 세계: 윙 중심 + 회전 a
    var ca = Math.cos(330 * D2R), sa = Math.sin(330 * D2R);
    var wx = Math.sin(330 * D2R) * WING_R + lx * ca + lz * sa;
    var wz = Math.cos(330 * D2R) * WING_R - lx * sa + lz * ca;
    var W = habWorld(wx, ly, wz);
    o.push([W[0], W[1], W[2], rr]);
  }
  return o;
}
var evaMinWing = 1e9, evaMinCenter = 1e9, evaMinDock = 1e9;
for (var clk = 0; clk < 120; clk += 0.5) {
  var es = evaAt(clk);
  for (var j = 0; j < es.length; j++) {
    var e = es[j];
    evaMinWing = Math.min(evaMinWing, e[3] - WING_DOME_R);
    evaMinCenter = Math.min(evaMinCenter, hdist(e[0], e[2], HAB[0], HAB[2]) - DOME_R);
    evaMinDock = Math.min(evaMinDock, hdist(e[0], e[2], dockPt[0], dockPt[2]) - (18.6 + 4.6 + 1.5));
  }
}
assert(evaMinWing > 5, 'EVA outside wing glass by ' + evaMinWing.toFixed(1));
assert(evaMinCenter > 30, 'EVA clear of central dome by ' + evaMinCenter.toFixed(1));
assert(evaMinDock > 10, 'EVA clear of dock / docked starship by ' + evaMinDock.toFixed(1));

// ── 6. 왕복 셔틀 2대 — cubic 베지어 경로 · 22초 엇갈림 · 끊김 없음 ──────────
function mod(x, m) { return ((x % m) + m) % m; }
function ease(u) { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }
var dk = habWorld(Math.sin(330 * D2R) * (WING_R + 58), 16, Math.cos(330 * D2R) * (WING_R + 58));
var gp = [1320, 170, -162];
var GX = gp[0] - dk[0], GZ = gp[2] - dk[2];
var P1 = [dk[0] + GX * .6, dk[1] - 40, dk[2] + GZ * .6];
var P2 = [gp[0] - GX * .4, gp[1] + 420, gp[2] - GZ * .4];
function cb(u, a, b, c, d) { var v = 1 - u; return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d; }
function cbt(u, a, b, c, d) { var v = 1 - u; return 3 * v * v * (b - a) + 6 * v * u * (c - b) + 3 * u * u * (d - c); }
var SYAW = Math.atan2(dk[0] - gp[0], dk[2] - gp[2]);
function spose(clk, k) {
  var A = 5, D = 16, G = 3, U = 16, t = mod(clk + k * 22, 44);
  if (t < A || t >= A + D + G + U) { var td = t < A ? t : t - (A + D + G + U); return { x: dk[0], y: dk[1], z: dk[2], yaw: SYAW + Math.PI * ease(td / 2.5), pitch: 0, phase: 'dwell', thrust: .06 }; }
  if (t >= A + D && t < A + D + G) return { x: gp[0], y: gp[1], z: gp[2], yaw: SYAW + Math.PI * (1 - ease((t - A - D) / G)), pitch: 0, phase: 'ground', thrust: .2 };
  var down = t < A + D, u = down ? ease((t - A) / D) : 1 - ease((t - A - D - G) / U), sx = down ? 1 : -1;
  var tx = cbt(u, dk[0], P1[0], P2[0], gp[0]) * sx, ty = cbt(u, dk[1], P1[1], P2[1], gp[1]) * sx, tz = cbt(u, dk[2], P1[2], P2[2], gp[2]) * sx;
  return { x: cb(u, dk[0], P1[0], P2[0], gp[0]), y: cb(u, dk[1], P1[1], P2[1], gp[1]), z: cb(u, dk[2], P1[2], P2[2], gp[2]),
    yaw: Math.atan2(tx, tz), pitch: Math.max(-1.05, Math.min(1.05, Math.atan2(ty, Math.hypot(tx, tz) || 1e-6))), phase: down ? 'descend' : 'ascend', thrust: down ? .3 : 1 };
}
var maxStep = 0, minY = 1e9, minCity = 1e9, phases = {}, prev = null, maxYawJump = 0, prevYaw = null;
for (var tt = 0; tt < 44; tt += 1 / 60) {
  var q0 = spose(tt, 0), q1 = spose(tt, 1);
  ['x', 'y', 'z', 'pitch', 'thrust'].forEach(function (key) { assert(isFinite(q0[key]) && isFinite(q1[key]), 'shuttle NaN ' + key); });
  assert(q0.thrust >= 0 && q0.thrust <= 1, 'thrust range');
  assert(Math.abs(q0.pitch) <= 1.55, 'pitch <= ~88°: '  + (q0.pitch * 57.3).toFixed(1));
  assert(Math.abs(q0.y - dk[1]) < 2 || Math.abs(q0.y - gp[1]) < 1 || q0.y < dk[1] + 1, 'altitude bounds');
  minY = Math.min(minY, q0.y);
  phases[q0.phase] = (phases[q0.phase] || 0) + 1;
  if (q0.y > HAB[1] - 28) {
    // 도시 고도대 — 기준(도킹 항만)을 뺀 나머지는 도시 반지름 340 밖
    minCity = Math.min(minCity, hdist(q0.x, q0.z, HAB[0], HAB[2]));
  }
  if (prev) maxStep = Math.max(maxStep, Math.hypot(q0.x - prev.x, q0.y - prev.y, q0.z - prev.z));
  prev = q0;
  if (prevYaw !== null) { var dy = Math.abs(Math.atan2(Math.sin(q0.yaw - prevYaw), Math.cos(q0.yaw - prevYaw))); maxYawJump = Math.max(maxYawJump, dy); }
  prevYaw = q0.yaw;
}
assert(maxStep < 6, '60fps max step ' + maxStep.toFixed(2));
assert(maxYawJump < 0.05, 'no yaw flip (rad/frame) ' + maxYawJump.toFixed(4));
assert(minCity > 258, 'shuttle near city band stays at dock side (hull bottom −28 · dock r 284): ' + minCity.toFixed(0));
assert(minY > 120, 'shuttle stays above launch tower (62m): ' + minY.toFixed(0));
assert(Math.abs(spose(0, 0).x - dk[0]) < 1e-6 && spose(0, 0).phase === 'dwell', 'k=0 dwells at dock at t=0');
assert(spose(0, 1).phase === 'ground', 'k=1 is on the ground hover at t=0 (22s stagger)');
['dwell', 'descend', 'ground', 'ascend'].forEach(function (ph) { assert(phases[ph] > 20, 'phase seen: ' + ph); });
// 지구 상공 정지점은 전용 궤도 발사장 바로 위
assert(hdist(gp[0], gp[2], 1320, -162) < 1e-9 && gp[1] > 60, 'ground hover above orbit pad');
// 도킹 정차점은 에바 윙 항만 부두 바로 위
assert(hdist(dk[0], dk[2], evaW[0], evaW[2]) > 50 && hdist(dk[0], dk[2], evaW[0], evaW[2]) < 70, 'dock hover above the gantry pier');

console.log(JSON.stringify({
  scale: { domeR: DOME_R, domeTop: +DOME_TOP.toFixed(1), wingR: WING_R, wingDomeR: WING_DOME_R, cityR: CITY_R, areaRatio: +areaRatio.toFixed(1) },
  clearance: { wingGap: +gap.toFixed(1), dockWing: +dockGapWing.toFixed(1), orbitBand: Math.round(habMinBand), orbitCityBand: Math.round(habMinCity), solarTip: Math.round(bandMin) },
  eva: { wing: +evaMinWing.toFixed(1), center: +evaMinCenter.toFixed(1), dock: +evaMinDock.toFixed(1) },
  shuttle: { maxStep: +maxStep.toFixed(2), minY: Math.round(minY), phases: phases }
}, null, 1));
console.log('spacecity-check: 모든 항목 통과');
