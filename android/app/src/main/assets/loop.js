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
  let ride=-1, yaw=0, pitch=0, time=0;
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
      const bot=group(g,.55,1.49,2.59,0);
      M.rbox(bot,.65,.68,.5,.13,c,0,.36,0);
      const head=group(bot,0,.98,0,0);
      M.rbox(head,.79,.62,.65,.14,ivory,0,0,0);
      M.rbox(head,.69,.39,.1,.04,ink,0,0,.32);
      for(const s of [-1,1]){
        M.sph(head,.073,0x42ffff,s*.16,0,.39);
        M.sph(head,.12,c,s*.41,0,0);
        box(bot,.17,.19,.67,ivory,s*.34,.45,.29);
      }
      M.cyl(head,.48,.48,.16,ink,0,.35,0);
      box(head,.72,.07,.35,c,0,.29,.33);
      M.sph(head,.085,0xffbb44,0,.38,.45);
      g.userData.head=head;
    }
    M.bakeRig(g,[]);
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
    build(){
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
        box(g,2,H,1.8,0xc2c6bf,0,H/2,0);
        box(g,9,.8,2.2,ink,0,H-.45,0);
      }
      stops.forEach(station);
      for(let i=0;i<2;i++)trains.push([0,1,2].map(j=>coach(i,j)));
      this.tick(0);
    },
    tick(dt){
      time+=dt;
      trains.forEach((cars,i)=>{
        const d=position(i,time);
        cars.forEach((g,j)=>{
          const [x,z,a]=point(d+(i?1:-1)*j*9.55,i?-2.25:2.25);
          g.position.set(x,H+.06,z);g.rotation.y=a+i*Math.PI;
          if(!j)g.userData.head.rotation.y=time%14<3?Math.PI:Math.sin(time)*.24;
        });
      });
    },
    select(name,cam){
      ride=-1;yaw=0;pitch=-.11;
      if(name==='loopUp'||name==='loopDown'){ride=+(name==='loopDown');return true;}
      if(!/^loop[012]$/.test(name))return false;
      const [x,z,a]=point(stops[+name.slice(-1)],0);
      Object.assign(cam,{tx:x,tz:z,ty:H+2,dist:75,az:a+.54,el:.47});return true;
    },
    active:()=>ride>=0,
    drag(dx,dy){yaw-=dx*.007;pitch=Math.max(-.54,Math.min(.38,pitch+dy*.004));},
    view(camera){
      const g=trains[ride][0],a=g.rotation.y+yaw;
      camera.position.copy(g.localToWorld(new V(-.28,2.8,-.78)));
      camera.lookAt(camera.position.clone().add(new V(Math.sin(a),Math.tan(pitch),Math.cos(a))));
    }
  };
})(window.MV,window.THREE);
