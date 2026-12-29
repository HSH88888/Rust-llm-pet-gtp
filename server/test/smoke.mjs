// Rust Pet GTP v5.9.20 — 🌐 멀티플레이 서버 자체 시험 (외부 패키지 0개 · Node 22+)
//
//    node server/test/smoke.mjs
//
//  1) src/room.js 규칙 단위 시험 — 닉네임 다듬기 · 색 · 파일럿 중복 · 위치 속도 제한(≈14Hz) · 45초 정리 · 정원
//  2) src/worker.js 출처(Origin) 허용 규칙
//  3) local-server.mjs 릴레이에 **진짜 WebSocket 클라이언트 3명**이 동시에 붙어
//     접속(join) → 이동(state, 속도 제한) → 말(chat) → 몸짓(emote) → 기존 로봇 조종(possess) →
//     중복 조종 거절(pilot_taken) → 나감(leave) → 다시 조종 가능 까지 확인

import assert from 'node:assert/strict';
import http from 'node:http';
import { Room, STALE_MS, CAP, tidy, normColor, publicPlayer } from '../src/room.js';
import { isAllowedOrigin, normRoom } from '../src/worker.js';
import { createLocalServer } from '../local-server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('  ✓ ' + name); }
async function okAsync(name, fn) { await fn(); passed++; console.log('  ✓ ' + name); }

// ───────────────────────────────────────────── 단위 시험: Room 규칙
console.log('1) Room 규칙');
ok('tidy — 제어 문자·방향 문자를 지우고 길이를 자른다', () => {
  assert.equal(tidy('  반짝\u202e이\u0007봇  ', 12), '반짝이봇');
  assert.equal(tidy('가나다라마바사아자차카타파하', 12), '가나다라마바사아자차카타');
  assert.equal(tidy(null, 12), '');
});
ok('normColor — #rrggbb 만 받고 아니면 기본 노랑', () => {
  assert.equal(normColor('#4CC9F0'), '#4cc9f0');
  assert.equal(normColor('red'), '#ffc83d');
  assert.equal(normColor(undefined), '#ffc83d');
});
ok('hello — 새 로봇 입장 · 번호 1 · welcome/join', () => {
  const r = new Room();
  const res = r.hello({ name: '반짝이', color: '#ffc83d', mode: 'new', x: 3, z: 4 }, 1000);
  assert.equal(res.ok, true);
  assert.equal(res.id, 1);
  assert.equal(res.welcome.t, 'welcome');
  assert.equal(res.welcome.players.length, 1);
  assert.equal(res.welcome.players[0].name, '반짝이');
  assert.equal(res.welcome.players[0].mode, 'new');
  assert.equal(res.join.to, 'others');
  assert.equal(res.join.data.t, 'join');
  assert.equal(res.join.data.player.id, 1);
});
ok('hello — 기존 로봇 조종(possess) · 같은 로봇 두 번째는 pilot_taken', () => {
  const r = new Room();
  const a = r.hello({ name: '영희', color: '#ff6b9d', mode: 'possess', pilotId: 7, pilotName: '모모' }, 1000);
  assert.equal(a.ok, true);
  assert.equal(a.player.mode, 'possess');
  assert.equal(a.player.pilotId, 7);
  assert.equal(a.player.pilotName, '모모');
  const b = r.hello({ name: '철수', color: '#4cc9f0', mode: 'possess', pilotId: 7 }, 1001);
  assert.equal(b.ok, false);
  assert.equal(b.error, 'pilot_taken');
  assert.equal(b.by, '영희');
  assert.equal(b.message, '다른 유저 조종 중');
  // 다른 로봇은 괜찮다
  const c = r.hello({ name: '철수', color: '#4cc9f0', mode: 'possess', pilotId: 8 }, 1002);
  assert.equal(c.ok, true);
  assert.equal(c.id, 2);
  assert.equal(r.possessorOf(7), '영희');
  assert.equal(r.possessorOf(8), '철수');
});
ok('hello — 잘못된 pilotId · 정원(50) 초과', () => {
  const r = new Room();
  assert.equal(r.hello({ mode: 'possess', pilotId: -1 }, 0).error, 'bad_hello');
  for (let i = 0; i < CAP; i++) assert.equal(r.hello({ mode: 'new', name: '로봇' + i }, 0).ok, true);
  const full = r.hello({ mode: 'new' }, 0);
  assert.equal(full.ok, false);
  assert.equal(full.error, 'full');
});
ok('pose — 60ms 안에 몰아 보내면 버리고, 90ms 간격이면 그대로 전한다', () => {
  const r = new Room();
  const a = r.hello({ name: 'A', mode: 'new' }, 0).id;
  const b = r.hello({ name: 'B', mode: 'new' }, 0).id;
  let accepted = 0, last = null;
  for (let i = 0; i < 20; i++) {
    const out = r.message(a, { t: 'pose', x: i, y: 0, z: 0, yaw: 0, speed: 3 }, 1000).out;
    if (out.length) { accepted++; last = out[0]; }
  }
  assert.equal(accepted, 1, '20번 몰아 보내면 1번만');
  assert.equal(last.to, 'others');
  assert.equal(last.from, a);
  assert.equal(last.data.t, 'state');
  assert.equal(last.data.p.id, a);
  let n = 0;
  for (let i = 0; i < 5; i++) {
    const out = r.message(a, { t: 'pose', x: 10 + i, y: 0, z: -2, yaw: 0.5, speed: 4.5 }, 1100 + i * 90).out;
    if (out.length) { n++; assert.equal(out[0].data.p.x, 10 + i); }
  }
  assert.equal(n, 5);
  assert.equal(r.get(b).id, 2);
});
ok('chat — 다듬기 · 80자 제한 · 250ms 쿨다운 · 상태에 남는다', () => {
  const r = new Room();
  const a = r.hello({ name: 'A', mode: 'new' }, 0).id;
  r.hello({ name: 'B', mode: 'new' }, 0);
  const out = r.message(a, { t: 'chat', text: '  안녕!\u200b 같이 놀자  ' }, 1000).out;
  assert.equal(out.length, 1);
  assert.equal(out[0].data.t, 'chat');
  assert.equal(out[0].data.text, '안녕! 같이 놀자');
  assert.equal(out[0].data.name, 'A');
  assert.equal(out[0].data.chatAt, 1000);
  assert.equal(r.get(a).chat, '안녕! 같이 놀자');
  assert.equal(r.message(a, { t: 'chat', text: 'too fast' }, 1100).out.length, 0);
  const long = r.message(a, { t: 'chat', text: '가'.repeat(200) }, 2000).out;
  assert.equal(long[0].data.text.length, 80);
});
ok('emote — wave/jump 만 · 220ms 쿨다운', () => {
  const r = new Room();
  const a = r.hello({ name: 'A', mode: 'new' }, 0).id;
  r.hello({ name: 'B', mode: 'new' }, 0);
  const w = r.message(a, { t: 'emote', emote: 'wave' }, 1000).out;
  assert.equal(w.length, 1);
  assert.equal(w[0].data.emote, 'wave');
  assert.equal(r.message(a, { t: 'emote', emote: 'jump' }, 1100).out.length, 0);
  assert.equal(r.message(a, { t: 'emote', emote: 'dance' }, 1300).out.length, 0);
  assert.equal(r.message(a, { t: 'emote', emote: 'jump' }, 1300).out.length, 1);
});
ok('leave · stale(45초) · 깨어난 방 restore', () => {
  const r = new Room();
  const a = r.hello({ name: 'A', mode: 'possess', pilotId: 3, pilotName: '모모' }, 0);
  r.hello({ name: 'B', mode: 'new' }, 1000);
  assert.deepEqual(r.stale(STALE_MS + 1), [a.id]);
  assert.deepEqual(r.stale(STALE_MS + 500), [a.id]);   // B 는 1000 에 들어와 아직 조용하지 않다
  const out = r.leave(a.id);
  assert.equal(out[0].data.t, 'leave');
  assert.equal(out[0].data.id, a.id);
  assert.equal(out[0].data.mode, 'possess');
  assert.equal(out[0].data.pilotId, 3);
  // 잠에서 깬 방: 소켓 쪽지로 되살린다
  const r2 = new Room();
  r2.restore({ id: 4, name: '되살이', color: '#52d6a4', mode: 'possess', pilotId: 9, pilotName: '구름', chat: '안녕', chatAt: 5 }, 5000);
  assert.equal(r2.count(), 1);
  assert.equal(r2.get(4).mode, 'possess');
  assert.equal(r2.get(4).pilotId, 9);
  assert.equal(r2.get(4).chat, '안녕');
  assert.equal(r2.possessorOf(9), '되살이');
});
ok('junk — 이상한 메시지가 와도 방이 죽지 않는다', () => {
  const r = new Room();
  const a = r.hello({ name: 'A', mode: 'new' }, 0).id;
  for (const m of [null, 1, 'hello', {}, { t: 7 }, { t: 'pose', x: 'NaN', y: null }, { t: 'chat', text: {} }, { t: 'emote', emote: {} }, { t: 'nope' }]) {
    const out = r.message(a, m, 1000).out;
    assert.ok(Array.isArray(out));
  }
  assert.equal(r.count(), 1);
  assert.equal(r.message(99, { t: 'pose', x: 1 }, 1000).close.code, 4000);
});

// ───────────────────────────────────────────── 단위 시험: 출처 허용
console.log('2) Worker 출처(Origin) · 방 이름');
ok('Pages 사이트·미리보기·로컬·WebView(null) 만 허용', () => {
  assert.equal(isAllowedOrigin('https://rust-llm-pet-gtp.pages.dev', {}), true);
  assert.equal(isAllowedOrigin('https://abc123.rust-llm-pet-gtp.pages.dev', {}), true);
  assert.equal(isAllowedOrigin('http://localhost:8080', {}), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:9221', {}), true);
  assert.equal(isAllowedOrigin('null', {}), true);
  assert.equal(isAllowedOrigin(undefined, {}), true);
  assert.equal(isAllowedOrigin('https://evil.example', {}), false);
  assert.equal(isAllowedOrigin('https://rust-llm-pet-gtp.pages.dev.evil.example', {}), false);
  assert.equal(isAllowedOrigin('https://my-site.example', { ALLOWED_ORIGINS: 'https://my-site.example' }), true);
});
ok('normRoom — 소문자·허용 글자만, 빈 값은 main', () => {
  assert.equal(normRoom('Main'), 'main');
  assert.equal(normRoom('../../etc'), 'etc');
  assert.equal(normRoom(''), 'main');
  assert.equal(normRoom('room_1-2'), 'room_1-2');
});

// ───────────────────────────────────────────── 실제 소켓 시험
class Client {
  constructor(url) {
    this.msgs = [];
    this.waiters = [];
    this.closed = false;
    this.closeCode = null;
    this.ws = new WebSocket(url);
    this.ws.addEventListener('message', (ev) => {
      let m = null; try { m = JSON.parse(ev.data); } catch (e) { m = { raw: ev.data }; }
      this.msgs.push(m); this._flush();
    });
    this.ws.addEventListener('close', (ev) => { this.closed = true; this.closeCode = ev.code; this._flush(); });
    this.ws.addEventListener('error', () => {});
  }
  open() {
    return new Promise((res, rej) => {
      if (this.ws.readyState === 1) return res();
      this.ws.addEventListener('open', () => res(), { once: true });
      this.ws.addEventListener('error', () => rej(new Error('WebSocket 열기 실패')), { once: true });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  _flush() {
    for (const w of this.waiters.slice()) {
      const i = this.msgs.findIndex(w.pred);
      if (i >= 0) {
        const m = this.msgs.splice(i, 1)[0];
        this.waiters.splice(this.waiters.indexOf(w), 1);
        clearTimeout(w.timer);
        w.res(m);
      } else if (w.closedOk && this.closed) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        clearTimeout(w.timer);
        w.res(null);
      }
    }
  }
  wait(pred, label, timeout = 3000, closedOk = false) {
    return new Promise((res, rej) => {
      const w = { pred, res, closedOk, timer: setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        rej(new Error('기다리다 시간 초과: ' + (label || 'message') + ' · 받은 것: ' + JSON.stringify(this.msgs.slice(-4))));
      }, timeout) };
      this.waiters.push(w);
      this._flush();
    });
  }
  drain() { const a = this.msgs.slice(); this.msgs.length = 0; return a; }
  close(code) { try { this.ws.close(code || 1000); } catch (e) {} }
}

const relay = await createLocalServer({ port: 0 });
const URL0 = 'ws://127.0.0.1:' + relay.port + '/ws?room=test';
console.log('3) 실제 WebSocket 릴레이 — ' + URL0);

const A = new Client(URL0), B = new Client(URL0);
await Promise.all([A.open(), B.open()]);

let wA = null, wB = null;
await okAsync('A 접속 → welcome (번호 1 · 나 1명)', async () => {
  A.send({ t: 'hello', name: '반짝이', color: '#ffc83d', mode: 'new', x: 1, z: 2 });
  wA = await A.wait((m) => m.t === 'welcome', 'A welcome');
  assert.equal(wA.id, 1);
  assert.equal(wA.players.length, 1);
  assert.equal(wA.players[0].name, '반짝이');
});
await okAsync('B 접속 → B welcome 에 A 가 있고, A 는 join(B) 를 받는다', async () => {
  B.send({ t: 'hello', name: '느긋이', color: '#4cc9f0', mode: 'new' });
  wB = await B.wait((m) => m.t === 'welcome', 'B welcome');
  assert.equal(wB.id, 2);
  assert.equal(wB.players.length, 2);
  assert.deepEqual(wB.players.map((p) => p.name).sort(), ['느긋이', '반짝이'].sort());
  const join = await A.wait((m) => m.t === 'join' && m.player.id === 2, 'A join B');
  assert.equal(join.player.name, '느긋이');
  assert.equal(join.player.color, '#4cc9f0');
});
await okAsync('A 이동 — 몰아 보내면 ≈14Hz 로 줄고, 간격을 두면 그대로 B 에게 state 가 간다', async () => {
  B.drain();
  for (let i = 0; i < 20; i++) A.send({ t: 'pose', x: i, y: 0, z: 2, yaw: 0.1, speed: 3 });
  await sleep(220);
  const burst = B.drain().filter((m) => m.t === 'state' && m.p.id === 1);
  assert.ok(burst.length >= 1 && burst.length <= 3, 'burst states=' + burst.length);
  const seen = [];
  for (let i = 0; i < 5; i++) {
    A.send({ t: 'pose', x: 100 + i, y: 0, z: -3.5, yaw: 0.5, speed: 4.5 });
    await sleep(95);
  }
  await sleep(80);
  for (const m of B.drain()) if (m.t === 'state' && m.p.id === 1) seen.push(m.p);
  assert.ok(seen.length >= 4, 'spaced states=' + seen.length);
  assert.equal(seen[seen.length - 1].x, 104);
  assert.equal(seen[seen.length - 1].z, -3.5);
  assert.equal(seen[seen.length - 1].yaw, 0.5);
});
await okAsync('A 채팅 → B 가 text·name·chatAt 를 받는다', async () => {
  B.drain();
  A.send({ t: 'chat', text: '안녕! 같이 놀자' });
  const c = await B.wait((m) => m.t === 'chat' && m.id === 1, 'B chat');
  assert.equal(c.text, '안녕! 같이 놀자');
  assert.equal(c.name, '반짝이');
  assert.ok(c.chatAt > 0);
});
await okAsync('B 몸짓(wave) → A 가 emote 를 받는다', async () => {
  A.drain();
  B.send({ t: 'emote', emote: 'wave' });
  const e = await A.wait((m) => m.t === 'emote' && m.id === 2, 'A emote');
  assert.equal(e.emote, 'wave');
  assert.ok(e.at > 0);
});
await okAsync('A 핑 → pong', async () => {
  A.drain();
  A.send({ t: 'ping' });
  const p = await A.wait((m) => m.t === 'pong', 'A pong');
  assert.ok(p.at > 0);
});

let wC = null;
const C = new Client(URL0);
await C.open();
await okAsync('C 가 기존 로봇 5(모모) 조종으로 입장 → A·B 가 possess join 을 받는다', async () => {
  A.drain(); B.drain();
  C.send({ t: 'hello', name: '조종러', color: '#ff6b9d', mode: 'possess', pilotId: 5, pilotName: '모모' });
  wC = await C.wait((m) => m.t === 'welcome', 'C welcome');
  assert.equal(wC.id, 3);
  assert.equal(wC.players.find((p) => p.id === 3).mode, 'possess');
  assert.equal(wC.players.find((p) => p.id === 3).pilotId, 5);
  assert.equal(wC.players.find((p) => p.id === 3).pilotName, '모모');
  const ja = await A.wait((m) => m.t === 'join' && m.player.id === 3, 'A join C');
  assert.equal(ja.player.mode, 'possess');
  assert.equal(ja.player.pilotId, 5);
  const jb = await B.wait((m) => m.t === 'join' && m.player.id === 3, 'B join C');
  assert.equal(jb.player.pilotId, 5);
});
await okAsync('D 가 같은 로봇 5 를 조종하려 하면 pilot_taken(다른 유저 조종 중) · 소켓 닫힘 4003', async () => {
  const D = new Client(URL0);
  await D.open();
  D.send({ t: 'hello', name: '늦둥이', color: '#52d6a4', mode: 'possess', pilotId: 5 });
  const err = await D.wait((m) => m.t === 'error', 'D error');
  assert.equal(err.code, 'pilot_taken');
  assert.equal(err.pilotId, 5);
  assert.equal(err.by, '조종러');
  assert.equal(err.message, '다른 유저 조종 중');
  await D.wait(() => false, 'D close', 1500, true);
  assert.equal(D.closed, true);
  assert.equal(D.closeCode, 4003);
  const joined = A.drain().filter((m) => m.t === 'join' && m.player.name === '늦둥이');
  assert.equal(joined.length, 0, '거절된 사람은 join 으로 퍼지지 않는다');
});
await okAsync('C 가 조종 중 이동·채팅 → A 가 받는다', async () => {
  A.drain();
  C.send({ t: 'pose', x: 33, y: 0, z: 44, yaw: 1, speed: 3 });
  const st = await A.wait((m) => m.t === 'state' && m.p.id === 3, 'A state C');
  assert.equal(st.p.x, 33);
  C.send({ t: 'chat', text: '모모 조종 중!' });
  const ch = await A.wait((m) => m.t === 'chat' && m.id === 3, 'A chat C');
  assert.equal(ch.text, '모모 조종 중!');
});
await okAsync('B 나감 → A·C 가 leave(2) 를 받는다', async () => {
  A.drain(); C.drain();
  B.close();
  const la = await A.wait((m) => m.t === 'leave' && m.id === 2, 'A leave B');
  assert.equal(la.mode, 'new');
  const lc = await C.wait((m) => m.t === 'leave' && m.id === 2, 'C leave B');
  assert.equal(lc.id, 2);
});
await okAsync('C 나감 → 조종하던 로봇이 풀리고(leave mode=possess pilotId=5) D2 가 다시 조종할 수 있다', async () => {
  A.drain();
  C.close();
  const lc = await A.wait((m) => m.t === 'leave' && m.id === 3, 'A leave C');
  assert.equal(lc.mode, 'possess');
  assert.equal(lc.pilotId, 5);
  const E = new Client(URL0);
  await E.open();
  E.send({ t: 'hello', name: '새조종러', color: '#9b7bff', mode: 'possess', pilotId: 5, pilotName: '모모' });
  const wE = await E.wait((m) => m.t === 'welcome', 'E welcome');
  assert.equal(wE.id, 2, '빈 번호(2)를 다시 쓴다');
  assert.equal(wE.players.length, 2);
  const j = await A.wait((m) => m.t === 'join' && m.player.id === 2, 'A join E');
  assert.equal(j.player.pilotId, 5);
  E.close();
});
await okAsync('/count · /health · CORS 머리글', async () => {
  await sleep(120);
  const countRes = await fetch('http://127.0.0.1:' + relay.port + '/count?room=test', { headers: { Origin: 'https://rust-llm-pet-gtp.pages.dev' } });
  const count = await countRes.json();
  assert.equal(count.online, 1, 'A 만 남았다');
  assert.equal(count.room, 'test');
  assert.equal(countRes.headers.get('access-control-allow-origin'), 'https://rust-llm-pet-gtp.pages.dev');
  const health = await fetch('http://127.0.0.1:' + relay.port + '/health');
  assert.equal((await health.json()).ok, true);
});
await okAsync('잘못된 출처의 업그레이드는 403 (출처 제한 릴레이)', async () => {
  const strict = await createLocalServer({ port: 0, allowedOrigins: ['https://rust-llm-pet-gtp.pages.dev'] });
  const ask = (origin) => new Promise((res) => {
    const req = http.request({ host: '127.0.0.1', port: strict.port, path: '/ws', headers: {
      Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': Buffer.from('1234567890123456').toString('base64'),
      'Sec-WebSocket-Version': '13', Origin: origin } });
    req.on('upgrade', (r, sock) => { sock.destroy(); res(101); });
    req.on('response', (r) => { r.resume(); res(r.statusCode); });
    req.on('error', () => res(0));
    req.end();
  });
  assert.equal(await ask('https://evil.example'), 403);
  assert.equal(await ask('https://rust-llm-pet-gtp.pages.dev'), 101);
  await strict.close();
});

A.close();
await relay.close();
console.log('\n✅ 멀티플레이 서버 시험 ' + passed + '개 전부 통과');
process.exit(0);
