use crate::renderer::{Camera,Renderer};
use std::{sync::Arc,time::Instant};
use winit::{event::{Event,WindowEvent,ElementState,MouseButton,MouseScrollDelta,TouchPhase},event_loop::{ControlFlow,EventLoop},keyboard::{KeyCode,PhysicalKey},window::{Window,WindowBuilder}};
pub fn run(event_loop:EventLoop<()>,save_dir:Option<std::path::PathBuf>,legacy_dir:Option<std::path::PathBuf>){
    let mut window:Option<Arc<Window>>=None;
    let mut renderer:Option<Renderer>=None;
    let mut society:Option<crate::society::Society>=None;let mut society_time=Instant::now();
    let mut camera=Camera::default();let mut follow:Option<usize>=None;let mut paused=false;let mut visual:Vec<crate::society::Avatar>=Vec::new();if legacy_dir.is_some(){camera.x=22.;camera.z=2.;camera.distance=70.;camera.yaw=-0.35;}
    let mut legacy_frame=crate::legacy::Frame::default();let mut legacy_poll=Instant::now();let mut dragging=false;
    let mut last:Option<(f64,f64)>=None;
    let mut touches=std::collections::BTreeMap::<u64,(f64,f64)>::new();
    let mut keys=std::collections::HashSet::new();let mut time=Instant::now();let mut report=Instant::now();let mut last_present:Option<Instant>=None;
    #[cfg(not(target_os="android"))]
    let smoke_frames=std::env::var("GTP_SMOKE_FRAMES").ok().and_then(|s|s.parse::<u32>().ok());
    #[cfg(not(target_os="android"))]
    let mut frames=0u32;
    event_loop.run(move |event,target|{
        target.set_control_flow(ControlFlow::Wait);
        match event{
            Event::Resumed=>{
                if legacy_dir.is_none()&&society.is_none(){society=Some(crate::society::Society::start(save_dir.clone()));society_time=Instant::now();}
                if renderer.is_none(){
                    if window.is_none(){match WindowBuilder::new().with_title("Rust Pet GTP - Living World").build(target){
                        Ok(w)=>window=Some(Arc::new(w)),Err(e)=>{log::error!("Window: {e}");
                            #[cfg(not(target_os="android"))]
                            if smoke_frames.is_some(){panic!("Window creation failed: {e}");}
                            target.exit();return;}
                    }}
                    if let Some(w)=&window{match pollster::block_on(Renderer::new(w.clone())){
                        Ok(mut r)=>{
                            if let Some(dir)=&legacy_dir{
                                if let Err(e)=r.install_legacy(&dir.join("legacy-village.bin")){log::error!("Original village import: {e}");target.exit();return;}
                                if let Ok(f)=crate::legacy::read_frame(&dir.join("legacy-live.json")){legacy_frame=f;}
                            }
                            log::info!("GPU backend {:?}",r.backend);renderer=Some(r);time=Instant::now();report=Instant::now();last_present=None;w.request_redraw();}
                        Err(e)=>{log::error!("GPU initialization: {e}");
                            #[cfg(not(target_os="android"))]
                            if smoke_frames.is_some(){panic!("GPU initialization failed: {e}");}
                            target.exit();}
                    }}
                }
            }
            Event::Suspended=>{renderer=None;society=None;visual.clear();keys.clear();dragging=false;last=None;touches.clear();}
            Event::WindowEvent{window_id,event} if window.as_ref().is_some_and(|w|w.id()==window_id)=>{
                match event{
                    WindowEvent::CloseRequested=>target.exit(),
                    WindowEvent::Resized(s)=>{if let Some(r)=&mut renderer{r.resize(s.width,s.height);}},
                    WindowEvent::Focused(false)=>{keys.clear();dragging=false;last=None;touches.clear();},
                    WindowEvent::KeyboardInput{event,..}=>{
                        if let PhysicalKey::Code(code)=event.physical_key{
                            if event.state==ElementState::Pressed {if code==KeyCode::Escape{target.exit();}keys.insert(code);}else{keys.remove(&code);}
                        }
                    }
                    WindowEvent::MouseInput{state,button:MouseButton::Left,..}=>{dragging=state==ElementState::Pressed;last=None;}
                    WindowEvent::CursorMoved{position,..}=>{
                        if dragging{follow=None;if let Some((x,z))=last{pan(&mut camera,position.x-x,position.y-z);}last=Some((position.x,position.y));}
                    }
                    WindowEvent::MouseWheel{delta,..}=>{let y=match delta{MouseScrollDelta::LineDelta(_,y)=>y,MouseScrollDelta::PixelDelta(p)=>p.y as f32/40.};camera.zoom((-0.12*y).exp());}
                    WindowEvent::Touch(t)=>match t.phase{
                        TouchPhase::Started=>{follow=None;touches.insert(t.id,(t.location.x,t.location.y));}
                        TouchPhase::Moved=>{
                            if touches.contains_key(&t.id){
                                let old=gesture(&touches);
                                touches.insert(t.id,(t.location.x,t.location.y));
                                let new=gesture(&touches);
                                if let (Some((x,y,d)),Some((nx,ny,nd)))=(old,new){
                                    pan(&mut camera,nx-x,ny-y);
                                    if d>8.&&nd>8.{camera.zoom((d/nd) as f32);}
                                }
                            }
                        }
                        TouchPhase::Ended|TouchPhase::Cancelled=>{touches.remove(&t.id);}
                    },
                    WindowEvent::RedrawRequested=>{
                        let dt=time.elapsed().as_secs_f64().min(0.05);time=Instant::now();
                        let mut x=0.;let mut z=0.;let speed=120.*dt;
                        if keys.contains(&KeyCode::KeyW)||keys.contains(&KeyCode::ArrowUp){z-=speed;}
                        if keys.contains(&KeyCode::KeyS)||keys.contains(&KeyCode::ArrowDown){z+=speed;}
                        if keys.contains(&KeyCode::KeyA)||keys.contains(&KeyCode::ArrowLeft){x-=speed;}
                        if keys.contains(&KeyCode::KeyD)||keys.contains(&KeyCode::ArrowRight){x+=speed;}
                        if keys.contains(&KeyCode::KeyQ){camera.yaw-=dt as f32;}
                        if keys.contains(&KeyCode::KeyE){camera.yaw+=dt as f32;}
                        if keys.contains(&KeyCode::KeyR){camera=Camera::default();if legacy_dir.is_some(){camera.x=22.;camera.z=2.;camera.distance=70.;}}
                        if keys.contains(&KeyCode::KeyT){camera.hour=(camera.hour+dt as f32*3.).rem_euclid(24.);}
                        if keys.contains(&KeyCode::KeyY){camera.hour=(camera.hour-dt as f32*3.).rem_euclid(24.);}
                        #[cfg(target_os="android")]
                        { camera.hour=(camera.hour+dt as f32/60.).rem_euclid(24.); }
                        camera.pan(x,z);
                        if let Some(dir)=&legacy_dir{if legacy_poll.elapsed().as_millis()>=250{
                            if let Ok(f)=crate::legacy::read_frame(&dir.join("legacy-live.json")){legacy_frame=f;}legacy_poll=Instant::now();
                        }}
                        #[cfg(target_os="android")]
                        if let Some(cmd)=crate::mobile::take(){
                            use crate::mobile::Command;
                            match cmd{
                                Command::Home=>{camera=Camera::default();follow=None;}
                                Command::Follow(id)=>{follow=Some(id);camera.distance=32.;}
                                Command::Pause(v)=>paused=v,
                                Command::Rotate=>camera.yaw+=0.55,
                                Command::Facility(kind)=>{let s=rust_pet::geography::nearest_settlement(camera.x,camera.z);let p=rust_pet::geography::amenity_sites(s)[kind];camera.x=p[0];camera.z=p[1];camera.distance=18.;camera.elevation=0.9;follow=None;}
                                Command::Zoom(f)=>camera.zoom(f),
                                Command::Work(w)=>{if let Some(s)=&society{if !s.submit(w){crate::mobile::notice("AI 작업 중입니다. 다시 시도하세요.");}}}
                            }
                        }
                        let snapshot=if let Some(s)=&society{
                            if !paused&&society_time.elapsed().as_millis()>=250{s.tick();society_time=Instant::now();}s.snapshot()
                        }else{crate::society::Snapshot::default()};
                        let mut display=snapshot.clone();
                        if visual.len()!=display.avatars.len(){visual=display.avatars.clone();}
                        for (a,v) in display.avatars.iter_mut().zip(&mut visual){
                            let dx=a.x-v.x;let dz=a.z-v.z;let k=if dx.hypot(dz)>500.{1.}else{1.-(-dt*12.).exp()};
                            v.x+=dx*k;v.z+=dz*k;v.y+=(a.y-v.y)*k;
                            if dx.hypot(dz)>0.12{a.moving=true;a.yaw=(-dx).atan2(-dz) as f32;}
                            a.x=v.x;a.y=v.y;a.z=v.z;v.goal=a.goal;v.mood=a.mood;
                        }
                        if let Some(id)=follow{if let Some(a)=display.avatars.iter().find(|a|a.id==id){let k=(dt*8.).min(1.);camera.x+=(a.x-camera.x)*k;camera.z+=(a.z-camera.z)*k;}}
                        if keys.contains(&KeyCode::KeyF){if let Some(a)=snapshot.avatars.first(){camera.x=a.x;camera.z=a.z;}}
                        if let Some(r)=&mut renderer{match r.render(&camera,&display,legacy_dir.as_ref().map(|_|&legacy_frame)){
                            Ok(())=>{
                                let now=Instant::now();if let Some(prev)=last_present{r.frame_interval(now.duration_since(prev).as_secs_f64());}last_present=Some(now);
                                #[cfg(target_os="android")]
                                crate::mobile::publish(&snapshot,&r.stats,paused);
                                if report.elapsed().as_secs_f64()>=1.0{let s=r.stats;
                                    log::info!("GTP PERF {:.1} FPS {:.1} ms scale {:.0}% {}x{} chunks {}/{} pending {} LOD {:?} trees {} draws {} triangles {} mesh {:.2} MiB targets ~{:.2} MiB budget skipped {}",s.fps,s.frame_ms,s.scale*100.,s.width,s.height,s.visible,s.resident,s.pending,s.lod,s.trees,s.draws,s.triangles,s.geometry_bytes as f64/1048576.,s.render_target_bytes as f64/1048576.,s.budget_dropped);
                                    #[cfg(not(target_os="android"))]
                                    if let Some(w)=&window{w.set_title(&format!("Rust Pet GTP | {:.1} FPS | {}x{} | {} chunks | {} draws",s.fps,s.width,s.height,s.resident,s.draws));}
                                    log::info!("GTP SOCIETY tick {} robots {} credits {} memories {} visits {} shares {} actions {} markets {}",snapshot.tick,snapshot.avatars.len(),snapshot.credits,snapshot.memories,snapshot.visits,snapshot.shares,snapshot.actions,snapshot.markets);
                                    report=now;
                                }
                                #[cfg(not(target_os="android"))]
                                {frames+=1;if smoke_frames.is_some_and(|n|frames>=n){
                                    if legacy_dir.is_some(){assert_eq!(legacy_frame.pets.len(),crate::legacy::PETS);assert!(r.legacy_visible>1,"original town and robots must be visible");log::info!("Imported village smoke: {} original pets, {} visible authored meshes",legacy_frame.pets.len(),r.legacy_visible);}else{
                                        assert_eq!(snapshot.avatars.len(),crate::society::COUNT);
                                        assert!(snapshot.tick>0&&snapshot.actions>0,"live society did not progress");
                                    }
                                    if legacy_dir.is_none(){assert!(r.stats.resident>0&&r.stats.visible>0,"no terrain rendered");}
                                    log::info!("Integrated smoke: {} robots, {} ticks, {} actions, {} visible chunks",snapshot.avatars.len(),snapshot.tick,snapshot.actions,r.stats.visible);
                                    log::info!("Presented {frames} native GPU frames");target.exit();}}
                            },
                            Err(wgpu::SurfaceError::Timeout)=>{},
                            Err(wgpu::SurfaceError::Lost|wgpu::SurfaceError::Outdated)=>{let s=window.as_ref().unwrap().inner_size();r.resize(s.width,s.height);}
                            Err(wgpu::SurfaceError::OutOfMemory)=>{
                                #[cfg(not(target_os="android"))]
                                if smoke_frames.is_some(){panic!("GPU out of memory");}
                                target.exit();
                            },
                        }}
                    }
                    _=>{}
                }
            }
            Event::AboutToWait=>{if renderer.is_some(){if let Some(w)=&window{w.request_redraw();}}}
            _=>{}
        }
    }).expect("event loop failed");
}
fn pan(camera:&mut Camera,dx:f64,dy:f64){
    let k=camera.distance as f64*0.0025;
    let a=camera.yaw as f64;
    camera.pan((-dx*a.cos()-dy*a.sin())*k,(dx*a.sin()-dy*a.cos())*k);
}

fn gesture(t:&std::collections::BTreeMap<u64,(f64,f64)>)->Option<(f64,f64,f64)>{
    let mut it=t.values();let &(x,y)=it.next()?;
    if let Some(&(a,b))=it.next(){Some(((x+a)*0.5,(y+b)*0.5,(x-a).hypot(y-b)))}else{Some((x,y,0.))}
}
