//! Deterministic world chunks, independent of Android and rendering.
use std::fmt::Write;
pub const SIZE: i64 = 128;
pub const STEPS: usize = 16;
/// Preserve the entire authored town, lake, river and outer forest.
pub const CORE: i64 = 640;
pub const MAX_CHUNK: i64 = 8_000_000;
const SEED: u64 = 0x6774_7020_3230_3236;
pub(crate) fn random(x:i64,z:i64,s:u64)->f64 {
    let mut n=(x as u64).wrapping_mul(0x9e3779b97f4a7c15)^(z as u64).wrapping_mul(0xd6e8feb86659fd93)^s;
    n^=n>>30;n=n.wrapping_mul(0xbf58476d1ce4e5b9);n^=n>>27;n=n.wrapping_mul(0x94d049bb133111eb);n^=n>>31;
    (n>>11) as f64/9007199254740992.0
}
fn smooth(t:f64)->f64{let t=t.clamp(0.0,1.0);t*t*(3.0-2.0*t)}
fn lerp(a:f64,b:f64,t:f64)->f64{a+(b-a)*t}
pub(crate) fn noise(x:f64,z:f64,scale:f64,s:u64)->f64{
    let x=x/scale;let z=z/scale;let a=x.floor() as i64;let b=z.floor() as i64;
    let u=smooth(x-a as f64);let v=smooth(z-b as f64);
    lerp(lerp(random(a,b,s),random(a+1,b,s),u),lerp(random(a,b+1,s),random(a+1,b+1,s),u),v)
}
fn fade(x:f64,z:f64)->f64{smooth((x.abs().max(z.abs())-CORE as f64)/160.0)}
pub fn height(x:f64,z:f64)->f64{let base=-0.06+fade(x,z)*(4.0+45.0*noise(x,z,480.0,SEED).powi(3)+8.0*noise(x,z,96.0,SEED^11)+1.8*noise(x,z,28.0,SEED^31));crate::geography::height(x,z,base)}
fn color(x:f64,z:f64)->[f64;3]{
    let a=noise(x,z,160.0,SEED^4);let b=noise(x,z,27.0,SEED^8);
    let grass=[0.30+0.15*a,0.46+0.14*a,0.19+0.09*b];let rock=[0.47,0.46,0.39];
    let t=smooth((height(x,z)-20.0)/20.0);let mut c=[0.0;3];
    for i in 0..3{c[i]=lerp([0.498,0.722,0.341][i],lerp(grass[i],rock[i],t),fade(x,z));}c
}
#[derive(Debug,Clone,PartialEq)]
pub struct Chunk{pub cx:i64,pub cz:i64,pub heights:Vec<f64>,pub normals:Vec<[f64;3]>,pub colors:Vec<[f64;3]>,pub trees:Vec<[f64;5]>}
pub fn generate(cx:i64,cz:i64)->Option<Chunk>{
    if !(-MAX_CHUNK..=MAX_CHUNK).contains(&cx)||!(-MAX_CHUNK..=MAX_CHUNK).contains(&cz){return None}
    let x0=cx*SIZE;let z0=cz*SIZE;if x0>=-CORE&&x0+SIZE<=CORE&&z0>=-CORE&&z0+SIZE<=CORE{return None}
    let mut c=Chunk{cx,cz,heights:Vec::new(),normals:Vec::new(),colors:Vec::new(),trees:Vec::new()};
    let cell=SIZE as f64/STEPS as f64;let ox=x0 as f64;let oz=z0 as f64;
    for j in 0..=STEPS{for i in 0..=STEPS{
        let x=ox+i as f64*cell;let z=oz+j as f64*cell;let nx=height(x-1.0,z)-height(x+1.0,z);let nz=height(x,z-1.0)-height(x,z+1.0);let l=(nx*nx+4.0+nz*nz).sqrt();
        c.heights.push(height(x,z));c.normals.push([nx/l,2.0/l,nz/l]);c.colors.push(color(x,z));
    }}
    for j in 0..6{for i in 0..6{
        let gx=cx*6+i;let gz=cz*6+j;let s=SEED^0x54524545;
        let x=(i as f64+0.15+0.7*random(gx,gz,s))*SIZE as f64/6.0;let z=(j as f64+0.15+0.7*random(gx,gz,s^1))*SIZE as f64/6.0;
        let wx=ox+x;let wz=oz+z;if fade(wx,wz)<0.45||!crate::geography::vegetation_allowed(wx,wz)||random(gx,gz,s^2)>noise(wx,wz,220.0,s^3)*0.8{continue}
        let ix=(x/cell).floor() as usize;let iz=(z/cell).floor() as usize;let u=x/cell-ix as f64;let v=z/cell-iz as f64;
        let a=c.heights[iz*(STEPS+1)+ix];let b=c.heights[iz*(STEPS+1)+ix+1];let d=c.heights[(iz+1)*(STEPS+1)+ix];let e=c.heights[(iz+1)*(STEPS+1)+ix+1];
        let y=if u+v<=1.0{a+(b-a)*u+(d-a)*v}else{e+(d-e)*(1.0-u)+(b-e)*(1.0-v)};
        c.trees.push([x,y,z,0.7+1.1*random(gx,gz,s^4),if noise(wx,wz,350.0,s^5)>0.53{1.0}else{0.0}]);
    }}Some(c)
}
pub fn chunk_json(cx:i64,cz:i64)->String{
    let Some(c)=generate(cx,cz) else{return "null".into()};
    let mut out=format!("{{\"cx\":{},\"cz\":{},\"size\":{},\"steps\":{},\"h\":[",cx,cz,SIZE,STEPS);
    for(i,v)in c.heights.iter().enumerate(){if i>0{out.push(',')}let _=write!(out,"{:.4}",v);}
    out.push_str("],\"n\":[");for(i,v)in c.normals.iter().flatten().enumerate(){if i>0{out.push(',')}let _=write!(out,"{:.5}",v);}
    out.push_str("],\"c\":[");for(i,v)in c.colors.iter().flatten().enumerate(){if i>0{out.push(',')}let _=write!(out,"{:.4}",v);}
    out.push_str("],\"trees\":[");for(i,t)in c.trees.iter().enumerate(){if i>0{out.push(',')}let _=write!(out,"[{:.3},{:.3},{:.3},{:.3},{}]",t[0],t[1],t[2],t[3],t[4] as u8);}
    out.push_str("]}");out
}
#[cfg(test)] mod tests {
    use super::*;
    #[test] fn deterministic(){assert_eq!(generate(-50,40),generate(-50,40));assert_ne!(generate(-50,40),generate(-51,40));}
    #[test] fn core_guard(){assert!(generate(-5,4).is_none());assert!(generate(5,4).is_some());assert_eq!(height(640.0,0.0),-0.06);}
    #[test] fn edges(){let a=generate(-40,50).unwrap();let b=generate(-39,50).unwrap();for j in 0..=STEPS{let i=j*(STEPS+1);assert_eq!(a.heights[i+STEPS],b.heights[i]);assert_eq!(a.normals[i+STEPS],b.normals[i]);assert_eq!(a.colors[i+STEPS],b.colors[i]);}}
    #[test] fn north_south_edges(){let a=generate(-50,-60).unwrap();let b=generate(-50,-59).unwrap();for i in 0..=STEPS{let k=STEPS*(STEPS+1)+i;assert_eq!(a.heights[k],b.heights[i]);assert_eq!(a.normals[k],b.normals[i]);assert_eq!(a.colors[k],b.colors[i]);}}
    #[test] fn bounds(){let c=generate(MAX_CHUNK,-MAX_CHUNK).unwrap();assert_eq!(c.heights.len(),289);assert!(c.heights.iter().all(|v|v.is_finite()));assert!(c.trees.len()<=36);assert!(generate(i64::MAX,0).is_none());}
    #[test] fn json(){assert_eq!(chunk_json(0,0),"null");assert!(chunk_json(5,5).starts_with("{\"cx\":5"));}
}
