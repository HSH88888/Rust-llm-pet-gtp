//! 자기개선 두뇌 루프(GTP v4.7) — **정답은 언제나 뇌 바깥에서** 받는다.
//!
//! ```text
//!  공부 재료(정답이 바깥에서 정해진 것만)          확인
//!  ─────────────────────────────────────          ──────────────────────────────
//!  ① 마을 채점자 — 로봇이 한 말을 다른 로봇이        게이트 세트(쉬운 문장 + 어려운 문장 절반
//!     틀리게 알아들은 문장(감정은 문장을 쓴            + 사람이 가르친 문장): 한 걸음 배울 때마다
//!     사람이 정해 둠). 듣는 로봇의 귀로 배운다.         다시 재서 하나라도 잃으면 그 걸음을 되돌린다.
//!  ② 사람이 모두에게 가르친 문장
//!  ③ 선생님 표(로컬 LLM 으로 만든 문장, 확신 0.8↑)  성적표 세트(어려운 문장 나머지 절반 + 상황 문장
//!     중 뇌가 틀리거나 자신 없는 것                     + 처음 보는 말투): 결정에 **절대 쓰지 않고**
//!  ④ 가장 헷갈리는 감정 쌍 3개의 씨앗 문장             전/후만 잰다 — 진짜 실력.
//!
//!  회차마다 씨앗이 바뀌어 고르는 재료·말투가 달라진다. EWC 중요도는 실제 학습 신호
//!  (정답 문장들의 기울기 제곱 평균 = 경험적 Fisher)로 잰다.
//! ```
//!
//! 뇌가 지금 확신하는 답을 정답으로 쓰지 않는다(그러면 틀린 믿음을 굳힌다).
//! 경계 문장을 "기억"(통째 암기)으로 넣지 않는다 — 사람이 가르친 기억 칸을 밀어내고, 실력이 아닌
//! 암기로 점수를 부풀린다. 배움은 가중치로만, 게이트를 지난 만큼만 남는다.
//! 바뀐 것이 없으면 보고에 "변화 없음"이라고 그대로 적는다.

use std::collections::HashSet;

use crate::brain_v2::Brain;
use crate::corpus::{HELDOUT, SEEDS, SITUATION_HELDOUT};
use crate::encoder::{encode, normalize};
use crate::eval::HARD;
use crate::mentor::Mentor;
use crate::model::{emotion_sums, Lr, OUT};
use crate::rng::Rng;
use crate::states::{EMOTION_COUNT, VARIANT_COUNT};
use crate::teacher;
use crate::tokens::tokenize;

/// 공부할 때 흔드는 말투(뜻은 그대로).
const PREFIX: [&str; 11] = ["", "오늘 ", "진짜 ", "좀 ", "완전 ", "아까 ", "방금 ", "그냥 ", "있잖아 ", "솔직히 ", "근데 "];
const SUFFIX: [&str; 10] = ["", " 진짜", " 좀", " 지금", " 그냥", " 정말", "!", "..", " 그치", " 있잖아"];
/// 성적표 전용 말투 — 공부 말투와 겹치지 않는다(처음 보는 말투에도 맞히는가).
const REPORT_PREFIX: [&str; 4] = ["아 ", "요즘 ", "나 ", "음 "];
const REPORT_SUFFIX: [&str; 4] = [" 같아", " 요즘", " 거든", " 말이야"];

/// 확신 격차가 이보다 작으면 "자신 없음"으로 보고 공부한다.
const UNSURE: f32 = 0.20;

/// 자기개선 한 번의 결과 — 화면·로그·보고에 쓰는 수치.
#[derive(Clone, Debug, Default)]
pub struct SelfPlayReport {
    /// 가장 헷갈리는 두 감정(번호, 번호)과 그 혼동 정도(1에 가까울수록 헷갈림)
    pub closest_pair: (usize, usize, f32),
    /// 이번 회차 씨앗
    pub cycle: u64,
    /// 공부 재료 수(전체 / 마을 / 사람 / 선생님 / 헷갈리는 씨앗)
    pub probes: usize,
    pub from_village: usize,
    pub from_people: usize,
    pub from_mentor: usize,
    pub from_seeds: usize,
    /// 전에는 틀렸는데 이제 맞히는 재료 수(같은 문장을 다시 세지 않는다)
    pub fixed: usize,
    /// 보강 전/후 확신 격차(1위 − 2위) 평균
    pub margin_before: f32,
    pub margin_after: f32,
    /// 보강 전/후 재료 통과 수
    pub probes_ok_before: usize,
    pub probes_ok_after: usize,
}

/// 게이트·성적표 결과.
#[derive(Clone, Debug, Default)]
pub struct GateReport {
    /// 성적표(결정에 안 씀) — 어려운 문장 절반 + 상황 문장
    pub holdout_before: f32,
    pub holdout_after: f32,
    /// 성적표 — 처음 보는 말투
    pub unseen_before: f32,
    pub unseen_after: f32,
    /// 게이트 세트 — 쉬운 문장
    pub easy_before: f32,
    pub easy_after: f32,
    /// 게이트 세트 전체 맞힌 수
    pub gate_before: usize,
    pub gate_after: usize,
    /// 게이트를 지나 남겼는가
    pub accepted: bool,
    /// 나빠져서 자기개선 전으로 되돌렸는가
    pub restored: bool,
    /// 남길 것이 없었다(배운 걸음이 0)
    pub unchanged: bool,
}

/// 자기개선 한 번의 전체 보고.
#[derive(Clone, Debug, Default)]
pub struct HybridReport {
    pub self_play: SelfPlayReport,
    pub gate: GateReport,
    /// EWC 로 잡아당긴 가중치 수(중요도 > 0.01)
    pub ewc_params: usize,
    /// EWC 강도(λ)
    pub ewc_lambda: f32,
    /// 실제로 좋아진 재료 수(되돌렸으면 0)
    pub learned: usize,
    /// 게이트를 지나 남은 가중치 걸음 수
    pub weights: usize,
    /// 마을 채점 성적(누적)
    pub village_heard: u64,
    pub village_accuracy: Option<f32>,
    /// 마을 재료 중 이번에 다 배워 걷어 낸 수
    pub village_cleared: usize,
    /// 선생님 표 크기
    pub mentor_size: usize,
}

/// 공부 재료 한 줄 — 정답은 바깥에서 정해진 것.
#[derive(Clone, Debug)]
struct Probe {
    text: String,
    emotion: usize,
    /// 누구의 귀로 배우는가(None = 공용)
    robot: Option<usize>,
}

fn argmax(v: &[f32]) -> usize {
    let mut best = 0;
    for i in 1..v.len() {
        if v[i] > v[best] {
            best = i;
        }
    }
    best
}

/// 확신 격차 — 1위 감정과 2위 감정의 확률 차이.
fn margin(probs: &[f32; OUT]) -> f32 {
    let sums = emotion_sums(probs);
    let top = argmax(&sums);
    let second = sums.iter().enumerate().filter(|(i, _)| *i != top).map(|(_, v)| *v).fold(0.0f32, f32::max);
    (sums[top] - second).max(0.0)
}

fn guess(brain: &Brain, robot: Option<usize>, text: &str) -> usize {
    argmax(&emotion_sums(&brain.raw(robot, text).probs))
}

fn ok(brain: &Brain, text: &str, emotion: usize) -> bool {
    guess(brain, None, text) == emotion
}

fn probe_ok(brain: &Brain, p: &Probe) -> bool {
    guess(brain, p.robot, &p.text) == p.emotion
}

fn accuracy(brain: &Brain, set: &[(String, usize)]) -> f32 {
    if set.is_empty() {
        return 0.0;
    }
    set.iter().filter(|(t, e)| ok(brain, t, *e)).count() as f32 / set.len() as f32
}

fn count_ok(brain: &Brain, set: &[(String, usize)]) -> usize {
    set.iter().filter(|(t, e)| ok(brain, t, *e)).count()
}

fn owned(set: &[(&str, usize)]) -> Vec<(String, usize)> {
    set.iter().map(|(t, e)| (t.to_string(), *e)).collect()
}

/// 게이트 세트 — 쉬운 문장 전부 + 어려운 문장 짝수 번.
pub fn gate_set() -> Vec<(String, usize)> {
    let mut v = owned(HELDOUT);
    v.extend(HARD.iter().step_by(2).map(|(t, e)| (t.to_string(), *e)));
    v
}

/// 성적표 세트(결정에 절대 쓰지 않는다) — 어려운 문장 홀수 번 + 상황 문장.
pub fn report_set() -> Vec<(String, usize)> {
    let mut v: Vec<(String, usize)> = HARD.iter().skip(1).step_by(2).map(|(t, e)| (t.to_string(), *e)).collect();
    v.extend(owned(SITUATION_HELDOUT));
    v
}

/// 성적표 — 처음 보는 말투로 바꾼 성적표 문장.
pub fn unseen_set() -> Vec<(String, usize)> {
    report_set()
        .into_iter()
        .enumerate()
        .map(|(k, (t, e))| (format!("{}{}{}", REPORT_PREFIX[k % 4], t, REPORT_SUFFIX[(k / 4) % 4]), e))
        .collect()
}

/// 감정 쌍의 혼동 정도를 모두 잰다 — 씨앗 문장의 감정 확률을 한 번만 계산해 둔다.
fn confused_pairs(brain: &Brain, keep: usize) -> Vec<(usize, usize, f32)> {
    let sums: Vec<([f32; EMOTION_COUNT], usize)> =
        SEEDS.iter().map(|&(t, e)| (emotion_sums(&brain.raw(None, t).probs), e)).collect();
    let mut pairs = Vec::new();
    for a in 0..EMOTION_COUNT {
        for b in (a + 1)..EMOTION_COUNT {
            let mut diff = 0.0f32;
            let mut n = 0.0f32;
            for (s, e) in &sums {
                if *e != a && *e != b {
                    continue;
                }
                let other = if *e == a { b } else { a };
                diff += (s[*e] - s[other]).max(0.0);
                n += 1.0;
            }
            if n > 0.0 {
                pairs.push((a, b, 1.0 - (diff / n).clamp(0.0, 1.0)));
            }
        }
    }
    pairs.sort_by(|x, y| y.2.partial_cmp(&x.2).unwrap_or(std::cmp::Ordering::Equal));
    pairs.truncate(keep);
    pairs
}

/// 경험적 Fisher — 정답 문장마다 기울기 제곱을 모아 평균낸다(가중치마다 0..1).
///
/// 모델 사본에 작은 학습률로 한 걸음을 가 보고, 움직인 양(= 학습률 × 기울기)으로 기울기를 읽는다.
/// 상위 1% 값으로 나눠 0..1 로 맞춘다(λ·중요도가 1을 넘지 않게).
pub(crate) fn empirical_fisher(brain: &Brain, anchors: &[(String, usize)]) -> Vec<f32> {
    const ETA: f32 = 1e-3;
    let base = brain.model.flat();
    let mut fisher = vec![0.0f32; base.len()];
    if anchors.is_empty() {
        return fisher;
    }
    let lr = Lr { out: ETA, hidden: ETA, emb: ETA, attn: ETA, expert: ETA, router: ETA };
    for (text, emo) in anchors {
        let mut m = brain.model.clone();
        let target = teacher::target(*emo, 1);
        m.train_step(&encode(text), &tokenize(text), None, &target, lr);
        let after = m.flat();
        for i in 0..fisher.len() {
            let g = (after[i] - base[i]) / ETA;
            fisher[i] += g * g;
        }
    }
    let n = anchors.len() as f32;
    for f in fisher.iter_mut() {
        *f /= n;
    }
    let mut sorted: Vec<f32> = fisher.iter().copied().filter(|v| *v > 0.0).collect();
    if sorted.is_empty() {
        return fisher;
    }
    let k = ((sorted.len() as f32) * 0.99) as usize;
    let k = k.min(sorted.len() - 1);
    let (_, p99, _) = sorted.select_nth_unstable_by(k, |a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let scale = if *p99 > 0.0 { *p99 } else { 1.0 };
    for f in fisher.iter_mut() {
        *f = (*f / scale).clamp(0.0, 1.0);
    }
    fisher
}

impl Brain {
    /// 자기개선 한 번 — 회차 씨앗은 스스로 늘린다. 선생님은 APK 에 들어 있는 표.
    pub fn self_improve(&mut self, rounds: usize, limit: usize, lambda: f32) -> HybridReport {
        self.cycle = self.cycle.wrapping_add(1);
        // 앱을 다시 켜도 같은 재료가 되풀이되지 않게 — 회차 + 지금 시각.
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let seed = self.cycle.wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ now ^ 0x5eed_0047;
        self.self_improve_with(seed, rounds, limit, lambda, Mentor::embedded())
    }

    /// 자기개선 한 번(씨앗·선생님을 직접 준다 — 시험·시뮬레이션용).
    ///
    /// `rounds` 는 재료를 몇 번 훑을지(1~6), `limit` 은 재료 수(8~128), `lambda` 는 EWC 강도(0.02~0.3).
    pub fn self_improve_with(&mut self, seed: u64, rounds: usize, limit: usize, lambda: f32, mentor: &Mentor) -> HybridReport {
        let limit = limit.clamp(8, 128);
        let rounds = rounds.clamp(1, 6);
        let mut rng = Rng::new(seed);

        let gate = gate_set();
        let report = report_set();
        let unseen = unseen_set();
        let easy = owned(HELDOUT);
        // 시험 문장은 공부 재료에 절대 넣지 않는다.
        let exam: HashSet<String> = gate.iter().chain(report.iter()).map(|(t, _)| normalize(t)).collect();

        // 사람이 모두에게 가르친 문장 — 게이트에도 들어간다(배운 것을 잊으면 안 된다).
        let people: Vec<(String, usize)> = self
            .taught_all()
            .iter()
            .filter(|t| t.robot.is_none())
            .rev()
            .take(64)
            .map(|t| (t.text.clone(), t.state as usize / VARIANT_COUNT))
            .collect();
        let mut check = gate.clone();
        check.extend(people.iter().take(32).cloned());

        let holdout_before = accuracy(self, &report);
        let unseen_before = accuracy(self, &unseen);
        let easy_before = accuracy(self, &easy);
        let gate_before = count_ok(self, &check);

        // ---- 가장 헷갈리는 감정 쌍 3개
        let pairs = confused_pairs(self, 3);
        let closest = pairs.first().copied().unwrap_or((0, 1, 0.0));
        let focus: Vec<usize> = pairs.iter().flat_map(|p| [p.0, p.1]).collect();

        // ---- 공부 재료(정답은 바깥에서) — 마을 → 사람 → 선생님 → 헷갈리는 씨앗
        let mut probes: Vec<Probe> = Vec::new();
        let mut seen: HashSet<(Option<usize>, String)> = HashSet::new();
        let mut add = |probes: &mut Vec<Probe>, text: String, emotion: usize, robot: Option<usize>| -> bool {
            let key = normalize(&text);
            if probes.len() >= limit || exam.contains(&key) || !seen.insert((robot, key)) {
                return false;
            }
            probes.push(Probe { text, emotion, robot });
            true
        };
        let style = |rng: &mut Rng, t: &str| -> String {
            format!("{}{}{}", PREFIX[rng.below(PREFIX.len())], t, SUFFIX[rng.below(SUFFIX.len())])
        };

        let mut village: Vec<_> = self.village_lessons().to_vec();
        rng.shuffle(&mut village);
        let mut from_village = 0;
        for l in village.iter().take(limit / 2) {
            if add(&mut probes, l.text.clone(), l.emotion, Some(l.listener)) {
                from_village += 1;
            }
        }
        let mut from_people = 0;
        for (t, e) in people.iter().take(limit / 4) {
            let styled = style(&mut rng, t);
            if add(&mut probes, styled, *e, None) {
                from_people += 1;
            }
        }
        let mut from_mentor = 0;
        for l in mentor.sample(&mut rng, limit, &focus) {
            if probes.len() >= limit * 3 / 4 {
                break;
            }
            // 선생님에게는 뇌가 틀리거나 자신 없을 때만 묻는다.
            let probs = self.raw(None, &l.text).probs;
            if guess(self, None, &l.text) == l.emotion && margin(&probs) >= UNSURE {
                continue;
            }
            if add(&mut probes, l.text.clone(), l.emotion, None) {
                from_mentor += 1;
            }
        }
        let mut seeds: Vec<(&str, usize)> = SEEDS.iter().copied().filter(|(_, e)| focus.contains(e)).collect();
        rng.shuffle(&mut seeds);
        let mut from_seeds = 0;
        for (t, e) in seeds {
            if probes.len() >= limit {
                break;
            }
            let styled = style(&mut rng, t);
            if add(&mut probes, styled, e, None) {
                from_seeds += 1;
            }
        }

        let ok_before: Vec<bool> = probes.iter().map(|p| probe_ok(self, p)).collect();
        let probes_ok_before = ok_before.iter().filter(|v| **v).count();
        let margin_of = |b: &Brain| -> f32 {
            if probes.is_empty() {
                return 0.0;
            }
            probes.iter().map(|p| margin(&b.raw(p.robot, &p.text).probs)).sum::<f32>() / probes.len() as f32
        };
        let margin_before = margin_of(self);

        // ---- EWC 기준점·중요도(실제 기울기)
        let anchor = self.model.flat();
        let mut anchors = check.clone();
        let mut seed_anchor: Vec<(String, usize)> = owned(SEEDS);
        rng.shuffle(&mut seed_anchor);
        anchors.extend(seed_anchor.into_iter().take(24));
        let fisher = empirical_fisher(self, &anchors);
        let model_start = self.model.clone();

        // ---- 한 걸음씩 배우고, 걸음마다 게이트
        let mut weights = 0usize;
        let mut probe_ref = probes_ok_before;
        let mut order: Vec<usize> = (0..probes.len()).collect();
        for _ in 0..rounds {
            rng.shuffle(&mut order);
            for &k in &order {
                let p = &probes[k];
                let probs = self.raw(p.robot, &p.text).probs;
                if probe_ok(self, p) && margin(&probs) >= UNSURE {
                    continue;
                }
                let before = self.model.clone();
                self.light_step_for(p.robot, &p.text, p.emotion * VARIANT_COUNT + 1, 0.12);
                self.model.ewc_pull(&anchor, &fisher, lambda);
                let gate_now = count_ok(self, &check);
                let probe_now = probes.iter().filter(|q| probe_ok(self, q)).count();
                if gate_now < gate_before || probe_now < probe_ref {
                    self.model = before;
                } else {
                    weights += 1;
                    probe_ref = probe_now;
                }
            }
        }

        let ok_after: Vec<bool> = probes.iter().map(|p| probe_ok(self, p)).collect();
        let probes_ok_after = ok_after.iter().filter(|v| **v).count();
        let fixed = ok_before.iter().zip(&ok_after).filter(|(b, a)| !**b && **a).count();
        let margin_after = margin_of(self);

        // ---- 최종 게이트(엄격) — 게이트 세트가 한 문장이라도 줄면 통째로 되돌린다.
        let gate_after = count_ok(self, &check);
        let unchanged = weights == 0;
        let accepted = !unchanged && gate_after >= gate_before;
        let restored = !unchanged && !accepted;
        if restored || unchanged {
            self.model = model_start;
        } else {
            self.mark_dirty();
        }
        let village_cleared = if accepted { self.drop_learned_village() } else { 0 };

        HybridReport {
            self_play: SelfPlayReport {
                closest_pair: closest,
                cycle: seed,
                probes: probes.len(),
                from_village,
                from_people,
                from_mentor,
                from_seeds,
                fixed: if accepted { fixed } else { 0 },
                margin_before,
                margin_after: if accepted { margin_after } else { margin_before },
                probes_ok_before,
                probes_ok_after: if accepted { probes_ok_after } else { probes_ok_before },
            },
            gate: GateReport {
                holdout_before,
                holdout_after: accuracy(self, &report),
                unseen_before,
                unseen_after: accuracy(self, &unseen),
                easy_before,
                easy_after: accuracy(self, &easy),
                gate_before,
                gate_after: count_ok(self, &check),
                accepted,
                restored,
                unchanged,
            },
            ewc_params: fisher.iter().filter(|f| **f > 0.01).count(),
            ewc_lambda: lambda,
            learned: if accepted { fixed } else { 0 },
            weights: if accepted { weights } else { 0 },
            village_heard: self.village_stats.heard,
            village_accuracy: self.village_stats.accuracy(),
            village_cleared,
            mentor_size: mentor.len(),
        }
    }

    /// 자기개선 요약 한 줄(로그·보고용). 바뀐 것이 없으면 그렇다고 적는다.
    pub fn describe_self_improve(r: &HybridReport) -> String {
        let s = &r.self_play;
        let g = &r.gate;
        let village = match r.village_accuracy {
            Some(a) => format!("마을 채점 {}회 {:.0}%", r.village_heard, a * 100.0),
            None => "마을 채점 아직 없음".to_string(),
        };
        let result = if g.unchanged {
            "변화 없음".to_string()
        } else if g.restored {
            "되돌림(게이트)".to_string()
        } else {
            format!("받아들임 · 새로 맞힘 {}", s.fixed)
        };
        format!(
            "자기개선: 재료 {}(마을 {}·사람 {}·선생님 {}·씨앗 {}) · {} · 성적표 {:.0}%→{:.0}% · 처음 말투 {:.0}%→{:.0}% · {}",
            s.probes,
            s.from_village,
            s.from_people,
            s.from_mentor,
            s.from_seeds,
            result,
            g.holdout_before * 100.0,
            g.holdout_after * 100.0,
            g.unseen_before * 100.0,
            g.unseen_after * 100.0,
            village
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn empty() -> Mentor {
        Mentor::default()
    }

    #[test]
    fn gate_and_report_sets_never_overlap() {
        let g: HashSet<String> = gate_set().into_iter().map(|(t, _)| normalize(&t)).collect();
        for (t, _) in report_set().iter().chain(unseen_set().iter()) {
            assert!(!g.contains(&normalize(t)), "성적표 문장이 게이트에 들어 있다: {t}");
        }
        // 성적표 말투는 공부 말투와 겹치지 않는다.
        for p in REPORT_PREFIX {
            assert!(!PREFIX.contains(&p));
        }
        for s in REPORT_SUFFIX {
            assert!(!SUFFIX.contains(&s));
        }
    }

    #[test]
    fn self_improve_never_lowers_the_gate_set() {
        let mut b = Brain::new_brain();
        let r = b.self_improve_with(1, 2, 32, 0.15, &empty());
        assert!(r.self_play.probes >= 8, "재료를 모아야: {}", r.self_play.probes);
        assert!(r.gate.gate_after >= r.gate.gate_before, "{:?}", r.gate);
        assert!(r.gate.accepted || r.gate.unchanged || r.gate.restored);
        if !r.gate.accepted {
            assert_eq!(r.learned, 0);
        }
    }

    #[test]
    fn same_seed_same_result_and_cycles_advance() {
        let mut a = Brain::new_brain();
        let mut a2 = Brain::new_brain();
        let ra = a.self_improve_with(11, 1, 24, 0.15, &empty());
        let ra2 = a2.self_improve_with(11, 1, 24, 0.15, &empty());
        assert_eq!(ra.self_play.probes, ra2.self_play.probes, "같은 씨앗은 같은 결과");
        assert_eq!(ra.gate.gate_after, ra2.gate.gate_after);
        // 앱에서 부르는 자기개선은 회차마다 씨앗이 바뀐다(매번 같은 문제만 풀지 않는다).
        let mut c = Brain::new_brain();
        let r1 = c.self_improve(1, 16, 0.15);
        let r2 = c.self_improve(1, 16, 0.15);
        assert_ne!(r1.self_play.cycle, r2.self_play.cycle);
    }

    #[test]
    fn taught_sentences_are_kept_and_memory_is_not_filled_with_probes() {
        let mut b = Brain::new_brain();
        let lessons = [
            ("할머니 댁에 다녀왔어", 5 * VARIANT_COUNT + 1),
            ("새 자전거를 샀어", 7 * VARIANT_COUNT + 1),
            ("시험에 떨어졌어", 23 * VARIANT_COUNT + 1),
            ("강아지가 아파", 21 * VARIANT_COUNT + 1),
            ("내일 소풍 간다", VARIANT_COUNT + 1),
        ];
        for (text, state) in lessons {
            b.teach(None, text, state);
        }
        let taught = b.taught().len();
        for cycle in 0..3 {
            let _ = b.self_improve_with(100 + cycle, 2, 40, 0.25, &empty());
        }
        assert_eq!(b.taught().len(), taught, "자기개선은 기억 칸을 채우지 않는다");
        for (text, state) in lessons {
            assert_eq!(b.hear(None, text).state, state, "{text} 를 잊으면 안 된다");
        }
    }

    #[test]
    fn village_mistakes_become_study_material_with_the_authored_answer() {
        let mut b = Brain::new_brain();
        // 로봇 3이 말한 문장을 로봇 1이 듣는다. 일부러 뇌가 틀리는 정답을 붙여 재료가 되게 한다.
        let text = "롤러코스터에서 내려왔어. 이제 마음이 놓여";
        let wrong = (guess(&b, Some(1), text) + 7) % EMOTION_COUNT;
        assert!(!b.grade(1, 3, text, wrong));
        assert_eq!(b.village_stats.heard, 1);
        assert_eq!(b.village_lessons().len(), 1);
        assert!(!b.grade(1, 3, text, wrong));
        assert_eq!(b.village_lessons().len(), 1, "같은 로봇의 같은 문장은 한 번만");
        let right = guess(&b, Some(1), text);
        assert!(b.grade(1, 3, text, right));
        assert_eq!(b.village_stats.correct, 1);
        let r = b.self_improve_with(5, 2, 24, 0.15, &empty());
        assert_eq!(r.self_play.from_village, 1);
        assert!(r.gate.gate_after >= r.gate.gate_before);
    }

    #[test]
    fn mentor_is_asked_only_when_the_brain_is_wrong_or_unsure() {
        let mut b = Brain::new_brain();
        // 뇌가 이미 확신하며 맞히는 씨앗 문장(시험 문장 아님) + 뇌가 틀리는 정답을 붙인 문장.
        let (known, ke) = SEEDS
            .iter()
            .copied()
            .find(|(t, e)| ok(&b, t, *e) && margin(&b.raw(None, t).probs) >= UNSURE)
            .unwrap();
        let hard = "냉장고 문을 열었더니 아무것도 없었어 휴";
        let wrong = (guess(&b, None, hard) + 5) % EMOTION_COUNT;
        let m = Mentor::parse(&format!("{known}\t{ke}\t0.95\n{hard}\t{wrong}\t0.95\n"));
        assert_eq!(m.len(), 2);
        let r = b.self_improve_with(9, 1, 16, 0.15, &m);
        assert_eq!(r.self_play.from_mentor, 1, "아는 문장은 묻지 않는다");
        assert_eq!(r.mentor_size, 2);
    }

    #[test]
    fn empirical_fisher_is_bounded_and_not_all_zero() {
        let b = Brain::new_brain();
        let f = empirical_fisher(&b, &owned(&HELDOUT[..6]));
        assert_eq!(f.len(), b.model.flat().len());
        assert!(f.iter().all(|v| (0.0..=1.0).contains(v)));
        assert!(f.iter().filter(|v| **v > 0.01).count() > 10);
    }

    #[test]
    fn a_damaging_step_is_rolled_back() {
        let mut b = Brain::new_brain();
        // 사람이 일부러 기초를 흔든 뒤에도, 자기개선은 게이트 세트를 더 나쁘게 만들지 않는다.
        for _ in 0..6 {
            b.teach(None, "너무 슬프고 힘들어", 2);
            b.teach(None, "배고파 죽겠어", 7 * VARIANT_COUNT + 2);
        }
        let r = b.self_improve_with(3, 1, 16, 0.3, &empty());
        assert!(r.gate.gate_after >= r.gate.gate_before || r.gate.restored);
    }

    #[test]
    fn report_line_says_when_nothing_changed() {
        let r = HybridReport { gate: GateReport { unchanged: true, ..Default::default() }, ..Default::default() };
        assert!(Brain::describe_self_improve(&r).contains("변화 없음"));
    }
}
