//! 🌐 웹 멀티플레이 방 하나의 규칙 (v5.10.0) — 서버(Durable Object)는 소켓만 붙들고 판단은 모두 여기서 한다.
//!
//!  접속자 한 명 = 로봇 한 기. `new` 는 새 로봇, `possess` 는 마을 AI 로봇(번호)을 빌려 조종한다.
//!  둘 이상 모이면 한 사람(마을지기)의 화면이 AI 로봇 400마리의 자리를 모두에게 알려 같은 마을을 보게 한다.
//!  위치·말·표정은 전달만 하고 어디에도 저장하지 않는다.
use serde_json::{json, Value};

pub mod save;

pub const CAP: usize = 50;
pub const ID_MAX: u32 = 250;
/// 글자 메시지 상한 · 마을 소식(바이너리) 상한
pub const MAX_TEXT: usize = 1024;
pub const MAX_WORLD: usize = 32 * 1024;
pub const NAME_MAX: usize = 12;
pub const CHAT_MAX: usize = 80;
pub const LEVEL_MAX: i64 = 99;
pub const POSE_MIN_MS: f64 = 60.0;
pub const CHAT_MIN_MS: f64 = 250.0;
pub const EMOTE_MIN_MS: f64 = 220.0;
pub const WORLD_MIN_MS: f64 = 700.0;
pub const LEVEL_MIN_MS: f64 = 500.0;
/// 이만큼 조용하면 자리에서 내린다
pub const STALE_MS: f64 = 45_000.0;
/// 마을지기가 이만큼 소식을 안 보내면(화면을 껐거나 끊김) 다른 사람에게 넘긴다
pub const HOST_MS: f64 = 6_000.0;
pub const DEFAULT_COLOR: &str = "#ffc83d";
pub const TAKEN: &str = "다른 유저 조종 중";

/// 제어 글자·눈에 안 보이는 방향 글자를 빼고 길이를 줄인다.
pub fn tidy(s: &str, max: usize) -> String {
    let clean: String = s
        .chars()
        .filter(|&c| !c.is_control() && !matches!(c as u32, 0x200b..=0x200f | 0x202a..=0x202e | 0x2060..=0x206f | 0xfeff))
        .collect();
    clean.trim().chars().take(max).collect()
}
pub fn norm_color(s: &str) -> String {
    let b = s.as_bytes();
    if b.len() == 7 && b[0] == b'#' && b[1..].iter().all(u8::is_ascii_hexdigit) {
        s.to_ascii_lowercase()
    } else {
        DEFAULT_COLOR.into()
    }
}
pub fn norm_room(s: &str) -> String {
    let r: String = s.to_lowercase().chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(16).collect();
    if r.is_empty() { "main".into() } else { r }
}
/// 접속을 허락할 출처. 브라우저가 아니면 Origin 이 없고, 앱 WebView 는 "null" 이다.
pub fn origin_ok(origin: Option<&str>, extra: &str) -> bool {
    let Some(o) = origin.filter(|o| !o.is_empty()) else { return true };
    const PAGE: &str = "rust-llm-pet-gtp.pages.dev";
    if o == "null" || extra.split(',').any(|e| e.trim() == o) {
        return true;
    }
    if let Some(host) = o.strip_prefix("https://") {
        if host == PAGE {
            return true;
        }
        if let Some(sub) = host.strip_suffix(PAGE).and_then(|h| h.strip_suffix('.')) {
            return !sub.is_empty() && sub.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-');
        }
    }
    if let Some(host) = o.strip_prefix("http://") {
        let (h, port) = host.split_once(':').unwrap_or((host, "0"));
        return (h == "localhost" || h == "127.0.0.1") && !port.is_empty() && port.bytes().all(|c| c.is_ascii_digit());
    }
    false
}

fn text<'a>(m: &'a Value, k: &str) -> &'a str {
    m[k].as_str().unwrap_or("")
}
fn num(m: &Value, k: &str, lo: f64, hi: f64, old: f64) -> f64 {
    m[k].as_f64().filter(|v| v.is_finite()).map_or(old, |v| v.clamp(lo, hi))
}
fn round(v: f64, k: f64) -> f64 {
    (v * k).round() / k
}

fn ride(m: &Value) -> String {
    text(m, "r").chars().filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).take(8).collect()
}

#[derive(Clone, Debug)]
pub struct Player {
    pub id: u32,
    pub name: String,
    pub color: String,
    /// 빌려 탄 AI 로봇 번호(-1 = 새 로봇)
    pub pilot: i64,
    pub pilot_name: String,
    pub level: i64,
    pub pos: [f64; 3],
    pub yaw: f64,
    pub speed: f64,
    /// 타고 있는 탈것(train0 · bus2 …), 걷는 중이면 빈 글자
    pub ride: String,
    pub chat: String,
    pub chat_at: f64,
    seen: f64,
    pose_at: f64,
    said_at: f64,
    emote_at: f64,
    level_at: f64,
}
impl Player {
    fn mode(&self) -> &'static str {
        if self.pilot >= 0 { "possess" } else { "new" }
    }
    /// 공개 모습 — 명단·입장 소식·소켓 쪽지가 모두 이 모양이다.
    pub fn card(&self) -> Value {
        json!({"id": self.id, "name": self.name, "color": self.color, "mode": self.mode(), "pilotId": self.pilot,
            "pilotName": self.pilot_name, "lv": self.level, "x": self.pos[0], "y": self.pos[1], "z": self.pos[2],
            "yaw": self.yaw, "speed": self.speed, "r": self.ride, "chat": self.chat, "chatAt": self.chat_at})
    }
    fn read(m: &Value, id: u32, now: f64) -> Player {
        let old = f64::NEG_INFINITY;
        let name = tidy(text(m, "name"), NAME_MAX);
        let pilot = if text(m, "mode") == "possess" { m["pilotId"].as_i64().filter(|n| (0..1000).contains(n)).unwrap_or(-1) } else { -1 };
        Player {
            id,
            name: if name.is_empty() { "로봇".into() } else { name },
            color: norm_color(text(m, "color")),
            pilot,
            pilot_name: if pilot >= 0 { tidy(text(m, "pilotName"), NAME_MAX) } else { String::new() },
            level: m["lv"].as_i64().unwrap_or(1).clamp(1, LEVEL_MAX),
            pos: [num(m, "x", -1e5, 1e5, 0.0), num(m, "y", -1e5, 1e5, 0.0), num(m, "z", -1e5, 1e5, 0.0)],
            yaw: num(m, "yaw", -10.0, 10.0, 0.0),
            speed: 0.0,
            ride: ride(m),
            chat: String::new(),
            chat_at: 0.0,
            seen: now, pose_at: old, said_at: old, emote_at: old, level_at: old,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum To { All, Others(u32), One(u32) }
pub type Out = Vec<(To, Value)>;

#[derive(Debug)]
pub enum Hello {
    Ok { id: u32, out: Out },
    /// (닫기 코드, 오류 소식)
    No(u16, Value),
}

/// 접속 뒤 한마디를 처리한 결과
#[derive(Debug, Default)]
pub struct Did {
    pub out: Out,
    pub bye: bool,
    /// 소켓 쪽지를 새로 적어 둘 만한 변화(잠든 서버가 깨어나도 자리가 남는다)
    pub note: bool,
}

#[derive(Default)]
pub struct Room {
    pub players: Vec<Player>,
    pub host: u32,
    host_at: f64,
    world_at: f64,
}
impl Room {
    pub fn new() -> Self { Self::default() }
    pub fn len(&self) -> usize { self.players.len() }
    pub fn is_empty(&self) -> bool { self.players.is_empty() }
    pub fn get(&self, id: u32) -> Option<&Player> { self.players.iter().find(|p| p.id == id) }

    /// 잠에서 깬 방에 소켓 쪽지로 사람을 되살린다.
    pub fn restore(&mut self, card: &Value, now: f64) {
        let id = card["id"].as_u64().unwrap_or(0) as u32;
        if id == 0 || self.get(id).is_some() { return; }
        let mut p = Player::read(card, id, now);
        p.chat = tidy(text(card, "chat"), CHAT_MAX);
        p.chat_at = card["chatAt"].as_f64().unwrap_or(0.0);
        self.players.push(p);
    }

    pub fn hello(&mut self, m: &Value, now: f64) -> Hello {
        let no = |code: u16, key: &str, msg: &str| Hello::No(code, json!({"t": "error", "code": key, "message": msg}));
        let Some(id) = (1..=ID_MAX).find(|i| self.get(*i).is_none()).filter(|_| self.len() < CAP) else { return no(4001, "full", "방이 가득 찼어요") };
        let p = Player::read(m, id, now);
        if text(m, "mode") == "possess" {
            if p.pilot < 0 { return no(4001, "bad_hello", "조종할 로봇 번호가 없어요"); }
            if let Some(q) = self.players.iter().find(|q| q.pilot == p.pilot) {
                return Hello::No(4003, json!({"t": "error", "code": "pilot_taken", "pilotId": p.pilot, "by": q.name, "message": TAKEN}));
            }
        }
        let card = p.card();
        self.players.push(p);
        let mut out = Vec::new();
        if self.len() >= 2 && self.get(self.host).is_none() {
            // 먼저 와 있던 사람이 마을지기가 된다
            let first = self.players[0].id;
            out.push(self.crown(first, now));
        }
        let all: Vec<Value> = self.players.iter().map(Player::card).collect();
        out.insert(0, (To::One(id), json!({"t": "welcome", "id": id, "players": all, "host": self.host, "now": now})));
        out.push((To::Others(id), json!({"t": "join", "player": card, "at": now})));
        Hello::Ok { id, out }
    }

    fn crown(&mut self, id: u32, now: f64) -> (To, Value) {
        self.host = id;
        self.host_at = now;
        (To::All, json!({"t": "host", "id": id}))
    }

    pub fn leave(&mut self, id: u32, now: f64) -> Out {
        let Some(i) = self.players.iter().position(|p| p.id == id) else { return Vec::new() };
        let p = self.players.remove(i);
        let mut out = vec![(To::Others(id), json!({"t": "leave", "id": id, "mode": p.mode(), "pilotId": p.pilot, "at": now}))];
        if self.host == id {
            self.host = 0;
            if self.len() >= 2 {
                // 가장 최근에 소식을 보낸 사람 — 화면을 켜 두고 있을 가능성이 크다
                let next = self.players.iter().max_by(|a, b| a.seen.total_cmp(&b.seen)).map(|p| p.id).unwrap_or(0);
                out.push(self.crown(next, now));
            }
        }
        out
    }

    pub fn stale(&self, now: f64) -> Vec<u32> {
        self.players.iter().filter(|p| now - p.seen > STALE_MS).map(|p| p.id).collect()
    }

    /// 마을지기가 보낸 마을 소식인가. 참이면 바이트를 그대로 다른 사람들에게 전한다.
    pub fn world(&mut self, id: u32, bytes: usize, now: f64) -> bool {
        if let Some(p) = self.players.iter_mut().find(|p| p.id == id) { p.seen = now; }
        if id == 0 || id != self.host || bytes > MAX_WORLD { return false; }
        self.host_at = now;
        if now - self.world_at < WORLD_MIN_MS { return false; }
        self.world_at = now;
        true
    }

    pub fn message(&mut self, id: u32, m: &Value, now: f64) -> Did {
        let mut did = Did::default();
        let host_lost = self.get(self.host).is_none() || now - self.host_at > HOST_MS;
        let many = self.len() >= 2;
        let Some(p) = self.players.iter_mut().find(|p| p.id == id) else { did.bye = true; return did };
        p.seen = now;
        match text(m, "t") {
            "ping" => did.out.push((To::One(id), json!({"t": "pong", "at": now}))),
            "pose" => {
                let speed = num(m, "speed", 0.0, 30.0, 0.0);
                let on = ride(m);
                // 멈춘 자리는 마지막 소식이라 버리지 않는다
                if now - p.pose_at >= POSE_MIN_MS || (speed == 0.0 && p.speed > 0.0) || on != p.ride {
                    p.pose_at = now;
                    p.pos = [num(m, "x", -1e5, 1e5, p.pos[0]), num(m, "y", -1e5, 1e5, p.pos[1]), num(m, "z", -1e5, 1e5, p.pos[2])].map(|v| round(v, 100.0));
                    p.yaw = round(num(m, "yaw", -10.0, 10.0, p.yaw), 1000.0);
                    p.speed = round(speed, 100.0);
                    did.note = speed == 0.0 || on != p.ride;
                    p.ride = on;
                    did.out.push((To::Others(id), json!({"t": "state", "p": {"id": id, "x": p.pos[0], "y": p.pos[1], "z": p.pos[2], "yaw": p.yaw, "speed": p.speed, "r": p.ride}})));
                }
            }
            "chat" => {
                let say = tidy(text(m, "text"), CHAT_MAX);
                if !say.is_empty() && now - p.said_at >= CHAT_MIN_MS {
                    p.said_at = now;
                    p.chat = say.clone();
                    p.chat_at = now;
                    did.note = true;
                    did.out.push((To::Others(id), json!({"t": "chat", "id": id, "name": p.name, "text": say, "chatAt": now})));
                }
            }
            "emote" => {
                let e = text(m, "emote");
                if matches!(e, "wave" | "jump") && now - p.emote_at >= EMOTE_MIN_MS {
                    p.emote_at = now;
                    did.out.push((To::Others(id), json!({"t": "emote", "id": id, "emote": e, "at": now})));
                }
            }
            "level" => {
                let lv = m["lv"].as_i64().unwrap_or(1).clamp(1, LEVEL_MAX);
                if lv != p.level && now - p.level_at >= LEVEL_MIN_MS {
                    p.level_at = now;
                    p.level = lv;
                    did.note = true;
                    did.out.push((To::Others(id), json!({"t": "level", "id": id, "lv": lv})));
                }
            }
            "bye" => did.bye = true,
            _ => {}
        }
        if many && host_lost && id != self.host && !did.bye {
            did.out.push(self.crown(id, now));
        }
        did
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn join(r: &mut Room, m: Value, now: f64) -> (u32, Out) {
        match r.hello(&m, now) { Hello::Ok { id, out } => (id, out), Hello::No(c, e) => panic!("{c} {e}") }
    }
    fn kinds(o: &Out) -> Vec<&str> { o.iter().map(|m| m.1["t"].as_str().unwrap()).collect() }

    #[test]
    fn names_colors_rooms() {
        assert_eq!(tidy("  반짝\u{202e}이\u{7}봇  ", 12), "반짝이봇");
        assert_eq!(tidy("가나다라마바사아자차카타파하", 12), "가나다라마바사아자차카타");
        assert_eq!(norm_color("#4CC9F0"), "#4cc9f0");
        assert_eq!(norm_color("red\"><b>"), DEFAULT_COLOR);
        assert_eq!(norm_room("My Room!<1>"), "myroom1");
        assert_eq!(norm_room("한글"), "main");
    }
    #[test]
    fn origins() {
        for o in ["https://rust-llm-pet-gtp.pages.dev", "https://abc-1.rust-llm-pet-gtp.pages.dev", "http://localhost:8000", "http://127.0.0.1", "null", "https://my.site"] { assert!(origin_ok(Some(o), "https://my.site"), "{o}"); }
        assert!(origin_ok(None, ""));
        for o in ["https://evil.com", "https://rust-llm-pet-gtp.pages.dev.evil.com", "https://xrust-llm-pet-gtp.pages.dev", "http://localhost.evil.com", "http://localhost:80.evil.com", "https://a.b.rust-llm-pet-gtp.pages.dev"] { assert!(!origin_ok(Some(o), ""), "{o}"); }
    }
    #[test]
    fn join_and_leave() {
        let mut r = Room::new();
        let (a, o) = join(&mut r, json!({"name": "가", "mode": "new", "x": 3, "lv": 7}), 0.0);
        assert_eq!((a, kinds(&o)), (1, vec!["welcome", "join"]));
        assert_eq!(o[0].1["players"][0]["lv"], 7);
        let (b, o) = join(&mut r, json!({"name": "나", "mode": "possess", "pilotId": 5, "pilotName": "모모"}), 1.0);
        assert_eq!(kinds(&o), ["welcome", "host", "join"]);
        assert_eq!((b, r.host), (2, a));
        assert!(matches!(r.hello(&json!({"mode": "possess", "pilotId": 5}), 2.0), Hello::No(4003, e) if e["by"] == "나" && e["message"] == TAKEN));
        assert!(matches!(r.hello(&json!({"mode": "possess", "pilotId": "x"}), 2.0), Hello::No(4001, _)));
        assert_eq!(r.leave(b, 3.0)[0].1["pilotId"], 5);
        join(&mut r, json!({"mode": "possess", "pilotId": 5}), 4.0);
        while r.len() < CAP { join(&mut r, json!({}), 5.0); }
        assert!(matches!(r.hello(&json!({}), 6.0), Hello::No(4001, e) if e["code"] == "full"));
    }
    #[test]
    fn pose_is_limited_but_stop_always_passes() {
        let mut r = Room::new();
        let (a, _) = join(&mut r, json!({}), 0.0);
        assert_eq!(r.message(a, &json!({"t": "pose", "x": 1, "speed": 3}), 100.0).out.len(), 1);
        assert!(r.message(a, &json!({"t": "pose", "x": 2, "speed": 3}), 120.0).out.is_empty());
        let d = r.message(a, &json!({"t": "pose", "x": 9.123, "speed": 0}), 130.0);
        assert!(d.note && d.out[0].1["p"]["x"] == 9.12);
        assert!(r.message(a, &json!({"t": "pose", "x": 9, "speed": 0}), 140.0).out.is_empty());
        r.message(a, &json!({"t": "pose", "x": 1e99, "z": "글자", "speed": -4}), 900.0);
        assert_eq!(r.get(a).unwrap().pos[0], 1e5);
    }
    #[test]
    fn riding_is_shared() {
        let mut r = Room::new();
        let (a, _) = join(&mut r, json!({}), 0.0);
        r.message(a, &json!({"t": "pose", "x": 1, "speed": 3}), 100.0);
        let d = r.message(a, &json!({"t": "pose", "x": 2, "speed": 5, "r": "train1"}), 110.0);
        assert!(d.note && d.out[0].1["p"]["r"] == "train1", "타는 순간은 빠뜨리지 않는다");
        assert_eq!(r.get(a).unwrap().card()["r"], "train1");
        r.message(a, &json!({"t": "pose", "x": 2, "speed": 0, "r": "<b>BUS0000000000"}), 900.0);
        assert_eq!(r.get(a).unwrap().ride, "b0000000");
    }
    #[test]
    fn chat_emote_level_junk() {
        let mut r = Room::new();
        let (a, _) = join(&mut r, json!({}), 0.0);
        let d = r.message(a, &json!({"t": "chat", "text": "가".repeat(200)}), 1000.0);
        assert_eq!(d.out[0].1["text"].as_str().unwrap().chars().count(), CHAT_MAX);
        assert!(r.message(a, &json!({"t": "chat", "text": "또"}), 1100.0).out.is_empty());
        assert_eq!(r.message(a, &json!({"t": "emote", "emote": "wave"}), 1200.0).out.len(), 1);
        assert!(r.message(a, &json!({"t": "emote", "emote": "bad"}), 9000.0).out.is_empty());
        assert_eq!(r.message(a, &json!({"t": "level", "lv": 5000}), 2000.0).out[0].1["lv"], LEVEL_MAX);
        for m in [json!(null), json!([1]), json!({"t": 3}), json!("x")] { assert!(!r.message(a, &m, 1e4).bye); }
        assert!(r.message(77, &json!({"t": "ping"}), 1.0).bye);
        assert!(r.message(a, &json!({"t": "bye"}), 1.0).bye);
    }
    #[test]
    fn keeper_shares_and_hands_over() {
        let mut r = Room::new();
        let (a, _) = join(&mut r, json!({}), 0.0);
        assert!(!r.world(a, 100, 1.0), "혼자일 때는 보낼 곳이 없다");
        let (b, _) = join(&mut r, json!({}), 10.0);
        assert!(r.world(a, 100, 1000.0) && !r.world(b, 100, 1001.0) && !r.world(a, 100, 1100.0));
        assert!(!r.world(a, MAX_WORLD + 1, 5000.0));
        r.world(a, 100, 5000.0);
        assert_eq!(kinds(&r.message(b, &json!({"t": "ping"}), 10_000.0).out), ["pong"]);
        assert_eq!(kinds(&r.message(b, &json!({"t": "ping"}), 11_500.0).out), ["pong", "host"]);
        assert_eq!(r.host, b);
        let (c, _) = join(&mut r, json!({}), 12_000.0);
        assert_eq!(kinds(&r.leave(b, 12_100.0)), ["leave", "host"]);
        assert_eq!(r.host, c);
        assert_eq!(kinds(&r.leave(c, 12_200.0)), ["leave"]);
    }
    #[test]
    fn sleep_and_wake_keeps_place() {
        let mut r = Room::new();
        let (a, _) = join(&mut r, json!({"name": "별", "mode": "possess", "pilotId": 9, "lv": 4}), 0.0);
        r.message(a, &json!({"t": "pose", "x": 50, "z": -20, "speed": 0}), 500.0);
        let card = r.get(a).unwrap().card();
        let mut w = Room::new();
        w.restore(&card, 9e5);
        w.restore(&card, 9e5);
        let p = w.get(a).unwrap();
        assert_eq!((w.len(), p.pos[0], p.pos[2], p.pilot, p.level), (1, 50.0, -20.0, 9, 4));
        assert_eq!(w.stale(9e5 + STALE_MS + 1.0), vec![a]);
    }
}
