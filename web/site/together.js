/*!
 * 러스트 펫 GTP v5.10.0 — 🗺 함께 노는 지도 · 🌱 로봇 키우기 (together.js)
 *
 *  · 작은 지도: 내 둘레와 함께 있는 사람(노란 사람 표시). 누르면 마을 전체가 보이는 큰 지도가 열린다.
 *  · 큰 지도 아래 명단에서 그 사람 곁으로 가거나, 내 화면에서 감출 수 있다.
 *  · 키우기: 걷기·말하기·인사·명소·출석·새 만남을 러스트(grow.rs)가 경험치와 레벨로 바꾼다. 저장은 이 브라우저.
 *  · 지도 그림(village-map.webp)은 이 마을의 3D 를 하늘에서 그대로 찍은 것이다. x -380..1720 · z -600..1500
 */
(function () {
  'use strict';
  var PM = window.PetMulti, RP = window.RustPet;
  if (!PM || !RP) return;
  var X0 = -380, Z0 = -600, SPAN = 2100;
  var NEAR = 260;                       // 작은 지도에 담는 너비(m)
  var PLACES = [['해솔마을', 22, 1], ['미래시', 690, -110], ['금융허브', 890, 590], ['달빛 정원', 1200, 600],
    ['로켓 마을', 1128, 36], ['한옥 강변', 1130, 930], ['솔빛산', 80, 400], ['하늘공항', 1500, -110]];
  var SKY = [895, -370, 620];                   // 우주 마을 그림(space-map.webp)의 범위 x0 z0 너비
  var WINGS = [['천문대', 30], ['태양광', 90], ['가든 돔', 150], ['우주 호텔', 210], ['스마트팜', 270], ['도킹 항만', 330]];
  var img = new Image(), ready = false, simg = new Image(), sready = false;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ------------------------------------------------------------ 화면
  var mini = $('miniMap'), sheet = $('mapSheet'), big = $('mapBig'), list = $('mapPeople'), card = $('growCard');
  img.onload = function () { ready = true; };
  simg.onload = function () { sready = true; };
  // v5.13.1 — 지도 그림은 미리 받아 두고, 못 받으면 다시 받는다(예전에는 우주에 간 뒤에야 한 번만 받았다)
  function fetchMap(im, src) {
    var n = 0;
    im.onerror = function () { n++; setTimeout(function () { im.src = src + '?r=' + n; }, Math.min(20000, 1500 * n)); };
    im.src = src;
  }
  fetchMap(simg, 'space-map.webp');

  function dot(c, x, y, r, fill, line) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = r * 0.22; c.strokeStyle = line; c.stroke(); }
  function person(c, x, y, r) {
    dot(c, x, y, r, '#ffd23f', '#3b2503');
    c.fillStyle = '#3b2503';
    c.beginPath(); c.arc(x, y - r * 0.28, r * 0.31, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x, y + r * 0.6, r * 0.56, r * 0.48, 0, Math.PI, 0); c.fill();
  }
  function me(c, x, y, r, face, color) {
    c.save(); c.translate(x, y); c.rotate(Math.PI - face);
    c.beginPath(); c.moveTo(0, -r * 1.25); c.lineTo(r * 0.85, r); c.lineTo(0, r * 0.5); c.lineTo(-r * 0.85, r); c.closePath();
    c.fillStyle = color || '#f0495b'; c.fill(); c.lineWidth = r * 0.24; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.stroke(); c.restore();
  }
  function label(c, x, y, text, px, strong) {
    c.font = (strong ? '800 ' : '700 ') + px + 'px -apple-system,"Roboto","Noto Sans KR",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = px * 0.34; c.strokeStyle = strong ? '#3b2503' : 'rgba(255,252,240,.95)'; c.strokeText(text, x, y);
    c.fillStyle = strong ? '#ffe27a' : '#33402f'; c.fillText(text, x, y);
  }
  function canvas(cv) {
    var w = cv.clientWidth, k = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(cv.clientHeight * k); }
    var c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); return c;
  }
  function up(q) { return q.y > 1000; }          // 1,800m 위 우주 마을에 있는가
  function seen() { return PM.remotes().filter(function (r) { return !r.blocked; }); }

  /** 로봇은 땅에 두고 화면만 우주를 구경하는 중이면 그 보는 자리 (아니면 null) */
  function lookout(p) {
    var c = window.MV.camera;
    if (up(p) || p.ride || !c || c.position.y < 900) return null;
    var f = c.getWorldDirection(new window.THREE.Vector3());
    var m = function (v, a) { return Math.max(a + 48, Math.min(a + SKY[2] - 48, v)); };
    return { x: m(c.position.x, SKY[0]), y: c.position.y, z: m(c.position.z, SKY[1]), face: Math.atan2(f.x, f.z), view: true };
  }

  function drawMini(p) {
    if (p.view) { drawView(p); return; }
    var c = canvas(mini), w = mini.clientWidth, s = w / NEAR, k = 2048 / SPAN;
    c.fillStyle = '#9cc77d'; c.fillRect(0, 0, w, w);
    if (up(p)) {
      // 우주 마을 — 땅 지도 대신 원판·통로·6곳이 그려진 우주 지도
      c.fillStyle = '#14233f'; c.fillRect(0, 0, w, w);
      if (sready) c.drawImage(simg, w / 2 + (SKY[0] - p.x) * s, w / 2 + (SKY[1] - p.z) * s, SKY[2] * s, SKY[2] * s);
    } else if (ready) c.drawImage(img, (p.x - NEAR / 2 - X0) * k, (p.z - NEAR / 2 - Z0) * k, NEAR * k, NEAR * k, 0, 0, w, w);
    seen().filter(function (r) { return up(r) === up(p); }).forEach(function (r) {
      // 멀리 있는 사람은 지도 가장자리에 붙여 어느 쪽인지 알려 준다
      var dx = (r.x - p.x) * s, dz = (r.z - p.z) * s, m = w / 2 - 11, far = Math.max(Math.abs(dx), Math.abs(dz)) / m;
      if (far > 1) { dx /= far; dz /= far; }
      c.globalAlpha = far > 1 ? 0.8 : 1;
      person(c, w / 2 + dx, w / 2 + dz, far > 1 ? 7 : 9);
    });
    c.globalAlpha = 1;
    me(c, w / 2, w / 2, 8, p.face);
  }
  /** 우주 구경 — 우주 지도 전체에 보는 자리(파란 화살표)를 찍는다 */
  function drawView(p) {
    var c = canvas(mini), w = mini.clientWidth, q = w / SKY[2];
    c.fillStyle = '#14233f'; c.fillRect(0, 0, w, w);
    if (sready) c.drawImage(simg, 0, 0, w, w);
    seen().filter(up).forEach(function (r) { person(c, (r.x - SKY[0]) * q, (r.z - SKY[1]) * q, 6); });
    me(c, (p.x - SKY[0]) * q, (p.z - SKY[1]) * q, 7, p.face, '#2f8cff');
  }
  function drawBig(p) {
    var c = canvas(big), w = big.clientWidth, s = w / SPAN;
    if (p && up(p)) {
      var q = w / SKY[2], f = function (o) { return [(o.x - SKY[0]) * q, (o.z - SKY[1]) * q]; }, yaw = window.MV.rocket.HAB_YAW;
      c.fillStyle = '#14233f'; c.fillRect(0, 0, w, w);
      if (sready) c.drawImage(simg, 0, 0, w, w);
      WINGS.forEach(function (g) { var a = g[1] * Math.PI / 180 + yaw, m = f({ x: 1205 + Math.sin(a) * 225, z: -60 + Math.cos(a) * 225 }); label(c, m[0], m[1], g[0], w < 420 ? 12 : 14); });
      var dk = f({ x: 1205 + Math.sin(yaw) * 100, z: -60 + Math.cos(yaw) * 100 }); label(c, dk[0], dk[1], '🚀 도킹장', 12);
      seen().filter(up).forEach(function (r) { var m = f(r); person(c, m[0], m[1], 10); label(c, m[0], m[1] + 18, r.name, 11, true); });
      var z = f(p); me(c, z[0], z[1], 10, p.face, p.view && '#2f8cff'); if (p.view) label(c, z[0], z[1] + 18, '보는 곳', 12); return;
    }
    c.fillStyle = '#9cc77d'; c.fillRect(0, 0, w, w);
    if (ready) c.drawImage(img, 0, 0, w, w);
    PLACES.forEach(function (q) { label(c, (q[1] - X0) * s, (q[2] - Z0) * s - 15, q[0], w < 420 ? 11 : 13); });
    // 우주 마을은 지도 위쪽에 따로 떠 있는 섬으로 그린다
    var sx = w * 0.32, sy = w * 0.8, sk = w * 0.045 / 97;
    dot(c, sx, sy, w * 0.045, '#14233f', '#dff1ff'); label(c, sx, sy + w * 0.045 + 10, '우주 마을', w < 420 ? 11 : 13);
    function at(q) { return up(q) ? [sx + (q.x - 1205) * sk, sy + (q.z + 60) * sk] : [(q.x - X0) * s, (q.z - Z0) * s]; }
    seen().forEach(function (r) {
      var xy = at(r), x = xy[0], y = xy[1];
      person(c, x, y, 10); label(c, x, y + 18, r.name, 11, true);
    });
    if (p) { var m = at(p); me(c, m[0], m[1], 10, p.face); }
  }

  // ------------------------------------------------------------ 함께 있는 사람들
  function where(r) {
    var best = '', d0 = 1e9;
    if (r.y > 1000) return '우주 마을';
    PLACES.forEach(function (q) { var d = Math.hypot(q[1] - r.x, q[2] - r.z); if (d < d0) { d0 = d; best = q[0]; } });
    return best + (d0 < 140 ? '' : ' 근처');
  }
  var listKey = '';
  function people() {
    var all = PM.remotes();
    var key = JSON.stringify(all.map(function (r) { return [r.id, r.name, r.level, r.blocked, where(r)]; })) + PM.state().serverState;
    if (key === listKey) return;
    listKey = key;
    list.textContent = '';
    if (!all.length) {
      list.appendChild(el('p', 'mp-empty', PM.state().serverState === 'online' ? '지금은 나 혼자예요. 누가 들어오면 여기와 지도에 나타나요.' : '아직 다른 사람과 연결되지 않았어요. 인터넷이 돌아오면 저절로 이어져요.'));
      return;
    }
    all.forEach(function (r) {
      var row = el('div', 'mp-row' + (r.blocked ? ' off' : '')), t = el('div', 'mp-text');
      var i = el('i', 'mp-dot'); i.style.background = r.color; row.appendChild(i);
      t.appendChild(el('b', '', r.name));
      t.appendChild(el('small', '', r.blocked ? '내 화면에서 감췄어요' : 'Lv.' + r.level + ' · ' + (r.ride ? '탈것에 타고 있어요' : where(r))));
      row.appendChild(t);
      if (!r.blocked) {
        var go = el('button', 'mp-go', '곁으로 가기'); go.type = 'button';
        go.onclick = function () {
          var now = PM.remotes().filter(function (q) { return q.id === r.id; })[0];
          if (now && PM.warp(now.x + 2.4, now.z + 1.6, up(now))) close();
        };
        row.appendChild(go);
      }
      var b = el('button', 'mp-block', r.blocked ? '다시 보기' : '감추기'); b.type = 'button';
      b.onclick = function () { PM.block(r.id, !r.blocked); };
      row.appendChild(b);
      list.appendChild(row);
    });
  }
  function open() {
    if (!PM.isPiloting()) return;
    PM.closePanel();
    listKey = ''; sheet.hidden = false; people(); drawBig(PM.playerPos());
  }
  function close() { sheet.hidden = true; }
  mini.addEventListener('click', open);
  $('mapClose').addEventListener('click', close);
  sheet.addEventListener('click', function (ev) { if (ev.target === sheet) close(); });
  window.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
  PM.on('people', function () { if (!sheet.hidden) people(); });

  // ------------------------------------------------------------ 🌱 키우기
  var KEY = 'myGrow', WALK = 0, CHAT = 1, WAVE = 2, PLACE = 3, VISIT = 4, MEET = 5;
  var book = {}, who = '', now = null, walked = 0, last = null, met = {}, cool = {};
  function load() { book = {}; try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object') book = o; } catch (e) {} }
  load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch (e) {} }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function rec(id) { var r = book[id]; return r && typeof r === 'object' ? r : (book[id] = { xp: 0, day: '' }); }
  function show() {
    if (!now) return;
    $('growLv').textContent = 'Lv.' + now.level + ' ' + now.title;
    $('growBar').style.width = Math.min(100, now.have / now.need * 100) + '%';
    $('growXp').textContent = Math.floor(now.have) + ' / ' + now.need;
  }
  var toastTimer = 0;
  function toast(t) { var e = $('landToast'); e.textContent = t; e.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { e.hidden = true; }, 3600); }
  function earn(kind, amount) {
    if (!who) return;
    var r = rec(who), old = now ? now.level : 1;
    now = RP.grow(r.xp, kind, amount || 1) || now;
    if (!now) return;
    r.xp = now.xp; save(); show();
    if (now.level > old) {
      PM.setLevel(now.level);
      card.classList.remove('up'); void card.offsetWidth; card.classList.add('up');
      toast('🎉 레벨 ' + now.level + '! ' + now.title + ' — 로봇이 조금 자랐어요');
    }
  }
  /** 이 로봇으로 시작한다(landing.js 가 입장하기 직전에 부른다) */
  function start(id) {
    who = id; last = null; walked = 0; met = {};
    now = RP.grow(rec(id).xp, -1, 0);
    if (now) PM.setLevel(now.level);
    show();
    if (rec(id).day !== today()) { rec(id).day = today(); earn(VISIT); }
  }
  function peek(id) { return RP.grow(book[id] ? book[id].xp : 0, -1, 0); }
  function sometimes(kind, ms) { var t = Date.now(); if (t - (cool[kind] || 0) < ms) return; cool[kind] = t; earn(kind); }
  PM.on('did', function (what) { if (what === 'chat') sometimes(CHAT, 8000); else if (what === 'wave') sometimes(WAVE, 8000); });

  // ------------------------------------------------------------ 1초에 네 번
  setInterval(function () {
    var on = PM.isPiloting() && !document.body.classList.contains('landing'), p = on ? PM.playerPos() : null;
    if (on && !img.src) fetchMap(img, 'village-map.webp');
    var orbit = !!(window.MV.orbit && window.MV.orbit.active && window.MV.orbit.active());   // 지구 한 바퀴 — 마을 지도에 없는 곳
    mini.hidden = !on || orbit; card.hidden = !on || !who;
    if (!p) { close(); last = null; return; }
    var v = lookout(p);
    drawMini(v || p);
    if (!sheet.hidden) { drawBig(v || p); people(); }
    if (last) {
      var d = Math.hypot(p.x - last.x, p.z - last.z);
      if (d < 4 && !p.ride) walked += d;                       // 순간 이동은 걷기로 치지 않는다
      if (walked >= 10) { earn(WALK, walked); walked = 0; }
    }
    last = p;
    seen().forEach(function (r) {
      if (!met[r.id] && Math.hypot(r.x - p.x, r.z - p.z) < 12) { met[r.id] = 1; toast('🤝 ' + r.name + ' 님을 만났어요'); earn(MEET); }
    });
  }, 250);

  window.PetTogether = { reload: load, start: start, peek: peek, place: function () { earn(PLACE); }, openMap: open, info: function () { return { who: who, grow: now }; } };
})();
