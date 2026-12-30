// 🌐 멀티 서버 접속 시험 (v5.10.0) — 진짜 서버에 WebSocket 으로 붙어 본다. (방 규칙 자체는 rules 의 cargo test)
//    npx wrangler@4 dev --port 8787   를 켜 두고
//    node server/test/smoke.mjs [http://127.0.0.1:8787]
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://127.0.0.1:8787';
const room = 'test-' + Math.random().toString(36).slice(2, 8);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log('  ✓ ' + name); };
async function join(hello) {
  const ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws?room=' + room);
  ws.binaryType = 'arraybuffer';
  const c = { ws, got: [], bin: [], code: 0, send: (o) => ws.send(JSON.stringify(o)) };
  ws.onmessage = (e) => (typeof e.data === 'string' ? c.got.push(JSON.parse(e.data)) : c.bin.push(new Uint8Array(e.data)));
  ws.onclose = (e) => { c.code = e.code; };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  if (hello) c.send({ t: 'hello', ...hello });
  c.wait = async (t, f = () => true) => {
    for (let i = 0; i < 150; i++) { const m = c.got.find((m) => m.t === t && f(m)); if (m) return m; await sleep(20); }
    throw new Error(t + ' 소식이 오지 않음: ' + JSON.stringify(c.got));
  };
  return c;
}
let a, b, c;
await ok('health · count', async () => {
  assert.equal((await (await fetch(base + '/health')).json()).ok, true);
  assert.equal((await (await fetch(base + '/count?room=' + room)).json()).online, 0);
});
await ok('일반 요청 426 · 없는 길 404', async () => {
  assert.equal((await fetch(base + '/ws')).status, 426);
  assert.equal((await fetch(base + '/x')).status, 404);
});
await ok('A 입장, B 입장 — 서로를 알고 A 가 마을지기가 된다', async () => {
  a = await join({ name: '가나', color: '#4cc9f0', mode: 'new', x: 1, z: 2, lv: 3 });
  const w = await a.wait('welcome');
  assert.equal(w.players.length, 1); assert.equal(w.host, 0);
  b = await join({ name: '다라', mode: 'possess', pilotId: 5, pilotName: '모모' });
  const x = await b.wait('welcome');
  assert.deepEqual(x.players.map((p) => [p.name, p.lv]), [['가나', 3], ['다라', 1]]);
  assert.equal(x.host, w.id);
  assert.equal((await a.wait('join')).player.pilotName, '모모');
  assert.equal((await a.wait('host')).id, w.id);
});
await ok('걷기 · 말 · 손 흔들기 · 레벨이 전해진다', async () => {
  a.send({ t: 'pose', x: 9, y: 0, z: 8, yaw: 1, speed: 2 });
  assert.equal((await b.wait('state')).p.x, 9);
  a.send({ t: 'chat', text: '안녕하세요' });
  assert.equal((await b.wait('chat')).text, '안녕하세요');
  b.send({ t: 'emote', emote: 'wave' }); await a.wait('emote');
  a.send({ t: 'level', lv: 4 }); assert.equal((await b.wait('level')).lv, 4);
});
await ok('마을 소식은 마을지기 것만 전해진다', async () => {
  a.ws.send(new Uint8Array(10240).fill(7)); b.ws.send(new Uint8Array(10));
  await sleep(500);
  assert.equal(b.bin.length, 1); assert.equal(b.bin[0].length, 10240); assert.equal(b.bin[0][99], 7);
  assert.equal(a.bin.length, 0);
});
await ok('같은 로봇은 한 명만 조종한다(4003)', async () => {
  const d = await join({ mode: 'possess', pilotId: 5 });
  assert.equal((await d.wait('error')).by, '다라');
  await sleep(300); assert.equal(d.code, 4003);
});
await ok('마을지기가 조용하면 다른 사람이 이어받는다', async () => {
  await sleep(6200); b.send({ t: 'ping' });
  const me = (await b.wait('welcome')).id;
  await a.wait('host', (m) => m.id === me);
});
await ok('이상한 말에도 방이 멀쩡하고, 너무 긴 말은 끊는다', async () => {
  c = await join({ name: '<b>x</b>' });
  c.ws.send('{{{'); c.ws.send('null'); c.ws.send('[1,2]'); c.send({ t: 'ping' }); await c.wait('pong');
  c.ws.send('x'.repeat(5000)); await sleep(400); assert.equal(c.code, 1009);
});
await ok('나가면 모두 알고, 조종하던 로봇이 풀린다', async () => {
  b.ws.close(); await a.wait('leave', (m) => m.pilotId === 5);
  const e = await join({ mode: 'possess', pilotId: 5 }); await e.wait('welcome');
  assert.equal((await (await fetch(base + '/count?room=' + room)).json()).online, 2);
  e.ws.close(); a.ws.close(); await sleep(400);
  assert.equal((await (await fetch(base + '/count?room=' + room)).json()).online, 0);
});
const post = async (path, body) => { const r = await fetch(base + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }); return [r.status, await r.json()]; };
await ok('이어하기 번호 — 만들고, 다른 기기에서 불러오고, 더 키운 쪽으로 합친다', async () => {
  const data = (xp, tier) => ({ robots: [{ kind: 'custom', name: '별봇', colorIdx: 1 }], grow: { 'my:별봇:1': { xp, day: '2026-12-30' } }, house: { tier, coins: 5 }, resume: { robot: { kind: 'custom', name: '별봇', colorIdx: 1 }, x: 3, z: 4, at: 5, village: 'haesol' } });
  const [s, v] = await post('/save', { data: data(100, 2) });
  assert.equal(s, 200); assert.match(v.code, /^[2-9A-HJ-NP-Z]{12}$/);
  const nice = v.code.toLowerCase().replace(/(.{4})(?=.)/g, '$1-');
  const [, w] = await post('/load', { code: nice }); assert.deepEqual(w.data, v.data);
  const [, u] = await post('/save', { code: nice, data: data(40, 1) });
  assert.equal(u.data.grow['my:별봇:1'].xp, 100); assert.equal(u.data.house.tier, 2);
  assert.notEqual((await post('/save', { data: data(1, 1) }))[1].code, v.code);
});
await ok('없는 번호 404 · 이상한 요청은 거절', async () => {
  assert.equal((await post('/load', { code: 'AAAABBBBCCCC' }))[0], 404);
  assert.equal((await post('/save', { code: 'AAAABBBBCCCC', data: {} }))[0], 404);
  assert.equal((await post('/load', {}))[0], 400);
  assert.equal((await post('/save', '{{{'))[0], 400);
  assert.equal((await post('/save', 'x'.repeat(20000)))[0], 413);
  assert.equal((await fetch(base + '/save', { method: 'POST', headers: { origin: 'https://evil.com' }, body: '{}' })).status, 403);
});
console.log('\n✅ 접속 시험 ' + n + '개 통과');
process.exit(0);
