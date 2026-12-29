// v5.9.15 — PetAudio 스모크 테스트 (외부 의존성 0)
//
//   node tools/audio-smoke.cjs
//
//  가짜 AudioContext(mock)로 assets/audio.js 를 그대로 실행해
//    · 기존 5종(kart·bumper·coaster·cruise·viking) + 새 시설 8종(loop·bus·plane·rocket·gondola·sudeoksa·space·lake) + v5.9.15 heli
//    · 모든 한 번짜리 소리(clackPair·trainChime·trainHorn·airBrake·rocketBeep·stageThud·catchClank·templeBell·windChime)
//    · 발생원별 사건(정차→출발 차임/경적·도착 제동음·카운트다운 비프·분리 쿵·캐치·범종/풍경)
//    · 1인칭 탑승 ride 부스트·거리 감쇠·음소거/일시정지
//  에서 예외 0, 계획(plan) 누락 0 인지 검증한다. 소리는 실제로 나지 않는다.
//
//  Node 가 없는 환경(이 작업 컨테이너)에서는 __AUDIO_SRC__ 를 넘겨 V8(py_mini_racer)에서
//  같은 파일을 그대로 돌려 __SMOKE_RESULT__ 를 돌려받는다(코드는 이 파일 하나).
'use strict';

(function () {
  var IS_NODE = (typeof require === 'function' && typeof module !== 'undefined' && module.exports && typeof __dirname === 'string');
  var AUDIO_SRC;
  if (IS_NODE) {
    var fs = require('fs');
    var path = require('path');
    AUDIO_SRC = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'audio.js'), 'utf8');
  } else {
    AUDIO_SRC = __AUDIO_SRC__;
  }

  // ---------------------------------------------------------------- 미니 assert
  function fail(msg) { throw new Error(msg || 'assertion failed'); }
  function assert(cond, msg) { if (!cond) fail(msg); }
  assert.ok = assert;
  assert.strictEqual = function (a, b, msg) { if (a !== b) fail((msg || 'strictEqual') + ': ' + String(a) + ' !== ' + String(b)); };
  assert.deepStrictEqual = function (a, b, msg) {
    if (JSON.stringify(a) !== JSON.stringify(b)) fail((msg || 'deepStrictEqual') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b));
  };

  // ---------------------------------------------------------------- 가짜 WebAudio
  var stats = mkStats();
  function mkStats() { return { nodes: 0, starts: 0, stops: 0, connects: 0 }; }

  function Param(v) { this.value = v === undefined ? 0 : v; this.calls = 0; }
  Param.prototype._num = function (v) {
    if (typeof v !== 'number' || !isFinite(v)) throw new Error('AudioParam bad value ' + v);
    return v;
  };
  Param.prototype.setValueAtTime = function (v) { this._num(v); this.value = v; this.calls++; return this; };
  Param.prototype.linearRampToValueAtTime = function (v) { this._num(v); this.value = v; this.calls++; return this; };
  Param.prototype.exponentialRampToValueAtTime = function (v) { this._num(v); if (v <= 0) throw new Error('exp ramp to <=0'); this.value = v; this.calls++; return this; };
  Param.prototype.setTargetAtTime = function (v) { this._num(v); this.value = v; this.calls++; return this; };
  Param.prototype.cancelScheduledValues = function () { this.calls++; return this; };

  function Node(ctx) { this.ctx = ctx; this.outs = []; ctx._st.nodes++; }
  Node.prototype.connect = function (dest) {
    if (!dest) throw new Error('connect(undefined)');
    this.outs.push(dest); this.ctx._st.connects++; return dest;
  };
  Node.prototype.disconnect = function () { this.outs.length = 0; };

  function Gain(c) { Node.call(this, c); this.gain = new Param(1); }
  Gain.prototype = Object.create(Node.prototype);
  function Osc(c) { Node.call(this, c); this.type = 'sine'; this.frequency = new Param(440); this.detune = new Param(0); }
  Osc.prototype = Object.create(Node.prototype);
  Osc.prototype.start = function () { this.ctx._st.starts++; };
  Osc.prototype.stop = function () { this.ctx._st.stops++; };
  function Filter(c) { Node.call(this, c); this.type = 'lowpass'; this.frequency = new Param(350); this.Q = new Param(1); }
  Filter.prototype = Object.create(Node.prototype);
  function BufSrc(c) { Node.call(this, c); this.buffer = null; this.loop = false; }
  BufSrc.prototype = Object.create(Node.prototype);
  BufSrc.prototype.start = function () { this.ctx._st.starts++; };
  BufSrc.prototype.stop = function () { this.ctx._st.stops++; };
  function Panner(c) { Node.call(this, c); this.pan = new Param(0); }
  Panner.prototype = Object.create(Node.prototype);
  function Comp(c) { Node.call(this, c); }
  Comp.prototype = Object.create(Node.prototype);
  function Buf(ch, len, sr) {
    this.numberOfChannels = ch; this.length = len; this.sampleRate = sr; this.ch = [];
    for (var i = 0; i < ch; i++) this.ch.push(new Float32Array(len));
  }
  Buf.prototype.getChannelData = function (i) { return this.ch[i]; };

  function MockCtx(opts) {
    opts = opts || {};
    this._st = stats; this.currentTime = 0; this.sampleRate = opts.sampleRate || 48000;
    this.state = 'running'; this.destination = new Node(this);
    if (opts.noPanner) this.createStereoPanner = undefined;
    if (opts.noBuffer) this.createBuffer = undefined;
    if (opts.noCompressor) this.createDynamicsCompressor = undefined;
  }
  MockCtx.prototype.createGain = function () { return new Gain(this); };
  MockCtx.prototype.createOscillator = function () { return new Osc(this); };
  MockCtx.prototype.createBiquadFilter = function () { return new Filter(this); };
  MockCtx.prototype.createBufferSource = function () { return new BufSrc(this); };
  MockCtx.prototype.createStereoPanner = function () { return new Panner(this); };
  MockCtx.prototype.createDynamicsCompressor = function () { return new Comp(this); };
  MockCtx.prototype.createBuffer = function (ch, len, sr) { return new Buf(ch, len, sr); };
  MockCtx.prototype.resume = function () { this.state = 'running'; };
  MockCtx.prototype.suspend = function () { this.state = 'suspended'; };

  var pendingTimers = [];
  var audioFactory = new Function('window', 'setTimeout', 'clearTimeout', 'console', AUDIO_SRC + '\n//# sourceURL=audio.js');
  function loadPetAudio(ctxOpts) {
    var win = {};
    if (!ctxOpts || !ctxOpts.noGlobal) win.AudioContext = MockCtx;
    var fakeSetTimeout = function (fn, ms) { pendingTimers.push(ms); return pendingTimers.length; };
    audioFactory(win, fakeSetTimeout, function () {}, { log: function () {} });
    var PetAudio = win.PetAudio;
    assert(typeof PetAudio === 'function', 'PetAudio export missing');
    return { PetAudio: PetAudio, window: win };
  }

  // ---------------------------------------------------------------- 실행
  var results = [];
  function ok(name, fn) {
    try { fn(); results.push({ name: name, pass: true }); }
    catch (e) { results.push({ name: name, pass: false, err: e && e.stack || String(e) }); }
  }

  var loaded = loadPetAudio();
  var PetAudio = loaded.PetAudio;
  assert(typeof PetAudio.spatialGain === 'function' && typeof PetAudio.panFor === 'function' && typeof PetAudio.hz === 'function');

  // 0) 순수 함수(기존 값 보존)
  ok('spatialGain/panFor/hz unchanged', function () {
    assert.strictEqual(PetAudio.spatialGain(0, 16, 170), 1);
    assert.strictEqual(PetAudio.spatialGain(170, 16, 170), 0);
    assert.strictEqual(PetAudio.spatialGain(-1, 16, 170), 0);
    assert(Math.abs(PetAudio.hz(69) - 440) < 1e-6);
    assert.strictEqual(PetAudio.panFor({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 1, z: 0 }), 1);
    assert.strictEqual(PetAudio.panFor({ x: 0, z: 0 }, { x: 0, z: 5 }, { x: 1, z: 0 }), 0);
  });

  // 1) 잠금 전 — unlock 전에는 아무 것도 만들지 않는다(모바일 자동재생 정책)
  ok('before unlock: silent and no context', function () {
    var a = new PetAudio();
    assert.strictEqual(a.ready, false);
    assert.strictEqual(a.tick(0.016, { x: 0, y: 0, z: 0 }, []), null);
    assert.strictEqual(a.unlock(), true);
    assert.strictEqual(a.ready, true);
    assert.strictEqual(a.state().ready, true);
  });

  // 2) 전체 소스 한 바퀴 — 모든 종류가 계획(plan)에 잡히고 음색(voice)이 만들어진다
  var ALL_KINDS = ['kart', 'bumper', 'coaster', 'cruise', 'viking', 'loop', 'bus', 'plane', 'rocket', 'gondola', 'sudeoksa', 'space', 'lake', 'heli'];
  var audio = new PetAudio({ context: new MockCtx() });
  var cam = { x: 0, y: 5, z: 0 };
  function baseSources() {
    return [
      { id: 'kart0', kind: 'kart', x: 6, y: 0, z: 0, speed: 0.8 },
      { id: 'bumper', kind: 'bumper', x: -6, z: 0, speed: 0.7 },
      { id: 'coaster', kind: 'coaster', x: 8, z: 3, speed: 0.6 },
      { id: 'cruise', kind: 'cruise', x: -8, z: 4, moving: 1 },
      { id: 'viking', kind: 'viking', x: 5, z: -5, swing: 0.8 },
      { id: 'loop0', kind: 'loop', x: 10, z: 2, speed: 0.9, mps: 17.1 },
      { id: 'bus0', kind: 'bus', x: -10, z: 2, speed: 0.8 },
      { id: 'plane0', kind: 'plane', x: 12, z: -6, speed: 0.9 },
      { id: 'rocket', kind: 'rocket', x: 14, z: 6, speed: 0.85, tau: [5.2, 65.2] },
      { id: 'gondola0', kind: 'gondola', x: -12, z: -4, speed: 0.7 },
      { id: 'sudeoksa', kind: 'sudeoksa', x: 0, z: 30, speed: 1 },
      { id: 'space', kind: 'space', x: 0, y: 1800, z: 0, speed: 1 },
      { id: 'lake', kind: 'lake', x: 0, z: 40, speed: 1 },
      { id: 'heli0', kind: 'heli', x: 16, z: 4, speed: 0.9 }
    ];
  }
  var firstPlan = [];
  ok('all 14 kinds: voices, plans, finite gains/pans', function () {
    stats = mkStats(); audio.ctx._st = stats;
    for (var f = 0; f < 5; f++) { audio.ctx.currentTime += 0.016; firstPlan = audio.tick(0.016, cam, baseSources(), { x: 1, z: 0 }); }
    var kinds = {};
    firstPlan.forEach(function (p) { kinds[p.kind] = 1; });
    ALL_KINDS.forEach(function (k) { assert(kinds[k], 'missing plan kind ' + k); });
    firstPlan.forEach(function (p) {
      assert(isFinite(p.gain) && p.gain >= 0, 'bad gain ' + p.kind + ' ' + p.gain);
      assert(isFinite(p.pan) && p.pan >= -1 && p.pan <= 1, 'bad pan ' + p.kind + ' ' + p.pan);
      assert(isFinite(p.d), 'bad d ' + p.kind);
    });
    var st = audio.state();
    assert(st.voices >= ALL_KINDS.length, 'voices ' + st.voices);
    assert(st.events >= ALL_KINDS.length, 'events ' + st.events);
    assert(stats.nodes > 40 && stats.starts > 20, 'expected WebAudio nodes to be built: ' + JSON.stringify(stats));
  });

  // 3) 1인칭 탑승 ride — 거리 감쇠 없이 꽉 찬 소리(가운데)
  ok('ride boost: full presence and centre pan', function () {
    var far = { id: 'planeRide', kind: 'plane', x: 5000, z: 5000, speed: 1, ride: true };
    var plan = [];
    for (var f = 0; f < 3; f++) { audio.ctx.currentTime += 0.016; plan = audio.tick(0.016, cam, [far], { x: 1, z: 0 }); }
    var p = null;
    plan.forEach(function (x) { if (x.kind === 'plane') p = x; });
    assert(p, 'ride source beyond gate must still be planned');
    assert.strictEqual(p.ride, true);
    assert.strictEqual(p.pan, 0);
    assert(p.gain > 0.55, 'ride gain should be full: ' + p.gain);
    var farOff = { id: 'planeFar', kind: 'plane', x: 600, z: 0, speed: 1 };
    var p2 = [];
    for (var f2 = 0; f2 < 2; f2++) { audio.ctx.currentTime += 0.016; p2 = audio.tick(0.016, cam, [farOff], { x: 1, z: 0 }); }
    assert(!p2.some(function (x) { return x.id === 'planeFar'; }), 'far plane beyond 560m must be silent');
  });

  // 4) 순환열차 — 철커덕 리듬 · 도착 공기제동 · 출발 차임/경적
  ok('loop: clack rhythm, air-brake on arrival, chime+horn on departure', function () {
    var lo = new PetAudio({ context: new MockCtx() });
    var c0 = { x: 0, y: 5, z: 0 };
    var src = function (speed) { return [{ id: 'loopX', kind: 'loop', x: 4, z: 0, speed: speed, mps: speed * 19 }]; };
    var before = lo.oneshots;
    for (var f = 0; f < 40; f++) { lo.ctx.currentTime += 0.1; lo.tick(0.1, c0, src(1), { x: 1, z: 0 }); }
    assert(lo.oneshots - before >= 2, 'rail clack pairs expected, got ' + (lo.oneshots - before));
    before = lo.oneshots;
    lo.tick(0.1, c0, src(0.02), { x: 1, z: 0 });
    assert(lo.oneshots > before, 'air-brake hiss expected on arrival');
    for (var s2 = 0; s2 < 9; s2++) lo.tick(0.1, c0, src(0.02), { x: 1, z: 0 });
    before = lo.oneshots;
    lo.tick(0.1, c0, src(0.5), { x: 1, z: 0 });
    assert(lo.oneshots - before >= 2, 'departure chime + horn expected, got ' + (lo.oneshots - before));
  });

  // 5) 버스 — 공압 브레이크 히스(주기적) + 정차 시 제동
  ok('bus: pneumatic air-brake hiss fires', function () {
    var bu = new PetAudio({ context: new MockCtx() });
    var c0 = { x: 0, y: 4, z: 0 };
    var before = bu.oneshots;
    for (var f = 0; f < 250; f++) {
      bu.ctx.currentTime += 0.1;
      bu.tick(0.1, c0, [{ id: 'busX', kind: 'bus', x: 5, z: 0, speed: 0.8 }], { x: 1, z: 0 });
    }
    assert(bu.oneshots > before, 'bus air-brake hiss expected within ~25s');
    before = bu.oneshots;
    bu.tick(0.1, c0, [{ id: 'busX', kind: 'bus', x: 5, z: 0, speed: 0.0 }], { x: 1, z: 0 });
    assert(bu.oneshots > before, 'bus air-brake on stop expected');
  });

  // 6) 스타쉽 — 카운트다운 비프 3회 · 2단 분리 쿵 · 젓가락 캐치 · 착륙 쿵
  ok('rocket: countdown beeps, stage thud, catch clank, landing thud', function () {
    var ro = new PetAudio({ context: new MockCtx() });
    var c0 = { x: 0, y: 5, z: 0 };
    var at = function (tau) { return [{ id: 'rocketX', kind: 'rocket', x: 30, z: 0, speed: 0.4, tau: [tau, (tau + 60) % 120] }]; };
    var before = ro.oneshots;
    for (var tau = 0.0; tau <= 2.05; tau += 0.1) { ro.ctx.currentTime += 0.05; ro.tick(0.05, c0, at(tau), { x: 1, z: 0 }); }
    var beeps = ro.oneshots - before;
    assert(beeps >= 3, '3 countdown beeps expected, got ' + beeps);
    before = ro.oneshots; ro.tick(0.05, c0, at(22.2), { x: 1, z: 0 }); assert(ro.oneshots > before, 'stage separation thud expected');
    before = ro.oneshots; ro.tick(0.05, c0, at(46.2), { x: 1, z: 0 }); assert(ro.oneshots > before, 'catch clank expected');
    before = ro.oneshots; ro.tick(0.05, c0, at(113.2), { x: 1, z: 0 }); assert(ro.oneshots > before, 'landing thud expected');
  });

  // 7) 수덕사 — 범종과 풍경이 가까이서 가끔 울린다
  ok('sudeoksa: temple bell + wind chime fire when near', function () {
    var su = new PetAudio({ context: new MockCtx() });
    var c0 = { x: 0, y: 5, z: 0 };
    var before = su.oneshots;
    for (var f = 0; f < 120; f++) {
      su.ctx.currentTime += 0.1;
      su.tick(0.1, c0, [{ id: 'sudeoksa', kind: 'sudeoksa', x: 6, z: 0, speed: 1 }], { x: 1, z: 0 });
    }
    assert(su.oneshots - before >= 2, 'bell + chime expected within 12s, got ' + (su.oneshots - before));
  });

  // 8) 우주 마을 — 고도가 높고 거주지 근처면 들리고, ride 면 꽉 차게
  ok('space: audible near habitat at altitude and full when riding', function () {
    var sp = new PetAudio({ context: new MockCtx() });
    var highCam = { x: 0, y: 1800, z: 0 };
    var plan = sp.tick(0.016, highCam, [{ id: 'space', kind: 'space', x: 250, y: 1800, z: 0, speed: 1 }], { x: 1, z: 0 });
    var p = null; plan.forEach(function (x) { if (x.kind === 'space') p = x; });
    assert(p && p.gain > 0.02, 'space ambient expected near habitat: ' + JSON.stringify(p));
    var planRide = sp.tick(0.016, highCam, [{ id: 'space', kind: 'space', x: 250, y: 1800, z: 0, speed: 1, ride: true }], { x: 1, z: 0 });
    var pr = null; planRide.forEach(function (x) { if (x.kind === 'space') pr = x; });
    assert(pr && pr.gain > 0.25 && pr.pan === 0, 'space ride should be full: ' + JSON.stringify(pr));
  });

  // 8-1) v5.9.15 — 🚁 관광 헬기: 로터 두두두두 펄스(LFO)·터빈 음색 + 1인칭 ride 부스트 + 거리 감쇠
  ok('heli: rotor pulse LFO + turbine voice, ride boost and distance gate', function () {
    var he = new PetAudio({ context: new MockCtx() });
    var c0 = { x: 0, y: 0, z: 0 };
    var plan = he.tick(0.016, c0, [{ id: 'heliX', kind: 'heli', x: 20, z: 0, speed: 0.9 }], { x: 1, z: 0 });
    var p = null; plan.forEach(function (x) { if (x.kind === 'heli') p = x; });
    assert(p && p.gain > 0.02 && p.ride === false, 'heli audible nearby: ' + JSON.stringify(p));
    var v = he.voices['heliX:heli'];
    assert(v && v.lfo && v.chop && v.o1 && v.o3, 'heli voice must have rotor LFO, chop gain and turbine osc');
    assert(v.lfo.frequency.value > 5 && v.lfo.frequency.value < 16, 'rotor pulse rate ' + v.lfo.frequency.value);
    var pr = he.tick(0.016, c0, [{ id: 'heliRide', kind: 'heli', x: 3000, z: 3000, speed: 1, ride: true }], { x: 1, z: 0 });
    var q = null; pr.forEach(function (x) { if (x.kind === 'heli') q = x; });
    assert(q && q.ride === true && q.pan === 0 && q.gain > 0.55, 'heli ride must be full presence: ' + JSON.stringify(q));
    var gate = he.tick(0.016, c0, [{ id: 'heliFar', kind: 'heli', x: 600, z: 0, speed: 1 }], { x: 1, z: 0 });
    assert(!gate.some(function (x) { return x.id === 'heliFar'; }), 'heli beyond 560m gate must be silent');
    // 속도에 따라 로터 주파수가 오른다
    var f0 = v.o1.frequency.value;
    for (var f = 0; f < 3; f++) he.tick(0.05, c0, [{ id: 'heliX', kind: 'heli', x: 20, z: 0, speed: 0.1 }], { x: 1, z: 0 });
    assert(v.o1.frequency.value < f0, 'slow rotor must lower the low-frequency hum');
  });

  // 9) 모든 한 번짜리 소리 메서드 직접 호출 — 예외 0, oneshots 증가
  ok('all one-shot methods run without exceptions', function () {
    var a = new PetAudio({ context: new MockCtx() });
    a.cam = { x: 0, y: 0, z: 0 }; a.right = { x: 1, z: 0 };
    var calls = [
      ['hit', function () { a.hit(3, 0, 0, 0.9); }],
      ['bell', function () { a.bell(3, 1, 0); }],
      ['fanfare', function () { a.fanfare(3, 0, 0); }],
      ['horn', function () { a.horn(0, 0, 0.8); }],
      ['rail', function () { a.rail(0.5, 0.2); }],
      ['clackPair', function () { a.clackPair(0.5, -0.2); }],
      ['trainChime', function () { a.trainChime(0.5, 0); }],
      ['trainHorn', function () { a.trainHorn(0.4, 0); }],
      ['airBrake', function () { a.airBrake(0.4, 0); }],
      ['rocketBeep', function () { a.rocketBeep(0.4, 0); }],
      ['stageThud', function () { a.stageThud(0.5, 0); }],
      ['catchClank', function () { a.catchClank(0.4, 0); }],
      ['templeBell', function () { a.templeBell(0.4, 0); }],
      ['windChime', function () { a.windChime(0.3, 0); }]
    ];
    calls.forEach(function (c) {
      var b = a.oneshots;
      c[1]();
      assert(a.oneshots > b, c[0] + ' did not create a one-shot');
    });
    var b2 = a.oneshots;
    a.clackPair(0.0001, 0); a.trainChime(0, 0); a.rocketBeep(0, 0); a.templeBell(0, 0);
    assert.strictEqual(a.oneshots, b2, 'tiny gain must stay silent');
  });

  // 10) 음소거 · 일시정지 · 재개
  ok('mute/suspend/resume lifecycle', function () {
    var a = new PetAudio({ context: new MockCtx() });
    assert.strictEqual(a.setEnabled(false), false);
    assert.deepStrictEqual(a.tick(0.016, cam, baseSources(), { x: 1, z: 0 }), []);
    assert.strictEqual(a.setEnabled(true), true);
    assert(a.tick(0.016, cam, baseSources(), { x: 1, z: 0 }).length > 0);
    a.suspend();
    assert.strictEqual(a.state().suspended, true);
    assert.deepStrictEqual(a.tick(0.016, cam, baseSources(), { x: 1, z: 0 }), []);
    a.wake();
    assert.strictEqual(a.state().suspended, false);
    assert(a.tick(0.016, cam, baseSources(), { x: 1, z: 0 }).length > 0);
  });

  // 11) 노이즈 버퍼 없음 · 팬 노드 없음 · 컴프레서 없음 — 조용한/헤드리스 환경에서도 예외 0
  ok('headless-safe: no buffer / no panner / no compressor', function () {
    [{ noBuffer: true }, { noPanner: true }, { noCompressor: true }, { noBuffer: true, noPanner: true }].forEach(function (o) {
      var a = new PetAudio({ context: new MockCtx(o) });
      for (var f = 0; f < 6; f++) { a.ctx.currentTime += 0.05; a.tick(0.05, cam, baseSources(), { x: 1, z: 0 }); }
      a.clackPair(0.5, 0); a.airBrake(0.5, 0); a.stageThud(0.5, 0); a.catchClank(0.5, 0);
      assert(a.lastPlan.length >= ALL_KINDS.length, 'plan missing in opts ' + JSON.stringify(o));
    });
  });

  // 12) 빈 소스·null 카메라·NaN 좌표에도 끄떡없다
  ok('robust against empty / null / NaN sources', function () {
    var a = new PetAudio({ context: new MockCtx() });
    assert.deepStrictEqual(a.tick(0.016, cam, [], { x: 1, z: 0 }), []);
    assert.deepStrictEqual(a.tick(0.016, null, null, null), []);
    var p = a.tick(0.016, cam, [{ id: 'x', kind: 'loop', x: NaN, z: 0, speed: 1 }], { x: 1, z: 0 });
    assert(Array.isArray(p) || p === null, 'NaN source should not throw');
  });

  // ---------------------------------------------------------------- 결과
  var passed = 0;
  var lines = [];
  results.forEach(function (r) {
    if (r.pass) passed++;
    lines.push((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.pass ? '' : '\n  ' + r.err));
  });
  var summary = 'PetAudio smoke test: ' + passed + '/' + results.length + ' passed · WebAudio stats ' + JSON.stringify(stats) + ' · deferred timers ' + pendingTimers.length;

  if (IS_NODE) {
    lines.forEach(function (l) { console.log(l); });
    console.log('\n' + summary);
    if (passed !== results.length) process.exit(1);
    process.exit(0);
  } else {
    globalThis.__SMOKE_RESULT__ = { passed: passed, total: results.length, lines: lines, summary: summary, stats: stats };
  }
})();
