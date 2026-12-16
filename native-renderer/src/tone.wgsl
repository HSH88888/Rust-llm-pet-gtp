// ACES fitted filmic curve; explicit linear-to-sRGB only for non-sRGB surfaces.
struct Camera { view_proj:mat4x4<f32>, light_view_proj:mat4x4<f32>, eye:vec4<f32>, sun:vec4<f32>, sun_color:vec4<f32>, sky:vec4<f32>, params:vec4<f32> };
@group(0) @binding(0) var hdr_tex:texture_2d<f32>;
@group(0) @binding(1) var<uniform> camera:Camera;
@vertex fn vs_main(@builtin(vertex_index) index:u32)->@builtin(position) vec4<f32>{
    let x=f32((index<<1u)&2u);
    let y=f32(index&2u);
    return vec4<f32>(x*2.0-1.0,y*2.0-1.0,0.0,1.0);
}
fn aces(x:vec3<f32>)->vec3<f32>{return clamp((x*(2.51*x+vec3<f32>(0.03)))/(x*(2.43*x+vec3<f32>(0.59))+vec3<f32>(0.14)),vec3<f32>(0.0),vec3<f32>(1.0));}
@fragment fn fs_main(@builtin(position) p:vec4<f32>)->@location(0) vec4<f32>{
    let c=textureLoad(hdr_tex,vec2<i32>(p.xy),0).rgb;
    let mapped=aces(max(c*camera.params.x,vec3<f32>(0.0)));
    let srgb=select(12.92*mapped,1.055*pow(mapped,vec3<f32>(1.0/2.4))-vec3<f32>(0.055),mapped>vec3<f32>(0.0031308));
    return vec4<f32>(mix(mapped,srgb,camera.params.y),1.0);
}
