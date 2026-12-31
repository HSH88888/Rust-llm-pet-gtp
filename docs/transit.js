/*!
 * 러스트 펫 GTP v5.13.0 — 🚏 타고 내리기 (transit.js)
 *
 *  · 정류소·놀이기구 가까이 가면 「타기」 버튼이 뜬다. 누르면 기다렸다가 오는 순간 탄다.
 *  · 기다리기 싫으면 「바로 타기」 — 달리는 탈것으로 옮겨 탄다.
 *  · 「하차」 를 누르면 다음 정류소에 닿을 때 내린다. 한 번 더 누르면 바로 내린다(하늘·물 위면 가까운 정류소).
 *  · 열차는 승강기로 승강장에 올라가 기다린다.
 *  · 시간표·자리 고르기·승강기 움직임은 러스트(transit.rs) 가 계산한다.
 */
(function () {
  'use strict';
  var PM = window.PetMulti, M = window.MV, PS = window.PetStage, RP = window.RustPet, PA = window.PetStops;
  if (!PM || !M || !PS || !RP || !PA || !M.loop || !M.loop.riding) return;
  var btn = document.getElementById('rideBtn'), now = document.getElementById('rideNow');
  var stops = null, here = null, waiting = null, pending = null, lift = null;
  function mod(a, m) { return ((a % m) + m) % m; }
  function hyp(a, b, c, d) { return Math.hypot(a - c, b - d); }
  function clk() { return M.sharedClock || 0; }
  /** 여러 대 가운데 가장 먼저 오는 것 {eta, id} */
  function first(n, f) { var best = null; for (var k = 0; k < n; k++) { var e = f(k); if (e >= 0 && (!best || e < best.eta)) best = { eta: e, id: k }; } return best; }
  function scan(limit, hit) { for (var t = 0; t <= limit; t += 1) if (hit(t)) return t; return -1; }

  /** 정류소 하나 — v: 탈것 종류(riding() 의 앞글자) · n: 몇 대 · eta(k): 그 차가 몇 초 뒤 서는가 · sx,sz: 내려서 서는 자리 */
  function add(s) {
    if (s.sx === undefined) { s.sx = s.x; s.sz = s.z; }
    s.next = s.next || function () { return first(s.n, s.eta); };
    stops.push(s);
  }
  function build() {
    stops = [];
    var R = M.rocket, H = R.HAB, D = R.DOCK, DL = Math.hypot(D[0] - H[0], D[2] - H[2]), dx = (D[0] - H[0]) / DL, dz = (D[2] - H[2]) / DL;
    M.loop.stations().forEach(function (s) {
      add({ v: 'train', icon: '🚆', what: '순환열차', name: s.name, x: s.x, z: s.z, r: 26, st: s, n: 2, next: function () { return first(2, function (k) { return M.loop.trainEta(k, s.d, 5); }); }, eta: function (k) { return M.loop.trainEta(k, s.d); }, look: function (k) { return k ? 'loopDown' : 'loopUp'; } });
    });
    PA.bus.forEach(function (s) { add({ v: 'bus', icon: '🚌', what: '순환버스', name: s.name, x: s.x, z: s.z, sx: s.sx, sz: s.sz, r: 15, n: 4, eta: function (k) { return PA.busEta(k, s.d, clk()); }, look: function (k) { return 'bus' + k; } }); });
    PA.hub.forEach(function (s) { add({ v: 'shut', icon: '🚐', what: '금융허브 셔틀', name: s.name, x: s.x, z: s.z, sx: s.sx, sz: s.sz, r: 13, n: 2, eta: function (k) { return PA.hubEta(k, s.d, clk()); }, look: function (k) { return 'bus' + (k + 4); } }); });
    M.tour.ports.forEach(function (p, i) {
      var g = p.g.position, near = 1e9, spot = null;
      for (var t = 0; t < M.tour.period; t += 1) { var q = M.tour.at(t), d = hyp(q.x, q.z, g.x, g.z); if (d < near) { near = d; spot = q; } }
      add({ v: 'cruise', icon: '⛴', what: '유람선', name: p.name, x: g.x, z: g.z, sx: PA.piers[i].sx, sz: PA.piers[i].sz, r: 14, n: 1,
        eta: function () { return scan(M.tour.period, function (t) { var q = M.tour.at(M.loop.now() + t); return hyp(q.x, q.z, spot.x, spot.z) < 1.5; }); }, look: function () { return 'cruise'; } });
    });
    M.heli.PADS.forEach(function (p, i) {
      var s = M.heli.SEQ.filter(function (q) { return q.type === 'dwell' && q.pad === i; })[0];
      if (!s) return;
      add({ v: 'heli', icon: '🚁', what: '관광 헬기', name: p.name, x: p.towerX || p.x, z: p.towerZ || p.z, r: p.y > 20 && p.kind !== 'mountain' ? 34 : 20, n: M.heli.HELI_N,
        eta: function (k) { var tau = mod(clk() + k * M.heli.cycleT / M.heli.HELI_N, M.heli.cycleT); return tau >= s.t0 && tau < s.t1 ? 0 : mod(s.t0 - tau, M.heli.cycleT); }, look: function (k) { return 'heli' + k; } });
    });
    [['콜로니 승강장', R.GONDOLA_FROM], ['솔빛산 정상', R.GONDOLA_TO]].forEach(function (g) {
      add({ v: 'gond', icon: '🚡', what: '정상 곤돌라', name: g[0], x: g[1][0], z: g[1][1], r: 22, n: R.GONDOLA_CABINS,
        eta: function (k) { return scan(2 * (R.GONDOLA_DWELL + R.GONDOLA_RUN), function (t) { var a = R.gondolaPose(clk() + t, k); return a.t === R.gondolaPose(clk() + t + 0.5, k).t && hyp(a.x, a.z, g[1][0], g[1][1]) < 40; }); }, look: function (k) { return 'gond' + k; } });
    });
    add({ v: 'plane', icon: '✈️', what: '여객기', name: PA.gate.name, x: PA.gate.x, z: PA.gate.z, sx: PA.gate.sx, sz: PA.gate.sz, r: 18, n: 2, eta: function (k) { return PA.gateEta(k, clk()); }, look: function (k) { return 'plane' + k; } });
    // 🚀 스타쉽 — 땅에서는 착륙해 서 있는 동안, 우주에서는 도킹해 있는 동안 타고 내린다
    var ship = function (from, long) { return function (k) { var t = mod(R.rocketTau(clk(), k) - from, R.CYCLE); return t < long ? 0 : R.CYCLE - t; }; };
    add({ v: 'ship', icon: '🚀', what: '우주행 스타쉽', name: '스타쉽 착륙장', x: R.LANDING[0], z: R.LANDING[1], sx: R.LANDING[0] + 24, sz: R.LANDING[1], r: 34, n: 2, eta: ship(117, 2.6), look: function (k) { return 'ship' + k; } });
    add({ v: 'ship', icon: '🚀', what: '우주행 스타쉽', name: '스타쉽 발사장', x: R.LAUNCH[0], z: R.LAUNCH[1], r: 46, n: 2, noOff: true, eta: ship(0, 4.5), look: function (k) { return 'ship' + k; } });
    add({ v: 'ship', icon: '🚀', what: '지구행 스타쉽', name: '우주 도킹장', x: H[0] + dx * 94, z: H[2] + dz * 94, sx: H[0] + dx * 92, sz: H[2] + dz * 92, r: 26, sky: true, n: 2, eta: ship(44, 54), look: function (k) { return 'ship' + k; } });
    if (M.fair) M.fair.kinds.forEach(function (K, i) {
      add({ v: K.key, icon: K.icon, what: K.name, name: K.name, x: K.at[0], z: K.at[1], r: K.key === 'ferry' ? 13 : 8, fair: true,
        next: function () { return M.fair.next(i, clk()); }, eta: function (k) { return M.fair.eta(i, clk(), k); }, look: function (k) { return 'fair:' + K.key + k; } });
    });
  }

  // ------------------------------------------------------------ 🧭 길 안내(guide.js)
  /** 길 안내가 정한 다음 탈것 {stop, to, ids} — 그 정류소에서는 제 방향 차만 태우고, 내릴 곳에서 저절로 내린다 */
  var goal = null;
  function soonest(s) { return goal && s === stops[goal.stop] ? first(goal.ids.length, function (i) { var k = goal.ids[i]; return s.st ? M.loop.trainEta(k, s.st.d, waiting === s ? 0 : 5) : s.eta(k); }) : s.next(); }
  function named(s, n) { return n && goal && s === stops[goal.stop] ? { eta: n.eta, id: goal.ids[n.id] } : n; }
  function coming(s) { return named(s, soonest(s)); }
  /** 안내 중인 탈것이 내릴 곳에 닿기까지 몇 초 — 다른 것을 탔으면 -1 */
  function left() { var q = goal && split(M.loop.riding()), s = q && stops[goal.to]; return s && s.v === q.v ? s.eta(q.k) : -1; }
  /** 정류소와 시간표를 길 찾기에 넘긴다 — 방향마다 한 줄 */
  function lines() {
    if (!stops) build();
    var out = [], R = M.rocket;
    function line(v, ids, period, headway) {
      var l = { icon: '', ids: ids, period: period, headway: headway, stops: [] };
      stops.forEach(function (s, i) { if (s.v !== v) return; var t = s.eta(ids[0]); if (t < 0) return; l.icon = s.icon; l.stops.push({ id: i, layer: (s.sky ? 1 : 0) + (s.noOff ? 2 : 0), x: s.sx, z: s.sz, t: t }); });
      if (l.stops.length > 1) out.push(l);
    }
    var tp = M.loop.trainPeriod(), bp = RP.transit.linePeriod(0), sp = RP.transit.linePeriod(1), gp = 2 * (R.GONDOLA_DWELL + R.GONDOLA_RUN), all = function (n) { var a = []; while (a.length < n) a.push(a.length); return a; };
    line('train', [0], tp, tp); line('train', [1], tp, tp);
    line('bus', [0, 1], bp, bp / 2); line('bus', [2, 3], bp, bp / 2);
    line('shut', [0, 1], sp, sp / 2); line('cruise', [0], M.tour.period, M.tour.period);
    line('heli', all(M.heli.HELI_N), M.heli.cycleT, M.heli.cycleT / M.heli.HELI_N);
    line('gond', all(R.GONDOLA_CABINS), gp, gp / R.GONDOLA_CABINS); line('ship', [0, 1], R.CYCLE, R.CYCLE / 2);
    return out;
  }

  // ------------------------------------------------------------ 승강기
  /** 역 s 의 k 방향 승강장으로 가는 길 {b: 땅, d: 승강기, p: 승강장} */
  function liftPath(s, k) {
    var side = k ? 1 : -1, w = function (lx, lz) { return { x: s.x + Math.cos(s.a) * lx + Math.sin(s.a) * lz, z: s.z - Math.sin(s.a) * lx + Math.cos(s.a) * lz }; };
    var lz = s.hub ? 16 : 0, tries = [side, -side], b = null, e = side;
    for (var i = 0; i < 2 && !b; i++) { var c = s.hub ? w(tries[i] * 13, lz) : w(tries[i] * 14.6, 0); b = RP.ground.near(false, c.x, c.z, s.hub ? 26 : 9); if (b) e = tries[i]; }
    if (!b) { var o = w(side * 14.6, lz); b = RP.ground.near(false, o.x, o.z, 60) || o; }
    return { b: b, by: PS.groundY(b.x, b.z, false), d: s.hub ? w(6.3, lz) : w(e * 11, 0), p: w(side * 6.4, s.hub ? 26 : 3), py: 9.6, face: s.a + (side > 0 ? -Math.PI / 2 : Math.PI / 2) };
  }
  function ride(path, down) { lift = { path: path, down: down, t: performance.now() }; frame(); }
  function frame() {
    if (!lift) return;
    if (!PM.isPiloting()) { lift = null; return; }
    var L = lift.path, t = (performance.now() - lift.t) / 1000, q = RP.transit.lift(lift.down ? Math.max(0, 4.5 - t) : t), end = lift.down ? t >= 4.5 : q.done;
    var g = function (a, b, u) { return a + (b - a) * u; };
    var x = g(g(L.b.x, L.d.x, q.door), L.p.x, q.out), z = g(g(L.b.z, L.d.z, q.door), L.p.z, q.out);
    var fx = lift.down ? L.b.x - L.d.x : L.d.x - L.b.x, fz = lift.down ? L.b.z - L.d.z : L.d.z - L.b.z;
    PM.hold({ x: x, y: g(L.by, L.py, q.up), z: z, face: q.out > 0 || (!fx && !fz) ? L.face : Math.atan2(fx, fz), end: L.b });
    if (end) { if (lift.down) { lift = null; PM.hold(null); } else lift.top = true; }
    if (lift && !lift.top) requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ 버튼
  function hide() { here = null; waiting = null; btn.hidden = true; now.hidden = true; }
  function sec(e) { return Math.max(1, Math.ceil(e)) + '초 뒤'; }
  function show(a, b, cls) { btn.innerHTML = '<b></b><small></small>'; btn.firstChild.textContent = a; btn.lastChild.textContent = b; btn.className = cls || ''; btn.hidden = false; }
  function paint(s, n) {
    var t = s.icon + ' ' + s.what, soon = !n || n.eta <= 0.3;
    if (waiting) show(t + ' 기다리는 중', (soon ? '곧 도착해요' : sec(n.eta) + ' 도착') + ' · 누르면 취소', 'wait');
    else show(t + ' 타기', soon ? s.name + ' · 지금 탈 수 있어요' : (s.fair ? '' : s.name + ' · ') + sec(n.eta) + ' 도착 · 기다렸다 타기');
    now.hidden = soon || !!s.fair;
  }
  function board(s, n) { hide(); lift = null; PM.hold(null); if (window.PetApp && window.PetApp.look) window.PetApp.look(s.look(n.id)); }
  btn.addEventListener('click', function () {
    if (pending) { leaveNow(); return; }
    if (!here) return;
    if (waiting) { cancel(); tick(); return; }
    var n = coming(here);
    if (!n) return;
    if (n.eta <= 0.3 && !here.st) { board(here, n); return; }
    waiting = here;
    if (here.st) { waiting.k = n.id; ride(liftPath(here.st, n.id), false); PS.camSet({ az: here.st.a, el: 0.2 }); }      // 열차 — 승강장으로 올라간다
    paint(here, n);
  });
  now.addEventListener('click', function () { var n = here && coming(here); if (n) board(here, n); });
  function cancel() { waiting = null; if (lift && !lift.down) ride(lift.path, true); }

  /** 정류소에서 얼마나 떨어졌나 — 1 보다 작으면 탈 수 있다(타는 곳과 내리는 곳 둘레) */
  function far(s, p) { return Math.min(hyp(p.x, p.z, s.x, s.z) / s.r, hyp(p.x, p.z, s.sx, s.sz) / 8); }
  function tick() {
    var p = PM.isPiloting() && !document.body.classList.contains('landing') ? PM.playerPos() : null;
    if (!p) { pending = null; lift = null; hide(); return; }
    if (!stops) { if (!M.rocket || !M.busDist || !M.tour || !M.airportState || !RP.ground.ready()) return; build(); }
    if (pending) { tickLeave(); return; }
    if (p.ride && goal && (function () { var q = split(M.loop.riding()), e = left(); if (e < 0 || e > 0.3) return false; getOff({ s: stops[goal.to], eta: e, k: q.k }, function () { M.loop.select('', PS.camGet()); }); return true; })()) return;
    if (p.ride || M.loop.active() || (lift && lift.down)) { hide(); return; }
    var best = null, bd = 1e9;
    stops.forEach(function (s) { if (!!s.sky !== !!p.sky) return; var d = far(s, p); if (d < 1 && goal && s === stops[goal.stop]) d = -1; if (d < 1 && d < bd) { bd = d; best = s; } });
    if (waiting) best = waiting.st || far(waiting, p) < 1 ? waiting : null;
    if (!best) { hide(); return; }
    here = best;
    var n = coming(best);
    if (waiting && best.st) n = { id: best.k, eta: best.eta(best.k) };             // 올라간 쪽 승강장의 열차만 기다린다
    if (!n || n.eta < 0) { if (waiting) paint(best, null); else hide(); return; }
    if (waiting && n.eta <= 0.3 && (!best.st || (lift && lift.top))) { board(best, n); return; }
    paint(best, n);
  }
  setInterval(function () { if (waiting || pending || goal) tick(); }, 250);
  setInterval(function () { if (!waiting && !pending && !goal) tick(); }, 1000);

  // ------------------------------------------------------------ 내리기
  function split(id) { var m = /^([a-z]+)(\d+)$/.exec(id || ''); if (!m) return null; var v = m[1], k = +m[2]; if (v === 'bus' && k > 3) { v = 'shut'; k -= 4; } return { v: v, k: k }; }
  function mine(q) { return stops.filter(function (s) { return s.v === q.v && !s.noOff; }); }
  function nextStop(id) {
    var q = split(id), best = null;
    if (q) mine(q).forEach(function (s) { var e = s.eta(q.k); if (e >= 0 && (!best || e < best.eta)) best = { s: s, eta: e, k: q.k }; });
    return best;
  }
  function getOff(b, fn) {
    pending = null; hide();
    PM.dropAt({ x: b.s.sx, z: b.s.sz, sky: b.s.sky, name: b.s.name });
    fn();
    if (b.s.st) ride(liftPath(b.s.st, b.k), true);                                 // 열차 — 승강장에서 승강기로 내려온다
  }
  function tickLeave() {
    var id = M.loop.riding();
    if (!id) { pending = null; hide(); return; }
    var b = nextStop(id);
    if (!b) { leaveNow(); return; }
    if (b.eta <= 0.3) { getOff(b, pending.fn); return; }
    here = null; now.hidden = true;
    show('🚏 ' + (b.s.fair ? '멈추면 내려요' : b.s.name + '에서 내려요'), sec(b.eta) + ' · 누르면 바로 내리기', 'wait off');
  }
  function leaveNow() {
    var fn = pending.fn, id = M.loop.riding(), q = split(id), p = PM.playerPos();
    pending = null; hide();
    var air = q && p && (Math.abs(p.y - PS.groundY(p.x, p.z, p.sky)) > 3 || (!p.sky && RP.ground.floor(false, p.x, p.z) < 0)), best = null, bd = 1e9;
    if (q && q.v === 'ship') air = true;
    if (q) mine(q).forEach(function (s) { if (!(air || s.fair) || (q.v === 'ship' && !!s.sky !== p.y > 900)) return; var d = hyp(p.x, p.z, s.sx, s.sz); if (d < bd) { bd = d; best = s; } });
    PM.dropAt(best ? { x: best.sx, z: best.sz, sky: best.sky, name: best.name } : null);
    fn();
  }
  M.onLeave = function (fn) {
    if (!stops || !PM.isPiloting() || !M.loop.riding()) return false;
    if (pending) { leaveNow(); return true; }
    pending = { fn: fn }; tickLeave();
    return true;
  };

  window.PetTransit = { stops: function () { if (!stops) build(); return stops; }, lines: lines, left: left, guide: function (g) { goal = g; }, tick: tick, reset: function () { pending = null; lift = null; hide(); }, state: function () { return { waiting: waiting && waiting.name, pending: !!pending, lift: lift && (lift.down ? '내려감' : lift.top ? '승강장' : '올라감') }; } };
})();
