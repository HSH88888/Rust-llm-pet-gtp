// orbit.js : v5.9.16 🌍 궤도 비행 — 전용 궤도 발사장에서 중력 턴으로 이륙 → 지구 400km 궤도 한 바퀴 → 전용 발사대로 복귀
//
//  · v5.9.16 — 「궤도 비행 전용 로켓」이 메카질라 타워 ↔ 하늘공항 활주로 사이의 **전용 궤도 발사장**(rocket.js buildOrbitSite)에
//    상시 서 있다(첫 프레임에 1번만 만든다 · 굽은 동체 1메시). 클릭하면 🌍 궤도 비행에 탑승한다.
//  · 순환: 점화·카운트다운(3.2s) → 수직 이륙(4.6s, 520m) → 중력 턴(9.0s, 62° 눕으며 1,600m 전진·고도 2,500m)
//          → [장면 치환] 지구 400km 궤도 상승(5.0s) → 궤도 순항 40,075km 한 바퀴(1× 80초 / 5× 16초) → 하강(5.0s)
//          → [장면 치환] 중력 턴 귀환(6.0s) → 수직 착륙(4.6s) → 발사대 주차 → 완주.
//  · 고도가 오르면 하늘 돔(M.dome)을 셰이더로 낮↔우주 텍스처를 섞어 파랑 → 짙은 남색 → 검정 별밤으로 부드럽게 바꾼다.
//  · 기존 마을(해솔·미래시·금융허브·로켓 마을·하늘공항·수덕사·우주 돔 1,800m)은 그대로 두고,
//    그 위에 **실제 지구 크기 구체**(반지름 R_EARTH = 6,371,000 m)를 얹어 궤도 비행 시점만 새로 연다.
//  · 좌표는 모두 f64(JS number = IEEE-754 64비트) 구면 좌표(위도·경도·고도)로 계산하고,
//    WebGL 에 넘기기 직전에만 **카메라 기준 상대 f32**(Floating Origin)로 바꾼다 → 좌표 지터·떨림 0.
//  · 궤도 장면이 아닐 때는 지구 메시를 아예 만들지도, 그리지도 않는다 → 기본 마을 시점 그리기 호출 +0.
//  · 지구는 처음 궤도 비행을 시작할 때 한 번만 만든다(캔버스 텍스처 3장: 낮 대륙·바다 / 밤 도시 불빛 / 구름).
(function (M, T) {
  'use strict';

  // ── 1. 실제 지구 치수 (m) — 전부 f64 ────────────────────────────────────────
  var PI2 = Math.PI * 2, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var R_EARTH = 6371000;              // 지구 반지름 6,371 km
  var ORBIT_ALT = 400000;             // 체감 궤도 고도 400 km
  var LAP_M = 40075000;               // 적도 한 바퀴 40,075 km
  var LAP_SEC = 80;                   // 타임워프 1× 순항 = 80초에 한 바퀴
  var SPEEDS = [1, 5];                // 1× / 5×(16초)
  var KOREA = { lat: 36.5, lon: 127.5 };   // 로봇 마을 = 한반도
  var SUN_GEO = { lat: 12, lon: 95 };      // 태양 아래 지점 — 동아시아는 낮, 태평양·아메리카는 밤
  var HEADING = 38 * D2R;                   // 발사 뒤 북동쪽(38°)으로 도는 대권 궤도
  var TURN_TOP = 2500;                      // v5.9.16 — 세계 장면의 끝(중력 턴 완료 고도) — 여기서 궤도 장면(지구)으로 바뀐다
  var SKY_LO = 380, SKY_HI = 2150;          // 하늘 파랑 → 짙은 남색 → 검정 별밤으로 바뀌는 카메라 고도
  var CD_T = 3.2, LO_T = 4.6, PO_T = 9.0;   // 점화 카운트다운 · 수직 이륙 · 중력 턴
  var RISE_T = 5.0, DESCENT_T = 5.0;        // 궤도 장면 상승·하강
  var FALL_T = 6.0, TOUCH_T = 4.6;          // 세계 장면 중력 턴 귀환 · 수직 착륙
  var LIFT_ALT = 520, TURN_D = 1600;        // 수직 이륙 상한 고도 · 중력 턴 동안의 수평 이동(m)
  var TILT_MAX = 62 * D2R;                  // 중력 턴 끝 자세(수직에서 62° 기울어짐)
  var WIPE_T = 0.75;
  var SITE = (M.orbitSite && M.orbitSite.PAD) || [1320, -162];   // rocket.js 전용 궤도 발사장
  var PAD_X = SITE[0], PAD_Z = SITE[1], PAD_Y = 1.7;              // 로켓 엔진 끝(정지 높이 — 받침 접시 위)
  var SHIP_LEN = 57;                                              // 로켓 길이(m) — 꼬리 0 → 꼬리끝 57
  // 중력 턴 방향 — 발사장에서 서쪽-남서(해솔·미래시 마을 상공)로 기운다
  var HL = Math.hypot(-0.98, 0.20) || 1;
  var HX = -0.98 / HL, HZ = 0.20 / HL;        // 진행 방향(수평) · 오른쪽 S = (-HZ, 0, HX)
  var SX = -HZ, SZ = HX;

  // ── 2. 벡터·좌표 도우미 (f64) ────────────────────────────────────────────────
  function V3(x, y, z) { return { x: x, y: y, z: z }; }
  function vadd(a, b, s) { s = s === undefined ? 1 : s; return V3(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s); }
  function vmul(a, s) { return V3(a.x * s, a.y * s, a.z * s); }
  function vcross(a, b) { return V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function vdot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function vlen(a) { return Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); }
  function vnorm(a) { var l = vlen(a) || 1; return V3(a.x / l, a.y / l, a.z / l); }
  /** 결정적인 난수(시드 고정) — 지구 텍스처가 실행마다 같은 모습이 되게 한다. */
  function makeRnd(seed) { var s = (seed >>> 0) || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function clamp01(u) { return u < 0 ? 0 : (u > 1 ? 1 : u); }
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  function lerp(a, b, u) { return a + (b - a) * u; }

  /** 위도·경도(도) → 단위 구면 벡터 (f64). three.js SphereGeometry 의 uv(경도 u=(lon+180)/360 · 캔버스 위=북극) 와 짝. */
  function geoUnit(latDeg, lonDeg) {
    var la = latDeg * D2R, lo = lonDeg * D2R, cl = Math.cos(la);
    return V3(cl * Math.cos(lo), Math.sin(la), -cl * Math.sin(lo));
  }
  /** 위도·경도·고도(m) → 지구 중심 기준 좌표 (f64 · m). */
  function geoPos(latDeg, lonDeg, alt) {
    var u = geoUnit(latDeg, lonDeg), r = R_EARTH + (alt || 0);
    return V3(u.x * r, u.y * r, u.z * r);
  }
  /** 지구 중심 좌표 → 위도·경도(도) (f64). */
  function latLonOf(p) {
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    return { lat: Math.asin(Math.max(-1, Math.min(1, p.y / r))) * R2D, lon: Math.atan2(-p.z, p.x) * R2D, r: r };
  }

  // ── 3. 궤도 기저 — 한반도 상공을 지나는 대권(大圈) 궤도 ────────────────────────
  var U0 = geoUnit(KOREA.lat, KOREA.lon);
  var EAST = vnorm(vcross(V3(0, 1, 0), U0));
  var NORTH = vnorm(vcross(U0, EAST));
  var H0 = vnorm(vadd(vmul(EAST, Math.cos(HEADING)), vmul(NORTH, Math.sin(HEADING))));   // θ=0 의 진행 방향
  var SUN_DIR = geoUnit(SUN_GEO.lat, SUN_GEO.lon);
  /** θ 위치의 위쪽(지구 바깥) 단위 벡터 */
  function radialAt(th) { var c = Math.cos(th), s = Math.sin(th); return V3(c * U0.x + s * H0.x, c * U0.y + s * H0.y, c * U0.z + s * H0.z); }
  /** θ 위치의 진행 방향 단위 벡터 */
  function forwardAt(th) { var c = Math.cos(th), s = Math.sin(th); return V3(-s * U0.x + c * H0.x, -s * U0.y + c * H0.y, -s * U0.z + c * H0.z); }
  /** θ(라디안)·고도(m) → 지구 중심 기준 궤도 좌표 (f64 · m) */
  function orbitPoint(th, alt) { var u = radialAt(th), r = R_EARTH + alt; return V3(u.x * r, u.y * r, u.z * r); }

  // ── 4. 상태 ─────────────────────────────────────────────────────────────────
  var O = {
    built: false, active: false,
    phase: 'idle',           // idle | countdown | liftoff | pitchover | rise | cruise | descent | fall | touch | done
    t: 0, theta: 0, alt: 0, progress: 0, laps: 0, speedIdx: 0,
    view: 'ride',            // ride = 1인칭 창밖 · chase = 3인칭 궤도 관람
    yaw: 0, pitch: -0.16,    // 1인칭 시선(드래그 반전 — 다른 탑승물과 같다)
    chaseAz: 0, chaseEl: 0.20, chaseDist: 170,
    wipe: 0, freeze: false, clock: 0, lastHud: -9, opts: null
  };
  var G = {};   // 만든 3D 물건들 (ensure 에서 채운다)

  function inOrbit() { return O.phase === 'rise' || O.phase === 'cruise' || O.phase === 'descent'; }

  // ── 5. 캔버스 텍스처 ────────────────────────────────────────────────────────
  function roughRing(pts, amp, seed) {
    var s = seed || 1;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy) || 1;
      var n = Math.max(1, Math.round(len / 3.5));
      for (var k = 0; k < n; k++) {
        var t = k / n, j = k === 0 ? 0 : (rnd() - 0.5) * amp * 2;
        out.push([a[0] + dx * t + (-dy / len) * j * 1.15, a[1] + dy * t + (dx / len) * j * 0.85]);
      }
    }
    return out;
  }

  function landPolys() {
    return [
      // 북아메리카
      [[-168, 66], [-160, 71], [-150, 70], [-138, 70], [-125, 70], [-112, 69], [-100, 68], [-88, 70], [-78, 69], [-68, 63], [-60, 55], [-57, 50], [-63, 46], [-70, 43], [-74, 40], [-76, 35], [-81, 30], [-80, 25], [-83, 22], [-88, 21], [-91, 19], [-96, 19], [-98, 16], [-92, 15], [-87, 14], [-83, 10], [-78, 8], [-83, 8], [-88, 13], [-95, 16], [-104, 19], [-110, 24], [-114, 30], [-118, 34], [-121, 37], [-124, 42], [-124, 48], [-128, 52], [-133, 57], [-140, 60], [-148, 60], [-155, 58], [-162, 55], [-166, 60]],
      // 남아메리카
      [[-78, 8], [-72, 11], [-62, 10], [-52, 5], [-50, 0], [-44, -2], [-38, -5], [-35, -8], [-38, -13], [-40, -20], [-48, -26], [-53, -33], [-58, -38], [-62, -40], [-65, -45], [-67, -50], [-70, -54], [-74, -53], [-75, -46], [-73, -40], [-72, -30], [-71, -22], [-76, -14], [-80, -6], [-81, 0]],
      // 아프리카
      [[-17, 15], [-16, 22], [-10, 30], [-5, 35], [2, 36], [10, 37], [18, 32], [25, 31], [33, 31], [35, 24], [38, 18], [43, 12], [51, 11], [48, 4], [42, -1], [40, -10], [36, -18], [33, -25], [30, -31], [25, -34], [19, -35], [15, -27], [12, -16], [9, -2], [9, 4], [3, 6], [-8, 5], [-13, 9]],
      // 유라시아
      [[-9, 37], [-9, 43], [-2, 43], [-1, 48], [5, 50], [8, 54], [5, 58], [10, 58], [12, 55], [18, 55], [22, 60], [18, 66], [28, 71], [40, 68], [55, 70], [70, 73], [85, 76], [105, 77], [115, 74], [130, 72], [145, 72], [160, 70], [172, 67], [180, 65], [180, 60], [168, 60], [160, 58], [155, 52], [143, 48], [135, 44], [130, 42], [128, 38], [126, 35], [122, 31], [119, 25], [112, 21], [108, 18], [106, 10], [103, 1], [100, 7], [98, 15], [93, 21], [88, 22], [84, 18], [80, 13], [77, 8], [73, 16], [70, 22], [66, 25], [60, 25], [56, 27], [50, 29], [45, 30], [43, 37], [36, 36], [30, 37], [27, 40], [24, 38], [20, 42], [13, 44], [8, 44], [3, 43], [-3, 36]],
      // 영국·아일랜드
      [[-6, 50], [-2, 50], [0, 52], [-1, 56], [-4, 58], [-6, 56], [-5, 53]],
      // 일본
      [[130, 31], [132, 33], [136, 34], [139, 35], [141, 38], [141, 41], [145, 44], [143, 45], [141, 43], [140, 39], [137, 36], [133, 34], [130, 33]],
      // 호주
      [[114, -22], [122, -17], [130, -13], [136, -12], [142, -11], [146, -18], [153, -26], [150, -37], [143, -39], [136, -35], [129, -32], [115, -34], [113, -27]],
      // 뉴질랜드
      [[172, -34], [178, -38], [174, -42], [168, -46], [166, -44], [171, -40]],
      // 그린란드
      [[-45, 60], [-30, 63], [-22, 70], [-20, 77], [-30, 82], [-45, 83], [-58, 80], [-55, 73], [-52, 67]],
      // 마다가스카르
      [[44, -13], [50, -15], [48, -22], [44, -25], [43, -19]],
      // 수마트라·보르네오·자바·뉴기니
      [[95, 5], [100, 3], [104, -2], [105, -6], [102, -5], [98, 1]],
      [[109, 2], [115, 4], [118, 0], [116, -4], [110, -4], [108, -1]],
      [[105, -6], [114, -7], [114, -8], [105, -7]],
      [[131, -2], [141, -3], [150, -8], [147, -9], [139, -6], [133, -4]]
    ];
  }

  function makeDayTexture() {
    var W = 2048, H = 1024;
    function X(lon) { return (lon + 180) / 360 * W; }
    function Y(lat) { return (90 - lat) / 180 * H; }
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var rnd = makeRnd(0x5EE01);
    // 1) 바다 — 깊은 남색 + 은은한 물결 얼룩
    g.fillStyle = '#0c3a74'; g.fillRect(0, 0, W, H);
    for (var i = 0; i < 260; i++) {
      var x = rnd() * W, y = rnd() * H, r = 40 + rnd() * 190;
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rnd() < 0.5 ? 'rgba(32,96,168,0.15)' : 'rgba(6,28,66,0.20)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, PI2); g.fill();
    }
    // 2) 땅 — 따로 칠해 바다 위에 얹는다(사막·숲·눈은 땅 위에만).
    var lc = document.createElement('canvas'); lc.width = W; lc.height = H;
    var lg = lc.getContext('2d');
    function poly(ctx, pts, fill) {
      ctx.beginPath();
      for (var k = 0; k < pts.length; k++) { var px = X(pts[k][0]), py = Y(pts[k][1]); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    lg.shadowColor = 'rgba(110,200,255,0.55)'; lg.shadowBlur = 9;     // 해안 얕은 바다 빛
    var cols = ['#397c45', '#327241', '#3d8349', '#35773f'];
    var polys = landPolys();
    for (var p = 0; p < polys.length; p++) poly(lg, roughRing(polys[p], 1.7, 101 + p * 13), cols[p % cols.length]);
    // 남극 대륙
    poly(lg, [[-180, -68], [-150, -74], [-120, -73], [-90, -72], [-70, -68], [-60, -63], [-45, -70], [-20, -72], [0, -70], [30, -68], [60, -67], [90, -66], [120, -66], [150, -70], [180, -72], [180, -90], [-180, -90]], '#e9f2f8');
    lg.shadowColor = 'transparent'; lg.shadowBlur = 0;
    lg.globalCompositeOperation = 'source-atop';
    function blob(lon, lat, rx, ry, rgba) {
      var nx = X(lon), ny = Y(lat), rxp = rx / 360 * W, ryp = ry / 180 * H;
      lg.save(); lg.translate(nx, ny); lg.scale(rxp, ryp);
      var rg = lg.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, rgba); rg.addColorStop(0.6, rgba.replace(/[\d.]+\)$/, '0.35)')); rg.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = rg; lg.beginPath(); lg.arc(0, 0, 1, 0, PI2); lg.fill(); lg.restore();
    }
    // 사막(모래·황토)
    blob(8, 22, 32, 10, 'rgba(203,180,124,0.9)');       // 사하라
    blob(46, 22, 10, 7, 'rgba(203,178,120,0.9)');       // 아라비아
    blob(98, 41, 19, 6, 'rgba(190,168,120,0.82)');      // 고비·타클라마칸
    blob(133, -25, 17, 8, 'rgba(198,152,104,0.88)');    // 호주 내륙
    blob(21, -24, 8, 6, 'rgba(196,170,120,0.8)');       // 칼라하리
    blob(-109, 31, 8, 5, 'rgba(198,172,124,0.8)');      // 미국 남서부
    blob(-69, -45, 4, 8, 'rgba(186,170,128,0.7)');      // 파타고니아
    blob(57, 33, 8, 4, 'rgba(198,172,124,0.75)');       // 이란
    blob(71, 27, 4, 3, 'rgba(204,180,126,0.8)');        // 타르
    // 숲(짙은 초록)
    blob(-62, -4, 15, 9, 'rgba(24,72,40,0.85)');        // 아마존
    blob(22, 0, 12, 6, 'rgba(24,72,40,0.85)');          // 콩고
    blob(100, 60, 50, 8, 'rgba(38,80,52,0.62)');        // 시베리아 타이가
    blob(-98, 57, 34, 8, 'rgba(38,80,52,0.6)');         // 캐나다 침엽수림
    blob(104, 13, 9, 5, 'rgba(24,74,42,0.8)');          // 동남아
    // 눈·툰드라
    blob(100, 71, 58, 9, 'rgba(232,242,250,0.72)');
    blob(-100, 67, 38, 6, 'rgba(232,242,250,0.6)');
    blob(85, 32, 9, 2.2, 'rgba(240,246,252,0.55)');     // 히말라야
    blob(-70, -25, 2, 16, 'rgba(236,244,252,0.42)');    // 안데스
    // 미세 결
    for (i = 0; i < 9000; i++) {
      lg.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
      lg.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
    g.drawImage(lc, 0, 0);
    var tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
    tex.anisotropy = 4;
    return tex;
  }

  function makeNightTexture() {
    var W = 2048, H = 1024;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var rnd = makeRnd(0x5EE02);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    function cluster(lon, lat, spread, n) {
      var cx = (lon + 180) / 360 * W, cy = (90 - lat) / 180 * H, rad = spread / 360 * W;
      // 도시 광채
      var rg = g.createRadialGradient(cx, cy, 0, cx, cy, rad * 1.5);
      rg.addColorStop(0, 'rgba(255,196,110,0.07)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, rad * 1.5, 0, PI2); g.fill();
      for (var i = 0; i < n; i++) {
        var a = rnd() * PI2, r = Math.pow(rnd(), 1.5) * spread;
        var ll = lon + Math.cos(a) * r / Math.max(0.25, Math.cos(lat * D2R));
        var la = lat + Math.sin(a) * r * 0.85;
        var x = (ll + 180) / 360 * W, y = (90 - la) / 180 * H;
        if (y < 0 || y > H) continue;
        var t = rnd();
        var rr = 0.55 + rnd() * 1.15;
        var warm = t < 0.5 ? '255,228,170' : '255,206,132';
        if (t < 0.12) warm = '190,222,255';
        var grd = g.createRadialGradient(x, y, 0, x, y, rr);
        grd.addColorStop(0, 'rgba(' + warm + ',' + (0.6 + rnd() * 0.4) + ')');
        grd.addColorStop(0.5, 'rgba(' + warm + ',' + (0.22 + rnd() * 0.2) + ')');
        grd.addColorStop(1, 'rgba(' + warm + ',0)');
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, rr, 0, PI2); g.fill();
      }
    }
    var clusters = [
      [127, 37, 2.2, 150], [117, 33, 6, 300], [113, 23, 4.5, 190], [104, 30, 4, 140], [138, 36, 3.2, 200],
      [78, 22, 7, 320], [77, 12, 3.5, 110], [70, 30, 4, 90],
      [10, 50, 9, 400], [30, 55, 8, 140], [-3, 40, 4, 90], [13, 42, 4, 110], [-2, 53, 3, 70], [12, 44, 2, 50], [-4, 40, 3, 50],
      [-80, 38, 7, 320], [-95, 32, 6, 150], [-120, 36, 4, 110], [-100, 21, 4, 90],
      [-46, -22, 5, 140], [-43, -20, 3, 60], [-60, -35, 3.5, 70], [-74, 5, 3, 40], [-77, -12, 2, 25],
      [5, 7, 5, 80], [28, -26, 3.5, 60], [18, -34, 2, 25], [31, 30, 2, 60], [38, 9, 3, 30],
      [102, 14, 4, 90], [107, -6, 3, 80], [121, 14, 3, 60],
      [150, -34, 3.5, 70], [145, -38, 2.5, 40],
      [46, 26, 5, 90], [35, 33, 3, 50], [33, 39, 3, 40],
      [38, 56, 5, 110], [60, 56, 5, 50], [95, 56, 3, 25], [131, 48, 4, 30]
    ];
    for (var k = 0; k < clusters.length; k++) cluster(clusters[k][0], clusters[k][1], clusters[k][2], Math.round(clusters[k][3] * 1.7));
    var tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
    return tex;
  }

  function makeCloudTexture() {
    var W = 1024, H = 512;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var rnd = makeRnd(0x5EE03);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    function puff(x, y, rx, ry, a) {
      g.save(); g.translate(x, y); g.scale(rx, ry);
      var rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, 'rgba(255,255,255,' + a + ')');
      rg.addColorStop(0.55, 'rgba(255,255,255,' + (a * 0.55) + ')');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 1, 0, PI2); g.fill(); g.restore();
    }
    function spread(x, y, rx, ry, a) {         // 날짜변경선 이음매를 넘는 구름은 반대쪽에도 그린다
      puff(x, y, rx, ry, a);
      if (x < W * 0.08) puff(x + W, y, rx, ry, a);
      if (x > W * 0.92) puff(x - W, y, rx, ry, a);
    }
    var bands = [[0, 8, 0.85], [45, 10, 0.5], [-45, 10, 0.5], [64, 9, 0.28], [-64, 9, 0.28], [24, 4, 0.2], [-24, 4, 0.2], [0, 78, 0.42], [33, 7, 0.24], [-33, 7, 0.24]];
    for (var b = 0; b < bands.length; b++) {
      var lat0 = bands[b][0], sp = bands[b][1], dens = bands[b][2];
      var n = Math.round(400 * dens);
      for (var i = 0; i < n; i++) {
        var lon = rnd() * 360 - 180;
        var lat = lat0 + (rnd() + rnd() - 1) * sp * 1.45;
        var x = (lon + 180) / 360 * W, y = (90 - lat) / 180 * H;
        var rx = 4 + rnd() * 11, ry = rx * (0.5 + rnd() * 0.5);
        for (var k = 0; k < 3; k++) {
          spread(x + (rnd() - 0.5) * rx * 2.2, y + (rnd() - 0.5) * ry * 1.6,
            rx * (0.45 + rnd() * 0.55), ry * (0.45 + rnd() * 0.55), (0.44 + rnd() * 0.5) * dens);
        }
      }
    }
    // 제트기류 — 길게 휘어진 구름 줄무늬 4줄
    var jets = [[36, 130, 0.20], [-38, -70, 0.25], [52, -150, 0.22], [-52, 60, 0.2]];
    for (var j = 0; j < jets.length; j++) {
      var jlat = jets[j][0], jlon = jets[j][1], jamp = jets[j][2];
      for (var s = 0; s < 70; s++) {
        var tt = s / 70;
        var ll = jlon + tt * 120 - 60, la = jlat + Math.sin(tt * 9 + j) * 7 + Math.sin(tt * 3.1) * 4;
        var xx = (ll + 180) / 360 * W, yy = (90 - la) / 180 * H;
        spread(xx, yy, 5 + rnd() * 9, 2.2 + rnd() * 3, jamp * (0.3 + rnd() * 0.5));
      }
    }
    // 큰 태풍 소용돌이 3개 — 나선 소용돌이 줄무늬
    var storms = [[-150, 18, 26], [55, -20, 22], [-35, 40, 20]];
    for (var sI = 0; sI < storms.length; sI++) {
      var sx = (storms[sI][0] + 180) / 360 * W, sy = (90 - storms[sI][1]) / 180 * H, sr = storms[sI][2];
      for (var arm = 0; arm < 44; arm++) {
        var a = arm * 0.34, rr = (arm / 44) * sr;
        spread(sx + Math.cos(a) * rr * 1.7, sy + Math.sin(a) * rr * 0.9, 3 + rr * 0.18, 2 + rr * 0.1, 0.42);
      }
      puff(sx, sy, sr * 0.16, sr * 0.1, 0.1);
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
    return tex;
  }

  // ── 6. 셰이더 ───────────────────────────────────────────────────────────────
  var EARTH_VS = [
    'varying vec3 vN;',
    'varying vec2 vUv;',
    'varying vec3 vW;',
    'void main() {',
    '  vUv = uv;',
    '  vN = normalize(mat3(modelMatrix) * normal);',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vW = wp.xyz;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  var EARTH_FS = [
    'uniform sampler2D dayTex;',
    'uniform sampler2D nightTex;',
    'uniform sampler2D cloudTex;',
    'uniform vec3 sunDir;',
    'uniform float cloudShift;',
    'uniform float haze;',
    'varying vec3 vN;',
    'varying vec2 vUv;',
    'varying vec3 vW;',
    'void main() {',
    '  vec3 n = normalize(vN);',
    '  float ndl = dot(n, sunDir);',
    '  float day = smoothstep(-0.12, 0.20, ndl);',
    '  vec3 land = texture2D(dayTex, vUv).rgb;',
    '  float c1 = texture2D(cloudTex, vec2(vUv.x + cloudShift, vUv.y)).r;',
    '  float c2 = texture2D(cloudTex, vec2(vUv.x * 1.83 - cloudShift * 1.7 + 0.37, vUv.y * 1.31 + 0.11)).r;',
    '  float cl = clamp(c1 * 0.9 + c2 * 0.55, 0.0, 1.0) * 1.1;',
    '  cl = smoothstep(0.20, 0.58, cl);',
    '  vec3 surf = mix(land, vec3(0.95, 0.97, 1.0), cl * 0.82);',
    '  float ocean = clamp((land.b - max(land.r, land.g)) * 4.5, 0.0, 1.0);',
    '  vec3 V = normalize(-vW);',
    '  vec3 H = normalize(sunDir + V);',
    '  float spec = pow(max(dot(n, H), 0.0), 46.0) * ocean * (1.0 - cl * 0.85);',
    '  vec3 col = surf * (0.06 + 1.05 * day) + vec3(0.012, 0.022, 0.045) * (1.0 - day);',
    '  col += vec3(0.55, 0.70, 0.95) * spec * 0.55 * day;',
    '  float nightF = 1.0 - smoothstep(-0.28, 0.02, ndl);',
    '  vec3 lights = texture2D(nightTex, vUv).rgb;',
    '  col += lights * nightF * 1.5;',
    '  float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 7.5);',
    '  col += vec3(0.26, 0.55, 1.0) * fres * (0.08 + 0.62 * day);',
    '  col = mix(col, vec3(0.47, 0.70, 0.96), haze);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var HALO_VS = [
    'varying vec3 vW;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vW = wp.xyz;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');
  var HALO_FS = [
    'uniform vec3 earthC;',
    'uniform vec3 sunDir;',
    'uniform float R;',
    'uniform float H;',
    'varying vec3 vW;',
    'void main() {',
    '  vec3 d = normalize(vW);',
    '  float dc = dot(d, earthC);',
    '  float e2 = dot(earthC, earthC);',
    '  float b = sqrt(max(e2 - dc * dc, 0.0));',
    '  if (dc > 0.0 && b < R) discard;',
    '  float above = max(b - R, 0.0);',
    '  float glow = exp(-above / H);',
    '  float edge = smoothstep(R + 20000.0, R + 95000.0, b);',
    '  vec3 np = normalize(d * dc - earthC);',
    '  float day = smoothstep(-0.35, 0.30, dot(np, sunDir));',
    '  vec3 col = mix(vec3(0.20, 0.44, 0.95), vec3(0.48, 0.80, 1.0), glow);',
    '  float a = glow * glow * edge * (0.42 + 0.58 * day) * 1.05;',
    '  gl_FragColor = vec4(col, a);',
    '}'
  ].join('\n');

  var STAR_VS = [
    'attribute vec3 tint;',
    'varying vec3 vC;',
    'void main() {',
    '  vC = tint;',
    '  gl_PointSize = 2.0;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  // ── 6.5 v5.9.16 — 🌍 궤도 비행 전용 로켓(발사대 상시 주차 · 이륙·궤도·착륙 공용 모델) + 하늘 섞기 셰이더 + 연기 ──
  var _shipBuilt = false;
  function ensureShip() {
    if (_shipBuilt || !M.scene) return;
    _shipBuilt = true;
    var scene = M.scene;
    var g = new T.Group();
    // 모든 부품을 같은 거칠기·금속도로 → bakeRig 가 정점 색 1메시로 굽는다(주차 상태 드로우콜 1).
    var MO = { rough: 0.55, metal: 0.18 };
    var WH = 0xf6f8fb, BLU = 0x2b63b8, CYN = 0x8fd6ff, SLV = 0x9aa5ae, DRK = 0x3c4756, ORG = 0xf28b4b, GLD = 0xf3c24e;
    // 엔진 스커트 · 1단 본체(5..41) · 끈 · 2단 노즈콘(41..55) · 꼬리 안테나
    M.cyl(g, 4.5, 4.85, 4.4, SLV, 0, 2.2, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cyl(g, 4.6, 4.6, 36, WH, 0, 23.0, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cyl(g, 4.66, 4.66, 3.2, BLU, 0, 9.2, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cyl(g, 4.66, 4.66, 1.8, CYN, 0, 31.0, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cyl(g, 4.66, 4.66, 0.85, GLD, 0, 41.1, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cone(g, 4.6, 14.2, WH, 0, 48.6, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.cyl(g, 0.16, 0.3, 2.6, CYN, 0, 56.2, 0, { seg: 8, rough: MO.rough, metal: MO.metal });
    // 꼬리 날개 4장(대각선) — 파랑
    for (var fi = 0; fi < 4; fi++) {
      var fa = fi * Math.PI / 2 + Math.PI / 4;
      M.box(g, .34, 5.4, 3.6, BLU, Math.sin(fa) * 5.8, 5.8, Math.cos(fa) * 5.8, { ry: fa, rough: MO.rough, metal: MO.metal });
    }
    // 보조 부스터 2기 (좌우 ±X) — 흰 원통 + 주황 노즈 + 파랑 띠 + 작은 노즐
    for (var sb = -1; sb <= 1; sb += 2) {
      M.cyl(g, 2.05, 2.2, 24, 0xf1f4f8, sb * 5.9, 14.2, 0, { seg: 16, rough: MO.rough, metal: MO.metal });
      M.cone(g, 2.05, 5.6, ORG, sb * 5.9, 29.0, 0, { seg: 16, rough: MO.rough, metal: MO.metal });
      M.cyl(g, 2.14, 2.14, 1.7, BLU, sb * 5.9, 6.4, 0, { seg: 16, rough: MO.rough, metal: MO.metal });
      M.cyl(g, .9, 1.45, 2.2, DRK, sb * 5.9, 1.1, 0, { seg: 12, rough: MO.rough, metal: MO.metal });
    }
    // 메인 엔진 노즐 3기 · 꽁무니 바닥 판
    for (var nz = 0; nz < 3; nz++) {
      var na = nz * PI2 / 3 + Math.PI / 6;
      M.cyl(g, 1.0, 1.65, 2.4, DRK, Math.cos(na) * 2.5, 1.2, Math.sin(na) * 2.5, { seg: 12, rough: MO.rough, metal: MO.metal });
    }
    M.cyl(g, 4.3, 4.3, .3, 0x39424d, 0, .4, 0, { seg: 28, rough: MO.rough, metal: MO.metal });
    M.bakeRig(g, []);
    M.noShadowCast(g);
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    // 배기 불꽃 — 가산 혼합 원뿔 2겹(추력 0 이면 숨김)
    var fMat = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var flame = new T.Mesh(new T.ConeGeometry(4.4, 46, 18, 1, true), fMat);
    flame.rotation.x = Math.PI; flame.position.y = -23; flame.visible = false; g.add(flame);
    var fMat2 = new T.MeshBasicMaterial({ color: 0xfff2cf, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var core = new T.Mesh(new T.ConeGeometry(2.3, 28, 14, 1, true), fMat2);
    core.rotation.x = Math.PI; core.position.y = -14; core.visible = false; g.add(core);
    scene.add(g);
    G.ship = g; G.flame = flame; G.flameCore = core;
    // ── 지면 화염 섬광 + 연기 기둥 (점화·이륙·착륙 순간에만 보인다 — 평소 드로우콜 0) ──
    G.burst = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: .42, depthWrite: false }));
    G.burst.visible = false; G.burst.renderOrder = 7; G.burst.castShadow = false;
    M.actors.add(G.burst);
    (function buildOrbitSmoke() {
      var sg = new T.Group();
      var geo = new T.SphereGeometry(1, 8, 6);
      var matA = new T.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: .5, depthWrite: false });
      var matB = new T.MeshBasicMaterial({ color: 0xe9e3da, transparent: true, opacity: .38, depthWrite: false });
      G.puffs = []; G.smokeMats = [matA, matB];
      for (var i = 0; i < 16; i++) {
        var m = new T.Mesh(geo, i % 2 ? matB : matA);
        m.castShadow = false; m.receiveShadow = false; m.visible = false; m.renderOrder = 3;
        sg.add(m);
        G.puffs.push({ m: m, a: (i * 2.399) % PI2, r0: 4.5 + (i % 5) * 2.4, up: (i % 4) * 2.6, ph: (i % 7) / 7 });
      }
      sg.visible = false;
      M.actors.add(sg);
      G.smoke = sg;
    })();
    // ── 하늘 돔 낮↔우주 텍스처 섞기 셰이더(v5.9.16) — 파랑 → 짙은 남색 → 검정 별밤 ──
    if (M.dome && M.skyTexSpace) {
      G.domeMat = M.dome.material;
      G.skyMix = new T.ShaderMaterial({
        uniforms: { dayTex: { value: M.skyTex }, spaceTex: { value: M.skyTexSpace }, skyK: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D dayTex; uniform sampler2D spaceTex; uniform float skyK; varying vec2 vUv; void main(){ vec4 a = texture2D(dayTex, vUv); vec4 b = texture2D(spaceTex, vUv); gl_FragColor = vec4(mix(a.rgb, b.rgb, skyK), 1.0); }',
        side: T.BackSide, depthWrite: false, depthTest: false, fog: false
      });
    }
    parkShip();
  }
  /** 전용 궤도 발사대 위에 로켓을 세워 둔다(수직 · 불꽃 꺼짐 · 그림자 없음). */
  function parkShip() {
    if (!G.ship) return;
    G.ship.position.set(PAD_X, PAD_Y, PAD_Z);
    G.ship.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-HX, -HZ));
    G.ship.visible = true;
    if (G.flame) G.flame.visible = false;
    if (G.flameCore) G.flameCore.visible = false;
    if (G.smoke) G.smoke.visible = false;
    if (G.burst) G.burst.visible = false;
  }

  // ── 7. 3D 물건 만들기 (처음 궤도 비행을 시작할 때 한 번만) ────────────────────
  function ensure() {
    if (O.built) return;
    O.built = true;
    var scene = M.scene;
    var renderer = M.renderer;

    // 원근·밉맵 필터는 렌더러 최대 이방성에 맞춘다(있으면).
    var aniso = 4;
    try { if (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy) aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); } catch (e) {}

    var dayTex = makeDayTexture(), nightTex = makeNightTexture(), cloudTex = makeCloudTexture();
    dayTex.anisotropy = aniso; nightTex.anisotropy = aniso;
    G.dayTex = dayTex; G.nightTex = nightTex; G.cloudTex = cloudTex;

    // ── 지구 구체 (반지름 6,371,000 m) ──
    G.earthMat = new T.ShaderMaterial({
      uniforms: {
        dayTex: { value: dayTex }, nightTex: { value: nightTex }, cloudTex: { value: cloudTex },
        sunDir: { value: new T.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
        cloudShift: { value: 0 }, haze: { value: 0 }
      },
      vertexShader: EARTH_VS, fragmentShader: EARTH_FS,
      depthWrite: true, depthTest: true, side: T.FrontSide, fog: false
    });
    var earth = new T.Mesh(new T.SphereGeometry(R_EARTH, 144, 88), G.earthMat);
    earth.frustumCulled = false; earth.renderOrder = 0; earth.matrixAutoUpdate = false;

    // ── 대기 후광 껍질 (BackSide · 가산 혼합 · 깊이 비교 대신 해석적 가림) ──
    G.haloMat = new T.ShaderMaterial({
      uniforms: {
        earthC: { value: new T.Vector3(0, 0, -R_EARTH - ORBIT_ALT) },
        sunDir: { value: new T.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z) },
        R: { value: R_EARTH }, H: { value: 82000 }
      },
      vertexShader: HALO_VS, fragmentShader: HALO_FS,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, side: T.BackSide, fog: false
    });
    var halo = new T.Mesh(new T.SphereGeometry(R_EARTH * 1.05, 112, 72), G.haloMat);
    halo.frustumCulled = false; halo.renderOrder = 2; halo.matrixAutoUpdate = false;

    // ── 궤도 뿌리 (지구 중심 좌표계 — 매 프레임 카메라 기준 상대 위치로 옮긴다) ──
    G.root = new T.Group();
    G.root.add(earth); G.root.add(halo);
    G.root.visible = false;
    scene.add(G.root);
    G.earth = earth; G.halo = halo;

    // ── 한반도 위치 표식 (링 + 빛기둥 + 이름) ──
    G.marker = new T.Group();
    var mk = new T.Group();
    var qZ = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(U0.x, U0.y, U0.z));
    var qY = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(U0.x, U0.y, U0.z));
    var ringMat = new T.MeshBasicMaterial({ color: 0xffe37a, transparent: true, opacity: 0.95, side: T.DoubleSide, depthTest: false, depthWrite: false, fog: false });
    var ring = new T.Mesh(new T.RingGeometry(22000, 40000, 64), ringMat);
    ring.quaternion.copy(qZ); ring.position.set(U0.x * (R_EARTH + 9000), U0.y * (R_EARTH + 9000), U0.z * (R_EARTH + 9000));
    ring.renderOrder = 3; ring.frustumCulled = false; mk.add(ring);
    var ring2 = new T.Mesh(new T.RingGeometry(52000, 57000, 64), new T.MeshBasicMaterial({ color: 0x8fe0ff, transparent: true, opacity: 0.8, side: T.DoubleSide, depthTest: false, depthWrite: false, fog: false }));
    ring2.quaternion.copy(qZ); ring2.position.set(U0.x * (R_EARTH + 9000), U0.y * (R_EARTH + 9000), U0.z * (R_EARTH + 9000));
    ring2.renderOrder = 3; ring2.frustumCulled = false; mk.add(ring2);
    var beam = new T.Mesh(new T.CylinderGeometry(3500, 12000, 150000, 14, 1, true),
      new T.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, side: T.DoubleSide, fog: false }));
    beam.quaternion.copy(qY); beam.position.set(U0.x * (R_EARTH + 75000), U0.y * (R_EARTH + 75000), U0.z * (R_EARTH + 75000));
    beam.renderOrder = 3; beam.frustumCulled = false; mk.add(beam);
    // 이름표 스프라이트
    var lc = document.createElement('canvas'); lc.width = 512; lc.height = 128;
    var lgp = lc.getContext('2d');
    lgp.fillStyle = 'rgba(8,22,44,0.0)'; lgp.fillRect(0, 0, 512, 128);
    lgp.font = 'bold 46px sans-serif'; lgp.textAlign = 'center'; lgp.textBaseline = 'middle';
    lgp.lineWidth = 8; lgp.strokeStyle = 'rgba(6,18,40,0.85)'; lgp.strokeText('한반도 · 로봇 마을', 256, 64);
    lgp.fillStyle = '#ffe9a8'; lgp.fillText('한반도 · 로봇 마을', 256, 64);
    var ltex = new T.CanvasTexture(lc);
    var spr = new T.Sprite(new T.SpriteMaterial({ map: ltex, depthTest: false, depthWrite: false, transparent: true, fog: false }));
    spr.scale.set(190000, 47500, 1);
    spr.position.set(U0.x * (R_EARTH + 205000), U0.y * (R_EARTH + 205000), U0.z * (R_EARTH + 205000));
    spr.renderOrder = 4; spr.frustumCulled = false; mk.add(spr);
    G.marker.add(mk); G.marker.visible = false;
    G.root.add(G.marker);

    // ── 별무리 (카메라 중심 · 깊이 검사 없이 가장 먼저) ──
    (function buildStars() {
      var N = 3600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), R = 6000;
      var seed = 20261230;
      function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      for (var i = 0; i < N; i++) {
        var az, el;
        if (i < 2200) { az = rnd() * PI2; el = Math.asin(rnd() * 2 - 1); }
        else { // 은하수 띠 — 기울어진 큰 원 근처에 몰아 뿌린다
          az = rnd() * PI2;
          el = Math.sin(az * 1.0 + 0.6) * 0.55 + (rnd() + rnd() - 1) * 0.22;
        }
        var ce = Math.cos(el);
        pos[i * 3] = Math.cos(ce) * Math.sin(az) * R; pos[i * 3 + 1] = Math.sin(el) * R; pos[i * 3 + 2] = Math.cos(ce) * Math.cos(az) * R;
        var b = i < 2200 ? (0.45 + 0.55 * Math.pow(rnd(), 2)) : (0.22 + 0.3 * rnd());
        var t = rnd();
        col[i * 3] = b * (t < 0.2 ? 0.82 : (t < 0.32 ? 1.0 : 0.94));
        col[i * 3 + 1] = b * (t < 0.2 ? 0.9 : (t < 0.32 ? 0.96 : 0.95));
        col[i * 3 + 2] = b * (t < 0.2 ? 1.0 : (t < 0.32 ? 0.9 : 0.86));
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      // PointsMaterial + vertexColors 로 색을 쓰되 transparent=false → 불투명 목록에서 renderOrder -20 으로 가장 먼저.
      var mat = new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false, fog: false, transparent: false });
      var pts = new T.Points(geo, mat);
      pts.renderOrder = -20; pts.frustumCulled = false; pts.visible = false;
      scene.add(pts);
      G.stars = pts;
    })();

    // ── 궤도 로켓 (v5.9.16 — 전용 궤도 로켓과 같은 모델: 꼬리 y=0 · 꼬리끝 y=57 · 꼬리 → +Y 노즈) ──
    ensureShip();

    G.saved = null;
    G.sceneOn = false;
  }

  // ── 8. 장면 전환 (궤도 장면 ↔ 마을) ────────────────────────────────────────
  function setScene(on) {
    if (!O.built || G.sceneOn === on) return;
    G.sceneOn = on;
    var scene = M.scene, renderer = M.renderer;
    if (on) {
      G.saved = {
        bg: (scene.background && scene.background.isColor) ? scene.background.getHex() : null,
        fog: scene.fog || null,
        shadow: !!(renderer && renderer.shadowMap.enabled)
      };
      // 마을 장면의 물건은 전부 숨긴다 — 뿌리 그룹 밖에 직접 붙은 것들(물·구름·오리배·하늘 돔·별)도 함께.
      G.hidden = [];
      for (var i = 0; i < scene.children.length; i++) {
        var ch = scene.children[i];
        if (ch === G.root || ch === G.stars || ch === G.ship || ch.isLight) continue;
        G.hidden.push({ o: ch, v: ch.visible });
        ch.visible = false;
      }
      scene.fog = null;
      if (scene.background && scene.background.setHex) scene.background.setHex(0x02040a);
      if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = false;
      if (M.sun) M.sun.castShadow = false;
      G.root.visible = true; G.halo.visible = true; G.stars.visible = true;
      G.marker.visible = false;
    } else {
      var sv = G.saved || {};
      if (G.hidden) {
        for (var k = 0; k < G.hidden.length; k++) G.hidden[k].o.visible = G.hidden[k].v;
        G.hidden = null;
      }
      scene.fog = (sv.fog !== undefined ? sv.fog : scene.fog);
      if (sv.bg !== null && sv.bg !== undefined && scene.background && scene.background.setHex) scene.background.setHex(sv.bg);
      if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = sv.shadow !== false;
      if (M.sun) M.sun.castShadow = sv.shadow !== false;
      if (M.dome) M.dome.visible = true;
      if (M.skyStars && M.skyStars.group) M.skyStars.group.visible = true;
      G.root.visible = false; G.halo.visible = false; G.stars.visible = false; G.marker.visible = false;
    }
  }

  // ── 9. 상태 진행 ─────────────────────────────────────────────────────────────
  function setPhase(p) {
    O.phase = p; O.t = 0;
    if (p === 'rise' || p === 'fall') O.wipe = WIPE_T;   // 장면 치환(마을 ↔ 지구) 순간에만 부드러운 섬광
  }
  function progressNow() {
    if (O.phase === 'cruise') return clamp01(O.theta / PI2);
    if (O.phase === 'descent' || O.phase === 'fall' || O.phase === 'touch' || O.phase === 'done') return 1;
    return 0;
  }

  // ── v5.9.16 — 세계 장면 궤적: 점화·카운트다운 → 수직 이륙 → 중력 턴(火) / 재진입 중력 턴 귀환 → 수직 착륙 → 주차 ──
  //   반환: 발사대 위 로켓 꼬리(엔진 끝)의 세계 좌표 x·y·z · tilt(수직=0 .. 62°=TILT_MAX) · throttle(0..1)
  function worldPose(phase, t) {
    var u, e1, e2;
    if (phase === 'countdown') {
      return { x: PAD_X, y: PAD_Y, z: PAD_Z, tilt: 0, throttle: clamp01((t - 1.3) / 1.7) * 0.55 };
    }
    if (phase === 'liftoff') {
      u = clamp01(t / LO_T);
      return { x: PAD_X, y: PAD_Y + (LIFT_ALT - PAD_Y) * Math.pow(u, 2.05), z: PAD_Z, tilt: 0, throttle: 1 };
    }
    if (phase === 'pitchover') {
      u = clamp01(t / PO_T); e1 = Math.pow(u, 1.35); e2 = Math.pow(u, 2.15);
      return { x: PAD_X + HX * TURN_D * e2, y: LIFT_ALT + (TURN_TOP - LIFT_ALT) * e1, z: PAD_Z + HZ * TURN_D * e2,
        tilt: TILT_MAX * ease(u), throttle: 1 };
    }
    if (phase === 'fall') {
      u = clamp01(t / FALL_T); e1 = Math.pow(1 - u, 1.35); e2 = Math.pow(1 - u, 2.15);
      return { x: PAD_X + HX * TURN_D * e2, y: LIFT_ALT + (TURN_TOP - LIFT_ALT) * e1, z: PAD_Z + HZ * TURN_D * e2,
        tilt: TILT_MAX * ease(1 - u), throttle: u > 0.5 ? ease((u - 0.5) / 0.5) : 0 };
    }
    if (phase === 'touch') {
      u = clamp01(t / TOUCH_T); e1 = Math.pow(1 - u, 2.6);
      return { x: PAD_X, y: PAD_Y + (LIFT_ALT - PAD_Y) * e1, z: PAD_Z, tilt: 0,
        throttle: u < 0.86 ? 1 : Math.max(0, (1 - u) / 0.14) };
    }
    return { x: PAD_X, y: PAD_Y, z: PAD_Z, tilt: 0, throttle: 0 };   // done · idle(주차)
  }

  function advance(dt) {
    if (O.freeze) return;
    O.clock += dt;
    if (O.wipe > 0) O.wipe = Math.max(0, O.wipe - dt);
    O.t += dt;
    if (O.phase === 'countdown') {
      if (O.t >= CD_T) setPhase('liftoff');
    } else if (O.phase === 'liftoff') {
      if (O.t >= LO_T) setPhase('pitchover');
    } else if (O.phase === 'pitchover') {
      if (O.t >= PO_T) setPhase('rise');            // 여기서 궤도 장면(지구)으로 — 2,500m · 1,600m 전진한 자리
    } else if (O.phase === 'rise') {
      var u = clamp01(O.t / RISE_T);
      O.alt = TURN_TOP + (ORBIT_ALT - TURN_TOP) * ease(u);
      O.theta = 0;
      if (O.t >= RISE_T) { O.alt = ORBIT_ALT; setPhase('cruise'); }
    } else if (O.phase === 'cruise') {
      var sp = SPEEDS[O.speedIdx];
      O.theta += dt * (PI2 / LAP_SEC) * sp;
      O.alt = ORBIT_ALT;
      if (O.theta >= PI2) { O.theta = PI2; O.laps++; setPhase('descent'); }
    } else if (O.phase === 'descent') {
      var ud = clamp01(O.t / DESCENT_T);
      O.alt = ORBIT_ALT + (TURN_TOP - ORBIT_ALT) * ease(ud);
      O.theta = PI2;
      if (O.t >= DESCENT_T) { O.alt = TURN_TOP; setPhase('fall'); }   // 다시 마을 장면으로 — 중력 턴 역순 귀환
    } else if (O.phase === 'fall') {
      if (O.t >= FALL_T) setPhase('touch');
    } else if (O.phase === 'touch') {
      if (O.t >= TOUCH_T) { setPhase('done'); if (O.opts && O.opts.onDone) O.opts.onDone(); }
    }
    O.progress = progressNow();
  }
  function orbitFlame() {
    if (O.phase === 'rise') return O.t < RISE_T * 0.55 ? 1 - (O.t / (RISE_T * 0.55)) * 0.8 : 0;
    if (O.phase === 'descent') return O.t > DESCENT_T * 0.55 ? 0.25 + 0.75 * ease(clamp01((O.t - DESCENT_T * 0.55) / (DESCENT_T * 0.3))) : 0;
    return 0;
  }
  function hazeAt(alt) {
    if (alt >= 150000) return 0;
    return Math.min(1, Math.exp(-Math.max(0, alt - TURN_TOP) / 9000));
  }

  // ── 10. 카메라·장면 배치 (매 프레임) ────────────────────────────────────────
  var _m4 = null, _vx = null, _vy = null, _vz = null, _q = null;
  function setFlame(ship, flame, core, throttle, clock) {
    var on = throttle > 0.02;
    flame.visible = on; core.visible = on;
    if (!on) return;
    var flick = 0.9 + 0.1 * Math.sin(clock * 43) + 0.05 * Math.sin(clock * 71);
    flame.scale.set(0.75 + throttle * 0.3, throttle * (0.8 + 0.25 * flick), 0.75 + throttle * 0.3);
    core.scale.set(0.8 + throttle * 0.2, throttle * (0.65 + 0.2 * flick), 0.8 + throttle * 0.2);
  }
  function setLens(cam, fov, near, far) {
    if (cam.fov !== fov || cam.near !== near || cam.far !== far) {
      cam.fov = fov; cam.near = near; cam.far = far; cam.updateProjectionMatrix();
    }
  }
  // v5.9.16 — 고도에 따라 하늘을 부드럽게: 파랑(지상) → 짙은 남색 → 검정 별밤. M.dome 셰이더가 낮↔우주 텍스처를 섞는다.
  // v5.9.17 — 고침: 지상 구간(고도 380m 미만 · e=0)에서는 하늘 돔을 원래 재질 그대로 둔다.
  //   예전엔 이륙 시작(고도 20m)부터 곧바로 하늘 섞기 ShaderMaterial 로 바꿔 버려서, 0.5초마다 오는 스냅숏의 applyTime 이
  //   dome.material.color.setRGB(...) 를 부르다 'Cannot read properties of undefined (reading setRGB)' 로 장면 JSON 오류가 났다.
  //   (셰이더에는 color 가 없다 — 색은 skyK 로만 섞는다.) 이제 고도가 380m 를 넘으면 그때만 셰이더로 바꾸고,
  //   내려오면 원래 재질로 되돌린다(pet3d.js applyTime 도 dome.material.color 존재를 확인하고 칠한다).
  function worldSky(camY) {
    var u = clamp01((camY - SKY_LO) / (SKY_HI - SKY_LO));
    var e = ease(u);
    if (G.skyMix && M.dome) {
      if (e <= 1e-4) {
        G.skyMix.uniforms.skyK.value = 0;
        if (G.domeMat && M.dome.material !== G.domeMat) { M.dome.material = G.domeMat; G.domeMat.needsUpdate = true; }
      } else {
        if (M.dome.material !== G.skyMix) M.dome.material = G.skyMix;
        G.skyMix.uniforms.skyK.value = e;
      }
    } else if (M.setSkyMode) {
      M.setSkyMode(u > 0.5);
    }
    var fog = M.scene && M.scene.fog;
    if (fog && fog.color && fog.color.setRGB) {
      var fr, fg, fb;
      if (u < 0.5) { var k1 = ease(u / 0.5); fr = lerp(0.749, 0.070, k1); fg = lerp(0.894, 0.150, k1); fb = lerp(1.0, 0.360, k1); }
      else { var k2 = ease((u - 0.5) / 0.5); fr = lerp(0.070, 0.016, k2); fg = lerp(0.150, 0.026, k2); fb = lerp(0.360, 0.060, k2); }
      fog.color.setRGB(fr, fg, fb);
      fog.near = Math.max(460, camY * 0.42);
      fog.far = Math.max(1400, 1500 + camY * 2.4);
    }
  }
  /** 마을 하늘로 되돌린다 — 궤도 비행을 끝내거나 떠날 때. */
  function restoreSky() {
    if (G.skyMix && M.dome) {
      G.skyMix.uniforms.skyK.value = 0;
      if (G.domeMat && M.dome.material === G.skyMix) { M.dome.material = G.domeMat; G.domeMat.needsUpdate = true; }
    }
    if (M.setSkyMode) M.setSkyMode(false);
  }

  function camera(cam) {
    if (!O.active || !O.built) return;
    var orb = inOrbit();
    setScene(orb);
    if (!_m4) { _m4 = new T.Matrix4(); _vx = new T.Vector3(); _vy = new T.Vector3(); _vz = new T.Vector3(); _q = new T.Quaternion(); }

    if (orb) {
      var th = O.theta, alt = O.alt;
      var up = radialAt(th), fwd = forwardAt(th), right = vcross(fwd, up);
      var P = orbitPoint(th, alt);                 // 로켓 — 지구 중심 기준 ECEF (f64 · m)
      // 자세: 상승(중력 턴 62°에서 시작해 서서히 눕는다) → 순항(진행 방향) → 하강(다시 62°로 선다)
      var tilt = 0;
      if (O.phase === 'rise') tilt = TILT_MAX * (1 - ease(clamp01(O.t / (RISE_T * 0.62))));
      else if (O.phase === 'descent') tilt = TILT_MAX * ease(clamp01(((O.t / DESCENT_T) - 0.5) / 0.5));
      var sa2 = Math.sin(tilt), ca2 = Math.cos(tilt);
      var nose = vnorm(V3(up.x * sa2 + fwd.x * ca2, up.y * sa2 + fwd.y * ca2, up.z * sa2 + fwd.z * ca2));
      var dorsal = vnorm(vcross(right, nose));
      var C;                                        // 카메라 — 지구 중심 기준 ECEF (f64 · m)
      if (O.view === 'chase') {
        var az = O.chaseAz, el = Math.max(-0.85, Math.min(1.25, O.chaseEl));
        var ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az);
        var dir = V3(-fwd.x * ca * ce + right.x * sa * ce + up.x * se,
                     -fwd.y * ca * ce + right.y * sa * ce + up.y * se,
                     -fwd.z * ca * ce + right.z * sa * ce + up.z * se);
        C = vadd(P, dir, O.chaseDist);
      } else {
        // 1인칭 창밖 — 로켓 앞유리(뱃머리 바로 앞)에서 본다: 기체가 시야를 가리지 않는다
        C = vadd(vadd(P, nose, SHIP_LEN + 2), dorsal, 2.4);
      }
      // ── Floating Origin: 카메라 기준 상대 f64 차분 → f32 ──
      G.root.position.set(-C.x, -C.y, -C.z);
      G.haloMat.uniforms.earthC.value.set(-C.x, -C.y, -C.z);
      G.earthMat.uniforms.cloudShift.value = (O.clock * 0.00042) % 1;
      G.earthMat.uniforms.haze.value = hazeAt(alt);
      // 펫 스냅샷(applyTime)이 배경 객체를 새로 바꿔 끼우므로 매 프레임 다시 칠한다(궤도 = 검은 우주).
      if (M.scene.background && M.scene.background.setHex) M.scene.background.setHex(0x02040a);

      var spx = P.x - C.x, spy = P.y - C.y, spz = P.z - C.z;     // 로켓 상대 위치(수백 m 안팎)
      G.ship.position.set(spx, spy, spz);
      _vx.set(right.x, right.y, right.z); _vy.set(nose.x, nose.y, nose.z); _vz.set(dorsal.x, dorsal.y, dorsal.z);
      _m4.makeBasis(_vx, _vy, _vz);
      G.ship.quaternion.setFromRotationMatrix(_m4);
      G.ship.visible = O.view === 'chase';
      setFlame(G.ship, G.flame, G.flameCore, orbitFlame(), O.clock);

      // 태양 빛 — 카메라 기준 방향(지구 중심 좌표와 같은 축)
      if (M.sun) {
        M.sun.position.set(SUN_DIR.x * 5000, SUN_DIR.y * 5000, SUN_DIR.z * 5000);
        M.sun.target.position.set(0, 0, 0); M.sun.target.updateMatrixWorld();
      }
      // 한반도 위치 표식 — 지평선 안에 들어오고 표식 높이(205km)보다 위에 있을 때만
      var cdir = vnorm(C);
      var ang = Math.acos(Math.max(-1, Math.min(1, vdot(cdir, U0))));
      var horizon = Math.acos(R_EARTH / (R_EARTH + Math.max(1, alt)));
      G.marker.visible = alt > 250000 && ang < horizon + 0.035;

      // 카메라
      cam.position.set(0, 0, 0);
      cam.up.set(up.x, up.y, up.z);
      if (O.view === 'chase') {
        cam.lookAt(spx + nose.x * 24, spy + nose.y * 24, spz + nose.z * 24);   // v5.9.16 — 기체 중심(꼬리 0 → 57m)을 본다
        setLens(cam, 52, 1.0, 3.0e7);
      } else {
        var cy = Math.cos(O.yaw), sy = Math.sin(O.yaw), cp = Math.cos(O.pitch), spp = Math.sin(O.pitch);
        var hx = fwd.x * cy - right.x * sy, hy = fwd.y * cy - right.y * sy, hz = fwd.z * cy - right.z * sy;
        cam.lookAt(hx * cp + up.x * spp, hy * cp + up.y * spp, hz * cp + up.z * spp);
        setLens(cam, 62, 1.0, 3.0e7);
      }
      O.dbg = { camEcef: [C.x, C.y, C.z], shipRel: [spx, spy, spz], earthRel: [-C.x, -C.y, -C.z], alt: alt, thetaDeg: th * R2D };
    } else {
      // ── 세계 구간 (v5.9.16): 점화 카운트다운 · 수직 이륙 · 중력 턴 · 재진입 · 착륙 · 주차 ──
      var wp = worldPose(O.phase, O.t);
      var ct2 = Math.cos(wp.tilt), st2 = Math.sin(wp.tilt);
      var nx = HX * st2, ny = ct2, nz = HZ * st2;              // 로켓 노즈(+Y 로컬)
      var dxx = -HX * ct2, dyy = st2, dzz = -HZ * ct2;         // 등면(+Z 로컬) — 수직일 때 뒤쪽, 누우면 위쪽
      G.ship.position.set(wp.x, wp.y, wp.z);
      _vx.set(SX, 0, SZ); _vy.set(nx, ny, nz); _vz.set(dxx, dyy, dzz);
      _m4.makeBasis(_vx, _vy, _vz);
      G.ship.quaternion.setFromRotationMatrix(_m4);
      G.ship.visible = true;
      setFlame(G.ship, G.flame, G.flameCore, wp.throttle, O.clock);
      var camY;
      if (O.view === 'chase') {
        // 3인칭 관람 — 비행 방향 뒤·위에서 로켓을 따라간다(드래그로 방위·고도 회전)
        var waz = O.chaseAz, wel = Math.max(-0.35, Math.min(1.2, O.chaseEl));
        var wce = Math.cos(wel), wse = Math.sin(wel), wca = Math.cos(waz), wsa = Math.sin(waz);
        var wdist = 92 + Math.max(0, wp.y - 60) * 0.034;
        var wcx = wp.x + (-HX * wca * wce + SX * wsa * wce) * wdist;
        var wcy = wp.y + 22 + wse * wdist;
        var wcz = wp.z + (-HZ * wca * wce + SZ * wsa * wce) * wdist;
        if (wcy < 4) wcy = 4;
        cam.position.set(wcx, wcy, wcz);
        cam.up.set(0, 1, 0);
        cam.lookAt(wp.x + nx * 25, wp.y + ny * 25 + 4, wp.z + nz * 25);
        setLens(cam, 54, 0.5, 22000);
        camY = wcy;
      } else {
        // 1인칭 창밖 — 로켓 꼬리끝 바로 앞에서 보며, 시선은 세계 수평선 기준(진행 방향 ±yaw · 상하 elev = 0.18 + pitch)
        //  수직 이륙 중에도 하늘만 보지 않고 발사장 너머 마을을 내려다보듯 — 궤도 장면의 창밖 시점과도 이어진다(기본 elev −0.24rad).
        var off = SHIP_LEN + 2.0;
        var rcx = wp.x + nx * off + dxx * 2.6, rcy = wp.y + ny * off + dyy * 2.6, rcz = wp.z + nz * off + dzz * 2.6;
        var cwy = Math.cos(O.yaw), swy = Math.sin(O.yaw);
        var elev = Math.max(-1.1, Math.min(1.15, -0.08 + O.pitch));
        var cev = Math.cos(elev), sev = Math.sin(elev);
        var dxh = HX * cwy - SX * swy, dzh = HZ * cwy - SZ * swy;
        cam.position.set(rcx, rcy, rcz);
        cam.up.set(0, 1, 0);
        cam.lookAt(rcx + dxh * cev, rcy + sev, rcz + dzh * cev);
        setLens(cam, 62, 0.5, 22000);
        camY = rcy;
      }
      if (M.dome) M.dome.position.copy(cam.position);
      if (M.skyStars && M.skyStars.group) M.skyStars.group.position.copy(cam.position);
      worldSky(camY);
      O.dbg = { world: [wp.x, wp.y, wp.z], tilt: wp.tilt, camY: camY };
    }
  }

  // 순수 WebAudio 연료 — 궤도 비행 전용 로켓의 점화·이륙·착륙 굉음(audio-plan 이 부른다)
  function audioSource() {
    if (!O.active || inOrbit()) return null;
    var wp = worldPose(O.phase, O.t);
    if (wp.throttle < 0.02) return null;
    return { id: 'orbitRocket', kind: 'rocket', x: wp.x, y: wp.y + 20, z: wp.z, speed: wp.throttle, ride: O.view === 'ride' };
  }

  // ── 11. 매 프레임 ────────────────────────────────────────────────────────────
  function smokePower() {
    if (O.phase === 'countdown') return Math.max(0, (O.t - 1.2) / (CD_T - 1.2)) * 0.8;
    if (O.phase === 'liftoff') return Math.max(0.35, 1 - (O.t / LO_T) * 0.65);
    if (O.phase === 'pitchover') return Math.max(0, 0.35 * (1 - O.t / 1.8));
    if (O.phase === 'touch') return O.t > TOUCH_T * 0.5 ? ease(clamp01((O.t / TOUCH_T - 0.5) / 0.5)) * 0.9 : 0;
    if (O.phase === 'done') return Math.max(0, 0.9 * (1 - O.t / 1.8));
    return 0;
  }
  function updateSmoke() {
    if (!G.smoke) return;
    var p = O.active ? smokePower() : 0;
    G.smoke.visible = p > 0.02;
    var burstOn = false, bth = 0;
    if (O.active) {
      if (O.phase === 'liftoff' && O.t < 2.6) { burstOn = true; bth = Math.max(0, 1 - O.t / 2.6); }
      else if (O.phase === 'touch' && O.t > TOUCH_T - 1.5) { burstOn = true; bth = clamp01(1 - (TOUCH_T - O.t) / 1.5); }
      else if (O.phase === 'countdown' && O.t > CD_T - 0.7) { burstOn = true; bth = (O.t - (CD_T - 0.7)) / 0.7 * 0.8; }
    }
    if (G.burst) {
      G.burst.visible = burstOn;
      if (burstOn) {
        var bs = 11 + bth * 10 + 0.5 * Math.sin(O.clock * 37);
        G.burst.position.set(PAD_X, 1.2, PAD_Z);
        G.burst.scale.set(bs, bs * .5, bs);
        G.burst.material.opacity = .28 + bth * .28;
      }
    }
    if (!G.smoke.visible) return;
    if (G.smokeMats) { G.smokeMats[0].opacity = 0.62 * p; G.smokeMats[1].opacity = 0.48 * p; }
    for (var i = 0; i < G.puffs.length; i++) {
      var pf = G.puffs[i];
      var prog = (O.clock * 0.24 + pf.ph) % 1;
      var rad = pf.r0 * (0.6 + prog * 1.55) * (0.5 + p * 0.85);
      pf.m.position.set(PAD_X + Math.sin(pf.a) * rad * 1.25, 1.0 + prog * (7 + pf.up) * p + pf.up * 0.4, PAD_Z + Math.cos(pf.a) * rad * 1.25);
      var sc = (1.7 + prog * 4.4) * (0.5 + p * 0.85);
      pf.m.scale.set(sc, sc * 0.82, sc);
      pf.m.visible = prog < 0.93;
    }
  }
  function tick(dt, now) {
    if (M.scene) ensureShip();       // v5.9.16 — 전용 발사대 위에 상시 서 있는 궤도 로켓(첫 프레임에 1번)
    if (!O.active) return;
    advance(dt);
    updateSmoke();
    updateHud();
  }

  // ── 12. 조작 ─────────────────────────────────────────────────────────────────
  function drag(dx, dy) {
    if (!O.active) return;
    if (O.view === 'chase') {                       // 3인칭 관람 — 궤도든 세계 구간이든 방위·고도 회전
      O.chaseAz -= dx * 0.005;
      O.chaseEl = Math.max(-0.35, Math.min(1.2, O.chaseEl + dy * 0.004));
    } else {
      O.yaw += dx * 0.007;
      O.pitch = Math.max(-1.15, Math.min(0.7, O.pitch - dy * 0.004));
    }
  }

  // ── 13. HUD (DOM — 웹·안드로이드 WebView 공용) ──────────────────────────────
  var hud = null, wipeEl = null;
  function ensureHud() {
    if (hud) return;
    var st = document.createElement('style');
    st.textContent =
      '#orbitHud{position:fixed;left:50%;bottom:14%;transform:translateX(-50%);z-index:58;width:min(440px,93vw);'
      + 'background:rgba(8,22,44,.9);border:1px solid rgba(120,200,255,.55);border-radius:18px;padding:10px 13px 11px;'
      + 'color:#eaf6ff;font:600 13px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;'
      + 'box-shadow:0 8px 26px rgba(0,10,30,.55);text-align:center;box-sizing:border-box}'
      + '#orbitHud .oh-t{font-size:14px;letter-spacing:.2px}'
      + '#orbitHud .oh-bar{height:6px;border-radius:3px;background:rgba(255,255,255,.16);margin:7px 0 6px;overflow:hidden}'
      + '#orbitHud .oh-bar i{display:block;height:100%;width:0%;border-radius:3px;background:linear-gradient(90deg,#3fd0ff,#ffd95e)}'
      + '#orbitHud .oh-n{font:500 12px/1.4 -apple-system,"Roboto","Noto Sans KR",sans-serif;color:#cfe8ff;min-height:16px}'
      + '#orbitHud .oh-b{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:8px}'
      + '#orbitHud .oh-b button{font:700 12.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;border:0;border-radius:16px;padding:8px 11px;background:#ffcf68;color:#0f2a44}'
      + '#orbitHud .oh-b button.alt{background:#9fd6ff}'
      + '#orbitHud .oh-b button.exit{background:#d8e6f0}'
      + '#orbitWipe{position:fixed;inset:0;z-index:57;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 45%,#f2faff 0%,#bfe2ff 45%,#6fb0ee 100%)}';
    document.head.appendChild(st);
    hud = document.createElement('div');
    hud.id = 'orbitHud';
    hud.innerHTML = '<div class="oh-t">🌍 궤도 비행 · 지구 한 바퀴</div>'
      + '<div class="oh-bar"><i></i></div>'
      + '<div class="oh-n"></div>'
      + '<div class="oh-b">'
      + '<button type="button" data-a="speed">1×</button>'
      + '<button type="button" data-a="view" class="alt">🛰 3인칭 관람</button>'
      + '<button type="button" data-a="again" class="alt">🔄 다시</button>'
      + '<button type="button" data-a="exit" class="exit">🏠 마을로 복귀</button>'
      + '</div>';
    document.body.appendChild(hud);
    wipeEl = document.createElement('div'); wipeEl.id = 'orbitWipe';
    document.body.appendChild(wipeEl);
    var btns = hud.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      (function (b) { b.onclick = function () { onHudButton(b.getAttribute('data-a')); }; })(btns[i]);
    }
  }
  function hudNote() {
    var p = Math.round(O.progress * 100);
    var km = Math.round(O.progress * (LAP_M / 1000));
    if (O.phase === 'countdown') {
      var n = Math.max(1, Math.ceil(CD_T - O.t));
      return O.t > 1.3 ? '🔥 점화! 발사대 고정 해제 — ' + n + '…' : '🚀 전용 궤도 발사장 · 점화 카운트다운 ' + n + '…';
    }
    if (O.phase === 'liftoff') return '🚀 수직 이륙 — 전용 궤도 발사대에서 상승 중 · 고도 ' + Math.round(worldPose('liftoff', O.t).y).toLocaleString() + 'm';
    if (O.phase === 'pitchover') {
      var wp = worldPose('pitchover', O.t);
      return '🛫 중력 턴 — 기울며 가속 중 · 고도 ' + Math.round(wp.y).toLocaleString() + 'm · 기울기 ' + Math.round(wp.tilt * R2D) + '°';
    }
    if (O.phase === 'rise') return '🌍 대기권 탈출 — 고도 ' + Math.round(O.alt).toLocaleString() + 'm → 400km 궤도';
    if (O.phase === 'cruise') {
      var ll = latLonOf(orbitPoint(O.theta, ORBIT_ALT));
      var sp = SPEEDS[O.speedIdx];
      var remain = Math.max(0, Math.ceil((1 - O.progress) * LAP_SEC / sp));
      return '순항 ' + p + '% · ' + km.toLocaleString() + 'km / 40,075km · 고도 400km · 위도 '
        + Math.abs(ll.lat).toFixed(1) + '°' + (ll.lat >= 0 ? 'N' : 'S') + ' 경도 '
        + Math.abs(ll.lon).toFixed(1) + '°' + (ll.lon >= 0 ? 'E' : 'W') + ' · 남은 ' + remain + '초';
    }
    if (O.phase === 'descent') return '🛬 궤도 하강 — 한반도 상공 · 고도 ' + Math.round(O.alt).toLocaleString() + 'm';
    if (O.phase === 'fall') return '🛬 재진입 — 전용 궤도 발사장으로 접근 중 · 고도 ' + Math.round(worldPose('fall', O.t).y).toLocaleString() + 'm';
    if (O.phase === 'touch') return '🚀 착륙 — 전용 궤도 발사대 · 고도 ' + Math.round(worldPose('touch', O.t).y).toLocaleString() + 'm';
    return '지구 한 바퀴 40,075km 완주! 전용 궤도 발사대에 무사히 돌아왔어요.';
  }
  function updateHud() {
    if (!hud) return;
    if (O.clock - O.lastHud < 0.08 && O.active) return;
    O.lastHud = O.clock;
    hud.style.display = O.active ? 'block' : 'none';
    if (wipeEl) wipeEl.style.opacity = (O.active && O.wipe > 0) ? String(Math.min(1, O.wipe / WIPE_T * 1.6)) : '0';
    if (!O.active) return;
    var bar = hud.querySelector('.oh-bar i'); if (bar) bar.style.width = (Math.round(O.progress * 1000) / 10) + '%';
    var note = hud.querySelector('.oh-n'); if (note) note.textContent = hudNote();
    var title = hud.querySelector('.oh-t');
    if (title) title.textContent = O.phase === 'done' ? '🌍 지구 한 바퀴 완주!' : '🌍 궤도 비행 · 지구 한 바퀴' + (O.phase === 'cruise' ? ' (' + SPEEDS[O.speedIdx] + '×)' : '');
    var bSpeed = hud.querySelector('button[data-a="speed"]'); if (bSpeed) bSpeed.textContent = SPEEDS[O.speedIdx] + '×';
    var bView = hud.querySelector('button[data-a="view"]'); if (bView) bView.textContent = O.view === 'ride' ? '🛰 3인칭 관람' : '🪟 1인칭 창밖';
    var bAgain = hud.querySelector('button[data-a="again"]'); if (bAgain) bAgain.textContent = O.phase === 'done' ? '🔄 다시 한 바퀴' : '🔄 다시';
  }
  function onHudButton(a) {
    if (a === 'speed') { O.speedIdx = (O.speedIdx + 1) % SPEEDS.length; O.lastHud = -9; updateHud(); }
    else if (a === 'view') { O.view = O.view === 'ride' ? 'chase' : 'ride'; O.chaseAz = 0; O.chaseEl = 0.2; O.lastHud = -9; updateHud(); }
    else if (a === 'again') restart();
    else if (a === 'exit') exit();
  }

  // ── 14. 시작·정지·점프 ───────────────────────────────────────────────────────
  function resetJourney() {
    O.phase = 'countdown'; O.t = 0; O.theta = 0; O.alt = 0; O.progress = 0; O.laps = 0;
    O.yaw = 0; O.pitch = -0.16; O.chaseAz = 0; O.chaseEl = 0.20; O.wipe = 0; O.freeze = false;
    O.lastHud = -9; O.dbg = null;
  }
  function start(opts) {
    ensure();
    ensureHud();
    O.opts = opts || {};
    O.active = true;
    O.view = O.view === 'chase' ? 'chase' : 'ride';
    resetJourney();
    setScene(false);          // 마을 장면 — 전용 궤도 발사대에서 점화·이륙한다
    updateSmoke();
    updateHud();
    return true;
  }
  function restart() {
    if (!O.active) { start(O.opts); return; }
    resetJourney();
    updateHud();
  }
  function stop() {
    if (!O.active) return;
    O.active = false;
    O.phase = 'idle'; O.t = 0; O.freeze = false;
    setScene(false);
    restoreSky();
    parkShip();               // 로켓은 전용 발사대에 다시 서 있다 — 평소에도 보인다
    if (hud) hud.style.display = 'none';
    if (wipeEl) wipeEl.style.opacity = '0';
  }
  function exit() {
    var cb = O.opts && O.opts.onExit;
    stop();
    if (cb) cb();
  }
  /** 검사·캡처용 — 원하는 단계·각도로 바로 옮긴다(앱 동작에는 쓰지 않는다). */
  function jump(o) {
    o = o || {};
    if (!O.active) start();
    O.freeze = o.freeze !== false;      // 기본: 그 자세로 멈춰 선다
    if (o.phase) { O.phase = o.phase; O.t = 0; }
    if (O.phase === 'cruise') {
      if (o.thetaDeg !== undefined) O.theta = o.thetaDeg * D2R;
      else if (o.theta !== undefined) O.theta = o.theta;
      if (o.thetaDeg === undefined && o.theta === undefined) O.theta = O.theta || 0;
      O.alt = o.alt !== undefined ? o.alt : ORBIT_ALT;
      O.progress = clamp01(O.theta / PI2);
    } else if (O.phase === 'rise' || O.phase === 'descent') {
      O.t = o.t !== undefined ? o.t : 0;
      var u = clamp01(O.t / (O.phase === 'rise' ? RISE_T : DESCENT_T));
      var e = ease(u);
      O.alt = O.phase === 'rise' ? TURN_TOP + (ORBIT_ALT - TURN_TOP) * e : ORBIT_ALT + (TURN_TOP - ORBIT_ALT) * e;
      O.theta = O.phase === 'rise' ? 0 : PI2;
      O.progress = O.phase === 'rise' ? 0 : 1;
    } else {
      O.t = o.t !== undefined ? o.t : 0;   // countdown · liftoff · pitchover · fall · touch · done
    }
    if (o.view) O.view = o.view;
    if (o.yaw !== undefined) O.yaw = o.yaw;
    if (o.pitch !== undefined) O.pitch = o.pitch;
    if (o.chaseAz !== undefined) O.chaseAz = o.chaseAz;
    if (o.chaseEl !== undefined) O.chaseEl = o.chaseEl;
    if (o.chaseDist !== undefined) O.chaseDist = o.chaseDist;
    if (o.speedIdx !== undefined) O.speedIdx = o.speedIdx;
    if (o.alt !== undefined && O.phase === 'cruise') O.alt = o.alt;
    O.wipe = 0; O.lastHud = -9;
    updateSmoke();
    updateHud();
    return state();
  }
  function state() {
    if (!O.active) return { active: false };
    var s = {
      active: true, phase: O.phase, t: O.t, theta: O.theta, thetaDeg: O.theta * R2D,
      progress: O.progress, alt: O.alt, speed: SPEEDS[O.speedIdx], speedIdx: O.speedIdx,
      view: O.view, yaw: O.yaw, pitch: O.pitch, chaseAz: O.chaseAz, chaseEl: O.chaseEl, chaseDist: O.chaseDist,
      laps: O.laps, distKm: O.progress * LAP_M / 1000,
      R_EARTH: R_EARTH, ORBIT_ALT: ORBIT_ALT, LAP_M: LAP_M, LAP_SEC: LAP_SEC,
      frozen: O.freeze, built: O.built
    };
    if (inOrbit()) {
      var ll = latLonOf(orbitPoint(O.theta, O.alt));
      s.lat = ll.lat; s.lon = ll.lon;
    } else {
      var wp = worldPose(O.phase, O.t);
      s.wx = wp.x; s.wy = wp.y; s.wz = wp.z; s.tilt = wp.tilt; s.throttle = wp.throttle;
    }
    if (O.dbg) { s.camEcef = O.dbg.camEcef; s.shipRel = O.dbg.shipRel; s.earthRel = O.dbg.earthRel; if (O.dbg.world) { s.world = O.dbg.world; s.camY = O.dbg.camY; } }
    return s;
  }

  M.orbit = {
    start: start, stop: stop, exit: exit, restart: restart,
    active: function () { return O.active; },
    tick: tick, camera: camera, drag: drag,
    jump: jump, state: state, worldPose: worldPose, audioSource: audioSource,
    padGroup: function () { return (!O.active && G.ship) ? G.ship : null; },
    ship: function () { return G.ship || null; },
    setSpeed: function (i) { O.speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, i | 0)); O.lastHud = -9; updateHud(); },
    toggleView: function () { onHudButton('view'); },
    constants: { R_EARTH: R_EARTH, ORBIT_ALT: ORBIT_ALT, LAP_M: LAP_M, LAP_SEC: LAP_SEC, SPEEDS: SPEEDS, KOREA: KOREA, SUN_GEO: SUN_GEO, TURN_TOP: TURN_TOP, TILT_MAX: TILT_MAX },
    timeline: { CD_T: CD_T, LO_T: LO_T, PO_T: PO_T, RISE_T: RISE_T, DESCENT_T: DESCENT_T, FALL_T: FALL_T, TOUCH_T: TOUCH_T, LIFT_ALT: LIFT_ALT, TURN_D: TURN_D, TURN_TOP: TURN_TOP, TILT_MAX: TILT_MAX, PAD: [PAD_X, PAD_Z], REST_Y: PAD_Y, SHIP_LEN: SHIP_LEN, SKY_LO: SKY_LO, SKY_HI: SKY_HI, HEADING: [HX, HZ] },
    geo: { unit: geoUnit, pos: geoPos, latLon: latLonOf, orbitPoint: orbitPoint, radialAt: radialAt, forwardAt: forwardAt }
  };
})(window.MV, window.THREE);
