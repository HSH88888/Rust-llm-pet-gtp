//! 🐾 rust-pet-web — 러스트 펫 마을 엔진을 브라우저(GitHub Pages)에서 돌리는 WASM 경계.
//!
//! 안드로이드 `jni.rs` 와 같은 일을 wasm32-unknown-unknown 에서 한다:
//! 세션 하나(두뇌 + 300마리 마을)를 들고, 화면(pet3d.js)에 월드 스냅샷 JSON 을 넘기고,
//! 말하기·가르치기·선택·차 튜닝·케이블 정산을 처리한다.
//!
//! 외부 크레이트 0개 · wasm-bindgen 없음. JS 와는 C ABI 로만 이야기한다:
//!  * 문자열 인자는 JS 가 `rpw_alloc(len)` 로 잡은 버퍼에 UTF-8 바이트를 쓰고 `(ptr, len)` 로 넘긴다.
//!  * 결과(JSON 문자열 또는 바이너리)는 엔진 안의 결과 버퍼에 담고 `(ptr, len)` 로 읽어 간다.
//!    `rpw_result_ptr()` / `rpw_result_len()` 은 **마지막 호출 뒤**에 읽어야 한다(다음 호출이 덮어쓴다).
//!  * 저장은 파일이 아니라 바이트다 — `rpw_export()` 로 통째로 꺼내 브라우저 localStorage 에 두고
//!    `rpw_import()` 로 되살린다.

use std::cell::RefCell;

mod grow;
mod share;
mod route;
mod transit;
mod walk;

use rust_pet::brain::PetBrain;
use rust_pet::json;
use rust_pet::states::STATE_COUNT;
use rust_pet::store;
use rust_pet::world::{World, ACTOR_COUNT};

/// 내보내기 바이트 덩어리의 매직 — localStorage 에 남은 것이 이 엔진의 저장인지 확인한다.
const EXPORT_MAGIC: &[u8; 8] = b"RPGTWEB2";
const EXPORT_VERSION: u32 = 1;

struct Session {
    brain: PetBrain,
    world: World,
    /// 다른 사람(마을지기)의 마을을 함께 보는 중이면 그 모습
    follow: Option<share::Follow>,
}

impl Session {
    /// 화면에 내보낼 마을 — 함께 보는 중이면 마을지기의 모습으로 바꿔 끼운다.
    fn view(&mut self) -> String {
        match &self.follow {
            Some(f) => f.show(&mut self.world, json::world_json),
            None => json::world_json(&self.world),
        }
    }
    fn hold(&mut self) {
        if let Some(f) = &mut self.follow {
            f.hold = 8.0;
        }
    }
}

thread_local! {
    static SESSION: RefCell<Option<Session>> = const { RefCell::new(None) };
    static GROUND: RefCell<walk::Ground> = RefCell::new(walk::Ground::default());
    static NUMS: RefCell<[f64; 4]> = const { RefCell::new([0.0; 4]) };
    static RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn put(bytes: Vec<u8>) -> *const u8 {
    RESULT.with(|r| {
        let mut r = r.borrow_mut();
        *r = bytes;
        r.as_ptr()
    })
}

fn put_str(s: String) -> *const u8 {
    put(s.into_bytes())
}

fn err_json(msg: &str) -> *const u8 {
    put_str(json::error_json(msg))
}

/// 세션을 빌려 쓴다. 마을이 아직 안 열렸으면 오류 JSON 을 돌려준다.
fn with_session(f: impl FnOnce(&mut Session) -> String) -> *const u8 {
    let out = SESSION.with(|cell| match cell.borrow_mut().as_mut() {
        Some(s) => Some(f(s)),
        None => None,
    });
    match out {
        Some(json) => put_str(json),
        None => err_json("pet not open"),
    }
}

/// JS 가 넘긴 (ptr, len) 을 UTF-8 문자열로 읽는다.
unsafe fn read_str(ptr: *const u8, len: usize) -> String {
    if ptr.is_null() || len == 0 {
        return String::new();
    }
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    String::from_utf8_lossy(bytes).into_owned()
}

// ---------------------------------------------------------------- 메모리

/// JS 가 인자 문자열을 써 넣을 버퍼를 잡는다. 다 쓴 뒤 `rpw_free(ptr, len)` 로 돌려준다.
#[no_mangle]
pub extern "C" fn rpw_alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let buf: Box<[u8]> = vec![0u8; len].into_boxed_slice();
    Box::into_raw(buf) as *mut u8
}

/// `rpw_alloc` 이 잡은 버퍼를 돌려준다.
///
/// # Safety
/// `ptr` 은 이 모듈의 `rpw_alloc(len)` 이 돌려준 값이어야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_free(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    let slice = std::ptr::slice_from_raw_parts_mut(ptr, len);
    unsafe {
        drop(Box::from_raw(slice));
    }
}

/// 마지막 결과 버퍼의 시작 주소.
#[no_mangle]
pub extern "C" fn rpw_result_ptr() -> *const u8 {
    RESULT.with(|r| r.borrow().as_ptr())
}

/// 마지막 결과 버퍼의 길이(바이트).
#[no_mangle]
pub extern "C" fn rpw_result_len() -> usize {
    RESULT.with(|r| r.borrow().len())
}

// ---------------------------------------------------------------- 세션

/// 새 마을을 연다(처음 상태). 두뇌 시드(assets/seed.bin)를 마을에 심는다.
#[no_mangle]
pub extern "C" fn rpw_open() -> i32 {
    SESSION.with(|cell| {
        *cell.borrow_mut() = Some(Session {
            brain: PetBrain::in_memory(),
            world: World::in_memory(),
            follow: None,
        });
    });
    1
}

/// 엔진 버전·규격(JSON).
#[no_mangle]
pub extern "C" fn rpw_version() -> *const u8 {
    put_str(json::version_json())
}

/// 화면이 처음 한 번 받는 장면 정보 — 마을 배치 + 가슴 LED 120상태 프레임 표(JSON).
#[no_mangle]
pub extern "C" fn rpw_scene() -> *const u8 {
    put_str(json::scene_json())
}

/// 120개 상태 표(감정·강도 이름 포함, JSON 배열).
#[no_mangle]
pub extern "C" fn rpw_states() -> *const u8 {
    put_str(json::states_json())
}

/// 지금 마을 스냅샷(JSON).
#[no_mangle]
pub extern "C" fn rpw_world() -> *const u8 {
    with_session(|s| s.view())
}

/// 마을을 `seconds` 만큼 굴린다(안드로이드 `nativeWorldTick` 과 같은 순서).
#[no_mangle]
pub extern "C" fn rpw_tick(seconds: f32) -> *const u8 {
    with_session(|s| {
        if seconds > 0.0 {
            s.world.catch_up(seconds);
            s.world.apply_absorbs(&mut s.brain);
            if let Some(f) = &mut s.follow {
                f.tick(seconds);
            }
        }
        if s.world.tick % 8 == 0 {
            s.world.sync_brain_affinity(&mut s.brain);
        }
        s.view()
    })
}

/// 마을에 말을 건다 — 로봇들이 각자 성격대로 반응한다.
///
/// # Safety
/// `ptr`/`len` 은 UTF-8 문자열 버퍼(`rpw_alloc`)여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_say(ptr: *const u8, len: usize) -> *const u8 {
    let text = unsafe { read_str(ptr, len) };
    with_session(|s| {
        s.world.hear(&mut s.brain, &text);
        s.world.apply_absorbs(&mut s.brain);
        s.world.sync_brain_affinity(&mut s.brain);
        s.hold();
        s.view()
    })
}

/// "이 말엔 이 반응" 가르치기. `pet_index < 0` 이면 모두에게.
///
/// # Safety
/// `ptr`/`len` 은 UTF-8 문자열 버퍼(`rpw_alloc`)여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_teach(
    ptr: *const u8,
    len: usize,
    pet_index: i32,
    state_id: i32,
) -> *const u8 {
    let text = unsafe { read_str(ptr, len) };
    let pet = if pet_index < 0 {
        None
    } else {
        Some(pet_index as usize % ACTOR_COUNT)
    };
    let state = state_id.max(0) as usize % STATE_COUNT;
    with_session(|s| {
        s.world.teach(&mut s.brain, &text, pet, state);
        s.hold();
        s.view()
    })
}

/// 로봇을 고른다(`pet_index < 0` 이면 그대로 둔다).
#[no_mangle]
pub extern "C" fn rpw_select(pet_index: i32) -> *const u8 {
    with_session(|s| {
        if pet_index >= 0 {
            s.world.selected = pet_index as usize % ACTOR_COUNT;
        }
        s.view()
    })
}

/// 집 안 보기 — 그 로봇을 고르고 집으로 부른다.
#[no_mangle]
pub extern "C" fn rpw_visit(pet_index: i32) -> *const u8 {
    with_session(|s| {
        if pet_index >= 0 && (pet_index as usize) < ACTOR_COUNT {
            let i = pet_index as usize;
            s.world.selected = i;
            s.world.call_home(i);
        }
        s.view()
    })
}

/// 차량 튜닝 — `part` 0 = 차 · 1 = 모터 · 2 = 타이어 · 3 = 로봇 부품.
#[no_mangle]
pub extern "C" fn rpw_tune(pet_index: i32, part: i32) -> *const u8 {
    with_session(|s| {
        if pet_index >= 0 && (pet_index as usize) < ACTOR_COUNT {
            let i = pet_index as usize;
            s.world.selected = i;
            s.world.tune_car(i, part.clamp(0, 3) as u8);
        }
        s.view()
    })
}

/// 케이블카 정상 도착 — 정산되면 "ok", 아니면 "reserve".
#[no_mangle]
pub extern "C" fn rpw_cable(index: i32) -> *const u8 {
    with_session(|s| {
        if s.world.finish_cable(index.max(0) as usize) {
            "ok".to_owned()
        } else {
            "reserve".to_owned()
        }
    })
}

/// 마을을 처음부터 다시 시작한다(두뇌도 시드로 되돌린다).
#[no_mangle]
pub extern "C" fn rpw_reset() -> *const u8 {
    with_session(|s| {
        s.brain.reset();
        s.world.reset();
        s.follow = None;
        s.view()
    })
}

// ---------------------------------------------------------------- 함께 보기 · 키우기 (v5.10.0)

/// 마을지기용 — 로봇들의 지금 모습을 바이트로 묶는다.
#[no_mangle]
pub extern "C" fn rpw_share() -> *const u8 {
    let b = SESSION.with(|c| c.borrow().as_ref().map(|s| share::pack(&s.world)));
    put(b.unwrap_or_default())
}

/// 마을지기가 보낸 모습을 받는다. 1 = 받음, 0 = 이상해서 버림.
///
/// # Safety
/// `ptr`/`len` 은 `rpw_alloc` 으로 잡은 바이트 버퍼여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_follow(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() || len == 0 {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    SESSION.with(|c| match c.borrow_mut().as_mut() {
        Some(s) => share::Follow::take(&mut s.follow, bytes, s.world.pets.len()) as i32,
        None => 0,
    })
}

/// 함께 보기를 끝낸다 — 보던 자리에서 내 마을이 이어진다.
#[no_mangle]
pub extern "C" fn rpw_unfollow() {
    SESSION.with(|c| {
        if let Some(s) = c.borrow_mut().as_mut() {
            if let Some(f) = s.follow.take() {
                f.settle(&mut s.world);
            }
        }
    });
}

/// 내 로봇 키우기 — 지금 경험치에 한 일(kind·amount)을 더한 뒤의 레벨 카드(JSON). kind < 0 이면 더하지 않는다.
#[no_mangle]
pub extern "C" fn rpw_grow(xp: f64, kind: i32, amount: f64) -> *const u8 {
    put_str(grow::card(xp + grow::earn(kind, amount)))
}

/// 레벨에 맞는 몸집 배율(다른 사람 로봇을 그릴 때도 쓴다).
#[no_mangle]
pub extern "C" fn rpw_size(level: i32) -> f64 {
    grow::size(level.max(1) as u32)
}

// ---------------------------------------------------------------- 걷기 (v5.12.0)

/// 숫자 네 개짜리 답을 담아 둔 곳(걷기·내리기)
#[no_mangle]
pub extern "C" fn rpw_nums() -> *const f64 {
    NUMS.with(|n| n.borrow().as_ptr())
}

/// 바닥 지도 조각을 받는다. 0 = 더, 1 = 다 됨, -1 = 이상함
///
/// # Safety
/// `ptr`/`len` 은 `rpw_alloc` 으로 잡은 바이트 버퍼여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_walk_feed(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    GROUND.with(|g| g.borrow_mut().feed(bytes))
}

/// 한 걸음 → rpw_nums 에 [x, z, 바닥 높이]
#[no_mangle]
pub extern "C" fn rpw_walk_step(layer: i32, x: f64, z: f64, floor: f64, dx: f64, dz: f64) {
    let q = GROUND.with(|g| g.borrow().step(layer.max(0) as usize, x, z, floor, dx, dz));
    NUMS.with(|n| *n.borrow_mut() = [q.0, q.1, q.2, 0.0]);
}

/// 바닥 높이(m). 설 수 없는 곳이면 -1
#[no_mangle]
pub extern "C" fn rpw_walk_floor(layer: i32, x: f64, z: f64) -> f64 {
    GROUND.with(|g| g.borrow().floor(layer.max(0) as usize, x, z).unwrap_or(-1.0))
}

/// 가장 가까운 트인 자리 → 1 이면 rpw_nums 에 [x, z, 바닥 높이]
#[no_mangle]
pub extern "C" fn rpw_walk_near(layer: i32, x: f64, z: f64, reach: f64) -> i32 {
    match GROUND.with(|g| g.borrow().near(layer.max(0) as usize, x, z, reach.min(400.0))) {
        Some(q) => {
            NUMS.with(|n| *n.borrow_mut() = [q.0, q.1, q.2, 0.0]);
            1
        }
        None => 0,
    }
}

/// 건물에 가리지 않는 카메라 거리
#[no_mangle]
pub extern "C" fn rpw_walk_camera(layer: i32, x: f64, z: f64, az: f64, el: f64, dist: f64, tall: f64) -> f64 {
    GROUND.with(|g| g.borrow().camera(layer.max(0) as usize, x, z, az, el, dist, tall))
}

// ---------------------------------------------------------------- 탈것 · 놀이기구 (v5.13.0)

thread_local! { static LINES: std::cell::RefCell<[transit::Line; 2]> = Default::default(); }
fn nums(a: [f64; 4]) { NUMS.with(|n| *n.borrow_mut() = a); }
fn line<R>(k: i32, f: impl FnOnce(&mut transit::Line) -> R) -> R { LINES.with(|l| f(&mut l.borrow_mut()[(k & 1) as usize])) }

/// 노선을 새로 만든다 (0 = 순환버스, 1 = 허브 셔틀)
#[no_mangle]
pub extern "C" fn rpw_line_new(k: i32, len: f64, v: f64, a: f64, dwell: f64) { line(k, |l| *l = transit::Line::new(len, v, a, dwell)) }
#[no_mangle]
pub extern "C" fn rpw_line_stop(k: i32, d: f64) { line(k, |l| l.add(d)) }
#[no_mangle]
pub extern "C" fn rpw_line_period(k: i32) -> f64 { line(k, |l| l.period()) }
#[no_mangle]
pub extern "C" fn rpw_line_at(k: i32, back: i32, t: f64) -> f64 { line(k, |l| l.at(back != 0, t)) }
#[no_mangle]
pub extern "C" fn rpw_line_eta(k: i32, back: i32, t: f64, stop: f64) -> f64 { line(k, |l| l.eta(back != 0, t, stop)) }
#[no_mangle]
pub extern "C" fn rpw_gate_extra() -> f64 { transit::GATE_EXTRA }
#[no_mangle]
pub extern "C" fn rpw_gate_time(t: f64, period: f64, gate: f64) -> f64 { transit::gate_time(t, period, gate) }
#[no_mangle]
pub extern "C" fn rpw_gate_eta(t: f64, period: f64, gate: f64) -> f64 { transit::gate_eta(t, period, gate) }
/// 놀이기구 kind 의 빈 자리 → 자리 번호(없으면 -1), rpw_nums[0] = 몇 초 뒤
#[no_mangle]
pub extern "C" fn rpw_fair_board(kind: i32, clock: f64, busy: u32) -> i32 {
    match transit::Fair::ALL.get(kind as usize).and_then(|f| f.board(clock, busy)) { Some((k, e)) => { nums([e, 0.0, 0.0, 0.0]); k as i32 } None => -1 }
}
#[no_mangle]
pub extern "C" fn rpw_fair_eta(kind: i32, clock: f64, seat: i32) -> f64 { transit::Fair::ALL.get(kind as usize).map_or(-1.0, |f| f.eta(clock, seat.max(0) as usize)) }
/// 바이킹 → rpw_nums [각도, 각속도]
#[no_mangle]
pub extern "C" fn rpw_viking(clock: f64) { let v = transit::viking(clock); nums([v.0, v.1, 0.0, 0.0]) }
/// 범퍼카 → rpw_nums [vx, vz, 방향]
#[no_mangle]
pub extern "C" fn rpw_bumper(vx: f64, vz: f64, face: f64, gas: f64, turn: f64, dt: f64) { let v = transit::bumper(vx, vz, face, gas, turn, dt); nums([v.0, v.1, v.2, 0.0]) }
/// 승강기 → rpw_nums [문까지, 높이, 승강장까지, 끝났나]
#[no_mangle]
pub extern "C" fn rpw_lift(t: f64) { let v = transit::lift(t); nums([v.0, v.1, v.2, v.3 as i32 as f64]) }
/// 땅 높이 n 개(f64)를 받아 카메라 거리를 준다
///
/// # Safety
/// `ptr` 은 `rpw_alloc(n * 8)` 로 잡은 버퍼여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_sight(ptr: *const u8, n: usize, y: f64, el: f64, dist: f64) -> f64 {
    if ptr.is_null() || n > 64 { return dist; }
    let b = unsafe { std::slice::from_raw_parts(ptr, n * 8) };
    let h: Vec<f64> = b.chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap())).collect();
    transit::sight(&h, y, el, dist)
}

// ---------------------------------------------------------------- 길 안내 (v5.14.0)

thread_local! {
    static ROUTER: std::cell::RefCell<route::Router> = Default::default();
    static OUT: std::cell::RefCell<Vec<f64>> = const { std::cell::RefCell::new(Vec::new()) };
}
fn router<R>(f: impl FnOnce(&mut route::Router) -> R) -> R { ROUTER.with(|r| f(&mut r.borrow_mut())) }
/// 숫자 여러 개를 내보낸다 → 개수. 값은 rpw_out() 부터 f64 로 늘어서 있다
fn out(v: Vec<f64>) -> i32 { OUT.with(|o| { let n = v.len() as i32; *o.borrow_mut() = v; n }) }
#[no_mangle]
pub extern "C" fn rpw_out() -> *const f64 { OUT.with(|o| o.borrow().as_ptr()) }
#[no_mangle]
pub extern "C" fn rpw_net_clear() { router(|r| r.clear()) }
/// 탈것 한 방향 — 한 바퀴(초), 다음 차까지(초)
#[no_mangle]
pub extern "C" fn rpw_net_line(period: f64, headway: f64) -> i32 { router(|r| r.line(period, headway) as i32) }
/// 그 차가 정류소 stop 에 t 초 뒤 닿는다
#[no_mangle]
pub extern "C" fn rpw_net_stop(line: i32, stop: i32, layer: i32, x: f64, z: f64, t: f64) { router(|r| r.stop(line.max(0) as usize, stop.max(0) as usize, layer.max(0) as usize, x, z, t)) }
/// 길 찾기 → 토막 수(못 찾으면 -1). rpw_out: [걸어서 m, 가장 빠른 초, 그리고 토막마다 노선(-1 = 걷기)·from·to·초·기다림·m]
#[no_mangle]
pub extern "C" fn rpw_route(l0: i32, x0: f64, z0: f64, l1: i32, x1: f64, z1: f64, speed: f64) -> i32 {
    GROUND.with(|g| router(|r| {
        if !r.plan(&g.borrow(), (l0.max(0) as usize, x0, z0), (l1.max(0) as usize, x1, z1), speed) { return -1; }
        let id = |k: usize| if k == usize::MAX { -1.0 } else { k as f64 };
        let mut v = vec![r.walk_m, r.total];
        for l in &r.legs { v.extend([l.ride.map_or(-1.0, |k| k as f64), id(l.from), id(l.to), l.secs, l.wait, l.meters]); }
        out(v);
        r.legs.len() as i32
    }))
}
/// 길 찾기 지도를 미리 rows 줄씩 만든다 → 다 됐으면 1
#[no_mangle]
pub extern "C" fn rpw_route_warm(rows: i32) -> i32 { GROUND.with(|g| router(|r| r.warm(&g.borrow(), rows) as i32)) }
/// 따라갈 길을 정한다(walk = 1 이면 걸어서만) → 점 개수, rpw_out: [x, z, x, z …]
#[no_mangle]
pub extern "C" fn rpw_route_follow(walk: i32) -> i32 { router(|r| { r.follow(walk != 0); out(r.path().iter().flat_map(|p| [p.0, p.1]).collect()) / 2 }) }
/// rpw_nums [남은 m, 벗어난 m, 온 m]
#[no_mangle]
pub extern "C" fn rpw_route_progress(x: f64, z: f64) { let v = router(|r| r.progress(x, z)); nums([v.0, v.1, v.2, 0.0]) }
/// 길을 따라 s m 되는 자리 → 1, rpw_nums [x, z, 방향]. 길이 끝났으면 0
#[no_mangle]
pub extern "C" fn rpw_route_point(s: f64) -> i32 { match router(|r| r.point(s)) { Some(v) => { nums([v.0, v.1, v.2, 0.0]); 1 } None => 0 } }

// ---------------------------------------------------------------- 저장(바이트)

/// 내보내기 바이트 끝에 붙는 FNV-1a 64 체크섬 — localStorage 가 깨진 저장을 걸러 낸다.
fn fnv1a(bytes: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

/// 두뇌 + 마을을 바이트 한 덩어리로 꺼낸다 — 브라우저 localStorage 에 두기 위한 것.
///
/// 배치: `RPGTWEB2`(8) | 판 u32 | 두뇌 길이 u32 | 두뇌 바이트 | 마을 길이 u32 | 마을 바이트 | 체크섬 u64
#[no_mangle]
pub extern "C" fn rpw_export() -> *const u8 {
    let blob = SESSION.with(|cell| {
        let borrow = cell.borrow();
        let s = borrow.as_ref()?;
        let brain = s.brain.to_bytes();
        let world = store::encode_world(&s.world);
        let mut out = Vec::with_capacity(8 + 4 + 4 + brain.len() + 4 + world.len() + 8);
        out.extend_from_slice(EXPORT_MAGIC);
        out.extend_from_slice(&EXPORT_VERSION.to_le_bytes());
        out.extend_from_slice(&(brain.len() as u32).to_le_bytes());
        out.extend_from_slice(&brain);
        out.extend_from_slice(&(world.len() as u32).to_le_bytes());
        out.extend_from_slice(&world);
        let sum = fnv1a(&out);
        out.extend_from_slice(&sum.to_le_bytes());
        Some(out)
    });
    match blob {
        Some(b) => put(b),
        None => put(Vec::new()),
    }
}

/// `rpw_export()` 가 꺼낸 바이트로 마을을 되살린다. 성공 1, 실패 0(세션은 그대로).
///
/// # Safety
/// `ptr`/`len` 은 `rpw_alloc` 으로 잡은 바이트 버퍼여야 한다.
#[no_mangle]
pub unsafe extern "C" fn rpw_import(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() || len < 8 + 4 + 4 + 4 + 8 {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    if &bytes[0..8] != EXPORT_MAGIC {
        return 0;
    }
    // 끝 8바이트 체크섬이 앞부분과 맞는지 먼저 본다.
    let body = &bytes[..len - 8];
    let want = u64::from_le_bytes(bytes[len - 8..].try_into().unwrap_or([0u8; 8]));
    if fnv1a(body) != want {
        return 0;
    }
    let bytes = body;
    let at = 8;
    let mut p = at;
    let take_u32 = |p: &mut usize| -> Option<usize> {
        let v = u32::from_le_bytes(bytes.get(*p..*p + 4)?.try_into().ok()?) as usize;
        *p += 4;
        Some(v)
    };
    let version = match take_u32(&mut p) {
        Some(v) => v,
        None => return 0,
    };
    if version != EXPORT_VERSION as usize {
        return 0;
    }
    let brain_len = match take_u32(&mut p) {
        Some(v) => v,
        None => return 0,
    };
    let Some(brain_end) = p.checked_add(brain_len) else {
        return 0;
    };
    if brain_end > bytes.len() {
        return 0;
    }
    let Some(brain) = PetBrain::from_bytes(&bytes[p..brain_end]) else {
        return 0;
    };
    p = brain_end;
    let world_len = match take_u32(&mut p) {
        Some(v) => v,
        None => return 0,
    };
    let Some(world_end) = p.checked_add(world_len) else {
        return 0;
    };
    if world_end != bytes.len() {
        return 0;
    }
    let Some(world) = store::decode_world(&bytes[p..world_end]) else {
        return 0;
    };
    SESSION.with(|cell| {
        *cell.borrow_mut() = Some(Session { brain, world, follow: None });
    });
    1
}
