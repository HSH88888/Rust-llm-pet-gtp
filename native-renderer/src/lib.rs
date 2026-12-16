pub mod terrain;
pub mod renderer;
pub mod lighting;
pub mod perf;
pub mod stream;
mod app;
#[cfg(not(target_os="android"))]
pub fn run_desktop(){env_logger::init();app::run(winit::event_loop::EventLoop::new().expect("event loop"));}
#[cfg(target_os="android")]
#[no_mangle]
pub fn android_main(android_app:winit::platform::android::activity::AndroidApp){
    use winit::platform::android::EventLoopBuilderExtAndroid;
    android_logger::init_once(android_logger::Config::default().with_max_level(log::LevelFilter::Info));
    let event_loop=winit::event_loop::EventLoopBuilder::new().with_android_app(android_app).build().expect("Android event loop");
    app::run(event_loop);
}
