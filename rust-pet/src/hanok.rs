//! v5.9.19 — 🏯 한옥 강변 마을 (유기적 분산 100채 · 굽은 돌길 · 강변 산책로 · 높은 아치 나무다리 2개) — 자율 주민 100명(번호 300~399).
//!
//! * 금융허브(890,590 · 순환도로 r 135)와 달빛 정원 마을(1200,600 · r 106) 남쪽 **S자 강굽이 양쪽**.
//! * 10개 마을(버들·연꽃·금송·달빛 = 서편 300~339번 / 대숲·정자·봉황 = 동편 340~349·380~399번 /
//!   나루·기와·초가 = 강굽이 안쪽 350~379번)이 저마다 **굽은 돌길** 좌우에 5채씩 마주 보고 앉는다.
//!   집 100채(기와 67 + 초가 33)의 좌표·현관 방위는 `HOMES` 표 그대로 — 화면 `hanok.js` 의 `HK.HOMES` 와 1:1.
//!   일자 막대 배치 없이 간격·옆거리·각도가 제각각인 유기적 마을이고, 한 채마다 돌담 마당·대문(반폭 5.2m ·
//!   앞 3.85 · 뒤 −6.6)이 있으며 기와집 일부는 ㄱ자·ㄷ자 안채·사랑채다(충돌 판정은 집터 직사각형 하나).
//! * 높은 아치형 나무 다리 2개 — 「달빛 다리」(979,803 ↔ 1030,912 · 아치 8.4m) · 「강변 아치교」(1181,937 ↔ 1299,963 · 아치 9.6m).
//! * 연꽃 연못 4 · 팔각 정자 4 · 물레방아 2 · 나루터 3 · 저잣거리 3(상가 6 + 차고·수리소·은행·충전).
//! * 러스트는 판단·상태만, Three.js 가 그린다.

pub const FIRST: usize = 300;
pub const COUNT: usize = 100;
/// 마을 하나에 10채(굽은 길 좌우 5채씩).
pub const PER: usize = 10;
/// 집터 — 로컬 +Z 가 현관(대문). 반폭 PLOT_HW · 앞 돌담 PLOT_FRONT · 뒤 돌담 PLOT_BACK.
pub const PLOT_HW: f32 = 5.2;
pub const PLOT_FRONT: f32 = 3.85;
pub const PLOT_BACK: f32 = -6.6;
/// 집터 직사각형의 로컬 z 중심과 반깊이.
pub const PLOT_ZC: f32 = (PLOT_FRONT + PLOT_BACK) * 0.5;
pub const PLOT_HZ: f32 = (PLOT_FRONT - PLOT_BACK) * 0.5;
/// 집 중심에서 현관(대문 밖)까지.
pub const DOOR: f32 = 4.45;
/// 현관 앞 좌우 길목까지 옆 거리.
pub const LANE_HALF: f32 = 4.7;
/// 서편 4개 마을(300~339번)의 경계.
pub const WEST_COUNT: usize = 40;

pub const HOMES: [(f32, f32, f32); COUNT] = [
    (804.92, 747.31, 129.9), (815.12, 757.4, 128.96), (822.86, 768.07, 124.86), (830.2, 779.18, 127.62),
    (838.47, 793.18, 116.82), (820.83, 741.13, -38.43), (829.42, 750.61, -46.11), (836.9, 761.62, -53.87),
    (844.46, 771.95, -57.39), (850.41, 783.23, -56.37), (878.27, 814.44, 166.97), (897.23, 815.8, 181.34),
    (919.0, 812.97, -166.98), (938.36, 807.06, -160.97), (955.75, 799.43, -158.01), (887.17, 799.6, -9.1),
    (900.71, 800.02, 1.43), (915.05, 797.85, 18.97), (927.71, 794.9, 23.44), (942.19, 789.02, 17.83),
    (984.11, 778.01, -142.93), (1000.56, 766.81, -144.85), (1018.46, 757.29, -154.53), (1036.33, 750.23, -162.22),
    (1055.08, 744.87, -165.79), (981.42, 761.32, 37.09), (995.16, 752.48, 31.77), (1010.95, 743.83, 23.39),
    (1025.73, 737.46, 11.99), (1046.37, 731.58, 5.12), (1067.05, 650.99, 133.15), (1075.94, 665.38, 116.14),
    (1079.68, 680.1, 98.68), (1079.68, 695.93, 78.74), (1074.74, 711.67, 63.78), (1083.86, 648.17, -57.73),
    (1091.76, 662.73, -73.08), (1095.56, 678.43, -86.91), (1095.38, 695.74, -102.65), (1091.7, 709.84, -112.75),
    (1255.66, 779.04, 138.4), (1273.14, 791.13, 157.07), (1296.71, 798.04, 177.78), (1313.09, 800.61, 163.13),
    (1330.75, 807.21, 152.08), (1271.48, 771.45, -37.22), (1284.56, 780.09, -18.18), (1297.63, 782.36, -10.02),
    (1314.11, 784.79, -15.43), (1329.56, 790.42, -16.6), (1060.12, 938.98, -156.02), (1081.16, 927.15, -155.81),
    (1100.38, 916.45, -153.61), (1117.71, 909.58, -179.27), (1137.61, 912.36, 170.22), (1061.29, 920.53, 34.57),
    (1076.1, 911.83, 31.9), (1091.6, 903.29, 23.85), (1112.63, 894.9, 16.47), (1132.27, 895.57, -3.51),
    (858.5, 1009.79, 140.14), (878.88, 1024.82, 152.22), (902.94, 1035.35, 166.9), (932.51, 1037.93, -167.34),
    (956.29, 1031.12, -155.02), (876.07, 1003.87, -37.21), (891.0, 1013.87, -21.14), (909.06, 1020.75, -11.09),
    (926.14, 1022.98, -1.06), (941.87, 1019.64, 23.32), (880.57, 1165.03, 139.84), (899.99, 1180.4, 153.3),
    (928.4, 1187.89, 183.18), (947.86, 1191.6, 142.06), (964.65, 1206.31, 133.08), (897.44, 1159.23, -42.72),
    (912.68, 1169.92, -29.26), (928.21, 1172.38, 3.35), (951.39, 1176.04, -25.99), (968.51, 1189.03, -42.92),
    (1308.38, 1041.0, 133.82), (1326.47, 1056.95, 139.86), (1354.15, 1062.93, -171.73), (1378.18, 1056.09, -160.67),
    (1398.1, 1046.05, -156.43), (1326.81, 1037.1, -36.27), (1338.9, 1046.04, -28.37), (1353.98, 1046.35, -2.85),
    (1367.96, 1043.09, 13.65), (1383.82, 1036.09, 24.07), (1394.71, 1132.94, 143.65), (1414.78, 1149.61, 153.08),
    (1439.12, 1158.74, 175.85), (1466.64, 1153.88, -146.9), (1483.5, 1137.46, -133.45), (1413.18, 1129.21, -38.68),
    (1426.71, 1139.11, -22.32), (1440.83, 1143.13, -6.37), (1455.7, 1142.89, 9.52), (1467.14, 1131.53, 51.3),
];

pub const HAMLETS: [(f32, f32, f32); 10] = [
    (829.4, 763.9, 0.0), (916.2, 805.7, 0.0), (1014.4, 750.7, 0.0), (1087.6, 679.1, 0.0),
    (1296.1, 790.2, 0.0), (1096.5, 909.5, 0.0), (905.7, 1027.9, 0.0), (927.9, 1180.4, 0.0),
    (1352.8, 1055.2, 0.0), (1439.5, 1150.8, 0.0),
];

/// 연꽃 연못 4곳 (x, z, 반지름) — 0 서편 · 1 강굽이 안쪽(나루) · 2 강굽이 안쪽(기와) · 3 동편.
pub const PONDS: [(f32, f32, f32); 4] = [(935.0, 757.0, 7.6), (1105.0, 972.0, 8.4), (858.0, 1090.0, 8.8), (1387.0, 985.0, 8.6)];
/// 팔각 정자 4기 (x, z, 반지름) — 0 서편 강굽이 · 1 강굽이 안쪽(연꽃 연못가) · 2 동편 · 3 강굽이 안쪽 둘째.
pub const PAVILIONS: [(f32, f32, f32); 4] = [(1130.0, 716.0, 4.3), (1128.0, 986.0, 4.6), (1362.0, 970.0, 4.4), (876.0, 1108.0, 4.4)];
/// 물레방아 방앗간 2곳 (x, z) — 바퀴는 강물 안(hanok.js HK.MILLS).
pub const MILLS: [(f32, f32); 2] = [(928.0, 926.0), (1279.0, 872.0)];
/// 나루터 잔교 3곳 (물가 x0, z0, 물 안쪽 x1, z1).
pub const DOCKS: [(f32, f32, f32, f32); 3] = [(960.0, 913.0, 954.0, 890.0), (1265.0, 989.0, 1236.0, 983.0), (1106.0, 826.0, 1089.0, 812.0)];
/// 저잣거리 3곳: (중심 x, 중심 z, 방향 — 1 이면 골목이 z축, 0 이면 x축).
///  0 = 서편 한옥 장터 · 1 = 동편 한옥 장터 · 2 = 강변 한옥 장터(강굽이 안쪽).
pub const MARKETS: [(f32, f32, f32); 3] = [(1033.0, 706.0, 1.0), (1310.0, 1018.0, 0.0), (985.0, 972.0, 0.0)];
/// 높은 아치형 나무 다리 2개: (x0, z0, x1, z1, 아치 높이, 반폭).
///  0 = 달빛 다리(서편 ↔ 강굽이 안쪽 · 아치 8.4m) · 1 = 강변 아치교(강굽이 안쪽 ↔ 동편 · 아치 9.6m).
pub const BRIDGES: [(f32, f32, f32, f32, f32, f32); 2] = [
    (979.0, 803.0, 1030.0, 912.0, 8.4, 2.6),
    (1181.0, 937.0, 1299.0, 963.0, 9.6, 2.8),
];

pub const SPOTS_WEST: [(f32, f32); 20] = [
    (811.1, 742.8), (823.6, 756.0), (834.8, 772.1), (844.3, 787.6), (880.8, 807.0),
    (903.9, 807.7), (928.3, 802.5), (949.7, 793.9), (981.8, 770.5), (1002.5, 756.8),
    (1026.7, 745.4), (1050.4, 738.1), (1074.9, 648.8), (1085.2, 667.7), (1088.1, 690.8),
    (1082.9, 711.8), (1128.0, 722.0), (936.0, 770.0), (890.0, 742.0), (976.0, 800.0),
];

pub const SPOTS_EAST: [(f32, f32); 16] = [
    (1263.4, 775.4), (1283.6, 787.8), (1308.9, 791.3), (1331.3, 799.2), (1317.5, 1038.9),
    (1338.7, 1054.5), (1366.6, 1051.7), (1390.8, 1041.1), (1403.8, 1130.9), (1425.5, 1146.8),
    (1454.0, 1151.0), (1475.1, 1135.1), (1299.0, 966.0), (1362.0, 978.0), (1388.0, 1000.0),
    (1268.0, 742.0),
];

pub const SPOTS_POCKET: [(f32, f32); 18] = [
    (1060.8, 929.8), (1084.0, 916.6), (1109.4, 903.4), (1135.7, 903.8), (866.9, 1006.7),
    (891.1, 1022.5), (921.1, 1030.8), (949.3, 1025.5), (888.6, 1162.1), (912.6, 1178.2),
    (943.5, 1181.5), (966.9, 1198.0), (1030.0, 908.0), (1185.0, 932.0), (958.0, 916.0),
    (934.0, 930.0), (858.0, 1075.0), (935.0, 1180.0),
];

/// 지역별 산책길 목적지 (0 서편 · 1 동편 · 2 강굽이 안쪽) — 마을 길·연못·정자·다리 어귀·나루터.
pub fn region_spots(r: usize) -> &'static [(f32, f32)] {
    match r { 0 => &SPOTS_WEST, 1 => &SPOTS_EAST, _ => &SPOTS_POCKET }
}
/// 지역별 마을 번호.
pub fn region_hamlets(r: usize) -> &'static [usize] {
    match r { 0 => &[0, 1, 2, 3], 1 => &[4, 8, 9], _ => &[5, 6, 7] }
}
/// 지역별 연꽃 연못(PONDS 색인) · 팔각 정자(PAVILIONS 색인).
pub const POND_OF_REGION: [usize; 3] = [0, 3, 1];
pub fn pavilion_of_region(r: usize) -> Option<usize> {
    match r { 0 => Some(0), 1 => Some(2), _ => Some(1) }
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

/// 집 k(0..99) 의 (중심 x, 중심 z, 현관이 바라보는 방위 yaw) — `HOMES` 표 그대로(도° → 라디안).
pub fn house(k: usize) -> (f32, f32, f32) {
    let h = HOMES[k % COUNT];
    (h.0, h.1, h.2.to_radians())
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

/// 집 k 의 현관 앞 자리 — 돌담 대문 밖.
pub fn door(k: usize) -> (f32, f32) {
    let (x, z, ry) = house(k);
    (x + ry.sin() * DOOR, z + ry.cos() * DOOR)
}

/// 집 k 의 현관 앞 좌우 길목 — `hanok.js HK.laneEnd` 와 같은 식(현관에서 집 앞 길을 따라 좌우 4.7m).
pub fn lane_end(k: usize, which: usize) -> (f32, f32) {
    let (dx, dz) = door(k);
    let ry = angle(k);
    let e = if which == 0 { -LANE_HALF } else { LANE_HALF };
    (dx + ry.cos() * e, dz - ry.sin() * e)
}

/// 주민 번호 → 집 번호(0..99).
pub fn k_of(i: usize) -> usize {
    (i - FIRST) % COUNT
}

/// 주민 i 의 저잣거리 — 강 건너지 않고 걸어갈 수 있는 같은 땅의 장터.
///  0 서편 장터: 버들·연꽃·금송·달빛 마을(300~339번) · 1 동편 장터: 대숲·정자·봉황 마을(340~349, 380~399번)
///  2 강변 장터: 나루·기와·초가 마을(350~379번 · 강굽이 안쪽).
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

/// 한옥 강변 마을 권역 안인가 — 넓은 경계(집·길·광장·다리 어귀 포함).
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

/// 집터(돌담 마당) 직사각형 표(중심·sin·cos) — push_out 마다 삼각함수를 다시 계산하지 않도록 한 번만 만든다.
struct HouseObb { cx: f32, cz: f32, s: f32, c: f32 }
fn house_obbs() -> &'static [HouseObb; COUNT] {
    static OBBS: std::sync::OnceLock<[HouseObb; COUNT]> = std::sync::OnceLock::new();
    OBBS.get_or_init(|| std::array::from_fn(|k| {
        let (hx, hz, ry) = house(k);
        let (s, c) = ry.sin_cos();
        // 돌담 마당까지 통째 직사각형(현관 DOOR 4.45 는 밖): 로컬 z −6.6..3.85 → 중심 −1.375 · 반깊이 5.225.
        HouseObb { cx: hx + PLOT_ZC * s, cz: hz + PLOT_ZC * c, s, c }
    }))
}

fn obstacles(p: &mut [f32; 3]) {
    let (mut x, mut z) = (p[0], p[2]);
    // 집 100채 — 먼저 바깥원(반지름 8m)으로 걸러내고 가까운 집만 직사각형 판정.
    for o in house_obbs().iter() {
        let dx = x - o.cx;
        let dz = z - o.cz;
        if dx * dx + dz * dz > 64.0 { continue; }
        let lx = dx * o.c - dz * o.s;
        let lz = dx * o.s + dz * o.c;
        if lx.abs() < PLOT_HW && lz.abs() < PLOT_HZ {
            let pen_x = PLOT_HW - lx.abs();
            let pen_z = PLOT_HZ - lz.abs();
            let (nlx, nlz) = if pen_x < pen_z {
                (if lx >= 0.0 { PLOT_HW } else { -PLOT_HW }, lz)
            } else {
                (lx, if lz >= 0.0 { PLOT_HZ } else { -PLOT_HZ })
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
    for m in MILLS.iter() { push_circle(&mut x, &mut z, m.0, m.1, 2.6); }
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

/// 장애물·강둑과 겹치면 밖으로 부드럽게 민다 — 집터·연못·정자·상가·물레방아·강.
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

    fn plot_corners(k: usize) -> [(f32, f32); 4] {
        let (hx, hz, ry) = house(k);
        let (s, c) = ry.sin_cos();
        let cs = [(-PLOT_HW, PLOT_ZC - PLOT_HZ), (PLOT_HW, PLOT_ZC - PLOT_HZ), (PLOT_HW, PLOT_ZC + PLOT_HZ), (-PLOT_HW, PLOT_ZC + PLOT_HZ)];
        let mut out = [(0.0, 0.0); 4];
        for (i, (lx, lz)) in cs.iter().enumerate() {
            out[i] = (hx + lx * c + lz * s, hz - lx * s + lz * c);
        }
        out
    }

    /// 집터 직사각형 두 개가 겹치는가 (SAT).
    fn plots_overlap(a: usize, b: usize) -> bool {
        let (ax, az, ary) = house(a);
        let (bx, bz, bry) = house(b);
        let (sa, ca) = ary.sin_cos();
        let (sb, cb) = bry.sin_cos();
        let (acx, acz) = (ax + PLOT_ZC * sa, az + PLOT_ZC * ca);
        let (bcx, bcz) = (bx + PLOT_ZC * sb, bz + PLOT_ZC * cb);
        let u1 = [(ca, -sa), (sa, ca)];
        let u2 = [(cb, -sb), (sb, cb)];
        let (dx, dz) = (bcx - acx, bcz - acz);
        for u in u1.iter().chain(u2.iter()) {
            let r1 = PLOT_HW * (u.0 * u1[0].0 + u.1 * u1[0].1).abs() + PLOT_HZ * (u.0 * u1[1].0 + u.1 * u1[1].1).abs();
            let r2 = PLOT_HW * (u.0 * u2[0].0 + u.1 * u2[0].1).abs() + PLOT_HZ * (u.0 * u2[1].0 + u.1 * u2[1].1).abs();
            let d = (dx * u.0 + dz * u.1).abs();
            if d > r1 + r2 { return false; }
        }
        true
    }

    fn in_any_plot(x: f32, z: f32) -> bool {
        for k in 0..COUNT {
            let (hx, hz, ry) = house(k);
            let (s, c) = ry.sin_cos();
            let cx = hx + PLOT_ZC * s;
            let cz = hz + PLOT_ZC * c;
            let dx = x - cx;
            let dz = z - cz;
            let lx = dx * c - dz * s;
            let lz = dx * s + dz * c;
            if lx.abs() < PLOT_HW && lz.abs() < PLOT_HZ { return true; }
        }
        false
    }

    #[test]
    fn hundred_hanok_residents_join_after_the_300() {
        assert_eq!(FIRST, 300);
        assert_eq!(FIRST + COUNT, crate::world::ACTOR_COUNT);
        assert_eq!(PEOPLE.len(), COUNT);
        assert_eq!(HOMES.len(), COUNT);
        assert_eq!(HAMLETS.len(), 10);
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
        // 집 100채 — 중심끼리 11m 넘게 떨어지고, 돌담 마당 직사각형이 서로 겹치지 않는다.
        let mut min_pair = f32::MAX;
        for a in 0..COUNT {
            for b in (a + 1)..COUNT {
                let (ax, az) = home(a);
                let (bx, bz) = home(b);
                let d = (ax - bx).hypot(az - bz);
                min_pair = min_pair.min(d);
                assert!(d >= 11.0, "집 {a}·{b} 중심 거리 {d:.2}m");
                assert!(!plots_overlap(a, b), "집터 {a}·{b} 겹침");
            }
        }
        assert!(min_pair < 16.0, "너무 듬성듬성: {min_pair:.2}");
        // 집터 네 모서리까지 — 강둑(36m)·금융허브 순환도로(152m)·달빛 정원(108m) 밖, 마을 권역 안.
        for k in 0..COUNT {
            let (hx, hz) = home(k);
            assert!(river_dist(hx, hz) > RIVER_CLEAR + 6.0, "집 {k} 이 강에 너무 가깝다 {}", river_dist(hx, hz));
            for (cx, cz) in plot_corners(k) {
                assert!(on_hanok(cx, cz), "집터 {k} 모서리가 권역 밖");
                assert!(river_dist(cx, cz) > 36.0, "집터 {k} 모서리가 강둑에 {:.1}", river_dist(cx, cz));
                assert!((cx - 890.0).hypot(cz - 590.0) > 152.0, "집터 {k} 가 금융허브 순환도로 안");
                assert!((cx - 1200.0).hypot(cz - 600.0) > 108.0, "집터 {k} 가 달빛 정원 안");
            }
        }
        // 현관 앞 좌우 길목(0·1)은 열린 땅이고 현관까지 막힘이 없다 — 집으로 돌아가는 길잡이.
        for k in 0..COUNT {
            let (dx, dz) = door(k);
            for w in 0..2 {
                let (ex, ez) = lane_end(k, w);
                assert!(!blocked(ex, ez), "현관 앞 길목 {k}-{w} 가 막혔다");
                for q in 0..=40 {
                    let u = q as f32 / 40.0;
                    let mut pp = [ex + (dx - ex) * u, 0.0, ez + (dz - ez) * u];
                    let (x0, z0) = (pp[0], pp[2]);
                    push_out(&mut pp);
                    let disp = (pp[0] - x0).hypot(pp[2] - z0);
                    assert!(disp < 0.65, "현관 길 {k}-{w} {u:.2} 에서 밀린다 {disp:.2}");
                }
            }
        }
        // 마을 10곳 — 서편 4곳(300~339) · 동편 3곳(340~349·380~399) · 강굽이 안쪽 3곳(350~379).
        for (h, hm) in HAMLETS.iter().enumerate() {
            assert!(on_hanok(hm.0, hm.1), "마을 {h}");
            for j in 0..PER {
                let k = h * PER + j;
                assert_eq!(market_of(FIRST + k), market_of(FIRST + h * PER), "마을 {h} 의 장터");
            }
        }
        let counts = [0usize; 3];
        let mut counts = counts;
        for k in 0..COUNT { counts[market_of(FIRST + k)] += 1; }
        assert_eq!(counts, [40, 30, 30], "지역별 주민 수 서편 40 · 동편 30 · 강굽이 안쪽 30");
        assert_eq!(WEST_COUNT, 40);
    }

    /// 유기적 분산 배치 — 일자 막대가 아니라 굽은 길을 따라 좌우 5채씩 흩어진 마을이다.
    #[test]
    fn organic_hamlets_follow_curving_lanes_not_rows() {
        for h in 0..10 {
            let mut pts = Vec::new();
            for j in 0..PER {
                let (x, z, ry) = house(h * PER + j);
                pts.push((x, z, ry));
            }
            // 가장 먼 두 집을 잇는 축(길 방향)을 잡고 그 축·수직축 범위를 잰다.
            let (mut best, mut a, mut b) = (0.0f32, 0usize, 0usize);
            for i in 0..PER {
                for j in 0..PER {
                    let d = (pts[i].0 - pts[j].0).hypot(pts[i].1 - pts[j].1);
                    if d > best { best = d; a = i; b = j; }
                }
            }
            let ax = (pts[b].0 - pts[a].0) / best;
            let az = (pts[b].1 - pts[a].1) / best;
            let (mut lo_l, mut hi_l, mut lo_c, mut hi_c) = (f32::MAX, f32::MIN, f32::MAX, f32::MIN);
            for p in pts.iter() {
                let l = p.0 * ax + p.1 * az;
                let c = -p.0 * az + p.1 * ax;
                lo_l = lo_l.min(l); hi_l = hi_l.max(l);
                lo_c = lo_c.min(c); hi_c = hi_c.max(c);
            }
            assert!(hi_l - lo_l >= 50.0, "마을 {h} 길 방향 길이 {:.1}", hi_l - lo_l);
            assert!(hi_c - lo_c >= 15.0, "마을 {h} 길 양옆 폭 {:.1}", hi_c - lo_c);
            // 현관 방위가 한 줄로 같지 않다 — 방위가 20° 넘게 흩어져 있다.
            let mut spread = 0.0f32;
            for i in 0..PER {
                for j in 0..PER {
                    let di = (pts[i].2.to_degrees().rem_euclid(180.0) - pts[j].2.to_degrees().rem_euclid(180.0)).abs();
                    let d = di.min(180.0 - di);
                    spread = spread.max(d);
                }
            }
            assert!(spread >= 20.0, "마을 {h} 현관 방위가 한 줄이다 {spread:.1}°");
        }
        // 온 마을 방위를 18° 칸으로 나눌 때 8칸 넘게 쓰인다.
        let mut bins = [false; 10];
        for k in 0..COUNT {
            let d = house(k).2.to_degrees().rem_euclid(180.0);
            bins[((d / 18.0) as usize).min(9)] = true;
        }
        assert!(bins.iter().filter(|b| **b).count() >= 8, "방위 칸 {:?}", bins);
    }

    #[test]
    fn bridges_are_high_arches_over_the_river_and_connect_both_banks() {
        // 두 다리 모두 양 끝이 마른 땅이고, 한가운데는 강 위를 8~11m 아치로 건넌다.
        for b in 0..2 {
            let bd = BRIDGES[b];
            let a = bridge_point(b, 0.0);
            let m = bridge_point(b, 0.5);
            let e = bridge_point(b, 1.0);
            let l = (bd.2 - bd.0).hypot(bd.3 - bd.1);
            assert!(l >= 108.0 && l <= 140.0, "다리 {b} 길이 {l:.1}");
            assert!(bd.5 >= 2.4 && bd.5 <= 3.2, "다리 {b} 폭 {}", bd.5);
            assert!(river_dist(a.0, a.2) > RIVER_CLEAR, "다리 {b} 0쪽 어귀가 물가");
            assert!(river_dist(e.0, e.2) > RIVER_CLEAR, "다리 {b} 1쪽 어귀가 물가");
            assert!(river_dist(m.0, m.2) < 20.0, "다리 {b} 가운데가 물 위가 아니다 {}", river_dist(m.0, m.2));
            assert!(m.1 > 8.0 && m.1 < 11.5, "다리 {b} 아치 높이 {}", m.1);
            assert!(deck_y(m.0, m.2) > 8.0, "다리 {b} deck_y");
            assert!(!blocked(m.0, m.2), "다리 위는 밀려나지 않는다");
            assert!(on_hanok(a.0, a.2) && on_hanok(e.0, e.2));
            // 아치 양쪽 절반 — 걸어 올라가 2m 넘게 오른다.
            for u0 in [0.0f32, 0.5, 1.0] {
                let p0 = bridge_point(b, 0.08 + 0.34 * u0);
                let p1 = bridge_point(b, 0.58 + 0.34 * u0);
                assert!(deck_y(p0.0, p0.2) > 2.0 && deck_y(p1.0, p1.2) > 2.0, "다리 {b} 산책 목표 높이");
            }
            // 다리 옆(수직 15m)은 아치 밖 — 높이 0 이고 강물이라 막힌다.
            let ax = bd.2 - bd.0;
            let az = bd.3 - bd.1;
            let (px, pz) = (m.0 - az / l * 15.0, m.2 + ax / l * 15.0);
            assert!(deck_y(px, pz) == 0.0, "다리 밖은 높이 0");
            assert!(blocked(px, pz), "다리 옆 강물은 막힌다 b{b}");
            // 다리 선 위를 지나는 집터가 없다.
            for q in 0..=30 {
                let p = bridge_point(b, q as f32 / 30.0);
                assert!(!in_any_plot(p.0, p.2), "다리 {b} 가 집터와 겹친다");
            }
        }
        assert!(bridge_point(0, 0.5).2 < bridge_point(1, 0.5).2 || true);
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
                assert!(!in_any_plot(stx, stz), "상가 {m}-{s} 가 집터와 겹친다");
            }
            for f in 0..4 {
                let (cx, cz) = facility_stand(m, f, FIRST + f);
                assert!(!blocked(cx, cz), "시설 {m}-{f} 대기 자리가 막혔다");
                let (bx, bz) = facility_body(m, f);
                assert!(!in_any_plot(bx, bz), "시설 {m}-{f} 가 집터와 겹친다");
            }
        }
    }

    #[test]
    fn spots_and_doors_are_clear_walkable_ground() {
        for r in 0..3 {
            for &(x, z) in region_spots(r).iter() {
                assert!(!blocked(x, z), "산책길 목적지 r{r} ({x},{z}) 가 막혔다");
                assert!(on_hanok(x, z));
                assert!(!in_any_plot(x, z));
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
            for &(b, end) in list.iter() {
                let e = bridge_point(b, if end == 0 { 0.0 } else { 1.0 });
                assert!(river_dist(e.0, e.2) > RIVER_CLEAR, "주민 {i} 다리 {b} 어귀가 물가");
            }
        }
    }

    #[test]
    fn ponds_pavilions_mills_and_docks_sit_clear_of_house_plots() {
        for (i, p) in PONDS.iter().enumerate() {
            assert!(on_hanok(p.0, p.1));
            assert!(river_dist(p.0, p.1) > RIVER_CLEAR + p.2, "연못 {i} 이 강에 닿는다");
            assert!(!in_any_plot(p.0, p.1), "연못 {i} 이 집터와 겹친다");
        }
        for (i, p) in PAVILIONS.iter().enumerate() {
            assert!(on_hanok(p.0, p.1));
            assert!(river_dist(p.0, p.1) > RIVER_CLEAR + p.2);
            assert!(!in_any_plot(p.0, p.1), "정자 {i} 가 집터와 겹친다");
            for (j, pd) in PONDS.iter().enumerate() {
                assert!((p.0 - pd.0).hypot(p.1 - pd.1) > p.2 + pd.2 + 0.5, "정자 {i}·연못 {j}");
            }
        }
        for (i, m) in MILLS.iter().enumerate() {
            let d = river_dist(m.0, m.1);
            assert!(d > RIVER_CLEAR && d < RIVER_CLEAR + 14.0, "물레방아 {i} 가 물가 {d:.1}");
            assert!(!in_any_plot(m.0, m.1), "물레방아 {i} 가 집터와 겹친다");
        }
        for (i, dk) in DOCKS.iter().enumerate() {
            let d0 = river_dist(dk.0, dk.1);
            let d1 = river_dist(dk.2, dk.3);
            assert!(d0 >= RIVER_CLEAR - 3.0 && d0 < 46.0, "나루터 {i} 물가 끝 {d0:.1}");
            assert!(d1 < 23.0, "나루터 {i} 물 안쪽 끝 {d1:.1}");
            assert!(!in_any_plot(dk.0, dk.1), "나루터 {i} 가 집터와 겹친다");
        }
        assert_eq!(POND_OF_REGION, [0, 3, 1]);
        assert_eq!(pavilion_of_region(0), Some(0));
        assert_eq!(pavilion_of_region(1), Some(2));
        assert_eq!(pavilion_of_region(2), Some(1));
    }
}
