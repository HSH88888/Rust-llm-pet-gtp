//! 일주일 시뮬레이션 — 마을이 돌며 로봇끼리 말하고(마을 채점자), 4시간마다 자기개선.
//!
//!     cargo run --release --example village_week -- [회차=42] [회차 사이 마을 분=20]
use rust_pet::brain::PetBrain;
use rust_pet::world::World;
use std::time::Instant;

fn main() {
    let cycles: usize = std::env::args().nth(1).and_then(|v| v.parse().ok()).unwrap_or(42);
    let minutes: f32 = std::env::args().nth(2).and_then(|v| v.parse().ok()).unwrap_or(20.0);
    let mut w = World::new();
    let mut b = PetBrain::in_memory();
    let lessons = [("할머니 댁에 다녀왔어", 5), ("새 자전거를 샀어", 7), ("시험에 떨어졌어", 23), ("강아지가 아파", 21), ("내일 소풍 간다", 1)];
    for (t, e) in lessons {
        b.learn_reaction(t, e * 4 + 1);
    }
    println!("회차 | 마을 채점(이번 구간) | 공부 재료 | 결과 | 성적표 | 처음 말투 | 쉬운 | 자기개선 시간");
    let (mut heard0, mut ok0) = (0u64, 0u64);
    for c in 1..=cycles {
        let steps = (minutes * 60.0 / 0.5) as usize;
        for _ in 0..steps {
            w.tick(0.5);
            w.apply_absorbs(&mut b);
            w.grade_village(&mut b);
        }
        let (heard, acc) = b.village_score();
        let ok = (acc.unwrap_or(0.0) * heard as f32).round() as u64;
        let window = if heard > heard0 { format!("{}회 {:.0}%", heard - heard0, (ok - ok0) as f32 * 100.0 / (heard - heard0) as f32) } else { "-".into() };
        heard0 = heard; ok0 = ok;
        let backlog = b.village_backlog();
        let t0 = Instant::now();
        let r = b.self_improve(2, 40, 0.18);
        let ms = t0.elapsed().as_millis();
        let res = if r.gate.unchanged { "변화 없음".to_string() } else if r.gate.restored { "되돌림".into() } else { format!("받음 +{}", r.learned) };
        println!("{c} | {window} | {}(마을 {} 쌓임 {}) | {res} | {:.0}%→{:.0}% | {:.0}%→{:.0}% | {:.0}% | {ms}ms",
            r.self_play.probes, r.self_play.from_village, backlog,
            r.gate.holdout_before*100.0, r.gate.holdout_after*100.0, r.gate.unseen_before*100.0, r.gate.unseen_after*100.0, r.gate.easy_after*100.0);
    }
    let kept = lessons.iter().filter(|(t, e)| b.react(t).state / 4 == *e).count();
    println!("사람이 가르친 문장 유지: {kept}/5 · 기억 칸 {}", b.taught_len());
}
