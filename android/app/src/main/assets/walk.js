/*!
 * 러스트 펫 GTP v5.12.0 — 🚶 발밑 높이의 바탕 (walk.js)
 *  언덕 · 한옥 아치 다리 · 강을 건너는 두 도로 다리의 높이. 그 위의 턱·계단·벽·물은 walk.dat(tools/bake-walk.cjs)와
 *  러스트(web/wasm/src/walk.rs)가 맡는다. 굽는 도구와 화면이 이 함수를 같이 쓴다.
 */
(function (M) {
  'use strict';
  if (!M) return;
  var road = null, box = null;
  function roads() {
    road = [];
    var I = M.busRouteInfo;
    if (!I || !I.at) return;
    for (var d = 0; d < I.len; d += 2) { var p = I.at(d); if (p[1] > 0.25) road.push([p[0], p[1], p[2]]); }
    box = [1e9, -1e9, 1e9, -1e9];
    road.forEach(function (p) { box[0] = Math.min(box[0], p[0] - 8); box[1] = Math.max(box[1], p[0] + 8); box[2] = Math.min(box[2], p[2] - 8); box[3] = Math.max(box[3], p[2] + 8); });
  }
  M.walkBase = function (x, z) {
    var h = 0;
    if (M.ridgeHeight) h = Math.max(h, M.ridgeHeight(x, z));
    if (M.hanok && M.hanok.bridgeY) h = Math.max(h, M.hanok.bridgeY(x, z));
    if (!road) roads();
    if (box && x > box[0] && x < box[1] && z > box[2] && z < box[3]) {
      var best = 1e9, a = 0, b = 0, w = 0;
      for (var i = 0; i < road.length; i++) {
        var q = road[i], dx = q[0] - x, dz = q[2] - z, dd = dx * dx + dz * dz;
        if (dd < best) { best = dd; a = i; }
      }
      if (best < 47) {
        // 가까운 두 점 사이를 이어 경사가 계단지지 않게
        b = a; var e = 1e9;
        [a - 1, a + 1].forEach(function (k) { if (!road[k]) return; var ex = road[k][0] - x, ez = road[k][2] - z, ee = ex * ex + ez * ez; if (ee < e) { e = ee; b = k; } });
        w = Math.sqrt(best) / Math.max(0.001, Math.sqrt(best) + Math.sqrt(e));
        h = Math.max(h, road[a][1] * (1 - w) + (road[b] ? road[b][1] : road[a][1]) * w);
      }
    }
    return h;
  };
})(window.MV);
