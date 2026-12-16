//! Stateless world geography. Integer region identities and global-coordinate fields
//! keep settlements, roads and water consistent across independently generated chunks.
use crate::infinite_map::{self as terrain, CORE, SIZE, STEPS, Chunk};

pub const REGION:i64=2048;
pub const WATER_LEVEL:f64=5.0;
pub const WORLD_GENERATION_VERSION:u32=2;
pub const MAX_BUILDINGS:usize=64;
const SEED:u64=0x4754505f574f524c;
#[derive(Debug,Clone,Copy,PartialEq,Eq,Hash)]pub struct RegionId(pub i64,pub i64);
#[derive(Debug,Clone,Copy,PartialEq,Eq)]pub enum SettlementKind{Hamlet,Village,Town}
#[derive(Debug,Clone,Copy,PartialEq)]pub struct Settlement{pub id:RegionId,pub x:f64,pub z:f64,pub radius:f64,pub kind:SettlementKind,pub plateau:f64}
#[derive(Debug,Clone,Copy,PartialEq,Eq)]pub enum BuildingKind{House,Shop,Workshop,Hall}
#[derive(Debug,Clone,Copy,PartialEq)]pub struct Building{pub id:(RegionId,i64,i64),pub x:f64,pub y:f64,pub z:f64,pub width:f64,pub depth:f64,pub height:f64,pub kind:BuildingKind}
#[derive(Debug,Clone,Copy,PartialEq)]pub struct Surface{pub road:f64,pub river:f64,pub lake:f64,pub town:f64}
fn random(x:i64,z:i64,s:u64)->f64{terrain::random(x,z,SEED^s)}
fn smooth(t:f64)->f64{let t=t.clamp(0.,1.);t*t*(3.-2.*t)}
fn mix(a:f64,b:f64,t:f64)->f64{a+(b-a)*t}
fn enabled(x:f64,z:f64)->f64{smooth((x.abs().max(z.abs())-CORE as f64)/160.)}
fn region(v:f64)->i64{(v/REGION as f64).floor() as i64}
fn axis(v:f64)->f64{(v.rem_euclid(REGION as f64)-REGION as f64*0.5).abs()}
pub fn settlement(id:RegionId)->Settlement{
    let x=(id.0 as f64+0.5)*REGION as f64;let z=(id.1 as f64+0.5)*REGION as f64;
    let r=random(id.0,id.1,11);
    let (kind,radius)=if r<0.30{(SettlementKind::Hamlet,80.)}else if r<0.85{(SettlementKind::Village,144.)}else{(SettlementKind::Town,208.)};
    Settlement{id,x,z,radius,kind,plateau:16.+random(id.0,id.1,12)*8.}
}
pub fn nearest_settlement(x:f64,z:f64)->Settlement{settlement(RegionId(region(x),region(z)))}
/// Two small public facilities in every generated settlement; centers are off
/// the central street, and residents use the nearby sidewalk/street access.
pub fn amenity_sites(s:Settlement)->[[f64;2];2]{[[s.x+20.,s.z+10.],[s.x-20.,s.z+10.]]}
/// A continuous north-south river in each region column, with a seeded meander.
pub fn river_center(column:i64,z:f64)->f64{
    let phase=random(column,0,23)*std::f64::consts::TAU;
    column as f64*REGION as f64+400.+76.*(z/290.+phase).sin()+29.*(z/113.+phase*0.7).sin()
}
pub fn river_width(column:i64,z:f64)->f64{22.+8.*(z/391.+random(column,0,24)*6.28).sin()}
fn river_distance(x:f64,z:f64)->f64{let c=region(x);(x-river_center(c,z)).abs()-river_width(c,z)*0.5}
fn lake_distance(x:f64,z:f64)->f64{
    let id=RegionId(region(x),region(z));
    let cx=id.0 as f64*REGION as f64+1536.+random(id.0,id.1,31)*110.;
    let cz=id.1 as f64*REGION as f64+450.+random(id.0,id.1,32)*120.;
    let rx=76.+random(id.0,id.1,33)*84.;let rz=58.+random(id.0,id.1,34)*68.;
    (((x-cx)/rx).powi(2)+((z-cz)/rz).powi(2)).sqrt()*rx-rx
}
pub fn surface(x:f64,z:f64)->Surface{
    let s=nearest_settlement(x,z);let dx=x-s.x;let dz=z-s.z;let town=(dx*dx+dz*dz).sqrt()-s.radius;
    let mut road=axis(x).min(axis(z))-5.;
    if town<8.{
        // Neighborhood grid connects directly to the region's two trunk roads.
        if dx.abs()<s.radius-12.&&dz.abs()<s.radius-12.{
            let a=(dx+16.).rem_euclid(32.)-16.;let b=(dz+16.).rem_euclid(32.)-16.;
            road=road.min(a.abs().min(b.abs())-3.);
        }
    }
    Surface{road,river:river_distance(x,z),lake:lake_distance(x,z),town}
}
pub fn height(x:f64,z:f64,base:f64)->f64{
    let fade=enabled(x,z);if fade==0.{return base}
    let s=nearest_settlement(x,z);let f=surface(x,z);
    // Regional ridges, softened around villages, river valleys and lakes.
    let ridge=1.-(2.*terrain::noise(x,z,1100.,SEED^81)-1.).abs();
    let mountain=terrain::noise(x,z,2600.,SEED^82);
    let mut h=base+fade*ridge.powi(4)*90.*smooth((mountain-0.36)/0.48);
    h=mix(h,s.plateau,fade*(1.-smooth((f.town+12.)/88.)));
    let water=f.river.min(f.lake);
    let valley=1.-smooth((water+5.)/28.);
    h=mix(h,WATER_LEVEL-3.0,fade*valley);
    h
}
pub fn vegetation_allowed(x:f64,z:f64)->bool{let f=surface(x,z);f.road>4.&&f.river>9.&&f.lake>9.&&f.town>8.}
pub fn water_possible(x:f64,z:f64)->bool{enabled(x,z)>0.999&&surface(x,z).river.min(surface(x,z).lake)<18.}
pub fn buildings(c:&Chunk)->Vec<Building>{
    let ox=c.cx*SIZE;let oz=c.cz*SIZE;let mut out=Vec::new();
    // Global 32 m lots, half-open ownership prevents duplicate buildings.
    for gz in (oz.div_euclid(32)-1)..=(oz+SIZE).div_euclid(32){
        for gx in (ox.div_euclid(32)-1)..=(ox+SIZE).div_euclid(32){
            let x=(gx*32+16) as f64;let z=(gz*32+16) as f64;
            if x<ox as f64||x>=(ox+SIZE) as f64||z<oz as f64||z>=(oz+SIZE) as f64||enabled(x,z)<0.999{continue}
            let s=nearest_settlement(x,z);let f=surface(x,z);
            if (x-s.x).abs()<40.&&(z-s.z).abs()<26.{continue;}
            if f.town> -18.||f.road<7.||f.river<22.||f.lake<22.||random(gx,gz,51)<0.15{continue}
            let r=random(gx,gz,52);
            let kind=if r<0.64{BuildingKind::House}else if r<0.80{BuildingKind::Shop}else if r<0.94{BuildingKind::Workshop}else{BuildingKind::Hall};
            let width=10.+random(gx,gz,53)*6.;let depth=10.+random(gx,gz,54)*6.;
            let h=match kind{BuildingKind::House=>5.+random(gx,gz,55)*4.,BuildingKind::Shop=>8.,BuildingKind::Workshop=>6.,BuildingKind::Hall=>12.};
            out.push(Building{id:(s.id,gx,gz),x,y:sample_chunk(c,x,z),z,width,depth,height:h,kind});
        }
    }out
}
/// Same triangle interpolation used by GPU terrain, so geometry rests on its mesh.
pub fn sample_chunk(c:&Chunk,x:f64,z:f64)->f64{
    let u=((x-(c.cx*SIZE) as f64)/SIZE as f64*STEPS as f64).clamp(0.,STEPS as f64);
    let v=((z-(c.cz*SIZE) as f64)/SIZE as f64*STEPS as f64).clamp(0.,STEPS as f64);
    let i=(u.floor() as usize).min(STEPS-1);let j=(v.floor() as usize).min(STEPS-1);
    let u=u-i as f64;let v=v-j as f64;let n=STEPS+1;
    let a=c.heights[j*n+i];let b=c.heights[j*n+i+1];let d=c.heights[(j+1)*n+i];let e=c.heights[(j+1)*n+i+1];
    if u+v<=1.{a+(b-a)*u+(d-a)*v}else{e+(d-e)*(1.-u)+(b-e)*(1.-v)}
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn stable_regions(){let a=settlement(RegionId(-19,27));assert_eq!(a,settlement(a.id));assert_ne!(a.id,settlement(RegionId(-18,27)).id);assert_eq!(nearest_settlement(a.x,a.z),a);}
    #[test]fn roads_connect_regions(){for n in -5..5{let x=(n as f64+0.5)*REGION as f64;for z in [-4096.1,-4096.,-4095.9,0.,2048.]{assert!(surface(x,z).road<0.);}}}
    #[test]fn river_is_continuous(){for c in -4..4{let a=river_center(c,2048.-0.001);let b=river_center(c,2048.+0.001);assert!((a-b).abs()<0.01);assert!(surface(a,2048.).river<0.);}}
    #[test]fn lake_basin_and_core(){let id=RegionId(3,-4);let x=id.0 as f64*REGION as f64+1536.+random(id.0,id.1,31)*110.;let z=id.1 as f64*REGION as f64+450.+random(id.0,id.1,32)*120.;assert!(terrain::height(x,z)<WATER_LEVEL);assert_eq!(terrain::height(0.,0.),-0.06);}
    #[test]fn lots_unique_and_bounded(){let mut ids=std::collections::HashSet::new();let mut count=0;for x in 22..26{for z in 22..26{let c=terrain::generate(x,z).unwrap();for b in buildings(&c){assert!(ids.insert(b.id));assert!(b.x>=(x*SIZE) as f64&&b.x<((x+1)*SIZE) as f64);assert!(b.y.is_finite());count+=1;}assert!(buildings(&c).len()<=MAX_BUILDINGS);}}assert!(count>0);}
}
