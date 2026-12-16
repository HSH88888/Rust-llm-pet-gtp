#[cfg(not(target_os="android"))]
fn main(){gtp_native::run_desktop();}
#[cfg(target_os="android")]
fn main(){}
