//! CPU mesh and streaming planner; source of truth is rust-pet::infinite_map.
use rust_pet::infinite_map::{self as world, Chunk, SIZE, STEPS, MAX_CHUNK, CORE};
use bytemuck::{Pod, Zeroable};
pub const RADIUS: i64 = 6;
pub const MAX_ACTIVE: usize = 169;
pub const MAX_TREES: usize = MAX_ACTIVE * 36;
pub const LIMIT: f64 = (MAX_CHUNK * SIZE - 2048) as f64;
pub type Key = (i64, i64);

#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct Vertex { pub pos: [f32;3], pub normal: [f32;3], pub color: [f32;3] }
#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct Instance { pub offset_scale: [f32;4] }

pub fn cell(x:f64,z:f64)->Key { ((x/SIZE as f64).floor() as i64,(z/SIZE as f64).floor() as i64) }
pub fn origin(x:f64,z:f64)->[f64;2] {
    let (a,b)=cell(x,z); [(a*SIZE) as f64,(b*SIZE) as f64]
}
pub fn relative(x:f64,z:f64,o:[f64;2])->[f32;2] { [(x-o[0]) as f32,(z-o[1]) as f32] }
pub fn plan(x:f64,z:f64)->Vec<Key>{
    let (cx,cz)=cell(x,z); let mut out=Vec::with_capacity(MAX_ACTIVE);
    for dz in -RADIUS..=RADIUS { for dx in -RADIUS..=RADIUS {
        let a=cx+dx;let b=cz+dz;
        if (-MAX_CHUNK..=MAX_CHUNK).contains(&a)&&(-MAX_CHUNK..=MAX_CHUNK).contains(&b) {
            out.push((dx*dx+dz*dz,a,b));
        }
    }}
    out.sort_unstable();out.into_iter().map(|(_,a,b)|(a,b)).collect()
}
/// The preview shows a flat placeholder for the authored town; the legacy renderer
/// retains the actual buildings. Outside that zone use the exact same Rust generator.
pub fn chunk(key:Key)->Chunk {
    if let Some(c)=world::generate(key.0,key.1){return c;}
    let n=(STEPS+1)*(STEPS+1);
    Chunk{cx:key.0,cz:key.1,heights:vec![-0.06;n],normals:vec![[0.,1.,0.];n],
        colors:vec![[0.498,0.722,0.341];n],trees:Vec::new()}
}
pub fn ground(x:f64,z:f64)->f64 {
    if x.abs().max(z.abs())<=CORE as f64 {0.0} else {world::height(x,z)}
}
pub fn mesh(c:&Chunk)->Vec<Vertex>{
    let n=STEPS+1;let mut v=Vec::with_capacity(n*n);
    for z in 0..n {for x in 0..n {let k=z*n+x;
        v.push(Vertex{pos:[x as f32*SIZE as f32/STEPS as f32,c.heights[k] as f32,z as f32*SIZE as f32/STEPS as f32],
            normal:c.normals[k].map(|f|f as f32),color:c.colors[k].map(|f|f as f32)});
    }}v
}
pub fn indices()->Vec<u16>{
    let n=STEPS+1;let mut out=Vec::with_capacity(STEPS*STEPS*6);
    for z in 0..STEPS {for x in 0..STEPS {let a=(z*n+x) as u16;let b=a+1;let d=a+n as u16;let e=d+1;
        out.extend_from_slice(&[a,d,b,b,d,e]);
    }}out
}
/// Shared low-poly tree: trunk and two conical foliage layers, GPU-instanced.
pub fn tree_mesh()->Vec<Vertex>{
    use glam::Vec3;
    let mut v=Vec::new();
    let mut tri=|a:Vec3,b:Vec3,c:Vec3,color:[f32;3]|{
        let n=(b-a).cross(c-a).normalize_or_zero().to_array();
        for p in [a,b,c]{v.push(Vertex{pos:p.to_array(),normal:n,color});}
    };
    for i in 0..8 {
        let a=i as f32*std::f32::consts::TAU/8.;let b=(i+1) as f32*std::f32::consts::TAU/8.;
        let ring=|angle:f32,r:f32,y:f32|Vec3::new(angle.cos()*r,y,angle.sin()*r);
        let p=ring(a,0.23,0.);let q=ring(b,0.23,0.);let r=ring(a,0.16,2.0);let s=ring(b,0.16,2.0);
        tri(p,r,q,[0.28,0.16,0.08]);tri(q,r,s,[0.28,0.16,0.08]);
        for (rad,y,top,col) in [(1.65,1.4,4.7,[0.13,0.35,0.12]),(1.2,2.8,5.6,[0.20,0.44,0.17])] {
            tri(ring(a,rad,y),Vec3::new(0.,top,0.),ring(b,rad,y),col);
        }
    }v
}
#[cfg(test)] mod tests{
    use super::*;
    #[test] fn bounded_and_negative(){let p=plan(-0.1,-0.1);assert_eq!(p.len(),169);assert_eq!(p[0],(-1,-1));assert_eq!(p.iter().collect::<std::collections::HashSet<_>>().len(),169);}
    #[test] fn far_origin(){let o=origin(1_000_000_001.,-1_000_000_001.);assert_eq!(relative(1_000_000_001.,-1_000_000_001.,o),[1.,127.]);}
    #[test] fn mesh_edges(){let a=mesh(&chunk((20,-20)));let b=mesh(&chunk((21,-20)));for z in 0..=STEPS{let u=a[z*(STEPS+1)+STEPS];let v=b[z*(STEPS+1)];assert_eq!(u.pos[1],v.pos[1]);assert_eq!(u.normal,v.normal);assert_eq!(u.color,v.color);}}
    #[test] fn geometry(){assert_eq!(mesh(&chunk((0,0))).len(),289);let i=indices();assert_eq!(i.len(),1536);assert!(i.iter().all(|x|*x<289));assert!(tree_mesh().iter().all(|v|v.normal.iter().all(|x|x.is_finite())));}
}
