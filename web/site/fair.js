/*!
 * 러스트 펫 GTP v5.13.0 — 🎡 놀이기구 직접 타기 (fair.js)
 *
 *  · 롤러코스터 · 대관람차 · 회전목마 · 범퍼카(운전) · 바이킹 · 자이로드롭 · 항구 놀잇배
 *  · 언제 타고 내리는가, 어느 자리가 비었나, 범퍼카가 어떻게 움직이나는 러스트(transit.rs)가 계산한다.
 *  · 탄 자리는 'ferris3' 같은 이름으로 알려져, 다른 사람 화면에서도 같은 자리에 앉는다.
 */
(function () {
  'use strict';
  var M = window.MV, T = window.THREE, RP = window.RustPet, PM = window.PetMulti, PS = window.PetStage, R = M && M.rides;
  if (!R || !RP || !PM || !PS) return;
  var V = T.Vector3;
  /** 종류마다: 이름 · AI 로봇이 쓰는 이름 · 서는 곳 · 처음 시점(내 로봇 보기 = true) · 자리 k 의 [물체, 발, 앞, 눈높이] */
  var KINDS = [
    { key: 'coast', icon: '🎢', name: '롤러코스터', ai: 'coaster', at: [-36, -53], me: false, fov: 78, seat: function (k) { return [R.coaster.cars[k], [0, 0.42, -0.05], [0, 0, 1], 1.55]; } },
    { key: 'ferris', icon: '🎡', name: '대관람차', ai: 'ferris', at: [48.8, -84.5], me: false, fov: 68, seat: function (k) { return [R.ferris.cabs[k], [0, -1.6, 0.5], [0, 0, 1], 1.5, [0, -0.45, 1.35]]; } },
    { key: 'horse', icon: '🎠', name: '회전목마', ai: 'carousel', at: [46, -38.4], me: true, fov: 62, seat: function (k) { var a = k / 8 * Math.PI * 2; return [R.carousel.spin, [Math.cos(a) * 3.4, 1.18 + Math.abs(Math.sin(M.rideClock() * 2.4 + k)) * 0.2, Math.sin(a) * 3.4], [Math.sin(a), 0, -Math.cos(a)], 1.5]; } },
    { key: 'bump', icon: '🚗', name: '범퍼카', ai: 'bumper', at: [-1.2, -56], me: true, fov: 62, seat: function (k) { return [R.bumper.cars[k], [0, 0.6, -0.12], [0, 0, 1], 1.5]; } },
    { key: 'viking', icon: '🏴‍☠️', name: '바이킹', ai: '', at: [15.5, -101.5], me: false, fov: 74, seat: function (k) { return [R.viking.ship, [3.45 - (k % 4) * 2.1, -6.28, [0, -0.85, 0.85][k / 4 | 0]], [1, 0, 0], 2.9]; } },
    { key: 'drop', icon: '🗼', name: '자이로드롭', ai: '', at: [42.5, -101.5], me: false, fov: 74, seat: function (k) { var a = k / 10 * Math.PI * 2; return [R.drop.car, [Math.cos(a) * 3.0, 0.1, Math.sin(a) * 3.0], [Math.cos(a), 0, Math.sin(a)], 1.5]; } },
    { key: 'ferry', icon: '🚤', name: '항구 놀잇배', ai: 'cruise', at: [-107.4, -69], me: true, fov: 70, seat: function (k) { var o = [[-1.35, -0.6], [1.35, -0.6], [-1.35, -4], [1.35, -4]][k]; return [R.cruise.g, [o[0], 1.55, o[1]], [0, 0, 1], 1.7]; } }
  ];
  function parse(id) { var m = /^([a-z]+)(\d+)$/.exec(id || ''); if (!m) return null; for (var i = 0; i < KINDS.length; i++) if (KINDS[i].key === m[1]) return { i: i, K: KINDS[i], k: +m[2] }; return null; }
  function place(q) {
    var s = q.K.seat(q.k); if (!s[0]) return null;
    s[0].updateWorldMatrix(true, false);
    var p = s[0].localToWorld(new V(s[1][0], s[1][1], s[1][2])), f = new V(s[2][0], s[2][1], s[2][2]).transformDirection(s[0].matrixWorld), u = new V(0, 1, 0).transformDirection(s[0].matrixWorld);
    return { p: p, f: f, u: u, eye: s[3], at: s[4] && s[0].localToWorld(new V(s[4][0], s[4][1], s[4][2])), face: Math.atan2(f.x, f.z) };
  }
  var cur = null, me = false, yaw = 0, pitch = 0;
  function driveMine(c, dt) {
    if (c.a === undefined) c.a = Math.atan2(c.vx, c.vz);
    var s = PM.stick(), v = RP.transit.bumper(c.vx, c.vz, c.a, s.gas, s.turn, dt);
    c.vx = v[0]; c.vz = v[1]; c.a = v[2];
  }
  /** 다른 사람이 모는 범퍼카 — 그 사람이 알려 준 자리로 부드럽게 옮긴다 */
  function driveOther(k) {
    return function (c, dt) {
      var r = PM.remotes().filter(function (q) { return q.ride === 'bump' + k; })[0];
      if (!r) { delete R.bumper.drive[k]; return; }
      var A = R.bumper.arena, g = Math.min(1, dt * 9), x = r.x - A.cx, z = r.z - A.cz, a = Math.PI - r.yaw;
      if (c.a === undefined) c.a = a;
      c.vx = c.vz = 0; c.x += (x - c.x) * g; c.z += (z - c.z) * g; c.a += Math.atan2(Math.sin(a - c.a), Math.cos(a - c.a)) * g;
    };
  }
  setInterval(function () {
    if (!R.bumper) return;
    var D = R.bumper.drive || (R.bumper.drive = {});
    PM.remotes().forEach(function (r) { var q = /^bump/.test(r.ride || '') && parse(r.ride); if (q && !D[q.k]) D[q.k] = driveOther(q.k); });
  }, 300);

  M.fair = {
    kinds: KINDS, has: function (id) { return !!parse(id); },
    seat: function (id) { var q = parse(id), s = q && place(q); return s ? { x: s.p.x, y: s.p.y, z: s.p.z, face: s.face } : null; },
    title: function (id) { var q = parse(id); return q.K.icon + ' ' + q.K.name + (q.K.key === 'bump' ? ' · 조이스틱으로 운전해요' : ''); },
    start: function (id) {
      cur = parse(id); me = cur.K.me; yaw = 0; pitch = 0;
      if (cur.K.key === 'bump') { (R.bumper.drive || (R.bumper.drive = {}))[cur.k] = driveMine; document.body.classList.add('fair-drive'); }
    },
    stop: function () {
      if (cur && cur.K.key === 'bump' && R.bumper.drive) delete R.bumper.drive[cur.k];
      document.body.classList.remove('fair-drive'); cur = null;
    },
    swap: function () { me = !me; yaw = 0; pitch = 0; },
    showsMe: function () { return !!cur && me; },
    fov: function () { return me ? 58 : cur ? cur.K.fov : 68; },
    drag: function (dx, dy) { yaw += dx * 0.007; pitch = Math.max(-0.9, Math.min(0.6, pitch - dy * 0.004)); },
    view: function (camera) {
      var s = cur && place(cur); if (!s) return;
      if (me) {
        var az = s.face + Math.PI + yaw, el = Math.max(0.06, Math.min(1.3, (cur.K.key === 'horse' ? 0.16 : 0.36) - pitch)), d = 7.5;
        camera.up.set(0, 1, 0);
        camera.position.set(s.p.x + Math.sin(az) * Math.cos(el) * d, s.p.y + 1 + Math.sin(el) * d, s.p.z + Math.cos(az) * Math.cos(el) * d);
        camera.lookAt(s.p.x, s.p.y + 1, s.p.z);
        return;
      }
      var f = s.f.clone().applyAxisAngle(s.u, yaw).multiplyScalar(Math.cos(pitch)).addScaledVector(s.u, Math.sin(pitch));
      if (s.at) camera.position.copy(s.at); else camera.position.copy(s.p).addScaledVector(s.u, s.eye);
      camera.up.copy(s.u);
      camera.lookAt(camera.position.clone().add(f));
      camera.up.set(0, 1, 0);
    },
    /** 이 종류에서 비어 있는 자리 가운데 가장 먼저 탈 수 있는 것 {id, eta} */
    next: function (i, clock) {
      var K = KINDS[i], busy = 0, n = { coast: 4, ferris: 12, horse: 8, bump: 8, viking: 12, drop: 10, ferry: 4 }[K.key];
      PM.remotes().forEach(function (r) { var q = parse(r.ride); if (q && q.i === i) busy |= 1 << q.k; });
      if (K.ai) (PS.pets() || []).forEach(function (p) { if (p.ride === K.ai) busy |= 1 << (p.id || 0) % n; });
      return RP.transit.fairBoard(i, clock, busy >>> 0);
    },
    eta: function (i, clock, k) { return RP.transit.fairEta(i, clock, k); }
  };
})();
