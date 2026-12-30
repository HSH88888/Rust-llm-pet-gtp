// heli.js : v5.9.21 🚁 관광 헬기 4기 — 헬리패드 10곳을 순환하며 수직 이착륙 + 1인칭 조종석
//
//  · 헬리패드 10곳(기존 금융허브 증권 타워(940,665) 옥상 H 패드 포함)을 하나의 노선으로 잇는다.
//      0 증권 타워(기존) → 1 강변 마천루 옥상(530,632 · 덱 91.5m) → 2 수덕사(434.8,449)
//      → 3 솔빛산 정상(66.5,398 · 데크 305.25m · 산비탈에 박은 받침대) → 4 해솔마을(162,28)
//      → 5 해솔 강변(253.6,-151.9) → 6 미래시(854,-130) → 7 하늘공항(1470,-30)
//      → 8 로켓마을(1262,-23) → 9 맨해튼 옥상(1280,464 · 덱 43.0m) → 다시 0.
//  · 구간마다 닫히지 않은 Catmull-Rom 곡선(centripetal) 한 개 · 순항 33m/s · 이착륙은 헬리패드 위 수직 62m.
//    솔빛산을 오르내리는 2·3 구간만 경유점으로 산비탈 여유(≥47m)를 둔다.
//    모든 구간을 지상(ridgeHeight) · 맨해튼 96동 · 구조물 · 곤돌라 케이블에서 검증한다(tools/heli-check.cjs).
//  · 관광 헬기 4기(반... 4분의 1 주기씩 엇갈림) — 주황·산호(기존) + 초록·자주(신규). 피킹·🧭 목적지·HUD 「🔁 다른 헬기」로 기체 선택.
//  · 1인칭 조종석(캔버스 계기판·조종간·콜렉티브·스위치 패널·로터 그림자) · 3인칭 추격 · 드래그 시선 · PetAudio 로터 음색.
//  · 새 헬리패드는 공용 캔버스 H 표식 디스크 1콜 + 콘크리트 드럼 1콜 + 모서리 등 1콜 + 바람자루 2콜(총 5콜)로 굽는다.
(function (M, T) {
  'use strict';

  var PI = Math.PI, TAU = PI * 2;
  var V3 = T.Vector3;

  // ── 1. 헬리패드 10곳 · 4기 · 시간 상수 ─────────────────────────────────────────
  //  y = 스키드가 닿는 착륙면(덱 윗면 + 0.05). kind: existing(기존 옥상 H) · roof(마천루 옥상 덱) · mountain(정상 데크) · ground(지상 슬래브)
  var PADS = [
    { id: 'hub',       name: '금융허브 증권 타워', x: 940,   z: 665,    y: 56.15,  kind: 'existing', disc: 5.6 },
    { id: 'riverside', name: '강변 마천루',        x: 537,   z: 639.5,  y: 91.5,   kind: 'roof',     disc: 8.8, roofTop: 87.9, towerX: 530, towerZ: 632 },  // (530,632) 마천루 중앙 안테나 옆 — 4m 캔틸레버 덱
    { id: 'sudeoksa',  name: '수덕사',             x: 434.8, z: 449,    y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'summit',    name: '솔빛산 정상',        x: 66.5,  z: 398,    y: 307.5,  kind: 'mountain', disc: 9.2, baseY: 276 },
    { id: 'haesolW',   name: '해솔마을',           x: 162,   z: 28,     y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'haesolE',   name: '해솔 강변',          x: 253.6, z: -151.9, y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'mirae',     name: '미래시',             x: 854,   z: -130,   y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'airport',   name: '하늘공항',           x: 1470,  z: -30,    y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'rocket',    name: '로켓마을',           x: 1262,  z: -23,    y: 0.33,   kind: 'ground',   disc: 8.2 },
    { id: 'manhattan', name: '맨해튼',             x: 1280,  z: 464,    y: 43.0,   kind: 'roof',     disc: 8.8, roofTop: 39.9 }
  ];
  var PAD_N = PADS.length;
  var PAD = PADS[0];                                // 기존 호환 — 금융허브 증권 타워 옥상 H 헬리패드
  var CLIMB = 62;                                   // 헬리패드 위 수직 상승·하강 높이(m)
  var DWELL_T = 6.0;                                // 헬리패드 정차 시간
  var LIFT_T = 3.6, LAND_T = 4.0;                   // 수직 이륙 · 착륙 시간
  var TOUR_SPEED = 33;                              // 순항 33 m/s (≈ 119 km/h)
  var EASE_SPAN = 0.12, MIN_RATE = 0.35;            // 이륙 직후·착륙 직전 감속
  var HELI_N = 4;                                   // 관광 헬기 4기 (1/4 주기 엇갈림)
  var MAX_BANK = 0.46;                              // 최대 뱅크 약 26°
  var LIVERY = [[0xffb02e, 0x2e6fb5, '주황'], [0xff6f4d, 0x1e8f95, '산호'], [0x35c96a, 0x1d4e89, '초록'], [0xb06cf0, 0xd6a02f, '자주']];

  // 구간 경유점 — 헬리패드 i → (i+1)%10 비행 구간의 [x, y, z]. 솔빛산(정상 305m)을 오르내리는 2·3 구간만 산비탈 여유를 둔다.
  var LEG_VIA = [
    [],                                                                       // 0 증권 타워 → 강변 마천루
    [],                                                                       // 1 강변 마천루 → 수덕사
    [[385,105,410],[345,154,350],[300,211,280],[250,267,215],[200,306,185],[150,341,195],[110,369.5,240],[90,369.5,300],[80,369.5,350],[73,369.5,375]],   // 2 수덕사 → 솔빛산 정상 — 동쪽·북쪽 절벽을 돌아 완만히(최대 36°) 오른다
    [[122,332,342],[152,278,268],[160,222,200],[152,178,140],[132,143,95],[112,110,55],[118,93,30]],   // 3 솔빛산 정상 → 해솔마을
    [],                                                                       // 4 해솔마을 → 해솔 강변
    [],                                                                       // 5 해솔 강변 → 미래시
    [],                                                                       // 6 미래시 → 하늘공항
    [],                                                                       // 7 하늘공항 → 로켓마을
    [],                                                                       // 8 로켓마을 → 맨해튼
    []                                                                        // 9 맨해튼 → 증권 타워
  ];

  // ── 2. 노선 곡선 · 시간표 (순수 계산 — DOM 없이도 돈다) ─────────────────────────
  var LEGS = [];                                    // [{curve, len, times, T, yaw0, from, to}]
  var SEQ = [];                                     // [{type:'dwell'|'lift'|'tour'|'land', pad, from, to, t0, t1}]
  var CYCLE_T = 0;

  function clamp01(u) { return u < 0 ? 0 : (u > 1 ? 1 : u); }
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  function mod(a, m) { return ((a % m) + m) % m; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rateAt(u) {
    var a = ease(clamp01(u / EASE_SPAN)), b = ease(clamp01((1 - u) / EASE_SPAN));
    return MIN_RATE + (1 - MIN_RATE) * Math.min(a, b);
  }
  (function buildRoute() {
    var TN = 240;
    for (var i = 0; i < PAD_N; i++) {
      var a = PADS[i], b = PADS[(i + 1) % PAD_N];
      var pts = [new V3(a.x, a.y + CLIMB, a.z)];
      for (var v = 0; v < LEG_VIA[i].length; v++) pts.push(new V3(LEG_VIA[i][v][0], LEG_VIA[i][v][1], LEG_VIA[i][v][2]));
      pts.push(new V3(b.x, b.y + CLIMB, b.z));
      var curve = new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
      curve.arcLengthDivisions = 800;
      var len = curve.getLength();
      var times = new Float32Array(TN + 1), acc = 0; times[0] = 0;
      for (var j = 0; j < TN; j++) {
        var u = (j + 0.5) / TN;
        acc += (1 / TN) / (rateAt(u) * TOUR_SPEED / len);
        times[j + 1] = acc;
      }
      var t0 = curve.getTangentAt(0.0005);
      LEGS.push({ curve: curve, len: len, times: times, T: acc, yaw0: Math.atan2(t0.x, t0.z), from: i, to: (i + 1) % PAD_N });
    }
    var t = 0;
    for (var k = 0; k < PAD_N; k++) {
      SEQ.push({ type: 'dwell', pad: k, from: k, to: k, t0: t, t1: t + DWELL_T }); t += DWELL_T;
      SEQ.push({ type: 'lift', pad: k, from: k, to: k, t0: t, t1: t + LIFT_T }); t += LIFT_T;
      SEQ.push({ type: 'tour', pad: k, from: k, to: (k + 1) % PAD_N, t0: t, t1: t + LEGS[k].T }); t += LEGS[k].T;
      SEQ.push({ type: 'land', pad: (k + 1) % PAD_N, from: k, to: (k + 1) % PAD_N, t0: t, t1: t + LAND_T }); t += LAND_T;
    }
    CYCLE_T = t;
  })();

  function uAtTime(leg, tt) {                        // 비행 경과 시간(초) → 곡선 u
    if (tt <= 0) return 0;
    if (tt >= leg.T) return 1;
    var TM = leg.times, lo = 0, hi = TM.length - 1;
    while (lo + 1 < hi) { var mid = (lo + hi) >> 1; if (TM[mid] <= tt) lo = mid; else hi = mid; }
    var d = TM[hi] - TM[lo];
    return (lo + (d < 1e-9 ? 0 : (tt - TM[lo]) / d)) / (TM.length - 1);
  }
  function timeAtU(leg, u) {                         // 곡선 u → 비행 경과 시간(초)
    u = clamp01(u);
    var TM = leg.times, f = u * (TM.length - 1), i = Math.min(TM.length - 2, Math.floor(f));
    return TM[i] + (TM[i + 1] - TM[i]) * (f - i);
  }

  // ── 3. 상태 ────────────────────────────────────────────────────────────────────
  var H = {
    built: false, ready: false,
    clock: 0, freeze: false,
    riding: false, which: 0, view: 'cockpit',      // cockpit | chase
    lookYaw: 0, lookPitch: -0.06,
    chaseAz: 0, chaseEl: 0.24, chaseDist: 15,
    spin: [0.7, 1.1, 1.5, 1.9], tailSpin: [0.4, 0.7, 1.0, 1.3],
    opts: null, lastHud: -9
  };
  var G = { helis: [], hud: null, padGroup: null };

  // ── 4. 포즈 계산 ──────────────────────────────────────────────────────────────
  var _tmpA = new V3(), _tmpB = new V3(), _tmpC = new V3();

  function segAt(tau) {
    var lo = 0, hi = SEQ.length - 1;
    while (lo + 1 < hi) { var mid = (lo + hi) >> 1; if (SEQ[mid].t0 <= tau) lo = mid; else hi = mid; }
    while (lo + 1 < SEQ.length && tau >= SEQ[lo].t1) lo++;
    return SEQ[lo];
  }

  /** heli k 의 clock 시각 자세. out 에 채워 돌려준다. */
  function poseAt(k, clock, out) {
    out = out || {};
    var tau = mod(clock + k * CYCLE_T / HELI_N, CYCLE_T);
    out.k = k; out.tau = tau; out.u = 0; out.speed = 0;
    var seg = segAt(tau);
    var u = (tau - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0);
    out.phase = seg.type; out.pad = seg.pad; out.from = seg.from; out.to = seg.to;
    var pa = PADS[seg.pad];
    if (seg.type === 'dwell') {
      out.x = pa.x; out.y = pa.y; out.z = pa.z;
      out.yaw = LEGS[seg.pad].yaw0; out.pitch = 0; out.roll = 0; out.throttle = 0.12;
    } else if (seg.type === 'lift') {
      var e = ease(u);
      out.x = pa.x; out.y = pa.y + CLIMB * e; out.z = pa.z;
      out.yaw = LEGS[seg.pad].yaw0; out.pitch = 0.05 * Math.sin(PI * u); out.roll = 0;
      out.throttle = 0.55 + 0.45 * u;
    } else if (seg.type === 'land') {
      var e2 = ease(u);
      out.x = pa.x; out.y = pa.y + CLIMB * (1 - e2); out.z = pa.z;
      out.yaw = LEGS[seg.pad].yaw0; out.pitch = 0.05 * Math.sin(PI * u); out.roll = 0;
      out.throttle = 1 - 0.45 * u;
    } else {
      var leg = LEGS[seg.from], tt = tau - seg.t0;
      var uu = uAtTime(leg, tt);
      out.u = uu; out.tt = tt;
      var p = leg.curve.getPointAt(uu, _tmpA);
      out.x = p.x; out.y = p.y; out.z = p.z;
      var du = 0.0016;
      var ua = Math.max(0, uu - du), ub = Math.min(1, uu + du);
      var p0 = leg.curve.getPointAt(Math.max(0, ua - du)), pA = leg.curve.getPointAt(ua);
      var pB = leg.curve.getPointAt(ub), p1 = leg.curve.getPointAt(Math.min(1, ub + du));
      var tx = pB.x - pA.x, ty = pB.y - pA.y, tz = pB.z - pA.z;
      var hl = Math.hypot(tx, tz) || 1;
      out.yaw = Math.atan2(tx, tz);
      out.pitch = Math.atan2(ty, hl);
      // 뱅크 — 곡률(방위 변화율) × 속도² / g.  오른쪽 선회(방위 감소) = 오른쪽 날개 아래(roll +)
      var y0 = Math.atan2(pA.x - p0.x, pA.z - p0.z);
      var y1 = Math.atan2(p1.x - pB.x, p1.z - pB.z);
      var dyaw = mod(y1 - y0 + PI, TAU) - PI;
      var ds = Math.max(0.01, Math.hypot(pB.x - pA.x, pB.y - pA.y, pB.z - pA.z));
      var spd = TOUR_SPEED * rateAt(uu);
      var omega = (dyaw / ds) * spd;
      out.roll = clamp(-Math.atan(spd * omega / 9.81), -MAX_BANK, MAX_BANK);
      out.speed = spd; out.throttle = 1;
    }
    out.alt = out.y;
    return out;
  }

  /** from 구간을 떠난 뒤 아직 들르지 않은 헬리패드 이름 목록 (from+1 … from-1). */
  function remainingNames(from) {
    var out = [];
    for (var j = 1; j < PAD_N; j++) out.push(PADS[(from + j) % PAD_N].name);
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
    var lv = LIVERY[k % LIVERY.length];
    var accent = lv[0], accent2 = lv[1];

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

  // ── 6-1. 헬리패드 10곳 — 공용 캔버스 H 표식 + 콘크리트 드럼 + 모서리 등 + 바람자루 (5콜) ──────
  var padTex = null;
  function padTopTexture() {
    if (padTex) return padTex;
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var g = c.getContext('2d'), cx = 256, cy = 256;
    g.clearRect(0, 0, 512, 512);
    g.beginPath(); g.arc(cx, cy, 250, 0, TAU); g.fillStyle = '#5d6873'; g.fill();          // 짙은 아스팔트 원판
    g.strokeStyle = 'rgba(150,162,174,.42)'; g.lineWidth = 3;
    [0.52, 0.78].forEach(function (f) { g.beginPath(); g.arc(cx, cy, 250 * f, 0, TAU); g.stroke(); });
    for (var k = 0; k < 12; k++) {
      var a = k * TAU / 12;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 130, cy + Math.sin(a) * 130); g.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246); g.stroke();
    }
    g.lineWidth = 14; g.strokeStyle = '#c9d1d8'; g.beginPath(); g.arc(cx, cy, 241, 0, TAU); g.stroke();
    g.lineWidth = 22; g.strokeStyle = '#f4c542'; g.beginPath(); g.arc(cx, cy, 186, 0, TAU); g.stroke();
    g.lineWidth = 8; g.strokeStyle = '#f8f8f2'; g.setLineDash([26, 18]); g.beginPath(); g.arc(cx, cy, 150, 0, TAU); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffffff';
    var hw = 56, hh = 150, gap = 48;
    g.fillRect(cx - gap - hw / 2, cy - hh / 2, hw, hh);
    g.fillRect(cx + gap - hw / 2, cy - hh / 2, hw, hh);
    g.fillRect(cx - gap - hw / 2, cy - hw / 2, gap * 2 + hw, hw);
    padTex = new T.CanvasTexture(c);
    padTex.anisotropy = 4; if (T.SRGBColorSpace) padTex.colorSpace = T.SRGBColorSpace;
    return padTex;
  }

  function buildPads() {
    var grp = new T.Group(); grp.name = 'helipads'; M.actors.add(grp);
    var NEW = [], i;
    for (i = 0; i < PAD_N; i++) if (PADS[i].kind !== 'existing') NEW.push(PADS[i]);
    var n = NEW.length;
    var m4 = new T.Matrix4(), q = new T.Quaternion(), q2 = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    // ① H 표식 디스크 — 원형 캔버스 텍스처(노란 링 + 흰 H) 인스턴스 1콜
    var decGeo = new T.CircleGeometry(1, 40); decGeo.rotateX(-PI / 2);
    var decMat = new T.MeshStandardMaterial({ map: padTopTexture(), roughness: .86, metalness: .02 });
    var dec = new T.InstancedMesh(decGeo, decMat, n);
    // ② 콘크리트 드럼(지상 슬래브 · 옥상 덱 · 정상 받침대) 인스턴스 1콜 — 색은 인스턴스 색
    var drum = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 30), new T.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: .02 }), n);
    // ③ 모서리 등 8개×n — 인스턴스 1콜
    var lts = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xfff0b0 }), n * 8);
    // ④ 바람자루(지상·정상) — 기둥 1콜 · 자루 1콜
    var WS = [];
    NEW.forEach(function (p) { if (p.kind === 'ground' || p.kind === 'mountain') WS.push(p); });
    var poles = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6), M.mat(0xd8dde3, { metal: .3, rough: .45 }), WS.length);
    var socks = new T.InstancedMesh(new T.ConeGeometry(1, 1, 8), M.mat(0xf07a2a, { rough: .8 }), WS.length);
    for (var j = 0; j < n; j++) {
      var p = NEW[j], disc = p.disc || 8.4, topY = p.y - 0.05;      // topY = 덱 윗면(착륙면)
      var bottomY, dRad, dCol;
      if (p.kind === 'roof') { bottomY = p.roofTop - 0.12; dRad = disc + 0.35; dCol = 0xb3bac2; }
      else if (p.kind === 'mountain') { bottomY = p.baseY; dRad = disc + 0.5; dCol = 0xb9bfc5; }
      else { bottomY = -0.12; dRad = disc + 0.35; dCol = 0xbfc4c8; }
      q.identity();
      v.set(p.x, topY + 0.02, p.z); sc.set(disc, 1, disc); m4.compose(v, q, sc); dec.setMatrixAt(j, m4);
      var h = topY - bottomY;
      v.set(p.x, bottomY + h / 2, p.z); sc.set(dRad, h, dRad); m4.compose(v, q, sc); drum.setMatrixAt(j, m4);
      col.setHex(dCol); drum.setColorAt(j, col);
      for (var l = 0; l < 8; l++) {
        var la = l * TAU / 8 + TAU / 16;
        v.set(p.x + Math.sin(la) * (disc - 0.35), topY + 0.09, p.z + Math.cos(la) * (disc - 0.35));
        sc.set(0.34, 0.16, 0.34); m4.compose(v, q, sc); lts.setMatrixAt(j * 8 + l, m4);
      }
    }
    // ⑤ 옥상 덱 캔틸레버 받침 — 마천루 중심 안테나를 피해 옮긴 덱을 옥상 가장자리에서 비스듬히 받치는 강철 버팀대
    var BR = [];
    NEW.forEach(function (p) { if (p.towerX !== undefined) for (var k = -1; k <= 1; k++) BR.push({ p: p, k: k }); });
    var braces = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6), M.mat(0x8d98a3, { metal: .4, rough: .45 }), BR.length);
    for (var bi = 0; bi < BR.length; bi++) {
      var bp = BR[bi].p, bdx = bp.x - bp.towerX, bdz = bp.z - bp.towerZ, bl = Math.hypot(bdx, bdz) || 1;
      var ba0 = Math.atan2(bdx, bdz) + BR[bi].k * 0.34;
      var b0 = [bp.towerX + Math.sin(ba0) * 12.3, bp.roofTop + 0.1, bp.towerZ + Math.cos(ba0) * 12.3];
      var b1 = [bp.x + Math.sin(ba0) * 8.6, bp.y - 0.12, bp.z + Math.cos(ba0) * 8.6];
      var dv = new V3(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]), dl = dv.length();
      q.setFromUnitVectors(new V3(0, 1, 0), dv.clone().normalize());
      v.set((b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2, (b0[2] + b1[2]) / 2); sc.set(0.16, dl, 0.16);
      m4.compose(v, q, sc); braces.setMatrixAt(bi, m4);
    }
    braces.instanceMatrix.needsUpdate = true;
    for (var w = 0; w < WS.length; w++) {
      var pw = WS[w], wd = pw.disc || 8.4, wtop = pw.y - 0.05;
      var wa = 0.9 + w * 0.45, wx = pw.x + Math.sin(wa) * (wd + 0.55), wz = pw.z + Math.cos(wa) * (wd + 0.55);
      q.identity(); v.set(wx, wtop + 1.25, wz); sc.set(0.05, 2.5, 0.05); m4.compose(v, q, sc); poles.setMatrixAt(w, m4);
      var sa = w * 1.1 + 0.4;                                       // 자루가 바람에 날리는 방향
      q.setFromEuler(new T.Euler(0, 0, PI / 2 - 0.22));             // 원뿔 끝(+Y) → +X 로 눕힘
      q2.setFromAxisAngle(new V3(0, 1, 0), sa); q.premultiply(q2);
      v.set(wx + Math.cos(sa) * 0.62, wtop + 2.38, wz - Math.sin(sa) * 0.62);
      sc.set(0.42, 1.15, 0.42); m4.compose(v, q, sc); socks.setMatrixAt(w, m4);
    }
    dec.instanceMatrix.needsUpdate = true;
    drum.instanceMatrix.needsUpdate = true; if (drum.instanceColor) drum.instanceColor.needsUpdate = true;
    lts.instanceMatrix.needsUpdate = true;
    poles.instanceMatrix.needsUpdate = true; socks.instanceMatrix.needsUpdate = true;
    [dec, drum, lts, braces, poles, socks].forEach(function (m) {
      m.castShadow = false; m.receiveShadow = (m === dec || m === drum); m.frustumCulled = false; grp.add(m);
    });
    G.padGroup = grp;
    return grp;
  }

  function ensureModel() {
    if (G.built || typeof document === 'undefined') return G.built;
    G.built = true; H.built = true; H.ready = true;
    buildPads();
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
      // 지면 그림자 — 가장 가까운 헬리패드 위(정차·이륙·착륙)에서만
      var np = PADS[0], nd = 1e9;
      for (var q = 0; q < PAD_N; q++) { var pd = PADS[q]; var dd = Math.hypot(p.x - pd.x, p.z - pd.z); if (dd < nd) { nd = dd; np = pd; } }
      var abovePad = p.y - np.y;
      var onPad = nd < 12 && abovePad > -1.5 && abovePad < CLIMB + 10;
      h.blob.visible = onPad;
      if (onPad) {
        var sc2 = 1 - 0.42 * clamp01(abovePad / (CLIMB + 10));
        h.blob.position.set(p.x, np.y + 0.07, p.z);
        h.blob.scale.set(9.5 * sc2, 10.5 * sc2, 1);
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
      + '#heliHud .hh-b button.exit{background:#d8e6f0}'
      // v5.12.0 — 로봇으로 탔을 때는 대화칸 위에 작게(제목을 누르면 펼침)
      + 'body.multi-driving #heliHud{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 62px);width:auto;max-width:calc(100vw - 20px);padding:7px 11px 8px}'
      + 'body.multi-driving #heliHud .hh-t{cursor:pointer}'
      + 'body.multi-driving #heliHud:not(.open) .hh-n,body.multi-driving #heliHud:not(.open) .hh-s{display:none}';
    document.head.appendChild(st);
    var hud = document.createElement('div');
    hud.id = 'heliHud';
    hud.innerHTML = '<div class="hh-t"></div><div class="hh-n"></div><div class="hh-s"></div>'
      + '<div class="hh-b">'
      + '<button type="button" data-h="cockpit">🪟 조종석</button>'
      + '<button type="button" data-h="chase" class="alt">🎥 3인칭 추격</button>'
      + '<button type="button" data-h="switch" class="alt">🔁 다른 헬기</button>'
      + '<button type="button" data-h="exit" class="exit">🚪 하차</button>'
      + '</div>';
    document.body.appendChild(hud);
    G.hud = hud;
    hud.querySelector('.hh-t').onclick = function () { hud.classList.toggle('open'); };
    var btns = hud.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      (function (b) { b.onclick = function () { onHudButton(b.getAttribute('data-h')); }; })(btns[i]);
    }
  }

  function nextStopInfo(p) {
    var name = PADS[p.pad].name;
    if (p.phase === 'dwell') return { next: '', list: [], phase: name + ' 헬리패드 정차 중 — 잠시 후 수직 이륙' };
    if (p.phase === 'lift') return { next: '', list: [], phase: name + ' 헬리패드 수직 이륙 중' };
    if (p.phase === 'land') return { next: '', list: [], phase: name + ' 헬리패드 착륙 중' };
    var rem = remainingNames(p.from);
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
          t.textContent = '🚁 관광 헬기 ' + (H.which + 1) + '호 · ' + LIVERY[H.which % LIVERY.length][2] + ' 기체 · ' + (H.view === 'cockpit' ? '1인칭 조종석' : '3인칭 추격');
          var n = G.hud.querySelector('.hh-n');
          var info = nextStopInfo(p);
          if (p.phase === 'tour' && info.list.length) {
            var html = '다음 헬리패드: <b>' + info.list[0] + '</b>';
            for (var i = 1; i < info.list.length; i++) html += ' · ' + info.list[i];
            n.innerHTML = html;
            n.title = '다음 헬리패드: ' + info.list.join(' · ');
          } else {
            n.textContent = info.phase || ('다음 헬리패드: ' + info.next);
            n.title = n.textContent;
          }
          var s = G.hud.querySelector('.hh-s');
          s.textContent = '헬리패드 ' + PAD_N + '곳 순환 (' + (p.pad + 1) + '/' + PAD_N + ') · 고도 ' + Math.round(p.y) + 'm · '
            + (p.phase === 'tour' ? Math.round(p.speed * 3.6) + 'km/h' : (p.phase === 'dwell' ? '정차' : '수직 이착륙'))
            + ' · 헬기 ' + HELI_N + '기 운행';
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
    else if (a === 'switch') switchHeli();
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

  /** 지금 헬리패드에 정차 중이거나 가장 먼저 착륙할 헬기를 고른다. */
  function suggest() {
    if (H.riding) return H.which;
    var best = 0, bestD = 1e9;
    for (var k = 0; k < HELI_N; k++) {
      var tau = mod(H.clock + k * CYCLE_T / HELI_N, CYCLE_T);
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
    // 조종석에서 기울인 카메라 위쪽(뱅크)을 마을 시점 기본값으로 되돌린다
    if (M.camera && M.camera.up) M.camera.up.set(0, 1, 0);
    refreshView(); updateHud();
  }
  function exit() {
    if (M.loop && M.loop.leave) M.loop.leave(leaveNow); else leaveNow();   // v5.13.0 — 다음 헬리패드에서 내린다
  }
  function leaveNow() {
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
  /** 지금 탄 헬리기를 다음 기체(1호→2호→3호→4호→1호)로 바꾼다. */
  function switchHeli() {
    if (!H.riding) return H.which;
    H.which = (H.which + 1) % HELI_N;
    refreshView(); updateHelis(0); updateHud();
    return H.which;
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
      hs.push({ k: k, phase: p.phase, pad: p.pad, from: p.from, to: p.to, tau: +p.tau.toFixed(2), x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1),
        yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), roll: +p.roll.toFixed(3), speed: +p.speed.toFixed(1), u: +p.u.toFixed(4), throttle: +p.throttle.toFixed(2) });
    }
    var tT = 0; for (var s = 0; s < SEQ.length; s++) if (SEQ[s].type === 'tour') tT += SEQ[s].t1 - SEQ[s].t0;
    return {
      riding: H.riding, which: H.which, view: H.view, clock: +H.clock.toFixed(3), frozen: H.freeze, built: G.built,
      cycle: +CYCLE_T.toFixed(2), tourT: +tT.toFixed(2), L: +totalLen.toFixed(1), dwell: DWELL_T, lift: LIFT_T, land: LAND_T, climb: CLIMB, pads: PAD_N,
      lookYaw: H.lookYaw, lookPitch: H.lookPitch, chaseAz: H.chaseAz, chaseEl: H.chaseEl, chaseDist: H.chaseDist,
      helis: hs
    };
  }
  var totalLen = 0; for (var li = 0; li < LEGS.length; li++) totalLen += LEGS[li].len;

  /** PetAudio 에 넘길 소리 발생원 HELI_N기. */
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
    if (!H.freeze) { var gap = M.sharedClock === undefined ? 0 : M.sharedClock - H.clock; H.clock += Math.abs(gap) > 3 ? gap : dt + gap * Math.min(1, dt); }
    updateHelis(dt);
    updateHud();
  }

  // ── 12. 공개 API ──────────────────────────────────────────────────────────────
  M.heli = {
    tick: tick, camera: camera, drag: drag,
    start: start, stop: stop, exit: exit, setView: setView, toggleView: function () { return setView(H.view === 'cockpit' ? 'chase' : 'cockpit'); },
    switchHeli: switchHeli,
    active: function () { return !!H.riding; }, riding: function () { return !!H.riding; },
    which: function () { return H.which; }, view: function () { return H.view; },
    fov: function () { return H.view === 'cockpit' ? 74 : 58; },
    jump: jump, state: state, audioSources: audioSources,
    groups: function () { return G.helis.map(function (h) { return h.g; }); },
    suggest: suggest,
    clockAt: function (k, padIndex, phase, value) {
      k = k | 0; padIndex = padIndex | 0;
      for (var i = 0; i < SEQ.length; i++) {
        var s = SEQ[i];
        if (s.type === phase && s.pad === padIndex) {
          var f = value === undefined ? 0.5 : value;
          var tau = s.t0 + (phase === 'tour' ? timeAtU(LEGS[s.from], f) : f * (s.t1 - s.t0));
          return mod(tau - k * CYCLE_T / HELI_N, CYCLE_T);
        }
      }
      return 0;
    },
    timeAtU: timeAtU, uAtTime: function (legIdx, tt) { return uAtTime(LEGS[legIdx | 0], tt); },
    poseAt: function (k, clock) { return poseAt(k | 0, clock === undefined ? H.clock : clock, {}); },
    remaining: function (from) { return remainingNames(from | 0); },
    PAD: PAD, PADS: PADS, PAD_N: PAD_N, LEGS: LEGS, SEQ: SEQ, LEG_VIA: LEG_VIA, LIVERY: LIVERY,
    CLIMB: CLIMB, CLIMB_Y: CLIMB, DWELL_T: DWELL_T, LIFT_T: LIFT_T, LAND_T: LAND_T, TOUR_SPEED: TOUR_SPEED, HELI_N: HELI_N, MAX_BANK: MAX_BANK,
    get cycleT() { return CYCLE_T; }, get tourT() { var t = 0; for (var i = 0; i < SEQ.length; i++) if (SEQ[i].type === 'tour') t += SEQ[i].t1 - SEQ[i].t0; return t; },
    get curveLen() { return totalLen; }
  };
})(window.MV, window.THREE);
