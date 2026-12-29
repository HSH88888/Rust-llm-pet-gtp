// hanok.js : v5.9.19 🏯 한옥 강변 마을 — 유기적 분산 100채(기와 67 + 초가 33) + 굽은 돌길 + 강변 산책로 + 높은 아치 나무다리 2개
//
//  · 자율 주민 100명(번호 300~399)의 보금자리다 — 좌표·집 배치는 러스트 `hanok.rs` 와 1:1 (HOMES 100채 좌표 표).
//  · 10개 마을(버들·연꽃·금송·달빛 = 서편 / 대숲·정자·봉황 = 동편 / 나루·기와·초가 = 강굽이 안쪽)이
//    저마다 굽어 휘는 돌길을 축으로 좌우에 5채씩 마주 보고 앉는다(일자 막대 배치 없음 — 5채씩 5채는 길 따라
//    간격·옆거리·각도가 다르고, ㄱ자·ㄷ자 안채·사랑채와 돌담 마당·대문·텃밭·장독대가 한 채마다 들어간다).
//  · 마을 전체를 휘감는 크림색 굽은 돌길 네트워크(마을 길 10 + 연결 길 28 + 강변 산책로 8구간) · 연꽃 연못 4 ·
//    팔각 정자 4 · 물레방아 2 · 나루터 3 + 나룻배 6 · 팔각 정자 · 높은 아치 나무다리 2개(아치 8.4 / 9.6m).
//  · 벚꽃·소나무·느티나무·단풍·대나무 400~500그루 — InstancedMesh 3개(줄기·둥근 잎·솔잎)로 그린다.
//  · 드로우콜: 기와/초가 지붕 InstancedMesh 2 · 나무 InstancedMesh 3 · 돌길 메시 1(합친 지오메트리) +
//    나머지 정적 조각(집·돌담·대문·마당·다리·연못·정자·물레방아)은 전부 한 덩어리로 굽는다(M.bakeStatic).
(function (M, T) {
  'use strict';
  var V = T.Vector3, tau = Math.PI * 2;
  var box = M.box, cyl = M.cyl, group = M.group, rbox = M.rbox, sph = M.sph, cone = M.cone;

  // ── 1. 배치 상수 — rust-pet/src/hanok.rs 와 같은 값 ─────────────────────────────────────
  var HK = {
    FIRST: 300, COUNT: 100, PER: 10,
    // 마을 10곳: [길 가운데 x, z, 0, 이름] — 서편 0~3 · 동편 4,8,9 · 강굽이 안쪽 5~7
    HAMLETS: [
      [829.4, 763.9, 0, '버들마을'], [916.2, 805.7, 0, '연꽃마을'], [1014.4, 750.7, 0, '금송마을'], [1087.6, 679.1, 0, '달빛마을'],
      [1296.1, 790.2, 0, '대숲마을'], [1096.5, 909.5, 0, '나루마을'], [905.7, 1027.9, 0, '기와마을'], [927.9, 1180.4, 0, '초가마을'],
      [1352.8, 1055.2, 0, '정자마을'], [1439.5, 1150.8, 0, '봉황마을']
    ],
    // 마을 길 10개 — 굽은 돌길 제어점 (Catmull-Rom)
    LANES: [
      [[806,738],[822,754],[836,774],[848,794]],
      [[872,806],[901,808],[930,802],[958,790]],
      [[974,776],[1004,756],[1036,742],[1060,736]],
      [[1070,642],[1084,664],[1088,692],[1080,720]],
      [[1256,770],[1284,788],[1312,792],[1340,803]],
      [[1052,935],[1085,916],[1115,902],[1146,906]],
      [[858,1000],[890,1022],[925,1031],[960,1022]],
      [[880,1155],[912,1178],[948,1183],[975,1206]],
      [[1310,1032],[1340,1055],[1372,1050],[1400,1036]],
      [[1396,1124],[1426,1147],[1458,1150],[1482,1127]]
    ],
    // 집 100채 표 — [중심 x, 중심 z, 현관 방위(도)] · k = 마을 번호*10 + 순번
    HOMES: [
      [804.92, 747.31, 129.9],
      [815.12, 757.4, 128.96],
      [822.86, 768.07, 124.86],
      [830.2, 779.18, 127.62],
      [838.47, 793.18, 116.82],
      [820.83, 741.13, -38.43],
      [829.42, 750.61, -46.11],
      [836.9, 761.62, -53.87],
      [844.46, 771.95, -57.39],
      [850.41, 783.23, -56.37],
      [878.27, 814.44, 166.97],
      [897.23, 815.8, 181.34],
      [919, 812.97, -166.98],
      [938.36, 807.06, -160.97],
      [955.75, 799.43, -158.01],
      [887.17, 799.6, -9.1],
      [900.71, 800.02, 1.43],
      [915.05, 797.85, 18.97],
      [927.71, 794.9, 23.44],
      [942.19, 789.02, 17.83],
      [984.11, 778.01, -142.93],
      [1000.56, 766.81, -144.85],
      [1018.46, 757.29, -154.53],
      [1036.33, 750.23, -162.22],
      [1055.08, 744.87, -165.79],
      [981.42, 761.32, 37.09],
      [995.16, 752.48, 31.77],
      [1010.95, 743.83, 23.39],
      [1025.73, 737.46, 11.99],
      [1046.37, 731.58, 5.12],
      [1067.05, 650.99, 133.15],
      [1075.94, 665.38, 116.14],
      [1079.68, 680.1, 98.68],
      [1079.68, 695.93, 78.74],
      [1074.74, 711.67, 63.78],
      [1083.86, 648.17, -57.73],
      [1091.76, 662.73, -73.08],
      [1095.56, 678.43, -86.91],
      [1095.38, 695.74, -102.65],
      [1091.7, 709.84, -112.75],
      [1255.66, 779.04, 138.4],
      [1273.14, 791.13, 157.07],
      [1296.71, 798.04, 177.78],
      [1313.09, 800.61, 163.13],
      [1330.75, 807.21, 152.08],
      [1271.48, 771.45, -37.22],
      [1284.56, 780.09, -18.18],
      [1297.63, 782.36, -10.02],
      [1314.11, 784.79, -15.43],
      [1329.56, 790.42, -16.6],
      [1060.12, 938.98, -156.02],
      [1081.16, 927.15, -155.81],
      [1100.38, 916.45, -153.61],
      [1117.71, 909.58, -179.27],
      [1137.61, 912.36, 170.22],
      [1061.29, 920.53, 34.57],
      [1076.1, 911.83, 31.9],
      [1091.6, 903.29, 23.85],
      [1112.63, 894.9, 16.47],
      [1132.27, 895.57, -3.51],
      [858.5, 1009.79, 140.14],
      [878.88, 1024.82, 152.22],
      [902.94, 1035.35, 166.9],
      [932.51, 1037.93, -167.34],
      [956.29, 1031.12, -155.02],
      [876.07, 1003.87, -37.21],
      [891, 1013.87, -21.14],
      [909.06, 1020.75, -11.09],
      [926.14, 1022.98, -1.06],
      [941.87, 1019.64, 23.32],
      [880.57, 1165.03, 139.84],
      [899.99, 1180.4, 153.3],
      [928.4, 1187.89, 183.18],
      [947.86, 1191.6, 142.06],
      [964.65, 1206.31, 133.08],
      [897.44, 1159.23, -42.72],
      [912.68, 1169.92, -29.26],
      [928.21, 1172.38, 3.35],
      [951.39, 1176.04, -25.99],
      [968.51, 1189.03, -42.92],
      [1308.38, 1041, 133.82],
      [1326.47, 1056.95, 139.86],
      [1354.15, 1062.93, -171.73],
      [1378.18, 1056.09, -160.67],
      [1398.1, 1046.05, -156.43],
      [1326.81, 1037.1, -36.27],
      [1338.9, 1046.04, -28.37],
      [1353.98, 1046.35, -2.85],
      [1367.96, 1043.09, 13.65],
      [1383.82, 1036.09, 24.07],
      [1394.71, 1132.94, 143.65],
      [1414.78, 1149.61, 153.08],
      [1439.12, 1158.74, 175.85],
      [1466.64, 1153.88, -146.9],
      [1483.5, 1137.46, -133.45],
      [1413.18, 1129.21, -38.68],
      [1426.71, 1139.11, -22.32],
      [1440.83, 1143.13, -6.37],
      [1455.7, 1142.89, 9.52],
      [1467.14, 1131.53, 51.3]
    ],
    // 집터 — 로컬 +Z 가 현관(대문). 돌담 마당 반폭 HW, 앞 돌담 FRONT, 뒤 돌담 BACK, 현관 DOOR
    PLOT: { HW: 5.2, FRONT: 3.85, BACK: -6.6, ZC: -1.375, HZ: 5.225 },
    DOOR: 4.45, LANE_HALF: 4.7,
    // 연꽃 연못 4곳 [x, z, 반지름]
    PONDS: [[935, 757, 7.6], [1105, 972, 8.4], [858, 1090, 8.8], [1387, 985, 8.6]],
    // 팔각 정자 4기 [x, z, 반지름] — 0 서편 강굽이(달빛 정자) · 1 강굽이 안쪽(연꽃 연못가) · 2 동편 · 3 강굽이 안쪽 둘째
    PAVILIONS: [[1130, 716, 4.3], [1128, 986, 4.6], [1362, 970, 4.4], [876, 1108, 4.4]],
    // 물레방아 2곳 [방앗간 x, z, 물레바퀴 x, z]
    MILLS: [[928, 926, 925.6, 904.6], [1279, 872, 1258.1, 877]],
    // 나루터 잔교 3곳 [물가 x0, z0, 물 안쪽 x1, z1]
    DOCKS: [[960, 913, 954, 890], [1265, 989, 1236, 983], [1106, 826, 1089, 812]],
    // 나룻배 6척 [x, z, 방향(도)] — 강 위에 떠 있는다
    BOATS: [[858.9,882.4,63.5], [957.1,864.9,106.4], [1101,778.3,130.9], [1243.7,870.6,16], [1158.6,1047.7,-41], [1078.2,1185.5,23.4]],
    // 저잣거리 3곳 [중심 x, 중심 z, 방향(1 = 골목이 z축, 0 = x축)] — 서편 · 동편 · 강변
    MARKETS: [[1033, 706, 1], [1310, 1018, 0], [985, 972, 0]],
    // 높은 아치형 나무 다리 [x0, z0, x1, z1, 아치 높이, 반폭, 이름]
    BRIDGES: [[979, 803, 1030, 912, 8.4, 2.6, '달빛 다리'], [1181, 937, 1299, 963, 9.6, 2.8, '강변 아치교']],
    // S자 강굽이 상류 물줄기 제어점 (core.js waterLine 과 같은 값 — 안내·검사용)
    RIVER: [[461, 22], [560, 88], [610, 237], [594, 416], [671, 622], [760, 770], [880, 880], [1020, 850], [1120, 760], [1210, 820], [1240, 950], [1160, 1060], [1080, 1150], [1140, 1250], [1290, 1310], [1440, 1280], [1550, 1350], [1560, 1500]],
    // 마을 길 연결 길 28개 — 제어점
    CONNECT: [
      [[798,714], [802,726], [806,738]],
      [[872,806], [870,788], [878,770], [898,760], [922,758]],
      [[848,795], [860,803], [872,806]],
      [[958,790], [968,782], [978,776]],
      [[1060,736], [1072,730], [1082,720]],
      [[1070,642], [1056,622], [1046,608], [1040,598]],
      [[1080,720], [1094,722], [1110,720], [1124,714]],
      [[974,776], [978,790], [979,803]],
      [[958,790], [970,798], [979,803]],
      [[1030,912], [1040,923], [1052,934]],
      [[1030,912], [1010,930], [996,950], [985,972]],
      [[1052,935], [1038,952], [1020,968], [1009,972]],
      [[961,972], [961,990], [960,1008], [960,1022]],
      [[818,1032], [832,1058], [846,1078]],
      [[806,1120], [826,1108], [842,1098]],
      [[852,1100], [860,1122], [872,1140], [880,1155]],
      [[1146,906], [1160,922], [1176,935], [1181,937]],
      [[1038,952], [1060,958], [1080,962], [1094,964]],
      [[1030,912], [1005,918], [975,918], [950,922], [936,926]],
      [[936,926], [944,946], [952,962], [961,972]],
      [[1299,963], [1294,980], [1288,1000], [1286,1018]],
      [[1318,1018], [1316,1028], [1312,1034]],
      [[1400,1036], [1416,1058], [1420,1088], [1412,1112], [1398,1124]],
      [[1340,803], [1348,835], [1340,880], [1320,930], [1305,955], [1299,963]],
      [[1256,770], [1240,748], [1222,728], [1212,714]],
      [[975,1206], [992,1200], [1004,1180]],
      [[858,1000], [836,995], [820,1010], [812,1040], [804,1080], [806,1120], [830,1140], [858,1150], [880,1155]],
      [[1340,803], [1360,840], [1374,880], [1380,930], [1385,966]],
      [[1367,975], [1371,977], [1374,978]],
      [[1390,998], [1382,1014], [1375,1030]]
    ],
    // 강변 산책로 — 강둑 바깥 36.6m 를 따라 굽는 크림색 길 (집·언덕·다리 어귀를 피해 갈라진 8구간)
    RIVERSIDE: [
      [[773.8,844.3], [807.1,878.4], [847,906.2], [893.2,919.3], [938.1,917.1], [980.6,906.3], [1010,895.1]],
      [[1028.5,886.6], [1066,861.2], [1094.5,829.1], [1115.8,803.8], [1124.3,796.4]],
      [[1124.5,796.3], [1130.6,798.5], [1147.4,808.1], [1165.6,823.8], [1179.7,840.5], [1191.5,862.6], [1200.8,890.8], [1205.3,919.5], [1205,937.6]],
      [[1203.1,946.6], [1193,966], [1173.9,989.8], [1149.8,1016], [1128,1041.1], [1106.6,1061], [1080.2,1084], [1054.9,1113.8], [1043.3,1157.1], [1052.9,1196.4], [1072.2,1229.9], [1083.9,1245.1]],
      [[770.7,723.6], [795,755.1], [821.9,788], [848.9,817.4], [874.1,837.6], [894.6,845.8], [919,845.9], [949.6,839.4], [981.3,827.8]],
      [[995.9,821.1], [1015.9,807.8], [1037.9,782.7], [1064,752.1], [1102.9,726.3], [1148,727.1], [1182.3,743.3], [1211.3,766.1], [1235.2,792.4], [1254.8,824.8], [1269.3,863.3], [1277.5,904.7], [1277.5,947.1]],
      [[1273,968.4], [1253.7,1006.9], [1228.8,1038.3], [1204,1065.2], [1181.8,1090.8], [1154.5,1116.4], [1130.6,1137.1], [1117.7,1151.4], [1116.4,1154.9], [1120.1,1167.4], [1131.9,1187.6], [1149.4,1208.6], [1169,1226.4], [1197.3,1244], [1214.1,1252]],
      [[1385.8,1248.8], [1433.2,1242.5], [1475.7,1251.8]]
    ],
    // 지역별 산책길 목적지 (0 서편 · 1 동편 · 2 강굽이 안쪽) — rust hanok.rs SPOTS_* 와 같은 값
    SPOTS: [
      [[811.1,742.8], [823.6,756], [834.8,772.1], [844.3,787.6], [880.8,807], [903.9,807.7], [928.3,802.5], [949.7,793.9], [981.8,770.5], [1002.5,756.8], [1026.7,745.4], [1050.4,738.1], [1074.9,648.8], [1085.2,667.7], [1088.1,690.8], [1082.9,711.8], [1128,722], [936,770], [890,742], [976,800]],
      [[1263.4,775.4], [1283.6,787.8], [1308.9,791.3], [1331.3,799.2], [1317.5,1038.9], [1338.7,1054.5], [1366.6,1051.7], [1390.8,1041.1], [1403.8,1130.9], [1425.5,1146.8], [1454,1151], [1475.1,1135.1], [1299,966], [1362,978], [1388,1000], [1268,742]],
      [[1060.8,929.8], [1084,916.6], [1109.4,903.4], [1135.7,903.8], [866.9,1006.7], [891.1,1022.5], [921.1,1030.8], [949.3,1025.5], [888.6,1162.1], [912.6,1178.2], [943.5,1181.5], [966.9,1198], [1030,908], [1185,932], [958,916], [934,930], [858,1075], [935,1180]]
    ],
    CLEAR: 34.0
  };

  /** 집 k(0..99) 의 좌표·방향·현관 — 러스트 hanok::house 와 1:1. */
  HK.house = function (k) {
    k = ((k | 0) % HK.COUNT + HK.COUNT) % HK.COUNT;
    var H = HK.HOMES[k], ry = H[2] * Math.PI / 180, fx = Math.sin(ry), fz = Math.cos(ry);
    return { x: H[0], z: H[1], ry: ry, doorX: H[0] + fx * HK.DOOR, doorZ: H[1] + fz * HK.DOOR,
      hamlet: Math.floor(k / HK.PER), idx: (k % HK.PER) >> 1, side: (k & 1) ? 1 : -1, thatch: (k % 3 === 2) };
  };
  /** 집 k 의 현관 앞 좌우 길목 — 러스트 hanok::lane_end 와 같은 식 (현관에서 집 앞 길을 따라 좌우 4.7m). */
  HK.laneEnd = function (k, which) {
    var h = HK.house(k), tx = Math.cos(h.ry), tz = -Math.sin(h.ry), e = (which ? 1 : -1) * HK.LANE_HALF;
    return [h.doorX + tx * e, h.doorZ + tz * e];
  };
  /** 마을 길 h 안내 — 골목 방향 단위벡터(첫 두 제어점). */
  HK.laneDir = function (h) {
    var c = HK.LANES[h], dx = c[1][0] - c[0][0], dz = c[1][1] - c[0][1], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };

  /** 다리 b 의 포물선 아치 위 점(y = 0.35 + arch·4u(1-u)). */
  HK.bridgePoint = function (b, u) {
    var bd = HK.BRIDGES[b];
    return [bd[0] + (bd[2] - bd[0]) * u, 0.35 + bd[4] * 4 * u * (1 - u), bd[1] + (bd[3] - bd[1]) * u];
  };
  /** (x,z) 가 다리 위면 그 아치 높이, 아니면 0. */
  HK.bridgeY = function (x, z) {
    var y = 0;
    for (var b = 0; b < HK.BRIDGES.length; b++) {
      var bd = HK.BRIDGES[b], ax = bd[2] - bd[0], az = bd[3] - bd[1], L2 = ax * ax + az * az;
      var t = ((x - bd[0]) * ax + (z - bd[1]) * az) / L2;
      if (t < 0 || t > 1) continue;
      var lat = Math.abs((x - bd[0]) * az - (z - bd[1]) * ax) / Math.sqrt(L2);
      if (lat > bd[5] - 0.15) continue;
      y = Math.max(y, 0.35 + bd[4] * 4 * t * (1 - t));
    }
    return y;
  };

  /** 저잣거리 m 의 상가 shop(0..5) 계산대 앞 자리(손님이 서는 곳). */
  HK.shopStand = function (m, shop) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (shop - 2.5) * 6.5;
    return [K[0] + dirx * t + px * 0.75, K[1] + dirz * t + pz * 0.75];
  };
  /** 저잣거리 m 의 상가 shop 몸체 중심. */
  HK.shopStall = function (m, shop) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (shop - 2.5) * 6.5;
    return [K[0] + dirx * t + px * 3.7, K[1] + dirz * t + pz * 3.7];
  };
  /** 저잣거리 m 의 시설 f(0 차고 · 1 수리소 · 2 은행 · 3 충전) 대기 자리. k = 주민 번호. */
  HK.facilityStand = function (m, f, k) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (f - 1.5) * 8.5, j = (((k | 0) % 4) - 1.5) * 0.55;
    return [K[0] + dirx * (t + j) - px * 1.0, K[1] + dirz * (t + j) - pz * 1.0];
  };
  /** 저잣거리 m 의 시설 f 몸체 중심. */
  HK.facilityBody = function (m, f) {
    var K = HK.MARKETS[m], dirx = K[2] ? 0 : 1, dirz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var t = (f - 1.5) * 8.5;
    return [K[0] + dirx * t - px * 3.9, K[1] + dirz * t - pz * 3.9];
  };

  // ── 2. 작은 도우미 ────────────────────────────────────────────────────────────────────
  function seededRnd(seed) {
    var s = (seed | 0) % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }
  function curveOpen(ctrl, n) {
    var c = new T.CatmullRomCurve3(ctrl.map(function (p) { return new V(p[0], 0, p[1]); }));
    return c.getPoints(n || Math.max(10, ctrl.length * 8)).map(function (p) { return [p.x, p.z]; });
  }
  function blobLoop(cx, cz, rAvg, n, seed, wob, sx, sz) {
    var out = [], ph1 = (seed % 17) * .37, ph2 = (seed % 29) * .51, ph3 = (seed % 41) * .23;
    for (var i = 0; i < n; i++) {
      var a = i / n * tau;
      var r = rAvg * (1 + wob * (0.55 * Math.sin(a * 2 + ph1) + 0.30 * Math.sin(a * 3 + ph2) + 0.15 * Math.sin(a * 5 + ph3)));
      out.push([cx + Math.sin(a) * r * (sx || 1), cz + Math.cos(a) * r * (sz || 1)]);
    }
    return out;
  }
  function flatMat(color, po, extra) {
    var o = { rough: .96 };
    if (extra) for (var k in extra) o[k] = extra[k];
    if (po) o.polyOffset = po;
    return M.mat(color, o);
  }
  function flatShape(parent, pts, y, material) {
    var shape = new T.Shape();
    pts.forEach(function (p, i) { if (i) shape.lineTo(p[0], -p[1]); else shape.moveTo(p[0], -p[1]); });
    var m = new T.Mesh(new T.ShapeGeometry(shape), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y;
    m.receiveShadow = true; m.castShadow = false;
    parent.add(m);
    return m;
  }
  function roundRectPts(x0, x1, z0, z1, r, step) {
    var pts = [], corners = [
      [x1 - r, z0 + r, -Math.PI / 2, 0], [x1 - r, z1 - r, 0, Math.PI / 2],
      [x0 + r, z1 - r, Math.PI / 2, Math.PI], [x0 + r, z0 + r, Math.PI, Math.PI * 1.5]
    ];
    for (var c = 0; c < 4; c++) {
      var cc = corners[c];
      for (var i = 0; i <= 4; i++) { var a = cc[2] + (cc[3] - cc[2]) * i / 4; pts.push([cc[0] + Math.cos(a) * r, cc[1] + Math.sin(a) * r]); }
    }
    return pts;
  }
  function segDist(x, z, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    var t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
  }
  var PATHS = [];   // 검사·나무 심기용 전 표본
  function distToPaths(x, z) {
    var m = 1e9;
    for (var i = 0; i < PATHS.length; i++) {
      var p = PATHS[i];
      for (var j = 0; j + 1 < p.pts.length; j++) {
        var d = segDist(x, z, p.pts[j][0], p.pts[j][1], p.pts[j + 1][0], p.pts[j + 1][1]) - p.half;
        if (d < m) m = d;
      }
    }
    return m;
  }
  // 강굽이 물줄기 중심선 표본 — 강둑 거리·강변 산책로·나무 심기
  var riverPts = null;
  function riverSample() {
    if (riverPts) return riverPts;
    var c = new T.CatmullRomCurve3(HK.RIVER.map(function (p) { return new V(p[0], 0, p[1]); }));
    riverPts = c.getPoints(HK.RIVER.length * 16).map(function (p) { return [p.x, p.z]; });
    return riverPts;
  }
  HK.riverDist = function (x, z) {
    var rp = riverSample(), best = 1e9;
    for (var i = 0; i + 1 < rp.length; i++) { var d = segDist(x, z, rp[i][0], rp[i][1], rp[i + 1][0], rp[i + 1][1]); if (d < best) best = d; }
    return best;
  };
  /** 집터(돌담 마당) 안인가 — 로컬 좌표 판정. margin 만큼 넓혀 본다. */
  function inPlot(x, z, o, m) {
    var s = Math.sin(o.ry), c = Math.cos(o.ry), cx = o.x + HK.PLOT.ZC * s, cz = o.z + HK.PLOT.ZC * c;
    var dx = x - cx, dz = z - cz, lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < HK.PLOT.HW + (m || 0) && Math.abs(lz) < HK.PLOT.HZ + (m || 0);
  }
  HK.inPlot = inPlot;

  // ── 3. 지붕 · 돌길 텍스처 ──────────────────────────────────────────────────────────────
  function tileTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#3d4854'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRnd(5919);
    for (var x = 0; x < 256; x += 16) {
      g.fillStyle = 'rgba(20,26,34,0.75)'; g.fillRect(x, 0, 5, 256);
      g.fillStyle = 'rgba(120,140,160,0.55)'; g.fillRect(x + 5, 0, 4, 256);
      g.fillStyle = 'rgba(70,84,98,0.55)'; g.fillRect(x + 9, 0, 7, 256);
    }
    for (var y = 0; y < 256; y += 28) {
      g.fillStyle = 'rgba(16,22,30,0.55)'; g.fillRect(0, y, 256, 4);
      g.fillStyle = 'rgba(140,158,176,0.30)'; g.fillRect(0, y + 4, 256, 2);
    }
    for (var k = 0; k < 90; k++) {
      var px = Math.floor(rnd() * 256), py = Math.floor(rnd() * 256);
      g.fillStyle = rnd() < .5 ? 'rgba(190,205,220,0.10)' : 'rgba(10,14,20,0.12)';
      g.fillRect(px, py, 3 + Math.floor(rnd() * 6), 2);
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function thatchTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#c9a65b'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRnd(5919);
    for (var i = 0; i < 520; i++) {
      var x = rnd() * 256, y0 = rnd() * 256, len = 20 + rnd() * 60;
      g.strokeStyle = rnd() < .5 ? 'rgba(120,88,30,0.35)' : 'rgba(236,212,150,0.42)';
      g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (rnd() - .5) * 5, y0 + len); g.stroke();
    }
    for (var y = 0; y < 256; y += 42) {
      g.fillStyle = 'rgba(98,70,22,0.35)'; g.fillRect(0, y, 256, 3);
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function cobbleTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#a99a7c'; g.fillRect(0, 0, 256, 256);
    var rnd = seededRnd(5921);
    var pal = ['#e4d5b6', '#d8c6a3', '#cfbc97', '#e8dabd', '#c9b58f', '#dccbaa'];
    var rows = 8, cols = 7;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * 18;
      for (var q = -1; q <= cols; q++) {
        var cw = 256 / cols, ch = 256 / rows;
        var x = q * cw + off + (rnd() - .5) * 5, y = r * ch + (rnd() - .5) * 4;
        var w = cw - 4 - rnd() * 4, h = ch - 4 - rnd() * 4;
        g.fillStyle = pal[Math.floor(rnd() * pal.length)];
        g.beginPath();
        if (g.roundRect) g.roundRect(x + 2, y + 2, w, h, 5); else g.rect(x + 2, y + 2, w, h);
        g.fill();
        g.fillStyle = 'rgba(255,250,235,0.16)'; g.fillRect(x + 5, y + 4, w * .55, 2);
      }
    }
    for (var k = 0; k < 500; k++) {
      g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,0.05)' : 'rgba(60,50,30,0.06)';
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // ── 4. 지붕 지오메트리 — 기와집(맞배·처마 들림) · 초가집(우진각) ─────────────────────────
  function roofTileGeo() {
    var HW = 4.95, HD = 2.95, RIDGE = 1.95, LIFT = 0.62, NU = 10, NV = 6;
    var pos = [], uv = [], idx = [];
    [1, -1].forEach(function (s) {
      var base = pos.length / 3;
      for (var iu = 0; iu <= NU; iu++) {
        var u = iu / NU, x = -HW + 2 * HW * u, eu = Math.abs(2 * u - 1);
        for (var iv = 0; iv <= NV; iv++) {
          var v = iv / NV, z = s * HD * v;
          var y = RIDGE * (1 - Math.pow(v, 0.80)) + LIFT * Math.pow(eu, 3) * Math.pow(v, 2.4);
          y += .22 * Math.max(0, 1 - v / .14) * (0.75 + 0.25 * Math.cos(eu * 2.2));   // 용마루 두둑
          pos.push(x, y, z); uv.push(u * 3.2, v * 2.4);
        }
      }
      for (var a1 = 0; a1 < NU; a1++) for (var b1 = 0; b1 < NV; b1++) {
        var a = base + a1 * (NV + 1) + b1, b = a + (NV + 1), c = a + 1, d = b + 1;
        if (s > 0) { idx.push(a, c, b, b, c, d); } else { idx.push(a, b, c, b, d, c); }
      }
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function roofThatchGeo() {
    var HW = 3.55, HD = 2.55, RIDGE = 1.72, RL = 1.95, LIFT = 0.12;
    var A = [-HW, LIFT, HD], B = [HW, LIFT, HD], C = [HW, LIFT, -HD], D = [-HW, LIFT, -HD];
    var R0 = [-RL, RIDGE, 0], R1 = [RL, RIDGE, 0];
    var pos = [], uv = [];
    function tri(p, q, r) { [p, q, r].forEach(function (v) { pos.push(v[0], v[1], v[2]); uv.push((v[0] + v[1]) * 0.25, (v[2] - v[1]) * 0.25); }); }
    function quad(p, q, r, s) { tri(p, q, r); tri(p, r, s); }
    quad(A, B, R1, R0);       // 앞 경사
    quad(C, D, R0, R1);       // 뒤 경사
    tri(B, C, R1);            // 오른쪽 휩
    tri(D, A, R0);            // 왼쪽 휩
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return geo;
  }
  function instRoofs(zone, geo, mat, list, tints) {
    if (!list.length) return null;
    var m = new T.InstancedMesh(geo, mat, list.length);
    var q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(), mm = new T.Matrix4(), col = new T.Color();
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      e.set(0, it.ry || 0, 0); q.setFromEuler(e);
      v.set(it.x, it.y, it.z); s.set(it.s, it.s, it.s);
      mm.compose(v, q, s); m.setMatrixAt(i, mm);
      col.setHex(tints[(i * 7 + 3) % tints.length]); m.setColorAt(i, col);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = true; m.receiveShadow = true;
    zone.add(m);
    return m;
  }

  // ── 5. 굽은 돌길 — 모든 길을 한 지오메트리(+자갈 테두리는 굽기)로 ─────────────────────────
  function PathBatch() { this.pos = []; this.uv = []; this.idx = []; this.n = 0; }
  PathBatch.prototype.ribbon = function (pts, half, y) {
    var n = pts.length, base = this.n, acc = 0;
    for (var i = 0; i < n; i++) {
      var p = pts[i], prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
      var dx = next[0] - prev[0], dz = next[1] - prev[1], d = Math.hypot(dx, dz) || 1;
      var nx = -dz / d, nz = dx / d;
      if (i > 0) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      var hw = (typeof half === 'function') ? half(i / (n - 1)) : half;
      this.pos.push(p[0] + nx * hw, y, p[1] + nz * hw, p[0] - nx * hw, y, p[1] - nz * hw);
      this.uv.push(0, acc / 4.2, (hw * 2) / 4.2, acc / 4.2);
      this.n += 2;
    }
    for (var j = 0; j < n - 1; j++) { var a = base + 2 * j, b = base + 2 * (j + 1); this.idx.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  PathBatch.prototype.finish = function (parent, tex) {
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.idx); geo.computeVertexNormals();
    var mat = new T.MeshStandardMaterial({ map: tex, roughness: .95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    var m = new T.Mesh(geo, mat);
    m.receiveShadow = true; m.castShadow = false; m.userData.noMerge = true;
    parent.add(m);
    return m;
  };

  // ── 6. 한옥 한 채 — 돌담 마당 + 대문 + ㄱ/ㄷ자 안채·사랑채 + 텃밭·장독대 ───────────────────
  var WOOD = 0x7c5230, WOOD_D = 0x5f3d22, CAP_D = 0x3f4a56;
  var TILE_WALLS = [0xf3ead4, 0xf0e5cc, 0xf6eedb, 0xeee2c4, 0xf2e8d2];
  var THATCH_WALLS = [0xead9b6, 0xe7d3ab, 0xeedebf, 0xe4cfa4];
  var TILE_BODY = [0x7a4f2e, 0x80552f, 0x6f4728, 0x85603a];
  var STONES = [0xbfb6a4, 0xaaa08c, 0xcfc6b3, 0xb5ab97];
  var EARTH = 0xd9c19b;

  function l2w(hs, lx, lz) { var s = Math.sin(hs.ry), c = Math.cos(hs.ry); return [hs.x + lx * c + lz * s, hs.z - lx * s + lz * c]; }

  // 돌담 마당 둘레 — 앞 대문(반폭 1.3m)은 비워 둔다
  function plotWallPts() {
    var HW = HK.PLOT.HW, F = HK.PLOT.FRONT, B = HK.PLOT.BACK, r = 1.15, gh = 1.3;
    var pts = [];
    pts.push([-gh, F]); pts.push([-(HW - r), F]);
    function arc(cx, cz, a0, a1) { for (var i = 1; i <= 3; i++) { var a = a0 + (a1 - a0) * i / 3; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } }
    arc(-(HW - r), F - r, Math.PI / 2, Math.PI);
    arc(-(HW - r), B + r, Math.PI, Math.PI * 1.5);
    arc(HW - r, B + r, Math.PI * 1.5, Math.PI * 2);
    arc(HW - r, F - r, 0, Math.PI / 2);
    pts.push([HW - r, F]); pts.push([gh, F]);
    return pts;
  }
  function wallRun(g, pts, seed) {
    var rnd = seededRnd(seed);
    for (var i = 0; i + 1 < pts.length; i++) {
      var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      var L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      var ry = Math.atan2(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.86));
      for (var k = 0; k < n; k++) {
        var t = (k + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        var h = .56 + rnd() * .28;
        box(g, .46, h, L / n + .03, STONES[(k + i * 3) % 4], x, h / 2, z, { ry: ry + (rnd() - .5) * .1 });
      }
      box(g, .62, .14, L + .04, CAP_D, (ax + bx) / 2, .9, (az + bz) / 2, { ry: ry, shadow: false });
    }
  }
  function wallPillars(g) {
    var HW = HK.PLOT.HW, F = HK.PLOT.FRONT, B = HK.PLOT.BACK;
    [[-(HW - .45), F - .45], [HW - .45, F - .45], [-(HW - .45), B + .45], [HW - .45, B + .45], [0, B + .35]].forEach(function (p) {
      box(g, .58, 1.08, .58, STONES[2], p[0], .54, p[1]);
      box(g, .74, .16, .74, CAP_D, p[0], 1.14, p[1]);
      sph(g, .18, 0x4a5560, p[0], 1.3, p[1], { wseg: 6, hseg: 4 });
    });
  }
  function buildGate(g, front) {
    var gh = 1.3;
    for (var s = -1; s <= 1; s += 2) {
      box(g, .34, 2.75, .34, WOOD, s * gh, 1.37, front);
      box(g, .52, .16, .52, CAP_D, s * gh, 2.82, front);
    }
    box(g, gh * 2 + .5, .24, .3, WOOD_D, 0, 2.5, front);
    // 문간 기와 지붕 (작은 맞배)
    box(g, gh * 2 + 1.6, .16, 1.1, CAP_D, 0, 3.1, front - .23, { rx: .44 });
    box(g, gh * 2 + 1.6, .16, 1.1, 0x36404c, 0, 3.1, front + .23, { rx: -.44 });
    box(g, gh * 2 + 1.7, .22, .28, 0x2f3944, 0, 3.5, front);
    // 문짝 두 짝 (살짝 열림)
    box(g, .84, 2.05, .1, WOOD_D, -.5, 1.05, front + .06, { ry: .3, shadow: false });
    box(g, .84, 2.05, .1, WOOD_D, .5, 1.05, front + .06, { ry: -.3, shadow: false });
  }

  // 기와 몸체 하나 (기둥·회벽·창살문·박공벽) — 로컬 +Z 가 앞(마당)
  function tileBody(g, W, D, k, front) {
    var plaster = TILE_WALLS[k % 5], woodC = TILE_BODY[k % 4];
    var BASE = 0.42, WH = 2.32, top = BASE + WH;
    box(g, W + 0.8, BASE, D + 0.6, 0xd8d0bf, 0, BASE / 2, 0);             // 돌 기단
    box(g, W, WH, D, plaster, 0, BASE + WH / 2, 0);                        // 회벽
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2)
      box(g, .26, WH + .1, .26, woodC, sx * W / 2, BASE + WH / 2 + .03, sz * D / 2);
    box(g, W + .5, .24, .26, woodC, 0, top - .04, D / 2);
    box(g, W + .5, .24, .26, woodC, 0, top - .04, -D / 2);
    for (var s3 = -1; s3 <= 1; s3 += 2) box(g, .26, .24, D + .5, woodC, s3 * W / 2, top - .04, 0);
    if (front !== false) {
      box(g, .2, 2.12, .16, woodC, -.66, BASE + 1.06, D / 2 + .04);
      box(g, .2, 2.12, .16, woodC, .66, BASE + 1.06, D / 2 + .04);
      box(g, 1.8, .22, .18, woodC, 0, BASE + 2.08, D / 2 + .04);
      box(g, 1.05, 1.9, .1, WOOD_D, 0, BASE + .96, D / 2 + .05, { shadow: false });
      box(g, .56, .78, .04, 0xf7ecc9, 0, BASE + 1.44, D / 2 + .11, { shadow: false });
      for (var b = -1; b <= 1; b++) box(g, .045, .78, .05, WOOD_D, b * .18, BASE + 1.44, D / 2 + .13, { shadow: false });
      box(g, .56, .045, .05, WOOD_D, 0, BASE + 1.44, D / 2 + .13, { shadow: false });
      if (W >= 5.0) for (var s4 = -1; s4 <= 1; s4 += 2) {
        var wx = s4 * (W / 2 - 1.18);
        if (Math.abs(wx) < 1.35) continue;
        box(g, 1.3, 1.0, .12, 0xf8f2e3, wx, BASE + 1.34, D / 2 + .03);
        box(g, 1.0, .72, .05, 0xfbf0cd, wx, BASE + 1.34, D / 2 + .09, { shadow: false });
        for (var q = -1; q <= 1; q++) box(g, .045, .72, .05, woodC, wx + q * .25, BASE + 1.34, D / 2 + .12, { shadow: false });
        box(g, 1.0, .045, .05, woodC, wx, BASE + 1.34, D / 2 + .12, { shadow: false });
      }
    }
    // 옆·뒤 창
    for (var s5 = -1; s5 <= 1; s5 += 2) {
      box(g, .1, .8, 1.0, 0xf8f2e3, s5 * (W / 2 + .02), BASE + 1.36, -.2);
      box(g, .05, .58, .76, 0xfbf0cd, s5 * (W / 2 + .07), BASE + 1.36, -.2, { shadow: false });
      box(g, .05, .58, .05, woodC, s5 * (W / 2 + .1), BASE + 1.36, -.2, { shadow: false });
      box(g, .05, .05, .76, woodC, s5 * (W / 2 + .1), BASE + 1.36, -.2, { shadow: false });
    }
    box(g, 1.2, .74, .1, 0xf8f2e3, 0, BASE + 1.4, -D / 2 - .02);
    box(g, .92, .52, .05, 0xfbf0cd, 0, BASE + 1.4, -D / 2 - .06, { shadow: false });
    // 박공벽 — 용마루가 X축이므로 박공은 ±X 끝
    var gs = new T.Shape(); gs.moveTo(-D / 2, 0); gs.lineTo(D / 2, 0); gs.lineTo(0, 1.86); gs.closePath();
    for (var e = -1; e <= 1; e += 2) {
      var gable = new T.Mesh(new T.ExtrudeGeometry(gs, { depth: .18, bevelEnabled: false }), M.mat(plaster, { rough: .92 }));
      gable.rotation.y = Math.PI / 2; gable.position.set(e * (W / 2) - .09, top, 0);
      gable.castShadow = true; gable.receiveShadow = true; g.add(gable);
    }
    return top;
  }

  // 초가 몸체 — 흙벽 + 나무 기둥 + 볏짚 용마루
  function thatchBody(g, W, D, k) {
    var mud = THATCH_WALLS[k % 4], wc = 0x6b4526;
    var B2 = 0.34, WH2 = 2.0, top2 = B2 + WH2;
    box(g, W + .8, B2, D + .6, 0xcfc3ab, 0, B2 / 2, 0);
    box(g, W, WH2, D, mud, 0, B2 + WH2 / 2, 0);
    for (var ax = -1; ax <= 1; ax += 2) for (var az = -1; az <= 1; az += 2)
      box(g, .24, WH2 + .1, .24, wc, ax * W / 2, B2 + WH2 / 2, az * D / 2);
    box(g, W + .4, .22, .24, wc, 0, top2 - .04, D / 2);
    box(g, W + .4, .22, .24, wc, 0, top2 - .04, -D / 2);
    for (var s3 = -1; s3 <= 1; s3 += 2) box(g, .24, .22, D + .4, wc, s3 * W / 2, top2 - .04, 0);
    box(g, .18, 1.9, .16, wc, -.58, B2 + .95, D / 2 + .04);
    box(g, .18, 1.9, .16, wc, .58, B2 + .95, D / 2 + .04);
    box(g, 1.36, .2, .18, wc, 0, B2 + 1.88, D / 2 + .04);
    box(g, .96, 1.72, .1, WOOD_D, 0, B2 + .86, D / 2 + .05, { shadow: false });
    for (var s4 = -1; s4 <= 1; s4 += 2) {
      var wx = s4 * (W / 2 - 1.1);
      box(g, 1.0, .74, .06, 0xf6e8c1, wx, B2 + 1.22, D / 2 + .06, { shadow: false });
      box(g, .06, .74, .06, wc, wx, B2 + 1.22, D / 2 + .1, { shadow: false });
      box(g, 1.0, .06, .06, wc, wx, B2 + 1.22, D / 2 + .1, { shadow: false });
    }
    var gs2 = new T.Shape(); gs2.moveTo(-D / 2, 0); gs2.lineTo(D / 2, 0); gs2.lineTo(0, 1.2); gs2.closePath();
    for (var e = -1; e <= 1; e += 2) {
      var gb2 = new T.Mesh(new T.ExtrudeGeometry(gs2, { depth: .16, bevelEnabled: false }), M.mat(mud, { rough: .95 }));
      gb2.rotation.y = Math.PI / 2; gb2.position.set(e * W / 2 - .08, top2, 0);
      gb2.castShadow = true; gb2.receiveShadow = true; g.add(gb2);
    }
    box(g, W * .62, .42, .6, 0xb08e48, 0, top2 + 1.44, 0);
    sph(g, .3, 0xa9863f, W * .32, top2 + 1.5, 0, { wseg: 6, hseg: 4 });
    sph(g, .3, 0xa9863f, -W * .32, top2 + 1.5, 0, { wseg: 6, hseg: 4 });
    return top2;
  }

  // 마당 — 텃밭·장독대·화분·바위
  function yardDetail(g, k, sx) {
    // 텃밭 (작은 채마밭) — 흙 두둑 + 줄지은 채소 + 나무 울타리
    var vx = sx * 2.85, vz = 2.35;
    box(g, 2.3, .1, 1.6, 0x6e5539, vx, .2, vz);
    box(g, 2.42, .06, .12, 0x9a7b52, vx, .28, vz - .8, { shadow: false });
    box(g, 2.42, .06, .12, 0x9a7b52, vx, .28, vz + .8, { shadow: false });
    var greens = [0x5cae4e, 0x6fbf5a, 0x88c96a, 0x4f9c45];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) {
      var px = vx + (c - 1.5) * .52, pz = vz + (r - 1) * .46;
      var col = greens[(k + r * 3 + c) % 4];
      sph(g, .17 + ((k + c) % 3) * .025, col, px, .36, pz, { wseg: 5, hseg: 4, shadow: false });
    }
    for (var s = -1; s <= 1; s += 2) {
      box(g, .08, .46, .08, 0x8a6a42, vx + s * 1.2, .31, vz - .84);
      box(g, .08, .46, .08, 0x8a6a42, vx + s * 1.2, .31, vz + .84);
    }
    box(g, 2.5, .05, .05, 0x8a6a42, vx, .44, vz - .84, { shadow: false });
    box(g, 2.5, .05, .05, 0x8a6a42, vx, .44, vz + .84, { shadow: false });
    // 장독대 — 돌 받침 + 간장·된장 항아리 4
    var jx = -sx * 3.4, jz = 2.45;
    box(g, 1.55, .24, 1.15, 0xd3c9b4, jx, .27, jz);
    var jars = [[-.45, -.25, .32, .66], [.35, -.28, .28, .56], [-.1, .3, .34, .72], [.5, .3, .25, .5]];
    jars.forEach(function (j, i) {
      cyl(g, j[2] * .82, j[2], j[3], i % 2 ? 0x5a3a26 : 0x6b452e, jx + j[0], .4 + j[3] / 2, jz + j[1], { seg: 9 });
      sph(g, j[2] * .56, 0x3e2a1c, jx + j[0], .4 + j[3] + .06, jz + j[1], { wseg: 7, hseg: 4 });
    });
    // 마당 화단·바위
    sph(g, .36, 0x5fae5a, sx * 4.0, .42, .9, { wseg: 6, hseg: 4 });
    sph(g, .26, 0x74bf68, sx * 3.55, .36, 1.0, { wseg: 6, hseg: 4 });
    sph(g, .3, 0x9aa0a6, -sx * 4.05, .3, 1.05, { wseg: 6, hseg: 4, sx: 1.2, sy: .8 });
  }

  // 한 채 짓기 — 지붕 인스턴스 목록(tileList/thatchList)과 마당 나무(yardTrees)를 채운다
  function buildHouse(zone, k, hs, tileList, thatchList, yardTrees) {
    var P = HK.PLOT, g = group(zone, hs.x, 0, hs.z, hs.ry);
    wallRun(g, plotWallPts(), 9000 + k * 13);
    wallPillars(g);
    buildGate(g, P.FRONT);
    // 마당 흙 바닥
    flatShape(g, roundRectPts(-4.55, 4.55, -0.85, 3.55, .85), .152, flatMat(EARTH, [-2, -2], { rough: 1 }));
    var sx = (k % 2) ? 1 : -1;
    function roofT(lx, lz, rot, s, top) {
      var w = l2w(hs, lx, lz);
      tileList.push({ x: w[0], y: top + .02, z: w[1], ry: hs.ry + rot, s: s });
    }
    function roofS(lx, lz, rot, s, top) {
      var w = l2w(hs, lx, lz);
      thatchList.push({ x: w[0], y: top - .02, z: w[1], ry: hs.ry + rot, s: s });
    }
    if (hs.thatch) {
      // 초가집 — 흙벽 초가 + 우진각 볏짚 지붕
      var tg = group(g, 0, 0, -2.75, 0);
      var top = thatchBody(tg, 5.4, 3.6, k);
      roofS(0, -2.75, 0, 1.0, top);
    } else {
      var v = k % 7;
      if (v === 0) {
        // ㄷ자 — 안채(뒤) + 좌우 사랑채가 마당을 감싼다
        var mg = group(g, 0, 0, -2.65, 0); var t0 = tileBody(mg, 5.2, 3.4, k);
        roofT(0, -2.65, 0, 0.80, t0);
        for (var w2 = -1; w2 <= 1; w2 += 2) {
          var wg = group(g, w2 * 3.72, 0, -1.72, w2 > 0 ? -Math.PI / 2 : Math.PI / 2);
          var wt = tileBody(wg, 4.3, 2.2, k + (w2 > 0 ? 1 : 2), true);
          roofT(w2 * 3.72, -1.72, w2 > 0 ? -Math.PI / 2 : Math.PI / 2, 0.50, wt);
        }
      } else if (v === 1 || v === 3) {
        // ㄱ자 — 안채 + 한쪽 사랑채
        var ws = (v === 1) ? 1 : -1;
        var mg2 = group(g, -ws * 0.42, 0, -2.7, 0); var t1 = tileBody(mg2, 5.4, 4.0, k);
        roofT(-ws * 0.42, -2.7, 0, 0.82, t1);
        var wg2 = group(g, ws * 3.74, 0, -1.6, ws > 0 ? -Math.PI / 2 : Math.PI / 2);
        var wt2 = tileBody(wg2, 4.5, 2.2, k + ws, true);
        roofT(ws * 3.74, -1.6, ws > 0 ? -Math.PI / 2 : Math.PI / 2, 0.52, wt2);
      } else {
        // 홑채 기와집
        var mg3 = group(g, 0, 0, -2.7, 0); var t2 = tileBody(mg3, 6.6, 4.0, k);
        roofT(0, -2.7, 0, 0.98, t2);
      }
    }
    yardDetail(g, k, sx);
    if (k % 2 === 0) {
      var p = l2w(hs, -sx * 3.85, 0.45);
      yardTrees.push({ x: p[0], z: p[1], s: 0.6 + (k % 3) * 0.05, kind: (k % 4 === 0) ? 3 : 2, seed: k * 7 + 3 });
    }
  }

  // ── 7. 연꽃 연못 — 수련·연꽃·징검다리·가장자리 돌 ─────────────────────────────────────────
  function buildPond(zone, i, px, pz, r) {
    var pts = blobLoop(px, pz, r, 44, 31 + i * 7, .07);
    flatShape(zone, pts, .166, flatMat(0x5fc6ee, [-3, -3], { rough: .12, metal: .16 }));
    M.ribbon(zone, pts, .8, .2, null, { material: flatMat(0xb3a88f, [-2, -2]), closed: true });
    M.ribbon(zone, pts.map(function (p) { return [px + (p[0] - px) * .66, pz + (p[1] - pz) * .66]; }), .14, .178, null, { material: flatMat(0xd9f6ff, [-4, -4]), closed: true });
    var rnd = seededRnd(700 + i * 13);
    // 가장자리 돌
    for (var q = 0; q < pts.length; q += 2) {
      if (rnd() < .32) continue;
      sph(zone, .4 + rnd() * .38, rnd() < .5 ? 0x9aa0a6 : 0xb0b5b9, pts[q][0], .26, pts[q][1], { wseg: 6, hseg: 4, sy: .8, sx: 1.25 });
    }
    // 징검다리 — 디딤돌 5개
    var a0 = .6 + i * .85, c0 = Math.cos(a0), s0 = Math.sin(a0);
    for (var st = -2; st <= 2; st++) {
      cyl(zone, .6, .66, .16, 0xc9c2b2, px + c0 * st * (r * .36), .19, pz + s0 * st * (r * .36), { seg: 7, shadow: false });
    }
    // 연잎 16장 + 연꽃 7송이
    for (var k = 0; k < 16; k++) {
      var a = rnd() * tau, rr = Math.sqrt(rnd()) * (r - 1.7);
      var x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr;
      cyl(zone, .58 + rnd() * .28, .58 + rnd() * .28, .04, k % 3 ? 0x4f9c52 : 0x5fb060, x, .185, z, { seg: 9, shadow: false });
      if (k % 4 === 0) {
        cyl(zone, .05, .05, .34, 0x4f8f48, x, .33, z, { seg: 5, shadow: false });
        sph(zone, .22, k % 2 ? 0xff9dc6 : 0xffc0dc, x, .56, z, { wseg: 6, hseg: 4, shadow: false });
        sph(zone, .1, 0xffe27a, x, .69, z, { wseg: 5, hseg: 4, shadow: false });
      }
    }
  }

  // ── 8. 팔각 정자 — 이층 기와 지붕 + 금빛 꼭지 + 등불 ─────────────────────────────────────
  function buildPavilion(zone, px, pz, r) {
    cyl(zone, r + .7, r + .95, .34, 0xd9d0be, px, .17, pz, { seg: 8 });
    cyl(zone, r - .15, r - .15, .14, 0xc9a26c, px, .42, pz, { seg: 8 });
    for (var i = 0; i < 8; i++) {
      var a = i * tau / 8 + Math.PI / 8;
      var qx = px + Math.sin(a) * (r - .45), qz = pz + Math.cos(a) * (r - .45);
      cyl(zone, .17, .2, 2.7, 0x8a4f2c, qx, 1.85, qz, { seg: 6 });
      if (i % 8 !== 3 && i % 8 !== 4) {
        var a2 = (i + 1) * tau / 8 + Math.PI / 8;
        var rx = px + Math.sin(a2) * (r - .45), rz = pz + Math.cos(a2) * (r - .45);
        var mx = (qx + rx) / 2, mz = (qz + rz) / 2, L = Math.hypot(rx - qx, rz - qz);
        box(zone, .09, .1, L * .96, 0x7a4a2a, mx, 1.15, mz, { ry: Math.atan2(rx - qx, rz - qz), shadow: false });
        box(zone, .07, .08, L * .96, 0x7a4a2a, mx, .68, mz, { ry: Math.atan2(rx - qx, rz - qz), shadow: false });
      }
    }
    cyl(zone, r * .3, r + 1.05, 2.1, 0x36404c, px, 4.15, pz, { seg: 8 });
    cyl(zone, .05, r * .72, 1.25, 0x3d4854, px, 5.55, pz, { seg: 8 });
    sph(zone, .3, 0xf3c24e, px, 6.3, pz, { wseg: 7, hseg: 5 });
    cyl(zone, .5, .62, .35, 0x2f3944, px, 3.2, pz, { seg: 8 });
    // 정자 가운데 등불
    sph(zone, .26, 0xffe08a, px, 3.5, pz, { wseg: 8, hseg: 6, material: M.mat(0xffe08a, { emissive: 0xffb347, emissiveIntensity: 1.1, rough: .4 }) });
  }

  // ── 9. 저잣거리 — 초가/기와 상가 6칸 + 차고·수리소·은행·충전 (v5.9.18 그대로) ──────────────
  var STALL_NAMES = ['한옥 장비', '댓돌 건축', '소반 가구', '마을 마트', '찻집 카페', '해님 충전소'];
  var STALL_COLS = [0xf0c76a, 0xe99a7a, 0x9db8e8, 0x93d2cf, 0xeaa6c1, 0xc6a4e0];
  function buildMarket(zone, m) {
    var K = HK.MARKETS[m];
    var dx = K[2] ? 0 : 1, dz = K[2] ? 1 : 0, px = K[2] ? 1 : 0, pz = K[2] ? 0 : 1;
    var a = [K[0] - dx * 30, K[1] - dz * 30], b = [K[0] + dx * 30, K[1] + dz * 30];
    PATHS.push({ pts: [a, b], half: 2.0 });
    M.ribbon(zone, [a, b], 2.05, .166, null, { material: flatMat(0xd9c9a8, [-2, -2]) });
    M.ribbon(zone, [a, b], .24, .172, null, { material: flatMat(0xc2ad86, [-4, -4]) });
    var ryStall = Math.atan2(-px, -pz);
    for (var s = 0; s < 6; s++) {
      var st = HK.shopStall(m, s), col = STALL_COLS[s];
      var g = group(zone, st[0], 0, st[1], ryStall);
      box(g, 4.2, .2, 3.5, 0xe3d9c4, 0, .1, 0);
      for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2)
        box(g, .16, 2.3, .16, WOOD, sx * 1.9, 1.25, sz * 1.5);
      box(g, 3.5, .85, .95, 0xa97745, 0, .62, 1.15);
      for (var q = -1; q <= 1; q++) sph(g, .26, [0xffd166, 0xff8fa3, 0x8fd0e6][(q + 3) % 3], q * .95, 1.27, 1.15, { wseg: 6, hseg: 4, shadow: false });
      box(g, 3.3, .08, .8, col, 0, 1.3, -1.25, { shadow: false });
      box(g, 4.9, .2, 4.1, 0xc9a65b, 0, 2.72, 0, { rx: .06 });
      box(g, 4.9, .2, 4.1, 0xb5944c, 0, 3.02, 0, { rx: -.28 });
      box(g, .5, .26, 3.7, 0xa9863f, 0, 3.22, 0);
      box(g, 3.9, .5, .06, col, 0, 2.35, 1.72, { shadow: false });
    }
    var F_NAMES = ['차고', '수리소', '은행', '충전'], F_COLS = [0x5c7a9e, 0x8b6f52, 0xc9a86a, 0x4f9bc9];
    var ryKiosk = Math.atan2(px, pz);
    for (var f = 0; f < 4; f++) {
      var fb = HK.facilityBody(m, f);
      var kg = group(zone, fb[0], 0, fb[1], ryKiosk);
      if (f === 3) {
        cyl(kg, 1.3, 1.45, .26, 0xdcd3c0, 0, .13, 0, { seg: 16 });
        cyl(kg, .34, .42, 2.4, 0xf1eadb, 0, 1.4, 0, { seg: 10 });
        sph(kg, .34, 0x5fd6ff, 0, 2.76, 0, { wseg: 10, hseg: 7, material: M.mat(0x6fd8ff, { emissive: 0x2aa9e0, emissiveIntensity: 1.1, rough: .35 }) });
        box(kg, 1.5, .14, 2.4, 0x3d8fd6, 0, 2.95, 0, { shadow: false });
      } else {
        box(kg, 4.6, .24, 3.6, 0xdcd3c0, 0, .12, 0);
        box(kg, 4.0, 1.95, 3.0, [0xdbe3ea, 0xe6dfd0, 0xf3eee2][f], 0, 1.22, 0);
        for (var s6 = -1; s6 <= 1; s6 += 2) box(kg, .2, 2.0, .2, WOOD, s6 * 1.95, 1.25, 1.45);
        box(kg, 4.4, .22, 3.4, 0x36404c, 0, 2.32, 0, { rx: .05 });
        box(kg, 4.4, .22, 3.4, 0x3d4854, 0, 2.62, -.25, { rx: -.3 });
        box(kg, 2.2, .5, .1, F_COLS[f], 0, 2.05, 1.55, { shadow: false });
        box(kg, 4.1, .52, .8, F_COLS[f], 0, 1.02, 1.78, { rz: 0, rx: .26, shadow: false });
        if (f === 0) box(kg, 1.3, 1.0, 1.7, 0x8fa9c4, 0, .7, .4);
        if (f === 1) for (var t2 = 0; t2 < 3; t2++) cyl(kg, .16, .16, .6, 0x7b8794, -.9 + t2 * .5, .3, 1.5, { seg: 6 });
        if (f === 2) box(kg, 1.6, 1.1, .12, 0x86c5d8, 0, 1.5, 1.52, { shadow: false });
      }
    }
    var sx0 = K[0] + dx * 25.8 + px * 2.6, sz0 = K[1] + dz * 25.8 + pz * 2.6;
    cyl(zone, .14, .17, 3.4, WOOD, sx0 - px * 1.7, 1.7, sz0 - pz * 1.7, { seg: 6 });
    cyl(zone, .14, .17, 3.4, WOOD, sx0 + px * 1.7, 1.7, sz0 + pz * 1.7, { seg: 6 });
    M.textPlane(zone, ['🏯 ' + ['서편', '동편', '강변'][m % 3] + ' 한옥 장터'], 6.2, sx0, 3.15, sz0, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: Math.atan2(-dx, -dz) });
  }

  // ── 10. 높은 아치형 나무 다리 — 아치 8.4m / 9.6m · 교각 · 곡선 난간 · 기둥 등불 · 목조 문간 ──
  function buildBridge(zone, b) {
    var bd = HK.BRIDGES[b], x0 = bd[0], z0 = bd[1], x1 = bd[2], z1 = bd[3], arch = bd[4], hw = bd[5], name = bd[6];
    var ax = x1 - x0, az = z1 - z0, L = Math.hypot(ax, az), yaw = Math.atan2(ax, az);
    var N = 26, ply = [0xa97745, 0x9b6c3e];
    for (var i = 0; i < N; i++) {
      var u0 = i / N, u1 = (i + 1) / N;
      var p0 = HK.bridgePoint(b, u0), p1 = HK.bridgePoint(b, u1);
      var mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2, my = (p0[1] + p1[1]) / 2;
      var hz = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
      var segL = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + .05;
      var pitch = Math.atan2(p1[1] - p0[1], hz);
      var g = group(zone, mx, my, mz, yaw);
      box(g, hw * 2, .22, segL, ply[i % 2], 0, -.11, 0, { rx: -pitch });
      for (var s = -1; s <= 1; s += 2) {
        box(g, .34, .62, segL, 0x7a4f2c, s * (hw - .16), -.43, 0, { rx: -pitch });
        box(g, .24, .36, segL, 0x6b4426, s * (hw - .58), -.8, 0, { rx: -pitch });
        if (i % 2 === 0) {
          box(g, .2, 1.2, .2, 0x8a5a34, s * (hw - .14), .58, -hz / 2);
          box(g, .3, .12, .3, 0x6b4426, s * (hw - .14), 1.2, -hz / 2, { shadow: false });
        }
        box(g, .22, .16, segL, 0x9a6a3c, s * (hw - .14), 1.16, 0, { rx: -pitch, shadow: false });
        box(g, .12, .1, segL, 0x8a5a34, s * (hw - .14), .64, 0, { rx: -pitch, shadow: false });
      }
    }
    // 기둥 등불 — 양쪽 난간 위 5곳
    [0.03, .25, .5, .75, .97].forEach(function (u) {
      var pt = HK.bridgePoint(b, u);
      for (var s = -1; s <= 1; s += 2) {
        var lx = pt[0] + Math.cos(yaw) * s * (hw - .14), lz = pt[2] - Math.sin(yaw) * s * (hw - .14);
        box(zone, .24, 2.5, .24, 0x6b4426, lx, pt[1] + 1.15, lz);
        box(zone, .5, .14, .5, 0x36404c, lx, pt[1] + 2.46, lz);
        box(zone, .34, .4, .34, 0x2f3944, lx, pt[1] + 2.68, lz, { shadow: false });
        sph(zone, .19, 0xffe08a, lx, pt[1] + 2.62, lz, { wseg: 8, hseg: 6, material: M.mat(0xffe08a, { emissive: 0xffb347, emissiveIntensity: 1.2, rough: .4 }) });
      }
    });
    // 물속 교각 2곳 — 기둥·가로보·대각 버팀·돌 발판
    [0.28, 0.72].forEach(function (u) {
      var pq = HK.bridgePoint(b, u), deck = pq[1] - .95;
      var gg = group(zone, pq[0], 0, pq[2], yaw);
      for (var s = -1; s <= 1; s += 2) {
        cyl(gg, .5, .62, deck + .3, 0x8a7460, s * (hw - .55), (deck + .3) / 2 - .1, 0, { seg: 8 });
        box(gg, 1.5, .5, 1.4, 0xb4aa94, s * (hw - .55), .22, 0, { shadow: false });
      }
      box(gg, hw * 2 + .7, .42, .6, 0x6b4426, 0, deck - .1, 0);
      box(gg, hw * 2 + .2, .3, .5, 0x7a4f2c, 0, deck * .55, 0);
      for (var s2 = -1; s2 <= 1; s2 += 2) box(gg, .22, deck * 1.05, .22, 0x7a4f2c, s2 * (hw - .55), deck * .55, 0, { rz: s2 * .78 });
    });
    // 양 끝 어귀 — 석조 발판 + 목조 문간(입구 장식)
    for (var e = 0; e < 2; e++) {
      var ue = e ? 1 : 0, pe = HK.bridgePoint(b, ue);
      var ex = pe[0] + (e ? -ax : ax) / L * 1.3, ez = pe[2] + (e ? -az : az) / L * 1.3;
      box(zone, hw * 2 + 1.6, .34, 3.0, 0xc9bfa9, ex, .19, ez, { ry: yaw });
      box(zone, hw * 2 + 1.2, .08, 2.4, 0xd8d0bf, ex, .4, ez, { ry: yaw });
      var gg2 = group(zone, pe[0], 0, pe[2], yaw);
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        box(gg2, .36, 4.5, .36, 0x7a4f2c, s3 * (hw + .5), 2.25, 0);
        box(gg2, .6, .18, .6, 0x36404c, s3 * (hw + .5), 4.55, 0);
      }
      box(gg2, hw * 2 + 1.7, .3, .34, 0x6b4426, 0, 4.1, 0);
      box(gg2, hw * 2 + 1.2, .22, .28, 0x7a4f2c, 0, 3.5, 0);
      box(gg2, hw * 2 + 2.4, .16, 1.15, 0x36404c, 0, 4.86, -.26, { rx: .46 });
      box(gg2, hw * 2 + 2.4, .16, 1.15, 0x2f3944, 0, 4.86, .26, { rx: -.46 });
      box(gg2, hw * 2 + 2.5, .22, .3, 0x2a333d, 0, 5.26, 0);
      M.textPlane(gg2, ['🌉 ' + name], 4.8, 0, 3.8, e ? .28 : -.28, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: e ? 0 : Math.PI });
    }
  }

  // ── 11. 물레방아 2곳 — 초가 방앗간 + 물 위 나무 바퀴(바퀴살·물받이 통·물길 통) ─────────────
  function buildMill(zone, i, thatchList) {
    var mx = HK.MILLS[i][0], mz = HK.MILLS[i][1], wx = HK.MILLS[i][2], wz = HK.MILLS[i][3];
    var dxm = wx - mx, dzm = wz - mz, ang = Math.atan2(dxm, dzm);
    var g = group(zone, mx, 0, mz, ang);
    var tg = group(g, 0, 0, 0, 0); var top = thatchBody(tg, 4.4, 3.4, 40 + i);
    thatchList.push({ x: mx, y: top - .02, z: mz, ry: ang, s: 0.88 });
    // 물레바퀴 — 축은 강 흐름(물레 방향의 수직) 방향
    var wry = Math.atan2(-dzm, dxm);
    var wg = group(zone, wx, 0, wz, wry);
    var wheel = new T.Mesh(new T.TorusGeometry(2.05, .24, 6, 22), M.mat(0x6f4a2a, { rough: .9 }));
    wheel.rotation.y = Math.PI / 2; wheel.position.y = 1.32; wheel.castShadow = true; wg.add(wheel);
    for (var k = 0; k < 10; k++) {
      var a = k * tau / 10;
      box(wg, .1, 3.95, .1, 0x8a5f36, 0, 1.32, 0, { rx: a });
      box(wg, .66, .24, .3, 0x7a4f2c, 0, 1.32 + Math.cos(a) * 2.05, Math.sin(a) * 2.05, { rx: -a, shadow: false });
    }
    cyl(wg, .17, .17, 1.5, 0x6f4a2a, 0, 1.32, 0, { rz: Math.PI / 2, seg: 7 });
    for (var s = -1; s <= 1; s += 2) cyl(wg, .16, .2, 2.5, 0x7a4f2c, 0, .95, s * 1.25, { seg: 6 });
    // 물길 통 — 방앗간 쪽에서 바퀴 위로
    var d = Math.hypot(dxm, dzm);
    box(zone, 1.05, .3, d * .8, 0x9a6a3c, (mx + wx) / 2, 2.15, (mz + wz) / 2, { ry: ang });
    for (var p = 0; p < 3; p++) {
      var t = .25 + p * .25;
      cyl(zone, .12, .14, 2.0, 0x7a4f2c, mx + dxm * t - Math.cos(ang) * .5, 1.0, mz + dzm * t + Math.sin(ang) * .5, { seg: 6 });
    }
  }

  // ── 12. 나루터 잔교 3곳 + 나룻배 6척 ─────────────────────────────────────────────────────
  function buildDock(zone, i) {
    var d = HK.DOCKS[i], x0 = d[0], z0 = d[1], x1 = d[2], z1 = d[3];
    var dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    box(zone, 2.4, .18, L, 0xb98755, mx, .36, mz, { ry: ry });
    var n = Math.max(2, Math.round(L / .72));
    for (var j = 0; j <= n; j++) {
      var t = j / n - .5;
      box(zone, 2.46, .05, .16, 0x8f6338, mx + Math.sin(ry) * L * t, .47, mz + Math.cos(ry) * L * t, { ry: ry, shadow: false });
    }
    for (var e = -1; e <= 1; e += 2) for (var s = -1; s <= 1; s += 2) {
      cyl(zone, .13, .16, 1.6, 0x7d5735, mx + Math.sin(ry) * L * .5 * e + Math.cos(ry) * 1.06 * s, .3, mz + Math.cos(ry) * L * .5 * e - Math.sin(ry) * 1.06 * s, { seg: 6 });
    }
    // 안내판 — 물가 쪽 끝 옆
    var nx = x0 - Math.sin(ry) * 1.5 + Math.cos(ry) * 2.1, nz = z0 - Math.cos(ry) * 1.5 - Math.sin(ry) * 2.1;
    cyl(zone, .11, .14, 2.7, WOOD, nx - Math.cos(ry) * 1.3, 1.35, nz + Math.sin(ry) * 1.3, { seg: 6 });
    cyl(zone, .11, .14, 2.7, WOOD, nx + Math.cos(ry) * 1.3, 1.35, nz - Math.sin(ry) * 1.3, { seg: 6 });
    M.textPlane(zone, ['⛵ 나루터'], 2.8, nx, 2.45, nz, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 84, ry: ry + Math.PI });
  }
  function buildBoat(zone, i) {
    var b = HK.BOATS[i], g = group(zone, b[0], 0, b[1], b[2] * Math.PI / 180);
    var hull = new T.Mesh(new T.SphereGeometry(1, 10, 6), M.mat(0x8a5a34, { rough: .9 }));
    hull.scale.set(.95, .36, 2.05); hull.position.set(0, .3, 0); hull.castShadow = true; g.add(hull);
    box(g, .8, .08, 1.6, 0xb98755, 0, .58, 0, { shadow: false });
    box(g, 1.15, .12, 1.5, 0xc9a65b, 0, 1.42, -.25, { rx: .05 });
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2) box(g, .09, 1.0, .09, 0x7a4f2c, sx * .6, .95, sz * .55 + (sz > 0 ? .2 : -.65));
    box(g, .09, .07, 2.1, 0x7a4f2c, .92, .62, .35, { ry: .25, rx: .12, shadow: false });
    box(g, .52, .06, .7, 0x9a6a3c, 1.42, .5, 1.25, { ry: .25, shadow: false });
  }

  // ── 13. 나무 — InstancedMesh 3개(줄기·둥근 잎·솔잎)로 400~500그루 ─────────────────────────
  var TRUNK_COL = [0x7a5638, 0x6f4d33, 0x825c3c];
  var PAL = {
    0: [0x5fae5a, 0x74bf68, 0x4f9c52],        // 느티나무
    2: [0xffb7d3, 0xff9fc4, 0xffd0e2],        // 벚꽃
    3: [0xf3a44c, 0xe8863a, 0xf8bd5e]         // 단풍
  };
  function TreeField() { this.trunks = []; this.rounds = []; this.cones = []; }
  TreeField.prototype.roundTree = function (x, z, s, kind, seed) {
    var pal = PAL[kind] || PAL[0];
    this.trunks.push({ x: x, y: .95 * s, z: z, sx: s, sy: s, sz: s, col: TRUNK_COL[(seed | 0) % 3] });
    var a1 = (seed || 0) * .71, a2 = a1 + 2.3;
    this.rounds.push({ x: x, y: 3.08 * s, z: z, s: 1.62 * s, sy: 1.05, col: pal[0] });
    this.rounds.push({ x: x + Math.sin(a1) * .95 * s, y: 3.55 * s, z: z + Math.cos(a1) * .95 * s, s: 1.08 * s, sy: .92, col: pal[1] });
    this.rounds.push({ x: x + Math.sin(a2) * 1.0 * s, y: 2.55 * s, z: z + Math.cos(a2) * 1.0 * s, s: .86 * s, sy: .9, col: pal[2] });
    if (kind === 2) {
      this.rounds.push({ x: x - Math.sin(a1) * 1.5 * s, y: 4.2 * s, z: z - Math.cos(a1) * 1.5 * s, s: .26 * s, col: 0xffe6f0 });
      this.rounds.push({ x: x + Math.sin(a2) * 1.55 * s, y: 4.0 * s, z: z + Math.cos(a2) * 1.55 * s, s: .22 * s, col: 0xfff2f8 });
    }
  };
  TreeField.prototype.pine = function (x, z, s, seed) {
    this.trunks.push({ x: x, y: .95 * s, z: z, sx: .9 * s, sy: 1.35 * s, sz: .9 * s, col: TRUNK_COL[(seed | 0) % 3] });
    this.cones.push({ x: x, y: 2.55 * s, z: z, sx: 1.65 * s, sy: 2.7 * s, sz: 1.65 * s, col: 0x3c7d49 });
    this.cones.push({ x: x, y: 3.85 * s, z: z, sx: 1.25 * s, sy: 2.2 * s, sz: 1.25 * s, col: 0x4a8f52 });
    this.cones.push({ x: x, y: 5.0 * s, z: z, sx: .85 * s, sy: 1.7 * s, sz: .85 * s, col: 0x5a9f5c });
  };
  TreeField.prototype.bamboo = function (x, z, s, seed) {
    var rnd = seededRnd(seed);
    for (var i = 0; i < 9; i++) {
      var a = rnd() * tau, r = rnd() * 1.3;
      var bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, h = (4.2 + rnd() * 1.8) * s;
      this.trunks.push({ x: bx, y: h / 2, z: bz, sx: .42 * s, sy: h / 1.9, sz: .42 * s, col: i % 2 ? 0x6aa84f : 0x7ab655 });
      this.rounds.push({ x: bx + (rnd() - .5) * .5, y: h + .1, z: bz + (rnd() - .5) * .5, s: .62 * s, col: i % 2 ? 0x8fc46a : 0x7bb661 });
      this.rounds.push({ x: bx + (rnd() - .5) * .9, y: h - .7, z: bz + (rnd() - .5) * .9, s: .42 * s, col: 0x9ccf74 });
    }
  };
  TreeField.prototype.bush = function (x, z, s, col) { this.rounds.push({ x: x, y: .34 * s, z: z, s: s, sy: .78, col: col }); };
  TreeField.prototype.flowerDot = function (x, z, s, col) { this.rounds.push({ x: x, y: .16 + s * .3, z: z, s: s, sy: .9, col: col }); };
  TreeField.prototype.inst = function (zone) {
    function mk(geo, list, matOpt) {
      if (!list.length) return null;
      var m = new T.InstancedMesh(geo, M.mat(0xffffff, matOpt), list.length);
      var q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sv = new T.Vector3(), mm = new T.Matrix4(), col = new T.Color();
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        e.set(0, it.ry || 0, 0); q.setFromEuler(e);
        v.set(it.x, it.y, it.z);
        if (it.sx !== undefined) sv.set(it.sx, it.sy, it.sz); else sv.set(it.s, it.s * (it.sy || 1), it.s);
        mm.compose(v, q, sv); m.setMatrixAt(i, mm);
        col.setHex(it.col); m.setColorAt(i, col);
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = true; m.receiveShadow = true; m.userData.noMerge = true;
      zone.add(m);
      return m;
    }
    var a = mk(M.cylGeo(.16, .27, 1.9, 6), this.trunks, { rough: .92 });
    var b = mk(M.sphGeo(1, 7, 5), this.rounds, { rough: .9 });
    var c = mk(M.coneGeo(1, 1, 7), this.cones, { rough: .9 });
    return [a, b, c];
  };

  // ── 14. 마을 짓기 ──────────────────────────────────────────────────────────────────────
  function build() {
    if (HK.built) return HK.group;
    HK.built = true;
    PATHS.length = 0;
    var zone = group(M.far, 0, 0, 0, 0);
    HK.group = zone;

    // (1) 굽은 돌길 — 마을 길 10 · 연결 길 28 · 강변 산책로 8구간
    var pb = new PathBatch();
    function addPath(ctrl, half, alreadyDense) {
      var pts = alreadyDense ? ctrl : curveOpen(ctrl, Math.max(16, ctrl.length * 10));
      pb.ribbon(pts, half, .170);
      M.ribbon(zone, pts, half + .30, .158, 0xc4b08a, { rough: .96 });
      PATHS.push({ pts: pts, half: half });
      return pts;
    }
    HK.LANES.forEach(function (c) { addPath(c, 2.05, false); });
    HK.CONNECT.forEach(function (c) { addPath(c, 1.75, false); });
    HK.RIVERSIDE.forEach(function (pts) { addPath(pts, 1.55, true); });
    HK.pathLen = PATHS.reduce(function (a, p) {
      var L = 0; for (var i = 0; i + 1 < p.pts.length; i++) L += Math.hypot(p.pts[i + 1][0] - p.pts[i][0], p.pts[i + 1][1] - p.pts[i][1]);
      return a + L;
    }, 0);

    // (2) 연꽃 연못 4 · 팔각 정자 4 · 물레방아 2 · 나루터 3 · 나룻배 6
    HK.PONDS.forEach(function (p, i) { buildPond(zone, i, p[0], p[1], p[2]); });
    HK.PAVILIONS.forEach(function (p) { buildPavilion(zone, p[0], p[1], p[2]); });
    var tileList = [], thatchList = [], yardTrees = [];
    HK.MILLS.forEach(function (m, i) { buildMill(zone, i, thatchList); });
    HK.DOCKS.forEach(function (d, i) { buildDock(zone, i); });
    HK.BOATS.forEach(function (b, i) { buildBoat(zone, i); });

    // (3) 저잣거리 3곳 · 높은 아치형 나무 다리 2개
    for (var mk = 0; mk < HK.MARKETS.length; mk++) buildMarket(zone, mk);
    buildBridge(zone, 0); buildBridge(zone, 1);

    // (4) 한옥 100채
    for (var k = 0; k < HK.COUNT; k++) buildHouse(zone, k, HK.house(k), tileList, thatchList, yardTrees);

    // 마을 이름 간판 10개 — 마을 길 입구 옆
    for (var h = 0; h < HK.HAMLETS.length; h++) {
      var c = HK.LANES[h], d = HK.laneDir(h), nx = -d[1], nz = d[0];
      var sx = c[0][0] - d[0] * 1.4 + nx * 3.15, sz = c[0][1] - d[1] * 1.4 + nz * 3.15;
      cyl(zone, .13, .16, 3.2, WOOD, sx - nx * 1.5, 1.6, sz - nz * 1.5, { seg: 6 });
      cyl(zone, .13, .16, 3.2, WOOD, sx + nx * 1.5, 1.6, sz + nz * 1.5, { seg: 6 });
      M.textPlane(zone, ['🏯 ' + HK.HAMLETS[h][3]], 4.2, sx, 2.95, sz, { color: '#fff6e2', bg: 'rgba(52,38,24,0.86)', px: 88, ry: Math.atan2(-d[0], -d[1]) });
    }
    // 한옥 강변 마을 입구 간판 (금융허브 남서쪽 길목)
    (function () {
      var ex = 792, ez = 711, dxh = 0.55, dzh = -0.835, tx = 0.835, tz = 0.55;
      cyl(zone, .16, .2, 3.9, WOOD, ex - tx * 1.9, 1.95, ez - tz * 1.9, { seg: 6 });
      cyl(zone, .16, .2, 3.9, WOOD, ex + tx * 1.9, 1.95, ez + tz * 1.9, { seg: 6 });
      M.textPlane(zone, ['🏯 한옥 강변 마을'], 6.4, ex, 3.55, ez, { color: '#fff6e2', bg: 'rgba(52,38,24,0.88)', px: 88, ry: Math.atan2(dxh, dzh) });
    })();

    // (5) 나무 400~500그루 — 벚꽃·소나무·느티나무·단풍·대나무
    var hills = M.buildHills ? M.buildHills() : [];
    var homes = []; for (var hk = 0; hk < HK.COUNT; hk++) homes.push(HK.house(hk));
    function hillBlocked(x, z) {
      for (var q = 0; q < hills.length; q++) {
        var hl = hills[q], dx = x - hl.x, dz = z - hl.z, c = Math.cos(-hl.ang), s = Math.sin(-hl.ang);
        var lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.sqrt((lx / hl.R) * (lx / hl.R) + (lz / hl.r2) * (lz / hl.r2)) < 1.02) return true;
      }
      return false;
    }
    function freeForTree(x, z, m) {
      if (x < 772 || x > 1512 || z < 626 || z > 1252) return false;
      if (HK.riverDist(x, z) < 27.5 + m) return false;
      if (hillBlocked(x, z)) return false;
      if (Math.hypot(x - 890, z - 590) < 146 + m || Math.hypot(x - 1200, z - 600) < 112 + m) return false;
      for (var q = 0; q < homes.length; q++) if (inPlot(x, z, homes[q], 2.2 + m)) return false;
      for (var p2 = 0; p2 < HK.PONDS.length; p2++) if (Math.hypot(x - HK.PONDS[p2][0], z - HK.PONDS[p2][1]) < HK.PONDS[p2][2] + 2.2 + m) return false;
      for (var v = 0; v < HK.PAVILIONS.length; v++) if (Math.hypot(x - HK.PAVILIONS[v][0], z - HK.PAVILIONS[v][1]) < HK.PAVILIONS[v][2] + 2.6 + m) return false;
      for (var mm2 = 0; mm2 < HK.MILLS.length; mm2++) {
        if (Math.hypot(x - HK.MILLS[mm2][0], z - HK.MILLS[mm2][1]) < 8.5 + m) return false;
        if (Math.hypot(x - HK.MILLS[mm2][2], z - HK.MILLS[mm2][3]) < 4.6 + m) return false;
      }
      for (var dk = 0; dk < HK.DOCKS.length; dk++) if (segDist(x, z, HK.DOCKS[dk][0], HK.DOCKS[dk][1], HK.DOCKS[dk][2], HK.DOCKS[dk][3]) < 3.6 + m) return false;
      for (var mk2 = 0; mk2 < HK.MARKETS.length; mk2++) {
        var KK = HK.MARKETS[mk2], ddx = x - KK[0], ddz = z - KK[1];
        var along = KK[2] ? ddz : ddx, across = KK[2] ? ddx : ddz;
        if (Math.abs(along) < 32 + m && Math.abs(across) < 8.5 + m) return false;
      }
      for (var br = 0; br < HK.BRIDGES.length; br++) {
        var bd2 = HK.BRIDGES[br];
        if (segDist(x, z, bd2[0], bd2[1], bd2[2], bd2[3]) < 7.2 + m) return false;
      }
      if (distToPaths(x, z) < 2.3 + m) return false;
      return true;
    }
    var tf = new TreeField(), planted = [];
    function room(x, z, r) {
      for (var i = 0; i < planted.length; i++) if (Math.hypot(x - planted[i][0], z - planted[i][1]) < r + planted[i][2]) return false;
      return true;
    }
    function plant(kind, x, z, s, seed) {
      if (kind === 1) tf.pine(x, z, s, seed); else tf.roundTree(x, z, s, kind, seed);
      planted.push([x, z, kind === 1 ? 1.5 * s : 1.7 * s]);
    }
    // (5a) 강변 벚꽃·소나무 길 — 강둑 바로 바깥(물가 29~33m)을 따라
    (function () {
      var rp = riverSample(), n = 0;
      for (var i = 4; i < rp.length - 4; i += 2) {
        var p0 = rp[i - 1], p1 = rp[i + 1], tx = p1[0] - p0[0], tz = p1[1] - p0[1], tl = Math.hypot(tx, tz) || 1;
        var nx = -tz / tl, nz = tx / tl;
        for (var side = -1; side <= 1; side += 2) {
          if ((i + (side > 0 ? 1 : 0)) % 4 !== 0) continue;
          for (var oi = 0; oi < 2; oi++) {
            var off = oi ? 32.5 : 29.2;
            var x = rp[i][0] + nx * off * side, z = rp[i][1] + nz * off * side;
            if (!freeForTree(x, z, .3) || !room(x, z, 2.5)) continue;
            var kind = (n % 5 === 3) ? 1 : 2;
            plant(kind, x, z, 1.06 + (n % 4) * .1, n * 11 + 5);
            n++;
            break;
          }
        }
      }
    })();
    // (5b) 마당 나무 — 집 절반의 마당 구석
    yardTrees.forEach(function (y, i) { tf.roundTree(y.x, y.z, y.s, y.kind, y.seed); planted.push([y.x, y.z, 1.0]); });
    // (5c) 마을 둘레·길가 숲 — 씨앗 고정 난수로 300그루
    (function () {
      var rnd = seededRnd(5919), kinds = [2, 2, 2, 1, 1, 0, 0, 3], tries = 0, made = 0;
      while (made < 330 && tries < 14000) {
        tries++;
        var x = 778 + rnd() * 730, z = 632 + rnd() * 616;
        if (!freeForTree(x, z, 0) || !room(x, z, 2.7)) continue;
        if (distToPaths(x, z) > 30 && rnd() < .62) continue;
        var kind = kinds[Math.floor(rnd() * kinds.length)];
        plant(kind, x, z, 1.12 + rnd() * .62, made * 17 + 3);
        made++;
      }
      // 대나무 군락 26곳 — 물가·연못가
      var bam = 0, tb = 0;
      while (bam < 26 && tb < 6000) {
        tb++;
        var bx = 778 + rnd() * 730, bz = 632 + rnd() * 616;
        var nearWater = HK.riverDist(bx, bz) < 46;
        for (var q = 0; q < HK.PONDS.length && !nearWater; q++) if (Math.hypot(bx - HK.PONDS[q][0], bz - HK.PONDS[q][1]) < HK.PONDS[q][2] + 16) nearWater = true;
        if (!nearWater || !freeForTree(bx, bz, 1.0) || !room(bx, bz, 3.0)) continue;
        tf.bamboo(bx, bz, .92 + rnd() * .3, 900 + bam * 7);
        planted.push([bx, bz, 2.6]);
        bam++;
      }
      // 마을 어귀 당산나무 10그루 — 길 입구 옆 큰 느티나무
      for (var hh = 0; hh < 10; hh++) {
        var cc = HK.LANES[hh], dd = HK.laneDir(hh), nnx = -dd[1], nnz = dd[0];
        for (var sd = -1; sd <= 1; sd += 2) {
          var gx = cc[0][0] + dd[0] * 3 + nnx * 6.4 * sd, gz = cc[0][1] + dd[1] * 3 + nnz * 6.4 * sd;
          if (freeForTree(gx, gz, 1.0) && room(gx, gz, 3.2)) { plant(hh % 3 === 0 ? 3 : 0, gx, gz, 1.72 + (hh % 3) * .14, hh * 5 + 1); break; }
        }
      }
      // 덤불·들꽃 — 나무가 아닌 낮은 관목(인스턴스 같은 메시)으로 빈 잔디를 채운다
      var bushCols = [0x5fae5a, 0x74bf68, 0x4f9c52, 0x86c46a, 0x68b45e];
      var bushPts = [], bTry = 0, bMade = 0;
      while (bMade < 1350 && bTry < 42000) {
        bTry++;
        var ux = 778 + rnd() * 730, uz = 632 + rnd() * 616;
        if (!freeForTree(ux, uz, .2)) continue;
        if (distToPaths(ux, uz) > 20 && rnd() < .82) continue;
        var tooClose = false;
        for (var bi = 0; bi < bushPts.length; bi++) if (Math.hypot(ux - bushPts[bi][0], uz - bushPts[bi][1]) < 2.0) { tooClose = true; break; }
        if (tooClose) continue;
        var bs = .55 + rnd() * .7;
        tf.bush(ux, uz, bs, bushCols[Math.floor(rnd() * bushCols.length)]);
        bushPts.push([ux, uz]);
        bMade++;
      }
      var flowerCols = [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff, 0xff8fb0, 0xffe08a];
      for (var fi = 0; fi < bushPts.length; fi++) {
        if (fi % 2) continue;
        for (var fj = 0; fj < 3; fj++) {
          var fa = rnd() * tau, fr = 1.1 + rnd() * 1.8;
          var fx = bushPts[fi][0] + Math.cos(fa) * fr, fz = bushPts[fi][1] + Math.sin(fa) * fr;
          if (!freeForTree(fx, fz, 0)) continue;
          tf.flowerDot(fx, fz, .14 + rnd() * .1, flowerCols[Math.floor(rnd() * flowerCols.length)]);
        }
      }
      // 들꽃 군락 20곳 — 빈 들판 곳곳에 작은 야생화 무리
      for (var mp = 0; mp < 20; mp++) {
        var mcx = 800 + rnd() * 690, mcz = 650 + rnd() * 585;
        if (!freeForTree(mcx, mcz, .5) || distToPaths(mcx, mcz) > 34) continue;
        for (var mq = 0; mq < 26; mq++) {
          var ma = rnd() * tau, mr = Math.sqrt(rnd()) * 7.5;
          var mx2 = mcx + Math.cos(ma) * mr, mz2 = mcz + Math.sin(ma) * mr;
          if (!freeForTree(mx2, mz2, 0)) continue;
          tf.flowerDot(mx2, mz2, .15 + rnd() * .12, flowerCols[Math.floor(rnd() * flowerCols.length)]);
        }
      }
    })();
    HK.planted = planted.map(function (p) { return [p[0], p[1]]; });
    HK.treeInst = tf.inst(zone);
    HK.treeStats = { trees: planted.length, trunks: tf.trunks.length, rounds: tf.rounds.length, cones: tf.cones.length };

    // (6) 꽃밭 몇 곳 — 연못·정자·길가
    [[958, 756, 2.4, 1.8, 611], [1120, 958, 2.2, 1.7, 612], [874, 1074, 2.4, 1.7, 613], [1372, 997, 2.2, 1.6, 614], [1018, 742, 2.0, 1.5, 615], [1404, 1024, 1.9, 1.5, 616]].forEach(function (q3) {
      if (!freeForTree(q3[0], q3[1], 0) && distToPaths(q3[0], q3[1]) > 1.0) flowerBedAt(zone, q3[0], q3[1], q3[2], q3[3], q3[4]);
    });

    // (7) 지붕 인스턴스 2개 (기와·초가)
    var tileMat = new T.MeshStandardMaterial({ color: 0xffffff, map: tileTexture(), roughness: .82, metalness: .05, side: T.DoubleSide });
    var thatchMat = new T.MeshStandardMaterial({ color: 0xffffff, map: thatchTexture(), roughness: .95, metalness: .0, side: T.DoubleSide });
    HK.roofTile = instRoofs(zone, roofTileGeo(), tileMat, tileList, [0xffffff, 0xd9e1ea, 0xe8eef6, 0xcbd5e0, 0xf2f5f9]);
    HK.roofThatch = instRoofs(zone, roofThatchGeo(), thatchMat, thatchList, [0xffffff, 0xf6ead0, 0xfff4d8, 0xecdcb8]);

    // (8) 나머지 정적 조각 전부 굽기 — 돌길 메시(텍스처)·지붕·나무 인스턴스는 그대로 남는다
    var baked = M.bakeStatic(zone, []);
    HK.bake = baked;
    return zone;
  }

  function flowerBedAt(g, x, z, rx, rz, seed) {
    flatShape(g, blobLoop(x, z, 1, 20, seed, .05, rx, rz), .158, flatMat(0x6e5539, [-2, -2], { rough: 1 }));
    var fg = M.flowers(g, x, z, Math.min(rx, rz) * .70 / 2.6, Math.max(10, Math.round(rx * rz * 1.25)),
      [0xffb3d1, 0xfff2a3, 0xffffff, 0xd7b3ff], seed);
    fg.position.y = .16; fg.scale.setScalar(2.4);
  }

  HK.build = build;
  M.hanok = HK;
  M.buildHanok = build;
})(window.MV, window.THREE);
