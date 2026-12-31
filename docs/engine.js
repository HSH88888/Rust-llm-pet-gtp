/*!
 * 러스트 펫 GTP v5.9.16 — 브라우저 WASM 경계 (engine.js)
 *
 *  · 순수 러스트 마을 엔진(rust-pet → web/wasm)을 wasm32-unknown-unknown 으로 빌드한
 *    `rust-pet-web.wasm` 을 불러온다. 외부 크레이트·CDN 0개.
 *  · 안드로이드 MainActivity + Pet3DView.Bridge 가 하던 일을 그대로 한다:
 *      0.5초마다 틱 → 월드 스냅샷 JSON 을 pet3d.js(window.PetApp.push)로 넘김
 *      말하기(hear) · 가르치기(teach) · 선택(select) · 차 튜닝(tune) · 마을 리셋(reset)
 *  · 진행 저장은 파일 대신 브라우저 localStorage 다(바이트 → base64 JSON 한 덩어리).
 *    브라우저마다 따로 저장되므로 남의 진행과 섞이지 않는다.
 *  · pet3d.js 보다 **먼저** 로드되어 window.Android 다리를 만들어 둔다.
 */
(function () {
  'use strict';

  var WASM_URL = 'rust-pet-web.wasm';
  var STORE_KEY = 'rustpet_gtp_web_v1';
  var TICK_MS = 500;
  var CATCHUP_BATCH_MS = 300000;   // 한 번에 따라잡는 최대 5분(안드로이드 VillageLife 와 같은 값)
  var CATCHUP_STEP_MS = 30;        // 오래 비운 뒤에는 30ms 간격으로 남은 시간을 따라잡는다
  var MAX_GAP_MS = 86400000;       // 24시간
  var SAVE_EVERY_TICKS = 20;       // 10초에 한 번 자동 저장

  var ex = null;                   // WebAssembly exports
  var dec = new TextDecoder('utf-8');
  var enc = new TextEncoder();
  var engineReady = false;
  var pageReady = false;
  var sceneSent = false;
  var worldSent = false;
  var sceneJson = '';
  var firstWorldJson = '';
  var timer = 0;
  var tickCount = 0;
  var lastTickWall = 0;
  var catchingUp = false;
  var lastSavedAt = 0;
  var saveWarned = false;
  var overlayLine = '';
  var listeners = {};
  var bootHidden = false;

  var game = {
    version: null,      // { version, states, params ... }
    states: [],         // 120개 상태 표
    world: null,        // 마지막 월드 스냅샷(파싱된 객체)
    worldJson: '',
    selected: 0
  };

  function on(name, fn) {
    (listeners[name] || (listeners[name] = [])).push(fn);
  }
  function emit(name, a, b) {
    var ls = listeners[name];
    if (!ls) return;
    for (var i = 0; i < ls.length; i++) {
      try { ls[i](a, b); } catch (e) { /* HUD 오류가 엔진을 멈추지 않게 */ }
    }
  }

  // ------------------------------------------------------------ 부팅 안내
  function bootEl() { return document.getElementById('boot'); }
  function setBoot(frac, text, bad) {
    var fill = document.getElementById('bootFill');
    var st = document.getElementById('bootStatus');
    if (fill) fill.style.width = Math.max(0, Math.min(100, Math.round(frac * 100))) + '%';
    if (st) {
      st.textContent = text;
      if (bad) st.classList.add('bad');
    }
  }
  function hideBoot() {
    if (bootHidden) return;
    bootHidden = true;
    var b = bootEl();
    if (!b) return;
    b.classList.add('done');
    setTimeout(function () { b.hidden = true; }, 420);
  }

  // ------------------------------------------------------------ WASM 읽기
  function resultBytes() {
    var p = ex.rpw_result_ptr(), n = ex.rpw_result_len();
    return new Uint8Array(ex.memory.buffer, p, n).slice();
  }
  function resultText() {
    var p = ex.rpw_result_ptr(), n = ex.rpw_result_len();
    return dec.decode(new Uint8Array(ex.memory.buffer, p, n));
  }
  function callWithText(text, fn) {
    var b = enc.encode(String(text == null ? '' : text));
    var p = ex.rpw_alloc(b.length);
    if (!p && b.length) throw new Error('메모리 할당 실패');
    new Uint8Array(ex.memory.buffer, p, b.length).set(b);
    try { return fn(p, b.length); } finally { ex.rpw_free(p, b.length); }
  }

  function fetchWasm(url) {
    if (typeof fetch !== 'function' || !window.ReadableStream) {
      return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
    }
    return fetch(url, { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('WASM HTTP ' + res.status);
      var total = Number(res.headers.get('content-length')) || 0;
      if (!res.body || !res.body.getReader) return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
      var reader = res.body.getReader();
      var chunks = [];
      var got = 0;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            var out = new Uint8Array(got), off = 0;
            for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].length; }
            return out;
          }
          chunks.push(r.value);
          got += r.value.length;
          var frac = total ? Math.min(0.9, 0.05 + 0.85 * got / total)
                           : 0.05 + 0.85 * Math.min(1, got / 1700000);
          setBoot(frac, '엔진 불러오는 중… ' + (got / 1048576).toFixed(1) + 'MB' + (total ? ' / ' + (total / 1048576).toFixed(1) + 'MB' : ''));
          return pump();
        });
      }
      return pump();
    });
  }

  // ------------------------------------------------------------ 저장(localStorage)
  function b64encode(u8) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) {
      s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + CH)));
    }
    return btoa(s);
  }
  function b64decode(str) {
    var bin = atob(str);
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var rec = JSON.parse(raw);
      if (!rec || rec.v !== 1 || typeof rec.data !== 'string') return null;
      return { lastTickWall: Number(rec.lastTickWall) || 0, savedAt: Number(rec.savedAt) || 0, blob: b64decode(rec.data) };
    } catch (e) {
      return null;
    }
  }

  function saveNow(force) {
    if (!ex || !engineReady) return false;
    try {
      ex.rpw_export();
      var blob = resultBytes();
      if (!blob.length) return false;
      var rec = { v: 1, version: 5.55, savedAt: Date.now(), lastTickWall: lastTickWall, data: b64encode(blob) };
      localStorage.setItem(STORE_KEY, JSON.stringify(rec));
      lastSavedAt = rec.savedAt;
      emit('saved', lastSavedAt);
      return true;
    } catch (e) {
      if (!saveWarned) {
        saveWarned = true;
        emit('toast', '브라우저 저장 공간이 부족해 자동 저장을 멈췄어요');
      }
      return false;
    }
  }

  // ------------------------------------------------------------ 월드 밀어 주기
  function pushWorld(json) {
    if (!json) return;
    var w;
    try { w = JSON.parse(json); } catch (e) { return; }
    if (!w || w.ok === false) return;
    game.world = w;
    game.worldJson = json;
    game.selected = (w.selected | 0);
    if (window.PetApp && typeof window.PetApp.push === 'function') {
      window.PetApp.push(json);
    }
    emit('world', w);
  }

  function flush() {
    if (!ex || !engineReady || !pageReady) return;
    if (!sceneSent && sceneJson && window.PetApp && typeof window.PetApp.chest === 'function') {
      sceneSent = window.PetApp.chest(sceneJson) === true;
    }
    if (!worldSent && firstWorldJson && window.PetApp && typeof window.PetApp.push === 'function') {
      worldSent = true;
      pushWorld(firstWorldJson);
    }
    if (sceneSent && worldSent) hideBoot();
  }

  // ------------------------------------------------------------ 틱
  function scheduleTick(ms) {
    clearTimeout(timer);
    timer = setTimeout(tick, ms);
  }

  function tick() {
    if (!ex || !engineReady) return;
    try {
      var now = Date.now();
      var gap = lastTickWall ? Math.max(0, Math.min(MAX_GAP_MS, now - lastTickWall)) : 0;
      var batch = Math.min(CATCHUP_BATCH_MS, gap);
      catchingUp = batch < gap;
      lastTickWall = now - (gap - batch);
      if (batch > 0) {
        ex.rpw_tick(batch / 1000);
        pushWorld(resultText());
      }
      tickCount++;
      if (tickCount % SAVE_EVERY_TICKS === 0) saveNow(false);
    } catch (e) {
      emit('toast', '틱 오류: ' + (e && e.message ? e.message : e));
    }
    scheduleTick(catchingUp ? CATCHUP_STEP_MS : TICK_MS);
  }

  // ------------------------------------------------------------ 공개 동작
  function say(text) {
    if (!engineReady) return null;
    var json = callWithText(text, function (p, n) { ex.rpw_say(p, n); return resultText(); });
    pushWorld(json);
    saveNow(true);
    return game.world;
  }
  function teach(text, petIndex, stateId) {
    if (!engineReady) return null;
    var json = callWithText(text, function (p, n) { ex.rpw_teach(p, n, petIndex | 0, stateId | 0); return resultText(); });
    pushWorld(json);
    saveNow(true);
    return game.world;
  }
  function select(idx) {
    if (!engineReady) return null;
    ex.rpw_select(idx | 0);
    pushWorld(resultText());
    return game.world;
  }
  function visit(idx) {
    if (!engineReady) return null;
    ex.rpw_visit(idx | 0);
    pushWorld(resultText());
    return game.world;
  }
  function tune(idx, part) {
    if (!engineReady) return null;
    ex.rpw_tune(idx | 0, part | 0);
    pushWorld(resultText());
    saveNow(true);
    return game.world;
  }
  function cable(idx) {
    if (!engineReady) return 'reserve';
    ex.rpw_cable(idx | 0);
    return resultText();
  }
  function reset() {
    if (!engineReady) return null;
    ex.rpw_reset();
    pushWorld(resultText());
    lastTickWall = Date.now();
    saveNow(true);
    return game.world;
  }

  // ------------------------------------------------------------ 함께 보기 · 키우기 (v5.10.0 — 계산은 모두 러스트)
  function share() {
    if (!engineReady) return null;
    ex.rpw_share();
    return resultBytes();
  }
  function follow(u8) {
    if (!engineReady || !u8 || !u8.length) return false;
    var p = ex.rpw_alloc(u8.length);
    if (!p) return false;
    new Uint8Array(ex.memory.buffer, p, u8.length).set(u8);
    try { return ex.rpw_follow(p, u8.length) === 1; } finally { ex.rpw_free(p, u8.length); }
  }
  function unfollow() { if (engineReady) ex.rpw_unfollow(); }
  function grow(xp, kind, amount) {
    if (!engineReady) return null;
    ex.rpw_grow(Number(xp) || 0, kind | 0, Number(amount) || 0);
    return JSON.parse(resultText());
  }
  // ------------------------------------------------------------ 걷기 (v5.12.0 — walk.rs)
  var walkOn = false;
  function loadGround() {
    if (typeof DecompressionStream !== 'function') return;     // 아주 옛 브라우저는 예전처럼 자유롭게 걷는다
    fetch('walk.dat?v=51401').then(function (r) {
      if (!r.ok || !r.body) throw new Error('walk.dat ' + r.status);
      var rd = r.body.pipeThrough(new DecompressionStream('gzip')).getReader();
      (function pump() {
        return rd.read().then(function (c) {
          if (c.done || walkOn) return;
          for (var i = 0; i < c.value.length; i += 262144) {
            var u = c.value.subarray(i, i + 262144), p = ex.rpw_alloc(u.length);
            if (!p) return;
            new Uint8Array(ex.memory.buffer, p, u.length).set(u);
            var ok = ex.rpw_walk_feed(p, u.length);
            ex.rpw_free(p, u.length);
            if (ok < 0) return;
            if (ok === 1) { walkOn = true; emit('ground'); return; }
          }
          return pump();
        });
      })().catch(function () {});
    }).catch(function () {});
  }
  function nums() { return new Float64Array(ex.memory.buffer, ex.rpw_nums(), 4); }
  var ground = {
    ready: function () { return walkOn; },
    /** 바닥 높이(m) · 설 수 없는 곳은 -1 */
    floor: function (sky, x, z) { return walkOn ? ex.rpw_walk_floor(sky ? 1 : 0, x, z) : 0; },
    step: function (sky, x, z, f, dx, dz) { ex.rpw_walk_step(sky ? 1 : 0, x, z, f, dx, dz); var n = nums(); return { x: n[0], z: n[1], f: n[2] }; },
    near: function (sky, x, z, reach) { if (!walkOn || !ex.rpw_walk_near(sky ? 1 : 0, x, z, reach)) return null; var n = nums(); return { x: n[0], z: n[1], f: n[2] }; },
    camera: function (sky, x, z, az, el, dist, tall) { return walkOn ? ex.rpw_walk_camera(sky ? 1 : 0, x, z, az, el, dist, tall || 4) : dist; }
  };
  ground.sight = function (x, z, y, az, el, dist) {
    var n = 16, p = ex.rpw_alloc(n * 8);
    if (!p) return dist;
    var v = new DataView(ex.memory.buffer, p, n * 8);
    for (var i = 0; i < n; i++) { var r = dist * (i + 1) / n * Math.cos(el); v.setFloat64(i * 8, window.MV.ridgeHeight(x + Math.sin(az) * r, z + Math.cos(az) * r), true); }
    var d = ex.rpw_sight(p, n, y, el, dist);
    ex.rpw_free(p, n * 8);
    return d;
  };
  /** 🚏 탈것·놀이기구 계산(러스트 transit.rs) — 시각은 마을 시계(초) */
  var transit = {
    lineNew: function (k, len, v, a, dwell) { ex.rpw_line_new(k, len, v, a, dwell); },
    lineStop: function (k, d) { ex.rpw_line_stop(k, d); },
    linePeriod: function (k) { return ex.rpw_line_period(k); },
    lineAt: function (k, back, t) { return ex.rpw_line_at(k, back ? 1 : 0, t); },
    lineEta: function (k, back, t, stop) { return ex.rpw_line_eta(k, back ? 1 : 0, t, stop); },
    gateExtra: function () { return ex.rpw_gate_extra(); },
    gateTime: function (t, period, gate) { return ex.rpw_gate_time(t, period, gate); },
    gateEta: function (t, period, gate) { return ex.rpw_gate_eta(t, period, gate); },
    fairBoard: function (kind, clock, busy) { var k = ex.rpw_fair_board(kind, clock, busy); return k < 0 ? null : { id: k, eta: nums()[0] }; },
    fairEta: function (kind, clock, seat) { return ex.rpw_fair_eta(kind, clock, seat); },
    viking: function (clock) { ex.rpw_viking(clock); var n = nums(); return [n[0], n[1]]; },
    bumper: function (vx, vz, face, gas, turn, dt) { ex.rpw_bumper(vx, vz, face, gas, turn, dt); var n = nums(); return [n[0], n[1], n[2]]; },
    lift: function (t) { ex.rpw_lift(t); var n = nums(); return { door: n[0], up: n[1], out: n[2], done: n[3] > 0 }; }
  };
  /** 🧭 길 찾기(러스트 route.rs) — 메모리가 늘어날 수 있어 답은 부를 때마다 새로 읽는다 */
  function outs(n) { return new Float64Array(ex.memory.buffer, ex.rpw_out(), n); }
  var route = {
    warm: function (rows) { return !!ex.rpw_route_warm(rows); },
    clear: function () { ex.rpw_net_clear(); },
    line: function (period, headway) { return ex.rpw_net_line(period, headway); },
    stop: function (line, id, layer, x, z, t) { ex.rpw_net_stop(line, id, layer, x, z, t); },
    find: function (l0, x0, z0, l1, x1, z1, speed) {
      var n = walkOn ? ex.rpw_route(l0, x0, z0, l1, x1, z1, speed) : -1;
      if (n < 0) return null;
      var v = outs(2 + n * 6), legs = [];
      for (var i = 0; i < n; i++) { var k = 2 + i * 6; legs.push({ line: v[k], from: v[k + 1], to: v[k + 2], secs: v[k + 3], wait: v[k + 4], m: v[k + 5] }); }
      return { walkM: v[0], total: v[1], legs: legs };
    },
    follow: function (walk) { var n = ex.rpw_route_follow(walk ? 1 : 0), v = n ? outs(n * 2) : [], out = []; for (var i = 0; i < n; i++) out.push([v[i * 2], v[i * 2 + 1]]); return out; },
    progress: function (x, z) { ex.rpw_route_progress(x, z); var n = nums(); return { left: n[0], off: n[1], done: n[2] }; },
    point: function (s) { if (!ex.rpw_route_point(s)) return null; var n = nums(); return { x: n[0], z: n[1], a: n[2] }; }
  };
  function size(level) { return engineReady ? ex.rpw_size(level | 0) : 1; }

  // ------------------------------------------------------------ pet3d.js 다리 (window.Android)
  window.Android = {
    ready: function () { pageReady = true; flush(); },
    pick: function (i) { emit('pick', i | 0); },
    building: function (i) { emit('building', i | 0); },
    screenTap: function () { emit('screenTap'); },
    overlay: function (line) { overlayLine = line || ''; },
    buildingInfo: function (text) { emit('buildingInfo', text || ''); },
    error: function (msg) { emit('error', String(msg)); },
    eyeChanged: function (i) { emit('eyeChanged', i | 0); },
    cableArrived: function (i) { emit('cable', i | 0); },
    goods: function (i) { emit('goods', i | 0); }
  };

  window.RustPet = {
    game: game,
    on: on,
    say: say,
    teach: teach,
    select: select,
    visit: visit,
    tune: tune,
    cable: cable,
    reset: reset,
    share: share, follow: follow, unfollow: unfollow, grow: grow, size: size, ground: ground, transit: transit, route: route,
    saveNow: saveNow,
    overlayLine: function () { return overlayLine; },
    isReady: function () { return engineReady; },
    status: function () {
      return {
        ready: engineReady, pageReady: pageReady, sceneSent: sceneSent, worldSent: worldSent,
        tick: game.world ? game.world.tick : 0, clock: game.world ? game.world.clock : 0,
        selected: game.selected, lastSavedAt: lastSavedAt, catchingUp: catchingUp,
        states: game.states.length, version: game.version && game.version.version,
        wasmBytes: ex ? ex.memory.buffer.byteLength : 0
      };
    }
  };

  // ------------------------------------------------------------ 시작
  function boot() {
    setBoot(0.02, '엔진을 내려받는 중…');
    fetchWasm(WASM_URL).then(function (bytes) {
      setBoot(0.93, '엔진을 켜는 중… (' + (bytes.length / 1048576).toFixed(1) + 'MB)');
      return WebAssembly.instantiate(bytes, {});
    }).then(function (inst) {
      ex = inst.instance ? inst.instance.exports : inst.exports;
      setBoot(0.97, '마을을 열고 있어요…');
      // 저장된 마을이 있으면 되살리고, 없으면 새로 연다.
      var saved = readStore();
      var imported = 0;
      if (saved && saved.blob && saved.blob.length) {
        var p = ex.rpw_alloc(saved.blob.length);
        if (p) {
          new Uint8Array(ex.memory.buffer, p, saved.blob.length).set(saved.blob);
          try { imported = ex.rpw_import(p, saved.blob.length); } finally { ex.rpw_free(p, saved.blob.length); }
        }
      }
      if (!imported) ex.rpw_open();
      lastTickWall = (imported && saved && saved.lastTickWall) ? saved.lastTickWall : Date.now();
      lastSavedAt = (imported && saved && saved.savedAt) ? saved.savedAt : 0;

      ex.rpw_version(); game.version = JSON.parse(resultText());
      ex.rpw_states(); game.states = JSON.parse(resultText());
      ex.rpw_scene(); sceneJson = resultText();
      if (imported) { ex.rpw_world(); firstWorldJson = resultText(); }
      else { ex.rpw_world(); firstWorldJson = resultText(); }
      engineReady = true;
      loadGround();
      emit('open', { imported: !!imported, version: game.version });
      flush();
      scheduleTick(TICK_MS);
    }).catch(function (e) {
      setBoot(1, '불러오지 못했어요: ' + (e && e.message ? e.message : e), true);
      emit('error', e && e.message ? e.message : String(e));
    });
  }

  // 탭을 닫거나 다른 앱으로 갈 때 마지막 저장.
  window.addEventListener('pagehide', function () { saveNow(true); });
  window.addEventListener('beforeunload', function () { saveNow(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow(true);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
