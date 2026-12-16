pub mod terrain;
pub mod renderer;
pub mod lighting;
pub mod perf;
pub mod stream;
pub mod society;
pub mod mind;
pub mod legacy;
mod app;
#[cfg(target_os="android")]mod mobile;
#[cfg(not(target_os="android"))]
pub fn run_desktop(){
    env_logger::init();
    let dir=if std::env::var_os("GTP_SMOKE_FRAMES").is_some(){None}else{
        std::env::var_os("GTP_SOC_SAVE_DIR").map(std::path::PathBuf::from).or_else(||std::env::var_os("HOME").or_else(||std::env::var_os("USERPROFILE")).map(|p|std::path::PathBuf::from(p).join(".rust-pet-gtp").join("native-society-v1")))
    };
    let legacy=std::env::var_os("GTP_LEGACY_DIR").map(std::path::PathBuf::from);
    app::run(winit::event_loop::EventLoop::new().expect("event loop"),dir,legacy);
}
#[cfg(target_os="android")]
#[no_mangle]
pub fn android_main(android_app:winit::platform::android::activity::AndroidApp){
    use winit::platform::android::EventLoopBuilderExtAndroid;
    android_logger::init_once(android_logger::Config::default().with_max_level(log::LevelFilter::Info));
    let dir=android_app.internal_data_path().map(|p|p.join("native-society-v1"));
    let event_loop=winit::event_loop::EventLoopBuilder::new().with_android_app(android_app).build().expect("Android event loop");
    app::run(event_loop,dir,None);
}
