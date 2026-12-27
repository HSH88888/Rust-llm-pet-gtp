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
  // Sansa courtyard: worship, teaching, communal living and a raised entrance pavilion.
  function precinct(g){
    function plaque(p,name,y,z){
      M.textPlane(p,[name],3.6,0,y,z,{px:96,color:'#ffdc88',bg:'#332721'});
    }
    function wing(name,x,z,a,w,d,color,kind){
      const p=group(g,x,.38,z,a);
      box(p,w+1,.6,d+1,stone,0,.3,0);
      box(p,w,3.6,d,color,0,2.4,0);
      const bays=Math.round(w/3);
      for(let i=0;i<=bays;i++){
        const u=w*(i/bays-.5);
        cyl(p,.17,.23,4,cedar,u,2.45,d/2+.28);
        if(i===bays)continue;
        const cx=u+w/bays/2;
        box(p,w/bays-.37,2.9,.16,kind==='living'?0x694632:0x175b55,cx,2.13,d/2+.12);
        for(let j=-1;j<2;j++)box(p,.54,kind==='living'?1.45:2.24,.1,0xffdf9d,cx+j*.68,2.38,d/2+.24);
      }
      box(p,w+1,.56,d+1,0x267766,0,4.32,0);
      eaves(p,w/2+1.5,d/2+1.4,4.75,Math.min(3,w*.23));
      plaque(p,name,3.92,d/2+1.48);
      box(p,4,.32,1.2,stone,0,.16,d/2+1);
      if(kind==='living')cyl(p,.43,.53,6.3,0x786d61,-w/2-1,3.15,-d/3);
    }
    wing('강당',-19,0,pi/2,16,7,0xa44332);
    wing('요사채',19,0,-pi/2,18,6,0xe3c597,'living');
    wing('선방',-27,-23,.52,13,6,0xe6d4ab,'living');
    wing('산신각',0,-37,0,7,5,cedar);
    wing('명부전',23,-24,-.5,10,7,0x924138);
    wing('공양간',35,9,-1.23,12,6,0xead7af,'living');
    function gate(name,z,w,d,h){
      const p=group(g,0,.38,z,0);
      const tower=h>6;
      for(const x of (z>40?[-3,3]:[-w+1,-3,3,w-1])){
        for(const v of (z>40?[0]:[-d+.8,d-.8])){
          cyl(p,.57,.72,.66,stone,x,.33,v);
          cyl(p,.32,.43,h,cedar,x,h/2,v);
        }
      }
      if(tower){
        box(p,2*w,.56,d*2,0x825232,0,4.1,0);
        for(let s of [-1,1]){
          box(p,w*2,.18,.2,cedar,0,5.47,s*d);
          for(let i=-w;i<=w;i++)box(p,.11,1.2,.12,cedar,i,4.87,s*d);
        }
      }else if(z<40){
        for(let s of [-1,1]){
          box(p,3.5,3.9,3,0x924331,s*4.8,2,0);
          for(let j=-1;j<=1;j++)box(p,.44,2.7,.3,gold,s*4.8+j*.83,2,1.56);
        }
      }
      box(p,w*2,.59,d*2,0x267766,0,h,0);
      eaves(p,w+1,d+1,h+.36,2.34);
      plaque(p,name,h-.56,d+1.1);
    }
    gate('솔빛사',46,5,1.6,4.9);
    gate('천왕문',32,7,2.8,5);
    gate('보제루',17,10,4.1,7.7);
    // Broad courtyard and narrower processional path through the three gates.
    box(g,28,.08,29,0xe9d4ac,0,.39,0);
    for(let j=0;j<28;j++)box(g,4,.09,1.38,stone,0,.425,13+j*1.46);
    for(const s of [-1,1]){
      // Join each wall section to its neighbours along the courtyard arc.
      for(let j=0;j<10;j++){
        const a=7+j*2.6,b=a+2.6,z=34-.014*a*a,end=34-.014*b*b;
        const w=Math.hypot(b-a,z-end),rot={ry:s*Math.atan2(z-end,b-a)};
        box(g,w+.1,1.63,.65,white,s*(a+b)/2,1.17,(z+end)/2,rot);
        box(g,w+.16,.32,1,slate,s*(a+b)/2,2.08,(z+end)/2,rot);
      }
      for(const z of [-7,9,39]){
        const x=s*4;
        cyl(g,.31,.55,1.6,stone,x,1.17,z);
        cyl(g,.46,.46,.69,gold,x,2.26,z);
        cyl(g,.21,.93,.59,slate,x,2.88,z,{seg:6});
      }
      for(const [x,z,r] of [[16,23,5],[12,-30,4],[32,-9,6],[25,32,3]]){
        cyl(g,r,r+.2,.12,0x8ebc54,s*x,.425,z,{seg:20});
        pine(g,s*x,.46,z,5);
        for(let j=0;j<7;j++){
          const u=s*x+Math.cos(j)*r*.68,v=z+Math.sin(j)*r*.68;
          M.sph(g,.86,0x408947,u,.84,v);
          M.sph(g,.43,j%2?0xef8692:0xffce85,u,1.52,v);
        }
      }
    }
    const pond=group(g,-34,.39,4,.31);
    pond.scale.z=1.58;
    cyl(pond,5.7,6,.2,0x778781,0,.11,0,{seg:32});
    cyl(pond,5.3,5.3,.09,0x40959b,0,.24,0,{seg:32});
    for(let i=0;i<11;i++){
      const x=Math.cos(i*2.4)*(2+i*.22),z=Math.sin(i*2.4)*3.6;
      cyl(pond,.55,.55,.06,0x67a851,x,.32,z);
      if(i%2)M.sph(pond,.29,0xffb5bb,x,.49,z);
    }
    for(let i=0;i<42;i++){
      const a=.36+i*.136;
      if(Math.abs(a-pi)<.27)continue;
      pine(g,Math.sin(a)*46,.36,Math.cos(a)*46,4+rand()*4);
    }
  }
  function temple(){
    const g=garden(-150,0,court),hall=group(g,0,0,-16,0);
    precinct(g);
    g.rotation.y=pi/2;
    box(hall,18,1.1,11,0xb0a893,0,.88,0);
    box(hall,17,.28,10.4,stone,0,1.5,0);
    box(hall,14.8,4.4,7.4,0x975336,0,3.81,0);
    for(let j=-2;j<=2;j++){
      box(hall,2.67,3.58,.2,0x186d60,j*2.94,3.48,3.84);
      for(let k=-2;k<=2;k++)box(hall,.39,2.54,.14,0xeab963,j*2.94+k*.472,3.87,3.99);
      for(let k=0;k<5;k++)box(hall,2.5,.075,.1,0x175c54,j*2.94,2.92+k*.48,4.1);
    }
    for(let j=0;j<=5;j++)for(const s of [-1,1]){
      const x=(j-2.5)*3.08;
      cyl(hall,.27,.35,5,cedar,x,3.96,s*4.59,{seg:10});
      box(hall,1.23,.37,1.74,0x1b8874,x,5.87,s*4.6);
      box(hall,.87,.31,2.55,0xd38b35,x,6.19,s*4.6);
    }
    for(const s of [-1,1])box(hall,18,.55,1,0x246457,0,6.4,s*5);
    box(hall,16,1.05,7,cedar,0,6.77,0);
    eaves(hall,10.6,6.3,6.68,3.74);
    M.textPlane(hall,['대웅전'],4.3,0,5.55,6.38,{px:105,color:'#ffd779',bg:'#332721'});
    for(let i=0;i<5;i++)box(hall,5,.23,.67,stone,0,1.36-i*.22,5.74+i*.65);
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        const x=s*(3.8+i*.54),z=22+i*2.1;
        cyl(g,.07,.1,2.6,cedar,x,1.62,z);
        M.sph(g,.45,i%2?0xffb433:0xf1514e,x,3,z);
        cyl(g,.19,.2,.17,gold,x,3.44,z);
      }
    }
    const pagoda=group(g,-6,.08,0,pi/4);
    for(let i=0;i<3;i++){
      const r=2.24-i*.36;
      box(pagoda,r,1.3,r,stone,0,1+i*1.98,0);
      cyl(pagoda,r*.5,r*1.18,.69,0x777b7e,0,1.96+i*1.98,0,{seg:4,ry:pi/4});
    }
    M.cone(pagoda,.5,1.8,gold,0,7,0,{seg:8});
    const pavilion=group(g,8,.08,4,0);
    for(let x of [-1.6,1.6])for(let z of [-1.5,1.5])cyl(pavilion,.19,.23,3.6,cedar,x,2,z);
    cyl(pavilion,.72,1.05,2.1,0x60795d,0,2.55,0,{seg:16});
    eaves(pavilion,2.8,2.6,3.8,1.53);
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
    const stops=[[136,132,7],[104,286,205],[87,362,320],[84,371,312]];
    for(const [i,[x,z,y]] of stops.entries()){
      const h=M.ridgeHeight(x,z);
      if(i===0||i===3){
        const deck=group(base,x,h,z,0);
        box(deck,15,.55,8,stone,0,.27,0);
        for(const a of [-6.9,6.9])for(const b of [-3.5,3.5])cyl(deck,.25,.32,10,slate,a,5,b);
        box(deck,16,.52,8,0xad3b35,0,10.35,0);
        M.textPlane(deck,[i?'정상역':'솔빛산 케이블카'],6,0,9,-4.05,{ry:pi,bg:'#173b43',color:'#fff8d2'});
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
    function line(t,s){
      const k=t<.61?0:t<.95?1:2;
      const a=stops[k],b=stops[k+1],u=(t-[0,.61,.95][k])/[.61,.34,.05][k];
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
      const t=trip?Math.min(1,trip.elapsed/22):.5-.5*Math.cos(time*.11);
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
  M.buildRidge=function(){
    root=group(M.far,80,0,centerZ,pi);
    root.scale.set(span,rise,span);
    terrain();
    trail([[-56/span,248/span],[-31,97],[-54,88],[-56,84],[-34,88],[0,86],[28,89],[53,83]],1.6);
    trail([[0,86],[-9,79],[12,72],[3,64],[0,57]],1.12);
    trail([[0,57],[0,46],[18,54],[29,41],[36,27],[21,25],[11,19],[24,13],[15,7],[0,1]],1);
    trail([[-65,81],[-103,79],[-119,51],[-115,15],[-122,1],[-127,0]],1.35);

    cathedral();chapel();temple();cable();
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
