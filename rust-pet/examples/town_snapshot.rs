//! 검사용 — 마을 살림이 들어간 스냅샷(JSON)을 만든다: 도로 일부 개통·공사 중·대통령.
use rust_pet::brain::PetBrain;
use rust_pet::world::World;
fn main() {
    let out = std::env::args().nth(1).unwrap_or("/tmp/town.json".into());
    let scene = std::env::args().nth(2).unwrap_or("/tmp/scene.json".into());
    let mut w = World::new();
    let b = PetBrain::in_memory();
    w.town.vault = 30_000_000;
    for _ in 0..(3 * 7200) {
        w.tick(0.5);
        if w.election_due() { w.hold_election(Some(&b)); }
    }
    eprintln!("roads built {} partly {} orders {} president {:?} houses {}", w.town.roads_built,
        w.town.roads.iter().filter(|r| r.built > 0.0 && r.built < 1.0).count(), w.town.orders.len(), w.town.president, w.town.houses_built);
    std::fs::write(&out, rust_pet::json::world_json(&w)).unwrap();
    std::fs::write(&scene, rust_pet::json::scene_json()).unwrap();
}
