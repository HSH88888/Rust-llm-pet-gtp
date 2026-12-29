// Rust Pet GTP v5.9.20 — 🌐 웹 멀티플레이 방 하나의 규칙 (외부 의존성 0)
//
//  bird-heaven 의 `net` 크레이트(방 하나의 규칙을 서버와 앱이 같이 쓰는 방식)를 그대로 옮겼다.
//  Cloudflare Durable Object(`worker.js`)와 로컬 Node 릴레이(`local-server.mjs`)가
//  이 파일 하나만 같이 쓴다 — 전선 위의 말은 모두 JSON 글자다.
//
//  접속자 한 명 = 로봇 한 기:
//    mode: "new"     — 닉네임·색으로 새 로봇을 만들어 마을에 세운다
//    mode: "possess" — 마을의 기존 AI 로봇(pilotId = pets 배열 번호)을 빌려 타 조종한다
//  같은 로봇을 두 사람이 동시에 조종할 수 없다(뒤에 온 사람에게 pilot_taken).
//  위치·말·표정은 전달만 하고 어디에도 저장하지 않는다(bird-heaven 과 같다).

export const CAP = 50;          // 한 방 최대 인원
export const ID_MAX = 250;      // 접속자 번호(1..250)
export const MAX_MSG_BYTES = 1024;
export const NAME_MAX = 12;     // 닉네임 글자 수
export const CHAT_MAX = 80;     // 한 마디 글자 수
export const POSE_MIN_MS = 60;  // 위치 소식 최소 간격(≈16Hz 상한 · 앱은 12Hz 로 보낸다)
export const CHAT_MIN_MS = 250;
export const EMOTE_MIN_MS = 220;
export const STALE_MS = 45000;  // 이만큼 조용하면 자리에서 내린다
export const DEFAULT_COLOR = '#ffc83d';
const EMOTES = { wave: 1, jump: 1 };
const HEX = /^#[0-9a-fA-F]{6}$/;

/** 제어 글자·눈에 안 보이는 방향 글자를 빼고 길이를 줄인다(bird-heaven `tidy` 와 같은 규칙). */
export function tidy(s, max) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .trim()
    .slice(0, max);
}
export function normColor(c) {
  return (typeof c === 'string' && HEX.test(c)) ? c.toLowerCase() : DEFAULT_COLOR;
}
export function normPilotId(v) {
  const n = Number(v);
  return (Number.isInteger(n) && n >= 0 && n <= 999) ? n : -1;
}
function num(v, lo, hi, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, n));
}

/** 접속자 한 명의 공개 모습 — 접속(join)·명단(welcome)에 들어간다. */
export function publicPlayer(p) {
  return {
    id: p.id, name: p.name, color: p.color, mode: p.mode,
    pilotId: p.pilotId, pilotName: p.pilotName || '',
    x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed,
    emote: p.emote || '', emoteAt: p.emoteAt || 0,
    chat: p.chat || '', chatAt: p.chatAt || 0
  };
}

/** 소켓에 붙여 두는 쪽지(잠든 DO 가 깨어났을 때 사람들을 되살린다). */
export function attachmentOf(p) {
  return {
    id: p.id, name: p.name, color: p.color, mode: p.mode, pilotId: p.pilotId,
    pilotName: p.pilotName || '', chat: p.chat || '', chatAt: p.chatAt || 0
  };
}

export class Room {
  constructor() {
    this.players = new Map();   // id -> player
  }
  count() { return this.players.size; }
  has(id) { return this.players.has(id); }
  get(id) { return this.players.get(id) || null; }
  list() {
    const out = [];
    for (const p of this.players.values()) out.push(publicPlayer(p));
    return out;
  }
  /** 잠에서 깬 방에 아직 살아 있는 소켓의 쪽지로 사람을 되살린다. */
  restore(att, now) {
    if (!att || !att.id || this.players.has(att.id)) return;
    const mode = att.mode === 'possess' ? 'possess' : 'new';
    this.players.set(att.id, {
      id: att.id, name: tidy(att.name, NAME_MAX) || '로봇', color: normColor(att.color),
      mode, pilotId: mode === 'possess' ? normPilotId(att.pilotId) : -1, pilotName: tidy(att.pilotName, NAME_MAX),
      x: 0, y: 0, z: 0, yaw: 0, speed: 0, emote: '', emoteAt: 0,
      chat: att.chat || '', chatAt: Number(att.chatAt) || 0,
      seen: now, poseAt: -1e9, chatAtMsg: -1e9, emoteAtMsg: -1e9
    });
  }
  /** 기존 로봇을 이미 누군가 조종 중인가 — 그 사람의 이름을 돌려준다(없으면 ''). */
  possessorOf(pilotId) {
    for (const p of this.players.values()) {
      if (p.mode === 'possess' && p.pilotId === pilotId) return p.name;
    }
    return '';
  }

  /**
   * 첫 인사(hello). 성공하면 {ok:true, id, player, welcome, join}, 아니면 {ok:false, error, ...}.
   *  · welcome 은 새 소켓에게만, join 은 다른 사람들에게 보낸다.
   */
  hello(m, now) {
    if (!m || typeof m !== 'object') return { ok: false, error: 'bad_hello' };
    const mode = m.mode === 'possess' ? 'possess' : 'new';
    let pilotId = -1, pilotName = '';
    if (mode === 'possess') {
      pilotId = normPilotId(m.pilotId);
      if (pilotId < 0) return { ok: false, error: 'bad_hello', message: '조종할 로봇 번호가 없어요' };
      const takenBy = this.possessorOf(pilotId);
      if (takenBy) return { ok: false, error: 'pilot_taken', pilotId, by: takenBy, message: '다른 유저 조종 중' };
      pilotName = tidy(m.pilotName, NAME_MAX);
    }
    if (this.players.size >= CAP) return { ok: false, error: 'full', message: '방이 가득 찼어요' };
    let id = 0;
    for (let i = 1; i <= ID_MAX; i++) { if (!this.players.has(i)) { id = i; break; } }
    if (!id) return { ok: false, error: 'full', message: '방이 가득 찼어요' };
    const p = {
      id, name: tidy(m.name, NAME_MAX) || '로봇', color: normColor(m.color), mode,
      pilotId, pilotName,
      x: num(m.x, -1e5, 1e5, 0), y: num(m.y, -1e5, 1e5, 0), z: num(m.z, -1e5, 1e5, 0),
      yaw: num(m.yaw, -10, 10, 0), speed: 0, emote: '', emoteAt: 0, chat: '', chatAt: 0,
      seen: now, poseAt: -1e9, chatAtMsg: -1e9, emoteAtMsg: -1e9
    };
    this.players.set(id, p);
    return {
      ok: true, id, player: p,
      welcome: { t: 'welcome', id, players: this.list(), now },
      join: { to: 'others', from: id, data: { t: 'join', player: publicPlayer(p), at: now } }
    };
  }

  leave(id) {
    const p = this.players.get(id);
    if (!p) return [];
    this.players.delete(id);
    return [{ to: 'others', from: id, data: { t: 'leave', id, mode: p.mode, pilotId: p.pilotId, at: Date.now() } }];
  }

  /** 오래 조용한 접속자 번호들 */
  stale(now) {
    const out = [];
    for (const p of this.players.values()) if (now - p.seen > STALE_MS) out.push(p.id);
    return out;
  }

  /**
   * 접속 뒤의 말. `{out, close}` 를 돌려준다.
   *  out: {to:'all'|'others'|id, from?:id, data:object}
   *  close: null 이거나 {code, reason} — 소켓을 닫아야 할 때
   */
  message(id, m, now) {
    const p = this.players.get(id);
    if (!p) return { out: [], close: { code: 4000, reason: 'not joined' } };
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return { out: [], close: null };
    p.seen = now;
    switch (m.t) {
      case 'ping':
        return { out: [{ to: id, data: { t: 'pong', at: now } }], close: null };
      case 'pose': {
        if (now - p.poseAt < POSE_MIN_MS) return { out: [], close: null };
        p.poseAt = now;
        p.x = num(m.x, -1e5, 1e5, p.x);
        p.y = num(m.y, -1e5, 1e5, p.y);
        p.z = num(m.z, -1e5, 1e5, p.z);
        p.yaw = num(m.yaw, -10, 10, p.yaw);
        p.speed = num(m.speed, 0, 30, 0);
        return {
          out: [{ to: 'others', from: id, data: { t: 'state', p: {
            id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
            yaw: +p.yaw.toFixed(3), speed: +p.speed.toFixed(2)
          } } }],
          close: null
        };
      }
      case 'chat': {
        const text = tidy(m.text, CHAT_MAX);
        if (!text || now - p.chatAtMsg < CHAT_MIN_MS) return { out: [], close: null };
        p.chatAtMsg = now;
        p.chat = text; p.chatAt = now;
        return {
          out: [{ to: 'others', from: id, data: { t: 'chat', id, name: p.name, text, chatAt: now } }],
          close: null
        };
      }
      case 'emote': {
        const e = String(m.emote || '');
        if (!EMOTES[e] || now - p.emoteAtMsg < EMOTE_MIN_MS) return { out: [], close: null };
        p.emoteAtMsg = now;
        p.emote = e; p.emoteAt = now;
        return { out: [{ to: 'others', from: id, data: { t: 'emote', id, emote: e, at: now } }], close: null };
      }
      case 'bye':
        return { out: [], close: { code: 1000, reason: 'bye' } };
      default:
        return { out: [], close: null };
    }
  }
}
