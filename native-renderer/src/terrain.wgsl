// Linear lighting, distance fog and a local-coordinate vertex pipeline.
struct Camera { view_proj: mat4x4<f32>, eye: vec4<f32>, sun: vec4<f32>, sky: vec4<f32> };
@group(0) @binding(0) var<uniform> camera: Camera;
struct In {
  @location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>,
  @location(2) color: vec3<f32>, @location(3) offset_scale: vec4<f32>
};
struct Out {
  @builtin(position) clip: vec4<f32>, @location(0) world: vec3<f32>,
  @location(1) normal: vec3<f32>, @location(2) color: vec3<f32>
};
@vertex fn vs_main(v: In) -> Out {
  var o: Out;
  o.world = v.pos * v.offset_scale.w + v.offset_scale.xyz;
  o.clip = camera.view_proj * vec4<f32>(o.world, 1.0);
  o.normal = v.normal; o.color = v.color;
  return o;
}
@fragment fn fs_main(i: Out) -> @location(0) vec4<f32> {
  let n = normalize(i.normal);
  let diffuse = max(dot(n, normalize(camera.sun.xyz)), 0.0);
  let hemi = 0.28 + 0.24 * max(n.y, 0.0);
  let lit = i.color * (hemi + 0.72 * diffuse * camera.sun.w);
  let fog = smoothstep(340.0, 730.0, distance(camera.eye.xyz, i.world));
  return vec4<f32>(mix(lit, camera.sky.xyz, fog), 1.0);
}
