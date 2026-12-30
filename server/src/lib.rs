//! 🌐 러스트 펫 GTP 웹 멀티플레이 서버 (v5.10.0)
//!
//!  Worker 는 길만 안내하고, 방마다 깨어나는 Durable Object 가 소켓을 붙든다. 규칙은 전부 `rules` 에 있다.
//!  말이 오갈 때만 깨어 있는 방식(Hibernation)이라 아무도 움직이지 않으면 무료 한도를 쓰지 않는다.
use rust_pet_rules::*;
use serde_json::{json, Value};
use std::cell::{Cell, RefCell};
use worker::*;

fn now() -> f64 { Date::now().as_millis() as f64 }

fn answer(body: Value, status: u16, origin: Option<&str>, ok: bool) -> Result<Response> {
    let r = Response::from_json(&body)?.with_status(status);
    let h = r.headers();
    h.set("access-control-allow-origin", match origin { Some(o) if ok && o != "null" => o, _ if ok => "*", _ => "null" })?;
    h.set("vary", "Origin")?;
    h.set("cache-control", "no-store")?;
    Ok(r)
}

/// 이어하기 번호 — POST /save {code?, data} · POST /load {code}. 번호는 주소에 남지 않게 본문으로만 받는다.
async fn keep(mut req: Request, env: &Env, load: bool) -> Result<(Value, u16)> {
    let no = |code: &str, status: u16| Ok((json!({"error": code}), status));
    let body = req.bytes().await?;
    if body.len() > save::MAX_SAVE { return no("too_big", 413); }
    let Ok(m) = serde_json::from_slice::<Value>(&body) else { return no("bad_json", 400) };
    let code = match m["code"].as_str() {
        Some(s) => match save::read_code(s) { Some(c) => c, None => return no("bad_code", 400) },
        None if load => return no("bad_code", 400),
        None => { let mut r = [0u8; 12]; getrandom::getrandom(&mut r).map_err(|e| Error::RustError(e.to_string()))?; save::code(r) }
    };
    let ask = json!({"new": m["code"].is_null(), "data": if load { Value::Null } else { save::clean(&m["data"], now()) }});
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_body(Some(ask.to_string().into()));
    let got: Value = env.durable_object("SAVE")?.get_by_name(&code)?.fetch_with_request(Request::new_with_init("https://save/", &init)?).await?.json().await?;
    if got.is_null() { return no("no_save", 404); }
    Ok((json!({"code": code, "data": got}), 200))
}

/// 번호 하나의 기록을 붙들고 있는 곳
#[durable_object]
pub struct SaveDO { state: State }
impl DurableObject for SaveDO {
    fn new(state: State, _env: Env) -> Self { SaveDO { state } }
    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let ask: Value = req.json().await?;
        let st = self.state.storage();
        let old = st.get::<String>("d").await.ok().flatten().and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or(Value::Null);
        let data = &ask["data"];
        // 불러오기거나, 만든 적 없는 번호로 저장하려는 경우
        if data.is_null() || (old.is_null() && ask["new"] != true) { return Response::from_json(&old); }
        let all = if old.is_null() { data.clone() } else { save::merge(&old, data) };
        if all != old { st.put("d", all.to_string()).await?; }
        Response::from_json(&all)
    }
}

/// /ws?room= 접속 · /count?room= 지금 몇 명 · /health 살아 있는지
#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let url = req.url()?;
    let origin = req.headers().get("origin")?;
    let extra = env.var("ALLOWED_ORIGINS").map(|v| v.to_string()).unwrap_or_default();
    let ok = origin_ok(origin.as_deref(), &extra);
    let room = norm_room(&url.query_pairs().find(|q| q.0 == "room").map(|q| q.1.into_owned()).unwrap_or_default());
    match url.path() {
        "/health" => answer(json!({"ok": true, "service": "rust-pet-gtp-multi", "version": env!("CARGO_PKG_VERSION"), "cap": CAP}), 200, origin.as_deref(), ok),
        "/count" => {
            let n: Value = env.durable_object("ROOM")?.get_by_name(&room)?.fetch_with_str("https://room/count").await?.json().await?;
            answer(json!({"room": room, "online": n, "cap": CAP}), 200, origin.as_deref(), ok)
        }
        "/save" | "/load" if !ok => answer(json!({"error": "origin_not_allowed"}), 403, origin.as_deref(), ok),
        p @ ("/save" | "/load") if req.method() == Method::Post => { let (v, s) = keep(req, &env, p == "/load").await?; answer(v, s, origin.as_deref(), ok) }
        "/ws" if !ok => answer(json!({"error": "origin_not_allowed"}), 403, origin.as_deref(), ok),
        "/ws" if req.headers().get("upgrade")?.is_none_or(|v| !v.eq_ignore_ascii_case("websocket")) => answer(json!({"error": "websocket only"}), 426, origin.as_deref(), ok),
        "/ws" => env.durable_object("ROOM")?.get_by_name(&room)?.fetch_with_request(req).await,
        _ => answer(json!({"error": "not found"}), 404, origin.as_deref(), ok),
    }
}

#[durable_object]
pub struct RoomDO { state: State, room: RefCell<Option<Room>>, armed: Cell<bool> }

/// 소켓에 붙여 둔 쪽지(접속자 카드 글자). 인사 전에는 비어 있다.
fn note(ws: &WebSocket) -> Value {
    ws.deserialize_attachment::<String>().ok().flatten().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null)
}
fn id_of(ws: &WebSocket) -> u32 { note(ws)["id"].as_u64().unwrap_or(0) as u32 }

impl RoomDO {
    /// 잠에서 깼으면 소켓 쪽지로 방을 되살리고, 방에 일을 시킨다.
    fn with<T>(&self, f: impl FnOnce(&mut Room) -> T) -> T {
        let mut r = self.room.borrow_mut();
        let room = r.get_or_insert_with(|| {
            let mut q = Room::new();
            for ws in self.state.get_websockets() { q.restore(&note(&ws), now()); }
            q
        });
        f(room)
    }
    fn send(&self, out: Out) {
        if out.is_empty() { return; }
        let all: Vec<(u32, WebSocket)> = self.state.get_websockets().into_iter().map(|w| (id_of(&w), w)).filter(|w| w.0 > 0).collect();
        for (to, m) in out {
            let s = m.to_string();
            for (id, ws) in &all {
                if match to { To::All => true, To::Others(i) => i != *id, To::One(i) => i == *id } { let _ = ws.send_with_str(&s); }
            }
        }
    }
    fn write(&self, ws: &WebSocket, id: u32) -> Result<()> {
        match self.with(|r| r.get(id).map(|p| p.card().to_string())) { Some(s) => ws.serialize_attachment(s), None => Ok(()) }
    }
    fn drop_player(&self, ws: &WebSocket) {
        let id = id_of(ws);
        if id == 0 { return; }
        // 잠든 사이 끊긴 소켓은 목록에 없을 수 있으니, 쪽지로 되살린 뒤 내보내야 남들이 소식을 듣는다
        let card = note(ws);
        let out = self.with(|r| { r.restore(&card, now()); r.leave(id, now()) });
        let _ = ws.serialize_attachment(String::new());
        self.send(out);
    }
    async fn arm(&self) {
        if !self.armed.replace(true) { let _ = self.state.storage().set_alarm(STALE_MS as i64).await; }
    }
}

impl DurableObject for RoomDO {
    fn new(state: State, _env: Env) -> Self { RoomDO { state, room: RefCell::new(None), armed: Cell::new(false) } }

    async fn fetch(&self, req: Request) -> Result<Response> {
        if req.path() == "/count" { return Response::from_json(&self.with(|r| r.len())); }
        // 인사도 안 하고 붙어만 있는 소켓이 쌓이지 않게
        if self.state.get_websockets().len() >= CAP * 2 { return Response::error("busy", 503); }
        let p = WebSocketPair::new()?;
        self.state.accept_web_socket(&p.server);
        self.arm().await;
        Response::from_websocket(p.client)
    }

    async fn websocket_message(&self, ws: WebSocket, m: WebSocketIncomingMessage) -> Result<()> {
        let id = id_of(&ws);
        let t = now();
        let s = match m {
            WebSocketIncomingMessage::Binary(b) => {
                if self.with(|r| r.world(id, b.len(), t)) {
                    for w in self.state.get_websockets() { let i = id_of(&w); if i > 0 && i != id { let _ = w.send_with_bytes(&b); } }
                }
                return Ok(());
            }
            WebSocketIncomingMessage::String(s) => s,
        };
        if s.len() > MAX_TEXT { let _ = ws.close(Some(1009), Some("too big")); return Ok(()); }
        let Ok(m) = serde_json::from_str::<Value>(&s) else { return Ok(()) };
        if id == 0 {
            if m["t"] != "hello" { return ws.send_with_str(json!({"t": "error", "code": "need_hello", "message": "먼저 hello 를 보내 주세요"}).to_string()); }
            match self.with(|r| r.hello(&m, t)) {
                Hello::Ok { id, out } => { self.write(&ws, id)?; self.send(out); }
                Hello::No(code, e) => { let _ = ws.send_with_str(e.to_string()); let _ = ws.close(Some(code), e["code"].as_str()); }
            }
            return Ok(());
        }
        let did = self.with(|r| r.message(id, &m, t));
        if did.note { self.write(&ws, id)?; }
        self.send(did.out);
        if did.bye { self.drop_player(&ws); let _ = ws.close(Some(1000), Some("bye")); }
        Ok(())
    }

    async fn websocket_close(&self, ws: WebSocket, _code: usize, _why: String, _clean: bool) -> Result<()> {
        self.drop_player(&ws);
        let _ = ws.close(Some(1000), Some("bye"));
        Ok(())
    }
    async fn websocket_error(&self, ws: WebSocket, _e: Error) -> Result<()> { self.drop_player(&ws); Ok(()) }

    /// 오래 조용한 사람과 인사 없이 붙어만 있는 소켓을 정리한다.
    async fn alarm(&self) -> Result<Response> {
        self.armed.set(false);
        let old = self.with(|r| r.stale(now()));
        for ws in self.state.get_websockets() {
            let id = id_of(&ws);
            if id == 0 || old.contains(&id) { self.drop_player(&ws); let _ = ws.close(Some(4002), Some("stale")); }
        }
        if !self.with(|r| r.is_empty()) { self.arm().await; }
        Response::empty()
    }
}
