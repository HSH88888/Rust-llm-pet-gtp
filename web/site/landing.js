/*!
 * 러스트 펫 GTP v5.9.22 — 🏡 웹 첫 화면(랜딩) · 시작 마을 7곳 선택 · 🏠 내 집(기본집 배정 · 구매/업그레이드)
 *
 *  · 웹 브라우저에서 열면 라이브 3D 마을이 배경으로 천천히 돌아가는 첫 화면이 먼저 뜬다.
 *    (안드로이드 WebView 는 pet3d.html 을 열고 landing.js 를 싣지 않는다 → 앱 흐름 그대로)
 *  · 첫 화면 버튼은 정확히 4개: 「내 로봇 만들기」 · 「내 로봇 고르기」 · 「마을 고르기」 · 「들어가기」
 *  · 「들어가기」 → 고른 로봇(새 로봇/기존 AI 로봇)으로 그 마을 한복판에 입장 + 3인칭 추격 카메라
 *    + 시작 마을 옆 깨끗한 집터에 「내 집」 배정(기본 1단계 · 아늑한 텐트).
 *  · 🏠 내 집 — 5단계 업그레이드(텐트 → 통나무 오두막 → 전원주택 → 기와 한옥 / 빌라 → 스카이 펜트하우스).
 *    시작 코인 100,000원 · 시작 보너스 · 매일 출석 · 산책 코인 · 명소 방문 보상으로 모아 업그레이드.
 *  · 저장은 이 브라우저 localStorage — `myRobot` · `myRobots` · `startVillage` · `myHouse`
 *    (나중에 Cloudflare D1 로 그대로 올릴 수 있는 JSON 모양).
 *  · pet3d.js(PetStage) · multi.js(PetMulti.enterNewAt / enterPossessAt) · hud.js 와만 느슨하게 붙는다.
 */
(function () {
  'use strict';

  var T = window.THREE;
  var PS = window.PetStage;
  var landing = document.getElementById('landing');
  if (!T || !PS || !landing) return;
  // 안드로이드 WebView(앱)는 첫 화면을 건너뛰고 마을을 바로 연다 — 이 파일이 없으므로 여기까지만.
  if (/; wv\)/i.test(navigator.userAgent || '') && !window.RustPet) return;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function tidy(s, max) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
      .trim().slice(0, max);
  }
  function won(n) {
    var m = Math.round(Number(n) || 0);
    return m.toLocaleString('ko-KR') + '원';
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function randName() {
    var A = ['반짝이는', '느긋한', '씩씩한', '포근한', '명랑한', '수줍은', '날쌘', '다정한', '용감한', '반가운'];
    var N = ['별봇', '구름봇', '다솜봇', '꼬마봇', '솜봇', '달빛봇', '산책봇', '참새봇', '해님봇', '호기심봇'];
    return A[(Math.random() * A.length) | 0] + ' ' + N[(Math.random() * N.length) | 0];
  }

  // ------------------------------------------------------------ 색 팔레트(8색)
  var PALETTE = [
    { name: '해바라기', hex: '#ffc83d', rgb: [255, 200, 61] },
    { name: '하늘', hex: '#4cc9f0', rgb: [76, 201, 240] },
    { name: '민트', hex: '#52d6a4', rgb: [82, 214, 164] },
    { name: '핑크', hex: '#ff6b9d', rgb: [255, 107, 157] },
    { name: '보라', hex: '#9b7bff', rgb: [155, 123, 255] },
    { name: '주황', hex: '#ff8a3d', rgb: [255, 138, 61] },
    { name: '연초록', hex: '#8fd46a', rgb: [143, 212, 106] },
    { name: '구름', hex: '#ece9f5', rgb: [236, 233, 245] }
  ];
  function lighten(rgb, d) {
    return [Math.min(255, rgb[0] + d), Math.min(255, rgb[1] + d), Math.min(255, rgb[2] + d)];
  }

  // ------------------------------------------------------------ 시작 마을 7곳
  //  spawn · lot 은 Playwright 로 주변 장애물(raycast)을 훑어 고른 깨끗한 자리.
  var VILLAGES = [
    { id: 'haesol', name: '해솔마을', sub: '중앙공원 · 분수', art: '⛲', desc: '여섯 동산 정원과 분수 광장이 있는 첫 마을',
      cx: 22, cz: 1.5, spawn: { x: 28, z: 1.5 }, lot: { x: 22, z: 14.5 }, view: { dist: 78, el: 0.56 } },
    { id: 'mirae', name: '미래시', sub: '대공원 · 분수 광장', art: '🌳', desc: '피크닉 숲과 유리 온실이 있는 대공원 마을',
      cx: 680, cz: -110, spawn: { x: 686.1, z: -95.2 }, lot: { x: 702.2, z: -100.8 }, view: { dist: 88, el: 0.52 } },
    { id: 'hub', name: '금융허브', sub: '맨해튼 102동 · 중앙역', art: '🏙️', desc: '마천루 102동과 중앙역이 선 국제도시',
      cx: 890, cz: 590, spawn: { x: 906, z: 590 }, lot: { x: 926, z: 590 }, view: { dist: 150, el: 0.32 } },
    { id: 'district', name: '달빛 정원', sub: '연못 · 정원 주택 50채', art: '🌷', desc: '꽃과 연못, 정원 주택 50채가 모인 마을',
      cx: 1200, cz: 600, spawn: { x: 1200, z: 618.4 }, lot: { x: 1189.3, z: 625.9 }, view: { dist: 86, el: 0.5 } },
    { id: 'rocket', name: '로켓 마을', sub: '스타쉽 · 궤도 발사대', art: '🚀', desc: '스타쉽과 궤도 발사대, 에코 헥사 콜로니',
      cx: 1128, cz: 36, spawn: { x: 1148, z: 36 }, lot: { x: 1138, z: 53.3 }, view: { dist: 112, el: 0.42 } },
    { id: 'hanok', name: '한옥 강변 마을', sub: '100채 · 아치형 나무 다리', art: '🏯', desc: '강굽이 양쪽 기와·초가 100채와 아치 다리',
      cx: 1130, cz: 930, spawn: { x: 1136, z: 930 }, lot: { x: 1130, z: 943 }, view: { dist: 86, el: 0.5 } },
    { id: 'space', name: '우주 마을', sub: '에코 헥사 스카이 시티', art: '🛸', desc: '1,800m 궤도의 10배 확장 유리 스카이 시티',
      cx: 1205, cz: -60, spawn: { x: 1233.6, z: -48.1 }, lot: { x: 1243, z: -60 }, view: { dist: 150, el: 0.3 } }
  ];
  function villageById(id) {
    for (var i = 0; i < VILLAGES.length; i++) if (VILLAGES[i].id === id) return VILLAGES[i];
    return VILLAGES[0];
  }

  // ------------------------------------------------------------ 집 5단계
  var TIERS = [
    { n: 1, name: '아늑한 텐트', short: '텐트', icon: '⛺', cost: 0 },
    { n: 2, name: '통나무 오두막', short: '오두막', icon: '🛖', cost: 300000 },
    { n: 3, name: '전원주택', short: '전원주택', icon: '🏡', cost: 1000000 },
    { n: 4, name: '기와 한옥 / 빌라', short: '한옥', icon: '🏯', cost: 3000000 },
    { n: 5, name: '스카이 펜트하우스', short: '펜트하우스', icon: '🏙️', cost: 10000000 }
  ];
  var START_COINS = 100000;
  var STARTER_BONUS = 200000;
  var CHECKIN_BONUS = 100000;
  var STAMP_BONUS = 50000;
  var WALK_STEP = 100;        // 100m 마다
  var WALK_COINS = 2000;
  var STAMP_R = 36;

  // ------------------------------------------------------------ 저장(localStorage)
  var K_RESUME = 'myResume';
  var K_ROBOT = 'myRobot', K_ROBOTS = 'myRobots', K_VILLAGE = 'startVillage', K_HOUSE = 'myHouse';
  function lsGet(k) { try { var raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  function paletteOf(idx) { return PALETTE[clamp(idx | 0, 0, PALETTE.length - 1)]; }
  function robotColor(r) {
    var p = paletteOf(r && r.colorIdx);
    if (r && r.rgb && r.rgb.length === 3) {
      return { hex: r.hex || p.hex, rgb: r.rgb, accent: r.accent || lighten(r.rgb, 46), colorIdx: r.colorIdx | 0, colorName: r.colorName || p.name };
    }
    return { hex: p.hex, rgb: p.rgb.slice(), accent: lighten(p.rgb, 46), colorIdx: r ? (r.colorIdx | 0) : 0, colorName: p.name };
  }
  function makeCustomRobot(name, colorIdx) {
    var p = paletteOf(colorIdx);
    return { kind: 'custom', name: name, colorIdx: colorIdx | 0, colorName: p.name, hex: p.hex, rgb: p.rgb.slice(), accent: lighten(p.rgb, 46) };
  }
  function loadRobot() {
    var r = lsGet(K_ROBOT);
    if (r && typeof r === 'object' && (r.kind === 'ai' || r.kind === 'custom') && r.name) {
      if (r.kind === 'ai') { if (typeof r.petId === 'number') return r; }
      else return makeCustomRobot(tidy(r.name, 12) || randName(), r.colorIdx | 0);
    }
    return null;
  }
  function loadRobots() {
    var list = lsGet(K_ROBOTS);
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (q && typeof q === 'object' && q.name) out.push(makeCustomRobot(tidy(q.name, 12) || randName(), q.colorIdx | 0));
    }
    return out.slice(0, 8);
  }
  function saveRobots(list) { lsSet(K_ROBOTS, list.map(function (r) { return { name: r.name, colorIdx: r.colorIdx | 0, savedAt: r.savedAt || Date.now() }; })); }

  var state = { robot: null, robots: [], village: 'haesol', house: null };

  function loadAll() {
    state.robot = loadRobot();
    if (!state.robot) {
      state.robot = makeCustomRobot(randName(), (Math.random() * PALETTE.length) | 0);
      lsSet(K_ROBOT, state.robot);
    }
    state.robots = loadRobots();
    if (!state.robots.length) { state.robots.push(makeCustomRobot(state.robot.name, state.robot.colorIdx)); saveRobots(state.robots); }
    var v = null;
    try { v = localStorage.getItem(K_VILLAGE); } catch (e) {}
    if (v) { try { if (v.charAt(0) === '"') v = JSON.parse(v); } catch (e2) {} }
    state.village = villageById(v || 'haesol').id;
    var h = lsGet(K_HOUSE);
    if (!h || typeof h !== 'object') h = {};
    state.house = {
      tier: clamp(h.tier | 0, 1, 5) || 1,
      coins: (typeof h.coins === 'number' && isFinite(h.coins)) ? Math.max(0, Math.round(h.coins)) : START_COINS,
      starterClaimed: !!h.starterClaimed,
      checkinDay: typeof h.checkinDay === 'string' ? h.checkinDay : '',
      stamps: (h.stamps && typeof h.stamps === 'object') ? h.stamps : {},
      odo: Number(h.odo) || 0,
      upgradedAt: Number(h.upgradedAt) || 0
    };
  }
  function saveHouse() {
    lsSet(K_HOUSE, {
      tier: state.house.tier, coins: state.house.coins,
      starterClaimed: state.house.starterClaimed, checkinDay: state.house.checkinDay,
      stamps: state.house.stamps, odo: +state.house.odo.toFixed(2), upgradedAt: state.house.upgradedAt
    });
  }
  function saveRobot() { lsSet(K_ROBOT, state.robot); }
  function saveVillage() { try { localStorage.setItem(K_VILLAGE, state.village); } catch (e) {} }

  // ------------------------------------------------------------ 토스트
  var toastTimer = 0;
  function landToast(text) {
    var el = $('landToast');
    if (!el || !text) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  // ------------------------------------------------------------ 첫 화면 갱신
  function refreshChip() {
    var r = state.robot, v = villageById(state.village), c = robotColor(r);
    $('lcDot').style.background = c.hex;
    $('lcName').textContent = r.name;
    $('lcMode').textContent = r.kind === 'ai' ? ('기존 로봇 · ' + r.name) : '새 로봇';
    $('lcVillage').textContent = v.art + ' ' + v.name;
  }

  // ------------------------------------------------------------ 시트(내 로봇 만들기 · 고르기 · 마을 고르기)
  var SHEETS = ['lsCreate', 'lsPick', 'lsVillage', 'lsSaveSheet'];
  function closeSheets() {
    for (var i = 0; i < SHEETS.length; i++) { var s = $(SHEETS[i]); if (s) s.hidden = true; }
  }
  function openSheet(id) {
    closeSheets();
    var s = $(id);
    if (!s) return;
    s.hidden = false;
    if (id === 'lsCreate') renderCreate();
    else if (id === 'lsPick') { renderPickTabs(); renderMine(); renderPetList(''); }
    else if (id === 'lsVillage') { renderVillages(); refreshOnline(); }
  }
  function anySheetOpen() {
    for (var i = 0; i < SHEETS.length; i++) { var s = $(SHEETS[i]); if (s && !s.hidden) return true; }
    return false;
  }

  // ── 내 로봇 만들기
  var createColor = 0;
  function renderCreate() {
    var r = state.robot;
    createColor = (r && r.kind === 'custom') ? (r.colorIdx | 0) : clamp(createColor | 0, 0, PALETTE.length - 1);
    var inp = $('lsName');
    inp.value = (r && r.kind === 'custom') ? r.name : randName();
    var box = $('lsColors');
    box.innerHTML = PALETTE.map(function (p, i) {
      return '<button type="button" class="lb-sw' + (i === createColor ? ' on' : '') + '" data-sw="' + i + '" title="' + esc(p.name) + '" style="background:' + p.hex + '" aria-label="' + esc(p.name) + '"></button>';
    }).join('');
    updateCreatePreview();
  }
  function updateCreatePreview() {
    var nm = tidy($('lsName').value, 12) || randName();
    $('lsDot').style.background = paletteOf(createColor).hex;
    $('lsPreviewName').textContent = nm;
  }
  function saveCreate() {
    var nm = tidy($('lsName').value, 12) || randName();
    var r = makeCustomRobot(nm, createColor);
    state.robot = r;
    saveRobot();
    // 내 로봇 목록(최대 8) — 같은 이름·색은 맨 앞으로
    var list = state.robots.filter(function (q) { return !(q.name === r.name && (q.colorIdx | 0) === (r.colorIdx | 0)); });
    list.unshift(r);
    state.robots = list.slice(0, 8);
    saveRobots(state.robots);
    refreshChip();
    closeSheets();
    landToast('🛠 내 로봇 “' + r.name + '” 완성! 첫 화면에 고른 로봇으로 저장됐어요');
  }

  // ── 내 로봇 고르기
  var pickTab = 'mine';
  function renderPickTabs() {
    $('lsTabMine').classList.toggle('on', pickTab === 'mine');
    $('lsTabAi').classList.toggle('on', pickTab === 'ai');
    $('lsPickMine').hidden = pickTab !== 'mine';
    $('lsPickAi').hidden = pickTab !== 'ai';
    if (pickTab === 'ai') { renderQuick(); renderPetList($('lsSearch').value || ''); }
  }
  function renderMine() {
    var box = $('lsPickMine');
    var cur = state.robot;
    var html = '<div class="lb-pets">';
    state.robots.forEach(function (q, i) {
      var on = cur && cur.kind === 'custom' && cur.name === q.name && (cur.colorIdx | 0) === (q.colorIdx | 0);
      html += '<button type="button" class="lb-pet' + (on ? ' on' : '') + '" data-mine="' + i + '">' +
        '<span class="lb-pdot" style="background:' + q.hex + '"></span><b>' + esc(q.name) + '</b><small>내 로봇 · ' + esc(paletteOf(q.colorIdx).name) + '</small></button>';
    });
    if (cur && cur.kind === 'ai') {
      html += '<button type="button" class="lb-pet on" data-mine="ai">' +
        '<span class="lb-pdot" style="background:' + robotColor(cur).hex + '"></span><b>' + esc(cur.name) + '</b><small>마을 AI 로봇</small></button>';
    }
    html += '</div>';
    html += '<div class="lb-foot"><button type="button" class="lb-save" id="lsNewRobot">＋ 새 로봇 만들기</button></div>';
    box.innerHTML = html;
  }
  function chooseMine(i) {
    if (i === 'ai') { closeSheets(); return; }
    var q = state.robots[i | 0];
    if (!q) return;
    state.robot = makeCustomRobot(q.name, q.colorIdx);
    saveRobot();
    refreshChip();
    closeSheets();
    landToast('🤖 “' + q.name + '” 로봇을 골랐어요');
  }
  function allPets() {
    if (PS && PS.pets) { try { var a = PS.pets(); if (a && a.length) return a; } catch (e) {} }
    if (window.RustPet && window.RustPet.game && window.RustPet.game.world) return window.RustPet.game.world.pets || [];
    return [];
  }
  function renderQuick() {
    var box = $('lsQuick');
    if (box.childNodes.length) return;
    var names = ['모모', '루루', '라엘'];
    box.innerHTML = '<span class="lb-qlabel">빠른 선택</span>' + names.map(function (n) {
      return '<button type="button" data-quick="' + esc(n) + '">' + esc(n) + '</button>';
    }).join('');
  }
  var petRenderCap = 60;
  function renderPetList(query) {
    var box = $('lsPetList');
    if (!box) return;
    var pets = allPets();
    if (!pets.length) { box.innerHTML = '<div class="lb-empty">마을을 불러오는 중이에요… 잠시 뒤 다시 열어 주세요</div>'; return; }
    var q = tidy(query, 16).toLowerCase();
    var cur = state.robot;
    var rows = [];
    for (var i = 0; i < pets.length && rows.length < petRenderCap; i++) {
      var p = pets[i];
      if (q && String(p.name || '').toLowerCase().indexOf(q) < 0) continue;
      var on = cur && cur.kind === 'ai' && cur.petId === p.id;
      rows.push('<button type="button" class="lb-pet' + (on ? ' on' : '') + '" data-ai="' + i + '"><b>' + esc(p.name) + ' <small>#' + p.id + '</small></b><small>' +
        esc((p.houseName || '마을') + ' · ' + (p.atHome ? '집에서 쉬는 중' : (p.state && p.state.name ? p.state.name : '산책 중'))) + '</small></button>');
    }
    var html = rows.join('');
    var total = pets.length;
    var matched = 0;
    for (var j = 0; j < total; j++) if (!q || String(pets[j].name || '').toLowerCase().indexOf(q) >= 0) matched++;
    if (!rows.length) html = '<div class="lb-empty">“' + esc(query) + '” 이름의 로봇이 없어요</div>';
    else if (matched > rows.length) html += '<div class="lb-empty">검색 결과 ' + matched + '마리 중 ' + rows.length + '마리만 보여요 — 이름을 더 입력해 보세요</div>';
    box.innerHTML = html;
  }
  function chooseAi(idx) {
    var pets = allPets();
    var p = pets[idx | 0];
    if (!p) return;
    var colorIdx = (p.id | 0) % PALETTE.length;
    var c = paletteOf(colorIdx);
    state.robot = { kind: 'ai', petId: p.id | 0, name: p.name, nick: '나', colorIdx: colorIdx, colorName: c.name, hex: c.hex, rgb: c.rgb.slice(), accent: lighten(c.rgb, 46) };
    saveRobot();
    refreshChip();
    closeSheets();
    landToast('🎭 마을의 AI 로봇 “' + p.name + '”을(를) 골랐어요 — 들어가면 그 로봇이 돼요');
  }
  function quickPick(name) {
    var pets = allPets();
    for (var i = 0; i < pets.length; i++) if (pets[i].name === name) { chooseAi(i); return; }
    landToast('“' + name + '” 로봇을 아직 못 찾았어요');
  }

  // ── 마을 고르기 (시각 카드 7장)
  function renderVillages() {
    var box = $('lsVillages');
    if (!box) return;
    var online = (window.PetMulti && window.PetMulti.lobbyCount) ? window.PetMulti.lobbyCount() : { configured: false, online: -1 };
    var badge = function () {
      if (!online.configured) return '⚪ 솔로';
      if (online.online > 0) return '🟢 ' + online.online + '명 접속';
      if (online.online === 0) return '🟢 0명 접속';
      return '🟢 접속 가능';
    };
    box.innerHTML = VILLAGES.map(function (v) {
      var on = v.id === state.village;
      return '<button type="button" class="lb-vcard v-' + v.id + (on ? ' on' : '') + '" data-village="' + v.id + '">' +
        '<span class="lb-von">' + badge() + '</span>' +
        '<span class="lb-vart" aria-hidden="true">' + v.art + '</span>' +
        '<b>' + esc(v.name) + '</b><small>' + esc(v.sub) + '</small></button>';
    }).join('');
  }
  function refreshOnline() {
    var el = $('lsOnline');
    if (!el) return;
    var online = (window.PetMulti && window.PetMulti.lobbyCount) ? window.PetMulti.lobbyCount() : { configured: false, online: -1 };
    if (window.PetMulti && window.PetMulti.refreshLobby) window.PetMulti.refreshLobby();
    if (!online.configured) el.textContent = '⚪ 솔로 체험 모드 — 지금은 나 혼자 마을을 누비고, 서버를 연결하면 접속 인원이 표시돼요';
    else if (online.online > 0) el.textContent = '🟢 지금 마을에 ' + online.online + '명이 놀고 있어요';
    else el.textContent = '🟢 멀티 서버가 연결돼 있어요 — 친구와 함께 놀 수 있어요';
  }
  function chooseVillage(id) {
    state.village = villageById(id).id;
    saveVillage();
    refreshChip();
    closeSheets();
    orbit.az = -0.35;
    landToast('🧭 ' + villageById(state.village).name + ' — 「들어가기」를 누르면 이 마을로 바로 들어가요');
  }

  // ------------------------------------------------------------ 🏠 내 집 — 3D 집 (저장 거한 기하·재질 재사용)
  var GEO = null;
  function G() {
    if (!GEO) GEO = {
      box: new T.BoxGeometry(1, 1, 1),
      cyl: new T.CylinderGeometry(1, 1, 1, 10),
      cone4: new T.ConeGeometry(1, 1, 4),
      sph: new T.SphereGeometry(1, 10, 7)
    };
    return GEO;
  }
  function hmat(color, o) {
    if (window.MV && window.MV.mat) return window.MV.mat(color, o || { rough: 0.85 });
    return new T.MeshStandardMaterial({ color: color, roughness: 0.85 });
  }
  var EMIT = { rough: 0.4, emissive: 0x6cc4ff, emissiveIntensity: 0.85 };
  var WARM = { rough: 0.5, emissive: 0xffb84d, emissiveIntensity: 0.9 };
  function HBox(g, w, h, d, x, y, z, color, o) {
    var m = new T.Mesh(G().box, hmat(color, o));
    m.position.set(x, y, z); m.scale.set(w, h, d);
    m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function HCyl(g, r, h, x, y, z, color, o) {
    var m = new T.Mesh(G().cyl, hmat(color, o));
    m.position.set(x, y, z); m.scale.set(r, h, r);
    m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function HSph(g, r, x, y, z, color, o) {
    var m = new T.Mesh(G().sph, hmat(color, o));
    m.position.set(x, y, z); m.scale.setScalar(r);
    m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function HCone(g, r, h, x, y, z, color, o) {
    var m = new T.Mesh(G().cone4, hmat(color, o));
    m.position.set(x, y, z); m.scale.set(r, h, r); m.rotation.y = Math.PI / 4;
    m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }

  function buildTierMesh(tier) {
    var g = new T.Group();
    if (tier === 1) {
      // 1단계 · 아늑한 텐트
      HBox(g, 6.0, 0.14, 6.0, 0, 0.07, 0, 0xdccb9f);
      HBox(g, 5.6, 0.1, 5.6, 0, 0.16, 0, 0x9fd274);
      var slL = HBox(g, 0.16, 3.4, 3.3, -1.35, 1.35, 0, 0xf7dcab); slL.rotation.z = -0.92;
      var slR = HBox(g, 0.16, 3.4, 3.3, 1.35, 1.35, 0, 0xf7dcab); slR.rotation.z = 0.92;
      HBox(g, 3.3, 2.0, 0.14, 0, 1.15, -1.6, 0xe6c891);
      HBox(g, 1.15, 1.9, 0.14, 0, 1.05, 1.55, 0x6d4d33);
      HBox(g, 1.4, 0.22, 0.2, 0, 2.06, 1.55, 0xd5643f);
      var pole = HCyl(g, 0.07, 3.5, 0, 2.32, 0, 0x8a5a3c); pole.rotation.x = Math.PI / 2;
      HBox(g, 0.07, 0.9, 0.07, 0, 2.72, 0.9, 0x8a5a3c);
      HCone(g, 0.34, 0.7, 0, 3.0, 0.9, 0xff6b5a);
      HSph(g, 0.26, 1.95, 0.55, 1.95, 0xffe28a, WARM);
      HBox(g, 0.62, 0.62, 0.62, -2.15, 0.47, 1.6, 0xb98b5a);
      HBox(g, 0.52, 0.52, 0.52, -1.55, 0.42, 2.05, 0xa77a4c);
      return { g: g, top: 3.5 };
    }
    if (tier === 2) {
      // 2단계 · 통나무 오두막
      HBox(g, 6.0, 0.14, 6.0, 0, 0.07, 0, 0xd9c9a4);
      HBox(g, 4.9, 0.55, 4.3, 0, 0.42, 0, 0x9b978c);
      HBox(g, 4.2, 2.4, 3.6, 0, 2.0, 0, 0xa86b3d);
      for (var ly = 0.95; ly < 3.05; ly += 0.42) HBox(g, 4.34, 0.12, 3.74, 0, ly, 0, 0x8b5531);
      [[-2.1, -1.8], [2.1, -1.8], [-2.1, 1.8], [2.1, 1.8]].forEach(function (p) { HCyl(g, 0.17, 2.5, p[0], 2.0, p[1], 0x7a4a2b); });
      var r1 = HBox(g, 5.3, 0.24, 2.9, 0, 3.55, -1.12, 0x8b4a2f); r1.rotation.x = 0.72;
      var r2 = HBox(g, 5.3, 0.24, 2.9, 0, 3.55, 1.12, 0x8b4a2f); r2.rotation.x = -0.72;
      HBox(g, 0.34, 0.34, 4.9, 0, 4.42, 0, 0x6e3b25);
      HBox(g, 0.98, 2.0, 0.14, 0, 1.35, 1.86, 0x563521);
      HBox(g, 0.85, 0.85, 0.12, 1.35, 2.35, 1.82, 0xffe08a, WARM);
      HBox(g, 0.85, 0.85, 0.12, -1.35, 2.35, 1.82, 0xffe08a, WARM);
      HBox(g, 0.6, 1.8, 0.6, -1.55, 4.35, -0.5, 0xb1a89b);
      HBox(g, 2.6, 0.14, 1.1, 1.7, 0.75, 2.35, 0xbc8e5a);
      return { g: g, top: 4.8 };
    }
    if (tier === 3) {
      // 3단계 · 전원주택
      HBox(g, 6.2, 0.16, 6.2, 0, 0.08, 0, 0xdccaa8);
      HBox(g, 3.0, 0.16, 1.0, 0, 0.16, 2.55, 0xe9d9b8);
      HBox(g, 4.9, 3.9, 4.3, 0, 2.1, 0, 0xf6efe0);
      HBox(g, 5.5, 0.26, 4.9, 0, 4.22, 0, 0xb54a34);
      var roof = HCone(g, 1, 1, 0, 5.55, 0, 0xc8593f); roof.scale.set(4.0, 2.2, 3.5); roof.rotation.y = Math.PI / 4;
      HBox(g, 0.56, 1.5, 0.56, 1.6, 5.65, -0.6, 0xd9d1c4);
      HBox(g, 1.0, 2.05, 0.14, 0, 1.25, 2.17, 0x7a4a36);
      HBox(g, 0.34, 0.34, 0.1, 0.34, 1.25, 2.26, 0xffd166, WARM);
      HBox(g, 1.0, 0.95, 0.12, -1.45, 2.5, 2.14, 0x9ad7ff, EMIT);
      HBox(g, 1.0, 0.95, 0.12, 1.45, 2.5, 2.14, 0x9ad7ff, EMIT);
      HBox(g, 1.0, 0.95, 0.12, -1.45, 3.7, 2.14, 0x9ad7ff, EMIT);
      HBox(g, 1.0, 0.95, 0.12, 1.45, 3.7, 2.14, 0x9ad7ff, EMIT);
      HBox(g, 0.12, 0.95, 1.1, 2.46, 2.6, 0.4, 0x9ad7ff, EMIT);
      HCyl(g, 0.12, 1.0, -2.35, 0.7, 2.45, 0x7a5334);
      HSph(g, 0.8, -2.35, 1.5, 2.45, 0x5fae5a);
      HCyl(g, 0.1, 0.8, 2.4, 0.6, 2.5, 0x7a5334);
      HSph(g, 0.62, 2.4, 1.25, 2.5, 0x74bd65);
      HBox(g, 2.2, 0.16, 0.7, 0, 0.2, 2.75, 0xf6b6c6);
      return { g: g, top: 6.7 };
    }
    if (tier === 4) {
      // 4단계 · 기와 한옥 / 빌라
      HBox(g, 6.8, 0.2, 6.0, 0, 0.1, 0, 0xd9d2c2);
      HBox(g, 5.6, 0.6, 4.8, 0, 0.5, 0, 0xcfc7b4);
      HBox(g, 4.5, 2.45, 3.9, 0, 2.0, 0, 0xf2ead8);
      [[-2.2, -1.85], [2.2, -1.85], [-2.2, 1.85], [2.2, 1.85], [-0.75, 1.95], [0.75, 1.95]].forEach(function (p) { HCyl(g, 0.2, 2.7, p[0], 1.9, p[1], 0x8a5a3c); });
      HBox(g, 5.2, 0.26, 0.3, 0, 3.25, 1.95, 0x9a4f38);
      var rf1 = HBox(g, 7.0, 0.28, 3.5, 0, 4.35, -1.55, 0x4a5560); rf1.rotation.x = 0.56;
      var rf2 = HBox(g, 7.0, 0.28, 3.5, 0, 4.35, 1.55, 0x4a5560); rf2.rotation.x = -0.56;
      HBox(g, 7.4, 0.42, 0.6, 0, 5.3, 0, 0x39424b);
      HBox(g, 7.5, 0.16, 0.5, 0, 5.56, 0, 0x2f373f);
      HBox(g, 7.2, 0.14, 0.42, 0, 3.36, 3.06, 0x39424b);
      HBox(g, 7.2, 0.14, 0.42, 0, 3.36, -3.06, 0x39424b);
      HBox(g, 0.95, 1.9, 0.14, 0, 1.5, 1.98, 0x7a4a36);
      HBox(g, 1.5, 0.85, 0.12, -1.5, 2.25, 1.98, 0xe8c98a);
      HBox(g, 1.5, 0.85, 0.12, 1.5, 2.25, 1.98, 0xe8c98a);
      HBox(g, 0.12, 0.85, 1.3, 2.28, 2.25, 0, 0xe8c98a);
      HBox(g, 6.6, 0.6, 0.3, 0, 0.3, 3.2, 0xb9b2a2);
      HBox(g, 0.3, 0.6, 4.0, -3.25, 0.3, 1.2, 0xb9b2a2);
      HBox(g, 0.3, 0.6, 4.0, 3.25, 0.3, 1.2, 0xb9b2a2);
      HCyl(g, 0.14, 1.2, -2.4, 0.9, 2.6, 0x7a5334);
      HSph(g, 0.85, -2.4, 1.85, 2.6, 0x3d8a4e);
      return { g: g, top: 6.0 };
    }
    // 5단계 · 스카이 펜트하우스
    HBox(g, 7.4, 0.4, 7.4, 0, 0.2, 0, 0xe7edf3);
    HBox(g, 5.4, 0.5, 5.4, 0, 0.65, 0, 0xc7d3de);
    HBox(g, 4.8, 11.5, 4.8, 0, 6.4, 0, 0x4a93d6, { rough: 0.3, metal: 0.35 });
    [[-2.42, -2.42], [2.42, -2.42], [-2.42, 2.42], [2.42, 2.42]].forEach(function (p) { HBox(g, 0.34, 11.6, 0.34, p[0], 6.4, p[1], 0xf4f8fb); });
    for (var wy = 2.4; wy < 11.4; wy += 2.2) {
      HBox(g, 4.3, 0.7, 0.1, 0, wy, 2.46, 0xbfe8ff, EMIT);
      HBox(g, 4.3, 0.7, 0.1, 0, wy, -2.46, 0xbfe8ff, EMIT);
      HBox(g, 0.1, 0.7, 4.3, 2.46, wy, 0, 0xbfe8ff, EMIT);
      HBox(g, 0.1, 0.7, 4.3, -2.46, wy, 0, 0xbfe8ff, EMIT);
    }
    HBox(g, 6.6, 0.4, 6.6, 0, 12.4, 0, 0xf1f5f9);
    HBox(g, 6.6, 0.5, 0.16, 0, 12.85, 3.22, 0x9fc4e4);
    HBox(g, 6.6, 0.5, 0.16, 0, 12.85, -3.22, 0x9fc4e4);
    HBox(g, 0.16, 0.5, 6.6, 3.22, 12.85, 0, 0x9fc4e4);
    HBox(g, 0.16, 0.5, 6.6, -3.22, 12.85, 0, 0x9fc4e4);
    HBox(g, 2.2, 0.18, 1.4, -1.4, 12.7, -1.3, 0x6fbe63);
    HSph(g, 0.85, -1.9, 13.4, -1.3, 0x58b05a);
    HCyl(g, 0.12, 1.2, 1.7, 13.2, 0.9, 0x8a5a3c);
    HCone(g, 1.0, 0.7, 1.7, 14.1, 0.9, 0xff7a6b);
    HCyl(g, 0.1, 3.4, 0, 14.2, -2.2, 0xd8e2ec);
    HSph(g, 0.34, 0, 16.0, -2.2, 0xffd166, WARM);
    return { g: g, top: 16.4 };
  }

  // ------------------------------------------------------------ 내 집 놓기 · 다시 짓기
  var houseGroup = null, houseMeta = null, houseShown = false, houseVillageId = 'haesol', houseLot = null;

  function removeHouse() {
    if (houseGroup && houseGroup.parent) houseGroup.parent.remove(houseGroup);
    houseGroup = null; houseMeta = null;
  }
  function buildHouseNow() {
    removeHouse();
    if (!houseShown) return;
    var v = villageById(houseVillageId);
    var lot = v.lot;
    houseLot = lot;
    var baseY = PS.groundY(lot.x, lot.z, v.id === 'space');
    var built = buildTierMesh(state.house.tier);
    built.g.position.set(lot.x, baseY, lot.z);
    built.g.rotation.y = Math.atan2(v.cx - lot.x, v.cz - lot.z);
    built.g.userData.rpHouse = true;
    built.g.userData.tier = state.house.tier;
    var root = PS.actorRoot || (window.MV && window.MV.actors);
    if (root) root.add(built.g);
    houseGroup = built.g;
    houseMeta = { top: built.top, baseY: baseY, x: lot.x, z: lot.z };
    updateHomeBtn();
  }

  function updateHomeBtn() {
    var t = TIERS[state.house.tier - 1];
    var btn = $('myHomeBtn'), tag = $('myHomeTag');
    if (btn) { btn.hidden = !houseShown; $('myHomeBtnTier').textContent = t.n + '단계'; }
    if (tag) { $('myHomeTagTier').textContent = t.n + '단계'; }
  }

  // ------------------------------------------------------------ 🏠 내 집 패널
  function openHousePanel() {
    if (!houseShown) return;
    var p = $('panel');
    if (p && !p.hidden) { var c = $('panelClose'); if (c) c.click(); }
    if (window.PetMulti && window.PetMulti.closePanel) window.PetMulti.closePanel();
    renderHouse();
    $('myHousePanel').hidden = false;
  }
  function closeHousePanel() { var el = $('myHousePanel'); if (el) el.hidden = true; }

  function renderHouse() {
    var h = state.house, t = TIERS[h.tier - 1], v = villageById(state.village);
    $('mhArt').textContent = t.icon;
    $('mhTier').textContent = t.n + '단계 · ' + t.name;
    $('mhLoc').textContent = '🏡 ' + v.name + ' · 내 집';
    $('mhCoins').textContent = won(h.coins);

    var sb = $('mhStarter');
    sb.disabled = h.starterClaimed;
    sb.className = 'mh-earn-btn' + (h.starterClaimed ? ' done' : '');
    sb.innerHTML = h.starterClaimed ? '🎁 시작 보너스 받았어요' : '🎁 시작 보너스 받기 <b>+' + won(STARTER_BONUS) + '</b>';

    var cb = $('mhCheckin');
    var checked = h.checkinDay === todayKey();
    cb.disabled = checked;
    cb.className = 'mh-earn-btn' + (checked ? ' done' : '');
    cb.innerHTML = checked ? '📅 오늘 출석 완료' : '📅 오늘 출석 보너스 <b>+' + won(CHECKIN_BONUS) + '</b>';

    var prog = $('mhProgress');
    if (t.n >= 5) prog.textContent = '🏆 최고 등급! 스카이 펜트하우스의 주인이에요';
    else {
      var nx = TIERS[t.n];
      var need = Math.max(0, nx.cost - h.coins);
      prog.textContent = need > 0
        ? ('다음 ' + nx.n + '단계 · ' + nx.name + '까지 ' + won(need) + ' 남았어요')
        : ('다음 ' + nx.n + '단계 · ' + nx.name + '로 업그레이드할 수 있어요!');
    }

    var html = '';
    TIERS.forEach(function (q) {
      var status, btn;
      if (q.n < t.n) { status = 'owned'; btn = '<span class="mh-tag owned">✅ 지음</span>'; }
      else if (q.n === t.n) { status = 'now'; btn = '<span class="mh-tag now">🏠 현재 단계</span>'; }
      else if (q.n === t.n + 1) {
        status = 'next';
        var can = h.coins >= q.cost;
        btn = '<button type="button" class="mh-up' + (can ? '' : ' lack') + '" data-up="' + q.n + '"' + (can ? '' : ' disabled') + '>' +
          (can ? '⬆ 업그레이드 · ' + won(q.cost) : '코인 부족 · ' + won(q.cost)) + '</button>';
      } else { status = 'lock'; btn = '<span class="mh-tag lock">🔒 ' + (t.n + 1) + '단계 먼저</span>'; }
      html += '<div class="mh-row ' + status + '"><div class="mh-ic">' + q.icon + '</div>' +
        '<div class="mh-info"><b>' + q.n + '단계 · ' + esc(q.name) + '</b><small>' + (q.n === 1 ? '기본 무료 배정' : won(q.cost)) + '</small></div>' +
        '<div class="mh-act">' + btn + '</div></div>';
    });
    $('mhList').innerHTML = html;
  }

  function upgradeHouse(n) {
    var h = state.house;
    n = n | 0;
    if (n !== h.tier + 1 || n < 2 || n > 5) return false;
    var q = TIERS[n - 1];
    if (h.coins < q.cost) { landToast('코인이 부족해요 — ' + won(q.cost - h.coins) + ' 더 모으면 지을 수 있어요'); return false; }
    h.coins -= q.cost;
    h.tier = n;
    h.upgradedAt = Date.now();
    saveHouse();
    buildHouseNow();
    renderHouse();
    landToast('🎉 ' + q.n + '단계 · ' + q.name + ' 완성! 내 집이 업그레이드됐어요');
    return true;
  }

  function claimStarter() {
    var h = state.house;
    if (h.starterClaimed) return;
    h.starterClaimed = true;
    h.coins += STARTER_BONUS;
    saveHouse();
    renderHouse();
    landToast('🎁 시작 보너스 +' + won(STARTER_BONUS) + ' — 내 코인 ' + won(h.coins));
  }
  function claimCheckin() {
    var h = state.house, key = todayKey();
    if (h.checkinDay === key) return;
    h.checkinDay = key;
    h.coins += CHECKIN_BONUS;
    saveHouse();
    renderHouse();
    landToast('📅 오늘 출석 보너스 +' + won(CHECKIN_BONUS) + ' — 내 코인 ' + won(h.coins));
  }

  // ------------------------------------------------------------ 첫 화면 배경(라이브 3D 위 느린 궤도) + 내 집 태그 + 산책/명소 동전
  var orbit = { az: -0.35, last: 0 };
  var lastPos = null;
  function camTy(x, z) {
    return 0.6 + PS.groundY(x, z, state.village === 'space') - (PS.ridgeHeight ? PS.ridgeHeight(x, z) : 0);
  }
  function landingVisible() { return !landing.hidden; }

  function frame(now) {
    requestAnimationFrame(frame);
    if (landingVisible()) {
      var dt = orbit.last ? Math.min(0.1, (now - orbit.last) / 1000) : 0.016;
      orbit.last = now;
      orbit.az += dt * 0.07;
      var v = villageById(state.village);
      PS.camSet({ az: orbit.az, el: v.view.el, dist: v.view.dist, tx: v.cx, tz: v.cz, ty: camTy(v.cx, v.cz) });
      lastPos = null;
      return;
    }
    orbit.last = 0;
    // 🏠 내 집 태그
    var tag = $('myHomeTag');
    if (tag) {
      if (houseShown && houseMeta) {
        var q = PS.project(houseMeta.x, houseMeta.baseY + houseMeta.top + 0.7, houseMeta.z);
        if (q) {
          tag.hidden = false;
          tag.style.transform = 'translate3d(' + Math.round(q[0]) + 'px,' + Math.round(q[1]) + 'px,0) translate(-50%,-100%)';
        } else tag.hidden = true;
      } else tag.hidden = true;
    }
    // 조종 중이면 산책 코인 · 명소 방문 보상
    if (window.PetMulti && window.PetMulti.isPiloting && window.PetMulti.isPiloting()) {
      var pp = window.PetMulti.playerPos();
      if (pp) {
        if (lastPos) {
          var d = Math.hypot(pp.x - lastPos.x, pp.z - lastPos.z);
          if (d > 0.02 && d < 4) state.house.odo += d;
        }
        lastPos = { x: pp.x, z: pp.z };
        var h = state.house, changed = false;
        // 명소 방문 보상(마을 중심 36m 안 — 첫 방문 1회)
        for (var i = 0; i < VILLAGES.length; i++) {
          var vv = VILLAGES[i];
          if (h.stamps[vv.id]) continue;
          if ((vv.id === 'space') === !!pp.sky && Math.hypot(pp.x - vv.cx, pp.z - vv.cz) < STAMP_R) {
            h.stamps[vv.id] = 1;
            h.coins += STAMP_BONUS;
            if (window.PetTogether) window.PetTogether.place();
            changed = true;
            landToast('🏞 ' + vv.name + ' 명소 방문 보상 +' + won(STAMP_BONUS) + ' — 내 코인 ' + won(h.coins));
            if (!$('myHousePanel').hidden) renderHouse();
          }
        }
        if (h.odo >= WALK_STEP) {
          var steps = Math.floor(h.odo / WALK_STEP);
          h.odo -= steps * WALK_STEP;
          h.coins += steps * WALK_COINS;
          changed = true;
          landToast('🚶 산책 코인 +' + won(steps * WALK_COINS) + ' (' + steps * WALK_STEP + 'm 걸었어요) — 내 코인 ' + won(h.coins));
          if (!$('myHousePanel').hidden) renderHouse();
        }
        if (changed) { saveHouse(); updateHomeBtn(); }
      } else lastPos = null;
    } else lastPos = null;
  }
  requestAnimationFrame(frame);

  // ------------------------------------------------------------ 이어하기 (v5.10.0) — 지난번 로봇으로, 있던 자리에서
  function growId(r) { return r.kind === 'ai' ? 'ai:' + r.petId : 'my:' + r.name + ':' + (r.colorIdx | 0); }
  function saveResume() {
    var PM = window.PetMulti;
    if (landingVisible() || !PM || !PM.isPiloting || !PM.isPiloting()) return;
    var p = PM.playerPos();
    if (p) lsSet(K_RESUME, { robot: state.robot, village: state.village, x: p.x, z: p.z, face: p.face, sky: p.sky, at: Date.now() });
  }
  function loadResume() {
    var s = lsGet(K_RESUME);
    if (!s || !s.robot || !isFinite(s.x) || !isFinite(s.z) || s.x === null || s.z === null) return null;
    var r = s.robot;
    if (r.kind === 'ai') { if (typeof r.petId !== 'number' || !tidy(r.name, 12)) return null; r = { kind: 'ai', petId: r.petId | 0, name: tidy(r.name, 12), nick: '나', colorIdx: r.colorIdx | 0 }; }
    else if (r.kind === 'custom' && tidy(r.name, 12)) r = makeCustomRobot(tidy(r.name, 12), r.colorIdx | 0);
    else return null;
    return { robot: r, village: villageById(s.village).id, x: +s.x, z: +s.z, face: +s.face || 0, sky: s.sky === undefined ? s.village === 'space' : !!s.sky };
  }
  function refreshResume() {
    var b = $('lbResume'), s = loadResume();
    b.hidden = !s;
    if (!s) return;
    var g = window.PetTogether && window.PetTogether.peek ? window.PetTogether.peek(growId(s.robot)) : null;
    $('lbResumeSub').textContent = s.robot.name + (g ? ' · Lv.' + g.level : '') + ' · ' + villageById(s.village).name;
  }
  function resume() {
    var s = loadResume();
    if (!s) return;
    state.robot = s.robot; state.village = s.village;
    saveRobot(); refreshChip();
    enterVillage(s);
  }
  setInterval(saveResume, 4000);
  // v5.14.0 — 구경만 하는 중이면 언제든 내 로봇으로 돌아간다
  $('backRobot').addEventListener('click', function () { if (!$('fullExit').hidden) $('fullExit').click(); resume(); });
  setInterval(function () { var PM = window.PetMulti; $('backRobot').hidden = landingVisible() || !PM || PM.isPiloting() || !loadResume(); }, 400);
  window.addEventListener('pagehide', saveResume);
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveResume(); });
  if (window.RustPet && window.RustPet.on) window.RustPet.on('open', refreshResume);

  // ------------------------------------------------------------ 입장 · 첫 화면으로
  function faceTo(v, x, z) { return Math.atan2(x - v.spawn.x, z - v.spawn.z); }

  function enterVillage(from) {
    var PM = window.PetMulti;
    if (!PM || !PM.enterNewAt) { landToast('아직 마을을 준비 중이에요 — 잠시 뒤 다시 눌러 주세요'); return; }
    var v = villageById(state.village);
    var r = state.robot, c = robotColor(r);
    // v5.9.22 — 입장 직후 첫 시야에 내 집이 들어오도록 집터 쪽을 바라본다(3인칭 추격 카메라).
    var face = from ? from.face : faceTo(v, v.lot.x, v.lot.z);
    var sx = from ? from.x : v.spawn.x, sz = from ? from.z : v.spawn.z, sky = from ? from.sky : v.id === 'space';
    if (window.PetTogether) window.PetTogether.start(growId(r));
    var ok = false;
    if (r.kind === 'ai') {
      var pets = allPets();
      var idx = -1;
      for (var i = 0; i < pets.length; i++) if (pets[i].id === r.petId) { idx = i; break; }
      if (idx < 0) {
        // 그 AI 로봇이 아직 없으면 새 로봇으로 대신 들어간다(안전한 폴백).
        ok = PM.enterNewAt({ name: r.name, rgb: c.rgb, hex: c.hex, accent: c.accent, colorIdx: c.colorIdx, x: sx, z: sz, sky: sky, face: face });
      } else {
        ok = PM.enterPossessAt(idx, { name: r.nick || '나', rgb: c.rgb, hex: c.hex, accent: c.accent, colorIdx: c.colorIdx, x: sx, z: sz, sky: sky, face: face });
      }
    } else {
      ok = PM.enterNewAt({ name: r.name, rgb: c.rgb, hex: c.hex, accent: c.accent, colorIdx: c.colorIdx, x: sx, z: sz, sky: sky, face: face });
    }
    if (!ok) { landToast('입장하지 못했어요 — 잠시 뒤 다시 눌러 주세요'); return; }
    closeSheets();
    closeHousePanel();
    landing.hidden = true;
    document.body.classList.remove('landing');
    houseShown = true;
    houseVillageId = v.id;
    buildHouseNow();
    updateHomeBtn();
    lastPos = null;
    state.village = v.id;
    saveVillage();
    var t = TIERS[state.house.tier - 1];
    saveResume();
    if (from) { landToast('다시 만나서 반가워요, ' + r.name + '! 지난번 자리에서 이어 가요'); return; }
    landToast('🏡 ' + v.name + ' 입장! 🏠 내 집(' + t.n + '단계 · ' + t.name + ')이 배정됐어요');
  }

  var homeHooks = [];
  function openHome() {
    saveResume();
    if (window.PetMulti && window.PetMulti.isPiloting && window.PetMulti.isPiloting()) window.PetMulti.leave('landing');
    if (window.MV.loop && window.MV.loop.active()) window.MV.loop.select('', PS.camGet());      // 구경·궤도 비행 창이 첫 화면에 남지 않게
    closeHousePanel();
    closeSheets();
    houseShown = false;
    removeHouse();
    updateHomeBtn();
    document.body.classList.add('landing');
    landing.hidden = false;
    refreshChip();
    refreshResume();
    homeHooks.forEach(function (f) { f(); });
  }

  // ------------------------------------------------------------ 이벤트 연결
  function wire() {
    // 첫 화면 버튼 4개
    $('lbCreate').addEventListener('click', function () { pickTab = 'mine'; openSheet('lsCreate'); });
    $('lbPick').addEventListener('click', function () { pickTab = 'mine'; openSheet('lsPick'); });
    $('lbVillage').addEventListener('click', function () { openSheet('lsVillage'); });
    $('lbEnter').addEventListener('click', function () { enterVillage(null); });
    $('lbResume').addEventListener('click', resume);

    // 시트 공통
    Array.prototype.forEach.call(document.querySelectorAll('.lb-x'), function (b) {
      b.addEventListener('click', closeSheets);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.lb-sheet'), function (s) {
      s.addEventListener('click', function (ev) { if (ev.target === s) closeSheets(); });
    });

    // 내 로봇 만들기
    $('lsName').addEventListener('input', updateCreatePreview);
    $('lsDice').addEventListener('click', function () { $('lsName').value = randName(); updateCreatePreview(); });
    $('lsColors').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-sw')) b = b.parentNode;
      if (!b || b === this) return;
      createColor = parseInt(b.getAttribute('data-sw'), 10) | 0;
      Array.prototype.forEach.call(this.children, function (c, i) { c.classList.toggle('on', i === createColor); });
      updateCreatePreview();
    });
    $('lsSave').addEventListener('click', saveCreate);

    // 내 로봇 고르기
    $('lsTabMine').addEventListener('click', function () { pickTab = 'mine'; renderPickTabs(); });
    $('lsTabAi').addEventListener('click', function () { pickTab = 'ai'; renderPickTabs(); });
    $('lsPickMine').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-mine') && b.id !== 'lsNewRobot') b = b.parentNode;
      if (!b || b === this) return;
      if (b.id === 'lsNewRobot') { openSheet('lsCreate'); return; }
      chooseMine(b.getAttribute('data-mine'));
    });
    $('lsSearch').addEventListener('input', function () { renderPetList(this.value); });
    $('lsQuick').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-quick')) b = b.parentNode;
      if (!b || b === this) return;
      quickPick(b.getAttribute('data-quick'));
    });
    $('lsPetList').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-ai')) b = b.parentNode;
      if (!b || b === this) return;
      chooseAi(parseInt(b.getAttribute('data-ai'), 10));
    });

    // 마을 고르기
    $('lsVillages').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-village')) b = b.parentNode;
      if (!b || b === this) return;
      chooseVillage(b.getAttribute('data-village'));
    });

    // 🏠 내 집
    $('myHomeBtn').addEventListener('click', openHousePanel);
    $('myHomeTag').addEventListener('click', openHousePanel);
    $('myHouseClose').addEventListener('click', closeHousePanel);
    $('mhStarter').addEventListener('click', claimStarter);
    $('mhCheckin').addEventListener('click', claimCheckin);
    $('mhList').addEventListener('click', function (ev) {
      var b = ev.target;
      while (b && b !== this && !b.getAttribute('data-up')) b = b.parentNode;
      if (!b || b === this) return;
      upgradeHouse(parseInt(b.getAttribute('data-up'), 10));
    });
    $('mhVillageBtn').addEventListener('click', function () { openHome(); openSheet('lsVillage'); });
    $('mhHomeBtn').addEventListener('click', openHome);

    window.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (anySheetOpen()) { closeSheets(); return; }
      if (!$('myHousePanel').hidden) closeHousePanel();
    });
  }

  // ------------------------------------------------------------ 시작
  function boot() {
    loadAll();
    renderQuick();
    wire();
    document.body.classList.add('landing');
    landing.hidden = false;
    refreshChip();
    updateHomeBtn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 바깥(멀티 패널의 🏠 첫 화면 버튼 등)에서 부르는 창구
  window.PetLanding = {
    isHome: landingVisible,
    onHome: function (f) { homeHooks.push(f); },
    /** 저장된 기록이 바뀌었을 때(이어하기 번호) 다시 읽는다 */
    reload: function () { if (window.PetTogether) window.PetTogether.reload(); loadAll(); refreshChip(); refreshResume(); updateHomeBtn(); },
    openHome: openHome,
    resume: resume, closeHouse: closeHousePanel,
    /** 내 집이 선 자리 — 지도와 길 안내가 쓴다 */
    homeSpot: function () { if (!houseShown) return null; var v = villageById(houseVillageId); return { icon: '🏠', name: '내 집', x: v.lot.x, z: v.lot.z, sky: v.id === 'space' }; },
    enter: enterVillage,
    openVillageSheet: function () { openSheet('lsVillage'); },
    state: function () {
      return {
        visible: landingVisible(),
        robot: state.robot ? state.robot.name : '',
        robotKind: state.robot ? state.robot.kind : '',
        village: state.village,
        houseShown: houseShown,
        houseVillage: houseVillageId,
        houseVisible: !!(houseGroup && houseGroup.parent),
        houseTier: state.house.tier,
        coins: state.house.coins,
        houseTop: houseMeta ? houseMeta.top : 0,
        housePos: houseMeta ? [houseMeta.x, houseMeta.baseY, houseMeta.z] : null
      };
    },
    house: function () { return state.house; },
    villages: VILLAGES,
    tiers: TIERS
  };
})();
