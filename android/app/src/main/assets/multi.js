/*!
 * 러스트 펫 GTP v5.10.0 — 🌐 웹 멀티플레이 (multi.js)
 *
 *  · 주소 하나(https://rust-llm-pet-gtp.pages.dev)만 열면 누구든 마을에 들어와 **로봇 한 기**가 되어 논다.
 *  · 두 가지 입장 방식:
 *      🤖 새 로봇으로 입장   — 닉네임·색을 골라 내 로봇을 마을에 세운다
 *      🎭 기존 로봇 조종     — 마을의 400마리 AI 로봇 중 하나를 골라 직접 몰고 다닌다(그 로봇의 AI 는 잠시 멈춤)
 *  · 서버: Cloudflare Worker + Durable Object (server/ · bird-heaven 방식) · 규칙은 server/rules (러스트) 하나.
 *    서버가 아직 없거나 닿지 않아도 **솔로 체험 모드**로 그대로 논다(로봇 생성·걷기·점프·채팅 말풍선 모두 로컬).
 *  · 조종: WASD/방향키(카메라 기준 이동) · Shift 달리기 · Space 점프 · E 손 흔들기 · Enter 채팅 · 터치 조이스틱.
 *  · pet3d.js 와의 약속(최소 연결부): window.PetMulti.{pilotFor, isRemotePossessed, followTarget, panHook,
 *    afterPilot, hideHudBubble} · window.PetStage.{project, groundY, robotPos, robotGroup, robotSay, camGet, camSet}.
 *  · android/app/src/main/assets/multi.js 와 docs/multi.js 는 **같은 파일**이다(web/build.sh 가 복사).
 */
(function () {
  'use strict';

  var RP = window.RustPet || null;
  var MV = window.MV || null;
  var PS = window.PetStage || null;
  var T = window.THREE || null;
  if (!MV || !PS || !T || !window.PetRig) return;

  // ------------------------------------------------------------ 작은 도우미
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function approach(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }
  function wrapPi(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function approachAngle(cur, target, rate, dt) {
    var d = wrapPi(target - cur);
    return cur + d * clamp(1 - Math.exp(-rate * dt), 0, 1);
  }
  function tidy(s, max) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
      .trim().slice(0, max);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }
  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return [255, 200, 61];
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lighten(rgb, d) {
    return [Math.min(255, rgb[0] + d), Math.min(255, rgb[1] + d), Math.min(255, rgb[2] + d)];
  }

  // ------------------------------------------------------------ 상수
  var STORE_KEY = 'rustpet_multi_v1';
  var COLORS = [
    { name: '해바라기', hex: '#ffc83d', rgb: [255, 200, 61] },
    { name: '하늘', hex: '#4cc9f0', rgb: [76, 201, 240] },
    { name: '민트', hex: '#52d6a4', rgb: [82, 214, 164] },
    { name: '핑크', hex: '#ff6b9d', rgb: [255, 107, 157] },
    { name: '보라', hex: '#9b7bff', rgb: [155, 123, 255] },
    { name: '주황', hex: '#ff8a3d', rgb: [255, 138, 61] }
  ];
  var ADJ = ['반짝이는', '느긋한', '씩씩한', '포근한', '명랑한', '수줍은', '날쌘', '다정한'];
  var NOUN = ['별봇', '구름봇', '다솜봇', '꼬마봇', '솜봇', '달빛봇', '산책봇', '참새봇'];
  var WALK_SPEED = 3.3, RUN_SPEED = 6.4, JUMP_V = 8.4, GRAVITY = 24;
  var POSE_EVERY_MS = 85;          // ≈12Hz — 서버 상한(16Hz) 안쪽
  var CHAT_BUBBLE_MS = 6500;       // 말풍선이 머리 위에 머무는 시간(≈6.5초)
  var EMOTE_WAVE_MS = 1500, EMOTE_JUMP_MS = 620;
  var WORLD_X0 = -360, WORLD_X1 = 1700, WORLD_Z0 = -460, WORLD_Z1 = 1360;
  var IDLE_MOVE = 0.02;            // 이보다 덜 움직였으면 서 있는 것 — 위치를 보내지 않는다(무료 한도 절약)
  var RETRY_MAX_MS = 30000;        // 끊기면 1.5초부터 최대 30초 간격으로 붙을 때까지 다시 시도한다
  var WORLD_EVERY_MS = 1500;       // 마을지기가 로봇 400마리 소식을 보내는 간격
  var WORLD_QUIET_MS = 7000;       // 소식이 이만큼 끊기면 서버에 알려 다른 사람이 이어받게 한다

  function randomNick() {
    return ADJ[(Math.random() * ADJ.length) | 0] + ' ' + NOUN[(Math.random() * NOUN.length) | 0];
  }

  // ------------------------------------------------------------ 설정 (?ws= · ?room= · localStorage)
  var qs = {};
  try {
    var q = String(location.search || '').replace(/^\?/, '').split('&');
    for (var qi = 0; qi < q.length; qi++) {
      if (!q[qi]) continue;
      var kv = q[qi].split('=');
      qs[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
    }
  } catch (e) {}
  var queryWs = (qs.ws || '').trim();
  var roomName = tidy(qs.room || 'main', 16).toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'main';

  var cfg = { nick: '', color: 0, ws: '' };
  (function loadCfg() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          cfg.nick = tidy(o.nick, 12);
          cfg.color = clamp(o.color | 0, 0, COLORS.length - 1);
          cfg.ws = typeof o.ws === 'string' ? o.ws.trim() : '';
        }
      }
    } catch (e) {}
    if (!cfg.nick) cfg.nick = randomNick();
  })();
  function saveCfg() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  function normWs(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (u.indexOf('https://') === 0) u = 'wss://' + u.slice(8);
    else if (u.indexOf('http://') === 0) u = 'ws://' + u.slice(7);
    else if (u.indexOf('//') === 0) u = (location.protocol === 'https:' ? 'wss:' : 'ws:') + u;
    else if (!/^wss?:\/\//i.test(u)) return '';
    u = u.replace(/\/+$/, '');
    // 주소만 넣었으면(경로 없음) /ws 를 붙인다
    var after = u.replace(/^wss?:\/\//i, '');
    if (after.indexOf('/') < 0) u += '/ws';
    return u;
  }
  function withRoom(u) {
    if (!u) return '';
    if (/[?&]room=/.test(u)) return u;
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'room=' + encodeURIComponent(roomName);
  }
  function baseWs() {
    if (queryWs) return normWs(queryWs);
    if (cfg.ws) return normWs(cfg.ws);
    var d = typeof window.MULTI_WS_URL === 'string' ? window.MULTI_WS_URL.trim() : '';
    return d ? normWs(d) : '';
  }
  function effectiveWs() { return withRoom(baseWs()); }
  function countUrl() {
    var u = effectiveWs();
    if (!u) return '';
    try {
      var http = u.replace(/^ws/, 'http').replace(/\/ws(\?|$)/, '/count$1');
      return http;
    } catch (e) { return ''; }
  }

  // ------------------------------------------------------------ 상태
  var pilot = null;          // 내 로봇(조종 중) — {active, mode:'new'|'possess', index, npcName, name, color, rgb, accent, x,y,z, face, ...}
  var rig = null;            // 새 로봇일 때의 내 3D 리그
  var ring = null;           // 내 발밑 발광 링(리그 또는 NPC group 에 붙는다)
  var savedCam = null;       // 조종 전 카메라 — 나가면 되돌린다
  var modeTab = 'new';       // 'new' | 'possess'
  var chosenPet = -1;        // 기존 로봇 조종에서 고른 pets 번호
  var petManual = false;     // 사용자가 직접 골랐는가
  var remotes = new Map();   // id -> 접속자 기록
  var taken = {};            // 기존 로봇 조종 거절 기록 — pilotId -> {by, until} (서버가 '다른 유저 조종 중' 이라 했을 때)
  var ws = null, wsOpen = false, wsUrl = '', serverState = 'idle';   // idle|connecting|online|offline|solo
  var wsRetry = 0, reconnectTimer = 0, pingTimer = 0, lastPose = 0;
  var myId = 0, lobbyOnline = -1, lobbyTimer = 0;
  var inputs = { keys: {}, joy: { x: 0, y: 0, mag: 0, active: false } };
  var touchKnown = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  var ui = {};
  var loopLast = 0, toastTimer = 0;
  var hostId = 0, worldTimer = 0, worldAt = 0, following = false;   // 마을지기(로봇 소식을 보내는 사람) 번호
  var myLevel = 1;
  var hooks = {};
  function emit(name, a, b) { (hooks[name] || []).forEach(function (f) { try { f(a, b); } catch (e) {} }); }
  function sizeOf(level) { return RP && RP.size ? RP.size(level | 0) : 1; }

  // ------------------------------------------------------------ 스타일 (web.css 와 같은 크림 종이 팔레트)
  var CSS = [
    '#multiBadge{position:fixed;right:max(10px,env(safe-area-inset-right));top:calc(max(8px,env(safe-area-inset-top)) + 48px);z-index:16;padding:3px 9px;border-radius:999px;background:rgba(44,39,51,.62);color:#fff;font:600 10.5px/1.3 -apple-system,"Roboto","Noto Sans KR",sans-serif;letter-spacing:-.01em;white-space:nowrap;box-shadow:0 2px 8px rgba(30,50,80,.18);pointer-events:none}',
    '#multiBadge.on{background:rgba(24,120,72,.86)}',
    '#multiBadge.solo{background:rgba(90,82,102,.55)}',
    'body.full #multiBadge{display:none}',
    '.icon.multi-on{background:#ffe3a6}',
    '.multi-fab{position:fixed;z-index:18;right:10px;top:calc(max(8px,env(safe-area-inset-top)) + 6px);width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.92);font-size:18px;line-height:1;box-shadow:0 2px 8px rgba(30,50,80,.2);cursor:pointer;display:grid;place-items:center}',
    '.multi-fab.multi-on{background:#ffe3a6}',
    '#multiPanel{position:fixed;z-index:30;right:max(10px,env(safe-area-inset-right));top:calc(max(8px,env(safe-area-inset-top)) + 56px);width:min(322px,calc(100vw - 20px));max-height:calc(100vh - 74px);max-height:calc(100dvh - 74px - env(safe-area-inset-bottom));overflow-y:auto;background:rgba(255,250,240,.97);color:#2c2733;border:1px solid rgba(160,140,100,.5);border-radius:16px;box-shadow:0 14px 36px rgba(30,30,50,.28);padding:12px 13px 13px;font:12px/1.4 -apple-system,"Roboto","Noto Sans KR","Apple SD Gothic Neo",sans-serif;touch-action:pan-y;-webkit-user-select:none;user-select:none}',
    '#multiPanel[hidden]{display:none}',
    '#multiPanel .mhd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:-12px -13px 2px;padding:10px 13px 8px;position:sticky;top:-12px;z-index:2;background:#fffaf0}',
    '#multiPanel .mhd .mxwrap{display:flex;gap:4px;flex:none}',
    '#multiPanel .mx[hidden]{display:none}',
    '#multiPanel .mhd b{font-size:14.5px;letter-spacing:-.01em}',
    '#multiPanel .mx{border:0;background:#efe1c6;color:#5b4a34;border-radius:8px;padding:4px 9px;font:700 12px -apple-system,"Roboto","Noto Sans KR",sans-serif;cursor:pointer}',
    '#multiPanel .mst{font-size:11px;color:#6b6075;margin:3px 0 8px;line-height:1.35}',
    '#multiPanel .mst b{color:#1d7a4a}',
    '#multiPanel .mtabs{display:flex;gap:5px;background:#f3e9d6;border-radius:11px;padding:3px;margin-bottom:9px}',
    '#multiPanel .mtab{flex:1;border:0;background:transparent;color:#6b5b41;border-radius:9px;padding:6px 4px;font:700 11.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;cursor:pointer;white-space:nowrap}',
    '#multiPanel .mtab.on{background:#fffaf0;color:#2c2733;box-shadow:0 1px 4px rgba(60,50,30,.18)}',
    '#multiPanel .mrow{display:flex;align-items:center;gap:6px;margin:6px 0}',
    '#multiPanel .mrow>label{flex:none;width:44px;font-weight:700;font-size:11.5px;color:#5a5266}',
    '#multiPanel input[type=text],#multiPanel input:not([type]){flex:1;min-width:0;border:1px solid rgba(160,140,100,.45);border-radius:9px;padding:6px 9px;background:#fffdf8;color:#2c2733;font:600 12px -apple-system,"Roboto","Noto Sans KR",sans-serif;outline:none}',
    '#multiPanel input:focus{border-color:#e0a63a;box-shadow:0 0 0 2px rgba(255,200,61,.3)}',
    '#multiPanel .mbtn{border:0;border-radius:10px;padding:8px 10px;font:700 12px -apple-system,"Roboto","Noto Sans KR",sans-serif;cursor:pointer;background:#efe1c6;color:#4a3c28;transition:transform .06s ease}',
    '#multiPanel .mbtn:active{transform:scale(.97)}',
    '#multiPanel .mbtn.sm{padding:5px 8px;font-size:11px;border-radius:8px}',
    '#multiPanel .mbtn.wide{flex:1;text-align:left}',
    '#multiPanel .mbtn.primary{flex:1;background:#2c2733;color:#fff;padding:10px 12px;font-size:13px}',
    '#multiPanel .mbtn.primary:disabled{background:#b9b1c2;cursor:not-allowed}',
    '#multiPanel .mbtn.dark{background:#5a5266;color:#fff}',
    '#multiPanel .mbtn.on{background:#ffd166;color:#2c2733}',
    '#multiPanel .mcolors{display:flex;gap:6px;flex-wrap:wrap}',
    '#multiPanel .mcol{width:24px;height:24px;border-radius:50%;border:2px solid rgba(0,0,0,.08);cursor:pointer;padding:0;position:relative}',
    '#multiPanel .mcol.on{border-color:#2c2733;box-shadow:0 0 0 2px rgba(255,200,61,.6)}',
    '#multiPanel .minfo{font-size:11px;color:#6b6075;margin:2px 0 4px;min-height:16px;line-height:1.35}',
    '#multiPanel .minfo.lock{color:#b0452e;font-weight:700}',
    '#multiPanel .macts{display:flex;gap:6px;margin-top:9px}',
    '#multiPanel .mhint{font-size:10.5px;color:#8a7a5e;margin-top:6px;line-height:1.4}',
    '#multiPanel details.msrv{margin-top:8px;border-top:1px dashed rgba(160,140,100,.4);padding-top:6px}',
    '#multiPanel details.msrv summary{font-size:11px;color:#6b6075;cursor:pointer;font-weight:700}',
    '#multiPanel details.msrv input{width:100%;margin-top:6px}',
    '#multiPanel .mact-line{background:#f6eedd;border-radius:10px;padding:8px 10px;margin-bottom:2px}',
    '#multiPanel .mact-line b{display:block;font-size:13px}',
    '#multiPanel .mact-line span{font-size:11px;color:#6b6075}',
    '#multiTags{position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden}',
    '.mtag{position:absolute;left:0;top:0;padding:2px 8px 3px;border-radius:999px;background:rgba(255,252,244,.95);color:#2c2733;font:700 11.5px/1.3 -apple-system,"Roboto","Noto Sans KR","Apple SD Gothic Neo",sans-serif;white-space:nowrap;box-shadow:0 2px 6px rgba(20,30,50,.28);border:1.5px solid rgba(40,30,60,.12);will-change:transform;transform:translate3d(-9999px,-9999px,0)}',
    '.mtag.own{background:rgba(44,39,51,.9);color:#fff;border-color:rgba(255,255,255,.25)}',
    '.mtag .mdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle;box-shadow:0 0 6px currentColor}',
    '.mtag:not(.own){margin-top:0;border-color:#ffc83d}',
    '.mtag .mpin{position:absolute;left:50%;bottom:calc(100% + 3px);width:26px;height:26px;margin-left:-13px;filter:drop-shadow(0 2px 3px rgba(20,30,50,.35));animation:mpin 1.6s ease-in-out infinite}',
    '.mtag .mpin circle{fill:#ffd23f;stroke:#3b2503;stroke-width:1.600}',
    '.mtag .mpin path{fill:#3b2503}',
    '@keyframes mpin{50%{transform:translateY(-4px)}}',
    '@media (prefers-reduced-motion:reduce){.mtag .mpin{animation:none}}',
    '.mtag .mlv{margin-left:4px;color:#a86400;font-weight:800;font-size:10.5px}',
    '.mtag.own .mlv{color:#ffd23f}',
    '.mtag .msub{opacity:.72;font-weight:600;margin-left:3px}',
    '.mtag .mcrown{margin-right:3px}',
    '#multiChip{position:fixed;z-index:16;left:max(10px,env(safe-area-inset-left));top:calc(max(8px,env(safe-area-inset-top)) + 58px);padding:5px 12px;border-radius:999px;background:rgba(44,39,51,.82);color:#fff;font:600 11.5px/1.3 -apple-system,"Roboto","Noto Sans KR",sans-serif;white-space:nowrap;box-shadow:0 4px 12px rgba(20,30,50,.22);pointer-events:none}',
    '#multiChip[hidden]{display:none}',
    '#multiChip b{font-weight:800}',
    '#multiDrive{position:fixed;z-index:26;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));display:flex;align-items:center;gap:5px;width:min(420px,calc(100vw - 20px));background:rgba(255,250,240,.95);border:1px solid rgba(160,140,100,.45);border-radius:999px;padding:5px 6px 5px 14px;box-shadow:0 10px 26px rgba(30,40,60,.24);font-family:-apple-system,"Roboto","Noto Sans KR",sans-serif}',
    '#multiDrive[hidden]{display:none}',
    '#multiChatForm{flex:1;display:flex;align-items:center;gap:4px;min-width:0;margin:0}',
    '#multiChatInput{flex:1;min-width:0;border:0;background:transparent;outline:none;color:#2c2733;font:600 12.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;padding:5px 2px}',
    '#multiChatSend{border:0;background:#ffe3a6;color:#4a3c28;border-radius:999px;padding:6px 11px;font:700 11.5px -apple-system,"Roboto","Noto Sans KR",sans-serif;cursor:pointer}',
    '#multiEmotes{display:flex;gap:4px}',
    '#multiEmotes button{width:32px;height:32px;border-radius:50%;border:0;background:#f3e9d6;font-size:15px;line-height:1;cursor:pointer;display:grid;place-items:center}',
    '#multiEmotes button:active{transform:scale(.9);background:#ffd166}',
    'body.multi-driving #bottom{display:none}',
    'body.multi-driving #goods{display:none}',
    'body.multi-riding:not(.fair-drive) .multi-joy{display:none!important}','body.multi-riding #multiChip,body.multi-riding #spaceHud{display:none!important}',
    '#multiToast{position:fixed;z-index:40;left:50%;top:calc(max(8px,env(safe-area-inset-top)) + 96px);transform:translateX(-50%);padding:7px 14px;border-radius:999px;background:rgba(44,39,51,.9);color:#fff;font:600 12px/1.35 -apple-system,"Roboto","Noto Sans KR",sans-serif;box-shadow:0 8px 20px rgba(20,30,50,.3);max-width:calc(100vw - 24px);text-align:center}',
    '#multiToast[hidden]{display:none}',
    '.multi-joy{position:fixed;z-index:27;left:max(14px,env(safe-area-inset-left));bottom:max(64px,env(safe-area-inset-bottom));width:118px;height:118px;border-radius:50%;background:rgba(44,39,51,.22);border:1.5px solid rgba(255,255,255,.55);box-shadow:inset 0 0 0 8px rgba(255,255,255,.12),0 6px 18px rgba(20,30,50,.2);display:none;touch-action:none}',
    'body.multi-touch.multi-driving .multi-joy{display:block}',
    '.multi-joy .knob{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px 0 0 -25px;border-radius:50%;background:rgba(255,250,240,.92);box-shadow:0 3px 10px rgba(20,30,50,.3);pointer-events:none}',
    '#multiChatSend{flex:none;white-space:nowrap}',
    'body.multi-touch .multi-joy{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 62px)}',
    'body.multi-touch #multiChip{top:auto;bottom:calc(max(12px,env(safe-area-inset-bottom)) + 190px);left:14px;transform:none;font-size:11px}'
  ].join('\n');

  // ------------------------------------------------------------ 화면 만들기
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.indexOf('data-') === 0 || k.indexOf('aria-') === 0) e.setAttribute(k, attrs[k]);
      else e[k] = attrs[k];
    }
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function buildUI() {
    var st = document.createElement('style');
    st.id = 'multiCss';
    st.textContent = CSS;
    document.head.appendChild(st);

    ui.btn = document.getElementById('multiBtn');
    if (!ui.btn) {
      ui.btn = el('button', { id: 'multiBtn', class: 'multi-fab', type: 'button', title: '웹 멀티플레이' }, '🌐');
      document.body.appendChild(ui.btn);
    }
    ui.btn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); togglePanel(); });

    ui.badge = document.getElementById('multiBadge');
    if (!ui.badge) {
      ui.badge = el('div', { id: 'multiBadge', 'aria-live': 'polite' }, '⚪ 솔로 체험');
      document.body.appendChild(ui.badge);
    }

    ui.tags = el('div', { id: 'multiTags' });
    document.body.appendChild(ui.tags);

    ui.chip = el('div', { id: 'multiChip', hidden: true });
    document.body.appendChild(ui.chip);

    ui.panel = el('div', { id: 'multiPanel', hidden: true });
    ui.panel.innerHTML =
      '<div class="mhd"><b>🌐 웹 멀티플레이</b><span class="mxwrap"><button class="mx" id="multiHome" type="button" hidden>🏠 첫 화면</button><button class="mx" id="multiClose" type="button">닫기</button></span></div>' +
      '<div class="mst" id="multiStatus"></div>' +
      '<div id="multiSetup">' +
        '<div class="mtabs"><button type="button" class="mtab on" id="multiTabNew">🤖 새 로봇</button><button type="button" class="mtab" id="multiTabPossess">🎭 기존 로봇 조종</button></div>' +
        '<div id="multiSecNew">' +
          '<div class="mrow"><label>닉네임</label><input id="multiNick" type="text" maxlength="12" autocomplete="off" placeholder="반짝이는 별봇"><button class="mbtn sm" id="multiDice" type="button" title="랜덤 이름">🎲</button></div>' +
          '<div class="mrow"><label>색상</label><div class="mcolors" id="multiColors"></div></div>' +
        '</div>' +
        '<div id="multiSecPossess" hidden>' +
          '<div class="mrow"><label>로봇</label><input id="multiPetSearch" type="text" list="multiPetList" autocomplete="off" placeholder="이름으로 찾기 (400마리)"><datalist id="multiPetList"></datalist></div>' +
          '<div class="mrow"><button type="button" class="mbtn sm wide" id="multiPickSel">🎯 현재 선택 로봇 — <span id="multiSelName">…</span></button></div>' +
          '<div class="minfo" id="multiPetInfo"></div>' +
        '</div>' +
        '<details class="msrv"><summary>서버 주소 (멀티 서버)</summary><input id="multiWsUrl" type="text" autocomplete="off" placeholder="wss://rust-pet-gtp-multi.&lt;계정&gt;.workers.dev/ws"><div class="mhint">비워 두면 <b>솔로 체험 모드</b>로 놀아요. Cloudflare Worker(server/)를 배포했으면 주소를 넣어 주세요 · 주소는 이 브라우저에만 저장됩니다.</div></details>' +
        '<div class="macts">' +
          '<button class="mbtn primary" id="multiEnter" type="button">🤖 새 로봇으로 입장</button>' +
          '<button class="mbtn" id="multiSpectate" type="button">👀 구경 모드</button>' +
        '</div>' +
        '<div class="mhint">조종: WASD/방향키 · Shift 달리기 · Space 점프 · E 손 흔들기 · Enter 채팅 · 터치 조이스틱</div>' +
      '</div>' +
      '<div id="multiActive" hidden>' +
        '<div class="mact-line"><b id="multiActTitle"></b><span id="multiActSub"></span></div>' +
        '<div class="macts"><button class="mbtn sm" id="multiSwitch" type="button">🔄 모드 바꾸기</button><button class="mbtn dark" id="multiLeave" type="button">👀 구경 모드 (나가기)</button></div>' +
        '<div class="mhint">WASD/방향키 이동 · Shift 달리기 · Space 점프 · E 손 흔들기 · Enter 채팅</div>' +
      '</div>';
    document.body.appendChild(ui.panel);

    ui.drive = el('div', { id: 'multiDrive', hidden: true });
    ui.drive.innerHTML =
      '<form id="multiChatForm" autocomplete="off"><input id="multiChatInput" type="text" maxlength="80" placeholder="함께 한 마디… (Enter)" enterkeyhint="send"><button type="submit" id="multiChatSend">보내기</button></form>' +
      '<div id="multiEmotes"><button type="button" id="multiWave" title="손 흔들기 (E)">👋</button><button type="button" id="multiJump" title="점프 (Space)">⤒</button></div>';
    document.body.appendChild(ui.drive);

    ui.joy = el('div', { class: 'multi-joy', id: 'multiJoy' });
    ui.joy.innerHTML = '<div class="knob" id="multiKnob"></div>';
    document.body.appendChild(ui.joy);

    ui.toast = el('div', { id: 'multiToast', hidden: true });
    document.body.appendChild(ui.toast);

    // ── 참조
    ui.setup = document.getElementById('multiSetup');
    ui.active = document.getElementById('multiActive');
    ui.status = document.getElementById('multiStatus');
    ui.tabNew = document.getElementById('multiTabNew');
    ui.tabPossess = document.getElementById('multiTabPossess');
    ui.secNew = document.getElementById('multiSecNew');
    ui.secPossess = document.getElementById('multiSecPossess');
    ui.nick = document.getElementById('multiNick');
    ui.dice = document.getElementById('multiDice');
    ui.colors = document.getElementById('multiColors');
    ui.petSearch = document.getElementById('multiPetSearch');
    ui.petList = document.getElementById('multiPetList');
    ui.pickSel = document.getElementById('multiPickSel');
    ui.selName = document.getElementById('multiSelName');
    ui.petInfo = document.getElementById('multiPetInfo');
    ui.wsUrl = document.getElementById('multiWsUrl');
    ui.enter = document.getElementById('multiEnter');
    ui.spectate = document.getElementById('multiSpectate');
    ui.actTitle = document.getElementById('multiActTitle');
    ui.actSub = document.getElementById('multiActSub');
    ui.switchBtn = document.getElementById('multiSwitch');
    ui.leaveBtn = document.getElementById('multiLeave');
    ui.chatForm = document.getElementById('multiChatForm');
    ui.chatInput = document.getElementById('multiChatInput');
    ui.waveBtn = document.getElementById('multiWave');
    ui.jumpBtn = document.getElementById('multiJump');
    ui.knob = document.getElementById('multiKnob');

    // ── 색상 동그라미
    for (var i = 0; i < COLORS.length; i++) {
      (function (idx) {
        var b = el('button', { type: 'button', class: 'mcol', title: COLORS[idx].name });
        b.style.background = COLORS[idx].hex;
        b.setAttribute('data-col', String(idx));
        b.addEventListener('click', function () { cfg.color = idx; saveCfg(); paintColors(); });
        ui.colors.appendChild(b);
      })(i);
    }

    // ── 이벤트
    document.getElementById('multiClose').addEventListener('click', closePanel);
    var homeBtn = document.getElementById('multiHome');
    if (homeBtn) {
      homeBtn.addEventListener('click', function () {
        // v5.9.22 — 🏠 첫 화면(로봇·마을 고르기)으로 돌아간다 — 웹 랜딩(landing.js)이 있을 때만 보인다.
        if (window.PetLanding && window.PetLanding.openHome) { closePanel(); window.PetLanding.openHome(); }
        else toast('첫 화면은 웹에서 열 수 있어요');
      });
      if (window.PetLanding) homeBtn.hidden = false;
    }
    ui.tabNew.addEventListener('click', function () { setTab('new'); });
    ui.tabPossess.addEventListener('click', function () { setTab('possess'); });
    ui.dice.addEventListener('click', function () { cfg.nick = randomNick(); ui.nick.value = cfg.nick; saveCfg(); });
    ui.nick.addEventListener('input', function () { cfg.nick = tidy(ui.nick.value, 12); saveCfg(); });
    ui.nick.addEventListener('blur', function () { if (!tidy(ui.nick.value, 12)) { cfg.nick = randomNick(); } ui.nick.value = cfg.nick; saveCfg(); });
    ui.petSearch.addEventListener('input', function () { onPetSearch(); });
    ui.pickSel.addEventListener('click', function () { pickSelectedPet(true); });
    ui.wsUrl.addEventListener('change', function () {
      cfg.ws = normWs(ui.wsUrl.value);
      if (ui.wsUrl.value.trim() && !cfg.ws) toast('주소는 ws:// 또는 wss:// 로 시작해야 해요');
      saveCfg();
      wsRetry = 0;
      if (serverState !== 'online' && serverState !== 'connecting') { serverState = effectiveWs() ? 'idle' : 'solo'; }
      refreshLobbyCount();
      renderBadge();
      refreshPanel();
    });
    ui.enter.addEventListener('click', function () {
      cfg.nick = tidy(ui.nick.value, 12) || cfg.nick || randomNick();
      ui.nick.value = cfg.nick;
      saveCfg();
      if (modeTab === 'new') enterNew();
      else enterPossess(chosenPet);
    });
    ui.spectate.addEventListener('click', function () {
      closePanel();
      toast('👀 구경 모드 — 마을을 자유롭게 둘러보세요');
    });
    ui.switchBtn.addEventListener('click', function () { leave('switch'); });
    ui.leaveBtn.addEventListener('click', function () { leave('spectate'); closePanel(); });
    ui.chatForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var text = tidy(ui.chatInput.value, 80);
      ui.chatInput.value = '';
      if (text) sendChat(text);
      if (ui.chatInput.blur) ui.chatInput.blur();
    });
    ui.waveBtn.addEventListener('click', function () { doWave(); });
    ui.jumpBtn.addEventListener('click', function () { doJump(); });
    ui.chatInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') ui.chatInput.blur();
      ev.stopPropagation();
    });

    bindJoystick();
    paintColors();
    ui.nick.value = cfg.nick;
    ui.wsUrl.value = queryWs || cfg.ws || (typeof window.MULTI_WS_URL === 'string' ? window.MULTI_WS_URL.trim() : '');
    serverState = effectiveWs() ? 'idle' : 'solo';
    renderBadge();
  }

  function paintColors() {
    if (!ui.colors) return;
    var cs = ui.colors.children;
    for (var i = 0; i < cs.length; i++) cs[i].classList.toggle('on', i === cfg.color);
  }

  function toast(text) {
    if (!ui.toast) return;
    ui.toast.textContent = text || '';
    ui.toast.hidden = !text;
    clearTimeout(toastTimer);
    if (text) toastTimer = setTimeout(function () { ui.toast.hidden = true; }, 2600);
  }

  // ------------------------------------------------------------ 패널
  function setTab(tab) {
    modeTab = tab === 'possess' ? 'possess' : 'new';
    if (modeTab === 'possess' && chosenPet < 0) pickSelectedPet(false);
    refreshPanel();
  }
  function openPanel() {
    refreshSelected();
    if (modeTab === 'possess') buildPetList();
    refreshPanel();
    ui.panel.hidden = false;
    ui.btn.classList.add('multi-on');
  }
  function closePanel() {
    if (!ui.panel) return;
    ui.panel.hidden = true;
    ui.btn.classList.remove('multi-on');
  }
  function togglePanel() { if (ui.panel.hidden) openPanel(); else closePanel(); }

  function refreshPanel() {
    if (!ui.panel) return;
    var driving = !!(pilot && pilot.active);
    ui.setup.hidden = driving;
    ui.active.hidden = !driving;
    ui.tabNew.classList.toggle('on', modeTab === 'new');
    ui.tabPossess.classList.toggle('on', modeTab === 'possess');
    ui.secNew.hidden = modeTab !== 'new';
    ui.secPossess.hidden = modeTab !== 'possess';
    ui.nick.value = cfg.nick;
    paintColors();

    if (driving) {
      if (pilot.mode === 'possess') {
        ui.actTitle.textContent = '🎭 ' + (pilot.npcName || '로봇') + ' 조종 중';
        ui.actSub.textContent = '조종자 ' + pilot.name + ' · 그 로봇의 AI 는 잠시 쉬어요';
      } else {
        ui.actTitle.textContent = '🤖 새 로봇 · ' + pilot.name;
        ui.actSub.textContent = pilot.color + ' 색 로봇으로 마을을 걷는 중';
      }
    } else {
      // 기존 로봇 조종 — 고른 로봇·다른 유저 조종 여부
      var info = chosenPet >= 0 ? PS.petInfo(chosenPet) : null;
      var takenBy = chosenPet >= 0 ? takenName(chosenPet) : '';
      if (modeTab === 'possess') {
        if (!info) {
          ui.petInfo.textContent = '로봇을 골라 주세요';
          ui.petInfo.className = 'minfo';
        } else if (takenBy) {
          ui.petInfo.textContent = '🔒 ' + info.name + ' — 다른 유저(' + takenBy + ') 조종 중 · 조금 있다가 다시 눌러 보세요';
          ui.petInfo.className = 'minfo lock';
        } else {
          ui.petInfo.textContent = '🎯 ' + info.name + ' · ' + (info.houseName || '마을') + ' · ' + (info.atHome ? '집에서 쉬는 중' : (info.state || '산책 중'));
          ui.petInfo.className = 'minfo';
        }
        ui.enter.disabled = !info;
        ui.enter.textContent = takenBy ? '🔒 다른 유저 조종 중 — 다시 시도' : (info ? '🎭 ' + info.name + '(으)로 조종 입장' : '🎭 기존 로봇 조종 입장');
      } else {
        ui.enter.disabled = false;
        ui.enter.textContent = '🤖 새 로봇으로 입장';
      }
    }
    // 서버 주소 칸은 사용자가 직접 넣은 값만 보여 준다(상수 기본값은 안내 문구로).
    if (document.activeElement !== ui.wsUrl) {
      ui.wsUrl.value = queryWs || cfg.ws || '';
      ui.wsUrl.placeholder = window.MULTI_WS_URL ? String(window.MULTI_WS_URL) : 'wss://rust-pet-gtp-multi.<계정>.workers.dev/ws';
    }
    renderBadge();
  }

  function allPets() {
    // 웹은 엔진 스냅샷(world.pets), 안드로이드 WebView 는 PetStage.app.pets 를 그대로 쓴다.
    var w = RP && RP.game && RP.game.world;
    if (w && w.pets && w.pets.length) return w.pets;
    if (PS.pets) { try { return PS.pets() || []; } catch (e) {} }
    return [];
  }
  function refreshSelected() {
    var w = RP && RP.game && RP.game.world;
    var pets = allPets();
    var sel = w ? (w.selected | 0) : PS.selected();
    if (!(sel >= 0)) sel = 0;
    if (ui.selName) {
      var p = pets[sel] || null;
      ui.selName.textContent = p ? (p.name + ' #' + p.id) : ('로봇 #' + sel);
    }
    if (!petManual || chosenPet < 0) {
      chosenPet = sel;
      if (ui.petSearch && document.activeElement !== ui.petSearch && pets[sel]) ui.petSearch.value = pets[sel].name + ' #' + pets[sel].id;
    }
    if (modeTab === 'possess') refreshPanel();
  }
  function pickSelectedPet(manual) {
    var w = RP && RP.game && RP.game.world;
    var pets = allPets();
    var sel = w ? (w.selected | 0) : PS.selected();
    chosenPet = clamp(sel | 0, 0, Math.max(0, pets.length - 1));
    petManual = !!manual;
    if (pets[chosenPet]) {
      if (ui.petSearch) ui.petSearch.value = pets[chosenPet].name + ' #' + pets[chosenPet].id;
    }
    refreshPanel();
  }
  function buildPetList() {
    if (!ui.petList) return;
    var pets = allPets();
    if (ui.petList.childNodes.length === pets.length && pets.length) return;
    var html = '';
    for (var i = 0; i < pets.length; i++) {
      var p = pets[i];
      html += '<option value="' + esc(p.name + ' #' + p.id) + '" label="' + esc(p.name + ' · #' + p.id + (p.houseName ? ' · ' + p.houseName : '')) + '"></option>';
    }
    ui.petList.innerHTML = html;
  }
  function onPetSearch() {
    var pets = allPets();
    var v = tidy(ui.petSearch.value, 24);
    if (!v) return;
    var found = -1;
    var mId = /#(\d+)\s*$/.exec(v);
    if (mId) {
      var id = parseInt(mId[1], 10);
      for (var i = 0; i < pets.length; i++) if (pets[i].id === id) { found = i; break; }
    }
    if (found < 0) {
      var lv = v.toLowerCase();
      for (var j = 0; j < pets.length; j++) {
        if (String(pets[j].name || '').toLowerCase().indexOf(lv) >= 0) { found = j; break; }
      }
    }
    if (found >= 0) { chosenPet = found; petManual = true; refreshPanel(); }
  }

  // ------------------------------------------------------------ 뱃지·상태
  function renderBadge() {
    if (!ui.badge) return;
    ui.badge.classList.remove('on', 'solo');
    var n = 1 + remotes.size;
    if (serverState === 'online') {
      ui.badge.textContent = '🟢 ' + n + '명 접속';
      ui.badge.classList.add('on');
    } else if (serverState === 'connecting') {
      ui.badge.textContent = '🟡 연결 중…';
    } else if (serverState === 'offline') {
      ui.badge.textContent = '⚪ 오프라인 · 솔로 체험';
      ui.badge.classList.add('solo');
    } else if (lobbyOnline > 0) {
      ui.badge.textContent = '🟢 ' + lobbyOnline + '명 접속';
      ui.badge.classList.add('on');
    } else if (lobbyOnline === 0) {
      ui.badge.textContent = '🟢 멀티 열림 · 0명';
      ui.badge.classList.add('on');
    } else {
      ui.badge.textContent = effectiveWs() ? '🟢 함께 놀기 준비' : '⚪ 솔로 체험';
      ui.badge.classList.add(effectiveWs() ? 'on' : 'solo');
    }
    if (ui.status) {
      if (serverState === 'online') {
        ui.status.innerHTML = '<b>🟢 ' + n + '명 접속</b> · 함께 놀고 있어요';
      } else if (serverState === 'connecting') {
        ui.status.textContent = '🟡 멀티 서버에 연결하는 중…';
      } else if (serverState === 'offline') {
        ui.status.textContent = '⚪ 오프라인 · 솔로 체험 모드로 계속 놀 수 있어요';
      } else if (effectiveWs()) {
        ui.status.textContent = '🟢 멀티 서버 주소가 준비돼 있어요 — 입장하면 함께 놀아요';
      } else {
        ui.status.textContent = '⚪ 솔로 체험 모드 · 서버 주소를 넣으면 다른 사람과 함께 놀 수 있어요';
      }
    }
  }
  function refreshLobbyCount() {
    var u = countUrl();
    if (!u) { lobbyOnline = -1; renderBadge(); return; }
    try {
      fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && typeof d.online === 'number') {
          lobbyOnline = d.online | 0;
          if (serverState !== 'online' && serverState !== 'connecting') renderBadge();
        }
      }).catch(function () { /* 조용히 */ });
    } catch (e) {}
  }

  // ------------------------------------------------------------ 3D 리그 도우미
  function makePseudoPet(id, name, rgb, accent) {
    return {
      id: id, name: name, role: 'villager', money: 0, energy: 0.9, confidence: 0.85,
      color: rgb, accent: accent,
      chest: { id: 0, color: rgb, glow: 1 },
      state: {
        id: 0, name: '신남', color: rgb, accent: accent, emotionKey: 'joy',
        face: { eye: 'round', mouth: 'grin', mouthOpen: 0.5, mouthWidth: 1.05, tail: 'wag', tailWag: 0.9, paw: 0.55, effect: 'none', effectCount: 1 },
        motion: { bounce: 0.6, breathHz: 1.1, blinkRate: 1.2, tilt: 0 }
      }
    };
  }
  function createRig(pseudo) {
    var r = new window.PetRig.Robot(pseudo, MV.actors);
    if (!r || !r.group) return null;
    r.apply(pseudo, false);
    r.label.visible = false;        // 이름표는 HTML 태그(mtag)로 띄운다
    r.proxyOn = false;
    return r;
  }
  function removeRig(r) {
    if (!r || !r.group) return;
    if (r.group.parent) r.group.parent.remove(r.group);
  }
  function makeRing(rgb, scale) {
    var g = new T.Group();
    var hex = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
    var m1 = new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.95, depthWrite: false });
    var m2 = new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55, depthWrite: false });
    var m3 = new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.16, depthWrite: false });
    var t1 = new T.Mesh(new T.TorusGeometry(0.52, 0.035, 8, 36), m1);
    t1.rotation.x = -Math.PI / 2; t1.position.y = 0.035;
    var t2 = new T.Mesh(new T.TorusGeometry(0.70, 0.018, 6, 36), m2);
    t2.rotation.x = -Math.PI / 2; t2.position.y = 0.03;
    var d1 = new T.Mesh(new T.CircleGeometry(0.50, 32), m3);
    d1.rotation.x = -Math.PI / 2; d1.position.y = 0.02;
    g.add(d1); g.add(t1); g.add(t2);
    g.userData.mats = [m1, m2, m3];
    g.userData.t = t1; g.userData.t2 = t2; g.userData.disc = d1;
    if (scale) g.scale.setScalar(scale);
    g.renderOrder = 4;
    return g;
  }
  function animateRing(r, now, seed) {
    if (!r) return;
    var k = 1 + Math.sin(now * 0.005 + (seed || 0)) * 0.05;
    r.scale.setScalar(k);
    var t2 = r.userData.t2;
    if (t2) t2.rotation.z = now * 0.0012 + (seed || 0);
    var mats = r.userData.mats;
    if (mats) {
      mats[0].opacity = 0.75 + 0.22 * Math.abs(Math.sin(now * 0.003 + (seed || 0)));
      mats[1].opacity = 0.38 + 0.25 * Math.abs(Math.sin(now * 0.0022 + 1 + (seed || 0)));
    }
  }

  // ------------------------------------------------------------ 태그(HTML 이름표)
  function makeTag(own, colorHex, name, sub, level) {
    var d = el('div', { class: 'mtag' + (own ? ' own' : '') });
    d.innerHTML = (own ? '' : '<svg class="mpin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M12 5.2a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8zM5.6 18.6c.5-3.6 3-5.2 6.4-5.2s5.9 1.600 6.400 5.200z"/></svg>') + (own ? '<span class="mcrown">⭐</span>' : '<i class="mdot" style="background:' + colorHex + ';color:' + colorHex + '"></i>') +
      '<span class="mname">' + esc(name) + '</span><span class="mlv">' + (level ? 'Lv.' + (level | 0) : '') + '</span>' + (sub ? '<span class="msub">· ' + esc(sub) + '</span>' : '');
    ui.tags.appendChild(d);
    return d;
  }
  function placeTag(d, q) {
    if (!d) return;
    if (!q || !isFinite(q[0]) || !isFinite(q[1])) { d.style.display = 'none'; return; }
    d.style.display = '';
    d.style.transform = 'translate3d(' + Math.round(q[0]) + 'px,' + Math.round(q[1]) + 'px,0) translate(-50%,-100%)';
  }
  function setTagLevel(d, level) { var e = d && d.querySelector('.mlv'); if (e) e.textContent = 'Lv.' + (level | 0); }
  function dropTag(d) { if (d && d.parentNode) d.parentNode.removeChild(d); }

  // ------------------------------------------------------------ 입장 / 나가기
  function currentSelIdx() {
    var w = RP && RP.game && RP.game.world;
    var pets = allPets();
    return w ? clamp(w.selected | 0, 0, Math.max(0, pets.length - 1)) : clamp(PS.selected() | 0, 0, Math.max(0, pets.length - 1));
  }
  function enterNew() {
    if (pilot && pilot.active) leave('switch');
    var cs = COLORS[cfg.color] || COLORS[0];
    var name = tidy(cfg.nick, 12) || randomNick();
    cfg.nick = name; saveCfg();
    var cam = PS.camGet();
    var sel = currentSelIdx();
    var base = PS.robotPos(sel);
    if (!base) base = { x: cam.tx, z: cam.tz };
    var dx = Math.sin(cam.az), dz = Math.cos(cam.az);      // 목표 → 카메라 쪽
    var cx = Math.cos(cam.az), cz = -Math.sin(cam.az);     // 화면 오른쪽
    var cand = [
      [dx * 3.0, dz * 3.0], [cx * 3.0, cz * 3.0], [-cx * 3.0, -cz * 3.0], [-dx * 3.0, -dz * 3.0],
      [dx * 2.2 + cx * 2.4, dz * 2.2 + cz * 2.4], [dx * 2.2 - cx * 2.4, dz * 2.2 - cz * 2.4],
      [cx * 5.2, cz * 5.2], [-cx * 5.2, -cz * 5.2], [dx * 5.0, dz * 5.0]
    ];
    var px = clamp(base.x + dx * 3.0, WORLD_X0, WORLD_X1);
    var pz = clamp(base.z + dz * 3.0, WORLD_Z0, WORLD_Z1);
    for (var ci = 0; ci < cand.length; ci++) {
      var tx = clamp(base.x + cand[ci][0], WORLD_X0, WORLD_X1);
      var tz = clamp(base.z + cand[ci][1], WORLD_Z0, WORLD_Z1);
      if (!PS.spotFree || PS.spotFree(tx, tz)) { px = tx; pz = tz; break; }
    }
    var gy = PS.groundY(px, pz);
    var face = cam.az + Math.PI;       // 카메라가 보는 쪽을 바라본다
    var pseudo = makePseudoPet(9001, name, cs.rgb.slice(), lighten(cs.rgb, 46));
    var r = createRig(pseudo);
    if (!r) { toast('로봇을 만들지 못했어요'); return false; }

    savedCam = { az: cam.az, el: cam.el, dist: cam.dist, tx: cam.tx, tz: cam.tz, ty: cam.ty };
    rig = r;
    ring = makeRing(cs.rgb);
    r.group.add(ring);
    var tag = makeTag(true, cs.hex, name, '', myLevel);

    pilot = {
      active: true, mode: 'new', index: -1, npcName: '', name: name, color: cs.hex, rgb: cs.rgb.slice(), accent: lighten(cs.rgb, 46),
      sky: false, x: px, y: gy, z: pz, face: face, speed: 0, dirx: 0, dirz: 0, yOff: 0, vy: 0, onGround: true, groundY: gy,
      emote: '', emoteAt: 0, snap: true, tagEl: tag, lastPose: 0
    };
    PS.camSet({ az: cam.az, el: 0.34, dist: 8.5, tx: px, tz: pz, ty: 0.6 });
    afterEnter();
    return true;
  }

  function enterPossess(idx) {
    var pets = allPets();
    idx = idx | 0;
    if (idx < 0 || idx >= pets.length) { toast('조종할 로봇을 먼저 골라 주세요'); return false; }
    var takenBy = remotePossessorName(idx);
    if (takenBy) {
      toast('🔒 ' + pets[idx].name + ' — 다른 유저(' + takenBy + ') 조종 중');
      refreshPanel();
      return false;
    }
    if (pilot && pilot.active) leave('switch');
    var cs = COLORS[cfg.color] || COLORS[0];
    var name = tidy(cfg.nick, 12) || randomNick();
    cfg.nick = name; saveCfg();
    var pos = PS.robotPos(idx) || { x: 0, y: 0, z: 0, face: 0 };
    var gy = PS.groundY(pos.x, pos.z);
    var cam = PS.camGet();
    savedCam = { az: cam.az, el: cam.el, dist: cam.dist, tx: cam.tx, tz: cam.tz, ty: cam.ty };
    var group = PS.robotGroup(idx);
    ring = makeRing(cs.rgb);
    if (group) group.add(ring);
    var tag = makeTag(true, cs.hex, name, pets[idx].name, myLevel);
    pilot = {
      active: true, mode: 'possess', index: idx, npcName: pets[idx].name, name: name, color: cs.hex, rgb: cs.rgb.slice(), accent: lighten(cs.rgb, 46),
      x: pos.x, y: pos.y, z: pos.z, face: pos.face || 0, speed: 0, dirx: 0, dirz: 0,
      yOff: Math.max(0, (pos.y || 0) - gy), vy: 0, onGround: true, groundY: gy,
      emote: '', emoteAt: 0, snap: true, tagEl: tag, lastPose: 0
    };
    // 카메라를 그 로봇 뒤에 세운다(드래그하면 그 둘레를 돈다).
    PS.camSet({ az: pilot.face + Math.PI, el: 0.34, dist: 8.5, tx: pos.x, tz: pos.z, ty: 0.6 });
    afterEnter();
    return true;
  }

  // v5.9.22 — 🏡 첫 화면(랜딩)에서 고른 마을의 지정 자리로 바로 입장한다(새 로봇 · 기존 로봇 모두).
  function colorOf(opts, fallbackIdx) {
    var cs = COLORS[clamp(fallbackIdx | 0, 0, COLORS.length - 1)] || COLORS[0];
    if (opts && opts.rgb && opts.rgb.length === 3) {
      return { name: opts.colorName || cs.name, hex: opts.hex || cs.hex, rgb: opts.rgb.slice(), accent: opts.accent || lighten(opts.rgb, 46) };
    }
    return { name: cs.name, hex: cs.hex, rgb: cs.rgb.slice(), accent: lighten(cs.rgb, 46) };
  }
  /** 그 자리가 벽·물·다른 로봇이면 가장 가까운 트인 자리로 */
  function clearSpot(x, z, sky) {
    var g = RP && RP.ground;
    if (!g || !g.ready()) return { x: x, z: z };
    var pets = sky ? [] : allPets(), n = 0;
    var busy = function (a, b) { for (var i = 0; i < pets.length; i++) if (!pets[i].atHome && Math.abs(pets[i].x - a) < 1.6 && Math.abs(pets[i].z - b) < 1.6) return true; return false; };
    while (busy(x, z) && n++ < 12) { x += Math.sin(n * 2.4) * n * 0.7; z += Math.cos(n * 2.4) * n * 0.7; }
    return g.near(sky, x, z, 60) || { x: x, z: z };
  }
  function enterNewAt(opts) {
    opts = opts || {};
    if (pilot && pilot.active) leave('switch');
    var cs = colorOf(opts, opts.colorIdx);
    var name = tidy(opts.name, 12) || randomNick();
    cfg.nick = name; cfg.color = clamp(opts.colorIdx | 0, 0, COLORS.length - 1); saveCfg();
    var px = Number(opts.x) || 0, pz = Number(opts.z) || 0;
    var sky = !!opts.sky, spot = clearSpot(px, pz, sky);
    px = spot.x; pz = spot.z;
    var gy = PS.groundY(px, pz, sky);
    var face = typeof opts.face === 'number' ? opts.face : 0;
    var cam = PS.camGet();
    var pseudo = makePseudoPet(9001, name, cs.rgb.slice(), cs.accent);
    var r = createRig(pseudo);
    if (!r) { toast('로봇을 만들지 못했어요'); return false; }
    savedCam = { az: cam.az, el: cam.el, dist: cam.dist, tx: cam.tx, tz: cam.tz, ty: cam.ty };
    rig = r;
    ring = makeRing(cs.rgb);
    r.group.add(ring);
    var tag = makeTag(true, cs.hex, name, '', myLevel);
    pilot = {
      active: true, mode: 'new', index: -1, npcName: '', name: name, color: cs.hex, rgb: cs.rgb.slice(), accent: cs.accent,
      sky: sky, x: px, y: gy, z: pz, face: face, speed: 0, dirx: 0, dirz: 0, yOff: 0, vy: 0, onGround: true, groundY: gy,
      emote: '', emoteAt: 0, snap: true, tagEl: tag, lastPose: 0
    };
    PS.camSet({ az: face + Math.PI, el: 0.34, dist: 8.5, tx: px, tz: pz, ty: 0.6 + gy - (PS.ridgeHeight ? PS.ridgeHeight(px, pz) : 0) });
    afterEnter();
    return true;
  }
  function enterPossessAt(idx, opts) {
    opts = opts || {};
    var pets = allPets();
    idx = idx | 0;
    if (idx < 0 || idx >= pets.length) { toast('조종할 로봇을 먼저 골라 주세요'); return false; }
    var takenBy = remotePossessorName(idx);
    if (takenBy) {
      toast('🔒 ' + pets[idx].name + ' — 다른 유저(' + takenBy + ') 조종 중');
      refreshPanel();
      return false;
    }
    if (pilot && pilot.active) leave('switch');
    var cs = colorOf(opts, opts.colorIdx);
    var name = tidy(opts.name, 12) || randomNick();
    cfg.nick = name; saveCfg();
    var px = Number(opts.x); if (!isFinite(px)) px = 0;
    var pz = Number(opts.z); if (!isFinite(pz)) pz = 0;
    var sky = !!opts.sky, spot = clearSpot(px, pz, sky);
    px = spot.x; pz = spot.z;
    var gy = PS.groundY(px, pz, sky);
    var face = typeof opts.face === 'number' ? opts.face : 0;
    var cam = PS.camGet();
    savedCam = { az: cam.az, el: cam.el, dist: cam.dist, tx: cam.tx, tz: cam.tz, ty: cam.ty };
    var group = PS.robotGroup(idx);
    ring = makeRing(cs.rgb);
    if (group) group.add(ring);
    var tag = makeTag(true, cs.hex, name, pets[idx].name, myLevel);
    pilot = {
      active: true, mode: 'possess', index: idx, npcName: pets[idx].name, name: name, color: cs.hex, rgb: cs.rgb.slice(), accent: cs.accent,
      sky: sky, x: px, y: gy, z: pz, face: face, speed: 0, dirx: 0, dirz: 0, yOff: 0, vy: 0, onGround: true, groundY: gy,
      emote: '', emoteAt: 0, snap: true, tagEl: tag, lastPose: 0
    };
    PS.camSet({ az: face + Math.PI, el: 0.34, dist: 8.5, tx: px, tz: pz, ty: 0.6 + gy - (PS.ridgeHeight ? PS.ridgeHeight(px, pz) : 0) });
    afterEnter();
    return true;
  }

  function afterEnter() {
    document.body.classList.add('multi-driving');
    if (touchKnown) document.body.classList.add('multi-touch');
    ui.drive.hidden = false;
    ui.chip.hidden = false;
    ui.chip.innerHTML = (pilot.mode === 'possess'
      ? '🎭 <b>' + esc(pilot.npcName) + '</b> 조종 중 · ' + esc(pilot.name)
      : '🤖 <b>' + esc(pilot.name) + '</b> · 새 로봇');
    inputs.keys = {};
    inputs.joy.x = 0; inputs.joy.y = 0; inputs.joy.mag = 0; inputs.joy.active = false;
    if (ui.knob) ui.knob.style.transform = '';
    wsRetry = 0;
    refreshPanel();
    refreshSelectedForPanel();
    if (effectiveWs()) connect(); else { serverState = 'solo'; renderBadge(); }
    closePanel();
    toast((pilot.mode === 'possess' ? '🎭 ' + pilot.npcName + ' 조종 시작' : '🤖 ' + pilot.name + ' 입장!') + (touchKnown ? ' 왼쪽 아래 조이스틱으로 걸어요' : ' WASD 로 걸어요'));
  }
  function refreshSelectedForPanel() { /* 패널이 열려 있으면 활성 문구 갱신 */ if (ui.panel && !ui.panel.hidden) refreshPanel(); }

  function leave(reason) {
    if (!pilot || !pilot.active) return false;
    var wasOpen = !!(ui.panel && !ui.panel.hidden);
    var p = pilot;
    if (p.ride && MV.loop) { MV.loop.select('', PS.camGet()); document.body.classList.remove('multi-riding'); }
    // 3D 정리
    if (p.mode === 'new') {
      if (ring && ring.parent) ring.parent.remove(ring);
      if (rig) { removeRig(rig); rig = null; }
    } else {
      if (ring && ring.parent) ring.parent.remove(ring);
    }
    ring = null;
    dropTag(p.tagEl);
    // 카메라 되돌리기
    if (savedCam) { PS.camSet(savedCam); savedCam = null; }
    // 연결 끊기(다른 사람들은 leave 를 받아 내 로봇을 지운다)
    disconnect();
    clearRemotes();
    lobbyOnline = -1;
    pilot = null;
    document.body.classList.remove('multi-driving', 'multi-touch');
    ui.drive.hidden = true;
    ui.chip.hidden = true;
    inputs.keys = {};
    if (reason === 'switch') {
      if (modeTab === 'possess') { buildPetList(); refreshPanel(); }
      refreshPanel();
      if (wasOpen) openPanel();
    } else {
      serverState = effectiveWs() ? 'idle' : 'solo';
      lobbyOnline = -1;
      renderBadge();
      if (ui.panel && !ui.panel.hidden) refreshPanel();
      if (reason === 'spectate') toast('👀 구경 모드 — 마을을 자유롭게 둘러보세요');
      else if (reason === 'eye' || reason === 'full') toast('🤖 로봇 조종을 풀었어요');
      refreshLobbyCount();
    }
    return true;
  }

  // ------------------------------------------------------------ 서버 연결
  function wsSend(obj) {
    if (!ws || !wsOpen) return false;
    try { ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  }
  function clearTimers() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = 0; }
    if (worldTimer) { clearInterval(worldTimer); worldTimer = 0; }
    hostId = 0;
    stopFollowing();
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = 0; }
  }
  function disconnect() {
    clearTimers();
    var s = ws; ws = null; wsOpen = false; myId = 0;
    if (s) { try { s.onclose = null; s.onmessage = null; s.onopen = null; s.onerror = null; s.close(1000, 'bye'); } catch (e) {} }
  }
  function scheduleReconnect() {
    if (!pilot || !pilot.active) return;
    wsRetry++;
    var wait = Math.min(RETRY_MAX_MS, 1500 * Math.pow(2, Math.min(wsRetry, 8) - 1)) * (0.85 + Math.random() * 0.3);
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(function () { reconnectTimer = 0; if (pilot && pilot.active && !ws) connect(); }, wait);
  }
  /** 인터넷이 돌아왔거나 화면을 다시 켰으면 기다리지 않고 바로 붙는다. */
  function reconnectNow() {
    if (!pilot || !pilot.active || ws || !effectiveWs() || serverState === 'solo') return;
    clearTimeout(reconnectTimer); reconnectTimer = 0; wsRetry = 0;
    connect();
  }

  // ------------------------------------------------------------ 같은 마을 보기 (로봇 400마리)
  function stopFollowing() {
    if (!following) return;
    following = false;
    if (RP && RP.unfollow) RP.unfollow();
  }
  function worldBeat() {
    if (!wsOpen || !remotes.size || !RP || !RP.share) { stopFollowing(); return; }
    if (hostId === myId) {
      stopFollowing();
      var b = RP.share();
      if (b && b.length) { try { ws.send(b); } catch (e) {} }
    } else if (Date.now() - worldAt > WORLD_QUIET_MS) {
      worldAt = Date.now();
      wsSend({ t: 'ping' });
    }
  }
  function onWorld(buf) {
    worldAt = Date.now();
    if (hostId === myId || !remotes.size || !RP || !RP.follow) return;
    if (RP.follow(new Uint8Array(buf))) following = true;
  }

  function sendHello() {
    wsSend({
      t: 'hello', r: pilot.ride || undefined, lv: myLevel, name: pilot.name, color: pilot.color, mode: pilot.mode,
      pilotId: pilot.mode === 'possess' ? pilot.index : undefined,
      pilotName: pilot.mode === 'possess' ? pilot.npcName : '',
      x: +pilot.x.toFixed(2), y: +pilot.y.toFixed(2), z: +pilot.z.toFixed(2),
      yaw: +wrapPi(Math.PI - pilot.face).toFixed(3)
    });
  }
  function connect() {
    if (ws || !pilot || !pilot.active) return;
    var url = effectiveWs();
    if (!url) { serverState = 'solo'; renderBadge(); return; }
    wsUrl = url; serverState = 'connecting'; renderBadge();
    var sock = null;
    try { sock = new WebSocket(url); } catch (e) { serverState = 'offline'; renderBadge(); return; }
    ws = sock; wsOpen = false; sock.binaryType = 'arraybuffer';
    sock.onopen = function () {
      if (ws !== sock) return;
      wsOpen = true;
      sendHello();
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(function () { if (ws === sock && wsOpen) wsSend({ t: 'ping' }); }, 20000);
      if (worldTimer) clearInterval(worldTimer);
      worldAt = Date.now();
      worldTimer = setInterval(worldBeat, WORLD_EVERY_MS);
    };
    sock.onmessage = function (ev) {
      if (ws !== sock) return;
      if (typeof ev.data !== 'string') { onWorld(ev.data); return; }
      var m = null;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m && typeof m === 'object') handleMsg(m);
    };
    sock.onclose = function () {
      if (ws !== sock) return;
      clearTimers();
      ws = null; wsOpen = false; myId = 0;
      clearRemotes();
      if (pilot && pilot.active) {
        serverState = 'offline';
        renderBadge();
        if (ui.panel && !ui.panel.hidden) refreshPanel();
        scheduleReconnect();
      } else {
        serverState = effectiveWs() ? 'idle' : 'solo';
        renderBadge();
      }
    };
    sock.onerror = function () { /* 오류 뒤에 onclose 가 온다 — 콘솔에 더 쓰지 않는다 */ };
  }

  function handleMsg(m) {
    var now = Date.now();
    switch (m.t) {
      case 'welcome': {
        myId = m.id | 0;
        hostId = m.host | 0;
        wsRetry = 0;
        if (pilot) pilot.sent = null;
        // 같은 자리에 먼저 온 사람이 서 있으면 옆으로 비켜 선다
        if (pilot && !pilot.ride && (m.players || []).some(function (q) { return (q.id | 0) !== myId && Math.hypot(q.x - pilot.x, q.z - pilot.z) < 1.4 && Math.abs(q.y - pilot.y) < 5; })) {
          var turn = Math.random() * 6.28, far = 2 + Math.random() * 2;
          window.PetMulti.warp(pilot.x + Math.sin(turn) * far, pilot.z + Math.cos(turn) * far, pilot.sky);
        }
        clearRemotes();
        if (pilot && pilot.active && pilot.mode === 'possess') delete taken[pilot.index];
        var list = m.players || [];
        for (var i = 0; i < list.length; i++) {
          if ((list[i].id | 0) === myId) continue;
          addRemote(list[i], true);
        }
        serverState = 'online';
        renderBadge();
        emit('people');
        if (ui.panel && !ui.panel.hidden) refreshPanel();
        break;
      }
      case 'join':
        if (m.player && (m.player.id | 0) !== myId) {
          addRemote(m.player, false);
          toast('👋 ' + (m.player.name || '친구') + ' 님이 마을에 들어왔어요');
          emit('join', remotes.get(m.player.id | 0));
          emit('people');
          renderBadge();
          if (ui.panel && !ui.panel.hidden) refreshPanel();
        }
        break;
      case 'leave':
        if (m.mode === 'possess' && m.pilotId !== undefined && m.pilotId !== null) delete taken[m.pilotId | 0];
        var gone = remotes.get(m.id | 0);
        if (gone && !gone.blocked) toast(gone.name + ' 님이 나갔어요');
        removeRemote(m.id | 0);
        if (!remotes.size) stopFollowing();
        renderBadge();
        emit('people');
        if (ui.panel && !ui.panel.hidden) refreshPanel();
        break;
      case 'host':
        hostId = m.id | 0;
        worldAt = now;
        if (hostId === myId) stopFollowing();
        break;
      case 'level': {
        var lr = remotes.get(m.id | 0);
        if (lr) { lr.level = m.lv | 0; lr.size = lr.mode === 'new' ? sizeOf(lr.level) : 1; setTagLevel(lr.tagEl, lr.level); emit('people'); }
        break;
      }
      case 'state':
        if (m.p) updateRemote(m.p, now);
        break;
      case 'chat':
        onRemoteChat(m, now);
        break;
      case 'emote':
        onRemoteEmote(m, now);
        break;
      case 'error':
        onServerError(m);
        break;
      case 'pong':
        break;
      default:
        break;
    }
  }

  function onServerError(m) {
    if (m.code === 'pilot_taken') {
      var pid = m.pilotId | 0;
      taken[pid] = { by: m.by || '누군가', until: Date.now() + 8000 };
      toast('🔒 ' + (m.message || '다른 유저 조종 중') + (m.by ? ' — ' + m.by + ' 님이 조종하고 있어요' : ''));
      if (pilot && pilot.active && pilot.mode === 'possess' && pilot.index === (m.pilotId | 0)) {
        leave('taken');
        modeTab = 'possess';
        refreshSelected();
        openPanel();
      }
    } else if (m.code === 'full') {
      toast('방이 가득 찼어요 — 솔로 체험으로 계속 놀게요');
      disconnect();
      clearRemotes();
      serverState = 'solo';
      renderBadge();
    } else if (m.code === 'need_hello') {
      /* 재접속 때 hello 가 먼저 간다 — 조용히 무시 */
    } else if (m.message) {
      toast(m.message);
    }
  }

  // ------------------------------------------------------------ 다른 접속자(원격 플레이어)
  function rgbOfColor(hex) { return hexToRgb(hex); }
  function remotePossessorName(idx) {
    var hit = '';
    remotes.forEach(function (r) {
      if (r.mode === 'possess' && r.pilotId === idx) hit = r.name || '누군가';
    });
    return hit;
  }
  function takenName(idx) {
    var live = remotePossessorName(idx);
    if (live) return live;
    var t = taken[idx];
    if (t && Date.now() < t.until) return t.by;
    return '';
  }
  function addRemote(p, quiet) {
    if (!p || !p.id) return;
    if (remotes.has(p.id)) { updateRemote(p, Date.now()); return; }
    var colorHex = /^#[0-9a-fA-F]{6}$/.test(p.color || '') ? p.color.toLowerCase() : '#ffc83d';
    var rgb = rgbOfColor(colorHex);
    var mode = p.mode === 'possess' ? 'possess' : 'new';
    var pseudo = makePseudoPet(8000 + (p.id | 0), p.name || '친구', rgb, lighten(rgb, 46));
    var r = createRig(pseudo);
    if (!r) return;
    r.group.position.set(p.x || 0, p.y || 0, p.z || 0);
    r.face = Math.PI - (p.yaw || 0);
    r.cur.x = p.x || 0; r.cur.y = p.y || 0; r.cur.z = p.z || 0;
    r.target.x = r.cur.x; r.target.y = r.cur.y; r.target.z = r.cur.z;
    var rr = makeRing(rgb, 0.92);
    r.group.add(rr);
    var tag = makeTag(false, colorHex, p.name || '친구', mode === 'possess' ? (p.pilotName || '') : '', p.lv | 0 || 1);
    var rec = {
      id: p.id | 0, name: p.name || '친구', color: colorHex, mode: mode, pilotId: mode === 'possess' ? (p.pilotId | 0) : -1,
      pilotName: p.pilotName || '', x: +p.x || 0, y: +p.y || 0, z: +p.z || 0, yaw: +p.yaw || 0,
      vx: 0, vz: 0, t: performance.now(), speed: 0, level: p.lv | 0 || 1, size: mode === 'new' ? sizeOf(p.lv | 0 || 1) : 1, blocked: false, ride: p.r || '', chat: p.chat || '', chatAt: p.chatAt || 0,
      emote: '', emoteAt: 0, rig: r, ring: rr, tagEl: tag
    };
    remotes.set(rec.id, rec);
    if (rec.chat && rec.chatAt && Date.now() - rec.chatAt < 8000) {
      try { r.say(rec.chat, Math.max(1200, CHAT_BUBBLE_MS - (Date.now() - rec.chatAt))); } catch (e) {}
    }
    if (rec.mode === 'possess' && rec.pilotId >= 0) hideLocalNpcIfNeeded(rec.pilotId);
  }
  function hideLocalNpcIfNeeded(idx) {
    // 로컬 NPC 숨김은 pet3d animatePets 의 isRemotePossessed 훅이 매 프레임 처리한다.
    if (pilot && pilot.active && pilot.mode === 'possess' && pilot.index === idx) {
      // 같은 로봇을 내가 조종 중인데 서버가 다른 사람도 허락했다면 — 내가 양보한다(중복 방지).
      toast('🔒 다른 유저가 이 로봇을 조종하게 됐어요');
      leave('taken');
    }
  }
  function updateRemote(p, now) {
    var rec = remotes.get(p.id | 0);
    if (!rec) return;     // join 보다 먼저 온 state 는 버린다
    now = performance.now();   // 화면 시계(requestAnimationFrame)와 같은 시계로 잰다
    var dt = Math.max(0.016, (now - rec.t) / 1000);
    var nx = +p.x || 0, nz = +p.z || 0;
    var vx = clamp((nx - rec.x) / dt, -8, 8), vz = clamp((nz - rec.z) / dt, -8, 8);
    rec.vx = rec.vx * 0.4 + vx * 0.6; rec.vz = rec.vz * 0.4 + vz * 0.6;
    if (!(+p.speed > 0)) { rec.vx = 0; rec.vz = 0; }   // 멈췄으면 그 자리에 선다
    rec.x = nx; rec.y = +p.y || 0; rec.z = nz; rec.yaw = +p.yaw || 0; rec.t = now; rec.speed = +p.speed || 0;
    if (rec.ride !== (p.r || '')) { rec.ride = p.r || ''; emit('people'); }
  }
  function onRemoteChat(m, now) {
    var rec = remotes.get(m.id | 0);
    if (!rec || rec.blocked) return;
    var text = tidy(m.text, 80);
    var age = m.chatAt ? Math.max(0, now - m.chatAt) : 0;
    rec.chat = text; rec.chatAt = m.chatAt || now;
    if (text && rec.rig && rec.rig.say) rec.rig.say(text, Math.max(1500, CHAT_BUBBLE_MS - age));
  }
  function onRemoteEmote(m, now) {
    var rec = remotes.get(m.id | 0);
    if (!rec) return;
    rec.emote = m.emote || '';
    rec.emoteAt = performance.now();
  }
  function removeRemote(id) {
    var rec = remotes.get(id);
    if (!rec) return;
    if (rec.ring && rec.ring.parent) rec.ring.parent.remove(rec.ring);
    removeRig(rec.rig);
    dropTag(rec.tagEl);
    remotes.delete(id);
    if (ui.panel && !ui.panel.hidden) refreshPanel();
  }
  function clearRemotes() {
    remotes.forEach(function (rec) {
      if (rec.ring && rec.ring.parent) rec.ring.parent.remove(rec.ring);
      removeRig(rec.rig);
      dropTag(rec.tagEl);
    });
    remotes.clear();
  }

  function applyEmoteVisual(r, rec, now, skipJump) {
    if (!r || !rec || !rec.emoteAt) return;
    var el = now - rec.emoteAt;
    if (rec.emote === 'wave' && el >= 0 && el < EMOTE_WAVE_MS) {
      // 오른팔(arms[1])을 번쩍 들어 흔든다.
      var a1 = r.arms && r.arms[1];
      if (a1) {
        a1.rotation.x = -2.25 + Math.sin(now * 0.019) * 0.38;
        a1.rotation.z = -0.42 + Math.sin(now * 0.019 + 1.2) * 0.16;
      }
      var a0 = r.arms && r.arms[0];
      if (a0) { a0.rotation.x = -0.35; a0.rotation.z = 0.22; }
    }
    if (!skipJump && rec.emote === 'jump' && el >= 0 && el < EMOTE_JUMP_MS) {
      var u = el / EMOTE_JUMP_MS;
      r.group.position.y += Math.sin(u * Math.PI) * 0.85;
    }
  }

  // ------------------------------------------------------------ 움직임 입력
  function isTypingTarget(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
  }
  function isTyping() { return isTypingTarget(document.activeElement); }

  var KEY_FWD = { KeyW: 1, ArrowUp: 1 }, KEY_BACK = { KeyS: 1, ArrowDown: 1 };
  var KEY_LEFT = { KeyA: 1, ArrowLeft: 1 }, KEY_RIGHT = { KeyD: 1, ArrowRight: 1 };
  function onKeyDown(e) {
    if (touchKnown) document.body.classList.add('multi-touch');
    if (!pilot || !pilot.active) return;
    if (isTypingTarget(e.target)) return;
    var k = e.code || e.key;
    if (KEY_FWD[k] || KEY_BACK[k] || KEY_LEFT[k] || KEY_RIGHT[k] || k === 'ShiftLeft' || k === 'ShiftRight') {
      inputs.keys[k] = 1;
      if (k.indexOf('Arrow') === 0) e.preventDefault();
    } else if (k === 'Space') {
      e.preventDefault();
      if (!e.repeat) doJump();
    } else if (k === 'KeyE') {
      if (!e.repeat) doWave();
    } else if (k === 'Enter') {
      e.preventDefault();
      if (ui.chatInput) ui.chatInput.focus();
    }
  }
  function onKeyUp(e) {
    var k = e.code || e.key;
    if (inputs.keys[k]) delete inputs.keys[k];
  }
  function clearKeys() { inputs.keys = {}; }

  function bindJoystick() {
    var base = ui.joy, knob = ui.knob, pid = null;
    function setFrom(clientX, clientY) {
      var rect = base.getBoundingClientRect();
      var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      var r = rect.width * 0.36 || 42;
      var dx = clientX - cx, dy = clientY - cy;
      var len = Math.hypot(dx, dy);
      var k = len > r ? r / len : 1;
      knob.style.transform = 'translate(' + Math.round(dx * k) + 'px,' + Math.round(dy * k) + 'px)';
      var nx = (dx * k) / r, ny = (dy * k) / r;
      var mag = Math.min(1, Math.hypot(nx, ny));
      inputs.joy.x = nx; inputs.joy.y = ny; inputs.joy.mag = mag; inputs.joy.active = true;
    }
    base.addEventListener('pointerdown', function (ev) {
      if (!pilot || !pilot.active) return;
      pid = ev.pointerId;
      try { base.setPointerCapture(pid); } catch (e) {}
      setFrom(ev.clientX, ev.clientY);
      ev.preventDefault();
    });
    base.addEventListener('pointermove', function (ev) {
      if (pid === null || ev.pointerId !== pid) return;
      setFrom(ev.clientX, ev.clientY);
      ev.preventDefault();
    });
    function end(ev) {
      if (pid === null || (ev && ev.pointerId !== undefined && ev.pointerId !== pid)) return;
      pid = null;
      inputs.joy.x = 0; inputs.joy.y = 0; inputs.joy.mag = 0; inputs.joy.active = false;
      knob.style.transform = '';
    }
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    base.addEventListener('lostpointercapture', end);
  }

  function doJump() {
    if (!pilot || !pilot.active) return;
    if (!pilot.onGround) return;
    pilot.onGround = false; pilot.vy = JUMP_V; pilot.yOff = 0.001;
    pilot.emote = 'jump'; pilot.emoteAt = performance.now();
    wsSend({ t: 'emote', emote: 'jump' });
  }
  function doWave() {
    if (!pilot || !pilot.active) return;
    pilot.emote = 'wave'; pilot.emoteAt = performance.now();
    wsSend({ t: 'emote', emote: 'wave' });
    emit('did', 'wave');
  }
  function sendChat(text) {
    if (!pilot || !pilot.active) return;
    text = tidy(text, 80);
    if (!text) return;
    if (pilot.mode === 'possess') PS.robotSay(pilot.index, text, CHAT_BUBBLE_MS);
    else if (rig && rig.say) rig.say(text, CHAT_BUBBLE_MS);
    wsSend({ t: 'chat', text: text });
    emit('did', 'chat');
  }

  // ------------------------------------------------------------ 매 프레임
  /** 탈것에 타 있으면 로봇 자리를 좌석에 맞추고, 막 내렸으면 가까운 트인 땅에 세운다. 타 있으면 true */
  function tickRide(p) {
    var L = MV.loop, id = L && L.riding ? L.riding() : '';
    if (id) {
      var s = L.seat(id);
      if (!s) return false;
      if (p.ride !== id) { p.ride = id; document.body.classList.add('multi-riding'); emit('ride', id); }
      p.x = s.x; p.y = s.y; p.z = s.z; p.face = s.face; p.sky = s.y > 1000; p.groundY = s.y;
      p.yOff = 0; p.vy = 0; p.onGround = true; p.speed = 0; p.floor = undefined; p.snap = true;
      return true;
    }
    if (!p.ride || L.active()) return false;
    var was = p.ride, x = p.x, z = p.z, sky = !!p.sky && p.y > 900, at = p.dropAt;
    p.ride = '';
    document.body.classList.remove('multi-riding');
    p.dropAt = null;
    if (at) { x = at.x; z = at.z; sky = !!at.sky; }      // v5.13.0 — 정류소에서 내린다
    else if (was.indexOf('ship') === 0) {
      // 스타쉽 — 우주 가까이에서 내리면 도킹장 앞, 아니면 발사장 앞
      var H = MV.rocket.HAB, D = MV.rocket.DOCK, d = Math.hypot(D[0] - H[0], D[2] - H[2]);
      sky = p.y > 900;
      if (sky) { x = H[0] + (D[0] - H[0]) / d * 92; z = H[2] + (D[2] - H[2]) / d * 92; }
      else { x = MV.rocket.LANDING[0] + 24; z = MV.rocket.LANDING[1]; }
    }
    window.PetMulti.warp(x, z, sky);
    var c = PS.camGet();
    PS.camSet({ tx: p.x, tz: p.z, dist: Math.min(c.dist, 12), el: 0.34 });
    toast(at && at.name ? '🚏 ' + at.name + '에서 내렸어요' : sky ? '🛸 우주 마을에 내렸어요' : '🚏 내렸어요');
    emit('ride', '');
    return false;
  }
  function tickPilot(dt, now) {
    var p = pilot;
    var riding = tickRide(p), held = !riding && p.hold;
    var typing = isTyping();
    var fwd = 0, straf = 0, run = false, keys = inputs.keys;
    if (!typing && !riding && !held) {
      for (var k in keys) {
        if (keys[k]) {
          if (KEY_FWD[k]) fwd += 1;
          else if (KEY_BACK[k]) fwd -= 1;
          else if (KEY_LEFT[k]) straf -= 1;
          else if (KEY_RIGHT[k]) straf += 1;
          else if (k === 'ShiftLeft' || k === 'ShiftRight') run = true;
        }
      }
    }
    if (inputs.joy.active && !riding && !held) { fwd += -inputs.joy.y; straf += inputs.joy.x; if (inputs.joy.mag > 0.86) run = true; }
    fwd = clamp(fwd, -1, 1); straf = clamp(straf, -1, 1);
    if (p.away && (fwd || straf || riding)) comeBack(p);
    var cam = PS.camGet();
    var fx = -Math.sin(cam.az), fz = -Math.cos(cam.az);   // 카메라가 보는 앞쪽
    var rx = Math.cos(cam.az), rz = -Math.sin(cam.az);    // 화면 오른쪽
    var mx = fx * fwd + rx * straf, mz = fz * fwd + rz * straf;
    var ml = Math.hypot(mx, mz);
    var maxSpd = run ? RUN_SPEED : WALK_SPEED;
    var targetSpd = ml > 0.05 ? maxSpd * Math.min(1, ml) : 0;
    p.speed = approach(p.speed, targetSpd, ml > 0.05 ? 9 : 13, dt);
    if (ml > 0.05) {
      p.dirx = mx / ml; p.dirz = mz / ml;
      p.face = approachAngle(p.face, Math.atan2(p.dirx, p.dirz), 13, dt);
    }
    // v5.12.0 — 벽·물·턱은 러스트(walk.rs)가 계산한다. 바닥 지도를 아직 못 받았으면 예전처럼 걷는다.
    var gd = RP && RP.ground && RP.ground.ready() ? RP.ground : null;
    if (p.speed > 0.01) {
      if (gd) {
        if (p.floor === undefined) p.floor = Math.max(0, gd.floor(p.sky, p.x, p.z));
        var q = gd.step(p.sky, p.x, p.z, p.floor, p.dirx * p.speed * dt, p.dirz * p.speed * dt);
        p.x = q.x; p.z = q.z; p.floor = q.f;
      } else {
        p.x = clamp(p.x + p.dirx * p.speed * dt, WORLD_X0, WORLD_X1);
        p.z = clamp(p.z + p.dirz * p.speed * dt, WORLD_Z0, WORLD_Z1);
        if (p.sky) { var HAB = MV.rocket.HAB, sr = Math.hypot(p.x - HAB[0], p.z - HAB[2]); if (sr > 95) { p.x = HAB[0] + (p.x - HAB[0]) / sr * 95; p.z = HAB[2] + (p.z - HAB[2]) / sr * 95; } }
      }
    }
    var gy = riding ? p.y : PS.groundY(p.x, p.z, p.sky);
    if (p.onGround) p.groundY = p.groundY === undefined ? gy : approach(p.groundY, gy, 14, dt);
    else p.groundY = approach(p.groundY, gy, 14, dt);
    // 점프 — 작은 중력 포물선
    if (!p.onGround) {
      p.vy -= GRAVITY * dt;
      p.yOff += p.vy * dt;
      if (p.yOff <= 0) { p.yOff = 0; p.vy = 0; p.onGround = true; }
    }
    p.y = p.groundY + p.yOff;
    // v5.13.0 — 승강기를 타거나 승강장에서 기다리는 중(web/site/transit.js 가 자리를 정한다)
    if (held) { p.x = held.x; p.z = held.z; p.y = p.groundY = held.y; p.face = held.face; p.speed = 0; p.floor = undefined; }

    if (p.mode === 'new') {
      if (rig) {
        rig.follow(p.x, p.y, p.z, false, true);
        rig.targetFace = p.face;
        rig.update(dt, now, false, null, null, false, dt);
        applyEmoteVisual(rig, p, now, true);
        rig.group.scale.setScalar(sizeOf(myLevel));
        rig.group.visible = !riding || !!(MV.fair && MV.fair.showsMe(p.ride));      // 안에서 내다보는 중이라 내 몸은 감춘다
        var bubN = !!(rig.bubble && rig.bubble.visible);
        placeTag(p.tagEl, PS.project(rig.group.position.x, rig.group.position.y + (bubN ? 2.86 : 2.04) * sizeOf(myLevel), rig.group.position.z));
      }
    } else {
      var pos = PS.robotPos(p.index);
      if (pos) {
        var bubP = PS.robotBubble(p.index);
        placeTag(p.tagEl, PS.project(pos.x, pos.y + (bubP ? 2.86 : 2.04), pos.z));
      }
    }
    p.snap = false;

    // 위치 소식 — 움직이는 동안만 12Hz, 멈추면 마지막 자리를 한 번 보내고 쉰다
    if (riding) p.tagEl.style.display = 'none';
    if (wsOpen && myId && pilot === p && now - p.lastPose >= (riding && p.sent && p.sent.ride === p.ride && p.ride.indexOf('bump') ? 1000 : POSE_EVERY_MS)) {
      var o = p.sent, yaw = wrapPi(Math.PI - p.face);
      var moved = !o || Math.abs(o.x - p.x) > IDLE_MOVE || Math.abs(o.y - p.y) > IDLE_MOVE || Math.abs(o.z - p.z) > IDLE_MOVE || Math.abs(wrapPi(o.yaw - yaw)) > 0.03 || (o.ride || '') !== (p.ride || '');
      if (moved || !o.still) {
        p.lastPose = now;
        p.sent = { x: p.x, y: p.y, z: p.z, yaw: yaw, still: !moved, ride: p.ride || '' };
        wsSend({ t: 'pose', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +yaw.toFixed(3), speed: moved ? +Math.max(0.05, p.speed).toFixed(2) : 0, r: p.ride || undefined });
      }
    }
  }

  function tickRemotes(dt, now) {
    remotes.forEach(function (rec) {
      var r = rec.rig;
      if (!r) return;
      var age = clamp((now - rec.t) / 1000, 0, 0.16);
      var px = rec.x + rec.vx * age, pz = rec.z + rec.vz * age;
      // 탈것에 탄 사람은 내 화면의 그 탈것 좌석에 앉힌다(시계가 같아 같은 자리를 달린다)
      var st = rec.ride && MV.loop && MV.loop.seat ? MV.loop.seat(rec.ride) : null;
      if (st) { r.follow(st.x, st.y, st.z, false, true); r.targetFace = st.face; r.face = st.face; }
      else { r.follow(px, rec.y, pz, true, false); r.targetFace = Math.PI - rec.yaw; }
      r.update(dt, now, false, null, null, false, dt);
      applyEmoteVisual(r, rec, now, false);
      r.label.visible = false;
      var bubR = !!(r.bubble && r.bubble.visible);
      placeTag(rec.tagEl, PS.project(r.group.position.x, r.group.position.y + (bubR ? 2.86 : 2.04) * rec.size, r.group.position.z));
      r.group.scale.setScalar(rec.size);
      r.group.visible = !rec.blocked;
      if (rec.blocked) rec.tagEl.style.display = 'none';
      animateRing(rec.ring, now, rec.id * 1.7);
    });
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!loopLast) loopLast = now;
    var dt = clamp((now - loopLast) / 1000, 0.001, 0.05);
    loopLast = now;
    if (pilot && pilot.active) {
      tickPilot(dt, now);
      animateRing(ring, now, 0.4);
    }
    tickRemotes(dt, now);
  }

  // ------------------------------------------------------------ pet3d.js 쪽 연결부
  function pilotFor(i) {
    if (!pilot || !pilot.active) return null;
    if (pilot.mode === 'possess' && pilot.index === (i | 0)) {
      return { x: pilot.x, y: pilot.y, z: pilot.z, face: pilot.face, snap: pilot.snap === true };
    }
    return null;
  }
  function isRemotePossessed(i) {
    var hit = false;
    remotes.forEach(function (r) { if (r.mode === 'possess' && r.pilotId === (i | 0)) hit = true; });
    return hit;
  }
  function hideHudBubble(i) {
    return !!(pilot && pilot.active && pilot.mode === 'possess' && pilot.index === (i | 0));
  }
  function followTarget() {
    if (!pilot || !pilot.active || pilot.away) return null;      // away — 다른 곳을 구경하는 중(움직이면 돌아온다)
    return { x: pilot.x, y: pilot.y, z: pilot.z, sky: pilot.sky, hold: !!pilot.hold };
  }
  /** 구경을 마치고 카메라를 로봇에게 돌린다 */
  function comeBack(p) {
    var a = p.away; p.away = null;
    if (!a) return;
    if (MV.fishing && MV.fishing.active) MV.fishing.close();
    PS.camSet({ tx: p.x, tz: p.z, dist: Math.min(a.dist, 14), el: clamp(a.el, 0.1, 0.8), az: a.az });
  }
  function panHook(dx, dy) {
    if (!pilot || !pilot.active || pilot.away) return false;
    var cam = PS.camGet();
    PS.camSet({ az: cam.az - dx * 0.008, el: clamp(cam.el + dy * 0.006, -0.3, 1.3) });
    return true;
  }
  function afterPilot(i, r, dt, now) {
    if (!pilot || !pilot.active || pilot.mode !== 'possess' || pilot.index !== (i | 0)) return;
    applyEmoteVisual(r, pilot, now, true);   // 점프 높이는 pilot.y 에 이미 들어 있다
  }

  window.PetMulti = {
    // pet3d.js 훅
    pilotFor: pilotFor, isRemotePossessed: isRemotePossessed, hideHudBubble: hideHudBubble,
    followTarget: followTarget, panHook: panHook, afterPilot: afterPilot,
    // 화면 조종
    isPiloting: function () { return !!(pilot && pilot.active); },
    pilotMode: function () { return pilot && pilot.active ? pilot.mode : ''; },
    pilotIndex: function () { return pilot && pilot.active && pilot.mode === 'possess' ? pilot.index : -1; },
    pilotName: function () { return pilot && pilot.active ? pilot.name : ''; },
    pilotNpcName: function () { return pilot && pilot.active ? (pilot.npcName || '') : ''; },
    playerPos: function () {
      if (!pilot || !pilot.active) return null;
      return {
        x: +pilot.x.toFixed(2), y: +pilot.y.toFixed(2), z: +pilot.z.toFixed(2),
        face: +pilot.face.toFixed(3), speed: +pilot.speed.toFixed(2),
        onGround: pilot.onGround, yOff: +pilot.yOff.toFixed(2), mode: pilot.mode, index: pilot.index, sky: !!pilot.sky, ride: pilot.ride || '', hold: !!pilot.hold
      };
    },
    remotes: function () {
      var out = [];
      remotes.forEach(function (r) {
        out.push({
          id: r.id, name: r.name, color: r.color, level: r.level, blocked: r.blocked, ride: r.ride, mode: r.mode, pilotId: r.pilotId, pilotName: r.pilotName,
          x: +r.x.toFixed(2), y: +r.y.toFixed(2), z: +r.z.toFixed(2), yaw: +r.yaw.toFixed(3),
          rigPos: r.rig ? [+r.rig.group.position.x.toFixed(2), +r.rig.group.position.y.toFixed(2), +r.rig.group.position.z.toFixed(2)] : null,
          bubbleVisible: !!(r.rig && r.rig.bubble && r.rig.bubble.visible),
          chat: r.chat || '', emote: r.emote || '',
          tag: r.tagEl ? r.tagEl.textContent : '', tagShown: !!(r.tagEl && r.tagEl.style.display !== 'none'),
          ringAttached: !!(r.ring && r.ring.parent)
        });
      });
      return out;
    },
    ownInfo: function () {
      if (!pilot || !pilot.active) return null;
      var r = pilot.mode === 'new' ? rig : null;
      var bub = false, btextVisible = false;
      if (pilot.mode === 'new' && rig) bub = !!(rig.bubble && rig.bubble.visible);
      else if (pilot.mode === 'possess') bub = PS.robotBubble(pilot.index);
      return {
        mode: pilot.mode, index: pilot.index, name: pilot.name, npcName: pilot.npcName || '', color: pilot.color,
        rigExists: pilot.mode === 'new' ? !!rig : !!PS.robotGroup(pilot.index),
        bubbleVisible: bub,
        ringAttached: !!(ring && ring.parent),
        tagText: pilot.tagEl ? pilot.tagEl.textContent : '',
        tagShown: !!(pilot.tagEl && pilot.tagEl.style.display !== 'none'),
        emote: pilot.emote || ''
      };
    },
    state: function () {
      return {
        serverState: serverState, online: serverState === 'online' ? 1 + remotes.size : 0, myId: myId,
        wsUrl: effectiveWs(), configured: !!effectiveWs(), wsOpen: wsOpen,
        piloting: !!(pilot && pilot.active), mode: pilot && pilot.active ? pilot.mode : '',
        index: pilot && pilot.active ? pilot.index : -1, name: pilot && pilot.active ? pilot.name : '',
        lobbyOnline: lobbyOnline, remotes: remotes.size
      };
    },
    badgeText: function () { return ui.badge ? ui.badge.textContent : ''; },
    // 동작
    on: function (name, f) { (hooks[name] = hooks[name] || []).push(f); },
    /** 내 로봇 레벨(이름표·몸집·다른 사람에게 알림) */
    setLevel: function (level) {
      myLevel = clamp(level | 0, 1, 99);
      if (pilot && pilot.active) { setTagLevel(pilot.tagEl, myLevel); wsSend({ t: 'level', lv: myLevel }); }
    },
    /** 이 사람을 내 화면에서 감춘다(로봇·이름표·말·지도) */
    block: function (id, on) {
      var r = remotes.get(id | 0);
      if (!r) return;
      r.blocked = !!on;
      if (on && r.rig && r.rig.say) { try { r.rig.say('', 1); } catch (e) {} }
      emit('people');
    },
    /** 내 로봇을 그 자리로 옮긴다 */
    /** 다음에 내릴 때 설 자리 {x, z, sky, name} */
    dropAt: function (at) { if (pilot) pilot.dropAt = at; },
    /** 승강기·승강장 — {x, y, z, face} 에 붙들어 둔다. null 이면 놓는다 */
    hold: function (at) { if (!pilot || !pilot.active) return; if (!at && pilot.hold) { var h = pilot.hold; pilot.hold = null; if (h.end) { pilot.x = h.end.x; pilot.z = h.end.z; } pilot.floor = undefined; pilot.snap = true; } else pilot.hold = at; },
    /** 조이스틱·자판 {gas, turn} — 범퍼카 운전 */
    stick: function () {
      var g = 0, t = 0, k = inputs.keys;
      if (!isTyping()) for (var c in k) if (k[c]) { if (KEY_FWD[c]) g += 1; else if (KEY_BACK[c]) g -= 1; else if (KEY_LEFT[c]) t -= 1; else if (KEY_RIGHT[c]) t += 1; }
      if (inputs.joy.active) { g -= inputs.joy.y; t += inputs.joy.x; }
      return { gas: clamp(g, -1, 1), turn: clamp(t, -1, 1) };
    },
    toast: toast,
    warp: function (x, z, sky) {
      if (!pilot || !pilot.active || !isFinite(x) || !isFinite(z)) return false;
      var spot = clearSpot(clamp(x, WORLD_X0, WORLD_X1), clamp(z, WORLD_Z0, WORLD_Z1), !!sky);
      pilot.sky = !!sky; pilot.x = spot.x; pilot.z = spot.z; pilot.floor = undefined;
      pilot.groundY = PS.groundY(pilot.x, pilot.z, pilot.sky); pilot.y = pilot.groundY;
      pilot.yOff = 0; pilot.vy = 0; pilot.onGround = true; pilot.speed = 0; pilot.snap = true;
      return true;
    },
    /** 🛸 우주 마을 바로가기 — 조종 중인 로봇을 우주 마을 원판에 세운다. 조종 중이 아니면 false */
    goSpace: function () { var H = MV.rocket && MV.rocket.HAB; return !!H && window.PetMulti.goTo(H[0], H[2] + 40, true, '우주 마을'); },
    /** 로봇은 그대로 두고 화면만 다른 곳을 본다 — 걷기 시작하면 돌아온다. cam = 돌아올 때의 시점 */
    lookAway: function (cam) {
      if (!pilot || !pilot.active) return false;
      pilot.away = pilot.away || { dist: cam.dist, el: cam.el, az: cam.az };
      return true;
    },
    /** 🧭 바로가기 — 조종 중인 로봇을 (x, z) 에 세운다. 조종 중이 아니면 false */
    goTo: function (x, z, sky, name) {
      var p = pilot;
      if (!p || !p.active) return false;
      p.away = null;
      if (window.PetTransit && window.PetTransit.reset) window.PetTransit.reset();
      if (p.hold) window.PetMulti.hold(null);
      if (MV.loop.riding && MV.loop.riding()) p.dropAt = { x: x, z: z, sky: !!sky, name: name };
      if (MV.loop.active()) MV.loop.select('', PS.camGet());
      if (!p.dropAt) { window.PetMulti.warp(x, z, !!sky); toast((sky ? '🛸 ' : '🧭 ') + name + '에 도착했어요'); }
      PS.camSet({ dist: 8.5, el: 0.34 });
      return true;
    },
    keeper: function () { return { id: hostId, mine: !!hostId && hostId === myId, following: following }; },
    enterNew: enterNew, enterPossess: enterPossess, enterNewAt: enterNewAt, enterPossessAt: enterPossessAt, leave: leave, sendChat: sendChat, jump: doJump, wave: doWave,
    lobbyCount: function () { return { configured: !!effectiveWs(), online: lobbyOnline }; },
    openPanel: openPanel, closePanel: closePanel, togglePanel: togglePanel, setTab: setTab,
    pickPet: function (i) { chosenPet = i | 0; petManual = true; refreshPanel(); return chosenPet; },
    setServer: function (u) { cfg.ws = normWs(u || ''); saveCfg(); wsRetry = 0; if (serverState !== 'online') serverState = effectiveWs() ? 'idle' : 'solo'; renderBadge(); return effectiveWs(); },
    setTouch: function (on) { touchKnown = !!on; document.body.classList.toggle('multi-touch', !!on); },
    refreshSelected: refreshSelected, refreshLobby: refreshLobbyCount
  };

  // ------------------------------------------------------------ 시작
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearKeys);
  window.addEventListener('online', reconnectNow);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) reconnectNow(); });
  window.addEventListener('touchstart', function () {
    if (!touchKnown) { touchKnown = true; document.body.classList.add('multi-touch'); }
  }, { passive: true });

  if (RP && RP.on) {
    RP.on('pick', function () { refreshSelected(); });
    RP.on('world', function () { refreshSelected(); });
  }

  function boot() {
    buildUI();
    refreshSelected();
    refreshLobbyCount();
    if (effectiveWs() && !lobbyTimer) lobbyTimer = setInterval(refreshLobbyCount, 20000);
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
