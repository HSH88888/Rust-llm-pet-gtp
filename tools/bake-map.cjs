'use strict';
// 🗺 확대 지도 그림을 찍는다 — 3D 마을을 바로 위에서 내려다본 210m 칸(한 변 840px). python3 tools/bake-map.py 가 webp 로 줄인다.
//  먼저 docs/ 를 8000 번으로 띄운다:  (cd docs && python3 -m http.server 8000)
//  실행:  node tools/bake-map.cjs <임시 폴더> [칸 번호 시작] [끝]      (0..99 = 땅, 100..108 = 우주 마을)
const fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
(async () => {
  const dir = process.argv[2] || 'map-tiles', from = +(process.argv[3] || 0), to = +(process.argv[4] || 108);
  fs.mkdirSync(dir, { recursive: true });
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 240 } });
  await p.goto('http://127.0.0.1:8000/index.html?ws=ws://127.0.0.1:9/ws');
  await p.waitForFunction(() => window.RustPet && RustPet.isReady() && document.getElementById('boot').hidden, null, { timeout: 200000 });
  await p.waitForTimeout(3000);
  await p.evaluate(() => {
    window.requestAnimationFrame = () => 0;                       // 마을을 멈춘다 — 칸마다 빛이 달라지지 않게
    const T = THREE, S = MV.scene, keep = MV.tour.ports.map((q) => q.g);
    S.fog = null;
    MV.actors.children.forEach((o) => { if (keep.indexOf(o) < 0) o.visible = false; });
    S.traverse((o) => { if (o.isSprite || o.isPoints || MV.cloudMats.indexOf(o.material) >= 0) o.visible = false; if (o.isLight && o.castShadow) o.castShadow = false; });
    const n = 1680, rt = new T.WebGLRenderTarget(n, n); rt.texture.encoding = MV.renderer.outputEncoding;
    window.tile = (x, z, w, y, far) => {
      const c = new T.OrthographicCamera(-w / 2, w / 2, w / 2, -w / 2, 1, far); c.up.set(0, 0, -1); c.position.set(x, y, z); c.lookAt(x, 0, z); c.updateMatrixWorld();
      const R = MV.renderer; R.setRenderTarget(rt); R.clear(); R.render(S, c);
      const a = new Uint8Array(n * n * 4); R.readRenderTargetPixels(rt, 0, 0, n, n, a); R.setRenderTarget(null);
      const k = document.createElement('canvas'); k.width = k.height = n; const g = k.getContext('2d'), d = g.createImageData(n, n);
      for (let j = 0; j < n; j++) d.data.set(a.subarray((n - 1 - j) * n * 4, (n - j) * n * 4), j * n * 4);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
      g.putImageData(d, 0, 0); return k.toDataURL('image/jpeg', 0.93);
    };
  });
  for (let k = from; k <= to; k++) {
    const sky = k >= 100, q = sky ? k - 100 : k, m = sky ? 3 : 10, w = sky ? 620 / 3 : 210;
    const x = (sky ? 895 : -380) + w * (q % m + 0.5), z = (sky ? -370 : -600) + w * ((q / m | 0) + 0.5);
    const u = await p.evaluate(([x, z, w, y, f]) => window.tile(x, z, w, y, f), [x, z, w, sky ? 1811 : 420, sky ? 60 : 500]);
    fs.writeFileSync(path.join(dir, (sky ? 's' : 'g') + q + '.jpg'), Buffer.from(u.split(',')[1], 'base64'));
  }
  await b.close();
})();
