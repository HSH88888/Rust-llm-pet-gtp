use rust_pet::brain::PetBrain;
use rust_pet::econ;
use rust_pet::world::{World, ACTOR_COUNT};
use std::collections::BTreeMap;

fn main() {
    let days: usize = std::env::args().nth(1).and_then(|v| v.parse().ok()).unwrap_or(3);
    let mut w = World::new();
    let mut b = PetBrain::in_memory();
    let vill: Vec<usize> = (0..ACTOR_COUNT).filter(|&i| w.pets[i].role == "villager").collect();
    println!("주민 {}명 · 하루 = {}초", vill.len(), econ_day());
    let mut last_seq = 0u64;
    let mut flow: BTreeMap<String, (i64, u32)> = BTreeMap::new();
    let snap = |w: &World, tag: &str| {
        let cash: Vec<i64> = vill.iter().map(|&i| w.pets[i].wallet.money).collect();
        let mut s = cash.clone(); s.sort();
        let dep: i64 = vill.iter().map(|&i| w.pets[i].wallet.deposit).sum();
        let loan: i64 = vill.iter().map(|&i| w.pets[i].wallet.loan).sum();
        let poor = cash.iter().filter(|m| **m < econ::POOR_LINE).count();
        let v = w.vaults();
        let houses: f32 = vill.iter().map(|&i| w.pets[i].wallet.house as f32).sum::<f32>() / vill.len() as f32;
        let cars = vill.iter().filter(|&&i| w.pets[i].wallet.car > 0).count();
        let t = &w.town;
        println!("      마을: 금고 {} 대통령 {:?}({}) 제{}대 · 집 공사 완료 {} · 도로 개통 {}/{} · 의뢰 대기 {} · 건설 수입 {} · 복지 {} · 순재산 중앙 {}",
            m(t.vault), t.president.map(|p| w.pets[p].name), t.policy.label(), t.term, t.houses_built, t.roads.iter().filter(|r| r.built>=1.0).count(), t.roads.len(), t.orders.len(), m(t.builder_income), m(t.welfare_total),
            { let mut n: Vec<i64> = vill.iter().map(|&i| w.net_worth(i)).collect(); n.sort(); m(n[n.len()/2]) });
        println!("{tag} | 현금 합 {} 중앙 {} 최소 {} | 가난 {}/{} | 예금 {} 대출 {} | 심판 {} 상인 {} 공장 {} 은행 {} 조합 {} | 집 평균 {:.1} 차 {}",
            m(cash.iter().sum()), m(s[s.len()/2]), m(s[0]), poor, vill.len(), m(dep), m(loan),
            m(v.referee), m(v.merchant), m(v.factory), m(v.bank), m(v.coop), houses, cars);
    };
    snap(&w, "시작");
    let hours = days * 24;
    let step = 0.5f32;
    let per_hour = (econ_day() / 24.0 / step) as usize;
    for h in 1..=hours {
        for _ in 0..per_hour {
            w.tick(step);
            w.apply_absorbs(&mut b);
            w.grade_village(&mut b);
            if w.election_due() { w.hold_election(Some(&b)); }
            for d in w.deals.iter().filter(|d| d.seq > last_seq) {
                if d.who < ACTOR_COUNT && w.pets[d.who].role == "villager" {
                    let k = format!("{:?}·{}", d.kind, d.item.split_whitespace().next().unwrap_or(""));
                    let e = flow.entry(format!("{:?}", d.kind)).or_insert((0, 0));
                    e.0 += d.amount; e.1 += 1;
                    let _ = k;
                }
            }
            last_seq = w.deals.last().map(|d| d.seq).unwrap_or(last_seq);
        }
        if h % 12 == 0 { snap(&w, &format!("{:>3}시간", h)); }
    }
    println!("\n주민 장부 합계(항목: 금액 합, 건수) — 부호는 장부 그대로");
    for (k, (a, n)) in &flow { println!("  {k}: {} ({n}건)", m(*a)); }
}
fn econ_day() -> f32 { 86_400.0 }
fn m(v: i64) -> String { format!("{:.1}만", v as f64 / 10_000.0) }
