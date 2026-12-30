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
  // v5.9.4 — 대순환 노선 제어점 [x,y,z] 386개 — 러스트 BUS_ROUTE_WP 와 같은 값·같은 닫힌 Catmull-Rom(구간 10표본).
  //  v5.9.4 — (1) 미래시 서쪽 빈 도로(별빛 천문공원 옆 z −170..−249 의 군더더기 솟음 0.22~0.52)을 지면 0.17 로 내려 끊긴 4차선을 이었다.
  //           (2) 큰다리(z −110)·작은다리(z −50) 미래시 쪽 진입부를 원호 필렛(R 14.25 · 13.5)으로 바꿔 외곽 도로에 접선 합류한다.
  // 해솔마을 외곽(완만한 곡선) → 큰다리(z=-110) → 미래시 서쪽·위쪽 마을 바깥(유선형) → 연구단지(882,-110) 바깥을
  //   따라 감싸고 → 아래쪽 마을 바깥 → 새봄마을(713,108)을 반지름 46m 로 감싸는 굽이 → 작은다리(z=-50) → 해솔마을.
  let BUS_SPEED=15.0, BUS_PHASE=[0,0.5,0.25,0.75];   // v5.8.0 — 15.0 m/s(약 54 km/h) · 스냅숏 transit.busSpeed 를 따른다
  // v5.7.2 — 외곽 순환 도로는 왕복 2차선 = 편도 2차선(총 4차선). 도로 반폭 6.5m · 차선 3.05m.
  //   셔틀 4대는 진행 방향 오른쪽 편도 차선의 가운데(중앙선에서 1.7m)로 달린다(러스트 cities.rs BUS_LANE_OFFSET).
  const BUS_LANE_OFFSET=1.7, ROAD_HALF=6.5, LANE_W=3.05, LANE_DASH=0.15+LANE_W, EDGE_LINE=6.0, CENTER_GAP=0.17;
  // v5.7.0 — 기사 교대 준비(🤖 자율주행) 시간 — 러스트 cities.rs 의 BUS_HANDOVER_SECONDS=150(게임 30분)과 같다.
  // 주간조 21:30~22:00 · 야간조 05:30~06:00: 버스에 로봇 기사가 없고, 버스가 스스로 돈다.
  const BUS_HANDOVER_SECONDS=150;
  // v5.7.2 — 버스 실내 재질(4대가 함께 쓴다) · 아이가 버스 기사 부모를 따라 승객석에 앉을 자리(버스 로컬 x,y,z).
  const BUS_GLASS=M.mat(0x9fd3e8,{transparent:true,opacity:.4,rough:.1,metal:.2}); BUS_GLASS.depthWrite=false;
  const BUS_LIGHT=M.mat(0xfff1cf,{emissive:0xffb95e,emissiveIntensity:.2,rough:.6});
  const BUS_GLOW=M.mat(0xffcf96,{transparent:true,opacity:0,rough:1}); BUS_GLOW.depthWrite=false;
  const BUS_KID_SEATS=[[1.05,1.22,.78],[1.05,1.22,-.78],[-.42,1.22,.78]];
  let busLightK=0;
  const busAutoAt=clock=>{const t=((clock%7200)+7200)%7200;return (t>=4800-BUS_HANDOVER_SECONDS&&t<4800)||t>=7200-BUS_HANDOVER_SECONDS;};
  const BUS_ROUTE_WP=[
    [-110,0.17,0], [-110.2,0.17,-9], [-110.1,0.17,-18], [-109.5,0.17,-27], [-108.7,0.17,-35.9],
    [-107.3,0.17,-44.8], [-104,0.17,-53.1], [-99.4,0.17,-60.9], [-94.2,0.17,-68.2], [-89,0.17,-75.6],
    [-84,0.17,-83.1], [-79.5,0.17,-90.9], [-75.5,0.17,-98.9], [-70.8,0.17,-106.5], [-63.9,0.17,-112.3],
    [-56.6,0.17,-117.6], [-48.8,0.17,-122.1], [-40.7,0.17,-125.9], [-32.3,0.17,-129.1], [-23.6,0.17,-131.3],
    [-14.7,0.17,-132.8], [-5.7,0.17,-133.8], [3.3,0.17,-134.3], [12.3,0.17,-134.3], [21.2,0.17,-133.8],
    [30.2,0.17,-132.7], [39,0.17,-130.9], [47.8,0.17,-128.9], [56.4,0.17,-126.4], [64.6,0.17,-122.7],
    [72.6,0.17,-118.5], [81.2,0.17,-116.3], [89.9,0.17,-118.5], [97.9,0.17,-122.5], [106.1,0.17,-126.1],
    [114.9,0.17,-127.8], [123.9,0.17,-128], [132.8,0.17,-126.7], [141.7,0.17,-125.2], [150.5,0.17,-123.5],
    [159.3,0.17,-121.6], [168.1,0.17,-119.5], [176.8,0.17,-117.5], [185.7,0.17,-116], [194.4,0.17,-113.6],
    [203.1,0.17,-111.6], [212,0.17,-110], [216,0.55,-110], [220,0.92,-110], [224,1.3,-110],
    [228,1.67,-110], [232,2.05,-110], [236,2.42,-110], [240,2.8,-110], [247,2.8,-110],
    [253,2.8,-110], [259,2.88,-110], [265,3.26,-110], [271,3.89,-110], [277,4.69,-110],
    [283,5.59,-110], [289,6.52,-110], [295,7.39,-110], [301,8.14,-110], [307,8.7,-110],
    [313,8.98,-110], [318,9,-110], [330,9,-110], [345,9,-110], [360,9,-110],
    [375,9,-110], [390,9,-110], [405,9,-110], [415,9,-110], [422,9,-110],
    [427,8.98,-110], [432,8.77,-110], [437,8.36,-110], [442,7.79,-110], [447,7.11,-110],
    [452,6.36,-110], [457,5.59,-110], [462,4.83,-110], [467,4.14,-110], [472,3.55,-110],
    [477,3.1,-110], [482,2.85,-110], [487,2.8,-110], [492,2.8,-110], [496,2.8,-110],
    [500,2.8,-110], [506.11,2.27,-110], [512.22,1.75,-110], [518.33,1.22,-110], [524.43,0.7,-110],
    [530.54,0.17,-110], [535.49,0.17,-110.89], [539.82,0.17,-113.43], [543,0.17,-117.33], [544.62,0.17,-122.08],
    [544.5,0.17,-127.1], [542.7,0.17,-135.9], [538.5,0.17,-143.8], [533.1,0.17,-150.9], [526.7,0.17,-157.3],
    [520.2,0.17,-163.5], [514.6,0.17,-170.5], [510.9,0.17,-178.7], [508.8,0.17,-187.4], [507.6,0.17,-196.3],
    [506.9,0.17,-205.2], [506.6,0.17,-214.2], [506.3,0.17,-223.2], [506.6,0.17,-232.2], [508.7,0.17,-240.9],
    [513,0.17,-248.8], [519.5,0.17,-254.9], [527.4,0.17,-259.2], [536.1,0.17,-261.5], [544.9,0.17,-262.9],
    [553.9,0.17,-263.7], [562.9,0.17,-264.1], [571.9,0.17,-264.2], [580.9,0.17,-264.1], [589.8,0.17,-263.9],
    [598.8,0.17,-263.5], [607.8,0.17,-263.1], [616.8,0.17,-262.7], [625.7,0.17,-262.1], [634.7,0.17,-261.6],
    [643.7,0.17,-260.9], [652.6,0.17,-260.2], [661.6,0.17,-259.5], [670.6,0.17,-258.9], [679.5,0.17,-258.2],
    [688.5,0.17,-257.6], [697.5,0.17,-257], [706.4,0.17,-256.4], [715.4,0.17,-255.9], [724.4,0.17,-255.4],
    [733.4,0.17,-254.9], [742.3,0.17,-254.5], [751.3,0.17,-254.1], [760.3,0.17,-253.7], [769.3,0.17,-253.4],
    [778.3,0.17,-253.1], [787.2,0.17,-252.9], [796.2,0.17,-252.5], [805.2,0.17,-252.2], [814.2,0.17,-251.7],
    [823.1,0.17,-251.1], [832.1,0.17,-250.3], [840.9,0.17,-248.5], [849,0.17,-244.6], [857,0.17,-240.6],
    [865,0.17,-236.5], [872.9,0.17,-232.1], [880.7,0.17,-227.6], [888.5,0.17,-223.3], [896.2,0.17,-218.5],
    [903.3,0.17,-213.1], [910.2,0.17,-207.4], [916.8,0.17,-201.3], [923.5,0.17,-195.2], [928.6,0.17,-187.9],
    [934.1,0.17,-180.9], [940.8,0.17,-175], [946.5,0.17,-168.1], [950.8,0.17,-160.2], [954,0.17,-151.8],
    [956.7,0.17,-143.3], [960.1,0.17,-134.9], [964.7,0.17,-127.2], [968.7,0.17,-119.2], [972.5,0.17,-114.5],
    [977,0.17,-112], [984,0.17,-111], [994,0.17,-110.5], [1008,0.17,-110.5], [1026,0.17,-110.5],
    [1046,0.17,-110.5], [1066,0.17,-111], [1084,0.17,-113], [1100,0.17,-115.5], [1114,0.17,-116],
    [1126,0.17,-113], [1134,0.17,-106], [1137,0.17,-97], [1133,0.17,-89], [1122,0.17,-85.5],
    [1108,0.17,-85.5], [1092,0.17,-87], [1074,0.17,-90], [1054,0.17,-92.5], [1032,0.17,-94],
    [1012,0.17,-94.5], [996,0.17,-94.3], [984,0.17,-93.5], [976.5,0.17,-90.5], [972,0.17,-85.5],
    [969.8,0.17,-79], [967.5,0.17,-72], [966.4,0.17,-66.4], [963.3,0.17,-58], [958.1,0.17,-50.7],
    [951.7,0.17,-44.4], [944.7,0.17,-38.7], [937.4,0.17,-33.5], [929.9,0.17,-28.6], [922,0.17,-24.2],
    [914,0.17,-20.2], [905.7,0.17,-16.7], [897.2,0.17,-13.8], [888.5,0.17,-11.9], [879.5,0.17,-11.1],
    [870.6,0.17,-11.4], [862,0.17,-8.7], [855.4,0.17,-2.8], [852.4,0.17,5.6], [851.5,0.17,14.5],
    [850.7,0.17,23.2], [847.6,0.17,31.7], [844.3,0.17,40], [840.3,0.17,48.1], [835.4,0.17,55.6],
    [830,0.17,62.8], [824.2,0.17,69.6], [818.2,0.17,76.3], [811.8,0.17,82.6], [805.2,0.17,88.7],
    [798.5,0.17,94.7], [791.6,0.17,100.5], [784.5,0.17,106], [777.1,0.17,111.1], [769.8,0.17,116.4],
    [762.8,0.17,122], [756.2,0.17,128.2], [750.5,0.17,135.1], [744.4,0.17,141.6], [737.2,0.17,147.1],
    [729.2,0.17,151], [720.5,0.17,153.4], [711.6,0.17,154], [702.7,0.17,152.8], [694.2,0.17,149.9],
    [686.4,0.17,145.5], [679.6,0.17,139.7], [674.1,0.17,132.5], [670,0.17,124.5], [667.7,0.17,115.9],
    [667,0.17,106.9], [667.6,0.17,98], [666.7,0.17,89.1], [664.4,0.17,80.4], [661.1,0.17,72],
    [656.7,0.17,64.2], [650.6,0.17,57.7], [642.9,0.17,53], [634.4,0.17,50.3], [625.6,0.17,51.4],
    [616.9,0.17,53.1], [608,0.17,52], [599.2,0.17,50], [591.6,0.17,45.3], [585.1,0.17,39.1],
    [578.9,0.17,32.6], [573.6,0.17,25.4], [569.3,0.17,17.5], [565.6,0.17,9.3], [559.1,0.17,3.2],
    [550.2,0.17,2.2], [541.3,0.17,1.4], [532.8,0.17,-1.6], [525.4,0.17,-6.6], [519.3,0.17,-13.2],
    [515.4,0.17,-21.2], [513,0.17,-30], [513.5,0.17,-36.5], [512.84,0.28,-40.67], [510.92,0.4,-44.44],
    [507.94,0.51,-47.42], [504.17,0.63,-49.34], [500,0.74,-50], [492,0.74,-50], [487,0.74,-50],
    [482,0.8,-50], [477,1.14,-50], [472,1.74,-50], [467,2.52,-50], [462,3.45,-50],
    [457,4.46,-50], [452,5.49,-50], [447,6.48,-50], [442,7.39,-50], [437,8.14,-50],
    [432,8.69,-50], [427,8.97,-50], [422,9,-50], [415,9,-50], [405,9,-50],
    [390,9,-50], [375,9,-50], [360,9,-50], [345,9,-50], [330,9,-50],
    [318,9,-50], [313,8.97,-50], [307,8.6,-50], [301,7.86,-50], [295,6.86,-50],
    [289,5.69,-50], [283,4.46,-50], [277,3.26,-50], [271,2.19,-50], [265,1.35,-50],
    [259,0.84,-50], [253,0.74,-50], [247,0.74,-50], [243,0.74,-50], [240,0.74,-50],
    [236,0.6,-50], [232,0.46,-50], [228,0.31,-50], [224,0.17,-50], [215.8,0.17,-46.8],
    [211.9,0.17,-38.8], [216.6,0.17,-31.2], [221,0.17,-23.3], [223.3,0.17,-14.6], [223.4,0.17,-5.6],
    [221.1,0.17,3.2], [216.8,0.17,11.1], [211.3,0.17,18.3], [211.9,0.17,26.8], [217.9,0.17,33.6],
    [219.5,0.17,42.3], [219.2,0.17,51.4], [218.8,0.17,60.4], [218.6,0.17,69.4], [217.1,0.17,78.3],
    [214.1,0.17,86.9], [209.1,0.17,94.4], [202.5,0.17,100.6], [195.2,0.17,105.9], [187.3,0.17,110.3],
    [178.9,0.17,113.4], [170.1,0.17,115.6], [161.1,0.17,116.9], [152.1,0.17,117.7], [143.1,0.17,118.3],
    [134,0.17,118.6], [125,0.17,118.8], [115.9,0.17,118.8], [106.9,0.17,118.6], [97.9,0.17,118.2],
    [88.8,0.17,117.9], [79.8,0.17,117.6], [70.7,0.17,117.2], [61.7,0.17,116.9], [52.7,0.17,116.6],
    [43.6,0.17,116.3], [34.6,0.17,115.9], [25.5,0.17,115.4], [16.5,0.17,114.7], [7.5,0.17,114],
    [-1.5,0.17,113.1], [-10.5,0.17,112.2], [-19.5,0.17,111.1], [-28.4,0.17,109.9], [-37.4,0.17,108.5],
    [-46.3,0.17,106.9], [-55.1,0.17,105], [-63.9,0.17,102.8], [-72.5,0.17,100.1], [-81,0.17,96.9],
    [-89.2,0.17,93.1], [-97,0.17,88.5], [-103.9,0.17,82.6], [-110.1,0.17,76.1], [-114,0.17,68],
    [-114.2,0.17,59], [-113.3,0.17,50], [-111.9,0.17,41.1], [-110.8,0.17,32.1], [-110.2,0.17,23],
    [-110,0.17,14],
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
  function busS(k,clock){
    if(M.busDist)return M.busDist(k,clock);   // v5.13.0 — 정류장마다 서는 시간표(러스트 transit.rs · web/site/stops.js)
    const e=busWrap(BUS_SPEED*clock+BUS_PHASE[k]*busRoute.L); return k<2?e:busWrap(busRoute.L-e);}
  function busPoseAt(k,clock){
    const s=busS(k,clock), d=k<2?1:-1, a=busAtDist(s), b=busAtDist(s+d*0.45);
    const tx=b[0]-a[0], tz=b[2]-a[2], tl=Math.hypot(tx,tz)||1, hx=tx/tl, hz=tz/tl;
    // 우측통행 — 진행 방향 오른쪽 편도 첫 차선의 가운데로 1.7m. 시계·반시계가 서로 반대 차선으로 지나 정면충돌이 없다.
    return {x:a[0]-hz*BUS_LANE_OFFSET, y:a[1], z:a[2]+hx*BUS_LANE_OFFSET, yaw:Math.atan2(-tz, tx)};
  }
  // v5.7.2 — 유선형 4차선(왕복 2차선) 외곽 순환 도로 — 지상 구간(y<=0.171 = 노면 높이 0.17)만 이어 붙여 그린다.
  //  아스팔트(반폭 6.5m) + 가장자리 흰 실선(±6.0) + 중앙 노란 이중 실선(±0.17) + 양쪽 흰 점선 차선(±3.2, 3m 점선).
  //  다리·진입로는 bridges() 가 같은 폭·같은 마킹으로 잇는다.
  //  v5.9.4 — 지상 판정을 0.3 → 0.171 로: 경사로는 0.17 에 닿는 표본부터 지상 도로가 시작해 경사로 끝과 정확히 맞물린다.
  function busLane(){
    const pts=busRoute.pts, start=pts.findIndex(p=>p[1]>0.171);
    const runs=[]; let run=[];
    for(let j=0;j<pts.length;j++){const p=pts[(start+j)%pts.length]; if(p[1]<=0.171) run.push([p[0],p[2]]); else { if(run.length>1) runs.push(run); run=[]; }}
    if(run.length>1) runs.push(run);
    const off=(a,o)=>a.map((p,i)=>{const q=a[Math.max(0,i-1)],r=a[Math.min(a.length-1,i+1)];const tx=r[0]-q[0],tz=r[1]-q[1],l=Math.hypot(tx,tz)||1;return [p[0]-tz/l*o,p[1]+tx/l*o];});
    const dashes=[];   // v5.9.16 — 본길·연결로의 점선 차선을 한 인스턴스 메시로 모은다.
    const laneRibbons=(a,mid,y)=>{      // 아스팔트 2겹(a 전체) + 가장자리·중앙선·점선(mid — 합류부에서는 본길 선을 열어 둔다)
      M.ribbon(root,a,ROAD_HALF,y,0x55636f,{rough:.95});
      M.ribbon(root,a,ROAD_HALF-.35,y+.005,0x5c6a77,{rough:.94});
      if(mid.length<2)return;
      for(const s of [-1,1]){
        M.ribbon(root,off(mid,s*EDGE_LINE),.085,y+.011,0xf4f2e8,{rough:.8});
        M.ribbon(root,off(mid,s*CENTER_GAP),.06,y+.011,0xf5c93f,{rough:.8});
        const line=off(mid,s*LANE_DASH);
        let acc=0, next=1.6;
        for(let i=1;i<line.length;i++){
          const dx=line[i][0]-line[i-1][0], dz=line[i][1]-line[i-1][1], d=Math.hypot(dx,dz); acc+=d;
          if(acc>=next){ dashes.push({x:line[i][0],y:y+.011,z:line[i][1],ry:-Math.atan2(dz,dx)}); next+=8; }
        }
      }
    };
    for(const a of runs) laneRibbons(a,a,.182);
    // v5.9.16 — 🌉 미래시 강가 빈터 4차선 연결로: 큰다리 길(z=-110) 커브(미래 버스 차고지 옆) ↔ 작은다리 길(z=-50) 커브(고래 물빛 분수 광장 앞).
    //  같은 폭(반폭 6.5m) · 같은 마킹(가장자리 흰 실선 ±6.0 · 중앙 노란 복선 ±0.17 · 흰 점선 ±3.2) · 같은 초록 잔디 사이를 휘어 지나간다.
    //  강가 나무 줄(445..505, -199..-80)과 분수 마당 d=5(548,-33 r27)를 피한다. 본길보다 12mm 위(.194/.199/.205)라
    //  합류부에서 본길 차선을 덮으며 Z-fighting 없이 이어진다(본길과 같은 재질 버켓 → 굽기 후 그리기 호출 추가 0).
    {
      const linkCtrl=[[531.5,-110.2],[534.6,-98],[532.2,-83],[525,-67],[517.5,-54],[513.6,-45],[513.5,-36.4]];
      const link=new T.CatmullRomCurve3(linkCtrl.map(p=>new T.Vector3(p[0],0,p[1]))).getPoints(44).map(v=>[v.x,v.z]);
      const routeDist=(x,z)=>{let m=1e9;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(a[1]>0.171||b[1]>0.171)continue;const dx=b[0]-a[0],dz=b[2]-a[2],l2=dx*dx+dz*dz||1;const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/l2));m=Math.min(m,Math.hypot(x-(a[0]+dx*t),z-(a[2]+dz*t)));}return m;};
      const linkMid=link.filter(p=>routeDist(p[0],p[1])>ROAD_HALF+.06);
      laneRibbons(link,linkMid,.194);
    }
    if(dashes.length) M.inst(root,M.boxGeo(3,.012,.14),M.mat(0xf4f2e8,{rough:.8}),dashes,{shadow:false});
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
    Object.assign(cam,{tx:548+66*(d%5),tz:d<5?-229:25,ty:7,az:d<5?.39:Math.PI+.39,el:.4,dist:46});
    return true;
  };
  function landmark(d){
    // v5.7.2 — 4차선 외곽 도로가 지나갈 자리를 넓히려고 위 5개 체험관을 -229 · 아래 5개를 25 로 조금 옮기고
    //          기단을 17m → 14m 로 줄였다(마을 잔디 판 r27 과는 그대로 1m 이상 떨어져 있다).
    const x=548+66*(d%5),z=d<5?-229:25,rot=d<5?0:Math.PI;
    const g=group(root,x,0,z,rot),c=[0x445999,0xbd674a,mint,0x549957,sun,0x168eb4,0xcb4f38,0x974387,0x3798a7,0x966648][d];
    pad(g,14,.06,0xf5dfb1);ring(g,13.2,.2,c,.17);
    // 위쪽은 마을 쪽으로 36m, 아래쪽은 4차선 도로 가장자리 앞(12m)에서 멈춘다.
    road(d<5?[[x,z],[x+2,z+15],[x,z+36]]:[[x,z],[x+1.4,z-7],[x,z-12]],1.5,0xffe9bb,.25);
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
  // 3안 — 미래시 중앙 **보행자 전용 대공원**(피크닉 숲 & 팔각 정자 · 유리 온실).
  //  기존 안쪽 아스팔트 도로를 모두 걷어낸 자리(x 550..832, z -157..-64)를 하나의 공원으로 채운다.
  //  · 완만하게 휘어진 크림/화이트 산책로: 10개 마을 입구(북 z=-139 · 남 z=-81) · 남쪽 큰다리 입구(서쪽 문) ·
  //    북동쪽 연구단지(882,-110)를 잇는다. 가운데 팔각 정자 + 원형 광장.
  //  · 북쪽 유리 온실 돔(로우폴리) · 작은 그네 놀이터 · 넓은 연두빛 피크닉 잔디·파스텔 돗자리·원목 테이블 ·
  //    가장자리 둥근 나무·소나무 숲 군락.
  //  · 로봇 산책 줄(로컬 x = 마을 열 ±18, |z| 15..50)과 마을 입구(±29)는 비워 둔다(cities.rs park_walk).
  //  · 소품은 모두 strip 하나에 모아 M.bakeStatic 으로 굽는다 — 그리기 호출을 늘리지 않는다.
  function centralPark(){
    const grass=0x86bf5c, grassHi=0x9dd877, grassHi2=0xa9e084,
          stoneC=0xf3ead6, stoneEdge=0xdccaa9, pathWarm=0xf8f1e0,
          oakW=0xac6a3e, oakD=0x86492a, oakL=0xc98e58,
          roofC=0x9c5a34, roofD=0x7c4325, gold=0xf3cf6b,
          matPink=0xf6b6c6, matCream=0xf6e6c2, matSky=0xbfe0f2, matMint=0xcfe7bd, matLav=0xe0d2f0,
          stoneA=0xe9dec8, stoneB=0xd9ccb2, rockC=0xb9b2a2,
          glassC=0x9fd8e6, glassRib=0xf4f1e4, leafA=0x4fa05a, leafB=0x3d8a4e, leafC=0x74bd65;
    const strip=group(root,680,0,-110,0);   // 로컬 (x,z) = world (680+x, -110+z)
    const L=(x,z)=>[680+x,-110+z];
    // 부모를 strip 으로 옮겨 굽히는 소품 도우미 — 로컬 좌표 그대로 strip 아래로 들어간다.
    const benchAt=(x,z,ry)=>{const b=M.bench(x,z,ry);if(b)strip.add(b);return b;};
    const lampAt=(x,z,h)=>{
      cyl(strip,.11,.16,h,0x5b5148,x,h/2,z,{seg:7});
      box(strip,.42,.1,.42,0x4a423a,x,h+.05,z);
      box(strip,.3,.34,.3,0xffe7a6,x,h+.28,z);
      box(strip,.36,.06,.36,0x5b5148,x,h+.5,z);
      cyl(strip,.05,.09,.2,0x3f3830,x,h+.62,z,{seg:6});
    };
    const treeAt=(x,z,s,k)=>{const g=M.tree(x,z,s,{kind:k});if(g)strip.add(g);return g;};

    // ── 바닥: 연두빛 잔디 한 판(둥근 사각형) + 서쪽 큰다리 입구 잔디 마당
    function lawn(x0,x1,z0,z1,r,y,c){
      const pts=M.roundedRectPoints(x0,x1,-z1,-z0,r,3);
      const shape=new T.Shape();
      pts.forEach((p,i)=>i?shape.lineTo(p[0],p[1]):shape.moveTo(p[0],p[1]));
      const m=new T.Mesh(new T.ShapeGeometry(shape,6),M.mat(c,{rough:.96}));
      m.rotation.x=-Math.PI/2;m.position.y=y;m.receiveShadow=true;m.castShadow=false;strip.add(m);return m;
    }
    lawn(-126,152,-46,45,14,.012,grass);
    function ovalPad(a,b,y,c){
      const m=new T.Mesh(new T.CylinderGeometry(1,1,.03,56),M.mat(c,{rough:.96}));
      m.position.set(0,y,0);m.scale.set(a,1,b);m.receiveShadow=true;m.castShadow=false;strip.add(m);return m;
    }
    function ovalAt(cx,cz,a,b,y,c){const m=ovalPad(a,b,y,c);m.position.x=cx;m.position.z=cz;return m;}
    // 2톤 피크닉 잔디 — 서쪽·동쪽 두 넓은 타원 잔디밭
    const MW={x:-52,z:0,a:31,b:12.2}, ME={x:82,z:1,a:33,b:13.0};
    for(const m of [MW,ME]){ovalAt(m.x,m.z,m.a+.9,m.b+.9,.02,0x93cd6a);ovalAt(m.x,m.z,m.a-.4,m.b-.4,.026,grassHi);ovalAt(m.x,m.z,m.a-5,m.b-2.6,.032,grassHi2);}

    // ── 크림·화이트 산책로(3겹 리본: 돌 테두리 · 크림 길 · 밝은 가운데) — 완만한 곡선으로 샘플링
    function curvePts(pts,step){
      const out=[],n=pts.length,get=i=>pts[Math.max(0,Math.min(n-1,i))];
      for(let i=0;i<n-1;i++){
        const p0=get(i-1),p1=get(i),p2=get(i+1),p3=get(i+2);
        const seg=Math.max(2,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/(step||2.4)));
        for(let k=0;k<seg;k++){
          const t=k/seg,t2=t*t,t3=t2*t;
          const f=(a,b,c,d)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
          out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);
        }
      }
      out.push(pts[n-1]);return out;
    }
    function path(pts,closed){
      const w=1.44,line=closed?pts:curvePts(pts,2.4);
      M.ribbon(strip,line,w,.082,stoneEdge,{rough:.96,closed:!!closed});
      M.ribbon(strip,line,w-.22,.094,stoneC,{rough:.94,closed:!!closed});
      M.ribbon(strip,line,w*.36,.104,pathWarm,{rough:.94,closed:!!closed});
    }
    function ringPts(cx,cz,r,n){const o=[];for(let i=0;i<n;i++){const t=i/n*tau;o.push([cx+r*Math.cos(t),cz+r*Math.sin(t)]);}return o;}
    // 1) 동서 큰길(프롬나드): 서쪽 큰다리 문 → 정자 광장 → 동쪽 문 → 연구단지(882,-110)
    path([[-133,4],[-128,3.6],[-120,3.4],[-108,.8],[-94,3.2],[-78,.4],[-62,3.0],[-46,.6],[-30,3.0],[-15,.8],[-3,1.6]]);
    path([[23,-.6],[38,2.6],[54,.2],[70,3.0],[86,.4],[102,3.0],[118,.6],[134,2.6],[148,.4],[162,0],[176,0],[190,0]]);
    // 2) 정자 원형 광장 테두리(r 10.6)
    path(ringPts(10,0,10.6,44),true);
    // 3) 북쪽 산책로 — 정자 북쪽을 지나 온실 돔 남쪽을 스치고 동쪽 문으로
    path([[-128,-22],[-112,-19],[-96,-23],[-80,-19],[-64,-23],[-48,-19],[-32,-22],[-16,-18],[-2,-14],[10,-10.6],
          [21,-13.4],[29,-18.2],[40,-20.2],[52,-22.4],[66,-19.2],[80,-22.4],[94,-19.2],[108,-22.4],[122,-19.2],[136,-21],[146,-13],[151,-2]]);
    // 4) 남쪽 산책로
    path([[-128,22],[-112,19],[-96,23],[-80,19],[-64,23],[-48,19],[-32,22],[-16,18],[-2,14],[10,10.6],
          [21,13.4],[29,18.4],[42,20.8],[56,22.4],[70,19.2],[84,22.4],[98,19.2],[112,22.4],[126,19.2],[138,16.4],[147,10],[151,2]]);
    // 5) 마을 입구 10갈래 — 북(z=-29)·남(z=+29) 입구를 산책로에 잇는다
    for(const gx of [-132,-66,0,66,132]){
      if(gx===0){
        path([[0,-29],[1.6,-23],[4.2,-15.4],[5.6,-9.6]]);
        path([[0,29],[-1.6,23],[-4.2,15.4],[-5.6,9.6]]);
      }else{
        path([[gx,-29],[gx+1.4,-25],[gx,-21]]);
        path([[gx,29],[gx-1.4,25],[gx,21]]);
      }
    }
    // 6) 온실 앞마당 길 — 북쪽 산책로에서 돔 입구로
    path([[37,-19.6],[35,-23.2],[33,-25.4]]);
    // 7) 큰다리 문 앞 원형 돌마당(다리 진입로 바로 옆)
    ovalAt(-133,4,4.4,3.8,.03,stoneEdge);ovalAt(-133,4,3.8,3.2,.038,stoneC);ovalAt(-133,4,1.6,1.4,.05,pathWarm);

    // ── 가운데 팔각 정자 + 돌 기단·나무 마루·난간·팔각 지붕 2단 (기존 3안 정자 그대로)
    const gz=group(strip,10,0,0,0);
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
    for(const k of [0,2,4,6]){
      const mid=Math.PI/4+k*Math.PI/4,rg=group(gz,0,0,0,-mid);
      const d=R*Math.cos(Math.PI/8),len=2*R*Math.sin(Math.PI/8);
      box(rg,.12,.1,len,oakW,d,floorY+.86,0);
      box(rg,.1,.08,len,oakW,d,floorY+.34,0);
      for(let j=-3;j<=3;j++)box(rg,.055,.5,.055,oakD,d,floorY+.6,j*len/7.4);
    }
    for(let k=0;k<8;k++){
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
    for(let k=0;k<8;k++){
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
    for(const mid of [Math.PI/4,Math.PI*5/4]){
      const rg=group(gz,0,0,0,-mid);
      box(rg,.44,.07,1.5,oakL,2.42,floorY+.4,0);
      box(rg,.1,.4,.1,oakD,2.62,floorY+.2,-.55);
      box(rg,.1,.4,.1,oakD,2.62,floorY+.2,.55);
    }
    M.flatten(gz);
    // 광장 둘레 낮은 덤불 8
    for(let k=0;k<8;k++){
      const a=k*tau/8+Math.PI/16,x=10+Math.cos(a)*6.2,z=Math.sin(a)*6.2;
      M.bush(strip,x,z,.92,k%2?0x5d9a52:0x7ab35a);
    }

    // ── 북쪽 유리 온실 돔 (로우폴리) — 자리: 로컬 (33,-32) = world (713,-142)
    (function glasshouse(){
      const cx=33,cz=-32,rD=10.2,hD=9.6,g=group(strip,cx,0,cz,0);
      cyl(g,rD+1.35,rD+1.55,.26,stoneEdge,0,.13,0,{seg:24});
      cyl(g,rD+1.0,rD+1.1,.3,stoneC,0,.33,0,{seg:24});
      cyl(g,rD+.1,rD+.3,.5,0xe8e2cf,0,.62,0,{seg:24});
      // 유리 돔 껍질(반구) — 반투명 유리 한 겹
      const dome=new T.Mesh(new T.SphereGeometry(rD,16,7,0,tau,0,Math.PI/2),
        M.mat(glassC,{rough:.18,metal:.1,transparent:true,opacity:.5,side:T.DoubleSide}));
      dome.position.y=.86;dome.scale.y=hD/rD;g.add(dome);
      // 내부 뼈대(가는 원뿔대 같은 유리 안쪽 — 불투명이라 구워진다): 바닥 화단 원 + 중앙 분수대
      cyl(g,3.0,3.2,.5,0xb9d8c2,0,1.11,0,{seg:16});
      cyl(g,.9,1.05,.7,stoneC,0,1.7,0,{seg:12});
      cyl(g,.12,.2,1.5,stoneA,0,2.6,0,{seg:8});
      // 세로 갈비 12 + 가로 테 3 + 꼭지 큐폴라
      for(let k=0;k<12;k++){
        const a=k*tau/12,rib=new T.Mesh(new T.TorusGeometry(rD+.05,.075,4,10,Math.PI/2),M.mat(glassRib,{rough:.8}));
        rib.rotation.y=a;rib.position.y=.86;rib.scale.y=hD/rD;g.add(rib);
      }
      for(const f of [.36,.64,.86]){
        const rr=rD*Math.cos(Math.asin(f)),ty=.86+hD*f;
        const band=new T.Mesh(new T.TorusGeometry(rr+.03,.085,4,28),M.mat(glassRib,{rough:.8}));
        band.rotation.x=Math.PI/2;band.position.y=ty;g.add(band);
      }
      cyl(g,1.5,1.7,.5,glassRib,0,.86+hD+.12,0,{seg:12});
      const cap=new T.Mesh(new T.SphereGeometry(1.45,12,5,0,tau,0,Math.PI/2),M.mat(glassC,{rough:.2,metal:.1,transparent:true,opacity:.55}));
      cap.position.y=.86+hD+.36;g.add(cap);
      cyl(g,.06,.09,.9,gold,0,.86+hD+1.8,0,{seg:6});
      // 남쪽 입구 — 아치 문 + 작은 차양
      box(g,4.6,3.5,.5,glassRib,0,2.35,rD+.55);
      box(g,3.4,2.9,.4,glassC,0,2.1,rD+.62);
      box(g,1.7,2.6,.12,oakD,0,2,0+0,rD+.8);
      box(g,5.2,.24,1.5,roofC,0,4.2,rD+.9);
      // 안팎 화분·관목 몇
      for(const [px,pz,s] of [[-4.2,4.2,1.0],[-5.2,-1.6,.9],[4.4,3.6,1.0],[5.0,-2.2,.9],[0,-5.2,.9]]){
        cyl(g,.52,.62,.66,stoneEdge,px,.5,pz,{seg:10});
        M.sph(g,.72,leafA,px,1.26,pz,{wseg:7,hseg:5});
        M.sph(g,.5,leafC,px+.3,1.72,pz-.2,{wseg:6,hseg:4});
      }
    })();

    // ── 작은 놀이터 그네 구역 — 로컬 (-33,31) 남쪽 빈 칸(마을 열 사이)
    (function playground(){
      const cx=-33,cz=31,g=group(strip,cx,0,cz,0);
      ovalPad(0,0,.03,0xe6d3a8).position.set(cx,.03,cz);   // 모래밭
      const pad2=ovalPad(9.6,4.4,.045,0xf0dfb8);pad2.position.set(cx,.045,cz);
      for(const s of [-1,1]){                                 // A형 받침 두 개
        for(const t of [-1,1]){
          box(g,.14,3.25,.14,oakW,t*1.5,1.6,s*2.35,{rz:t*.52});
        }
        box(g,.16,.16,.16,oakD,0,3.32,s*2.35);
      }
      box(g,7.4,.15,.16,oakD,0,3.36,0);                      // 윗 가로대(양 끝)
      box(g,.15,.15,5.1,oakD,0,3.36,0);
      for(const sx of [-1.75,1.75]){                          // 그네 두 개
        for(const sz of [-.44,.44]){
          box(g,.05,2.55,.05,0x5d5750,sx,2.08,sz);
        }
        box(g,1.0,.09,.42,0xcf6a4a,sx,.74,0);
        box(g,1.0,.06,.42,0xe08565,sx,.81,0);
      }
      box(g,1.9,.5,.42,stoneC,8.6,.55,-2.9,{ry:.2});          // 작은 벤치 겸 모래상자 테두리
      box(g,2.6,.16,.16,oakW,8.6,.86,-2.9,{ry:.2});
    })();
    // 남서 빈 칸 — 원목 그늘 쉼터(퍼골라) + 테이블
    (function pergola(){
      const cx=-99,cz=31,g=group(strip,cx,0,cz,0);
      for(const sx of [-1.7,1.7])for(const sz of [-1.5,1.5])cyl(g,.13,.17,2.55,oakW,sx,1.28,sz,{seg:7});
      for(const sz of [-1.5,1.5])box(g,4.1,.15,.16,oakD,0,2.6,sz);
      for(let k=0;k<7;k++)box(g,.13,.12,3.5,oakL,-1.8+k*.6,2.72,0);
      box(g,1.9,.09,.8,oakL,0,.82,0);
      for(const s of [-1,1]){box(g,1.9,.07,.3,oakL,0,.48,s*.66);box(g,.09,.85,.09,oakD,s*.62,.42,-.32);box(g,.09,.85,.09,oakD,s*.62,.42,.32);}
    })();
    // 노란 꽃밭 — 잔디밭 둘레와 빈 칸 가장자리의 작은 화단
    const yellow=[0xffd54a,0xf7b733,0xffe98a,0xfff1b8];

    // ── 원목 피크닉 테이블 · 파스텔 돗자리 (두 피크닉 잔디밭 + 놀이터 곁)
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
    // 서쪽 잔디밭 (x -52±31, z ±12.2) — 산책로 z≈0~3 이 가로지르므로 남북으로 나눠 놓는다
    for(const [x,z,ry] of [[-72,7.6,.14],[-56,-7.8,-.1],[-38,7.8,-.18],[-27,-7.4,.08],[-86,-7.6,.2],[-67.5,-8.4,-.06],[-48,8.6,.22],[-25,8.2,-.1]]) picnicTable(x,z,ry);
    for(const [x,z,ry,w,d,c] of [[-80,6.6,.18,2.9,1.9,matPink],[-62,6.8,-.12,2.8,1.9,matSky],[-44,6.6,.2,2.7,1.8,matCream],
        [-34,-9.2,-.16,2.6,1.8,matMint],[-58,-9.6,.12,2.8,1.9,matLav],[-79,-9.4,.05,2.6,1.8,matCream],[-50,-10.4,-.08,2.5,1.7,matSky],
        [-20,-5.6,.1,2.4,1.7,matPink],[-40,-6.2,.04,2.5,1.7,matCream]]) picnicMat(x,z,ry,w,d,c);
    // 동쪽 잔디밭 (x 82±33, z 1±13)
    for(const [x,z,ry] of [[64,8.2,-.16],[80,-8.4,.12],[96,8.0,.1],[110,-8.2,.2],[101,-8.6,-.12],[70,-8.8,.16],[118,7.8,-.2],[87,8.4,.06]]) picnicTable(x,z,ry);
    for(const [x,z,ry,w,d,c] of [[58,7.4,.14,2.9,1.9,matSky],[73,7.8,-.18,2.8,1.9,matCream],[89,-9.6,.1,2.7,1.8,matPink],
        [104,-9.8,-.14,2.8,1.8,matMint],[113,-7.4,.18,2.6,1.7,matLav],[77,-9.8,-.06,2.5,1.7,matCream],[97,5.6,-.1,2.4,1.7,matMint],
        [66,-6.8,.06,2.4,1.7,matPink],[124,-7.6,-.2,2.4,1.6,matSky]]) picnicMat(x,z,ry,w,d,c);
    // 놀이터·쉼터 곁 돗자리
    for(const [x,z,ry,w,d,c] of [[-44,37,.12,2.6,1.8,matPink],[-22,36,-.1,2.5,1.7,matCream],[-108,39,.1,2.5,1.7,matSky],[-88,38.6,-.08,2.4,1.6,matLav]]) picnicMat(x,z,ry,w,d,c);

    // ── 가장자리 숲 군락 — 빈 칸(마을 열 사이)의 바깥쪽에 둥근 활엽수·소나무를 모아 심는다
    let ti=0;
    for(const gx of [-99,-33,33,99]){
      for(const s of [-1,1]){
        // 바깥 가장자리 3~4그루 + 좌우 곁나무
        treeAt(gx-9,s*42.6,.98,'round'); treeAt(gx-3.4+((ti%2)?1.6:0),s*43.8,1.02,(s>0?ti%3===1:ti%2===1)?'pine':'round');
        treeAt(gx+4.2,s*42.2,.94,ti%2?'pine':'round'); treeAt(gx+10.2,s*41.4,.9,'round');
        treeAt(gx-12.6,s*35.4,.88,'pine'); treeAt(gx+12.4,s*34.6,.92,'round');
        treeAt(gx-12.2,s*(26.4+(gx===33&&s<0?9:0)),.84,'round');
        treeAt(gx+12.6,s*(24.8+(gx===-33&&s>0?6:0)),.82,'pine');
        ti++;
      }
    }
    // 정자 광장 둘레·잔디밭 가장자리의 드문드문한 나무
    for(const [x,z,s,k] of [[-104,-13.6,.86,'round'],[-30,-13.8,.84,'pine'],[-118,14.2,.86,'pine'],[-16,14.2,.86,'round'],
        [26,-14.2,.84,'round'],[52,-14.6,.86,'pine'],[112,-14.4,.86,'round'],[136,14.2,.88,'pine'],[60,14.6,.84,'round'],[124,14.6,.86,'round'],
        [-124,-6.4,.84,'round'],[-124,9.4,.86,'round'],[141,-8.4,.86,'round'],[141,8.2,.84,'pine'],
        [25,-7.4,.76,'round'],[-5,-6.6,.78,'round'],[25,7.6,.76,'pine'],[-5,6.8,.78,'round']]) treeAt(x,z,s,k);

    // ── 벤치 — 산책로 가장자리(안쪽을 바람) · 잔디밭 둘레
    for(const [x,z,ry] of [[-106,-20.2,0],[-93,-23.2,0],[-44,-20,0],[-24,-23.4,0],[24,-20,0],[42,-23.2,0],[92,-20,0],[108,-23.4,0],
        [-106,20.4,Math.PI],[-93,23.4,Math.PI],[-44,20,Math.PI],[-24,23.4,Math.PI],[24,20,Math.PI],[42,23.4,Math.PI],[92,20,Math.PI],[108,23.4,Math.PI],
        [-88,12.6,Math.PI],[-22,12.6,Math.PI],[54,13.2,Math.PI],[116,13.0,Math.PI],[-60,-13.2,0],[78,-13.4,0]]) benchAt(x,z,ry);
    // ── 가로등 — 프롬나드·광장 둘레
    for(const [x,z] of [[-118,4.8],[-94,5.2],[-66,5.0],[-40,5.2],[-14,4.4],[6,-13.6],[15,-13.6],[30,-14.4],[40,4.8],[66,5.0],[94,5.2],[122,4.8],[144,4.4],
        [-118,-1.6],[-66,-1.4],[-14,-1.2],[40,-1.4],[94,-1.4],[-36,20.6],[92,20.6]]) lampAt(x,z,2.5);

    // ── 민들레·노란 꽃밭 · 바위 · 낮은 덤불
    const patches=[[-80,7.4,1.5,20],[-48,-9.2,1.5,20],[-34,8.4,1.4,18],[-64,-10.2,1.3,16],[-90,-8.6,1.3,16],
      [60,8.6,1.5,20],[92,-9.6,1.5,20],[78,8.8,1.4,18],[110,-9.0,1.3,16],[118,8.6,1.3,16],
      [-42,30.4,1.3,16],[-24,40,1.2,14],[-108,30.4,1.2,14],[-91,41.4,1.2,14],
      [36,-43,1.3,16],[99,-42,1.3,16],[33,-17.4,1.2,14],[-99,-42,1.3,16],[99,42,1.3,16],[-66,13,1.2,12],[66,13,1.2,12]];
    patches.forEach((p,i)=>M.flowers(strip,p[0],p[1],p[2],p[3],i%3===2?[0xfff3c4,0xffe98a,pearl]:yellow,i*7+3));
    const rocks=[[-76,11.2,.6],[-26,-10.6,.55],[54,-11.8,.5],[116,11.6,.52],[26,-42,.6],[-6,-43.4,.55],[70,-42.6,.55],[128,42.4,.6],[-120,42.4,.6],[146,-6.4,.5],[-124,30,.5],[44,42.6,.5]];
    rocks.forEach((r,i)=>{
      const m=new T.Mesh(new T.IcosahedronGeometry(r[2],0),M.mat(rockC,{flat:true,rough:.95}));
      m.position.set(r[0],.16+r[2]*.2,r[1]);m.scale.set(1.25,.68,1.0);m.rotation.y=i*1.3;m.castShadow=true;m.receiveShadow=true;strip.add(m);
    });
    const bushes=[[-88,2.6,.95],[-20,2.2,.9],[-112,-14,.95],[-40,12.6,.9],[30,10.8,.9],[52,-12.6,.9],[118,13.4,.9],[142,-12,.9],
      [24,-43.4,.9],[42,-43,.9],[92,-43.6,.9],[106,-43,.9],[-40,43.6,.9],[-26,43.8,.9],[-95,43.2,.9],[-104,43.6,.9],
      [-8,43.4,.9],[10,43.4,.9],[66,43.6,.9],[82,43.2,.9],[124,41.6,.9],[140,36.6,.85],[-122,-32.6,.9],[-116,20.6,.85],
      [141,-30,.9],[64,12.2,.8],[-72,12,.8],[-100,18.6,.85],[-97,26.4,.85],[99,-30,.9],[33,-18.4,.85]];
    bushes.forEach((b,i)=>M.bush(strip,b[0],b[1],b[2],i%2?0x5d9a52:0x79b45a));

    // 굽기 — 정적 조각 전부를 strip 의 큰 메시 몇 개로 합친다(그리기 호출 절약)
    M.bakeStatic(strip,[]);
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
    // v5.7.2 — 연구단지 5개 관을 중심(882,-110)에서 58m(기단 반지름 21m·대학교만 22m)로 모아,
    //          4차선 외곽 도로가 고가 순환열차와 부딪히지 않고 연구단지 바깥을 유선형으로 감쌀 수 있게 한다.
    const x=882+58*dx,z=-110+58*dz;
    const g=group(root,x,0,z,-Math.PI/2-a),c=colors[k];
    road([[882+10*dx,-110+10*dz],[882+24*dx-3*dz,-110+24*dz+3*dx],[x-16.5*dx,z-16.5*dz]],2,pearl,.17);
    pad(g,k===0?22:21,.07,0xcbe3be);pad(g,k===0?18.5:17.6,.16,0xf1dfbc);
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
    // v5.7.2 — 중앙 밴드(x 521..839)의 회색 아스팔트(옛 큰길 2개 · 동쪽 U고리 · 진입 12가닥 · 서쪽 U고리 · 둘레길)는
    //  모두 걷어내 보행자 전용 대공원으로 바꿨다. 해솔 쪽 골목(교류 광장–다리 입구)만 그대로 둔다.
    (function(){const g=group(root,226,0,-80,0);pad(g,10,.15,0xfad891);pad(g,4,.24,mint);ring(g,2.7,3,pearl,.52).rotation.x=.26;})();
    // 해솔 쪽 골목 — 교류 광장과 두 다리 끝을 잇는 2차선 길.
    road([[212,-110],[218,-101],[226,-91],[226,-80],[226,-69],[220,-59],[224,-50]],2.1,0x586470,.17);
    road([[196,-81],[211,-81],[227,-80]],2.1,0x586470,.17);
    for(const [a,b] of [[[212,-110],[218,-101]]]){
      const n=Math.max(1,Math.floor(Math.hypot(b[0]-a[0],b[1]-a[1])/6));
      for(let i=0;i<n;i++){
        const u=(i+.5)/n,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;
        box(root,2.2,.045,.15,0xffde80,x,.205,z,{ry:-Math.atan2(b[1]-a[1],b[0]-a[0])});
      }
    }
    // 두 다리 — 4차선 폭(13.8m). 가장자리 흰 실선 · 중앙 노란 이중 실선 · 흰 점선 차선을 지상 도로와 똑같이 잇는다.
    const BW=13.8, BW2=6.75;
    for(const high of [true,false]){
      const z=high?-110:-50,base=high?2.8:.74;
      for(let x=240;x<500;x+=5){
        const l=deck(x,high),r=deck(x+5,high),slope={rz:Math.atan2(r-l,5)};
        const h=(r+l)/2,w=Math.hypot(5,r-l)+.015;
        box(root,w,.68,BW,0x535f70,x+2.5,h-.34,z,slope);
        for(const s of [-1,1]){
          box(root,.19,1.12,.19,pearl,x,l+.56,z+s*BW2);
          box(root,w,.18,.24,pearl,x+2.5,h+1,z+s*BW2,slope);
          box(root,w,.05,.14,0xf1eee4,x+2.5,h+.045,z+s*EDGE_LINE,slope);
          box(root,w,.05,.12,0xf5c93f,x+2.5,h+.045,z+s*CENTER_GAP,slope);
          if(x%10===0)box(root,3.2,.05,.14,0xf4f2e8,x+1.6,h+.05,z+s*LANE_DASH,slope);
        }
        if(x%20===0 && (x<300 || x>430))box(root,2.3,l-.6,9.6,pearl,x,(l-.6)/2,z);
      }
      // 다리 끝(base)에서 지상 도로(.17)까지 완만하게 내려오는 4차선 진입로.
      const ramp=(xa,xb,ya,yb)=>{
        const steps=Math.max(2,Math.round(Math.abs(xb-xa)/4));
        for(let i=0;i<steps;i++){
          const t0=i/steps,t1=(i+1)/steps;
          const x0=xa+(xb-xa)*t0,x1=xa+(xb-xa)*t1,y0=ya+(yb-ya)*t0,y1=ya+(yb-ya)*t1;
          const mx=(x0+x1)/2,my=(y0+y1)/2,sl={rz:Math.atan2(y1-y0,x1-x0)};
          const ww=Math.hypot(x1-x0,y1-y0)+.03;
          box(root,ww,.34,BW,0x535f70,mx,my-.17,z,sl);
          for(const s of [-1,1]){
            box(root,ww,.18,.24,pearl,mx,my+.1,z+s*BW2,sl);
            box(root,ww,.05,.14,0xf1eee4,mx,my+.035,z+s*EDGE_LINE,sl);
            box(root,ww,.05,.12,0xf5c93f,mx,my+.035,z+s*CENTER_GAP,sl);
            if(i%2===1)box(root,3.0,.05,.14,0xf4f2e8,mx,my+.04,z+s*LANE_DASH,sl);
          }
          box(root,Math.max(.6,ww*.5),Math.max(.18,my-.17),11.4,0x8d96a0,mx,Math.max(.09,(my-.17)/2),z);
        }
      };
      if(high)ramp(212,240,.17,base);            // 해솔 쪽 큰다리 진입로 (직선)
      else ramp(224,240,.17,base);               // 해솔 쪽 작은다리 진입로 (직선)
    }
    // v5.9.4 — 미래시 쪽 두 다리 진입부(큰다리 z=-110 · 작은다리 z=-50): 중심선 표본을 그대로 따라 원호(필렛)로 내려와
    //  지상 4차선 도로(busLane)와 같은 폭·마킹으로 이음매 없이 합류한다(중앙 황색 복선·흰 경계선·점선 차선 연속).
    (function eastRamps(){
      const P=busRoute.pts, n=P.length, GY=0.171;
      const idxOf=(x,z)=>{let bi=-1,bd=1e9;for(let i=0;i<n;i++){const d=Math.hypot(P[i][0]-x,P[i][2]-z);if(d<bd){bd=d;bi=i;}}return bi;};
      // 다리 끝 표본에서 진행 방향(dir)으로 경사 구간 표본을 모으고, 지상과 맞물리는 첫/마지막 표본(합류 고리)까지 포함한다.
      function collect(iDeck,dir){
        const out=[iDeck]; let i=iDeck;
        for(;;){const j=(i+dir+n)%n; out.push(j); if(P[j][1]>GY){i=j; continue;} break;}
        if(dir<0) out.reverse();
        return out.map(k=>P[k]);
      }
      function surf(smp,la,lb,lift,color,keep){
        const m=smp.length,v=[],idx=[];
        for(let i=0;i<m;i++){
          const a=smp[Math.max(0,i-1)],b=smp[Math.min(m-1,i+1)],tx=b[0]-a[0],tz=b[2]-a[2],l=Math.hypot(tx,tz)||1,nx=-tz/l,nz=tx/l;
          const p=smp[i],A=typeof la==='function'?la(i):la,B=typeof lb==='function'?lb(i):lb,y=p[1]+lift;
          v.push(p[0]+nx*A,y,p[2]+nz*A,p[0]+nx*B,y,p[2]+nz*B);
        }
        for(let i=0;i<m-1;i++){if(keep&&!keep(i))continue;const a=2*i,b=2*(i+1);idx.push(a,b,a+1,b,b+1,a+1);}
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();
        const nr=geo.attributes.normal;let ny=0;const st=Math.max(1,Math.floor(m/10));
        for(let i=0;i<m;i+=st)ny+=nr.getY(2*i);
        if(ny<0){for(let t=0;t<idx.length;t+=3){const q=idx[t+1];idx[t+1]=idx[t+2];idx[t+2]=q;}geo.setIndex(idx);geo.computeVertexNormals();}
        const ms=new T.Mesh(geo,M.mat(color,{rough:.94}));ms.receiveShadow=true;ms.castShadow=false;root.add(ms);return ms;
      }
      function wall(smp,lat,topLift,botLift,color,outSign){
        const m=smp.length,v=[],idx=[];
        for(let i=0;i<m;i++){
          const a=smp[Math.max(0,i-1)],b=smp[Math.min(m-1,i+1)],tx=b[0]-a[0],tz=b[2]-a[2],l=Math.hypot(tx,tz)||1,nx=-tz/l,nz=tx/l;
          const p=smp[i],off=typeof lat==='function'?lat(i):lat;
          const yt=p[1]+(typeof topLift==='function'?topLift(i):topLift),yb=p[1]+(typeof botLift==='function'?botLift(i):botLift);
          v.push(p[0]+nx*off,yt,p[2]+nz*off,p[0]+nx*off,yb,p[2]+nz*off);
        }
        for(let i=0;i<m-1;i++){const a=2*i,b=2*(i+1);idx.push(a,b,a+1,b,b+1,a+1);}
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(idx);geo.computeVertexNormals();
        const nr=geo.attributes.normal;let s=0;const st=Math.max(1,Math.floor(m/10));
        for(let i=0;i<m;i+=st){const a=smp[Math.max(0,i-1)],b=smp[Math.min(m-1,i+1)],tx=b[0]-a[0],tz=b[2]-a[2],l=Math.hypot(tx,tz)||1;s+=nr.getX(2*i)*(-tz/l)*outSign+nr.getZ(2*i)*(tx/l)*outSign;}
        if(s<0){for(let t=0;t<idx.length;t+=3){const q=idx[t+1];idx[t+1]=idx[t+2];idx[t+2]=q;}geo.setIndex(idx);geo.computeVertexNormals();}
        const ms=new T.Mesh(geo,M.mat(color,{rough:.9}));ms.receiveShadow=true;ms.castShadow=false;root.add(ms);return ms;
      }
      function rampLoft(smp){
        const m=smp.length; if(m<2)return;
        const hw=i=>6.9-0.4*i/(m-1);                     // 다리 끝 6.9m → 지상 반폭 6.5m 로 매끄럽게 맞춘다
        const dist=[0]; for(let i=1;i<m;i++)dist.push(dist[i-1]+Math.hypot(smp[i][0]-smp[i-1][0],smp[i][2]-smp[i-1][2]));
        surf(smp,i=>-hw(i),i=>hw(i),0,0x535f70);          // 아스팔트 상판
        for(const s of [-1,1]){
          wall(smp,i=>s*hw(i),0,-.26,0x4a5866,s);          // 옆벽(두께)
          surf(smp,i=>s*(hw(i)-.26),i=>s*hw(i),.24,pearl); // 진주색 연석 난간(다리 난간과 이어짐)
          wall(smp,i=>s*(hw(i)-.26),.24,0,pearl,-s);       // 연석 안쪽 벽
          surf(smp,i=>s*(EDGE_LINE+.085),i=>s*(EDGE_LINE-.085),.012,0xf1eee4); // 흰 경계선(±6.0)
          surf(smp,i=>s*(CENTER_GAP+.06),i=>s*(CENTER_GAP-.06),.012,0xf5c93f); // 중앙 노란 복선(±0.17)
          surf(smp,i=>s*(LANE_DASH+.07),i=>s*(LANE_DASH-.07),.012,0xf4f2e8,(i)=>((dist[i]+dist[i+1])/2)%8<3); // 흰 점선 차선(±3.2)
        }
        const step=Math.max(1,Math.round(m/7));          // 아래 회색 받침벽 — 윗면은 두 끝의 낮은 쪽보다 0.22 아래(경사면을 뚫지 않게)
        for(let i=0;i<m-1;i+=step){
          const j=Math.min(m-1,i+step),a=smp[i],b=smp[j];
          const h=Math.max(.1,Math.min(a[1],b[1])-.22),len=Math.hypot(b[0]-a[0],b[2]-a[2])+.3;
          box(root,len,h,10.9,0x8d96a0,(a[0]+b[0])/2,h/2,(a[2]+b[2])/2,{ry:Math.atan2(-(b[2]-a[2]),b[0]-a[0])});
        }
      }
      rampLoft(collect(idxOf(500,-110),+1));   // 큰다리 미래 끝(500,-110) → 지상 합류(530.5,-110)
      rampLoft(collect(idxOf(500,-50),-1));    // 지상 합류(513.5,-36.5) → 작은다리 미래 끝(500,-50)
    })();
    // ── 버스 4대 — 0·1 큰다리(z=-110) · 2·3 작은다리(z=-50). 짝수 0·2 해솔 차고지, 홀수 1·3 미래 차고지.
    // v5.7.2 — 버스 속을 진짜 3D 로 꾸민다: 반투명 유리 창(앞·옆·뒤) · 실내 바닥·통로 · 운전석(핸들·계기판·대시보드) ·
    //          승객석 3줄+뒷벤치 · 천장 실내등(밤에 따뜻하게 켜지는 emissive). 차체 고정 조각은 M.bakeStatic 으로 한 메시에 굽는다.
    for(let k=0;k<4;k++){
      const high=k<2,zBase=high?-110:-50,base=high?2.8:.74,p=k%2;
      const g=group(M.actors,0,0,0,0);
      const car=group(g,0,0,0,0);
      const GL=BUS_GLASS, glassBox=(w,h,d,x,y,z,ry)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),GL);m.position.set(x,y,z);if(ry)m.rotation.y=ry;car.add(m);return m;};
      const litGrp=group(car,0,0,0,0);   // 실내등은 굽지 않고 따로 둔다 — 밤에 BUS_LIGHT.emissiveIntensity 를 올리면 4대가 함께 켜진다.
      const lit=(w,h,d,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),BUS_LIGHT);m.position.set(x,y,z);litGrp.add(m);return m;};
      // ── 아래 차대(노란 스커트) · 바퀴 4개
      round(car,8.0,.5,2.84,.26,sun,0,.62,0);
      for(let s of [-1,1])for(let t of [-1,1])cyl(car,.43,.43,.29,ink,s*2.46,.43,t*1.33,{rx:Math.PI/2});
      // ── 실내 바닥(.99) · 가운데 통로
      box(car,7.7,.12,2.56,0xe9e2d0,0,.93,0);
      box(car,7.4,.02,.86,0x7d8894,0,1.0,.06);
      // ── 옆벽: 창턱 아래 파란 판 · 몰딩 · 반투명 유리 · 창틀 기둥 6개
      for(const s of [-1,1]){
        box(car,7.96,.62,.1,blue,0,1.31,s*1.36);
        box(car,7.96,.1,.16,pearl,0,1.62,s*1.36);
        box(car,7.96,.12,.12,pearl,0,2.36,s*1.36);
        glassBox(7.5,.72,.035,0,1.98,s*1.355);
        for(const px of [-3.72,-2.3,-.85,.6,2.05,3.5])box(car,.13,.78,.09,pearl,px,1.98,s*1.36);
        box(car,5.6,.04,.04,0xcfd6dd,.4,2.2,s*1.16);       // 손잡이 봉
      }
      // ── 앞면: 범퍼 · 아래 판 · 앞유리 · A기둥 · 행선판 · 헤드라이트
      round(car,.46,.36,2.9,.16,sun,3.9,.62,0);
      box(car,.14,.62,2.7,blue,3.93,1.31,0);
      glassBox(.09,.74,2.56,3.93,1.98,0);
      for(const s of [-1,1]){
        box(car,.14,.84,.14,pearl,3.88,1.98,s*1.29);
        box(car,.12,.26,.5,0xfff2b0,3.99,.88,s*.95);
      }
      box(car,.12,.24,1.5,0x10202e,3.97,2.53,0);
      // ── 뒷면
      box(car,.14,1.36,2.7,blue,-3.95,1.68,0);
      glassBox(.07,.7,2.2,-3.98,1.98,0);
      for(const s of [-1,1])box(car,.12,.22,.46,0xff6a4a,-4.0,.9,s*.95);
      // ── 지붕 · 천장 판 · 지붕 장치 · 천장 실내등 2줄
      round(car,8.1,.26,2.9,.12,sun,0,2.62,0);
      box(car,7.6,.06,2.5,0xf1eadb,0,2.44,0);
      box(car,2.0,.24,1.6,pearl,0,2.87,0);
      box(car,1.1,.18,.1,0xffd578,0,2.99,1.4);
      lit(3.6,.06,.55,.75,2.26,0); lit(3.6,.06,.55,-2.3,2.26,0);
      // 밤 실내 전체에 은은한 따뜻한 빛 — 천장 등과 함께 켜져 밖에서도 좌석·기사가 잘 보인다(MeshBasic 투명 한 겹).
      (function(){const gl=new T.Mesh(new T.BoxGeometry(7.3,1.36,2.44),BUS_GLOW);gl.position.set(-.05,1.73,0);gl.renderOrder=3;litGrp.add(gl);})();
      // ── 운전석: 대시보드 · 계기판 · 운전대(핸들) · 좌석
      box(car,1.05,.5,2.5,0x51616f,3.2,1.24,0);
      box(car,.08,.42,2.5,0x2b3644,2.7,1.2,0);
      box(car,.06,.28,.66,0x11303f,2.665,1.36,-.62);
      lit(.03,.06,.5,2.63,1.37,-.62);
      const wheel=new T.Mesh(new T.TorusGeometry(.2,.032,6,14),M.mat(0x222b36,{rough:.7}));
      wheel.rotation.y=Math.PI/2;wheel.position.set(2.58,1.62,-.62);car.add(wheel);
      cyl(car,.03,.035,.3,0x222b36,2.7,1.55,-.62,{rz:Math.PI/2});
      box(car,.3,.26,.42,0x2c3742,2.36,1.12,-.62);
      box(car,.52,.1,.56,0x3f4c5a,2.36,1.29,-.62);
      box(car,.1,.44,.52,0x3f4c5a,2.08,1.52,-.62);
      // ── 승객석 3줄 × 좌우 2석 + 뒷줄 벤치
      for(const sx of [1.05,-.42,-1.9])for(const sz of [-.78,.78]){
        box(car,.3,.24,.34,0x2c3742,sx,1.11,sz);
        box(car,.54,.11,.6,0xc3d2df,sx,1.3,sz);
        box(car,.11,.6,.6,0xc3d2df,sx-.27,1.63,sz);
      }
      box(car,.5,.11,2.1,0xc3d2df,-3.15,1.3,0);
      box(car,.11,.6,2.1,0xc3d2df,-3.43,1.63,0);
      // 고정 조각 전부 굽기(창유리·실내등은 재질이 달라 그대로 남는다) — 버스 하나에 그리기 호출 몇 개뿐.
      M.bakeStatic(car,[litGrp]);
      // v5.7.2 — 움직이는 버스는 태양 그림자 지도에서 빼고(잔상 0), 차체에 딸린 바닥 그림자로 대신한다(1:1 동기화).
      M.noShadowCast(car);
      M.blobShadow(car, 9.6, 4.2, .02);
      // ── 기사 로봇 — 운전석에 앉아 버스와 함께 움직인다. 발밑(1.2) 기준 키 1.35×0.6=0.81 → 머리·안테나 끝 2.01 < 천장 2.41.
      let driver=null;
      if(window.PetRig){
        const seat=group(car,2.36,1.2,-.62,0);
        seat.scale.setScalar(.6);
        const data={id:-(40+k),color:[136,180,206],accent:[255,207,120],yaw:Math.PI/2,driving:true,state:{id:0,color:[130,234,255]}};
        driver=new window.PetRig.Robot(data,seat);
        driver.tint(data);driver.paint(data);
        driver.label.visible=driver.bubble.visible=driver.ring.visible=false;
        M.bakeRig(driver.group,[driver.pupils,driver.tips,driver.wheels,driver.ring,driver.shadow,driver.label]);
        M.noShadowCast(driver.group);
      }
      // v5.7.0 — 기사가 없을 때(교대 준비 30분)만 위에 뜨는 🤖 자율주행 배지.
      let badge=null;
      if(M.labelSprite){badge=M.labelSprite('🤖 자율주행',6.4,{px:88,bg:'#123248',color:'#ffe98a',border:'#ffd166'});badge.position.set(0,5.6,0);badge.visible=false;g.add(badge);}
      buses.push({g,k,high,zBase,p,z:zBase,y:base,x:0,yaw:0,driver,badge,name:BUS_NAMES[k],service:false,parked:false,autonomous:false,s:0,smYaw:null});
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
    if(joinX===528) road([[cx+driveX,cz+14],[cx+driveX+2,-117],[cx+driveX+5,-118.6],[cx+driveX+9,-119.6]],2.5,0x4a5560,.17);
    else road([[cx+driveX,cz+14],[cx+driveX,-110],[joinX,-110]],2.5,0x4a5560,.17);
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
    // v5.9.4 — 큰다리(z=-110) 위로 솟던 강가 나무 7그루 제외(|z+110|<11).
    for(let i=0;i<38;i++){const gz=-199+i*3.2;if(Math.abs(gz+110)<11)continue;grove(root,445+Math.sin(i*1.7)*10+i*1.4,gz,i);}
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
      // v5.7.2 — 공원을 가로지르던 아스팔트(옛 큰길·진입 12가닥)는 모두 걷었다. 마을 입구의 베이지 산책로만 남긴다.
      for(let side of [-1,1]){
        if((i===0 && side<0)||(i===5 && side>0))continue;
        for(let s of [-1,1]){
          const z=s>0?-187:-33;
          road([[x,z+13*s],[x+side*2,z+9*s],[x+side*8,z+8*s],[x+side*16,z+5.6*s]],1.15,0xf9e8c4,.14);
        }
      }
    }
    // v5.9.4 — 첫 줄(i=0)은 새로 이은 4차선 도로(x 500..514) 위에 서 있던 6그루라 도로 동쪽 520 으로 비켰다.
    for(let i=0;i<6;i++)for(let n=0;n<6;n++)
      grove(root,(i===0?520:509+i*66)+Math.sin(n*3)*4,-228+n*3.2,n);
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
    // v5.8.0 — 버스 속도는 하드코딩이 아니라 스냅숏 `transit.busSpeed`(러스트 BUS_SPEED=15.0)를 따른다.
    if(w.transit&&typeof w.transit.busSpeed==='number'&&w.transit.busSpeed>0) BUS_SPEED=w.transit.busSpeed;
    const autoNow=busAutoAt(clk);
    // v5.8.1 — 로봇 마을은 밤이 없다(화면은 늘 맑은 낮) → 실내등·야간 유리 표현 없이 낮 상태 고정.
    const wantNight=0;
    busLightK+=(wantNight-busLightK)*Math.min(1,dt*2.5);
    BUS_LIGHT.emissiveIntensity=.3+1.4*busLightK;
    BUS_GLOW.opacity=.36*busLightK;
    BUS_GLASS.opacity=.4-.2*busLightK;
    const bdt=Math.min(Math.max(dt,0),.1), BL=busRoute.L;
    for(const b of buses){
      // v5.7.2 — 버스 움직임 스무딩: 화면의 버스는 스스로 일정 속도(5.5m/s)로 s 를 굴러가고, 서버 시계(0.5초 스냅숏)와의
      //  어긋남은 짧은 각도차만 부드럽게 흡수한다 → 스냅숏 때 시계가 되돌아가도 제자리로 튀거나 멈칫하지 않는다.
      //  헤딩은 곡선의 ±2.5m 접선(연속)을 최단 각도차 지수 감쇠로 따라가 코너도 미끄러지듯 돈다(탁탁 끊김 없음).
      const dir=b.k<2?1:-1, tgt=busS(b.k,clk);
      let d=((tgt-b.s)%BL+BL)%BL; if(d>BL/2)d-=BL;
      if(!(bdt>0)||!b.sInit||Math.abs(d)>25){b.s=tgt;b.sInit=true;b.smYaw=null;}
      else{let go=dir*BUS_SPEED*bdt; if(M.busDist){go=((tgt-busS(b.k,clk-bdt)+BL/2)%BL+BL)%BL-BL/2;d=((tgt-go-b.s+BL/2)%BL+BL)%BL-BL/2;}
        b.s=(((b.s+go+d*Math.min(1,dt*1.6))%BL)+BL)%BL;}
      // v5.8.0 — 15 m/s 고속에서도 코너 접선이 흔들리지 않게 접선 창을 속도에 비례(0.2초 거리)로 넓힌다.
      const tw=Math.max(2.5,BUS_SPEED*0.2);
      const a0=busAtDist(b.s), a1=busAtDist(b.s+dir*tw), am=busAtDist(b.s-dir*tw);
      const hx=a1[0]-am[0], hz=a1[2]-am[2], hl=Math.hypot(hx,hz)||1, ux=hx/hl, uz=hz/hl;
      const ty=Math.atan2(-uz,ux);
      if(b.smYaw===null)b.smYaw=ty;
      else{let dy=ty-b.smYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));b.smYaw+=dy*Math.min(1,1-Math.exp(-9*bdt));}
      // 우측통행 — 진행 방향 오른쪽(-uz, ux)으로 1.7m(편도 첫 차선 가운데)
      b.g.position.set(a0[0]-uz*BUS_LANE_OFFSET,a0[1],a0[2]+ux*BUS_LANE_OFFSET);
      b.g.rotation.y=b.smYaw;
      b.x=b.g.position.x;b.y=a0[1];b.z=b.g.position.z;b.yaw=b.smYaw;b.service=true;b.parked=false;b.autonomous=autoNow;
      if(b.driver){b.driver.group.visible=!autoNow;b.driver.update(bdt,clk*1000,false,false);}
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
      // v5.7.2 — 부모가 버스 기사면 아이는 밖을 따라 돌지 않고 같은 버스 승객석에 앉아 함께 달린다(유리 밖으로 튀어나오지 않는다).
      const pb=buses.find(b=>b.driver&&b.driver.data&&b.driver.data.id===hostId);
      if(pb){
        const st0=kidPos[kid.k]||(kidPos[kid.k]={x:0,y:0,z:0,host:hostId,blend:1,angle:0,init:false}); st0.init=false;
        if(!pb.driver.group.visible){g.visible=false;continue;}
        const sl=BUS_KID_SEATS[kid.k%3];
        pb.g.updateMatrixWorld(true);
        g.scale.setScalar(.5);
        g.position.copy(pb.g.localToWorld(new T.Vector3(sl[0],sl[1],sl[2])));
        g.rotation.y=pb.g.rotation.y+Math.PI/2;
        g.visible=true;continue;
      }
      if(g.scale.x!==1)g.scale.setScalar(1);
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
