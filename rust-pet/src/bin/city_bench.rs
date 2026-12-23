use rust_pet::{world::World,json::world_json,store::encode_world};
fn main(){
 for step in [8,60] {
 let mut w=World::new();
 w.tick(1.);
 let now=std::time::Instant::now();
 let mut bytes=0;
 for _ in 0..(600/step){
 w.catch_up(step as f32);
 if step==8 {bytes+=world_json(&w).len()} else {bytes+=w.summary().len()}
 bytes+=encode_world(&w).len();
 }
 println!("actors={} step={step} ms={} bytes={bytes} snapshot={} save={}",w.pets.len(),now.elapsed().as_millis(),world_json(&w).len(),encode_world(&w).len());
 }
 for n in [100,200,1000]{
 let mut bins=std::collections::HashMap::new();
 let mut pairs=0;
 for i in 0..n {
 let x=(i*37%101) as i32/2; let z=(i*53%97) as i32/2;
 for a in -1..=1 {for b in -1..=1{pairs+=bins.get(&(x+a,z+b)).copied().unwrap_or(0);}}
 *bins.entry((x,z)).or_insert(0)+=1;
 }
 println!("n={n} all={} grid={pairs}",n*(n-1)/2);
 }
}
