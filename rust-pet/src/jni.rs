//! 안드로이드 JNI 경계 — C 셰임 없이 러스트에서 직접 JNIEnv 함수 테이블을 호출한다.
//!
//! JNIEnv 는 "함수 포인터 테이블의 포인터"다. 아래 인덱스는 jni.h 의
//! `struct JNINativeInterface_` 필드 순서에서 가져온 표준 값이다.
//!   NewStringUTF=167, GetStringUTFLength=168, GetStringUTFChars=169, ReleaseStringUTFChars=170
//! `--features jni-host` 로 PC에서 빌드하면 같은 심볼을 실제 JDK JVM에 올려 시험할 수 있다
//! (tests/jni_host/ 참고). 인덱스가 틀리면 그 자리에서 죽으므로, 호스트 JVM 검증이 곧 회귀 테스트다.

use std::collections::HashMap;
use std::ffi::{c_char, c_void, CStr, CString};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock, atomic::{AtomicI64, Ordering}};

use crate::brain::PetBrain;
use crate::json;
use crate::states::{state, STATE_COUNT};
use crate::world::{World, ACTOR_COUNT};

pub type JniEnv = *const *const usize;
type JObject = *mut c_void;
type JString = *mut c_void;

const IDX_NEW_STRING_UTF: usize = 167;
const IDX_GET_STRING_UTF_CHARS: usize = 169;
const IDX_RELEASE_STRING_UTF_CHARS: usize = 170;

#[inline]
unsafe fn fn_ptr(env: JniEnv, idx: usize) -> usize {
    let table = unsafe { *env };
    unsafe { *table.add(idx) }
}

pub unsafe fn get_string(env: JniEnv, s: JString) -> Option<String> {
    if s.is_null() || env.is_null() {
        return None;
    }
    let f: unsafe extern "system" fn(JniEnv, JString, *mut u8) -> *const c_char =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_GET_STRING_UTF_CHARS)) };
    let p = unsafe { f(env, s, std::ptr::null_mut()) };
    if p.is_null() {
        return None;
    }
    let out = unsafe { CStr::from_ptr(p) }.to_string_lossy().to_string();
    let rel: unsafe extern "system" fn(JniEnv, JString, *const c_char) =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_RELEASE_STRING_UTF_CHARS)) };
    unsafe { rel(env, s, p) };
    Some(out)
}

pub unsafe fn new_string(env: JniEnv, s: &str) -> JString {
    if env.is_null() {
        return std::ptr::null_mut();
    }
    let c = CString::new(s.replace('\0', " ")).unwrap_or_default();
    let f: unsafe extern "system" fn(JniEnv, *const c_char) -> JString =
        unsafe { std::mem::transmute(fn_ptr(env, IDX_NEW_STRING_UTF)) };
    unsafe { f(env, c.as_ptr()) }
}

/// 한 핸들 = 한 펫의 언어 두뇌 + 10마리 월드.
struct Session {
    brain: PetBrain,
    world: World,
    intents:crate::gtp_intents::Book,
}

struct Handle { session: Mutex<Option<Session>> }
fn live()->&'static Mutex<HashMap<i64,Arc<Handle>>>{
    static LIVE:OnceLock<Mutex<HashMap<i64,Arc<Handle>>>>=OnceLock::new();
    LIVE.get_or_init(||Mutex::new(HashMap::new()))
}
fn register(session:Session)->i64{
    static NEXT:AtomicI64=AtomicI64::new(1);
    let id=NEXT.fetch_add(1,Ordering::Relaxed);
    if id<=0{return 0;}
    match live().lock(){Ok(mut m)=>{m.insert(id,Arc::new(Handle{session:Mutex::new(Some(session))}));id},Err(_)=>0}
}
fn with_locked<T>(h:i64,f:impl FnOnce(&mut Session)->T)->Option<T>{
    let handle=live().lock().ok()?.get(&h)?.clone();
    let mut guard=handle.session.lock().ok()?;
    guard.as_mut().map(f)
}
fn take_session(h:i64)->Option<Session>{
    let handle=live().lock().ok()?.remove(&h)?;
    let result=handle.session.lock().ok()?.take();result
}

macro_rules! json_guard {
    ($env:expr, $body:expr) => {
        match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| $body)) {
            Ok(s) => unsafe { new_string($env, &s) },
            Err(_) => unsafe { new_string($env, &json::error_json("jni panic")) },
        }
    };
}

fn with_session(h:i64,f:impl FnOnce(&mut Session)->String)->String{
    with_locked(h,f).unwrap_or_else(||json::error_json("pet not open"))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeVersion(
    env: JniEnv,
    _class: JObject,
) -> JString {
    json_guard!(env, json::version_json())
}

/// 마을 배치 + 가슴 LED 120상태 프레임 — 화면이 처음 한 번 받아 둔다.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeScene(
    env: JniEnv,
    _class: JObject,
) -> JString {
    json_guard!(env, json::scene_json())
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeOpen(
    env: JniEnv,
    _class: JObject,
    dir: JString,
) -> i64 {
    let path = unsafe { get_string(env, dir) };
    let session = match path {
        Some(p) if !p.trim().is_empty() => {
            let d = PathBuf::from(p);
            Session {
                brain: PetBrain::open(&d),
                world: World::open(&d),
                intents:crate::gtp_intents::Book::open(Some(&d)),
            }
        }
        _ => Session {
            brain: PetBrain::in_memory(),
            world: World::in_memory(),
            intents:crate::gtp_intents::Book::open(None),
        },
    };
    register(session)
}

/// 월드만 여는 핸들 — 서비스가 쓴다. 두뇌를 메모리로만 들고 있어서 닫아도
/// 앱이 가르친 `pet_brain.bin` 을 덮어쓰지 않는다.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldOpen(
    env: JniEnv,
    _class: JObject,
    dir: JString,
) -> i64 {
    let path = unsafe { get_string(env, dir) };
    let world = match path {
        Some(p) if !p.trim().is_empty() => World::open(&PathBuf::from(p)),
        _ => World::in_memory(),
    };
    register(Session { brain: PetBrain::in_memory(), world, intents:crate::gtp_intents::Book::open(None) })
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeReact(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    text: JString,
) -> JString {
    let text = unsafe { get_string(env, text) }.unwrap_or_default();
    json_guard!(env, with_session(handle, |s| {
        let r = s.brain.react(&text);
        json::reaction_json(&r)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeLearn(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    text: JString,
    target: i32,
) -> JString {
    let text = unsafe { get_string(env, text) }.unwrap_or_default();
    let target = target.max(0) as usize % STATE_COUNT;
    json_guard!(env, with_session(handle, |s| {
        let r = s.brain.learn_reaction(&text, target);
        json::reaction_json(&r)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativePraise(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    text: JString,
) -> JString {
    let text = unsafe { get_string(env, text) }.unwrap_or_default();
    json_guard!(env, with_session(handle, |s| {
        let r = s.brain.praise(&text);
        json::reaction_json(&r)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeReset(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        s.brain.reset();
        let r = s.brain.initial();
        json::reaction_json(&r)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeSave(
    _env: JniEnv,
    _class: JObject,
    handle: i64,
) -> u8 {
    with_locked(handle,|s|s.brain.save().unwrap_or(false) as u8).unwrap_or(0)
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeState(
    env: JniEnv,
    _class: JObject,
    id: i32,
) -> JString {
    let id = id.max(0) as usize % STATE_COUNT;
    json_guard!(env, json::state_by_id_json(id))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeStates(
    env: JniEnv,
    _class: JObject,
) -> JString {
    json_guard!(env, json::states_json())
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeNames(
    env: JniEnv,
    _class: JObject,
) -> JString {
    json_guard!(env, json::names_json())
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeStats(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        let (steps, corrections, praise) = s.brain.counts();
        json::stats_json(steps, corrections, praise, s.brain.mood_state(), s.brain.learned)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeInitial(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        let r = s.brain.initial();
        json::reaction_json(&r)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeStateName(
    env: JniEnv,
    _class: JObject,
    id: i32,
) -> JString {
    let id = id.max(0) as usize % STATE_COUNT;
    json_guard!(env, state(id).name.to_string())
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeClose(
    _env: JniEnv,
    _class: JObject,
    handle: i64,
) {
    if let Some(mut s)=take_session(handle){
        s.world.sync_brain_affinity(&mut s.brain);
        let _=s.brain.save();
        let _=s.world.save();
    }
}
/// Stop a previously saved background session without overwriting a newer owner.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeDiscard(
    _env:JniEnv,_class:JObject,handle:i64
){let _=take_session(handle);}

/// Pure terrain query: no session pointer, simulation lock or file I/O.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeTerrainChunk(
    env: JniEnv, _class: JObject, cx: i64, cz: i64,
) -> JString {
    json_guard!(env, crate::infinite_map::chunk_json(cx, cz))
}

// ---------------------------------------------------------------- 3D 월드

/// 화면에서 고른 번호 → 세계의 선택 번호.
///
/// 로봇은 15마리(마을 12 + 은행원·정비사·공장장)라 `ACTOR_COUNT` 로 감싸야 한다.
/// 예전에는 `VILLAGER_COUNT(12)` 로 나눠서 **역할 로봇(12~14번)을 누르면 다른 로봇이 골라졌다** —
/// "로봇 선택 안됨" 의 두 번째 원인이다.
fn selected_index(pet_index: i32, current: usize) -> usize {
    if pet_index < 0 {
        current
    } else {
        pet_index as usize % ACTOR_COUNT
    }
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorld(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| json::world_json(&s.world)))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldTick(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    seconds: f32,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        s.world.catch_up(seconds);
        s.world.apply_absorbs(&mut s.brain);
        if s.world.tick % 8 == 0 {
            let session = &mut *s;
            let Session { world, brain, .. } = session;
            world.sync_brain_affinity(brain);
            let _ = brain.save_if_dirty();
            let _ = world.save();
        }
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldSay(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    text: JString,
) -> JString {
    let text = unsafe { get_string(env, text) }.unwrap_or_default();
    json_guard!(env, with_session(handle, |s| {
        let session = &mut *s;
        let Session { world, brain, .. } = session;
        world.hear(brain, &text);
        let id=world.selected;
        if let Some((label,action))=session.intents.minds.get(id).and_then(|m|m.classify(&text)).map(|(v,_)|(v.label.clone(),v.goal)){
            let executed=action.map_or(false,|a|world.gtp_action(id,a));
            if let Some(p)=world.pets.get_mut(id){p.hint=format!("AI 의도: {} · {}",label,if executed{"행동 시작"}else if action.is_some(){"현재 다른 생활 중"}else{"인식 완료"});}
        }
        world.apply_absorbs(brain);
        world.sync_brain_affinity(brain);
        let _ = brain.save_if_dirty();
        let _ = world.save();
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldTeach(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    text: JString,
    pet_index: i32,
    state_id: i32,
) -> JString {
    let text = unsafe { get_string(env, text) }.unwrap_or_default();
    // 고를 수 있는 로봇은 **15마리 전부**(마을 12 + 은행원·정비사·공장장) — `VILLAGER_COUNT(12)` 로
    // 나눗셈하면 역할 로봇(12~14번)을 고를 때 엉뚱한 로봇이 골라진다.
    let pet = if pet_index < 0 {
        None
    } else {
        Some(pet_index as usize % ACTOR_COUNT)
    };
    let state = state_id.max(0) as usize % STATE_COUNT;
    json_guard!(env, with_session(handle, |s| {
        s.world.teach(&mut s.brain, &text, pet, state);
        let _ = s.world.save();
        json::world_json(&s.world)
    }))
}

/// 자기개선 두뇌 루프 한 번 — 백그라운드 서비스가 몇 시간에 한 번 부른다(v4.1.0).
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldSelfImprove(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        let r = s.brain.self_improve(2, 40, 0.18);
        let line = crate::brain_v2::Brain::describe_self_improve(&r);
        s.world.note_self_improve(&line);
        if r.learned > 0 {
            let _ = s.brain.save_if_dirty();
        }
        let _ = s.world.save();
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldVisit(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    pet_index: i32,
) -> JString {
    // 집 안 보기 — 그 로봇을 고르고 집으로 부른다.
    json_guard!(env, with_session(handle, |s| {
        if pet_index >= 0 && (pet_index as usize) < ACTOR_COUNT {
            let i = pet_index as usize;
            s.world.selected = i;
            s.world.call_home(i);
        }
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldSelect(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    pet_index: i32,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        s.world.selected = selected_index(pet_index, s.world.selected);
        json::world_json(&s.world)
    }))
}

/// 차량 튜닝 — 고른 로봇의 차를 한 단계 올린다(v4.1.4).
///
/// `part` 0 = 차 사기/교체 · 1 = 모터 · 2 = 타이어 · 3 = 로봇 부품.
/// 튜닝 결과 한 줄은 `world.hint`(그 로봇)과 `summary` 에 남고, 화면은 월드 스냅샷을 그대로 다시 그린다.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldTune(
    env: JniEnv,
    _class: JObject,
    handle: i64,
    pet_index: i32,
    part: i32,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        if pet_index >= 0 && (pet_index as usize) < ACTOR_COUNT {
            let i = pet_index as usize;
            s.world.selected = i;
            s.world.tune_car(i, part.clamp(0, 3) as u8);
            let _ = s.world.save();
        }
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldReset(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        s.brain.reset();
        s.world.reset();
        json::world_json(&s.world)
    }))
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldSave(
    _env: JniEnv,
    _class: JObject,
    handle: i64,
) -> u8 {
    with_locked(handle,|s|{
        s.world.sync_brain_affinity(&mut s.brain);
        let _=s.brain.save();
        s.world.save().unwrap_or(false) as u8
    }).unwrap_or(0)
}

/// 디스크의 `world_state.bin` 을 다시 읽는다 — 백그라운드 진행을 덮어쓰지 않게.
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeWorldReload(
    env: JniEnv,
    _class: JObject,
    handle: i64,
) -> JString {
    json_guard!(env, with_session(handle, |s| {
        s.world.reload();
        json::world_json(&s.world)
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opaque_session_discard_cannot_reuse_old_handle(){
        let h=register(Session{brain:PetBrain::in_memory(),world:World::in_memory(),intents:crate::gtp_intents::Book::open(None)});
        assert!(with_locked(h,|s|s.world.pets.len()).is_some());
        assert!(take_session(h).is_some());
        assert!(with_locked(h,|_|()).is_none());
        let next=register(Session{brain:PetBrain::in_memory(),world:World::in_memory(),intents:crate::gtp_intents::Book::open(None)});
        assert_ne!(h,next);assert!(take_session(next).is_some());
    }
    #[test]
    fn every_robot_on_screen_maps_to_itself_when_selected() {
        for i in 0..ACTOR_COUNT as i32 {
            assert_eq!(selected_index(i, 0), i as usize, "로봇 {i}번이 다른 번호로 골라졌다");
        }
        // 빈 곳(-1)은 그대로 둔다.
        assert_eq!(selected_index(-1, 7), 7);
        // 범위 밖은 15로 감싼다.
        assert_eq!(selected_index(ACTOR_COUNT as i32, 0), 0);
    }
}

#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeIntentTeach(env:JniEnv,_class:JObject,handle:i64,id:i32,label:JString,example:JString,action:i32)->JString{
    let label=unsafe{get_string(env,label)}.unwrap_or_default();let example=unsafe{get_string(env,example)}.unwrap_or_default();
    json_guard!(env,with_session(handle,|s|if id>=0&&s.intents.teach(id as usize,&label,&example,action){"새 의도를 저장했어요".into()}else{"등록 실패: 입력·중복·저장 상태를 확인해 주세요".into()}))
}
#[no_mangle]
pub extern "system" fn Java_com_hsh88888_rustpet_NativePet_nativeIntentInfo(env:JniEnv,_class:JObject,handle:i64,id:i32)->JString{
    json_guard!(env,with_session(handle,|s|s.intents.info(id.max(0) as usize)))
}
