// Rust Pet GTP v5.9.20 — 🌐 로컬 Node 멀티플레이 릴레이 (외부 패키지 0개)
//
//  Cloudflare Worker + Durable Object(`src/worker.js`)와 **똑같은 규칙**(`src/room.js`)을
//  이 컴퓨터에서 그대로 돌려 본다. 웹사이트를 로컬에서 시험하거나 Playwright 검사에 쓴다.
//
//    node server/local-server.mjs            → ws://127.0.0.1:8787/ws
//    node server/local-server.mjs --port 9220 --room main
//
//  지원: GET /ws?room=main (WebSocket) · GET /count?room=main · GET /health · OPTIONS(CORS)
//  RFC 6455 의 최소 구현 — 글자 프레임·핑/퐁·닫기만 다룬다.

import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Room, CAP, MAX_MSG_BYTES, STALE_MS, attachmentOf } from './src/room.js';
import { normRoom, isAllowedOrigin } from './src/worker.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function sendFrame(socket, opcode, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload || ''), 'utf8');
  const len = body.length;
  let head;
  if (len < 126) {
    head = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2);
  }
  try { socket.write(Buffer.concat([head, body])); } catch (e) { /* ignore */ }
}
function sendClose(socket, code, reason) {
  const r = Buffer.from(String(reason || ''), 'utf8').subarray(0, 120);
  const b = Buffer.alloc(2 + r.length);
  b.writeUInt16BE(code || 1000, 0);
  r.copy(b, 2);
  sendFrame(socket, 0x8, b);
  try { socket.end(); } catch (e) {}
}

/**
 * 로컬 릴레이를 연다. `port: 0` 이면 빈 포트를 골라 실제 번호를 돌려준다.
 * @returns {Promise<{port:number, close:()=>Promise<void>, server: import('node:http').Server, rooms: Map<string, any>}>}
 */
export function createLocalServer(opts = {}) {
  const port = opts.port === undefined ? 8787 : opts.port;
  const host = opts.host || '127.0.0.1';
  const allowedOrigins = opts.allowedOrigins || null;   // null 이면 로컬 시험이니 모두 허용
  const staleMs = opts.staleMs || STALE_MS;
  const rooms = new Map();

  function getRoom(name) {
    if (!rooms.has(name)) rooms.set(name, { name, room: new Room(), conns: new Map() });
    return rooms.get(name);
  }
  function dispatch(g, out) {
    if (!out || !out.length) return;
    for (let k = 0; k < out.length; k++) {
      const e = out[k];
      const text = JSON.stringify(e.data);
      for (const conn of g.conns.values()) {
        if (e.to === 'all') { /* everyone */ }
        else if (e.to === 'others') { if (conn.id === e.from) continue; }
        else if (conn.id !== e.to) continue;
        sendFrame(conn.socket, 0x1, text);
      }
    }
  }
  function dropConn(g, conn, code, reason) {
    if (conn.id) {
      if (g.conns.get(conn.id) === conn) {
        g.conns.delete(conn.id);
        dispatch(g, g.room.leave(conn.id));
      }
    } else {
      for (const [k, v] of g.conns) if (v === conn) g.conns.delete(k);
    }
    if (code) sendClose(conn.socket, code, reason || '');
  }

  function onWsConnection(req, socket, roomName, origin) {
    if (allowedOrigins && !isAllowedOrigin(origin, { ALLOWED_ORIGINS: allowedOrigins.join(',') })) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    socket.setNoDelay(true);
    const g = getRoom(roomName);
    const conn = { socket, id: 0, name: '', buf: Buffer.alloc(0), frag: null, alive: true };
    g.conns.set('c' + Math.random().toString(36).slice(2), conn);   // hello 전 임시 자리
    let tempKey = null;
    for (const [k, v] of g.conns) if (v === conn) tempKey = k;

    function handleText(text) {
      if (Buffer.byteLength(text) > MAX_MSG_BYTES) { dropConn(g, conn, 1009, 'too big'); return; }
      let m; try { m = JSON.parse(text); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      const now = Date.now();
      if (!conn.id) {
        if (m.t !== 'hello') { sendFrame(socket, 0x1, JSON.stringify({ t: 'error', code: 'need_hello' })); return; }
        const res = g.room.hello(m, now);
        if (!res.ok) {
          sendFrame(socket, 0x1, JSON.stringify({ t: 'error', code: res.error, pilotId: res.pilotId, by: res.by || '', message: res.message || '' }));
          dropConn(g, conn, res.error === 'pilot_taken' ? 4003 : 4001, res.error);
          return;
        }
        conn.id = res.id; conn.name = res.player.name;
        g.conns.delete(tempKey);
        g.conns.set(res.id, conn);
        sendFrame(socket, 0x1, JSON.stringify(res.welcome));
        dispatch(g, [res.join]);
        return;
      }
      const r = g.room.message(conn.id, m, now);
      dispatch(g, r.out);
      if (r.close) {
        if (r.close.code === 1000 || r.close.code === 4000) {
          if (g.conns.get(conn.id) === conn) {
            g.conns.delete(conn.id);
            dispatch(g, g.room.leave(conn.id));
          }
        }
        sendClose(socket, r.close.code, r.close.reason);
      }
    }

    socket.on('data', (chunk) => {
      conn.buf = Buffer.concat([conn.buf, chunk]);
      for (;;) {
        const b = conn.buf;
        if (b.length < 2) return;
        const b0 = b[0], b1 = b[1];
        const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
        let mask = null;
        if (masked) { if (b.length < off + 4) return; mask = b.subarray(off, off + 4); off += 4; }
        if (b.length < off + len) return;
        let payload = Buffer.from(b.subarray(off, off + len));
        conn.buf = b.subarray(off + len);
        if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        if (opcode === 0x8) {           // close
          conn.alive = false;
          dropConn(g, conn, 0);
          try { socket.end(); } catch (e) {}
          return;
        } else if (opcode === 0x9) {    // ping
          sendFrame(socket, 0xA, payload);
        } else if (opcode === 0xA) {    // pong
          /* ignore */
        } else if (opcode === 0x1 || opcode === 0x0) {
          if (opcode === 0x1) conn.frag = payload;
          else conn.frag = conn.frag ? Buffer.concat([conn.frag, payload]) : payload;
          if (fin) {
            const text = conn.frag.toString('utf8');
            conn.frag = null;
            handleText(text);
          }
        }
      }
    });
    socket.on('close', () => { dropConn(g, conn, 0); });
    socket.on('error', () => { dropConn(g, conn, 0); try { socket.destroy(); } catch (e) {} });
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const origin = req.headers.origin || '';
    const cors = {
      'access-control-allow-origin': origin || '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'cache-control': 'no-store'
    };
    const json = (obj, status) => { res.writeHead(status || 200, Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors)); res.end(JSON.stringify(obj)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    if (url.pathname === '/health') return json({ ok: true, service: 'rust-pet-gtp-multi-local', cap: CAP });
    if (url.pathname === '/count') {
      const g = getRoom(normRoom(url.searchParams.get('room')));
      return json({ room: g.name, online: g.room.count(), cap: CAP });
    }
    json({ error: 'not found' }, 404);
  });

  // WebSocket 업그레이드 — /ws?room=…
  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws') { socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
    onWsConnection(req, socket, normRoom(url.searchParams.get('room')), req.headers.origin || '');
  });

  // 오래 조용한 소켓 정리(Durable Object 의 alarm 과 같은 일).
  const timer = setInterval(() => {
    const now = Date.now();
    for (const g of rooms.values()) {
      const dead = g.room.stale(now);
      for (const id of dead) {
        const conn = g.conns.get(id);
        if (conn) { g.conns.delete(id); dispatch(g, g.room.leave(id)); sendClose(conn.socket, 4002, 'stale'); }
        else g.room.leave(id);
      }
    }
  }, Math.max(1000, Math.min(5000, staleMs)));
  timer.unref && timer.unref();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const actual = server.address().port;
      resolve({
        port: actual, server, rooms,
        close: () => new Promise((r) => {
          clearInterval(timer);
          for (const g of rooms.values()) for (const c of g.conns.values()) { try { c.socket.destroy(); } catch (e) {} }
          server.close(() => r());
        })
      });
    });
  });
}

// 직접 실행: node server/local-server.mjs [--port 8787]
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  let port = 8787;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) port = Number(args[i + 1]);
  }
  createLocalServer({ port }).then((s) => {
    console.log('🌐 Rust Pet GTP 멀티 릴레이 — ws://127.0.0.1:' + s.port + '/ws  (Ctrl+C 로 종료)');
  }).catch((e) => { console.error('relay failed:', e.message); process.exit(1); });
}
