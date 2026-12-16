// Cook-Torrance GGX direct light, hemisphere ambient and filtered sun shadows.
struct Camera { view_proj:mat4x4<f32>, light_view_proj:mat4x4<f32>, eye:vec4<f32>, sun:vec4<f32>, sun_color:vec4<f32>, sky:vec4<f32>, params:vec4<f32>, display:vec4<f32> };
@group(0) @binding(0) var<uniform> camera:Camera;
@group(0) @binding(1) var shadow_tex:texture_depth_2d;
@group(0) @binding(2) var shadow_sampler:sampler_comparison;
struct In { @location(0) pos:vec3<f32>, @location(1) normal:vec3<f32>, @location(2) color:vec3<f32>, @location(3) offset_scale:vec4<f32>, @location(4) rotation:vec4<f32> };
struct Out { @builtin(position) clip:vec4<f32>, @location(0) world:vec3<f32>, @location(1) normal:vec3<f32>, @location(2) color:vec3<f32> };
fn rotate_y(p:vec3<f32>,r:vec4<f32>)->vec3<f32>{return vec3<f32>(p.x*r.x+p.z*r.y,p.y,-p.x*r.y+p.z*r.x);}
// Local-space procedural joint animation, identical in shadow and color passes.
fn joint_pitch(p:vec3<f32>,a:f32)->vec3<f32>{return vec3<f32>(p.x,p.y*cos(a)-p.z*sin(a),p.y*sin(a)+p.z*cos(a));}
fn limb(p:vec3<f32>,r:vec4<f32>)->vec4<f32>{
    if(r.w<1.0){return vec4<f32>(0.0);}
    let goal=(floor(r.w)-16.0*floor(r.w/16.0))-1.0;let moving=fract(r.w)>0.4;
    let side=select(-1.0,1.0,p.x>0.0);let swing=sin(r.z)*side;
    if(p.y<0.54){let seated=fract(r.w)>0.1&&fract(r.w)<0.4;return vec4<f32>(select(select(0.0,0.55*swing,moving),-1.15,seated),0.0,0.52,0.0);}
    if(abs(p.x)>0.49&&p.y<1.40){
        var a=0.08*sin(r.z*0.65);
        if(moving){a=-0.48*swing;}else if(goal==1.0){a=-0.65+0.30*sin(r.z);}else if(goal==4.0||goal==5.0){a=-0.95+0.22*sin(r.z);}else if(goal==6.0){a=-0.6+0.65*swing;}
        return vec4<f32>(a,0.0,1.26,0.0);
    }
    return vec4<f32>(0.0);
}
fn animated_position(v:In)->vec3<f32>{
    let l=limb(v.pos,v.rotation);let pivot=l.yzw;
    var p=joint_pitch(v.pos-pivot,l.x)+pivot;
    if(v.rotation.w>=1.0){let moving=fract(v.rotation.w)>0.4;let goal=(floor(v.rotation.w)-16.0*floor(v.rotation.w/16.0))-1.0;
        p.y=p.y+select(0.015*sin(v.rotation.z*0.6),0.075*abs(sin(v.rotation.z)),moving);
        if(goal==6.0&&!moving&&fract(v.rotation.w)<0.1){p.y=p.y+0.18*abs(sin(v.rotation.z));}
    }
    if(v.rotation.w>=1.0&&v.pos.z< -0.43&&abs(v.pos.x)<0.30&&v.pos.y>1.63&&v.pos.y<1.90){
        let mood=floor(v.rotation.w/16.0);
        if(v.pos.y>1.72){
            let eye=select(0.45,1.35,mood==17.0||mood==18.0);
            let blink=select(1.0,0.15,fract(v.rotation.z*0.159)<0.035);
            let sleepy=select(1.0,0.25,mood==12.0||mood==13.0||mood>=29.0);
            p.y=1.815+(p.y-1.815)*eye*blink*sleepy;
        }else{let smile=select(-1.0,1.0,mood<12.0||mood==20.0);
            p.y=p.y+smile*abs(p.x)*0.20;}
    }
    if(v.rotation.w< -0.5&&v.color.r>=2.0){
        let center=vec3<f32>(0.0,0.34,select(-1.12,1.12,v.pos.z>0.0));p=joint_pitch(v.pos-center,v.rotation.z)+center;
    }
    return rotate_y(p,v.rotation)*v.offset_scale.w+v.offset_scale.xyz;
}
@vertex fn vs_shadow(v:In)->@builtin(position) vec4<f32>{
    return camera.light_view_proj*vec4<f32>(animated_position(v),1.);
}
@vertex fn vs_main(v:In)->Out{
    var o:Out;
    o.world=animated_position(v);
    o.clip=camera.view_proj*vec4<f32>(o.world,1.);
    var n=joint_pitch(v.normal,limb(v.pos,v.rotation).x);o.color=v.color;
    if(v.rotation.w< -0.5&&v.color.r>=2.0){n=joint_pitch(n,v.rotation.z);o.color.r=o.color.r-2.0;}
    o.normal=rotate_y(n,v.rotation);return o;
}
fn sun_visibility(p:vec3<f32>,n:vec3<f32>,nl:f32)->f32{
    let clip=camera.light_view_proj*vec4<f32>(p+n*0.16,1.);
    let q=clip.xyz/clip.w;
    let uv=q.xy*vec2<f32>(0.5,-0.5)+vec2<f32>(0.5);
    if(any(uv<vec2<f32>(0.0))||any(uv>vec2<f32>(1.0))||q.z<0.0||q.z>1.0){return 1.0;}
    let bias=0.00025+0.0007*(1.0-nl);
    var sum=0.0;
    for(var y=-1;y<=1;y=y+1){for(var x=-1;x<=1;x=x+1){
        sum=sum+textureSampleCompareLevel(shadow_tex,shadow_sampler,uv+vec2<f32>(f32(x),f32(y))*camera.params.w,q.z-bias);
    }}
    let edge=min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y));
    return mix(1.0,sum/9.0,smoothstep(0.0,0.035,edge));
}
fn fresnel(c:f32,f0:vec3<f32>)->vec3<f32>{return f0+(vec3<f32>(1.0)-f0)*pow(1.0-c,5.0);}
fn ggx(nh:f32,a:f32)->f32{let a2=a*a;let d=nh*nh*(a2-1.0)+1.0;return a2/max(3.14159265*d*d,0.00001);}
fn smith(nv:f32,k:f32)->f32{return nv/max(nv*(1.0-k)+k,0.00001);}
@fragment fn fs_main(i:Out)->@location(0) vec4<f32>{
    let n=normalize(i.normal);
    let v=normalize(camera.eye.xyz-i.world);
    let l=normalize(camera.sun.xyz);
    let h=normalize(v+l+vec3<f32>(0.00001));
    let nl=max(dot(n,l),0.0);let nv=max(dot(n,v),0.001);
    let nh=max(dot(n,h),0.0);let hv=clamp(dot(h,v),0.0,1.0);
    // Natural terrain/wood/leaves are dielectrics; material values vary with color.
    let variation=0.97+0.03*sin(i.world.x*2.1)*sin(i.world.z*2.7);
    let albedo=pow(clamp(i.color*variation,vec3<f32>(0.0),vec3<f32>(1.0)),vec3<f32>(2.2));
    let water=i.color.b>i.color.g*1.28&&i.color.g>i.color.r*2.0;
    let roughness=select(clamp(0.70+0.20*(1.0-i.color.g),0.45,0.95),0.18,water);
    let metalness=0.0;let a=roughness*roughness;let k=(roughness+1.0)*(roughness+1.0)/8.0;
    let f=fresnel(hv,mix(vec3<f32>(0.04),albedo,metalness));
    let spec=ggx(nh,a)*smith(nv,k)*smith(nl,k)*f/max(4.0*nv*nl,0.001);
    let diffuse=(vec3<f32>(1.0)-f)*(1.0-metalness)*albedo/3.14159265;
    let vis=sun_visibility(i.world,n,nl);
    let direct=(diffuse+spec)*camera.sun_color.rgb*camera.sun.w*nl*vis;
    let ambient=albedo*camera.params.z*mix(vec3<f32>(0.48,0.39,0.28),vec3<f32>(0.78,0.90,1.0),clamp(n.y*0.5+0.5,0.0,1.0));
    let distance_m=distance(camera.eye.xyz,i.world);
    let fog=max(smoothstep(340.0,730.0,distance_m),1.0-exp(-distance_m*0.00032));
    return vec4<f32>(mix(direct+ambient,camera.sky.xyz,fog),1.0);
}
