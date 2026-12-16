//! CPU mesh and streaming planner; source of truth is rust-pet::infinite_map.
use rust_pet::infinite_map::{self as world, Chunk, SIZE, STEPS, MAX_CHUNK, CORE};
use bytemuck::{Pod, Zeroable};
pub const RADIUS: i64 = 6;
pub const MAX_ACTIVE: usize = 169;
pub const MAX_TREES: usize = MAX_ACTIVE * 36;
pub const MAX_FEATURE_VERTICES:usize=36_000;
pub const LIMIT: f64 = (MAX_CHUNK * SIZE - 2048) as f64;
pub type Key = (i64, i64);

#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct Vertex { pub pos: [f32;3], pub normal: [f32;3], pub color: [f32;3] }
#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct Instance { pub offset_scale: [f32;4], pub rotation:[f32;4] }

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
/// Coarse blocks retain every outer-edge vertex. Adjacent levels share the exact
/// border polyline; no skirts, cracks or duplicated edge geometry.
pub fn lod_indices(level:usize)->Vec<u16>{
    if level==0{return indices();}
    let step=if level==1{2}else{4};let n=STEPS+1;
    let at=|x:usize,z:usize|(z*n+x) as u16;
    let mut out=Vec::new();
    for z in (0..STEPS).step_by(step){for x in (0..STEPS).step_by(step){
        let center=at(x+step/2,z+step/2);
        let mut ring=Vec::new();
        // Clockwise in XZ when viewed from above, for positive Y normals.
        let l=if x==0{1}else{step};for k in (0..step).step_by(l){ring.push(at(x,z+k));}
        let b=if z+step==STEPS{1}else{step};for k in (0..step).step_by(b){ring.push(at(x+k,z+step));}
        let rr=if x+step==STEPS{1}else{step};for k in (0..step).step_by(rr){ring.push(at(x+step,z+step-k));}
        let tt=if z==0{1}else{step};for k in (0..step).step_by(tt){ring.push(at(x+step-k,z));}
        for i in 0..ring.len(){out.extend_from_slice(&[center,ring[i],ring[(i+1)%ring.len()]]);}
    }}out
}
/// Shared low-poly tree: trunk and conical foliage layers, GPU-instanced.
pub fn tree_mesh()->Vec<Vertex>{tree_mesh_lod(false)}
pub fn tree_mesh_lod(coarse:bool)->Vec<Vertex>{
    use glam::Vec3;
    let mut v=Vec::new();
    let mut tri=|a:Vec3,b:Vec3,c:Vec3,color:[f32;3]|{
        let n=(b-a).cross(c-a).normalize_or_zero().to_array();
        for p in [a,b,c]{v.push(Vertex{pos:p.to_array(),normal:n,color});}
    };
    let sides=if coarse{4}else{8};
    for i in 0..sides {
        let a=i as f32*std::f32::consts::TAU/sides as f32;let b=(i+1) as f32*std::f32::consts::TAU/sides as f32;
        let ring=|angle:f32,r:f32,y:f32|Vec3::new(angle.cos()*r,y,angle.sin()*r);
        let p=ring(a,0.23,0.);let q=ring(b,0.23,0.);let r=ring(a,0.16,2.0);let s=ring(b,0.16,2.0);
        tri(p,r,q,[0.28,0.16,0.08]);tri(q,r,s,[0.28,0.16,0.08]);
        for (layer,(rad,y,top,col)) in [(1.65,1.4,if coarse{5.6}else{4.7},[0.13,0.35,0.12]),(1.2,2.8,5.6,[0.20,0.44,0.17])].into_iter().enumerate() {
            if coarse&&layer==1{continue;}
            tri(ring(a,rad,y),Vec3::new(0.,top,0.),ring(b,rad,y),col);
        }
    }v
}

// Chunk-local static geometry. One buffer per chunk, never global f32 coordinates.
// Roads follow the exact terrain triangles, bridges rise over the water plane.
pub fn features(c:&Chunk)->Vec<Vertex>{
    use rust_pet::geography as g;
    use glam::Vec3;
    let ox=(c.cx*SIZE) as f64;let oz=(c.cz*SIZE) as f64;
    if ox>=-CORE as f64&&ox+SIZE as f64<=CORE as f64&&oz>=-CORE as f64&&oz+SIZE as f64<=CORE as f64{return Vec::new();}
    let mut out=Vec::new();
    fn tri(out:&mut Vec<Vertex>,a:Vec3,b:Vec3,c:Vec3,color:[f32;3]){
        let n=(b-a).cross(c-a).normalize_or_zero().to_array();
        for p in [a,b,c]{out.push(Vertex{pos:p.to_array(),normal:n,color});}
    }
    fn quad(o:&mut Vec<Vertex>,a:Vec3,b:Vec3,c:Vec3,d:Vec3,color:[f32;3]){tri(o,a,b,c,color);tri(o,c,b,d,color);}
    fn top(o:&mut Vec<Vertex>,x:f32,z:f32,w:f32,d:f32,y:f32,color:[f32;3]){
        quad(o,Vec3::new(x,y,z),Vec3::new(x,y,z+d),Vec3::new(x+w,y,z),Vec3::new(x+w,y,z+d),color);
    }
    // 8m water cells, level surface; submerged terrain occludes the rectangular
    // tessellation where the bank rises above the water. No terrain replacement.
    for j in 0..16{for i in 0..16{
        let x=i as f64*8.;let z=j as f64*8.;
        if !g::water_possible(ox+x+4.,oz+z+4.){continue}
        let wet=[(x,z),(x+8.,z),(x,z+8.),(x+8.,z+8.)].iter().any(|&(a,b)|g::sample_chunk(c,ox+a,oz+b)<g::WATER_LEVEL);
        if wet{top(&mut out,x as f32,z as f32,8.,8.,g::WATER_LEVEL as f32,[0.16,0.47,0.67]);}
    }}
    // 4m tiles approximate globally defined road strips and cross chunk edges.
    // Use a slight offset from the terrain to avoid z-fighting; over water create a deck.
    let road_height=|x:f64,z:f64|{
        let h=g::sample_chunk(c,ox+x,oz+z);let f=g::surface(ox+x,oz+z);
        let bank=(1.-(f.river.min(f.lake)/12.).clamp(0.,1.))*1.3;
        (h+0.16).max(if f.river.min(f.lake)<12.{g::WATER_LEVEL+0.55+bank}else{h+0.16}) as f32
    };
    for j in 0..32{for i in 0..32{
        let x=i as f64*4.;let z=j as f64*4.;let wx=ox+x+2.;let wz=oz+z+2.;
        if wx.abs().max(wz.abs())<CORE as f64+160.||g::surface(wx,wz).road>0.{continue}
        let p=|a:f64,b:f64|Vec3::new(a as f32,road_height(a,b),b as f32);
        quad(&mut out,p(x,z),p(x,z+4.),p(x+4.,z),p(x+4.,z+4.),[0.32,0.32,0.30]);
    }}
    // Baked simple houses, shops, workshops and halls with walls and pitched roofs.
    for b in g::buildings(c){
        let x=(b.x-ox-b.width/2.) as f32;let z=(b.z-oz-b.depth/2.) as f32;
        let w=b.width as f32;let d=b.depth as f32;let y=b.y as f32-0.6;let h=b.height as f32+0.6;
        let color=match b.kind{g::BuildingKind::House=>[0.82,0.72,0.57],g::BuildingKind::Shop=>[0.70,0.79,0.85],g::BuildingKind::Workshop=>[0.63,0.64,0.58],g::BuildingKind::Hall=>[0.86,0.79,0.65]};
        let p=|a:f32,b:f32,c:f32|Vec3::new(x+a,y+b,z+c);
        quad(&mut out,p(0.,0.,0.),p(0.,h,0.),p(w,0.,0.),p(w,h,0.),color);
        quad(&mut out,p(w,0.,d),p(w,h,d),p(0.,0.,d),p(0.,h,d),color);
        quad(&mut out,p(0.,0.,d),p(0.,h,d),p(0.,0.,0.),p(0.,h,0.),color);
        quad(&mut out,p(w,0.,0.),p(w,h,0.),p(w,0.,d),p(w,h,d),color);
        let ridge=h+2.4;
        let roof=[0.42,0.20,0.14];
        quad(&mut out,p(0.,h,0.),p(0.,h,d),p(w/2.,ridge,0.),p(w/2.,ridge,d),roof);
        quad(&mut out,p(w/2.,ridge,0.),p(w/2.,ridge,d),p(w,h,0.),p(w,h,d),roof);
        tri(&mut out,p(0.,h,0.),p(w/2.,ridge,0.),p(w,h,0.),color);
        tri(&mut out,p(w,h,d),p(w/2.,ridge,d),p(0.,h,d),color);
        for f in [0.20f32,0.65]{let a=w*f;let b=a+w*0.15;
            quad(&mut out,p(a,h*0.43,-0.025),p(a,h*0.72,-0.025),p(b,h*0.43,-0.025),p(b,h*0.72,-0.025),[0.18,0.32,0.43]);
        }
        quad(&mut out,p(w*0.43,0.5,-0.035),p(w*0.43,h*0.48,-0.035),p(w*0.57,0.5,-0.035),p(w*0.57,h*0.48,-0.035),[0.28,0.17,0.09]);
    }
    // Shared deterministic civic landmarks: a cafe and a pocket park.
    let town=g::nearest_settlement(ox+64.,oz+64.);
    for (kind,p) in g::amenity_sites(town).into_iter().enumerate(){
        if p[0]<ox||p[0]>=ox+128.||p[1]<oz||p[1]>=oz+128.||p[0].abs().max(p[1].abs())<CORE as f64+160.{continue;}
        let x=(p[0]-ox) as f32;let z=(p[1]-oz) as f32;let y=g::sample_chunk(c,p[0],p[1]) as f32;
        let cuboid=|o:&mut Vec<Vertex>,cx:f32,cz:f32,w:f32,d:f32,bottom:f32,h:f32,col:[f32;3]|{
            let q=|a:f32,b:f32,c:f32|Vec3::new(cx+a,bottom+b,cz+c);
            let (a,b)=(-w/2.,w/2.);let (l,r)=(-d/2.,d/2.);
            quad(o,q(a,0.,l),q(a,h,l),q(b,0.,l),q(b,h,l),col);
            quad(o,q(b,0.,r),q(b,h,r),q(a,0.,r),q(a,h,r),col);
            quad(o,q(a,0.,r),q(a,h,r),q(a,0.,l),q(a,h,l),col);
            quad(o,q(b,0.,l),q(b,h,l),q(b,0.,r),q(b,h,r),col);
            top(o,cx+a,cz+l,w,d,bottom+h,col);
        };
        cuboid(&mut out,x,z,14.,14.,y-0.20,0.45,[0.62,0.59,0.52]);
        if kind==0{
            cuboid(&mut out,x,z+1.,10.,8.,y+0.25,0.12,[0.83,0.74,0.59]);
            cuboid(&mut out,x,z+4.9,10.,0.25,y+0.37,3.3,[0.90,0.83,0.66]);
            for a in [-4.9,4.9]{cuboid(&mut out,x+a,z+1.,0.25,8.,y+0.37,1.8,[0.90,0.83,0.66]);}
            cuboid(&mut out,x,z+3.6,7.,1.0,y+0.37,1.15,[0.35,0.48,0.36]);
            for a in [-2.5,2.5]{cuboid(&mut out,x+a,z,0.25,0.25,y+0.37,1.0,[0.45,0.28,0.16]);cuboid(&mut out,x+a,z,1.8,1.8,y+1.37,0.12,[0.64,0.40,0.22]);for b in [-1.3,1.3]{cuboid(&mut out,x+a,z+b,0.65,0.65,y+0.37,0.65,[0.32,0.50,0.45]);}}
            cuboid(&mut out,x,z-3.4,10.5,1.4,y+3.0,0.40,[0.88,0.34,0.20]);
            for a in [-3.2,3.2]{cuboid(&mut out,x+a,z-3.08,2.4,0.12,y+1.2,1.8,[0.16,0.37,0.48]);}
            // Open doorway provides a view of the furnished interior.
            cuboid(&mut out,x,z-3.2,4.,0.2,y+3.65,0.55,[0.98,0.73,0.30]);
        }else{
            cuboid(&mut out,x,z,12.,12.,y+0.25,0.10,[0.34,0.55,0.23]);
            cuboid(&mut out,x,z,5.,5.,y+0.35,0.35,[0.55,0.58,0.61]);
            cuboid(&mut out,x,z,4.2,4.2,y+0.7,0.05,[0.12,0.49,0.73]);
            cuboid(&mut out,x,z,0.55,0.55,y+0.75,1.3,[0.69,0.74,0.76]);
            // Fixed foundation for the separately animated carousel.
            cuboid(&mut out,x-4.,z+3.,4.6,4.6,y+0.25,0.15,[0.55,0.54,0.50]);
            // Small play structure with stairs, raised platform and slide.
            cuboid(&mut out,x+4.,z+3.,2.2,2.2,y+0.35,1.5,[0.90,0.48,0.22]);
            for k in 0..4{cuboid(&mut out,x+4.,z+1.5-k as f32*0.42,1.2,0.44,y+0.35,1.2-k as f32*0.28,[0.87,0.69,0.31]);}
            for a in [-4.1,4.1]{
                cuboid(&mut out,x+a,z-2.,2.4,0.7,y+0.35,0.65,[0.48,0.26,0.13]);
                cuboid(&mut out,x+a,z-1.7,2.4,0.2,y+1.0,0.55,[0.48,0.26,0.13]);
            }
        }
    }
    debug_assert!(out.len()<=MAX_FEATURE_VERTICES);
    out
}

#[cfg(test)] mod tests{
    use super::*;
    #[test] fn bounded_and_negative(){let p=plan(-0.1,-0.1);assert_eq!(p.len(),169);assert_eq!(p[0],(-1,-1));assert_eq!(p.iter().collect::<std::collections::HashSet<_>>().len(),169);}
    #[test] fn far_origin(){let o=origin(1_000_000_001.,-1_000_000_001.);assert_eq!(relative(1_000_000_001.,-1_000_000_001.,o),[1.,127.]);}
    #[test] fn mesh_edges(){let a=mesh(&chunk((20,-20)));let b=mesh(&chunk((21,-20)));for z in 0..=STEPS{let u=a[z*(STEPS+1)+STEPS];let v=b[z*(STEPS+1)];assert_eq!(u.pos[1],v.pos[1]);assert_eq!(u.normal,v.normal);assert_eq!(u.color,v.color);}}
    #[test] fn feature_mesh(){let c=chunk((23,23));let v=features(&c);assert!(!v.is_empty());assert!(v.len()<=MAX_FEATURE_VERTICES&&v.len()%3==0);assert!(v.iter().all(|v|v.pos.iter().chain(v.normal.iter()).all(|x|x.is_finite())));assert!(features(&chunk((0,0))).is_empty());}
    #[test] fn lod_edges(){
        let a=lod_indices(0);let b=lod_indices(1);let c=lod_indices(2);
        assert!(a.len()>b.len()&&b.len()>c.len());
        for idx in [&b,&c]{let used:std::collections::HashSet<_>=idx.iter().copied().collect();
            for i in 0..=16u16{for p in [i,272+i,17*i,17*i+16]{assert!(used.contains(&p));}}
            for tri in idx.chunks_exact(3){let p=|i:u16|((i%17) as i32,(i/17) as i32);
                let (a,b,c)=(p(tri[0]),p(tri[1]),p(tri[2]));assert!((b.1-a.1)*(c.0-a.0)-(b.0-a.0)*(c.1-a.1)>0);}
        }assert!(tree_mesh_lod(true).len()<tree_mesh().len());
    }
    #[test] fn geometry(){assert_eq!(mesh(&chunk((0,0))).len(),289);let i=indices();assert_eq!(i.len(),1536);assert!(i.iter().all(|x|*x<289));assert!(tree_mesh().iter().all(|v|v.normal.iter().all(|x|x.is_finite())));}
}
