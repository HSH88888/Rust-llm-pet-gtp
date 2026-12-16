//! A single CPU producer; at most six requests in flight. GPU upload is render-thread only.
use crate::terrain as t;
use std::{sync::mpsc::{self,SyncSender,Receiver,TrySendError},thread::{self,JoinHandle}};
pub const MAX_PENDING:usize=6;
pub struct Prepared{
    pub key:t::Key,pub epoch:u64,pub vertices:Vec<t::Vertex>,pub features:Vec<t::Vertex>,
    pub trees:Vec<[f64;5]>,pub low:f32,pub high:f32
}
impl Prepared{pub fn bytes(&self)->usize{(self.vertices.len()+self.features.len())*std::mem::size_of::<t::Vertex>()}}
pub struct Worker{tx:Option<SyncSender<(t::Key,u64)>>,rx:Receiver<Prepared>,join:Option<JoinHandle<()>>}
impl Worker{
    pub fn new()->Self{
        let (tx,work)=mpsc::sync_channel::<(t::Key,u64)>(MAX_PENDING);
        let (ready,rx)=mpsc::channel();
        let join=thread::spawn(move||while let Ok((key,epoch))=work.recv(){
            let c=t::chunk(key);let vertices=t::mesh(&c);let features=t::features(&c);
            let mut low=f32::INFINITY;let mut high=f32::NEG_INFINITY;
            for v in vertices.iter().chain(&features){low=low.min(v.pos[1]);high=high.max(v.pos[1]);}
            for tree in &c.trees{low=low.min(tree[1] as f32);high=high.max((tree[1]+6.*tree[3]) as f32);}
            if ready.send(Prepared{key,epoch,vertices,features,trees:c.trees,low,high}).is_err(){break;}
        });
        Self{tx:Some(tx),rx,join:Some(join)}
    }
    pub fn request(&self,key:t::Key,epoch:u64)->bool{match self.tx.as_ref().unwrap().try_send((key,epoch)){Ok(())=>true,Err(TrySendError::Full(_)|TrySendError::Disconnected(_))=>false}}
    pub fn receive(&self)->Option<Prepared>{self.rx.try_recv().ok()}
}
impl Drop for Worker{fn drop(&mut self){self.tx.take();if let Some(j)=self.join.take(){let _=j.join();}}}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn background_job(){let w=Worker::new();assert!(w.request((-24,24),7));let start=std::time::Instant::now();loop{if let Some(p)=w.receive(){assert_eq!(p.key,(-24,24));assert_eq!(p.epoch,7);assert_eq!(p.vertices.len(),289);assert!(p.low.is_finite()&&p.high>=p.low);break;}assert!(start.elapsed()<std::time::Duration::from_secs(10));thread::sleep(std::time::Duration::from_millis(2));}}
}
