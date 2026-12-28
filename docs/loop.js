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
  // v5.9.8 — 정거장 5곳: 윤슬호역 · 미래시역 · 로켓마을역(새 북쪽 선로) · 하늘공항역(터미널 남쪽 새 역) · 솔빛산역.
  const stopNodes=[0,2,9,24,50];
  const stops=stopNodes.map(nodeAt);
  const names=['윤슬호역','미래시역','로켓마을역','하늘공항역','솔빛산역'], colors=[0x087e91,0xd44b29,0x1f8a70,0x2f7fbf,0x6252a2];
  const trains=[], wrap=d=>(d%L+L)%L;
  let ride=-1, busRide=-1, rocketRide=-1, gondolaRide=-1, planeRide=-1, yaw=0, pitch=0, time=0;
  const drivers=[], express=[], platforms=[], labels=['순환선 상행','순환선 하행','해솔·미래 직행 1','해솔·미래 직행 2','윤슬호 · 3항 순환'];
  let panel,previous;
  function controls(label,options,note){
    if(!panel){
      panel=document.createElement('div');
      panel.style.cssText='position:fixed;bottom:21%;left:50%;transform:translateX(-50%);z-index:50;background:#102e40ee;border:1px solid #ffffff55;color:white;font:600 14px sans-serif;text-align:center;padding:9px 12px;border-radius:19px;white-space:nowrap;box-shadow:0 5px 18px #09243550';
      document.body.appendChild(panel);
    }
    panel.style.display='block';panel.textContent='';
    const title=document.createElement('div');title.textContent=label;panel.appendChild(title);
    if(note){const sub=document.createElement('div');sub.textContent=note;sub.style.cssText='font:500 12px sans-serif;color:#ffe3a6;margin-top:3px';panel.appendChild(sub);}
    for(const [text,click] of options){
      const b=document.createElement('button');b.textContent=text;
      b.style.cssText='font:bold 14px sans-serif;color:#102e40;background:'+(text==='닫기'?'#d2dfdf':'#ffcf68')+';margin:7px 3px 0;padding:11px 14px;border-radius:22px;border:0';
      b.onclick=click;panel.appendChild(b);
    }
  }
  function anyRide(){ return ride>=0||busRide>=0||rocketRide>=0||gondolaRide>=0||planeRide>=0; }
  function remember(cam){ if(!anyRide())previous=Object.assign({},cam); }
  function board(i,cam){
    remember(cam);
    busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=-1;ride=i;yaw=0;pitch=-.11;
    controls(labels[i],[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      [i===4?'하선':'하차',()=>{ride=-1;Object.assign(cam,previous);panel.style.display='none';}]
    ]);
  }
  // v5.7.0 — 노란 버스 탑승: 이름·지금 근무조 기사(주간조/야간조) 또는 🤖 자율주행·오늘 운행 횟수·야간수당·무상교통 안내.
  //  기사가 없으면(교대 준비 30분 · 기사 미배정) 버스는 그대로 🤖 자율주행으로 달리고, 급여는 나가지 않는다.
  function busInfo(k){
    const b=M.buses&&M.buses[k];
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
      ['하차',()=>{busRide=-1;Object.assign(cam,previous);panel.style.display='none';}]
    ],busNote(k));
  }
  // v5.8.0 — 🚀 스타쉽 탑승 시점 · v5.9.9 — 3시점: 발사대·캐치 관람 / 로켓 1인칭 탑승(상승→우주 도킹) / 우주 거주지 전망
  const ROCKET_VIEWS=['발사대','탑승','우주'];
  const ROCKET_PHASES={countdown:'카운트다운',ignition:'점화',ascent:'상승',boostback:'2단 분리·역추진',descent:'하강',caught:'젓가락 캐치',lowered:'발사대 하강',pad:'발사대 대기',docking:'우주 도킹 상승',docked:'우주 거주지 도킹',departure:'도킹 출발',landing:'역추진 착륙',landed:'착륙 완료'};
  function rocketNote(){
    const s=M.rocketState?M.rocketState():null; if(!s) return '';
    let head='🚀 '+(ROCKET_PHASES[s.phase]||s.phase);
    if(rocketRide===1 && s.ship) head='🚀 '+(ROCKET_PHASES[s.ship.phase]||s.ship.phase);
    else if(rocketRide===2) head='🛸 우주 거주지 · '+(s.docked>=0?(s.docked+1)+'호 스타쉽 도킹 중':'스타쉽 접근 중');
    let t='';
    if(s.untilNext!==undefined) t=' · 다음 발사 '+Math.ceil(s.untilNext)+'초';
    const dk=(rocketRide!==2 && s.docked>=0)?' · '+(s.docked+1)+'호 도킹 중':'';
    return head+t+dk+' · 스타쉽 2기 120초 연속 사이클 · 하루 1억 원 → 300명 균등 배당(1인당 333,333원)';
  }
  function boardRocket(mode,cam){
    const m=Math.max(0,Math.min(2,mode|0));
    if(rocketRide<0){ remember(cam); }
    if(rocketRide!==m){
      if(m===2){ yaw=-2.05; pitch=-.02; }   // 우주 거주지 — 도킹 베이 쪽에서 돔을 바라본다
      else if(m===1){ yaw=.42; pitch=.02; }  // 로켓 탑승 — 뒤·옆에서 스타쉽을 따라간다
      else { yaw=0; pitch=0; }
    }
    ride=-1;busRide=-1;gondolaRide=-1;planeRide=-1;rocketRide=m;
    controls('🚀 스타쉽 · '+ROCKET_VIEWS[m]+' 시점',[
      ['발사대',()=>boardRocket(0,cam)],['탑승',()=>boardRocket(1,cam)],['우주',()=>boardRocket(2,cam)],
      ['하차',()=>{rocketRide=-1;Object.assign(cam,previous);panel.style.display='none';}]
    ],rocketNote());
  }
  function boardGondola(k,cam){
    remember(cam);
    ride=-1;busRide=-1;rocketRide=-1;planeRide=-1;gondolaRide=k;yaw=.34;pitch=-.06;
    const gy=M.rocketGondola&&M.rocketGondola[k];
    let note='에코 헥사 콜로니 승강장 ↔ 솔빛산 정상 승강장 · 약 980m · 강과 도시를 내려다보며 산꼭대기로 올라가요';
    controls('🚡 정상 곤돌라 '+(k+1)+'호',[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>{gondolaRide=-1;Object.assign(cam,previous);panel.style.display='none';}]
    ],note);
  }
  // v5.9.8 — ✈️ 하늘공항 여객기 1인칭 탑승 — 기수 바로 앞·위(앞유리 앞)에 카메라를 두어 기체가 시야를 가리지 않는다.
  //  비행기 자세(방위·피치·뱅크)를 그대로 따라가며, 좌우(dx)·상하(dy) 드래그는 다른 탑승물처럼 반전이다.
  function boardPlane(k,cam){
    remember(cam);
    ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;planeRide=(k===1?1:0);yaw=0;pitch=-.04;
    controls('✈ 하늘공항 여객기 '+(planeRide+1)+'호 · '+(planeRide?'산호빛':'하늘파랑'),[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>{planeRide=-1;Object.assign(cam,previous);panel.style.display='none';}]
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
    if(M.tour){
      test(M.tour.ship,3.6,6.7,10,4);
      for(const p of M.tour.ports)test(p.g,10,5,7,4);
    }
    if(choice===undefined)for(const p of platforms)test(p.g,p.w,p.h,p.l,p);
    if(choice===undefined){if(panel)panel.style.display='none';return false;}
    if(choice===200){
      controls('🚀 스타쉽 · 메카질라',[['관람',()=>boardRocket(0,cam)],['탑승',()=>boardRocket(1,cam)],['우주 거주지',()=>boardRocket(2,cam)],['닫기',()=>panel.style.display='none']],rocketNote());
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
      stops.forEach(station);
      for(let i=0;i<2;i++)trains.push([0,1,2].map(j=>coach(i,j)));
      this.tick(0);
    },
    tick(dt){
      time+=dt;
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
      ride=-1;busRide=-1;rocketRide=-1;gondolaRide=-1;yaw=0;pitch=-.11;
      if(name==='cruise'){board(4,cam);return true;}
      if(/^port[0-2]$/.test(name)){
        const p=M.tour.ports[+name.slice(-1)].g.position;
        Object.assign(cam,{tx:p.x,tz:p.z,ty:1,dist:53,az:.67,el:.66});return true;
      }
      if(name==='loopUp'||name==='loopDown'){board(+(name==='loopDown'),cam);return true;}
      if(/^loop[0-4]$/.test(name)){
        const [x,z,a]=point(stops[+name.slice(-1)],0);
        Object.assign(cam,{tx:x,tz:z,ty:H+2,dist:75,az:a+.54,el:.47});return true;
      }
      // v5.9.8 — ✈️ 여객기 1인칭 탑승 · 하늘공항 · 달빛 정원 마을 시점
      if(name==='plane0'||name==='plane1'){boardPlane(+(name.slice(-1)),cam);return true;}
      if(name==='hub'){Object.assign(cam,{tx:890,tz:590,ty:6,dist:270,az:-0.62,el:.6});return true;}
      if(name==='airport'){Object.assign(cam,{tx:1490,tz:-88,ty:8,dist:290,az:-0.62,el:.58});return true;}
      if(name==='district'){Object.assign(cam,{tx:1200,tz:600,ty:4,dist:235,az:-0.52,el:.58});return true;}
      // v5.9.9 — 🚀 스타쉽 3시점 · 🛸 우주 거주지
      if(name==='rocketWatch'||name==='starship'){boardRocket(0,cam);return true;}
      if(name==='rocketRide'||name==='starshipRide'){boardRocket(1,cam);return true;}
      if(name==='spaceHab'||name==='orbitHab'){boardRocket(2,cam);return true;}
      // v5.8.0 — 🚀 로켓 마을 시점들
      if(name==='rocket'){Object.assign(cam,{tx:1186,tz:-45,ty:6,dist:255,az:-0.55,el:.62});return true;}
      if(name==='rocketVillage'){Object.assign(cam,{tx:1128,tz:36,ty:4,dist:215,az:-0.42,el:.56});return true;}
      if(name==='rocketPad'){Object.assign(cam,{tx:1235,tz:-165,ty:18,dist:120,az:-0.6,el:.32});return true;}
      if(name==='rocketGondola'||name==='summitGondola'||name==='gondola'){Object.assign(cam,{tx:560,tz:246,ty:40,dist:1180,az:1.32,el:.40});return true;}
      // v5.8.1 — 옛 직선 운하 자리(평지 4차선 도로와 곤돌라). 예전 이름 rocketDock 의 자리를 그대로 쓴다.
      if(name==='rocketCanal'||name==='rocketDock'){Object.assign(cam,{tx:1000,tz:-104,ty:2,dist:150,az:-0.5,el:.5});return true;}
      return false;
    },
    active:()=>ride>=0||busRide>=0||rocketRide>=0||gondolaRide>=0||planeRide>=0,
    vehicleGroups:()=>[].concat.apply([], trains.concat(typeof express!=='undefined'?express:[])),
    // v5.7.2 — 버스 실내 탑승은 좌우로 더 넓게(세로 78°) — 대시보드·핸들·양쪽 기둥이 한 화면에 들어온다.
    fov:()=>busRide>=0?78:(rocketRide===1?70:(rocketRide===2?66:(planeRide>=0?72:68))),
    // v5.8.0 — 1인칭 탑승(버스·열차·곤돌라·로켓)은 좌우(dx)·상하(dy) 드래그가 모두 반전이다.
    //  (손가락으로 화면을 직접 잡고 미는 방향대로 둘러본다 — 3인칭 오빗은 pet3d.js 에서 그대로 유지)
    drag(dx,dy){yaw+=dx*.007;pitch=Math.max(-.54,Math.min(.38,pitch-dy*.004));},
    view(camera){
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
      if(busRide>=0&&M.buses&&M.buses[busRide]){
        const g=M.buses[busRide].g,a=g.rotation.y+yaw;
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
          const sh=s.ship, cy=sh.y+17, dist=44;
          const el=Math.max(-.5,Math.min(1.15,.30-pitch));
          const az=yaw+Math.PI;
          camera.position.set(sh.x+Math.sin(az)*Math.cos(el)*dist, cy+Math.sin(el)*dist, sh.z+Math.cos(az)*Math.cos(el)*dist);
          camera.lookAt(sh.x, cy+2, sh.z);
        }else{
          // 우주 거주지 전망 — 유리 돔 콜로니·도킹한 스타쉽·저 아래 마을을 내려다본다
          const H=R.HAB, cx=H[0], cy=H[1]+4, cz=H[2], dist=190;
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
