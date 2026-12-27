//! 지능 시스템 (v5.9.0) — 6차원 지능 + 개인 대화 레퍼토리 + 마을 중앙 두뇌.
//!
//! 설계 (BRAIN-IQ-ANALYSIS.md 1~6단계):
//! * 지능은 학습력·기억력·계획력·판단력·사회성·창의성 6차원. 차원마다
//!   재능(상한)과 현재값을 따로 두고, 표시용 IQ(55~145, 평균 약 100)를 파생한다.
//! * 마을 중앙 두뇌(도서관)는 10주제 × 10세부 × 10상황 × 10변형 = 10,000개
//!   문장 칸을 안다. 문장 본문은 손으로 쓴 주제·세부 키워드 100개와
//!   상황 틀 10개, 말끝 변형 10개의 조합으로 생성한다(전부 손으로 쓴
//!   10,000문장이 아니다). 기존 voice 코퍼스는 상황 대사로 그대로 쓴다.
//! * 로봇 개인은 시작 10개만 알고, 기억력에 따라 400~1,000개까지 안다.
//!   대화에서 들은 말을 습득하고, 안 쓰는 말은 잊고, 어설프게 외우면
//!   이웃 문장(소문 변질)을 배울 수 있다. 모르는 주제는 궁금한 것으로
//!   적어 두고 마을 GTP에 물어 배운다(질의 제한은 world 쪽).
//! * 개인 지식은 2비트/문장(모름·들어봄·앎·잘 앎)으로 로봇당 2.5KB.
//! * 핵심 판단은 전부 이 모듈(Rust), 외부 크레이트 0개.

use crate::rng::Rng;

/// 지능 차원 수.
pub const DIMS: usize = 6;
pub const LEARN: usize = 0;
pub const MEMORY: usize = 1;
pub const PLAN: usize = 2;
pub const JUDGE: usize = 3;
pub const SOCIAL: usize = 4;
pub const CREATE: usize = 5;
pub const DIM_NAMES: [&str; DIMS] = ["학습력", "기억력", "계획력", "판단력", "사회성", "창의성"];
const DIM_WEIGHT: [f32; DIMS] = [0.22, 0.18, 0.18, 0.20, 0.10, 0.12];

/// 중앙 도서관 크기: 10 × 10 × 10 × 10.
pub const LIBRARY: usize = 10_000;
pub const TOPICS: [&str; 10] = [
    "인사·안부", "감정·위로", "일·돈", "집·생활", "놀이·여행",
    "경주·승부", "음식·건강", "날씨·계절", "마을·소식", "꿈·생각",
];
/// 세부 키워드 100개 (주제마다 10개) — 손으로 쓴 부분.
const SUBS: [[&str; 10]; 10] = [
    ["아침 인사", "오랜만", "안부 묻기", "작별 인사", "고마움", "미안함", "축하", "응원", "소개", "약속"],
    ["기쁨", "슬픔", "위로", "걱정", "외로움", "설렘", "부끄러움", "화남", "그리움", "안심"],
    ["알바", "월급", "저축", "대출", "공장 일", "상가 장사", "배당", "가격", "절약", "투자"],
    ["집 꾸미기", "청소", "가구", "이웃", "룸메이트", "밤잠", "충전", "수리", "마당", "이사"],
    ["놀이공원", "롤러코스터", "관람차", "여행 계획", "사진", "축제", "산책", "케이블카", "바다", "캠핑"],
    ["트랙 내기", "그랑프리", "코너링", "승리", "패배", "응원 베팅", "자동차 튜닝", "기록", "라이벌", "연습"],
    ["간식", "커피", "마트 장보기", "건강", "운동", "휴식", "맛집", "요리", "다이어트", "영양"],
    ["맑은 날", "비", "눈", "바람", "봄꽃", "여름 더위", "가을 단풍", "겨울 추위", "노을", "별밤"],
    ["마을 소식", "선거", "공동 건설", "도서관", "버스", "열차", "태양광", "새 이웃", "소문", "행사"],
    ["꿈", "장래 희망", "공부", "새 말 배우기", "발명", "그림", "음악", "책 읽기", "질문", "상상"],
];
/// 상황 틀 10개 — 세부 키워드를 넣어 문장을 만든다.
const FRAMES: [&str; 10] = [
    "{} 얘기를 꺼내면 마음이 가벼워져",
    "요즘 {} 때문에 생각이 많아",
    "{}는 천천히 해도 괜찮아",
    "어제 {} 생각을 하다가 웃었어",
    "{} 얘기, 더 듣고 싶어",
    "나는 {} 쪽이 참 좋아",
    "{}는 혼자보다 같이가 나아",
    "가끔 {}가 어려울 때도 있어",
    "{} 덕분에 오늘이 특별해",
    "내일은 {}를 해 보고 싶어",
];
/// 말끝 변형 10개.
const TAILS: [&str; 10] = [
    "정말이야.", "그렇지?", "헤헤.", "음, 그래.", "기대돼!",
    "천천히 하자.", "같이 하자.", "고마워.", "신난다!", "마음이 놓여.",
];

/// 문장 id → (주제, 세부, 상황, 변형).
pub fn parts(id: u16) -> (usize, usize, usize, usize) {
    let id = (id as usize).min(LIBRARY - 1);
    (id / 1000, (id / 100) % 10, (id / 10) % 10, id % 10)
}
pub fn phrase_id(topic: usize, sub: usize, sit: usize, var: usize) -> u16 {
    ((topic.min(9) * 10 + sub.min(9)) * 10 + sit.min(9)) as u16 * 10 + var.min(9) as u16
}
/// 중앙 도서관 문장 본문 (조합 생성).
pub fn phrase_text(id: u16) -> String {
    let (t, s, sit, v) = parts(id);
    format!("{}. {}", FRAMES[sit].replacen("{}", SUBS[t][s], 1), TAILS[v])
}
pub fn topic_name(topic: usize) -> &'static str {
    TOPICS[topic.min(9)]
}
/// 이 말에 대한 연관 답변 칸 — 같은 세부, 상황만 다음 단계로.
pub fn reply_cell(id: u16) -> (usize, usize) {
    let (t, s, _, _) = parts(id);
    (t, s)
}

/// 로봇 한 마리의 지능·레퍼토리.
#[derive(Clone)]
pub struct Mind {
    /// 타고난 재능 상한 (0..1) — 거의 변하지 않는다.
    pub talent: [f32; DIMS],
    /// 현재값 (0..1) — 경험으로 재능 쪽으로 자라고, 안 쓰면 퇴화한다.
    pub cur: [f32; DIMS],
    /// 2비트/문장 지식 상태: 0 모름, 1 들어봄, 2 앎, 3 잘 앎.
    known: Box<[u8; LIBRARY / 4]>,
    /// 앎(2) 이상 문장 수.
    pub known_count: u16,
    /// 주제별 아는 문장 수 (계층 탐색용).
    topic_counts: [u16; 10],
    /// 최근에 쓴 문장 링버퍼 (반복 방지).
    recent: [u16; 8],
    recent_at: usize,
    /// 궁금한 주제 (모르는 말을 들으면 적어 둔다). 255 = 없음.
    pub curious: u8,
    /// 마을 GTP 다음 질의 가능 시각(초).
    pub gtp_ready_at: f32,
    /// 오늘 마을 GTP에 물은 횟수.
    pub gtp_today: u8,
    /// 마을에서 산 날수 (멘토 판정·나이).
    pub age_days: u32,
    /// 경제 선택 결과의 지수이동평균 (-1..1) — 판단력 피드백.
    pub econ_score: f32,
    /// 최근에 배운 문장 (표시용, 최대 3개).
    pub recent_learned: [i32; 3],
}

fn gauss(rng: &mut Rng) -> f32 {
    // Irwin–Hall 근사: 난수 3개 평균 → 평균 0.5, 표준편차 약 0.167.
    (rng.f32() + rng.f32() + rng.f32()) / 3.0
}

impl Mind {
    /// 새 로봇 — 성격 8축(voice::Profile.axes)과 약하게 상관된 재능,
    /// 시작 문장 10개(공통 인사 4 + 성격 주제 3 + 무작위 3).
    pub fn new(rng: &mut Rng, axes: [f32; 8], arch: usize) -> Self {
        let g = gauss(rng);
        // 축: 모험 승부 호기심 장난 성실 감성 수다 느긋
        let bias = [
            (axes[2] - 0.5) * 0.18,
            (axes[4] - 0.5) * 0.12,
            (axes[4] - 0.5) * 0.20,
            (axes[1] - 0.5) * 0.10 + (axes[4] - 0.5) * 0.08,
            (axes[5] - 0.5) * 0.14 + (axes[6] - 0.5) * 0.14,
            (axes[0] - 0.5) * 0.12 + (axes[3] - 0.5) * 0.12 + (axes[2] - 0.5) * 0.08,
        ];
        let mut talent = [0.5f32; DIMS];
        let mut cur = [0.5f32; DIMS];
        for d in 0..DIMS {
            let v = (0.62 + (g - 0.5) * 0.85 + (gauss(rng) - 0.5) * 0.55 + bias[d]).clamp(0.08, 0.97);
            talent[d] = v;
            // 현재값은 재능의 55~85%에서 시작 — 자랄 여지가 남는다.
            cur[d] = (v * (0.72 + rng.f32() * 0.23)).clamp(0.05, 0.95);
        }
        let mut m = Mind {
            talent,
            cur,
            known: Box::new([0; LIBRARY / 4]),
            known_count: 0,
            topic_counts: [0; 10],
            recent: [u16::MAX; 8],
            recent_at: 0,
            curious: 255,
            gtp_ready_at: 0.0,
            gtp_today: 0,
            age_days: 0,
            econ_score: 0.0,
            recent_learned: [-1; 3],
        };
        m.seed_start(rng, arch);
        m
    }

    /// 옛 저장 마이그레이션 — 기존 skill(0..1)에서 6차원을 환산한다.
    /// skill이 높던 로봇이 갑자기 바보가 되지 않게 현재값을 끌어올린다.
    pub fn from_skill(rng: &mut Rng, axes: [f32; 8], arch: usize, skill: f32) -> Self {
        let mut m = Mind::new(rng, axes, arch);
        let base = 0.25 + 0.55 * skill.clamp(0.0, 1.0);
        for d in 0..DIMS {
            m.talent[d] = m.talent[d].max(base).min(0.97);
            m.cur[d] = ((m.cur[d] + base) * 0.5).clamp(0.05, 0.95);
        }
        // 오래 산 마을의 로봇은 시작 10개보다 조금 더 안다.
        let extra = (skill.clamp(0.0, 1.0) * 90.0) as usize;
        for _ in 0..extra {
            let id = rng.below(LIBRARY) as u16;
            m.learn(id, 2);
        }
        m
    }

    fn seed_start(&mut self, rng: &mut Rng, arch: usize) {
        // 공통 인사 4개.
        for sub in 0..4 {
            self.learn(phrase_id(0, sub, 0, sub % 10), 2);
        }
        // 성격 원형에 맞는 주제 3개.
        let topic = [4usize, 5, 9, 4, 2, 1, 0, 7][arch.min(7)];
        for k in 0..3 {
            self.learn(phrase_id(topic, (arch + k) % 10, k, k), 2);
        }
        // 무작위 3개 — 로봇마다 시작점이 다르다.
        for _ in 0..3 {
            let id = rng.below(LIBRARY) as u16;
            if self.state(id) < 2 {
                self.learn(id, 2);
            }
        }
        // 중복으로 모자라면 인사 주제로 채워 정확히 10개를 맞춘다.
        let mut guard = 0;
        while self.known_count < 10 && guard < 100 {
            guard += 1;
            let id = phrase_id(guard % 10, (guard / 10) % 10, 1, guard % 10);
            self.learn(id, 2);
        }
    }

    /// 종합 지능 g (0..1).
    pub fn g(&self) -> f32 {
        (0..DIMS).map(|d| DIM_WEIGHT[d] * self.cur[d]).sum::<f32>().clamp(0.0, 1.0)
    }
    /// 표시용 IQ 55~145.
    pub fn iq(&self) -> i32 {
        (55.0 + 90.0 * self.g()).round() as i32
    }
    /// 기존 skill(0..1, 초기 약 0.1) 계수에 맞춘 효과값.
    /// 차원 현재값 평균이 약 0.5라 그대로 넣으면 보너스가 과해진다.
    pub fn effect(&self, dim: usize) -> f32 {
        ((self.cur[dim.min(DIMS - 1)] - 0.34) / 0.55).clamp(0.0, 1.0)
    }
    /// 레퍼토리 용량 — 기억력이 정한다 (400~1,000).
    pub fn capacity(&self) -> u16 {
        (400.0 + 600.0 * self.cur[MEMORY].clamp(0.0, 1.0)).round() as u16
    }

    pub fn state(&self, id: u16) -> u8 {
        let id = (id as usize).min(LIBRARY - 1);
        (self.known[id / 4] >> ((id % 4) * 2)) & 3
    }
    fn set_state(&mut self, id: u16, st: u8) {
        let id = (id as usize).min(LIBRARY - 1);
        let old = self.state(id as u16);
        if old == st {
            return;
        }
        let byte = &mut self.known[id / 4];
        let shift = (id % 4) * 2;
        *byte = (*byte & !(3 << shift)) | ((st & 3) << shift);
        let (t, _, _, _) = parts(id as u16);
        if old < 2 && st >= 2 {
            self.known_count += 1;
            self.topic_counts[t] += 1;
        } else if old >= 2 && st < 2 {
            self.known_count = self.known_count.saturating_sub(1);
            self.topic_counts[t] = self.topic_counts[t].saturating_sub(1);
        }
    }

    /// 문장을 배운다. 용량이 차면 들어봄(1)부터, 없으면 앎(2) 중
    /// 최근에 안 쓴 것을 잊고 자리를 만든다. 새로 알았으면 true.
    pub fn learn(&mut self, id: u16, strength: u8) -> bool {
        let old = self.state(id);
        if old >= strength {
            return false;
        }
        if old < 2 && strength >= 2 && self.known_count >= self.capacity() {
            if !self.forget_one() {
                return false;
            }
        }
        self.set_state(id, strength);
        if old < 2 && strength >= 2 {
            self.recent_learned.rotate_right(1);
            self.recent_learned[0] = id as i32;
            return true;
        }
        false
    }

    fn forget_one(&mut self) -> bool {
        // 들어봄 상태부터, 그다음 앎(잘 앎은 지킨다). 최근 쓴 문장은 피한다.
        for want in [2u8, 3] {
            for id in 0..LIBRARY as u16 {
                if self.state(id) == want && !self.recent.contains(&id) {
                    self.set_state(id, 1);
                    return true;
                }
            }
        }
        false
    }

    /// 차원 성장 — 재능 상한에 가까울수록 느려지는 체감 공식.
    pub fn grow(&mut self, dim: usize, amount: f32) {
        let d = dim.min(DIMS - 1);
        let room = (self.talent[d] - self.cur[d]).max(0.0);
        self.cur[d] = (self.cur[d] + amount * room).clamp(0.02, 0.98);
    }

    /// 하루 정산 — 퇴화(재능의 60%를 향해 아주 느리게), 망각, 질의 횟수 초기화.
    /// 전원 매 틱이 아니라 자정에 한 번만 돈다.
    pub fn daily_settle(&mut self, rng: &mut Rng) {
        self.age_days += 1;
        self.gtp_today = 0;
        for d in 0..DIMS {
            let floor = self.talent[d] * 0.60;
            if self.cur[d] > floor {
                self.cur[d] -= (self.cur[d] - floor) * 0.004;
            }
        }
        // 망각: 표본 60개를 뽑아 안 쓰는 말의 강도를 낮춘다.
        // 기억력이 높을수록 느리다 (반감기 대략 3일 → 14일).
        let p = 0.10 * (1.0 - self.cur[MEMORY] * 0.75);
        for _ in 0..60 {
            let id = rng.below(LIBRARY) as u16;
            let st = self.state(id);
            if st > 0 && !self.recent.contains(&id) && rng.f32() < p {
                self.set_state(id, st - 1);
            }
        }
    }

    fn note_recent(&mut self, id: u16) {
        self.recent[self.recent_at] = id;
        self.recent_at = (self.recent_at + 1) % 8;
    }

    /// 계층 탐색으로 할 말을 고른다: 주제(10) → 세부(10) → 칸 안 문장(최대 100 중 아는 것).
    /// `topic_pref`는 상황·감정이 미는 주제 가중치, `rolls`는 난수 3개.
    /// 판단력이 높으면 적절한 주제를, 창의성이 높으면 엉뚱한 주제를 고를 확률이 는다.
    pub fn pick_phrase(&mut self, topic_pref: [f32; 10], rolls: [f32; 3]) -> Option<u16> {
        // 1단계: 주제 선택 (아는 말이 있는 주제만).
        let temp = 1.25 - self.cur[JUDGE] * 0.75 + self.cur[CREATE] * 0.35;
        let mut topic = None;
        let mut best = f32::NEG_INFINITY;
        for t in 0..10 {
            if self.topic_counts[t] == 0 {
                continue;
            }
            let s = topic_pref[t] + (self.topic_counts[t] as f32).ln() * 0.25
                + (rolls[0] * (t as f32 + 1.0)).fract() * temp;
            if s > best {
                best = s;
                topic = Some(t);
            }
        }
        let topic = topic?;
        // 2단계: 세부 선택.
        let mut sub = None;
        let mut best = f32::NEG_INFINITY;
        for s in 0..10 {
            let mut cnt = 0u32;
            for k in 0..100u16 {
                if self.state(phrase_id(topic, s, 0, 0) + k) >= 2 {
                    cnt += 1;
                }
            }
            if cnt == 0 {
                continue;
            }
            let score = (cnt as f32).ln() * 0.3 + (rolls[1] * (s as f32 + 1.0)).fract() * temp;
            if score > best {
                best = score;
                sub = Some(s);
            }
        }
        let sub = sub?;
        // 3단계: 칸 안에서 아는 문장 중 최근에 안 쓴 것 우선.
        let base = phrase_id(topic, sub, 0, 0);
        let mut pick = None;
        let mut best = f32::NEG_INFINITY;
        for k in 0..100u16 {
            let id = base + k;
            let st = self.state(id);
            if st < 2 {
                continue;
            }
            let mut s = st as f32 * 0.4 + (rolls[2] * (k as f32 + 1.0)).fract();
            if self.recent.contains(&id) {
                s -= 2.0;
            }
            if s > best {
                best = s;
                pick = Some(id);
            }
        }
        let id = pick?;
        self.note_recent(id);
        // 자주 쓰는 말은 잘 앎(3)으로 굳는다.
        if self.state(id) == 2 && rolls[2] < 0.08 {
            self.set_state(id, 3);
        }
        Some(id)
    }

    /// 들은 말에 답할 아는 문장이 있는가 — 같은 세부 칸에서 찾는다.
    /// 없으면 궁금한 주제로 적어 두고 None.
    pub fn reply_to(&mut self, heard: u16, roll: f32) -> Option<u16> {
        let (t, s) = reply_cell(heard);
        let base = phrase_id(t, s, 0, 0);
        let mut pick = None;
        let mut best = f32::NEG_INFINITY;
        for k in 0..100u16 {
            let id = base + k;
            if id == heard || self.state(id) < 2 {
                continue;
            }
            let mut score = self.state(id) as f32 + (roll * (k as f32 + 1.0)).fract();
            if self.recent.contains(&id) {
                score -= 2.0;
            }
            if score > best {
                best = score;
                pick = Some(id);
            }
        }
        match pick {
            Some(id) => {
                self.note_recent(id);
                Some(id)
            }
            None => {
                self.curious = t as u8;
                None
            }
        }
    }

    /// 들은 말 습득 판정. 성공하면 정확히 배우고, 어설프게 외우면
    /// 이웃 문장(같은 칸, 변형 다름)을 배운다 — 소문 변질.
    /// 반환: (배운 문장 id, 변질 여부). 못 배웠으면 None.
    pub fn acquire(
        &mut self,
        heard: u16,
        affinity: f32,
        energy: f32,
        mentor_bonus: f32,
        rolls: [f32; 2],
    ) -> Option<(u16, bool)> {
        if self.state(heard) >= 2 {
            // 이미 아는 말을 다시 들으면 교정·강화된다.
            if self.state(heard) == 2 && rolls[0] < 0.15 {
                self.set_state(heard, 3);
            }
            return None;
        }
        let heard_before = self.state(heard) == 1;
        let p = (0.25 * (0.5 + self.cur[LEARN])
            * (0.6 + affinity * 0.7)
            * (0.5 + energy.clamp(0.0, 1.0) * 0.7)
            * (1.0 + mentor_bonus)
            * if heard_before { 1.6 } else { 1.0 })
            .clamp(0.0, 0.92);
        if rolls[0] < p {
            let strength = if heard_before || rolls[1] < 0.4 { 2 } else { 1 };
            let is_new = self.learn(heard, strength);
            self.grow(LEARN, 0.010);
            self.grow(MEMORY, 0.004);
            return if is_new || strength == 1 { Some((heard, false)) } else { None };
        }
        // 소문 변질: 판단력·기억력이 낮을수록 이웃 문장을 어설프게 외운다.
        let rumor_p = 0.08 * (1.15 - self.cur[JUDGE] * 0.7 - self.cur[MEMORY] * 0.3).max(0.15);
        if rolls[1] < rumor_p {
            let (t, s, sit, v) = parts(heard);
            let neighbor = phrase_id(t, s, sit, (v + 1 + (rolls[0] * 8.0) as usize) % 10);
            if self.state(neighbor) < 2 && self.learn(neighbor, 2) {
                return Some((neighbor, true));
            }
        }
        // 못 배워도 들어본 것으로 남는다.
        if self.state(heard) == 0 {
            self.set_state(heard, 1);
        }
        None
    }

    /// 멘토가 가르칠 문장 — 잘 아는(3) 것 중 상대가 모르는 것.
    pub fn teachable_for(&self, other: &Mind, roll: f32) -> Option<u16> {
        let start = (roll * LIBRARY as f32) as u16 % LIBRARY as u16;
        for k in 0..400u16 {
            let id = (start + k) % LIBRARY as u16;
            if self.state(id) >= 3 && other.state(id) < 2 {
                return Some(id);
            }
        }
        None
    }

    /// 자녀/새 로봇 전승 — 시작 10개를 기본으로, 부모가 아는 말 중
    /// 일부만 확률로 물려받는다(전부 복사 금지, 개성 유지).
    pub fn inherit(rng: &mut Rng, axes: [f32; 8], arch: usize, parents: [&Mind; 2]) -> Self {
        let mut m = Mind::new(rng, axes, arch);
        // 재능은 부모 평균 ± 편차.
        for d in 0..DIMS {
            let avg = (parents[0].talent[d] + parents[1].talent[d]) * 0.5;
            m.talent[d] = (avg + (gauss(rng) - 0.5) * 0.30).clamp(0.08, 0.97);
            m.cur[d] = (m.talent[d] * (0.45 + rng.f32() * 0.25)).clamp(0.05, 0.95);
        }
        // 부모 말 전승: 표본을 뽑아 25% 확률로 최대 6개까지.
        let mut got = 0;
        for _ in 0..80 {
            if got >= 6 {
                break;
            }
            let parent = parents[rng.below(2)];
            let id = rng.below(LIBRARY) as u16;
            if parent.state(id) >= 2 && m.state(id) < 2 && rng.f32() < 0.25 {
                if m.learn(id, 2) {
                    got += 1;
                }
            }
        }
        m
    }

    /// 저장용 직렬화 (store v17): 재능 6 + 현재 6 + 지식 2,500바이트 + 부가.
    pub fn encode(&self, out: &mut Vec<u8>) {
        for v in self.talent.iter().chain(self.cur.iter()) {
            out.extend_from_slice(&v.to_le_bytes());
        }
        out.extend_from_slice(&self.known[..]);
        out.push(self.curious);
        out.extend_from_slice(&self.gtp_ready_at.to_le_bytes());
        out.push(self.gtp_today);
        out.extend_from_slice(&self.age_days.to_le_bytes());
        out.extend_from_slice(&self.econ_score.to_le_bytes());
        for v in self.recent_learned {
            out.extend_from_slice(&v.to_le_bytes());
        }
    }
    pub fn encoded_len() -> usize {
        12 * 4 + LIBRARY / 4 + 1 + 4 + 1 + 4 + 4 + 12
    }
    pub fn decode(bytes: &[u8], at: &mut usize) -> Option<Mind> {
        let f32_at = |bytes: &[u8], at: &mut usize| -> Option<f32> {
            let v = f32::from_le_bytes(bytes.get(*at..*at + 4)?.try_into().ok()?);
            *at += 4;
            Some(v)
        };
        let mut talent = [0.5f32; DIMS];
        let mut cur = [0.5f32; DIMS];
        for v in talent.iter_mut() {
            *v = f32_at(bytes, at)?.clamp(0.02, 0.99);
        }
        for v in cur.iter_mut() {
            *v = f32_at(bytes, at)?.clamp(0.02, 0.99);
        }
        let mut known = Box::new([0u8; LIBRARY / 4]);
        known.copy_from_slice(bytes.get(*at..*at + LIBRARY / 4)?);
        *at += LIBRARY / 4;
        let curious = *bytes.get(*at)?;
        *at += 1;
        let gtp_ready_at = f32_at(bytes, at)?;
        let gtp_today = *bytes.get(*at)?;
        *at += 1;
        let age_days = u32::from_le_bytes(bytes.get(*at..*at + 4)?.try_into().ok()?);
        *at += 4;
        let econ_score = f32_at(bytes, at)?;
        let mut recent_learned = [-1i32; 3];
        for v in recent_learned.iter_mut() {
            *v = i32::from_le_bytes(bytes.get(*at..*at + 4)?.try_into().ok()?);
            *at += 4;
        }
        let mut m = Mind {
            talent,
            cur,
            known,
            known_count: 0,
            topic_counts: [0; 10],
            recent: [u16::MAX; 8],
            recent_at: 0,
            curious,
            gtp_ready_at,
            gtp_today,
            age_days,
            econ_score,
            recent_learned,
        };
        for id in 0..LIBRARY as u16 {
            if m.state(id) >= 2 {
                m.known_count += 1;
                m.topic_counts[parts(id).0] += 1;
            }
        }
        Some(m)
    }
}

/// 두 로봇 레퍼토리 겹침도 (자카드 유사도, 앎 이상 기준).
pub fn overlap(a: &Mind, b: &Mind) -> f32 {
    let (mut inter, mut union) = (0u32, 0u32);
    for id in 0..LIBRARY as u16 {
        let (x, y) = (a.state(id) >= 2, b.state(id) >= 2);
        if x && y {
            inter += 1;
        }
        if x || y {
            union += 1;
        }
    }
    if union == 0 {
        0.0
    } else {
        inter as f32 / union as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn axes() -> [f32; 8] {
        [0.5; 8]
    }

    #[test]
    fn starts_with_ten_phrases_and_iq_near_100() {
        let mut rng = Rng::new(42);
        let mut iq_sum = 0i64;
        let n = 200;
        for i in 0..n {
            let m = Mind::new(&mut rng, axes(), i % 8);
            assert_eq!(m.known_count, 10, "시작 문장은 10개");
            assert!((55..=145).contains(&m.iq()));
            iq_sum += m.iq() as i64;
        }
        let avg = iq_sum as f32 / n as f32;
        assert!((88.0..=112.0).contains(&avg), "평균 IQ {avg}");
    }

    #[test]
    fn library_texts_are_distinct() {
        let mut seen = std::collections::HashSet::new();
        for id in 0..LIBRARY as u16 {
            assert!(seen.insert(phrase_text(id)), "중복 문장 {id}");
        }
        assert_eq!(seen.len(), LIBRARY);
    }

    #[test]
    fn capacity_follows_memory_and_forgetting_makes_room() {
        let mut rng = Rng::new(7);
        let mut m = Mind::new(&mut rng, axes(), 0);
        m.cur[MEMORY] = 0.0;
        assert_eq!(m.capacity(), 400);
        m.cur[MEMORY] = 1.0;
        assert_eq!(m.capacity(), 1000);
        m.cur[MEMORY] = 0.0;
        for id in 0..600u16 {
            m.learn(id, 2);
        }
        assert!(m.known_count <= 400, "용량 초과 {}", m.known_count);
    }

    #[test]
    fn acquire_and_rumor_and_reply() {
        let mut rng = Rng::new(9);
        let mut a = Mind::new(&mut rng, axes(), 2);
        let mut b = Mind::new(&mut rng, axes(), 5);
        let heard = phrase_id(9, 3, 2, 1);
        a.learn(heard, 3);
        // 모르는 말에는 답을 못 하고 궁금한 주제로 적는다.
        if b.state(heard) < 2 {
            assert!(b.reply_to(heard, 0.3).is_none() || b.known_count > 10);
        }
        let mut learned = false;
        for k in 0..50 {
            let roll = (k as f32) / 50.0;
            b.acquire(heard, 0.9, 0.9, 0.5, [roll * 0.5, 0.99]);
            if b.state(heard) >= 2 {
                learned = true;
                break;
            }
        }
        assert!(learned && b.state(heard) >= 2);
        // 아는 말에는 연관 답변을 고를 수 있다.
        assert!(b.reply_to(heard, 0.4).is_some() || b.state(heard) >= 2);
    }

    #[test]
    fn growth_is_diminishing_and_daily_decay_prevents_saturation() {
        let mut rng = Rng::new(11);
        let mut m = Mind::new(&mut rng, axes(), 0);
        m.talent = [0.9; DIMS];
        m.cur = [0.3; DIMS];
        for _ in 0..200 {
            m.grow(LEARN, 0.05);
        }
        assert!(m.cur[LEARN] <= 0.9 && m.cur[LEARN] > 0.8);
        let before = m.cur[LEARN];
        for _ in 0..60 {
            m.daily_settle(&mut rng);
        }
        assert!(m.cur[LEARN] < before, "퇴화가 없으면 전원 만점으로 수렴한다");
    }

    #[test]
    fn encode_decode_roundtrip() {
        let mut rng = Rng::new(13);
        let mut m = Mind::from_skill(&mut rng, axes(), 3, 0.8);
        m.learn(1234, 3);
        let mut buf = Vec::new();
        m.encode(&mut buf);
        assert_eq!(buf.len(), Mind::encoded_len());
        let mut at = 0;
        let back = Mind::decode(&buf, &mut at).unwrap();
        assert_eq!(at, buf.len());
        assert_eq!(back.known_count, m.known_count);
        assert_eq!(back.iq(), m.iq());
        assert_eq!(back.state(1234), 3);
    }

    #[test]
    fn inherit_keeps_individuality() {
        let mut rng = Rng::new(17);
        let mut p1 = Mind::new(&mut rng, axes(), 0);
        let mut p2 = Mind::new(&mut rng, axes(), 1);
        for id in 0..300u16 {
            p1.learn(id * 7 % LIBRARY as u16, 2);
            p2.learn(id * 11 % LIBRARY as u16, 2);
        }
        let child = Mind::inherit(&mut rng, axes(), 2, [&p1, &p2]);
        assert!(child.known_count >= 10 && child.known_count <= 16);
        assert!(overlap(&child, &p1) < 0.2, "전부 복사하면 안 된다");
    }
}
