// ACES fitted filmic curve; explicit linear-to-sRGB only for non-sRGB surfaces.
struct Camera { view_proj:mat4x4<f32>, light_view_proj:mat4x4<f32>, eye:vec4<f32>, sun:vec4<f32>, sun_color:vec4<f32>, sky:vec4<f32>, params:vec4<f32>, display:vec4<f32> };
@group(0) @binding(0) var hdr_tex:texture_2d<f32>;
@group(0) @binding(1) var<uniform> camera:Camera;
@vertex fn vs_main(@builtin(vertex_index) index:u32)->@builtin(position) vec4<f32>{
    let x=f32((index<<1u)&2u);
    let y=f32(index&2u);
    return vec4<f32>(x*2.0-1.0,y*2.0-1.0,0.0,1.0);
}
fn aces(x:vec3<f32>)->vec3<f32>{return clamp((x*(2.51*x+vec3<f32>(0.03)))/(x*(2.43*x+vec3<f32>(0.59))+vec3<f32>(0.14)),vec3<f32>(0.0),vec3<f32>(1.0));}
@fragment fn fs_main(@builtin(position) p:vec4<f32>)->@location(0) vec4<f32>{
    // Bilinear upscale without requiring float texture filtering support.
    let size=vec2<i32>(textureDimensions(hdr_tex));
    let coord=p.xy/camera.display.xy*vec2<f32>(size)-vec2<f32>(0.5);
    let base=vec2<i32>(floor(coord));let f=fract(coord);
    let hi=size-vec2<i32>(1);let lo=vec2<i32>(0);
    let a=textureLoad(hdr_tex,clamp(base,lo,hi),0).rgb;
    let b=textureLoad(hdr_tex,clamp(base+vec2<i32>(1,0),lo,hi),0).rgb;
    let d=textureLoad(hdr_tex,clamp(base+vec2<i32>(0,1),lo,hi),0).rgb;
    let e=textureLoad(hdr_tex,clamp(base+vec2<i32>(1,1),lo,hi),0).rgb;
    let c=mix(mix(a,b,f.x),mix(d,e,f.x),f.y);
    let mapped=aces(max(c*camera.params.x,vec3<f32>(0.0)));
    let srgb=select(12.92*mapped,1.055*pow(mapped,vec3<f32>(1.0/2.4))-vec3<f32>(0.055),mapped>vec3<f32>(0.0031308));
    return vec4<f32>(mix(mapped,srgb,camera.params.y),1.0);
}
