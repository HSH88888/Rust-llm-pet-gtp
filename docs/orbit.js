// orbit.js : v5.9.14 🌍 지구 연장 — 로켓을 타고 지구 궤도 한 바퀴
//
//  · 기존 마을(해솔·미래시·금융허브·로켓 마을·하늘공항·수덕사·우주 돔 1,800m)은 그대로 두고,
//    그 위에 **실제 지구 크기 구체**(반지름 R_EARTH = 6,371,000 m)를 얹어 궤도 비행 시점만 새로 연다.
//  · 좌표는 모두 f64(JS number = IEEE-754 64비트) 구면 좌표(위도·경도·고도)로 계산하고,
//    WebGL 에 넘기기 직전에만 **카메라 기준 상대 f32**(Floating Origin)로 바꾼다 → 좌표 지터·떨림 0.
//  · 궤도 모드가 아닐 때는 지구 메시를 아예 만들지도, 그리지도 않는다 → 기본 마을 시점 그리기 호출 +0.
//  · 지구는 처음 궤도 비행을 시작할 때 한 번만 만든다(캔버스 텍스처 3장: 낮 대륙·바다 / 밤 도시 불빛 / 구름).
//  · 순환: 발사대(로켓 마을) 상승 → 1,800m 에코 헥사 우주 돔을 지나 2,150m → 대기권 밖 400km 궤도
//          → 지구 한 바퀴(40,075km · 타임워프 1× = 80초) → 하강 → 발사대 착륙(한반도 위치 표식).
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
  var WORLD_TOP = 2150;                     // 1,800m 우주 돔 위 — 여기서 궤도 장면(지구)으로 바뀐다
  var ASCENT_T = 5.0, RISE_T = 4.0, DESCENT_T = 5.0, LANDING_T = 2.8, WIPE_T = 0.75;
  var LAUNCH = (M.rocket && M.rocket.LAUNCH) || [1262, -180];
  var PAD_X = LAUNCH[0], PAD_Z = LAUNCH[1], PAD_Y = 0.46;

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
    phase: 'idle',           // idle | ascent | rise | cruise | descent | landing | done
    t: 0, theta: 0, alt: 0, progress: 0, laps: 0, speedIdx: 0,
    view: 'ride',            // ride = 1인칭 창밖 · chase = 3인칭 궤도 관람
    yaw: 0, pitch: -0.16,    // 1인칭 시선(드래그 반전 — 다른 탑승물과 같다)
    chaseAz: 0, chaseEl: 0.20, chaseDist: 250,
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

    // ── 궤도 로켓 (스타쉽) ──
    (function buildShip() {
      var g = new T.Group();
      var hull = new T.MeshStandardMaterial({ color: 0xd7e1ec, roughness: 0.36, metalness: 0.6 });
      var dark = new T.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.55, metalness: 0.35 });
      var steel = new T.MeshStandardMaterial({ color: 0x8f9cad, roughness: 0.5, metalness: 0.65 });
      var win = new T.MeshBasicMaterial({ color: 0x9fd8ff });
      var body = new T.Mesh(new T.CylinderGeometry(6, 6, 60, 28, 1, true), hull); g.add(body);
      var nose = new T.Mesh(new T.ConeGeometry(6, 26, 28), hull); nose.position.y = 43; g.add(nose);
      var shield = new T.Mesh(new T.CylinderGeometry(6.14, 6.14, 60, 20, 1, true, Math.PI * 0.5, Math.PI), dark); g.add(shield);
      // 꽁무니 — 어두운 바닥 판 + 엔진 노즐 3기(위에서 보면 밝은 원판이 번쩍이지 않게)
      var base = new T.Mesh(new T.CircleGeometry(6, 28), new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.7, metalness: 0.25 }));
      base.rotation.x = Math.PI / 2; base.position.y = -30.02; g.add(base);
      for (var nz = 0; nz < 3; nz++) {
        var na = nz * PI2 / 3;
        var noz = new T.Mesh(new T.CylinderGeometry(1.35, 2.05, 5.5, 12, 1, true), steel);
        noz.position.set(Math.cos(na) * 2.9, -32.6, Math.sin(na) * 2.9); g.add(noz);
      }
      for (var s = -1; s <= 1; s += 2) {
        var af = new T.Mesh(new T.BoxGeometry(1.4, 11, 7), dark); af.position.set(s * 7.4, -25, 0); af.rotation.z = s * 0.12; g.add(af);
        var ff = new T.Mesh(new T.BoxGeometry(1.2, 8, 4.6), dark); ff.position.set(s * 6.6, 24, 0); ff.rotation.z = s * 0.1; g.add(ff);
      }
      var band = new T.Mesh(new T.CylinderGeometry(6.06, 6.06, 1.6, 28, 1, true), win); band.position.y = 26; g.add(band);
      var fMat = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, fog: false });
      var flame = new T.Mesh(new T.ConeGeometry(4.6, 46, 18, 1, true), fMat); flame.rotation.x = Math.PI; flame.position.y = -53; g.add(flame);
      var fMat2 = new T.MeshBasicMaterial({ color: 0xfff2cf, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, fog: false });
      var core = new T.Mesh(new T.ConeGeometry(2.4, 30, 14, 1, true), fMat2); core.rotation.x = Math.PI; core.position.y = -45; g.add(core);
      flame.visible = false; core.visible = false;
      g.visible = false;
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
      scene.add(g);
      G.ship = g; G.flame = flame; G.flameCore = core;
    })();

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
    if (p === 'rise' || p === 'landing') O.wipe = WIPE_T;
  }
  function progressNow() {
    if (O.phase === 'cruise') return clamp01(O.theta / PI2);
    if (O.phase === 'descent' || O.phase === 'landing' || O.phase === 'done') return 1;
    return 0;
  }
  function advance(dt) {
    if (O.freeze) return;
    O.clock += dt;
    if (O.wipe > 0) O.wipe = Math.max(0, O.wipe - dt);
    O.t += dt;
    if (O.phase === 'ascent') {
      if (O.t >= ASCENT_T) setPhase('rise');
    } else if (O.phase === 'rise') {
      var u = clamp01(O.t / RISE_T);
      O.alt = WORLD_TOP + (ORBIT_ALT - WORLD_TOP) * ease(u);
      O.theta = 0;
      if (O.t >= RISE_T) { O.alt = ORBIT_ALT; setPhase('cruise'); }
    } else if (O.phase === 'cruise') {
      var sp = SPEEDS[O.speedIdx];
      O.theta += dt * (PI2 / LAP_SEC) * sp;
      O.alt = ORBIT_ALT;
      if (O.theta >= PI2) { O.theta = PI2; O.laps++; setPhase('descent'); }
    } else if (O.phase === 'descent') {
      var ud = clamp01(O.t / DESCENT_T);
      O.alt = ORBIT_ALT + (WORLD_TOP - ORBIT_ALT) * ease(ud);
      O.theta = PI2;
      if (O.t >= DESCENT_T) { O.alt = WORLD_TOP; setPhase('landing'); }
    } else if (O.phase === 'landing') {
      if (O.t >= LANDING_T) { setPhase('done'); if (O.opts && O.opts.onDone) O.opts.onDone(); }
    }
    O.progress = progressNow();
  }

  function worldShipPos() {
    var y = PAD_Y;
    if (O.phase === 'ascent') { var u = clamp01(O.t / ASCENT_T); y = PAD_Y + (WORLD_TOP - PAD_Y) * Math.pow(u, 2.1); }
    else if (O.phase === 'landing') { var u2 = ease(clamp01(O.t / LANDING_T)); y = WORLD_TOP + (PAD_Y - WORLD_TOP) * u2; }
    return V3(PAD_X, y, PAD_Z);
  }
  function worldFlame() {
    if (O.phase === 'ascent') { var u = O.t / ASCENT_T; return u < 0.07 ? Math.min(1, u / 0.04) : 1; }
    if (O.phase === 'landing') { var u2 = O.t / LANDING_T; return u2 < 0.8 ? 1 : Math.max(0, (1 - u2) / 0.2); }
    return 0;
  }
  function orbitFlame() {
    if (O.phase === 'rise') return O.t < RISE_T * 0.55 ? 1 - (O.t / (RISE_T * 0.55)) * 0.8 : 0;
    if (O.phase === 'descent') return O.t > DESCENT_T * 0.55 ? 0.25 + 0.75 * ease(clamp01((O.t - DESCENT_T * 0.55) / (DESCENT_T * 0.3))) : 0;
    return 0;
  }
  function hazeAt(alt) {
    if (alt >= 150000) return 0;
    return Math.min(1, Math.exp(-Math.max(0, alt - WORLD_TOP) / 9000));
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
  function worldSky(camY) {
    var hi = Math.max(0, Math.min(1, (camY - 650) / 650));
    if (M.setSkyMode) M.setSkyMode(hi > 0.5);
    var fog = M.scene && M.scene.fog;
    if (fog) {
      var near = Math.max(460, camY * 1.3);
      var far = Math.max(1400, 2200 + camY * 4.2);
      var dNear = Math.max(600, camY * 0.45), dFar = camY * 1.6 + 1500;
      fog.near = near + (dNear - near) * hi;
      fog.far = far + (dFar - far) * hi;
      fog.color.setRGB(0.749 + (0.075 - 0.749) * hi, 0.894 + (0.153 - 0.894) * hi, 1.0 + (0.306 - 1.0) * hi);
    }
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
      // 자세: 상승(수직) → 순항(진행 방향) → 하강(수직)
      var tilt = 0;
      if (O.phase === 'rise') tilt = (Math.PI / 2) * (1 - ease(clamp01(O.t / (RISE_T * 0.62))));
      else if (O.phase === 'descent') tilt = (Math.PI / 2) * ease(clamp01(((O.t / DESCENT_T) - 0.5) / 0.5));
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
        C = vadd(vadd(P, nose, 57), dorsal, 2.4);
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
        cam.lookAt(spx, spy, spz);
        setLens(cam, 52, 1.0, 3.0e7);
      } else {
        var cy = Math.cos(O.yaw), sy = Math.sin(O.yaw), cp = Math.cos(O.pitch), spp = Math.sin(O.pitch);
        var hx = fwd.x * cy - right.x * sy, hy = fwd.y * cy - right.y * sy, hz = fwd.z * cy - right.z * sy;
        cam.lookAt(hx * cp + up.x * spp, hy * cp + up.y * spp, hz * cp + up.z * spp);
        setLens(cam, 62, 1.0, 3.0e7);
      }
      O.dbg = { camEcef: [C.x, C.y, C.z], shipRel: [spx, spy, spz], earthRel: [-C.x, -C.y, -C.z], alt: alt, thetaDeg: th * R2D };
    } else {
      // ── 마을 구간: 발사대 상승(ascent) · 발사대 착륙(landing) · 완주 대기(done) ──
      var sph = worldShipPos();
      G.ship.position.set(sph.x, sph.y, sph.z);
      G.ship.quaternion.identity();
      G.ship.visible = O.phase !== 'done';
      setFlame(G.ship, G.flame, G.flameCore, worldFlame(), O.clock);
      var baseAz = Math.atan2(55, 84);
      var waz = baseAz + O.yaw, wel = Math.max(-0.05, Math.min(1.1, 0.24 - O.pitch * 0.5));
      var r = 118;
      var wx = sph.x + Math.sin(waz) * Math.cos(wel) * r, wy = sph.y + Math.sin(wel) * r + 6, wz = sph.z + Math.cos(waz) * Math.cos(wel) * r;
      cam.position.set(wx, wy, wz);
      cam.up.set(0, 1, 0);
      cam.lookAt(sph.x, sph.y + 22, sph.z);
      setLens(cam, 62, 0.3, 9000);
      if (M.dome) M.dome.position.copy(cam.position);
      if (M.skyStars && M.skyStars.group) M.skyStars.group.position.copy(cam.position);
      worldSky(wy);
    }
  }

  // ── 11. 매 프레임 ────────────────────────────────────────────────────────────
  function tick(dt, now) {
    if (!O.active) return;
    advance(dt);
    updateHud();
  }

  // ── 12. 조작 ─────────────────────────────────────────────────────────────────
  function drag(dx, dy) {
    if (!O.active) return;
    if (O.view === 'chase' && inOrbit()) {
      O.chaseAz -= dx * 0.005;
      O.chaseEl = Math.max(-0.75, Math.min(1.2, O.chaseEl + dy * 0.004));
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
    if (O.phase === 'ascent') return '🚀 발사 — 로켓 마을 발사대에서 상승 중 · 고도 ' + Math.round(worldShipPos().y).toLocaleString() + 'm';
    if (O.phase === 'rise') return '🌍 대기권 탈출 — 1,800m 우주 돔 위 · 고도 ' + Math.round(O.alt).toLocaleString() + 'm → 400km 궤도';
    if (O.phase === 'cruise') {
      var ll = latLonOf(orbitPoint(O.theta, ORBIT_ALT));
      var sp = SPEEDS[O.speedIdx];
      var remain = Math.max(0, Math.ceil((1 - O.progress) * LAP_SEC / sp));
      return '순항 ' + p + '% · ' + km.toLocaleString() + 'km / 40,075km · 고도 400km · 위도 '
        + Math.abs(ll.lat).toFixed(1) + '°' + (ll.lat >= 0 ? 'N' : 'S') + ' 경도 '
        + Math.abs(ll.lon).toFixed(1) + '°' + (ll.lon >= 0 ? 'E' : 'W') + ' · 남은 ' + remain + '초';
    }
    if (O.phase === 'descent') return '🛬 궤도 하강 — 한반도 상공 · 고도 ' + Math.round(O.alt).toLocaleString() + 'm';
    if (O.phase === 'landing') return '🚀 발사대로 귀환 중 — 고도 ' + Math.round(worldShipPos().y).toLocaleString() + 'm';
    return '지구 한 바퀴 40,075km 완주! 발사대에 무사히 돌아왔어요.';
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
    O.phase = 'ascent'; O.t = 0; O.theta = 0; O.alt = WORLD_TOP; O.progress = 0; O.laps = 0;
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
    if (G.ship) G.ship.visible = true;
    setScene(false);          // 먼저 마을에서 발사(ascent) — rise 에서 궤도 장면으로
    updateHud();
    return true;
  }
  function restart() {
    if (!O.active) { start(O.opts); return; }
    resetJourney();
    if (G.ship) G.ship.visible = true;
    updateHud();
  }
  function stop() {
    if (!O.active) return;
    O.active = false;
    O.phase = 'idle'; O.t = 0; O.freeze = false;
    setScene(false);
    if (G.ship) G.ship.visible = false;
    if (G.flame) G.flame.visible = false;
    if (G.flameCore) G.flameCore.visible = false;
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
    if (o.phase) O.phase = o.phase;
    if (o.thetaDeg !== undefined) O.theta = o.thetaDeg * D2R;
    else if (o.theta !== undefined) O.theta = o.theta;
    if (O.phase === 'cruise') {
      if (o.thetaDeg === undefined && o.theta === undefined) O.theta = O.theta || 0;
      O.alt = o.alt !== undefined ? o.alt : ORBIT_ALT;
      O.progress = clamp01(O.theta / PI2);
    } else if (O.phase === 'rise' || O.phase === 'descent') {
      O.t = o.t !== undefined ? o.t : 0;
      var u = clamp01(O.t / (O.phase === 'rise' ? RISE_T : DESCENT_T));
      var e = ease(u);
      O.alt = O.phase === 'rise' ? WORLD_TOP + (ORBIT_ALT - WORLD_TOP) * e : ORBIT_ALT + (WORLD_TOP - ORBIT_ALT) * e;
      O.progress = O.phase === 'rise' ? 0 : 1;
    } else if (O.phase === 'ascent' || O.phase === 'landing') {
      O.t = o.t !== undefined ? o.t : 0;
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
    }
    if (O.dbg) { s.camEcef = O.dbg.camEcef; s.shipRel = O.dbg.shipRel; s.earthRel = O.dbg.earthRel; }
    return s;
  }

  M.orbit = {
    start: start, stop: stop, exit: exit, restart: restart,
    active: function () { return O.active; },
    tick: tick, camera: camera, drag: drag,
    jump: jump, state: state,
    setSpeed: function (i) { O.speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, i | 0)); O.lastHud = -9; updateHud(); },
    toggleView: function () { onHudButton('view'); },
    constants: { R_EARTH: R_EARTH, ORBIT_ALT: ORBIT_ALT, LAP_M: LAP_M, LAP_SEC: LAP_SEC, SPEEDS: SPEEDS, KOREA: KOREA, SUN_GEO: SUN_GEO, WORLD_TOP: WORLD_TOP },
    geo: { unit: geoUnit, pos: geoPos, latLon: latLonOf, orbitPoint: orbitPoint, radialAt: radialAt, forwardAt: forwardAt }
  };
})(window.MV, window.THREE);
