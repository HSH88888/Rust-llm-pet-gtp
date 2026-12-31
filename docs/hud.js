/*!
 * 러스트 펫 GTP v5.9.16 — 웹 HUD (hud.js)
 *
 * 안드로이드 PetHud.java + MainActivity 의 화면 일을 가볍게 옮긴 것:
 *  · 상단 시계 칩·요약, 오른쪽 위 💰📒👁🏠🚗⛶ 버튼
 *  · 하단 선택 로봇 · 말하기/가르치기 입력 바 · 자동 저장 안내/마을 리셋
 *  · 자산·장부·차고 패널, 1인칭 막대, 건물 실내 막대, 말풍선, 토스트
 *  · 진행 저장은 엔진(engine.js)이 localStorage 에 한다.
 */
(function () {
  'use strict';
  var RP = window.RustPet;
  if (!RP) return;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var world = null;
  var selected = 0;
  var eyePet = -1;
  var inBuilding = false;
  var full = false;
  var panelMode = '';
  var ledgerTab = 'sum';
  var lastText = '';
  var toastTimer = 0;
  var renderSkipped = 0;
  var stickyUntil = 0;

  // ------------------------------------------------------------ 숫자·이름 도우미
  function won(n) {
    var m = Math.max(0, Math.round(Number(n) || 0));
    if (m >= 100000000) {
      var e = Math.floor(m / 100000000), rest = Math.round((m % 100000000) / 10000);
      return e.toLocaleString('ko-KR') + '억' + (rest ? ' ' + rest.toLocaleString('ko-KR') + '만' : '');
    }
    if (m >= 10000) return Math.round(m / 10000).toLocaleString('ko-KR') + '만';
    return m.toLocaleString('ko-KR') + '원';
  }
  function roleLabel(p) {
    if (p.role === 'referee') return '심판';
    if (p.role === 'merchant') return '상인';
    if (p.role === 'banker') return '은행장';
    return '';
  }
  function record(p) { return p.races > 0 ? (p.wins + '승/' + p.races + '전') : '—'; }
  function calendarLabel(seconds) {
    var day = Math.floor((seconds + 1800) / 7200);
    var minute = (Math.floor(seconds / 5) + 360) % 1440;
    // v5.8.1 — 밤이 없는 마을 — 24시간 시계는 그대로지만 아이콘은 늘 해(☀)다.
    return '☀ ' + (day % 28 + 1) + '일 '
      + pad2(Math.floor(minute / 60)) + ':' + pad2(minute % 60);
  }
  function pet(i) {
    if (!world || !world.pets || !world.pets.length) return null;
    return world.pets[Math.max(0, Math.min(world.pets.length - 1, i | 0))];
  }
  var KIND_LABEL = {
    buy: '상가', race: '경주', cheer: '응원', job: '알바', support: '지원금', factory: '공장 생산',
    dividend: '생산 배당', deposit: '예금', interest: '이자', loan: '대출', vehicle: '차 구매',
    tune: '튜닝', repair: '수리', park: '놀이공원', wage: '기사 급여', king: '이동왕 상금',
    stamp: '스탬프 보너스', rocket: '🚀 로켓 배당'
  };
  function kindLabel(k) { return KIND_LABEL[k] || k; }
  function wonWon(n) { var s = won(n); return /원$/.test(s) ? s : s + ' 원'; }
  function gradeLabel(g) {
    return g === 'gold' ? '골드' : g === 'silver' ? '실버' : g === 'bronze' ? '브론즈' : '일반';
  }

  // ------------------------------------------------------------ 토스트
  function toast(text) {
    if (!text) return;
    var el = $('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2400);
  }

  /** 요약 줄 — 말하기·가르치기 결과는 5초쯤 붙들어 둔다(틱마다 덮이지 않게). */
  function setSummary(text, stickyMs) {
    var el = $('summary');
    if (stickyMs) stickyUntil = Date.now() + stickyMs;
    el.textContent = text || '';
  }

  // ------------------------------------------------------------ 말풍선(overlay 좌표)
  var bubbleLayer = $('bubbles');
  var bubbleNodes = [];
  var bubbleText = [];
  var bubbleClass = [];
  var bubbleSize = [];
  var overlayPos = [];
  var lastOverlayLine = '';
  /** v5.9.6 — 고르지 않은 로봇의 한국어 대화 말풍선을 동시에 띄우는 최대 수(가까운 순). */
  var MAX_TALK_BUBBLES = 8;

  function ensureBubbles(n) {
    while (bubbleNodes.length < n) {
      var idx = bubbleNodes.length;
      var d = document.createElement('div');
      d.className = 'bubble';
      d.hidden = true;
      d.addEventListener('click', (function (i) { return function () { onPick(i); }; })(idx));
      bubbleLayer.appendChild(d);
      bubbleNodes.push(d);
      bubbleText.push('');
      bubbleClass.push('');
      bubbleSize.push([0, 0]);
    }
  }
  function talkOf(petId) {
    var t = (world && world.talk) || [];
    for (var i = 0; i < t.length; i++) {
      if (t[i].fromId === petId || t[i].toId === petId) return t[i];
    }
    return null;
  }
  function refreshBubbleText() {
    if (!world) return;
    var n = world.pets.length;
    ensureBubbles(n);
    // v5.9.6 — 고르지 않은 로봇도 지금 실제로 말하는 중(p.say)이면 한국어 대화를 말풍선에 그대로 보여 준다.
    //  화면이 글자로 뒤덮이지 않게 **고른 로봇 가까이서 말하는 순서로 8마리**만 고르고,
    //  나머지는 지금처럼 신호 기호(따리링~)로 줄이거나 감춘다.
    var sel = world.pets[selected] || world.pets[0];
    var sx = sel ? (sel.x || 0) : 0, sz = sel ? (sel.z || 0) : 0;
    var talkers = [];
    for (var j = 0; j < n; j++) {
      if (j === selected) continue;
      var q = world.pets[j];
      if (!q.say) continue;
      var dx = (q.x || 0) - sx, dz = (q.z || 0) - sz;
      talkers.push({ i: j, d: dx * dx + dz * dz });
    }
    talkers.sort(function (a, b) { return a.d - b.d; });
    var showTalk = {};
    var cap = Math.min(MAX_TALK_BUBBLES, talkers.length);
    for (var k = 0; k < cap; k++) showTalk[talkers[k].i] = 1;
    for (var i = 0; i < n; i++) {
      var p = world.pets[i];
      var text = '';
      var cls = '';
      if (i === selected && p.say) { text = p.say; cls = 'sel'; }
      else if (i === selected && p.hint) { text = p.hint; cls = 'sel'; }
      else if (showTalk[i]) { text = p.say; cls = 'talk'; }
      else {
        var t = talkOf(p.id);
        if (t) {
          var sends = t.fromId === p.id;
          var glyph = sends ? t.signalGlyph : t.replyGlyph;
          var code = sends ? t.signalCode : t.replyCode;
          if (!glyph) glyph = sends ? '♪' : '·';
          text = code ? glyph + ' ' + code : glyph;
          cls = 'sig';
        }
      }
      // v5.9.20 — 🌐 멀티: 내가 조종 중인 로봇의 말풍선은 multi.js 가 그 로봇 머리 위에 따로 띄운다.
      if (text && window.PetMulti && window.PetMulti.hideHudBubble && window.PetMulti.hideHudBubble(i)) { text = ''; cls = ''; }
      if (bubbleText[i] !== text || bubbleClass[i] !== cls) {
        bubbleText[i] = text;
        bubbleClass[i] = cls;
        var node = bubbleNodes[i];
        node.textContent = text;
        node.hidden = !text;
        node.className = cls ? 'bubble ' + cls : 'bubble';
        bubbleSize[i] = [0, 0];
      }
    }
    lastOverlayLine = '';
  }
  function parseOverlay(line, n) {
    overlayPos.length = 0;
    var parts = line ? line.split(' ') : [];
    for (var i = 0; i < n; i++) {
      var s = parts[i];
      if (!s || s === 'x') { overlayPos.push(null); continue; }
      var c = s.indexOf(',');
      if (c <= 0) { overlayPos.push(null); continue; }
      var x = parseFloat(s.slice(0, c)), y = parseFloat(s.slice(c + 1));
      overlayPos.push((isFinite(x) && isFinite(y)) ? [x, y] : null);
    }
  }
  function bubbleFrame() {
    requestAnimationFrame(bubbleFrame);
    if (!world || full) return;
    var n = Math.min(world.pets.length, bubbleNodes.length);
    var line = RP.overlayLine();
    if (line !== lastOverlayLine) {
      lastOverlayLine = line;
      parseOverlay(line, n);
    }
    var dpr = window.devicePixelRatio || 1;
    var W = window.innerWidth, H = window.innerHeight;
    var top = $('top');
    var minTop = Math.max(46, (top ? top.offsetHeight : 50) + 34);
    for (var i = 0; i < n; i++) {
      var node = bubbleNodes[i];
      if (node.hidden || !bubbleText[i]) continue;
      var pos = overlayPos[i];
      if (!pos) { node.style.visibility = 'hidden'; continue; }
      var px = pos[0] / dpr, py = pos[1] / dpr;
      if (px < -60 || py < -60 || px > W + 60 || py > H + 60) { node.style.visibility = 'hidden'; continue; }
      var sz = bubbleSize[i];
      if (!sz[0]) { sz[0] = node.offsetWidth; sz[1] = node.offsetHeight; }
      var bw = sz[0], bh = sz[1];
      var bx = Math.max(6, Math.min(W - bw - 6, px - bw * 0.5));
      var by = Math.max(minTop, py - 18 - 22 - bh - 4);
      node.style.visibility = 'visible';
      node.style.transform = 'translate3d(' + Math.round(bx) + 'px,' + Math.round(by) + 'px,0)';
    }
  }
  requestAnimationFrame(bubbleFrame);

  // ------------------------------------------------------------ 상단·하단 갱신
  function refreshSel() {
    var p = pet(selected);
    if (!p) return;
    $('selChip').textContent = p.name + ' · ' + won(p.money) + ' · ' + p.houseName;
    var sub = p.state ? p.state.name : '';
    if (p.rideLabel) sub += ' · ' + p.rideLabel + ' 타는 중';
    else if (p.atHome) sub += ' · 집에서 쉬는 중';
    if (p.mileageTotal) sub += ' · 🌿 ' + gradeLabel(p.mileageGrade);
    if (p.crown) sub += ' 👑';
    if (p.tendency) sub += ' · ' + p.tendency;
    $('selSub').textContent = sub;
    $('sayInput').placeholder = p.name + '에게 말해 보세요…';
  }

  /** v5.9.6 — 지능·소문·GTP 한 줄 요약(선택 로봇 + 마을 통계) — 하단 바 안의 컴팩트 막대. */
  function refreshMind() {
    var w = world;
    var ms = $('mindSel'), mv = $('mindVillage');
    if (!w || !ms || !mv) return;
    var p = pet(selected), sm = w.selectedMind || {};
    if (p) {
      var iq = sm.iq !== undefined ? sm.iq : p.iq;
      var known = sm.known !== undefined ? sm.known : p.knownWords;
      var line = '🧠 IQ ' + iq + ' · 아는 말 ' + known + '/' + (sm.capacity !== undefined ? sm.capacity : '—');
      var rec = sm.recentLearned || [];
      if (rec.length) line += ' · 최근 배운 말 “' + rec[0] + '”';
      ms.textContent = line;
    }
    var st = w.mindStats;
    if (st) {
      mv.textContent = '🏘 평균 IQ ' + Math.round(st.avgIq || 0) + ' · 아는 말 ' + Math.round(st.avgKnown || 0)
        + ' · 배움 ' + (st.learned || 0) + ' · 소문 ' + (st.rumors || 0) + ' · GTP ' + (st.gtpQueue || 0)
        + ' · 교육 Lv.' + (st.eduLevel || 0) + ' (' + won(st.eduInvested || 0) + ')';
    }
  }

  function refreshEyeBar() {
    var bar = $('eyeBar');
    var on = eyePet >= 0 && !full;
    bar.hidden = !on;
    if (on) {
      var p = pet(eyePet);
      $('eyeName').textContent = p ? '🤖 ' + p.name : '🤖 로봇';
    }
  }

  function onBuildingInfo(text) {
    var bar = $('buildingBar');
    if (!text) {
      inBuilding = false;
      bar.hidden = true;
      return;
    }
    var name = '건물', owner = '', tier = '', detail = '', state = '';
    text.split('\n').forEach(function (line) {
      var eq = line.indexOf('=');
      if (eq <= 0) return;
      var k = line.slice(0, eq), val = line.slice(eq + 1);
      if (k === 'name') name = val;
      else if (k === 'owner') owner = val;
      else if (k === 'tier') tier = val;
      else if (k === 'detail') detail = val;
      else if (k === 'state') state = val;
    });
    var sub = [];
    if (owner) sub.push('🤖 ' + owner);
    if (tier) sub.push(tier + '단계 보금자리');
    if (state) sub.push(state);
    $('buildingTitle').textContent = '🏠 ' + name;
    $('buildingSub').textContent = sub.join(' · ');
    $('buildingDetail').textContent = detail ? '🪑 ' + detail : '';
    inBuilding = true;
    bar.hidden = full;
  }

  function syncIcons() {
    var btns = document.querySelectorAll('#icons .icon');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], act = b.getAttribute('data-act'), on = false;
      if (act === 'asset' || act === 'ledger' || act === 'garage' || act === 'mind' || act === 'nav') on = panelMode === act;
      else if (act === 'eye') on = eyePet >= 0;
      else if (act === 'full') on = full || !!document.fullscreenElement;
      b.classList.toggle('on', on);
    }
  }

  // ------------------------------------------------------------ 월드 반영
  function onWorld(w) {
    if (!w || !w.pets || !w.pets.length) return;
    world = w;
    selected = Math.max(0, Math.min(w.pets.length - 1, (w.selected | 0)));
    $('clockText').textContent = calendarLabel(w.clock);
    if (Date.now() >= stickyUntil) setSummary(w.summary || '');
    refreshSel();
    refreshMind();
    refreshBubbleText();
    refreshEyeBar();
    syncIcons();
    if (panelMode && panelMode !== 'nav') {
      renderSkipped++;
      if (renderSkipped >= 4) { renderSkipped = 0; renderPanel(); }
    }
  }

  // ------------------------------------------------------------ 동작
  function setEye(id) {
    if (window.PetApp && typeof window.PetApp.setEye === 'function') window.PetApp.setEye(id | 0);
    eyePet = (id | 0) >= 0 ? (id | 0) : -1;
    refreshEyeBar();
    syncIcons();
  }
  function exitEye(msg) {
    setEye(-1);
    if (msg) toast(msg);
  }
  function onPick(id) {
    if (full) { setFull(false); return; }
    if (inBuilding) {
      if (id >= 0 && id !== selected) RP.select(id);
      return;
    }
    if (eyePet >= 0) {
      if (id < 0) { exitEye('1인칭에서 나왔어요 — 마을 시점으로'); return; }
      if (id !== selected) {
        RP.select(id);
        setEye(id);
        var p = pet(id);
        toast((p ? p.name : '로봇') + '의 눈으로 보는 중');
        return;
      }
      exitEye('1인칭에서 나왔어요 — 마을 시점으로');
      return;
    }
    if (id < 0) return;
    RP.select(id);
  }
  function enterBuilding(id) {
    if (full) setFull(false);
    if (eyePet >= 0) setEye(-1);
    if (window.PetApp && typeof window.PetApp.enterBuilding === 'function') window.PetApp.enterBuilding(id | 0);
    closePanel();
    toast('문이 열렸어요 — 둘러보고 [✕ 건물 나가기]로 나와요');
  }
  function exitBuilding() {
    if (window.PetApp && typeof window.PetApp.exitInterior === 'function') window.PetApp.exitInterior();
    inBuilding = false;
    $('buildingBar').hidden = true;
    toast('마을로 나왔어요');
  }
  function toggleEye() {
    // v5.9.20 — 🌐 멀티: 로봇을 몰고 있다면 1인칭(로봇 뷰)으로 넘어가기 전에 조종을 풀어 둔다.
    if (window.PetMulti && window.PetMulti.isPiloting && window.PetMulti.isPiloting()) window.PetMulti.leave('eye');
    if (eyePet >= 0) { exitEye('마을 시점으로 돌아왔어요'); return; }
    if (inBuilding) exitBuilding();
    setEye(selected);
    var p = pet(selected);
    toast((p ? p.name : '로봇') + '의 눈으로 보는 중 — 끌어서 둘러보세요');
  }
  function switchEye(dir) {
    if (!world) return;
    var n = world.pets.length;
    var idx = ((selected + dir) % n + n) % n;
    RP.select(idx);
    setEye(idx);
    var p = pet(idx);
    toast((p ? p.name : '로봇') + '의 눈으로 보는 중');
  }
  function villageHome() {
    setEye(-1);
    if (inBuilding) exitBuilding();
    if (window.PetApp && typeof window.PetApp.home === 'function') window.PetApp.home();
    closePanel();
    if (full) setFull(false);
    toast('마을 전체를 봅니다');
  }
  /** v5.14.0 — 로봇을 조종하는 중이면 조종은 그대로 두고 화면만 키운다. 같은 단추로 되돌린다. */
  function bigScreen() {
    var el = document.documentElement, now = document.fullscreenElement, f = now ? document.exitFullscreen : el.requestFullscreen;
    if (!f) { toast('이 브라우저는 전체 화면을 지원하지 않아요'); return; }
    try { var p = f.call(now ? document : el); if (p && p.catch) p.catch(function () { toast('전체 화면으로 바꾸지 못했어요'); }); } catch (e) {}
  }
  function piloting() { return !!(window.PetMulti && window.PetMulti.isPiloting && window.PetMulti.isPiloting()); }
  function setFull(on) {
    if (full === on) return;
    full = on;
    document.body.classList.toggle('full', full);
    $('fullExit').hidden = !full;
    if (full) {
      closePanel();
      if (eyePet >= 0) setEye(-1);
    }
    try {
      var el = document.documentElement;
      if (full && el.requestFullscreen && !document.fullscreenElement) {
        var pr = el.requestFullscreen();
        if (pr && pr.catch) pr.catch(function () {});
      } else if (!full && document.fullscreenElement && document.exitFullscreen) {
        var pe = document.exitFullscreen();
        if (pe && pe.catch) pe.catch(function () {});
      }
    } catch (e) {}
    syncIcons();
  }
  function submitSay() {
    var input = $('sayInput');
    var text = (input.value || '').trim();
    if (!text) { toast('로봇에게 말을 걸어 보세요'); return; }
    lastText = text;
    var w = RP.say(text);
    input.value = '';
    if (w) {
      var p = w.pets[selected] || w.pets[w.selected];
      var line = '“' + text + '” → ' + p.name + '는 ' + (p.state ? p.state.name : '');
      setSummary(line, 5000);
      toast(line);
    }
  }
  function onCable(id) {
    var r = RP.cable(id);
    toast(r === 'ok' ? '🚡 정상 도착 · 공동금고 +1,000원 · 기쁨과 활력 회복' : '🚡 정상 도착 · 미정산');
  }
  function onError(msg) {
    if (!msg) return;
    var e = $('err');
    // pet3d.js 가 이미 #err 를 띄운 경우엔 그대로 둔다.
    if (e && !e.hidden) return;
    toast('화면 오류: ' + msg);
  }
  function onSaved(ts) {
    var d = new Date(ts || Date.now());
    $('saveNote').textContent = '💾 이 브라우저에 자동 저장 · 마지막 저장 '
      + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // ------------------------------------------------------------ 패널 (💰 📒 🚗 🧭)
  // v5.9.12 — 🧭 지도와 목적지 — 기존 전망·탑승 목적지에 큼직한 「🛸 우주 마을」 바로가기 버튼을 맨 위에 둔다.
  var NAV_SPACE = ['spaceVillage', '🛸 우주 마을 — 스카이 시티', '에코 헥사 궤도 거주지 10배 확장 · 1,800m — 한 번에 우주로! 스마트팜 · 태양광 · 호텔 · 천문대 · EVA'];
  // v5.9.14 — 🌍 궤도 비행(지구 한 바퀴): 400km 궤도에서 로켓을 타고 지구 둘레 40,075km 를 한 바퀴.
  // v5.9.16 — 전용 궤도 발사장(전용 로켓)에서 점화·수직 이륙 → 중력 턴 → 궤도 한 바퀴 → 전용 발사대 복귀.
  var NAV_ORBIT = ['earthOrbit', '🌍 궤도 비행 (지구 한 바퀴)', '전용 궤도 발사장 → 점화·수직 이륙 → 중력 턴 → 400km 궤도 40,075km 한 바퀴 → 전용 발사대 복귀'];
  // v5.9.15 — 🚁 관광 헬기: 금융허브 H 헬리패드에서 수직 이륙해 맨해튼·중앙역·로켓마을·하늘공항·수덕사·윤슬호를 도는 순환 비행(1인칭 조종석).
  var NAV_HELI = ['heli', '🚁 관광 헬기 (헬리패드 10곳 · 헬기 4기)', '증권 타워 → 강변 마천루 → 수덕사 → 솔빛산 정상 → 해솔마을 → 미래시 → 하늘공항 → 로켓마을 → 맨해튼 순환 · 1인칭 조종석 탑승 · HUD 「🔁 다른 헬기」'];
  // v5.9.13 — 🌙 야경 모드: 누르는 동안만 금융허브 맨해튼 100동의 창문 불빛·네온 첨탑·옥상 조명이 빛나는 밤이 된다(끄면 늘 낮).
  var nightOn = false;
  function setNightMode(on) {
    nightOn = !!on;
    if (window.PetApp && typeof window.PetApp.setNightMode === 'function') window.PetApp.setNightMode(nightOn);
    syncIcons();
  }
  var NAV_PLACES = [
    ['map', '🗺 전체 지도'], ['twin', '🌆 두 도시 전경'],
    ['hubStation', '🚉 금융허브 중앙역'], ['hub', '🏦 금융허브'],
    ['district', '🏡 달빛 정원 마을'], ['airport', '✈ 하늘공항'],
    ['hanok', '🏯 한옥 강변 마을'],
    ['temple', '🛕 수덕사'], ['summit', '⛰ 솔빛산 정상 정자'],
    ['rocket', '🚀 로켓 마을 · 에코 헥사'],
    ['orbitPad', '🚀 궤도 발사장'],
    ['rocketWatch', '🚀 스타쉽 발사대 관람'],
    ['rocketRide', '🚀 스타쉽 1인칭 탑승'],
    ['spaceHab', '🛸 우주 거주지 1인칭 전망'],
    ['earthOrbit', '🌍 궤도 비행 · 지구 한 바퀴'],
    ['heli', '🚁 관광 헬기 탑승 · 조종석'],
    ['loopUp', '🚆 순환선 상행 탑승'], ['loopDown', '🚆 순환선 하행 탑승'],
    ['gondola', '🚡 정상 곤돌라'], ['cruise', '🛳 유람선 탑승'],
    ['lake', '🌊 윤슬호'], ['fish', '🎣 윤슬호 낚시터']
  ];
  function openPanel(mode) {
    if (panelMode === mode) { closePanel(); return; }
    // v5.9.20 — 🌐 멀티 패널과 다른 패널이 겹치지 않게 한다.
    if (window.PetMulti && window.PetMulti.closePanel) window.PetMulti.closePanel();
    panelMode = mode;
    renderSkipped = 0;
    renderPanel();
    $('panel').hidden = false;
    syncIcons();
  }
  function closePanel() {
    if (!panelMode) return;
    panelMode = '';
    $('panel').hidden = true;
    syncIcons();
  }
  function setLedgerTab(tab) { ledgerTab = tab; renderPanel(); }

  function summaryRows(w) {
    var rows = [
      '🌱 마을 자산 ' + won(w.totalWorth) + ' · 행복도 ' + Math.round((w.happiness || 0) * 100) + '%',
      '🏭 공장 금고 ' + won(w.factory.vault) + ' · 생산 누계 ' + won(w.factory.production),
      '🎁 생산 배당 누계 ' + won(w.factory.dividends) + ' · 상인 수수료 ' + won(w.factory.merchant),
      '🏦 은행 자본 ' + won(w.bank.capital) + ' · 예금 ' + won(w.bank.deposits) + ' · 대출 ' + won(w.bank.loans),
      '🛒 상가 방문 ' + w.shop.visits + '회 · 매출 ' + won(w.shop.revenue),
      '🎡 놀이공원 ' + w.park.visits + '회 · 입장료 ' + won(w.park.revenue),
      '🏁 경기 ' + w.racesRun + '회 · 일하는 중 ' + w.activity.work + ' / 노는 중 ' + w.activity.play
    ];
    if (w.rocket) rows = rows.concat(rocketRows(w));
    if (w.mindStats) {
      var st = w.mindStats;
      rows.push('🧠 마을 지능 — 평균 IQ ' + Math.round(st.avgIq || 0) + ' · 아는 말 평균 ' + Math.round(st.avgKnown || 0)
        + '개 · 배움 ' + (st.learned || 0) + ' · 소문 ' + (st.rumors || 0) + ' · GTP 대기 ' + (st.gtpQueue || 0)
        + ' · 교육 Lv.' + (st.eduLevel || 0) + ' (' + won(st.eduInvested || 0) + ')');
    }
    rows.push('');
    rows = rows.concat(transitRows(w));
    return rows;
  }
  /** v5.8.0 — 🚀 재사용 로켓 발사 상태 · 하루 1억 원 수익 · v5.9.18 400명 완전 균등 배당(1인당 250,000원) · 미래시 역할 · 교통 4종 · 달빛 정원 마을 50 + 한옥 강변 마을 100마리. */
  function rocketRows(w) {
    var r = w.rocket, out = [];
    var names = { idle: '대기', countdown: '카운트다운', ignition: '점화', ascent: '상승', space: '상공·우주 연결',
      descent: '하강', landing: '역추진 착륙', done: '착륙 완료' };
    var until = Math.max(0, Math.round(r.untilIgnition || 0));
    var state = (names[r.phase] || r.phase) + ' ' + Math.round((r.progress || 0) * 100) + '%';
    if (r.phase === 'countdown') state += ' · T−' + until + '초';
    else if (r.phase === 'idle') state += ' · 다음 발사까지 ' + Math.floor(until / 60) + '분 ' + (until % 60) + '초';
    out.push('🚀 재사용 로켓 — ' + state + ' · 하루 1회 발사·수직 착륙 · 누적 ' + (r.launches || 0) + '회');
    out.push('🚀 로켓 발사 수익 — 오늘 ' + wonWon(r.dailyRevenue || 0) + ' · 누계 ' + wonWon(r.revenueTotal || 0));
    out.push('🚀 균등 배당 — ' + (r.count || 400) + '명 전원 완전 동등 · 1인당 오늘 ' + wonWon(r.each || 250000)
      + ' · 지난 배당 ' + wonWon(r.lastEach || 0) + ' · 누계 ' + wonWon(r.dividendTotal || 0));
    var rv = (w.pets || []).length;
    out.push('👥 자율 주민 ' + (r.residentCount || 200) + '명 합류(로켓 마을 50 + 금융허브 동쪽 달빛 정원 마을 50 + 한옥 강변 마을 100) — 총 ' + rv + '마리 생활');
    out.push('🛠️ 미래시 연구단지 — ' + (r.miraeRole || '재사용 로켓 부스터 재정비 · 배터리 충전 · 부품 연구'));
    out.push('🚉 교통 — 외곽 순환열차 6역(윤슬호역·미래시역·로켓마을역·하늘공항역·금융허브 중앙역·솔빛산역) · 해솔 정상 곤돌라 6대(에코 헥사 콜로니 ↔ 솔빛산 정상) · 자율주행 4차선 버스 · ✈ 하늘공항 여객기 2대(탑승 1인칭)');
    return out;
  }
  /** v5.7.0 — 무상교통 · 기사 급여 · 🤖 자율주행 · 이동·교류왕 Top 10 · 마일리지 등급 · 자산 격차. */
  function transitRows(w) {
    var t = w.transit;
    var out = [];
    if (t) {
      out.push('🚌 무상교통 — 버스 0원 · 열차 0원 · 오늘 버스 ' + (t.todayBus || 0) + '회 · 열차 ' + (t.todayTrain || 0) + '회');
      out.push('🚌 누적 버스 ' + (t.busRides || 0) + '회 · 열차 ' + (t.trainRides || 0) + '회 · 면제 운임 ' + won(t.waived || 0));
      out.push('🧑‍✈️ 버스 기사 급여 — 오늘 ' + won(t.driverWageToday || 0) + ' · 누계 ' + won(t.driverWages || 0)
        + ' · 지금 ' + (t.shift || (t.nightShift ? '야간조' : '주간조')));
      out.push('🌙 야간조 수당 +50% — 주간 ' + won(t.dayCap || 20000) + ' · 야간 ' + won(t.nightCap || 30000)
        + ' · 금고 여력 안에서 지급 · 4대 24시간 대순환');
      var busStates = t.buses || [];
      var handoverMin = Math.max(1, Math.round((t.handoverSeconds || 150) / 5));
      var autoNames = [];
      busStates.forEach(function (b) { if (b && b.autonomous) autoNames.push(b.name || ('버스 ' + b.bus)); });
      if (t.autonomous || (t.autonomousCount || 0) > 0) {
        out.push('   · 🤖 자율주행 중 ' + (t.autonomousCount || autoNames.length) + '대 — 로봇 기사 미탑승'
          + (autoNames.length ? ' (' + autoNames.join(' · ') + ')' : '') + ' · 기사 급여 없음');
      } else {
        out.push('   · 🤖 로봇 기사가 없으면 자율주행으로 계속 순환 — 교대 준비 ' + handoverMin + '분 · 급여 없음');
      }
      (t.drivers || []).forEach(function (d) {
        var busAuto = false;
        busStates.forEach(function (b) { if (b && b.bus === d.bus && b.autonomous) busAuto = true; });
        var outgoing = (!!d.night) === (!!t.nightShift);
        var state = busAuto && outgoing ? ' · 🤖 자율주행 중 (기사 미탑승)' : (d.driving ? ' · 운전 중' : ' · 휴무');
        out.push('   · [' + (d.shift || (d.night ? '야간조' : '주간조')) + '] ' + d.name + ' — ' + d.busName
          + ' · 오늘 ' + d.trips + '바퀴 · 급여 ' + won(d.wageToday || 0) + state);
      });
      out.push('🏅 오늘의 이동·교류왕 — 상금 누계 ' + won(t.kingPaid || 0) + ' · 오늘 ' + won(t.kingPaidToday || 0));
      var top = t.top || [];
      if (!top.length) out.push('   · 아직 오늘 이동 기록이 없어요');
      top.forEach(function (k) {
        out.push('   ' + k.rank + '위 ' + k.name + ' · 오늘 ' + k.mileage + '마일 · 누적 ' + k.total
          + ' · ' + gradeLabel(k.grade) + (k.crown ? ' 👑' : ''));
      });
      if ((t.last || []).length) {
        var k0 = t.last[0];
        out.push('   · 지난 자정 1위 ' + k0.name + ' (' + k0.mileage + '마일 · 상금 ' + won(k0.prize || 0) + ')');
      }
      var g = t.grades || {};
      out.push('🌿 그린 마일리지 등급 — 골드 ' + (g.gold || 0) + ' · 실버 ' + (g.silver || 0) + ' · 브론즈 ' + (g.bronze || 0)
        + ' · 일반 ' + (g.none || 0) + ' (브론즈 5% · 실버 10% · 골드 15% 할인)');
      out.push('🎟 일일 스탬프 릴레이 — 오늘 ' + (t.stampClaims || 0) + '/' + (t.stampLimit || 20) + '명 · 보너스 '
        + won(t.stampPaidToday || 0) + ' (선착순 · 금고 여력 연동)');
    }
    out.push('⚖️ 자산 격차 상위10%/하위10% ' + (Number(w.wealth_ratio_top10_bot10) || 0).toFixed(1)
      + '× · 최고/최저 ' + (Number(w.wealth_ratio_max_min) || 0).toFixed(1) + '×');
    if (w.wealth_alert) out.push('⚠️ 자산 격차 10배 초과 · 경제 점검 필요');
    return out;
  }
  function raceLine(r) {
    if (!r) return '';
    if (r.phase === 'done' || r.phase === 'finished') return '🏁 ' + (r.note || '경기 끝');
    var car = r.kind === 'car' ? '🚗 ' : '🏃 ';
    return '🏁 ' + car + r.aName + ' vs ' + r.bName + ' · ' + r.kindLabel + (r.laps > 1 ? ' ' + r.laps + '바퀴' : '');
  }
  function bigRows(w) {
    var out = [];
    if (w.race) out.push(raceLine(w.race));
    if (w.grand) out.push('🏁 그랑프리 · ' + (w.grand.kindLabel || '경기') + ' · ' + (w.grand.count || 0) + '마리 · ' + (w.grand.laps || 0) + '바퀴');
    var big = { race: 1, vehicle: 1, tune: 1, dividend: 1, park: 1, wage: 1, rocket: 1 };
    for (var i = 0; i < w.pets.length; i++) {
      var p = w.pets[i];
      var led = p.ledger || [];
      for (var k = 0; k < led.length; k++) {
        var d = led[k];
        if (!big[d.kind] || !d.amount) continue;
        var sign = d.amount >= 0 ? '+' : '-';
        out.push(p.name + '  ' + d.item + '  ' + sign + won(Math.abs(d.amount)) + '  (' + kindLabel(d.kind) + ')');
      }
    }
    if (!out.length) out.push('아직 큰 거래가 없어요');
    return out.slice(0, 80);
  }
  function walletRows(w) {
    var sorted = w.pets.slice().sort(function (a, b) { return (b.worth || 0) - (a.worth || 0); });
    return sorted.map(function (p) {
      return p.name + '  ' + won(p.money) + '  ' + p.houseName + '  ' + p.carName
        + '  부품' + p.parts + '  지능' + p.skillLevel + '  ' + record(p)
        + (p.crown ? '  👑' : '') + '  🌿' + gradeLabel(p.mileageGrade) + '(' + (p.mileageTotal || 0) + ')';
    });
  }

  function rowsHtml(rows) {
    return rows.map(function (r) { return '<div class="row">' + esc(r) + '</div>'; }).join('');
  }

  function renderPanel() {
    var w = world;
    if (!w || !panelMode) return;
    var body = $('panelBody');
    var tabs = $('panelTabs');
    var title = { asset: '💰 마을 자산', ledger: '📒 마을 장부', garage: '🚗 차고 · 수리소 · 공장', mind: '🧠 지능 · 소문 · GTP', nav: '🧭 지도와 목적지' }[panelMode];
    $('panelTitle').textContent = title;
    var scroll = body.scrollTop;
    var html = '';

    if (panelMode === 'asset') {
      tabs.hidden = true;
      html += '<div class="row">' + esc('경기 ' + w.racesRun + '회 · 놀이공원 ' + w.park.visits + '회 · 마을 자산 ' + won(w.totalWorth)) + '</div>';
      var sorted = w.pets.slice().sort(function (a, b) { return (b.worth || 0) - (a.worth || 0); });
      sorted.forEach(function (p) {
        var badge = roleLabel(p);
        var who = badge ? badge + ' ' + p.name : p.name;
        html += '<div class="row">' + esc(who + '   ' + won(p.money) + '   ' + p.houseName + ' · ' + p.carName + ' · 부품' + p.parts + ' · 지능' + p.skillLevel) + '</div>';
      });
      html += '<div class="row muted">' + esc('행복도 ' + Math.round((w.happiness || 0) * 100) + '% · 일하는 중 ' + w.activity.work + ' · 노는 중 ' + w.activity.play) + '</div>';
    } else if (panelMode === 'ledger') {
      tabs.hidden = false;
      tabs.innerHTML = [['sum', '요약'], ['big', '큰 거래·경기'], ['wallet', '로봇 지갑']].map(function (t) {
        return '<button type="button" data-tab="' + t[0] + '"' + (ledgerTab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>';
      }).join('');
      var rows = ledgerTab === 'big' ? bigRows(w) : ledgerTab === 'wallet' ? walletRows(w) : summaryRows(w);
      if (w.wealth_alert) {
        html += '<div class="row" style="color:#c0392b;font-weight:700">'
          + esc('⚠️ 자산 격차 10배 초과 · 경제 점검 필요 (상위10%/하위10% '
            + (Number(w.wealth_ratio_top10_bot10) || 0).toFixed(1) + '× · 최고/최저 '
            + (Number(w.wealth_ratio_max_min) || 0).toFixed(1) + '×)') + '</div>';
      }
      html += rowsHtml(rows);
      if (w.ceremony && w.ceremony.winnerName) {
        html += '<div class="row muted">🏆 시상식 — 우승 ' + esc(w.ceremony.winnerName) + '</div>';
      }
    } else if (panelMode === 'garage') {
      tabs.hidden = true;
      html += '<div class="sec">🏭 협동조합 공장 — 로봇들이 만드는 물건</div>';
      (w.factory.items || []).forEach(function (f) {
        html += '<div class="row">' + esc('· ' + f.name + '  재고 ' + f.stock + ' · 생산 ' + f.made + ' · 사용 ' + f.used) + '</div>';
      });
      html += '<div class="row muted">' + esc('· 공장 금고 ' + won(w.factory.vault) + ' · 생산 누계 ' + won(w.factory.production)) + '</div>';

      var p = pet(selected);
      if (p) {
        html += '<div class="sec">🚗 ' + esc(p.name) + '의 차고</div>';
        html += '<div class="row">' + esc('자동차 ' + (p.car === 0 ? '없음(걸어 다님)' : p.car + '등급 · ' + p.carName)
          + ' · 모터 ' + p.motor + '등급 ' + p.motorName + ' · 타이어 ' + p.tires + '등급 ' + p.tireName
          + ' · 부품 ' + p.parts + '등급 ' + p.partsName) + '</div>';
        html += '<div class="row muted">' + esc('최고 속도 ' + p.carTop + ' m/s · 접지 ' + p.carGrip + ' · 가속 ' + p.carAccel + ' · 지능 Lv.' + p.skillLevel) + '</div>';
        var tunes = [
          [0, '🚗 차 사기/교체', p.carCost, p.car === 0 ? '걸어 다님 → ' + p.carName : p.carName],
          [1, '⚙ 모터', p.motorCost, p.motorName],
          [2, '🛞 타이어', p.tireCost, p.tireName],
          [3, '🦿 로봇 부품', p.partCost, p.partsName]
        ];
        html += '<div class="tune-grid">';
        tunes.forEach(function (t) {
          var cost = Number(t[2]) || 0;
          var dis = cost <= 0 ? ' disabled' : '';
          html += '<button type="button" class="tune-btn" data-tune="' + t[0] + '"' + dis + '><b>' + esc(t[1]) + '</b>'
            + esc(cost > 0 ? won(cost) + ' · 지금 ' + t[3] : '최고 등급 · ' + t[3]) + '</button>';
        });
        html += '</div>';
      }
      html += '<div class="sec">🚗 로봇별 차고 상태</div>';
      w.pets.forEach(function (q) {
        html += '<div class="pet-row">' + esc('· ' + q.name + '  ' + (q.car === 0 ? '걸어 다님' : q.carName)
          + '  모터 ' + q.motor + ' · 타이어 ' + q.tires + '  로봇부품 ' + q.parts + '  지능 Lv.' + q.skillLevel) + '</div>';
      });
      html += '<div class="row muted" style="margin-top:6px">🛠 수리소는 로봇 정비와 부품·차량 튜닝을 모두 맡습니다.</div>';
    } else if (panelMode === 'mind') {
      tabs.hidden = true;
      var sm = w.selectedMind || {}, st = w.mindStats || {}, pm = pet(selected);
      html += '<div class="sec">🧠 ' + esc(pm ? pm.name : '선택한 로봇') + ' — IQ ' + (sm.iq || 0) + ' · 아는 말 ' + (sm.known || 0) + ' / ' + (sm.capacity || 0) + '</div>';
      (sm.dims || []).forEach(function (d) {
        html += '<div class="row">' + esc('· ' + d.name + '  ' + Math.round((d.cur || 0) * 100) + '%  (재능 ' + Math.round((d.talent || 0) * 100) + '%)') + '</div>';
      });
      var rec = sm.recentLearned || [];
      html += '<div class="sec">💬 최근 배운 말</div>';
      if (!rec.length) html += '<div class="row muted">아직 없어요</div>';
      rec.forEach(function (t) { html += '<div class="row">' + esc('· ' + t) + '</div>'; });
      html += '<div class="sec">🏘 마을 지능 · 소문 · GTP</div>';
      html += '<div class="row">' + esc('평균 IQ ' + Number(st.avgIq || 0).toFixed(1) + ' · 아는 말 평균 ' + Number(st.avgKnown || 0).toFixed(1) + '개') + '</div>';
      html += '<div class="row">' + esc('배운 말 누계 ' + (st.learned || 0) + ' · 소문 ' + (st.rumors || 0) + ' · GTP 질의 대기 ' + (st.gtpQueue || 0)) + '</div>';
      html += '<div class="row">' + esc('교육 수준 Lv.' + (st.eduLevel || 0) + ' · 교육 투자 누계 ' + won(st.eduInvested || 0)) + '</div>';
      html += '<div class="row muted">' + esc('겹침도 ' + Number(st.overlap || 0).toFixed(2) + ' · 자산-지능 상관 ' + Number(st.wealthCorr || 0).toFixed(2)) + '</div>';
    } else if (panelMode === 'nav') {
      tabs.hidden = true;
      html += '<button type="button" class="nav-space-btn" data-go="' + NAV_SPACE[0] + '"><b>' + esc(NAV_SPACE[1]) + '</b><span>' + esc(NAV_SPACE[2]) + '</span></button>';
      html += '<button type="button" class="nav-space-btn nav-orbit-btn" data-go="' + NAV_ORBIT[0] + '"><b>' + esc(NAV_ORBIT[1]) + '</b><span>' + esc(NAV_ORBIT[2]) + '</span></button>';
      html += '<button type="button" class="nav-space-btn nav-heli-btn" data-go="' + NAV_HELI[0] + '"><b>' + esc(NAV_HELI[1]) + '</b><span>' + esc(NAV_HELI[2]) + '</span></button>';
      html += '<button type="button" class="nav-space-btn nav-night-btn' + (nightOn ? ' on' : '') + '" data-night="1"><b>' + (nightOn ? '☀ 낮으로 보기' : '🌙 야경 모드 — 맨해튼 야경 보기') + '</b><span>' + (nightOn ? '지금은 밤 조명 · 누르면 늘 맑은 낮인 마을로 돌아가요' : '금융허브 100동의 창문 불빛 · 네온 첨탑 · 옥상 조명을 밤에 봐요') + '</span></button>';
      html += '<div class="sec">🗺 지도와 목적지</div>';
      html += '<div class="nav-grid">';
      NAV_PLACES.forEach(function (p) {
        html += '<button type="button" class="nav-btn" data-go="' + p[0] + '">' + esc(p[1]) + '</button>';
      });
      html += '</div>';
      html += '<div class="row muted">' + esc('🧭 우주 마을은 1,800m 궤도 거주지로 부드럽게 날아가 거대한 10배 우주 도시(중앙 대돔 + 방사형 6윙 · 유리 스카이 튜브)를 자유롭게 둘러보는 시점 — 화면에 맞춰 카메라 거리가 자동으로 잡히고, 아래 안내 바에서 다섯 우주 활동(🌱 스마트팜 · ☀ 태양광 · 🏨 호텔 · 🔭 천문대 · 👩‍🚀 EVA·도킹 항만)과 윙 라벨을 켜고 끌 수 있어요. 드래그(핀치)로 회전·확대. 🌍 궤도 비행은 전용 궤도 발사장의 전용 로켓에서 이륙·중력 턴으로 올라가 400km 궤도에서 지구를 한 바퀴 돌아 발사대로 돌아와요. 🚁 관광 헬기는 금융허브 H 헬리패드에서 이륙해 주요 건물을 돌며 1인칭 조종석으로 탑승해요.') + '</div>';
    }

    body.innerHTML = html;
    body.scrollTop = scroll;

    if (panelMode === 'ledger') {
      var btns = tabs.querySelectorAll('button[data-tab]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].onclick = (function (t) { return function () { setLedgerTab(t); }; })(btns[i].getAttribute('data-tab'));
      }
    }
    if (panelMode === 'garage') {
      var tbtns = body.querySelectorAll('button[data-tune]');
      for (var k = 0; k < tbtns.length; k++) {
        tbtns[k].onclick = (function (part) {
          return function () {
            var w2 = RP.tune(selected, part);
            if (w2) {
              var msg = w2.toast || '튜닝했어요';
              toast(msg);
              setSummary(msg, 4000);
            }
            renderPanel();
          };
        })(parseInt(tbtns[k].getAttribute('data-tune'), 10));
      }
    }
    if (panelMode === 'nav') {
      var nbtn = body.querySelector('button[data-night]');
      if (nbtn) nbtn.onclick = function () {
        setNightMode(!nightOn);
        toast(nightOn ? '🌙 야경 모드 — 금융허브 맨해튼 야경' : '☀ 맑은 낮으로 돌아왔어요');
        renderPanel();
      };
      var nbtns = body.querySelectorAll('button[data-go]');
      for (var n = 0; n < nbtns.length; n++) {
        nbtns[n].onclick = (function (key, label) {
          return function () {
            closePanel();
            // v5.13.2 — 조종 중이면 로봇도 함께 간다(도착 알림은 multi.js 가 띄운다)
            var went = window.PetApp && window.PetApp.go && window.PetApp.go(key);
            if (!went) toast(label + (key === 'map' || key === 'twin' ? ' — 걸으면 로봇에게 돌아와요' : ' — 이동!'));
          };
        })(nbtns[n].getAttribute('data-go'), nbtns[n].getAttribute('data-go') === NAV_SPACE[0] ? NAV_SPACE[1]
          : (nbtns[n].getAttribute('data-go') === NAV_ORBIT[0] ? NAV_ORBIT[1]
          : (nbtns[n].getAttribute('data-go') === NAV_HELI[0] ? NAV_HELI[1] : nbtns[n].textContent)));
      }
    }
  }

  // ------------------------------------------------------------ 가르치기 대화상자
  var tPick = 45;
  var tAll = false;
  var tText = '';
  function openTeach() {
    var typed = ($('sayInput').value || '').trim();
    tText = typed || lastText;
    if (!tText) { toast('먼저 로봇에게 말을 걸어 주세요.'); return; }
    if (!RP.game.states.length) return;
    tPick = 45;
    tAll = false;
    buildTeach();
    $('teachModal').hidden = false;
  }
  function buildTeach() {
    var states = RP.game.states;
    $('teachGuide').textContent = '이 말에 어울리는 감정과 강도를 골라 주세요.\n"' + tText + '"';
    var p = pet(selected);
    $('teachToOne').textContent = (p ? p.name : '선택한 로봇') + '에게';
    $('teachToOne').className = tAll ? '' : 'on';
    $('teachToAll').className = tAll ? 'on' : '';
    var em = $('teachEmotions');
    em.innerHTML = '';
    for (var e = 0; e < 30 && e * 4 < states.length; e++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = states[e * 4].emotion;
      if (Math.floor(tPick / 4) === e) b.className = 'on';
      b.onclick = (function (emotion) {
        return function () { tPick = emotion * 4 + (tPick % 4); buildTeach(); };
      })(e);
      em.appendChild(b);
    }
    var it = $('teachIntensities');
    it.innerHTML = '';
    for (var v = 0; v < 4 && v < states.length; v++) {
      var b2 = document.createElement('button');
      b2.type = 'button';
      b2.textContent = states[v].variant;
      if (tPick % 4 === v) b2.className = 'on';
      b2.onclick = (function (level) {
        return function () { tPick = Math.floor(tPick / 4) * 4 + level; buildTeach(); };
      })(v);
      it.appendChild(b2);
    }
    var s = states[Math.max(0, Math.min(states.length - 1, tPick))];
    $('teachPreview').textContent = s.name + '  (id ' + s.id + ')';
  }
  function applyTeach() {
    var states = RP.game.states;
    if (!states.length) return;
    var id = Math.max(0, Math.min(states.length - 1, tPick));
    var target = tAll ? -1 : selected;
    var w = RP.teach(tText, target, id);
    $('teachModal').hidden = true;
    if (w) {
      var p = w.pets[tAll ? 0 : target] || null;
      var line = '가르쳤어요: "' + tText + '" → ' + states[id].name
        + (tAll ? ' (모두에게)' : ' (' + (p ? p.name : '') + '에게)');
      setSummary(line, 5000);
      toast(line);
    }
  }

  // ------------------------------------------------------------ 이벤트 연결
  var icons = $('icons');
  icons.addEventListener('click', function (ev) {
    var b = ev.target;
    while (b && b !== icons && !b.getAttribute('data-act')) b = b.parentNode;
    if (!b || b === icons) return;
    var act = b.getAttribute('data-act');
    if (act === 'asset' || act === 'ledger' || act === 'garage' || act === 'mind' || act === 'nav') openPanel(act);
    else if (act === 'eye') toggleEye();
    else if (act === 'home') villageHome();
    else if (act === 'full') { if (!full && piloting()) bigScreen(); else setFull(!full); }
  });

  $('panelClose').onclick = closePanel;
  $('eyePrev').onclick = function () { switchEye(-1); };
  $('eyeNext').onclick = function () { switchEye(1); };
  $('eyeExit').onclick = function () { exitEye('마을 시점으로 돌아왔어요'); };
  $('buildingExit').onclick = exitBuilding;
  $('fullExit').onclick = function () { setFull(false); };

  $('sayForm').addEventListener('submit', function (ev) { ev.preventDefault(); submitSay(); });
  $('teachBtn').addEventListener('click', openTeach);
  $('teachCancel').addEventListener('click', function () { $('teachModal').hidden = true; });
  $('teachToOne').addEventListener('click', function () { tAll = false; buildTeach(); });
  $('teachToAll').addEventListener('click', function () { tAll = true; buildTeach(); });
  $('teachApply').addEventListener('click', applyTeach);
  $('teachModal').addEventListener('click', function (ev) { if (ev.target === $('teachModal')) $('teachModal').hidden = true; });

  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm('마을을 처음부터 다시 시작할까요?\n이 브라우저에 저장된 진행이 지워집니다.')) return;
    if (window.PetMulti && window.PetMulti.leave) window.PetMulti.leave('reset');
    RP.reset();
    closePanel();
    if (eyePet >= 0) setEye(-1);
    if (inBuilding) exitBuilding();
    toast('마을을 처음부터 다시 시작했어요');
  });

  // v5.14.0 — 창은 한 번에 하나만. 새 창이 열리면 먼저 열린 창을 닫는다.
  var WINDOWS = { panel: closePanel, multiPanel: function () { window.PetMulti.closePanel(); }, myHousePanel: function () { window.PetLanding.closeHouse(); } };
  window.addEventListener('load', function () {
    Object.keys(WINDOWS).forEach(function (id) {
      if ($(id)) new MutationObserver(function () { if (!$(id).hidden) Object.keys(WINDOWS).forEach(function (o) { if (o !== id && $(o) && !$(o).hidden) WINDOWS[o](); }); }).observe($(id), { attributes: true, attributeFilter: ['hidden'] });
    });
  });

  document.addEventListener('fullscreenchange', function () {
    syncIcons();
    if (!document.fullscreenElement && full) {
      full = false;
      document.body.classList.remove('full');
      $('fullExit').hidden = true;
      syncIcons();
    }
  });
  window.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (!$('teachModal').hidden) { $('teachModal').hidden = true; return; }
      if (panelMode) { closePanel(); return; }
      if (full) { setFull(false); return; }
      if (inBuilding) { exitBuilding(); return; }
      if (eyePet >= 0) exitEye('마을 시점으로 돌아왔어요');
    }
  });

  RP.on('world', onWorld);
  RP.on('pick', onPick);
  RP.on('building', enterBuilding);
  RP.on('buildingInfo', onBuildingInfo);
  RP.on('eyeChanged', function (id) { eyePet = (id | 0) >= 0 ? (id | 0) : -1; refreshEyeBar(); syncIcons(); });
  RP.on('cable', onCable);
  RP.on('error', onError);
  RP.on('toast', toast);
  RP.on('saved', onSaved);
  RP.on('open', function () {
    var st = RP.status();
    if (st.lastSavedAt) onSaved(st.lastSavedAt);
  });

  if (RP.game.world) onWorld(RP.game.world);
})();
