//! 🌱 내 로봇 키우기 (v5.10.0) — 한 일을 경험치로, 경험치를 레벨·칭호·몸집으로 바꾼다.
//! 화면은 여기서 나온 숫자를 저장하고 보여 주기만 한다.

pub const LEVEL_MAX: u32 = 99;

/// 한 일의 종류(화면과 약속한 번호)와 경험치. 걷기만 거리(m)에 비례한다.
pub fn earn(kind: i32, amount: f64) -> f64 {
    let a = if amount.is_finite() { amount.clamp(0.0, 1000.0) } else { 0.0 };
    match kind {
        0 => a * 0.1, // 걷기 10m = 1
        1 => 2.0,     // 말하기
        2 => 1.0,     // 손 흔들기
        3 => 40.0,    // 새 명소
        4 => 30.0,    // 오늘 첫 방문
        5 => 15.0,    // 새 사람 만남
        _ => 0.0,
    }
}

/// `level` 에서 다음 레벨까지 필요한 경험치
pub fn need(level: u32) -> f64 {
    30.0 + 20.0 * level.saturating_sub(1) as f64
}

/// (레벨, 이 레벨에서 모은 것, 다음까지 필요한 것)
pub fn level(xp: f64) -> (u32, f64, f64) {
    let mut left = if xp.is_finite() { xp.max(0.0) } else { 0.0 };
    let mut lv = 1;
    while lv < LEVEL_MAX && left >= need(lv) {
        left -= need(lv);
        lv += 1;
    }
    (lv, left.min(need(lv)), need(lv))
}

pub fn title(lv: u32) -> &'static str {
    match lv {
        0..=2 => "새싹 로봇",
        3..=5 => "산책 친구",
        6..=9 => "마을 이웃",
        10..=14 => "동네 인기 로봇",
        15..=24 => "마을 스타",
        25..=49 => "모험가",
        _ => "전설의 로봇",
    }
}

/// 몸집 — 1레벨은 조금 작고 10레벨에 어른 크기, 그 뒤로 아주 천천히 큰다.
pub fn size(lv: u32) -> f64 {
    let l = lv.clamp(1, LEVEL_MAX) as f64;
    if l < 10.0 { 0.78 + (l - 1.0) / 9.0 * 0.22 } else { 1.0 + (l - 10.0) / 89.0 * 0.22 }
}

pub fn card(xp: f64) -> String {
    let (lv, have, need) = level(xp);
    format!("{{\"xp\":{:.1},\"level\":{lv},\"have\":{have:.1},\"need\":{need:.0},\"title\":\"{}\",\"size\":{:.3}}}", if xp.is_finite() { xp.max(0.0) } else { 0.0 }, title(lv), size(lv))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn grows_step_by_step() {
        assert_eq!(level(0.0).0, 1);
        assert_eq!(level(29.9).0, 1);
        assert_eq!(level(30.0), (2, 0.0, 50.0));
        assert_eq!(level(f64::NAN).0, 1);
        assert_eq!(level(1e12).0, LEVEL_MAX);
        assert_eq!(earn(0, 100.0), 10.0);
        assert_eq!(earn(0, -5.0) + earn(0, f64::NAN) + earn(9, 1.0), 0.0);
        for l in 1..LEVEL_MAX { assert!(size(l + 1) > size(l)); }
        assert!((size(10) - 1.0).abs() < 1e-9 && size(99) < 1.23);
    }
}
