//! Reproduce one real day at the Android background service's eight-second interval.
fn main() {
    let mut w = rust_pet::world::World::new();
    for day in 0..=12 {
        if day > 0 {
            for _ in 0..900 {
                w.catch_up(8.0);
            }
        }
        assert_eq!(w.hour(), 6.0);
        println!("{}", rust_pet::json::world_json(&w));
    }
}
