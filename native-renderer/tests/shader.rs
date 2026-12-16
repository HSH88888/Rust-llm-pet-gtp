#[test]
fn terrain_shader_is_valid(){
    let module=naga::front::wgsl::parse_str(include_str!("../src/terrain.wgsl")).expect("WGSL parse");
    naga::valid::Validator::new(naga::valid::ValidationFlags::all(),naga::valid::Capabilities::all())
        .validate(&module).expect("WGSL validation");
}
