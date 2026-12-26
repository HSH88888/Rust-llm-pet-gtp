// Outer scenic railway. All distances are measured along the same closed centreline.
(function(M,T){
  'use strict';
  const V=T.Vector3, box=M.box, group=M.group, ink=0x163452, ivory=0xfff4db;
  const nodes=[[0,-352],[340,-325],[670,-277],[905,-236],[1002,-35],
    [921,168],[654,290],[449,550],[254,690],[80,706],[-134,682],
    [-293,493],[-345,150],[-309,-158],[-181,-319]];
  const line=new T.CatmullRomCurve3(nodes.map(([x,z])=>new V(x,0,z)),true);
  line.arcLengthDivisions=3000;
  const lengths=line.getLengths(), L=line.getLength(), H=9;
  const stops=[0,2,9].map(i=>lengths[i*200]);
  const names=['윤슬호역','미래시역','솔빛산역'], colors=[0x087e91,0xd44b29,0x6252a2];
  const trains=[], wrap=d=>(d%L+L)%L;
  let ride=-1, busRide=-1, yaw=0, pitch=0, time=0;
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
  function board(i,cam){
    if(ride<0&&busRide<0)previous=Object.assign({},cam);
    busRide=-1;ride=i;yaw=0;pitch=-.11;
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
    if(ride<0&&busRide<0)previous=Object.assign({},cam);
    ride=-1;busRide=k;yaw=0;pitch=-.16;
    controls(busTitle(k),[
      ['왼쪽',()=>yaw=Math.PI/2],['정면',()=>yaw=0],['오른쪽',()=>yaw=-Math.PI/2],
      ['하차',()=>{busRide=-1;Object.assign(cam,previous);panel.style.display='none';}]
    ],busNote(k));
  }
  function pick(ray,cam){
    const inverse=new T.Matrix4(), local=new T.Ray(), hit=new V(), bounds=new T.Box3();
    let best=Infinity,choice;
    function test(g,w,h,l,item){
      g.updateWorldMatrix(true,false);
      local.copy(ray).applyMatrix4(inverse.copy(g.matrixWorld).invert());
      bounds.min.set(-w,0,-l);bounds.max.set(w,h,l);
      if(!local.intersectBox(bounds,hit))return;
      const distance=hit.applyMatrix4(g.matrixWorld).distanceTo(ray.origin);
      if(distance<best){best=distance;choice=item;}
    }
    trains.concat(express).forEach((cars,i)=>cars.forEach(g=>test(g,2,4.2,4.8,i)));
    if(M.buses)M.buses.forEach((b,k)=>test(b.g,4.2,3.0,1.55,100+k));
    if(M.tour){
      test(M.tour.ship,3.6,6.7,10,4);
      for(const p of M.tour.ports)test(p.g,10,5,7,4);
    }
    if(choice===undefined)for(const p of platforms)test(p.g,p.w,p.h,p.l,p);
    if(choice===undefined){if(panel)panel.style.display='none';return false;}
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
  const dwell=9, speed=19, period=L/speed+3*dwell;
  function position(i,t){
    let sec=t%period;
    for(let k=0;k<3;k++){
      const a=stops[(i?3-k:k)%3], b=stops[(i?5-k:k+1)%3];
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
      ride=-1;busRide=-1;yaw=0;pitch=-.11;
      if(name==='cruise'){board(4,cam);return true;}
      if(/^port[0-2]$/.test(name)){
        const p=M.tour.ports[+name.slice(-1)].g.position;
        Object.assign(cam,{tx:p.x,tz:p.z,ty:1,dist:53,az:.67,el:.66});return true;
      }
      if(name==='loopUp'||name==='loopDown'){board(+(name==='loopDown'),cam);return true;}
      if(!/^loop[012]$/.test(name))return false;
      const [x,z,a]=point(stops[+name.slice(-1)],0);
      Object.assign(cam,{tx:x,tz:z,ty:H+2,dist:75,az:a+.54,el:.47});return true;
    },
    active:()=>ride>=0||busRide>=0,
    // v5.7.2 — 버스 실내 탑승은 좌우로 더 넓게(세로 78°) — 대시보드·핸들·양쪽 기둥이 한 화면에 들어온다.
    fov:()=>busRide>=0?78:68,
    drag(dx,dy){yaw-=dx*.007;pitch=Math.max(-.54,Math.min(.38,pitch+dy*.004));},
    view(camera){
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
      const g=(ride<2?trains[ride]:express[ride-2])[0];
      const a=g.rotation.y+(ride<2?0:g.parent.rotation.y)+yaw;
      g.updateWorldMatrix(true,false);
      camera.position.copy(g.localToWorld(new V(-.28,2.8,-.78)));
      camera.lookAt(camera.position.clone().add(new V(Math.sin(a),Math.tan(pitch),Math.cos(a))));
    }
  };
})(window.MV,window.THREE);
