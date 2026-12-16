fn validate(source:&str){
    let module=naga::front::wgsl::parse_str(source).expect("WGSL parse");
    naga::valid::Validator::new(naga::valid::ValidationFlags::all(),naga::valid::Capabilities::all()).validate(&module).expect("WGSL validation");
}
#[test]fn terrain_pbr_and_shadow_shader(){validate(include_str!("../src/terrain.wgsl"));}
#[test]fn hdr_tone_shader(){validate(include_str!("../src/tone.wgsl"));}
