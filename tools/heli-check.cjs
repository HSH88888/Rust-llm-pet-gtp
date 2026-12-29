// v5.9.21 — 🚁 관광 헬기 4기 · 헬리패드 10곳 경로/고도/순환 검사 (외부 의존성 0)
//
//   node tools/heli-check.cjs
//
//  heli.js 의 노선(구간마다 닫히지 않은 Catmull-Rom 곡선)과 시간표를 그대로 불러
//    · 헬리패드 10곳(기존 증권 타워 옥상 H 포함) — 좌표·덱 높이·산 정상 데크 받침·물/지형 여유
//    · 구간마다 수직 이륙(패드 위 62m) → 비행 → 수직 착륙. 곡선 시작·끝은 패드 바로 위
//    · 지상(ridge.js 높이 그대로) · 맨해튼 96동(실측 InstancedMesh 정점 상자) · 구조물 · 곤돌라(정상·솔빛산 케이블카) 여유
//    · 헬기 4기(1/4 주기 엇갈림) 전부 — 한 주기 동안 10곳 모두 정차·이륙·착륙, 겹침 없음(최소 간격 > 25m),
//      프레임당 이동·고도 변화 연속성(NaN 없음), 자세(뱅크·피치) 범위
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

// ── 1) 솔빛산 높이 — ridge.js hill/terrain/ground 그대로 옮긴 순수 식 (seeded rand 포함) ──────────
var span = Math.sqrt(5), rise = 5, centerZ = 380, RStep = 3, RSize = 88;
var rHeights = new Float32Array((RSize + 1) * (RSize + 1)), rSeed = 63;
function rrand() { rSeed = (rSeed * 16807) % 2147483647; return rSeed / 2147483647; }
function rsmooth(a, b, d) { var t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t); }
function rhill(x, z) {
  var ridge = Math.max(0, 1 - Math.hypot(x / 116, z / 91));
  var h = 65 * Math.pow(ridge, 1.44);
  [[-51, -14, 47, 34], [48, -19, 53, 31], [14, -48, 42, 24]].forEach(function (p) {
    h += p[3] * Math.pow(Math.max(0, 1 - Math.hypot(x - p[0], z - p[1]) / p[2]), 1.45);
  });
  h += Math.min(1, h / 10) * (1.9 * Math.sin(x * .19 + z * .13) + 1.1 * Math.cos(z * .33) + rrand() * 1.4);
  h *= 1 - rsmooth(59, 84, z);
  for (var s = -1; s <= 1; s += 2) h *= rsmooth(20, 36, Math.hypot(x - s * 59, z - 79));
  h = 21 + (h - 21) * rsmooth(19, 43, Math.hypot(x, z - 43));
  return 61 + (h - 61) * rsmooth(6, 14, Math.hypot(x, z));
}
for (var hj = 0; hj <= RSize; hj++) for (var hi = 0; hi <= RSize; hi++) {
  rHeights[hj * (RSize + 1) + hi] = rhill((hi - RSize / 2) * RStep, (hj - RSize / 2) * RStep);
}
function rground(x, z) {
  var u = x / RStep + RSize / 2, v = z / RStep + RSize / 2, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= RSize || j >= RSize) return 0;
  u -= i; v -= j;
  var k = j * (RSize + 1) + i, a = rHeights[k], b = rHeights[k + 1], c = rHeights[k + RSize + 1], d = rHeights[k + RSize + 2];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (b - d) * (1 - v) + (c - d) * (1 - u);
}
function ridgeH(x, z) { return rise * rground((80 - x) / span, (centerZ - z) / span); }

// ── 2) 맨해튼 96동 실측(Playwright · InstancedMesh 정점 상자) — [x, z, 꼭대기 y] ─────────────────────────
var MAN = [[1190,422,174],[1160,422,163],[1160,380,130.1],[1130,422,146],[1190,464,138],[1220,422,130],[1100,422,103.7],[1160,464,97.8],[1190,380,109],[1130,464,103],[1130,380,97],[1100,380,93],[1220,380,88],[1100,464,85],[1220,464,80],[1160,338,76],[1190,338,72],[1220,338,69],[1070,380,66],[1250,380,63],[1070,464,60],[1250,422,49.3],[1250,464,54],[1130,338,51],[1070,422,49],[1280,422,47],[1100,506,39.1],[1280,380,44],[1070,506,41],[1280,464,39],[1040,380,37],[1040,422,35],[1250,338,34],[1280,338,33],[1280,506,31],[1040,506,30.1],[1040,464,29.1],[1280,296,28.2],[1010,422,27.3],[1190,254,26.3],[1220,254,25.4],[1130,254,24.4],[1010,380,24.4],[1010,464,23.5],[1160,254,22.6],[1040,296,22.6],[1070,254,21.6],[1010,296,20.7],[830,380,106],[830,338,98],[860,380,90],[800,380,82],[860,338,76],[800,338,70],[860,296,65],[770,338,51.8],[890,338,56],[830,296,52],[800,296,48],[770,380,45],[740,338,42],[770,422,34],[770,296,37],[890,296,30.6],[830,254,33],[800,254,30.1],[740,380,28.2],[860,254,26.3],[770,254,25.4],[920,422,24.4],[740,422,23.5],[740,296,22.6],[1370,506,61.2],[1340,506,63],[1340,548,56],[1340,464,50],[1370,464,45],[1310,464,41],[1400,506,36],[1310,506,31],[530,632,87],[560,632,68],[500,632,72],[560,590,66],[590,632,60],[530,590,56],[530,674,50],[560,674,46],[500,590,42],[470,590,39],[590,590,37],[470,674,28.9],[500,674,30.1],[470,632,28.2],[590,674,26.3],[440,632,24.4]];
// ── 3) 그 밖의 높은 구조물 — 원(중심 x, z, 반지름, 꼭대기 y, 이름) ─────────────────────────────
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
  [1045, 114, 12, 14, '정상 곤돌라 아래 승강장'],
  [1320, -188, 8, 65, '전용 궤도 발사장 타워'],
  [1128, 36, 18, 20, '에코 헥사 돔'],
  [817, 460, 26, 38.5, '금융허브 중앙역']
];
// 정상 곤돌라 케이블 (1045,114) → (102,377) — rocket.js gondolaY 와 같은 식
var GLEN = Math.hypot(102 - 1045, 377 - 114);
var GPROF = [[0, 5.7], [0.26, 32.0], [0.55, 54.0], [0.88, 186.0], [0.9918, 312.5], [1, 313.5]];
var GSAG = [0.022, 0.040, 0.035, 0.030, 0.012];
function gondolaY(t) {
  if (t <= 0) return 5.7; if (t >= 1) return 313.5;
  for (var i = 0; i < GPROF.length - 1; i++) if (t <= GPROF[i + 1][0]) {
    var u = (t - GPROF[i][0]) / (GPROF[i + 1][0] - GPROF[i][0]);
    var sp = (GPROF[i + 1][0] - GPROF[i][0]) * GLEN;
    return GPROF[i][1] + (GPROF[i + 1][1] - GPROF[i][1]) * u - GSAG[i] * sp * 4 * u * (1 - u);
  }
  return 313.5;
}
function longCableY(x, z) {
  var dx = 102 - 1045, dz = 377 - 114;
  var t = ((x - 1045) * dx + (z - 114) * dz) / (dx * dx + dz * dz);
  if (t < 0 || t > 1) return 999;
  if (Math.hypot(x - (1045 + dx * t), z - (114 + dz * t)) > 12) return 999;
  return gondolaY(t);
}
// 솔빛산 케이블카 — 정거장 [x, z, 높이] (74,-37.5 → 104,286 → 87,362 → 84,371)
var CCABLE = [[74, -37.5, 7], [104, 286, 205], [87, 362, 320], [84, 371, 312]];
function cableCarY(x, z) {
  var best = 999;
  for (var i = 0; i < CCABLE.length - 1; i++) {
    var a = CCABLE[i], b = CCABLE[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
    var t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    if (Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)) < 10) best = Math.min(best, a[2] + (b[2] - a[2]) * t);
  }
  return best;
}
// 물 (윤슬호 · 큰 호수 · 서쪽 강줄기)
function nearWater(x, z, m) {
  var L = { x: 10, z: -270, rx: 150, rz: 90 };
  if (Math.hypot((x - L.x) / (L.rx + m), (z - L.z) / (L.rz + m)) < 1) return true;
  var B = { x: -1750, z: 1470, rx: 1020, rz: 900 };
  if (Math.hypot((x - B.x) / (B.rx + m), (z - B.z) / (B.rz + m)) < 1) return true;
  var lines = [[[-128, -220], [-135, -70], 20], [[-135, -70], [-142, 20], 20], [[-142, 20], [-172, 106], 22], [[-172, 106], [-238, 220], 22]];
  for (var i = 0; i < lines.length; i++) {
    var a = lines[i][0], b = lines[i][1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
    var t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    if (Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)) < lines[i][2] + m) return true;
  }
  return false;
}

// ── 4) 헬리패드 10곳 ─────────────────────────────────────────────────────────────
var PADS = H.PADS;
assert.strictEqual(H.PAD_N, 10, 'helipad count');
assert.strictEqual(PADS.length, 10, 'PADS length');
assert.strictEqual(PADS[0].x, 940); assert.strictEqual(PADS[0].z, 665); assert.strictEqual(PADS[0].y, 56.15);
assert.strictEqual(PADS[0].id, 'hub');
var kinds = {}; PADS.forEach(function (p) { kinds[p.kind] = (kinds[p.kind] || 0) + 1; });
assert.deepStrictEqual(kinds, { existing: 1, roof: 2, mountain: 1, ground: 6 }, 'pad kinds ' + JSON.stringify(kinds));
for (var pi = 0; pi < PADS.length; pi++) {
  var P = PADS[pi];
  assert(P.name && P.name.length > 0, 'pad name');
  for (var pj = pi + 1; pj < PADS.length; pj++) assert(Math.hypot(P.x - PADS[pj].x, P.z - PADS[pj].z) > 40, 'pads too close: ' + P.id + ' ' + PADS[pj].id);
  assert(!nearWater(P.x, P.z, 10), 'pad in water: ' + P.id);
  if (P.kind === 'ground') {
    assert(Math.abs(ridgeH(P.x, P.z)) < 1.0, 'ground pad must be on flat land: ' + P.id + ' ' + ridgeH(P.x, P.z));
    assert(P.y > 0.2 && P.y < 0.5, 'ground pad height ' + P.id + ' ' + P.y);
  }
  if (P.kind === 'roof') {
    // 옥상 덱 — 실제 마천루 꼭대기(유리 상자 + 처마 0.9) 위. 덱 두께 2.5~4.5m(기계실 높이)
    var deck = P.y - P.roofTop;
    assert(deck > 2.5 && deck < 4.5, 'roof deck thickness ' + P.id + ' ' + deck);
    assert(Math.abs(ridgeH(P.x, P.z)) < 1.0, 'roof pad over flat land');
    var found = null;
    for (var t = 0; t < MAN.length; t++) {
      if (Math.abs(MAN[t][0] - P.x) <= 14 && Math.abs(MAN[t][1] - P.z) <= 14) {
        if (!found || Math.abs(MAN[t][0] - P.x) + Math.abs(MAN[t][1] - P.z) < Math.abs(found[0] - P.x) + Math.abs(found[1] - P.z)) found = MAN[t];
      }
    }
    assert(found, 'roof pad must sit on a real Manhattan tower: ' + P.id);
    assert(Math.abs((found[2] + 0.9) - P.roofTop) < 0.06, 'roofTop must be the tower roof slab top: ' + P.id + ' ' + found[2]);
    // 안테나 돛대가 있는 마천루(강변 530,632)는 덱을 옮겨 세웠다 — 덱 원판이 드럼 밖으로 마스트를 덮지 않는다
    if (P.towerX !== undefined) {
      assert(Math.hypot(P.x - P.towerX, P.z - P.towerZ) > P.disc + 0.9, 'roof pad must clear the tower mast: ' + P.id);
      assert(P.disc <= (found[2] ? 9.0 : 9.0), 'disc');
    }
  }
  if (P.kind === 'mountain') {
    var th = ridgeH(P.x, P.z);
    assert(th > 290 && th < 305, 'summit terrain ' + th);
    assert(P.y > th + 2, 'summit deck above terrain');
    var rmax = 0, rmin = 1e9;
    for (var k2 = 0; k2 < 48; k2++) {
      var a2 = k2 / 48 * Math.PI * 2;
      var h2 = ridgeH(P.x + Math.cos(a2) * P.disc, P.z + Math.sin(a2) * P.disc);
      rmax = Math.max(rmax, h2); rmin = Math.min(rmin, h2);
    }
    assert(rmax < P.y - 0.3, 'summit deck must cover terrain at rim: rim max ' + rmax + ' deck ' + (P.y - 0.05));
    assert(P.baseY < rmin - 1.0, 'summit pedestal must sink into the slope: baseY ' + P.baseY + ' rim min ' + rmin);
  }
}

// ── 5) 구간 곡선 — 시작·끝은 헬리패드 바로 위, 지형·마천루·구조물·케이블 여유 ──────────────────────────
assert.strictEqual(H.LEGS.length, 10, 'legs');
assert(H.CLIMB >= 50 && H.CLIMB <= 80, 'climb height ' + H.CLIMB);
var mnTerr = 1e9, mnTower = 1e9, mnObs = 1e9, mnCab = 1e9, mnTerrAt = null, mnTowerAt = null, mnObsAt = null, mnCabAt = null;
for (var li = 0; li < H.LEGS.length; li++) {
  var leg = H.LEGS[li], A = PADS[leg.from], B = PADS[leg.to];
  var p0 = leg.curve.getPointAt(0), p1 = leg.curve.getPointAt(1);
  assert(Math.hypot(p0.x - A.x, p0.z - A.z) < 0.5 && Math.abs(p0.y - (A.y + H.CLIMB)) < 0.5, 'leg ' + li + ' must start above pad ' + A.id);
  assert(Math.hypot(p1.x - B.x, p1.z - B.z) < 0.5 && Math.abs(p1.y - (B.y + H.CLIMB)) < 0.5, 'leg ' + li + ' must end above pad ' + B.id);
  var N = Math.max(120, Math.round(leg.len / 1.5));
  for (var k = 0; k <= N; k++) {
    var u = k / N, p = leg.curve.getPointAt(u);
    var ct = p.y - ridgeH(p.x, p.z);
    if (ct < mnTerr) { mnTerr = ct; mnTerrAt = [li, +u.toFixed(2), +p.x.toFixed(0), +p.y.toFixed(0), +p.z.toFixed(0)]; }
    for (var a = 0; a < MAN.length; a++) {
      var b = MAN[a];
      if (Math.abs(p.x - b[0]) < 12 && Math.abs(p.z - b[1]) < 12) { var cm = p.y - b[2]; if (cm < mnTower) { mnTower = cm; mnTowerAt = [li, b[0], b[1], b[2]]; } }
    }
    for (var o = 0; o < OBS.length; o++) {
      var ob = OBS[o];
      if (Math.hypot(p.x - ob[0], p.z - ob[1]) < ob[2] + 5) { var co = p.y - ob[3]; if (co < mnObs) { mnObs = co; mnObsAt = [li, ob[4]]; } }
    }
    var cy = longCableY(p.x, p.z); if (cy < 900) { var cc = p.y - cy; if (cc < mnCab) { mnCab = cc; mnCabAt = [li, '정상 곤돌라', +p.x.toFixed(0), +p.y.toFixed(0), +p.z.toFixed(0)]; } }
    var wy = cableCarY(p.x, p.z); if (wy < 900) { var cw = p.y - wy; if (cw < mnCab) { mnCab = cw; mnCabAt = [li, '솔빛산 케이블카', +p.x.toFixed(0), +p.y.toFixed(0), +p.z.toFixed(0)]; } }
  }
}
assert(mnTerr >= 40, 'terrain clearance ' + mnTerr + ' at ' + JSON.stringify(mnTerrAt));
assert(mnTower >= 25, 'Manhattan clearance ' + mnTower + ' at ' + JSON.stringify(mnTowerAt));
assert(mnObs >= 25, 'obstacle clearance ' + mnObs + ' at ' + JSON.stringify(mnObsAt));
assert(mnCab >= 25, 'cable clearance ' + mnCab + ' at ' + JSON.stringify(mnCabAt));

// ── 6) 헬기 4기 — 한 주기 전체를 60fps 로 훑어 검사 ────────────────────────────────────────────
assert.strictEqual(H.HELI_N, 4, '4 helicopters');
assert.strictEqual(H.LIVERY.length, 4, '4 liveries');
var liveries = {}; H.LIVERY.forEach(function (l) { liveries[l[0]] = 1; assert(l[2] && l[2].length, 'livery name'); });
assert.strictEqual(Object.keys(liveries).length, 4, 'distinct livery colors');
assert(H.cycleT > 200 && H.cycleT < 400, 'cycle ' + H.cycleT);
assert(H.tourT > 100, 'tour ' + H.tourT);
var dt = 1 / 60, maxStep = 0, maxDy = 0, maxRoll = 0, minSep = 1e9, sepAt = null, prev = null;
var dwellPads = [{}, {}, {}, {}], phasesSeen = [{}, {}, {}, {}];
for (var tt = 0; tt < H.cycleT * 1.25; tt += dt) {
  var ps = [];
  for (var hk = 0; hk < 4; hk++) {
    var q = H.poseAt(hk, tt);
    assert(isFinite(q.x) && isFinite(q.y) && isFinite(q.z) && isFinite(q.yaw) && isFinite(q.pitch) && isFinite(q.roll), 'NaN pose at ' + tt + ' heli ' + hk);
    assert(Math.abs(q.roll) <= H.MAX_BANK + 1e-6 && Math.abs(q.pitch) < 0.75, 'attitude ' + hk + ' ' + q.roll + ' ' + q.pitch);
    if (Math.abs(q.roll) > maxRoll) maxRoll = Math.abs(q.roll);
    phasesSeen[hk][q.phase] = true;
    if (q.phase === 'dwell') {
      dwellPads[hk][q.pad] = true;
      assert(Math.abs(q.x - PADS[q.pad].x) < 1e-6 && Math.abs(q.z - PADS[q.pad].z) < 1e-6 && Math.abs(q.y - PADS[q.pad].y) < 1e-6, 'dwell on pad');
    }
    if (q.phase === 'lift' || q.phase === 'land') {
      assert(Math.abs(q.x - PADS[q.pad].x) < 1e-6 && Math.abs(q.z - PADS[q.pad].z) < 1e-6, 'vertical takeoff/landing only');
      assert(Math.abs(q.y - PADS[q.pad].y) <= H.CLIMB + 1e-6, 'vertical within climb height');
    }
    if (q.phase === 'tour' && q.u > 0.25 && q.u < 0.75) assert(q.speed > H.TOUR_SPEED * 0.99, 'cruise speed ' + q.speed);
    ps.push(q);
  }
  for (var a2 = 0; a2 < 4; a2++) for (var b2 = a2 + 1; b2 < 4; b2++) {
    var dd = Math.hypot(ps[a2].x - ps[b2].x, ps[a2].y - ps[b2].y, ps[a2].z - ps[b2].z);
    if (dd < minSep) { minSep = dd; sepAt = [a2, b2, +tt.toFixed(1)]; }
  }
  if (prev) for (var a3 = 0; a3 < 4; a3++) {
    var st = Math.hypot(ps[a3].x - prev[a3].x, ps[a3].z - prev[a3].z), dy = Math.abs(ps[a3].y - prev[a3].y);
    if (st > maxStep) maxStep = st;
    if (dy > maxDy) maxDy = dy;
  }
  prev = ps;
}
assert(maxStep < 1.1, 'per-frame horizontal step ' + maxStep + ' m');
assert(maxDy < 0.9, 'per-frame altitude step ' + maxDy + ' m');
assert(minSep > 25, 'helicopters too close ' + minSep + ' at ' + JSON.stringify(sepAt));
for (var hk2 = 0; hk2 < 4; hk2++) {
  assert.deepStrictEqual(Object.keys(phasesSeen[hk2]).sort(), ['dwell', 'land', 'lift', 'tour'], 'phases heli ' + hk2);
  assert.strictEqual(Object.keys(dwellPads[hk2]).length, 10, 'heli ' + hk2 + ' must land at all 10 helipads');
}

// ── 7) 시간표 API · HUD 문구용 ─────────────────────────────────────────────────
assert.deepStrictEqual(H.remaining(0), ['강변 마천루', '수덕사', '솔빛산 정상', '해솔마을', '해솔 강변', '미래시', '하늘공항', '로켓마을', '맨해튼']);
assert.deepStrictEqual(H.remaining(9), ['금융허브 증권 타워', '강변 마천루', '수덕사', '솔빛산 정상', '해솔마을', '해솔 강변', '미래시', '하늘공항', '로켓마을']);
var s0 = H.state();
assert(s0.helis.length === 4 && s0.pads === 10 && s0.cycle > 0, 'state');
assert(Math.abs(H.clockAt(0, 0, 'dwell', 0.5) - H.DWELL_T / 2) < 1e-6, 'clockAt dwell');
assert(H.poseAt(0, H.clockAt(0, 1, 'dwell', 0.5)).pad === 1, 'clockAt pad 1');

console.log(JSON.stringify({
  ok: true, pads: PADS.length, helis: H.HELI_N, cycleT: +H.cycleT.toFixed(1), tourT: +H.tourT.toFixed(1), curveLen: Math.round(H.curveLen),
  legs: H.LEGS.map(function (l) { return Math.round(l.len); }),
  padList: PADS.map(function (p) { return [p.id, p.x, p.z, p.y, p.kind]; }),
  maxStepPerFrame: +maxStep.toFixed(3), maxDyPerFrame: +maxDy.toFixed(3), minHeliSeparation: +minSep.toFixed(1),
  minTerrainClearance: +mnTerr.toFixed(1), minManhattanClearance: +mnTower.toFixed(1), minObstacleClearance: +mnObs.toFixed(1), minCableClearance: +mnCab.toFixed(1),
  mnTerrAt: mnTerrAt, mnTowerAt: mnTowerAt, mnObsAt: mnObsAt, mnCabAt: mnCabAt
}));
