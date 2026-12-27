//! 지능 시스템 장기 시뮬레이션 — 며칠 돌려 평균 IQ·아는 말·겹침도가
//! 폭주/수렴하지 않는지 본다 (v5.9.0, APK에는 안 들어간다).
fn main() {
    let days: usize = std::env::args()
        .nth(1)
        .and_then(|v| v.parse().ok())
        .unwrap_or(14);
    let mut w = rust_pet::world::World::new();
    w.time_override = None;
    println!("day avg_iq avg_known overlap wealth_corr learned rumors edu_level gtp_queue");
    for day in 0..=days {
        if day > 0 {
            for _ in 0..900 {
                w.tick(8.0);
            }
        }
        let n = w.pets.len() as f32;
        let avg_iq = w.pets.iter().map(|p| p.mind.iq() as f32).sum::<f32>() / n;
        let avg_known = w.pets.iter().map(|p| p.mind.known_count as f32).sum::<f32>() / n;
        println!(
            "{} {:.1} {:.1} {:.3} {:.3} {} {} {} {}",
            day, avg_iq, avg_known, w.mind_overlap, w.mind_wealth_corr,
            w.learned_total, w.rumor_total, w.edu_level, w.gtp_queue.len()
        );
    }
}
