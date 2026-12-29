// Rust Pet GTP v5.9.20 — 🌐 Cloudflare Worker + Durable Object (방 하나 = main)
//
//  bird-heaven 의 가벼운 DO WebSocket 허브(bird-heaven/server/src/lib.rs)를 그대로 본떴다:
//   · Worker 가 /ws 를 Durable Object 로 넘기고, DO 는 Hibernation WebSocket API
//     (state.acceptWebSocket · getWebSockets · serializeAttachment)로 소켓을 붙든다.
//   · 방 규칙(Room)은 src/room.js 하나 — 로컬 Node 릴레이와 똑같은 코드를 쓴다.
//   · /count 로 지금 몇 명 접속했는지 알려 준다(웹 배지용 · CORS 열림).
//
//  배포(한 번만, 저장소 루트에서):
//      cd server && npx wrangler deploy
//   → 나온 주소(예: wss://rust-pet-gtp-multi.<계정>.workers.dev/ws)를
//     web/site/index.html 의 window.MULTI_WS_URL 에 넣거나, 사이트의 🌐 패널 '서버 주소'에 붙여 넣는다.

import { Room, CAP, MAX_MSG_BYTES, STALE_MS, attachmentOf } from './room.js';
export { Room };

const PAGE_ORIGIN = 'https://rust-llm-pet-gtp.pages.dev';

/** 접속을 허락할 출처(Origin) — Pages 사이트·미리보기 도메인·로컬 시험·앱 WebView(null) 만. */
export function isAllowedOrigin(origin, env) {
  if (!origin) return true;           // 브라우저가 아닌 클라이언트(Node 시험)·오래된 WebView
  if (origin === 'null') return true; // Android WebView 의 file:// 페이지
  const extra = (env && env.ALLOWED_ORIGINS)
    ? String(env.ALLOWED_ORIGINS).split(',').map(function (s) { return s.trim(); }).filter(Boolean)
    : [];
  if (extra.indexOf(origin) >= 0) return true;
  if (origin === PAGE_ORIGIN) return true;
  if (/^https:\/\/[a-z0-9-]+\.rust-llm-pet-gtp\.pages\.dev$/.test(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (/^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) return true;
  return false;
}

export function corsHeaders(origin, env) {
  const ok = isAllowedOrigin(origin, env);
  return {
    'access-control-allow-origin': ok ? (origin && origin !== 'null' ? origin : '*') : 'null',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'vary': 'Origin',
    'cache-control': 'no-store'
  };
}

export function normRoom(v) {
  const r = String(v || 'main').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return r.slice(0, 16) || 'main';
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, headers || {})
  });
}

// ────────────────────────────────────────────────────────────────────────────
//  Durable Object — 방 하나(main)를 붙드는 소켓 허브
// ────────────────────────────────────────────────────────────────────────────
export class RoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.room = null;
    this.roomName = 'main';
  }

  /** 잠에서 깼으면 살아 있는 소켓 쪽지로 방을 되살린다(bird-heaven Isle::wake 와 같다). */
  roomOf() {
    if (this.room) return this.room;
    const r = new Room();
    const now = Date.now();
    const socks = this.state.getWebSockets();
    for (let i = 0; i < socks.length; i++) {
      let att = null;
      try { att = socks[i].deserializeAttachment(); } catch (e) { att = null; }
      if (att && att.id) r.restore(att, now);
    }
    this.room = r;
    return r;
  }

  socks() {
    const out = [];
    const list = this.state.getWebSockets();
    for (let i = 0; i < list.length; i++) {
      let att = null;
      try { att = list[i].deserializeAttachment(); } catch (e) { att = null; }
      out.push({ ws: list[i], att: att || null });
    }
    return out;
  }

  /** out 항목({to:'all'|'others'|번호, from, data})을 소켓들에 뿌린다. */
  dispatch(out) {
    if (!out || !out.length) return;
    const socks = this.socks();
    for (let k = 0; k < out.length; k++) {
      const e = out[k];
      const text = JSON.stringify(e.data);
      for (let i = 0; i < socks.length; i++) {
        const s = socks[i];
        if (!s.att || !s.att.id) continue;
        let hit = false;
        if (e.to === 'all') hit = true;
        else if (e.to === 'others') hit = s.att.id !== e.from;
        else if (typeof e.to === 'number') hit = s.att.id === e.to;
        if (!hit) continue;
        try { s.ws.send(text); } catch (err) { /* 끊긴 소켓은 close 이벤트가 처리한다 */ }
      }
    }
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) { /* ignore */ }
  }

  async armAlarm() {
    try {
      const cur = await this.state.storage.getAlarm();
      if (!cur) await this.state.storage.setAlarm(Date.now() + STALE_MS);
    } catch (e) { /* alarm 없는 로컬 시험 하네스 */ }
  }

  async fetch(req) {
    const url = new URL(req.url);
    this.roomName = normRoom(url.searchParams.get('room'));
    if (url.pathname === '/count') {
      const r = this.roomOf();
      return json({ room: this.roomName, online: r.count(), cap: CAP });
    }
    if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') {
      return json({ error: 'websocket only' }, 426);
    }
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    // Hibernation API — DO 가 잠들어도 소켓은 살아 있고, 메시지가 오면 깨어난다.
    this.state.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string') return;     // 이 프로토콜은 글자(JSON)만 쓴다
    if (message.length > MAX_MSG_BYTES) {
      try { ws.close(1009, 'too big'); } catch (e) {}
      return;
    }
    let m = null;
    try { m = JSON.parse(message); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;

    const room = this.roomOf();
    const now = Date.now();
    let att = null;
    try { att = ws.deserializeAttachment(); } catch (e) { att = null; }

    if (!att || !att.id) {
      // 첫 인사 전에는 hello 만 받는다.
      if (m.t !== 'hello') {
        this.send(ws, { t: 'error', code: 'need_hello', message: '먼저 hello 를 보내 주세요' });
        return;
      }
      const res = room.hello(m, now);
      if (!res.ok) {
        this.send(ws, { t: 'error', code: res.error, pilotId: res.pilotId, by: res.by || '', message: res.message || '' });
        try { ws.close(res.error === 'pilot_taken' ? 4003 : 4001, res.error); } catch (e) {}
        return;
      }
      ws.serializeAttachment(attachmentOf(res.player));
      this.send(ws, res.welcome);
      this.dispatch([res.join]);
      this.armAlarm();
      return;
    }

    const id = att.id;
    const r = room.message(id, m, now);
    if (m.t === 'chat' && room.has(id)) {
      // 나중에 들어온 사람도 마지막 한 마디를 볼 수 있게 쪽지에 적어 둔다(가끔이라 부담 없음).
      ws.serializeAttachment(attachmentOf(room.get(id)));
    }
    this.dispatch(r.out);
    if (r.close) {
      if (r.close.code === 1000 || r.close.code === 4000) room.leave(id);
      try { ws.close(r.close.code, r.close.reason); } catch (e) {}
    }
  }

  dropBySocket(ws) {
    let att = null;
    try { att = ws.deserializeAttachment(); } catch (e) { att = null; }
    if (!att || !att.id) return;
    const out = this.roomOf().leave(att.id);
    this.dispatch(out);
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this.dropBySocket(ws);
    try { ws.close(1000, 'bye'); } catch (e) {}
  }

  async webSocketError(ws, err) {
    this.dropBySocket(ws);
  }

  /** 오래 조용한 소켓 정리(bird-heaven 의 stale 과 같다 — 45초). */
  async alarm() {
    const room = this.roomOf();
    const now = Date.now();
    const dead = room.stale(now);
    if (dead.length) {
      const socks = this.socks();
      for (let k = 0; k < dead.length; k++) {
        const id = dead[k];
        const out = room.leave(id);
        this.dispatch(out);
        for (let i = 0; i < socks.length; i++) {
          if (socks[i].att && socks[i].att.id === id) {
            try { socks[i].ws.close(4002, 'stale'); } catch (e) {}
          }
        }
      }
    }
    if (room.count() > 0) {
      try { await this.state.storage.setAlarm(now + STALE_MS); } catch (e) {}
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
//  Worker — 라우팅 · CORS/Origin · /ws → DO
// ────────────────────────────────────────────────────────────────────────────
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origin = req.headers.get('origin');
    const cors = corsHeaders(origin, env);

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (url.pathname === '/health') {
      return json({ ok: true, service: 'rust-pet-gtp-multi', version: 1, cap: CAP }, 200, cors);
    }
    if (url.pathname === '/count') {
      const room = normRoom(url.searchParams.get('room'));
      const r = await env.ROOM.getByName(room).fetch('https://room.internal/count?room=' + encodeURIComponent(room));
      const body = await r.text();
      return new Response(body, { status: r.status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors) });
    }
    if (url.pathname === '/ws') {
      if (!isAllowedOrigin(origin, env)) {
        return json({ error: 'origin_not_allowed' }, 403, cors);
      }
      if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') {
        return json({ error: 'websocket only' }, 426, cors);
      }
      const room = normRoom(url.searchParams.get('room'));
      return env.ROOM.getByName(room).fetch(req);
    }
    return json({ error: 'not found' }, 404, cors);
  }
};
