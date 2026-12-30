//! 💾 이어하기 번호 (v5.11.0) — 번호 하나에 로봇·레벨·집·마지막 자리를 담는다.
//!
//!  들어온 기록은 아는 항목만 골라 다듬고(`clean`), 저장된 것과 항상 합친다(`merge`).
//!  합치기는 더 많이 키운 쪽을 남기므로 두 기기에서 번갈아 하거나 같은 기록이 두 번 와도 줄어들지 않는다.
use crate::{text, tidy, NAME_MAX};
use serde_json::{json, Map, Value};

pub const MAX_SAVE: usize = 16 * 1024;
const LETTERS: &[u8; 32] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LEN: usize = 12;
const ROBOTS: usize = 8;
const BOOK: usize = 60;

/// 무작위 바이트로 번호를 만든다. 헷갈리는 0·O·1·I 는 쓰지 않는다. (60비트라 찍어서 맞힐 수 없다)
pub fn code(rand: [u8; CODE_LEN]) -> String {
    rand.iter().map(|b| LETTERS[(b & 31) as usize] as char).collect()
}
/// 사람이 적은 번호를 다듬는다 — 소문자·빈칸·줄표는 괜찮다.
pub fn read_code(s: &str) -> Option<String> {
    let c: String = s.chars().filter(|c| !c.is_whitespace() && *c != '-').take(CODE_LEN + 1).map(|c| c.to_ascii_uppercase()).collect();
    (c.len() == CODE_LEN && c.bytes().all(|b| LETTERS.contains(&b))).then_some(c)
}

fn n(m: &Value, k: &str, lo: f64, hi: f64) -> f64 {
    m[k].as_f64().filter(|v| v.is_finite()).unwrap_or(lo.max(0.0)).clamp(lo, hi)
}
/// 날짜(2026-12-30)만 통과
fn day(m: &Value, k: &str) -> String {
    text(m, k).chars().filter(|c| c.is_ascii_digit() || *c == '-').take(10).collect()
}
fn robot(r: &Value) -> Option<Value> {
    let name = tidy(text(r, "name"), NAME_MAX);
    if name.is_empty() { return None; }
    let color = n(r, "colorIdx", 0.0, 7.0) as i64;
    match text(r, "kind") {
        "ai" => Some(json!({"kind": "ai", "name": name, "colorIdx": color, "petId": r["petId"].as_i64().filter(|p| (0..1000).contains(p))?})),
        _ => Some(json!({"kind": "custom", "name": name, "colorIdx": color})),
    }
}

/// 아는 항목만 남긴 깨끗한 기록
pub fn clean(d: &Value, now: f64) -> Value {
    let mut robots: Vec<Value> = Vec::new();
    for r in d["robots"].as_array().into_iter().flatten().filter_map(robot) {
        if r["kind"] == "custom" && !robots.contains(&r) && robots.len() < ROBOTS { robots.push(r); }
    }
    let mut grow = Map::new();
    for (k, v) in d["grow"].as_object().into_iter().flatten() {
        let key = tidy(k, 32);
        if (key.starts_with("my:") || key.starts_with("ai:")) && grow.len() < BOOK {
            grow.insert(key, json!({"xp": n(v, "xp", 0.0, 1e7), "day": day(v, "day")}));
        }
    }
    let h = &d["house"];
    let stamps: Map<String, Value> = h["stamps"].as_object().into_iter().flatten()
        .filter(|(k, _)| k.len() <= 12 && k.bytes().all(|c| c.is_ascii_lowercase())).take(20).map(|(k, _)| (k.clone(), json!(1))).collect();
    let r = &d["resume"];
    let resume = match robot(&r["robot"]) {
        Some(who) if r["x"].is_number() && r["z"].is_number() => json!({"robot": who, "x": n(r, "x", -2000.0, 4000.0), "z": n(r, "z", -2000.0, 4000.0),
            "face": n(r, "face", -10.0, 10.0), "sky": r["sky"].as_bool().unwrap_or(text(r, "village") == "space"), "at": n(r, "at", 0.0, now),
            "village": text(r, "village").chars().filter(|c| c.is_ascii_lowercase()).take(12).collect::<String>()}),
        _ => Value::Null,
    };
    json!({"robots": robots, "grow": grow, "resume": resume, "house": {
        "tier": n(h, "tier", 1.0, 5.0) as i64, "coins": n(h, "coins", 0.0, 1e12).round() as i64, "odo": n(h, "odo", 0.0, 1000.0),
        "starterClaimed": h["starterClaimed"] == true, "checkinDay": day(h, "checkinDay"), "upgradedAt": n(h, "upgradedAt", 0.0, now), "stamps": stamps}})
}

/// 깨끗한 두 기록을 합친다. `new` 는 방금 들어온 것.
pub fn merge(old: &Value, new: &Value) -> Value {
    let mut robots: Vec<Value> = new["robots"].as_array().cloned().unwrap_or_default();
    for r in old["robots"].as_array().into_iter().flatten() {
        if !robots.contains(r) && robots.len() < ROBOTS { robots.push(r.clone()); }
    }
    let mut grow = new["grow"].as_object().cloned().unwrap_or_default();
    for (k, o) in old["grow"].as_object().into_iter().flatten() {
        let more = grow.get(k).is_none_or(|v| o["xp"].as_f64() > v["xp"].as_f64());
        if grow.contains_key(k) || grow.len() < BOOK {
            let last = grow.get(k).map(|v| text(v, "day")).unwrap_or("").max(text(o, "day")).to_string();
            let xp = if more { o["xp"].clone() } else { grow[k]["xp"].clone() };
            grow.insert(k.clone(), json!({"xp": xp, "day": last}));
        }
    }
    let (a, b) = (&old["house"], &new["house"]);
    let rank = |h: &Value| (h["tier"].as_i64(), h["coins"].as_i64());
    let mut house = if rank(a) > rank(b) { a.clone() } else { b.clone() };
    // 보너스는 어느 기기에서 받았든 한 번만
    house["starterClaimed"] = json!(a["starterClaimed"] == true || b["starterClaimed"] == true);
    house["checkinDay"] = json!(text(a, "checkinDay").max(text(b, "checkinDay")));
    let mut st = a["stamps"].as_object().cloned().unwrap_or_default();
    st.extend(b["stamps"].as_object().cloned().unwrap_or_default());
    house["stamps"] = Value::Object(st);
    let at = |v: &Value| v["resume"]["at"].as_f64().unwrap_or(-1.0);
    let resume = if at(old) > at(new) { &old["resume"] } else { &new["resume"] };
    json!({"robots": robots, "grow": grow, "house": house, "resume": resume})
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rec(xp: f64, tier: i64, coins: i64, at: f64, x: f64) -> Value {
        clean(&json!({"robots": [{"kind": "custom", "name": "별봇", "colorIdx": 2}], "grow": {"my:별봇:2": {"xp": xp, "day": "2026-12-30"}},
            "house": {"tier": tier, "coins": coins, "stamps": {"haesol": 1}}, "resume": {"robot": {"kind": "ai", "name": "모모", "petId": 0, "colorIdx": 0}, "x": x, "z": 5, "at": at, "village": "haesol"}}), 1e6)
    }
    #[test]
    fn codes() {
        let c = code([0, 255, 7, 33, 64, 9, 18, 27, 100, 200, 3, 31]);
        assert_eq!(c.len(), CODE_LEN);
        assert_eq!(read_code(&format!(" {}-{} ", &c[..4].to_lowercase(), &c[4..])), Some(c));
        for bad in ["", "ABC", "ABCD-EFGH-JKL0", "ABCDEFGHJKLMN", "../../../../x", "한글한글한글한글한글한글"] { assert_eq!(read_code(bad), None, "{bad}"); }
    }
    #[test]
    fn keeps_the_better_side_in_any_order() {
        let (a, b) = (rec(300.0, 2, 10, 100.0, 1.0), rec(120.0, 1, 900_000, 200.0, 77.0));
        for m in [merge(&a, &b), merge(&b, &a)] {
            assert_eq!(m["grow"]["my:별봇:2"]["xp"], 300.0);
            assert_eq!((m["house"]["tier"].as_i64(), m["house"]["coins"].as_i64()), (Some(2), Some(10)));
            assert_eq!(m["resume"]["x"], 77.0);
            assert_eq!(m["robots"].as_array().unwrap().len(), 1);
            assert_eq!(merge(&m, &a), merge(&m, &m));
            assert_eq!(clean(&m, 1e6), m, "다듬은 기록은 다시 다듬어도 같다");
        }
    }
    #[test]
    fn bonuses_only_once() {
        let mut a = rec(1.0, 1, 5, 1.0, 1.0);
        let b = rec(1.0, 1, 900, 1.0, 1.0);
        a["house"]["starterClaimed"] = json!(true);
        a["house"]["checkinDay"] = json!("2026-12-30");
        let m = merge(&a, &b);
        assert!(m["house"]["starterClaimed"] == true && m["house"]["checkinDay"] == "2026-12-30" && m["house"]["coins"] == 900);
    }
    #[test]
    fn junk_is_cleaned() {
        for d in [json!(null), json!([]), json!("x"), json!({"robots": 3, "grow": [1], "house": "a", "resume": {"robot": null}})] {
            let c = clean(&d, 0.0);
            assert_eq!(c["house"]["tier"], 1);
            assert!(c["resume"].is_null());
            merge(&c, &c);
        }
        let c = clean(&json!({"robots": [{"name": "a", "hex": "\"><img>", "colorIdx": 1e9}], "grow": {"evil": {"xp": 1}, "my:a:0": {"xp": -9, "day": "<b>2026"}}, "x": "y".repeat(99)}), 0.0);
        assert_eq!(c["robots"], json!([{"kind": "custom", "name": "a", "colorIdx": 7}]));
        assert_eq!(c["grow"], json!({"my:a:0": {"xp": 0.0, "day": "2026"}}));
        assert!(c.get("x").is_none());
    }
}
