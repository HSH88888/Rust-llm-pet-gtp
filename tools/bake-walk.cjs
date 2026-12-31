// v5.12.0 — 🚶 걸을 수 있는 곳 지도 굽기 (마을 모양을 바꾸면 다시 한 번 돌린다)
//   python3 -m http.server 8000 -d docs   를 켜 두고
//   node tools/bake-walk.cjs web/site/walk.dat      (playwright 필요)
//
//  실제 3D 마을을 하늘에서 내려다보며 0.5m 칸마다 발밑 높이를 잰다. 2m 보다 높은 것(나무 잎·지붕·고가)은 걷어 내고 본다.
//  수덕사만은 3단 마당이 2.85m 라 3.05m 까지 본다(v5.13.2).
//  칸 값: 0..200 = 바닥 높이(cm, 땅 기준) · 201..252 = 2.05m 부터 5cm 씩 · 253 = 허공 · 254 = 물 · 255 = 벽(건물·기둥·나무 줄기 속)
//  파일: 'WALK' · 판 1 · 층 수 · 층마다 [x0 z0 가로 세로 (i32)] · 칸들 → 전부 gzip
'use strict';
const fs = require('fs'), zlib = require('zlib');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const out = process.argv[2] || 'web/site/walk.dat', url = process.argv[3] || 'http://127.0.0.1:8000/index.html';
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 400, height: 400 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(url + '?ws=ws://127.0.0.1:1/ws');
  await p.waitForFunction(() => window.RustPet && RustPet.isReady() && document.getElementById('boot').hidden, null, { timeout: 200000 });
  await p.evaluate(() => {
    const T = THREE, S = MV.scene, R = MV.renderer;
    const piers = MV.tour.ports.map((q) => q.g);      // 움직이는 것은 빼고, 선착장은 넣는다
    MV.actors.children.forEach((o) => { if (piers.indexOf(o) < 0) o.visible = false; }); S.updateMatrixWorld(true);
    const vis = [];
    S.traverseVisible((o) => { if (o.isMesh || o.isSprite || o.isLine || o.isPoints) vis.push(o); });
    const water = [], solid = [];
    vis.forEach((o) => {
      if (!o.isMesh) return;
      const m = [].concat(o.material)[0], c = m.color || new T.Color(0);
      const tex = m.map && (m.map === MV.lakeTex || m.map === MV.bigLakeTex);
      const cyan = c.b > 0.55 && c.b > c.r + 0.25 && c.g > c.r;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const flat = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (tex || (cyan && flat.max.y - flat.min.y < 0.5)) water.push(o);
      else if (!m.transparent) solid.push(o);
    });
    const N = 1050, gtex = {};
    const mat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { up: { value: 0 }, fl: { value: null }, g: { value: null }, org: { value: new T.Vector4() }, base: { value: 0 }, wet: { value: 0 } },
      vertexShader: 'attribute vec3 color; varying vec3 wp; varying vec3 vc; varying vec3 wn; void main(){ vec4 q=vec4(position,1.); vec3 n=normal;\n#ifdef USE_INSTANCING\n q=instanceMatrix*q; n=mat3(instanceMatrix)*n;\n#endif\n vec4 w=modelMatrix*q; wn=mat3(modelMatrix)*n; wp=w.xyz; vc=color; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform sampler2D g; uniform vec4 org; uniform float base; uniform float wet; uniform float up; uniform sampler2D fl; varying vec3 wp; varying vec3 vc; varying vec3 wn;'
        + 'float at(ivec2 i){ return texelFetch(g, clamp(i, ivec2(0), textureSize(g,0)-1), 0).r; }'
        + 'void main(){ vec2 q=(wp.xz-org.xy); vec2 f=fract(q); ivec2 i=ivec2(floor(q)); float gy=base; if(base<1.) gy=mix(mix(at(i),at(i+ivec2(1,0)),f.x),mix(at(i+ivec2(0,1)),at(i+ivec2(1,1)),f.x),f.y);'
        + ' float h=wp.y-gy; if(up>.5){ float f0=texelFetch(fl, ivec2(gl_FragCoord.xy), 0).r*255.; f0=f0>200.5?2.+(f0-200.)*.05:f0/100.; if(h<f0+.75||gl_FrontFacing!=(up<1.5)) discard; float q=min(h,250.)*256.; gl_FragColor=vec4(floor(q/256.)/255., floor(mod(q,256.))/255., 0., 1.); return; } if(h>(base<1.&&distance(wp.xz,vec2(415.,380.))<54.?3.05:2.0)||h<-3.||(wet>.5&&h<-.005)) discard; bool cy=vc.b>.45&&vc.b>vc.r+.22&&vc.g>vc.r&&h<.7&&normalize(wn).y>.95;'
        + ' gl_FragColor=vec4((h>2.?200.+(h-2.)/.05:max(h,0.)*100.)/255., gl_FrontFacing?0.:1., (wet>.5||cy)?1.:0., 1.); }' });
    S.overrideMaterial = mat; S.background = null; S.fog = null;
    R.setPixelRatio(1); R.setClearColor(0x000000, 0); R.shadowMap.enabled = false;
    const N2 = N * 2, rt0 = new T.WebGLRenderTarget(N2, N2, { depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), rt = new T.WebGLRenderTarget(N2, N2, { depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const cam = new T.OrthographicCamera(-N / 2, N / 2, N / 2, -N / 2, 1, 900); cam.up.set(0, 0, -1);
    window.bakeTile = (x0, z0, base) => {
      // 땅 높이(언덕·다리) 1m 격자
      const M = N + 2, a = new Float32Array(M * M);
      if (!base) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = x0 + i, z = z0 + j; a[j * M + i] = MV.walkBase(x, z); }
      const t = new T.DataTexture(a, M, M, T.RedFormat, T.FloatType); t.needsUpdate = true;
      mat.uniforms.g.value = t; mat.uniforms.org.value.set(x0, z0, 0, 0); mat.uniforms.base.value = base;
      cam.position.set(x0 + N / 2, base ? base + 60 : 500, z0 + N / 2); cam.lookAt(x0 + N / 2, 0, z0 + N / 2); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const buf = [];
      S.background = null; S.overrideMaterial = mat; MV.dome.visible = false; R.setClearColor(0x000000, 0);
      // 0 = 발밑 · 1 = 물 · 2·3 = 발밑 75cm 위에서 올려다보기 — 하늘을 보는 면(2)이 땅을 보는 면(3)보다 먼저 나오면 건물 속이다
      for (const w of [0, 1, 2, 3]) {
        const up = w > 1;
        mat.uniforms.up.value = up ? w - 1 : 0; mat.uniforms.fl.value = up ? rt0.texture : null; mat.depthFunc = up ? T.GreaterEqualDepth : T.LessEqualDepth; R.state.buffers.depth.setClear(up ? 0 : 1);
        vis.forEach((o) => { o.layers.set(5); }); (w === 1 ? water : solid).forEach((o) => { o.layers.set(0); o.frustumCulled = false; });
        mat.uniforms.wet.value = w === 1 ? 1 : 0; R.setRenderTarget(w ? rt : rt0); R.clear(); R.render(S, cam);
        const u = new Uint8Array(N2 * N2 * 4); R.readRenderTargetPixels(w ? rt : rt0, 0, 0, N2, N2, u); buf.push(u);
      }
      t.dispose();
      let solidIn = new Uint8Array(N2 * N2);
      const o = new Uint8Array(N2 * N2), s = buf[0], w = buf[1], u = buf[2], d = buf[3];
      for (let y = 0; y < N2; y++) for (let x = 0; x < N2; x++) { const k = ((N2 - 1 - y) * N2 + x) * 4; if (u[k + 3] > 0 && (!d[k + 3] || u[k] * 256 + u[k + 1] <= d[k] * 256 + d[k + 1] + (base ? 4 : 20))) solidIn[y * N2 + x] = 1; }
      // 폭 2.5m 가 안 되는 것(케이블·돔의 가는 고리)은 건물이 아니다 — 깎았다가 다시 부풀린다
      const morph = (src, all) => { let a = src; for (const st of [1, N2]) { const q = new Uint8Array(a.length); for (let i = 2 * st; i < a.length - 2 * st; i++) { const n = a[i] + a[i - st] + a[i + st] + a[i - 2 * st] + a[i + 2 * st]; q[i] = all ? (n === 5 ? 1 : 0) : (n ? 1 : 0); } a = q; } return a; };
      solidIn = morph(morph(solidIn, true), false);
      for (let y = 0; y < N2; y++) for (let x = 0; x < N2; x++) {
        const k = ((N2 - 1 - y) * N2 + x) * 4, hill = !base && a[(y >> 1) * M + (x >> 1)] > 0.5;
        const has = s[k + 3] > 0, h = has ? s[k] : -1, wet = w[k + 3] > 0 && w[k] >= h - 2;
        let v;
        if ((has && s[k + 1] > 100) || solidIn[y * N2 + x]) v = 255;
        else if ((wet || (has && s[k + 2] > 100)) && !hill) v = 254;
        else if (!has) v = base ? 253 : 0;
        else v = hill ? (h > 140 ? 255 : 0) : h > 200 ? h : Math.round(h / 5) * 5;
        o[y * N2 + x] = v;
      }
      let str = ''; for (let i = 0; i < o.length; i += 32768) str += String.fromCharCode.apply(null, o.subarray(i, i + 32768));
      return btoa(str);
    };
  });
  const N2 = 2100;
  const layer = async (x0, z0, tiles, base) => {
    const W = N2 * tiles, g = Buffer.alloc(W * W);
    for (let j = 0; j < tiles; j++) for (let i = 0; i < tiles; i++) {
      const t = Buffer.from(await p.evaluate(([x, z, b]) => bakeTile(x, z, b), [x0 + i * 1050, z0 + j * 1050, base]), 'base64');
      for (let y = 0; y < N2; y++) t.copy(g, (j * N2 + y) * W + i * N2, y * N2, y * N2 + N2);
      console.log('타일', i, j, base);
    }
    return { x0, z0, W, H: W, g };
  };
  const HAB = await p.evaluate(() => MV.rocket.HAB);
  const L = [await layer(-380, -600, 2, 0)];
  let sp = await layer(HAB[0] - 525, HAB[2] - 525, 1, HAB[1]);
  { // 우주는 가운데 600m 만 남긴다
    const q = 1240, o = (N2 - q) / 2, g = Buffer.alloc(q * q); for (let y = 0; y < q; y++) sp.g.copy(g, y * q, (y + o) * N2 + o, (y + o) * N2 + o + q);
    sp = { x0: HAB[0] - 310, z0: HAB[2] - 310, W: q, H: q, g };
  }
  L.push(sp);
  await b.close();
  // 작은 돌·꽃처럼 1m² 도 안 되는 낮은 것(45cm 이하)은 없는 셈 친다 — 로봇이 덜컥거리지 않게
  for (const l of L) {
    const seen = new Uint8Array(l.g.length), st = [];
    for (let i = 0; i < l.g.length; i++) {
      if (seen[i] || l.g[i] < 10 || l.g[i] > 45) continue;
      st.length = 0; st.push(i); seen[i] = 1;
      for (let k = 0; k < st.length && st.length < 200; k++) for (const d of [1, -1, l.W, -l.W]) { const n = st[k] + d; if (n >= 0 && n < l.g.length && !seen[n] && l.g[n] >= 10 && l.g[n] <= 252) { seen[n] = 1; st.push(n); } }
      if (st.length < 5 && st.every((n) => l.g[n] <= 45)) for (const n of st) l.g[n] = 0;
    }
  }
  const head = Buffer.alloc(8 + L.length * 16); head.write('WALK', 0); head.writeUInt16LE(1, 4); head.writeUInt16LE(L.length, 6);
  L.forEach((l, i) => { [l.x0, l.z0, l.W, l.H].forEach((v, k) => head.writeInt32LE(v, 8 + i * 16 + k * 4)); });
  // 작은 물(15m² 미만)은 물이 아니라 하늘색 물건이나 지나가던 그림자다 — 바닥으로 되돌린다(v5.14.0)
  L.forEach((l) => {
    const seen = new Uint8Array(l.g.length);
    for (let i = 0; i < l.g.length; i++) {
      if (l.g[i] !== 254 || seen[i]) continue;
      const lot = [i]; seen[i] = 1;
      for (let k = 0; k < lot.length; k++) { const c = lot[k], x = c % l.W; [[c - 1, x > 0], [c + 1, x < l.W - 1], [c - l.W, c >= l.W], [c + l.W, c + l.W < l.g.length]].forEach(([n, ok]) => { if (ok && l.g[n] === 254 && !seen[n]) { seen[n] = 1; lot.push(n); } }); }
      if (lot.length < 60) lot.forEach((c) => { l.g[c] = 0; });
    }
  });
  // 판자 틈으로 새어 찍힌 구멍 — 이웃 여덟 중 여섯이 0.25m 넘게 높으면 이웃 높이로 메운다(v5.14.0). 그대로 두면 발이 빠져 못 나온다
  const tall = (v) => v <= 200 ? v / 100 : v <= 252 ? 2 + (v - 200) * 0.05 : -9;
  L.forEach((l) => {
    for (let pass = 0; pass < 2; pass++) {
      const src = Uint8Array.from(l.g);
      for (let j = 1; j < l.H - 1; j++) for (let i = 1; i < l.W - 1; i++) {
        const c = j * l.W + i, f = tall(src[c]);
        if (f < 0) continue;
        const near = [-1, 1, -l.W, l.W, -l.W - 1, 1 - l.W, l.W - 1, l.W + 1].map((d) => src[c + d]).filter((v) => v <= 252).sort((a, b) => a - b);
        if (near.filter((v) => tall(v) > f + 0.25).length >= 6) l.g[c] = near[near.length >> 1];
      }
    }
  });
  const raw = Buffer.concat([head, ...L.map((l) => l.g)]), gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(out, gz); console.log(out, raw.length, '→', gz.length);
})();
