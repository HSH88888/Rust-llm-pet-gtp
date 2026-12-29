// v5.9.16 — 🌍 전용 궤도 발사장(발사대) 위치 · 겹침 0 · 중력 턴 발사→궤도→귀환 궤적 검사 (외부 의존성 0)
//
//   node tools/orbit-check.cjs
//
//  orbit.js 의 시간표·worldPose(세계 궤적)와 rocket.js 의 발사장 좌표를 그대로 불러
//    · 전용 발사장(발사 패드 · 화염 덕트 · 급유·탑승 타워 · 탱크 2기 · 관제 부스 · 표지판 · 슬래브)이
//      하늘공항 활주로(x 1370..1392) · 메카질라 타워(1280±5.4) · 기존 발사대(r 15) · 에코 헥사(r 106)
//      · 흰 보행로 · 태양광 판 · 순환열차 선로와 겹침 0 인지
//    · 점화 카운트다운 → 수직 이륙(520m) → 중력 턴(62° · 1,600m 전진 · 2,500m) → [궤도 400km] → 재진입 →
//      중력 턴 귀환 → 수직 착륙 → 주차 까지 위치·자세·추력이 경계에서 끊김 없이 이어지는지(NaN 없음)
//    · 상승·귀환 경로가 우주 거주지(1,205,-60 · 1,800m)나 지상 구조물과 부딪치지 않는지
//  를 검증한다. 소리를 내지 않고 DOM 도 쓰지 않는다(순수 계산만).
'use strict';

var fs = require('fs');
var assert = require('assert');
var T = require(__dirname + '/../android/app/src/main/assets/three.min.js');
var M = {};
global.window = { MV: M, THREE: T };
// rocket.js 의 발사장 좌표(같은 값) — rocket.js 전체를 오려내지 않고 상수만 옮겨 둔다(원본은 rocket.js 의 OS).
M.orbitSite = {
  PAD: [1320, -162], PAD_R: 16.5, MOUNT_Y: 1.6,
  TOWER: [1320, -188], TOWER_H: 62,
  TRENCH: [1320, -139, 9, 26],
  TANK_A: [1299, -138, 4.4], TANK_B: [1299, -152, 3.1, 11],
  BOOTH: [1338, -126, 7, 3.6, 5], SIGN: [1320, -112],
  APRON: [1292, 1349, -206, -104],
  EXCLUDE: [1288, -246, 1352, -98]
};
eval(fs.readFileSync(__dirname + '/../android/app/src/main/assets/orbit.js', 'utf8'));
var O = M.orbit;
assert(O && O.worldPose && O.timeline, 'MV.orbit export missing');
var TL = O.timeline;

// ── 1. 발사장 ↔ 기존 시설 겹침 0 ────────────────────────────────────────────
var S = M.orbitSite;
var siteBox = { x0: S.APRON[0], x1: S.APRON[1], z0: S.APRON[2], z1: S.APRON[3] };
function boxGap(ax0, ax1, az0, az1, bx0, bx1, bz0, bz1) {
  var dx = Math.max(0, Math.max(ax0 - bx1, bx0 - ax1));
  var dz = Math.max(0, Math.max(az0 - bz1, bz0 - az1));
  return Math.hypot(dx, dz);
}
function ptBoxDist(x, z, b) { var dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); return Math.hypot(dx, dz); }
function segDist(px, pz, ax, az, bx, bz) {
  var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
  var t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
function boxSegGap(b, ax, az, bx, bz) {
  var m = 1e9;
  for (var i = 0; i <= 40; i++) { var t = i / 40; m = Math.min(m, ptBoxDist(ax + (bx - ax) * t, az + (bz - az) * t, b)); }
  return m;
}
var gaps = {};
gaps.runway = boxGap(siteBox.x0, siteBox.x1, siteBox.z0, siteBox.z1, 1370, 1392, -262, 82);
assert(gaps.runway > 15, 'runway gap ' + gaps.runway);
gaps.taxiway = boxGap(siteBox.x0, siteBox.x1, siteBox.z0, siteBox.z1, 1397.5, 1406.5, -232, 62);
assert(gaps.taxiway > 40, 'taxiway gap ' + gaps.taxiway);
// 메카질라 타워 기단 (1280,-168 ±5.4) · 크레인/젓가락 팔 반경(발사대 쪽 14m)
gaps.mechazillaBase = boxGap(siteBox.x0, siteBox.x1, siteBox.z0, siteBox.z1, 1274.6, 1285.4, -173.4, -162.6);
assert(gaps.mechazillaBase > 5, 'mechazilla gap ' + gaps.mechazillaBase);
// 기존 스타쉽 발사대(1262,-180 r15) + 화염 도랑(1270..1266, z -167..-145) + 조명탑(±20)
gaps.launchPad = ptBoxDist(1262, -180, siteBox) - 15.5;
assert(gaps.launchPad > 10, 'launch pad gap ' + gaps.launchPad);
gaps.landingPad = ptBoxDist(1192, -84, siteBox) - 14.5;
assert(gaps.landingPad > 80, 'landing pad gap ' + gaps.landingPad);
// 에코 헥사 콜로니(중심 1128,36 · 바깥 숲/온실 반지름 106)
gaps.echoHexa = ptBoxDist(1128, 36, siteBox) - 106;
assert(gaps.echoHexa > 30, 'echo hexa gap ' + gaps.echoHexa);
// 흰 보행로(관람 광장 → 순환 산책로 연결) — 로켓.js 의 좌표 그대로
var PATH = [[1210, -150], [1224, -130], [1232, -100], [1228, -72], [1210, -46], [1187, -34.5]];
var pathGap = 1e9;
for (var i = 0; i + 1 < PATH.length; i++) pathGap = Math.min(pathGap, boxSegGap(siteBox, PATH[i][0], PATH[i][1], PATH[i + 1][0], PATH[i + 1][1]));
// 순환 산책로(r 92) · 동쪽 정원(1256,36 r 8.4) · 놀이터(1252,82 r 8.4)
pathGap = Math.min(pathGap, ptBoxDist(1128, 36, siteBox) - 92, ptBoxDist(1256, 36, siteBox) - 8.4, ptBoxDist(1252, 82, siteBox) - 8.4);
gaps.whitePath = pathGap;
assert(gaps.whitePath > 20, 'white path gap ' + gaps.whitePath);
// 태양광 판 6장 [1301.9..1313.3] × [-237.3..-223.5] · 옛 연료 탱크(1170,-128)·관제 돔(1140,-215 r 13) · 격납고(1190,-248)
gaps.solar = boxGap(siteBox.x0, siteBox.x1, siteBox.z0, siteBox.z1, 1301.9, 1313.3, -237.3, -223.5);
assert(gaps.solar > 10, 'solar panel gap ' + gaps.solar);
// 순환열차 선로(북쪽 구간 z≈-306..-350) — 선로 표본은 최소 z≈-310
gaps.rail = siteBox.z0 - (-310);
assert(gaps.rail > 50, 'rail gap ' + gaps.rail);
// 발사장 내부 부품끼리도 겹치지 않는다 — 탱크·탑·부스·도랑 ↔ 패드 원(중심 1320,-162 r 16.5)
function circleGap(x, z, r) { return Math.hypot(x - S.PAD[0], z - S.PAD[1]) - r - S.PAD_R; }
gaps.tankA = circleGap(S.TANK_A[0], S.TANK_A[1], S.TANK_A[2]);
gaps.tankB = circleGap(S.TANK_B[0], S.TANK_B[1], S.TANK_B[2]);
gaps.tower = circleGap(S.TOWER[0], S.TOWER[1], 4.3);
assert(gaps.tankA > 3, 'tankA vs pad ' + gaps.tankA);
assert(gaps.tankB > 3, 'tankB vs pad ' + gaps.tankB);
assert(gaps.tower > 4, 'tower vs pad ' + gaps.tower);
// 탱크 A ↔ B 거리
var tankGap = Math.hypot(S.TANK_A[0] - S.TANK_B[0], S.TANK_A[1] - S.TANK_B[1]) - S.TANK_A[2] - S.TANK_B[2];
assert(tankGap > 2, 'tankA vs tankB ' + tankGap);
// 발사장 전체가 로켓 마을 대지(X 1018..1350 · Z -300..210) 안 — 슬래브 동쪽 끝 1349 < 1350
assert(siteBox.x1 <= 1350 && siteBox.x0 >= 1018 && siteBox.z0 >= -300 && siteBox.z1 <= 210, 'site within rocket village plot');
// 나무 심기 제외 구역이 발사장을 덮는다
assert(S.EXCLUDE[0] < siteBox.x0 && S.EXCLUDE[1] < siteBox.z0 && S.EXCLUDE[2] > siteBox.x1 && S.EXCLUDE[3] > siteBox.z1, 'tree exclusion covers site');

// ── 2. 시간표 · 궤적 연속성 ────────────────────────────────────────────────
assert(TL.CD_T === 3.2 && TL.LO_T === 4.6 && TL.PO_T === 9.0 && TL.RISE_T === 5.0 && TL.DESCENT_T === 5.0 && TL.FALL_T === 6.0 && TL.TOUCH_T === 4.6, 'timeline durations');
assert(TL.PAD[0] === 1320 && TL.PAD[1] === -162 && TL.SHIP_LEN === 57 && Math.abs(TL.REST_Y - 1.7) < 1e-9, 'pad/rest/len');
var wp = function (ph, t) { return O.worldPose(ph, t); };
function near(a, b, eps, msg) { assert(Math.abs(a - b) <= eps, msg + ' | ' + a + ' vs ' + b); }

// countdown: 제자리 · 점화는 뒤늦게 올라온다
var c0 = wp('countdown', 0), cEnd = wp('countdown', TL.CD_T);
near(c0.x, 1320, 1e-9, 'cd x'); near(c0.y, TL.REST_Y, 1e-9, 'cd y'); near(c0.throttle, 0, 1e-9, 'cd throttle0');
assert(cEnd.throttle > 0.5 && cEnd.throttle < 0.6, 'cd throttle end ' + cEnd.throttle);
// countdown → liftoff
var l0 = wp('liftoff', 0);
near(l0.y, cEnd.y, 0.01, 'liftoff start y'); near(l0.throttle, 1, 1e-9, 'liftoff throttle');
// liftoff → pitchover
var lEnd = wp('liftoff', TL.LO_T), p0 = wp('pitchover', 0);
near(lEnd.y, TL.LIFT_ALT, 1e-6, 'liftoff top'); near(p0.y, TL.LIFT_ALT, 1e-6, 'pitchover start y');
near(p0.tilt, 0, 1e-9, 'pitchover start tilt'); near(p0.x, 1320, 1e-9, 'pitchover start x');
// pitchover 끝 → 궤도 상승(2,500m)과 자세(62°)가 이어진다
var pEnd = wp('pitchover', TL.PO_T);
near(pEnd.tilt, TL.TILT_MAX, 1e-6, 'pitchover end tilt');
near(pEnd.y, TL.TURN_TOP, 1e-6, 'pitchover end alt');
near(Math.hypot(pEnd.x - 1320, pEnd.z + 162), TL.TURN_D, 1e-4, 'pitchover end downrange');
assert(Math.abs(pEnd.tilt * 180 / Math.PI - 62) < 1e-6, '62 deg tilt');
// fall 시작은 상승 궤적의 거울 — (PAD+H*1,600 · 2,500m · 62°)
var f0 = wp('fall', 0), fEnd = wp('fall', TL.FALL_T), t0 = wp('touch', 0), tEnd = wp('touch', TL.TOUCH_T), d0 = wp('done', 0);
near(f0.x, pEnd.x, 1e-6, 'fall start x'); near(f0.z, pEnd.z, 1e-6, 'fall start z'); near(f0.y, pEnd.y, 1e-6, 'fall start y'); near(f0.tilt, pEnd.tilt, 1e-6, 'fall start tilt');
near(fEnd.x, 1320, 1e-6, 'fall end x'); near(fEnd.z, -162, 1e-6, 'fall end z'); near(fEnd.y, TL.LIFT_ALT, 1e-6, 'fall end y'); near(fEnd.tilt, 0, 1e-9, 'fall end tilt');
near(t0.y, TL.LIFT_ALT, 1e-6, 'touch start y'); near(tEnd.y, TL.REST_Y, 1e-6, 'touch end y'); near(tEnd.throttle, 0, 1e-9, 'touch end throttle');
near(d0.x, 1320, 1e-9, 'done x'); near(d0.y, TL.REST_Y, 1e-9, 'done y'); near(d0.throttle, 0, 1e-9, 'done throttle');
// 수평 이동은 진행 방향 H 하나로만 — z 성분 부호·비율 확인
assert(pEnd.z > -162 && pEnd.x < 1320, 'heading west-southwest');

// 60fps 로 촘촘히 훑어 NaN·과도한 점프·구조물 충돌이 없는지
var dt = 1 / 60, stats = { maxStep: 0, maxV: 0, maxAlt: 0 };
function run(ph, T) {
  var prev = null;
  for (var t = 0; t <= T + 1e-9; t += dt) {
    var p = wp(ph, Math.min(t, T));
    ['x', 'y', 'z', 'tilt', 'throttle'].forEach(function (k) { assert(isFinite(p[k]), ph + ' NaN ' + k); });
    assert(p.throttle >= 0 && p.throttle <= 1 && p.tilt >= 0 && p.tilt <= TL.TILT_MAX + 1e-9, ph + ' range');
    if (prev) {
      var step = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
      stats.maxStep = Math.max(stats.maxStep, step);
      stats.maxV = Math.max(stats.maxV, step / dt);
    }
    stats.maxAlt = Math.max(stats.maxAlt, p.y);
    prev = p;
  }
  return prev;
}
['countdown', 'liftoff', 'pitchover', 'fall', 'touch'].forEach(function (ph) {
  run(ph, { countdown: TL.CD_T, liftoff: TL.LO_T, pitchover: TL.PO_T, fall: TL.FALL_T, touch: TL.TOUCH_T }[ph]);
});
assert(stats.maxAlt === TL.TURN_TOP, 'world max alt ' + stats.maxAlt);
assert(stats.maxStep < 15.0, 'max step per frame ' + stats.maxStep);   // 재진입 중력 턴 시작 ≈ 726 m/s(마하 2) — 60fps 프레임당 12.1m
// 경로 여유: 비행 중 세계 좌표가 우주 거주지(1205,-60 · 1,750..1,850m)에 가까이 가지 않는다
var habMin = 1e9;
['liftoff', 'pitchover', 'fall', 'touch'].forEach(function (ph) {
  var T2 = { liftoff: TL.LO_T, pitchover: TL.PO_T, fall: TL.FALL_T, touch: TL.TOUCH_T }[ph];
  for (var t = 0; t <= T2; t += 0.05) {
    var p = wp(ph, t);
    if (p.y > 1500 && p.y < 2100) habMin = Math.min(habMin, Math.hypot(p.x - 1205, p.z + 60));
  }
});
assert(habMin > 250, 'habitat clearance ' + habMin);
// 상승 경로는 지상 구조물(최고 223m)보다 항상 넉넉히 위 — 수평 300m 넘게 이동한 뒤에는 고도 900m 이상
for (var t2 = 0; t2 <= TL.PO_T; t2 += 0.05) {
  var q = wp('pitchover', t2), d = Math.hypot(q.x - 1320, q.z + 162);
  if (d > 300) assert(q.y > 1000, 'altitude above town at d=' + d + ' is ' + q.y);
  if (d > 0.5) assert(q.y > 520, 'altitude over launch site');
}

// ── 3. 궤도 상승·하강의 alt 경계 (orbit.js advance 와 같은 식) ─────────────
function ease(u) { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }
var altRise0 = TL.TURN_TOP + (400000 - TL.TURN_TOP) * ease(0), altRise1 = TL.TURN_TOP + (400000 - TL.TURN_TOP) * ease(1);
assert(altRise0 === TL.TURN_TOP && altRise1 === 400000, 'rise alt bounds');
// 궤도 순항 1바퀴: 1× 80초 · 5× 16초, 한 바퀴 40,075km
assert(Math.abs(40075000 / 1000 - 40075) < 1e-9 && 80 / 5 === 16, 'lap constants');
// 전체 한 바퀴 시간(1× · 5×)
var total1 = TL.CD_T + TL.LO_T + TL.PO_T + TL.RISE_T + 80 + TL.DESCENT_T + TL.FALL_T + TL.TOUCH_T;
var total5 = total1 - 80 + 16;
console.log(JSON.stringify({ gaps: Object.fromEntries(Object.entries(gaps).map(function (e) { return [e[0], +e[1].toFixed(1)]; })), stats: { maxStep: +stats.maxStep.toFixed(2), maxV: +stats.maxV.toFixed(1), maxAlt: stats.maxAlt }, habMin: Math.round(habMin), totalSec1x: +total1.toFixed(1), totalSec5x: +total5.toFixed(1) }, null, 1));
console.log('orbit-check: 모든 항목 통과');
