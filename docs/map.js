/*!
 * 러스트 펫 GTP v5.14.0 — 🗺 큰 지도 (map.js)
 *
 *  · 밀어서 옮기고, 벌리거나 ＋－ 로 확대한다. 확대하면 자세한 그림(map/*.webp · 4px/m)과 정류소·놀이기구·가게가 나타난다.
 *  · 아무 곳이나 누르면 목적지가 되고, 길 안내(guide.js)나 바로 가기를 고른다. 내 집은 노란 집.
 *  · 길과 걸리는 시간은 러스트(route.rs)가 셈한다.
 */
(function () {
  'use strict';
  var PM = window.PetMulti, M = window.MV, PT = window.PetTogether, G = window.PetGuide;
  function $(id) { return document.getElementById(id); }
  var sheet = $('mapSheet'), cv = $('mapBig'), card = $('mapCard'), drawer = $('mapDrawer');
  if (!PM || !PT || !G || !sheet) return;
  var GROUND = { x: -380, z: -600, span: 2100, n: 10, src: 'village-map.webp', key: 'g', back: '#58a832' }, SPACE = { x: 895, z: -370, span: 620, n: 3, src: 'space-map.webp', key: 's', back: '#14233f' };
  var PLACES = [['🏡', '해솔마을', 22, 1.5], ['🏙️', '미래시', 690, -110], ['🏦', '금융허브', 890, 590], ['🌙', '달빛 정원', 1200, 600], ['🚀', '로켓 마을', 1128, 36], ['🏯', '한옥 강변', 1130, 930],
    ['⛰️', '솔빛산 정상', 80, 383], ['✈️', '하늘공항', 1500, -88], ['🛕', '수덕사', 418, 400], ['🌊', '윤슬호', 14, -179]];
  var WINGS = [['🔭', '천문대', 30], ['☀️', '태양광', 90], ['🌿', '가든 돔', 150], ['🏨', '우주 호텔', 210], ['🥬', '스마트팜', 270], ['🧑‍🚀', '도킹 항만', 330]];
  var sky = false, cx = 0, cz = 0, zoom = 1, W = 0, H = 0, sel = null, hits = [], dirty = false, tiles = {}, plan = null, job = 0;

  // ------------------------------------------------------------ 그림
  function pic(src) {
    var q = tiles[src];
    if (q) return q.ok ? q.im : null;
    q = tiles[src] = { im: new Image(), ok: false, n: 0 };
    q.im.onload = function () { q.ok = true; ask(); };
    q.im.onerror = function () { if (++q.n < 6) setTimeout(function () { q.im.src = src + '?r=' + q.n; }, 1500 * q.n); };
    q.im.src = src;
    return null;
  }
  function area() { return sky ? SPACE : GROUND; }
  function sx(x) { return W / 2 + (x - cx) * zoom; }
  function sy(z) { return H / 2 + (z - cz) * zoom; }
  function least() { return Math.min(W, H) / area().span; }
  function hold() {
    var a = area(); zoom = Math.max(least(), Math.min(9, zoom));
    var hx = Math.min(a.span / 2, W / 2 / zoom), hz = Math.min(a.span / 2, H / 2 / zoom);
    cx = Math.max(a.x + hx, Math.min(a.x + a.span - hx, cx)); cz = Math.max(a.z + hz, Math.min(a.z + a.span - hz, cz));
  }
  function ask() { if (!dirty && !sheet.hidden) { dirty = true; requestAnimationFrame(draw); } }
  function text(c, t, x, y, px, dark) {
    c.font = '700 ' + px + 'px -apple-system,"Roboto","Noto Sans KR",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = px * 0.3; c.strokeStyle = dark ? 'rgba(20,35,63,.9)' : 'rgba(255,252,240,.95)'; c.strokeText(t, x, y); c.fillStyle = dark ? '#fff' : '#2c2733'; c.fillText(t, x, y);
  }
  var taken = [];
  function room(x, y, w, h) { for (var i = 0; i < taken.length; i++) { var q = taken[i]; if (Math.abs(q[0] - x) * 2 < q[2] + w && Math.abs(q[1] - y) * 2 < q[3] + h) return false; } taken.push([x, y, w, h]); return true; }
  /** 표지 하나 — 겹치면 덜 중요한 것이 양보한다(이름 → 그림 순서로 뺀다) */
  function pin(c, p, r, fill, must) {
    var x = sx(p.x), y = sy(p.z);
    if (x < -40 || y < -40 || x > W + 40 || y > H + 40) return;
    if (!room(x, y, r * 2, r * 2) && !must) return;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = '#6b5b41'; c.stroke();
    c.font = Math.round(r * 1.12) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2c2733'; c.fillText(p.icon, x, y + 1);
    var px = must ? 14 : 12.5;
    if (room(x, y + r + 9, p.name.length * px * 0.95, 15) || must) text(c, p.name, x, y + r + 10, px, sky);
    hits.push({ x: x, y: y, r: Math.max(22, r + 5), p: p });
  }
  function home() { var h = window.PetLanding.homeSpot(); return h && !!h.sky === sky ? h : null; }
  function points() {
    var out = [];
    if (sky) {
      var yaw = M.rocket.HAB_YAW, H0 = M.rocket.HAB;
      WINGS.forEach(function (g) { var a = g[2] * Math.PI / 180 + yaw; out.push({ icon: g[0], name: g[1], x: H0[0] + Math.sin(a) * 215, z: H0[2] + Math.cos(a) * 215, r: 15 }); });
      out.push({ icon: '🛸', name: '우주 마을 광장', x: H0[0], z: H0[2] + 26, r: 15 });
    } else PLACES.forEach(function (q) { out.push({ icon: q[0], name: q[1], x: q[2], z: q[3], r: 15 }); });
    window.PetTransit.stops().forEach(function (s) {
      if (!!s.sky !== sky || zoom < (s.fair ? 1.5 : 0.8)) return;
      out.push({ icon: s.icon, name: s.fair ? s.name : s.name + (/역$|정류|승강장|착륙장|발사장|도킹장|탑승구|정상|항$/.test(s.name) ? '' : ' ' + ({ bus: '정류장', shut: '셔틀', heli: '헬기장' }[s.v] || '')), x: s.sx, z: s.sz, r: 12, kind: s.what });
    });
    if (!sky && zoom >= 2 && window.__debug) window.__debug.buildings.forEach(function (b) { if (b.kind !== 'house') out.push({ icon: { shop: '🏪', garage: '🚙', repair: '🔧', factory: '🏭', bank: '🏦', ticket: '🎟' }[b.kind] || '🏢', name: b.name, x: b.x, z: b.z, r: 11 }); });
    return out;
  }
  function arrow(c, x, y, face, fill) {
    c.save(); c.translate(x, y); c.rotate(Math.PI - face); c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 12); c.lineTo(0, 6); c.lineTo(-10, 12); c.closePath();
    c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.stroke(); c.restore();
  }
  function trail(c, pts, color) {
    if (!pts || pts.length < 2) return;
    c.lineJoin = c.lineCap = 'round';
    [['#fff', 9], [color || '#2f7dff', 5.5]].forEach(function (q) { c.beginPath(); pts.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](sx(p[0]), sy(p[1])); }); c.strokeStyle = q[0]; c.lineWidth = q[1]; c.stroke(); });
  }
  function draw() {
    dirty = false;
    if (sheet.hidden) return;
    var k = Math.min(3, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    hold();
    var c = cv.getContext('2d'), a = area(), im = pic(a.src), t = a.span / a.n;
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = a.back; c.fillRect(0, 0, W, H);
    if (im) c.drawImage(im, sx(a.x), sy(a.z), a.span * zoom, a.span * zoom);
    if (zoom * k > (sky ? 2 : 1.25)) {
      var i0 = Math.max(0, Math.floor((cx - W / 2 / zoom - a.x) / t)), i1 = Math.min(a.n - 1, Math.floor((cx + W / 2 / zoom - a.x) / t));
      var j0 = Math.max(0, Math.floor((cz - H / 2 / zoom - a.z) / t)), j1 = Math.min(a.n - 1, Math.floor((cz + H / 2 / zoom - a.z) / t));
      for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) { var q = pic('map/' + a.key + (j * a.n + i) + '.webp'); if (q) c.drawImage(q, sx(a.x + i * t), sy(a.z + j * t), t * zoom + 0.6, t * zoom + 0.6); }
    }
    taken = []; hits = [];
    var p = PM.playerPos(), nav = G.state(), h = home();
    // 길 — 안내 중이면 지금 따라가는 길, 고르는 중이면 미리보기
    var on = nav && !sel ? nav : plan;
    if (on) { trailLegs(c, on); }
    if (h) pin(c, h, 19, '#ffd23f', true);
    var goal = sel || (nav && nav.to);
    if (goal && !!goal.sky === sky && !(h && goal.name === h.name)) { var gx = sx(goal.x), gy = sy(goal.z); room(gx, gy - 14, 30, 40); c.beginPath(); c.arc(gx, gy - 24, 13, Math.PI * 0.8, Math.PI * 2.2); c.lineTo(gx, gy); c.closePath(); c.fillStyle = '#e5344b'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke(); c.beginPath(); c.arc(gx, gy - 25, 5, 0, 7); c.fillStyle = '#fff'; c.fill(); }
    points().forEach(function (q) { pin(c, q, q.r, '#fffaf0'); });
    PM.remotes().forEach(function (r) {
      if (r.blocked || (r.y > 1000) !== sky) return;
      var x = sx(r.x), y = sy(r.z); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = r.color || '#ffd23f'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); text(c, r.name, x, y + 19, 12.5, sky);
    });
    if (spy) spy = PT.lookout(p || {}) || null;
    if (spy && sky) { arrow(c, sx(spy.x), sy(spy.z), spy.face, '#2f8cff'); text(c, '보는 곳', sx(spy.x), sy(spy.z) + 24, 12.5, true); }
    if (p && (p.y > 1000) === sky) arrow(c, sx(p.x), sy(p.z), p.face, '#e5344b');
  }
  function trailLegs(c, on) {
    var S = window.PetTransit.stops(), mode = on.walkOnly;
    if (on.legs && !mode) on.legs.forEach(function (l) {
      var a = l.from < 0 ? null : S[l.from], b = l.to < 0 ? on.to : S[l.to];
      if (l.line < 0 && l.from < 0) return;                        // 첫 걷기는 진짜 길로 그린다
      if (!a || !b || !!a.sky !== sky || !!b.sky !== sky) return;
      c.setLineDash([2, 10]); c.lineCap = 'round'; c.beginPath(); c.moveTo(sx(a.sx), sy(a.sz)); c.lineTo(sx(b.sx === undefined ? b.x : b.sx), sy(b.sz === undefined ? b.z : b.sz)); c.lineWidth = 6; c.strokeStyle = l.line < 0 ? '#2f7dff' : '#f08a24'; c.stroke(); c.setLineDash([]);
    });
    if (on.path && on.sky === sky) trail(c, on.path);
  }

  // ------------------------------------------------------------ 고르기
  function why(m) { return m < 1000 ? Math.round(m) + 'm' : (m / 1000).toFixed(1) + 'km'; }
  function mins(s) { return s < 55 ? '1분 안에' : '약 ' + Math.max(1, Math.round(s / 60)) + '분'; }
  function pick(p) {
    sel = p; plan = null; card.hidden = false; $('mcName').textContent = (p.icon ? p.icon + ' ' : '📍 ') + p.name; $('mcInfo').textContent = '길을 찾는 중…'; $('mcSteps').textContent = '';
    ['mcRide', 'mcWalk', 'mcJump'].forEach(function (k) { $(k).hidden = k !== 'mcJump'; });
    ask(); var me = ++job;
    setTimeout(function () {
      if (me !== job || sel !== p) return;
      var r = G.find({ x: p.x, z: p.z, sky: sky, name: p.name, icon: p.icon });
      if (!r) { $('mcInfo').textContent = PM.playerPos() && PM.playerPos().ride ? '탈것에서 내리면 길을 찾을 수 있어요' : '걸어서는 갈 수 없는 곳이에요'; return; }
      plan = r; show();
    }, 40);
  }
  function show() {
    var r = plan, walk = r.walkM >= 0, by = r.legs.some(function (l) { return l.line >= 0; });
    r.walkOnly = !by;
    $('mcInfo').textContent = walk ? '걸어서 ' + why(r.walkM) + ' · ' + mins(r.walkM / G.PACE) : '탈것을 타야 갈 수 있어요';
    $('mcSteps').textContent = by ? r.text : '';
    $('mcRide').hidden = !by; $('mcRide').textContent = '탈것으로 ' + mins(r.total); $('mcWalk').hidden = !walk; $('mcWalk').textContent = by ? '걸어서 안내' : '길 안내'; $('mcWalk').className = by ? '' : 'main';
    ask();
  }
  function unpick() { sel = null; plan = null; job++; card.hidden = true; ask(); }
  function begin(walk) { if (!plan) return; G.start(plan, walk, true); close(); }
  $('mcRide').addEventListener('click', function () { begin(false); });
  $('mcWalk').addEventListener('click', function () { begin(true); });
  $('mcX').addEventListener('click', unpick);
  $('mcJump').addEventListener('click', function () { if (sel && PM.goTo(sel.x, sel.z, sky, sel.name)) { G.stop(); close(); } });
  function nearest(x, z) { var b = null, d = 1e9; (sky ? points() : PLACES.map(function (q) { return { name: q[1], x: q[2], z: q[3] }; })).forEach(function (q) { var e = Math.hypot(q.x - x, q.z - z); if (e < d) { d = e; b = q; } }); return b ? b.name + (d < 60 ? '' : ' 근처') : '고른 곳'; }
  function tap(x, y) {
    var best = null, d = 1e9;
    hits.forEach(function (h) { var e = Math.hypot(h.x - x, h.y - y); if (e < h.r && e < d) { d = e; best = h.p; } });
    if (best) { pick({ icon: best.icon, name: best.name, x: best.x, z: best.z, sky: sky }); return; }
    var wx = cx + (x - W / 2) / zoom, wz = cz + (y - H / 2) / zoom, a = area();
    if (wx > a.x && wz > a.z && wx < a.x + a.span && wz < a.z + a.span) pick({ name: nearest(wx, wz), x: wx, z: wz, sky: sky });
  }

  // ------------------------------------------------------------ 손가락
  var fingers = {}, moved = 0, wide = 0;
  function list() { return Object.keys(fingers).map(function (k) { return fingers[k]; }); }
  function zoomAt(x, y, k) { var wx = cx + (x - W / 2) / zoom, wz = cz + (y - H / 2) / zoom; zoom = Math.max(least(), Math.min(9, zoom * k)); cx = wx - (x - W / 2) / zoom; cz = wz - (y - H / 2) / zoom; ask(); }
  cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); if (!list().length) moved = 0; fingers[e.pointerId] = [e.offsetX, e.offsetY]; wide = 0; if (list().length > 1) moved = 99; });
  cv.addEventListener('pointermove', function (e) {
    var f = fingers[e.pointerId]; if (!f) return;
    var n = [e.offsetX, e.offsetY], l = list();
    if (l.length === 1) { moved += Math.abs(n[0] - f[0]) + Math.abs(n[1] - f[1]); if (moved > 9) { cx -= (n[0] - f[0]) / zoom; cz -= (n[1] - f[1]) / zoom; ask(); } }
    fingers[e.pointerId] = n;
    if (l.length === 2) {
      l = list(); var d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), mx = (l[0][0] + l[1][0]) / 2, my = (l[0][1] + l[1][1]) / 2;
      if (wide) { cx -= (mx - wide[1]) / zoom; cz -= (my - wide[2]) / zoom; zoomAt(mx, my, d / Math.max(1, wide[0])); }
      wide = [d, mx, my];
    }
  });
  function up(e) { if (!fingers[e.pointerId]) return; delete fingers[e.pointerId]; wide = 0; if (e.type === 'pointerup' && !list().length && moved <= 9) tap(e.offsetX, e.offsetY); }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  $('mapIn').addEventListener('click', function () { zoomAt(W / 2, H / 2, 1.7); });
  $('mapOut').addEventListener('click', function () { zoomAt(W / 2, H / 2, 1 / 1.7); });

  // ------------------------------------------------------------ 단추
  function lookAt(x, z, s, k) { if (sky !== !!s) { sky = !!s; unpick(); } cx = x; cz = z; if (k) zoom = k; label(); ask(); }
  function label() { $('mapSky').textContent = sky ? '🌏 땅 지도' : '🛸 우주 지도'; }
  $('mapMe').addEventListener('click', function () { var p = PM.playerPos(); if (p) lookAt(p.x, p.z, p.y > 1000, Math.max(zoom, 2.4)); });
  $('mapHome').addEventListener('click', function () { var h = window.PetLanding.homeSpot(); if (!h) return; lookAt(h.x, h.z, h.sky, Math.max(zoom, 2.4)); pick(h); });
  $('mapSky').addEventListener('click', function () { var s = !sky, a = s ? SPACE : GROUND; lookAt(a.x + a.span / 2, a.z + a.span / 2, s, 0.01); });
  $('mapWho').addEventListener('click', function () { drawer.hidden = !drawer.hidden; });
  var spy = null;                                  // 로봇은 땅에 두고 화면만 우주를 구경하는 자리
  function open(v) {
    if (!PM.isPiloting()) return;
    var p = PM.playerPos(); PM.closePanel(); window.PetLanding.closeHouse();
    sheet.hidden = false; drawer.hidden = true; unpick();
    W = cv.clientWidth; H = cv.clientHeight; spy = v || null; v = v || p; lookAt(v.x, v.z, v.y > 1000, Math.max(1, Math.min(W, H) / 420));
  }
  function close() { sheet.hidden = true; sel = null; plan = null; job++; card.hidden = true; }
  $('mapClose').addEventListener('click', close);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) close(); });
  window.addEventListener('resize', ask);
  setInterval(function () { if (sheet.hidden) return; if (!PM.isPiloting()) { close(); return; } var n = PM.remotes().length; $('mapWho').textContent = '👥 ' + (n + 1) + '명'; ask(); }, 400);

  window.PetMap = { open: open, close: close, pick: function (p) { sky = !!p.sky; pick(p); }, view: function () { return { sky: sky, x: cx, z: cz, zoom: zoom, sel: sel && sel.name, hits: hits.length }; } };
})();
