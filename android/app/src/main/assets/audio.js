/*!
 * 러스트 펫 효과음 — v5.9.15
 *
 *  · **외부 음원 파일 0개.** MP3/WAV 를 넣지 않고 WebAudio 의 오실레이터·노이즈·MIDI 음계만으로
 *    소리를 만든다(앱 용량 그대로).
 *  · 거리 감쇠 — 카메라와 소리 발생원(레이싱 카트·범퍼카·롤러코스터·유람선·바이킹·가까운 로봇)의
 *    거리를 매 프레임 재서, 가까이 확대할수록 그 소리가 커지고 멀어지면 자연스럽게 잦아든다.
 *  · 모바일 WebView 정책 — AudioContext 는 **첫 사용자 터치**에서 만든다(resume). 그 전에는
 *    아무 것도 만들지 않아 "AudioContext was not allowed to start" 경고도 남지 않는다.
 *  · 화면이 꺼지거나 앱이 뒤로 가면(pause) `suspend()`, 돌아오면 `wake()` 로 이어서 낸다.
 *  · v5.9.12 — 전 시설 순수 WebAudio 효과음 확장:
 *      loop(순환열차 철커덕·전동 모터·출발 차임/경적·공기제동) · bus(버스 저음 엔진·공압 브레이크)
 *      plane(여객기 터빈·프로펠러·바람) · rocket(스타쉽 카운트다운 비프·점화 굉음·분리 쿵·캐치 찰칵·역추진)
 *      gondola(정상 곤돌라 케이블 허밍·산바람) · sudeoksa(범종·풍경) · space(우주 마을 궤도 앰비언트)
 *      lake(윤슬호 잔물결 바람). 1인칭 탑승 중에는 거리 감쇠 없이 또렷하게 들린다.
 *  · v5.9.15 — 🚁 관광 헬기 heli(저주파 로터 두두두두 펄스 LFO + 터빈 윙) 추가.
 *
 *  쓰는 법(pet3d.js):
 *      var AUDIO = new PetAudio();
 *      canvas.addEventListener('pointerdown', function () { AUDIO.unlock(); });
 *      // 매 프레임
 *      AUDIO.tick(dt, camera.position, [
 *        { id: 'kart0', kind: 'kart', x: , y: , z: , speed: 0..1 },
 *        { id: 'loop0', kind: 'loop', x: , z: , speed: 0..1, mps: 19, ride: false },
 *        ...
 *      ], { x: , z: });
 *      AUDIO.hit(x, y, z, 0.8);        // 범퍼카 충돌 '탁'
 *      AUDIO.bell(x, y, z);            // 로봇 감정 '띠링'
 *      AUDIO.fanfare(x, y, z);         // 시상식 '팡파르'
 *
 *  검사용(앱 동작에는 안 쓴다):
 *      PetAudio.spatialGain(거리)      — 거리 감쇠 값(순수 함수)
 *      AUDIO.debugPlan(cam, sources)   — 각 소리의 거리·감쇠·좌우를 돌려준다
 */
(function () {
  'use strict';

  var R2D = 180 / Math.PI;

  /** 거리 감쇠 — 기준 16m 에서 1/4, 50m 에서 1/25, 170m 밖은 0(완전히 조용). */
  function spatialGain(d, ref, maxD) {
    if (!(d >= 0) || !isFinite(d)) return 0;
    ref = ref || 16;
    maxD = maxD || 170;
    if (d >= maxD) return 0;
    var g = ref / (ref + d);
    g = g * g;                                   // 1/d² 꼴 — 조금 더 급격히 멀어진다
    var fade = (maxD - d) / (maxD * 0.35);       // 끝자락에서 뚝 끊기지 않게
    if (fade > 1) fade = 1;
    return g * fade;
  }

  /** 좌우 위치 — 카메라 오른쪽 벡터에 소리가 놓인 방향을 투영한다(-1 왼쪽 … +1 오른쪽). */
  function panFor(cam, src, right) {
    var dx = (src.x || 0) - cam.x, dz = (src.z || 0) - cam.z;
    var len = Math.hypot(dx, dz) || 1;
    var ux = dx / len, uz = dz / len;
    if (!right || (!right.x && !right.z)) return 0;
    var rl = Math.hypot(right.x, right.z) || 1;
    var p = (ux * right.x + uz * right.z) / rl;
    return p < -1 ? -1 : (p > 1 ? 1 : p);
  }

  /** MIDI 음 번호 → Hz */
  function hz(note) { return 440 * Math.pow(2, (note - 69) / 12); }

  // v5.9.12 — 시설·놀이기구별 음량·거리 기준·최대 거리(gate). 기존 5종 값은 v5.9.11 그대로다.
  var KIND = {
    kart:     { base: 0.34, ref: 18, maxD: 170, gate: 170 },
    bumper:   { base: 0.46, ref: 18, maxD: 170, gate: 170 },
    coaster:  { base: 0.42, ref: 26, maxD: 240, gate: 190 },
    cruise:   { base: 0.30, ref: 26, maxD: 240, gate: 190 },
    viking:   { base: 0.22, ref: 18, maxD: 170, gate: 170 },
    // v5.9.12 — 새 시설 8종
    loop:     { base: 0.50, ref: 26, maxD: 260, gate: 260 },
    bus:      { base: 0.44, ref: 22, maxD: 220, gate: 220 },
    plane:    { base: 0.52, ref: 42, maxD: 560, gate: 560 },
    rocket:   { base: 0.62, ref: 60, maxD: 1500, gate: 1500 },
    gondola:  { base: 0.30, ref: 16, maxD: 210, gate: 210 },
    sudeoksa: { base: 0.34, ref: 40, maxD: 320, gate: 320 },
    space:    { base: 0.36, ref: 420, maxD: 3200, gate: 3200 },
    lake:     { base: 0.16, ref: 70, maxD: 520, gate: 520 },
    wind:     { base: 0.22, ref: 18, maxD: 170, gate: 170 },
    // v5.9.15 — 🚁 관광 헬기: 로터 두두두두 + 터빈 윙
    heli:     { base: 0.56, ref: 44, maxD: 560, gate: 560 }
  };

  function PetAudio(opts) {
    opts = opts || {};
    this.ctx = opts.context || null;
    this.own = !opts.context;          // 우리가 만든 컨텍스트인가(검사용 컨텍스트는 남의 것)
    this.enabled = opts.enabled !== false;
    this.ready = false;
    this.suspended = false;
    this.voices = {};
    this.oneshots = 0;
    this.now = 0;
    this.nextHorn = 3.0;               // 유람선 뱃고동 — 처음엔 조금 일찍
    this.railAcc = 0;
    this.railPhase = 0;
    this.lastPlan = [];
    this.noiseBuf = null;
    this.master = null;
    this.comp = null;
    this.events = {};                  // v5.9.12 — 소리 발생원별 사건 상태(정차·출발·카운트다운 …)
    if (this.ctx) this._build();
  }

  // ---------------------------------------------------------------- 준비

  PetAudio.prototype._mk = function () {
    if (!this.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      try { this.ctx = new C(); } catch (e) { return false; }
      this.own = true;
    }
    return true;
  };

  PetAudio.prototype._build = function () {
    var c = this.ctx;
    if (!c) return false;
    // 마스터 — 살짝 눌러 담아 여러 소리가 겹쳐도 찢어지지 않게.
    var comp = null;
    try {
      comp = c.createDynamicsCompressor ? c.createDynamicsCompressor() : null;
    } catch (e) { comp = null; }
    var master = c.createGain();
    master.gain.value = this.enabled ? 0.85 : 0;
    if (comp) { master.connect(comp); comp.connect(c.destination); }
    else master.connect(c.destination);
    this.master = master;
    this.comp = comp;

    // 노이즈 원판 — 쉭/바람/타격에 두루 쓴다(2초 루프).
    try {
      var len = Math.floor(c.sampleRate * 2);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      var s = 12345;
      for (var i = 0; i < len; i++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        d[i] = (s / 0x3fffffff) - 1;                 // -1 … +1
      }
      this.noiseBuf = buf;
    } catch (e) { this.noiseBuf = null; }

    this.ready = true;
    return true;
  };

  /** 첫 사용자 터치 — 여기서 AudioContext 를 만들고 잠금을 푼다. */
  PetAudio.prototype.unlock = function () {
    if (!this._mk()) return false;
    if (!this.ready && !this._build()) return false;
    this._resume();
    return true;
  };

  PetAudio.prototype._resume = function () {
    var c = this.ctx;
    if (!c) return;
    try {
      if (c.state === 'suspended' && c.resume) c.resume();
    } catch (e) {}
    this.suspended = false;
  };

  /** 소리 켜기/끄기 — 끄면 마스터를 0 으로 내리고 새 소리도 만들지 않는다. */
  PetAudio.prototype.setEnabled = function (on) {
    this.enabled = !!on;
    if (!this.ready) return this.enabled;
    var t = this.ctx.currentTime;
    try {
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.enabled ? 0.85 : 0, t, 0.05);
    } catch (e) {}
    if (!this.enabled) this._shutVoices();
    return this.enabled;
  };

  /** 화면 꺼짐·앱 뒤로 — 소리를 멈춘다(onPause). */
  PetAudio.prototype.suspend = function () {
    this.suspended = true;
    var c = this.ctx;
    if (!c) return;
    try { if (c.suspend) c.suspend(); } catch (e) {}
  };

  /** 다시 앞으로 — 이어서 낸다(onResume). */
  PetAudio.prototype.wake = function () {
    this.suspended = false;
    if (!this.ctx) return;
    this._resume();
  };

  // ---------------------------------------------------------------- 소리 만들기

  PetAudio.prototype._panner = function (pan) {
    var c = this.ctx;
    if (pan === 0 || !c.createStereoPanner) return null;   // 옛 WebView 대비
    var p = c.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.master);
    return p;
  };

  /** 엔진 — 톱니 2겹(저음) + 낮은 컷오프. 범퍼카는 더 낮고 둔탁하게. */
  PetAudio.prototype._engine = function (kind) {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.9;
    var o1 = c.createOscillator();
    o1.type = 'sawtooth';
    var o2 = c.createOscillator();
    o2.type = kind === 'bumper' ? 'square' : 'triangle';
    var g2 = c.createGain();
    g2.gain.value = kind === 'bumper' ? 0.22 : 0.42;
    var f0 = kind === 'bumper' ? 46 : 62;
    lp.frequency.value = kind === 'bumper' ? 240 : 520;
    o1.frequency.value = f0;
    o2.frequency.value = f0 * 1.5;
    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(out);
    out.connect(this.master);
    try { o1.start(); o2.start(); } catch (e) {}
    return { kind: 'engine', gain: out, o1: o1, o2: o2, lp: lp, f0: f0, pan: null };
  };

  /** 바람·레일 소리 — 노이즈를 대역 통과시켜 '쉬익' */
  PetAudio.prototype._wind = function (cut) {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = cut || 900;
    bp.Q.value = 0.7;
    var src = null;
    if (this.noiseBuf) {
      src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      src.connect(bp);
      bp.connect(out);
      out.connect(this.master);
      try { src.start(); } catch (e) {}
    }
    return { kind: 'wind', gain: out, bp: bp, src: src, pan: null };
  };

  /** 바이킹 — 낮은 '끼익' 과 바람을 겹친 소리(진자 속도에 따라 세진다). */
  PetAudio.prototype._swing = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    var o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 78;
    o.connect(lp);
    lp.connect(out);
    out.connect(this.master);
    try { o.start(); } catch (e) {}
    return { kind: 'swing', gain: out, o: o, lp: lp, pan: null };
  };

  // ── v5.9.12 — 새 시설 음색 8종 (전부 오실레이터·노이즈 합성, 외부 음원 0개) ──────────────

  /** 🚆 순환열차 — 전동 견인 모터 윙윙(톱니 2겹) + 굴러가는 대역 노이즈 */
  PetAudio.prototype._loopVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.8;
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 62;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 124;
    var g2 = c.createGain(); g2.gain.value = 0.38;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.9;
    var roll = null;
    if (this.noiseBuf) {
      roll = c.createBufferSource(); roll.buffer = this.noiseBuf; roll.loop = true;
      var rg = c.createGain(); rg.gain.value = 0.42;
      roll.connect(bp); bp.connect(rg); rg.connect(out);
      try { roll.start(); } catch (e) {}
    }
    out.connect(this.master);
    try { o1.start(); o2.start(); } catch (e) {}
    return { kind: 'loop', gain: out, o1: o1, o2: o2, lp: lp, bp: bp, f0: 62, pan: null };
  };

  /** 🚌 버스 — 따뜻한 저음 디젤/전기 엔진 퍼링 */
  PetAudio.prototype._busVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.8;
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 42;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 63;
    var g2 = c.createGain(); g2.gain.value = 0.55;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
    out.connect(this.master);
    try { o1.start(); o2.start(); } catch (e) {}
    return { kind: 'bus', gain: out, o1: o1, o2: o2, lp: lp, f0: 42, pan: null };
  };

  /** ✈ 여객기 — 쌍발 터빈 드론(살짝 어긋난 톱니 2겹) + 터빈 휘슬 + 활공 바람 */
  PetAudio.prototype._planeVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.6;
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 64;
    var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 65.2;
    var g2 = c.createGain(); g2.gain.value = 0.72;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
    var o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = 860;
    var g3 = c.createGain(); g3.gain.value = 0.055;
    o3.connect(g3); g3.connect(out);
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.55;
    var wind = null;
    if (this.noiseBuf) {
      wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
      var wg = c.createGain(); wg.gain.value = 0.5;
      wind.connect(bp); bp.connect(wg); wg.connect(out);
      try { wind.start(); } catch (e) {}
    }
    out.connect(this.master);
    try { o1.start(); o2.start(); o3.start(); } catch (e) {}
    return { kind: 'plane', gain: out, o1: o1, o2: o2, o3: o3, lp: lp, bp: bp, f0: 64, pan: null };
  };

  /** 🚁 v5.9.15 관광 헬기 — 저주파 로터 두두두두 펄스(블레이드 통과 진동 LFO) + 터빈 윙 */
  PetAudio.prototype._heliVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    // 로터 저음 — 27Hz 톱니 + 40.5Hz 삼각(반음 위 조화)
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 280; lp.Q.value = 0.9;
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 27;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 40.5;
    var g2 = c.createGain(); g2.gain.value = 0.55;
    o1.connect(lp); o2.connect(g2); g2.connect(lp);
    // 블레이드 통과 펄스 — 게인을 6.5~13Hz 로 흔드는 LFO(두두두두)
    var chop = c.createGain(); chop.gain.value = 0.55;
    var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 8.5;
    var lfoG = c.createGain(); lfoG.gain.value = 0.45;
    try { lfo.connect(lfoG); lfoG.connect(chop.gain); } catch (e) {}
    lp.connect(chop);
    // 블레이드 슬랩 — 대역 노이즈
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 330; bp.Q.value = 0.9;
    var slap = null;
    if (this.noiseBuf) {
      slap = c.createBufferSource(); slap.buffer = this.noiseBuf; slap.loop = true;
      var sg = c.createGain(); sg.gain.value = 0.5;
      slap.connect(bp); bp.connect(sg); sg.connect(chop);
      try { slap.start(); } catch (e) {}
    }
    chop.connect(out);
    // 터빈 윙 — 높은 사인(가볍게)
    var o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = 760;
    var g3 = c.createGain(); g3.gain.value = 0.05;
    o3.connect(g3); g3.connect(out);
    out.connect(this.master);
    try { o1.start(); o2.start(); o3.start(); lfo.start(); } catch (e) {}
    return { kind: 'heli', gain: out, o1: o1, o2: o2, o3: o3, lp: lp, bp: bp, lfo: lfo, lfoG: lfoG, chop: chop, f0: 27, pan: null };
  };

  /** 🚀 스타쉽 — 깊은 서브베이스 굉음 + 불꽃 노이즈(점화·상승·역추진 추력에 비례) */
  PetAudio.prototype._rocketVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 120; lp.Q.value = 0.9;
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 31;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 46.5;
    var g2 = c.createGain(); g2.gain.value = 0.5;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(out);
    var bp = c.createBiquadFilter();
    bp.type = 'lowpass'; bp.frequency.value = 180; bp.Q.value = 0.7;
    var rum = null;
    if (this.noiseBuf) {
      rum = c.createBufferSource(); rum.buffer = this.noiseBuf; rum.loop = true;
      var rg = c.createGain(); rg.gain.value = 0.85;
      rum.connect(bp); bp.connect(rg); rg.connect(out);
      try { rum.start(); } catch (e) {}
    }
    out.connect(this.master);
    try { o1.start(); o2.start(); } catch (e) {}
    return { kind: 'rocket', gain: out, o1: o1, o2: o2, lp: lp, bp: bp, f0: 31, pan: null };
  };

  /** 🚡 장거리 곤돌라 — 머리 위 케이블 허밍 + 공기 맑은 산바람 */
  PetAudio.prototype._gondolaVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 96;
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 144;
    var g2 = c.createGain(); g2.gain.value = 0.18;
    o1.connect(out); o2.connect(g2); g2.connect(out);
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.5;
    var wind = null;
    if (this.noiseBuf) {
      wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
      var wg = c.createGain(); wg.gain.value = 0.55;
      wind.connect(bp); bp.connect(wg); wg.connect(out);
      try { wind.start(); } catch (e) {}
    }
    out.connect(this.master);
    try { o1.start(); o2.start(); } catch (e) {}
    return { kind: 'gondola', gain: out, o1: o1, o2: o2, bp: bp, f0: 96, pan: null };
  };

  /** 🛕 수덕사 — 은은한 산사 바람 + 낮은 공명(범종·풍경은 tick 이 가끔 울린다) */
  PetAudio.prototype._templeVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.45;
    var wind = null;
    if (this.noiseBuf) {
      wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
      var wg = c.createGain(); wg.gain.value = 0.5;
      wind.connect(bp); bp.connect(wg); wg.connect(out);
      try { wind.start(); } catch (e) {}
    }
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 146.8;
    var og = c.createGain(); og.gain.value = 0.08;
    o.connect(og); og.connect(out);
    out.connect(this.master);
    try { o.start(); } catch (e) {}
    return { kind: 'sudeoksa', gain: out, o: o, bp: bp, pan: null };
  };

  /** 🛸 우주 마을 — 고요한 저주파 궤도 앰비언트(55·82.5·110.4Hz) + 천천히 반짝이는 shimmer */
  PetAudio.prototype._spaceVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
    var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.5;
    var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 110.4;
    var g1 = c.createGain(); g1.gain.value = 0.5;
    var g2 = c.createGain(); g2.gain.value = 0.22;
    var g3 = c.createGain(); g3.gain.value = 0.10;
    o1.connect(g1); g1.connect(out);
    o2.connect(g2); g2.connect(out);
    o3.connect(g3); g3.connect(out);
    var sh = c.createOscillator(); sh.type = 'sine'; sh.frequency.value = 1320;
    var shg = c.createGain(); shg.gain.value = 0.02;
    var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.13;
    var lg = c.createGain(); lg.gain.value = 0.012;
    try { lfo.connect(lg); lg.connect(shg.gain); } catch (e) {}
    sh.connect(shg); shg.connect(out);
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.4;
    var wind = null;
    if (this.noiseBuf) {
      wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
      var wg = c.createGain(); wg.gain.value = 0.22;
      wind.connect(bp); bp.connect(wg); wg.connect(out);
      try { wind.start(); } catch (e) {}
    }
    out.connect(this.master);
    try { o1.start(); o2.start(); o3.start(); sh.start(); lfo.start(); } catch (e) {}
    return { kind: 'space', gain: out, bp: bp, pan: null };
  };

  /** 🌊 윤슬호 — 아주 은은한 잔물결 바람(대역 노이즈를 천천히 흔들어 물결) */
  PetAudio.prototype._lakeVoice = function () {
    var c = this.ctx;
    var out = c.createGain();
    out.gain.value = 0;
    var bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.45;
    var wind = null;
    if (this.noiseBuf) {
      wind = c.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
      var wg = c.createGain(); wg.gain.value = 1.0;
      wind.connect(bp); bp.connect(wg); wg.connect(out);
      try { wind.start(); } catch (e) {}
    }
    out.connect(this.master);
    return { kind: 'lake', gain: out, bp: bp, pan: null };
  };

  PetAudio.prototype._voice = function (key, kind, cut) {
    if (this.voices[key]) return this.voices[key];
    if (kind === 'kart' || kind === 'bumper') this.voices[key] = this._engine(kind);
    else if (kind === 'coaster') this.voices[key] = this._wind(1100);
    else if (kind === 'cruise') this.voices[key] = this._wind(320);
    else if (kind === 'viking') this.voices[key] = this._swing();
    else if (kind === 'loop') this.voices[key] = this._loopVoice();
    else if (kind === 'bus') this.voices[key] = this._busVoice();
    else if (kind === 'plane') this.voices[key] = this._planeVoice();
    else if (kind === 'rocket') this.voices[key] = this._rocketVoice();
    else if (kind === 'gondola') this.voices[key] = this._gondolaVoice();
    else if (kind === 'sudeoksa') this.voices[key] = this._templeVoice();
    else if (kind === 'space') this.voices[key] = this._spaceVoice();
    else if (kind === 'lake') this.voices[key] = this._lakeVoice();
    else if (kind === 'heli') this.voices[key] = this._heliVoice();
    else this.voices[key] = this._wind(cut || 900);
    this.voices[key].kind = kind;
    return this.voices[key];
  };

  /** 멀어진 소리는 끈다(오실레이터는 살려 두고 게인만 0 — 다시 켜도 끊김이 없다). */
  PetAudio.prototype._shutVoices = function () {
    var t = this.ctx ? this.ctx.currentTime : 0;
    for (var k in this.voices) {
      if (!this.voices.hasOwnProperty(k)) continue;
      var v = this.voices[k];
      try { v.gain.gain.setTargetAtTime(0, t, 0.05); } catch (e) {}
    }
  };

  /** 한 번짜리 소리 — 연결부(팬)까지 붙여 준다. 6초 뒤 연결을 끊어 노드가 쌓이지 않게. */
  PetAudio.prototype._once = function (pan, build) {
    if (!this.ready || !this.enabled) return null;
    var c = this.ctx;
    var p = this._panner(pan);
    var dest = p || this.master;
    var g = c.createGain();
    g.connect(dest);
    this.oneshots++;
    try { build(g); } catch (e) {}
    // 24시간 켜 두는 앱이다 — 끝난 소리의 노드를 붙들고 있지 않는다.
    var self = this;
    setTimeout(function () {
      try { g.disconnect(); } catch (e) {}
      if (p) { try { p.disconnect(); } catch (e) {} }
      if (self && self.oneshots > 0) self.oneshots--;
    }, 6000);
    return g;
  };

  /** 범퍼카 충돌 — 짧은 금속 '탁' + 고무 '퍽' */
  PetAudio.prototype.hit = function (x, y, z, force) {
    if (!this.ready || !this.enabled || this.suspended) return;
    var cam = this.cam || { x: 0, y: 0, z: 0 };
    var d = Math.hypot((x || 0) - cam.x, (z || 0) - cam.z);
    var gain = spatialGain(d, 14, 120) * (force === undefined ? 0.9 : force);
    if (gain < 0.004) return;
    var pan = panFor(cam, { x: x, z: z }, this.right);
    var c = this.ctx, t = c.currentTime;
    this._once(pan, function (out) {
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.5 * gain, t + 0.008);
      out.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
      if (this.noiseBuf) {
        var n = c.createBufferSource();
        n.buffer = this.noiseBuf;
        var bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400;
        bp.Q.value = 1.1;
        n.connect(bp); bp.connect(out);
        n.start(t); n.stop(t + 0.2);
      }
      var o = c.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
      var og = c.createGain();
      og.gain.setValueAtTime(0.28, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(og); og.connect(out);
      o.start(t); o.stop(t + 0.16);
    }.bind(this));
    return gain;
  };

  /** 로봇 감정 — 짧은 MIDI 음계 '띠링' (E6·G6·C7) */
  PetAudio.prototype.bell = function (x, y, z, root) {
    if (!this.ready || !this.enabled || this.suspended) return;
    var cam = this.cam || { x: 0, y: 0, z: 0 };
    var d = Math.hypot((x || 0) - cam.x, (z || 0) - cam.z);
    var gain = spatialGain(d, 12, 110) * 0.3;
    if (gain < 0.004) return;
    var pan = panFor(cam, { x: x, z: z }, this.right);
    var c = this.ctx, t = c.currentTime;
    var notes = root === 'low' ? [72, 76, 79] : [88, 91, 96];
    this._once(pan, function (out) {
      out.gain.value = gain;
      for (var i = 0; i < notes.length; i++) {
        var o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = hz(notes[i]);
        var g = c.createGain();
        var t0 = t + i * 0.09;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.5, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.5);
        o.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + 0.55);
      }
    }.bind(this));
    return gain;
  };

  /** 시상식 — 팡파르(C5 E5 G5 C6, 두 마디) */
  PetAudio.prototype.fanfare = function (x, y, z) {
    if (!this.ready || !this.enabled || this.suspended) return;
    var cam = this.cam || { x: 0, y: 0, z: 0 };
    var d = Math.hypot((x || 0) - cam.x, (z || 0) - cam.z);
    var gain = spatialGain(d, 20, 200) * 0.55;
    if (gain < 0.004) return;
    var pan = panFor(cam, { x: x, z: z }, this.right);
    var c = this.ctx, t = c.currentTime;
    var seq = [[72, 0.00, 0.16], [76, 0.16, 0.16], [79, 0.32, 0.16], [84, 0.48, 0.42],
      [79, 0.95, 0.14], [84, 1.09, 0.55]];
    this._once(pan, function (out) {
      out.gain.value = gain;
      for (var i = 0; i < seq.length; i++) {
        var n = seq[i];
        var t0 = t + n[1], dur = n[2];
        var o = c.createOscillator();
        o.type = 'triangle';
        o.frequency.value = hz(n[0]);
        var o2 = c.createOscillator();
        o2.type = 'sine';
        o2.frequency.value = hz(n[0] + 12);
        var g = c.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.42, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur + 0.25);
        var g2 = c.createGain();
        g2.gain.value = 0.3;
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + dur + 0.3);
        o2.start(t0); o2.stop(t0 + dur + 0.3);
      }
    }.bind(this));
    return gain;
  };

  /** 유람선 뱃고동 — 낮은 세 음 화음(110·138.6·164.8Hz). */
  PetAudio.prototype.horn = function (x, z, gain) {
    if (!this.ready || !this.enabled || this.suspended) return;
    var c = this.ctx, t = c.currentTime;
    var pan = panFor(this.cam || { x: 0, z: 0 }, { x: x, z: z }, this.right);
    var notes = [45, 49, 52];
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      for (var i = 0; i < notes.length; i++) {
        var o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = hz(notes[i]);
        var o2 = c.createOscillator();
        o2.type = 'triangle';
        o2.frequency.value = hz(notes[i]) * 2.002;
        var g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.34, t + 0.55);
        g.gain.setValueAtTime(0.34, t + 2.0);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 3.4);
        var g2 = c.createGain();
        g2.gain.value = 0.25;
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
        o.start(t); o.stop(t + 3.5);
        o2.start(t); o2.stop(t + 3.5);
      }
    }.bind(this));
  };

  /** 레일 이음매 — 짧은 '따각' */
  PetAudio.prototype.rail = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || gain < 0.004) return;
    var c = this.ctx, t = c.currentTime;
    this._once(pan, function (out) {
      out.gain.value = gain * 0.5;
      var o = c.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(1500, t);
      o.frequency.exponentialRampToValueAtTime(700, t + 0.05);
      var g = c.createGain();
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.09);
    }.bind(this));
  };

  // ── v5.9.12 — 새 시설 한 번짜리 소리(철커덕·차임·경적·제동·비프·분리·캐치·범종·풍경) ─────

  /** 🚆 철길 이음매 '철커덕-철커덕' — 낮은 쿵 + 금속 딸깍 두 번(0.115초 간격). */
  PetAudio.prototype.clackPair = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime, self = this;
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      for (var k = 0; k < 2; k++) {
        var t0 = t + k * 0.115, v = k ? 0.72 : 1.0;
        var o = c.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(190, t0);
        o.frequency.exponentialRampToValueAtTime(72, t0 + 0.05);
        var og = c.createGain();
        og.gain.setValueAtTime(0.5 * v, t0);
        og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
        o.connect(og); og.connect(out);
        o.start(t0); o.stop(t0 + 0.11);
        if (self.noiseBuf) {
          var n = c.createBufferSource();
          n.buffer = self.noiseBuf;
          var bp = c.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 1.2;
          var ng = c.createGain();
          ng.gain.setValueAtTime(0.4 * v, t0);
          ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
          n.connect(bp); bp.connect(ng); ng.connect(out);
          n.start(t0); n.stop(t0 + 0.07);
        }
      }
    });
  };

  /** 🚆 역 출발 차임 — 밝은 4음 아르페지오(E5 G5 C6 E6). */
  PetAudio.prototype.trainChime = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime;
    var notes = [76, 79, 84, 88];
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      for (var i = 0; i < notes.length; i++) {
        var t0 = t + i * 0.15;
        var o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(notes[i]);
        var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz(notes[i] + 12);
        var g = c.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.42, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.7);
        var g2 = c.createGain(); g2.gain.value = 0.25;
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + 0.75); o2.start(t0); o2.stop(t0 + 0.75);
      }
    });
  };

  /** 🚆 열차 경적 — 부드러운 두 음 화음(311·370Hz), 1.2초. */
  PetAudio.prototype.trainHorn = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime;
    var f = [311.1, 370.0];
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.6;
      lp.connect(out);
      for (var i = 0; i < f.length; i++) {
        for (var k = 0; k < 2; k++) {
          var o = c.createOscillator();
          o.type = k ? 'triangle' : 'sawtooth';
          o.frequency.value = f[i] * (k ? 1.004 : 1);
          var g = c.createGain();
          g.gain.value = k ? 0.3 : 0.22;
          o.connect(g); g.connect(lp);
          o.start(t); o.stop(t + 1.35);
        }
      }
      lp.gain.setValueAtTime(0, t);
      lp.gain.linearRampToValueAtTime(0.55, t + 0.09);
      lp.gain.setValueAtTime(0.55, t + 0.78);
      lp.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    });
  };

  /** 🚆🚌 공기제동 '쉬이익' — 높은 대역 노이즈가 빠르게 식는다. */
  PetAudio.prototype.airBrake = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004) || !this.noiseBuf) return;
    var c = this.ctx, t = c.currentTime, nb = this.noiseBuf;
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      var n = c.createBufferSource();
      n.buffer = nb;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(3600, t);
      bp.frequency.exponentialRampToValueAtTime(1700, t + 0.55);
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.75);
      n.connect(bp); bp.connect(g); g.connect(out);
      n.start(t); n.stop(t + 0.85);
    });
  };

  /** 🚀 카운트다운 비프 — 짧고 또렷한 880Hz. */
  PetAudio.prototype.rocketBeep = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime;
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      var o = c.createOscillator(); o.type = 'square'; o.frequency.value = 880;
      var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 1760;
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.006);
      g.gain.setValueAtTime(0.5, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
      var g2 = c.createGain(); g2.gain.value = 0.2;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.18); o2.start(t); o2.stop(t + 0.18);
    });
  };

  /** 🚀 2단 분리·착륙 쿵 — 낮은 서브베이스 '둥' + 짧은 노이즈 퍼프. */
  PetAudio.prototype.stageThud = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime, nb = this.noiseBuf;
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      var o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(74, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.32);
      var g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.75, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.45);
      if (nb) {
        var n = c.createBufferSource(); n.buffer = nb;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 0.7;
        var ng = c.createGain();
        ng.gain.setValueAtTime(0.5, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        n.connect(lp); lp.connect(ng); ng.connect(out);
        n.start(t); n.stop(t + 0.35);
      }
    });
  };

  /** 🚀 메카질라 젓가락 캐치 '챙—캉' — 금속 공명 클랭크. */
  PetAudio.prototype.catchClank = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime, nb = this.noiseBuf;
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      var fs = [520, 1330, 2180];
      for (var i = 0; i < fs.length; i++) {
        var o = c.createOscillator();
        o.type = i ? 'square' : 'triangle';
        o.frequency.setValueAtTime(fs[i], t);
        o.frequency.exponentialRampToValueAtTime(fs[i] * 0.86, t + 0.14);
        var g = c.createGain();
        g.gain.setValueAtTime(i ? 0.16 : 0.4, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22 - i * 0.03);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + 0.25);
      }
      if (nb) {
        var n = c.createBufferSource(); n.buffer = nb;
        var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.4;
        var ng = c.createGain(); ng.gain.setValueAtTime(0.5, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        n.connect(bp); bp.connect(ng); ng.connect(out);
        n.start(t); n.stop(t + 0.16);
      }
    });
  };

  /** 🛕 수덕사 범종 — 낮고 따뜻한 비화성 배음이 길게(약 4.5초) 울려 퍼진다. */
  PetAudio.prototype.templeBell = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime;
    var parts = [[110, 0.55, 4.6], [220.8, 0.30, 3.6], [293.6, 0.18, 2.8], [415.5, 0.12, 2.0], [592.0, 0.07, 1.4]];
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = p[0];
        var g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(p[1], t + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0006, t + p[2]);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + p[2] + 0.05);
      }
    });
  };

  /** 🛕 수덕사 풍경 — 처마 밑 은은한 고음 풍경 소리(작고 맑게). */
  PetAudio.prototype.windChime = function (gain, pan) {
    if (!this.ready || !this.enabled || this.suspended || !(gain > 0.004)) return;
    var c = this.ctx, t = c.currentTime;
    var notes = [1760, 2093, 2637, 2349, 3136];
    this._once(pan, function (out) {
      out.gain.value = Math.min(1, gain);
      for (var i = 0; i < 3 + ((Math.random() * 3) | 0); i++) {
        var n = notes[(Math.random() * notes.length) | 0];
        var t0 = t + Math.random() * 0.55;
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = n;
        var g = c.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.2, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0006, t0 + 1.1 + Math.random() * 0.4);
        o.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + 1.6);
      }
    });
  };

  // ---------------------------------------------------------------- 매 프레임

  /**
   * 카메라 위치와 소리 발생원 목록으로 모든 소리의 크기·좌우를 다시 잡는다.
   * sources[i] = { id, kind, x, y, z, speed, mps, moving, swing, throttle, tau, ride }
   *   kind: kart|bumper|coaster|cruise|viking (기존) + loop|bus|plane|rocket|gondola|sudeoksa|space|lake (v5.9.12) + heli (v5.9.15)
   *   ride: true 면 1인칭 탑승 중 — 거리 감쇠 없이 또렷하게(중앙) 들린다.
   * right      = 카메라 오른쪽 벡터 { x, z } (pan 계산용)
   */
  PetAudio.prototype.tick = function (dt, cam, sources, right) {
    this.cam = cam || this.cam || { x: 0, y: 0, z: 0 };
    this.right = right || this.right || { x: 1, z: 0 };
    if (!this.ready) return null;
    if (!this.enabled || this.suspended) { this.lastPlan = []; return this.lastPlan; }
    var c = this.ctx;
    var t = c.currentTime;
    var plan = [];
    var used = {};

    // 가까운 소리부터 — 엔진 소리는 최대 8개만(그 이상은 겹쳐도 들리지 않는다).
    var list = (sources || []).map(function (s) {
      var d = Math.hypot((s.x || 0) - this.cam.x, (s.z || 0) - this.cam.z);
      return { s: s, d: d };
    }.bind(this)).sort(function (a, b) { return a.d - b.d; });

    var engines = 0;
    for (var i = 0; i < list.length; i++) {
      var s = list[i].s, d = list[i].d;
      var kind = s.kind || 'wind';
      var K = KIND[kind] || KIND.wind;
      var isEngine = (kind === 'kart' || kind === 'bumper');
      if (isEngine && engines >= 8) continue;
      if (!s.ride && d > K.gate) continue;
      if (isEngine) engines++;
      var key = (s.id || kind) + ':' + kind;
      used[key] = 1;
      var v = this._voice(key, kind);
      var speed = s.speed === undefined ? 0.6 : s.speed;
      var spd;
      if (kind === 'loop') spd = 0.24 + 0.86 * speed;
      else if (kind === 'bus') spd = 0.32 + 0.75 * speed;
      else if (kind === 'plane') spd = 0.26 + 0.86 * speed;
      else if (kind === 'heli') spd = 0.30 + 0.78 * speed;
      else if (kind === 'rocket') spd = 0.08 + 0.95 * speed;      // speed = 추력(throttle)
      else if (kind === 'gondola') spd = 0.45 + 0.55 * speed;
      else if (kind === 'lake') spd = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(this.now * 0.9));
      else if (kind === 'kart') spd = 0.35 + 0.9 * speed;
      else if (kind === 'bumper') spd = 0.5 + 0.7 * speed;
      else if (kind === 'coaster') spd = 0.25 + 1.0 * speed;
      else if (kind === 'cruise') spd = 0.8 + 0.2 * (s.moving ? 1 : 0);
      else if (kind === 'viking') spd = 0.3 + 0.9 * (s.swing === undefined ? 0 : s.swing);
      else spd = 1;

      var g;
      if (s.ride) {
        // 1인칭 탑승 — 거리 감쇠 없이 꽉 찬 소리
        var rideSpd = (kind === 'rocket') ? (0.25 + 0.75 * speed)
          : (kind === 'space' || kind === 'sudeoksa' || kind === 'lake') ? 0.8
          : Math.min(1, 0.3 + 0.7 * speed);
        g = K.base * (0.62 + 0.48 * rideSpd);
      } else {
        g = spatialGain(d, K.ref, K.maxD) * K.base * spd;
      }
      if (g < 0.0025) g = 0;
      var pan = s.ride ? 0 : panFor(this.cam, s, this.right);

      try {
        var au = v.gain.gain;
        au.setTargetAtTime(g, t, 0.09);
        if (v.o1 && (kind === 'kart' || kind === 'bumper')) {
          var f = v.f0 * (kind === 'bumper' ? 0.75 : 0.8) + v.f0 * 1.15 * speed;
          v.o1.frequency.setTargetAtTime(f, t, 0.12);
          v.o2.frequency.setTargetAtTime(f * 1.5, t, 0.12);
          v.lp.frequency.setTargetAtTime((kind === 'bumper' ? 200 : 430) + 520 * speed, t, 0.15);
        } else if (kind === 'loop' && v.o1) {
          var fl = 62 + 78 * speed;
          v.o1.frequency.setTargetAtTime(fl, t, 0.15);
          v.o2.frequency.setTargetAtTime(fl * 2, t, 0.15);
          v.lp.frequency.setTargetAtTime(260 + 780 * speed, t, 0.15);
          if (v.bp) v.bp.frequency.setTargetAtTime(520 + 900 * speed, t, 0.15);
        } else if (kind === 'bus' && v.o1) {
          var fb = 38 + 42 * speed;
          v.o1.frequency.setTargetAtTime(fb, t, 0.15);
          v.o2.frequency.setTargetAtTime(fb * 1.5, t, 0.15);
          v.lp.frequency.setTargetAtTime(170 + 380 * speed, t, 0.15);
        } else if (kind === 'heli' && v.o1) {
          var fhe = 24 + 12 * speed;                 // 로터 회전수 — 저음 주파수
          v.o1.frequency.setTargetAtTime(fhe, t, 0.2);
          v.o2.frequency.setTargetAtTime(fhe * 1.5, t, 0.2);
          v.lp.frequency.setTargetAtTime(220 + 240 * speed, t, 0.2);
          if (v.lfo) v.lfo.frequency.setTargetAtTime(6.5 + 6.5 * speed, t, 0.2);
          if (v.o3) v.o3.frequency.setTargetAtTime(620 + 520 * speed, t, 0.2);
          if (v.bp) v.bp.frequency.setTargetAtTime(250 + 340 * speed, t, 0.2);
        } else if (kind === 'plane' && v.o1) {
          var fp = 58 + 104 * speed;
          v.o1.frequency.setTargetAtTime(fp, t, 0.2);
          v.o2.frequency.setTargetAtTime(fp * 1.012 + 1.2, t, 0.2);
          v.lp.frequency.setTargetAtTime(520 + 1500 * speed, t, 0.2);
          if (v.o3) v.o3.frequency.setTargetAtTime(760 + 1100 * speed, t, 0.2);
          if (v.bp) v.bp.frequency.setTargetAtTime(620 + 1400 * speed, t, 0.2);
        } else if (kind === 'rocket' && v.o1) {
          var fr = 29 + 22 * speed;
          v.o1.frequency.setTargetAtTime(fr, t, 0.12);
          v.o2.frequency.setTargetAtTime(fr * 1.5, t, 0.12);
          v.lp.frequency.setTargetAtTime(90 + 300 * speed, t, 0.12);
          if (v.bp) v.bp.frequency.setTargetAtTime(140 + 420 * speed, t, 0.12);
        } else if (kind === 'gondola' && v.o1) {
          var fg = 94 + 8 * Math.sin(this.now * 0.7) + 14 * speed;
          v.o1.frequency.setTargetAtTime(fg, t, 0.2);
          v.o2.frequency.setTargetAtTime(fg * 1.5, t, 0.2);
          if (v.bp) v.bp.frequency.setTargetAtTime(900 + 500 * speed, t, 0.2);
        } else if (kind === 'sudeoksa' && v.bp) {
          v.bp.frequency.setTargetAtTime(380 + 140 * Math.sin(this.now * 0.21), t, 0.4);
        } else if (kind === 'lake' && v.bp) {
          v.bp.frequency.setTargetAtTime(480 + 220 * (0.5 + 0.5 * Math.sin(this.now * 0.8)), t, 0.5);
        } else if (v.bp && kind === 'coaster') {
          v.bp.frequency.setTargetAtTime(700 + 900 * speed, t, 0.15);
        }
        if (v.o && kind === 'viking') v.o.frequency.setTargetAtTime(70 + 26 * (s.swing || 0), t, 0.12);
        // 좌우 — 팬 노드가 있으면 연결을 옮긴다(없으면 그대로).
        if (v.panNode === undefined) {
          if (c.createStereoPanner) {
            v.panNode = c.createStereoPanner();
            try { v.gain.disconnect(); } catch (e) {}
            v.gain.connect(v.panNode);
            v.panNode.connect(this.master);
          } else {
            v.panNode = null;
          }
        }
        if (v.panNode) v.panNode.pan.setTargetAtTime(pan * 0.85, t, 0.1);
      } catch (e) {}

      // ── v5.9.12 — 발생원별 사건(정차·출발·카운트다운·범종 …) ──────────────────────
      var prox = s.ride ? 1 : spatialGain(d, K.ref, K.maxD);
      try { this._events(key, kind, s, dt, g, prox, speed, pan); } catch (e) {}

      plan.push({ id: s.id || kind, kind: kind, d: +d.toFixed(2), gain: +g.toFixed(4), pan: +pan.toFixed(2), ride: !!s.ride });
    }

    // 안 쓰는 소리는 게인만 내린다.
    for (var k in this.voices) {
      if (!this.voices.hasOwnProperty(k) || used[k]) continue;
      try { this.voices[k].gain.gain.setTargetAtTime(0, t, 0.12); } catch (e) {}
    }

    // 롤러코스터 레일 리듬 — 속도에 맞춰 '따각'
    for (var j = 0; j < plan.length; j++) {
      if (plan[j].kind !== 'coaster') continue;
      var sp = plan[j].gain / 0.42;
      if (sp < 0.02) break;
      this.railPhase += dt * (1.6 + 7.0 * Math.min(1, sp));
      if (this.railPhase >= 1) {
        this.railPhase = 0;
        this.rail(plan[j].gain * 1.4, plan[j].pan);
      }
    }

    // 유람선 뱃고동 — 18초에 한 번, 가까이 있을 때만.
    for (var m = 0; m < plan.length; m++) {
      if (plan[m].kind !== 'cruise') continue;
      this.nextHorn -= dt;
      if (this.nextHorn <= 0) {
        this.nextHorn = 18 + Math.random() * 6;
        if (plan[m].gain > 0.012) {
          var src = null;
          for (var q = 0; q < sources.length; q++) if ((sources[q].kind || '') === 'cruise') src = sources[q];
          if (src) this.horn(src.x, src.z, Math.min(1, plan[m].gain * 3.2));
        }
      }
    }

    this.now += dt;
    this.lastPlan = plan;
    return plan;
  };

  /** v5.9.12 — 발생원별 상태를 꺼내고(없으면 초기화) 사건을 울린다. */
  PetAudio.prototype._events = function (key, kind, s, dt, g, prox, speed, pan) {
    var st = this.events[key];
    if (!st) {
      st = this.events[key] = {
        ready: false, prevSpeed: speed, stopFor: 0,
        clack: (key.length % 7) / 7,
        nextHiss: 3 + (key.length % 5), nextBell: 1.5, nextChime: 1.0,
        prevTau: s.tau ? [s.tau[0] || 0, s.tau[1] || 0] : [0, 0]
      };
    }
    if (kind === 'loop') {
      var mps = s.mps !== undefined ? s.mps : speed * 19;
      if (st.ready) {
        if (prox > 0.004) {
          if (st.prevSpeed > 0.10 && speed <= 0.035) this.airBrake(Math.min(0.55, 0.12 + prox * 0.9), pan);
          if (st.prevSpeed <= 0.035 && speed > 0.08 && st.stopFor > 0.7) {
            var ev = Math.min(0.7, 0.16 + prox * 1.1);
            this.trainChime(ev, pan); this.trainHorn(ev * 0.8, pan);
          }
        }
      }
      if (speed <= 0.035) { st.stopFor += dt; st.clack = Math.min(st.clack, 0.92); }
      else {
        st.stopFor = 0;
        st.clack += dt * (mps / 16);
        if (st.clack >= 1) {
          st.clack -= Math.floor(st.clack);
          if (g > 0.008) this.clackPair(Math.min(0.65, 0.1 + g * 1.25), pan);
        }
      }
      st.prevSpeed = speed;
    } else if (kind === 'bus') {
      if (st.ready && prox > 0.004 && st.prevSpeed > 0.10 && speed <= 0.04) this.airBrake(Math.min(0.5, prox * 1.2), pan);
      st.nextHiss -= dt;
      if (st.nextHiss <= 0) {
        st.nextHiss = 11 + Math.random() * 9;
        if (g > 0.01) this.airBrake(Math.min(0.3, g * 1.0), pan);
      }
      st.prevSpeed = speed;
    } else if (kind === 'rocket' && s.tau) {
      if (st.ready) {
        for (var kk = 0; kk < 2; kk++) {
          var p0 = st.prevTau[kk], p1 = s.tau[kk] === undefined ? p0 : s.tau[kk];
          if (p1 > p0 && p1 - p0 < 100) {
            var bthr = [0.25, 0.95, 1.7];
            for (var bi = 0; bi < bthr.length; bi++) {
              if (p0 < bthr[bi] && p1 >= bthr[bi] && prox > 0.004)
                this.rocketBeep(s.ride ? 0.42 : Math.min(0.4, 0.1 + prox * 1.2), pan);
            }
            if (p0 < 22 && p1 >= 22 && prox > 0.01) this.stageThud(s.ride ? 0.5 : Math.min(0.5, prox * 1.4), pan);
            if (p0 < 46 && p1 >= 46 && prox > 0.02) this.catchClank(s.ride ? 0.4 : Math.min(0.45, prox * 1.4), pan);
            if (p0 < 113 && p1 >= 113 && prox > 0.01) this.stageThud(s.ride ? 0.34 : Math.min(0.34, prox * 0.9), pan);
          }
          st.prevTau[kk] = p1;
        }
      } else {
        st.prevTau[0] = s.tau[0] || 0; st.prevTau[1] = s.tau[1] || 0;
      }
    } else if (kind === 'sudeoksa') {
      st.nextBell -= dt;
      if (st.nextBell <= 0) {
        st.nextBell = (prox > 0.05 ? 8 + Math.random() * 6 : 2.5 + Math.random() * 2);
        if (prox > 0.02) this.templeBell(Math.min(0.5, 0.1 + prox * 1.15), pan);
      }
      st.nextChime -= dt;
      if (st.nextChime <= 0) {
        st.nextChime = 2.2 + Math.random() * 3.2;
        if (prox > 0.03) this.windChime(Math.min(0.36, 0.06 + prox * 0.8), pan);
      }
    }
    st.ready = true;
  };

  /** 검사용 — 소리를 내지 않고 계획만 계산한다. */
  PetAudio.prototype.debugPlan = function (cam, sources, right) {
    var self = this;
    return (sources || []).map(function (s) {
      var d = Math.hypot((s.x || 0) - cam.x, (s.z || 0) - cam.z);
      return {
        id: s.id || s.kind, kind: s.kind, d: +d.toFixed(2),
        gain: +spatialGain(d, 18, 170).toFixed(4),
        pan: +panFor(cam, s, right || { x: 1, z: 0 }).toFixed(2)
      };
    });
  };

  PetAudio.prototype.state = function () {
    return {
      ready: this.ready, enabled: this.enabled, suspended: this.suspended,
      ctxState: this.ctx ? this.ctx.state : 'none',
      voices: Object.keys(this.voices).length, oneshots: this.oneshots,
      sources: this.lastPlan.length, events: Object.keys(this.events).length
    };
  };

  PetAudio.spatialGain = spatialGain;
  PetAudio.panFor = panFor;
  PetAudio.hz = hz;
  PetAudio.KIND = KIND;
  window.PetAudio = PetAudio;
})();
