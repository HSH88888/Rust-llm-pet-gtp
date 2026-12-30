/*!
 * 러스트 펫 GTP v5.11.0 — 💾 이어하기 번호 (save.js)
 *
 *  · 번호를 한 번 만들면 로봇·레벨·집·코인·마지막 자리가 서버에 저절로 저장된다. 가입도 개인정보도 없다.
 *  · 다른 기기에서 그 번호를 넣으면 그대로 이어진다. 다듬기와 합치기는 서버의 러스트(rules/save.rs)가 한다.
 */
(function () {
  'use strict';
  var PM = window.PetMulti, L = window.PetLanding;
  if (!PM || !L) return;
  var CODE = 'myCode', EVERY = 60000;
  var sent = '', busy = false, lastAt = 0;
  function $(id) { return document.getElementById(id); }
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function base() { return PM.state().wsUrl.replace(/^ws/, 'http').replace(/\/ws(\?.*)?$/, ''); }
  function code() { var c = get(CODE, ''); return typeof c === 'string' ? c : ''; }
  function nice(c) { return c.replace(/(.{4})(?=.)/g, '$1-'); }

  /** 이 브라우저에 있는 기록 한 묶음 */
  function pack() { return { robots: get('myRobots', []), grow: get('myGrow', {}), house: get('myHouse', {}), resume: get('myResume', null) }; }
  /** 서버에서 온 기록을 이 브라우저에 풀어 놓는다(첫 화면에 있을 때만) */
  function unpack(d) {
    set('myRobots', d.robots); set('myGrow', d.grow); set('myHouse', d.house);
    if (d.resume) {
      set('myResume', d.resume); set('myRobot', d.resume.robot);
      if (d.resume.village) try { localStorage.setItem('startVillage', d.resume.village); } catch (e) {}
    }
    L.reload();
  }
  function call(path, body) {
    var b = base();
    if (!b) return Promise.reject(new Error('offline'));
    return fetch(b + path, { method: 'POST', body: JSON.stringify(body) }).then(function (r) {
      return r.json().then(function (v) { if (!r.ok) throw new Error(v.error || 'fail'); return v; });
    });
  }
  function note(t, bad) { var e = $('svNote'); e.textContent = t; e.className = 'sv-note' + (bad ? ' bad' : ''); }
  function why(e) {
    return e.message === 'no_save' ? '그 번호로 저장된 기록이 없어요. 번호를 다시 확인해 주세요'
      : e.message === 'bad_code' ? '번호는 글자와 숫자 12개예요. 0, 1, O, I 는 쓰이지 않아요'
      : '서버에 닿지 않았어요. 인터넷을 확인하고 다시 눌러 주세요';
  }
  function saved() { lastAt = Date.now(); paint(); }

  function paint() {
    var c = code();
    $('svHave').hidden = !c; $('svMake').hidden = !!c;
    $('svCode').textContent = nice(c);
    $('svWhen').textContent = lastAt ? '마지막 저장 ' + new Date(lastAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '놀면 1분마다 저절로 저장돼요';
    $('lbSave').textContent = c ? '💾 내 이어하기 번호 보기' : '💾 다른 기기에서 이어하기';
  }
  /** 바뀐 것이 있으면 저장한다. 첫 화면에서는 다른 기기에서 더 키운 것도 받아 온다. */
  function sync() {
    var c = code();
    if (!c || busy) return;
    var d = pack(), s = JSON.stringify(d), home = L.isHome();
    if (s === sent && !home) return;
    busy = true;
    call('/save', { code: c, data: d }).then(function (v) {
      sent = s; saved();
      if (home && L.isHome() && JSON.stringify(pack()) === s) { unpack(v.data); sent = JSON.stringify(pack()); }
    }).catch(function () { /* 다음 차례에 다시 */ }).then(function () { busy = false; });
  }
  /** 화면을 닫을 때 — 답을 기다리지 않고 보낸다 */
  function last() {
    var c = code(), b = base(), s = JSON.stringify(pack());
    if (c && b && s !== sent && navigator.sendBeacon && navigator.sendBeacon(b + '/save', JSON.stringify({ code: c, data: pack() }))) sent = s;
  }

  $('lbSave').onclick = function () { note(''); sure = ''; $('svLoad').textContent = '불러오기'; paint(); $('lsSaveSheet').hidden = false; };
  $('svMake').onclick = function () {
    var b = this; b.disabled = true; note('번호를 만드는 중이에요…');
    call('/save', { data: pack() }).then(function (v) {
      if (!set(CODE, v.code)) throw new Error('store');
      sent = JSON.stringify(pack()); saved(); note('저장했어요. 이 번호를 꼭 적어 두세요');
    }).catch(function (e) { note(why(e), true); }).then(function () { b.disabled = false; });
  };
  $('svCopy').onclick = function () {
    var t = nice(code());
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { note('번호를 복사했어요'); }, function () { note('복사가 안 돼요. 번호를 길게 눌러 복사해 주세요', true); });
  };
  var sure = '';
  $('svInput').oninput = function () { sure = ''; $('svLoad').textContent = '불러오기'; };
  $('svForm').onsubmit = function (ev) {
    ev.preventDefault();
    var c = $('svInput').value.replace(/[\s-]/g, '').toUpperCase(), b = $('svLoad');
    if (!c) { note('번호를 넣어 주세요', true); return; }
    // 이 기기에 키우던 것이 있으면 한 번 더 확인한다
    if (sure !== c && c !== code() && get('myResume', null)) {
      sure = c; b.textContent = '바꾸고 불러오기';
      note(code() ? '이 기기의 로봇이 그 번호의 로봇으로 바뀌어요. 지금 로봇은 ' + nice(code()) + ' 번호로 다시 부를 수 있어요. 괜찮으면 한 번 더 눌러 주세요' : '이 기기에서 키우던 로봇이 사라지고 그 번호의 로봇으로 바뀌어요. 남기려면 먼저 번호를 만들어 주세요. 괜찮으면 한 번 더 눌러 주세요', true);
      return;
    }
    last();   // 지금 번호의 기록을 마지막까지 저장해 두고 바꾼다
    b.disabled = true; note('불러오는 중이에요…');
    call('/load', { code: c }).then(function (v) {
      set(CODE, v.code);
      if (!v.data.resume) { try { localStorage.removeItem('myResume'); } catch (e) {} }
      unpack(v.data); sent = JSON.stringify(pack()); saved();
      $('svInput').value = ''; note('불러왔어요. 첫 화면에서 이어하기를 누르세요');
    }).catch(function (e) { note(why(e), true); }).then(function () { b.disabled = false; sure = ''; b.textContent = '불러오기'; });
  };

  setInterval(function () { if (!document.hidden && !L.isHome()) sync(); }, EVERY);
  window.addEventListener('pagehide', last);
  document.addEventListener('visibilitychange', function () { if (document.hidden) last(); });
  L.onHome(sync);
  paint(); sync();
  window.PetSave = { sync: sync, code: code };
})();
