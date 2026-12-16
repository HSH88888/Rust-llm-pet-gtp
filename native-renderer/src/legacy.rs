//! Original authored mesh and live snapshot reader; no duplicate simulation writer.
use crate::terrain::Vertex;
use serde::Deserialize;
use std::{fs,io::{self,Read},path::Path};
pub const MAX_BYTES:u64=128*1024*1024;
pub const PETS:usize=rust_pet::world::ACTOR_COUNT;
pub struct Meshes{pub town:Vec<Vertex>,pub pets:Vec<Vec<Vertex>>}
fn invalid()->io::Error{io::Error::new(io::ErrorKind::InvalidData,"invalid village mesh or snapshot")}
pub fn read_mesh(path:&Path)->io::Result<Meshes>{
    let f=fs::File::open(path)?;if f.metadata()?.len()>MAX_BYTES{return Err(invalid());}
    let mut reader=io::BufReader::new(f);let mut magic=[0;8];reader.read_exact(&mut magic)?;
    if &magic!=b"GTPVIL1\0"{return Err(invalid());}
    let mut town=Vec::new();let mut pets=(0..PETS).map(|_|Vec::new()).collect::<Vec<_>>();let mut total=8u64;
    loop{
        let mut h=[0;8];reader.read_exact(&mut h)?;total+=8;
        let id=i32::from_le_bytes(h[..4].try_into().unwrap());let n=u32::from_le_bytes(h[4..].try_into().unwrap()) as usize;
        if id==-2&&n==0{let mut tail=[0];if reader.read(&mut tail)?!=0{return Err(invalid());}break;}
        if n==0||n>4095||n%3!=0||id< -1||id>=PETS as i32{return Err(invalid());}
        total+=n as u64*36;if total>MAX_BYTES{return Err(invalid());}
        let mut data=vec![0;n*36];reader.read_exact(&mut data)?;
        let target=if id==-1{&mut town}else{&mut pets[id as usize]};
        for v in data.chunks_exact(36){
            let a:[f32;9]=std::array::from_fn(|i|f32::from_le_bytes(v[i*4..i*4+4].try_into().unwrap()));
            if a.iter().any(|x|!x.is_finite())||a[..3].iter().any(|x|x.abs()>6000.)||a[3..6].iter().any(|x|x.abs()>1.1)||a[6..].iter().any(|x|*x<0.||*x>8.){return Err(invalid());}
            target.push(Vertex{pos:[a[0],a[1],a[2]],normal:[a[3],a[4],a[5]],color:[a[6],a[7],a[8]]});
        }
    }
    if town.is_empty()||pets.iter().any(Vec::is_empty){return Err(invalid());}Ok(Meshes{town,pets})
}
#[derive(Clone,Debug,Deserialize)]
pub struct Pet{pub id:usize,pub x:f64,pub y:f64,pub z:f64,pub yaw:f32,#[serde(rename="atHome")]pub at_home:bool}
#[derive(Clone,Debug,Default,Deserialize)]
pub struct Frame{pub pets:Vec<Pet>}
pub fn read_frame(path:&Path)->io::Result<Frame>{
    let f=fs::File::open(path)?;if f.metadata()?.len()>4*1024*1024{return Err(invalid());}
    let frame:Frame=serde_json::from_reader(f).map_err(|_|invalid())?;
    if frame.pets.len()!=PETS||frame.pets.iter().enumerate().any(|(i,p)|i!=p.id||![p.x,p.y,p.z,p.yaw as f64].iter().all(|v|v.is_finite())||p.x.abs()>6000.||p.y.abs()>6000.||p.z.abs()>6000.){return Err(invalid());}Ok(frame)
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn original_geometry_roundtrip(){
        let path=std::env::temp_dir().join(format!("gtp-village-{}.bin",std::process::id()));let mut data=b"GTPVIL1\0".to_vec();
        for id in -1i32..PETS as i32{data.extend_from_slice(&id.to_le_bytes());data.extend_from_slice(&3u32.to_le_bytes());
            for _ in 0..3{for v in [1f32,2.,3.,0.,1.,0.,0.5,0.6,0.7]{data.extend_from_slice(&v.to_le_bytes());}}}
        data.extend_from_slice(&(-2i32).to_le_bytes());data.extend_from_slice(&0u32.to_le_bytes());
        fs::write(&path,&data).unwrap();let m=read_mesh(&path).unwrap();assert_eq!(m.town.len(),3);assert_eq!(m.pets.len(),PETS);
        data.pop();fs::write(&path,&data).unwrap();assert!(read_mesh(&path).is_err());fs::remove_file(path).unwrap();
    }
    #[test]fn original_world_snapshot(){
        let w=rust_pet::world::World::in_memory();let f:Frame=serde_json::from_str(&rust_pet::json::world_json(&w)).unwrap();
        assert_eq!(f.pets.len(),PETS);assert_eq!(f.pets[0].id,0);
    }
}
