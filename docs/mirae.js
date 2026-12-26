// Stations and timetables share metre coordinates and village seconds with cities.rs.
(function(M,T){
  'use strict';
  const group=M.group,box=M.box,cyl=M.cyl,round=M.rbox,tau=Math.PI*2;
  const pearl=0xf9f8ee,blue=0x236387,mint=0x19b6a5,ink=0x243956,sun=0xffae35;
  const colors=[mint,0x588ed8,0xee8660,0x7275bb,0x2a9d78];
  let root,kids=[],orb,last=-1,elapsed=0,lastWorld=null;
  // v5.7.0 — 24시간 대순환 버스 4대 · 기사 교대 준비 30분은 🤖 자율주행 · 차고지 좌표(러스트 cities.rs 의 bus_pose/depot_slot 과 1:1).
  const buses=[];
  const BUS_NAMES=['해솔 1호 · 대순환','미래 1호 · 대순환','해솔 2호 · 대순환','미래 2호 · 대순환'];
  const DEPOT_SLOTS=[[206,-128],[516,-128],[206,-131.4],[516,-131.4]];
  // 대순환 노선 제어점 [x,y,z] — 러스트 BUS_ROUTE_WP 와 같은 226개 점·같은 닫힌 Catmull-Rom(구간 10표본).
  // 해솔마을 외곽 → 큰다리(z=-110) → 미래시 서쪽·위쪽 마을 바깥 → 연구단지(882,-110) 바깥을 크게 감싸고 →
  // 아래쪽 마을 바깥 → 새봄마을(713,108)을 반지름 46m 로 감싸는 굽이 → 수족관 옆 → 작은다리(z=-50) → 해솔마을.
  const BUS_SPEED=5.5, BUS_PHASE=[0,0.5,0.25,0.75];
  // v5.7.0 — 기사 교대 준비(🤖 자율주행) 시간 — 러스트 cities.rs 의 BUS_HANDOVER_SECONDS=150(게임 30분)과 같다.
  // 주간조 21:30~22:00 · 야간조 05:30~06:00: 버스에 로봇 기사가 없고, 버스가 스스로 돈다.
  const BUS_HANDOVER_SECONDS=150;
  const busAutoAt=clock=>{const t=((clock%7200)+7200)%7200;return (t>=4800-BUS_HANDOVER_SECONDS&&t<4800)||t>=7200-BUS_HANDOVER_SECONDS;};
  const BUS_ROUTE_WP=[
    [-115,0.17,0], [-115,0.17,-26], [-114,0.17,-52], [-112,0.17,-76], [-104,0.17,-98],
    [-88,0.17,-114], [-64,0.17,-124], [-36,0.17,-130], [-4,0.17,-132], [30,0.17,-132],
    [64,0.17,-130], [100,0.17,-128], [135,0.17,-125], [165,0.17,-124], [186,0.17,-121],
    [200,0.17,-115], [212,0.17,-110], [217,0.64,-110], [222,1.109,-110], [227,1.579,-110],
    [232,2.049,-110], [237,2.518,-110], [240,2.8,-110], [247,2.8,-110], [253,2.8,-110],
    [259,2.879,-110], [265,3.259,-110], [271,3.888,-110], [277,4.689,-110], [283,5.59,-110],
    [289,6.516,-110], [295,7.393,-110], [301,8.145,-110], [307,8.699,-110], [313,8.98,-110],
    [318,9,-110], [330,9,-110], [345,9,-110], [360,9,-110], [375,9,-110],
    [390,9,-110], [405,9,-110], [415,9,-110], [422,9,-110], [427,8.98,-110],
    [432,8.767,-110], [437,8.355,-110], [442,7.789,-110], [447,7.111,-110], [452,6.363,-110],
    [457,5.59,-110], [462,4.835,-110], [467,4.139,-110], [472,3.547,-110], [477,3.101,-110],
    [482,2.845,-110], [487,2.8,-110], [492,2.8,-110], [496,2.8,-110], [500,2.8,-110],
    [504,2.424,-110], [510,1.861,-110], [516,1.297,-110], [522,0.734,-110], [526,0.358,-110],
    [528,0.17,-110], [539,0.17,-113], [541,0.17,-123], [540,0.17,-135], [531,0.17,-147],
    [520,0.17,-156], [513,0.17,-172], [509,0.17,-195], [507,0.17,-218], [506,0.17,-238],
    [514,0.17,-251], [531,0.17,-258], [556,0.17,-262], [586,0.17,-264], [618,0.17,-264],
    [652,0.17,-263], [685,0.17,-262], [715,0.17,-260.5], [742,0.17,-259], [765,0.17,-257.5],
    [786,0.17,-256.5], [804,0.17,-256], [818,0.17,-256.3], [830,0.17,-254.5], [841,0.17,-250],
    [851,0.17,-243.5], [861,0.17,-234.5], [870,0.17,-223], [877,0.17,-210], [882,0.17,-200],
    [897.5,0.17,-198.1], [912.4,0.17,-193.6], [926.4,0.17,-186.9], [936.7,0.17,-180], [944.8,0.17,-172.8],
    [949.7,0.17,-166.8], [953.9,0.17,-160.3], [956.9,0.17,-153.3], [960.4,0.17,-146.6], [963.3,0.17,-139.6],
    [965.6,0.17,-132.4], [968.1,0.17,-125.2], [969.7,0.17,-117.7], [971,0.17,-110], [972.2,0.17,-102.1],
    [972.6,0.17,-94], [972.3,0.17,-85.8], [971.3,0.17,-77.5], [969.5,0.17,-69.2], [966.4,0.17,-61.3],
    [962.7,0.17,-53.5], [957.8,0.17,-46.4], [952,0.17,-40], [940,0.17,-29], [922,0.17,-14],
    [900,0.17,2], [878,0.17,20], [858,0.17,36], [840,0.17,48], [824,0.17,60],
    [806,0.17,70], [786,0.17,78], [752.8,0.17,85], [758.3,0.17,100], [758.3,0.17,116],
    [752.8,0.17,131], [742.6,0.17,143.2], [728.7,0.17,151.2], [713,0.17,154], [697.3,0.17,151.2],
    [683.4,0.17,143.2], [673.2,0.17,131], [667.7,0.17,116], [667.7,0.17,100], [673.2,0.17,85],
    [683.4,0.17,72.8], [668,0.17,60], [650,0.17,54], [628,0.17,50], [610,0.17,42],
    [596,0.17,32], [585,0.17,21], [576,0.17,11], [566,0.17,3], [556,0.17,-1.5],
    [545,0.17,-2.2], [532,0.17,-3], [520,0.17,-5], [514,0.17,-12], [512,0.17,-26],
    [513,0.17,-40], [516,0.17,-50], [511,0.348,-50], [506,0.526,-50], [500,0.74,-50],
    [496,0.74,-50], [492,0.74,-50], [487,0.74,-50], [482,0.8,-50], [477,1.141,-50],
    [472,1.735,-50], [467,2.524,-50], [462,3.451,-50], [457,4.458,-50], [452,5.487,-50],
    [447,6.483,-50], [442,7.386,-50], [437,8.141,-50], [432,8.689,-50], [427,8.973,-50],
    [422,9,-50], [415,9,-50], [405,9,-50], [390,9,-50], [375,9,-50],
    [360,9,-50], [345,9,-50], [330,9,-50], [318,9,-50], [313,8.973,-50],
    [307,8.599,-50], [301,7.861,-50], [295,6.859,-50], [289,5.691,-50], [283,4.458,-50],
    [277,3.257,-50], [271,2.189,-50], [265,1.352,-50], [259,0.845,-50], [253,0.74,-50],
    [247,0.74,-50], [243,0.74,-50], [240,0.74,-50], [237,0.633,-50], [232,0.455,-50],
    [228,0.312,-50], [224,0.17,-50], [221,0.17,-42], [220,0.17,-30], [220,0.17,-16],
    [220,0.17,-2], [221,0.17,14], [222,0.17,30], [222,0.17,48], [222,0.17,64],
    [220,0.17,80], [215,0.17,96], [200,0.17,108], [180,0.17,114], [155,0.17,116],
    [125,0.17,117], [92,0.17,117], [60,0.17,116], [25,0.17,115], [-8,0.17,113],
    [-42,0.17,109], [-74,0.17,101], [-96,0.17,89], [-110,0.17,72], [-114,0.17,50],
    [-115,0.17,26],
  ];
  const busRoute=(function(){
    const n=BUS_ROUTE_WP.length, SEG=10, pts=[];
    const cr=(p0,p1,p2,p3,t)=>{const t2=t*t,t3=t2*t;
      const f=(a,b,c,d)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      return [f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1]),f(p0[2],p1[2],p2[2],p3[2])];};
    for(let i=0;i<n;i++){
      const p0=BUS_ROUTE_WP[(i+n-1)%n],p1=BUS_ROUTE_WP[i],p2=BUS_ROUTE_WP[(i+1)%n],p3=BUS_ROUTE_WP[(i+2)%n];
      for(let k=0;k<SEG;k++)pts.push(cr(p0,p1,p2,p3,k/SEG));
    }
    const cum=[0];
    for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];cum.push(cum[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));}
    return {pts,cum,L:cum[cum.length-1]};
  })();
  const busWrap=s=>((s%busRoute.L)+busRoute.L)%busRoute.L;
  function busAtDist(s){
    s=busWrap(s);
    const cum=busRoute.cum, n=busRoute.pts.length;
    let lo=0,hi=cum.length-1;
    while(lo+1<hi){const mid=(lo+hi)>>1; if(cum[mid]<=s)lo=mid; else hi=mid;}
    const i=Math.min(lo,n-1), seg=Math.max(1e-4,cum[i+1]-cum[i]), f=(s-cum[i])/seg;
    const a=busRoute.pts[i], b=busRoute.pts[(i+1)%n];
    return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f];
  }
  function busS(k,clock){const e=busWrap(BUS_SPEED*clock+BUS_PHASE[k]*busRoute.L); return k<2?e:busWrap(busRoute.L-e);}
  function busPoseAt(k,clock){
    const s=busS(k,clock), d=k<2?1:-1, a=busAtDist(s), b=busAtDist(s+d*0.45);
    return {x:a[0],y:a[1],z:a[2],yaw:Math.atan2(-(b[2]-a[2]), b[0]-a[0])};
  }
  // 버스 전용 차로 — 지상 구간(y<=0.3)만 이어 붙여 그린다(다리·램프는 기존 다리 면 그대로).
  function busLane(){
    const pts=busRoute.pts, start=pts.findIndex(p=>p[1]>0.3);
    let run=[];
    const flush=()=>{ if(run.length>1){
      M.ribbon(root,run.map(p=>[p[0],p[2]]),2.05,0.138,0x54626f,{rough:.95});
      M.ribbon(root,run.map(p=>[p[0],p[2]]),0.14,0.146,0xffd166,{rough:.9});
    } run=[]; };
    for(let j=0;j<pts.length;j++){const p=pts[(start+j)%pts.length]; if(p[1]<=0.3) run.push(p); else flush();}
    flush();
  }
  function road(pts,w,c=0xe6d7ba,y=.12){
    const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])));
    M.ribbon(root,curve.getPoints(52).map(v=>[v.x,v.z]),w,y,c);
  }
  function pad(g,r,y,c){cyl(g,r,r+.08,.12,c,0,y,0,{seg:40});}
  function sign(g,s,w,y,z){M.textPlane(g,[s],w,0,y,z,{color:'#fff7d7',bg:'#12455c',px:92});}
  function ring(g,r,y,color,t=.3){
    const m=new T.Mesh(new T.TorusGeometry(r,t,6,48),M.mat(color));
    m.rotation.x=Math.PI/2;m.position.y=y;g.add(m);return m;
  }
  function grove(g,x,z,i){
    cyl(g,.19,.28,2.4,0x775238,x,1.2,z,{seg:6});
    const crown=new T.Mesh(new T.DodecahedronGeometry(1.54),M.mat([0x4e9961,0x78b550,0xe6a7b6][i%3],{flat:true}));
    crown.position.set(x,2.86,z);crown.scale.y=1.24;g.add(crown);
  }
  // Prefabricated bays have a reveal, sill and individual panes on both street and garden faces.
  const oak=0xac633b,stone=0xe6d5b6,glass=0x336078,bronze=0xcf904e;
  function bay(g,x,y,z,w,h,n){
    box(g,w+.18,h+.2,.16,ink,x,y,z);
    for(let k=0;k<n;k++){
      const u=x-w/2+(k+.5)*w/n;
      box(g,w/n-.054,h,.085,k%3===1?0x548da2:glass,u,y,z+.08);
      box(g,w/n-.064,.105,.055,0x91c7ca,u,y+h*.33,z+.11);
    }
    box(g,w+.33,.125,.39,stone,x,y-h/2-.12,z+.09);
    box(g,w+.41,.09,.51,pearl,x,y+h/2+.13,z+.13);
  }
  function terrace(g,w,y,z){
    box(g,w,.18,1.27,stone,0,y,z);
    for(let k=-3;k<=3;k++)box(g,.065,.79,.065,ink,w*k/6.2,y+.43,z+.58);
    for(let h of [.35,.82])box(g,w,.065,.08,h<.5?ink:oak,0,y+h,z+.58);
  }
  function solar(g,x,y,z,w){
    box(g,w+.17,.09,2.25,pearl,x,y,z,{rx:.18});
    for(let k=-1;k<=1;k++)box(g,w,.064,.69,0x274566,x,y+.09-.131*k,z+.71*k,{rx:.18});
  }
  function home(h,id,c){
    const type=(id*7+Math.floor(id/10)*3)%10;
    const wall=[0xf2dfbd,0xd48967,0xe6eadf,0x96beb5,0xf6e7cb,0xb95f49,0xffefcf,0x7093a4,0xe2bd81,0xc3d6da][type];
    const roof=[ink,0x893f31,0x3f7077,0x364660,0x9b4830][id%5];
    const tall=[1,3,5,6,8].includes(type), top=tall?5.05:3.1;
    box(h,5.65,.36,4.76,stone,0,.21,0);
    box(h,5.4,2.72,4.46,wall,0,1.71,0);
    for(let s of [-1,1]){
      bay(h,1.7*s,1.79,2.28,1.24,1.29,2);
      const flank=group(h,2.72*s,0,0,s*Math.PI/2);
      bay(flank,0,1.84,0,2.62,1.16,3);
      for(let k=0;k<3;k++)box(h,.087,2.62,.12,oak,s*(2.39+.12*k),1.68,2.27);
      box(h,1.39,.29,.49,oak,s*1.72,.74,2.54);
      for(let k=-1;k<=1;k++)M.sph(h,.24,k?0x538b47:0xe58e6b,s*1.72+k*.39,.99,2.54,{wseg:6,hseg:4});
    }
    bay(group(h,0,0,-2.28,Math.PI),0,1.86,0,3.65,1.25,5);
    // Split sliding entrance, NFC reader, light strip and dock.
    box(h,1.6,2.46,.24,ink,0,1.55,2.28);
    for(const s of [-1,1]){
      box(h,.623,2.09,.12,oak,.33*s,1.43,2.416);
      box(h,.154,1.37,.09,glass,.45*s,1.65,2.47);
      box(h,.05,.49,.07,bronze,.09*s,1.44,2.5);
    }
    box(h,2.16,.14,1.19,roof,0,2.78,2.79,{rx:.09});
    box(h,1.81,.055,.12,0xffd578,0,2.67,3.2);
    box(h,.24,.43,.13,ink,.89,1.54,2.32);
    box(h,.16,.14,.06,0x45ffdd,.89,1.61,2.4);
    sign(h,(id-99)+'호',.54,2.26,2.55);
    for(let k=0;k<3;k++)box(h,2.24-k*.16,.12,1.31-k*.27,stone,0,.13+k*.11,2.91-k*.135);
    box(h,1.24,.035,.36,c,0,.44,2.83);
    box(h,.49,.99,.41,ink,-1.51,.56,3.39);
    box(h,.51,.25,.44,c,-1.51,1.02,3.39);
    box(h,.26,.14,.05,0x76f3ea,-1.51,.79,3.6);
    if(tall){
      const w=type===3?3.45:4.83;
      box(h,5.78,.22,4.84,pearl,0,3.06,0);
      box(h,w,1.99,3.86,type===5?oak:pearl,0,4,-.23);
      bay(h,0,4.06,1.73,w-.75,1.27,4);
      terrace(h,w,3.09,2.27);
    }
    if([0,1,4,6].includes(type)){
      const slope=type===4 ? .62 : .4;
      for(const s of [-1,1]){
        const wing=group(h,1.53*s,top+.77,0,0);
        wing.rotation.z=-s*slope;
        box(wing,3.15/Math.cos(slope),.22,5.15,roof,0,0,0);
        for(let k=-3;k<=3;k++)box(wing,3.15/Math.cos(slope),.05,.057,stone,0,.12,k*.73);
      }
      for(const s of [-1,1]){
        const shape=new T.Shape();
        shape.moveTo(-2.7,top-.2);shape.lineTo(2.7,top-.2);
        shape.lineTo(2.7,top+.77-1.17*Math.tan(slope));
        shape.lineTo(0,top+.77+1.53*Math.tan(slope));
        shape.lineTo(-2.7,top+.77-1.17*Math.tan(slope));
        const m=new T.Mesh(new T.ShapeGeometry(shape),M.mat(wall));
        m.rotation.y=s<0?Math.PI:0;m.position.z=s*(tall?1.69:2.235);h.add(m);
      }
      cyl(h,.34,.34,.16,ink,0,top+.68,tall?1.77:2.31,{rx:Math.PI/2,seg:16});
      cyl(h,.254,.254,.17,0x68b1c9,0,top+.68,tall?1.79:2.33,{rx:Math.PI/2,seg:16});
      box(h,.05,.54,.054,stone,0,top+.68,tall?1.89:2.43);
      box(h,.54,.05,.054,stone,0,top+.68,tall?1.89:2.43);
      box(h,.59,1.42,.65,oak,1.98,top+1.02,-1.07);
      box(h,.78,.16,.86,stone,1.98,top+1.77,-1.07);
    }else if(type===2||type===8){
      cyl(h,2.26,2.52,.39,roof,0,top+.1,0);
      M.sph(h,2.2,0x468c98,0,top+.15,0).scale.y=.7;
      for(let k=0;k<3;k++)ring(h,2.19*Math.sqrt(1-(k*.36)**2),top+.22+k*.54,pearl,.064);
      cyl(h,.54,.62,.24,bronze,0,top+1.71,0);
    }else{
      box(h,5.96,.26,4.93,roof,0,top+.03,0);
      if(type===7||type===5){
        for(let s of [-1,1])box(h,.14,1.15,.14,oak,s*2.1,top+.65,1.38);
        for(let j=-4;j<=4;j++)box(h,.25,.17,3.96,oak,j*.52,top+1,-.15,{rx:-.2});
      }else solar(h,0,top+.42,-.32,4.35);
      for(let s of [-1,1])box(h,.35,.42,3.95,0x588246,s*2.53,top+.28,0);
    }
  }
  // Slot numbers match STOP_ANGLES in cities.rs. Keep the ring itself clear.
  const stops=[1,3,6,9], signs=['충전 쉼터','생활 상점','신호 게임','만남터'];
  function amenity(parent,index){
    const a=tau*stops[index]/10;
    const h=group(parent,22.36*Math.sin(a),0,22.36*Math.cos(a),a+Math.PI);
    const accent=[0x139781,0xcf5436,0x65449a,0xa66536][index];
    round(h,5.46,.18,5.35,.08,stone,0,.1,.39);
    if(index===3){
      cyl(h,2.99,3,.16,oak,0,.19,0,{seg:12});
      cyl(h,.19,.24,.85,ink,0,.65,0);
      cyl(h,1,1,.14,pearl,0,1.1,0);
      for(let j=0;j<5;j++){
        const b=(j+.5)*tau/5;
        cyl(h,.44,.36,.55,accent,1.57*Math.sin(b),.51,1.57*Math.cos(b));
      }
      cyl(h,.095,.095,3.12,ink,0,1.64,0);
      cyl(h,.22,2.86,1.04,0xf78250,0,3.47,0,{seg:10});
      M.sph(h,.16,sun,0,4.05,0);
      sign(h,signs[index],2.38,2.88,2.46);
      return;
    }
    for(const s of [-1,1])box(h,.19,3.12,.22,ink,2.29*s,1.73,-1.22);
    round(h,5.44,.31,4.31,.13,accent,0,3.25,0);
    box(h,4.9,.095,.14,pearl,0,3.09,1.8);
    sign(h,signs[index],2.83,3.32,2.21);
    if(index===0){
      solar(h,0,3.65,-.32,4.48);
      for(const s of [-1,1]){
        round(h,1.16,2.34,.84,.14,pearl,s*1.29,1.41,-.4);
        box(h,.91,1.25,.12,ink,s*1.29,1.75,.05);
        for(let j=0;j<4;j++)box(h,.62,.15,.08,mint,s*1.29,1.36+j*.25,.13);
        cyl(h,.73,.75,.1,accent,s*1.29,.25,1.06);
        ring(group(h,s*1.29,0,1.06,0),.57,.33,sun,.035);
      }
    }else if(index===1){
      box(h,4.42,2.4,1.88,pearl,0,1.47,-.42);
      bay(h,0,1.97,.57,3.92,1.16,4);
      for(let k=-4;k<=4;k++){
        box(h,.52,.14,1.6,k%2?accent:pearl,.52*k,2.68,1.18,{rx:.26});
        box(h,.44,.35,.38,[mint,sun,accent][(k+4)%3],.48*k,1.33,1.26);
      }
      box(h,4.63,1,.73,oak,0,.7,1.24);
    }else{
      for(const s of [-1,1]){
        round(h,1.85,2.52,1.34,.12,ink,s*1.14,1.46,0);
        box(h,1.62,1.1,.14,accent,s*1.14,1.95,.7);
        box(h,1.8,.19,.75,pearl,s*1.14,1.19,1.01);
        for(let j=-1;j<=1;j++){
          const color=[sun,mint,0xff7d85][j+1];
          M.sph(h,.16,color,s*1.14+j*.46,1.97,.8);
          cyl(h,.12,.12,.12,color,s*1.14+j*.46,1.32,1.06);
        }
      }
    }
  }
  function quarter(d,buildings){
    const x=548+d%5*66,z=d<5?-187:-33,c=colors[d%5],g=group(root,x,0,z,0);
    pad(g,27,-.065,0x79ac56);ring(g,18.12,.008,0xf4dfb9,1.62).scale.z=.035;
    if(d<6)M.buildThemePark(root,[2,3,5,0,4,1][d],x,z);
    else{
      pad(g,16.7,.04,0x83c26c);pad(g,5.3,.11,stone);pad(g,4.57,.19,0x55b7c9);
      for(let k=0;k<8;k++){
        const a=tau*(k+.5)/8,q=group(g,0,0,0,a);
        M.ribbon(q,[[0,5],[.65,9],[-.25,13],[0,18]],.57,.15,pearl);
        M.flowers(q,3.53,10,1.65,23,[pearl,c,sun],d*31+k);
        if(d===6)box(q,.32,7,1,bronze,2.1,3.6,0,{rz:.49});
        if(d===7)cyl(q,.44,.64,2+k*.66,k%2?c:sun,0,1.3+k*.33,2.72);
        if(d===8)M.sph(q,1.2,k%2?pearl:c,0,1.62,2.19).scale.set(.71,1.36,1.7);
        if(d===9)box(q,.61,4.45,.74,oak,0,2.29,3.1);
      }
      if(d===9)cyl(g,.36,4.79,2.8,ink,0,5.77,0,{seg:8});
      else M.sph(g,1.45,sun,0,d===6?5.9:3,0);
    }
    for(let j=0;j<10;j++){
      const a=tau*(j+.5)/10,dx=Math.sin(a),dz=Math.cos(a),id=100+d*10+j;
      const h=group(g,23*dx,0,23*dz,a+Math.PI);
      box(h,1.58,.08,2.44,0xffebca,0,.045,3.6);
      home(h,id,colors[(d+j)%5]);
      buildings.push({id:buildings.length,kind:'house',house:id,name:'미래시 '+(id-99)+'호',x:x+23*dx,z:z+23*dz,w:5.8,d:5,yaw:a+Math.PI,color:c});
      M.flowers(h,1.88,3.24,.58,9,[sun,pearl,0xe38896],id);
      const kiosk=stops.indexOf(j+1);
      if(kiosk>=0){amenity(g,kiosk);continue;}
      const b=a+.27;
      if(j!==4 && j!==9)for(let k=0;k<3;k++)M.bush(g,22*Math.sin(b+k*.046),22*Math.cos(b+k*.046),.89,0x578848);
      if(j%2===0){
        M.lamp(x+17.7*Math.sin(b),z+17.7*Math.cos(b),2.46);
        M.bench(x+15.35*dx,z+15.35*dz,a+Math.PI);
        M.tree(x+14*Math.sin(a+.19),z+14*Math.cos(a+.19),.72,{kind:['blossom','pine','autumn','round','blossom'][j/2]});
      }
    }
    const s=d<5?1:-1;
    road([[x,z+17*s],[x,z+26*s],[x+1,z+34*s],[x,z+48*s]],1.41,0xf9e8c4,.15);
  }
  function lobby(g,z,c){
    for(let s of [-1,1]){
      box(g,1.43,3.2,.21,ink,s*.75,1.94,z);
      box(g,1.21,2.65,.15,glass,s*.75,2.05,z+.15);
      box(g,.09,1,.14,bronze,s*.25,1.77,z+.28);
      cyl(g,.128,.18,3.69,ink,s*2.47,2,z+2.19);
    }
    for(let j=0;j<3;j++)box(g,6-j*.38,.14,3-j*.62,stone,0,.22+.14*j,z+1.51-.31*j);
    for(let k=-4;k<=4;k++)box(g,.56,.19,3.05,k%2?pearl:c,k*.56,3.89,z+1.35,{rx:.12});
  }
  function frontage(g,d,c){
    for(let s of [-1,1]){
      const wing=group(g,5.69*s,0,6.19,0);
      bay(wing,0,2.47,0,5.37,2.61,4);
      const end=group(g,9.59*s,0,0,s*Math.PI/2);
      bay(end,0,2.51,0,9.25,2.67,7);
      for(let j=-2;j<=2;j++){
        const x=j*1.2;
        if(d%3===0)box(wing,.19,4.99,.74,bronze,x,2.69,.3,{ry:.4});
        if(d%3===1)box(wing,6.1,.13,.81,oak,0,4.42+j*.29,.32,{rx:.18});
        if(d%3===2)box(wing,.21,5.09,.48,c,x,2.73,.32,{rz:.33*s});
      }
      box(wing,5.8,.41,.91,stone,0,.63,.61);
      for(let k=0;k<7;k++)M.bush(wing,k*.78-2.34,.69,.99,k%2?0x879840:0x437858);
    }
    lobby(g,6.52,c);
    if(d===0)for(let j=0;j<9;j++)ring(g,6.06*Math.cos(j*.15),5.53+6*Math.sin(j*.15),pearl,.067);
    if(d===5)for(let s of [-1,1])for(let k=0;k<9;k++)
      cyl(g,.072,.072,6.9,pearl,s*4.3+4*Math.sin(k*.7),9,4*Math.cos(k*.7));
    if(d===9)for(let j=0;j<12;j++)
      box(g,.12,.38,.09,ink,2.29*Math.sin(j*tau/12),13+2.29*Math.cos(j*tau/12),3.82,{rz:-j*tau/12});
  }
  function campusDetails(g,k,c){
    if(k===0){
      for(let s of [-1,1]){
        const wing=group(g,s*14,0,0,0);
        for(const y of [1.84,4.59]){
          bay(wing,0,y,10.04,8.73,1.78,6);
          bay(group(wing,s*5.55,0,0,s*Math.PI/2),0,y,0,16.67,1.78,10);
          bay(group(wing,0,0,-10.07,Math.PI),0,y,0,8.33,1.78,5);
        }
        for(let j=-3;j<=3;j++)box(wing,.16,6.11,.56,oak,j*1.49,3.32,10.39);
        box(wing,10.8,.33,1.76,c,0,6.19,10.4);
        box(wing,10.7,.23,1.6,pearl,0,3.14,10.3);
      }
      lobby(g,3.14,c);
      for(let n=0;n<4;n++)box(g,16-n*.56,.17,3-n*.55,stone,0,.24+n*.17,7.68-n*.275);
      cyl(g,2.22,2.22,4,stone,0,10,0,{seg:8});
      cyl(g,.09,3,3.25,ink,0,13.47,0,{seg:8});
      cyl(g,1.28,1.31,.25,ink,0,10.15,2.24,{rx:Math.PI/2});
      cyl(g,1.09,1.09,.31,pearl,0,10.15,2.26,{rx:Math.PI/2});
      box(g,.12,.91,.08,ink,0,10.53,2.45);
      box(g,.62,.12,.08,ink,.29,10.15,2.45);
    }else if(k===1){
      for(let i=-1;i<=1;i++){
        const tower=group(g,i*10,0,i?3:-5,0),h=i?12:24;
        for(let j=0;j<20;j++)box(tower,.17,h,.33,stone,5*Math.sin(j*tau/20),h/2+.43,5*Math.cos(j*tau/20),{ry:j*tau/20});
        ring(tower,4.7,h+.96,c,.23);
        cyl(tower,.17,.24,4,ink,0,h+2,0);M.sph(tower,.39,sun,0,h+4,0);
        if(i)lobby(tower,5.1,c);
      }
    }else if(k===2){
      for(let j=0;j<32;j++){
        const rib=group(g,0,0,0,tau*j/32);
        box(rib,.38,7.66,.44,ink,0,4,15.78,{rx:-.24});
        box(rib,.23,2,.59,mint,0,4,15.9);
      }
      lobby(g,16.64,c);
    }else if(k===3){
      for(let s of [-1,1]){
        const p=group(g,s*11,0,5,0);
        lobby(p,6.82,c);
        for(let j=1;j<=3;j++)ring(p,Math.sqrt(49-j*j*2.25),.42+j*1.5,pearl,.084);
      }
    }else{
      for(let i=-1;i<=1;i++){
        const shop=group(g,i*11,0,10.38,0);
        for(let j=0;j<8;j++)box(shop,5.97,.093,.16,stone,0,.82+j*.56,0);
        for(let s of [-1,1])box(shop,.35,5.45,.43,sun,s*3.21,2.93,0);
        bay(shop,0,6.05,0,7.54,1.14,6);
        for(let n=0;n<4;n++)box(shop,2,.065,.37,pearl,0,.25,1+n*1.3);
      }
    }
    for(let s of [-1,1]){
      M.flowers(g,6*s,16,2,32,[sun,c,pearl],k+31);
      box(g,6,.48,.95,oak,10*s,.61,14);
      for(let j=-2;j<=2;j++)M.bush(g,10*s+j,14,1.4,0x588c49);
    }
  }
  const titles=['별빛 천문대','로봇 도서관','양자 통신국','수직 농장','태양광 발전관',
    '바다 수족관','모빌리티 공방','빛의 공연장','구름 호텔','미래 시계탑'];
  const stages=[];
  M.landmarkView=function(name,cam){
    if(name==='busdepot0'||name==='busdepot1'){
      const cx=name==='busdepot0'?206:516;
      Object.assign(cam,{tx:cx,tz:-127.5,ty:2.4,az:.28,el:.42,dist:44});
      return true;
    }
    if(/^amenity[0-3]$/.test(name)){
      const a=tau*stops[+name.slice(-1)]/10;
      Object.assign(cam,{tx:548+21*Math.sin(a),tz:-187+21*Math.cos(a),ty:1.4,az:a+Math.PI+.3,el:.43,dist:15});
      return true;
    }
    if(!/^land[0-9]$/.test(name))return false;
    const d=+name[4];
    Object.assign(cam,{tx:548+66*(d%5),tz:d<5?-235:19,ty:7,az:d<5?.39:Math.PI+.39,el:.4,dist:49});
    return true;
  };
  function landmark(d){
    // v5.7.0 — 위쪽 5개 체험관을 4m 남쪽(-235)으로 옮겨 태양광 발전관과 고가 순환열차 사이에 바깥 고리 도로가 지나갈 자리를 만든다.
    const x=548+66*(d%5),z=d<5?-235:19,rot=d<5?0:Math.PI;
    const g=group(root,x,0,z,rot),c=[0x445999,0xbd674a,mint,0x549957,sun,0x168eb4,0xcb4f38,0x974387,0x3798a7,0x966648][d];
    pad(g,17,.06,0xf5dfb1);ring(g,16,.2,c,.17);
    road([[x,z],[x+2,z+(d<5?15:-15)],[x,z+(d<5?36:-36)]],1.5,0xffe9bb,.25);
    round(g,19,5,12,1.3,pearl,0,2.7,0);
    round(g,19.1,3.1,12.1,1,blue,0,2.87,0);
    for(let k=-4;k<=4;k++)box(g,.29,4.8,12.4,pearl,k*2,2.67,0);
    round(g,20,.64,13,.29,c,0,5.28,0);
    box(g,4,3.7,.55,ink,0,2,6.2);
    box(g,.11,3.7,.6,pearl,0,2,6.21);
    box(g,7,.23,3,pearl,0,4.01,7.5);
    frontage(g,d,c);
    sign(g,titles[d],5.2,4.99,6.81);
    for(let s of [-1,1]){
      for(let j=0;j<3;j++)grove(g,s*12,j*4-5,j+d);
      box(g,4,.59,1,0xbd7142,s*6,.58,10);
      cyl(g,.11,.16,4,ink,s*9,2,9);
      M.sph(g,.45,0xffdf86,s*9,4,9);
    }
    if(d===0){
      M.sph(g,6,0x809cbe,0,5.5,0);
      ring(g,6,5.8,pearl);
      cyl(g,1.2,1.6,9,ink,0,10,3,{rx:1.04});
      cyl(g,1.38,1.38,.69,sun,0,12.2,6.8,{rx:1.04});
    }else if(d===1){
      for(let j=0;j<3;j++){
        const b=group(g,0,6.7+j*2.4,0,(j-1)*.21);
        round(b,15,2.4,9,.5,[mint,c,blue][j],0,0,0);
        box(b,14,1.7,9.1,pearl,.4,0,0);
      }
    }else if(d===2){
      for(let s of [-1,1]){
        const dish=group(g,s*5,9,0,s*.57);
        cyl(g,.45,.73,4,ink,s*5,7.5,0);
        cyl(dish,4,.8,2,pearl,0,1,0,{rx:.55});
        cyl(dish,.14,.24,4,c,0,2,1.23,{rx:.55});
        M.sph(dish,.55,sun,0,3.6,2.25);
      }
    }else if(d===3){
      for(let j=0;j<4;j++){
        const r=8-j;
        cyl(g,r,r,2.2,0x5da298,0,6.7+j*2.3,0);
        ring(g,r,7.6+j*2.3,0x87c742,.61);
      }
      grove(g,0,14,d);M.sph(g,3,mint,0,15,0);
    }else if(d===4){
      for(let j=-2;j<=2;j++){
        const p=group(g,j*3.6,8,0,0);
        cyl(p,.23,.35,2.6,ink,0,-1.2,0);
        for(let k=-2;k<=2;k++)box(p,3.45,.28,1.85,0x193d77,0,-k*.81,k*1.85,{rx:.41});
      }
    }else if(d===5){
      for(let s of [-1,1]){
        cyl(g,4,4,7,0x2cb1cb,s*4.3,9,0);
        for(let j=0;j<3;j++)ring(group(g,s*4.3,0,0,0),4,6+j*3.2,pearl);
        M.sph(g,2.4,0x75d5ed,s*4.3,12.3,0);
        for(let j=0;j<3;j++)M.sph(g,.47,sun,s*4.3+j-1,8+j,4);
      }
    }else if(d===6){
      for(let s of [-1,1]){
        const wheel=group(g,s*4.2,9,0,0);
        ring(wheel,3.1,0,ink,.88).rotation.x=0;
        for(let k=0;k<5;k++)box(wheel,.27,5.6,.36,c,0,0,0,{rz:k*.63});
        M.sph(wheel,.94,pearl,0,0,0);
      }
    }else if(d===7){
      for(let j=-3;j<=3;j++){
        const h=10-Math.abs(j)*2;
        cyl(g,1.15,1.15,h,j%2?c:sun,j*2.47,5.6+h/2,0);
      }
    }else if(d===8){
      for(let j=0;j<5;j++){
        const f=group(g,0,7+j*3,0,j*.16);
        round(f,13,3,9,1.2,blue,0,0,0);
        round(f,14,.56,10,.27,pearl,0,1.31,0);
      }
    }else{
      box(g,7,12,7,c,0,11,0);
      cyl(g,0,5.7,7,ink,0,20.5,0,{seg:4});
      cyl(g,2.8,2.8,.4,pearl,0,13,3.58,{rx:Math.PI/2});
      box(g,.25,2,.2,ink,0,14,3.88);box(g,2,.25,.21,ink,1,13,3.89);
    }
    // Two separately batched annexes unlock from persisted sales, without charging residents.
    for(let tier=0;tier<2;tier++){
      const wing=group(M.actors,x,0,z,rot),side=tier?1:-1;
      const h=8+tier*5;
      cyl(wing,3.4,3.7,h,blue,side*9,h/2,-6);
      for(let j=1;j<=h;j+=2) cyl(wing,3.73,3.73,.36,pearl,side*9,j,-6);
      cyl(wing,3.7,3.7,.82,c,side*9,h,-6);
      if(tier){
        box(wing,18,1.9,2.7,blue,0,7,-7);
        box(wing,18,.24,3,pearl,0,8,-7);
        M.sph(wing,1.7,sun,9,h+1,-6);
      }
      M.bakeRig(wing,[]);wing.visible=false;
      stages.push({wing,threshold:(tier*10+d+1)*250000});
    }
  }
  // 3안 · 숲길·피크닉 잔디밭 — 넓은 2톤 잔디밭 가운데 따뜻한 나무 팔각 정자 하나,
  // 잔디밭을 둥글게 감싸는 크림·베이지 타원 산책로, 나무 피크닉 테이블·파스텔 돗자리·벤치·돌 디딤돌,
  // 낮은 둥근 덤불·소나무·둥근 활엽수 군락과 작은 노란 꽃밭. 양 끝은 숲길 산책로로 이어진다.
  // 로봇 산책 줄(z=-125 · -95 → 공원 로컬 z=±15)과 입구(±33·0)는 비워 두어 Rust 쪽 산책 경로와 그대로 맞는다.
  function centralPark(){
    const grass=0x86bf5c, grassHi=0x9dd877, grassHi2=0xa7df82,
          stoneC=0xf3ead6, stoneEdge=0xdccaa9, pathWarm=0xf8f1e0,
          oakW=0xac6a3e, oakD=0x86492a, oakL=0xc98e58,
          roofC=0x9c5a34, roofD=0x7c4325, gold=0xf3cf6b,
          matPink=0xf6b6c6, matCream=0xf6e6c2, matSky=0xbfe0f2, matMint=0xcfe7bd, matLav=0xe0d2f0,
          stoneA=0xe9dec8, stoneB=0xd9ccb2, rockC=0xb9b2a2;
    const strip=group(root,680,0,-110,0);
    const L=(x,z)=>[680+x,-110+z];
    const worldFlower=(x,z,r,n,cols,seed)=>M.flowers(root,680+x,-110+z,r,n,cols,seed);
    const worldBench=(x,z,ry)=>M.bench(680+x,-110+z,ry);
    const worldLamp=(x,z,h)=>M.lamp(680+x,-110+z,h);
    const worldTree=(x,z,s,k)=>M.tree(680+x,-110+z,s,{kind:k});

    // ── 잔디 바닥 — 긴 띠 + 양 끝 둥근 마당. 가운데 타원은 한 톤 밝은 잔디(2톤).
    box(strip,286,.06,46,grass,0,.01,0);
    for(const side of [-1,1])pad(group(strip,side*143,0,0,0),23,-.02,grass);
    function ovalPad(a,b,y,c){
      const m=new T.Mesh(new T.CylinderGeometry(1,1,.03,56),M.mat(c,{rough:.96}));
      m.position.set(0,y,0);m.scale.set(a,1,b);m.receiveShadow=true;m.castShadow=false;strip.add(m);return m;
    }
    function ovalPts(a,b,n){
      const out=[];for(let i=0;i<n;i++){const t=i/n*tau;out.push(L(a*Math.cos(t),b*Math.sin(t)));}return out;
    }
    ovalPad(62.4,18.0,.05,grassHi);
    ovalPad(55.2,15.6,.056,grassHi2);

    // ── 크림·베이지 타원 산책로 — 잔디밭을 둥글게 감싼다(폭 2.7m).
    const PA=64.0,PB=19.5;
    M.ribbon(root,ovalPts(PA,PB,112),1.42,.082,stoneEdge,{closed:true,rough:.96});
    M.ribbon(root,ovalPts(PA,PB,112),1.2,.094,stoneC,{closed:true,rough:.94});
    M.ribbon(root,ovalPts(PA,PB,112),.42,.104,pathWarm,{closed:true,rough:.94});

    // ── 원형 정원 마을로 곧게 뻗는 연결 길 — 둘레 큰길 쪽(위·아래)으로 x=-33·0·33.
    //   위·아래 x=±33 은 마을에서 공원으로 들어오는 2차선 도로와 같은 줄이다.
    for(const x of [-33,0,33]){
      const edge=PB*Math.sqrt(Math.max(0,1-(x/PA)*(x/PA)));
      for(const s of [-1,1]){
        const z0=s*(edge-.5),z1=s*28.6,zm=s*(Math.abs(z0)+Math.abs(z1))/2;
        M.ribbon(root,[L(x,z0),L(x,zm),L(x,z1)],1.2,.086,stoneEdge,{rough:.96});
        M.ribbon(root,[L(x,z0),L(x,zm),L(x,z1)],1.02,.098,stoneC,{rough:.94});
        M.ribbon(root,[L(x,z0),L(x,zm),L(x,z1)],.3,.106,pathWarm,{rough:.94});
      }
    }
    // ── 양 끝 숲길 — 타원 산책로 좌우 끝에서 공원 끝까지 살랑이는 크림 돌길.
    for(const s of [-1,1]){
      const pts=[];for(let i=0;i<=26;i++){const t=i/26,x=s*(62+i*3.05),z=1.5*Math.sin(t*Math.PI*2.1)*t;pts.push(L(x,z));}
      M.ribbon(root,pts,1.0,.084,stoneEdge,{rough:.96});
      M.ribbon(root,pts,.82,.096,stoneC,{rough:.94});
    }

    // ── 돌 디딤돌 — 정자에서 산책로·숲길로: 남북(연결 길) + 동서(숲길).
    function stepRun(x0,z0,x1,z1,count){
      const dx=x1-x0,dz=z1-z0;
      for(let i=0;i<count;i++){
        const t=(i+.7)/(count+.3);
        const x=x0+dx*t+Math.sin(i*2.3)*.22,z=z0+dz*t+Math.cos(i*1.9)*.2;
        const r=.4+.13*Math.abs(Math.sin(i*1.37));
        const m=new T.Mesh(new T.CylinderGeometry(r*.92,r,r*.14,9),M.mat(i%2?stoneA:stoneB,{rough:.95}));
        m.position.set(x,.082,z);m.rotation.y=i*.7;m.receiveShadow=true;m.castShadow=false;strip.add(m);
      }
    }
    for(const s of [-1,1]){
      stepRun(0,s*5.5,0,s*19.2,8);
      stepRun(s*5.5,0,s*63.6,0,25);
    }

    // ── 팔각 정자 — 돌 기단 두 단 · 나무 마루 · 기둥 8 · 난간 4면(대각) · 팔각 지붕 2단.
    const gz=group(strip,0,0,0,0);
    cyl(gz,4.62,4.78,.26,stoneEdge,0,.13,0,{seg:8,ry:Math.PI/8});
    cyl(gz,4.08,4.2,.22,stoneC,0,.35,0,{seg:8,ry:Math.PI/8});
    cyl(gz,3.74,3.74,.17,oakD,0,.53,0,{seg:8,ry:Math.PI/8});
    cyl(gz,3.48,3.48,.06,oakL,0,.635,0,{seg:8,ry:Math.PI/8});
    const R=3.26,floorY=.66,postH=2.42;
    for(let k=0;k<8;k++){
      const a=k*tau/8+Math.PI/8,x=Math.cos(a)*R,z=Math.sin(a)*R;
      cyl(gz,.15,.18,postH,oakW,x,floorY+postH/2,z,{seg:8});
      box(gz,.46,.2,.46,oakD,x,floorY+postH+.05,z,{ry:-a});
      box(gz,.34,.14,.34,stoneC,x,floorY+.07,z,{ry:-a});
    }
    for(const k of [0,2,4,6]){                      // 난간 — 동서남북 입구는 비운다
      const mid=Math.PI/4+k*Math.PI/4,rg=group(gz,0,0,0,-mid);
      const d=R*Math.cos(Math.PI/8),len=2*R*Math.sin(Math.PI/8);
      box(rg,.12,.1,len,oakW,d,floorY+.86,0);
      box(rg,.1,.08,len,oakW,d,floorY+.34,0);
      for(let j=-3;j<=3;j++)box(rg,.055,.5,.055,oakD,d,floorY+.6,j*len/7.4);
    }
    for(let k=0;k<8;k++){                            // 들보 · 처마 도리
      const mid=Math.PI/4+k*Math.PI/4,rg=group(gz,0,0,0,-mid);
      const d=R*Math.cos(Math.PI/8),len=2*R*Math.sin(Math.PI/8)+.36;
      box(rg,.2,.24,len,roofD,d,floorY+postH+.2,0);
      box(rg,.24,.1,len+.2,oakW,d,floorY+postH+.4,0);
    }
    function octRoof(r,h,c,baseY){
      const m=new T.Mesh(new T.ConeGeometry(r,h,8),M.mat(c,{rough:.9}));
      m.position.set(0,baseY+h/2,0);m.rotation.y=Math.PI/8;m.castShadow=true;m.receiveShadow=true;gz.add(m);return m;
    }
    cyl(gz,4.82,4.82,.17,roofD,0,3.52,0,{seg:8,ry:Math.PI/8});
    octRoof(4.55,1.78,roofC,3.6);
    for(let k=0;k<8;k++){                            // 지붕 골
      const a=k*tau/8+Math.PI/8,rg=group(gz,0,0,0,-a);
      box(rg,4.78,.085,.12,roofD,2.24,4.49,0,{rz:-Math.atan2(1.78,4.55)});
    }
    cyl(gz,.92,1.06,.5,roofD,0,5.55,0,{seg:8,ry:Math.PI/8});
    for(let k=0;k<8;k++){
      const a=k*tau/8+Math.PI/8,x=Math.cos(a),z=Math.sin(a);
      box(gz,.16,.5,.16,oakW,x,5.55,z,{ry:-a});
    }
    octRoof(1.78,.92,roofC,5.78);
    cyl(gz,.05,.07,.42,oakD,0,6.72,0,{seg:6});
    M.sph(gz,.18,gold,0,6.98,0);
    for(const mid of [Math.PI/4,Math.PI*5/4]){      // 안쪽 나무 벤치 두 개
      const rg=group(gz,0,0,0,-mid);
      box(rg,.44,.07,1.5,oakL,2.42,floorY+.4,0);
      box(rg,.1,.4,.1,oakD,2.62,floorY+.2,-.55);
      box(rg,.1,.4,.1,oakD,2.62,floorY+.2,.55);
    }
    M.flatten(gz);

    // ── 나무 피크닉 테이블 · 파스텔 돗자리
    function picnicTable(x,z,ry){
      const g=group(strip,x,0,z,ry);
      box(g,1.9,.08,.8,oakL,0,.78,0);
      box(g,1.94,.025,.84,oakW,0,.832,0);
      for(const s of [-1,1]){
        box(g,1.9,.07,.3,oakL,0,.45,s*.66);
        for(const q of [-1,1]){
          box(g,.085,.9,.085,oakD,q*.62,.42,s*.33,{rx:s*.5});
          box(g,.085,.07,1.55,oakD,q*.62,.45,0);
          box(g,.09,.45,.09,oakD,q*.55,.22,s*.66);
        }
      }
      M.flatten(g);
      return g;
    }
    function picnicMat(x,z,ry,w,d,c){
      const g=group(strip,x,0,z,ry);
      round(g,w+.16,.035,d+.16,.08,pearl,0,.062,0,{shadow:false});
      round(g,w,.03,d,.07,c,0,.082,0,{shadow:false});
      round(g,w*.36,.02,d*.94,.05,pearl,0,.096,0,{shadow:false});
      return g;
    }
    picnicTable(18.5,6.3,.12); picnicTable(-19.5,-5.8,-.2);
    picnicTable(38.0,6.4,-.26); picnicTable(-38.5,6.0,.3);
    picnicTable(-14.0,10.2,.05); picnicTable(13.0,-10.6,-.06);
    picnicMat(11.5,2.2,.18,3.2,2.1,matPink);
    picnicMat(-12.5,1.6,-.12,3.0,2.0,matSky);
    picnicMat(28.6,9.6,.22,2.8,1.9,matCream);
    picnicMat(-28.0,-9.4,-.16,2.9,1.9,matMint);
    picnicMat(30.0,-9.6,-.24,2.6,1.8,matSky);
    picnicMat(-31.0,9.8,.2,2.6,1.8,matPink);
    picnicMat(6.2,10.2,.06,2.8,1.9,matCream);
    picnicMat(-6.6,-9.9,.08,2.6,1.8,matLav);
    picnicMat(44.5,-1.8,-.1,2.4,1.7,matMint);
    picnicMat(-45.5,2.0,.14,2.4,1.7,matCream);

    // ── 나무 — 잔디밭 안쪽 몇 그루 + 산책로 바깥 둘레 + 양 끝 숲길 군락.
    // (로봇 산책 줄 로컬 z=±15 는 비운다.)
    worldTree(50.5,6.6,1.0,'pine'); worldTree(-50.5,-6.5,.98,'pine');
    worldTree(-15.5,-11.3,.9,'pine'); worldTree(24.5,12.1,.88,'pine');
    worldTree(49.5,-6.2,.9,'round'); worldTree(-47.5,8.4,.9,'round');
    worldTree(5.0,12.8,.8,'round'); worldTree(-4.5,-12.6,.8,'round');
    worldTree(56.5,2.2,.9,'round'); worldTree(-56.5,-2.0,.88,'round');
    worldTree(30.8,11.6,.86,'pine'); worldTree(-31.0,-11.4,.86,'pine');
    let ti=0;
    for(const s of [-1,1]){
      for(const x of [-59,-52,-45,-39,-17,-7,7,17,39,45,52,59]){
        worldTree(x+Math.sin(ti*1.7)*.9,s*(21.9+Math.sin(ti)*.25),.95+((ti*7)%5)*.035,ti%3===1?'round':'pine'); ti++;
      }
      for(const x of [-54,54]) worldTree(x,s*19.4,.92,x<0?'pine':'round');
    }
    for(const s of [-1,1]){
      for(let k=0;k<7;k++){
        const x1=s*(70+k*10.6)+s*Math.sin(k*1.9)*1.3, x2=s*(75.2+k*10.6)+s*Math.sin(k*2.3+1)*1.1, x3=s*(72.5+k*10.6);
        worldTree(x1,(k%2?-1:1)*(6.4+(k%3)*1.5),.88+((k*5)%4)*.06,k%3===0?'round':'pine');
        worldTree(x2,(k%2?1:-1)*(6.0+((k+1)%3)*1.6),.84+((k*3)%4)*.06,k%2?'pine':'round');
        worldTree(x3,(k%2?1:-1)*(20.4+(k%2)*1.0),.92+((k*7)%4)*.05,k%2?'round':'pine');
      }
      worldTree(s*149,7.5,1.0,'round'); worldTree(s*152,-6.5,.95,'pine'); worldTree(s*160,1.2,.9,'round');
    }

    // ── 낮은 둥근 덤불 · 작은 노란 꽃밭 · 바위
    for(let k=0;k<8;k++){
      const a=k*tau/8+Math.PI/8,x=Math.cos(a)*5.75,z=Math.sin(a)*5.75;
      M.bush(strip,x,z,.95,k%2?0x5d9a52:0x7ab35a);
    }
    const bushes=[[36.0,12.2,1.0],[-35.6,-12.2,.95],[42,-11.4,.9],[-43,11.6,.9],[57,7.2,.9],[-57,-6.8,.9],[24,-12.4,.85],[-25,12.4,.85],
      [70,4.4,.95],[-72,-4.8,.95],[88,4.2,.95],[-90,-4.4,1.0],[108,4.6,.95],[-110,-4.2,.95],[126,4.4,.9],[-128,-4.6,.9],
      [72,-20.6,.95],[-74,20.8,.95],[92,20.6,.9],[-94,-20.8,.9],[112,-20.6,.9],[114,20.8,.9],[132,20.6,.9],[-134,-20.6,.9],
      [146,-11.5,1.0],[-146,-11.5,1.0],[146,11.0,1.0],[-146,11.0,1.0]];
    bushes.forEach((b,i)=>M.bush(strip,b[0],b[1],b[2],i%2?0x5d9a52:0x79b45a));
    const yellow=[0xffd54a,0xf7b733,0xffe98a,0xfff1b8];
    const patches=[[40.5,11.0,1.9,28],[-41.0,-10.9,1.9,28],[8.4,12.6,1.4,18],[-9.0,-12.6,1.4,18],
      [52.0,7.0,1.6,22],[-52.0,-7.0,1.6,22],[-24.0,8.6,1.1,12],[23.0,-8.8,1.1,12],
      [75.0,9.2,1.6,18],[-77.0,-9.4,1.6,18],[94.0,9.4,1.5,16],[-96.0,-9.2,1.5,16],[113.0,9.2,1.6,18],[-115.0,-9.4,1.6,18],[132.0,9.0,1.5,16],[-134.0,-9.2,1.5,16],
      [78.0,21.2,1.2,12],[-80.0,-21.2,1.2,12],[102.0,-21.2,1.2,12],[-104.0,21.2,1.2,12],[124.0,21.2,1.2,12],[-126.0,-21.2,1.2,12]];
    patches.forEach((p,i)=>worldFlower(p[0],p[1],p[2],p[3],i%3===2?[0xfff3c4,0xffe98a,pearl]:yellow,i*7+3));
    const rocks=[[-50.5,8.4,.6],[46.5,-11.2,.55],[-31.8,-12.6,.5],[48.0,11.0,.5],[38.0,19.0,.62],[-39.0,-19.0,.6],[18.0,21.5,.5],[-88.0,7.8,.6],[101.0,-8.2,.62],[-118.0,6.6,.55],[130.0,-7.6,.6]];
    rocks.forEach((r,i)=>{
      const m=new T.Mesh(new T.IcosahedronGeometry(r[2],0),M.mat(rockC,{flat:true,rough:.95}));
      m.position.set(r[0],.14+r[2]*.2,r[1]);m.scale.set(1.25,.68,1.0);m.rotation.y=i*1.3;m.castShadow=true;m.receiveShadow=true;strip.add(m);
    });

    // ── 벤치 — 산책로 바깥 가장자리(안쪽을 바라봄) + 숲길 옆.
    for(const s of [-1,1])for(const x of [-24,-12,12,24]){
      const bo=20.95*Math.sqrt(Math.max(0,1-(x/65.45)*(x/65.45)));
      worldBench(x,s*(bo+1.15),s<0?0:Math.PI);
    }
    for(const s of [-1,1]){
      worldBench(s*86,3.9,Math.PI); worldBench(s*86,-3.9,0);
      worldBench(s*112,4.0,Math.PI); worldBench(s*112,-4.0,0);
    }

    // ── 가로등 — 연결 길 양옆 + 숲길 가장자리
    for(const s of [-1,1]){
      for(const x of [-35.2,-30.8,2.2,-2.2,30.8,35.2]) worldLamp(x,s*21.7,2.6);
      for(const x of [-122,-76,76,122]) worldLamp(x,s*21.9,2.5);
    }
  }
  const works=[];
  function springVillage(){
    const saved=root;
    for(let stage=1;stage<=6;stage++){
      root=group(M.actors,713,0,108,0);
      if(stage===1){
        const route=[[0,-141],[1,-96],[-5,-68],[4,-43],[0,-24],[0,-8]];
        road(route,4.1,stone,.13);road(route,3.25,0x505e69,.16);
        road(route,.10,sun,.18);
        for(let j=0;j<6;j++)grove(root,(j%2?-1:1)*10,-83+j*10,j);
        sign(group(root,0,0,-14,0),'새봄마을',6,4,0);
        for(const s of [-1,1])cyl(root,.16,.18,4,oak,s*3,2,-14);
      }else if(stage===2){
        pad(root,27,-.012,0x9ad472);pad(root,11,.15,stone);
        ring(root,17,.08,0xffedc5,1.75).scale.z=.07;
        pad(root,5,.28,blue);ring(root,4.9,.43,pearl,.23);
        for(let j=0;j<10;j++){
          const q=group(root,0,0,0,tau*j/10);
          box(q,1.5,.1,6.2,stone,0,.112,13);
          grove(q,7,22,j);
        }
        M.sph(root,1.7,sun,0,2,0);
      }else if(stage<=4){
        amenity(root,stage-3);
      }else{
        for(const j of (stage===5?[0,2,4,6]:[1,3,7,8])){
          const a=tau*(j+.5)/10;
          const h=group(root,23*Math.sin(a),0,23*Math.cos(a),a+Math.PI);
          home(h,200+j,colors[j%5]);
          box(h,1.64,.12,4.5,stone,0,.13,3.75);
          M.flowers(h,2,3,1.3,19,[sun,pearl,0xff8394],j);
        }
      }
      M.bakeStatic(root,[]);
      root.visible=false;
      works.push(root);
    }
    root=saved;
  }
  function campus(k){
    const a=(k-2)*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a);
    // v5.7.0 — 연구단지 5개 관을 중심(882,-110)에서 62m(반지름 22m)로 조금 모아, 바깥 고리 도로가
    //          고가 순환열차와 겹치지 않고 연구단지 바깥을 감쌀 수 있게 한다.
    const x=882+62*dx,z=-110+62*dz;
    const g=group(root,x,0,z,-Math.PI/2-a),c=colors[k];
    road([[882+11*dx,-110+11*dz],[882+26*dx-3*dz,-110+26*dz+3*dx],[x-16.5*dx,z-16.5*dz]],2,pearl,.17);
    pad(g,22,.07,0xcbe3be);pad(g,18.5,.16,0xf1dfbc);
    if(k===0){
      for(const s of [-1,1]) {
        round(g,11,6,20,1.6,pearl,14*s,3.25,0);
        for(let j=0;j<6;j++)box(g,8,.25,1.4,blue,14*s,6.36,j*3-7.5);
      }
      for(let i=0;i<5;i++)cyl(g,.5,.62,7,pearl,i*3-6,3.72,5);
      box(g,18,7,8,blue,0,3.6,-1);box(g,21,.9,15,pearl,0,7.2,0);
      cyl(g,2.54,2.68,.53,oak,0,7.91,0,{seg:8});
      cyl(g,2.57,2.47,.27,stone,0,11.87,0,{seg:8});
      for(let j=0;j<12;j++)box(g,.066,.17,.06,ink,.91*Math.sin(j*tau/12),10.15+.91*Math.cos(j*tau/12),2.46,{rz:-j*tau/12});
      M.sph(g,.29,sun,0,15.17,0);
    }else if(k===1){
      for(let j=0;j<3;j++){
        const p=group(g,(j-1)*10,0,j===1?-5:3,0);
        for(let i=0;i<4+j%2*4;i++){
          cyl(p,5,5,3,blue,0,2+i*3,0,{seg:20});
          cyl(p,5.6,5.6,.7,pearl,0,3.4+i*3,0,{seg:20});
        }
      }
    }else if(k===2){
      for(let i=0;i<3;i++){cyl(g,16-i,17-i,2.5,i===1?blue:pearl,0,1.6+2.5*i,0,{seg:48});}
      ring(g,12,8,c,1.2);
      orb=group(g,0,14,0,0);M.sph(orb,3.2,0x4eddf1,0,0,0);
      for(let i=0;i<3;i++){const m=ring(orb,7,0,mint,.21);m.rotation.set(.5,i*tau/3,0,'YXZ');}
    }else if(k===3){
      for(let i=-1;i<=1;i++){
        const dome=group(g,i*11,0,i===0?-5:5,0),r=i?7:11;
        M.sph(dome,r,0x51bfc2,0,.42,0);
        for(let a=0;a<5;a++)ring(dome,r+.09,.42,pearl,.17).rotation.set(0,a*Math.PI/5,0,'YXZ');
        ring(dome,r*.87,r*.5+.42,pearl,.21);
      }
    }else{
      for(let i=-1;i<=1;i++){
        round(g,9,7,20,1,pearl,i*11,3.8,0);
        box(g,6,5,.4,blue,i*11,3,10);
        for(let j=0;j<5;j++)box(g,8,.28,3,ink,i*11,7.7,j*3.7-8,{rx:-.16});
        cyl(g,1,1.5,10,c,i*11,5.22,-10);
      }
    }
    campusDetails(g,k,c);
    sign(g,['미래대학교','로봇연구원','핵융합 센터','생태 온실','정밀부품 공장'][k],8,4.95,k===0?6.67:k===2?17.48:12);
    for(let s of [-1,1])for(let i=0;i<4;i++)grove(g,17.5*s,-10+i*6,k+i);
  }
  function deck(x,rail){
    const u=Math.min(1,Math.max(0,(Math.min(x-240,500-x)-15)/60));
    const base=rail?2.8:.74;
    return base+(9-base)*u*u*(3-2*u);
  }
  // 두 다리(z=-110 높은 다리 · z=-50 낮은 다리) — 역 건물 없이 깔끔한 2차선 아스팔트로
  // 해솔마을과 미래시를 바로 잇는다. 다리 양끝은 완만한 진입로가 지상 도로에 붙는다.
  function bridges(){
    // v5.7.0 — 큰다리(z=-110)와 중앙공원 큰길(북 z=-139 · 남 z=-81)을 잇는 서쪽 고리(U)와 두 다리 진입로.
    //  버스가 중앙공원 큰길을 지나지 않게 되면서 이 고리를 일반 도로로 남겨 둔다(빨간 그림의 다리 갈래길).
    road([[548,-139],[538,-136],[534,-128],[533,-118],[533,-110],[531,-102],[529,-92],[525,-84],[518,-81],[540,-81]],2.5,0x586470,.17);
    for(let x of [240,500]){
      const cx=x===240?226:514,g=group(root,cx,0,-80,0);
      pad(g,10,.15,0xfad891);pad(g,4,.24,mint);ring(g,2.7,3,pearl,.52).rotation.x=.26;
    }
    // 교류 광장과 두 다리 끝을 잇는 2차선 길.
    road([[212,-110],[218,-101],[226,-91],[226,-80],[226,-69],[220,-59],[224,-50]],2.1,0x586470,.17);
    road([[528,-110],[522,-101],[514,-91],[514,-80],[514,-69],[520,-59],[516,-50]],2.1,0x586470,.17);
    // 해솔 쪽 도로(기존 골목과 연결).
    road([[196,-81],[211,-81],[227,-80]],2.1,0x586470,.17);
    road([[205,-10],[217,-14],[224,-34],[224,-50]],2.5,0x586470,.17);
    // 미래시 쪽 도로(둘레 큰길 z=-139 · -81 로 연결).
    road([[516,-50],[521,-61],[530,-72],[540,-78],[548,-81]],2.5,0x586470,.17);
    road([[528,-110],[528,-120],[531,-129],[538,-136],[548,-139]],2.5,0x586470,.17);
    for(const [a,b] of [[[224,-50],[217,-14]],[[516,-50],[521,-61]],[[528,-110],[528,-120]],[[212,-110],[218,-101]],[[528,-110],[522,-101]]]){
      const n=Math.max(1,Math.floor(Math.hypot(b[0]-a[0],b[1]-a[1])/6));
      for(let i=0;i<n;i++){
        const u=(i+.5)/n,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;
        if(Math.abs(b[0]-a[0])<.6)box(root,.15,.045,2.2,0xffde80,x,.205,z);
        else box(root,2.2,.045,.15,0xffde80,x,.205,z,{ry:-Math.atan2(b[1]-a[1],b[0]-a[0])});
      }
    }
    for(const high of [true,false]){
      const z=high?-110:-50,base=high?2.8:.74;
      // Leave a clear 8 m navigation channel with graded approaches.
      for(let x=240;x<500;x+=5){
        const l=deck(x,high),r=deck(x+5,high),slope={rz:Math.atan2(r-l,5)};
        const h=(r+l)/2,w=Math.hypot(5,r-l)+.015;
        box(root,w,.68,10,0x535f70,x+2.5,h-.34,z,slope);
        for(const s of [-1,1]){
          box(root,.19,1.12,.19,pearl,x,l+.56,z+s*4.85);
          box(root,w,.18,.24,pearl,x+2.5,h+1,z+s*4.85,slope);
          box(root,w,.05,.14,0xf1eee4,x+2.5,h+.045,z+s*3.75,slope);
        }
        if(x%12===0)box(root,3.2,.05,.16,0xffde80,x+2.5,h+.05,z,slope);
        if(x%20===0 && (x<300 || x>430))box(root,2.3,l-.6,7,pearl,x,(l-.6)/2,z);
      }
      // 다리 끝(base)에서 지상 도로(.17)까지 완만하게 내려오는 진입로.
      const ramp=(xa,xb,ya,yb)=>{
        const steps=Math.max(2,Math.round(Math.abs(xb-xa)/4));
        for(let i=0;i<steps;i++){
          const t0=i/steps,t1=(i+1)/steps;
          const x0=xa+(xb-xa)*t0,x1=xa+(xb-xa)*t1,y0=ya+(yb-ya)*t0,y1=ya+(yb-ya)*t1;
          const mx=(x0+x1)/2,my=(y0+y1)/2,sl={rz:Math.atan2(y1-y0,x1-x0)};
          const ww=Math.hypot(x1-x0,y1-y0)+.03;
          box(root,ww,.34,10,0x535f70,mx,my-.17,z,sl);
          for(const s of [-1,1]){
            box(root,ww,.18,.24,pearl,mx,my+.1,z+s*4.85,sl);
            box(root,ww,.05,.14,0xf1eee4,mx,my+.035,z+s*3.75,sl);
          }
          if(i%2===1)box(root,Math.min(2.8,ww*.8),.05,.16,0xffde80,mx,my+.04,z,sl);
          box(root,Math.max(.6,ww*.5),Math.max(.18,my-.17),8.4,0x8d96a0,mx,Math.max(.09,(my-.17)/2),z);
        }
      };
      if(high){ramp(212,240,.17,base);ramp(528,500,.17,base);}
      else{ramp(224,240,.17,base);ramp(516,500,.17,base);}
    }
    // ── 버스 4대 — 0·1 큰다리(z=-110) · 2·3 작은다리(z=-50). 짝수 0·2 해솔 차고지, 홀수 1·3 미래 차고지.
    for(let k=0;k<4;k++){
      const high=k<2,zBase=high?-110:-50,base=high?2.8:.74,p=k%2;
      const g=group(M.actors,0,0,0,0);
      const car=group(g,0,0,0,0);
      round(car,8,.76,2.85,.36,sun,0,.63,0);
      round(car,7.93,1.52,2.73,.43,blue,0,1.72,0);
      round(car,8,.48,2.85,.21,sun,0,2.61,0);
      for(let s of [-1,1])for(let n=-2;n<=2;n++)box(car,.12,1.54,.09,pearl,n*1.37,1.68,s*1.38);
      for(let s of [-1,1])for(let t of [-1,1])cyl(car,.43,.43,.29,ink,s*2.46,.43,t*1.33,{rx:Math.PI/2});
      // 앞유리 · 앞머리등 · 문 · 지붕 장치 · 노선 표시
      box(car,.14,1.04,2.44,0x274566,3.97,1.93,0);
      for(const s of [-1,1])box(car,.18,.24,.52,0xfff2b0,4.02,.86,s*.95);
      for(const s of [-1,1])box(car,1.0,1.5,.06,ink,-1.3,1.62,s*1.44);
      box(car,2.0,.24,1.6,pearl,0,2.97,0);
      box(car,1.1,.18,.1,0xffd578,0,2.99,1.4);
      // 작은 기사 로봇 — 운전석(앞 왼쪽)에 앉아 버스와 함께 움직인다.
      let driver=null;
      if(window.PetRig){
        const seat=group(car,2.35,1.04,-0.62,0);
        seat.scale.setScalar(.5);
        const data={id:-(40+k),color:[136,180,206],accent:[255,207,120],yaw:Math.PI,driving:true,state:{id:0,color:[130,234,255]}};
        driver=new window.PetRig.Robot(data,seat);
        driver.tint(data);driver.paint(data);
        driver.label.visible=driver.bubble.visible=driver.ring.visible=false;
        M.bakeRig(driver.group,[driver.pupils,driver.tips,driver.wheels,driver.ring,driver.shadow,driver.label]);
      }
      // v5.7.0 — 기사가 없을 때(교대 준비 30분)만 위에 뜨는 🤖 자율주행 배지.
      let badge=null;
      if(M.labelSprite){badge=M.labelSprite('🤖 자율주행',6.4,{px:88,bg:'#123248',color:'#ffe98a',border:'#ffd166'});badge.position.set(0,5.6,0);badge.visible=false;g.add(badge);}
      buses.push({g,k,high,zBase,p,z:zBase,y:base,x:0,yaw:0,driver,badge,name:BUS_NAMES[k],service:false,parked:false,autonomous:false});
    }
    // ── 버스 차고지 2곳 — 다리 입구 옆 빈 공간(해솔·미래).
    busDepot(206,-128,'해솔 버스 차고지',0,212);
    busDepot(516,-128,'미래 버스 차고지',13,528);
  }
  // 지붕 캐노피 · 베이 2칸 + 정비 베이 1칸 · 차선 · 조명 · 간판 · 정비 도구/콘.
  function busDepot(cx,cz,title,driveX,joinX){
    const g=group(root,cx,0,cz,0);
    box(g,24,.06,16.2,0x39414a,0,.15,-1.9);              // 아스팔트 마당
    box(g,4.8,.06,8.6,0x4a5560,driveX,.158,10.2);         // 진입로(남쪽 다리 큰길 쪽)
    road([[cx+driveX,cz+14],[cx+driveX,-110],[joinX,-110]],2.5,0x4a5560,.17);
    for(let z=6.4;z<13.6;z+=2.2)box(g,.17,.02,1.1,0xf2c84b,driveX,.192,z);
    const lines=[5.1,1.7,-1.7,-5.1];
    for(const lz of lines)for(let i=0;i<7;i++)box(g,.94,.02,.13,0xf0eadb,-8.6+i*2.85,.192,lz);
    for(const bz of [0,-3.4,3.4]){
      box(g,.22,.02,3.0,0xf2c84b,-9.7,.192,bz);
      cyl(g,.56,.56,.012,0xfff4db,-5.6,.192,bz,{seg:20});
      cyl(g,.44,.44,.014,0x39414a,-5.6,.197,bz,{seg:20});
    }
    // 캐노피 지붕 · 기둥 · 들보
    round(g,20.6,.34,13.8,.18,0x2f6f80,0,5.28,-1.2);
    box(g,20.9,.12,14.1,0xfff4db,0,5.06,-1.2);
    for(const px of [-9.1,9.1])for(const pz of [-7.3,-1.2,4.9]){
      box(g,.4,5.02,.4,ink,px,2.6,pz);
      box(g,.62,.18,.62,0xfff4db,px,5.02,pz);
    }
    for(const pz of [-7.3,4.9])box(g,18.6,.24,.24,ink,0,4.98,pz);
    // 천장 조명 3줄
    for(const lz of [-4.8,-1.2,2.4])for(let i=-1;i<=1;i++)box(g,4.6,.08,.28,0xfff3c8,i*6.2,4.86,lz);
    // 간판
    box(g,11.6,1.52,.26,ink,0,6.28,5.7);
    box(g,11.9,.1,.36,0xfff4db,0,7.09,5.7);
    sign(g,title,9.8,6.28,5.86);
    // 뒤쪽 낮은 벽
    box(g,23.2,1.5,.3,0x6f7b88,0,.9,-10.0);
    for(let i=-5;i<=5;i++)box(g,.34,1.7,.44,0x8b96a2,i*4.5,.95,-10.0);
    // 정비 베이(세 번째 칸) — 작업대 · 공구함 · 기름통 · 콘
    box(g,2.6,.2,1.3,0x274566,-3.2,.29,4.2);
    box(g,1.9,.95,.95,0xc23b2e,-2.0,.78,3.9);
    box(g,1.2,.62,.8,0x2f3e4e,-4.1,.62,4.0);
    cyl(g,.36,.36,1.02,0x3d77b8,1.0,.71,4.1,{seg:12});
    cyl(g,.36,.36,1.02,0xd9a02d,1.9,.71,4.2,{seg:12});
    box(g,4.2,.16,.62,0x8b96a2,-6.6,.3,4.2);
    for(let i=0;i<4;i++)cyl(g,.2,.26,.52,0xd7dde3,-7.6+i*1.05,.56,4.2,{seg:8});
    box(g,.14,1.7,.14,ink,3.2,1.1,5.0);
    M.textPlane(g,['정비 베이'],1.9,3.2,2.15,5.08,{color:'#fff7d7',bg:'#123248',px:80});
    const cones=[[-1.3,5.8],[0.1,5.9],[1.5,5.8],[8.6,-8.6],[-8.8,6.1]];
    for(const [qx,qz] of cones){cyl(g,.3,.4,.7,0xff7a2e,qx,.5,qz,{seg:10});cyl(g,.17,.2,.16,0xffffff,qx,.64,qz,{seg:10});}
    M.lamp(cx-12.4,cz+6.4,3.6);M.lamp(cx+12.4,cz+6.4,3.6);
  }
  M.buildMirae=function(buildings){
    root=M.far;
    bridges();
    busLane();
    for(let z of [-139,-81]){
      road([[519,z],[570,z-1],[678,z],[764,z+1],[833,z]],4.4,0x586776);
      for(let x=530;x<832;x+=8)box(root,4,.06,.22,pearl,x,.17,z);
    }
    road([[829,-139],[845,-136],[855,-110],[845,-84],[829,-81]],4.4,0x586776);
    for(let i=0;i<38;i++)grove(root,445+Math.sin(i*1.7)*10+i*1.4,-199+i*3.2,i);
    // Bake neighbourhoods separately so the camera can cull distant houses.
    for(let i=0;i<10;i++){
      root=group(M.actors,0,0,0,0);
      quarter(i,buildings);landmark(i);
      M.bakeStatic(root,[]);
    }
    root=M.far;
    centralPark();
    springVillage();
    const hub=group(root,882,0,-110,0);
    pad(hub,14,.16,stone);pad(hub,8,.25,blue);ring(hub,10,.26,pearl,.2);
    M.sph(hub,2.4,sun,0,4,0);
    for(let i=0;i<5;i++)campus(i);
    for(let i=0;i<=5;i++){
      const x=515+i*66;
      // 공원을 가로지르던 길은 걷어내고, 둘레 큰길에서 원형 정원 마을로 곧게 뻗는 2차선 아스팔트만 남긴다.
      for(const seg of [[-174,-138],[-80,-43]]){
        road([[x,seg[0]],[x,seg[1]]],2.05,0x586776,.17);
        for(let z=Math.min(seg[0],seg[1])+4;z<Math.max(seg[0],seg[1])-1;z+=7)
          box(root,.17,.045,2.6,0xffde80,x,.205,z);
      }
      for(let side of [-1,1]){
        if((i===0 && side<0)||(i===5 && side>0))continue;
        for(let s of [-1,1]){
          const z=s>0?-187:-33;
          road([[x,z+13*s],[x+side*2,z+9*s],[x+side*8,z+8*s],[x+side*16,z+5.6*s]],1.15,0xf9e8c4,.14);
        }
      }
    }
    for(let i=0;i<6;i++)for(let n=0;n<6;n++)
      grove(root,509+i*66+Math.sin(n*3)*4,-228+n*3.2,n);
    for(let i=0;i<12;i++){
      const g=group(M.actors,0,0,0,0);
      round(g,.82,.72,.62,.14,colors[i%5],0,.65,0);
      round(g,.92,.62,.68,.18,ink,0,1.37,0);
      for(let s of [-1,1]){
        M.sph(g,.09,0x86f9e6,s*.2,1.41,.335);
        cyl(g,.23,.23,.21,ink,s*.34,.24,0,{rz:Math.PI/2});
      }
      M.textPlane(g,['별솔'+(i+1)],1.25,0,2,0,{bg:'#19445b',color:'#ffffff'});
      g.visible=false;kids.push(g);
    }
  };
  // 별솔 자녀 — 스냅샷마다 기준 시각이 튀지 않도록 연속 시계(kidClock)로 공전하고,
  // 부모는 엔진 좌표가 아니라 3D에서 보간된 부모 로봇의 위치를 따라간다. 하루가 바뀌어
  // 부모가 다른 도시로 바뀌면(짝수/홀수 날) 순간이동하지 않고 약 2.4초에 걸쳐 부드럽게 건너간다.
  let kidClock=null;
  const kidPos=[];
  function kidTarget(kid,host,robots,clock){
    const r=robots&&robots[host.id];
    const p=r&&r.group?r.group.position:null;
    const hx=p?p.x:(host.x||0),hy=p?p.y:(host.y||0),hz=p?p.z:(host.z||0);
    const angle=clock*(.28+kid.mix[1]*.46)+kid.k;
    const radius=1.4+kid.mix[2]*1.4;
    return [hx+radius*Math.cos(angle),hy,hz+radius*Math.sin(angle),angle];
  }
  M.buses=buses;
  M.busAt=function(k){const b=buses[k];return b?{k:b.k,name:b.name,x:b.x,y:b.y,z:b.z,yaw:b.yaw,service:b.service,parked:b.parked,autonomous:!!b.autonomous}:null;};
  M.busAutoAt=busAutoAt;
  M.busPoseAt=busPoseAt;
  M.busS=busS;
  M.busRouteInfo={len:busRoute.L,speed:BUS_SPEED,phase:BUS_PHASE,at:s=>busAtDist(s)};
  M.transit=function(){return lastWorld&&lastWorld.transit;};
  M.kidState=()=>({clock:kidClock,kids:kidPos.map(p=>p?{x:p.x,y:p.y,z:p.z,host:p.host,blend:p.blend,angle:p.angle}:null)});
  M.cityFrame=function(w,dt,robots){
    if(!w)return;
    lastWorld=w;
    if(last!==w.clock){
      works.forEach((g,i)=>{g.visible=i<((w.city||{}).stage||0);});
      const sales=w.city && w.city.books ? w.city.books[2] : 0;
      for(const stage of stages)stage.wing.visible=sales>=stage.threshold;
      // 새 스냅샷이 올 때만 자녀 시계를 맞춘다 — 프레임마다 당기면 공전이 멈춘다.
      if(typeof w.clock==='number' && kidClock!==null){
        const kd=w.clock-kidClock;
        if(Math.abs(kd)>3)kidClock=w.clock;else kidClock+=kd*.5;
      }
      elapsed=0;last=w.clock;}
    elapsed=Math.min(.6,elapsed+dt);
    const clk=last+elapsed;
    // v5.7.0 — 버스 4대: 24시간 대순환 노선(러스트 cities.rs 의 bus_pose() 와 같은 노선·속도·위상).
    // 기사 교대 준비 30분(21:30~22:00 · 05:30~06:00)에는 로봇 기사가 없어 🤖 자율주행으로 달린다.
    const autoNow=busAutoAt(clk);
    for(const b of buses){
      const p=busPoseAt(b.k,clk);
      b.g.position.set(p.x,p.y,p.z);b.g.rotation.y=p.yaw;
      b.x=p.x;b.y=p.y;b.z=p.z;b.yaw=p.yaw;b.service=true;b.parked=false;b.autonomous=autoNow;
      if(b.driver){b.driver.group.visible=!autoNow;b.driver.update(Math.min(Math.max(dt,0),.1),clk*1000,false,false);}
      if(b.badge)b.badge.visible=autoNow;
    }
    orb.rotation.y+=dt*.44;
    // 자녀 공전 시계 — 프레임마다 dt를 그대로 누적하고, 스냅샷 시계와는 천천히 맞춘다.
    const kdt=Math.min(Math.max(dt,0),.1);
    if(kidClock===null)kidClock=typeof w.clock==='number'?w.clock:0;
    kidClock+=kdt;
    for(const g of kids)g.visible=false;
    for(const kid of (w.city||{}).children||[]){
      const g=kids[kid.k];if(!g||!kid.mix)continue;
      const hostId=(Math.floor(kidClock/7200)+kid.k)%2===0?100+kid.k:44+kid.k;
      const host=w.pets[hostId];
      const st=kidPos[kid.k]||(kidPos[kid.k]={x:0,y:0,z:0,host:hostId,blend:1,angle:0,init:false});
      if(!host||host.atHome){st.init=false;continue;}
      const kt=kidTarget(kid,host,robots,kidClock);
      const tx=kt[0],ty=kt[1],tz=kt[2],angle=kt[3];
      if(!st.init){st.init=true;st.x=tx;st.y=ty;st.z=tz;st.host=hostId;st.blend=1;}
      else if(st.host!==hostId){ // 하루 교체 — 지금 자리에서 새 부모 곁으로 부드럽게 건너간다.
        st.host=hostId;st.ox=st.x;st.oy=st.y;st.oz=st.z;st.blend=0;
      }
      if(st.blend<1){
        st.blend=Math.min(1,st.blend+kdt/2.4);
        const u=st.blend,s=u*u*(3-2*u);
        st.x=st.ox+(tx-st.ox)*s;st.y=st.oy+(ty-st.oy)*s;st.z=st.oz+(tz-st.oz)*s;
      }else{
        const a=1-Math.exp(-kdt*7); // 부드러운 저역 통과 추종
        st.x+=(tx-st.x)*a;st.y+=(ty-st.y)*a;st.z+=(tz-st.z)*a;
      }
      st.angle=angle;
      g.visible=true;g.position.set(st.x,st.y,st.z);g.rotation.y=-angle;
    }
  };
})(window.MV,window.THREE);
