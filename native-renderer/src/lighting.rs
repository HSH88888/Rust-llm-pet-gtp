//! Time-of-day light in linear color space and a stabilized sun shadow projection.
use glam::{Mat4,Vec3};
pub struct Lighting{pub direction:Vec3,pub color:Vec3,pub sky:Vec3,pub intensity:f32,pub ambient:f32,pub exposure:f32}
impl Lighting{
    pub fn at(hour:f32)->Self{
        let a=(hour.rem_euclid(24.)-6.)*std::f32::consts::TAU/24.;
        let elev=a.sin();let day=(elev*5.+0.15).clamp(0.,1.);let warmth=(1.-elev.max(0.)).powi(3);
        let direction=Vec3::new(a.cos()*0.84,elev.max(0.10),0.48).normalize();
        let color=Vec3::new(1.,0.97-0.26*warmth,0.90-0.46*warmth);
        let sky=Vec3::new(0.018,0.029,0.066).lerp(Vec3::new(0.42,0.65,0.93),day)
            +Vec3::new(0.32,0.10,0.025)*(warmth*day*(1.-day*0.65));
        Self{direction,color,sky,intensity:3.5*elev.max(0.).sqrt(),ambient:0.07+0.37*day,exposure:1.0+0.5*(1.-day)}
    }
    pub fn shadow_matrix(&self,target:Vec3,resolution:u32)->Mat4{
        let half=240.;let texel=2.*half/resolution as f32;
        let right=Vec3::Y.cross(self.direction).normalize_or_zero();
        let up=self.direction.cross(right);
        let snapped=target+right*((target.dot(right)/texel).round()*texel-target.dot(right))
            +up*((target.dot(up)/texel).round()*texel-target.dot(up));
        Mat4::orthographic_rh(-half,half,-half,half,1.,1000.)*Mat4::look_at_rh(snapped+self.direction*480.,snapped,Vec3::Y)
    }
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn daylight_and_night(){let n=Lighting::at(12.);let m=Lighting::at(0.);assert!(n.intensity>3.);assert_eq!(m.intensity,0.);assert!(n.ambient>m.ambient);assert_eq!(Lighting::at(36.).intensity,n.intensity);}
    #[test]fn shadow_finite(){for h in 0..24{let l=Lighting::at(h as f32);let p=l.shadow_matrix(Vec3::new(64.,8.,-64.),2048);assert!(p.to_cols_array().iter().all(|x|x.is_finite()));let t=p.project_point3(Vec3::new(64.,8.,-64.));assert!(t.x.abs()<0.01&&t.y.abs()<0.01&&(0.0..=1.0).contains(&t.z));}}
}
