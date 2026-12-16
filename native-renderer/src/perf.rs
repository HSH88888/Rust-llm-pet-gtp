//! Frame pacing, conservative clip-space culling and bounded geometry accounting.
use glam::{Mat4,Vec3,Vec4};
pub const GEOMETRY_BUDGET:usize=64*1024*1024;
pub const MIN_SCALE:f32=0.5;
pub const MAX_SCALE:f32=1.0;
pub const TARGET_FPS:f64=60.;
pub fn scaled(w:u32,h:u32,scale:f32)->(u32,u32){
    let s=scale.clamp(MIN_SCALE,MAX_SCALE);
    (((w as f32*s).round() as u32).max(1),((h as f32*s).round() as u32).max(1))
}
#[derive(Debug,Clone,Copy,Default)]
pub struct Stats{
    pub fps:f64,pub frame_ms:f64,pub scale:f32,pub resident:usize,pub pending:usize,
    pub visible:usize,pub lod:[usize;3],pub trees:usize,pub draws:usize,
    pub triangles:usize,pub geometry_bytes:usize,pub render_target_bytes:usize,
    pub budget_dropped:usize,pub width:u32,pub height:u32
}
pub struct Resolution{pub scale:f32,pub fps:f64,pub frame_ms:f64,sum:f64,frames:u32,slow:u8,fast:u8}
impl Resolution{
    pub fn new(scale:f32)->Self{Self{scale:scale.clamp(MIN_SCALE,MAX_SCALE),fps:0.,frame_ms:0.,sum:0.,frames:0,slow:0,fast:0}}
    /// Presentation cadence, including CPU, GPU and vsync. Not GPU timestamp duration.
    /// One-second windows, hysteresis before increasing quality; no per-frame reallocations.
    pub fn sample(&mut self,seconds:f64)->bool{
        if !seconds.is_finite()||seconds<=0.||seconds>0.5{return false;}
        self.sum+=seconds;self.frames+=1;
        if self.sum<1.0{return false;}
        self.fps=self.frames as f64/self.sum;self.frame_ms=1000.*self.sum/self.frames as f64;
        self.sum=0.;self.frames=0;
        let old=self.scale;
        if self.fps<TARGET_FPS*0.85{self.slow+=1;self.fast=0;if self.slow>=2{self.scale=(self.scale-0.1).max(MIN_SCALE);self.slow=0;}}
        else if self.fps>TARGET_FPS*0.97{self.fast+=1;self.slow=0;if self.fast>=4{self.scale=(self.scale+0.05).min(MAX_SCALE);self.fast=0;}}
        else{self.slow=0;self.fast=0;}
        (old-self.scale).abs()>0.001
    }
}
/// Reject only when all eight corners are outside the same clip plane.
pub fn visible(vp:Mat4,min:Vec3,max:Vec3)->bool{
    let mut outside=[true;6];
    for x in [min.x,max.x]{for y in [min.y,max.y]{for z in [min.z,max.z]{
        let q=vp*Vec4::new(x,y,z,1.);
        let b=[q.x < -q.w,q.x>q.w,q.y < -q.w,q.y>q.w,q.z<0.,q.z>q.w];
        for i in 0..6{outside[i]&=b[i];}
    }}}
    !outside.iter().any(|x|*x)
}
pub fn lod(distance:f64,features:bool)->usize{if features||distance<260.{0}else if distance<520.{1}else{2}}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn resolution_bounds(){let mut r=Resolution::new(1.);for _ in 0..900{r.sample(1./30.);}assert!((r.scale-0.5).abs()<0.001);for _ in 0..3600{r.sample(1./60.);}assert!((r.scale-1.).abs()<0.001);assert_eq!(scaled(1920,1080,0.5),(960,540));}
    #[test]fn clip(){let vp=Mat4::IDENTITY;assert!(visible(vp,Vec3::new(-0.5,-0.5,0.1),Vec3::new(0.5,0.5,0.9)));assert!(!visible(vp,Vec3::new(2.,0.,0.2),Vec3::new(3.,1.,0.8)));assert!(visible(vp,Vec3::new(-2.,-2.,-1.),Vec3::new(2.,2.,2.)));}
    #[test]fn levels(){assert_eq!(lod(100.,false),0);assert_eq!(lod(300.,false),1);assert_eq!(lod(600.,false),2);assert_eq!(lod(600.,true),0);}
}
