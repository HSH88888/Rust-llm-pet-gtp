//! v5.9.18 — 🏯 한옥 강변 마을 — 자율 주민 100명(번호 300~399).
//!
//! * 금융허브(890,590 · 순환도로 r 135)와 달빛 정원 마을(1200,600 · r 106) 남쪽 **S자 강굽이 양쪽**.
//! * 10개 마을 × 10채 = 100채. 서편 4개 마을(300~339번 · 금융허브·달빛 정원 과 같은 땅) +
//!   동편 6개 마을(340~399번 · 강 건너 동쪽 대지 — 대숲마을은 달빛 정원 동쪽 강변).
//!   마을마다 골목(방향 φ) 양쪽에 5채씩 마주 보고 앉는다 — 집 k 의 순번 h = k/10, j = k%10.
//! * 집 좌표·현관·다리 아치·저잣거리 자리·물길은 화면 `hanok.js` 의 `HK` 와 1:1 이다.
//!   러스트는 판단·상태만, Three.js 가 그린다.

pub const FIRST: usize = 300;
pub const COUNT: usize = 100;
/// 마을 하나에 10채(골목 양쪽 5채씩).
pub const PER: usize = 10;
/// 골목을 따라 이웃한 집 사이 간격(m) · 골목 중심에서 집 중심까지 옆 거리(m).
pub const SP: f32 = 9.4;
pub const LAT: f32 = 5.55;
/// 골목 길이 반(m) — 마을 중심에서 골목 끝까지.
pub const LANE_HALF: f32 = 24.0;
/// 집 중심에서 현관(골목 쪽 돌담 문간 밖)까지.
pub const DOOR: f32 = 4.45;

/// 마을 10곳: (중심 x, 중심 z, 골목 방향 도°) — hanok.js HK.HAMLETS 와 같은 값.
///  0~3 서편(금융허브·달빛 정원 쪽) · 4~9 동편(강 건너 동쪽 대지).
pub const HAMLETS: [(f32, f32, f32); 10] = [
    (850.0, 754.0, 6.0), (935.0, 792.0, 2.0), (1012.0, 762.0, -12.0), (1060.0, 676.0, 90.0),
    (1278.0, 790.0, 90.0), (1120.0, 902.0, 90.0), (1098.0, 1002.0, 90.0), (880.0, 1015.0, 0.0),
    (1272.0, 1078.0, 90.0), (1400.0, 1078.0, 0.0),
];
/// 서편 4개 마을(300~339번)과 동편 6개 마을(340~399번)의 경계.
pub const WEST_COUNT: usize = 40;

/// 연꽃 연못 3곳 (x, z, 반지름).
pub const PONDS: [(f32, f32, f32); 3] = [(925.0, 758.0, 8.0), (1130.0, 986.0, 8.0), (1340.0, 1140.0, 7.6)];
/// 팔각 정자 2기 (x, z, 반지름).
pub const PAVILIONS: [(f32, f32, f32); 2] = [(944.0, 741.0, 4.4), (1127.0, 846.0, 4.6)];
/// 물레방아 오두막 자리.
pub const MILL: (f32, f32) = (1008.0, 938.0);
/// 나루터 잔교 — 물가 (940,924) → 물 안쪽 (940,884).
pub const DOCK: [(f32, f32); 2] = [(940.0, 924.0), (940.0, 884.0)];
/// 저잣거리 3곳: (중심 x, 중심 z, 방향 — 1 이면 골목이 z축, 0 이면 x축).
///  0 = 서편 한옥 장터(북쪽 띠) · 1 = 동편 한옥 장터(강 건너 대지) · 2 = 강변 한옥 장터(반도·남쪽 둑).
pub const MARKETS: [(f32, f32, f32); 3] = [(1033.0, 706.0, 1.0), (1310.0, 1018.0, 0.0), (985.0, 972.0, 0.0)];
/// 아치형 나무 다리 2개: (x0, z0, x1, z1, 아치 높이, 반폭).
///  0 = 달빛 다리(서편 ↔ 강 안쪽 반도) · 1 = 강변 아치교(반도 ↔ 동쪽 대지).
pub const BRIDGES: [(f32, f32, f32, f32, f32, f32); 2] = [
    (1118.0, 706.0, 1122.0, 834.0, 4.6, 2.3),
    (1168.0, 976.0, 1288.0, 976.0, 5.6, 2.5),
];
/// 강변 산책길 — 물·집을 피한 안전한 길목·광장·다리 어귀 (밤 산책 목적지로 쓴다).
///  같은 땅(강을 건너지 않고 걸어갈 수 있는 지역)끼리 묶는다 — region 0 서편 · 1 동편 · 2 강굽이 안쪽(반도·남쪽 둑).
pub const SPOTS_WEST: [(f32, f32); 9] = [
    (912.0, 792.0), (935.0, 792.0), (959.0, 793.0), (988.0, 767.0), (1012.0, 762.0), (1035.0, 757.0),
    (1033.0, 706.0), (1060.0, 676.0), (1118.0, 708.0),
];
pub const SPOTS_EAST: [(f32, f32); 5] = [
    (1288.0, 978.0), (1310.0, 1018.0), (1272.0, 1058.0), (1376.0, 1078.0), (1424.0, 1078.0),
];
pub const SPOTS_POCKET: [(f32, f32); 14] = [
    (1122.0, 842.0), (1120.0, 878.0), (1120.0, 926.0), (1124.0, 950.0), (1101.0, 978.0), (1098.0, 1002.0),
    (1098.0, 1026.0), (1060.0, 1022.0), (1020.0, 1018.0), (960.0, 1016.0), (904.0, 1015.0), (856.0, 1015.0),
    (1168.0, 978.0), (1168.0, 976.0),
];
/// 지역별 산책길 목적지 (0 서편 · 1 동편 · 2 강굽이 안쪽).
pub fn region_spots(r: usize) -> &'static [(f32, f32)] {
    match r { 0 => &SPOTS_WEST, 1 => &SPOTS_EAST, _ => &SPOTS_POCKET }
}
/// 지역별 마을 번호.
pub fn region_hamlets(r: usize) -> &'static [usize] {
    match r { 0 => &[0, 1, 2, 3], 1 => &[4, 8, 9], _ => &[5, 6, 7] }
}
/// 지역별 연꽃 연못(PONDS 색인) · 팔각 정자(없는 땅은 None).
pub const POND_OF_REGION: [usize; 3] = [0, 2, 1];
pub fn pavilion_of_region(r: usize) -> Option<usize> {
    match r { 0 => Some(0), 2 => Some(1), _ => None }
}
/// 이 지역에서 걸어갈 수 있는 아치 다리와 그 어귀(0 = 다리의 (x0,z0) 끝 · 1 = (x1,z1) 끝).
///  서편(0)은 달빛 다리 북쪽 끝 · 동편(1)은 강변 아치교 동쪽 끝 · 강굽이 안쪽(2)은 두 다리 모두.
pub fn region_bridges(r: usize) -> &'static [(usize, usize)] {
    match r { 0 => &[(0, 0)], 1 => &[(1, 1)], _ => &[(0, 1), (1, 0)] }
}
/// S자 강굽이 물줄기 제어점 — core.js waterLine 의 상류 물줄기 일부(왼쪽 2점·오른쪽 1점은 곡선 보정용).
pub const RIVER: [(f32, f32); 18] = [
    (560.0, 88.0), (610.0, 237.0), (594.0, 416.0), (671.0, 622.0), (760.0, 770.0), (880.0, 880.0),
    (1020.0, 850.0), (1120.0, 760.0), (1210.0, 820.0), (1240.0, 950.0), (1160.0, 1060.0), (1080.0, 1150.0),
    (1140.0, 1250.0), (1290.0, 1310.0), (1440.0, 1280.0), (1550.0, 1350.0), (1560.0, 1500.0), (1460.0, 1630.0),
];
/// 강둑 모래(반폭 31 + 1.4) 바깥에 사람이 설 수 있는 여유 — 물줄기 중심선에서 이 거리 안은 물가.
pub const RIVER_CLEAR: f32 = 34.0;

/// 100명의 이름 · 성격 · 한 줄 소개 — 기존 300마리와 겹치지 않는 새 이름.
pub const PEOPLE: [(&str, &str, &str); COUNT] = [
    ("기와", "포근한 마당지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("처마", "다정한 마당지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("대들보", "느긋한 마당지기", "장독대를 닦고 된장을 담가요"),
    ("툇마루", "해맑은 마당지기", "대숲 사이로 바람 소리를 들어요"),
    ("사랑채", "포근한 담장쟁이", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("안채", "다정한 담장쟁이", "아치 다리 위에서 강바람을 쐬어요"),
    ("문간채", "느긋한 담장쟁이", "장독대를 닦고 된장을 담가요"),
    ("초가", "해맑은 담장쟁이", "대숲 사이로 바람 소리를 들어요"),
    ("짚풀", "포근한 연못지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("흙담", "다정한 연못지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("돌담", "느긋한 연못지기", "장독대를 닦고 된장을 담가요"),
    ("창호", "해맑은 연못지기", "대숲 사이로 바람 소리를 들어요"),
    ("한지", "포근한 대청지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("아궁이", "다정한 대청지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("부뚜막", "느긋한 대청지기", "장독대를 닦고 된장을 담가요"),
    ("장독대", "해맑은 대청지기", "대숲 사이로 바람 소리를 들어요"),
    ("우물가", "포근한 기와공", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("디딜방아", "다정한 기와공", "아치 다리 위에서 강바람을 쐬어요"),
    ("물레방아", "느긋한 기와공", "장독대를 닦고 된장을 담가요"),
    ("도리깨", "해맑은 기와공", "대숲 사이로 바람 소리를 들어요"),
    ("가래", "포근한 목수벗", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("쟁기", "다정한 목수벗", "아치 다리 위에서 강바람을 쐬어요"),
    ("호미", "느긋한 목수벗", "장독대를 닦고 된장을 담가요"),
    ("지게", "해맑은 목수벗", "대숲 사이로 바람 소리를 들어요"),
    ("삼태기", "포근한 아궁이지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("광주리", "다정한 아궁이지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("소쿠리", "느긋한 아궁이지기", "장독대를 닦고 된장을 담가요"),
    ("모종", "해맑은 아궁이지기", "대숲 사이로 바람 소리를 들어요"),
    ("씨앗", "포근한 장독지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("논두렁", "다정한 장독지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("밭두렁", "느긋한 장독지기", "장독대를 닦고 된장을 담가요"),
    ("두렁길", "해맑은 장독지기", "대숲 사이로 바람 소리를 들어요"),
    ("고샅길", "포근한 나루지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("골목길", "다정한 나루지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("돌담길", "느긋한 나루지기", "장독대를 닦고 된장을 담가요"),
    ("너럭바위", "해맑은 나루지기", "대숲 사이로 바람 소리를 들어요"),
    ("디딤돌", "포근한 정자지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("징검다리", "다정한 정자지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("섶다리", "느긋한 정자지기", "장독대를 닦고 된장을 담가요"),
    ("나룻배", "해맑은 정자지기", "대숲 사이로 바람 소리를 들어요"),
    ("뱃사공", "포근한 대숲지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("나루터", "다정한 대숲지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("개울가", "느긋한 대숲지기", "장독대를 닦고 된장을 담가요"),
    ("냇가", "해맑은 대숲지기", "대숲 사이로 바람 소리를 들어요"),
    ("샘터", "포근한 꽃밭지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("약수터", "다정한 꽃밭지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("버드나무", "느긋한 꽃밭지기", "장독대를 닦고 된장을 담가요"),
    ("능수버들", "해맑은 꽃밭지기", "대숲 사이로 바람 소리를 들어요"),
    ("갈대", "포근한 우물지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("억새", "다정한 우물지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("창포", "느긋한 우물지기", "장독대를 닦고 된장을 담가요"),
    ("연잎", "해맑은 우물지기", "대숲 사이로 바람 소리를 들어요"),
    ("수련", "포근한 골목지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("부들", "다정한 골목지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("초승달", "느긋한 골목지기", "장독대를 닦고 된장을 담가요"),
    ("보름달", "해맑은 골목지기", "대숲 사이로 바람 소리를 들어요"),
    ("박공", "포근한 다리지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("용마루", "다정한 다리지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("기왓장", "느긋한 다리지기", "장독대를 닦고 된장을 담가요"),
    ("암키와", "해맑은 다리지기", "대숲 사이로 바람 소리를 들어요"),
    ("수키와", "포근한 서당지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("막새", "다정한 서당지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("토담", "느긋한 서당지기", "장독대를 닦고 된장을 담가요"),
    ("초석", "해맑은 서당지기", "대숲 사이로 바람 소리를 들어요"),
    ("주춧돌", "포근한 방앗간지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("들보", "다정한 방앗간지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("창방", "느긋한 방앗간지기", "장독대를 닦고 된장을 담가요"),
    ("평방", "해맑은 방앗간지기", "대숲 사이로 바람 소리를 들어요"),
    ("대공", "포근한 차밭지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("서까래", "다정한 차밭지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("부연", "느긋한 차밭지기", "장독대를 닦고 된장을 담가요"),
    ("합각", "해맑은 차밭지기", "대숲 사이로 바람 소리를 들어요"),
    ("팔작지붕", "포근한 벚꽃지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("맞배지붕", "다정한 벚꽃지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("우진각", "느긋한 벚꽃지기", "장독대를 닦고 된장을 담가요"),
    ("문살", "해맑은 벚꽃지기", "대숲 사이로 바람 소리를 들어요"),
    ("띠살", "포근한 돌담지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("아랫방", "다정한 돌담지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("윗방", "느긋한 돌담지기", "장독대를 닦고 된장을 담가요"),
    ("다락", "해맑은 돌담지기", "대숲 사이로 바람 소리를 들어요"),
    ("헛간", "포근한 소목장이", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("곳간", "다정한 소목장이", "아치 다리 위에서 강바람을 쐬어요"),
    ("외양간", "느긋한 소목장이", "장독대를 닦고 된장을 담가요"),
    ("뒤꼍", "해맑은 소목장이", "대숲 사이로 바람 소리를 들어요"),
    ("앞뜰", "포근한 떡방아꾼", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("텃밭", "다정한 떡방아꾼", "아치 다리 위에서 강바람을 쐬어요"),
    ("채마밭", "느긋한 떡방아꾼", "장독대를 닦고 된장을 담가요"),
    ("고추밭", "해맑은 떡방아꾼", "대숲 사이로 바람 소리를 들어요"),
    ("호박넝쿨", "포근한 빨래터지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("감나무", "다정한 빨래터지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("매화나무", "느긋한 빨래터지기", "장독대를 닦고 된장을 담가요"),
    ("앵두나무", "해맑은 빨래터지기", "대숲 사이로 바람 소리를 들어요"),
    ("살구나무", "포근한 옹기장이", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("자두나무", "다정한 옹기장이", "아치 다리 위에서 강바람을 쐬어요"),
    ("대추나무", "느긋한 옹기장이", "장독대를 닦고 된장을 담가요"),
    ("석류나무", "해맑은 옹기장이", "대숲 사이로 바람 소리를 들어요"),
    ("탱자나무", "포근한 장터지기", "한옥 강변 마을에서 기와를 올리고 살아요"),
    ("무궁화", "다정한 장터지기", "아치 다리 위에서 강바람을 쐬어요"),
    ("채송화", "느긋한 장터지기", "장독대를 닦고 된장을 담가요"),
    ("봉숭아", "해맑은 장터지기", "대숲 사이로 바람 소리를 들어요"),
];

fn tau() -> f32 {
    std::f32::consts::TAU
}

/// 집 k(0..99) 의 (중심 x, 중심 z, 현관이 바라보는 방위 yaw).
pub fn house(k: usize) -> (f32, f32, f32) {
    let k = k % COUNT;
    let h = k / PER;
    let j = k % PER;
    let hm = HAMLETS[h.min(9)];
    let phi = hm.2.to_radians();
    let (sin_phi, cos_phi) = phi.sin_cos();
    // 골목 방향 d = (cos φ, sin φ) · 오른쪽 수직 p = (−sin φ, cos φ)
    let (dx, dz) = (cos_phi, sin_phi);
    let (px, pz) = (-dz, dx);
    let idx = j >> 1;
    let side: f32 = if j & 1 == 1 { 1.0 } else { -1.0 };
    let t = (idx as f32 - 2.0) * SP;
    let lat = side * LAT;
    let x = hm.0 + dx * t + px * lat;
    let z = hm.1 + dz * t + pz * lat;
    let fx = -side * px;
    let fz = -side * pz;
    (x, z, fx.atan2(fz))
}

/// 집 k 가 바라보는 방위(현관 쪽).
pub fn angle(k: usize) -> f32 {
    house(k).2
}

/// 집 k 의 중심 좌표.
pub fn home(k: usize) -> (f32, f32) {
    let (x, z, _) = house(k);
    (x, z)
}

/// 집 k 의 현관 앞 자리 — 돌담 문간 밖 골목 쪽.
pub fn door(k: usize) -> (f32, f32) {
    let (x, z, ry) = house(k);
    (x + ry.sin() * DOOR, z + ry.cos() * DOOR)
}

/// 주민 번호 → 집 번호(0..99).
pub fn k_of(i: usize) -> usize {
    (i - FIRST) % COUNT
}

/// 집 k 가 속한 마을 골목의 끝(which 0 = 골목 시작, 1 = 골목 끝) — 돌담 밖 열린 어귀.
/// 막다른 집 마당 대신 골목으로 들어가는 첫 길목이라 집으로 돌아가는 길잡이로 쓴다.
pub fn lane_end(k: usize, which: usize) -> (f32, f32) {
    let hm = HAMLETS[(k % COUNT) / PER];
    let phi = hm.2.to_radians();
    let (s, c) = phi.sin_cos();
    let t = if which == 0 { -(LANE_HALF + 0.6) } else { LANE_HALF + 0.6 };
    (hm.0 + c * t, hm.1 + s * t)
}

/// 주민 i 의 저잣거리 — 강 건너지 않고 걸어갈 수 있는 같은 땅의 장터.
///  0 서편 장터: 버들·연꽃·금송·달빛 마을(300~339번) · 1 동편 장터: 대숲·정자·봉황 마을(340~349, 380~399번)
///  2 강변 장터: 나루·기와·초가 마을(350~379번 · 강굽이 안쪽 반도와 남쪽 둑).
pub fn market_of(i: usize) -> usize {
    let h = (i.saturating_sub(FIRST) % COUNT) / PER;
    if h < 4 { 0 } else if h == 4 || h >= 8 { 1 } else { 2 }
}

fn market_axes(m: usize) -> (f32, f32, f32, f32) {
    let mm = MARKETS[m.min(2)];
    if mm.2 > 0.5 { (0.0, 1.0, 1.0, 0.0) } else { (1.0, 0.0, 0.0, 1.0) }
}

/// 저잣거리 m 의 상가 shop(0..5) 계산대 앞 자리 — 주민이 서는 곳.
pub fn shop_stand(m: usize, shop: usize) -> (f32, f32) {
    let mm = MARKETS[m.min(2)];
    let (dx, dz, px, pz) = market_axes(m);
    let t = (shop.min(5) as f32 - 2.5) * 6.5;
    (mm.0 + dx * t + px * 0.75, mm.1 + dz * t + pz * 0.75)
}
/// 저잣거리 m 의 상가 shop 몸체 중심.
pub fn shop_stall(m: usize, shop: usize) -> (f32, f32) {
    let mm = MARKETS[m.min(2)];
    let (dx, dz, px, pz) = market_axes(m);
    let t = (shop.min(5) as f32 - 2.5) * 6.5;
    (mm.0 + dx * t + px * 3.7, mm.1 + dz * t + pz * 3.7)
}
/// 저잣거리 m 의 시설 f(0 차고 · 1 수리소 · 2 은행 · 3 충전) 대기 자리.
pub fn facility_stand(m: usize, f: usize, k: usize) -> (f32, f32) {
    let mm = MARKETS[m.min(2)];
    let (dx, dz, px, pz) = market_axes(m);
    let t = (f.min(3) as f32 - 1.5) * 8.5;
    let j = ((k % 4) as f32 - 1.5) * 0.55;
    (mm.0 + dx * (t + j) - px * 1.0, mm.1 + dz * (t + j) - pz * 1.0)
}
/// 저잣거리 m 의 시설 f 몸체 중심.
pub fn facility_body(m: usize, f: usize) -> (f32, f32) {
    let mm = MARKETS[m.min(2)];
    let (dx, dz, px, pz) = market_axes(m);
    let t = (f.min(3) as f32 - 1.5) * 8.5;
    (mm.0 + dx * t - px * 3.9, mm.1 + dz * t - pz * 3.9)
}

/// 다리 b 의 포물선 아치 위 점 (x, y, z) — u 0..1.
pub fn bridge_point(b: usize, u: f32) -> (f32, f32, f32) {
    let bd = BRIDGES[b.min(1)];
    let u = u.clamp(0.0, 1.0);
    (
        bd.0 + (bd.2 - bd.0) * u,
        0.35 + bd.4 * 4.0 * u * (1.0 - u),
        bd.1 + (bd.3 - bd.1) * u,
    )
}

/// (x,z) 가 다리 위면 그 아치 높이, 아니면 0 — hanok.js HK.bridgeY 와 같은 식.
pub fn deck_y(x: f32, z: f32) -> f32 {
    let mut y = 0.0f32;
    for bd in BRIDGES.iter() {
        let ax = bd.2 - bd.0;
        let az = bd.3 - bd.1;
        let l2 = ax * ax + az * az;
        let t = ((x - bd.0) * ax + (z - bd.1) * az) / l2;
        if !(0.0..=1.0).contains(&t) { continue; }
        let lat = ((x - bd.0) * az - (z - bd.1) * ax).abs() / l2.sqrt();
        if lat > bd.5 - 0.15 { continue; }
        y = y.max(0.35 + bd.4 * 4.0 * t * (1.0 - t));
    }
    y
}

/// 한옥 강변 마을 권역 안인가 — 넓은 경계(집·골목·광장·다리 어귀 포함).
pub fn on_hanok(x: f32, z: f32) -> bool {
    (760.0..=1520.0).contains(&x) && (620.0..=1260.0).contains(&z)
}

// ── 물줄기 중심선 (centripetal Catmull-Rom — Three.js CatmullRomCurve3 기본값과 같은 식) ──
fn cr_point(p0: (f32, f32), p1: (f32, f32), p2: (f32, f32), p3: (f32, f32), u: f32) -> (f32, f32) {
    let d = |a: (f32, f32), b: (f32, f32)| ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt();
    let mut dt0 = d(p0, p1).sqrt();
    let mut dt1 = d(p1, p2).sqrt();
    let mut dt2 = d(p2, p3).sqrt();
    if dt1 < 1e-4 { dt1 = 1.0; }
    if dt0 < 1e-4 { dt0 = dt1; }
    if dt2 < 1e-4 { dt2 = dt1; }
    let t1 = dt0;
    let t2 = t1 + dt1;
    let t3 = t2 + dt2;
    let t = t1 + (t2 - t1) * u;
    let lerp = |a: (f32, f32), b: (f32, f32), ta: f32, tb: f32| -> (f32, f32) {
        let k = (tb - t) / (tb - ta);
        (a.0 * k + b.0 * (1.0 - k), a.1 * k + b.1 * (1.0 - k))
    };
    let a1 = lerp(p0, p1, 0.0, t1);
    let a2 = lerp(p1, p2, t1, t2);
    let a3 = lerp(p2, p3, t2, t3);
    let b1 = lerp(a1, a2, 0.0, t2);
    let b2 = lerp(a2, a3, t1, t3);
    let k = (t2 - t) / (t2 - t1);
    (b1.0 * k + b2.0 * (1.0 - k), b1.1 * k + b2.1 * (1.0 - k))
}

/// 강굽이 물줄기 중심선 표본(제어점마다 16표본 · 안쪽 구간만).
pub fn river_points() -> &'static Vec<(f32, f32)> {
    static PTS: std::sync::OnceLock<Vec<(f32, f32)>> = std::sync::OnceLock::new();
    PTS.get_or_init(|| {
        let n = RIVER.len();
        let mut out = Vec::with_capacity((n - 2) * 16);
        for i in 1..n - 2 {
            let p0 = RIVER[i - 1];
            let p1 = RIVER[i];
            let p2 = RIVER[i + 1];
            let p3 = RIVER[i + 2];
            for k in 0..16 {
                out.push(cr_point(p0, p1, p2, p3, k as f32 / 16.0));
            }
        }
        out
    })
}

/// 물줄기 중심선까지의 거리.
pub fn river_dist(x: f32, z: f32) -> f32 {
    river_nearest(x, z).0.sqrt()
}

fn push_circle(x: &mut f32, z: &mut f32, cx: f32, cz: f32, r: f32) {
    let dx = *x - cx;
    let dz = *z - cz;
    let d = dx.hypot(dz);
    if d < r {
        if d > 1e-4 {
            *x = cx + dx / d * r;
            *z = cz + dz / d * r;
        } else {
            *x = cx + r;
        }
    }
}

/// 집 돌담 마당 직사각형 표(중심·sin·cos) — push_out 마다 삼각함수를 다시 계산하지 않도록 한 번만 만든다.
struct HouseObb { cx: f32, cz: f32, s: f32, c: f32 }
fn house_obbs() -> &'static [HouseObb; COUNT] {
    static OBBS: std::sync::OnceLock<[HouseObb; COUNT]> = std::sync::OnceLock::new();
    OBBS.get_or_init(|| std::array::from_fn(|k| {
        let (hx, hz, ry) = house(k);
        let (s, c) = ry.sin_cos();
        // 돌담 마당까지 통째 직사각형(현관 DOOR 4.45 는 밖): 로컬 z −2.75..4.25 → 중심 0.75 · 반깊이 3.5.
        HouseObb { cx: hx + 0.75 * s, cz: hz + 0.75 * c, s, c }
    }))
}

fn obstacles(p: &mut [f32; 3]) {
    let (mut x, mut z) = (p[0], p[2]);
    // 집 100채 — 먼저 바깥원(반지름 6.3m)으로 걸러내고 가까운 집만 직사각형 판정.
    for o in house_obbs().iter() {
        let dx = x - o.cx;
        let dz = z - o.cz;
        if dx * dx + dz * dz > 40.0 { continue; }
        let lx = dx * o.c - dz * o.s;
        let lz = dx * o.s + dz * o.c;
        if lx.abs() < 4.45 && lz.abs() < 3.5 {
            let pen_x = 4.45 - lx.abs();
            let pen_z = 3.5 - lz.abs();
            let (nlx, nlz) = if pen_x < pen_z {
                (if lx >= 0.0 { 4.45 } else { -4.45 }, lz)
            } else {
                (lx, if lz >= 0.0 { 3.5 } else { -3.5 })
            };
            x = o.cx + nlx * o.c + nlz * o.s;
            z = o.cz - nlx * o.s + nlz * o.c;
        }
    }
    for pd in PONDS.iter() { push_circle(&mut x, &mut z, pd.0, pd.1, pd.2 + 0.9); }
    for pv in PAVILIONS.iter() { push_circle(&mut x, &mut z, pv.0, pv.1, pv.2 + 0.8); }
    for m in 0..3 {
        for s in 0..6 {
            let st = shop_stall(m, s);
            push_circle(&mut x, &mut z, st.0, st.1, 2.4);
        }
        for f in 0..4 {
            let fb = facility_body(m, f);
            push_circle(&mut x, &mut z, fb.0, fb.1, if f == 3 { 1.6 } else { 2.6 });
        }
    }
    push_circle(&mut x, &mut z, MILL.0, MILL.1, 2.6);
    p[0] = x; p[2] = z;
}

/// 물줄기 중심선에서 가장 가까운 점 (거리²·점).
fn river_nearest(x: f32, z: f32) -> (f32, f32, f32) {
    let pts = river_points();
    let mut best = f32::MAX;
    let mut bx = 0.0f32;
    let mut bz = 0.0f32;
    for w in pts.windows(2) {
        let a = w[0];
        let b = w[1];
        let dx = b.0 - a.0;
        let dz = b.1 - a.1;
        let l2 = dx * dx + dz * dz;
        let t = if l2 > 1e-9 { (((x - a.0) * dx + (z - a.1) * dz) / l2).clamp(0.0, 1.0) } else { 0.0 };
        let qx = a.0 + dx * t;
        let qz = a.1 + dz * t;
        let ex = x - qx;
        let ez = z - qz;
        let d2 = ex * ex + ez * ez;
        if d2 < best { best = d2; bx = qx; bz = qz; }
    }
    (best, bx, bz)
}

/// 장애물·강둑과 겹치면 밖으로 부드럽게 민다 — 집 돌담·연못·정자·상가·물레방아·강.
/// 다리 위(아치 통로)에서는 밀지 않는다.
pub fn push_out(p: &mut [f32; 3]) {
    if deck_y(p[0], p[2]) > 0.0 { return; }
    obstacles(p);
    // 강둑 — 물줄기 중심선에서 RIVER_CLEAR 밖으로
    let (d2, bx, bz) = river_nearest(p[0], p[2]);
    if d2 < RIVER_CLEAR * RIVER_CLEAR {
        let ux = p[0] - bx;
        let uz = p[2] - bz;
        let l = ux.hypot(uz);
        if l > 1e-4 {
            p[0] = bx + ux / l * RIVER_CLEAR;
            p[2] = bz + uz / l * RIVER_CLEAR;
        } else {
            p[0] = bx + RIVER_CLEAR;
            p[2] = bz;
        }
        obstacles(p);
    }
}

/// 막힌 자리인가(현관·산책로 테스트용).
pub fn blocked(x: f32, z: f32) -> bool {
    let mut q = [x, 0.0, z];
    let before = (q[0], q[2]);
    push_out(&mut q);
    (q[0] - before.0).abs() > 1e-4 || (q[2] - before.1).abs() > 1e-4
}

/// 다리 위 산책 목표 — 자기 땅 쪽 다리 어귀 절반의 아치 위.
/// `end` 는 다리의 어느 끝 쪽(0 = (x0,z0), 1 = (x1,z1)) · `u0` 은 0..1 난수.
pub fn bridge_stroll_at(b: usize, end: usize, u0: f32) -> (f32, f32) {
    let u = if end == 0 { 0.08 + 0.34 * u0 } else { 0.58 + 0.34 * u0 };
    let pt = bridge_point(b, u);
    (pt.0, pt.2)
}

/// 주민 i 가 자기 땅에서 걸어갈 수 있는 다리 중 하나를 골라 그 아치 위 목표를 돌려준다.
pub fn bridge_stroll(i: usize, pick: usize, u0: f32) -> (f32, f32) {
    let list = region_bridges(market_of(i));
    let &(b, end) = &list[pick % list.len()];
    bridge_stroll_at(b, end, u0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hundred_hanok_residents_join_after_the_300() {
        assert_eq!(FIRST, 300);
        assert_eq!(FIRST + COUNT, crate::world::ACTOR_COUNT);
        assert_eq!(PEOPLE.len(), COUNT);
        let names: std::collections::HashSet<&str> = PEOPLE.iter().map(|p| p.0).collect();
        assert_eq!(names.len(), COUNT, "이름 중복");
        let w = crate::world::World::new();
        let mut old: std::collections::HashSet<&str> = (0..FIRST).map(|i| w.pets[i].name).collect();
        for k in 0..COUNT {
            assert!(old.insert(PEOPLE[k].0), "기존 이름과 겹침 {}", PEOPLE[k].0);
            let p = &w.pets[FIRST + k];
            assert_eq!(p.name, PEOPLE[k].0);
            let (hx, hz) = home(k);
            let (dx, dz) = door(k);
            assert_eq!((p.home_x, p.home_z), (dx, dz));
            assert!(on_hanok(hx, hz) && on_hanok(dx, dz));
            assert!(!blocked(dx, dz), "현관 {k} 이 막혔다");
            assert!(river_dist(dx, dz) > RIVER_CLEAR + 1.0, "현관 {k} 이 강둑에 걸렸다");
        }
        // 어느 두 집도 5.5m 보다 가깝지 않다.
        for a in 0..COUNT {
            for b in (a + 1)..COUNT {
                let (ax, az) = home(a);
                let (bx, bz) = home(b);
                assert!((ax - bx).hypot(az - bz) >= 5.5, "집 {a}·{b} 겹침");
            }
        }
        // 마을 10곳 — 서편 4곳은 금융허브·달빛 정원 쪽, 동편 6곳은 강 건너.
        for (h, hm) in HAMLETS.iter().enumerate() {
            assert!(on_hanok(hm.0, hm.1), "마을 {h}");
            for j in 0..PER {
                let (hx, hz) = home(h * PER + j);
                assert!((hx - hm.0).hypot(hz - hm.1) < 23.0, "집이 골목 밖 {h}-{j}");
            }
        }
        // 집터가 강둑 물가·기존 금융허브 순환도로(r 150)·달빛 정원(r 106) 밖.
        // 골목 어귀(0·1)와 어귀 → 현관 길이 돌담·집에 막히지 않는다(집으로 돌아가는 길잡이).
        for k in 0..COUNT {
            let (dx, dz) = door(k);
            for w in 0..2 {
                let (ex, ez) = lane_end(k, w);
                assert!(!blocked(ex, ez), "골목 어귀 {k}-{w} 가 막혔다");
                for q in 0..=40 {
                    let u = q as f32 / 40.0;
                    let mut pp = [ex + (dx - ex) * u, 0.0, ez + (dz - ez) * u];
                    let (x0, z0) = (pp[0], pp[2]);
                    push_out(&mut pp);
                    let disp = (pp[0] - x0).hypot(pp[2] - z0);
                    assert!(disp < 0.65, "골목 길 {k}-{w} {u:.2} 에서 밀린다 {disp:.2}");
                }
            }
        }
        for k in 0..COUNT {
            let (hx, hz) = home(k);
            assert!(river_dist(hx, hz) > RIVER_CLEAR + 6.0, "집 {k} 이 강에 너무 가깝다 {}", river_dist(hx, hz));
            assert!((hx - 890.0).hypot(hz - 590.0) > 152.0, "집 {k} 이 금융허브 순환도로 안");
            assert!((hx - 1200.0).hypot(hz - 600.0) > 108.0, "집 {k} 이 달빛 정원 안");
        }
    }

    #[test]
    fn bridges_arch_over_the_river_and_connect_both_banks() {
        // 두 다리 모두 양 끝이 마른 땅(강둑 밖)이고, 한가운데는 강 위를 아치로 건넌다.
        for b in 0..2 {
            let a = bridge_point(b, 0.0);
            let m = bridge_point(b, 0.5);
            let e = bridge_point(b, 1.0);
            assert!(river_dist(a.0, a.2) > RIVER_CLEAR, "다리 {b} 남쪽 어귀가 물가");
            assert!(river_dist(e.0, e.2) > RIVER_CLEAR, "다리 {b} 북쪽 어귀가 물가");
            assert!(river_dist(m.0, m.2) < 20.0, "다리 {b} 가운데가 물 위가 아니다 {}", river_dist(m.0, m.2));
            assert!(m.1 > 4.0, "다리 {b} 아치 높이 {}", m.1);
            assert!(deck_y(m.0, m.2) > 4.0);
            assert!(!blocked(m.0, m.2), "다리 위는 밀려나지 않는다");
            // 다리 기둥 옆(옆으로 15m)은 아치 밖 — 높이 0 이고 강물이라 막힌다.
            let ax = BRIDGES[b].2 - BRIDGES[b].0;
            let az = BRIDGES[b].3 - BRIDGES[b].1;
            let l = ax.hypot(az);
            let (px, pz) = (m.0 - az / l * 15.0, m.2 + ax / l * 15.0);
            assert!(deck_y(px, pz) == 0.0, "다리 밖은 높이 0");
            assert!(blocked(px, pz), "다리 옆 강물은 막힌다 b{b}");
        }
        // 끝·가운데 모두 on_hanok.
        for b in 0..2 { let p = bridge_point(b, 0.5); assert!(on_hanok(p.0, p.2)); }
    }

    #[test]
    fn market_stalls_and_stands_sit_inside_the_village_and_clear_of_obstacles() {
        for m in 0..3 {
            for s in 0..6 {
                let (cx, cz) = shop_stand(m, s);
                assert!(on_hanok(cx, cz), "상가 {m}-{s} 계산대");
                assert!(!blocked(cx, cz), "상가 {m}-{s} 계산대가 막혔다");
                let (stx, stz) = shop_stall(m, s);
                assert!(river_dist(stx, stz) > RIVER_CLEAR + 1.0);
            }
            for f in 0..4 {
                let (cx, cz) = facility_stand(m, f, FIRST + f);
                assert!(!blocked(cx, cz), "시설 {m}-{f} 대기 자리가 막혔다");
            }
        }
    }

    #[test]
    fn spots_and_doors_are_clear_walkable_ground() {
        for r in 0..3 {
            for &(x, z) in region_spots(r).iter() {
                assert!(!blocked(x, z), "산책길 목적지 r{r} ({x},{z}) 가 막혔다");
                assert!(on_hanok(x, z));
            }
        }
        // 모든 주민이 자기 땅에서 걸어갈 수 있는 다리 위 목표를 갖는다(아치 높이 > 2m).
        for i in FIRST..FIRST + COUNT {
            let list = region_bridges(market_of(i));
            assert!(!list.is_empty());
            for p in 0..list.len() {
                let (x, z) = bridge_stroll(i, p, 0.5);
                assert!(deck_y(x, z) > 2.0, "다리 위 산책 목표가 아치 밖 ({x},{z})");
            }
            // 다리 어귀(목표 절반의 끝)가 강둑 밖 마른 땅이다.
            for &(b, end) in list.iter() {
                let e = bridge_point(b, if end == 0 { 0.0 } else { 1.0 });
                assert!(river_dist(e.0, e.2) > RIVER_CLEAR, "주민 {i} 다리 {b} 어귀가 물가");
            }
        }
    }
}
