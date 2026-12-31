/*!
 * 러스트 펫 GTP v5.14.0 — 🧭 길 안내 (guide.js)
 *
 *  · 땅에 파란 화살표를 깔고, 위에 방향과 남은 거리를 보여 준다. 길에서 벗어나면 다시 찾는다.
 *  · 멀면 걷기 → 탈것 → 걷기로 잇는다. 제 방향 탈것만 태우고, 내릴 곳에서 저절로 내린다.
 *  · 길 찾기·갈아타기·어디까지 왔나는 러스트(route.rs) 가 셈한다.
 */
(function () {
  'use strict';
  var M = window.MV, T = window.THREE, PM = window.PetMulti, PS = window.PetStage, RP = window.RustPet, bar = document.getElementById('navBar');
  if (!M || !T || !PM || !PS || !RP || !bar) return;
  var PACE = 4;                                   // 1초에 걷는 거리(m) — 걷기 3.3 과 달리기 6.4 사이
  var nav = null, off = 0, wasRide = '', again = 0, stale = false;
  function layer(q) { return q.sky || q.y > 1000 ? 1 : 0; }
  function net() {
    var R = RP.route; R.clear();
    return window.PetTransit.lines().map(function (l) { var k = R.line(l.period, l.headway); l.stops.forEach(function (s) { R.stop(k, s.id, s.layer, s.x, s.z, s.t); }); return l; });
  }
  function words(legs, lines) {
    var S = window.PetTransit.stops();
    return legs.filter(function (l) { return l.line >= 0 || l.m > 15; }).map(function (l) { return l.line < 0 ? '🚶 ' + Math.round(l.m) + 'm' : lines[l.line].icon + ' ' + S[l.from].name + ' → ' + S[l.to].name; }).join('  ›  ');
  }
  /** 지금 자리에서 to 까지 — {walkM, total, legs, lines, path, text, to, sky} 또는 null */
  function find(to) {
    var p = PM.playerPos();
    if (!p || p.ride || !RP.ground.ready()) return null;
    stale = !!nav;                               // 러스트의 길은 하나뿐 — 지도에서 다른 곳을 살펴보면 안내 길을 다시 찾아야 한다
    var lines = net(), r = RP.route.find(layer(p), p.x, p.z, to.sky ? 1 : 0, to.x, to.z, PACE);
    if (!r) return null;
    r.to = to; r.lines = lines; r.sky = layer(p) === 1; r.at = [p.x, p.z]; r.text = words(r.legs, lines); r.path = RP.route.follow(false);
    return r;
  }
  function start(plan, walk, turn) {
    var p = PM.playerPos(); if (!p) return false;
    stale = false; nav = plan; nav.foot = !!walk && plan.walkM >= 0; walk = nav.foot; nav.walkOnly = !!walk || !plan.legs.some(function (l) { return l.line >= 0; });
    nav.path = RP.route.follow(nav.walkOnly); nav.leg = 0; off = 0; wasRide = ''; again = 0;
    aim(); tick();
    var q = turn && RP.route.point(3);
    if (q) PS.camSet({ az: q.a + Math.PI, el: 0.34, dist: 8.5 });                  // 처음에는 갈 쪽을 바라보게 한다
    return true;
  }
  function stop() { nav = null; bar.hidden = true; arrows.visible = false; beam.visible = false; window.PetTransit.guide(null); }
  /** 다음에 탈 것을 정류소 단추에 알려 준다 */
  function aim() {
    var l = nav && !nav.walkOnly && nav.legs.filter(function (q) { return q.line >= 0; })[0];
    nav.ride = l || null;
    window.PetTransit.guide(l ? { stop: l.from, to: l.to, ids: nav.lines[l.line].ids } : null);
  }
  function redo() {
    var to = nav.to, walk = nav.foot, r = find(to);
    if (!r) { PM.toast('여기서는 길을 찾지 못했어요'); stop(); return; }
    start(r, walk);
  }

  // ------------------------------------------------------------ 땅 위 화살표 · 목적지 빛기둥
  var shape = new T.Shape(); [[0, 0.75], [0.8, -0.25], [0.8, -0.7], [0, 0.2], [-0.8, -0.7], [-0.8, -0.25]].forEach(function (q, i) { shape[i ? 'lineTo' : 'moveTo'](q[0], q[1]); });
  var geo = new T.ShapeGeometry(shape); geo.rotateX(Math.PI / 2);
  var N = 22, arrows = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0x2f7dff, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N);
  arrows.frustumCulled = false; arrows.visible = false; arrows.renderOrder = 3; arrows.raycast = function () {}; M.scene.add(arrows);
  var beam = new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 26, 18, 1, true), new T.MeshBasicMaterial({ color: 0x2f7dff, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }));
  beam.visible = false; beam.raycast = function () {}; M.scene.add(beam);
  var mat = new T.Matrix4(), quat = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), none = new T.Vector3(0, 0, 0), pos = new T.Vector3();
  function paint() {
    if (!nav || !arrows.visible) return;
    var s = nav.done + 2.2 + (performance.now() / 700 % 1) * 2.6;                 // 앞으로 흘러가 보이게
    for (var i = 0; i < N; i++, s += 2.6) {
      var q = RP.route.point(s);
      if (q) { pos.set(q.x, PS.groundY(q.x, q.z, nav.sky) + 0.14, q.z); quat.setFromAxisAngle(up, q.a); }
      arrows.setMatrixAt(i, mat.compose(pos, quat, q ? one : none));
    }
    arrows.instanceMatrix.needsUpdate = true;
  }
  (function loop() { requestAnimationFrame(loop); paint(); })();

  // ------------------------------------------------------------ 위 막대
  function far(m) { return m < 1000 ? Math.max(1, Math.round(m)) + 'm' : (m / 1000).toFixed(1) + 'km'; }
  function say(turn, a, b) {
    bar.hidden = false; var i = document.getElementById('navTurn');
    i.style.visibility = turn === null ? 'hidden' : ''; if (turn !== null) i.style.transform = 'rotate(' + (-turn * 180 / Math.PI).toFixed(0) + 'deg)';
    document.getElementById('navMain').textContent = a; document.getElementById('navSub').textContent = b || '';
  }
  function tick() {
    if (!nav) return;
    var p = PM.playerPos();
    if (!p || document.body.classList.contains('landing')) { stop(); return; }
    if (stale) { arrows.visible = beam.visible = false; if (document.getElementById('mapSheet').hidden && !p.ride && !p.hold) redo(); if (stale) return; }
    var S = window.PetTransit.stops(), name = (nav.to.icon || '📍') + ' ' + nav.to.name, l = nav.ride;
    if (p.ride) {
      wasRide = p.ride; arrows.visible = beam.visible = false;
      var e = l ? window.PetTransit.left() : -1;
      if (e >= 0) say(null, S[l.to].icon + ' ' + S[l.to].name + '에서 저절로 내려요', Math.max(1, Math.ceil(e)) + '초 뒤 · ' + name + ' 가는 길'); else say(null, '내리면 길을 다시 찾아요', name + ' 가는 길');
      return;
    }
    if (p.hold) { arrows.visible = beam.visible = false; say(null, wasRide ? '승강기로 내려가고 있어요' : '승강장에서 기다려요', name + ' 가는 길'); return; }
    if (wasRide) { if (!again) again = Date.now() + 900; if (Date.now() < again) return; wasRide = ''; again = 0; redo(); return; }
    var g = RP.route.progress(p.x, p.z), ride = l && !nav.walkOnly;
    nav.done = g.done; nav.left = g.left;
    if ((p.y > 1000) !== nav.sky || g.off > 22) { if (++off >= 5) redo(); return; }
    off = 0;
    if (!ride && g.left < 3) { PM.toast('🎉 ' + nav.to.name + '에 도착했어요!'); stop(); return; }
    var q = RP.route.point(Math.min(g.done + 5, g.done + Math.max(0.1, g.left - 0.1))), c = PS.camGet(), turn = null;
    if (q) { var a = Math.atan2(q.x - p.x, q.z - p.z) - (c.az + Math.PI); turn = Math.atan2(Math.sin(a), Math.cos(a)); }
    arrows.visible = true;
    var end = nav.path[nav.path.length - 1]; beam.visible = !!end; if (end) beam.position.set(end[0], PS.groundY(end[0], end[1], nav.sky) + 13, end[1]);
    if (ride && g.left < 5) say(null, S[l.from].icon + ' 노란 「타기」를 누르세요', S[l.from].name + ' → ' + S[l.to].name);
    else if (ride) say(turn, S[l.from].icon + ' ' + S[l.from].name + '까지 ' + far(g.left), '거기서 ' + S[l.from].what + '를 타고 ' + S[l.to].name + '로');
    else say(turn, name + '까지 ' + far(g.left), g.left > 60 ? '약 ' + Math.max(1, Math.round(g.left / PACE / 60)) + '분 · 파란 화살표를 따라가세요' : '거의 다 왔어요');
  }
  setInterval(tick, 200);
  // 길 찾기 지도는 걷는 동안 조금씩 만들어 둔다 — 첫 길 찾기에서 화면이 멈추지 않게
  var warm = setInterval(function () { if (RP.ground.ready() && RP.route.warm(30)) clearInterval(warm); }, 100);
  document.getElementById('navStop').addEventListener('click', stop);
  window.PetGuide = { PACE: PACE, find: find, start: start, stop: stop, state: function () { return nav; } };
})();
