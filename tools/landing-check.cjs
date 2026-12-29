// v5.9.22 — 🏡 웹 첫 화면(랜딩) · 시작 마을 7곳 · 🏠 내 집(5단계 업그레이드) 정적 검사 (외부 의존성 0)
//
//   node tools/landing-check.cjs
//
//  · index.html 첫 화면 버튼이 정확히 4개(내 로봇 만들기 · 내 로봇 고르기 · 마을 고르기 · 들어가기) — 「구경하기」 없음
//  · landing.js — 시작 마을 7곳 · 집 5단계(이름·가격) · localStorage 키(myRobot · startVillage · myHouse)
//  · pet3d.js·multi.js 연결부 — PetStage.groundY 우주 마당 · enterNewAt · enterPossessAt · lobbyCount
//  · index.html · build.sh 가 landing.js 를 싣고 docs/ 로 미러한다
'use strict';

var fs = require('fs');
var path = require('path');
var assert = require('assert');
var ROOT = path.join(__dirname, '..');
function rd(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
var passed = 0;
function ok(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }

var html = rd('web/site/index.html');
var land = rd('web/site/landing.js');
var css = rd('web/site/web.css');
var p3 = rd('android/app/src/main/assets/pet3d.js');
var multi = rd('android/app/src/main/assets/multi.js');

console.log('1) 웹 첫 화면 — 정확히 4버튼 · 구경하기 없음');
ok('index.html 첫 화면 버튼 라벨 4개가 정확하다', function () {
  var labels = [];
  var re = /<button[^>]*class="lb-btn[^"]*"[^>]*>([^<]+)<\/button>/g;
  var m;
  while ((m = re.exec(html))) labels.push(m[1].trim());
  assert.deepStrictEqual(labels, ['내 로봇 만들기', '내 로봇 고르기', '마을 고르기', '들어가기']);
});
ok('「구경하기」는 어디에도 없다 (index.html · landing.js)', function () {
  assert.ok(html.indexOf('구경하기') < 0, 'index.html 에 구경하기');
  assert.ok(land.indexOf('구경하기') < 0, 'landing.js 에 구경하기');
});
ok('제목 · 부제 · 첫 화면 섹션', function () {
  assert.ok(html.indexOf('<h1 class="lb-title">러스트 펫 GTP</h1>') >= 0);
  assert.ok(html.indexOf('<p class="lb-sub">400마리 로봇이 사는 마을</p>') >= 0);
  assert.ok(/<script src="landing\.js"><\/script>/.test(html));
  assert.ok(/landing\.js/.test(rd('web/build.sh')));
});
ok('내 로봇 만들기 — 닉네임 · 랜덤 이름 · 8색 스와치', function () {
  assert.ok(html.indexOf('id="lsName"') >= 0 && html.indexOf('id="lsDice"') >= 0 && html.indexOf('id="lsColors"') >= 0);
  var n = (land.match(/hex: '#[0-9a-f]{6}'/g) || []).length;
  assert.ok(n >= 6, '색 스와치 ' + n + '개');
});
ok('내 로봇 고르기 — 내 로봇 / 400마리 AI 로봇 2탭 + 검색 + 빠른 선택(모모·루루·라엘)', function () {
  assert.ok(html.indexOf('id="lsTabMine"') >= 0 && html.indexOf('id="lsTabAi"') >= 0);
  assert.ok(html.indexOf('400마리 AI 로봇') >= 0 && html.indexOf('이름으로 찾기 (400마리)') >= 0);
  assert.ok(land.indexOf("['모모', '루루', '라엘']") >= 0);
});

console.log('2) 시작 마을 7곳');
ok('7개 마을 이름과 설명이 모두 있다', function () {
  ['해솔마을', '미래시', '금융허브', '달빛 정원', '로켓 마을', '한옥 강변 마을', '우주 마을'].forEach(function (n) {
    assert.ok(land.indexOf("name: '" + n + "'") >= 0, n + ' 없음');
  });
  ['중앙공원 · 분수', '대공원 · 분수 광장', '맨해튼 102동 · 중앙역', '연못 · 정원 주택 50채', '스타쉽 · 궤도 발사대',
    '100채 · 아치형 나무 다리', '에코 헥사 스카이 시티'].forEach(function (s) {
    assert.ok(land.indexOf(s) >= 0, s + ' 없음');
  });
  var cnt = (land.match(/id: '[a-z]+',\s*\n?\s*name:/g) || []).length;
  assert.ok(cnt === 7, '마을 수 ' + cnt);
});
ok('온라인 접속 인원 배지는 서버가 연결된 때만, 오프라인은 솔로 표시', function () {
  assert.ok(land.indexOf('lobbyCount') >= 0 && land.indexOf('⚪ 솔로') >= 0 && land.indexOf('명 접속') >= 0);
  assert.ok(multi.indexOf('lobbyCount:') >= 0);
});

console.log('3) 🏠 내 집 — 5단계 · 가격 · 저장');
ok('집 5단계 이름과 가격(0 · 30만 · 100만 · 300만 · 1,000만)', function () {
  [["아늑한 텐트", 0], ["통나무 오두막", 300000], ["전원주택", 1000000], ["기와 한옥 / 빌라", 3000000], ["스카이 펜트하우스", 10000000]].forEach(function (q) {
    var re = new RegExp("name: '" + q[0].replace(/\//g, '\\/') + "'[^}]*cost: " + q[1]);
    assert.ok(re.test(land), q[0] + ' / ' + q[1]);
  });
  assert.ok(land.indexOf("n: 1, name: '아늑한 텐트'") >= 0 && land.indexOf("'기본 무료 배정'") >= 0);
});
ok('localStorage — myRobot · startVillage · myHouse · myRobots', function () {
  ["'myRobot'", "'startVillage'", "'myHouse'", "'myRobots'"].forEach(function (k) {
    assert.ok(land.indexOf(k) >= 0, k + ' 없음');
  });
});
ok('첫 코인 100,000원 · 보너스로 2단계(300,000원)를 바로 시험', function () {
  assert.ok(land.indexOf('var START_COINS = 100000;') >= 0);
  assert.ok(land.indexOf('var STARTER_BONUS = 200000;') >= 0);
  assert.ok(land.indexOf('var CHECKIN_BONUS = 100000;') >= 0);
  assert.ok(land.indexOf('var WALK_COINS = 2000;') >= 0 && land.indexOf('var STAMP_BONUS = 50000;') >= 0);
});
ok('3D 집 — 5단계 메시와 재질/기하 재사용 · 업그레이드 즉시 다시 짓기', function () {
  assert.ok(land.indexOf('function buildTierMesh(tier)') >= 0);
  assert.ok(land.indexOf('new T.BoxGeometry(1, 1, 1)') >= 0 && land.indexOf('window.MV.mat') >= 0);
  assert.ok(land.indexOf('function upgradeHouse(n)') >= 0 && land.indexOf('buildHouseNow()') >= 0);
  assert.ok(land.indexOf('myHomeTag') >= 0 && land.indexOf('🏠 내 집') >= 0);
  assert.ok(css.indexOf('#myHousePanel') >= 0 && css.indexOf('#landing') >= 0);
});
ok('첫 화면 · 내 집 패널 · 시트 HTML 요소', function () {
  ['landing', 'lsCreate', 'lsPick', 'lsVillage', 'myHomeBtn', 'myHousePanel', 'mhList', 'mhCoins'].forEach(function (id) {
    assert.ok(html.indexOf('id="' + id + '"') >= 0, id + ' 없음');
  });
});

console.log('4) pet3d.js · multi.js 연결부');
ok('PetStage — 우주 마당 groundY · ridgeHeight · version 5.9.22', function () {
  assert.ok(p3.indexOf('MV.rocket.HAB') >= 0 && p3.indexOf('hab[1] + 0.7') >= 0);
  assert.ok(p3.indexOf('ridgeHeight: function (x, z)') >= 0);
  assert.ok(p3.indexOf("version: '5.9.22'") >= 0);
});
ok('PetMulti — enterNewAt · enterPossessAt(지정 자리 입장) · lobbyCount', function () {
  ['function enterNewAt(opts)', 'function enterPossessAt(idx, opts)', 'enterNewAt: enterNewAt', 'enterPossessAt: enterPossessAt',
    'lobbyCount: function ()', 'PetLanding'].forEach(function (k) {
    assert.ok(multi.indexOf(k) >= 0, k + ' 없음');
  });
});
ok('multi.js 🏠 첫 화면 버튼 — 웹 랜딩이 있을 때만', function () {
  assert.ok(multi.indexOf('id="multiHome"') >= 0 && multi.indexOf('window.PetLanding.openHome') >= 0);
});

console.log('\n✅ 랜딩 · 시작 마을 · 내 집 정적 검사 ' + passed + '개 전부 통과');
