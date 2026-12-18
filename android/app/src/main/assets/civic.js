/* 마을 살림 화면(v4.8) — 도로·공사 현장·대통령 왕관·건설 로봇 안전모.
 * 판단·계산은 전부 러스트(town.rs)가 한다. 여기서는 스냅샷의 town 을 그리기만 한다. */
(function () {
  'use strict';
  var T = window.THREE;
  var MV = window.MV = window.MV || {};
  if (!T) return;

  var st = { root: null, roads: {}, roadSig: '', roadCount: 0, sites: {}, crown: null, hats: {}, t: 0 };

  function S() { return MV.S || 1; }
  function root() {
    if (!st.root && MV.scene) {
      st.root = new T.Group();
      st.root.name = 'civic';
      MV.scene.add(st.root);
    }
    return st.root;
  }

  // 기존 오솔길 위에 깔므로 깊이 싸움(z-fighting)이 없게 살짝 앞으로 당긴다.
  var roadMat = new T.MeshLambertMaterial({ color: 0x55595f, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  var edgeMat = new T.MeshLambertMaterial({ color: 0xd9d4c7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  var lineMat = new T.MeshBasicMaterial({ color: 0xf2c94c, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  var coneMat = new T.MeshLambertMaterial({ color: 0xff7a1a });
  var poleMat = new T.LineBasicMaterial({ color: 0xf0a030 });
  var goldMat = new T.MeshLambertMaterial({ color: 0xffcf33, emissive: 0x5a3c00 });
  var hatMat = new T.MeshLambertMaterial({ color: 0xffd400 });

  // 꺾은선을 `built` 비율만큼 자른다.
  function cut(pts, built) {
    var total = 0, k;
    for (k = 1; k < pts.length; k++) total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    var left = total * Math.max(0, Math.min(1, built));
    var out = [pts[0]];
    for (k = 1; k < pts.length && left > 0; k++) {
      var a = pts[k - 1], b = pts[k];
      var l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l <= left) { out.push(b); left -= l; }
      else { var f = left / l; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); left = 0; }
    }
    return out;
  }

  // 꺾은선 여러 개를 폭 `width` 띠 하나(BufferGeometry)로 — 도로 전체가 그리기 호출 1번.
  function ribbon(lines, width, y) {
    var pos = [], idx = [], s = S(), h = width / 2;
    lines.forEach(function (pts) {
      if (pts.length < 2) return;
      var base = pos.length / 3;
      for (var i = 0; i < pts.length; i++) {
        var p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
        var dx = p1[0] - p0[0], dz = p1[1] - p0[1];
        var l = Math.hypot(dx, dz) || 1;
        var nx = -dz / l, nz = dx / l;
        var x = pts[i][0] * s, z = pts[i][1] * s;
        pos.push(x + nx * h, y, z + nz * h, x - nx * h, y, z - nz * h);
        if (i > 0) {
          var v = base + (i - 1) * 2;
          idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
        }
      }
    });
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function drawRoads(roads) {
    var lines = [];
    var sig = '';
    roads.forEach(function (r) {
      if (!(r.built > 0) || !r.pts || r.pts.length < 2) return;
      sig += r.id + ':' + Math.round(r.built * 100) + ';';
      lines.push(cut(r.pts, r.built));
    });
    if (sig === st.roadSig) return;
    st.roadSig = sig;
    var g0 = (MV.groundY || 0);
    [['edge', 2.4, edgeMat, 0.07], ['asphalt', 2.0, roadMat, 0.08], ['line', 0.12, lineMat, 0.09]].forEach(function (d) {
      var old = st.roads[d[0]];
      if (old) { old.parent && old.parent.remove(old); old.geometry.dispose(); }
      var m = new T.Mesh(ribbon(lines, d[1], g0 + d[3]), d[2]);
      m.receiveShadow = true;
      m.renderOrder = 1;
      root().add(m);
      st.roads[d[0]] = m;
    });
    st.roadCount = lines.length;
  }

  // 글자 표지판(캔버스) — "🏗 47%"
  function signTexture(text) {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(40,36,48,0.82)';
    g.beginPath();
    if (g.roundRect) g.roundRect(4, 4, 248, 88, 22); else g.rect(4, 4, 248, 88);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 50);
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function makeSite(o) {
    var grp = new T.Group();
    if (o.kind === 'house') {
      // 비계 — 집을 둘러싼 주황 철골 상자(공사가 진행될수록 높아진다)
      var edges = new T.EdgesGeometry(new T.BoxGeometry(7, 1, 7));
      var cage = new T.LineSegments(edges, poleMat);
      grp.add(cage);
      grp.userData.cage = cage;
    } else {
      for (var k = 0; k < 3; k++) {
        var cone = new T.Mesh(new T.ConeGeometry(0.28, 0.7, 10), coneMat);
        cone.position.set(-1.2 + k * 1.2, 0.35, 1.6);
        grp.add(cone);
      }
    }
    var sp = new T.Sprite(new T.SpriteMaterial({ map: signTexture('🏗 0%'), depthTest: false, transparent: true }));
    sp.scale.set(3.0, 1.12, 1);
    grp.add(sp);
    grp.userData.sign = sp;
    grp.userData.pct = -1;
    root().add(grp);
    return grp;
  }

  function placeSite(grp, o) {
    var s = S();
    grp.position.set(o.x * s, MV.groundY || 0, o.z * s);
    var p = Math.max(0, Math.min(1, o.progress || 0));
    var h = 1.2 + p * 5.5;
    if (grp.userData.cage) {
      grp.userData.cage.scale.set(1, h, 1);
      grp.userData.cage.position.y = h / 2;
    }
    grp.userData.sign.position.set(0, h + 1.4, 0);
    var pct = Math.round(p * 100);
    if (pct !== grp.userData.pct) {
      grp.userData.pct = pct;
      var who = o.builderName ? '' : ' 대기';
      var old = grp.userData.sign.material.map;
      grp.userData.sign.material.map = signTexture((o.kind === 'house' ? '🏗 ' : '🛣 ') + pct + '%' + who);
      grp.userData.sign.material.needsUpdate = true;
      if (old) old.dispose();
    }
  }

  function makeCrown() {
    var grp = new T.Group();
    var ring = new T.Mesh(new T.CylinderGeometry(0.24, 0.27, 0.14, 10, 1, true), goldMat);
    grp.add(ring);
    for (var k = 0; k < 5; k++) {
      var a = k / 5 * Math.PI * 2;
      var spike = new T.Mesh(new T.ConeGeometry(0.06, 0.18, 6), goldMat);
      spike.position.set(Math.cos(a) * 0.24, 0.15, Math.sin(a) * 0.24);
      grp.add(spike);
    }
    return grp;
  }

  function makeHat() {
    var grp = new T.Group();
    var dome = new T.Mesh(new T.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    grp.add(dome);
    var brim = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.03, 14), hatMat);
    grp.add(brim);
    return grp;
  }

  function attach(robots, idx, obj, y) {
    var r = robots && robots[idx];
    if (!r || !r.group) return false;
    if (obj.parent !== r.group) {
      if (obj.parent) obj.parent.remove(obj);
      r.group.add(obj);
    }
    obj.position.set(0, y, 0);
    return true;
  }

  var Civic = window.Civic = {};

  /** 스냅샷마다 — 도로·공사 현장·왕관·안전모를 맞춘다. */
  Civic.apply = function (w, robots) {
    var t = w && w.town;
    if (!t || !root()) return;
    // 도로 — 포장한 만큼만
    drawRoads(t.roads || []);
    // 공사 현장
    var live = {};
    (t.orders || []).forEach(function (o) {
      live[o.id] = true;
      var g = st.sites[o.id] || (st.sites[o.id] = makeSite(o));
      placeSite(g, o);
    });
    Object.keys(st.sites).forEach(function (id) {
      if (!live[id]) {
        var g = st.sites[id];
        if (g.parent) g.parent.remove(g);
        delete st.sites[id];
      }
    });
    // 대통령 왕관
    if (!st.crown) st.crown = makeCrown();
    if (t.president >= 0) {
      st.crown.visible = attach(robots, t.president, st.crown, 2.32);
    } else {
      st.crown.visible = false;
    }
    // 건설 로봇 안전모
    (t.builders || []).forEach(function (b) {
      var hat = st.hats[b] || (st.hats[b] = makeHat());
      hat.visible = attach(robots, b, hat, 1.98) && t.president !== b;
    });
  };

  /** 프레임마다 — 왕관이 반짝 돈다. */
  Civic.tick = function (dt) {
    st.t += dt || 0;
    if (st.crown && st.crown.visible) st.crown.rotation.y = st.t * 1.2;
  };

  /** 시험용 — 지금 그리고 있는 개수. */
  window.__civic = function () {
    return {
      roads: st.roadCount || 0,
      sites: Object.keys(st.sites).length,
      crown: !!(st.crown && st.crown.visible),
      hats: Object.keys(st.hats).length
    };
  };
})();
