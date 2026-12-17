//! Fresh-world ledger and self-improvement baseline, independent of player saves.
use rust_pet::{brain_v2::Brain, world::World};

fn main() {
    let mut w = World::new();
    let initial = w.total_money();
    for i in 0..=7200 {
        if i % 1800 == 0 {
            let mut a: Vec<_> = w.pets.iter()
                .filter(|p| p.role == "villager")
                .map(|p| p.wallet.money)
                .collect();
            a.sort();
            println!(
                "{} n={} diff={} created={} min={} med={} max={} low={} vault={} div={} happiness={}",
                i, a.len(), w.total_money() - initial - w.money_created(), w.money_created(),
                a[0], a[a.len() / 2], a[a.len() - 1],
                a.iter().filter(|&&x| x < rust_pet::econ::RESERVE).count(),
                w.factory_vault, w.dividends_paid, w.happiness()
            );
        }
        if i < 7200 {
            w.tick(1.0);
        }
    }
    let mut b = Brain::new_brain();
    println!("{:?}", b.self_improve(2, 40, 0.18));
}
