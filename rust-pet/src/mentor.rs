//! 선생님 자리 — 로봇 뇌가 **잘 모를 때만** 물어보는 바깥 지식.
//!
//! 자기 답을 정답 삼아 연습만 하면 이미 아는 것을 다듬을 뿐 새로 알게 되지는 않는다.
//! 그래서 자기개선은 정답을 **뇌 바깥**에서만 받는다.
//!
//! * 사람이 가르친 문장(가장 높은 선생님)
//! * 마을 채점자(로봇이 한 말의 감정은 그 문장을 쓴 사람이 정해 둔 것)
//! * 이 파일의 선생님 표(`assets/mentor_lessons.tsv`)
//!
//! 선생님 표는 PC 의 로컬 LLM 으로 만든다(`tools/make_mentor_lessons.py`). 만든 표를 저장소의
//! `rust-pet/assets/mentor_lessons.tsv` 에 넣고 다시 빌드하면 APK 안에 들어간다.
//! 표가 비어 있으면 선생님 없이(사람 + 마을만으로) 돈다.
//!
//! 형식(한 줄에 하나, `#` 로 시작하면 설명):
//!
//! ```text
//! 문장<TAB>감정 번호(0..29)<TAB>확신(0..1)
//! ```
//!
//! 선생님도 틀릴 수 있으므로 **확신이 [`MIN_CONFIDENCE`] 이상인 줄만** 쓰고,
//! 선생님 답으로 배운 것도 평가 게이트를 지나야 남는다.

use std::sync::OnceLock;

use crate::encoder::normalize;
use crate::rng::Rng;
use crate::states::EMOTION_COUNT;

/// 이보다 확신이 낮은 선생님 답은 쓰지 않는다.
pub const MIN_CONFIDENCE: f32 = 0.8;

static EMBEDDED: &str = include_str!("../assets/mentor_lessons.tsv");

#[derive(Clone, Debug, PartialEq)]
pub struct MentorLesson {
    /// 정규화한 문장
    pub text: String,
    pub emotion: usize,
    pub confidence: f32,
}

#[derive(Clone, Debug, Default)]
pub struct Mentor {
    lessons: Vec<MentorLesson>,
    /// 형식이 맞지 않아 건너뛴 줄 수
    pub skipped: usize,
}

impl Mentor {
    /// APK 에 들어 있는 선생님 표(한 번만 읽는다).
    pub fn embedded() -> &'static Mentor {
        static M: OnceLock<Mentor> = OnceLock::new();
        M.get_or_init(|| Mentor::parse(EMBEDDED))
    }

    pub fn parse(src: &str) -> Mentor {
        let mut m = Mentor::default();
        for line in src.lines() {
            let line = line.trim_end_matches('\r');
            if line.trim().is_empty() || line.trim_start().starts_with('#') {
                continue;
            }
            let mut cols = line.split('\t');
            let (Some(text), Some(emo), conf) = (cols.next(), cols.next(), cols.next()) else {
                m.skipped += 1;
                continue;
            };
            let Ok(emotion) = emo.trim().parse::<usize>() else {
                m.skipped += 1;
                continue;
            };
            let confidence = conf.and_then(|c| c.trim().parse::<f32>().ok()).unwrap_or(1.0);
            let text = normalize(text.trim());
            if text.is_empty() || emotion >= EMOTION_COUNT || !(0.0..=1.0).contains(&confidence) {
                m.skipped += 1;
                continue;
            }
            if confidence < MIN_CONFIDENCE {
                continue;
            }
            if m.lessons.iter().any(|l| l.text == text) {
                continue;
            }
            m.lessons.push(MentorLesson { text, emotion, confidence });
        }
        m
    }

    pub fn len(&self) -> usize {
        self.lessons.len()
    }

    pub fn is_empty(&self) -> bool {
        self.lessons.is_empty()
    }

    /// 이 문장을 선생님이 아는가(같은 문장일 때만 — 비슷한 문장으로 넘겨짚지 않는다).
    pub fn ask(&self, text: &str) -> Option<(usize, f32)> {
        let needle = normalize(text);
        self.lessons.iter().find(|l| l.text == needle).map(|l| (l.emotion, l.confidence))
    }

    /// 공부 재료로 무작위 `n` 개 — `focus` 감정이 있으면 그 감정의 문장을 먼저 고른다.
    pub fn sample(&self, rng: &mut Rng, n: usize, focus: &[usize]) -> Vec<&MentorLesson> {
        let mut idx: Vec<usize> = (0..self.lessons.len()).collect();
        rng.shuffle(&mut idx);
        idx.sort_by_key(|&i| if focus.contains(&self.lessons[i].emotion) { 0 } else { 1 });
        idx.into_iter().take(n).map(|i| &self.lessons[i]).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_good_lines_and_skips_bad_or_unsure_ones() {
        let src = "# 설명\n동생이 내 과자를 먹었어\t24\t0.95\n이상한 줄\n이것도\t99\t0.9\n애매한 말\t3\t0.5\n동생이 내 과자를 먹었어\t24\t0.9\n";
        let m = Mentor::parse(src);
        assert_eq!(m.len(), 1);
        assert_eq!(m.skipped, 2);
        assert_eq!(m.ask("동생이 내 과자를 먹었어"), Some((24, 0.95)));
        assert_eq!(m.ask("처음 듣는 말"), None);
    }

    #[test]
    fn embedded_table_always_loads() {
        let m = Mentor::embedded();
        assert_eq!(m.skipped, 0, "APK 에 넣은 선생님 표에 잘못된 줄이 있다");
    }

    #[test]
    fn sample_prefers_focus_emotions() {
        let m = Mentor::parse("가\t1\t1\n나\t2\t1\n다\t3\t1\n라\t2\t1\n");
        let mut rng = Rng::new(7);
        let s = m.sample(&mut rng, 2, &[2]);
        assert!(s.iter().all(|l| l.emotion == 2));
    }
}
