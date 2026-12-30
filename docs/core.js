/* 러스트 LLM 펫 — 3D 마을 리빌딩 시안 (Three.js)
 * core.js : 렌더러·하늘·조명·대지·강·산·구름·기본 도구 · v3.2 축척(MV.S)
 */
// v5.12.0 — 밝은 바닥이 하얗게 타지 않게: 가장 밝은 색 성분이 0.76 을 넘으면 색감은 그대로 두고 밝기만 부드럽게 눌러 준다.
(function (T) {
  if (!T || !T.ShaderLib) return;
  var L = T.ShaderLib.physical, tag = '#include <encodings_fragment>';
  if (L.fragmentShader.indexOf('petSoft') < 0) L.fragmentShader = L.fragmentShader.replace(tag, tag + '\n\tfloat petSoft = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));\n\tif (petSoft > 0.76) gl_FragColor.rgb *= (0.76 + 0.17 * (1.0 - exp(-(petSoft - 0.76) / 0.26))) / petSoft;');
})(window.THREE);
(function () {
  'use strict';
  var T = window.THREE;
  var MV = window.MV = window.MV || {};
  MV.T = T;

  // ---------------------------------------------------------------- 축척
  // 마을 전체를 클로드판 축척으로 키운다. 빌더는 모두 **설계 단위**(layout.rs 와 같은 값)로
  // 쓰고, 이 배율 하나로 화면에 옮긴다. `layout.rs` 의 LAYOUT_SCALE 과 같은 값이어야 하며
  // `layout::tests::the_js_village_uses_the_same_scale` 이 두 값을 묶어 둔다.
  MV.S = 1.0;
  // 배치 검사용 — 심은 소품의 자리를 기록한다(앱 동작에는 쓰지 않는다).
  MV.propLog = [];
  MV.logProp = function (kind, x, z, r) { MV.propLog.push([kind, x, z, r || 0.3]); };

  // ---------------------------------------------------------------- 도구
  var geoCache = {};
  function key(a) { return a.join('/'); }

  // 같은 색·재질은 한 머티리얼을 같이 쓴다(병합·굽기 전에 같은 것끼리 묶이도록).
  var matCache = {};
  function matKey(color, o) {
    return [color, o.rough, o.metal, o.emissive, o.emissiveIntensity, o.transparent ? 1 : 0,
      o.opacity, o.flat ? 1 : 0, o.side || 0, o.vertexColors ? 1 : 0].join('|');
  }
  MV.mat = function (color, o) {
    o = o || {};
    var c = color;
    if (typeof color === 'function') c = color();
    var ck = null;
    if (typeof c === 'number') {
      ck = matKey(c, o) + (o.polyOffset ? '|po' + o.polyOffset[0] + ',' + o.polyOffset[1] : '');
      var hit = matCache[ck];
      if (hit) return hit;
    }
    var m = new T.MeshStandardMaterial({
      color: c,
      roughness: o.rough !== undefined ? o.rough : 0.85,
      metalness: o.metal !== undefined ? o.metal : 0.03,
      emissive: o.emissive !== undefined ? o.emissive : 0x000000,
      emissiveIntensity: o.emissiveIntensity !== undefined ? o.emissiveIntensity : 1,
      transparent: !!o.transparent,
      opacity: o.opacity !== undefined ? o.opacity : 1,
      flatShading: !!o.flat,
      vertexColors: !!o.vertexColors,
      side: o.side || T.FrontSide
    });
    // polygonOffset — 같은 자리에 겹친 바닥층이 거리 때문에 깜빡이는 것(Z-fighting)을 막는다.
    //  o.polyOffset = [factor, units]  (음수·양수 모두 three 규약대로 그대로 넘긴다)
    if (o.polyOffset) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = o.polyOffset[0];
      m.polygonOffsetUnits = o.polyOffset[1];
    }
    if (typeof c === 'number') matCache[ck] = m;
    return m;
  };
  MV.basic = function (color, o) {
    o = o || {};
    return new T.MeshBasicMaterial({
      color: color,
      transparent: !!o.transparent,
      opacity: o.opacity !== undefined ? o.opacity : 1,
      side: o.side || T.FrontSide,
      depthWrite: o.depthWrite !== undefined ? o.depthWrite : true
    });
  };

  MV.roundedBoxGeo = function (w, h, d, r) {
    var k = key(['rb', w, h, d, r]);
    if (geoCache[k]) return geoCache[k];
    var s = new T.Shape();
    var x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    var geo = new T.ExtrudeGeometry(s, {
      depth: Math.max(0.01, d - 0.02), bevelEnabled: true,
      bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 2
    });
    geo.translate(0, 0, -(d - 0.02) / 2);
    geo.computeVertexNormals();
    geoCache[k] = geo;
    return geo;
  };
  MV.boxGeo = function (w, h, d) {
    var k = key(['b', w, h, d]);
    if (!geoCache[k]) geoCache[k] = new T.BoxGeometry(w, h, d);
    return geoCache[k];
  };
  MV.cylGeo = function (rt, rb, h, seg) {
    var k = key(['c', rt, rb, h, seg]);
    if (!geoCache[k]) geoCache[k] = new T.CylinderGeometry(rt, rb, h, seg || 9);
    return geoCache[k];
  };
  MV.sphGeo = function (r, a, b) {
    var k = key(['s', r, a, b]);
    if (!geoCache[k]) geoCache[k] = new T.SphereGeometry(r, a || 10, b || 8);
    return geoCache[k];
  };
  MV.coneGeo = function (r, h, seg) {
    var k = key(['k', r, h, seg]);
    if (!geoCache[k]) geoCache[k] = new T.ConeGeometry(r, h, seg || 4);
    return geoCache[k];
  };

  MV.box = function (parent, w, h, d, color, x, y, z, o) {
    o = o || {};
    var m = new T.Mesh(MV.boxGeo(w, h, d), o.material || MV.mat(color, o));
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  MV.rbox = function (parent, w, h, d, r, color, x, y, z, o) {
    o = o || {};
    var m = new T.Mesh(MV.roundedBoxGeo(w, h, d, r), o.material || MV.mat(color, o));
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  MV.cyl = function (parent, rt, rb, h, color, x, y, z, o) {
    o = o || {};
    var m = new T.Mesh(MV.cylGeo(rt, rb, h, o.seg), o.material || MV.mat(color, o));
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  MV.sph = function (parent, r, color, x, y, z, o) {
    o = o || {};
    var m = new T.Mesh(MV.sphGeo(r, o.wseg, o.hseg), o.material || MV.mat(color, o));
    m.position.set(x, y, z);
    if (o.sx || o.sy || o.sz) m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  MV.cone = function (parent, r, h, color, x, y, z, o) {
    o = o || {};
    var m = new T.Mesh(MV.coneGeo(r, h, o.seg), o.material || MV.mat(color, o));
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  MV.group = function (parent, x, y, z, ry) {
    var g = new T.Group();
    g.position.set(x || 0, y || 0, z || 0);
    if (ry) g.rotation.y = ry;
    (parent || MV.scene).add(g);
    return g;
  };

  // ---------------------------------------------------------------- 병합(그리기 호출 줄이기)
  // 한 그룹(집·가게·소품 묶음) 안의 **불투명 기본 재질** 조각들을 정점 색으로 구워
  // 하나의 메시로 합친다. 유리·금속·발광·투명·글자판은 그대로 둔다(빛･반짝임 유지).
  // 합친 뒤에도 모양·색은 같고, 그리기 호출만 줄어든다.
  MV.flatten = function (group, opt) {
    opt = opt || {};
    if (!group) return 0;
    group.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(group.matrixWorld).invert();
    var meshes = [];
    group.traverse(function (m) {
      if (m === group || !m.isMesh || m.isInstancedMesh) return;
      var mt = m.material;
      if (!mt || !mt.isMeshStandardMaterial || mt.map || mt.transparent) return;
      if (mt.emissive && mt.emissive.getHex() !== 0) return;
      if (mt.metalness >= 0.25) return;
      if (mt.vertexColors) return;
      if (m.children.length) return;
      if (m.userData.noMerge) return;
      meshes.push(m);
    });
    if (meshes.length < 2) return 0;
    var buckets = {};
    meshes.forEach(function (m) {
      var k = (m.castShadow ? 1 : 0) + '|' + (m.receiveShadow ? 1 : 0);
      (buckets[k] = buckets[k] || []).push(m);
    });
    var made = 0;
    Object.keys(buckets).forEach(function (k) {
      var list = buckets[k];
      if (list.length < 2) return;
      var pos = [], nor = [], uv = [], col = [];
      var mm = new T.Matrix4();
      var nm = new T.Matrix3();
      var v = new T.Vector3();
      list.forEach(function (m) {
        var g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        mm.multiplyMatrices(inv, m.matrixWorld);
        nm.getNormalMatrix(mm);
        g.applyMatrix4(mm);
        var p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
        var c = m.material.color;
        for (var i = 0; i < p.count; i++) {
          pos.push(p.getX(i), p.getY(i), p.getZ(i));
          if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i));
          else nor.push(0, 1, 0);
          if (u) uv.push(u.getX(i), u.getY(i));
          else uv.push(0, 0);
          col.push(c.r, c.g, c.b);
        }
        g.dispose();
      });
      if (!pos.length) return;
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      var flat = MV.mat(0xffffff, { vertexColors: true, rough: opt.rough !== undefined ? opt.rough : 0.88, metal: 0.02 });
      var merged = new T.Mesh(geo, flat);
      var parts = k.split('|');
      merged.castShadow = parts[0] === '1';
      merged.receiveShadow = parts[1] === '1';
      group.add(merged);
      list.forEach(function (m) { if (m.parent) m.parent.remove(m); });
      made++;
    });
    return made;
  };

  // ---------------------------------------------------------------- 전역 굽기 (v4.0.0)
  // v3.4.0 은 마을의 정적 조각(나무·꽃·울타리·기와·연석·소품…)을 수천 개의 작은 메시로 그려
  // 그리기 호출이 4,996 이었다. 여기서는 **움직이지 않는 조각 전부**를 큰 메시 몇 개로 굽는다.
  //  · 정점 색으로 구운다 — 재질 수만큼 나뉘던 호출이 거칠기/금속 몇 묶음으로 줄어든다.
  //  · 글자판(map)·유리(transparent)·불빛(emissive)은 손대지 않고 같은 재질끼리만 합친다.
  //  · InstancedMesh(풀·들꽃·자갈·숲)도 인스턴스마다 행렬을 구워 넣는다 — 호출 하나가 통째로 사라진다.
  //  · 움직이는 것(로봇·자동차·집·기구 날개)은 `keep` 으로 넘겨 그대로 둔다.

  /** 메시/인스턴스 조각들을 하나의 BufferGeometry 로 굽는다(로컬 행렬 inv 기준). 정점 색 포함. */
  function bakeItems(items, inv) {
    if (!items.length) return null;
    // 1) 정점 수를 먼저 세어 한 번에 잡는다(수십만 개를 push 로 쌓으면 느리다)
    var n = 0;
    for (var k = 0; k < items.length; k++) {
      var g0 = items[k].geo;
      n += g0.index ? g0.index.count : g0.attributes.position.count;
    }
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var mm = new T.Matrix4();
    var nm = new T.Matrix3();
    var o = 0;
    for (k = 0; k < items.length; k++) {
      var it = items[k];
      var g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
      mm.multiplyMatrices(inv, it.m4);
      nm.getNormalMatrix(mm);
      g.applyMatrix4(mm);
      var p = g.attributes.position, nn = g.attributes.normal, c = g.attributes.color;
      var mt = it.mat;
      var useVC = !!(c && mt && mt.vertexColors);
      var cr = mt && mt.color ? mt.color.r : 1, cg = mt && mt.color ? mt.color.g : 1, cb = mt && mt.color ? mt.color.b : 1;
      for (var i = 0; i < p.count; i++) {
        pos[o] = p.getX(i); pos[o + 1] = p.getY(i); pos[o + 2] = p.getZ(i);
        if (nn) { nor[o] = nn.getX(i); nor[o + 1] = nn.getY(i); nor[o + 2] = nn.getZ(i); } else { nor[o + 1] = 1; }
        if (useVC) { col[o] = c.getX(i) * cr; col[o + 1] = c.getY(i) * cg; col[o + 2] = c.getZ(i) * cb; }
        else { col[o] = cr; col[o + 1] = cg; col[o + 2] = cb; }
        o += 3;
      }
      g.dispose();
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  /** 굽기에 넣어도 되는 조각인가 — 글자·유리·불빛·스프라이트는 그대로 둔다. */
  function mergeable(m) {
    var mt = m.material;
    if (!mt || Array.isArray(mt)) return false;
    if (mt.map || mt.transparent || mt.alphaTest > 0) return false;
    if (mt.isSpriteMaterial || mt.isPointsMaterial) return false;
    if (!mt.isMeshStandardMaterial && !mt.isMeshBasicMaterial) return false;
    if (m.userData.noMerge) return false;
    return true;
  }

  /** 굽는 방법 — 불투명 Standard 는 정점 색 묶음, 그 밖(불빛·Basic)은 같은 재질끼리. */
  function bakeKind(m) {
    var mt = m.material;
    // polygonOffset 은 반드시 묶음 키에 들어가고, 합친 재질에도 그대로 이어진다(v4.2.1).
    //  안 그러면 바닥층의 깊이 밀어내기가 굽는 순간 사라져 Z-fighting 이 돌아온다.
    var po = mt.polygonOffset ? '|po' + mt.polygonOffsetFactor + ',' + mt.polygonOffsetUnits : '';
    var poArr = mt.polygonOffset ? [mt.polygonOffsetFactor, mt.polygonOffsetUnits] : null;
    if (mt.isMeshStandardMaterial && !(mt.emissive && mt.emissive.getHex() !== 0)) {
      return {
        vc: true,
        po: poArr,
        key: 'vc|' + Math.round((mt.roughness !== undefined ? mt.roughness : 0.9) * 3) +
          '|' + Math.round((mt.metalness !== undefined ? mt.metalness : 0) * 8) + po
      };
    }
    return { vc: false, po: poArr, key: 'm|' + mt.uuid + po };
  }

  /**
   * 마을 전체 굽기.
   * keep: 움직여서 굽지 말아야 할 노드들(자동차·집·기구 날개·로봇 …) — 그 안쪽은 통째로 남긴다.
   */
  MV.bakeStatic = function (root, keep) {
    if (!root) return { made: 0, src: 0 };
    root.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(root.matrixWorld).invert();
    var keepSet = {};
    (keep || []).forEach(function (nd) {
      if (!nd || !nd.traverse) return;
      nd.traverse(function (c) { keepSet[c.uuid] = 1; });
    });
    var buckets = {};   // 재질(또는 거칠기·금속) + 그림자 설정 → {mat, vc, items, meshes}
    var src = 0;
    var lm = new T.Matrix4(), wm = new T.Matrix4();
    function scan(node) {
      if (!node.visible) return;               // 감춘 그룹(집 템플릿 보관함)은 굽지 않는다
      if (keepSet[node.uuid]) return;          // 움직이는 그룹과 그 안쪽은 그대로 둔다
      if (node.isMesh && mergeable(node)) {
        var m = node;
        src++;
        var kind = bakeKind(m);
        var sk = kind.key + '|' + (m.castShadow ? 1 : 0) + '|' + (m.receiveShadow ? 1 : 0);
        var bk = buckets[sk];
        if (!bk) bk = buckets[sk] = { mat: m.material, vc: kind.vc, po: kind.po, items: [], meshes: [] };
        if (m.isInstancedMesh) {
          var arr = m.instanceMatrix.array;
          for (var i = 0; i < m.count; i++) {
            lm.fromArray(arr, i * 16);
            wm.multiplyMatrices(m.matrixWorld, lm);
            bk.items.push({ geo: m.geometry, mat: m.material, m4: wm.clone() });
          }
        } else {
          bk.items.push({ geo: m.geometry, mat: m.material, m4: m.matrixWorld });
        }
        bk.meshes.push(m);
      }
      for (var c = 0; c < node.children.length; c++) scan(node.children[c]);
    }
    scan(root);
    var made = 0;
    Object.keys(buckets).forEach(function (sk) {
      var bk = buckets[sk];
      if (!bk.items.length) return;
      if (bk.items.length < 2) return;          // 하나뿐이면 그대로 둔다
      var geo = bakeItems(bk.items, inv);
      if (!geo) return;
      var out;
      if (bk.vc) {
        var mt0 = bk.mat;
        out = new T.Mesh(geo, MV.mat(0xffffff, {
          vertexColors: true,
          rough: mt0.roughness !== undefined ? mt0.roughness : 0.9,
          metal: mt0.metalness !== undefined ? mt0.metalness : 0,
          polyOffset: bk.po
        }));
      } else {
        var m2 = bk.mat.clone();
        m2.vertexColors = true;
        out = new T.Mesh(geo, m2);
      }
      var sp = sk.split('|');
      out.castShadow = sp[sp.length - 2] === '1';
      out.receiveShadow = sp[sp.length - 1] === '1';
      root.add(out);
      made++;
      bk.meshes.forEach(function (m) { if (m.parent) m.parent.remove(m); });
    });
    return { made: made, src: src };
  };

  /**
   * v5.7.2 — 차량용 바닥 그림자(contact/blob shadow) 하나 — 지오메트리·재질·텍스처를 모든 차량이 **공유**한다.
   *  태양 그림자 지도는 20프레임/0.6m 마다만 갱신되므로 빠른 레이싱카·버스·열차를 거기 넣으면 이전 자리에
   *  잔상 그림자가 남는다. 그런 차량은 castShadow=false 로 두고, 차체 그룹의 자식으로 이 그림자를 붙여 1:1 따라가게 한다.
   */
  var blobGeo = null, blobMat = null;
  MV.blobShadow = function (parent, w, d, y) {
    if (!blobGeo) {
      blobGeo = new T.PlaneGeometry(1, 1);
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var x = c.getContext('2d');
      var gr = x.createRadialGradient(32, 32, 3, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.58, 'rgba(255,255,255,.82)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      var tex = new T.CanvasTexture(c);
      blobMat = new T.MeshBasicMaterial({ color: 0x0a0f16, map: tex, transparent: true, opacity: .42, depthWrite: false });
    }
    var m = new T.Mesh(blobGeo, blobMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y === undefined ? .03 : y;
    m.scale.set(w, d, 1);
    m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2;
    m.userData.blob = true;
    parent.add(m);
    return m;
  };

  /** 빠진 메시가 태양 그림자 지도에 들어가지 않게 — 차체 그룹 전체를 그림자 캐스트에서 뺀다. */
  MV.noShadowCast = function (root) {
    if (!root || !root.traverse) return root;
    root.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
    return root;
  };

  /**
   * 리그(로봇) 하나 굽기 — 애니메이션 단위(그룹) 안쪽의 고정 조각만 합친다.
   * 눈동자·안테나 끝·바퀴처럼 **개별로 움직이는 조각**은 skip 에 넣어 남긴다.
   */
  MV.bakeRig = function (group, skip) {
    if (!group) return 0;
    group.updateMatrixWorld(true);
    var skipSet = {};
    (skip || []).forEach(function (o) {
      if (!o) return;
      if (o.traverse) o.traverse(function (c) { skipSet[c.uuid] = 1; });
      else skipSet[o.uuid] = 1;
    });
    var made = 0;
    (function walk(node) {
      var list = [];
      for (var i = 0; i < node.children.length; i++) {
        var c = node.children[i];
        if (c.isMesh && !c.isInstancedMesh && !skipSet[c.uuid] && c.visible && mergeable(c)) list.push(c);
      }
      if (list.length > 1) {
        var inv = new T.Matrix4().copy(node.matrixWorld).invert();
        var buckets = {};
        for (var j = 0; j < list.length; j++) {
          var m = list[j];
          var kind = bakeKind(m);
          var k = kind.key + '|' + (m.castShadow ? 1 : 0) + '|' + (m.receiveShadow ? 1 : 0);
          var bk = buckets[k];
          if (!bk) bk = buckets[k] = { mat: m.material, vc: kind.vc, items: [], meshes: [] };
          bk.items.push({ geo: m.geometry, mat: m.material, m4: m.matrixWorld });
          bk.meshes.push(m);
        }
        Object.keys(buckets).forEach(function (k) {
          var bk = buckets[k];
          if (bk.items.length < 2) return;
          var geo = bakeItems(bk.items, inv);
          if (!geo) return;
          var out;
          if (bk.vc) {
            var mt0 = bk.mat;
            out = new T.Mesh(geo, MV.mat(0xffffff, {
              vertexColors: true,
              rough: mt0.roughness !== undefined ? mt0.roughness : 0.9,
              metal: mt0.metalness !== undefined ? mt0.metalness : 0
            }));
          } else {
            var m3 = bk.mat.clone();
            m3.vertexColors = true;
            out = new T.Mesh(geo, m3);
          }
          var sp = k.split('|');
          out.castShadow = sp[sp.length - 2] === '1';
          out.receiveShadow = sp[sp.length - 1] === '1';
          node.add(out);
          made++;
          bk.meshes.forEach(function (m) { if (m.parent) m.parent.remove(m); });
        });
      }
      // 하위 그룹(팔·머리·집게)은 애니메이션 단위라 따로 굽는다.
      var kids = node.children.slice();
      for (var q = 0; q < kids.length; q++) {
        var ch = kids[q];
        if (ch.isGroup) walk(ch);
      }
    })(group);
    return made;
  };

  // ---------------------------------------------------------------- 글자 텍스처
  // 줄 배열로 간판·표지판·라벨을 그린다. 픽셀 크기는 world 크기에 맞춰 잡는다.
  var KO_FONT = '"Noto Sans CJK KR", "Noto Sans KR", sans-serif';
  MV.makeTextCanvas = function (lines, opt) {
    opt = opt || {};
    var px = opt.px || 96;              // 한 줄 기본 글자 크기(px)
    var pad = opt.pad !== undefined ? opt.pad : 0.34;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var items = lines.map(function (l) {
      return (typeof l === 'string') ? { text: l, size: 1, weight: 700, color: opt.color || '#33302c' } : l;
    });
    var font = function (it) { return (it.weight || 700) + ' ' + Math.round(px * (it.size || 1)) + 'px ' + KO_FONT; };
    ctx.font = font(items[0]);
    var wMax = 0, hSum = 0;
    items.forEach(function (it) {
      ctx.font = font(it);
      wMax = Math.max(wMax, ctx.measureText(it.text).width);
      hSum += px * (it.size || 1) * (it.lh || 1.24);
    });
    var W = Math.ceil(wMax + px * pad * 2);
    var H = Math.ceil(hSum + px * pad * 1.5);
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext('2d');
    if (opt.bg) {
      ctx.fillStyle = opt.bg;
      var r = opt.radius !== undefined ? opt.radius : px * 0.28;
      var x0 = px * 0.06, y0 = px * 0.06, w0 = W - px * 0.12, h0 = H - px * 0.12;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0);
      ctx.lineTo(x0 + w0 - r, y0); ctx.quadraticCurveTo(x0 + w0, y0, x0 + w0, y0 + r);
      ctx.lineTo(x0 + w0, y0 + h0 - r); ctx.quadraticCurveTo(x0 + w0, y0 + h0, x0 + w0 - r, y0 + h0);
      ctx.lineTo(x0 + r, y0 + h0); ctx.quadraticCurveTo(x0, y0 + h0, x0, y0 + h0 - r);
      ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
      ctx.closePath();
      ctx.globalAlpha = opt.bgAlpha !== undefined ? opt.bgAlpha : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (opt.border) {
        ctx.lineWidth = px * 0.06;
        ctx.strokeStyle = opt.border;
        ctx.stroke();
      }
    }
    var y = px * pad * 0.8;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    items.forEach(function (it) {
      ctx.font = font(it);
      ctx.fillStyle = it.color || '#33302c';
      var lh = px * (it.size || 1) * (it.lh || 1.24);
      ctx.fillText(it.text, W / 2, y + lh * 0.04);
      y += lh;
    });
    return canvas;
  };

  // 평면 간판 — w(world 폭), 캔버스 비율로 높이를 자동 계산
  MV.textPlane = function (parent, lines, w, x, y, z, o) {
    o = o || {};
    var c = MV.makeTextCanvas(lines, o);
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    var h = w * c.height / c.width;
    var m = new T.Mesh(new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: true }));
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    parent.add(m);
    return m;
  };

  // 공중 라벨(스프라이트) — 탑뷰 구역 이름
  MV.labelSprite = function (text, w, opt) {
    opt = opt || {};
    var lines = Array.isArray(text) ? text : [text];
    var c = MV.makeTextCanvas(lines, {
      px: opt.px || 96,
      bg: opt.bg || 'rgba(255,255,255,0.92)',
      bgAlpha: 1,
      color: opt.color || '#2f3b39',
      border: opt.border || 'rgba(90,110,104,0.35)',
      pad: 0.36
    });
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 8;
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    var mat = new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    var sp = new T.Sprite(mat);
    sp.scale.set(w, w * c.height / c.width, 1);
    sp.renderOrder = 999;
    return sp;
  };

  // ---------------------------------------------------------------- 도로/트랙 띠
  // points: [[x,z],...]  halfW: 반폭  y: 높이
  MV.ribbon = function (parent, points, halfW, y, color, o) {
    o = o || {};
    var pos = [], idx = [], uv = [];
    var n = points.length;
    var closed = !!o.closed;
    var yFn = (typeof y === 'function') ? y : null;
    for (var i = 0; i < n; i++) {
      var p = points[i];
      var prev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      var next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      var dx = next[0] - prev[0], dz = next[1] - prev[1];
      var d = Math.hypot(dx, dz) || 1;
      var nx = -dz / d, nz = dx / d;
      var tt = n > 1 ? i / (n - 1) : 0;
      var hw = (typeof halfW === 'function') ? halfW(tt) : halfW;
      var yy = yFn ? yFn(tt) : y;
      pos.push(p[0] + nx * hw, yy, p[1] + nz * hw);
      pos.push(p[0] - nx * hw, yy, p[1] - nz * hw);
      uv.push(0, i / 2); uv.push(1, i / 2);
    }
    var rows = closed ? n : n - 1;
    for (var j = 0; j < rows; j++) {
      var a = 2 * j, b = 2 * ((j + 1) % n);
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var m = new T.Mesh(geo, o.material || MV.mat(color, { rough: o.rough !== undefined ? o.rough : 0.94 }));
    m.receiveShadow = true;
    m.castShadow = false;
    parent.add(m);
    return m;
  };

  MV.catmullClosed = function (ctrl, samplesPerSeg) {
    var n = ctrl.length, out = [];
    var seg = samplesPerSeg || 12;
    function cr(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      var f = function (a, b, c, d) {
        return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      };
      return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
    }
    for (var i = 0; i < n; i++) {
      for (var k = 0; k < seg; k++) {
        out.push(cr(ctrl[(i - 1 + n) % n], ctrl[i], ctrl[(i + 1) % n], ctrl[(i + 2) % n], k / seg));
      }
    }
    return out;
  };

  // ---------------------------------------------------------------- 초기화
  MV.init = function (canvasId) {
    var canvas = document.getElementById(canvasId);
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    // v4.0.0 — v1.4.2(클로드판 build-2)의 렌더러 설정 그대로.
    //  · 화소 상한 1.5 — S25 의 DPR 3 을 그대로 쓰면 화소가 9배로 뛰어 60fps 가 안 나온다.
    //  · 톤매핑 없음 — v1.4.2 처럼 있는 그대로의 밝기·채도. (v3.x 의 ACES 0.82 가 창백함의 원인이었다)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    // v5.7.1 — 성능: PCFSoft(그림자 9탭+보간) 대신 가벼운 PCF. 그림자 지도는 매 프레임 다시 그리지 않고
    //  필요할 때만 갱신한다(pet3d.js updateSunShadow 가 renderer.shadowMap.needsUpdate 를 켠다).
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = T.NoToneMapping;
    renderer.toneMappingExposure = 1.0;
    // v1.4.2 와 같게 sRGB 출력 인코딩을 쓰지 않는다 — r128 은 색을 선형으로 바꾸지 않으므로
    // sRGB 로 내보내면 중간톤이 통째로 밝아져 창백해진다(그게 v3.x 가 하얗게 뜨던 원인).
    if (T.LinearEncoding !== undefined) renderer.outputEncoding = T.LinearEncoding;
    MV.renderer = renderer;
    MV.dome = null;

    var scene = new T.Scene();
    MV.scene = scene;
    scene.background = new T.Color(0xbfe4ff);
    scene.fog = new T.Fog(0xbfe4ff, 460, 1400);

    var camera = new T.PerspectiveCamera(34, 1.6, 1, 3000);
    MV.camera = camera;

    // 마을은 설계 단위 그대로 짓고 이 그룹 하나로 클로드 축척(×1.5)에 맞춰 그린다.
    MV.root = new T.Group();
    MV.root.scale.setScalar(MV.S);
    scene.add(MV.root);
    // 로봇은 모델 크기를 그대로 두어야 해서 배율 없는 그룹에 따로 산다.
    MV.actors = new T.Group();
    scene.add(MV.actors);
    // 먼 들판·강·다리도 같은 배율로(아니면 마을 안으로 들어온다).
    MV.far = new T.Group();
    MV.far.scale.setScalar(MV.S);
    scene.add(MV.far);

    // ---- 하늘 그라디언트 (v5.9.11 — 지평선의 맑은 하늘 → 얇은 청록 성층권 띠 → 짙은 남청 → 천정의 검은 우주 #02040a)
    (function sky() {
      var c = document.createElement('canvas');
      c.width = 8; c.height = 512;
      var g = c.getContext('2d');
      var gr = g.createLinearGradient(0, 0, 0, 512);
      // 지평선(캔버스 y=0.5) 색을 **안개색(0xbfe4ff)과 똑같이** 맞춘다(v4.1.1).
      // 캔버스 위쪽(0) = 천정(고도 90°), 0.5 = 지평선(0°), 아래(1) = 땅 밑.
      // v5.9.11 — 천정(고도 60°+)은 순수 검정 우주 #02040a, 고도 20~30° 부터 짙은 남청으로 내려가고
      //  지평선 언저리(고도 0~12°)는 예전처럼 맑고 밝은 하늘빛 그대로 — 지상의 일상 시점 분위기는 변하지 않는다.
      gr.addColorStop(0.000, '#02040a');
      gr.addColorStop(0.165, '#02040a');   // 고도 60° — 순수 검정 우주
      gr.addColorStop(0.200, '#02050f');
      gr.addColorStop(0.235, '#030d2b');
      gr.addColorStop(0.290, '#071f55');
      gr.addColorStop(0.340, '#0d3b88');   // 고도 29° — 짙은 남청
      gr.addColorStop(0.375, '#1860be');
      gr.addColorStop(0.410, '#2a86dc');   // 고도 16°
      gr.addColorStop(0.428, '#63c9fa');   // 얇고 선명한 청록 성층권 띠
      gr.addColorStop(0.442, '#49a5ef');
      gr.addColorStop(0.458, '#7ac2f6');
      gr.addColorStop(0.478, '#aad9fc');
      gr.addColorStop(0.492, '#bfe4ff');   // ← 안개색과 같은 지점(지평선)
      gr.addColorStop(0.500, '#c6e8ff');   // 따뜻한 지평선 빛
      gr.addColorStop(0.560, '#c9e7fb');
      gr.addColorStop(1.000, '#bfe4ff');
      g.fillStyle = gr; g.fillRect(0, 0, 8, 512);
      var tex = new T.CanvasTexture(c);
      if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      else if (T.sRGBEncoding !== undefined) tex.encoding = T.sRGBEncoding;
      // v5.9.12 — 1,800m 궤도용 하늘: 고도 10° 위는 순수 검정 우주, 지평선 바로 위에 얇은 청록 성층권 곡선,
      //  지평선 아래는 짙은 남색 지구 어둠 — 거주지가 검정 별밤 위에 떠 보이고 아래로 지구가 굽어 보인다.
      var skyTexSpace = null;
      try {
        var c2 = document.createElement('canvas'); c2.width = 8; c2.height = 512;
        var g2 = c2.getContext('2d');
        var gr2 = g2.createLinearGradient(0, 0, 0, 512);
        gr2.addColorStop(0.000, '#02040a');
        gr2.addColorStop(0.445, '#02040a');   // 고도 10° — 순수 검정 우주
        gr2.addColorStop(0.460, '#030b20');
        gr2.addColorStop(0.472, '#0a2a6a');
        gr2.addColorStop(0.481, '#1d66c4');
        gr2.addColorStop(0.487, '#63c9fa');   // 얇은 청록 성층권 곡선 (고도 ~2.3°)
        gr2.addColorStop(0.493, '#aad9fc');
        gr2.addColorStop(0.500, '#c6e8ff');   // 지평선
        gr2.addColorStop(0.508, '#3f79c2');
        gr2.addColorStop(0.555, '#0d2450');
        gr2.addColorStop(1.000, '#050a18');
        g2.fillStyle = gr2; g2.fillRect(0, 0, 8, 512);
        skyTexSpace = new T.CanvasTexture(c2);
        if (T.SRGBColorSpace) skyTexSpace.colorSpace = T.SRGBColorSpace;
        else if (T.sRGBEncoding !== undefined) skyTexSpace.encoding = T.sRGBEncoding;
      } catch (e) { skyTexSpace = null; }
      MV.skyTexSpace = skyTexSpace;
      MV._skyHigh = false;
      MV.setSkyMode = function (high) {
        if (!MV.dome || !MV.skyTexSpace || MV._skyHigh === !!high) return;
        MV._skyHigh = !!high;
        MV.dome.material.map = high ? MV.skyTexSpace : MV.skyTex;
        MV.dome.material.needsUpdate = true;
      };
      var dome = new T.Mesh(new T.SphereGeometry(3200, 32, 24),   // v5.9.12 — 2,600 → 3,200m (1,800m 궤도에서도 하늘 그라디언트 시원하게)
        new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, depthWrite: false, depthTest: false }));
      dome.renderOrder = -10;   // v5.9.11 — 배경은 항상 가장 먼저(별·지형은 그 위에)
      scene.add(dome);
      MV.dome = dome;
      MV.skyTex = tex;
    })();

    // ---- v5.9.11 🌌 검정 우주 하늘의 별무리 — 위쪽 하늘(고도 22°+)에만 박아 지평선은 맑은 하늘로 남긴다
    (function skyStars() {
      var grp = new T.Group(); grp.renderOrder = -5;
      var groups = [], seed = 20261229;
      function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      var layers = [
        { n: 820, size: 1.6, el0: 0.36, base: .90, ph: 0.0 },
        { n: 380, size: 2.6, el0: 0.44, base: .99, ph: 2.1 }
      ];
      layers.forEach(function (L, li) {
        var pos = new Float32Array(L.n * 3), col = new Float32Array(L.n * 3);
        for (var i = 0; i < L.n; i++) {
          var az = rnd() * Math.PI * 2;
          var el = L.el0 + Math.pow(rnd(), 0.72) * (Math.PI / 2 - L.el0);
          var r = 3060;   // v5.9.12 — 하늘 돔(3,200) 안쪽 — 1,800m 고도에서도 별이 또렷하게
          pos[i * 3] = Math.cos(el) * Math.sin(az) * r;
          pos[i * 3 + 1] = Math.sin(el) * r;
          pos[i * 3 + 2] = Math.cos(el) * Math.cos(az) * r;
          // 지평선 쪽 별은 어둡게(푸른 하늘에 묻히게), 천정 쪽은 또렷하고 밝게
          var b = 0.30 + 0.70 * Math.min(1, Math.max(0, (el - L.el0) / 0.5));
          var t = rnd();
          var tr = t < .18 ? 0.84 : (t < .30 ? 1.0 : 0.94), tg = t < .18 ? 0.90 : (t < .30 ? 0.96 : 0.95), tb = t < .18 ? 1.0 : (t < .30 ? 0.92 : 0.84);
          col[i * 3] = b * tr; col[i * 3 + 1] = b * tg; col[i * 3 + 2] = b * tb;
        }
        var geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        var mat = new T.PointsMaterial({ size: L.size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: L.base, depthWrite: false, fog: false });
        var pts = new T.Points(geo, mat);
        pts.renderOrder = -5; pts.frustumCulled = false;
        grp.add(pts);
        groups.push({ mat: mat, base: L.base, ph: L.ph });
      });
      scene.add(grp);
      MV.skyStars = { group: grp, groups: groups };
    })();

    // ---- 조명 — v1.4.2 의 따뜻하고 진한 조도 그대로(하늘빛 0.5 · 해 1.0 · 찬 반사 0.26 · 따뜻한 반사 0.2)
    // v3.x 는 하늘빛 0.26 · 반사 0.06 이라 그늘·재질이 회색으로 빠졌다.
    var hemi = new T.HemisphereLight(0xfff1d8, 0x6d5a4c, 0.5);
    scene.add(hemi);
    MV.hemi = hemi;
    MV.fill = null;
    var key = new T.DirectionalLight(0xfff4de, 1.0);
    key.position.set(170, 285, 150);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    // 그림자 카메라는 **카메라가 보는 곳을 따라간다**(pet3d.js updateSunShadow).
    // 마을이 300m 로 커져 ±230 한 장으로는 22cm/텍셀이라 그림자가 거의 안 보였다.
    // ±42(84m) 상자면 4cm/텍셀 — 발밑 그림자가 또렷해진다.
    key.shadow.camera.left = -48;
    key.shadow.camera.right = 48;
    key.shadow.camera.top = 48;
    key.shadow.camera.bottom = -48;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 520;
    // v5.9.11 — 그림자 상자는 카메라 거리에 맞춰 ±48m ↔ ±220m 로 자동 확대된다(pet3d.js updateSunShadow).
    // v4.2.1 — 카메라가 620m 까지 물러나(호수 건너 보기) 넓은 바닥이 비스듬히 보일 때
    //  그림자 자체가 줄무늬로 비치던 것(shadow acne)을 막는다. 가까운 화면의 그림자는 그대로.
    key.shadow.bias = -0.00055;
    key.shadow.normalBias = 0.08;
    key.shadow.radius = 1.6;
    key.target.position.set(-9, 0, 0);
    scene.add(key.target);
    scene.add(key);
    MV.sun = key;

    var fill = new T.DirectionalLight(0xbdd2ff, 0.26);
    fill.position.set(-160, 120, -110);
    scene.add(fill);
    MV.fill = fill;
    var warm = new T.DirectionalLight(0xffc07a, 0.2);
    warm.position.set(-60, 80, -200);
    scene.add(warm);
    MV.warm = warm;
    // ---- v5.9.11 🌌 별 반짝임 — 하늘 별무리 3층의 불투명도를 서로 다른 위상으로 살랑살랑
    MV.twinkleStars = function (t) {
      var s = MV.skyStars;
      if (!s) return;
      for (var i = 0; i < s.groups.length; i++) {
        var g = s.groups[i];
        g.mat.opacity = g.base * (0.78 + 0.22 * Math.sin(t * 2.1 + g.ph));
      }
    };

    var amb = new T.AmbientLight(0xfff3df, 0.0);
    scene.add(amb);

    buildTerrain();
    buildNature();
    return MV;
  };

  // ---------------------------------------------------------------- 대지
  // v4.2.0 — 놀이공원을 4배로 넓히며 대지를 북쪽으로 늘렸다(layout.rs GROUND_Z 와 같은 값).
  var GROUND = MV.GROUND = { X0: -118, X1: 216, Z: 128, R: 16 };
  MV.groundY = 0;

  // ---------------------------------------------------------------- 물 (v4.2.1)
  // 호수·강·다리 자리 — 나무를 심을 때 여기를 피한다. 예전에는 둘레 숲의 나무가 강·호수
  // **물 위에** 서 있었다(사용자 스크린샷). 좌표는 아래 buildLake / buildNature / distantForest 가
  // 실제로 그리는 값과 같아야 한다.
  MV.WATER = {
    lake: { x: 10, z: -270, rx: 150, rz: 90 },
    // v5.9.2 — 하류 거대 호수. 서쪽 강(굽은 본강) 끝(−850,580) 어귀 밖, 둥근 언덕들 사이의 들판.
    bigLake: { x: -1750, z: 1470, rx: 1020, rz: 900 },
    lines: [
      {a:[-128,-220],b:[-135,-70],half:20},
      {a:[-135,-70],b:[-142,20],half:20},
      {a:[-142,20],b:[-172,106],half:22},
      {a:[-172,106],b:[-238,220],half:22}
    ],
    bridges: [
      { x: -129, z: -188, halfW: 22, halfD: 2.5, rot: 0.02 }   // 서쪽 강을 가로지르는 다리
    ]
  };

  /** v5.9.2 — 큰 호수의 유기적인 물가 흔들림과 정규화 거리(<1 이면 물속). buildBigLake 의 물가 고리와 같은 식. */
  MV.bigLakeWobble = function (a) {
    return 1 + Math.sin(a * 3 + 0.45) * 0.075 + Math.sin(a * 5 + 1.7) * 0.05 + Math.sin(a * 2 + 2.6) * 0.045 + Math.sin(a * 7 + 0.9) * 0.022;
  };
  MV.bigLakeD = function (x, z) {
    var L = MV.WATER.bigLake;
    if (!L) return 9;
    var dx = x - L.x, dz = z - L.z;
    var a = Math.atan2(dz / L.rz, dx / L.rx);
    var k = MV.bigLakeWobble(a);
    var nx = dx / (L.rx * k), nz = dz / (L.rz * k);
    return Math.sqrt(nx * nx + nz * nz);
  };

  // v5.9.2 — 큰 호수 수면 높이. 멀리서(2~6km) 넓은 들판(지면 −0.06)과 겹쳐 보이지 않도록
  //  기본 강(0.09)보다 조금 높게 얹는다 — 아주 먼 거리에서도 깊이 정밀도 부족으로 깜빡이지 않는다.
  MV.bigLakeY = 0.42;

  /** (x,z) 가 물(또는 다리) 위인가 — m 만큼 여유를 두고 넓혀 본다. */
  MV.inWater = function (x, z, m) {
    m = m || 0;
    var W = MV.WATER;
    var L = W.lake;
    var ex = (x - L.x) / (L.rx + m), ez = (z - L.z) / (L.rz + m);
    if (ex * ex + ez * ez <= 1.29) return true;
    var B = W.bigLake;
    if (B && MV.bigLakeD(x, z) <= 1 + m / Math.min(B.rx, B.rz)) return true;
    for (var i = 0; i < W.lines.length; i++) {
      var r = W.lines[i];
      var dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1];
      var L2 = dx * dx + dz * dz || 1;
      var t = ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / L2;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var px = r.a[0] + dx * t, pz = r.a[1] + dz * t;
      if (Math.hypot(x - px, z - pz) <= r.half + 1.4 + m) return true;
    }
    for (var b = 0; b < W.bridges.length; b++) {
      var g = W.bridges[b];
      var c = Math.cos(-g.rot), s = Math.sin(-g.rot);
      var rx = (x - g.x) * c - (z - g.z) * s;
      var rz = (x - g.x) * s + (z - g.z) * c;
      if (Math.abs(rx) <= g.halfW + m && Math.abs(rz) <= g.halfD + m) return true;
    }
    return false;
  };

  function roundedRectShape(x0, x1, z0, z1, r) {
    var s = new T.Shape();
    var x = x0, y = z0, w = x1 - x0, h = z1 - z0;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  MV.roundedRectPoints = function (x0, x1, z0, z1, r, step) {
    step = step || 3;
    var pts = [];
    var corners = [
      [x1 - r, z0 + r, -Math.PI / 2, 0],
      [x1 - r, z1 - r, 0, Math.PI / 2],
      [x0 + r, z1 - r, Math.PI / 2, Math.PI],
      [x0 + r, z0 + r, Math.PI, Math.PI * 1.5]
    ];
    for (var c = 0; c < 4; c++) {
      var cc = corners[c];
      var n = Math.max(2, Math.round((Math.PI / 2 * r) / step));
      for (var k = 0; k <= n; k++) {
        var a = cc[2] + (cc[3] - cc[2]) * (k / n);
        pts.push([cc[0] + Math.cos(a) * r, cc[1] + Math.sin(a) * r]);
      }
    }
    return pts;
  };

  function grassTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 512;
    var g = c.getContext('2d');
    g.fillStyle = '#7cbc4e'; g.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 5200; i++) {
      var x = Math.random() * 512, y = Math.random() * 512;
      var r = 0.8 + Math.random() * 3.4;
      var t = Math.random();
      g.fillStyle = t < 0.42 ? 'rgba(104,168,74,0.55)' : (t < 0.78 ? 'rgba(154,204,108,0.48)' : 'rgba(196,222,138,0.38)');
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(7, 5.8);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    else if (T.sRGBEncoding !== undefined) tex.encoding = T.sRGBEncoding;
    return tex;
  }

  function buildTerrain() {
    var G = GROUND;
    // 바깥 들판 — 마을 밖 어디까지 걸어가도 바닥이 밋밋한 단색으로 보이지 않게 잔디 결을 크게 깔아 둔다.
    // v5.8.1 — 카메라가 훨씬 멀리(4,200m)까지 물러나므로 들판을 16km 사각형으로 넓혀 끝이 보이지 않게 한다.
    //  세 도시+외곽 철도의 중심 (500, 180) 에 맞춰 깐다.
    var outer = new T.Mesh(new T.PlaneGeometry(16000, 16000),
      MV.mat(0x7fb857, { rough: 1, polyOffset: [6, 6] }));    // v5.9.12 — 바닥층 중 가장 아래 — 양수 offset 으로 항상 뒤로(대지 판·도로가 위)
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(500, -0.06, 180);
    outer.receiveShadow = true;
    try {
      var otex = grassTexture();
      otex.repeat.set(1292, 1292);
      outer.material = new T.MeshStandardMaterial({ color: 0xd8f0b8, map: otex, roughness: 1, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 });
    } catch (e) {}
    MV.root.add(outer);

    // 대지 흙 테두리
    var rimPts = MV.roundedRectPoints(G.X0 - 2.4, G.X1 + 2.4, -G.Z - 2.4, G.Z + 2.4, G.R + 2.4, 2.4);
    MV.ribbon(MV.root, rimPts, 2.6, 0.004, 0xdcc79a, { closed: true, rough: 1 });

    // 대지 잔디
    var shape = roundedRectShape(G.X0, G.X1, -G.Z, G.Z, G.R);
    var geo = new T.ShapeGeometry(shape, 12);
    var gtex = grassTexture();
    var plate = new T.Mesh(geo, new T.MeshStandardMaterial({
      color: 0xffffff, map: gtex, roughness: 0.98, metalness: 0.0
    }));
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 0.01;
    plate.receiveShadow = true;
    MV.root.add(plate);

    // Keep the grass variation in the texture, without nearly coplanar decals.
    // 공원 잔디(조금 더 진한 초록) — v3.4 부터 **타원**(반축 39.2×0.78 · 22×0.78), 가운데 (22, 1.5)
    var lawn = new T.Mesh(new T.CircleGeometry(1, 128), MV.mat(0x74bb4f, { rough: 0.98 }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.scale.set(MV.HOUSE_RX * MV.PARK_K, MV.HOUSE_RZ * MV.PARK_K, 1);
    lawn.position.set(MV.VILLAGE_CX, 0.013, MV.VILLAGE_CZ);
    lawn.receiveShadow = true;
    MV.root.add(lawn);
    var lawnEdge = new T.Mesh(new T.TorusGeometry(1, 0.003, 5, 96), MV.mat(0x74ae5c, { rough: 0.98 }));
    lawnEdge.rotation.x = Math.PI / 2;
    lawnEdge.scale.set(MV.HOUSE_RX * MV.PARK_K, MV.HOUSE_RZ * MV.PARK_K, 1);
    lawnEdge.position.set(MV.VILLAGE_CX, 0.0155, MV.VILLAGE_CZ);
    MV.root.add(lawnEdge);
  }

  // ---------------------------------------------------------------- 강·산·호수·구름
  function waterLine(control, width, o) {
    o = o || {};
    var parent = MV.root;
    var curve = new T.CatmullRomCurve3(control.map(function(p){return new T.Vector3(p[0],0,p[1]);}));
    var pts = curve.getPoints(control.length*16).map(function(p){return [p.x,p.z];});
    var half = width / 2;

    // v5.9.2 — 강이 **큰 호수**(하류) 안에서 시작하면, 호수 물가 안쪽 12m 부터 물속(0.022)에
    //  잠겨 있다가 물가를 지나 10m 에 걸쳐 수면(0.09) 위로 매끄럽게 올라온다. 물가 물결과
    //  겹쳐 강-호수 경계가 끊겨 보이지 않는다. (v5.8.1 의 윤슬호 어귀 합류와 같은 방식)
    var headTrim = 0, headExit = -1, headBlendEnd = -1;
    if (o.fromBigLake) {
      for (var h0 = 0; h0 < pts.length; h0++) { if (MV.bigLakeD(pts[h0][0], pts[h0][1]) > 0.985) { headExit = h0; break; } }
      if (headExit < 0) headExit = 0;
      var accH = 0; headTrim = headExit;
      for (var h1 = headExit; h1 > 0; h1--) {
        accH += Math.hypot(pts[h1][0] - pts[h1 - 1][0], pts[h1][1] - pts[h1 - 1][1]);
        headTrim = h1 - 1;
        if (accH >= 12) break;
      }
      var accH2 = 0; headBlendEnd = headExit;
      for (var h2 = headExit; h2 < pts.length - 1; h2++) {
        accH2 += Math.hypot(pts[h2 + 1][0] - pts[h2][0], pts[h2 + 1][1] - pts[h2][1]);
        headBlendEnd = h2 + 1;
        if (accH2 >= 10) break;
      }
    }

    // v5.8.1 — 강 어귀(끝 쪽)가 윤슬호로 자연스럽게 합류한다.
    //  예전에는 서쪽 강 리본(높이 0.09)이 호수 수면(0.05) **위로** 50m 넘게 겹쳐 들어와
    //  네모난 절단면이 호수 위에 그대로 보였다. 이제 호수 물가(타원 0.985) 안으로 들어가면
    //  강 수면을 호수 수면 아래(0.022)로 매끄럽게 가라앉히며 폭도 줄여, 호수의 물결 수면이
    //  강 어귀를 덮어 경계가 자연스럽게 이어진다.
    var lake = o.intoLake || null;
    var enter = -1, lakeEnd = pts.length - 1;
    if (lake) {
      var lrx = lake.rx, lrz = lake.rz, lsc = o.lakeScale || 0.985;
      // 호수 물가 고리는 buildLake 의 흔들림(wob)과 안쪽 0.987 축소만큼 울퉁불퉁하므로 같은 식으로 잰다.
      var lakeD2 = function (x, z) {
        var dx = x - lake.x, dz = z - lake.z;
        var a0 = Math.atan2(dz / lrz, dx / lrx);
        var wob = 1 + Math.sin(a0 * 3 + 0.7) * 0.05 + Math.sin(a0 * 5 + 2.1) * 0.03;
        var k = wob * lsc;
        var nx = dx / (lrx * k), nz = dz / (lrz * k);
        return Math.sqrt(nx * nx + nz * nz);
      };
      for (var i = 0; i < pts.length; i++) { if (lakeD2(pts[i][0], pts[i][1]) < 1) { enter = i; break; } }
      if (enter > 1) {
        // 어귀에서 호수 안쪽으로 약 10m — 그 구간에서 수면을 호수 밑으로 가라앉히고 폭을 조금 줄인다.
        //  (길게 끌면 강 수면이 호수 위에 밝은 혀처럼 보인다 → 호수 물결 수면(0.05) 아래로 빨리 잠근다.)
        var acc = 0, end = pts.length - 1, blend = 10;
        for (var j = enter; j < pts.length - 1; j++) {
          acc += Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
          if (acc >= blend) { end = j + 1; break; }
        }
        lakeEnd = end;
      } else enter = -1;
    }

    pts = pts.slice(headTrim, lakeEnd + 1);
    var N = pts.length, denom = Math.max(1, N - 1);
    var uHeadExit = (headExit > 0) ? Math.max(0, headExit - headTrim) / denom : -1;
    var uHeadEnd = (headExit > 0) ? Math.max(0, headBlendEnd - headTrim) / denom : -1;
    var uTailEnter = (enter > 1) ? Math.max(0, enter - headTrim) / denom : 2;
    // sinkAt(t) 0..1 — 1 이면 호수 수면 아래(0.022·0.78폭), 0 이면 보통 강 수면(0.09)
    var sinkAt = function (t) {
      var s1 = 0, s2 = 0;
      if (uHeadExit >= 0) {
        if (t <= uHeadExit) s1 = 1;
        else if (t < uHeadEnd) {
          var k1 = (t - uHeadExit) / Math.max(1e-6, uHeadEnd - uHeadExit);
          s1 = 1 - k1 * k1 * (3 - 2 * k1);
        }
      }
      if (uTailEnter <= 1 && t > uTailEnter) {
        var k2 = Math.min(1, (t - uTailEnter) / Math.max(1e-6, 1 - uTailEnter));
        s2 = k2 * k2 * (3 - 2 * k2);
      }
      return Math.max(s1, s2);
    };
    var wfn = function (t) { return half * (1 - 0.22 * sinkAt(t)); };
    // 높이 — 보통 강 수면 0.09.  v5.9.2: 큰 호수 쪽 머리는 호수 수면 바로 아래(0.37)에서 시작해
    //  t=0.45 쯤 보통 수면으로 내려오고, 지평선까지 이어지는 상류 강(riseTo)은 먼 끝에서 조금씩 높아진다.
    //  (아주 먼 거리에서 들판과 겹쳐 깜빡이는 것을 막는 높이 — 눈으로는 구분되지 않는다)
    var headSinkY = (MV.bigLakeY || 0.05) - 0.05;
    var yAt = function (t) {
      var y = 0.09;
      if (o.fromBigLake && uHeadExit >= 0) {
        var kh = Math.min(1, Math.max(0, (t - uHeadExit) / Math.max(1e-6, 0.45 - uHeadExit)));
        var sh = kh * kh * (3 - 2 * kh);
        y = headSinkY - (headSinkY - 0.09) * sh;
      } else if (o.riseTo) {
        var t0 = o.riseFrom || 0;
        var kr = Math.min(1, Math.max(0, (t - t0) / Math.max(1e-6, 1 - t0)));
        var sr = kr * kr * (3 - 2 * kr);
        y = 0.09 + (o.riseTo - 0.09) * sr;
      }
      return y;
    };
    var yfn = function (t) {
      var y = yAt(t), s1 = 0, s2 = 0;
      if (uHeadExit >= 0 && t <= uHeadEnd) {
        s1 = (t <= uHeadExit) ? 1 : 1 - (function () { var kk = (t - uHeadExit) / Math.max(1e-6, uHeadEnd - uHeadExit); return kk * kk * (3 - 2 * kk); })();
        y = y + (headSinkY - y) * s1;
      }
      if (uTailEnter <= 1 && t > uTailEnter) {
        var k2 = Math.min(1, (t - uTailEnter) / Math.max(1e-6, 1 - uTailEnter));
        s2 = k2 * k2 * (3 - 2 * k2);
        y = y + (0.022 - y) * s2;
      }
      return y;
    };
    var water = MV.ribbon(parent, pts, wfn, yfn, 0x5fb2d4, { rough: 0.55, metal: 0.06 });
    water.material.transparent = true;
    water.material.opacity = 0.96;
    // 둑 — 큰 호수 물가에서 윤슬호 물가까지 (호수 안쪽 구간은 호수 물가 모래가 대신한다)
    var bankA = (headExit > 0) ? Math.max(0, headExit - headTrim) : 0;
    var bankB = (enter > 1) ? Math.min(N - 1, Math.max(bankA, enter - headTrim)) : N - 1;
    var bankN = Math.max(1, bankB - bankA);
    var bankY = function (ts) {
      var t = (bankA + ts * bankN) / denom;
      return Math.max(0.012, yAt(t) - 0.078);
    };
    MV.ribbon(parent, pts.slice(bankA, bankB + 1), half + 1.4, bankY, 0xdccd96, { rough: 1 });
    // 물길 등록 — 나무·밭이 물 위에 서지 않게, 언덕 배치 보호점으로도 쓰인다.
    for (var i2 = bankA + 1; i2 <= bankB; i2++) MV.WATER.lines.push({a:pts[i2 - 1], b:pts[i2], half:half});
    return pts;
  }

  /**
   * 호수 — 마을 북서쪽 들판. v4.1.0 까지 호수는 코드에 아예 없었다(사용자 제보 "호수가 없네").
   *
   * 모래 물가 → 얕은 물 → 넓은 수면 순으로 겹쳐 깔고, 수면에는 물결 캔버스 텍스처를 흘린다
   * (`MV.lakeTex` — pet3d.js frame 이 offset 을 조금씩 밀어 반짝이게 한다). 섬 하나와
   * 나룻배·부두를 두어 크기 감을 준다. 수면 메시만 굽지 않고 따로 둔다(텍스처를 움직여야 해서).
   */
  function buildLake(cx, cz, rx, rz) {
    var N = 160, ring = [];
    for (var i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2;
      // 물가를 조금씩 흔든다 — 완전한 타원은 인공적으로 보인다.
      var wob = 1 + Math.sin(a * 3 + 0.7) * 0.05 + Math.sin(a * 5 + 2.1) * 0.03;
      ring.push([cx + Math.cos(a) * rx * wob, cz + Math.sin(a) * rz * wob]);
    }
    MV.shore = ring;
    MV.ribbon(MV.far, ring, 6.5, 0.027, 0xdccb98, { closed: true, rough: 1 });       // 모래 물가
    MV.ribbon(MV.far, ring, 4.0, 0.034, 0xa6e0ee, { closed: true, rough: 0.4 });  // 얕은 물

    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g2 = c.getContext('2d');
    g2.fillStyle = '#5fb6dc'; g2.fillRect(0, 0, 256, 256);
    for (var k = 0; k < 240; k++) {
      var x = Math.random() * 256, y = Math.random() * 256, w = 5 + Math.random() * 20;
      g2.strokeStyle = 'rgba(255,255,255,' + (0.05 + Math.random() * 0.15).toFixed(3) + ')';
      g2.lineWidth = 0.8 + Math.random() * 1.6;
      g2.beginPath(); g2.moveTo(x, y); g2.lineTo(x + w, y + 0.7); g2.stroke();
    }
    for (var k2 = 0; k2 < 40; k2++) {
      var x2 = Math.random() * 256, y2 = Math.random() * 256;
      g2.fillStyle = 'rgba(255,255,255,' + (0.16 + Math.random() * 0.3).toFixed(3) + ')';
      g2.beginPath(); g2.arc(x2, y2, 0.8 + Math.random() * 1.4, 0, 6.2832); g2.fill();
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(5, 3.2);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    MV.lakeTex = tex;
    // One outline for the deep pool and the two shallows.
    var bed = new T.ShapeGeometry(new T.Shape(ring.map(function(p) {
      return new T.Vector2((p[0]-cx)*0.987,(cz-p[1])*0.987);
    })));
    var uv=bed.attributes.uv;
    for(var q=0;q<uv.count;q++) uv.setXY(q,uv.getX(q)/(2*rx)+0.5,uv.getY(q)/(2*rz)+0.5);
    var water = new T.Mesh(bed, new T.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.58, metalness: 0.04,
      transparent: true, opacity: 0.97
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, 0.05, cz);

    MV.scene.add(water);
    MV.lake = water;

    // 섬 하나 — 모래 둔덕 + 나무
    var icx = cx + rx * 0.3, icz = cz - rz * 0.16;
    var island = new T.Mesh(new T.CircleGeometry(1, 26), MV.mat(0xe4d5a4, { rough: 1 }));
    island.rotation.x = -Math.PI / 2;
    island.position.set(icx, 0.075, icz);
    island.scale.set(rx * 0.15, rz * 0.2, 1);
    MV.far.add(island);
    farTree(icx - rx * 0.03, icz, 2.6, 0x5f9f57, true);
    farTree(icx + rx * 0.05, icz - rz * 0.06, 2.0, 0x6aa85e, true);

    // 부두 — 물가에서 호수로
    var dockX = ring[54][0], dockZ = ring[54][1];
    var dock = MV.group(MV.far, dockX, 0, dockZ, 0.4);
    MV.box(dock, 2.0, 0.14, 16, null, 0, 0.28, -3, { material: MV.mat(0xb98f5e, { rough: 0.9 }) });
    for (var d = 0; d < 5; d++) {
      MV.box(dock, 0.3, 1.1, 0.3, null, -0.85, 0.55, 3.6 - d * 3.4, { material: MV.mat(0x8d6a44, { rough: 0.9 }) });
      MV.box(dock, 0.3, 1.1, 0.3, null, 0.85, 0.55, 3.6 - d * 3.4, { material: MV.mat(0x8d6a44, { rough: 0.9 }) });
    }
    // 나룻배 한 척
    var boat = MV.group(MV.far, dockX + 3.2, 0.1, dockZ - 8.5, 0.9);
    MV.box(boat, 1.1, 0.42, 3.0, null, 0, 0.2, 0, { material: MV.mat(0xf2e6cc, { rough: 0.85 }) });
    MV.box(boat, 0.9, 0.2, 2.2, null, 0, 0.42, 0, { material: MV.mat(0x8d6a44, { rough: 0.9 }) });
    return water;
  }

  // ---------------------------------------------------------------- v5.9.2 큰 호수(하류) · 섬 · 등대 · 돛단배
  /**
   * 하류 거대 호수 — 서쪽 강(굽은 본강)이 끝나는 곳(−850,580) 어귀 밖 들판에 펼쳐진다.
   *  · 모래 물가 → 얕은 청록 → 청록 물결 수면(MV.bigLakeTex 는 pet3d frame 이 천천히 흐르게 민다)
   *  · 2안 랜드마크: 소나무 숲 섬 · 빨강/흰 줄무늬 등대 · 흰 돛단배 2척(호수 위를 천천히 떠돈다)
   *  · 물가는 유기적인 타원(MV.bigLakeWobble). 언덕 배치는 이 물가를 피해 둘러선다(buildHills).
   */
  function buildBigLake() {
    var L = MV.WATER.bigLake;
    var N = 192, ring = [];
    for (var i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2;
      var wob = MV.bigLakeWobble(a);
      ring.push([L.x + Math.cos(a) * L.rx * wob, L.z + Math.sin(a) * L.rz * wob]);
    }
    MV.bigLakeShore = ring;
    var LY = MV.bigLakeY;
    MV.ribbon(MV.far, ring, 9.0, LY - 0.042, 0xdccb98, { closed: true, rough: 1 });   // 모래 물가
    MV.ribbon(MV.far, ring, 5.0, LY - 0.022, 0x93e6e2, { closed: true, rough: 0.4 }); // 얕은 물(옅은 청록)

    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g2 = c.getContext('2d');
    g2.fillStyle = '#40c6c2'; g2.fillRect(0, 0, 256, 256);
    for (var k = 0; k < 260; k++) {
      var x = Math.random() * 256, y = Math.random() * 256, w = 5 + Math.random() * 22;
      g2.strokeStyle = 'rgba(255,255,255,' + (0.05 + Math.random() * 0.16).toFixed(3) + ')';
      g2.lineWidth = 0.8 + Math.random() * 1.6;
      g2.beginPath(); g2.moveTo(x, y); g2.lineTo(x + w, y + 0.7); g2.stroke();
    }
    for (var k2 = 0; k2 < 46; k2++) {
      var x2 = Math.random() * 256, y2 = Math.random() * 256;
      g2.fillStyle = 'rgba(255,255,255,' + (0.16 + Math.random() * 0.3).toFixed(3) + ')';
      g2.beginPath(); g2.arc(x2, y2, 0.8 + Math.random() * 1.5, 0, 6.2832); g2.fill();
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(11, 9);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    MV.bigLakeTex = tex;

    var bed = new T.ShapeGeometry(new T.Shape(ring.map(function (p) {
      return new T.Vector2((p[0] - L.x) * 0.987, (L.z - p[1]) * 0.987);
    })));
    var uv = bed.attributes.uv;
    for (var q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) / (2 * L.rx) + 0.5, uv.getY(q) / (2 * L.rz) + 0.5);
    var water = new T.Mesh(bed, new T.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.52, metalness: 0.05,
      transparent: true, opacity: 0.97
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(L.x, LY, L.z);
    water.name = 'bigLake';
    MV.scene.add(water);
    MV.bigLake = water;

    buildBigLakeIsland();
    buildBigLakeBoats();
    return water;
  }

  /** 섬 둔덕 높이(로컬 좌표) — 소나무·등대가 둔덕 위에 자연스럽게 얹히게. */
  function bigIslandH(lx, lz) {
    var I = MV.bigLakeIsland;
    var q = Math.hypot(lx / (I.rx * 0.74), lz / (I.rz * 0.74));
    return Math.max(0.09, 5.6 * Math.max(0, 1 - q * q));
  }

  function buildBigLakeIsland() {
    var L = MV.WATER.bigLake;
    var ix = L.x + L.rx * 0.10, iz = L.z + L.rz * 0.60;      // 호수 남쪽 가운데쯤
    var RX = 122, RZ = 98;
    MV.bigLakeIsland = { x: ix, z: iz, rx: RX, rz: RZ };
    // 물 수면(0.42)보다 섬 둑을 0.1 정도 올려 먼 거리에서도 깜빡이지 않게
    var g = MV.group(MV.far, ix, MV.bigLakeY + 0.05, iz, 0.2);
    // 모래 물가 → 잔디 → 완만한 숲 둔덕
    var sand = new T.Mesh(new T.CircleGeometry(1, 30), MV.mat(0xe7d7a2, { rough: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.y = 0.058; sand.scale.set(RX, RZ, 1);
    sand.castShadow = false; sand.receiveShadow = true; g.add(sand);
    var grass = new T.Mesh(new T.CircleGeometry(1, 30), MV.mat(0x5fbd4f, { rough: 1 }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = 0.085; grass.scale.set(RX * 0.84, RZ * 0.82, 1);
    grass.castShadow = false; grass.receiveShadow = true; g.add(grass);
    var mound = new T.Mesh(MV.sphGeo(1, 18, 10), MV.mat(0x57b24a, { rough: 1, flat: true }));
    mound.position.y = -1.0; mound.scale.set(RX * 0.62, 6.6, RZ * 0.62);
    mound.castShadow = false; mound.receiveShadow = true; g.add(mound);
    var mound2 = new T.Mesh(MV.sphGeo(1, 16, 8), MV.mat(0x68c358, { rough: 1, flat: true }));
    mound2.position.set(-RX * 0.16, -1.2, -RZ * 0.08); mound2.scale.set(RX * 0.40, 5.8, RZ * 0.40);
    mound2.castShadow = false; mound2.receiveShadow = true; g.add(mound2);

    // 소나무 숲 — 섬의 왼쪽 절반에 무리지어
    var pines = [
      [-0.40, 0.10, 1.25], [-0.30, -0.16, 1.55], [-0.20, 0.26, 1.40], [-0.12, 0.02, 1.70],
      [-0.46, 0.36, 1.10], [-0.30, 0.44, 1.32], [-0.04, 0.34, 1.18], [-0.56, -0.06, 1.08],
      [0.02, -0.30, 1.28], [-0.62, 0.24, 1.00], [-0.18, -0.40, 1.22], [0.14, 0.06, 1.05]
    ];
    var treCols = [0x1e5a3e, 0x2b7550, 0x3b9059];
    pines.forEach(function (p) {
      var px = p[0] * RX, pz = p[1] * RZ, s = p[2];
      var gy = bigIslandH(px, pz) - 0.3;
      MV.cyl(g, 0.6 * s, 0.82 * s, 4.4 * s, 0x7a5233, px, gy + 2.2 * s, pz, { seg: 6, rough: 1, shadow: false });
      for (var l = 0; l < 3; l++) {
        var rr = (3.6 - l * 0.78) * s, hh = (5.0 - l * 0.5) * s;
        MV.cone(g, rr, hh, treCols[l % 3], px, gy + (4.2 + l * 2.7) * s, pz, { seg: 7, rough: 1, shadow: false, flat: true });
      }
    });

    // 빨강·흰 줄무늬 등대 — 섬 오른쪽(물가 쪽)
    var lx = -RX * 0.32, lz = -RZ * 0.40;
    buildBigLakeLighthouse(g, lx, bigIslandH(lx, lz) - 0.4, lz);
  }

  function buildBigLakeLighthouse(parent, lx, ly, lz) {
    var g = MV.group(parent, lx, ly, lz, 0.25);
    g.scale.setScalar(1.25);
    g.name = 'bigLakeLighthouse';
    MV.bigLakeLighthouse = g;
    var white = 0xf7f4ec, red = 0xd9433a, dark = 0x37475c;
    MV.cyl(g, 6.4, 7.0, 2.0, 0xe6dfcc, 0, 1.0, 0, { seg: 14, rough: 1, shadow: false });
    // 빨강·흰 줄무늬 원뿔대 탑
    var bands = [[5.2, 4.7, 6.6, white], [4.7, 4.2, 5.8, red], [4.2, 3.8, 5.8, white], [3.8, 3.4, 5.6, red], [3.4, 3.1, 5.6, white]];
    var yy = 2.0;
    bands.forEach(function (b) {
      MV.cyl(g, b[0], b[1], b[2], b[3], 0, yy + b[2] / 2, 0, { seg: 14, rough: 0.85, shadow: false });
      yy += b[2];
    });
    // 전망 회랑(빨간 테) + 등명실(노란 불빛) + 빨간 지붕
    MV.cyl(g, 5.6, 5.2, 1.2, red, 0, yy + 0.6, 0, { seg: 14, rough: 0.8, shadow: false });
    var lampMat = new T.MeshStandardMaterial({ color: 0xfff3b8, emissive: 0xffe07a, emissiveIntensity: 0.95, roughness: 0.4 });
    var lamp = new T.Mesh(MV.cylGeo(2.9, 2.9, 5.2, 12), lampMat);
    lamp.position.set(0, yy + 1.2 + 2.6, 0); lamp.castShadow = false; lamp.receiveShadow = false; g.add(lamp);
    for (var c = 0; c < 4; c++) {
      var a = c * Math.PI / 2 + Math.PI / 4;
      MV.cyl(g, 0.4, 0.4, 5.4, dark, Math.cos(a) * 3.05, yy + 1.2 + 2.7, Math.sin(a) * 3.05, { seg: 6, shadow: false });
    }
    MV.cone(g, 4.3, 5.2, red, 0, yy + 1.2 + 5.2 + 2.6, 0, { seg: 14, shadow: false, flat: true });
    MV.sph(g, 0.85, 0xffd769, 0, yy + 1.2 + 5.2 + 5.5, 0, { shadow: false });
    MV.box(g, 2.2, 3.6, 0.6, dark, 0, 2.0 + 1.8, 5.1, { shadow: false });
    return g;
  }

  function buildBigLakeBoats() {
    var L = MV.WATER.bigLake;
    var sailMat = new T.MeshStandardMaterial({ color: 0xfdfdf6, emissive: 0x4d4d4d, emissiveIntensity: 1, side: T.DoubleSide, roughness: 0.82, metalness: 0 });
    var hullMat = MV.mat(0xf6f4ec, { rough: 0.6 });
    var woodMat = MV.mat(0xc9a26b, { rough: 0.8 });
    var mastMat = MV.mat(0xe9e3d2, { rough: 0.7 });
    function sailShape(pts) {
      var sh = new T.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      var m = new T.Mesh(new T.ShapeGeometry(sh), sailMat);
      m.castShadow = false; m.receiveShadow = false; m.userData.noMerge = true;
      return m;
    }
    function boat(cx, cz, rad, spd, ph, ell) {
      var g = new T.Group();
      g.scale.setScalar(1.75);
      g.position.set(cx, MV.bigLakeY, cz);
      MV.box(g, 9.4, 1.1, 2.9, null, 0, 0.62, 0, { material: hullMat, shadow: false });
      MV.cone(g, 1.45, 3.4, null, 5.9, 0.62, 0, { material: hullMat, rz: -Math.PI / 2, seg: 4, shadow: false });
      MV.box(g, 8.0, 0.22, 2.2, null, -0.2, 1.24, 0, { material: woodMat, shadow: false });
      MV.box(g, 2.2, 0.9, 1.5, null, -2.8, 1.75, 0, { material: hullMat, shadow: false });
      MV.cyl(g, 0.18, 0.22, 14.5, null, 0.6, 8.4, 0, { material: mastMat, seg: 6, shadow: false });
      var main = sailShape([[0, 0], [0, 11.0], [-5.6, 0]]);
      main.position.set(0.42, 2.5, 0); g.add(main);
      var jib = sailShape([[0, 0], [0, 8.8], [4.4, 0]]);
      jib.position.set(0.78, 2.3, 0); g.add(jib);
      g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.userData.noMerge = true; } });
      g.userData = { cx: cx, cz: cz, rad: rad, spd: spd, ph: ph, ell: ell || 1 };
      MV.far.add(g);                      // far 그룹 안이지만 noMerge 라 굽지 않고 따로 움직인다
      (MV.bigLakeBoats = MV.bigLakeBoats || []).push(g);
      return g;
    }
    // 호수 위를 천천히 떠도는 흰 돛단배 2척
    boat(L.x - L.rx * 0.08, L.z - L.rz * 0.34, 46, 0.018, 0.6, 0.72);
    boat(L.x + L.rx * 0.30, L.z + L.rz * 0.02, 38, 0.015, 3.3, 0.86);
  }

  // ---------------------------------------------------------------- v5.9.6 🦆 오리배 — 윤슬호(마을 호수) · 하류 거대 호수
  /**
   * 귀여운 저폴리 오리배 — 노란 몸통·주황 부리·흰 날개·좌석·줄무늬 캐노피.
   *  · 배 한 척을 통째로 정점 색으로 구워 **1 메시(1 draw call)** — castShadow=false, 재질 공유.
   *  · 배 앞머리는 +Z. pet3d.js stepFrame 이 경로(타원·8자)를 따라 옮기고 살짝 흔든다.
   *  · 윤슬호: 나무 낚시 부두 앞·소나무 섬과 물가 사이(사용자 빨간 동그라미 자리) 6척.
   *  · 하류 거대 호수: 소나무 섬 둘레·등대 앞 4척(돛단배 항로·물가와 겹침 0).
   */
  var duckWakeGeo = null;
  function makeDuckBoat() {
    var g = new T.Group();
    var YEL = 0xffd23f, YEL2 = 0xffe27a, ORG = 0xff8a2a, ORG2 = 0xef7a1a,
      CRM = 0xfff6e4, DARK = 0x2a2a33, PINK = 0xff9db0, WOOD = 0xb37a46;
    if (!duckWakeGeo) duckWakeGeo = new T.RingGeometry(2.05, 2.5, 24);
    // 물 위에 뜬 잔물결 고리(구워서 같은 메시에)
    var wake = new T.Mesh(duckWakeGeo, MV.mat(0xe2fafc, { rough: 0.85 }));
    wake.rotation.x = -Math.PI / 2; wake.position.y = 0.04; wake.castShadow = false; wake.receiveShadow = true;
    g.add(wake);
    // 선체 — 아래 그늘진 부분 + 노란 몸통(앞이 +Z)
    MV.rbox(g, 1.95, 0.34, 3.1, 0.18, 0xdba81e, 0, 0.10, -0.12, { shadow: false });
    MV.rbox(g, 2.32, 0.62, 3.55, 0.34, YEL, 0, 0.34, -0.12, { shadow: false });
    // 꼬리 — 살짝 치켜든 오리 꼬리
    MV.cone(g, 0.4, 0.78, YEL, 0, 0.72, -1.86, { seg: 6, rx: -0.85, shadow: false });
    // 목 + 둥근 머리
    MV.cyl(g, 0.32, 0.46, 0.85, YEL, 0, 0.95, 1.22, { seg: 10, rx: 0.22, shadow: false });
    MV.sph(g, 0.6, YEL, 0, 1.5, 1.42, { wseg: 12, hseg: 9, shadow: false });
    // 주황 부리(위·아래) · 검은 눈 · 볼
    var bk = MV.sph(g, 0.33, ORG, 0, 1.42, 1.97, { wseg: 8, hseg: 6, shadow: false }); bk.scale.set(1.08, 0.4, 1.3);
    var bk2 = MV.sph(g, 0.24, ORG2, 0, 1.29, 1.88, { wseg: 7, hseg: 5, shadow: false }); bk2.scale.set(1.0, 0.34, 1.1);
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      MV.sph(g, 0.085, DARK, sgn * 0.32, 1.64, 1.83, { wseg: 6, hseg: 5, shadow: false });
      var ck = MV.sph(g, 0.09, PINK, sgn * 0.44, 1.4, 1.72, { wseg: 6, hseg: 4, shadow: false }); ck.scale.set(1.1, 0.7, 0.5);
      // 날개
      MV.rbox(g, 0.16, 0.5, 1.25, 0.08, YEL2, sgn * 1.16, 0.66, -0.05, { rz: sgn * 0.28, shadow: false });
      // 캐노피 기둥 4개
      MV.cyl(g, 0.05, 0.05, 1.45, CRM, sgn * 0.72, 1.55, -1.12, { seg: 6, shadow: false });
      MV.cyl(g, 0.05, 0.05, 1.45, CRM, sgn * 0.72, 1.55, -0.28, { seg: 6, shadow: false });
    }
    // 좌석 등받이 · 방석 · 핸들
    MV.box(g, 1.1, 0.1, 0.72, CRM, 0, 0.70, -0.5, { shadow: false });
    MV.rbox(g, 1.12, 0.5, 0.16, 0.06, CRM, 0, 0.94, -0.96, { shadow: false });
    MV.cyl(g, 0.2, 0.2, 0.06, WOOD, 0, 0.86, 0.5, { seg: 10, rx: 0.85, shadow: false });
    // 캐노피 지붕 — 흰 천 + 노란 줄무늬
    MV.rbox(g, 1.82, 0.08, 1.08, 0.04, CRM, 0, 2.3, -0.7, { shadow: false });
    MV.box(g, 1.5, 0.1, 0.28, YEL, 0, 2.31, -0.7, { shadow: false });
    // 배 한 척 = 한 메시로 굽는다
    MV.bakeStatic(g, []);
    return g;
  }

  function addDuckBoat(list, cx, cz, rx, rz, spd, ph, opt) {
    opt = opt || {};
    var g = makeDuckBoat();
    g.scale.setScalar(opt.scale || 1.25);
    g.userData = { cx: cx, cz: cz, rx: rx, rz: rz, spd: spd, ph: ph, fig8: !!opt.fig8, wy: opt.wy };
    MV.scene.add(g);
    list.push(g);
    return g;
  }

  function buildDuckBoats() {
    var boats = MV.duckBoats = [];
    var WY = 0.05, BY = MV.bigLakeY || 0.42;
    // ── 윤슬호(마을 호수) — 나무 낚시 부두(10,-185)→물 안쪽 · 소나무 섬(55,-284) 둘레 6척
    //  좌표는 모두 물 안쪽(정규화 거리 ≤ 0.84)·섬/부두/옛 부두/철도 다리와 최소 12m 이상.
    addDuckBoat(boats,   8, -232, 34, 14, 0.100, 0.4, { wy: WY });              // 부두 바로 앞 타원
    addDuckBoat(boats,  20, -240, 36, 12, 0.085, 2.1, { wy: WY, fig8: true });   // 부두↔섬 사이 8자
    addDuckBoat(boats,  95, -246, 24, 12, 0.110, 4.0, { wy: WY });              // 섬 동쪽·물가 사이 타원
    addDuckBoat(boats, -70, -232, 36, 12, 0.095, 1.3, { wy: WY });              // 서쪽 옛 부두 앞 타원
    addDuckBoat(boats,  -5, -296, 30, 11, 0.105, 3.2, { wy: WY });              // 섬 서쪽 북쪽 물길 타원
    addDuckBoat(boats,  66, -222, 28,  9, 0.120, 5.1, { wy: WY });              // 부두 동쪽·섬 아래 타원
    // ── 하류 거대 호수 — 소나무 섬·등대 둘레 4척(돛단배 항로·물가·섬과 겹침 0)
    addDuckBoat(boats, -1648, 2010, 170, 140, 0.016, 0.8, { wy: BY, scale: 1.5 });  // 섬 둘레 큰 타원
    addDuckBoat(boats, -1810, 1900,  55,  32, 0.050, 2.4, { wy: BY, scale: 1.5 });  // 섬 서쪽 등대 앞
    addDuckBoat(boats, -1590, 2190,  62,  26, 0.042, 4.4, { wy: BY, scale: 1.5 });  // 섬 남쪽 물길
    addDuckBoat(boats, -1830, 2120,  60,  30, 0.048, 1.6, { wy: BY, scale: 1.5 });  // 섬 남서쪽 물길
  }

  // v5.9.13 — 🌙 야경 모드에서 구름도 어둑하게 물든다(applyTime 이 MV.setCloudNight 를 부른다 · fog:false 라 밤에도 하얗게 남던 것).
  MV.cloudMats = [];
  MV.setCloudNight = function (k) {
    k = k ? 1 : 0;
    for (var i = 0; i < MV.cloudMats.length; i++) {
      if (MV.cloudMats[i] && MV.cloudMats[i].color && MV.cloudMats[i].color.setRGB) MV.cloudMats[i].color.setRGB(1 - 0.82 * k, 1 - 0.79 * k, 1 - 0.68 * k);
      MV.cloudMats[i].opacity = 0.92 * (1 - 0.38 * k);
    }
  };
  function cloudPuff(x, y, z, s) {
    var g = new T.Group();
    var m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
    MV.cloudMats.push(m);
    [[0, 0, 0, 1], [-1.5, -0.18, 0.2, 0.72], [1.45, -0.2, -0.15, 0.8], [-0.5, 0.55, -0.1, 0.62], [0.7, 0.5, 0.15, 0.58]].forEach(function (p) {
      var b = new T.Mesh(MV.sphGeo(1, 10, 8), m);
      b.position.set(p[0] * s, p[1] * s, p[2] * s);
      b.scale.set(s * p[3], s * p[3] * 0.62, s * p[3] * 0.8);
      g.add(b);
    });
    g.position.set(x, y, z);
    MV.scene.add(g);
    return g;
  }

  function farTree(x, z, s, col, force) {
    if (!force && x>214 && x<860 && z>-245 && z<12) return null;
    if (!force && Math.hypot(x-415,z-380)<60) return null;
    if (!force && z>175 && z<602 && x>-190 && x<350) return null;
    // 물 위·다리 위에는 나무를 세우지 않는다(v4.2.1). 섬나무처럼 일부러 물 안에 두는 것은 force.
    if (x > 85 && x < 225 && z > -96 && z < 90) return null;
    if (!force && x>-10 && x<218 && z<-117 && z>-201) return null;
    if (!force && MV.inWater(x, z, 2.0)) return null;
    var g = new T.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    var leaf = MV.mat(col || 0x5f9f57, { flat: true, rough: 1 });
    var m1 = new T.Mesh(new T.IcosahedronGeometry(1, 0), leaf);
    m1.position.y = 1.3; m1.scale.set(1.1, 1.0, 1.1);
    g.add(m1);
    var m2 = new T.Mesh(new T.IcosahedronGeometry(0.7, 0), leaf);
    m2.position.set(0.6, 0.95, 0.3);
    g.add(m2);
    MV.far.add(g);
    return g;
  }

  function distantForest() {
    // 마을 둘레 시골 풍경 — 대지 밖 60~200m에 나무 숲·밭·강이 이어진다.
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

    // 강 — v4.2.0 에서 **마을 대지 서쪽**으로 옮겼다. 강물·부두·유람선은 `harbor.js` 가
    //  같은 좌표(layout.rs RIVER_PTS)로 그린다. 여기서는 강 건너편 다리와 길만 둔다.
    (function bridge() {
      // 강을 동서로 가로지르는 다리 (강 중심 x −129 · z −188 부근)
      var g = MV.group(MV.far, -129, 0, -188, 0.02);
      MV.box(g, 44, 0.5, 5.0, null, 0, 8.3, 0, { material: MV.mat(0xcdbb98, { rough: 0.9 }) });
      for (var k = 0; k < 2; k++) {
        MV.box(g, 0.7, 8.2, 0.7, null, -20 + k * 40, 4.1, 0, { material: MV.mat(0xb8a684, { rough: 0.9 }) });
      }
      // v5.9.5 — 1.00m 간격에 폭 1.04m 인 발판 54장을 겹쳐 놓던 경사로는 원경에서 깊이 정밀도가
      //  부족해 가로 줄무늬로 깜빡였다(Z-fighting). 발판을 모두 없애고 한 쪽당 기울어진 경사판
      //  메쉬 1장씩으로 바꿔, 상판 끝(8.55)과 지면 쪽 끝(0.34)에 틈·겹침 없이 이어지게 한다.
      for (var s of [-1,1]) {
        var run=27, drop=8.55-0.34, ang=Math.atan2(drop,run), len=Math.hypot(run,drop);
        MV.box(g,len,.34,5,null,s*(22+run/2-.17*Math.sin(ang)),
          8.55-drop/2-.17*Math.cos(ang),0,{rz:-s*ang,material:MV.mat(0xcdbb98,{rough:.9})});
      }
      [-2.2, 2.2].forEach(function (z) {
        MV.box(g, 42, 0.14, 0.16, null, 0, 9.2, z, { material: MV.mat(0xe8dcc0, { rough: 0.8 }) });
      });
    })();
    // 강 동쪽 기슬 길 — 항구에서 북쪽 다리로
    MV.ribbon(MV.far, [[-104, -96], [-108, -136], [-118, -170], [-126, -186]], 2.2, 0.02, 0xdcc9a6, { rough: 0.96 });
    // 다리 건너 서쪽 들길
    MV.ribbon(MV.far, [[-138, -190], [-168, -198], [-212, -212]], 2.2, 0.02, 0xdcc9a6, { rough: 0.96 });
    // 마을 남쪽 길 (서킷 동쪽을 돌아 나간다)
    MV.ribbon(MV.far, [[91, 23], [91, 76], [116, 94], [136, 132]], 2.4, 0.02, 0xdcc9a6, { rough: 0.96 });

    // 밭 — 이랑 무늬 원판 대신 줄무늬 판
    function farmPlot(cx, cz, w, d, rot, colA, colB) {
      if (MV.inWater(cx,cz,Math.hypot(w,d)/2)) return;
      var g = MV.group(MV.far, cx, 0, cz, rot);
      MV.box(g, w, 0.06, d, null, 0, 0.03, 0, { material: MV.mat(colA, { rough: 1 }), shadow: false });
      var n = Math.floor(w / 1.6);
      for (var i = 0; i < n; i++) {
        MV.box(g, 0.9, 0.08, d * 0.94, null, -w / 2 + 0.8 + i * 1.6, 0.05, 0, { material: MV.mat(colB, { rough: 1 }), shadow: false });
      }
      return g;
    }
    var FARM_COLS = [[0xc9cf8a, 0xb4bd6e], [0xd6c69a, 0xc0ae7e], [0xa9c98a, 0x8fb56e], [0xd8cdb4, 0xc4b596]];
    // v4.2.0 — 공원이 4배로 넓어져 북쪽 밭들은 강 건너·대지 밖으로 물렸다.
    var farms = [[-172, -62, 20, 12, 0.1], [-208, 24, 22, 15, -0.05], [-166, -108, 20, 12, 0.06],
      [-56, 102, 24, 15, 0.04], [-16, 106, 22, 14, -0.03],
      [40, 102, 26, 15, 0.08], [76, 106, 20, 13, -0.06], [-206, 104, 18, 12, 0.02]];
    farms.forEach(function (f, i) {
      var c = FARM_COLS[i % 4];
      farmPlot(f[0], f[1], f[2], f[3], f[4], c[0], c[1]);
    });

    // 나무 숲 — 강가·밭두렁·대지 둘레
    for (var c2 = 0; c2 < 34; c2++) {
      var a2 = rnd() * Math.PI * 2;
      var r2 = 52 + rnd() * 130;
      var cx2 = Math.cos(a2) * r2, cz2 = Math.sin(a2) * r2;
      if (cx2 > -126 && cx2 < 100 && cz2 > -136 && cz2 < 136) continue;
      var n2 = 4 + Math.floor(rnd() * 6);
      for (var j = 0; j < n2; j++) {
        farTree(cx2 + (rnd() - 0.5) * 26, cz2 + (rnd() - 0.5) * 22,
          2.4 + rnd() * 2.2, rnd() < 0.5 ? 0x5f9f57 : 0x6fae5f);
      }
    }
    // 둔덕 — 마을을 감싸는 낮은 언덕
    // 마을 둘레 숲 belt — 지평선 쪽으로 이어지는 나무 띠
    function belt(x0, z0, x1, z1, n, s0, s1) {
      for (var i = 0; i < n; i++) {
        var t = n === 1 ? 0 : i / (n - 1);
        var px = x0 + (x1 - x0) * t + (rnd() - 0.5) * 16;
        var pz = z0 + (z1 - z0) * t + (rnd() - 0.5) * 14;
        farTree(px, pz, s0 + rnd() * (s1 - s0), rnd() < 0.5 ? 0x5f9f57 : 0x6aa85e);
        if (rnd() < 0.65) farTree(px + (rnd() - 0.5) * 18, pz + (rnd() - 0.5) * 14, s0 + rnd() * (s1 - s0), 0x5a9752);
      }
    }
    belt(-260, -152, 240, -160, 34, 3.2, 5.4);
    belt(-168, -95, -186, 110, 12, 3.0, 4.6);
    belt(245, -80, 252, 120, 6, 3.0, 4.6);
    belt(-120, 135, 150, 145, 18, 3.0, 4.8);
    // v4.2.1 — 호수 건너편(북·북서)까지 카메라가 갈 수 있게 되어, 그 너머에도 숲 띠를 둔다.
    //  제2의 마을을 지을 자리(호수 북쪽 ±400~500)는 비워 두고, 그 바깥 가장자리에만 심는다.

    belt(-320, -470, 300, -486, 26, 3.6, 6.4);
    belt(-420, -230, -430, 150, 14, 3.4, 5.6);
    belt(420, -180, 430, 190, 14, 3.4, 5.6);

    // 강가 버들
    for (var k = 0; k < 40; k++) {
      var t = k / 39;
      var px = -300 + t * 560;
      var pz = -104 - Math.sin(t * 3.1) * 16 + (k % 2) * 8;
      farTree(px + (rnd() - 0.5) * 12, pz + (rnd() - 0.5) * 10, 2.2 + rnd() * 1.6, 0x74b26a);
    }
  }

  function buildNature() {
    // 강 — 서쪽 대각선(호수로 흘러든다) · 동쪽 대각선 (v4.1.1: 더 넓고 진한 물빛으로 —
    //  안개에 묻혀 실오라기처럼 보이던 것을 화면에서 강으로 읽히게)
    // v5.9.2 — 서쪽 강(굽은 본강)은 **하류 거대 호수**에서 흘러나와 윤슬호로 들어간다.
    //  강 머리(큰 호수 안)는 호수 수면 아래로 잠겨 자연스럽게 합류하고, 꼬리(윤슬호 어귀)도 같은 방식(v5.8.1).
    waterLine([[-1280,1010],[-1080,810],[-850,580],[-552,361],[-414,230],[-319,141],[-271,-12],[-226,-133],[-169,-239],[-89,-268]], 46, { fromBigLake: MV.WATER.bigLake, intoLake: MV.WATER.lake });
    waterLine([[-230,208],[-278,277],[-383,305],[-540,352]],34);
    // v5.9.2 — 굽은 본강의 남쪽 끝(671,622)이 끊기지 않고, 안개 너머 지평선에서 굽이굽이 흘러 내려오는
    //  긴 상류 강줄기로 이어진다(2안). 언덕들은 이 물길을 비켜서 배치된다(buildHills).
    waterLine([[101,-294],[172,-285],[233,-239],[344,-123],[381,-45],[461,22],[560,88],[610,237],[594,416],[671,622],
      [760,770],[880,880],[1020,850],[1120,760],[1210,820],[1240,950],[1160,1060],[1080,1150],
      [1140,1250],[1290,1310],[1440,1280],[1550,1350],[1560,1500],[1460,1630],[1370,1770],
      [1420,1920],[1580,2010],[1740,2080],[1820,2230],[1770,2390],[1650,2520],[1620,2680],
      [1720,2820],[1900,2900],[2080,2960],[2200,3100],[2220,3280],[2100,3420],[1980,3540],
      [2000,3700],[2150,3820],[2330,3900],[2460,4040],[2480,4220],[2380,4360],[2280,4500],
      [2330,4650],[2500,4760],[2680,4840],[2800,4980],[2820,5150]], 62, { riseFrom: 0.24, riseTo: MV.bigLakeY });

    // v5.8.1 — 예전 mountainBand() 원뿔 능선 세 겹은 없앴다(로켓 마을·철도를 뚫고 솟던 뾰족 산).
    //  부드러운 바깥 언덕은 모든 도시·철도가 다 지어진 뒤 pet3d.js 가 MV.buildHills() 로 세운다.

    distantForest();

    // 호수 — 마을 북쪽 들판. 기본 시점에서 마을 바로 위로 보이고, 서쪽 강이 이 호수로 흘러든다.
    var L=MV.WATER.lake;
    buildLake(L.x,L.z,L.rx,L.rz);
    // v5.9.2 — 하류 거대 호수(섬·등대·돛단배 2척)
    buildBigLake();
    // v5.9.6 — 🦆 오리배 — 윤슬호(마을 호수) 6척 + 하류 거대 호수 4척
    buildDuckBoats();
    // v5.8.1 — 놀이공원(롤러코스터) 옆에서 4차선 도로를 비스듬히 가로질러 호수로 흘러들던
    //  작은 파란 물줄기(waterLine [-30,-211]..[-6,-118])는 없앴다. 그 자리는 이제 잔디다.

    // 구름
    cloudPuff(-330, 150, -320, 30);
    cloudPuff(60, 175, -430, 38);
    cloudPuff(360, 140, -220, 26);
    cloudPuff(-470, 128, 90, 24);
    cloudPuff(710, 320, 630, 32);
    cloudPuff(-70, 138, 470, 26);
  }


  // ---------------------------------------------------------------- 바깥 언덕 (v5.8.1)
  // v5.8.0 까지는 mountainBand() 가 원점 둘레 반지름 1100·1310·1560m 에 뾰족한 능선 띠 세 겹을
  // 세웠다. 반지름 1100m 원은 로켓 마을(x 1018..1350)과 외곽 철도(x 1342) 한가운데를 지나서
  // 어두운 뾰족 산이 마을·선로·강을 뚫고 솟았다. v5.8.1 은 그 원뿔 능선을 **전부 없애고**,
  // 세 도시(해솔·미래시·로켓 마을) + 외곽 순환철도 + 4차선 도로 + 강·호수 + 솔빛산 **바깥**에만
  // 부드럽고 낮은 둥근 언덕을 겹겹이 둘러 놓는다.
  //  · 언덕마다 실제 선로·도로·강·호수·대지와의 거리를 재어, 보호 대상과 겹침이 0 임을 보장한다
  //    (보수적으로 언덕의 가장 긴 반지름 R1 + 36m 여유).
  //  · 지면 잔디와 어울리는 초록(밑) → 연한 연둣빛(위) 정점 색 그라디언트 + 약한 얼룩, 한 메시(그리기 1번).
  var HILLS = null;
  MV.HILL_CENTER = { x: 500, z: 180 };
  MV.buildHills = function () {
    if (HILLS) return HILLS;
    var CENTER = MV.HILL_CENTER;
    var guard = [];
    function add(x, z, half) { guard.push([x, z, half || 0]); }
    function seg(a, b, half, step) {
      var L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      var n = Math.max(1, Math.ceil(L / (step || 24)));
      for (var i = 0; i <= n; i++) add(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, half);
    }
    // 1) 외곽 순환철도 (v5.9.8 큰 대순환 — 지도 pathSamples 가 실제 길이를 따라간다)
    if (MV.loop && MV.loop.pathSamples) MV.loop.pathSamples(720).forEach(function (p) { add(p[0], p[1], 14); });
    // 2) 4차선 대순환 버스길
    if (MV.busRouteInfo) {
      var BL = MV.busRouteInfo.len;
      for (var i = 0; i < 520; i++) { var bp = MV.busRouteInfo.at(i / 520 * BL); add(bp[0], bp[2], 12); }
    }
    // 3) 강(굽은 본강·서쪽 강·지류)과 윤슬호
    (MV.WATER.lines || []).forEach(function (r) { seg(r.a, r.b, r.half + 8, 24); });
    var LK = MV.WATER.lake;
    if (LK) for (var k = 0; k < 96; k++) { var a2 = k / 96 * Math.PI * 2; add(LK.x + Math.cos(a2) * (LK.rx + 16), LK.z + Math.sin(a2) * (LK.rz + 14), 0); }
    // v5.9.2 — 하류 거대 호수: 물가 고리(바깥 22m) + 호수 안쪽 격자 보호점
    //  (큰 호수 한가운데에 언덕이 들어앉지 않게 — 물가 밖으로 둥근 언덕들이 둘러선다)
    var BL = MV.WATER.bigLake;
    if (BL) {
      for (var kb = 0; kb < 192; kb++) {
        var ab = kb / 192 * Math.PI * 2, wb = MV.bigLakeWobble(ab);
        add(BL.x + Math.cos(ab) * (BL.rx * wb + 22), BL.z + Math.sin(ab) * (BL.rz * wb + 22), 14);
      }
      for (var gx = -BL.rx * 1.05; gx <= BL.rx * 1.05; gx += 90) {
        for (var gz = -BL.rz * 1.05; gz <= BL.rz * 1.05; gz += 90) {
          if (MV.bigLakeD(BL.x + gx, BL.z + gz) < 1.05) add(BL.x + gx, BL.z + gz, 0);
        }
      }
    }
    // 4) 해솔 대지 · 로켓 마을 대지 · 솔빛산
    var G = MV.GROUND;
    MV.roundedRectPoints(G.X0 - 4, G.X1 + 4, -G.Z - 4, G.Z + 4, G.R + 4, 14).forEach(function (p) { add(p[0], p[1], 8); });
    var R = MV.rocket;
    if (R) MV.roundedRectPoints(R.X0 - 4, R.X1 + 4, R.Z0 - 4, R.Z1 + 4, R.CORNER + 4, 14).forEach(function (p) { add(p[0], p[1], 8); });
    for (var k2 = 0; k2 < 64; k2++) { var a3 = k2 / 64 * Math.PI * 2; add(80 + Math.cos(a3) * 146, 380 + Math.sin(a3) * 146, 0); }
    // v5.9.8 — 금융허브 순환도로(r 150) · 달빛 정원 마을(중심 1200,600 · 반지름 102m) · 하늘공항 부지 · 허브 연결 도로 3개
    for (var k3 = 0; k3 < 48; k3++) { var a4 = k3 / 48 * Math.PI * 2; add(890 + Math.cos(a4) * 150, 590 + Math.sin(a4) * 150, 0); }
    for (var k4 = 0; k4 < 48; k4++) { var a5 = k4 / 48 * Math.PI * 2; add(1200 + Math.cos(a5) * 102, 600 + Math.sin(a5) * 102, 0); }
    for (var ax = 1352; ax <= 1612; ax += 26) { for (var az = -282; az <= 100; az += 24) { add(ax, az, 6); } }
    if (MV.hubRoads) MV.hubRoads.forEach(function (rd) { for (var i = 0; i + 1 < rd.length; i++) seg(rd[i], rd[i + 1], 8, 24); });

    function minGuard(x, z) {
      var m = 1e9;
      for (var i = 0; i < guard.length; i++) {
        var g = guard[i];
        var d = Math.hypot(x - g[0], z - g[1]) - g[2];
        if (d < m) m = d;
      }
      return m;
    }

    var seed = 20261227;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var MARGIN = 36;
    // 세 겹 — 안쪽 낮은 구릉 → 가운데 → 바깥 먼 언덕(살짝 옅은 색)
    //  색은 바깥 들판 잔디(albedo ≈ 0x69a83a)에 맞춰 진한 초록으로 — v5.8.1 초안의 옅은 크림빛은
    //  직사광을 정면으로 받아 거의 흰색으로 떴다.
    var rings = [
      { n: 26, gap: 0,   rMin: 140, rMax: 270, hMin: 0.16, hMax: 0.27, elLo: 1.12, elHi: 1.42, low: 0x3a7521, high: 0x4f8f33 },
      { n: 24, gap: 320, rMin: 200, rMax: 360, hMin: 0.17, hMax: 0.28, elLo: 1.20, elHi: 1.52, low: 0x397322, high: 0x4d8c33 },
      { n: 20, gap: 680, rMin: 280, rMax: 460, hMin: 0.16, hMax: 0.26, elLo: 1.25, elHi: 1.55, low: 0x3f7a2a, high: 0x55963c }
    ];
    var hills = [], skippedHills = 0;
    rings.forEach(function (ring) {
      for (var k = 0; k < ring.n; k++) {
        var ang = (k + (rnd() - 0.5) * 1.1 + 0.5) / ring.n * Math.PI * 2;
        var R1 = ring.rMin + rnd() * (ring.rMax - ring.rMin);   // 장축(접선 방향 — 능선처럼 길쭉하다)
        var r2 = R1 / (ring.elLo + rnd() * (ring.elHi - ring.elLo));   // 단축(반지름 방향)
        var need = R1 + MARGIN;                                 // 보수적 검사: 가장 긴 반지름 + 여유
        var r = 900 + ring.gap + R1, r0 = r;
        var cx, cz, d = -1e9;
        for (var tries = 0; tries < 64; tries++) {
          cx = CENTER.x + Math.cos(ang) * r; cz = CENTER.z + Math.sin(ang) * r;
          d = minGuard(cx, cz);
          if (d >= need) break;
          // v5.9.2 — 큰 호수·굽이 상류 강은 폭이 넓어 언덕이 수 km 밀려날 수 있다. 3,000m 넘게
          //  밀려나야 하면 그 자리는 비워 두고 다음 언덕을 놓는다(물 위에 언덕이 겹치지 않게).
          if (r - r0 > 3000) break;
          r += (need - d) + 3;
        }
        if (d < need) { skippedHills++; continue; }
        var H = R1 * (ring.hMin + rnd() * (ring.hMax - ring.hMin));
        hills.push({ x: cx, z: cz, R: R1, r2: r2, H: H, ang: ang, low: ring.low, high: ring.high });
      }
    });

    // 한 메시로 굽는다 — 정점 색 그라디언트(밑: 들판 잔디 → 위: 연한 연둣빛) + 약한 얼룩.
    var pos = [], col = [], idx = [];
    var cLow = new T.Color(), cHigh = new T.Color(), cTmp = new T.Color();
    // 매끈한 코사인 돔(y = H·(1+cos πu)/2, u = r/R) — 밑동 기울기가 0 이라 지면과 같은 빛을 받으며
    //  자연스럽게 잔디에 이어진다(구형 캡의 어두운 밑동 테두리 없음). 둘레를 ±10% 물결지어 가지런한
    //  달걀 대신 굴곡 있는 구릉이 되게 하고, 능선도 완만하게 흔든다.
    var SEG = 26, RING = 10;
    for (var hi = 0; hi < hills.length; hi++) {
      var h = hills[hi];
      cLow.setHex(h.low); cHigh.setHex(h.high);
      var ca = Math.cos(-h.ang), sa = Math.sin(-h.ang);
      var vbase = pos.length / 3;
      var ph1 = hi * 0.9, ph2 = hi * 1.7;
      function hColor(wy, wn) {
        var tt = Math.max(0, Math.min(1, wy / Math.max(1, h.H)));
        var sm = tt * tt * (3 - 2 * tt);
        cTmp.copy(cLow).lerp(cHigh, 0.15 + 0.85 * sm);
        var nse = 0.94 + 0.12 * ((((wn * 73856093) ^ (hi * 19349663)) >>> 0) % 1000) / 1000;
        return [Math.min(1, cTmp.r * nse), Math.min(1, cTmp.g * nse), Math.min(1, cTmp.b * nse)];
      }
      // 꼭짓점(정수리)
      var cly = h.H + (Math.sin(h.x * 0.012 + ph1) + Math.cos(h.z * 0.015 + ph2)) * 0.02 * h.H;
      pos.push(h.x, cly, h.z);
      var cc = hColor(cly, 0); col.push(cc[0], cc[1], cc[2]);
      for (var ri = 1; ri <= RING; ri++) {
        var u = Math.sin((ri / RING) * Math.PI / 2);     // 0..1 — 가장자리에 촘촘히
        var baseY = h.H * (0.5 + 0.5 * Math.cos(Math.PI * u));
        for (var j = 0; j < SEG; j++) {
          var th = j / SEG * Math.PI * 2;
          var wv = 0.88 * (1 + 0.08 * Math.sin(2 * th + ph1) + 0.05 * Math.sin(3 * th + ph2));
          var lx = Math.cos(th) * u * h.r2 * wv, lz = Math.sin(th) * u * h.R * wv;
          var wx = lx * ca + lz * sa, wz = -lx * sa + lz * ca;
          var ly = baseY + (Math.sin((h.x + wx) * 0.012 + ph1) + Math.cos((h.z + wz) * 0.015 + ph2)) * 0.07 * h.H * u * (1 - u) * 4;
          if (ri === RING) ly = 0.02;                    // 밑동은 지면 잔디(y 0.01)에 살짝 얹는다
          pos.push(h.x + wx, ly, h.z + wz);
          var c2 = hColor(ly, ri * SEG + j); col.push(c2[0], c2[1], c2[2]);
        }
      }
      // 정수리 삼각형
      for (var j2 = 0; j2 < SEG; j2++) {
        var p1 = vbase + 1 + j2, p2 = vbase + 1 + (j2 + 1) % SEG;
        idx.push(vbase, p2, p1);
      }
      // 고리 사이 사각형
      for (var r2i = 1; r2i < RING; r2i++) {
        for (var j3 = 0; j3 < SEG; j3++) {
          var a0 = vbase + 1 + (r2i - 1) * SEG + j3, a1 = vbase + 1 + (r2i - 1) * SEG + (j3 + 1) % SEG;
          var b0 = a0 + SEG, b1 = a1 + SEG;
          idx.push(a0, a1, b0, a1, b1, b0);
        }
      }
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // 법선이 위(+y)를 향하도록 감기 순서를 확인한다.
    var nrm = geo.attributes.normal, ny = 0;
    for (var ni = 0; ni < nrm.count; ni += 7) ny += nrm.getY(ni);
    if (ny < 0) {
      for (var ti = 0; ti < idx.length; ti += 3) { var tmp = idx[ti + 1]; idx[ti + 1] = idx[ti + 2]; idx[ti + 2] = tmp; }
      geo.setIndex(idx);
      geo.computeVertexNormals();
    }
    var mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    mesh.receiveShadow = false; mesh.castShadow = false;
    mesh.name = 'outerHills';
    MV.far.add(mesh);
    HILLS = hills;
    MV.hills = hills;
    MV.hillsStats = { hills: hills.length, skipped: skippedHills, verts: pos.length / 3, tris: idx.length / 3, minH: Math.min.apply(null, hills.map(function (q) { return q.H; })), maxH: Math.max.apply(null, hills.map(function (q) { return q.H; })) };
    MV.hillGuard = guard;
    MV.hillClearance = function () {
      var m = 1e9, who = -1, maxR = 0;
      for (var i = 0; i < hills.length; i++) {
        var h = hills[i], d = minGuard(h.x, h.z) - Math.max(h.R, h.r2);
        if (d < m) { m = d; who = i; }
        maxR = Math.max(maxR, Math.hypot(h.x - CENTER.x, h.z - CENTER.z) + h.R);
      }
      return { min: m, hill: who, count: hills.length, guard: guard.length, maxRadius: Math.round(maxR) };
    };
    return HILLS;
  };

  // ---------------------------------------------------------------- 나무
  // 종류: round(둥근) · pine(뾰족) · blossom(꽃나무) · autumn(가을색)
  MV.tree = function (x, z, s, o) {
    o = o || {};
    // 물 위에는 나무를 세우지 않는다(v4.2.1) — 강·호수 위에 서 있던 나무들.
    if (!o.force && MV.inWater && MV.inWater(x, z, 0.8)) return null;
    MV.logProp('tree', x, z, 0.55 * (s || 1));
    var kind = o.kind || 'round';
    var g = new T.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s || 1);
    g.rotation.y = (x * 1.7 + z * 0.9) % 3.14;
    var trunkCol = kind === 'blossom' ? 0x9a6a55 : 0x8d6444;
    MV.cyl(g, 0.13, 0.2, 1.5, o.trunk || trunkCol, 0, 0.75, 0, { seg: 7, rough: 0.95 });
    // 뿌리 플레어
    MV.cone(g, 0.34, 0.32, null, 0, 0.14, 0, { material: MV.mat(trunkCol, { rough: 0.95 }), seg: 7 });
    var leafA, leafB, leafC;
    if (kind === 'blossom') {
      leafA = MV.mat(0xf7b6cb, { flat: true, rough: 0.9 });
      leafB = MV.mat(0xee9dbb, { flat: true, rough: 0.9 });
      leafC = MV.mat(0xffe0ea, { flat: true, rough: 0.9 });
    } else if (kind === 'autumn') {
      leafA = MV.mat(0xe8a33c, { flat: true, rough: 0.92 });
      leafB = MV.mat(0xd07a34, { flat: true, rough: 0.92 });
      leafC = MV.mat(0xf2c24e, { flat: true, rough: 0.92 });
    } else if (kind === 'pine') {
      leafA = MV.mat(0x3f7f4a, { flat: true, rough: 0.95 });
      leafB = MV.mat(0x356f42, { flat: true, rough: 0.95 });
      leafC = MV.mat(0x4a8f52, { flat: true, rough: 0.95 });
    } else {
      leafA = MV.mat(o.leaf || 0x5fae5a, { flat: true, rough: 0.92 });
      leafB = MV.mat(o.leaf2 || 0x4f9c4c, { flat: true, rough: 0.92 });
      leafC = MV.mat(0x74bd65, { flat: true, rough: 0.92 });
    }
    if (kind === 'pine') {
      var hs = [1.35, 1.1, 0.82];
      for (var i = 0; i < 3; i++) {
        var m = new T.Mesh(MV.coneGeo(hs[i], 1.15, 7), i === 1 ? leafB : leafA);
        m.position.y = 1.5 + i * 0.68;
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      }
      // 남은 눈·열매 같은 포인트
      var pn = new T.Mesh(MV.coneGeo(0.5, 0.9, 6), leafC);
      pn.position.y = 3.35;
      g.add(pn);
    } else {
      var big = new T.Mesh(new T.IcosahedronGeometry(0.96, 0), leafA);
      big.position.set(0, 2.2, 0);
      big.castShadow = true; big.receiveShadow = true;
      g.add(big);
      [[0.66, 1.86, 0.3, 0.68, leafB], [-0.62, 1.9, -0.26, 0.64, leafC],
        [0.26, 1.66, -0.64, 0.56, leafB], [-0.28, 2.44, 0.54, 0.52, leafC],
        [0.56, 2.5, -0.34, 0.48, leafA]].forEach(function (p, i2) {
        var m = new T.Mesh(new T.IcosahedronGeometry(p[3], 0), p[4]);
        m.position.set(p[0], p[1], p[2]);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      });
      if (kind === 'blossom') {
        // 떨어진 꽃잎
        var petals = [];
        for (var k = 0; k < 7; k++) {
          var a = k * 2.4;
          petals.push({ x: Math.cos(a) * (0.5 + (k % 3) * 0.4), y: 0.03, z: Math.sin(a) * (0.5 + (k % 2) * 0.5), s: 0.8 });
        }
        MV.inst(g, MV.sphGeo(0.08, 4, 3), MV.mat(0xfbd0dd, { rough: 0.9 }), petals, { shadow: false });
      }
    }
    MV.flatten(g);
    MV.root.add(g);
    return g;
  };

  // ---------------------------------------------------------------- 나무 20종 (v4.2.0)
  // 산림욕장·마을에 심는 **수형·색감·수피가 서로 다른** 20종. 기존 MV.tree(둥근·뾰족·꽃나무·가을색)
  // 4종은 그대로 두고, 여기서는 종마다 실루엣(원뿔·기둥·우산·수양·대나무·야자…)을 다르게 짓는다.
  // 나무 한 그루는 짓자마자 MV.flatten 으로 한 메시로 구워 두고(그리기 호출 1), 마을 전체는
  // 다시 MV.bakeStatic 이 통째로 합치므로 수백 그루를 심어도 그리기 호출은 늘지 않는다.
  MV.TREE_NAMES = ['소나무', '잣나무', '전나무', '참나무', '느티나무', '은행나무', '단풍나무', '자작나무',
    '벚나무', '버드나무', '포플러', '플라타너스', '밤나무', '대나무', '야자수', '매화나무',
    '이팝나무', '향나무', '동백나무', '오동나무'];

  MV.treeSp = function (parent, x, z, s, sp, o) {
    o = o || {};
    if (!o.force && MV.inWater && MV.inWater(x, z, 0.8)) return null;
    sp = ((sp | 0) % MV.TREE_NAMES.length + MV.TREE_NAMES.length) % MV.TREE_NAMES.length;
    s = s || 1;
    MV.logProp('tree', x, z, 0.6 * s);
    var g = new T.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    g.rotation.y = (x * 1.31 + z * 0.77) % 3.14;
    // 수피 색 — 종마다 다르다(자작나무 흰색, 소나무 붉은 갈색, 벚나무 회갈색 …)
    var BARK = [0xa9653f, 0x8a5c34, 0x6f4a30, 0x7a5334, 0x8d6a45, 0x9a7a4e, 0x7a4a34, 0xe4e0d4,
      0x8a6a5a, 0x7f6a4a, 0x9a8a68, 0xb0a48a, 0x6f5234, 0x8fb24a, 0xa8946a, 0x533f31,
      0x7f6a52, 0x6b4f38, 0x5a4433, 0x6f5a40];
    var bark = MV.mat(o.trunk || BARK[sp], { rough: 0.95 });
    function trunk(h, r0, r1, tx, tz, tilt) {
      MV.cyl(g, r1, r0, h, null, tx || 0, h / 2, tz || 0, { seg: 7, rz: tilt || 0, material: bark });
    }
    function ball(r, y, sx, sy, sz, tx, tz, mat) {
      MV.sph(g, r, null, tx || 0, y, tz || 0, { sx: sx || 1, sy: sy || 1, sz: sz || 1, material: mat, wseg: 7, hseg: 5 });
    }
    function cone(r, h, y, mat, seg) {
      MV.cone(g, r, h, null, 0, y, 0, { seg: seg || 7, material: mat });
    }
    var G1 = MV.mat(0x3f7f45, { flat: true, rough: 0.95 });
    var G2 = MV.mat(0x356f3c, { flat: true, rough: 0.95 });
    var G3 = MV.mat(0x4d9350, { flat: true, rough: 0.95 });
    var G4 = MV.mat(0x6ab05a, { flat: true, rough: 0.92 });
    var G5 = MV.mat(0x84c46a, { flat: true, rough: 0.92 });
    var G6 = MV.mat(0x9ad07a, { flat: true, rough: 0.92 });
    var BG = MV.mat(0x5f9a78, { flat: true, rough: 0.95 });
    var BLU = MV.mat(0x6d9a8c, { flat: true, rough: 0.95 });
    var YEL = MV.mat(0xe8bf3c, { flat: true, rough: 0.9 });
    var YEL2 = MV.mat(0xd6a62c, { flat: true, rough: 0.9 });
    var ORG = MV.mat(0xd8722e, { flat: true, rough: 0.9 });
    var RED = MV.mat(0xc2452e, { flat: true, rough: 0.9 });
    var RED2 = MV.mat(0xa8342a, { flat: true, rough: 0.9 });
    var PINK = MV.mat(0xf2aac4, { flat: true, rough: 0.9 });
    var PINK2 = MV.mat(0xe08aa8, { flat: true, rough: 0.9 });
    var WHT = MV.mat(0xf4f2e2, { flat: true, rough: 0.9 });
    var PUR = MV.mat(0x9a6fb8, { flat: true, rough: 0.9 });
    g.userData.species = sp;
    g.userData.speciesName = MV.TREE_NAMES[sp];
    switch (sp) {
      case 0:  // 소나무 — 붉은 기둥 + 위로 솟은 3단 원뿔
        trunk(2.6, 0.19, 0.13, 0, 0, 0.03);
        cone(1.5, 1.9, 3.0, G1); cone(1.2, 1.7, 3.9, G2); cone(0.85, 1.5, 4.7, G3);
        break;
      case 1:  // 잣나무 — 더 가늘고 높은 4단
        trunk(3.2, 0.2, 0.11, 0, 0, 0);
        for (var i1 = 0; i1 < 4; i1++) cone(1.35 - i1 * 0.26, 1.9, 2.4 + i1 * 1.05, [G1, G2, G1, G3][i1]);
        break;
      case 2:  // 전나무 — 청록빛 처진 층
        trunk(2.2, 0.2, 0.12, 0, 0, 0);
        for (var i2 = 0; i2 < 5; i2++) {
          MV.cone(g, 1.6 - i2 * 0.28, 1.5, null, 0, 2.0 + i2 * 0.7, 0, { seg: 8, material: i2 % 2 ? BLU : G2 });
        }
        break;
      case 3:  // 참나무 — 굵은 줄기 + 넓은 둥근 덩어리
        trunk(2.0, 0.26, 0.18, 0, 0, 0);
        ball(1.3, 2.9, 1.15, 0.9, 1.1, 0, 0, G4);
        ball(0.9, 2.4, 1, 0.9, 1, 0.9, 0.4, G3);
        ball(0.85, 2.5, 1, 0.9, 1, -0.85, -0.5, G5);
        break;
      case 4:  // 느티나무 — 우산처럼 넓게 퍼진 수관
        trunk(2.4, 0.24, 0.16, 0, 0, 0);
        ball(1.5, 3.1, 1.5, 0.55, 1.4, 0, 0, G5);
        ball(1.0, 2.8, 1, 0.7, 1, 1.2, 0.3, G4);
        ball(0.95, 2.9, 1, 0.7, 1, -1.1, -0.4, G6);
        break;
      case 5:  // 은행나무 — 노란 단풍, 둥근 원뿔
        trunk(2.5, 0.2, 0.13, 0, 0, 0);
        cone(1.45, 2.6, 3.0, YEL); cone(1.0, 2.0, 4.2, YEL2);
        break;
      case 6:  // 단풍나무 — 붉은 단풍
        trunk(1.9, 0.2, 0.13, 0, 0, 0.02);
        ball(1.15, 2.5, 1.15, 0.9, 1.1, 0, 0, RED);
        ball(0.85, 2.2, 1, 0.85, 1, 0.8, 0.5, RED2);
        ball(0.8, 2.4, 1, 0.85, 1, -0.75, -0.45, ORG);
        break;
      case 7:  // 자작나무 — 흰 수피, 가는 기둥, 성긴 잎
        trunk(3.4, 0.12, 0.09, 0, 0, 0.02);
        MV.box(g, 0.19, 0.06, 0.19, null, 0, 1.1, 0, { material: MV.mat(0x6b6b63, { rough: 0.9 }), shadow: false });
        ball(0.85, 3.4, 1, 0.8, 1, 0.15, 0, G6);
        ball(0.7, 2.7, 1, 0.75, 1, -0.35, 0.25, G5);
        ball(0.55, 4.0, 1, 0.7, 1, -0.1, -0.2, G6);
        break;
      case 8:  // 벚나무 — 옆으로 퍼진 분홍 꽃
        trunk(1.9, 0.22, 0.15, 0, 0, 0.04);
        ball(1.15, 2.7, 1.3, 0.72, 1.15, 0, 0, PINK);
        ball(0.85, 2.4, 1, 0.75, 1, 1.0, 0.35, PINK2);
        ball(0.8, 2.5, 1, 0.75, 1, -0.95, -0.3, PINK);
        break;
      case 9:  // 버드나무 — 늘어지는 가지
        trunk(2.6, 0.22, 0.14, 0, 0, 0.02);
        ball(1.0, 3.1, 1.15, 0.7, 1.1, 0, 0, G5);
        for (var i9 = 0; i9 < 7; i9++) {
          var a9 = i9 * 0.9;
          MV.cone(g, 0.16, 1.9, null, Math.cos(a9) * 0.9, 2.5, Math.sin(a9) * 0.9,
            { seg: 5, rz: Math.cos(a9) * 0.12, material: i9 % 2 ? G4 : G6 });
        }
        break;
      case 10:  // 포플러 — 기둥처럼 곧은 수형
        trunk(2.0, 0.16, 0.11, 0, 0, 0);
        ball(1.0, 3.4, 0.72, 2.0, 0.72, 0, 0, G5);
        ball(0.8, 5.0, 0.6, 1.2, 0.6, 0, 0, G6);
        break;
      case 11:  // 플라타너스 — 넓고 평평한 수관, 얼룩 수피
        trunk(2.5, 0.28, 0.18, 0, 0, 0);
        MV.cyl(g, 0.3, 0.31, 0.5, null, 0, 1.4, 0, { seg: 7, material: MV.mat(0xc9c2a6, { rough: 0.92 }) });
        ball(1.7, 3.4, 1.4, 0.5, 1.3, 0, 0, G3);
        ball(1.0, 3.9, 1, 0.55, 1, 1.3, 0.4, G4);
        ball(0.95, 3.8, 1, 0.55, 1, -1.2, -0.5, G2);
        break;
      case 12:  // 밤나무 — 가시 밤송이
        trunk(2.2, 0.24, 0.16, 0, 0, 0);
        ball(1.25, 2.9, 1.1, 0.95, 1.1, 0, 0, G3);
        [[0.75, 2.5, 0.4], [-0.7, 2.4, -0.3], [0.1, 3.4, -0.5]].forEach(function (p) {
          MV.sph(g, 0.22, null, p[0] + 0.3, p[1] + 0.6, p[2], { material: MV.mat(0x8a6a3a, { flat: true, rough: 0.95 }), wseg: 5, hseg: 4 });
        });
        break;
      case 13:  // 대나무 — 가는 대 여럿 + 잎 덩어리
        for (var i13 = 0; i13 < 6; i13++) {
          var dx13 = Math.cos(i13 * 2.1) * 0.32, dz13 = Math.sin(i13 * 2.1) * 0.32;
          MV.cyl(g, 0.045, 0.06, 4.2 + (i13 % 3) * 0.5, null, dx13, (4.2 + (i13 % 3) * 0.5) / 2, dz13,
            { seg: 5, material: MV.mat(0x8fb24a, { rough: 0.85 }) });
        }
        ball(0.85, 4.2, 1.1, 0.6, 1.1, 0, 0, G6);
        ball(0.7, 4.9, 1, 0.5, 1, 0.25, 0.2, G5);
        break;
      case 14:  // 야자수 — 휜 줄기 + 부채 잎
        MV.cyl(g, 0.16, 0.22, 4.0, null, 0, 2.0, 0, { seg: 7, rz: 0.12, material: MV.mat(0xa88f66, { rough: 0.92 }) });
        for (var i14 = 0; i14 < 7; i14++) {
          var a14 = i14 * (Math.PI * 2 / 7);
          MV.cone(g, 0.42, 2.4, null, Math.cos(a14) * 0.9, 4.0 + Math.sin(i14) * 0.1, Math.sin(a14) * 0.9,
            { seg: 4, rx: Math.sin(a14) * 1.15, rz: -Math.cos(a14) * 1.15, material: i14 % 2 ? G4 : G5 });
        }
        MV.sph(g, 0.3, 0x8a6a3a, 0.3, 3.9, 0, { wseg: 6, hseg: 4, material: MV.mat(0x8a6a3a, { rough: 0.9 }) });
        break;
      case 15:  // 매화나무 — 비틀린 검은 줄기, 성긴 분홍 꽃
        trunk(2.4, 0.2, 0.12, 0, 0, 0.12);
        trunk(1.2, 0.09, 0.06, 0.35, 0, 0.9);
        MV.cyl(g, 0.09, 0.06, 1.2, null, -0.4, 2.4, 0, { seg: 6, rz: -0.7, material: MV.mat(0x533f31, { rough: 0.95 }) });
        [[0.55, 3.1, 0.1, 0.34], [-0.5, 3.0, -0.15, 0.3], [0.1, 3.5, 0.2, 0.26], [-0.1, 2.6, 0.35, 0.24]].forEach(function (p, i15) {
          ball(p[3], p[1], 1.2, 0.8, 1.2, p[0], p[2], i15 % 2 ? PINK : PINK2);
        });
        break;
      case 16:  // 이팝나무 — 흰 꽃송이
        trunk(2.3, 0.22, 0.15, 0, 0, 0);
        ball(1.2, 2.9, 1.2, 0.85, 1.15, 0, 0, WHT);
        ball(0.85, 3.4, 1, 0.6, 1, 0.6, 0.4, WHT);
        ball(0.8, 3.3, 1, 0.6, 1, -0.6, -0.4, MV.mat(0xe8e6d2, { flat: true, rough: 0.9 }));
        break;
      case 17:  // 향나무 — 나선으로 감긴 기둥
        trunk(0.9, 0.14, 0.12, 0, 0, 0);
        for (var i17 = 0; i17 < 6; i17++) {
          var a17 = i17 * 1.05;
          MV.sph(g, 0.55 - i17 * 0.04, null, Math.cos(a17) * 0.3, 1.1 + i17 * 0.5, Math.sin(a17) * 0.3,
            { sy: 0.75, material: i17 % 2 ? BG : BLU, wseg: 6, hseg: 5 });
        }
        break;
      case 18:  // 동백나무 — 짙은 윤기 잎 + 붉은 꽃
        trunk(1.5, 0.18, 0.13, 0, 0, 0);
        ball(1.15, 2.0, 1.15, 0.9, 1.15, 0, 0, G2);
        [[0.6, 1.9, 0.5], [-0.55, 1.8, -0.4], [0.15, 2.5, -0.5], [-0.3, 2.4, 0.45]].forEach(function (p) {
          MV.sph(g, 0.16, null, p[0], p[1], p[2], { material: RED, wseg: 5, hseg: 4 });
        });
        break;
      default:  // 오동나무 — 큰 잎 + 보라 꽃송이
        trunk(2.4, 0.26, 0.18, 0, 0, 0);
        ball(1.5, 3.0, 1.35, 0.6, 1.3, 0, 0, G4);
        ball(0.9, 3.6, 1, 0.6, 1, 0.4, 0.3, G5);
        [[0.9, 3.9, 0.3], [-0.8, 3.8, -0.3], [0.1, 4.2, -0.6]].forEach(function (p) {
          MV.sph(g, 0.24, null, p[0], p[1], p[2], { sy: 1.3, material: PUR, wseg: 5, hseg: 4 });
        });
        break;
    }
    MV.flatten(g);
    (parent || MV.root).add(g);
    return g;
  };

  // ---------------------------------------------------------------- 꽃 5종 (v4.2.0)
  // 산림욕장·마을 화단에 심는 꽃 — 형태와 색이 뚜렷이 다른 5가지.
  MV.FLOWER_NAMES = ['해바라기', '튤립', '라벤더', '코스모스', '수국'];
  MV.flowerSp = function (parent, x, z, sp, n, o) {
    o = o || {};
    sp = ((sp | 0) % 5 + 5) % 5;
    n = n || 9;
    MV.logProp('flower', x, z, o.r || 1.1);
    var g = MV.group(parent || MV.root, x, 0, z, (x * 0.7 + z) % 3);
    var seed = o.seed || Math.round(Math.abs(x * 3 + z * 7)) % 97 + 1;
    var rr = o.r || 1.1;
    var i, a, r2;
    function place(i2, n2, rad) {
      a = (i2 * 2.399 + seed) % (Math.PI * 2);
      r2 = rad * Math.sqrt((i2 + 0.5) / n2);
      return [Math.cos(a) * r2, Math.sin(a) * r2];
    }
    var stem = MV.mat(0x4f8f42, { rough: 0.9 });
    if (sp === 0) {                     // 해바라기 — 굵은 줄기, 노란 꽃잎 원판
      var petal = MV.mat(0xf2c23c, { rough: 0.85 });
      var disc = MV.mat(0xb07a2a, { rough: 0.85 });
      for (i = 0; i < n; i++) {
        var p0 = place(i, n, rr);
        var hh = 1.15 + (i % 3) * 0.22;
        MV.cyl(g, 0.035, 0.05, hh, null, p0[0], hh / 2, p0[1], { seg: 5, material: stem });
        MV.sph(g, 0.075, null, p0[0], hh + 0.06, p0[1], { material: disc, wseg: 5, hseg: 4 });
        for (var k0 = 0; k0 < 8; k0++) {
          var aa = k0 * (Math.PI / 4);
          MV.cone(g, 0.045, 0.16, null, p0[0] + Math.cos(aa) * 0.1, hh + 0.06, p0[1] + Math.sin(aa) * 0.1,
            { seg: 3, rx: Math.sin(aa) * 1.5, rz: -Math.cos(aa) * 1.5, material: petal, shadow: false });
        }
      }
    } else if (sp === 1) {             // 튤립 — 잔 모양 꽃
      var cols = [0xe2483c, 0xf2a03c, 0xf07aa8, 0xd24a7a];
      for (i = 0; i < n; i++) {
        var p1 = place(i, n, rr * 0.8);
        MV.cyl(g, 0.022, 0.028, 0.42, null, p1[0], 0.21, p1[1], { seg: 5, material: stem });
        MV.sph(g, 0.09, null, p1[0], 0.47, p1[1], { sy: 1.35, material: MV.mat(cols[i % 4], { rough: 0.8 }), wseg: 6, hseg: 5 });
        MV.box(g, 0.19, 0.03, 0.19, null, p1[0], 0.3, p1[1], { material: stem, shadow: false });
      }
    } else if (sp === 2) {             // 라벤더 — 회록색 잎 + 보라 이삭
      for (i = 0; i < n * 2; i++) {
        var p2 = place(i, n * 2, rr);
        MV.cyl(g, 0.018, 0.03, 0.5 + (i % 3) * 0.12, null, p2[0], (0.5 + (i % 3) * 0.12) / 2, p2[1], { seg: 4, material: MV.mat(0x8aa87a, { rough: 0.9 }) });
        MV.sph(g, 0.06, null, p2[0], 0.62 + (i % 3) * 0.12, p2[1], { sy: 2.6, material: MV.mat(i % 2 ? 0x8a6ab8 : 0x9a7ac8, { rough: 0.85 }), wseg: 5, hseg: 4 });
      }
      MV.sph(g, rr * 0.9, null, 0, 0.12, 0, { sy: 0.35, material: MV.mat(0x7f9a6a, { rough: 0.95 }), wseg: 7, hseg: 4 });
    } else if (sp === 3) {             // 코스모스 — 가는 줄기, 바람에 흔들리는 작은 꽃
      for (i = 0; i < n; i++) {
        var p3 = place(i, n * 1.4, rr);
        var h3 = 0.75 + (i % 4) * 0.13;
        MV.cyl(g, 0.014, 0.02, h3, null, p3[0], h3 / 2, p3[1], { seg: 4, material: stem });
        MV.sph(g, 0.07, null, p3[0], h3 + 0.03, p3[1], { sy: 0.45, material: MV.mat([0xf28ab8, 0xf6f2e8, 0xe05a8a][i % 3], { rough: 0.85 }), wseg: 6, hseg: 4 });
      }
    } else {                            // 수국 — 낮은 덤불에 큰 꽃송이
      MV.sph(g, rr * 0.75, null, 0, 0.3, 0, { sy: 0.55, material: MV.mat(0x4f8a4a, { rough: 0.92 }), wseg: 8, hseg: 5 });
      for (i = 0; i < Math.max(4, n / 2); i++) {
        var p4 = place(i, Math.max(4, n / 2), rr * 0.8);
        MV.sph(g, 0.2, null, p4[0], 0.5 + (i % 2) * 0.08, p4[1],
          { material: MV.mat([0x7a9ad8, 0x9a8ad0, 0xd88ab8][i % 3], { rough: 0.85 }), wseg: 6, hseg: 5 });
      }
    }
    MV.flatten(g);
    return g;
  };

  MV.bench = function (x, z, ry) {
    MV.logProp('bench', x, z, 0.75);
    var g = MV.group(MV.root, x, 0, z, ry);
    var wood = MV.mat(0xc08a55, { rough: 0.88 });
    var wood2 = MV.mat(0xa97745, { rough: 0.9 });
    var frame = MV.mat(0x585049, { metal: 0.5, rough: 0.5 });
    MV.rbox(g, 1.5, 0.1, 0.54, 0.03, null, 0, 0.62, 0, { material: wood });
    MV.rbox(g, 1.46, 0.45, 0.09, 0.03, null, 0, 0.86, -0.24, { material: wood2, rx: -0.12 });
    [-0.6, 0.6].forEach(function (sx) {
      MV.box(g, 0.09, 0.6, 0.48, null, sx, 0.3, 0, { material: frame });
      MV.box(g, 0.075, 0.62, 0.075, null, sx, 0.92, -0.27, { material: frame, rx: -0.12 });
    });
    return g;
  };

  MV.lamp = function (x, z, h) {
    h = h || 2.3;
    MV.logProp('lamp', x, z, 0.22);
    var g = MV.group(MV.root, x, 0, z, 0);
    var pole = MV.mat(0x4d4238, { metal: 0.55, rough: 0.5 });
    // 화강석 기단 → 홈 파인 기둥 → 팔 → 등롱 → 꼭지
    MV.cyl(g, 0.17, 0.21, 0.16, null, 0, 0.08, 0, { material: MV.mat(0xbdb6a8, { rough: 0.9 }), seg: 10 });
    MV.cyl(g, 0.055, 0.085, h - 0.1, null, 0, h / 2 + 0.06, 0, { material: pole, seg: 10 });
    MV.cyl(g, 0.085, 0.075, 0.1, null, 0, 0.36, 0, { material: pole, seg: 10 });
    MV.cyl(g, 0.075, 0.085, 0.1, null, 0, h - 0.42, 0, { material: pole, seg: 10 });
    // 등 아래 빛 웅덩이 — 밤에만 보이게 applyTime 이 켠다.
    var pool = new T.Mesh(new T.CircleGeometry(1.55, 24),
      new T.MeshBasicMaterial({ color: 0xffd88a, transparent: true, opacity: 0, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.035;
    pool.renderOrder = 1;
    g.add(pool);
    MV.pools = MV.pools || [];
    MV.pools.push(pool);
    // 등롱 — 유리 4면 + 쇠 틀
    var lantern = MV.group(g, 0, h + 0.02, 0, 0);
    MV.cyl(lantern, 0.19, 0.19, 0.03, null, 0, -0.16, 0, { material: pole, seg: 6 });
    var bulb = new T.Mesh(MV.sphGeo(0.17, 12, 10),
      new T.MeshStandardMaterial({ color: 0xfff8e0, emissive: 0xffca6e, emissiveIntensity: 1.3, roughness: 0.3 }));
    bulb.position.y = 0.03;
    lantern.add(bulb);
    var cage = new T.Mesh(MV.cylGeo(0.2, 0.2, 0.36, 4), MV.mat(0x6b5a49, { metal: 0.6, rough: 0.4, transparent: true, opacity: 0.16 }));
    cage.position.y = 0.03;
    lantern.add(cage);
    MV.cone(lantern, 0.27, 0.18, null, 0, 0.27, 0, { material: pole, seg: 4, ry: Math.PI / 4 });
    MV.sph(lantern, 0.045, null, 0, 0.39, 0, { material: MV.mat(0xffd166, { metal: 0.6, rough: 0.4 }) });
    MV.lampGlass = MV.lampGlass || [];
    MV.lampGlass.push(bulb);
    return g;
  };

  // ---------------------------------------------------------------- 반복 소품(인스턴싱)
  // 같은 지오메트리·재질의 작은 소품을 InstancedMesh 하나로 묶는다 — 그리기 호출을 아낀다.
  // items: [{x,y,z,rx,ry,rz,sx,sy,sz}] (부모 그룹의 지역 좌표)
  var _im = new T.Matrix4(), _iq = new T.Quaternion(), _ie = new T.Euler(), _iv = new T.Vector3(), _is = new T.Vector3();
  // 점 (px,pz) 에서 선분 (ax,az)-(bx,bz) 까지의 거리 — 소품을 길 위에 놓지 않을 때 쓴다.
  MV.distToSeg = function (px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var L2 = dx * dx + dz * dz || 1e-9;
    var t = ((px - ax) * dx + (pz - az) * dz) / L2;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  };

  MV.inst = function (parent, geo, mat, items, o) {    o = o || {};
    if (!items || !items.length) return null;
    var m = new T.InstancedMesh(geo, mat, items.length);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      _ie.set(it.rx || 0, it.ry || 0, it.rz || 0);
      _iq.setFromEuler(_ie);
      _iv.set(it.x || 0, it.y || 0, it.z || 0);
      var s = it.s === undefined ? 1 : it.s;
      _is.set(it.sx === undefined ? s : it.sx, it.sy === undefined ? s : it.sy, it.sz === undefined ? s : it.sz);
      _im.compose(_iv, _iq, _is);
      m.setMatrixAt(i, _im);
    }
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = o.receive !== false;
    parent.add(m);
    return m;
  };

  // 덤불 — 낮은 잎 덩어리 몇 개(서로 다른 초록).
  //  좌표가 **집 템플릿의 로컬 값**이라 검사용 소품 목록에는 넣지 않는다(월드 좌표가 아니다).
  MV.bush = function (parent, x, z, s, col) {
    s = s || 1;
    var g = MV.group(parent, x, 0, z, (x + z) % 3);
    var cA = MV.mat(col || 0x63a858, { flat: true, rough: 0.95 });
    var cB = MV.mat(0x54994c, { flat: true, rough: 0.95 });
    [[0, 0.26, 0, 1], [0.3, 0.2, 0.16, 0.72], [-0.26, 0.2, -0.1, 0.66], [0.05, 0.22, -0.28, 0.6]].forEach(function (p, i) {
      var m = new T.Mesh(new T.IcosahedronGeometry(0.34, 0), i % 2 ? cB : cA);
      m.position.set(p[0] * s, p[1] * s, p[2] * s);
      m.scale.setScalar(p[3] * s);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    });
    return g;
  };

  // 꽃밭 — 작은 꽃 송이를 인스턴싱 하나로.
  MV.flowers = function (parent, x, z, r, n, cols, seed) {
    MV.logProp('flower', x, z, r);
    var items = [], stems = [];
    seed = seed || 1;
    for (var i = 0; i < n; i++) {
      var a = (i * 2.399 + seed) % (Math.PI * 2);
      var rr = r * Math.sqrt((i + 0.5) / n);
      items.push({ x: Math.cos(a) * rr, y: 0.11 + (i % 3) * 0.02, z: Math.sin(a) * rr });
      stems.push({ x: Math.cos(a) * rr, y: 0.05, z: Math.sin(a) * rr, sx: 1, sy: 1, sz: 1 });
    }
    var g = MV.group(parent, x, 0, z, 0);
    MV.inst(g, MV.sphGeo(0.055, 5, 4), MV.mat(cols[0], { rough: 0.85 }), items, { shadow: false });
    // 색을 섞기 위해 두세 색은 따로 묶는다.
    for (var c = 1; c < cols.length; c++) {
      var pick = items.filter(function (it, k) { return k % cols.length === c; });
      if (pick.length) MV.inst(g, MV.sphGeo(0.055, 6, 5), MV.mat(cols[c], { rough: 0.85 }), pick, { shadow: false });
    }
    return g;
  };

  // 낮은 울타리(울타리 안 집 마당) — 기둥·가로대·넬판.
  MV.fence = function (parent, x, z, w, d, col, o) {
    o = o || {};
    var g = MV.group(parent, x, 0, z, o.ry || 0);
    var wood = MV.mat(col || 0xf6ecd8, { rough: 0.85 });
    var n = Math.max(2, Math.round(w / 0.34));
    var items = [];
    for (var i = 0; i <= n; i++) {
      items.push({ x: -w / 2 + i * (w / n), y: 0.26, z: 0 });
      items.push({ x: -w / 2 + i * (w / n), y: 0.26, z: d });
    }
    MV.inst(g, MV.boxGeo(0.07, 0.52, 0.07), wood, items, { shadow: false });
    [0, d].forEach(function (zz) {
      MV.box(g, w + 0.08, 0.055, 0.05, null, 0, 0.4, zz, { material: wood, shadow: false });
      MV.box(g, w + 0.08, 0.05, 0.045, null, 0, 0.14, zz, { material: wood, shadow: false });
    });
    [-w / 2, w / 2].forEach(function (xx) {
      MV.box(g, 0.05, 0.055, d, null, xx, 0.4, d / 2, { material: wood, shadow: false });
    });
    return g;
  };

  // 길가 연석 — 띠를 따라 돌을 일정 간격으로.
  MV.curbs = function (points, halfW, y, col, step) {
    step = step || 0.42;
    var geo = MV.boxGeo(0.34, 0.11, 0.16);
    var mat = MV.mat(col || 0xd8c8a8, { rough: 0.92 });
    var sides = [1, -1], made = 0;
    for (var s = 0; s < 2; s++) {
      var items = [];
      for (var i = 0; i < points.length - 1; i++) {
        var p = points[i], q = points[i + 1];
        var dx = q[0] - p[0], dz = q[1] - p[1];
        var L = Math.hypot(dx, dz);
        if (L < 0.01) continue;
        var nx = -dz / L, nz = dx / L;
        var n = Math.max(1, Math.round(L / step));
        var ry = -Math.atan2(dz, dx);
        for (var k = 0; k < n; k++) {
          var t = (k + 0.5) / n;
          items.push({ x: p[0] + dx * t + nx * halfW * sides[s], y: y, z: p[1] + dz * t + nz * halfW * sides[s], ry: ry });
        }
      }
      if (items.length) { MV.inst(MV.root, geo, mat, items, { shadow: false }); made++; }
    }
    return made;
  };

  MV.manhole = function (x, z) {
    MV.logProp('manhole', x, z, 0.36);
    var m = new T.Mesh(new T.CircleGeometry(0.36, 18), MV.mat(0x6a6b66, { metal: 0.5, rough: 0.7 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.03, z);
    m.receiveShadow = true;
    MV.root.add(m);
    var ring = new T.Mesh(new T.TorusGeometry(0.36, 0.035, 5, 18), MV.mat(0x55564f, { metal: 0.5, rough: 0.7 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.035, z);
    MV.root.add(ring);
    return m;
  };

  MV.puddle = function (x, z, r) {
    var m = new T.Mesh(new T.CircleGeometry(r, 20),
      new T.MeshStandardMaterial({ color: 0xa8d8e0, roughness: 0.08, metalness: 0.45, transparent: true, opacity: 0.55 }));
    m.rotation.x = -Math.PI / 2;
    m.scale.set(1, 0.62, 1);
    m.position.set(x, 0.028, z);
    MV.root.add(m);
    return m;
  };

  // 밤이 되면 가로등 아래 빛 웅덩이를 켠다(applyTime 이 부른다).
  MV.setNight = function (night, k) {
    k = k === undefined ? (night ? 1 : 0) : k;
    if (MV.pools) MV.pools.forEach(function (p) { p.material.opacity = 0.30 * k; p.visible = k > 0.02; });
  };
})();
