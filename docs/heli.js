// heli.js : v5.9.15 🚁 관광 헬기 — 금융허브 H 헬리패드 출발 순환 비행 + 1인칭 조종석
//
//  · 기존 마을(해솔·미래시·금융허브 맨해튼 102동·금융허브 중앙역·로켓 마을·하늘공항·수덕사·윤슬호)은
//    그대로 두고, 금융허브 증권 타워(940,665) 옥상 H 헬리패드 위에 **관광 헬기 2기**를 띄운다.
//    (rocket.js securitiesTower — 옥상 55.4 · H 패드 55.95~56.1 · 패드 원 반지름 5.6)
//  · 순환 노선(닫힌 Catmull-Rom 곡선 5,3km · 순항 33m/s):
//      H 헬리패드 수직 이륙 → 맨해튼 102동 스카이라인 상공(최고 223m 위 246~270m) → 금융허브 중앙역
//      → 로켓마을 발사대·메카질라 → 하늘공항 → 수덕사 → 윤슬호 → 금융허브 상공 → H 헬리패드 수직 착륙
//    → 잠시 정차(7초) 후 다시 이륙하는 연속 순환. 2기는 반 주기 엇갈려 돈다.
//    모든 경유지 고도는 맨해튼(최고 222.9m)·메카질라(103m)·중앙역(38.5m)·관제탑(38.5m)·수덕사·정상 곤돌라
//    케이블(경유점 48m)과의 여유를 50m 이상 두고 검증했다(tools/heli-check.cjs · Playwright 실씬 검증).
//  · 1인칭 조종석: 캔버스 계기판(수평계·고도계·속도계 · 야간 백라이트) · 조종간(사이클릭) · 콜렉티브 레버 ·
//    머리 위 스위치 패널 · 유리 캐노피 프레임 · 위로 보이는 회전 로터 그림자. 3인칭 추격 시점 전환·드래그 시선.
//  · 외부에서는 조종석 내부·계기판을 그리지 않고(LOD), 헬기 메시는 화면 밖이면 프러스텀 컬링된다 → 기본 시점 +0콜.
//  · 소리는 PetAudio(audio.js) 의 'heli' 음색(저주파 로터 두두두두 펄스 + 터빈 윙)을 rides 로 부스트한다.
(function (M, T) {
  'use strict';

  var PI = Math.PI, TAU = PI * 2;
  var V3 = T.Vector3;

  // ── 1. 치수·시간 상수 ──────────────────────────────────────────────────────────
  var PAD = { x: 940, z: 665, y: 56.15 };          // 증권 타워 옥상 H 헬리패드(스키드 바닥 높이)
  var CLIMB_Y = 122;                                // 수직 이륙이 끝나는 호버 고도
  var DWELL_T = 7.0;                                // H 패드 정차 시간
  var LIFT_T = 3.6, LAND_T = 4.0;                   // 수직 이륙 · 착륙 시간
  var TOUR_SPEED = 33;                              // 순항 33 m/s (≈ 119 km/h)
  var EASE_SPAN = 0.055, MIN_RATE = 0.30;           // 이륙 직후·착륙 직전 감속
  var HELI_N = 2;                                   // 관광 헬기 2기(반 주기 엇갈림)
  var MAX_BANK = 0.46;                              // 최대 뱅크 약 26°

  // 곡선 제어점 — [x, 스키드 고도 y, z, 경유지 이름 | null]
  var CP = [
    [940, CLIMB_Y, 665, null],                      // 0  H 헬리패드 상공(수직 이륙 끝 · 착륙 시작)
    [1008, 174, 622, null],                         // 1  금융허브 위로 솟구침
    [1102, 246, 512, '맨해튼'],                     // 2  맨해튼 스카이라인 진입
    [1168, 270, 430, null],                         // 3  맨해튼 최고봉(222.9m) 상공
    [1018, 230, 408, null],                         // 4  스카이라인을 벗어나 서쪽으로
    [846, 148, 466, '금융허브 중앙역'],             // 5  초대형 금융허브 중앙역 위
    [912, 142, 342, null],                          // 6
    [1000, 130, 250, null],                         // 7
    [1096, 134, 60, null],                          // 8
    [1206, 142, -246, '로켓마을'],                  // 9  발사대·메카질라 남서쪽
    [1375, 128, -232, null],                        // 10
    [1505, 126, -100, '하늘공항'],                  // 11 여객 터미널·주기장 위
    [1040, 112, 112, null],                         // 12 곤돌라 아래 승강장 위(높이 5.7m 케이블)
    [745, 104, 250, null],                          // 13
    [445, 100, 385, '수덕사'],                      // 14 수덕사 위
    [560, 106, 245, null],                          // 15 케이블이 낮은 곳(≈48m)을 넉넉히 넘어
    [320, 104, 80, null],                           // 16
    [25, 104, -235, '윤슬호'],                      // 17 윤슬호 남쪽 물가 위
    [450, 120, 183, null],                          // 18 미래시 위를 가로질러
    [850, 132, 576, null]                           // 19 금융허브 센트럴파크 상공 → H 헬리패드
  ];
  var STOP_NAMES = ['맨해튼', '금융허브 중앙역', '로켓마을', '하늘공항', '수덕사', '윤슬호'];

  // ── 2. 곡선 · 시간표 (순수 계산 — DOM 없이도 돈다) ──────────────────────────────
  var curve = null, CURVE_L = 0, TOUR_T = 0, CYCLE_T = 0;
  var TIMES = new Float32Array(1201);
  var STOPS = [];                                   // [{u, name}]
  var YAW0 = 0;

  function clamp01(u) { return u < 0 ? 0 : (u > 1 ? 1 : u); }
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  function mod(a, m) { return ((a % m) + m) % m; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rateAt(u) {
    var a = ease(clamp01(u / EASE_SPAN)), b = ease(clamp01((1 - u) / EASE_SPAN));
    return MIN_RATE + (1 - MIN_RATE) * Math.min(a, b);
  }
  (function buildRoute() {
    var pts = CP.map(function (c) { return new V3(c[0], c[1], c[2]); });
    curve = new T.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    curve.arcLengthDivisions = 2000;
    CURVE_L = curve.getLength();
    var N = TIMES.length - 1, acc = 0;
    TIMES[0] = 0;
    for (var i = 0; i < N; i++) {
      var u = (i + 0.5) / N;
      acc += (1 / N) / (rateAt(u) * TOUR_SPEED / CURVE_L);
      TIMES[i + 1] = acc;
    }
    TOUR_T = acc;
    CYCLE_T = DWELL_T + LIFT_T + TOUR_T + LAND_T;
    // 경유지 u — 이름 있는 제어점마다 곡선 위 가장 가까운 u
    var S = 4000;
    CP.forEach(function (c) {
      if (!c[3]) return;
      var best = 1e9, bu = 0;
      for (var j = 0; j < S; j++) {
        var p = curve.getPointAt(j / S);
        var d = Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]);
        if (d < best) { best = d; bu = j / S; }
      }
      STOPS.push({ u: bu, name: c[3] });
    });
    STOPS.sort(function (a, b) { return a.u - b.u; });
    var t0 = curve.getTangentAt(0.0005);
    YAW0 = Math.atan2(t0.x, t0.z);
  })();

  function timeAtU(u) {             // 곡선 u → 비행 경과 시간(초)
    u = clamp01(u);
    var f = u * (TIMES.length - 1), i = Math.floor(f);
    if (i >= TIMES.length - 1) return TOUR_T;
    return TIMES[i] + (TIMES[i + 1] - TIMES[i]) * (f - i);
  }
  function uAtTime(tt) {            // 비행 경과 시간(초) → 곡선 u
    if (tt <= 0) return 0;
    if (tt >= TOUR_T) return 1;
    var lo = 0, hi = TIMES.length - 1;
    while (lo + 1 < hi) { var mid = (lo + hi) >> 1; if (TIMES[mid] <= tt) lo = mid; else hi = mid; }
    var d = TIMES[hi] - TIMES[lo];
    return (lo + (d < 1e-9 ? 0 : (tt - TIMES[lo]) / d)) / (TIMES.length - 1);
  }
  /** heli k 가 사이클 안 시각 tau 일 때의 전역 clock(0..CYCLE_T). */
  function clockFor(k, tau) { return mod(tau - k * CYCLE_T / 2, CYCLE_T); }
  function tauFor(k, phase, value) {
    if (phase === 'dwell') return value !== undefined ? value : DWELL_T * 0.5;
    if (phase === 'lift') return DWELL_T + (value !== undefined ? value : 0.5) * LIFT_T;
    if (phase === 'tour') return DWELL_T + LIFT_T + timeAtU(value !== undefined ? value : 0);
    if (phase === 'land') return DWELL_T + LIFT_T + TOUR_T + (value !== undefined ? value : 0.5) * LAND_T;
    return 0;
  }

  // ── 3. 상태 ────────────────────────────────────────────────────────────────────
  var H = {
    built: false, ready: false,
    clock: 0, freeze: false,
    riding: false, which: 0, view: 'cockpit',      // cockpit | chase
    lookYaw: 0, lookPitch: -0.06,
    chaseAz: 0, chaseEl: 0.24, chaseDist: 15,
    spin: [0.7, 2.1], tailSpin: [0.4, 1.3],
    opts: null, lastHud: -9
  };
  var G = { helis: [], hud: null };

  // ── 4. 포즈 계산 ──────────────────────────────────────────────────────────────
  var _tmpA = new V3(), _tmpB = new V3(), _tmpC = new V3();

  /** heli k 의 clock 시각 자세. out 에 채워 돌려준다. */
  function poseAt(k, clock, out) {
    out = out || {};
    var tau = mod(clock + k * CYCLE_T / 2, CYCLE_T);
    out.k = k; out.tau = tau; out.u = 0; out.speed = 0;
    var tourStart = DWELL_T + LIFT_T, tourEnd = tourStart + TOUR_T;
    if (tau < DWELL_T) {
      out.phase = 'dwell';
      out.x = PAD.x; out.y = PAD.y; out.z = PAD.z;
      out.yaw = YAW0; out.pitch = 0; out.roll = 0; out.throttle = 0.12;
    } else if (tau < tourStart) {
      var ul = (tau - DWELL_T) / LIFT_T, e = ease(ul);
      out.phase = 'lift';
      out.x = PAD.x; out.y = PAD.y + (CLIMB_Y - PAD.y) * e; out.z = PAD.z;
      out.yaw = YAW0; out.pitch = 0.05 * Math.sin(PI * ul); out.roll = 0;
      out.throttle = 0.55 + 0.45 * ul;
    } else if (tau < tourEnd) {
      var tt = tau - tourStart;
      var u = uAtTime(tt), du = 0.0012;
      out.phase = 'tour'; out.u = u; out.tt = tt;
      var p = curve.getPointAt(u, _tmpA);
      out.x = p.x; out.y = p.y; out.z = p.z;
      var ua = Math.max(0, u - du), ub = Math.min(1, u + du);
      var pa = curve.getPointAt(ua, _tmpB), pb = curve.getPointAt(ub, _tmpC);
      var tx = pb.x - pa.x, ty = pb.y - pa.y, tz = pb.z - pa.z;
      var hl = Math.hypot(tx, tz) || 1;
      out.yaw = Math.atan2(tx, tz);
      out.pitch = Math.atan2(ty, hl);
      // 뱅크 — 곡률(방위 변화율) × 속도² / g.  오른쪽 선회(방위 감소) = 오른쪽 날개 아래(roll +)
      var y0 = Math.atan2(pa.x - curve.getPointAt(Math.max(0, ua - du)).x, pa.z - curve.getPointAt(Math.max(0, ua - du)).z);
      var y1 = Math.atan2(curve.getPointAt(Math.min(1, ub + du)).x - pb.x, curve.getPointAt(Math.min(1, ub + du)).z - pb.z);
      var dyaw = mod(y1 - y0 + PI, TAU) - PI;
      var ds = Math.max(0.01, curve.getLength() * (ub - ua) + curve.getLength() * du);
      var spd = TOUR_SPEED * rateAt(u);
      var omega = (dyaw / ds) * spd;
      out.roll = clamp(-Math.atan(spd * omega / 9.81), -MAX_BANK, MAX_BANK);
      out.speed = spd; out.throttle = 1;
    } else {
      var ud = (tau - tourEnd) / LAND_T, e2 = ease(ud);
      out.phase = 'land';
      out.x = PAD.x; out.y = CLIMB_Y + (PAD.y - CLIMB_Y) * e2; out.z = PAD.z;
      out.yaw = YAW0; out.pitch = 0.05 * Math.sin(PI * ud); out.roll = 0;
      out.throttle = 1 - 0.45 * ud;
    }
    out.alt = out.y;
    return out;
  }

  /** u 이후의 아직 지나지 않은 경유지 이름 목록. */
  function remainingStops(u) {
    var out = [];
    for (var i = 0; i < STOPS.length; i++) if (STOPS[i].u > u + 0.004) out.push(STOPS[i].name);
    return out;
  }

  // ── 5. 3D 모델 (브라우저에서만 · 처음 tick 때 한 번 만든다) ─────────────────────
  var DARK = 0x2b3540, DARK2 = 0x1d252e, WHITE = 0xf6fafc, TIRE = 0x2a3038;

  function strut(parent, x0, y0, z0, x1, y1, z1, thick, color) {
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var m = new T.Mesh(M.boxGeo(thick, len, thick), M.mat(color));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(dx / len, dy / len, dz / len));
    m.castShadow = false; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function radialTexture(stops) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    var gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 64, 0, TAU); g.fill();
    var t = new T.CanvasTexture(c);
    return t;
  }

  function blurTexture() {                          // 회전 블레이드 잔상(네 갈래 흐릿한 날)
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.translate(64, 64);
    for (var k = 0; k < 4; k++) {
      g.save(); g.rotate(k * TAU / 4);
      var gr = g.createLinearGradient(0, 0, 0, -62);
      gr.addColorStop(0, 'rgba(30,36,44,0)'); gr.addColorStop(0.25, 'rgba(30,36,44,0.34)');
      gr.addColorStop(0.9, 'rgba(30,36,44,0.26)'); gr.addColorStop(1, 'rgba(30,36,44,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(-3, -6); g.lineTo(-9, -62); g.lineTo(9, -62); g.lineTo(3, -6); g.closePath(); g.fill();
      g.restore();
    }
    var t = new T.CanvasTexture(c);
    return t;
  }

  function liveryMesh(parent, text, y, zc) {         // 양옆 리버리 — 한 텍스처 · 두 쿼드 = 1콜
    var canvas = M.makeTextCanvas([text], { px: 96, color: '#12324a', pad: 0.14 });
    var tex = new T.CanvasTexture(canvas);
    tex.anisotropy = 4;
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    var w = 1.85, h = w * canvas.height / canvas.width;
    var x = 0.795;
    var pos = [], uv = [], idx = [];
    function quad(side) {                            // side +1: +X(왼쪽) · -1: -X(오른쪽)
      var b = pos.length / 3;
      // 보는 사람 기준으로 글자가 왼→오 — +X 쪽은 z 큰 쪽이 u=0, -X 쪽은 z 작은 쪽이 u=0
      var zs = side > 0 ? [zc + w / 2, zc - w / 2] : [zc - w / 2, zc + w / 2];
      pos.push(side * x, y - h / 2, zs[0], side * x, y - h / 2, zs[1], side * x, y + h / 2, zs[1], side * x, y + h / 2, zs[0]);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    quad(1); quad(-1);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    var mat = new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false, side: T.DoubleSide });
    var m = new T.Mesh(geo, mat);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  // ── 6. 캔버스 계기판 · 스위치 패널 ────────────────────────────────────────────
  var PANEL_W = 512, PANEL_H = 164, switchCv = null, switchCtx = null, switchTex = null;
  function drawPanel(g, w, h, k, st) {
    // 바탕 — 짙은 남색 유리 + 은은한 청록 야간 백라이트
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#08161f'); bg.addColorStop(0.55, '#0b202c'); bg.addColorStop(1, '#061019');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,220,255,.55)'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.strokeStyle = 'rgba(120,220,255,.16)'; g.lineWidth = 1; g.strokeRect(9, 9, w - 18, h - 18);
    // 윗줄 — 헬기 이름 · LED
    g.font = '700 17px "Noto Sans KR", sans-serif'; g.textBaseline = 'middle';
    g.fillStyle = '#8fe8ff'; g.textAlign = 'left';
    g.fillText('🚁 관광 헬기 ' + (k + 1) + '호', 22, 22);
    g.fillStyle = '#ffd97a'; g.textAlign = 'center';
    g.fillText(st.phase === 'tour' ? 'AUTO TOUR' : (st.phase === 'dwell' ? 'GROUND IDLE' : 'VERTICAL'), w / 2, 22);
    for (var l = 0; l < 4; l++) {
      g.fillStyle = ['#48ff9a', '#48ff9a', '#ffc24a', st.phase === 'tour' ? '#48ff9a' : '#5b6a76'][l];
      g.beginPath(); g.arc(w - 92 + l * 20, 22, 5, 0, TAU); g.fill();
    }
    // ── 왼쪽: 속도계 (0~200 km/h)
    function dial(cx, cy, r, frac, label, val, unit) {
      g.save();
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = '#081822'; g.fill();
      g.strokeStyle = '#5fc8f0'; g.lineWidth = 2.4; g.stroke();
      g.strokeStyle = 'rgba(160,225,255,.55)'; g.lineWidth = 1;
      for (var i = 0; i <= 10; i++) {
        var a = (-220 + i * 26) * PI / 180;
        var r0 = i % 5 === 0 ? r - 12 : r - 7;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); g.stroke();
      }
      g.fillStyle = '#7fdcff'; g.font = '600 11px sans-serif'; g.textAlign = 'center';
      g.fillText(label, cx, cy + r * 0.52);
      g.fillStyle = '#eafaff'; g.font = '700 13px sans-serif';
      g.fillText(val + ' ' + unit, cx, cy + r * 0.78);
      // 바늘
      var ang = (-220 + clamp01(frac) * 260) * PI / 180;
      g.strokeStyle = '#ffd45e'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - Math.cos(ang) * 8, cy - Math.sin(ang) * 8); g.lineTo(cx + Math.cos(ang) * (r - 10), cy + Math.sin(ang) * (r - 10)); g.stroke();
      g.beginPath(); g.arc(cx, cy, 4.5, 0, TAU); g.fillStyle = '#ffd45e'; g.fill();
      g.restore();
    }
    dial(74, 96, 48, (st.speed * 3.6) / 200, '속도', Math.round(st.speed * 3.6), 'km/h');
    // ── 가운데: 수평계 (인공 지평선)
    (function horizon() {
      var cx = w / 2, cy = 96, r = 50;
      g.save();
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
      g.translate(cx, cy); g.rotate(-st.roll);
      var off = clamp(st.pitch * 95, -34, 34);
      g.fillStyle = '#1f6fa8'; g.fillRect(-90, -120 + off, 180, 120);
      g.fillStyle = '#8a6a34'; g.fillRect(-90, off, 180, 140);
      g.strokeStyle = '#eaf7ff'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-90, off); g.lineTo(90, off); g.stroke();
      g.strokeStyle = 'rgba(234,247,255,.55)'; g.lineWidth = 1.4;
      for (var q = -2; q <= 2; q++) { if (!q) continue; g.beginPath(); g.moveTo(-18, off + q * 14); g.lineTo(18, off + q * 14); g.stroke(); }
      g.restore();
      g.strokeStyle = '#ffd45e'; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx - 8, cy); g.lineTo(cx - 4, cy + 6); g.stroke();
      g.beginPath(); g.moveTo(cx + 26, cy); g.lineTo(cx + 8, cy); g.lineTo(cx + 4, cy + 6); g.stroke();
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.strokeStyle = '#5fc8f0'; g.lineWidth = 2.4; g.stroke();
      g.fillStyle = '#7fdcff'; g.font = '600 11px sans-serif'; g.textAlign = 'center';
      g.fillText('수평계', cx, cy + r + 12);
      g.restore();
    })();
    // ── 오른쪽: 고도계 (0~400 m)
    dial(w - 74, 96, 48, st.alt / 400, '고도', Math.round(st.alt), 'm');
    // 위·아래 구분 리본
    g.fillStyle = 'rgba(140,220,255,.35)';
    g.fillRect(132, 37, 1.5, h - 58); g.fillRect(w - 133, 37, 1.5, h - 58);
  }

  function drawSwitchPanel(g, w, h) {
    g.fillStyle = '#0a1720'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,220,255,.5)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    var names = ['BAT', 'GEN', 'FUEL', 'NAV', 'LIGHT', 'BEACON', 'PITOT', 'AVIONICS'];
    for (var i = 0; i < names.length; i++) {
      var x = 14 + (i % 4) * 60, y = 12 + Math.floor(i / 4) * 44;
      g.fillStyle = '#16262f'; g.fillRect(x, y, 50, 34);
      g.strokeStyle = 'rgba(120,220,255,.3)'; g.lineWidth = 1; g.strokeRect(x, y, 50, 34);
      // 토글 스위치 — 위로 올라간 모양
      g.fillStyle = (i === 3 || i === 5) ? '#ffcf5a' : '#9fb3bf';
      g.fillRect(x + 20, y + 4, 10, 14);
      g.beginPath(); g.arc(x + 25, y + 14, 5.5, 0, TAU); g.fill();
      g.fillStyle = (i === 3 || i === 5) ? '#3cff9b' : '#ffb347';
      g.beginPath(); g.arc(x + 8, y + 8, 3, 0, TAU); g.fill();
      g.fillStyle = '#9fd8ef'; g.font = '600 9px sans-serif'; g.textAlign = 'center';
      g.fillText(names[i], x + 25, y + 29);
    }
  }

  function makeHeli(k) {
    var g = new T.Group();
    g.rotation.order = 'YXZ';
    var accent = k === 0 ? 0xffb02e : 0xff6f4d;
    var accent2 = k === 0 ? 0x2e6fb5 : 0x1e8f95;

    // ── 동체 · 파일럿(외관) — 정점 색으로 구워 1메시 ──
    var body = new T.Group(); g.add(body);
    // 착륙 스키드
    for (var s = -1; s <= 1; s += 2) {
      M.cyl(body, .065, .065, 3.7, TIRE, s * 0.95, 0.075, 0.3, { rx: PI / 2, seg: 8, shadow: false });
      M.sph(body, .085, TIRE, s * 0.95, 0.11, 2.16, { wseg: 8, hseg: 6, shadow: false });
      M.sph(body, .085, TIRE, s * 0.95, 0.11, -1.56, { wseg: 8, hseg: 6, shadow: false });
      M.box(body, .07, .6, .1, DARK, s * 0.93, .36, 1.0, { rz: s * 0.12, shadow: false });
      M.box(body, .07, .6, .1, DARK, s * 0.93, .36, -0.55, { rz: s * 0.12, shadow: false });
    }
    // 동체 배 · 객실 하부
    M.rbox(body, 1.5, .78, 2.68, .34, WHITE, 0, 1.06, -0.2, { shadow: false });   // 객실 하부 — 앞쪽은 계기판 콘솔이 잇는다
    M.box(body, 1.53, .15, 2.5, accent, 0, .9, -0.22, { shadow: false });          // 옆구리 노랑/주황 띠
    M.box(body, 1.53, .07, 2.5, accent2, 0, .78, -0.22, { shadow: false });
    M.rbox(body, 1.22, .5, 1.0, .22, 0x33424f, 0, .95, 1.85, { shadow: false });   // 앞 노즈(아래) — 어두운 반사방지 톤
    M.sph(body, .15, DARK, 0, .78, 2.3, { wseg: 8, hseg: 6, shadow: false });     // 지형 추적 센서
    // 객실 뒤 칸막이 · 뒤쪽 지붕
    M.box(body, 1.48, 1.08, .16, 0xe3eaf0, 0, 1.76, -0.66, { shadow: false });
    M.rbox(body, 1.26, .44, 1.5, .2, WHITE, 0, 2.3, -1.15, { shadow: false });
    // 엔진 커버(부푼 등) · 흡기구 · 배기
    M.rbox(body, .86, .56, 1.55, .22, accent, 0, 2.68, -0.78, { shadow: false });
    M.box(body, .62, .24, .28, DARK2, 0, 2.64, 0.06, { shadow: false });
    for (var e = -1; e <= 1; e += 2) M.cyl(body, .085, .1, .5, 0x59616b, e * .3, 2.62, -1.62, { rx: 1.25, seg: 8, shadow: false });
    M.cyl(body, .3, .4, .22, 0x5b6672, 0, 2.99, 0.18, { seg: 10, shadow: false });   // 마스트 베이스
    M.cyl(body, .09, .13, .42, DARK, 0, 3.22, 0.18, { seg: 8, shadow: false });      // 마스트
    // 꼬리 붐 · 수직핀 · 수평 안정판
    M.cyl(body, .36, .14, 3.25, WHITE, 0, 1.68, -3.2, { rx: PI / 2, seg: 10, shadow: false });
    M.cyl(body, .3, .3, .34, accent, 0, 1.68, -2.5, { rx: PI / 2, seg: 10, shadow: false });
    M.box(body, .09, 1.3, .82, accent, 0, 2.2, -4.55, { rx: 0.36, shadow: false });
    M.box(body, 1.55, .07, .52, WHITE, 0, 1.7, -4.2, { shadow: false });
    for (var ep = -1; ep <= 1; ep += 2) M.box(body, .05, .34, .52, accent, ep * .77, 1.7, -4.2, { shadow: false });
    M.sph(body, .17, DARK, 0.16, 2.16, -4.72, { wseg: 8, hseg: 6, shadow: false });
    M.cyl(body, .03, .04, .9, DARK, 0, .38, -4.6, { rx: .35, seg: 6, shadow: false });   // 꼬리 스키드
    // 내비게이션 등(좌 빨강 · 우 초록 · 꼬리 흰) — 동체 색에 함께 굽는다
    M.sph(body, .085, 0xff3030, 0.8, 1.52, 1.5, { wseg: 7, hseg: 5, shadow: false });
    M.sph(body, .085, 0x30ff70, -0.8, 1.52, 1.5, { wseg: 7, hseg: 5, shadow: false });
    M.sph(body, .08, 0xffffff, 0, 1.72, -4.98, { wseg: 7, hseg: 5, shadow: false });
    // 캐노피 프레임(어두운 금속)
    strut(body, .76, 1.34, 1.3, .45, 2.56, .92, .075, DARK);      // A필러 좌
    strut(body, -.76, 1.34, 1.3, -.45, 2.56, .92, .075, DARK);    // A필러 우
    strut(body, .84, 1.34, .42, .68, 2.52, .3, .07, DARK);        // 도어 기둥 좌
    strut(body, -.84, 1.34, .42, -.68, 2.52, .3, .07, DARK);      // 도어 기둥 우
    strut(body, 0, 2.6, -.5, 0, 2.55, 1.5, .07, DARK);            // 지붕 중심 뼈대
    strut(body, -.5, 2.5, .9, .5, 2.5, .9, .07, DARK);            // 앞 유리 위 가로대
    strut(body, .84, 1.34, -.45, .84, 1.34, 1.3, .08, DARK);      // 창 아래 창틀 좌
    strut(body, -.84, 1.34, -.45, -.84, 1.34, 1.3, .08, DARK);    // 창 아래 창틀 우
    body.traverse(function (o) { if (o.isMesh) o.receiveShadow = true; });
    M.noShadowCast(body);
    M.bakeRig(body, []);                                          // 동체 1메시(유리 제외)
    // 파일럿 로봇 실루엣(유리 안 — 조종석 1인칭일 때는 숨긴다)
    var pilot = new T.Group(); g.add(pilot);
    M.sph(pilot, .24, 0xe9eef2, 0, 2.0, 0.34, { wseg: 10, hseg: 8, shadow: false });
    M.box(pilot, .32, .09, .07, 0x18324a, 0, 2.03, 0.56, { shadow: false });
    M.box(pilot, .28, .06, .04, 0x2ad0ff, 0, 2.03, 0.6, { shadow: false });
    M.cyl(pilot, .02, .02, .24, accent, .11, 2.3, 0.3, { seg: 5, shadow: false });
    M.rbox(pilot, .62, .3, .32, .12, accent2, 0, 1.74, 0.3, { shadow: false });
    pilot.traverse(function (o) { if (o.isMesh) o.receiveShadow = true; });
    M.noShadowCast(pilot);
    M.bakeRig(pilot, []);

    // ── 캐노피 유리(파노라마 돔) ──
    var glassGeo = new T.SphereGeometry(1, 20, 12, 0, TAU, 0, PI / 2);
    var glassMat = new T.MeshStandardMaterial({ color: 0x9ed8ef, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.2, side: T.DoubleSide, depthWrite: false });
    var glass = new T.Mesh(glassGeo, glassMat);
    glass.scale.set(0.84, 1.3, 1.32); glass.position.set(0, 1.3, 0.8);
    glass.receiveShadow = false; glass.castShadow = false; glass.renderOrder = 3;
    g.add(glass);

    // ── 메인 로터(4엽) ──
    var rotor = new T.Group(); rotor.position.set(0, 3.42, 0.18); g.add(rotor);
    M.cyl(rotor, .16, .16, .18, DARK, 0, 0, 0, { seg: 8 });
    for (var b = 0; b < 4; b++) {
      var ra = b * PI / 2, rsx = Math.sin(ra), rcz = Math.cos(ra);
      M.box(rotor, .34, .05, 5.0, 0x30383f, rsx * 2.5, 0, rcz * 2.5, { ry: ra, shadow: false });
      M.box(rotor, .34, .06, .34, accent, rsx * 4.86, 0, rcz * 4.86, { ry: ra, shadow: false });
    }
    rotor.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    M.bakeRig(rotor, []);

    // ── 테일 로터(3엽) ──
    var tail = new T.Group(); tail.position.set(0.17, 2.16, -4.76); g.add(tail);
    M.cyl(tail, .07, .07, .1, DARK, 0, 0, 0, { rx: PI / 2, seg: 6 });
    for (var tb = 0; tb < 3; tb++) M.box(tail, .045, .92, .15, 0x30383f, 0, 0, 0, { rx: tb * TAU / 3, shadow: false });
    tail.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    M.bakeRig(tail, []);

    // ── 회전 블러 디스크 ──
    var blur = new T.Mesh(new T.CircleGeometry(5.05, 28), new T.MeshBasicMaterial({ map: blurTexture(), transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }));
    blur.rotation.x = -PI / 2; blur.position.set(0, 3.47, 0.18); blur.renderOrder = 2;
    g.add(blur);

    // ── 양옆 리버리 ──
    var livery = liveryMesh(g, '🚁 관광 헬기 ' + (k + 1) + '호', 1.13, 0.2);

    // ── 비콘(깜빡이는 빨간 등) ──
    var beaconMat = new T.MeshBasicMaterial({ color: 0xff3b2e });
    var beacon = new T.Group();
    M.sph(beacon, .09, null, 0, 2.9, -4.5, { wseg: 7, hseg: 5, material: beaconMat });
    M.sph(beacon, .08, null, 0, .63, .2, { wseg: 7, hseg: 5, material: beaconMat });
    M.bakeRig(beacon, []);
    beacon.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    g.add(beacon);
    // bakeRig 는 같은 재질 2개를 이미 1메시로 굽는다 — 없으면 그대로(1~2콜)

    // ── 1인칭 조종석 내부(조종석 시점에서만 보인다) ──
    var ck = new T.Group(); g.add(ck);
    var ckb = new T.Group(); ck.add(ckb);                          // 불투명 부품 → 1메시
    // 계기판 콘솔
    M.box(ckb, 1.52, .3, .46, 0x1b242d, 0, 1.21, 1.5, { shadow: false });          // 계기판 콘솔 몸체
    M.box(ckb, 1.5, .06, .3, 0x2b3643, 0, 1.82, 1.28, { rx: -.28, shadow: false });    // 위 차양
    M.box(ckb, 1.48, .07, .24, 0x27313c, 0, 1.285, 1.07, { shadow: false });       // 계기판 아래 턱
    M.box(ckb, 1.46, .05, 1.6, 0x232c35, 0, 1.475, 0.25, { shadow: false });        // 캐빈 바닥(어두운 실내)
    for (var sw = -1; sw <= 1; sw += 2) M.box(ckb, .07, .34, .5, 0x27313c, sw * .745, 1.22, 1.42, { shadow: false });
    // 중앙 페데스탈 · 좌석 가장자리
    M.box(ckb, .24, .3, .8, 0x212b35, 0, 1.22, .34, { shadow: false });
    for (var sd = -1; sd <= 1; sd += 2) M.box(ckb, .5, .12, .7, 0x252f3a, sd * .46, 1.36, -.06, { shadow: false });
    // 유리 캐노피 프레임(안쪽에서 본 창틀)
    strut(ckb, .74, 1.48, 1.2, .47, 2.5, .9, .075, DARK);          // A필러 좌
    strut(ckb, -.74, 1.48, 1.2, -.47, 2.5, .9, .075, DARK);
    strut(ckb, .83, 1.4, .4, .67, 2.53, .28, .07, DARK);
    strut(ckb, -.83, 1.4, .4, -.67, 2.53, .28, .07, DARK);
    strut(ckb, 0, 2.58, -.35, 0, 2.54, 1.35, .07, DARK);
    strut(ckb, -.5, 2.49, .88, .5, 2.49, .88, .07, DARK);
    strut(ckb, .82, 1.4, -.4, .82, 1.4, 1.25, .085, DARK);
    strut(ckb, -.82, 1.4, -.4, -.82, 1.4, 1.25, .085, DARK);
    // 사이클릭(중앙 조종간)
    M.box(ckb, .14, .12, .26, 0x1a232c, 0, 1.12, .58, { shadow: false });
    strut(ckb, 0, 1.16, .58, 0, 1.6, .48, .05, 0x39434f);
    M.box(ckb, .07, .13, .085, 0x12171c, 0, 1.655, .475, { rx: -.12, shadow: false });
    M.box(ckb, .022, .04, .022, 0xd23a2c, 0, 1.715, .52, { shadow: false });
    // 콜렉티브(왼쪽 레버)
    M.box(ckb, .11, .12, .24, 0x1a232c, .33, .94, .48, { shadow: false });
    strut(ckb, .36, 1.0, .42, .29, 1.36, .56, .05, 0x39434f);
    M.box(ckb, .075, .13, .1, 0x12171c, .28, 1.41, .57, { rx: -.12, shadow: false });
    M.sph(ckb, .032, 0xd23a2c, .28, 1.485, .585, { wseg: 6, hseg: 5, shadow: false });
    // 머리 위 스위치 패널 상자
    M.box(ckb, .56, .04, .24, 0x27323d, 0, 2.63, .74, { rx: .3, shadow: false });
    ckb.traverse(function (o) { if (o.isMesh) o.receiveShadow = true; });
    M.noShadowCast(ckb);
    M.bakeRig(ckb, []);                                            // 조종석 불투명 부품 1메시

    // 계기판 캔버스
    var pc = document.createElement('canvas'); pc.width = PANEL_W; pc.height = PANEL_H;
    var pctx = pc.getContext('2d');
    drawPanel(pctx, PANEL_W, PANEL_H, k, { speed: 0, alt: PAD.y, roll: 0, pitch: 0, phase: 'dwell' });
    var ptex = new T.CanvasTexture(pc);
    if (T.SRGBColorSpace) ptex.colorSpace = T.SRGBColorSpace;
    ptex.minFilter = T.LinearFilter; ptex.generateMipmaps = false;
    var pm = new T.Mesh(new T.PlaneGeometry(1.26, 1.26 * PANEL_H / PANEL_W), new T.MeshBasicMaterial({ map: ptex }));
    pm.position.set(0, 1.62, 1.02); pm.rotation.set(-2.8, 0, PI);
    pm.castShadow = false; pm.receiveShadow = false;
    ck.add(pm);

    // 머리 위 스위치 패널 캔버스
    if (!switchCv) {
      switchCv = document.createElement('canvas'); switchCv.width = 256; switchCv.height = 96;
      switchCtx = switchCv.getContext('2d'); drawSwitchPanel(switchCtx, 256, 96);
      switchTex = new T.CanvasTexture(switchCv);
      if (T.SRGBColorSpace) switchTex.colorSpace = T.SRGBColorSpace;
      switchTex.minFilter = T.LinearFilter; switchTex.generateMipmaps = false;
    }
    var sm = new T.Mesh(new T.PlaneGeometry(0.52, 0.52 * 96 / 256), new T.MeshBasicMaterial({ map: switchTex }));
    sm.position.set(0, 2.596, 0.725); sm.rotation.set(PI / 2 + 0.3, 0, PI);
    sm.castShadow = false; sm.receiveShadow = false;
    ck.add(sm);

    // 위로 살짝 보이는 회전 로터 그림자(4갈래)
    var shadowTex = radialTexture([[0, 'rgba(10,16,22,0)'], [0.28, 'rgba(10,16,22,0.30)'], [0.62, 'rgba(10,16,22,0.16)'], [0.78, 'rgba(10,16,22,0.30)'], [1, 'rgba(10,16,22,0)']]);
    var rsh = new T.Mesh(new T.CircleGeometry(2.5, 28), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide }));
    rsh.position.set(0, 2.84, 0.3); rsh.rotation.x = PI / 2; rsh.renderOrder = 2;
    ck.add(rsh);

    ck.visible = false;

    g.traverse(function (o) { if (o.isMesh) o.frustumCulled = true; });
    M.actors.add(g);

    // 지면 그림자(패드 근처에서만 보인다) — blobShadow 공유 재질
    var blob = M.blobShadow(M.actors, 9.5, 10.5, 0.08);
    blob.visible = false;

    return { k: k, g: g, glass: glass, pilot: pilot, rotor: rotor, tail: tail, blur: blur, livery: livery, beacon: beacon, ck: ck, panelMesh: pm, panelCanvas: pc, panelCtx: pctx, panelTex: ptex, rotorShadow: rsh, blob: blob, pose: null };
  }

  function ensureModel() {
    if (G.built || typeof document === 'undefined') return G.built;
    G.built = true; H.built = true; H.ready = true;
    for (var k = 0; k < HELI_N; k++) G.helis.push(makeHeli(k));
    return true;
  }

  // ── 7. 매 프레임 갱신 ──────────────────────────────────────────────────────────
  function applyPose(h, p) {
    h.g.position.set(p.x, p.y, p.z);
    h.g.rotation.set(-p.pitch, p.yaw, p.roll);
    h.pose = p;
  }

  function updateHelis(dt) {
    if (!G.built) return;
    var cam = M.camera;
    for (var k = 0; k < G.helis.length; k++) {
      var h = G.helis[k];
      var p = poseAt(k, H.clock, {});
      applyPose(h, p);
      if (!H.freeze) {
        H.spin[k] += dt * (2.2 + 27 * p.throttle);
        H.tailSpin[k] += dt * (2.2 + 27 * p.throttle) * 2.6;
      }
      h.rotor.rotation.y = H.spin[k];
      h.tail.rotation.x = H.tailSpin[k];
      h.blur.rotation.z = H.spin[k] * 0.35;
      h.rotorShadow.rotation.z = H.spin[k] * 0.35;
      // 비콘 — 두 번 깜빡임
      var bt = mod(H.clock * 1.1 + k * 0.37, 1.0);
      h.beacon.visible = (bt < 0.09) || (bt > 0.18 && bt < 0.27);
      // 근접 LOD — 멀면 리버리·블러·작은 부품을 숨긴다
      var dCam = cam ? Math.hypot(cam.position.x - p.x, cam.position.y - p.y, cam.position.z - p.z) : 0;
      var near = dCam < 420;
      h.livery.visible = near;
      h.blur.visible = p.throttle > 0.3 && near;
      // 조종석 내부는 이 헬기를 1인칭으로 탈 때만
      var inCockpit = H.riding && H.which === k && H.view === 'cockpit';
      h.ck.visible = inCockpit;
      h.pilot.visible = near && !inCockpit;
      // 지면 그림자 — H 패드 근처(정차·이륙·착륙)에서만
      var dpad = Math.hypot(p.x - PAD.x, p.z - PAD.z);
      var abovePad = p.y - PAD.y;
      var onPad = dpad < 10 && abovePad < 86;
      h.blob.visible = onPad;
      if (onPad) {
        var sc = 1 - 0.42 * (abovePad / 86);
        h.blob.position.set(p.x, PAD.y + 0.03, p.z);
        h.blob.scale.set(9.5 * sc, 10.5 * sc, 1);
      }
      // 계기판 갱신은 HUD 주기와 함께(아래 updateHud)
    }
  }

  function paintPanel(k, p) {
    var h = G.helis[k]; if (!h) return;
    drawPanel(h.panelCtx, PANEL_W, PANEL_H, k, { speed: p.speed, alt: p.y, roll: p.roll, pitch: p.pitch, phase: p.phase });
    h.panelTex.needsUpdate = true;
  }

  // ── 8. 카메라 (조종석 / 3인칭 추격) ────────────────────────────────────────────
  var _eye = new V3(), _dir = new V3(), _up = new V3(), _q = new T.Quaternion();
  var EYE = [0, 1.86, 0.06];

  function camera(cam) {
    if (!H.riding || !G.built) return;
    var h = G.helis[H.which]; if (!h) return;
    var g = h.g;
    g.updateWorldMatrix(true, false);
    if (H.view === 'cockpit') {
      _eye.set(EYE[0], EYE[1], EYE[2]);
      g.localToWorld(_eye);
      g.getWorldQuaternion(_q);
      var cy = Math.cos(H.lookYaw), sy = Math.sin(H.lookYaw), cp = Math.cos(H.lookPitch), sp = Math.sin(H.lookPitch);
      _dir.set(sy * cp, sp, cy * cp).applyQuaternion(_q).normalize();
      _up.set(0, 1, 0).applyQuaternion(_q);
      cam.position.copy(_eye);
      cam.up.copy(_up);
      cam.lookAt(_eye.x + _dir.x, _eye.y + _dir.y, _eye.z + _dir.z);
    } else {
      var p = h.pose || { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y };
      var az = p.yaw + PI + H.chaseAz;
      var el = clamp(H.chaseEl, -0.3, 1.2);
      var dist = H.chaseDist;
      cam.position.set(
        p.x + Math.sin(az) * Math.cos(el) * dist,
        p.y + 2.0 + Math.sin(el) * dist,
        p.z + Math.cos(az) * Math.cos(el) * dist
      );
      cam.up.set(0, 1, 0);
      cam.lookAt(p.x, p.y + 2.0, p.z);
    }
  }

  // ── 9. 조작 ───────────────────────────────────────────────────────────────────
  function drag(dx, dy) {
    if (!H.riding) return;
    if (H.view === 'cockpit') {
      H.lookYaw = clamp(H.lookYaw + dx * 0.007, -1.9, 1.9);
      H.lookPitch = clamp(H.lookPitch - dy * 0.004, -0.62, 1.05);
    } else {
      H.chaseAz -= dx * 0.005;
      H.chaseEl = clamp(H.chaseEl + dy * 0.004, -0.28, 1.15);
    }
  }

  // ── 10. HUD (DOM — 웹 · 안드로이드 WebView 공용) ──────────────────────────────
  function ensureHud() {
    if (G.hud) return;
    var st = document.createElement('style');
    st.textContent =
      '#heliHud{position:fixed;left:50%;bottom:4.5%;transform:translateX(-50%);z-index:58;width:min(470px,94vw);'
      + 'background:rgba(8,20,30,.88);border:1px solid rgba(255,196,90,.6);border-radius:18px;padding:9px 13px 11px;'
      + 'color:#eef8ff;font:600 13px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;'
      + 'box-shadow:0 8px 26px rgba(0,10,20,.55);text-align:center;box-sizing:border-box}'
      + '#heliHud .hh-t{font-size:14px;letter-spacing:.2px;color:#ffe2a0}'
      + '#heliHud .hh-n{font:600 12.5px/1.4 -apple-system,"Roboto","Noto Sans KR",sans-serif;color:#bfe9ff;margin-top:4px;min-height:17px}'
      + '#heliHud .hh-n b{color:#ffd45e}'
      + '#heliHud .hh-s{font:500 11px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;color:#9fc6da;margin-top:2px}'
      + '#heliHud .hh-b{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:7px}'
      + '#heliHud .hh-b button{font:700 12.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;border:0;border-radius:16px;padding:8px 11px;background:#ffcf68;color:#14293c}'
      + '#heliHud .hh-b button.alt{background:#8fd4ff}'
      + '#heliHud .hh-b button.on{outline:2px solid #fff;box-shadow:0 0 0 2px #ffcf68 inset}'
      + '#heliHud .hh-b button.exit{background:#d8e6f0}';
    document.head.appendChild(st);
    var hud = document.createElement('div');
    hud.id = 'heliHud';
    hud.innerHTML = '<div class="hh-t"></div><div class="hh-n"></div><div class="hh-s"></div>'
      + '<div class="hh-b">'
      + '<button type="button" data-h="cockpit">🪟 조종석</button>'
      + '<button type="button" data-h="chase" class="alt">🎥 3인칭 추격</button>'
      + '<button type="button" data-h="exit" class="exit">🚪 하차</button>'
      + '</div>';
    document.body.appendChild(hud);
    G.hud = hud;
    var btns = hud.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      (function (b) { b.onclick = function () { onHudButton(b.getAttribute('data-h')); }; })(btns[i]);
    }
  }

  function nextStopInfo(p) {
    if (p.phase === 'dwell') return { next: '', list: [], phase: '금융허브 H 헬리패드 정차 중 — 잠시 후 수직 이륙' };
    if (p.phase === 'lift') return { next: '', list: [], phase: 'H 헬리패드 수직 이륙 중' };
    if (p.phase === 'land') return { next: '', list: [], phase: 'H 헬리패드 착륙 중' };
    var rem = remainingStops(p.u);
    if (!rem.length) return { next: '금융허브 H 헬리패드', list: ['금융허브 H 헬리패드'], all: '금융허브 H 헬리패드' };
    return { next: rem[0], list: rem };
  }

  function updateHud() {
    var now = H.clock;
    if (G.hud) {
      if (!H.riding) { if (G.hud.style.display !== 'none') G.hud.style.display = 'none'; }
      else {
        if (H.clock - H.lastHud < 0.09 && !H.freeze) return;
        G.hud.style.display = 'block';
        var h = G.helis[H.which], p = h && h.pose ? h.pose : null;
        if (p) {
          var t = G.hud.querySelector('.hh-t');
          t.textContent = '🚁 관광 헬기 ' + (H.which + 1) + '호 · ' + (H.view === 'cockpit' ? '1인칭 조종석' : '3인칭 추격');
          var n = G.hud.querySelector('.hh-n');
          var info = nextStopInfo(p);
          if (p.phase === 'tour' && info.list.length) {
            var html = '다음 경유지: <b>' + info.list[0] + '</b>';
            for (var i = 1; i < info.list.length; i++) html += ' · ' + info.list[i];
            n.innerHTML = html;
            n.title = '다음 경유지: ' + info.list.join(' · ');
          } else {
            n.textContent = info.phase || ('다음 경유지: ' + info.next);
            n.title = n.textContent;
          }
          var s = G.hud.querySelector('.hh-s');
          s.textContent = 'H 금융허브 헬리패드' + (p.phase === 'tour' ? ' → ' + STOP_NAMES.join(' → ') + ' → H' : '')
            + ' · 고도 ' + Math.round(p.y) + 'm · ' + (p.phase === 'tour' ? Math.round(p.speed * 3.6) + 'km/h' : '호버/정차');
          var bc = G.hud.querySelector('button[data-h="cockpit"]');
          var bch = G.hud.querySelector('button[data-h="chase"]');
          if (bc) bc.className = H.view === 'cockpit' ? 'on' : '';
          if (bch) bch.className = H.view === 'chase' ? 'alt on' : 'alt';
          if (now - H.lastHud >= 0.09 || H.freeze) paintPanel(H.which, p);
          H.lastHud = now;
        }
      }
    } else if (H.riding) {
      // hud 없음 — 무시
    }
    if (!G.hud) H.lastHud = now;
  }

  function onHudButton(a) {
    if (a === 'cockpit') setView('cockpit');
    else if (a === 'chase') setView('chase');
    else if (a === 'exit') exit();
  }

  // ── 11. 시작 · 정지 · 시점 · 검사용 ───────────────────────────────────────────
  function refreshView() {
    if (!G.built) return;
    for (var k = 0; k < G.helis.length; k++) {
      var h = G.helis[k];
      h.ck.visible = H.riding && H.which === k && H.view === 'cockpit';
    }
    H.lastHud = -9;
  }

  /** 지금 H 패드에 가장 가깝거나 비는 헬기를 고른다. */
  function suggest() {
    if (H.riding) return H.which;
    // 정차 중(dwell) 이면 그 헬기, 아니면 가장 먼저 착륙할(τ 가 큰) 헬기
    var best = 0, bestD = 1e9;
    for (var k = 0; k < HELI_N; k++) {
      var tau = mod(H.clock + k * CYCLE_T / 2, CYCLE_T);
      var d = tau < DWELL_T ? -1 : (CYCLE_T - tau);
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  }

  function start(k, opts) {
    ensureModel();
    ensureHud();
    if (k === undefined || k === null || k < 0) k = suggest();
    k = ((k | 0) % HELI_N + HELI_N) % HELI_N;
    opts = opts || {};
    H.opts = opts;
    H.riding = true; H.which = k;
    H.view = opts.view === 'chase' ? 'chase' : 'cockpit';
    H.lookYaw = 0; H.lookPitch = -0.06;
    H.chaseAz = 0; H.chaseEl = 0.24; H.chaseDist = 15;
    refreshView(); updateHelis(0); updateHud();
    return true;
  }
  function stop() {
    if (!H.riding) return;
    H.riding = false;
    refreshView(); updateHud();
  }
  function exit() {
    var cb = H.opts && H.opts.onExit;
    stop();
    H.opts = null;
    if (cb) cb();
  }
  function setView(v) {
    if (v !== 'cockpit' && v !== 'chase') return H.view;
    H.view = v; refreshView(); updateHud();
    return H.view;
  }

  /** 검사·캡처용 — 원하는 시각·시점으로 바로 옮긴다(앱 동작에는 쓰지 않는다). */
  function jump(o) {
    o = o || {};
    ensureModel(); ensureHud();
    if (o.clock !== undefined) H.clock = o.clock;
    if (o.heli !== undefined) H.which = ((o.heli | 0) % HELI_N + HELI_N) % HELI_N;
    if (o.view) H.view = o.view;
    if (o.lookYaw !== undefined) H.lookYaw = o.lookYaw;
    if (o.lookPitch !== undefined) H.lookPitch = o.lookPitch;
    if (o.chaseAz !== undefined) H.chaseAz = o.chaseAz;
    if (o.chaseEl !== undefined) H.chaseEl = o.chaseEl;
    if (o.chaseDist !== undefined) H.chaseDist = o.chaseDist;
    if (o.riding !== undefined) H.riding = !!o.riding;
    H.freeze = o.freeze !== false;
    updateHelis(0); refreshView(); updateHud();
    return state();
  }

  function state() {
    var hs = [];
    for (var k = 0; k < HELI_N; k++) {
      var p = poseAt(k, H.clock, {});
      hs.push({ k: k, phase: p.phase, tau: +p.tau.toFixed(2), x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), roll: +p.roll.toFixed(3), speed: +p.speed.toFixed(1), u: +p.u.toFixed(4), throttle: +p.throttle.toFixed(2) });
    }
    return {
      riding: H.riding, which: H.which, view: H.view, clock: +H.clock.toFixed(3), frozen: H.freeze, built: G.built,
      cycle: +CYCLE_T.toFixed(2), tourT: +TOUR_T.toFixed(2), L: +CURVE_L.toFixed(1), dwell: DWELL_T, lift: LIFT_T, land: LAND_T,
      lookYaw: H.lookYaw, lookPitch: H.lookPitch, chaseAz: H.chaseAz, chaseEl: H.chaseEl, chaseDist: H.chaseDist,
      helis: hs
    };
  }

  /** PetAudio 에 넘길 소리 발생원 2기. */
  function audioSources() {
    var out = [];
    for (var k = 0; k < HELI_N; k++) {
      var p = poseAt(k, H.clock, {});
      var flying = p.phase === 'tour' ? 1 : (p.phase === 'lift' || p.phase === 'land' ? 0.55 : 0.12);
      out.push({ id: 'heli' + k, kind: 'heli', x: p.x, y: p.y, z: p.z, speed: flying * (p.phase === 'tour' ? clamp(p.speed / TOUR_SPEED, 0.45, 1) : 0.6), ride: H.riding && H.which === k });
    }
    return out;
  }

  function tick(dt, now) {
    if (!G.built) { if (typeof document === 'undefined') return; ensureModel(); if (!G.built) return; }
    if (dt > 0.25) dt = 0.25;
    if (!H.freeze) H.clock += dt;
    updateHelis(dt);
    updateHud();
  }

  // ── 12. 공개 API ──────────────────────────────────────────────────────────────
  M.heli = {
    tick: tick, camera: camera, drag: drag,
    start: start, stop: stop, exit: exit, setView: setView, toggleView: function () { return setView(H.view === 'cockpit' ? 'chase' : 'cockpit'); },
    active: function () { return !!H.riding; }, riding: function () { return !!H.riding; },
    which: function () { return H.which; }, view: function () { return H.view; },
    fov: function () { return H.view === 'cockpit' ? 74 : 58; },
    jump: jump, state: state, audioSources: audioSources,
    groups: function () { return G.helis.map(function (h) { return h.g; }); },
    suggest: suggest,
    clockAt: function (k, phase, value) { return clockFor(k | 0, tauFor(k | 0, phase, value)); },
    timeAtU: timeAtU, uAtTime: uAtTime, poseAt: function (k, clock) { return poseAt(k | 0, clock === undefined ? H.clock : clock, {}); },
    remaining: function (u) { return remainingStops(u); },
    PAD: PAD, CLIMB_Y: CLIMB_Y, DWELL_T: DWELL_T, LIFT_T: LIFT_T, LAND_T: LAND_T, TOUR_SPEED: TOUR_SPEED, HELI_N: HELI_N,
    STOPS: STOPS.slice(), STOP_NAMES: STOP_NAMES.slice(), CP: CP,
    curve: curve,
    get cycleT() { return CYCLE_T; }, get tourT() { return TOUR_T; }, get curveLen() { return CURVE_L; }
  };
})(window.MV, window.THREE);
