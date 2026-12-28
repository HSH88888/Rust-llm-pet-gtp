// 솔빛산. The local +Z axis points downhill, towards the village.
(function(M,T){
  'use strict';
  const pi=Math.PI, tau=2*pi, group=M.group, box=M.box, cyl=M.cyl;
  const stone=0xe6ceab, white=0xfff7df, slate=0x354861, cedar=0x873b26;
  const gold=0xffbd47, aqua=0x267985, glass=0x286899;
  let root;
  const span=Math.sqrt(5), rise=5, centerZ=380, court=17*Math.sqrt(10);
  function naturalScale(g){g.scale.set(1/span,1/rise,1/span);}
  const step=3, size=88, heights=new Float32Array((size+1)**2);
  const trails=[];
  let seed=63;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  function smooth(a,b,d){let t=Math.min(1,Math.max(0,(d-a)/(b-a)));return t*t*(3-2*t);}
  function hill(x,z){
    let ridge=Math.max(0,1-Math.hypot(x/116,z/91));
    let h=65*ridge**1.44;
    for(const [px,pz,r,y] of [[-51,-14,47,34],[48,-19,53,31],[14,-48,42,24]]){
      h+=y*Math.max(0,1-Math.hypot(x-px,z-pz)/r)**1.45;
    }
    h+=Math.min(1,h/10)*(1.9*Math.sin(x*.19+z*.13)+1.1*Math.cos(z*.33)+rand()*1.4);
    h*=1-smooth(59,84,z);
    // Level the two foothill gardens and the temple terrace.
    for(const s of [-1,1])h*=smooth(20,36,Math.hypot(x-s*59,z-79));
    h=21+(h-21)*smooth(19,43,Math.hypot(x,z-43));
    return 61+(h-61)*smooth(6,14,Math.hypot(x,z));
  }
  function mesh(parent,verts,indices,mat,colors){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);m.receiveShadow=true;m.userData.noMerge=true;
    parent.add(m);return m;
  }
  function terrain(){
    const v=[],idx=[],colors=[];
    for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
      let x=(i-size/2)*step,z=(j-size/2)*step,k=j*(size+1)+i;
      let h=heights[k]=hill(x,z);
      v.push(x,h-(h>0?.025:.15),z);
      let color=new T.Color(0x65aa43).lerp(new T.Color(0x246244),smooth(0,26,h))
        .lerp(new T.Color(0x818b82),smooth(28,48,h)).lerp(new T.Color(0xe1ebe6),smooth(49,61,h));
      color.multiplyScalar(.91+.12*rand());colors.push(color.r,color.g,color.b);
      if(i && j)idx.push(k-size-2,k-1,k-size-1,k,k-size-1,k-1);
    }
    mesh(root,v,idx,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1}),colors);
  }
  // Interpolate the actual triangles for the path, trees and camera.
  function ground(x,z){
    let u=x/step+size/2,v=z/step+size/2,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=size||j>=size)return 0;
    u-=i;v-=j;
    const k=j*(size+1)+i,a=heights[k],b=heights[k+1],c=heights[k+size+1],d=heights[k+size+2];
    return u+v<=1?a+(b-a)*u+(c-a)*v:d+(b-d)*(1-v)+(c-d)*(1-u);
  }
  M.ridgeHeight=(x,z)=>rise*ground((80-x)/span,(centerZ-z)/span);
  function trail(points,w){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],0,p[1])));
    const v=[],idx=[],n=Math.ceil(curve.getLength()*2.4);
    for(let i=0;i<=n;i++){
      let p=curve.getPointAt(i/n),t=curve.getTangentAt(i/n);
      trails.push([p.x,p.z]);
      for(let j=0;j<=6;j++){
        let f=(j-3)*w/3,x=p.x+t.z*f,z=p.z-t.x*f,k=v.length/3;
        v.push(x,ground(x,z)+.036,z);
        if(i&&j)idx.push(k-8,k-1,k-7,k,k-7,k-1);
      }
    }
    mesh(root,v,idx,new T.MeshStandardMaterial({color:0xeac388,side:T.DoubleSide,roughness:1}));
  }
  function garden(x,z,r){
    const g=group(root,x,ground(x,z),z,0);
    naturalScale(g);
    cyl(g,r,r+.6,.45,0x93b757,0,.09,0,{seg:48});
    cyl(g,r-2,r-1.8,.23,0xdbbc88,0,.26,0,{seg:48});
    for(const s of [-1,1]){
      for(let i=0;i<5;i++){
        let a=.38+i*.45;
        pine(g,s*Math.sin(a)*(r-.9),.29,Math.cos(a)*(r-.9),3+rand()*2);
      }
      for(let i=0;i<12;i++){
        let a=.36+i*.071;
        M.sph(g,.65,0x408947,s*Math.sin(a)*(r-3),.59,Math.cos(a)*(r-3));
        M.sph(g,.26,i%2?0xff919f:0xffdb58,s*Math.sin(a)*(r-3),1.14,Math.cos(a)*(r-3));
      }
    }
    return g;
  }
  function pine(g,x,y,z,h){
    cyl(g,.16,.26,h*.58,0x714328,x,y+h*.19,z,{seg:6});
    for(let k=0;k<3;k++)M.cone(g,h*(.31-k*.057),h*.56,[0x18523e,0x277451,0x429357][k],x,y+h*(.43+k*.19),z,{seg:7});
  }
  function cross(g,x,y,z,s){
    box(g,.21*s,2.6*s,.21*s,gold,x,y+1.2*s,z);
    box(g,1.57*s,.22*s,.23*s,gold,x,y+1.68*s,z);
  }
  function arch(g,x,y,z,w,h,color){
    box(g,w,h-w*.5,.16,color,x,y+(h-w*.5)/2,z);
    cyl(g,w/2,w/2,.17,color,x,y+h-w*.5,z,{rx:pi/2,seg:20});
  }
  function gable(g,w,h,d,wall,roof){
    box(g,w,h,d,wall,0,h/2+.4,0);
    const shape=new T.Shape();shape.moveTo(-w/2,0);shape.lineTo(0,w*.39);shape.lineTo(w/2,0);
    const top=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),M.mat(wall));
    top.position.set(0,h+.39,-d/2);g.add(top);
    for(const s of [-1,1]){
      box(g,w*.71,.42,d+1.1,roof,s*w*.26,h+.43+w*.187,0,{rz:-s*.663});
      const side=group(g,s*w/2,0,0,s*pi/2);
      for(let i=-2;i<=2;i++){
        const x=i*d/5.4;
        arch(side,x,1.8,.05,1.7,h*.61,slate);
        arch(side,x,2,.15,1.33,h*.54,0x458eb2);
        box(side,.12,h*.49,.15,stone,x,2+h*.24,.26);
      }
    }
  }
  function cathedral(){
    const g=garden(-59,79,17);
    gable(g,12,11,17,stone,slate);
    for(const s of [-1,1]){
      const t=group(g,s*6.6,0,6,0);
      box(t,4.1,15,4.6,0xccab82,0,7.84,0);
      for(const y of [1,9,15.4])box(t,4.6,.5,5,white,0,y,0);
      for(const y of [3,10.2])arch(t,0,y,2.34,1.95,4,glass);
      for(const k of [-1,1])box(t,.4,14,.48,white,k*1.8,7.55,2.28);
      M.cone(t,3.37,8.1,slate,0,19.61,0,{seg:4,ry:pi/4});
      cross(t,0,23.54,0,.92);
    }
    cross(g,0,16,0,.82);
    arch(g,0,.4,8.57,4.6,6.1,white);arch(g,0,.4,8.72,3.8,5.6,cedar);
    box(g,.09,5.25,.12,gold,0,3.03,8.84);
    const rose=group(g,0,9.6,8.72,0);
    cyl(rose,2.75,2.75,.2,white,0,0,0,{rx:pi/2,seg:32});
    cyl(rose,2.47,2.47,.21,slate,0,0,.09,{rx:pi/2,seg:32});
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      const petal=M.sph(rose,1,[0x4bb6db,0xd35272,0x8584de][i%3],1.52*Math.sin(a),1.52*Math.cos(a),.22);
      petal.scale.set(.34,.79,.1);petal.rotation.z=-a;
    }
    M.sph(rose,.62,gold,0,0,.28);
    M.textPlane(g,['은빛성당'],4.1,0,6.41,8.97,{px:92,color:'#fff2ce',bg:'#503932'});
  }
  function chapel(){
    const g=garden(59,79,15);
    gable(g,9,6.9,13,white,0xa6382c);
    arch(g,0,.4,6.58,3.1,4.5,aqua);
    arch(g,0,.4,6.73,2.54,4,cedar);
    for(const s of [-1,1])arch(g,s*3,2,6.56,1.1,3.4,glass);
    const bell=group(g,0,0,3,0);
    box(bell,3,3,3,white,0,10,0);
    for(const s of [-1,1])for(const k of [-1,1])box(bell,.35,2.9,.35,white,s*1.3,12.75,k*1.3);
    cyl(bell,.4,.97,1.55,gold,0,12.6,0,{seg:12});
    M.cone(bell,2.7,4.5,0xad3830,0,16.29,0,{seg:4,ry:pi/4});
    cross(bell,0,18.45,0,1.1);
    M.textPlane(g,['새봄교회'],4.6,0,5.94,6.8,{px:96,bg:'#24594c',color:'#fff9dc'});
    for(const s of [-1,1])for(let i=0;i<3;i++){
      let x=s*7,z=-3+i*4;
      cyl(g,.18,.28,3,cedar,x,1.7,z);
      M.sph(g,1.75,0xffa0b4,x,3.88,z);
      M.sph(g,1.12,0xffc9ca,x+s,3.54,z+.86);
    }
  }
  // A curved tiled roof with lifted corners and a raised central ridge.
  function eaves(g,w,d,y,rise){
    for(const s of [-1,1]){
      const v=[],idx=[];
      function point(u,t){
        return new T.Vector3(u*(w-.15*w*(1-t)),y+rise*(1-t)**1.8+
          .17*rise*Math.pow(u,4)*(1+1.4*t),s*t*d);
      }
      for(let i=0;i<=8;i++)for(let j=0;j<=24;j++){
        let p=point(j/12-1,i/8),k=v.length/3;v.push(p.x,p.y,p.z);
        if(i&&j)idx.push(k-26,k-1,k-25,k,k-25,k-1);
      }
      mesh(g,v,idx,new T.MeshStandardMaterial({color:0x2b3c4d,side:T.DoubleSide,roughness:.83}));
      for(let i=0;i<=24;i++){
        const pts=[];
        for(let k=0;k<=8;k++)pts.push(point(i/12-1,k/8));
        g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),8,.081,5,false),M.mat(0x506779)));
        let p=pts[8];M.sph(g,.115,gold,p.x,p.y,p.z);
      }
      for(let j=0;j<24;j++){
        let p=point((j+.5)/12-1,1);
        box(g,w/11,.25,.28,j%2?cedar:0x19736a,p.x,p.y-.17,p.z);
      }
    }
    box(g,w*1.74,.36,.45,slate,0,y+rise+.12,0);
  }
  // ──────────────── v5.9.5 — 🛕 예산 수덕사 배치 (사용자 위성 지도 그대로 · 계단식 3단 중심축) ────────────────
  //  하단 진입부: 사천왕문 → 칠층석탑 → 가로로 넓은 누각 황하정루(중앙 계단 통로)
  //  중간 마당: 금강보탑 · 왼쪽 범종각(범종)·청련당 · 오른쪽 조인정사·백련당
  //  상단 본당 마당: 삼층석탑 → 맞배지붕·주심포 대웅전(양옆 삼각 박공 벽·배흘림기둥) · 왼쪽 심우당(ㄷ자 요사채) · 오른쪽 엄화실(작은 잔디 정원)
  //  좌표: +z = 들머리(하단·서쪽), -z = 대웅전(상단·동쪽), -x = 왼쪽(북), +x = 오른쪽(남).
  const T_L2 = 1.40, T_L3 = 2.85;              // 중간 마당 · 상단 본당 마당 높이 (1단 돌마당 0.375)

  // 맞배지붕 — 용마루는 x 방향, 두 지붕면이 ±z 로 휘어 내려온다. 양 끝 삼각 박공 벽은 따로 세운다.
  function gableRoof(g, w, d, y, rise, o) {
    o = o || {};
    const nx = 18, nt = 8, lift = o.lift === undefined ? .5 : o.lift, sag = o.sag === undefined ? .22 : o.sag, zc = o.z || 0;
    function gy(u, t) {
      return y + rise * Math.pow(1 - t, 1.55) - sag * Math.pow(Math.abs(u), 3) * (1 - t) + lift * Math.pow(Math.abs(u), 3) * t * t;
    }
    for (const s of [-1, 1]) {
      const v = [], idx = [];
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nt; j++) {
        const u = i / nx * 2 - 1, t = j / nt;
        v.push(u * w / 2, gy(u, t), zc + s * t * d / 2);
        const k = i * (nt + 1) + j;
        if (i < nx && j < nt) idx.push(k, k + 1, k + nt + 2, k, k + nt + 2, k + nt + 1);
      }
      mesh(g, v, idx, new T.MeshStandardMaterial({ color: 0x2b3c4d, side: T.DoubleSide, roughness: .83 }));
      for (let i = 0; i <= 14; i++) {
        const u = i / 14 * 2 - 1, pts = [];
        for (let j = 0; j <= nt; j++) { const t = j / nt; pts.push(new T.Vector3(u * w / 2, gy(u, t) + .02, zc + s * t * d / 2)); }
        g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 8, .07, 5, false), M.mat(0x506779)));
        M.sph(g, .1, gold, u * w / 2, gy(u, 1) + .03, zc + s * d / 2);
      }
    }
    // 용마루 · 양 끝 치미
    box(g, w * .99, .42, .52, slate, 0, y + rise + .12, zc);
    for (const s of [-1, 1]) {
      box(g, .5, .62, .6, 0x33414f, s * w * .485, y + rise + .34, zc);
      M.cone(g, .24, .8, gold, s * w * .485, y + rise + .95, zc, { seg: 6 });
    }
  }
  // 배흘림기둥 — 아래에서 살짝 부풀었다가 위로 가며 홀쭉해진다.
  function entasisCol(g, x, y, z, h, r0, r1) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new T.Vector2(r0 + (r1 - r0) * t + Math.sin(Math.PI * t) * (r0 - r1) * .62, h * t));
    }
    const m = new T.Mesh(new T.LatheGeometry(pts, 10), M.mat(0x8f4327, { rough: .82 }));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  // 주심포 공포 — 기둥머리 위에 놓이는 작은 블록 3단.
  function gongpo(p, x, y, z, w) {
    w = w || 1;
    box(p, .46 * w, .22, .95 * w, 0x267766, x, y + .11, z);
    box(p, .26 * w, .2, 1.5 * w, 0x9c4a2e, x, y + .32, z);
    box(p, .54 * w, .18, .8 * w, 0x2a7a66, x, y + .51, z);
    box(p, .28 * w, .18, 1.85 * w, 0x9c4a2e, x, y + .68, z);
  }
  function stoneStairs(g, x, z0, z1, y0, y1, w, n) {
    const dz = (z1 - z0) / n, dy = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const top = y0 + dy * (i + 1);
      box(g, w, top - .28, Math.abs(dz) + .05, 0xd6c7a4, x, (top + .28) / 2, z0 + dz * (i + .5));
    }
  }
  function stoneWall(g, x0, z0, x1, z1, y, h) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0);
    box(g, len, h, .55, 0xe2d4b6, (x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, { ry });
    box(g, len + .16, .2, .86, slate, (x0 + x1) / 2, y + h + .1, (z0 + z1) / 2, { ry });
  }
  function maple(g, x, y, z, s) {
    cyl(g, .13 * s, .2 * s, 1.7 * s, 0x6b3f2a, x, y + .85 * s, z, { seg: 6 });
    M.sph(g, .95 * s, 0xd2602a, x, y + 2.25 * s, z);
    M.sph(g, .62 * s, 0xe58a3a, x + .55 * s, y + 1.95 * s, z + .25 * s);
    M.sph(g, .56 * s, 0xc7492b, x - .5 * s, y + 2.5 * s, z - .25 * s);
  }
  function stoneLantern(g, x, y, z) {
    cyl(g, .62, .7, .22, 0xcdbf9f, x, y + .11, z, { seg: 8 });
    cyl(g, .18, .24, 1.15, 0xb9ad94, x, y + .8, z, { seg: 8 });
    box(g, .64, .5, .64, 0xd9ccae, x, y + 1.62, z);
    box(g, .3, .34, .3, 0xffe9a8, x, y + 1.62, z, { material: M.mat(0xffdf8f, { rough: .5 }) });
    M.cone(g, .72, .58, 0x7d7a70, x, y + 2.16, z, { seg: 8 });
    M.sph(g, .12, gold, x, y + 2.52, z);
  }
  // 살림채(전각) 한 채 — 돌기단·기둥·격자 문창·기와지붕·이름 현판. 로컬 +z 가 앞면.
  function hall(p, name, w, d, wallH, roofRise, o) {
    o = o || {};
    const base = o.base === undefined ? .55 : o.base;
    const wall = o.wall || 0xe8d8b4, front = o.front || 0x1a6e60;
    box(p, w + 1.3, base, d + 1.3, 0xd6c7a4, 0, base / 2, 0);
    box(p, w + .3, .22, d + .3, 0xe6d9bc, 0, base + .11, 0);
    const y0 = base + .22;
    box(p, w, wallH, d, wall, 0, y0 + wallH / 2, 0);
    const bays = Math.max(2, Math.round(w / 3.1));
    for (let i = 0; i <= bays; i++) {
      const x = w * (i / bays - .5);
      cyl(p, .2, .25, wallH + .15, cedar, x, y0 + (wallH + .15) / 2, d / 2 + .16, { seg: 8 });
      if (i === bays) continue;
      const cx = x + w / bays / 2, bw = w / bays - .46;
      box(p, bw, wallH * .8, .14, front, cx, y0 + wallH * .55, d / 2 + .05);
      for (let k = -2; k <= 2; k++) box(p, .3, wallH * .62, .1, 0xffdf9d, cx + k * bw / 5.6, y0 + wallH * .58, d / 2 + .13);
      for (let k = 0; k < 3; k++) box(p, bw, .07, .11, 0x16594f, cx, y0 + wallH * (.3 + k * .24), d / 2 + .14);
    }
    box(p, w + .85, .34, .34, 0x267766, 0, y0 + wallH + .17, d / 2 + .1);
    box(p, w + .85, .34, .34, 0x267766, 0, y0 + wallH + .17, -(d / 2 + .1));
    const eE = d / 2 + 1.3;
    eaves(p, w / 2 + 1.3, eE, y0 + wallH + .42, roofRise);
    if (name) M.textPlane(p, [name], Math.min(4.4, Math.max(2.9, w * .44)), 0, y0 + wallH + .02, eE + .1,
      { px: 104, color: '#ffdc88', bg: '#332721' });
    return y0 + wallH + .42;
  }
  function temple() {
    const g = garden(-150, 0, court);
    g.rotation.y = pi / 2;
    const BASE = .375;
    // ── 계단식 3단 돌단 — 1단(진입 돌마당 .375) → 2단(중간 마당 1.40) → 3단(본당 마당 2.85)
    box(g, 50, .55, 23, 0xe2d4b6, 0, T_L2 - .275, 10.5);
    box(g, 50.5, .36, .5, 0xcdbb98, 0, T_L2 - .18, 22.05);
    box(g, .5, .36, 23.5, 0xcdbb98, -25.05, T_L2 - .18, 10.5);
    box(g, .5, .36, 23.5, 0xcdbb98, 25.05, T_L2 - .18, 10.5);
    box(g, 54, .6, 26, 0xe2d4b6, 0, T_L3 - .3, -14);
    box(g, 54.5, .36, .5, 0xcdbb98, 0, T_L3 - .18, -.95);
    box(g, .5, .36, 26.5, 0xcdbb98, -27.05, T_L3 - .18, -14);
    box(g, .5, .36, 26.5, 0xcdbb98, 27.05, T_L3 - .18, -14);
    stoneStairs(g, 0, 4.5, -1.0, T_L2, T_L3, 5.2, 10);          // 2단 → 3단 중앙 돌계단
    stoneStairs(g, 0, 27.4, 22.0, BASE, T_L2, 5.6, 12);         // 1단 → 2단 — 황하정루 중앙 통로 계단

    // ── 하단 진입부
    (function gateCheonwang() {                                  // 사천왕문
      const p = group(g, 0, 0, 44.4, 0), y0 = BASE;
      box(p, 13.2, .42, 4.2, 0xd6c7a4, 0, y0 + .21, 0);
      for (const x of [-4.4, -1.5, 1.5, 4.4]) for (const z of [-1.55, 1.55]) {
        cyl(p, .42, .5, .3, stone, x, y0 + .57, z, { seg: 8 });
        cyl(p, .3, .34, 4.2, cedar, x, y0 + 2.55, z, { seg: 10 });
      }
      for (const s of [-1, 1]) {
        for (const z of [-1.55, 1.55]) {
          box(p, 2.6, 2.9, .42, 0x924331, s * 2.95, y0 + 2.15, z);
          box(p, .74, 1.75, .1, gold, s * 2.95, y0 + 2.2, z + Math.sign(z) * .24);
          box(p, .48, 1.22, .1, 0x8a2f22, s * 2.95, y0 + 2.2, z + Math.sign(z) * .28);
        }
      }
      box(p, 10.8, .46, .56, 0x267766, 0, y0 + 4.86, 1.55);
      box(p, 10.8, .46, .56, 0x267766, 0, y0 + 4.86, -1.55);
      for (const x of [-4.4, -1.5, 1.5, 4.4]) for (const z of [-1.55, 1.55]) gongpo(p, x, y0 + 5.12, z, .72);
      eaves(p, 7.4, 2.85, y0 + 5.44, 2.3);
      M.textPlane(p, ['사천왕문'], 3.6, 0, y0 + 4.5, 2.98, { px: 104, color: '#ffdc88', bg: '#332721' });
    })();
    (function pagoda7() {                                        // 칠층석탑
      const x = 0, z = 35.4, y = BASE;
      box(g, 4.8, .55, 4.8, 0xc9bda2, x, y + .275, z);
      box(g, 3.9, .36, 3.9, 0xd6c9ae, x, y + .73, z);
      let cy = y + 1.0;
      for (let i = 0; i < 7; i++) {
        const bw = 2.0 - i * .13, rh = .58 - i * .025;
        box(g, bw, rh, bw, 0xd2c6ac, x, cy + rh / 2, z);
        box(g, bw + 1.0 - i * .07, .2, bw + 1.0 - i * .07, 0xb9ae97, x, cy + rh + .1, z);
        box(g, bw + .5 - i * .05, .15, bw + .5 - i * .05, 0xa39a86, x, cy + rh + .27, z);
        cy += rh + .35;
      }
      cyl(g, .16, .2, .42, 0x9a9284, x, cy + .21, z, { seg: 8 });
      M.sph(g, .26, gold, x, cy + .62, z);
      M.cone(g, .14, .55, gold, x, cy + 1.02, z, { seg: 8 });
      M.textPlane(g, ['칠층석탑'], 2.0, x, y + .62, z + 3.05, { px: 96, color: '#ffdc88', bg: '#332721' });
    })();
    (function hwangha() {                                        // 황하정루 — 가로로 넓은 누각(중앙 계단 통로)
      const p = group(g, 0, 0, 24, 0), y0 = BASE;
      for (const s of [-1, 1]) {                                 // 좌우 돌기단 — 가운데 x ±2.9 는 계단 통로
        box(p, 10.9, .95, 6.6, 0xd6c7a4, s * 8.4, y0 + .475, 0);
        box(p, 11.2, .14, 6.9, 0xcdbb98, s * 8.4, y0 + .95, 0);
      }
      const cols = [-13.3, -10.1, -6.9, -3.0, 3.0, 6.9, 10.1, 13.3], yF = y0 + 1.02;
      for (const x of cols) {
        cyl(p, .27, .31, 4.02 - yF, cedar, x, 4.02 - (4.02 - yF) / 2, 3.1, { seg: 10 });
        cyl(p, .27, .31, 4.02 - T_L2, cedar, x, 4.02 - (4.02 - T_L2) / 2, -3.1, { seg: 10 });
      }
      box(p, 28.6, .36, 7.6, 0x96613a, 0, 4.2, 0);              // 누각 마루
      for (const s of [-1, 1]) {
        box(p, 28.8, .3, .34, 0x267766, 0, 4.04, s * 3.72);
        box(p, 28.8, .14, .16, 0xa4462e, 0, 5.3, s * 3.82);
        for (let i = 0; i < 13; i++) box(p, .14, 1.05, .14, 0xa4462e, -13.9 + i * 2.32, 4.8, s * 3.82);
      }
      for (const s of [-1, 1]) {
        box(p, .34, .3, 7.6, 0x267766, s * 14.2, 4.04, 0);
        box(p, .16, .14, 7.6, 0xa4462e, s * 14.32, 5.3, 0);
        for (let i = 1; i < 4; i++) box(p, .14, 1.05, .14, 0xa4462e, s * 14.32, 4.8, -3.8 + i * 1.9);
      }
      const uc = [-12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6];
      for (const x of uc) for (const z of [-2.55, 2.55]) cyl(p, .2, .24, 2.3, cedar, x, 4.38 + 1.15, z, { seg: 8 });
      for (let i = 0; i < uc.length - 1; i++) {
        const cx = (uc[i] + uc[i + 1]) / 2, bw = 4.2 - .5;
        for (const z of [-1, 1]) {
          box(p, bw, 1.55, .14, 0x1a6e60, cx, 5.5, z * 2.58);
          for (let k = -2; k <= 2; k++) box(p, .24, 1.2, .1, 0xffdf9d, cx + k * .72, 5.5, z * 2.66);
        }
      }
      for (const s of [-1, 1]) {
        box(p, .14, 1.55, 4.9, 0x1a6e60, s * 12.66, 5.5, 0);
        for (let k = -2; k <= 2; k++) box(p, .1, 1.2, .26, 0xffdf9d, s * 12.74, 5.5, k * .9);
        box(p, 25.8, .34, .36, 0x267766, 0, 6.24, s * 2.6);
        box(p, .36, .34, 5.4, 0x267766, s * 12.7, 6.24, 0);
      }
      eaves(p, 14.2, 3.95, 6.86, 2.55);
      M.textPlane(p, ['황하정루'], 4.8, 0, 6.05, 4.05, { px: 106, color: '#ffdc88', bg: '#332721' });
    })();

    // ── 중간 마당 (금강보탑 · 범종각 · 청련당 · 조인정사 · 백련당)
    (function geumgang() {                                       // 금강보탑
      const x = 0, z = 12.6, y = T_L2;
      cyl(g, 1.65, 1.85, .3, 0xc9bda2, x, y + .15, z, { seg: 8 });
      cyl(g, 1.2, 1.35, .26, 0xd6c9ae, x, y + .43, z, { seg: 8 });
      cyl(g, 1.35, 1.35, .14, 0xb9ae97, x, y + .63, z, { seg: 8 });
      cyl(g, .62, .74, 1.3, 0xd2c6ac, x, y + 1.36, z, { seg: 8 });
      cyl(g, 1.12, 1.12, .2, 0xb9ae97, x, y + 2.1, z, { seg: 8 });
      M.cone(g, 1.02, .62, 0x9a9284, x, y + 2.5, z, { seg: 8 });
      M.sph(g, .26, gold, x, y + 2.98, z);
      M.cone(g, .15, .6, gold, x, y + 3.35, z, { seg: 8 });
      M.textPlane(g, ['금강보탑'], 2.0, x, y + .44, z + 2.3, { px: 96, color: '#ffdc88', bg: '#332721' });
    })();
    (function bellPavilion() {                                   // 범종각 (왼쪽 · 범종)
      const p = group(g, -18.4, T_L2, 16.2, pi / 2);
      box(p, 5.4, .5, 5.4, 0xd6c7a4, 0, .25, 0);
      box(p, 4.9, .18, 4.9, 0xcdbb98, 0, .59, 0);
      for (const x of [-1.95, 1.95]) for (const z of [-1.95, 1.95]) {
        cyl(p, .36, .42, .3, stone, x, .8, z, { seg: 8 });
        cyl(p, .2, .25, 3.2, cedar, x, 2.5, z, { seg: 10 });
      }
      for (const s of [-1, 1]) {
        box(p, 4.5, .32, .34, 0x267766, 0, 4.18, s * 1.95);
        box(p, .34, .32, 4.5, 0x267766, s * 1.95, 4.18, 0);
      }
      const bronze = M.mat(0xb08a3e, { metal: .55, rough: .42 });
      cyl(p, .1, .14, .5, 0x5e4a26, 0, 4.02, 0, { seg: 8 });
      cyl(p, .42, .6, 1.3, null, 0, 3.22, 0, { seg: 16, material: bronze });
      cyl(p, .66, .66, .16, 0x8a6a2f, 0, 2.52, 0, { seg: 16 });
      cyl(p, .54, .54, .1, 0xc9a24a, 0, 2.98, 0, { seg: 16 });
      M.sph(p, .17, 0x8a6a2f, 0, 2.4, 0);
      eaves(p, 3.4, 3.4, 4.55, 2.05);
      M.textPlane(p, ['범종각'], 2.9, 0, 4.15, 2.55, { px: 104, color: '#ffdc88', bg: '#332721' });
    })();
    (function sideHalls() {
      const q = group(g, -17.4, T_L2, 5.4, pi / 2); hall(q, '청련당', 9.6, 5.0, 3.5, 2.3);
      const w = group(g, 17.4, T_L2, 5.4, -pi / 2); hall(w, '백련당', 9.6, 5.0, 3.5, 2.3);
      const a = group(g, 18.4, T_L2, 16.6, -pi / 2); hall(a, '조인정사', 7.6, 4.4, 3.3, 2.05);
    })();
    stoneLantern(g, -4.3, T_L2, 5.9); stoneLantern(g, 4.3, T_L2, 5.9);

    // ── 상단 본당 마당 (삼층석탑 → 대웅전 · 심우당 · 엄화실)
    (function pagoda3() {                                        // 삼층석탑
      const x = 0, z = -5.6, y = T_L3;
      box(g, 3.7, .45, 3.7, 0xc9bda2, x, y + .225, z);
      box(g, 3.0, .32, 3.0, 0xd6c9ae, x, y + .61, z);
      let cy = y + .84;
      for (let i = 0; i < 3; i++) {
        const bw = 1.5 - i * .22, rh = .62;
        box(g, bw, rh, bw, 0xd2c6ac, x, cy + rh / 2, z);
        box(g, bw + .86, .2, bw + .86, 0xb9ae97, x, cy + rh + .1, z);
        box(g, bw + .42, .15, bw + .42, 0xa39a86, x, cy + rh + .27, z);
        cy += rh + .35;
      }
      cyl(g, .13, .17, .4, 0x9a9284, x, cy + .2, z, { seg: 8 });
      M.sph(g, .24, gold, x, cy + .58, z);
      M.cone(g, .12, .5, gold, x, cy + .96, z, { seg: 8 });
      M.textPlane(g, ['삼층석탑'], 2.0, x, y + .5, z + 2.5, { px: 96, color: '#ffdc88', bg: '#332721' });
    })();
    // 🛕 대웅전 — 수덕사의 상징: 맞배지붕 · 주심포 · 배흘림기둥 · 양옆 삼각 박공 벽
    (function daeungjeon() {
      const hz = -17.5, y = T_L3, colH = 4.55, colX = [-6.35, -3.8, -1.27, 1.27, 3.8, 6.35];
      box(g, 20.4, .72, 11.6, 0xd6c7a4, 0, y + .36, hz);
      box(g, 18.6, .42, 9.6, 0xe2d4b6, 0, y + .93, hz);
      const fY = y + 1.14;
      stoneStairs(g, 0, -9.7, -11.7, y, y + .72, 5.0, 4);
      box(g, 4.8, .42, .9, 0xd6c7a4, 0, y + .93, hz + 5.3);
      const zf = hz + 3.7, zb = hz - 3.7;
      for (const x of colX) for (const z of [zf, zb]) {
        cyl(g, .4, .48, .2, stone, x, fY + .1, z, { seg: 10 });
        entasisCol(g, x, fY + .2, z, colH - .2, .35, .27);
      }
      box(g, 13.4, colH - .15, 6.8, 0xefe2c4, 0, fY + (colH - .15) / 2, hz);
      // 앞면 5칸 격자 문창
      box(g, 13.4, .5, .2, 0x8f4327, 0, fY + .25, zf - .28);
      for (let i = 0; i < colX.length - 1; i++) {
        const cx = (colX[i] + colX[i + 1]) / 2, bw = colX[i + 1] - colX[i] - .52;
        box(g, bw, 3.25, .14, 0x1a6e60, cx, fY + 2.2, zf - .28);
        for (let k = -1; k <= 1; k++) box(g, .42, 2.5, .09, 0xffdf9d, cx + k * .62, fY + 2.2, zf - .2);
        for (let k = 0; k < 4; k++) box(g, bw, .07, .11, 0x16594f, cx, fY + (.95 + k * .82), zf - .19);
      }
      // 창방(머리 들보) + 주심포 공포
      for (const z of [zf - .05, zb + .05]) {
        box(g, 15.0, .42, .5, 0x267766, 0, fY + colH + .01, z);
        for (const x of colX) gongpo(g, x, fY + colH + .24, z, .95);
      }
      for (const s of [-1, 1]) box(g, .5, .42, 7.48, 0x267766, s * 6.65, fY + colH + .01, hz);
      // 맞배지붕 + 양옆 삼각 박공 벽(박공널·판벽)
      const roofY = fY + colH + .24 + .86, RW = 19.8, RD = 11.6, rise = 3.95;
      gableRoof(g, RW, RD, roofY, rise, { z: hz });
      const u = 6.7 / (RW / 2), apex = roofY + rise - .22 * Math.pow(u, 3);
      for (const s of [-1, 1]) {
        const sh = new T.Shape();
        sh.moveTo(-3.72, 0); sh.lineTo(3.72, 0); sh.lineTo(0, apex - (fY + colH + .22));
        const gm = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: false }),
          new T.MeshStandardMaterial({ color: 0xf0e4c8, roughness: .9, side: T.DoubleSide }));
        gm.rotation.y = pi / 2; gm.position.set(s > 0 ? 6.68 : -6.98, fY + colH + .22, hz);
        gm.castShadow = true; gm.receiveShadow = true; g.add(gm);
        box(g, .16, apex - (fY + colH + .22) - .3, .34, 0x8f4327, s * 6.98, (apex + fY + colH + .22) / 2 - .1, hz);
        const yE = roofY + .5 * Math.pow(u, 3), drop = apex - yE, run = RD / 2;
        const ang = Math.atan2(drop, run), len = Math.hypot(run, drop);
        for (const zs of [-1, 1]) box(g, .2, .44, len, 0x7a4226, s * 7.0, (apex + yE) / 2 - .12, hz + zs * run / 2, { rx: zs * ang });
      }
      M.textPlane(g, ['대웅전'], 4.6, 0, fY + colH - .42, zf + 2.0, { px: 112, color: '#ffd779', bg: '#332721' });
    })();
    (function simwoodang() {                                    // 심우당 — ㄷ자/날개형 요사채 (왼쪽)
      const main = group(g, -23.0, T_L3, -16, pi / 2);
      hall(main, '심우당', 17.0, 5.0, 3.3, 2.25, { base: .5 });
      const front = group(g, -17.6, T_L3, -8.9, 0);
      hall(front, '', 6.4, 4.1, 3.0, 1.95, { base: .45, wall: 0xe3d3ae });
      const back = group(g, -17.6, T_L3, -23.1, 0);
      hall(back, '', 6.4, 4.1, 3.0, 1.95, { base: .45, wall: 0xe3d3ae });
    })();
    (function eomhwasil() {                                     // 엄화실 — 작은 전각 + 초록 잔디 정원 마당 (오른쪽)
      const p = group(g, 23.4, T_L3, -16.5, -pi / 2);
      hall(p, '엄화실', 7.6, 4.6, 3.15, 2.05, { base: .5 });
      cyl(g, 3.2, 3.45, .12, 0x7cc455, 17.0, T_L3 + .06, -16.5, { seg: 24 });
      maple(g, 17.4, T_L3 + .1, -15.2, 1.0);
      M.sph(g, .34, 0xff9fb0, 18.4, T_L3 + .3, -17.4);
      M.sph(g, .3, 0xffd76a, 16.2, T_L3 + .28, -17.7);
      M.sph(g, .28, 0xff7a8a, 16.6, T_L3 + .26, -15.4);
    })();
    stoneLantern(g, -4.1, T_L3, -2.4); stoneLantern(g, 4.1, T_L3, -2.4);

    // ── 돌담 · 소나무 · 단풍나무
    for (const s of [-1, 1]) {
      stoneWall(g, s * 24.6, 21.6, s * 24.6, -.6, T_L2, .85);
      stoneWall(g, s * 26.6, -.6, s * 26.6, -26.6, T_L3, .85);
      stoneWall(g, s * 23.2, 43.0, s * 23.2, 29.0, BASE, .8);
    }
    stoneWall(g, -26.6, -26.8, 26.6, -26.8, T_L3, .85);
    pine(g, -9.8, BASE, 44.4, 3.6); pine(g, 9.8, BASE, 44.4, 3.6);
    maple(g, -12.4, BASE, 38.2, 1.1); maple(g, 12.4, BASE, 38.2, 1.05);
    pine(g, -11.2, BASE, 31.2, 3.2); pine(g, 11.2, BASE, 31.2, 3.0);
    pine(g, -8.6, T_L2, 17.8, 3.5); pine(g, 8.6, T_L2, 17.8, 3.2);
    maple(g, -9.8, T_L2, 2.4, 1.05); maple(g, 9.8, T_L2, 2.4, 1.0);
    maple(g, -12.0, T_L3, -6.6, 1.05); maple(g, 12.2, T_L3, -6.8, 1.0);
    pine(g, -7.4, T_L3, -8.6, 3.3); pine(g, 7.4, T_L3, -8.8, 3.0);
    pine(g, -3.4, T_L3, -25.2, 3.6); pine(g, 3.4, T_L3, -25.4, 3.4);
    maple(g, -25.0, T_L3, -4.4, 1.1); maple(g, 25.2, T_L3, -25.0, 1.0);
    // 절 바깥 둘레 숲 — 소나무와 단풍나무가 돌마당 가장자리를 감싼다.
    for (const [tx, tz, kind, sc] of [[-30, 38, 0, 3.4], [30, 38, 1, 1.15], [-38, 27, 1, 1.1], [38, 27, 0, 3.3],
      [-40, 12, 0, 3.5], [40, 12, 1, 1.05], [-39, -10, 1, 1.1], [39, -10, 0, 3.2],
      [-33, -25, 0, 3.4], [33, -25, 1, 1.1], [-12, -40, 0, 3.6], [12, -40, 1, 1.15]]) {
      if (kind === 0) pine(g, tx, BASE, tz, sc); else maple(g, tx, BASE, tz, sc);
    }
  }

  // v5.9.4 — 예쁜 유선형 캐빈 공유 공장. 솔빛산 케이블카(01·02)는 기본값 그대로, 장거리 정상 곤돌라 6대(01~06·빨강/청록/파랑)는
  //  paint · label · armH(곡선 행거 높이 비율) · armW(곡선 행거 폭 비율) · scaleX/Y/Z 로 같은 모델을 쓴다.
  //  opt: { parent, paint, label, armH=1, armW=1, scaleX=1.38, scaleY=1, scaleZ=1.34 }
  //  로컬 y=0 은 캐빈 몸통 기준 — 집게(와이어) 자리는 userData.gripY, 바닥은 userData.bottomY.
  M.gondolaCabinModel=function(opt){
    opt=opt||{};
    const parent=opt.parent||M.actors, paint=opt.paint===undefined?0xe73924:opt.paint, label=opt.label||'01';
    const armH=opt.armH===undefined?1:opt.armH, armW=opt.armW===undefined?1:opt.armW;
    const car=group(parent,0,0,0,0);
    const trim=0x172935;
    const shell=M.mat(paint,{rough:.38}),rubber=M.mat(trim);
    const glazing=new T.MeshStandardMaterial({color:0x539abe,transparent:true,opacity:.36,roughness:.16,depthWrite:false});
    // Rounded rectangular cross sections bulge around the panoramic windows.
    function point(a,y,r){
      const f=v=>Math.sign(v)*Math.pow(Math.abs(v),.56);
      return new T.Vector3(1.56*r*f(Math.sin(a)),y,1.62*r*f(Math.cos(a)));
    }
    function skin(rows,mat){
      const v=[],idx=[];
      for(let i=0;i<rows.length;i++)for(let j=0;j<48;j++){
        const k=i*48+j,n=i*48+(j+1)%48;
        v.push(...point(tau*j/48,...rows[i]).toArray());
        if(i)idx.push(k-48,n-48,k,n-48,n,k);
      }
      mesh(car,v,idx,mat);
    }
    function bar(points,r,c){
      car.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),16,r,8,false),M.mat(c)));
    }
    skin([[-4.52,.01],[-4.5,.69],[-4.34,.85],[-3.81,.97],[-3.65,.98]],shell);
    skin([[-3.76,.97],[-3.76,0]],M.mat(0x4b535a));
    skin([[-3.66,.99],[-3.51,1]],rubber);
    const panes=[[-3.51,1],[-2.83,1.035],[-2.12,1.01],[-1.51,.93]];
    skin(panes,glazing);
    skin([[-1.51,.94],[-1.35,.92]],rubber);
    skin([[-1.35,.92],[-1.08,.83],[-.97,.68],[-.96,.01]],shell);
    for(let k=0;k<4;k++){
      const a=k*pi/2;
      for(const b of [a-.78,a,a+.78])bar(panes.map(([y,r])=>point(b,y,r)),.048,trim);
    }
    for(const side of [-1,1]){
      for(const x of [-.58,.58]){
        M.rbox(car,1.09,.22,.68,.09,0x355469,x,-3.5,side*.91);
        M.rbox(car,1.09,.69,.16,.07,trim,x,-3.13,side*1.23);
      }
      box(car,.09,.54,.07,white,side*1.61,-2.74,.15);
      box(car,.07,.77,.06,trim,side*1.45,-4,0,{rz:side*-.22});
      M.textPlane(car,[label],.76,0,-4,side*1.58,{ry:side<0?pi:0,bg:'#172935',color:'#ffffff'});
    }
    cyl(car,.53,.72,.26,trim,0,-.86,0);
    // 곡선 행거 암 — 기본(솔빛산)은 원래 꼭짓점 그대로: (0,-.78) → (.83,.53) → (.84,1.8) → (0,2.5).
    //  armH 는 위로 솟는 높이(3.28)의 비율, armW 는 좌우로 부푸는 폭(.83/.84)의 비율.
    const HY=3.28*armH, gripY=-.78+HY;
    bar([[0,-.78,0],[0,-.78+.128*HY,0],[.83*armW,-.78+.399*HY,0],[.84*armW,-.78+.787*HY,0],[0,gripY,0]].map(v=>new T.Vector3(...v)),.125,slate);
    const grip=group(car,0,gripY,0,0);
    box(grip,.51,.38,1.3,trim,0,0,0);
    for(const z of [-.44,.44])cyl(grip,.24,.24,.67,0x9aa4aa,0,.1,z,{rz:pi/2});
    car.scale.set(opt.scaleX===undefined?1.38:opt.scaleX, opt.scaleY===undefined?1:opt.scaleY, opt.scaleZ===undefined?1.34:opt.scaleZ);
    car.userData.grip=grip;
    car.userData.label=label; car.userData.paint=paint; car.userData.armH=armH; car.userData.armW=armW;
    car.userData.gripY=gripY*(opt.scaleY===undefined?1:opt.scaleY);
    car.userData.bottomY=-4.52*(opt.scaleY===undefined?1:opt.scaleY);
    return car;
  };
  function gondola(s){
    return M.gondolaCabinModel({paint:s<0?0xe73924:0xffb91d, label:s<0?'01':'02'});
  }
  // Two counterbalanced gondolas. Coordinates here are world metres.
  function cable(){
    const base=group(M.far,0,0,0,0);
    // v5.9.5 — 🚡 하부 승강장을 4차선 도로 위 (136,132) 에서 놀이공원 오른쪽 빈터(옛 주차장 자리 · 74,-37.5)로 옮겼다.
    //  중간 철탑 2기(104,286 · 87,362)와 정상역(84,371)은 그대로이고, 와이어·캐빈 궤도도 새 자리에서 다시 이어진다.
    const stops=[[74,-37.5,7],[104,286,205],[87,362,320],[84,371,312]];
    for(const [i,[x,z,y]] of stops.entries()){
      const h=M.ridgeHeight(x,z);
      if(i===0||i===3){
        const deck=group(base,x,h,z,0);
        box(deck,15,.55,8,stone,0,.27,0);
        for(const a of [-6.9,6.9])for(const b of [-3.5,3.5])cyl(deck,.25,.32,10,slate,a,5,b);
        box(deck,16,.52,8,0xad3b35,0,10.35,0);
        // 하부 승강장은 마을 광장 쪽(+z)을 향해 간판을 달고, 뒤쪽(-z)에도 같은 간판을 하나 더 단다.
        M.textPlane(deck,[i?'정상역':'솔빛산 케이블카'],6,0,9,i?-4.05:4.05,{ry:i?pi:0,bg:'#173b43',color:'#fff8d2'});
        if(i===0)M.textPlane(deck,['솔빛산 케이블카'],6,0,9,-4.05,{ry:pi,bg:'#173b43',color:'#fff8d2'});
      }else{
        for(const s of [-1,1])cyl(base,.46,1.2,y-h,slate,x+s*6.4,(y+h)/2,z);
        box(base,14,.6,1,white,x,y+2.97,z);
        for(const a of [-1,1]){
          cyl(base,.46,.46,3,slate,x+a*6.4,y+1.5,z);
          for(let j=0;j<4;j++)cyl(base,.32,.32,.48,slate,x+a*3.1,y+2.8,z+(j-1.5)*.63,{rz:pi/2});
        }
        for(let j=0;j<Math.floor((y-h-9)/10);j++){
          box(base,.36,16.24,.36,slate,x,h+5+10*j,z,{rz:(j%2?1:-1)*.908});
        }
      }
    }
    // 구간 길이 비례로 나눈 매개변수 — 아래 승강장이 멀어져(157m → 327m) 세 구간 속도가 고르게 흐르게 한다.
    const segL=[0,1,2].map(k=>Math.hypot(stops[k+1][0]-stops[k][0],stops[k+1][1]-stops[k][1]));
    const totL=segL[0]+segL[1]+segL[2], T1=segL[0]/totL, T2=(segL[0]+segL[1])/totL;
    function line(t,s){
      const k=t<T1?0:t<T2?1:2;
      const a=stops[k],b=stops[k+1],u=(t-[0,T1,T2][k])/[T1,T2-T1,1-T2][k];
      return new T.Vector3(a[0]+(b[0]-a[0])*u+s*3.1,
        a[2]+(b[2]-a[2])*u-[5,2,.1][k]*4*u*(1-u),a[1]+(b[1]-a[1])*u);
    }
    const cars=[-1,1].map(s=>{
      const pts=Array.from({length:101},(_,i)=>line(i/100,s).add(new T.Vector3(0,2.5,0)));
      base.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),160,.09,6,false),M.mat(slate)));
      return gondola(s);
    });
    let trip=null;
    const saved=Array.from({length:4},()=>({pos:new T.Vector3(),rot:new T.Euler()}));
    M.restoreCableRider=()=>{
      for(const seat of saved)if(seat.robot){
        seat.robot.position.copy(seat.pos);
        seat.robot.rotation.copy(seat.rot);
        seat.robot=null;
      }
    };
    M.boardCable=ids=>{trip={ids:[...new Set([].concat(ids))].slice(0,4),elapsed:0};};
    M.cancelCable=()=>{trip=null;};
    M.onCable=()=>!!trip;
    M.moveCable=(dt,time,robots,camera,finish)=>{
      if(trip)trip.elapsed+=dt;
      const t=trip?Math.min(1,trip.elapsed/36):.5-.5*Math.cos(time*.066);
      cars[0].position.copy(line(t,-1));cars[1].position.copy(line(1-t,1));
      cars.forEach((car,i)=>{
        const u=i?1-t:t;
        const dir=line(Math.min(1,u+.002),1).sub(line(Math.max(0,u-.002),1));
        car.userData.grip.rotation.set(-Math.atan2(dir.y,Math.hypot(dir.x,dir.z)),Math.atan2(dir.x,dir.z),0,'YXZ');
      });
      if(!trip)return;
      const p=cars[0].position;
      trip.ids.forEach((id,i)=>{
        const r=robots[id],seat=saved[i];
        if(!r)return;
        seat.robot=r.group;seat.pos.copy(r.group.position);seat.rot.copy(r.group.rotation);
        r.group.visible=true;
        r.group.position.set(p.x+(i%2?.8:-.8),p.y-3.38,p.z+(i<2?-1.12:1.12));
        r.group.rotation.set(0,i<2?0:pi,0);
        if(r.kart)r.kart.visible=false;
        if(r.proxy)r.proxy.visible=false;
      });
      const d=10+Math.sin(pi*t)*7,angle=2.65*Math.sin(pi*t)**2;
      camera.position.set(p.x-d*Math.sin(angle+.5),p.y+d*.31,p.z-d*Math.cos(angle+.5));
      camera.position.y=Math.max(camera.position.y,M.ridgeHeight(camera.position.x,camera.position.z)+2);
      camera.lookAt(p.x,p.y-2,p.z);
      if(t>=1){const ids=trip.ids;trip=null;finish(ids[0]);}
    };
  }
  // ──────────────── v5.9.9 — 🙏 수덕사 지킴이 스님 로봇 3기 ────────────────
  //  · 주지 스님 1기(금빛 가사) — 대웅전 앞 삼층석탑 마당을 조용히 돈다.
  //  · 수행 로봇 2기(회색 승복) — 금강보탑 마당 · 사천왕문 앞에서 방문객을 맞이한다.
  //  · 수덕사 로컬 좌표(x_t, y_t, z_t) → 세계: x = 80 + 150√5 − z_t, z = 380 + x_t, y = y_t.
  //  · 가벼운 리그(하체 1메시 · 상체 1메시 · 공유 blobShadow) · castShadow=false · 300마리 경제/저장과 무관.
  const templeOriginX = 80 + 150 * span, templeOriginZ = centerZ;
  const monks = [];
  const MONK_LINES = ['어서 오세요, 평안한 하루 되세요', '산사 바람이 맑네요', '잠시 쉬었다 가세요'];
  function makeMonk(kind) {
    // kind 0 = 주지(금빛 가사) · 1·2 = 수행(회색 승복)
    const g = group(M.actors, 0, 0, 0, 0);
    const ROBE = kind === 0 ? 0x8d9199 : 0x9a9fa6, ROBE2 = kind === 0 ? 0x7b8088 : 0x878c93, SKIN = 0xdfe4e8, DARKM = 0x39434d;
    // 하체 — 승복 치마(아래가 넓은 원뿐대) + 고무발
    cyl(g, .36, .66, 1.18, ROBE2, 0, .59, 0, { seg: 12 });
    cyl(g, .67, .68, .12, DARKM, 0, .06, 0, { seg: 12, shadow: false });
    box(g, .26, .12, .44, DARKM, -.18, .05, .16, { shadow: false });
    box(g, .26, .12, .44, DARKM, .18, .05, .16, { shadow: false });
    M.bakeRig(g, []);
    // 상체(허리 피봇) — 합장·절하기용
    const up = group(g, 0, 1.12, 0, 0);
    M.rbox(up, .78, .66, .52, .16, ROBE, 0, .3, 0);
    if (kind === 0) {
      // 주지 — 주황·금빛 가사 띠를 왼쪽 어깨에서 오른쪽 허리로 + 합장한 손 + 염주
      box(up, .22, .86, .06, 0xe8a23a, .1, .28, .29, { rz: .62, shadow: false });
      box(up, .44, .26, .54, 0xf0b24a, -.2, .5, 0, { rz: .12, shadow: false });
      box(up, .18, .3, .58, 0xf6c65c, -.35, .45, 0, { shadow: false });
      M.sph(up, .14, SKIN, -.08, .22, .42, { wseg: 8, hseg: 6, shadow: false });
      M.sph(up, .14, SKIN, .08, .22, .42, { wseg: 8, hseg: 6, shadow: false });
      const bd = new T.Mesh(new T.TorusGeometry(.19, .05, 5, 12), M.mat(0x7a4a26, { rough: .7 }));
      bd.position.set(0, .06, .44); bd.rotation.x = 1.15; bd.castShadow = false; up.add(bd);
    } else {
      // 수행 — 회색 승복 + 허리띠 + 갈색 염주
      box(up, .8, .14, .54, 0x6a7078, 0, .02, 0, { shadow: false });
      const bd = new T.Mesh(new T.TorusGeometry(.24, .05, 5, 14), M.mat(0x8a5a33, { rough: .7 }));
      bd.position.set(0, .33, .30); bd.rotation.x = 1.2; bd.castShadow = false; up.add(bd);
      M.sph(up, .13, SKIN, -.1, .24, .34, { wseg: 8, hseg: 6, shadow: false });
      M.sph(up, .13, SKIN, .1, .24, .34, { wseg: 8, hseg: 6, shadow: false });
    }
    // 소매 2 + 매끈한 회색 로봇 머리 + 얼굴 창· 반짝이는 눈 + 이마 붉은 점
    for (const sx of [-1, 1]) box(up, .2, .6, .24, ROBE, sx * .48, .24, .04, { rz: sx * .16, shadow: false });
    M.sph(up, .34, SKIN, 0, .94, 0, { wseg: 14, hseg: 10 });
    box(up, .42, .16, .08, DARKM, 0, .96, .31, { shadow: false });
    for (const sx of [-1, 1]) M.sph(up, .055, 0x7fe8ff, sx * .11, .97, .35, { wseg: 6, hseg: 4, shadow: false });
    M.sph(up, .045, 0xb23a2e, 0, 1.13, .29, { wseg: 6, hseg: 4, shadow: false });
    M.bakeRig(up, []);
    M.noShadowCast(g); M.noShadowCast(up);
    M.blobShadow(g, 1.7, 1.7, .05);
    // 인사 말풍선 — 평소에 감춰 두고 가끔 띄운다
    const bubble = M.labelSprite(MONK_LINES[kind], 5.2, { bg: 'rgba(255,250,236,0.94)', color: '#4a3a20', border: 'rgba(190,150,80,0.6)', px: 92 });
    bubble.position.set(0, 3.5, 0); bubble.visible = false;
    g.add(bubble);
    g.userData = { up: up, bubble: bubble, kind: kind, phase: kind * 0.42 };
    M.actors.add(g);
    monks.push(g);
    return g;
  }
  function buildMonks() {
    monks.length = 0; M.monks = monks;
    // 0) 주지 — 삼층석탑 마당(상단 · T_L3 = 2.85) 타원 산책: 로컬 중심(0, −5.6) rx 3.7 · rz 3.5
    makeMonk(0).userData.path = { type: 'ellipse', cx: 0, cz: -5.6, rx: 3.7, rz: 3.5, y: T_L3, w: 0.16 };
    // 1) 수행 — 금강보탑 마당(중단 · T_L2 = 1.40): 로컬 중심(0, 12.6) rx 3.1 · rz 2.7
    makeMonk(1).userData.path = { type: 'ellipse', cx: 0, cz: 12.6, rx: 3.1, rz: 2.7, y: T_L2, w: -0.20 };
    // 2) 수행 — 사천왕문 앞(하단 · BASE = 0.375): 로컬 z 39.4 · x −3.3..3.3 왕복
    makeMonk(2).userData.path = { type: 'line', z: 39.4, x0: -3.3, x1: 3.3, y: 0.375, w: 0.30 };
  }
  /** 스님 로봇 3기 — 걷기 · 가끔 합장 절 · 가끔 한국어 인사 말풍선 (매 프레임 · 시계 식) */
  M.updateMonks = function (clk) {
    if (!monks.length) return;
    for (let i = 0; i < monks.length; i++) {
      const g = monks[i], u = g.userData, p = u.path, ph = u.phase;
      let xt, zt, vx, vz;
      if (p.type === 'ellipse') {
        const a = clk * p.w + ph;
        xt = p.cx + Math.sin(a) * p.rx; zt = p.cz + Math.cos(a) * p.rz;
        vx = Math.cos(a) * p.rx * (p.w < 0 ? -1 : 1); vz = -Math.sin(a) * p.rz * (p.w < 0 ? -1 : 1);
      } else {
        const tt = ((clk * Math.abs(p.w) + ph) % 2 + 2) % 2;
        const s = tt < 1 ? tt : 2 - tt;
        xt = p.x0 + (p.x1 - p.x0) * s; zt = p.z;
        vx = (tt < 1 ? 1 : -1) * (p.w < 0 ? -1 : 1); vz = 0;
      }
      // 수덕사 로컬 → 세계(수덕사 그룹은 y=0 바닥 · 축척 상쇠)
      const wx = templeOriginX - zt, wz = templeOriginZ + xt;
      const bob = Math.abs(Math.sin(clk * 3.4 + ph)) * .06;
      g.position.set(wx, p.y + bob, wz);
      // 로컬 속도(vx, vz) → 세계 방향(−vz, vx)
      g.rotation.y = Math.atan2(-vz, vx);
      // 합장 절 — 가끔 상체를 숙인다
      const bow = Math.max(0, Math.sin((clk + ph * 3) * 0.9));
      u.up.rotation.x = bow > .86 ? (bow - .86) / .14 * .42 : 0;
      // 인사 말풍선 — 15초마다 5.5초 동안
      const bt = ((clk + ph * 4.7) % 15 + 15) % 15;
      u.bubble.visible = bt < 5.5;
      u.bubble.position.y = 3.5 + bob + .35 * Math.sin(clk * 2.1);
    }
  };
  M.buildRidge=function(){
    root=group(M.far,80,0,centerZ,pi);
    root.scale.set(span,rise,span);
    terrain();
    trail([[-56/span,248/span],[-31,97],[-54,88],[-56,84],[-34,88],[0,86],[28,89],[53,83]],1.6);
    trail([[0,86],[-9,79],[12,72],[3,64],[0,57]],1.12);
    trail([[0,57],[0,46],[18,54],[29,41],[36,27],[21,25],[11,19],[24,13],[15,7],[0,1]],1);
    trail([[-65,81],[-103,79],[-119,51],[-115,15],[-122,1],[-127,0]],1.35);

    cathedral();chapel();temple();cable();
    buildMonks();
    const top=group(root,0,61,0,0);
    naturalScale(top);
    cyl(top,4.2,4.5,.58,0xb88858,0,.33,0,{seg:12});
    for(let k=0;k<6;k++){
      let a=tau*k/6;
      cyl(top,.17,.23,3.6,cedar,2.9*Math.cos(a),2.36,2.9*Math.sin(a));
    }
    cyl(top,3.4,4.2,.43,0x39826f,0,4.06,0,{seg:6});
    M.cone(top,4.8,2.98,slate,0,5.69,0,{seg:6});
    M.sph(top,.32,gold,0,7.24,0);
    M.textPlane(top,['솔빛산'],3.2,0,3.47,3.11,{bg:'#47352a',color:'#ffda80'});
    for(let i=0;i<580;i++){
      const x=215*rand()-107.5,z=173*rand()-82,h=ground(x,z);
      if(h<.6||h>42||Math.hypot(x,z-43)<19||Math.hypot(Math.abs(x)-59,z-79)<19)continue;
      if(trails.some(p=>Math.abs(p[0]-x)<3.2&&Math.abs(p[1]-z)<3.2))continue;
      if(h>33||rand()<.18){
        const rock=new T.Mesh(new T.DodecahedronGeometry(1),M.mat(0x818681,{flat:true}));
        rock.scale.set(1+rand()*2,1+rand()*3,1.5);rock.position.set(x,h,z);root.add(rock);
      }else pine(root,x,h,z,1.1+rand()*.85);
    }
  };
  const views={cathedral:[-59,79,10,56,.3,.36],church:[59,79,8,48,-.32,.35],
    temple:[-150,0,3,148,pi/2+.24,.79],mountain:[0,27,65,780,.48,-.12],summit:[0,0,3,32,.78,.12]};
  M.ridgeView=function(name,c,aspect){
    if(!Object.hasOwnProperty.call(views,name))return false;
    const [x,z,y,d,a,e]=views[name];
    c.tx=80-x*span;c.tz=centerZ-z*span;c.ty=y;c.az=pi+a;c.el=e;
    c.dist=Math.min(1450,d*Math.max(1,(name==='mountain'?1.25:.86)/aspect));
    if(name==='mountain')c.el=Math.asin(Math.sin(e)*d/c.dist);
    return true;
  };
  M.pickRidge=function(ray){
    if(ray.direction.y>=0)return false;
    for(const name of ['summit','temple','cathedral','church']){
      const [x,z]=views[name],t=(rise*ground(x,z)-ray.origin.y)/ray.direction.y;
      if(t>0 && Math.hypot(ray.origin.x+t*ray.direction.x-80+x*span,ray.origin.z+t*ray.direction.z-centerZ+z*span)<(name==='summit'?6:name==='temple'?court:18)){
        window.PetApp.look(name);return true;
      }
    }
    return false;
  };
})(window.MV,window.THREE);
