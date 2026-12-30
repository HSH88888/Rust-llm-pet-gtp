/*!
 * 러스트 펫 GTP v5.12.0 — 🚏 정류장 (transit.js)
 *
 *  · 정류장·선착장·헬리패드·승강장·발사장 가까이 가면 「타기」 버튼이 뜬다.
 *  · 탈것이 아직 안 왔으면 몇 초 뒤 오는지 알려 주고, 누르면 기다렸다가 오는 순간 탄다(자리를 뜨면 취소).
 *  · 타고 내리는 자리 계산은 multi.js(tickRide) 와 러스트(walk.rs near) 가 한다.
 */
(function () {
  'use strict';
  var PM = window.PetMulti, M = window.MV, PS = window.PetStage;
  if (!PM || !M || !PS || !M.loop || !M.loop.riding) return;
  var btn = document.getElementById('rideBtn');
  var WAIT = 45;                         // 이보다 오래 걸리면 기다리지 않는다(초)
  var stops = null, here = null, waiting = null, wasRide = '';
  function mod(a, m) { return ((a % m) + m) % m; }
  function hyp(a, b, c, d) { return Math.hypot(a - c, b - d); }
  function clk() { return M.sharedClock || 0; }

  /** 여러 대 가운데 가장 먼저 오는 것 {eta, id} */
  function first(n, f) { var best = null; for (var k = 0; k < n; k++) { var e = f(k); if (e >= 0 && (!best || e < best.eta)) best = { eta: e, id: k }; } return best; }
  function scan(limit, step, hit) { for (var t = 0; t <= limit; t += step) if (hit(t)) return t; return -1; }

  function build() {
    stops = [];
    var R = M.rocket, H = R.HAB, D = R.DOCK;
    M.loop.stations().forEach(function (s) {
      stops.push({ icon: '🚆', what: '순환열차', name: s.name, x: s.x, z: s.z, r: 26,
        next: function () { return first(2, function (k) { return M.loop.trainEta(k, s.d); }); },
        look: function (k) { return k ? 'loopDown' : 'loopUp'; } });
    });
    // 버스는 정류장 없이 순환 도로를 돈다 — 마을마다 도로가 가장 가까운 곳을 정류장으로 삼는다
    var I = M.busRouteInfo;
    [['해솔마을', 22, 1], ['미래시', 690, -110], ['로켓마을', 1000, 0], ['금융허브', 890, 590], ['연구단지', 882, -110], ['해솔 강변', 200, -110], ['새봄마을', 713, 108]].forEach(function (v) {
      var best = null, bd = 1e9;
      for (var d = 0; d < I.len; d += 4) { var p = I.at(d), q = hyp(p[0], p[2], v[1], v[2]); if (p[1] < 0.3 && q < bd) { bd = q; best = p; } }
      if (!best || bd > 170) return;
      stops.push({ icon: '🚌', what: '순환버스', name: v[0], x: best[0], z: best[2], r: 18,
        next: function () { return first(4, function (k) { return scan(260, 1, function (t) { var p = M.busPoseAt(k, clk() + t); return hyp(p.x, p.z, best[0], best[2]) < 11; }); }); },
        look: function (k) { return 'bus' + k; } });
    });
    M.tour.ports.forEach(function (p) {
      var g = p.g.position, near = 1e9, spot = null;
      for (var t = 0; t < M.tour.period; t += 1) { var q = M.tour.at(t), d = hyp(q.x, q.z, g.x, g.z); if (d < near) { near = d; spot = q; } }
      stops.push({ icon: '⛴', what: '유람선', name: p.name, x: g.x, z: g.z, r: 24,
        next: function () { return { id: 0, eta: scan(M.tour.period, 1, function (t) { var q = M.tour.at(M.loop.now() + t); return hyp(q.x, q.z, spot.x, spot.z) < 5; }) }; },
        look: function () { return 'cruise'; } });
    });
    M.heli.PADS.forEach(function (p, i) {
      var s = M.heli.SEQ.filter(function (q) { return q.type === 'dwell' && q.pad === i; })[0];
      if (!s) return;
      stops.push({ icon: '🚁', what: '관광 헬기', name: p.name, x: p.towerX || p.x, z: p.towerZ || p.z, r: p.y > 20 && p.kind !== 'mountain' ? 34 : 20,
        next: function () { return first(M.heli.HELI_N, function (k) { var tau = mod(clk() + k * M.heli.cycleT / M.heli.HELI_N, M.heli.cycleT); return tau >= s.t0 && tau < s.t1 ? 0 : mod(s.t0 - tau, M.heli.cycleT); }); },
        look: function (k) { return 'heli' + k; } });
    });
    [['콜로니 승강장', R.GONDOLA_FROM, 0], ['솔빛산 정상', R.GONDOLA_TO, 1]].forEach(function (g) {
      stops.push({ icon: '🚡', what: '정상 곤돌라', name: g[0], x: g[1][0], z: g[1][1], r: 22,
        next: function () { return first(R.GONDOLA_CABINS, function (k) { return scan(2 * (R.GONDOLA_DWELL + R.GONDOLA_RUN), 1, function (t) { var q = R.gondolaPose(clk() + t, k); return hyp(q.x, q.z, g[1][0], g[1][1]) < 6; }); }); },
        look: function (k) { return 'gond' + k; } });
    });
    var P = M.airport.PLAZA;
    stops.push({ icon: '✈️', what: '여객기', name: '하늘공항', x: (P[0] + P[1]) / 2, z: (P[2] + P[3]) / 2, r: 48,
      next: function () { var A = M.airportState(); return first(2, function (k) { return scan(A.P, 1, function (t) { return /^(taxi|uturn|exit)$/.test(M.airportPoseAt(clk() + t, k).leg); }); }); },
      look: function (k) { return 'plane' + k; } });
    // 🚀 스타쉽 — 발사장 ↔ 우주 마을 도킹장
    [[R.LAUNCH[0], R.LAUNCH[1], 46, '발사장', false, 0, 4], [R.LANDING[0], R.LANDING[1], 34, '착륙장', false, 0, 4],
      [H[0] + (D[0] - H[0]) / Math.hypot(D[0] - H[0], D[2] - H[2]) * 94, H[2] + (D[2] - H[2]) / Math.hypot(D[0] - H[0], D[2] - H[2]) * 94, 26, '우주 도킹장', true, 80, 100]].forEach(function (q) {
      stops.push({ icon: '🚀', what: q[4] ? '지구행 스타쉽' : '우주행 스타쉽', name: q[3], x: q[0], z: q[1], r: q[2], sky: q[4],
        next: function () { return first(2, function (k) { var tau = R.rocketTau(clk(), k); return tau >= q[5] && tau < q[6] ? 0 : mod(q[5] - tau, R.CYCLE); }); },
        look: function (k) { return 'ship' + k; } });
    });
  }

  function hide() { here = null; waiting = null; btn.hidden = true; }
  function paint(s, n) {
    var txt = s.icon + ' ' + s.what;
    if (waiting) btn.innerHTML = '<b>' + txt + ' 기다리는 중</b><small>' + (n && n.eta > 0 ? Math.ceil(n.eta) + '초 뒤 도착 · 누르면 취소' : '곧 도착해요') + '</small>';
    else btn.innerHTML = '<b>' + txt + ' 타기</b><small>' + s.name + (n && n.eta > 1 ? ' · ' + Math.ceil(n.eta) + '초 뒤 도착' + (n.eta > WAIT ? ' · 바로 타기' : '') : ' · 지금 탈 수 있어요') + '</small>';
    btn.classList.toggle('wait', !!waiting);
    btn.hidden = false;
  }
  function board(s, n) { hide(); if (window.PetApp && window.PetApp.look) window.PetApp.look(s.look(n.id)); }

  btn.addEventListener('click', function () {
    if (!here) return;
    if (waiting) { waiting = null; tick(); return; }
    var n = here.next();
    if (n && n.eta >= 0 && (n.eta <= 1 || n.eta > WAIT)) board(here, n);   // 오래 걸리면 달리는 탈것에 바로 태운다
    else { waiting = here; paint(here, n); }
  });

  function tick() {
    var p = PM.isPiloting() && !document.body.classList.contains('landing') ? PM.playerPos() : null;
    if (!p || p.ride || M.loop.active()) { hide(); return; }
    if (!stops) { if (!M.rocket || !M.busPoseAt || !M.tour || !M.airportState) return; build(); }
    var best = null, bd = 1e9;
    stops.forEach(function (s) { if (!!s.sky !== !!p.sky) return; var d = hyp(p.x, p.z, s.x, s.z); if (d < s.r && d < bd) { bd = d; best = s; } });
    if (waiting && best !== waiting && hyp(p.x, p.z, waiting.x, waiting.z) < waiting.r) best = waiting;
    if (!best) { hide(); return; }
    if (waiting && waiting !== best) waiting = null;
    here = best;
    var n = best.next();
    if (!n || n.eta < 0) { hide(); return; }
    if (waiting && n.eta <= 1) { board(best, n); return; }
    paint(best, n);
  }
  setInterval(tick, 1000);
  window.PetTransit = { stops: function () { if (!stops) build(); return stops; }, tick: tick };
})();
