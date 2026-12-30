// Scenic service. The residents' short ferry keeps its own clock and fares.
(function(M,T){
  'use strict';
  const V=T.Vector3, box=M.box, cyl=M.cyl, group=M.group;
  const white=0xfff8e6, navy=0x153652, teal=0x0a958e, wood=0xb87843, glass=0x246780, gold=0xf3ac43;
  // Follow the western channel into the lake, pass south of the island,
  // then round the downstream bend on a separate return lane.
  const points=[[-123,-44],[-126,-50],[-140,-55],[-144,-79],[-144,-133],[-138,-188],
    [-128,-225],[-109,-251],[-53,-267],[16,-259],[80,-261],[120,-291],[172,-293],
    [241,-246],[322,-166],[360,-114],[386,-56],[440,-3],[503,37],[533,46],
    [561,71],[593,128],[619,225],[611,317],[602,393],[617,475],[661,573],
    [660,590],[644,592],[625,550],[593,466],[579,380],[584,322],[597,237],
    [571,142],[545,90],[508,61],[453,31],[401,-10],[370,-48],[342,-107],
    [311,-147],[226,-229],[163,-275],[119,-272],[79,-238],[2,-237],[-62,-245],
    [-103,-237],[-124,-213],[-142,-165],[-144,-114],[-143,-62],[-142,-36],[-130,-33]];
  const route=new T.CatmullRomCurve3(points.map(([x,z])=>new V(x,0,z)),true);
  route.arcLengthDivisions=points.length*80;
  const lengths=route.getLengths(),total=route.getLength(),speed=13,pause=12;
  const stopIds=[0,19,31],stops=stopIds.map(i=>lengths[i*80]);
  const period=total/speed+3*(pause+3);
  function distance(time){
    let t=time%period;
    for(let i=0;i<3;i++){
      const a=stops[i],length=(stops[i+1]||total)-a;
      if(t<pause)return a;
      t-=pause;
      const duration=length/speed+3;
      if(t<duration){
        const r=Math.min(t,duration-t),travel=speed*(r<3?r*r/6:r-1.5);
        return a+(t<duration/2?travel:length-travel);
      }
      t-=duration;
    }
    return 0;
  }
  function vessel(){
    const g=group(M.actors,0,0,0,0);
    // Loft a flared hull, rounded transom and tapered bow from transverse frames.
    const frames=[[-9,1.8],[-8,2.9],[-6,3.35],[3,3.35],[6,2.8],[8,1.85],[10,0.1]];
    const levels=[[-.32,.69,navy],[.48,.88,teal],[.73,.94,white],[1.6,1,wood]];
    for(let k=0;k<levels.length;k++){
      const [y,w,color]=levels[k],shape=new T.Shape();
      frames.forEach(([z,b],j)=>j?shape.lineTo(b*w,-z):shape.moveTo(b*w,-z));
      for(const [z,b] of frames.slice().reverse())shape.lineTo(-b*w,-z);
      shape.closePath();
      const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:k===3?.12:levels[k+1][0]-y,bevelEnabled:false}),M.mat(color));
      mesh.rotation.x=-Math.PI/2;mesh.position.y=y;g.add(mesh);
    }
    for(const s of [-1,1]){
      for(let j=-6;j<=5;j++){
        const w=j<=3?3.22:3.22-(j-3)*.18;
        cyl(g,.047,.05,1,white,s*w,2.2,j);
        if(j<4)M.sph(g,.19,navy,s*3.18,1.18,j).scale.x=.48;
      }
      for(let j=0;j<frames.length-1;j++){
        const [z,b]=frames[j],[a,c]=frames[j+1];
        for(const y of [2.11,2.67])box(g,.079,.077,Math.hypot(c-b,a-z),white,s*(c+b)/2,y,(z+a)/2,{ry:s*Math.atan2(c-b,a-z)});
      }
      for(let n=-3;n<=2;n++)box(g,.11,1.84,.13,white,s*2.43,2.72,n*1.43-1);
      for(let n=0;n<3;n++)box(g,.83,.36,1.57,gold,s*1.98,4.08,-5+n*2.1);
      for(const z of [-4,1]){
        const lifering=new T.Mesh(new T.TorusGeometry(.38,.098,6,20),M.mat(0xff562d));
        lifering.rotation.y=Math.PI/2;lifering.position.set(2.59*s,2.43,z);g.add(lifering);
      }
    }
    M.rbox(g,4.8,1.8,9,.35,glass,0,2.66,-1.94);
    M.rbox(g,5.55,.3,10,.12,white,0,3.69,-1.85);
    M.rbox(g,3.8,1.42,3.65,.31,white,0,4.54,-2.48);
    M.rbox(g,3.94,.94,3.75,.23,navy,0,4.67,-2.48);
    box(g,4.31,.23,4.02,teal,0,5.39,-2.48);
    for(const x of [-1.5,-.5,.5,1.5])box(g,.08,1.1,.1,white,x,4.67,-.59);
    cyl(g,.56,.72,1.88,teal,0,4.8,-5.6);cyl(g,.6,.6,.28,navy,0,5.82,-5.6);
    cyl(g,.06,.11,1.17,white,0,6,-2);
    M.sph(g,.18,gold,0,6.6,-2);
    for(let i=0;i<10;i++)box(g,1.2,.18,.32,wood,0,1.84+.2*i,-8.22+i*.24);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      box(g,.76,.41,1.34,white,s*1.66,2,3.54+i*1.32);
      box(g,.77,.16,1.35,teal,s*1.66,2.27,3.54+i*1.32);
    }
    M.textPlane(g,['윤슬호'],2.3,0,2.55,2.63,{color:'#fff',bg:'#153652',px:72});
    M.bakeRig(g,[]);
    return g;
  }
  const ports=[];
  function pier(x,z,yaw,name,length){
    const g=group(M.actors,x,0,z,yaw);
    for(let j=0;j<length;j++){
      box(g,j<7?20:4,.36,.96,j%3?wood:0xce9259,0,.64,j);
      if(j%4===0)for(const s of [-1,1]){
        cyl(g,.19,.25,1.68,navy,s*(j<7?9.6:1.81),.84,j);
        M.sph(g,.23,white,s*(j<7?9.6:1.81),1.69,j);
      }
    }
    for(const x of [-7,-3,3,7])cyl(g,.13,.2,3.4,white,x,2.42,4);
    for(const s of [-1,1])box(g,16,.3,3.4,teal,0,3.94,4+s*1.51,{rx:s*.35});
    M.textPlane(g,[name],6,0,3.66,.64,{bg:'#133a58',color:'#fff',px:90});
    M.bakeRig(g,[]);
    ports.push({g,name});
  }
  M.tour={
    ports,route,period,distance,stops,
    build(){
      this.ship=vessel();
      pier(-115,-44,Math.PI/2,'해솔항',7);   // v5.13.0 — 버스길을 밟던 끝 3m 를 줄였다
      pier(539,36,2.14,'미래항',29);
      pier(574,380,-Math.PI/2,'솔빛사항',35);
      M.ribbon(M.far,[[540,380],[516,381],[493,377],[466,380]],1.65,.14,0xffe3b9);
      M.ribbon(M.far,[[559,26],[566,15],[577,6],[581,-43]],1.55,.14,0xffe3b9);
    },
    /** t 초에 배가 있는 자리 */
    at(t){const p=route.getPointAt(distance(t)/total);return {x:p.x,z:p.z};},
    tick(t){
      const u=distance(t)/total,p=route.getPointAt(u),a=route.getTangentAt(u);
      this.ship.position.set(p.x,.09+.035*Math.sin(t*1.5),p.z);
      this.ship.rotation.y=Math.atan2(a.x,a.z);
    }
  };
})(window.MV,window.THREE);
