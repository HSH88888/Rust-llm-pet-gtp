// Outer scenic railway. All distances are measured along the same closed centreline.
(function(M,T){
  'use strict';
  const V=T.Vector3, box=M.box, group=M.group, ink=0x163452, ivory=0xfff4db;
  // v5.8.0 — 외곽 순환열차를 동쪽 로켓 마을까지 연장한다(로켓마을역 정차). v5.8.1 — 옛 직선 운하는 없앴다.
  // v5.9.8 — 🚆 외곽 철도 대순환: 옛 안쪽 지름길(강 건널목 ↔ 에코 헥사 콜로니 남서 · 로켓 마을 남쪽 가로지름)을 걷어내고
  //  강 건널목(z 548 교량) → 금융허브 북쪽 가장자리(r≈155) → 로켓 마을 남쪽(z≈300) → 하늘공항 활주로 남쪽 → 하늘공항역(터미널 남쪽)
  //  → 공항 터미널·격납고 동쪽 → 로켓 마을 북동 모서리 → 로켓 마을 북쪽(로켓마을역) → 미래시 북쪽 직선 철도로 크게 돈다.
  const nodes=[[0,-352],[340,-325],[670,-277],[905,-236],[945,-246],[990,-286],[1040,-320],[1090,-342],[1145,-353],[1190,-356],
    [1262,-350],[1335,-329],[1402,-306],[1468,-286],[1530,-262],[1585,-232],[1632,-196],[1660,-150],[1660,-105],
    [1660,-86],[1657,-67],[1647,-50],[1632,-38],[1612,-31],[1565,-21],[1518,-3],[1470,25],[1440,59],[1412,104],[1390,158],[1360,215],[1300,258],[1225,282],
    [1140,300],[1055,322],[982,352],[938,372],[900,398],[868,422],[850,440],[800,470],[744,494],[690,514],
    [635,528],[588,534],[545,526],[498,526],[455,546],[390,602],[254,690],[80,706],[-134,682],[-293,493],[-345,150],[-309,-158],[-181,-319]];
  const line=new T.CatmullRomCurve3(nodes.map(([x,z])=>new V(x,0,z)),true);
  line.arcLengthDivisions=3000;
  const lengths=line.getLengths(), L=line.getLength(), H=9;
  // 닫힌 Catmull-Rom 에서 노드 i 는 매개변수 i/노드수 자리다.
  const nodeAt=i=>lengths[Math.round(i/nodes.length*line.arcLengthDivisions)];
  // v5.9.8 — 정거장 5곳 → v5.9.10 — 🚉 금융허브 중앙역(여섯 번째 · 초대형) 추가.
  //  순서: 윤슬호역 · 미래시역 · 로켓마을역 · 하늘공항역 · 금융허브 중앙역 · 솔빛산역.
  const stopNodes=[0,2,9,24,50];
  const stops=stopNodes.map(nodeAt);
  // v5.9.10 — 금융허브 순환도로(890,590 · 반지름 135) 북서 가장자리에 철도가 가장 바짝 붙는 지점(d≈2888.2 · 817.65,460.57).
  const HUB_STOP_D=2888.2;
  stops.splice(4,0,HUB_STOP_D);
  const names=['윤슬호역','미래시역','로켓마을역','하늘공항역','금융허브 중앙역','솔빛산역'], colors=[0x087e91,0xd44b29,0x1f8a70,0x2f7fbf,0xc08a2c,0x6252a2];
  const trains=[], wrap=d=>(d%L+L)%L;
  let ride=-1, busRide=-1, rocketRide=-1, gondolaRide=-1, planeRide=-1, heliRide=-1, yaw=0, pitch=0, time=0;
  const drivers=[], express=[], platforms=[], labels=['순환선 상행','순환선 하행','해솔·미래 직행 1','해솔·미래 직행 2','윤슬호 · 3항 순환'];
  let shipK=-1;   // 스타쉽 몇 호에 탔는가 — 사이클이 바뀌어도 탄 배를 끝까지 따라간다
  let panel,previous;
  function controls(label,options,note){
    if(!panel){
      panel=document.createElement('div');
      panel.style.cssText='position:fixed;bottom:21%;left:50%;transform:translateX(-50%);z-index:50;background:#102e40ee;border:1px solid #ffffff55;color:white;font:600 14px sans-serif;text-align:center;padding:9px 12px;border-radius:19px;white-space:nowrap;box-shadow:0 5px 18px #09243550';
      panel.id='rideCtl';
      document.body.appendChild(panel);
    }
    panel.style.display='block';panel.textContent='';
    const title=document.createElement('div');title.textContent=label;panel.appendChild(title);
    if(note){const sub=document.createElement('div');sub.className='rideNote';sub.textContent=note;sub.style.cssText='font:500 12px sans-serif;color:#ffe3a6;margin-top:3px';panel.appendChild(sub);}
    for(const [text,click] of options){
      const b=document.createElement('button');b.textContent=text;
      b.style.cssText='font:bold 14px sans-serif;color:#102e40;background:'+(text==='닫기'?'#d2dfdf':'#ffcf68')+';margin:7px 3px 0;padding:11px 14px;border-radius:22px;border:0';
      b.onclick=click;panel.appendChild(b);
    }
  }
  // v5.13.0 — 하차: 조종 중이면 web/site/transit.js 가 받아 다음 정류소에서 내려 준다(그 밖에는 바로 내린다)
  function leave(fn){ if(M.onLeave&&M.onLeave(fn))return; fn(); }
  // v5.13.0 — 🎡 놀이기구(web/site/fair.js) 와 🚐 허브 셔틀(web/site/stops.js)
  let fairRide='';
  function fairOn(){ return !!(fairRide&&M.fair); }
  function busOf(k){ return M.buses&&M.buses[k]||M.shuttles&&M.shuttles[k-4]; }
  function boardFair(id,cam){
    remember(cam);
    ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=-1;fairRide=id;yaw=0;pitch=0;
    M.fair.start(id);
    controls(M.fair.title(id),[['시점 바꾸기',()=>M.fair.swap()],['하차',()=>leave(()=>{fairRide='';M.fair.stop();Object.assign(cam,previous);panel.style.display='none';})]]);
  }
  function anyRide(){ return fairOn()||ride>=0||busRide>=0||rocketRide>=0||gondolaRide>=0||planeRide>=0||heliOn(); }
  function remember(cam){ if(!anyRide())previous=Object.assign({},cam); if(fairRide){fairRide='';M.fair.stop();} }
  function board(i,cam){
    remember(cam);
    busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=-1;ride=i;yaw=0;pitch=-.11;
    controls(labels[i],[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      [i===4?'하선':'하차',()=>leave(()=>{ride=-1;Object.assign(cam,previous);panel.style.display='none';})]
    ]);
  }
  // v5.7.0 — 노란 버스 탑승: 이름·지금 근무조 기사(주간조/야간조) 또는 🤖 자율주행·오늘 운행 횟수·야간수당·무상교통 안내.
  //  기사가 없으면(교대 준비 30분 · 기사 미배정) 버스는 그대로 🤖 자율주행으로 달리고, 급여는 나가지 않는다.
  function busInfo(k){
    const b=busOf(k);
    if(k>3)return {name:b?b.name:'셔틀',driver:'자율주행',shift:'',night:false,trips:0,driving:false,auto:true};
    const t=M.transit?M.transit():null;
    const bs=(t&&t.buses)||[];
    const cur=bs.find(x=>x.bus===k)||null;
    const ds=(t&&t.drivers)||[];
    const d=ds.find(x=>x.bus===k&&x.onDuty)||ds.find(x=>x.bus===k)||null;
    const auto=cur&&typeof cur.autonomous==='boolean'?!!cur.autonomous:!!(b&&b.autonomous);
    if(auto){
      const trips=cur?cur.trips:(d?d.trips:(t&&t.buses&&t.buses[k]?t.buses[k].trips:0));
      return {name:b?b.name:'버스',driver:'자율주행',shift:'',night:false,trips:trips||0,driving:false,auto:true};
    }
    return {name:b?b.name:'버스',driver:d&&d.name?d.name:'기사',shift:d&&d.shift?d.shift:'',night:!!(d&&d.night),trips:cur&&cur.trips!==undefined?cur.trips:(d?d.trips:0),driving:d?d.driving:false,auto:false};
  }
  function busTitle(k){const i=busInfo(k);return '🚌 '+i.name+(i.auto?' · 🤖 자율주행':'');}
  function busNote(k){
    if(k>3)return '새봄마을 ↔ 금융허브를 도는 셔틀 · 무료';
    const i=busInfo(k);
    if(i.auto)return '🤖 자율주행 중 · 로봇 기사 미탑승 · 24시간 대순환 · 오늘 '+i.trips+'바퀴 · 무상교통 0원';
    return (i.shift?i.shift+' 기사 ':'기사 ')+i.driver+' · 24시간 대순환 · 오늘 '+i.trips+'바퀴'
      +(i.night?' · 야간수당 +50%':'')+' · 무상교통 0원';
  }
  function boardBus(k,cam){
    remember(cam);
    ride=-1;rocketRide=-1;gondolaRide=-1;planeRide=-1;busRide=k;yaw=0;pitch=-.16;
    controls(busTitle(k),[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>leave(()=>{busRide=-1;Object.assign(cam,previous);panel.style.display='none';})]
    ],busNote(k));
  }
  // v5.8.0 — 🚀 스타쉽 탑승 시점 · v5.9.9 — 3시점: 발사대·캐치 관람 / 로켓 1인칭 탑승(상승→우주 도킹) / 우주 거주지 전망
  // v5.9.14 — 🌍 궤도 시점 추가: 지구 400km 궤도에서 지구 한 바퀴(orbit.js)
  const ROCKET_VIEWS=['발사대','탑승','우주','궤도'];
  function orbitOn(){ return !!(M.orbit && M.orbit.active()); }
  // v5.9.15 — 🚁 관광 헬기(금융허브 H 헬리패드 순환 · 1인칭 조종석) — orbit.js 처럼 heli.js 가 카메라·비행을 직접 맡는다
  function heliOn(){ return !!(M.heli && M.heli.riding && M.heli.riding()); }
  function boardHeli(k,cam){
    if(heliRide<0) remember(cam);
    if(orbitOn()) M.orbit.stop();
    if(panel) panel.style.display='none';
    ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=-1;heliRide=(k===undefined||k<0)?-1:(k|0);
    if(M.heli){
      const pk=heliRide<0?M.heli.suggest():heliRide;
      heliRide=pk;
      M.heli.start(pk,{ onExit:function(){ heliRide=-1; Object.assign(cam,previous); if(panel) panel.style.display='none'; } });
    }
  }
  // v5.9.14 — 🌍 궤도 비행(지구 한 바퀴): 발사대 → 1,800m 우주 돔 → 400km 궤도 한 바퀴 → 발사대 귀환.
  // v5.9.16 — 전용 궤도 발사장(전용 로켓)에서 점화·수직 이륙 → 중력 턴 → 400km 궤도 한 바퀴 → 발사대 복귀.
  function boardOrbit(cam){
    if(rocketRide<0) remember(cam);
    if(panel) panel.style.display='none';
    if(heliOn()){ M.heli.stop(); heliRide=-1; }
    ride=-1;busRide=-1;gondolaRide=-1;planeRide=-1;rocketRide=3;
    if(M.orbit) M.orbit.start({ onExit:function(){ rocketRide=-1; Object.assign(cam,previous); } });
  }
  const ROCKET_PHASES={countdown:'카운트다운',ignition:'점화',ascent:'상승',boostback:'2단 분리·역추진',descent:'하강',caught:'젓가락 캐치',lowered:'발사대 하강',pad:'발사대 대기',docking:'우주 도킹 상승',docked:'우주 거주지 도킹',departure:'도킹 출발',landing:'역추진 착륙',landed:'착륙 완료'};
  function rocketNote(){
    const s=M.rocketState?M.rocketState():null; if(!s) return '';
    let head='🚀 '+(ROCKET_PHASES[s.phase]||s.phase);
    if(rocketRide===1 && s.ship) head='🚀 '+(ROCKET_PHASES[s.ship.phase]||s.ship.phase);
    else if(rocketRide===2) head='🛸 우주 거주지 · '+(s.docked>=0?(s.docked+1)+'호 스타쉽 도킹 중':'스타쉽 접근 중');
    let t='';
    if(s.untilNext!==undefined) t=' · 다음 발사 '+Math.ceil(s.untilNext)+'초';
    const dk=(rocketRide!==2 && s.docked>=0)?' · '+(s.docked+1)+'호 도킹 중':'';
    return head+t+dk+' · 스타쉽 2기 120초 연속 사이클 · 하루 1억 원 → 400명 균등 배당(1인당 250,000원)';
  }
  function boardRocket(mode,cam){
    const m=Math.max(0,Math.min(3,mode|0));
    if(m===3) return boardOrbit(cam);
    if(orbitOn()) M.orbit.stop();          // 궤도 비행에서 다른 스타쉽 시점으로
    if(rocketRide<0){ remember(cam); shipK=-1; }
    if(rocketRide!==m){
      if(m===2){ yaw=-2.05; pitch=-.02; }   // 우주 거주지 — 도킹 베이 쪽에서 돔을 바라본다
      else if(m===1){ yaw=.42; pitch=.02; }  // 로켓 탑승 — 뒤·옆에서 스타쉽을 따라간다
      else { yaw=0; pitch=0; }
    }
    ride=-1;busRide=-1;gondolaRide=-1;planeRide=-1;rocketRide=m;
    controls('🚀 스타쉽 · '+ROCKET_VIEWS[m]+' 시점',[
      ['발사대',()=>boardRocket(0,cam)],['탑승',()=>boardRocket(1,cam)],['우주',()=>boardRocket(2,cam)],['🌍 궤도',()=>boardRocket(3,cam)],
      ['하차',()=>leave(()=>{rocketRide=-1;Object.assign(cam,previous);panel.style.display='none';})]
    ],rocketNote());
  }
  function boardGondola(k,cam){
    remember(cam);
    ride=-1;busRide=-1;rocketRide=-1;planeRide=-1;gondolaRide=k;yaw=.34;pitch=-.06;
    const gy=M.rocketGondola&&M.rocketGondola[k];
    let note='에코 헥사 콜로니 승강장 ↔ 솔빛산 정상 승강장 · 약 980m · 강과 도시를 내려다보며 산꼭대기로 올라가요';
    controls('🚡 정상 곤돌라 '+(k+1)+'호',[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>leave(()=>{gondolaRide=-1;Object.assign(cam,previous);panel.style.display='none';})]
    ],note);
  }
  // v5.9.8 — ✈️ 하늘공항 여객기 1인칭 탑승 — 기수 바로 앞·위(앞유리 앞)에 카메라를 두어 기체가 시야를 가리지 않는다.
  //  비행기 자세(방위·피치·뱅크)를 그대로 따라가며, 좌우(dx)·상하(dy) 드래그는 다른 탑승물처럼 반전이다.
  function boardPlane(k,cam){
    remember(cam);
    ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=(k===1?1:0);yaw=0;pitch=-.04;
    controls('✈ 하늘공항 여객기 '+(planeRide+1)+'호 · '+(planeRide?'산호빛':'하늘파랑'),[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>leave(()=>{planeRide=-1;Object.assign(cam,previous);panel.style.display='none';})]
    ],'활주로 이륙 → 선회 → 고도 185m 순항 → 착륙 · 좌우·상하로 둘러보세요 (드래그 반전)');
  }
  function pick(ray,cam){
    const inverse=new T.Matrix4(), local=new T.Ray(), hit=new V(), bounds=new T.Box3();
    let best=Infinity,choice;
    function test(g,w,h,l,item,y0){
      g.updateWorldMatrix(true,false);
      local.copy(ray).applyMatrix4(inverse.copy(g.matrixWorld).invert());
      bounds.min.set(-w,y0===undefined?0:y0,-l);bounds.max.set(w,h,l);
      if(!local.intersectBox(bounds,hit))return;
      const distance=hit.applyMatrix4(g.matrixWorld).distanceTo(ray.origin);
      if(distance<best){best=distance;choice=item;}
    }
    trains.concat(express).forEach((cars,i)=>cars.forEach(g=>test(g,2,4.2,4.8,i)));
    if(M.buses)M.buses.forEach((b,k)=>test(b.g,4.2,3.0,1.55,100+k));
    // v5.8.0 — 🚀 재사용 로켓 · 🚡 곤돌라 캐빈 (v5.8.1 — 유람선 페리 제거)
    if(M.rocketBooster)test(M.rocketBooster,4.8,44,4.8,200);
    // v5.9.8 — ✈️ 움직이는 여객기 2대(공중·활주 중) 탑승
    if(M.airportPlanes)M.airportPlanes.forEach((a,k)=>test(a.g,9.6,6.6,11.4,400+k,0));
    if(M.rocketGondola)M.rocketGondola.forEach((g,k)=>test(g,1.6,-0.3,1.6,300+k,-3.95));
    // v5.9.15 — 🚁 관광 헬기 2기(정차·순환 비행 중 클릭 탑승)
    if(M.heli && M.heli.groups) M.heli.groups().forEach((g,k)=>test(g,2.2,3.1,5.3,500+k));
    // v5.9.16 — 🌍 전용 궤도 발사장에 상시 서 있는 「궤도 비행 전용 로켓」(클릭 → 🌍 궤도 비행 탑승)
    if(M.orbit && M.orbit.padGroup){ const opg=M.orbit.padGroup(); if(opg) test(opg,8.4,58,8.4,600,0); }
    if(M.tour){
      test(M.tour.ship,3.6,6.7,10,4);
      for(const p of M.tour.ports)test(p.g,10,5,7,4);
    }
    if(choice===undefined)for(const p of platforms)test(p.g,p.w,p.h,p.l,p);
    if(choice===undefined){if(panel)panel.style.display='none';return false;}
    if(choice===200){
      controls('🚀 스타쉽 · 메카질라',[['관람',()=>boardRocket(0,cam)],['탑승',()=>boardRocket(1,cam)],['우주 거주지',()=>boardRocket(2,cam)],['🌍 궤도 비행',()=>boardRocket(3,cam)],['닫기',()=>panel.style.display='none']],rocketNote());
      return true;
    }
    // v5.9.16 — 🌍 궤도 비행 전용 로켓(전용 발사장) 탑승
    if(choice===600){
      controls('🚀 궤도 비행 전용 로켓 · 궤도 발사장',[['🌍 궤도 비행',()=>boardOrbit(cam)],['닫기',()=>panel.style.display='none']],
        '전용 궤도 발사장 → 점화·수직 이륙 → 중력 턴 → 지구 400km 궤도 한 바퀴 → 발사대 복귀');
      return true;
    }
    // v5.9.15 — 🚁 관광 헬기 탑승
    if(typeof choice==='number'&&choice>=500&&choice<510){
      const k=choice-500;
      controls('🚁 관광 헬기 '+(k+1)+'호 · '+(M.heli&&M.heli.LIVERY?M.heli.LIVERY[k%M.heli.LIVERY.length][2]:''),[['탑승',()=>boardHeli(k,cam)],['닫기',()=>panel.style.display='none']],
        '헬리패드 10곳 순환 — 증권 타워 → 강변 마천루 → 수덕사 → 솔빛산 정상 → 해솔마을 → 해솔 강변 → 미래시 → 하늘공항 → 로켓마을 → 맨해튼 · 1인칭 조종석');
      return true;
    }
    // v5.9.8 — ✈️ 하늘공항 여객기 탑승
    if(typeof choice==='number'&&choice>=400&&choice<410){
      const k=choice-400;
      controls('✈ 하늘공항 여객기 '+(k+1)+'호 · '+(k?'산호빛':'하늘파랑'),[['탑승',()=>boardPlane(k,cam)],['닫기',()=>panel.style.display='none']],
        '활주로 이륙 → 금융허브·공항 상공 선회 → 착륙 · 탑승하면 1인칭으로 하늘을 날아요');
      return true;
    }
    if(typeof choice==='number'&&choice>=300&&choice<400){
      const k=choice-300;
      controls('🚡 정상 곤돌라 '+(k+1)+'호',[['탑승',()=>boardGondola(k,cam)],['닫기',()=>panel.style.display='none']],
        '에코 헥사 콜로니 승강장 ↔ 솔빛산 정상 승강장 · 약 980m · 두 줄 위를 오르내린다');
      return true;
    }
    if(typeof choice==='number'&&choice>=100){
      const k=choice-100;
      controls(busTitle(k),[['탑승',()=>boardBus(k,cam)],['닫기',()=>panel.style.display='none']],busNote(k));
      return true;
    }
    const direct=typeof choice==='number';
    const options=direct?[['탑승',()=>board(choice,cam)]]:
      choice.ids.map(i=>[(i<2?(i?'하행':'상행'):(i-1)+'호차')+' 탑승',()=>board(i,cam)]);
    options.push(['닫기',()=>panel.style.display='none']);
    controls(direct?labels[choice]:choice.name,options);
    return true;
  }
  function commuter(parent,i){
    const cars=[];
    for(let j=0;j<3;j++){
      const car=coach(i,j);
      parent.add(car);car.scale.set(.83,.88,.85);
      car.position.x=(1-j)*8.3;car.rotation.y=Math.PI/2;cars.push(car);
    }
    express.push(cars);
  }
  function point(d,offset){
    const u=wrap(d)/L,p=line.getPointAt(u),t=line.getTangentAt(u);
    return [p.x-t.z*offset,p.z+t.x*offset,Math.atan2(t.x,t.z)];
  }
  function station(d,i){
    const [x,z,a]=point(d,0), g=group(M.far,x,H,z,a);
    for(const s of [-1,1]){
      box(g,5,1,42,ivory,s*7,.1,0);
      box(g,.32,.07,41,0xffb531,s*4.9,.64,0);
      for(let j=-2;j<=2;j++){
        box(g,.32,5,.32,ink,s*8.7,3,j*9);
        box(g,4.9,.22,.22,ink,s*7,5.2,j*9);
        box(g,.76,.57,3,0xb67d49,s*7,.94,j*9);
        box(g,1,H,1,ink,s*7,-H/2,j*9);
      }
      M.rbox(g,5.8,.56,42,.26,colors[i],s*7,5.55,0);
      const board=group(g,s*8.4,3,0,-s*Math.PI/2);
      M.textPlane(board,[names[i]],7,0,0,0,{color:'#fff',bg:'#123248',px:88});
      // Glazed lift tower down to the entrance.
      M.rbox(g,4,H+5,5,.4,ink,s*11,(5-H)/2,0);
      box(g,4.2,H+4,4,0x59aec0,s*11,(4-H)/2,0);
      box(g,4.6,.4,5.6,ivory,s*11,5,0);
      box(g,1.8,3,4.3,ink,s*11,1.5-H,0);
    }
    platforms.push({g,w:13,h:9,l:21,name:names[i],ids:[0,1]});
    box(g,26,.55,4,ivory,0,6,0);
    M.textPlane(g,[names[i]],10,0,7.8,2.1,{color:'#fff',bg:'#163452',px:96});
  }
  function coach(i,j){
    const g=group(M.actors,0,0,0,0),c=colors[i];
    M.rbox(g,3.36,.91,9,.36,ivory,0,.95,0);
    M.rbox(g,3.36,.49,9,.22,c,0,3.52,0);
    box(g,3.16,.16,8.8,ink,0,1.41,0);
    for(const s of [-1,1]){
      box(g,.1,.22,8.85,c,s*1.65,1.14,0);
      for(let k=-2;k<=2;k++)box(g,.14,2,.14,ink,s*1.56,2.38,k*2.15);
      for(const z of [-3,3])M.cyl(g,.45,.45,2.8,ink,0,.51,z,{rz:Math.PI/2});
      if(j)for(let k=-1;k<=1;k++)box(g,.73,.63,1.68,c,s*1.1,1.78,k*2.55);
    }
    box(g,3.1,1.9,.12,ink,0,2.4,-4.32);
    if(!j){
      for(const s of [-1,1])M.sph(g,.18,0xffea87,s*1.12,1,4.47);
      box(g,3,.4,.76,ink,0,1.68,3.93);
      for(let k=-3;k<=3;k++)box(g,.22,.04,.19,k%2?0x48efff:0xffae34,k*.32,1.9,3.83);
    }
    // Door frames, maintenance hatches, light strips and a continuous underframe.
    const alloy=0x9eafba,brass=0xf6b650;
    box(g,2.65,.38,8.9,ink,0,.51,0);
    box(g,2.21,.24,3.3,alloy,0,3.84,-.8);
    for(let k=-4;k<=4;k++)box(g,1.79,.055,.085,ink,0,3.98,k*.29-.8);
    for(const s of [-1,1]){
      box(g,.15,1.22,8.6,ivory,s*1.57,1.3,0);
      box(g,.14,.18,8.72,c,s*1.64,1.56,0);
      box(g,.16,.13,8.73,ink,s*1.55,1.94,0);
      box(g,.17,.19,8.76,ink,s*1.55,3.17,0);
      box(g,.19,.04,8,0xfff1c3,s*.98,3.24,0);
      box(g,.09,.035,8.4,brass,s*1.23,1.5,0);
      for(let k=-1;k<=1;k++)box(g,.026,.03,8.28,0x38546b,k*.54,1.497,0);
      for(const z of [-3.4,-2.56,2.56,3.4]){
        M.cyl(g,.42,.42,.28,ink,s*1.29,.48,z,{rz:Math.PI/2,seg:12});
        M.cyl(g,.22,.22,.08,alloy,s*1.46,.48,z,{rz:Math.PI/2,seg:10});
      }
      for(let k=0;k<2;k++){
        const z=-3.74+k;
        box(g,.11,2.53,.96,c,s*1.66,1.95,z);
        box(g,.15,1.12,.72,ink,s*1.66,2.51,z);
        box(g,.17,.92,.55,0x548ea6,s*1.66,2.51,z);
      }
      if(j)for(let k=0;k<3;k++){
        box(g,.16,1.14,1.54,0x385275,s*1.39,2.16,k*2.05-1.22);
        box(g,.35,.2,1.4,ivory,s*1.28,2.74,k*2.05-1.22);
      }
    }
    box(g,1.97,.42,.68,ink,0,.83,-4.49);
    if(!j){
      box(g,3.1,.14,.16,ink,0,3.14,4.27);
      for(let s of [-1,1]){
        box(g,.14,1.37,.18,ivory,s*1.44,2.51,4.28,{rx:-.11});
        box(g,.72,.11,.2,brass,s*.81,3.12,4.4);
        box(g,.07,.81,.08,alloy,s*1.25,1.84,3.33);
        box(g,.17,.09,.44,ink,s*1.25,2.26,3.26);
      }
      // Canted instrument cluster, facing the observer.
      box(g,1.32,.68,.15,ink,-.69,1.99,3.72,{rx:.18});
      box(g,.57,.36,.08,0x0b6778,-.97,2,3.61,{rx:.18});
      for(let k=0;k<6;k++)box(g,.042,.06+k*.033,.025,0x5bffff,-1.18+k*.08,1.93+k*.016,3.55);
      M.cyl(g,.246,.246,.095,alloy,-.36,2,3.61,{rx:Math.PI/2});
      M.cyl(g,.199,.199,.11,ink,-.36,2,3.58,{rx:Math.PI/2});
      for(let k=-3;k<=3;k++)box(g,.022,.055,.015,ivory,-.36+.16*Math.sin(k*.64),2+.16*Math.cos(k*.64),3.51,{rz:-k*.64});
      box(g,.023,.17,.018,brass,-.41,2.06,3.49,{rz:.73});
    }
    M.bakeRig(g,[]);
    // v5.7.2 — 빠른 순환열차도 태양 그림자 지도에서 빼고(잔상 0) 차체에 딸린 바닥 그림자로 대신한다.
    M.noShadowCast(g);
    M.blobShadow(g, 4.2, 10.4, .02);
    if(!j){
      // Same rig as a resident. Keep it local to the cab, outside the simulation.
      const seat=group(g,.68,1.49,2.98,0);
      const data={id:-(4+i*4),color:[132,178,201],accent:[255,203,119],
        yaw:Math.PI,driving:true,state:{id:0,color:[130,234,255]}};
      const driver=new window.PetRig.Robot(data,seat);
      driver.tint(data);
      driver.paint(data);
      driver.label.visible=driver.bubble.visible=driver.ring.visible=false;
      M.bakeRig(driver.group,[driver.pupils,driver.tips,driver.wheels,driver.ring,driver.shadow,driver.label]);
      M.noShadowCast(driver.group);
      drivers.push(driver);
    }
    return g;
  }
  // ══════════════════════════════════════════════════════════════════════════
  // v5.9.10 🚉 초대형 「금융허브 중앙역」 — 외곽 순환열차 6번째 역
  //  · 자리: 금융허브 순환도로(890,590 · r135) 북서쪽 가장자리 — 철도가 순환도로에 가장 바짝 붙는
  //    지점(d≈2888.2 · 817.65,460.57 · 도로 중심선까지 13.3m). 순환도로 바깥 띠와 선로 사이에만 앉는다(겹침 0).
  //  · 100m 곡선 유리 배럴 볼트(강철 리브 17 · 꼭대기 26m · 열차 위 여유 12m+) · 양쪽 고가 승강장(유리 난간·스크린도어·캐노피·LED)
  //  · 지상 유리 대합실(높이 7m · 고가 승강장 아래) · 중앙 시계탑(38.5m) · 지붕 간판과 입구 간판 `🚉 금융허브 중앙역`
  //  · 스카이브리지+계단 2(승강장↔승강장) · 유리 엘리베이터 2기(대합실↔승강장) · 북쪽 대계단(지상↔승강장)
  //  · 돌 광장(도로 바깥 가장자리를 따라 z -49~+60) · 버스·택시 정차 베이 · 가로수·벤치·가로등·금융허브 링 분수
  //  기본 굽기(M.far) 로 들어가는 불투명 조각은 허브 마천루와 같은 재질 묶음만 쓴다 — 새 그리기 호출은
  //  간판 글자 2장 + 반투명 유리 지붕 1장뿐이다(발광 LED 는 상가 처마등의 기존 lamp 재질 재사용).
  // ══════════════════════════════════════════════════════════════════════════
  function grandHubStation(d0){
    const p0=point(d0,0), x0=p0[0], z0=p0[1], a0=p0[2], ca=Math.cos(a0), sa=Math.sin(a0);
    const S=group(M.far,x0,H,z0,a0);       // 고가부 — 로컬 y=0 이 선로 윗면(세계 y=9)
    const S0=group(M.far,x0,0,z0,a0);      // 지상부 — 로컬 y=0 이 지면
    // 허브 마천루(buildFinancialHub)·상가 처마등과 **같은 인자** 로 M.mat 캐시를 공유한다(굽기 묶음 그대로).
    const glassA=M.mat(0x8fd3e4,{rough:.35,metal:0,flat:true});
    const glassB=M.mat(0x9cc0ee,{rough:.35,metal:0,flat:true});
    const glassC=M.mat(0xb6e2ee,{rough:.35,metal:0,flat:true});
    const steel=M.mat(0xdfe7ee,{rough:.3,metal:.5,flat:true});
    const gold=M.mat(0xf3c24e,{rough:.6,metal:.3});
    const lamp=M.mat(0xfff0c8,{emissive:0xffca6e,emissiveIntensity:1.2,rough:.4});
    const STONE=0xe9e4d6, IVORY=0xfff4db, NAVY=0x163452, YEL=0xffb531, WOODC=0xb9895c, WOOD2=0xa97745, IRON=0x5b6470;
    const hubCx=890, hubCz=590, RING_OUT=138.6;
    const hx=(hubCx-x0)*ca-(hubCz-z0)*sa, hz=(hubCx-x0)*sa+(hubCz-z0)*ca;   // 허브 중심(역 로컬 ≈148.3, 0)
    const ringX=z=>hx-Math.sqrt(Math.max(0,RING_OUT*RING_OUT-(z-hz)*(z-hz))); // 순환도로 바깥 가장자리 로컬 x
    const theta0=Math.atan2(x0-hubCx,z0-hubCz);
    const polar=(r,phi)=>[hubCx+r*Math.sin(theta0+phi),hubCz+r*Math.cos(theta0+phi)];
    const frameAt=dd=>{const p=point(dd,0);return group(M.far,p[0],H,p[1],p[2]);};
    function arcRibbon(rad,fromZ,toZ,halfW,y,color,rough){
      const f1=Math.asin(fromZ/RING_OUT), f2=Math.asin(toZ/RING_OUT);
      const n=Math.max(2,Math.ceil(Math.abs(toZ-fromZ)/2.5)), pts=[];
      for(let i=0;i<=n;i++) pts.push(polar(rad,f1+(f2-f1)*i/n));
      return M.ribbon(M.far,pts,halfW,y,color,{rough:rough===undefined?.95:rough});
    }

    // ── 1) 100m 유리 배럴 볼트 — 곡선 선로를 따라가는 강철 리브 17개 ──
    const STEP=6.25, HALF=50, RIB=17, SEG=12;
    const U_IN=8.25, U_OUT=-10.60, ARCH_Y=1.0, RISE=16.0;   // 아치 스프링 y=1(세계 10m) · 꼭대기 y=17(세계 26m)
    const UC=(U_IN+U_OUT)/2, HU=(U_IN-U_OUT)/2;
    const arch=[]; for(let k=0;k<=SEG;k++){const th=Math.PI*k/SEG;arch.push([UC+HU*Math.cos(th),ARCH_Y+RISE*Math.sin(th)]);}
    const ribD=i=>d0+(i*STEP-HALF), bayD=b=>d0+(b*STEP-HALF+STEP/2);
    const rib=[];
    for(let i=0;i<RIB;i++){
      const dd=ribD(i), p=point(dd,0), da=p[2]-a0, dx=p[0]-x0, dz=p[1]-z0;
      rib.push({d:dd,lx:dx*ca-dz*sa,lz:dx*sa+dz*ca,da:da});
      const rf=frameAt(dd);
      // 바깥쪽 기둥(지면 → 아치 스프링) — 안쪽 기둥은 가운데 리브(i=8)만 시계탑이 대신 받는다.
      box(rf,.58,10.0,.58,null,U_OUT,-4.0,0,{material:steel});
      box(rf,1.05,.5,1.05,IVORY,U_OUT,-8.75,0);
      box(rf,.88,.44,.88,null,U_OUT,1.0,0,{material:steel});
      if(i!==8){
        box(rf,.58,10.0,.58,null,U_IN,-4.0,0,{material:steel});
        box(rf,1.05,.5,1.05,IVORY,U_IN,-8.75,0);
        box(rf,.88,.44,.88,null,U_IN,1.0,0,{material:steel});
      }
      for(let k=0;k<SEG;k++){
        const a=arch[k], b=arch[k+1], du=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(du,dy);
        box(rf,len+.06,.44,.54,null,(a[0]+b[0])/2,(a[1]+b[1])/2,0,{rz:Math.atan2(dy,du),material:steel});
      }
    }
    const ribNode=(i,k)=>{const r=rib[i],u=arch[k][0],y=arch[k][1];return [r.lx+u*Math.cos(r.da), y, r.lz-u*Math.sin(r.da)];};
    // 세로 부재(퍼린) — 아치를 따라 17개 리브를 잇는다. 꼭대기(k=6)는 금빛 능선.
    for(let k=0;k<=SEG;k++){
      const th=(k===6||k===0||k===SEG)?.34:.24, mt=(k===6)?gold:steel;
      for(let i=0;i<RIB-1;i++){
        const A=ribNode(i,k), B=ribNode(i+1,k), dx=B[0]-A[0], dz=B[2]-A[2], len=Math.hypot(dx,dz);
        box(S,th,th,len+.1,null,(A[0]+B[0])/2,A[1],(A[2]+B[2])/2,{ry:Math.atan2(dx,dz),material:mt});
      }
    }
    // 반투명 유리 지붕 1장(정점 색 교차 무늬) — 굽지 않고 그대로 한 메시로.
    (function roofGlass(){
      const pos=[], col=[], c1=new T.Color(0x74bfdc), c2=new T.Color(0xa4d8ec);
      for(let b=0;b<RIB-1;b++){
        const c=(b%2===0)?c1:c2;
        for(let k=0;k<SEG;k++){
          if((b===7||b===8) && (arch[k][0]+arch[k+1][0])/2>6.6) continue;  // 시계탑 자리
          const A=ribNode(b,k), B=ribNode(b+1,k), C=ribNode(b,k+1), D=ribNode(b+1,k+1);
          for(const v of [A,B,C, B,D,C]){pos.push(v[0],v[1]+.06,v[2]);col.push(c.r,c.g,c.b);}
        }
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
      geo.computeVertexNormals();
      const m=new T.Mesh(geo,M.mat(0xffffff,{vertexColors:true,rough:.15,metal:.1,transparent:true,opacity:.48,side:T.DoubleSide}));
      m.castShadow=false; m.receiveShadow=false; m.renderOrder=1; S.add(m);
    })();

    // ── 2) 고가 승강장 16베이 × 양쪽 — 노란 안전선 · 유리 스크린도어 · 난간 · 캐노피 · 따뜻한 LED ──
    for(let b=0;b<RIB-1;b++){
      const pf=frameAt(bayD(b));
      for(const s of [1,-1]){
        const tiny=(s>0&&(b===7||b===8));             // 시계탑 자리 — 안쪽 승강장을 6.9m 에서 끊는다
        const pw=tiny?2.5:(s>0?4.2:4.8), pu=tiny?5.65:(s>0?6.5:-6.8);
        const inner=Math.abs(pu)-pw/2, outer=Math.abs(pu)+pw/2;
        box(pf,pw,1.0,6.34,IVORY,pu,.1,0);                                   // 승강장 바닥(윗면 세계 9.6m)
        box(pf,.34,.07,6.26,YEL,s*(inner+.24),.64,0);                        // 노란 안전선
        box(pf,.08,.075,6.26,0xf7f3e8,s*(inner+.56),.638,0);                 // 흰 발끝선
        // 열차 쪽 낮은 유리 난간 + 유리 스크린도어 2짝
        const ui=s*(inner+.12);
        box(pf,.07,1.0,5.86,null,ui,1.12,0,{material:s>0?glassA:glassB});
        box(pf,.12,.1,6.1,null,ui,1.66,0,{material:steel});
        for(const zz of [-2.96,0,2.96]) box(pf,.16,1.18,.16,null,ui,1.2,zz,{material:steel});
        for(const zz of [-1.42,1.42]){
          box(pf,.09,2.14,.9,null,ui,1.68,zz,{material:s>0?glassB:glassA});
          for(const yy of [1.0,2.24]) box(pf,.13,.1,.96,null,ui,yy,zz,{material:steel});
        }
        for(const zz of [-.9,-.48,.48,.9]) box(pf,.12,2.2,.1,null,ui,1.72,zz,{material:steel});
        box(pf,.16,.16,3.95,null,ui,2.84,0,{material:steel});
        // 바깥쪽 유리 난간
        const uo=s*(outer-.1);
        box(pf,.07,1.02,5.86,null,uo,1.14,0,{material:s>0?glassB:glassA});
        box(pf,.12,.1,6.1,null,uo,1.7,0,{material:steel});
        for(const zz of [-2.96,0,2.96]) box(pf,.15,1.2,.15,null,uo,1.2,zz,{material:steel});
        // 가벼운 유리 승강장 캐노피(시계탑·스카이브리지 자리는 비움)
        if(b!==7&&b!==8&&b<=11){
          const au=s*(s>0?6.45:6.8), aw=s>0?2.9:3.15, upost=s*(s>0?7.84:8.2);
          box(pf,aw,.14,6.36,null,au,4.6,0,{material:b%2?glassB:glassC});
          box(pf,.16,.3,6.36,null,s*(s>0?7.95:8.35),4.48,0,{material:steel});
          for(const zz of [-3.0,3.0]) box(pf,.16,3.86,.16,null,upost,2.53,zz,{material:steel});
          box(pf,.085,.085,6.0,null,au-.1*s,4.49,0,{material:lamp});
        }
        box(pf,.07,.07,6.2,null,s*(inner+.08),.48,0,{material:lamp});         // 승강장 가장자리 밑 LED
      }
    }
    // 승강장 탑승(클릭) 영역 — 역 전체를 넉넉히 덮는다.
    platforms.push({g:S,w:10.2,h:30,l:51,name:names[4],ids:[0,1]});

    // ── 3) 지상 유리 대합실 — 고가 승강장 아래(높이 7m) · 순환도로와 선로 사이 띠 ──
    const HX0=4.95, HZ=26;
    box(S0,4.2,.28,52.3,STONE,6.95,.14,0);                                    // 바닥
    box(S0,.14,6.3,51.9,null,8.96,3.45,0,{material:glassA});                 // 허브 쪽 통유리
    box(S0,.14,6.3,51.9,null,4.94,3.45,0,{material:glassB});                 // 선로 쪽 유리
    for(const zz of [-HZ,HZ]) box(S0,4.0,6.3,.14,null,6.95,3.45,zz,{material:glassB});
    box(S0,4.5,.42,52.6,IVORY,6.95,6.8,0);                                    // 지붕(윗면 7.01m)
    for(const xx of [8.99,4.91]) box(S0,.16,.52,52.8,null,xx,6.78,0,{material:gold});
    for(let zz=-24;zz<=24;zz+=4){
      box(S0,.26,6.3,.26,null,9.0,3.45,zz,{material:steel});
      box(S0,.24,6.3,.24,null,4.9,3.45,zz,{material:steel});
    }
    for(const yy of [1.2,5.62]){
      box(S0,.22,.24,52.1,null,9.0,yy,0,{material:steel});
      box(S0,.2,.22,52.1,null,4.9,yy,0,{material:steel});
    }
    for(const zz of [-14,14]){                                               // 출입구 2곳(금빛 문틀)
      box(S0,.2,.32,3.0,null,9.05,3.86,zz,{material:gold});
      for(const s2 of [-1,1]) box(S0,.2,3.3,.26,null,9.05,1.96,zz+s2*1.36,{material:gold});
      box(S0,.08,2.9,2.1,NAVY,9.08,1.85,zz);
      box(S0,.06,2.4,1.7,null,9.12,1.72,zz,{material:glassA});
    }
    for(const xx of [6.0,7.9]) box(S0,.12,.09,48,null,xx,6.34,0,{material:lamp});  // 천장 간접등
    // 유리 엘리베이터 코어 2기(대합실 ↔ 승강장) — z=±16
    for(const zz of [-16,16]){
      box(S0,2.0,9.6,2.35,null,6.3,4.8,zz,{material:glassC});
      for(const sx of [-1,1]) for(const sz of [-1,1]) box(S0,.24,9.62,.24,null,6.3+sx*.95,4.8,zz+sz*1.1,{material:steel});
      for(const yy of [2.4,4.8,7.2,9.3]) box(S0,2.16,.2,2.5,null,6.3,yy,zz,{material:steel});
      box(S,2.15,2.3,2.5,null,6.3,1.75,zz,{material:glassA});                // 승강장 헤드하우스
      for(const sx of [-1,1]) for(const sz of [-1,1]) box(S,.2,2.34,.2,null,6.3+sx*1.02,1.75,zz+sz*1.18,{material:steel});
      box(S,2.45,.2,2.8,null,6.3,3.0,zz,{material:steel});
      box(S,.1,.1,1.9,null,6.3,2.92,zz,{material:lamp});
    }

    // ── 4) 중앙 시계탑 — 38.5m · 금융허브 마천루를 마주보는 얼굴(허브 쪽 +X) ──
    const TX=8.05, TY0=7.4, TY1=26.2, CY=28.62;
    box(S0,2.5,7.4,2.85,IVORY,TX,3.7,0);                                     // 기단(0~7.4m)
    box(S0,2.6,.34,2.95,null,TX,7.28,0,{material:gold});
    box(S0,.1,5.4,1.8,null,9.31,3.25,0,{material:glassB});
    box(S0,.08,3.2,1.25,NAVY,9.35,1.8,0);
    for(const zz of [-1.02,1.02]) box(S0,.16,5.6,.22,null,9.34,3.2,zz,{material:gold});
    box(S0,.16,.3,2.3,null,9.34,6.02,0,{material:gold});
    box(S0,.34,.22,3.1,STONE,9.33,.11,0);
    box(S0,2.1,TY1-TY0,2.4,null,TX,(TY0+TY1)/2,0,{material:glassA});         // 유리 몸통 7.4~26.2m
    for(const sx of [-1,1]) for(const sz of [-1,1]) box(S0,.28,TY1-TY0+.1,.28,IVORY,TX+sx*1.03,(TY0+TY1)/2,sz*1.17);
    for(const yy of [10.4,13.7,17.0,20.3,23.6]) box(S0,2.24,.26,2.56,IVORY,TX,yy,0);
    box(S0,.1,TY1-TY0-1.0,.26,null,9.13,(TY0+TY1)/2,0,{material:gold});
    box(S0,2.78,4.6,3.06,IVORY,TX,28.5,0);                                   // 시계층 26.2~30.8m
    for(const yy of [26.36,30.64]) box(S0,2.96,.3,3.24,null,TX,yy,0,{material:gold});
    box(S0,3.02,.2,3.3,NAVY,TX,30.88,0);
    // 4면 시계 — 금빛 테 + 흰 원판 + 바늘
    for(const sgn of [1,-1]){
      const fx=TX+sgn*1.40, fz=sgn*1.54;
      M.cyl(S0,1.03,1.03,.1,null,fx,CY,0,{seg:24,rz:Math.PI/2,material:gold});
      M.cyl(S0,.89,.89,.12,0xf8f6ea,fx+sgn*.05,CY,0,{seg:24,rz:Math.PI/2});
      const hx1=fx+sgn*.13;
      box(S0,.05,.66,.09,NAVY,hx1,28.92,0);
      box(S0,.05,.09,.48,NAVY,hx1,28.62,-.18);
      M.sph(S0,.1,NAVY,hx1,28.62,0,{wseg:6,hseg:5});
      M.cyl(S0,1.03,1.03,.1,null,TX,CY,fz,{seg:24,rx:Math.PI/2,material:gold});
      M.cyl(S0,.89,.89,.12,0xf8f6ea,TX,CY,fz+sgn*.05,{seg:24,rx:Math.PI/2});
      const hz1=fz+sgn*.13;
      box(S0,.09,.66,.05,NAVY,TX,28.92,hz1);
      box(S0,.48,.09,.05,NAVY,TX-.18,28.62,hz1);
      M.sph(S0,.1,NAVY,TX,28.62,hz1,{wseg:6,hseg:5});
    }
    // 청록 첨탑 + 금빛 기둥·구
    const spireMat=M.mat(0x3f8198,{rough:.34,metal:.5,flat:true});
    const spire=new T.Mesh(new T.ConeGeometry(1.95,5.6,8),spireMat);
    spire.position.set(TX,33.7,0); spire.castShadow=true; spire.receiveShadow=true; S0.add(spire);
    M.cyl(S0,.12,.22,1.9,null,TX,37.1,0,{seg:8,material:gold});
    M.sph(S0,.38,null,TX,38.15,0,{wseg:10,hseg:8,material:gold});

    // ── 5) 간판 — 지붕 위 대형 + 입구 (둘 다 `🚉 금융허브 중앙역`) ──
    box(S,.36,4.7,19.6,NAVY,6.02,15.2,-13.0);
    for(const zz of [-21.5,-13,-4.5]) box(S,.26,1.95,.26,null,6.02,11.98,zz,{material:steel});
    M.textPlane(S,['🚉 금융허브 중앙역'],18,6.22,15.2,-13.0,{color:'#fff',bg:'#123248',px:96,ry:Math.PI/2});
    box(S0,.2,2.15,8.7,NAVY,9.34,6.38,0);
    M.textPlane(S0,['🚉 금융허브 중앙역'],7.8,9.46,6.38,0,{color:'#fff',bg:'#123248',px:96,ry:Math.PI/2});

    // ── 6) 돌 광장(순환도로 바깥 가장자리를 따라) · 연석 · 버스·택시 정차 베이 ──
    (function plaza(){
      const pos=[], idx=[], zs=[];
      for(let z=-49;z<=60.01;z+=1.5) zs.push(z);
      for(const z of zs){
        pos.push(HX0-.05,.06,z);
        pos.push(Math.max(HX0+.4,ringX(z)-.35),.06,z);
      }
      for(let j=0;j<zs.length-1;j++){
        const a=2*j,b=2*j+1,c=2*(j+1),d=2*(j+1)+1;
        idx.push(a,c,b, b,c,d);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m=new T.Mesh(geo,M.mat(0xe9e4d6,{rough:.95}));
      m.castShadow=true; m.receiveShadow=true; S0.add(m);
    })();
    arcRibbon(138.78,-49,28,.19,.075,0xf4f1e6,.9);        // 순환도로 바깥 연석(정차 베이 자리는 끊는다)
    arcRibbon(138.78,52,60,.19,.075,0xf4f1e6,.9);
    arcRibbon(140.48,28.5,52.5,1.72,.085,0x5d6b78,.9);    // 🚌 버스·택시 정차 베이(길이 24m · 폭 3.4m)
    arcRibbon(138.82,28.5,52.5,.085,.095,0xf4f2e8,.85);
    arcRibbon(142.14,28.5,52.5,.085,.095,0xf4f2e8,.85);
    arcRibbon(140.48,28.5,52.5,.07,.095,0xf5c93f,.85);

    // ── 7) 금융허브 링 분수(남쪽 광장) · 정차장 쉼터 · 가로수 · 벤치 · 가로등 ──
    (function fountain(){
      const fx=8.5, fz=-33.0;
      M.cyl(S0,2.3,2.55,.36,0xdcd6c6,fx,.18,fz,{seg:24});
      M.cyl(S0,1.92,1.92,.16,null,fx,.43,fz,{seg:24,material:M.mat(0x6fc9e8,{rough:.15,metal:.1})});
      const ring=new T.Mesh(new T.TorusGeometry(1.99,.16,6,30),gold);
      ring.rotation.x=Math.PI/2; ring.position.set(fx,.55,fz); ring.castShadow=false; S0.add(ring);
      const glow=new T.Mesh(new T.TorusGeometry(1.32,.07,5,28),lamp);
      glow.rotation.x=Math.PI/2; glow.position.set(fx,.68,fz); glow.castShadow=false; S0.add(glow);
      M.cyl(S0,.5,.72,.72,0xe6e0d0,fx,.72,fz,{seg:12});
      M.cyl(S0,.17,.44,2.2,null,fx,2.0,fz,{seg:10,material:glassA});
      M.sph(S0,.36,null,fx,3.25,fz,{wseg:8,hseg:6,material:gold});
    })();
    function bench(g,x,z,ry){
      const b=group(g,x,0,z,ry);
      box(b,1.9,.14,.55,WOODC,0,.55,0);
      box(b,1.86,.5,.12,WOOD2,0,.9,-.28,{rx:-.16});
      for(const sx of [-.78,.78]){ box(b,.14,.52,.52,IRON,sx,.26,0); box(b,.1,.58,.1,IRON,sx,.9,-.32,{rx:-.16}); }
    }
    function treeSmall(x,z,sc){
      M.cyl(S0,.2*sc,.28*sc,2.4*sc,0x8a6a48,x,1.2*sc,z,{seg:6});
      M.sph(S0,1.45*sc,0x5fae5a,x,3.3*sc,z,{wseg:8,hseg:6});
      M.sph(S0,1.0*sc,0x4f9c52,x+.6*sc,2.8*sc,z+.3*sc,{wseg:7,hseg:5});
      M.sph(S0,.85*sc,0x5fae5a,x-.5*sc,3.0*sc,z-.4*sc,{wseg:7,hseg:5});
    }
    bench(S0,ringX(-8)-1.1,-8,Math.PI/2);
    bench(S0,ringX(-20)-1.1,-20,Math.PI/2);
    bench(S0,ringX(-41)-1.2,-41,Math.PI/2);
    bench(S0,8.6,35.2,Math.PI/2);
    function lampPost(x,z){
      M.cyl(S0,.08,.13,3.6,0x4d5864,x,1.8,z,{seg:7});
      box(S0,.42,.36,.42,null,x,3.75,z,{material:lamp});
      box(S0,.54,.09,.54,0x4d5864,x,3.98,z);
    }
    lampPost(ringX(-16)-1.0,-16); lampPost(ringX(-28)-1.0,-28); lampPost(ringX(-46)-1.0,-46);
    lampPost(9.2,35.0); lampPost(9.9,47.2); lampPost(7.6,56.0);
    treeSmall(11.8,-38.6,1.0); treeSmall(14.0,-44.6,1.05); treeSmall(16.2,-48.6,.95);
    treeSmall(8.2,33.0,.92); treeSmall(11.2,45.8,.98); treeSmall(13.4,53.4,.95);
    // 🚌 버스·택시 정차장 쉼터(z=+40 · 정차 베이 바로 옆)
    (function shelter(){
      const sx=9.7, sz=40;
      box(S0,2.8,.16,5.2,null,sx,2.82,sz,{material:glassB});
      box(S0,.16,.24,5.24,null,sx,2.68,sz,{material:steel});
      for(const cx of [-1.3,1.3]) for(const cz of [-2.45,2.45]) box(S0,.16,2.72,.16,null,sx+cx,1.36,sz+cz,{material:steel});
      box(S0,.5,.12,3.7,WOODC,sx+.75,.56,sz);
      for(const cz of [-1.5,1.5]) box(S0,.14,.46,.14,IRON,sx+.75,.26,sz+cz);
      box(S0,.12,1.9,.12,null,sx-1.3,.95,sz-2.6,{material:steel});
      box(S0,.06,.85,1.1,0x1f6fb0,sx-1.3,2.1,sz-2.6);
      box(S0,.07,.2,.8,0xffffff,sx-1.27,2.1,sz-2.6);
      box(S0,.1,.05,.6,null,sx+.3,2.72,sz,{material:lamp});
    })();

    // ── 8) 북쪽 대계단 — 지상 광장 ↔ 고가 승강장 끝 ──
    const pe=point(d0+HALF,0), ex=(pe[0]-x0)*ca-(pe[1]-z0)*sa, ez=(pe[0]-x0)*sa+(pe[1]-z0)*ca;
    const gx=ex+6.5, gz=ez, NSTEP=16, RISE_S=0.6, TREAD=.875;
    for(let j=0;j<NSTEP;j++){
      const top=9.6-RISE_S*(j+1), zc=gz+.46+TREAD*j;
      box(S0,3.2,top,.92,j%2?STONE:0xe3ddcd,gx,top/2,zc);
    }
    {
      const rxL=Math.atan2(9.0,14.0), zmid=gz+7.0;
      for(const sx of [-1,1]){
        box(S0,.07,.9,16.5,null,gx+sx*1.55,5.68,zmid,{rx:rxL,material:glassA});
        box(S0,.11,.1,16.75,null,gx+sx*1.55,6.2,zmid,{rx:rxL,material:steel});
        box(S0,.22,1.45,.22,null,gx+sx*1.55,.725,gz+14.0,{material:steel});
        box(S0,.25,.1,.25,null,gx+sx*1.55,1.5,gz+14.0,{material:lamp});
        box(S0,.22,1.45,.22,null,gx+sx*1.55,10.3,gz+.1,{material:steel});
      }
    }

    // ── 9) 스카이브리지 — 선로 위 15m 높이로 두 승강장을 잇고, 양쪽 계단으로 내려온다(z=+30) ──
    {
      const BZ=30, BXc=-.25, BW=14.5;
      box(S,BW,.26,2.9,STONE,BXc,5.30,BZ);
      for(const sz of [-1.42,1.42]){
        box(S,BW,1.85,.07,null,BXc,6.5,BZ+sz,{material:glassA});
        box(S,BW+.1,.13,.15,null,BXc,7.48,BZ+sz,{material:steel});
        box(S,BW+.1,.14,.16,null,BXc,5.55,BZ+sz,{material:steel});
      }
      box(S,BW+.8,.14,3.5,null,BXc,7.64,BZ,{material:glassB});
      for(const xx of [-7.35,-4.5,-1.65,1.2,4.05,6.9]) for(const sz of [-1.42,1.42])
        box(S,.14,2.18,.14,null,xx,6.55,BZ+sz,{material:steel});
      box(S,BW-.4,.07,.07,null,BXc,7.53,BZ,{material:lamp});
      for(const u of [6.0,-6.2]){
        for(let k=0;k<12;k++){
          const top=5.03-0.4*k, zc=31.91+.9*k;
          box(S,1.8,top-.6,.92,k%2?STONE:0xe3ddcd,u,(top+.6)/2,zc);
        }
        const rxS=Math.atan2(4.4,10.8), zc=36.85;
        for(const du of [-.92,.92]){
          box(S,.07,.9,11.6,null,u+du,3.42,zc,{rx:rxS,material:glassA});
          box(S,.1,.09,11.8,null,u+du,3.9,zc,{rx:rxS,material:steel});
          box(S,.18,1.2,.18,null,u+du,5.95,31.52,{material:steel});
          box(S,.18,1.2,.18,null,u+du,1.2,42.2,{material:steel});
          box(S,.16,.12,.16,null,u+du,1.86,42.2,{material:lamp});
        }
      }
    }

    // ── 10) 바깥쪽(선로 서북쪽) 돌 앞마당 — 고가 승강장·아치 바깥 기둥 아래까지 깔린 곡선 띠 ──
    {
      const pts=[];
      for(let dd=d0-51; dd<=d0+51; dd+=2) { const p=point(dd,8.5); pts.push([p[0],p[1]]); }
      M.ribbon(M.far,pts,3.55,.055,0xe4dece,{rough:.95});
    }
  }
  const dwell=9, speed=19, period=L/speed+stops.length*dwell;
  function position(i,t){
    const n=stops.length;
    let sec=t%period;
    for(let k=0;k<n;k++){
      const a=stops[(i?n-k:k)%n], b=stops[(i?n-1-k:k+1)%n];
      const delta=wrap((b-a)*(i?-1:1)),run=delta/speed;
      if(sec<dwell)return a;
      sec-=dwell;
      if(sec<run){
        // Trapezoid speed profile, three seconds of acceleration and braking.
        const r=Math.min(sec,run-sec),x=(r<3?r*r/6:r-1.5)/(run-3);
        return a+(i?-1:1)*delta*(sec<run/2?x:1-x);
      }
      sec-=run;
    }
    return 0;
  }
  M.loop={
    pick,commuter,
    // v5.9.14 — 🚌 고가 철도 상판 밑면·옆판: 위쪽 상판 리본(M.ribbon)은 +Y 법선 한 면뿐이라 버스 1인칭에서
    //  아래→위로 올려다보면 뒷면 컬링으로 상판이 뚫려 보였다(2026-12-29 실기기 제보 "버스에 탔을 때 상판이 안 보입니다").
    //  두께 thick 의 닫힌 상자로 밑면(아래를 향한 면)과 양옆 옆판을 세운다 — 겉면이 모두 앞면(FrontSide)이라 굽기(vertexColors)에도 그대로 산다.
    deckUnder(points,halfW,yTop,thick,color){
      const n=points.length,pos=[],idx=[],nx=new Float32Array(n),nz=new Float32Array(n);
      const yLo=yTop-thick;let i,j;
      for(i=0;i<n;i++){
        const p=points[i],prev=points[(i-1+n)%n],next=points[(i+1)%n];
        const dx=next[0]-prev[0],dz=next[1]-prev[1],d=Math.hypot(dx,dz)||1;
        nx[i]=-dz/d;nz[i]=dx/d;
      }
      // 밑면 (아래를 향함) — 상판 리본과 반대 감기
      for(i=0;i<n;i++){
        pos.push(points[i][0]+nx[i]*halfW,yLo,points[i][1]+nz[i]*halfW);
        pos.push(points[i][0]-nx[i]*halfW,yLo,points[i][1]-nz[i]*halfW);
      }
      for(i=0;i<n;i++){
        j=(i+1)%n;const a=2*i,b=2*i+1,a2=2*j,b2=2*j+1;
        idx.push(a,b,a2,a2,b,b2);
      }
      // 옆판 2장 — +n 쪽(바깥 법선 +n) · −n 쪽(바깥 법선 −n)
      const baseP=pos.length/3;
      for(i=0;i<n;i++){
        pos.push(points[i][0]+nx[i]*halfW,yTop,points[i][1]+nz[i]*halfW);
        pos.push(points[i][0]+nx[i]*halfW,yLo,points[i][1]+nz[i]*halfW);
      }
      const baseM=pos.length/3;
      for(i=0;i<n;i++){
        pos.push(points[i][0]-nx[i]*halfW,yTop,points[i][1]-nz[i]*halfW);
        pos.push(points[i][0]-nx[i]*halfW,yLo,points[i][1]-nz[i]*halfW);
      }
      for(i=0;i<n;i++){
        j=(i+1)%n;
        const h1=baseP+2*i,l1=h1+1,h1n=baseP+2*j,l1n=h1n+1;
        idx.push(h1,l1,h1n,h1n,l1,l1n);
        const h2=baseM+2*i,l2=h2+1,h2n=baseM+2*j,l2n=h2n+1;
        idx.push(h2,h2n,l2,h2n,l2n,l2);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      geo.setIndex(idx);geo.computeVertexNormals();
      const m=new T.Mesh(geo,M.mat(color,{rough:.97}));
      m.receiveShadow=true;m.castShadow=false;M.far.add(m);
      return m;
    },
    // v5.8.1 — 바깥 언덕 배치가 선로와의 거리를 재도록 선로 중심선을 고르게 표본 낸다.
    pathSamples(n){const o=[],m=n||600;for(let i=0;i<m;i++){const p=line.getPointAt(i/m);o.push([p.x,p.z]);}return o;},
    terminal(g,name){platforms.push({g,name,w:16,h:10,l:8,ids:[2,3]});},
    build(){
      if(M.tour)M.tour.build();
      const samples=Array.from({length:1152},(_,i)=>L*i/1152);
      function strip(off,w,h,c){
        M.ribbon(M.far,samples.map(d=>point(d,off)),w,H+h,c,{closed:true});
      }
      strip(0,4.6,0,0x677787);
      // v5.9.14 — 🚌 상판 밑면·옆판(두께 0.45m 닫힌 상자): 버스 1인칭에서 올려다봐도 뚫리지 않는다
      M.loop.deckUnder(samples.map(d=>point(d,0)),4.6,H,0.45,0x4e5b68);
      for(let s of [-1,1]){
        strip(4.45*s,.17,.08,ivory);
        strip(s*2.25,1.48,.04,0x394558);
        for(let r of [-1,1])strip(2.25*s+r*.98,.11,.12,0xdce0de);
      }
      for(let d=0;d<L;d+=23){
        const [x,z,a]=point(d,0),g=group(M.far,x,0,z,a);
        if(M.tour && M.inWater(x,z,6))continue;
        // v5.9.8 — 허브 연결 도로 · 허브 순환도로 · 마을 입구 거리 위에는 교각을 세우지 않는다(높이 9m 고가 다리로 넘어간다).
        if(M.pierClear && !M.pierClear(x,z,2))continue;
        box(g,2,H,1.8,0xc2c6bf,0,H/2,0);
        box(g,9,.8,2.2,ink,0,H-.45,0);
      }
      // v5.9.10 — 6곳 중 5번째(인덱스 4) 금융허브 중앙역만 초대형 역사, 나머지는 기존 작은 정거장 그대로.
      stops.forEach((d,i)=>{ if(i===4) grandHubStation(d); else station(d,i); });
      for(let i=0;i<2;i++)trains.push([0,1,2].map(j=>coach(i,j)));
      this.tick(0);
    },
    tick(dt){
      // v5.12.0 — 함께 있는 사람들이 같은 자리의 열차·유람선을 보도록 마을 시계에 맞춘다
      const gap=M.sharedClock===undefined?0:M.sharedClock-time;
      time+=Math.abs(gap)>3?gap:dt+gap*Math.min(1,dt);
      if(M.tour)M.tour.tick(time);
      for(const driver of drivers)driver.update(dt,time*1000,false,false);
      trains.forEach((cars,i)=>{
        const d=position(i,time);
        cars.forEach((g,j)=>{
          const [x,z,a]=point(d+(i?1:-1)*j*9.55,i?-2.25:2.25);
          g.position.set(x,H+.06,z);g.rotation.y=a+i*Math.PI;
        });
      });
    },
    select(name,cam){
      if(panel)panel.style.display='none';
      // v5.9.14 — 🌍 궤도 비행(지구 한 바퀴): 발사대 → 400km 궤도 → 한 바퀴 → 발사대
      if(name==='earthOrbit'||name==='orbit'||name==='earthLap'){
        ride=-1;busRide=-1;gondolaRide=-1;planeRide=-1;rocketRide=-1;
        boardOrbit(cam); return true;
      }
      // v5.9.15 — 🚁 관광 헬기: 금융허브 H 헬리패드에서 출발하는 순환 비행에 탑승(1인칭 조종석)
      if(name==='heli'||name==='helicopter'||name==='heliRide'){
        ride=-1;busRide=-1;gondolaRide=-1;planeRide=-1;rocketRide=-1;
        boardHeli(-1,cam); return true;
      }
      if(fairRide){ fairRide=''; M.fair.stop(); }
      if(orbitOn()) M.orbit.stop();
      if(heliOn()){ M.heli.stop(); heliRide=-1; }
      ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;yaw=0;pitch=-.11;
      if(name==='cruise'){board(4,cam);return true;}
      if(M.fair&&name.indexOf('fair:')===0){boardFair(name.slice(5),cam);return true;}
      // v5.12.0 — 정류장에서 '타기': 몇 호차인지 골라 탄다
      const which=/^(bus|gond|heli|ship)(\d)$/.exec(name);
      if(which){
        const k=+which[2];
        if(which[1]==='bus')boardBus(k,cam);else if(which[1]==='gond')boardGondola(k,cam);
        else if(which[1]==='heli')boardHeli(k,cam);else{boardRocket(1,cam);shipK=k;}
        return true;
      }
      if(/^port[0-2]$/.test(name)){
        const p=M.tour.ports[+name.slice(-1)].g.position;
        Object.assign(cam,{tx:p.x,tz:p.z,ty:1,dist:53,az:.67,el:.66});return true;
      }
      if(name==='loopUp'||name==='loopDown'){board(+(name==='loopDown'),cam);return true;}
      // v5.9.10 — 기존 loop0~loop4 ID 는 그대로(loop4 = 솔빛산역, stops[5]) · 금융허브 중앙역은 hubStation(stops[4]).
      if(/^loop[0-4]$/.test(name)){
        const at={loop0:0,loop1:1,loop2:2,loop3:3,loop4:5}[name];
        const [x,z,a]=point(stops[at],0);
        Object.assign(cam,{tx:x,tz:z,ty:H+2,dist:75,az:a+.54,el:.47});return true;
      }
      if(name==='hubStation'||name==='loopHub'){
        const [x,z,a]=point(stops[4],0);
        Object.assign(cam,{tx:x+2,tz:z+4,ty:H+9,dist:118,az:a+2.02,el:.43});return true;
      }
      // v5.9.8 — ✈️ 여객기 1인칭 탑승 · 하늘공항 · 달빛 정원 마을 시점
      if(name==='plane0'||name==='plane1'){boardPlane(+(name.slice(-1)),cam);return true;}
      // v5.9.13 — 🗽 금융허브: 센트럴파크·마천루 6동 앞으로 낮춘 남서 시점 — 뒤로 맨해튼 100동 스카이라인이 펼쳐진다.
      if(name==='hub'){Object.assign(cam,{tx:960,tz:500,ty:45,dist:433,az:-0.667,el:.245});return true;}
      if(name==='airport'){Object.assign(cam,{tx:1490,tz:-88,ty:8,dist:290,az:-0.62,el:.58});return true;}
      if(name==='district'){Object.assign(cam,{tx:1200,tz:600,ty:4,dist:235,az:-0.52,el:.58});return true;}
      // v5.9.19 — 🏯 한옥 강변 마을: S자 강굽이 양쪽 유기적 100채 + 굽은 돌길·연꽃 연못 4·높은 아치 나무 다리 2개 조망
      if(name==='hanok'){Object.assign(cam,{tx:1130,tz:930,ty:6,dist:560,az:.28,el:.55});return true;}
      // v5.9.9 — 🚀 스타쉽 3시점 · 🛸 우주 거주지
      if(name==='rocketWatch'||name==='starship'){boardRocket(0,cam);return true;}
      if(name==='rocketRide'||name==='starshipRide'){boardRocket(1,cam);return true;}
      if(name==='spaceHab'||name==='orbitHab'){boardRocket(2,cam);return true;}
      // v5.9.12 — 🛸 우주 마을 바로가기(부드러운 비행은 pet3d.js PetApp.look 의 camGoal — 여기는 즉시 이동 대비)
      // v5.9.17 — 10배 우주 도시(지름 약 640m) 전체가 한눈에 들어오도록 화면 가로 폭에 맞춰 거리를 자동으로 잡는다
      if(name==='spaceVillage'||name==='space'){const H=(M.rocket&&M.rocket.HAB)||[1205,1800,-60];
        const asp=(typeof window!=='undefined'&&window.innerWidth)?window.innerWidth/Math.max(1,window.innerHeight):.8;
        const fitD=Math.max(1150,330/(Math.tan(42*Math.PI/360)*Math.max(.42,asp)));
        Object.assign(cam,{tx:H[0],tz:H[2],ty:H[1]+6,dist:fitD,az:.62,el:.15});return true;}
      // v5.9.9 — 🚀 로켓 마을 시점들
      // v5.9.16 — 🌍 전용 궤도 발사장(전용 발사대·궤도 로켓) 시점
      if(name==='orbitPad'||name==='orbitSite'){Object.assign(cam,{tx:1322,tz:-158,ty:18,dist:132,az:-0.62,el:0.33});return true;}
      if(name==='rocket'){Object.assign(cam,{tx:1186,tz:-45,ty:6,dist:255,az:-0.55,el:.62});return true;}
      if(name==='rocketVillage'){Object.assign(cam,{tx:1128,tz:36,ty:4,dist:215,az:-0.42,el:.56});return true;}
      if(name==='rocketPad'){Object.assign(cam,{tx:1235,tz:-165,ty:18,dist:120,az:-0.6,el:.32});return true;}
      if(name==='rocketGondola'||name==='summitGondola'||name==='gondola'){Object.assign(cam,{tx:560,tz:246,ty:40,dist:1180,az:1.32,el:.40});return true;}
      // v5.8.1 — 옛 직선 운하 자리(평지 4차선 도로와 곤돌라). 예전 이름 rocketDock 의 자리를 그대로 쓴다.
      if(name==='rocketCanal'||name==='rocketDock'){Object.assign(cam,{tx:1000,tz:-104,ty:2,dist:150,az:-0.5,el:.5});return true;}
      return false;
    },
    /** 지금 탄 탈것 — 'train0' 처럼. 구경만 하는 시점(발사대·우주·궤도)은 빈 글자 */
    riding(){
      if(fairOn())return fairRide;
      if(heliOn())return 'heli'+M.heli.which();
      if(ride===4)return 'cruise0';
      if(ride>=0&&ride<2)return 'train'+ride;
      if(busRide>=0)return 'bus'+busRide;
      if(gondolaRide>=0)return 'gond'+gondolaRide;
      if(planeRide>=0)return 'plane'+planeRide;
      if(rocketRide===1)return 'ship'+Math.max(0,shipK);
      return '';
    },
    /** 그 탈것의 좌석이 지금 어디 있는가 {x,y,z,face} */
    seat(id){
      if(M.fair&&M.fair.has(id))return M.fair.seat(id);
      const m=/^(train|cruise|bus|gond|plane|heli|ship)(\d)$/.exec(id||'');if(!m)return null;
      const k=+m[2],on=(g,x,y,z,t)=>{if(!g)return null;g.updateWorldMatrix(true,false);const p=g.localToWorld(new V(x,y,z));return {x:p.x,y:p.y,z:p.z,face:g.rotation.y+(t||0)};};
      if(m[1]==='train')return on(trains[k]&&trains[k][0],.55,1.42,-1.6);
      if(m[1]==='cruise')return on(M.tour&&M.tour.ship,0,1.75,4.5);
      if(m[1]==='bus')return on(busOf(k)&&busOf(k).g,.4,.75,.5,Math.PI/2);
      if(m[1]==='gond')return on(M.rocketGondola&&M.rocketGondola[k],0,-3.6,0);
      if(m[1]==='plane')return on(M.airportPlanes&&M.airportPlanes[k]&&M.airportPlanes[k].g,0,1.6,4);
      if(m[1]==='heli')return on(M.heli&&M.heli.groups()[k],0,.6,-.6);
      const s=M.rocketState&&M.rocketState();if(!s)return null;
      const p=M.rocket.shipPose(M.rocket.rocketTau(s.clk,k),k);return {x:p.x,y:p.y,z:p.z,face:0};
    },
    /** 정류장 {name,x,z,d} · 그 역에 i 방향 열차가 몇 초 뒤 서는가 */
    stations:()=>stops.map((d,i)=>{const p=point(d,0);return {name:names[i],x:p[0],z:p[1],a:p[2],hub:i===4,d};}),
    leave,
    /** from 초 뒤부터 센다 — 승강장에 올라가는 동안 떠나는 열차는 빼려고 */
    trainEta(i,d,from){for(let t=from||0;t<period;t+=1){const q=Math.abs(wrap(position(i,time+t)-d+L/2)-L/2);if(q<.6)return t;}return -1;},
    now:()=>time, trainPeriod:()=>period,
    active:()=>fairOn()||ride>=0||busRide>=0||rocketRide>=0||gondolaRide>=0||planeRide>=0||orbitOn()||heliOn(),
    vehicleGroups:()=>[].concat.apply([], trains.concat(typeof express!=='undefined'?express:[])),
    // v5.9.12 — 🔊 오디오용: 지금 탄 탈것(1인칭 탑승 부스트)과 순환열차 위치(철커덕·차임·제동음 발생원)
    rideInfo:()=>({train:ride,bus:busRide,rocket:rocketRide,gondola:gondolaRide,plane:planeRide,heli:heliOn()?heliRide:-1}),
    trainStates:()=>trains.map(cars=>{const g=cars[0];return {x:g.position.x,y:g.position.y,z:g.position.z};}),
    // v5.7.2 — 버스 실내 탑승은 좌우로 더 넓게(세로 78°) — 대시보드·핸들·양쪽 기둥이 한 화면에 들어온다.
    fov:()=>fairOn()?M.fair.fov():heliOn()&&M.heli&&M.heli.fov?M.heli.fov():(busRide>=0?78:(rocketRide===1?70:(rocketRide===2?66:(planeRide>=0?72:68)))),
    // v5.8.0 — 1인칭 탑승(버스·열차·곤돌라·로켓)은 좌우(dx)·상하(dy) 드래그가 모두 반전이다.
    //  (손가락으로 화면을 직접 잡고 미는 방향대로 둘러본다 — 3인칭 오빗은 pet3d.js 에서 그대로 유지)
    drag(dx,dy){
      if(fairOn()){ M.fair.drag(dx,dy); return; }
      if(heliOn()){ M.heli.drag(dx,dy); return; }   // v5.9.15 — 🚁 헬기 조종석/추격 시선(드래그 반전)
      if(orbitOn()){ M.orbit.drag(dx,dy); return; }   // v5.9.14 — 궤도: 1인칭 시선(반전)·3인칭 궤도 회전
      yaw+=dx*.007;pitch=Math.max(-.54,Math.min(.38,pitch-dy*.004));
    },
    view(camera){
      if(fairOn()){ M.fair.view(camera); return; }
      if(heliOn()){ M.heli.camera(camera); return; }   // v5.9.15 — 🚁 관광 헬기 카메라(조종석·3인칭 추격)
      if(orbitOn()){ M.orbit.camera(camera); return; }   // v5.9.14 — 🌍 궤도 비행 카메라
      // v5.9.8 — ✈️ 여객기 1인칭: 기수 앞·위(앞유리 바로 밖)에서 기체의 방위·피치·뱅크를 그대로 따라 본다.
      if(planeRide>=0 && M.airportPlanes && M.airportPlanes[planeRide]){
        const g=M.airportPlanes[planeRide].g;
        g.updateWorldMatrix(true,false);
        const quad=g.quaternion, up0=new V(0,1,0).applyQuaternion(quad), fwd0=new V(0,0,1).applyQuaternion(quad);
        const qy=new T.Quaternion().setFromAxisAngle(up0,yaw);
        const fwd=fwd0.clone().applyQuaternion(qy), up=up0.clone().applyQuaternion(qy);
        const p=pitch;
        const dir=fwd.multiplyScalar(Math.cos(p)).add(up.clone().multiplyScalar(Math.sin(p)));
        camera.position.copy(g.localToWorld(new V(0,3.55,10.35)));
        camera.up.copy(up);
        camera.lookAt(camera.position.clone().add(dir.multiplyScalar(12)));
        return;
      }
      if(busRide>=0&&busOf(busRide)){
        const g=busOf(busRide).g,a=g.rotation.y+yaw;
        g.updateWorldMatrix(true,false);
        // v5.7.2 — 앞유리 **안쪽** 실내(운전석 뒤 통로) 시점. 앞에는 대시보드·운전대·계기판, 좌우로 A기둥과 창틀, 넘어로 4차선 도로가 보인다.
        camera.position.copy(g.localToWorld(new V(1.75,1.9,-.18)));
        camera.lookAt(camera.position.clone().add(new V(Math.cos(a),Math.tan(pitch),-Math.sin(a))));
        return;
      }
      if(ride===4){
        const ship=M.tour.ship,a=ship.rotation.y+yaw;
        ship.updateWorldMatrix(true,false);
        camera.position.copy(ship.localToWorld(new V(0,5.27,2.12)));
        camera.lookAt(camera.position.clone().add(new V(Math.sin(a),Math.tan(pitch),Math.cos(a))));
        return;
      }
      // v5.9.9 — 🚀 스타쉽 3시점: 0 발사대·캐치 관람 · 1 로켓 1인칭 탑승(상승→도킹) · 2 우주 거주지 전망
      //  모두 좌우(dx)·상하(dy) 드래그 반전으로 둘러본다(손가락으로 화면을 잡고 미는 방향대로).
      if(rocketRide>=0 && M.rocket && M.rocketState){
        const s=M.rocketState(), R=M.rocket;
        if(rocketRide===0){
          // 발사대 남서쪽 관람석 — 패드·메카질라 타워·스타쉽을 함께 올려다본다
          const px=R.LAUNCH[0]-47, py=10, pz=R.LAUNCH[1]+62;
          const w=s.watchShip, b=s.booster;
          const launch=b.phase==='countdown'||b.phase==='ignition'||b.phase==='ascent';
          const tx=launch?R.LAUNCH[0]:b.x;
          const ty=launch?Math.min(118, 26+b.y*.60+w.y*.10):b.y+10;
          const tz=launch?R.LAUNCH[1]:b.z;
          const dx=tx-px, dy=ty-py, dz=tz-pz;
          const a0=Math.atan2(dx,dz)+yaw, d=Math.hypot(dx,dz), p0=Math.atan2(dy,d)+pitch;
          camera.position.set(px,py,pz);
          camera.lookAt(px+Math.sin(a0)*Math.cos(p0)*10, py+Math.sin(p0)*10, pz+Math.cos(a0)*Math.cos(p0)*10);
        }else if(rocketRide===1){
          // 로켓 1인칭 탑승 — 스타쉽 상단을 뒤·위에서 따라가며 시선을 둘러본다
          if(shipK<0)shipK=s.rideK;
          const sh=R.shipPose(R.rocketTau(s.clk,shipK),shipK), cy=sh.y+17, dist=44;
          const el=Math.max(-.5,Math.min(1.15,.30-pitch));
          const az=yaw+Math.PI;
          camera.position.set(sh.x+Math.sin(az)*Math.cos(el)*dist, cy+Math.sin(el)*dist, sh.z+Math.cos(az)*Math.cos(el)*dist);
          camera.lookAt(sh.x, cy+2, sh.z);
        }else{
          // 우주 거주지 전망 — 유리 돔 콜로니·도킹한 스타쉽·저 아래 마을을 내려다본다
          // v5.9.17 — 10배 확장(반지름 96m 대돔 + 225m 윙)에 맞춰 거리 190 → 760m
          const H=R.HAB, cx=H[0], cy=H[1]+4, cz=H[2], dist=760;
          const el=Math.max(-.12,Math.min(1.15,.24-pitch));
          const az=-yaw;
          camera.position.set(cx+Math.sin(az)*Math.cos(el)*dist, cy+Math.sin(el)*dist, cz+Math.cos(az)*Math.cos(el)*dist);
          camera.lookAt(cx, cy-10, cz);
        }
        return;
      }
      // 🚡 v5.9.4 — 곤돌라 캐빈 앞유리 안쪽·약간 앞·아래 — 위의 행거 암·집게·케이블은 카메라 뒤·위로 빠져 시야를 가리지 않고
      //  앞유리 너머로 강·미래시·타워·로켓 마을이 시원하게 보인다. (좌우 드래그 dx·상하 dy 반전과 하차 버튼은 그대로)
      if(gondolaRide>=0 && M.rocketGondola && M.rocketGondola[gondolaRide]){
        const g=M.rocketGondola[gondolaRide]; g.updateWorldMatrix(true,false);
        camera.position.copy(g.localToWorld(new V(.42,-1.98,.92)));
        const a=g.rotation.y+yaw, p=pitch;
        camera.lookAt(camera.position.clone().add(new V(Math.sin(a)*Math.cos(p),Math.sin(p),Math.cos(a)*Math.cos(p))));
        return;
      }
      const g=(ride<2?trains[ride]:express[ride-2])[0];
      const a=g.rotation.y+(ride<2?0:g.parent.rotation.y)+yaw;
      g.updateWorldMatrix(true,false);
      camera.position.copy(g.localToWorld(new V(-.28,2.8,-.78)));
      camera.lookAt(camera.position.clone().add(new V(Math.sin(a),Math.tan(pitch),Math.cos(a))));
    }
  };
})(window.MV,window.THREE);
