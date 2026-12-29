// v5.9.20 — 🌐 웹 멀티플레이(접속자 = 로봇 1기 조종) 정적 검사 (외부 의존성 0) · v5.9.22 웹 첫 화면·마을 선택·내 집 버전 612
//
//   node tools/multi-check.cjs
//
//  · android/app/src/main/assets ↔ docs 미러가 **바이트까지 같다**(multi.js·pet3d.js·hud.js·pet3d.html 포함)
//  · 웹 index.html · 안드로이드 pet3d.html 이 multi.js 를 싣고, 🌐 버튼 · 배지 · 상수 창구가 있다
//  · pet3d.js 훅(pilotFor · isRemotePossessed · followTarget · panHook · afterPilot · hideHudBubble · PetStage)
//  · hud.js 훅(멀티 패널과 안 겹침 · 1인칭/전체화면 전환 시 조종 해제 · 말풍선 중복 방지)
//  · multi.js ↔ server/src/room.js 규칙이 어긋나지 않는다(속도 제한 · 글자 수 · 모드 · 정원)
//  · server/ (Cloudflare Worker + Durable Object · 로컬 릴레이 · 스모크 시험) 이 갖춰져 있다
//  · 버전 5.9.22 · versionCode 612 이 앱·웹·Rust·서버에 같다
'use strict';

var fs = require('fs');
var path = require('path');
var assert = require('assert');
var ROOT = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function buf(p) { return fs.readFileSync(path.join(ROOT, p)); }
var passed = 0;
function ok(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

// ── 1. 미러(안드로이드 자산 ↔ docs) ───────────────────────────────────────────
console.log('1) assets ↔ docs 미러');
var ASSET_MIRROR = ['multi.js', 'pet3d.js', 'core.js', 'robot.js', 'hanok.js', 'loop.js', 'rocket.js'];
var SITE_MIRROR = ['index.html', 'engine.js', 'hud.js', 'web.css', 'landing.js'];
ok('multi.js 포함 핵심 파일이 바이트까지 같다', function () {
  ASSET_MIRROR.forEach(function (f) {
    assert.ok(fs.existsSync(path.join(ROOT, 'docs', f)), 'docs/' + f + ' 없음');
    assert.ok(buf('android/app/src/main/assets/' + f).equals(buf('docs/' + f)), 'assets/' + f + ' ↔ docs/' + f + ' 다름');
  });
  SITE_MIRROR.forEach(function (f) {
    assert.ok(buf('web/site/' + f).equals(buf('docs/' + f)), 'web/site/' + f + ' ↔ docs/' + f + ' 다름');
  });
});
ok('assets/pet3d.html 에도 multi.js 를 싣는다', function () {
  var h = rd('android/app/src/main/assets/pet3d.html');
  assert.ok(/<script src="multi\.js"><\/script>/.test(h), 'pet3d.html 에 multi.js 없음');
});

// ── 2. 웹 index.html · UI ───────────────────────────────────────────────────────
console.log('2) 웹 페이지 · HUD 창구');
var html = rd('web/site/index.html');
ok('index.html — multi.js · 🌐 버튼 · 배지 · MULTI_WS_URL · v5.9.22', function () {
  assert.ok(/<script src="multi\.js"><\/script>/.test(html));
  assert.ok(/id="multiBtn"/.test(html), '🌐 버튼 없음');
  assert.ok(/id="multiBadge"/.test(html), '온라인 배지 없음');
  assert.ok(/window\.MULTI_WS_URL/.test(html), 'MULTI_WS_URL 창구 없음');
  assert.ok(/v5\.9\.22/.test(html), 'index.html 버전');
  assert.ok(!/<script[^>]+src="https?:\/\//.test(html) && !/href="https?:\/\//.test(html), '외부 CDN 금지');
});
ok('docs/index.html 도 같은 내용(v5.9.22)', function () {
  assert.strictEqual(html, rd('docs/index.html'));
});

// ── 3. pet3d.js · hud.js 훅 ───────────────────────────────────────────────────
console.log('3) pet3d.js · hud.js 훅');
var p3 = rd('android/app/src/main/assets/pet3d.js');
var hud = rd('web/site/hud.js');
var multi = rd('android/app/src/main/assets/multi.js');
ok('pet3d.js — PetMulti 훅 6개와 PetStage 연결부', function () {
  ['PM.pilotFor', 'PM.isRemotePossessed', 'PM.afterPilot', 'PetMulti.followTarget', 'PetMulti.panHook', 'window.PetStage'].forEach(function (k) {
    assert.ok(p3.indexOf(k) >= 0, 'pet3d.js 에 ' + k + ' 없음');
  });
  ['project:', 'groundY:', 'robotPos:', 'robotGroup:', 'robotSay:', 'robotBubble:', 'petInfo:', 'pets:', 'spotFree:', 'camGet:', 'camSet:', 'selected:'].forEach(function (k) {
    assert.ok(p3.indexOf(k) >= 0, 'PetStage.' + k + ' 없음');
  });
  assert.ok(p3.indexOf("version: '5.9.22'") >= 0, 'PetStage 버전');
});
ok('hud.js — 멀티 훅(패널 닫기 · 1인칭/전체화면 시 해제 · 말풍선 중복 방지)', function () {
  ['PetMulti.hideHudBubble', 'PetMulti.isPiloting', 'PetMulti.closePanel', "leave('eye')", "leave('full')", "leave('reset')"].forEach(function (k) {
    assert.ok(hud.indexOf(k) >= 0, 'hud.js 에 ' + k + ' 없음');
  });
});

// ── 4. multi.js ↔ 서버 규칙 ─────────────────────────────────────────────────
console.log('4) multi.js ↔ server/src/room.js 규칙');
var room = rd('server/src/room.js');
function mnum(src, re, name) { var m = re.exec(src); assert.ok(m, name + ' 없음'); return Number(m[1]); }
var POSE_MIN_MS = mnum(room, /export const POSE_MIN_MS = (\d+)/, 'POSE_MIN_MS');
var CHAT_MAX = mnum(room, /export const CHAT_MAX = (\d+)/, 'CHAT_MAX');
var NAME_MAX = mnum(room, /export const NAME_MAX = (\d+)/, 'NAME_MAX');
var CAP = mnum(room, /export const CAP = (\d+)/, 'CAP');
var STALE_MS = mnum(room, /export const STALE_MS = (\d+)/, 'STALE_MS');
ok('속도 제한 — 앱은 12Hz(85ms)로 보내고 서버 상한(60ms) 안쪽', function () {
  var poseEvery = mnum(multi, /var POSE_EVERY_MS = (\d+)/, 'POSE_EVERY_MS');
  assert.ok(poseEvery >= POSE_MIN_MS && poseEvery <= 120, 'client ' + poseEvery + ' vs server ' + POSE_MIN_MS);
  assert.ok(poseEvery >= 80 && poseEvery <= 100, '≈10–12Hz');
});
ok('글자 수 · 정원 · 정리 시간이 같다', function () {
  assert.strictEqual(mnum(multi, /var POSE_EVERY_MS = (\d+);\s+\/\/ ≈12Hz/, 'multi POSE'), 85);
  assert.ok(multi.indexOf('maxlength="80"') >= 0, '채팅 80자 입력');
  assert.ok(multi.indexOf('tidy(ui.chatInput.value, 80)') >= 0, '채팅 80자 다듬기');
  assert.ok(multi.indexOf('maxlength="12"') >= 0, '닉네임 12자 input');
  assert.ok(multi.indexOf('tidy(cfg.nick, 12)') >= 0 || multi.indexOf('tidy(ui.nick.value, 12)') >= 0, '닉네임 12자 다듬기');
  assert.strictEqual(CHAT_MAX, 80); assert.strictEqual(NAME_MAX, 12);
  assert.ok(CAP >= 20 && STALE_MS >= 30000, '정원/정리');
  var bubble = mnum(multi, /var CHAT_BUBBLE_MS = (\d+)/, 'CHAT_BUBBLE_MS');
  assert.ok(bubble >= 6000 && bubble <= 8000, '말풍선 6~8초');
});
ok('두 입장 모드(new · possess)와 pilotId · 다른 유저 조종 중 문구', function () {
  assert.ok(/m\.mode === 'possess' \? 'possess' : 'new'/.test(room), 'room.js 모드 해석');
  assert.ok(/att\.mode === 'possess' \? 'possess' : 'new'/.test(room), 'room.js restore 모드');
  assert.ok(room.indexOf('pilot_taken') >= 0 && room.indexOf('다른 유저 조종 중') >= 0);
  assert.ok(multi.indexOf('mode: \(p\.mode === \'possess\' ? \'possess\' : \'new\')') >= 0 || multi.indexOf("p.mode === 'possess' ? 'possess' : 'new'") >= 0, 'multi.js 모드 해석');
  assert.ok(multi.indexOf('다른 유저 조종 중') >= 0 && multi.indexOf('pilot_taken') >= 0);
  assert.ok(multi.indexOf('🤖 새 로봇으로 입장') >= 0, '새 로봇 입장 버튼');
  assert.ok(multi.indexOf('🎭 기존 로봇 조종') >= 0, '기존 로봇 조종 탭');
  assert.ok(multi.indexOf('👀 구경 모드') >= 0, '구경 모드 버튼');
  assert.ok(multi.indexOf('enterNew') >= 0 && multi.indexOf('enterPossess') >= 0 && multi.indexOf('leave') >= 0);
  assert.ok(multi.indexOf('isRemotePossessed') >= 0 && multi.indexOf('hideHudBubble') >= 0);
});
ok('색상 프리셋 5~6개 · 기본 닉네임 · 말풍선·점프·손 흔들기 · 터치 조이스틱', function () {
  var colors = (multi.match(/\{ name: '[^']+', hex: '#[0-9a-f]{6}'/g) || []).length;
  assert.ok(colors >= 5 && colors <= 6, 'colors=' + colors);
  assert.ok(/ADJ = \[/.test(multi) && /NOUN = \[/.test(multi), '무작위 한국어 닉네임');
  assert.ok(multi.indexOf('localStorage') >= 0, 'localStorage 저장');
  assert.ok(multi.indexOf('multi-joy') >= 0 && multi.indexOf('pointerdown') >= 0, '터치 조이스틱');
  assert.ok(multi.indexOf('ShiftLeft') >= 0 && multi.indexOf('ArrowUp') >= 0 && multi.indexOf('KeyW') >= 0, 'WASD/방향키/Shift');
  assert.ok(multi.indexOf("emote: 'jump'") >= 0 && multi.indexOf("emote: 'wave'") >= 0, '몸짓(jump · wave)');
  assert.ok(multi.indexOf("t: 'chat'") >= 0 && multi.indexOf("t: 'pose'") >= 0 && multi.indexOf("t: 'hello'") >= 0);
});
ok('오프라인/솔로 폴백 — 서버 없이도 조종·채팅 말풍선', function () {
  assert.ok(multi.indexOf("serverState = 'solo'") >= 0);
  assert.ok(multi.indexOf('솔로 체험') >= 0);
  assert.ok(multi.indexOf('scheduleReconnect') >= 0 && /MAX_RETRY = 4/.test(multi));
  assert.ok(multi.indexOf("t: 'ping'") >= 0, '하트비트');
});

// ── 5. server/ ──────────────────────────────────────────────────────────────
console.log('5) server/ (Worker + Durable Object · 로컬 릴레이)');
ok('파일 구성 · wrangler.toml(DO 바인딩 · 마이그레이션) · CORS/Origin', function () {
  ['server/src/room.js', 'server/src/worker.js', 'server/local-server.mjs', 'server/test/smoke.mjs', 'server/wrangler.toml', 'server/package.json', 'server/README.md'].forEach(function (f) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' 없음');
  });
  var wr = rd('server/wrangler.toml');
  assert.ok(/main = "src\/worker\.js"/.test(wr));
  assert.ok(/name = "ROOM"/.test(wr) && /class_name = "RoomDO"/.test(wr));
  assert.ok(/new_sqlite_classes = \["RoomDO"\]/.test(wr));
  var wk = rd('server/src/worker.js');
  ['acceptWebSocket', 'getWebSockets', 'serializeAttachment', 'deserializeAttachment', 'isAllowedOrigin', 'access-control-allow-origin', 'websocket only'].forEach(function (k) {
    assert.ok(wk.indexOf(k) >= 0, 'worker.js 에 ' + k + ' 없음');
  });
  assert.ok(wk.indexOf('setAlarm') >= 0 && wk.indexOf('alarm()') >= 0, '오래된 소켓 정리 알람');
});
ok('메시지 종류 — hello/welcome/join/leave/pose→state/chat/emote/ping/pong/error', function () {
  ['welcome', 'join', 'leave', 'state', 'chat', 'emote', 'ping', 'pong'].forEach(function (k) {
    assert.ok(room.indexOf("'" + k + "'") >= 0, 'room.js 에 ' + k + ' 없음');
  });
  assert.ok(rd('server/src/worker.js').indexOf("t: 'error'") >= 0, 'worker.js error');
  assert.ok(rd('server/local-server.mjs').indexOf("t: 'error'") >= 0, 'local-server error');
  assert.ok(rd('server/src/worker.js').indexOf("m.t !== 'hello'") >= 0, 'worker.js hello');
  assert.ok(rd('server/local-server.mjs').indexOf("m.t !== 'hello'") >= 0, 'local-server hello');
  ['hello', 'welcome', 'join', 'leave', 'state', 'chat', 'emote', 'ping', 'pong', 'error'].forEach(function (k) {
    assert.ok(multi.indexOf("'" + k + "'") >= 0, 'multi.js 에 ' + k + ' 없음');
  });
});

// ── 6. 버전 5.9.21 · 611 ─────────────────────────────────────────────────────
console.log('6) 버전 5.9.22 · versionCode 612');
ok('앱 · 웹 · Rust · 서버 버전이 모두 같다', function () {
  var g = rd('android/app/build.gradle.kts');
  assert.ok(/versionCode = 612/.test(g), 'versionCode 612');
  assert.ok(/versionName = "5\.9\.22"/.test(g), 'versionName 5.9.22');
  assert.ok(/^version = "5\.9\.22"/m.test(rd('rust-pet/Cargo.toml')));
  assert.ok(/^version = "5\.9\.22"/m.test(rd('web/wasm/Cargo.toml')));
  assert.ok(/version = "5\.9\.22"/.test(rd('rust-pet/Cargo.lock')));
  assert.ok(/"version": "5\.9\.22"/.test(rd('server/package.json')));
  assert.ok(/v5\.9\.22/.test(rd('index.html'.replace(/^/, 'web/site/'))));
  assert.ok(/v5\.9\.22/.test(rd('docs/index.html')));
  // 웹 빌드 스크립트가 multi.js 를 docs/dist 로 복사한다
  assert.ok(/multi\.js/.test(rd('web/build.sh')));
  assert.ok(/landing\.js/.test(rd('web/build.sh')), 'landing.js 복사');
});

console.log('\n✅ 웹 멀티플레이 정적 검사 ' + passed + '개 전부 통과');
