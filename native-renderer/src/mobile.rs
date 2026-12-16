//! JNI command mailbox: Android widgets never own or mutate a simulation.
use crate::{society::{Snapshot,Work,COUNT},perf::Stats};
use jni::{JNIEnv,objects::{JClass,JString},sys::{jboolean,jint,jstring}};
use std::sync::{Mutex,OnceLock};
pub enum Command{Home,Follow(usize),Pause(bool),Rotate,Zoom(f32),Facility(usize),Work(Work)}
static COMMAND:OnceLock<Mutex<Option<Command>>>=OnceLock::new();
static STATUS:OnceLock<Mutex<String>>=OnceLock::new();
static NOTICE:OnceLock<Mutex<String>>=OnceLock::new();
fn enqueue(c:Command)->jboolean{let mut m=COMMAND.get_or_init(Default::default).lock().unwrap();if m.is_some(){return 0;}*m=Some(c);1}
pub fn take()->Option<Command>{COMMAND.get_or_init(Default::default).lock().ok()?.take()}
pub fn notice(s:&str){if let Ok(mut n)=NOTICE.get_or_init(Default::default).lock(){*n=s.into();}}
pub fn publish(s:&Snapshot,p:&Stats,paused:bool){
    // Throttle JSON serialization and bridge allocations to 4 Hz.
    static LAST:OnceLock<Mutex<Option<std::time::Instant>>>=OnceLock::new();
    let mut last=LAST.get_or_init(Default::default).lock().unwrap();
    if last.is_some_and(|t|t.elapsed().as_millis()<250){return;}*last=Some(std::time::Instant::now());
    let n=NOTICE.get_or_init(Default::default).lock().map(|mut n|std::mem::take(&mut *n)).unwrap_or_default();
    let j=serde_json::json!({"world":s,"fps":p.fps,"scale":p.scale,"chunks":p.resident,"paused":paused,"notice":n});
    if let Ok(mut v)=STATUS.get_or_init(Default::default).lock(){*v=j.to_string();}
}
#[no_mangle]pub extern "system" fn Java_com_hsh88888_rustpet_NativeVillageActivity_nativeStatus(env:JNIEnv,_:JClass)->jstring{
    let s=STATUS.get_or_init(Default::default).lock().map(|v|v.clone()).unwrap_or_default();
    env.new_string(s).map(|s|s.into_raw()).unwrap_or(std::ptr::null_mut())
}
#[no_mangle]pub extern "system" fn Java_com_hsh88888_rustpet_NativeVillageActivity_nativeControl(_:JNIEnv,_:JClass,kind:jint,value:jint)->jboolean{
    let cmd=match kind{0=>Command::Home,1 if value>=0&&(value as usize)<COUNT=>Command::Follow(value as usize),2=>Command::Pause(value!=0),3=>Command::Rotate,4=>Command::Zoom(0.8),5=>Command::Zoom(1.25),6=>Command::Work(Work::Train),7 if (0..2).contains(&value)=>Command::Facility(value as usize),8 if value>=0&&(value as usize)<COUNT*4=>Command::Work(Work::Travel(value as usize/4,value as usize%4)),9 if value>=0&&(value as usize)<COUNT=>Command::Work(Work::Play(value as usize)),_=>return 0};enqueue(cmd)
}
#[no_mangle]pub extern "system" fn Java_com_hsh88888_rustpet_NativeVillageActivity_nativeSpeak(mut env:JNIEnv,_:JClass,id:jint,text:JString,target:jint)->jboolean{
    if id<0||id as usize>=COUNT||target>=120||target< -1{return 0;}
    let Ok(text)=env.get_string(&text) else{return 0;};let s=String::from(text).chars().take(160).collect::<String>();
    if s.trim().is_empty(){return 0;}enqueue(Command::Work(Work::Speak(id as usize,s,if target<0{None}else{Some(target as usize)})))
}

#[no_mangle]pub extern "system" fn Java_com_hsh88888_rustpet_NativeVillageActivity_nativeTeachIntent(mut env:JNIEnv,_:JClass,id:jint,label:JString,text:JString,first:jint,second:jint)->jboolean{
    if id<0||id as usize>=COUNT{return 0;}
    let Ok(l)=env.get_string(&label) else{return 0;};let l=String::from(l).chars().take(32).collect::<String>();
    let Ok(t)=env.get_string(&text) else{return 0;};let t=String::from(t).chars().take(160).collect::<String>();
    if l.trim().is_empty()||t.trim().is_empty(){return 0;}if first< -1||first>=7||second< -1||second>=7||first<0&&second>=0{return 0;}let plan=[first,second].into_iter().filter(|v|*v>=0).map(|v|v as usize).collect();enqueue(Command::Work(Work::TeachIntent(id as usize,l,t,plan)))
}
