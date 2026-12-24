/* 윤슬호와 북쪽 배움길 */
(function(M,T){
  'use strict';
  const tau=Math.PI*2, ivory=0xfff2d7, teal=0x196877, glass=0x397e9b, wood=0x945937;
  const box=M.box, cyl=M.cyl, group=M.group;
  let pierZ, bob, ripple, rotor, panel, action, status;
  function sign(g,text,width,x,y,z){
    M.textPlane(g,[text],width,x,y,z,{px:100,pad:0.24,color:'#fffbe5',bg:'#154e60'});
  }
  function loop(g,r,h,tint,tube){
    const m=new T.Mesh(new T.TorusGeometry(r,tube,6,64),M.mat(tint));
    m.rotation.x=Math.PI/2; m.position.y=h; g.add(m); return m;
  }
  function route(points,w){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],0,p[1])));
    const pts=path.getPoints(64).map(v=>[v.x,v.z]);
    M.ribbon(M.far,pts,w+0.32,0.065,0xc29d69);
    M.ribbon(M.far,pts,w,0.08,0xecd2a2);
  }
  function campus(x,z,r){
    const g=group(M.far,x,0,z,0);
    cyl(g,r,r,0.17,0x94ce79,0,-0.03,0,{seg:56});
    cyl(g,r-2,r-2,0.08,0xe2d6bb,0,0.065,0,{seg:56});
    loop(g,r-2,0.12,ivory,0.16);
    for(let i=0;i<14;i++){
      let a=(i+1)*tau/15;
      if(Math.abs(Math.cos(a))<0.26 || Math.cos(a)>0.62) continue;
      M.tree(x+Math.sin(a)*(r-1),z+Math.cos(a)*(r-1),1.25+i%3*0.2);
    }
    for(const s of [-1,1]){
      M.lamp(x+s*3,z+r-3,3.2);
      M.bench(x+s*6,z+r-5,Math.PI);
    }
    return g;
  }
  function school(){
    const g=campus(82,-148,16);
    for(const s of [-1,1]){
      const wing=group(g,s*6.7,0,-3,s*-0.18);
      box(wing,10,5.6,5,0xffcd88,0,2.9,0);
      for(let i=0;i<5;i++)for(let j=0;j<2;j++){
        box(wing,1.35,1.5,0.16,glass,i*1.9-3.8,1.6+2.65*j,2.52);
        box(wing,1.65,0.16,0.35,ivory,i*1.9-3.8,0.86+2.65*j,2.6);
      }
      for(const k of [-1,1]) box(wing,10.8,0.34,3.43,0xc65539,0,6.34,k*1.48,{rx:k*0.43});
    }
    box(g,5,9.2,5.8,ivory,0,4.7,-1.6);
    M.cone(g,4.3,3.8,0x306987,0,10.95,-1.6,{seg:4,ry:Math.PI/4});
    cyl(g,1.21,1.21,0.21,teal,0,7.55,1.36,{rx:Math.PI/2,seg:32});
    cyl(g,1.04,1.04,0.12,ivory,0,7.55,1.49,{rx:Math.PI/2,seg:32});
    box(g,0.1,0.84,0.08,teal,0,7.93,1.58);
    box(g,0.68,0.11,0.08,teal,0.31,7.55,1.59);
    box(g,2.7,3.3,0.2,wood,0,1.77,1.4);
    sign(g,'해솔학교',4.6,0,4.8,1.45);
    for(const s of [-1,1]){
      const page=group(g,s*1.08,1.32,7,0); page.rotation.z=s*0.32;
      box(page,2.3,0.26,3,teal,0,-0.2,0);
      box(page,2.14,0.26,2.85,ivory,0,0.04,0);
      for(let i=0;i<4;i++) box(page,1.5,0.03,0.058,wood,0,0.19,i*0.48-0.8);
    }
    cyl(g,2.95,3.15,0.78,0xcc9261,0,0.5,7,{seg:32});
    for(const s of [-1,1])cyl(g,2.95,3,0.38,0x66ad67,s*8,-0.055,4,{seg:32});
    M.flowers(g,-8,4,2.6,38,[0xeb6961,ivory,0xffb72b],24);
    M.flowers(g,8,4,2.6,38,[0xeb6961,ivory,0xffb72b],52);
  }
  function technology(){
    const g=campus(132,-157,21);
    for(const [x,z,n] of [[-9,-2,4],[0,-9,6],[9,0,3]]){
      for(let i=0;i<n;i++){
        M.rbox(g,7.4,2.23,7.4,0.54,glass,x,i*2.5+1.25,z);
        M.rbox(g,8.1,0.34,8.1,0.16,ivory,x,i*2.5+2.48,z);
      }
      for(let j=-2;j<=2;j++) box(g,5,0.15,0.95,0x2c4f78,x,n*2.5+0.47,z+j*1.12,{rx:0.22});
      for(const s of [-1,1]) box(g,0.28,n*2.5,0.3,0x82dece,x+3*s,n*1.25,z+3.71);
    }
    for(const s of [-1,1])box(g,0.7,5,1.6,teal,s*7,2.5,3.9);
    box(g,18,0.55,3.1,ivory,0,5,3.6);
    box(g,18,1.53,2.7,teal,0,6,3.6);
    sign(g,'해솔 첨단개발 산업단지',11,0,6,5);
    for(const s of [-1,1]){
      const arm=group(g,s*5,0,10,0);
      cyl(arm,1.4,1.7,1.2,teal,0,0.7,0);
      box(arm,1,3.8,1,0xff9829,s*0.65,2.88,0,{rz:-s*0.41});
      box(arm,4,0.85,0.88,0xff9829,-s*0.18,5,0,{rz:-s*0.25});
      M.sph(arm,0.73,teal,s*1.36,4.56,0);
      for(const k of [-1,1])box(arm,0.23,1,0.28,teal,-s*2+k*0.33,4.9,0);
    }
  }
  function fusion(){
    const g=campus(187,-165,22);
    const hall=group(g,0,0,-4,0);
    cyl(hall,13,13.6,4.8,ivory,0,2.5,0,{seg:48});
    cyl(hall,13.15,13.15,2.2,glass,0,2.78,0,{seg:48});
    const dome=new T.Mesh(new T.SphereGeometry(12.7,40,16,0,tau,0,Math.PI/2),M.mat(0x69b9c8,{rough:0.32}));
    dome.position.y=4.8; dome.scale.y=0.68; hall.add(dome);
    for(let i=0;i<4;i++)loop(hall,12.75*Math.cos(i*0.32),4.85+8.64*Math.sin(i*0.32),ivory,0.21);
    for(let i=0;i<24;i++){
      const rib=group(hall,0,0,0,i*tau/24);
      box(rib,0.34,4.92,0.48,ivory,0,2.57,13.31);
    }
    box(g,7.2,4.45,3,teal,0,2.34,9.4);
    sign(g,'핵융합연구소',6.9,0,3.48,10.94);
    cyl(g,3.2,3.65,0.76,0x314563,0,0.52,15,{seg:40});
    rotor=group(M.scene,187,2.2,-150,0);
    loop(rotor,2.35,0,0x45ffff,0.42);
    for(let i=0;i<12;i++){
      const rib=group(rotor,0,0,0,i*tau/12);
      const coil=loop(rib,0.79,0,0xf6a358,0.15);
      coil.position.z=2.35; coil.rotation.set(0,Math.PI/2,0);
    }
  }
  function fishery(){
    pierZ=M.shore[40][1];
    const g=group(M.far,10,0,pierZ,0);
    for(let i=0;i<54;i++){
      let z=9-i*0.45;
      box(g,z<-7?15:3.5,0.24,0.44,i%3===0?0xb27949:0xce9558,0,0.68,z);
      if(i%6===0) for(const s of [-1,1]){
        let x=s*(z<-7?7.28:1.57);
        cyl(g,0.14,0.18,1.32,wood,x,0.66,z,{seg:8});
        cyl(g,0.17,0.17,0.13,ivory,x,1.36,z,{seg:8});
      }
    }
    for(const s of [-1,1]){
      const stand=group(g,s*4.8,0,-10,0);
      cyl(stand,0.07,0.09,3.5,wood,0,2.5,0);
      const cloth=[s<0?0xf06547:0x159890,ivory].map(color=>
        new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:0.9}));
      for(let k=0;k<10;k++){
        const panel=new T.Mesh(new T.ConeGeometry(2.42,1.1,1,1,true,k*tau/10,tau/10),cloth[k%2]);
        panel.position.y=4.43; stand.add(panel);
      }
      box(stand,2.5,0.28,0.7,wood,0,1.35,-1);
      for(const k of [-1,1])box(stand,0.25,0.66,0.55,teal,k,1,-1);
      for(let i=0;i<22;i++){
        let x=s*(5+i*0.68),z=2.7+1.45*Math.sin(i*0.89);
        M.sph(g,0.38+i%4*0.14,0xa6a898,x,0.15,z);
        for(let j=0;j<3;j++)cyl(g,0.02,0.067,0.9+j*0.37,0x609f56,x+j*0.18,0.5,z-1,{seg:5,rz:(j-1)*0.2});
      }
    }
    for(const s of [-1,1])cyl(g,0.14,0.16,4.4,wood,s*1.7,2.22,6);
    sign(g,'윤슬호 낚시터',4.6,0,3.92,6.2);
    const hut=group(g,-8,0,10,0.26);
    box(hut,6,3.4,5,wood,0,1.75,0);
    for(const s of [-1,1]) {
      box(hut,3.95,0.34,6,teal,1.66*s,4.18,0,{rz:-s*0.48});
      box(hut,1.3,1.3,0.16,0xffd48c,s*1.72,2,2.57);
    }
    box(hut,1.38,2.55,0.22,0x56392b,0,1.32,2.56);
    sign(hut,'대여소',2.5,0,3.14,2.69);
    const boat=group(g,12,0,-11,0.67);
    M.sph(boat,1,0xe97743,0,0.27,0).scale.set(1.12,0.62,3.1);
    M.sph(boat,1,ivory,0,0.42,0).scale.set(1,0.56,2.67);
    for(let k=-1;k<=1;k++)box(boat,1.8,0.14,0.45,wood,0,1,k*1.1);
    const pole=group(g,0,1,-13,0);
    cyl(pole,0.037,0.085,4.6,0x39546a,0,1.38,-1.84,{rx:-0.927});
    cyl(pole,0.014,0.014,4.33,ivory,0,0.92,-4.82,{rx:0.55});
    bob=group(M.scene,10,0.23,pierZ-6-13,0);
    M.sph(bob,0.25,0xf04429,0,0,0);
    cyl(bob,0.045,0.045,0.65,ivory,0,0.36,0);
    ripple=loop(M.scene,0.87,0.093,0xe1ffff,0.033);
    ripple.position.set(10,0.093,pierZ-19);
  }
  M.buildNorth=function(){
    fishery(); school(); technology(); fusion();
    route([[10,pierZ+8],[19,-164],[44,-161],[58,-145],[82,-134],[105,-139],[132,-138],[158,-143],[187,-145]],1.9);
    route([[114,-104],[114,-121],[108,-130],[105,-139]],1.65);
    for(let i=0;i<15;i++) {
      let a=i*2.39996;
      M.tree(49+Math.sin(a)*(3+i%7),-284+Math.cos(a)*(5+i%6),1.6+i%4*0.5,{force:true});
    }
    for(let i=0;i<160;i+=2){
      let p=M.shore[i];
      if(p[1]>-205 && p[0]<210 && p[0]>-90)continue;
      if(i%14===0)continue;
      const radius=1.18+0.055*Math.sin(i*13);
      const x=10+(p[0]-10)*radius,z=-270+(p[1]+270)*radius;
      M.tree(x,z,1.7+i%5*0.53);
    }
    for(let x=26;x<65;x+=4)M.tree(x,-172+Math.sin(x)*2,1.3+x%3*0.5);
    M.lamp(7,pierZ+8,3.7); M.lamp(13,pierZ+8,3.7);
    makePanel();
  };
  let phase='idle', bite=0, count=0, best=0;
  function show(text,label){
    status.textContent=text; action.textContent=label;
  }
  function cast(){
    const now=performance.now();
    if(phase==='idle'){
      phase='wait'; bite=now+1800+Math.random()*3000;
      show('찌가 잠길 때까지 기다리세요','당기기');
    }else if(now<bite || now>bite+2200){
      phase='idle'; show(now<bite?'조금 빨랐어요':'놓쳤어요','다시 던지기');
    }else{
      phase='idle';
      let fish=['붕어','잉어','송어','배스','황금잉어'][Math.floor(Math.random()*4.15)];
      let size=Math.floor(12+Math.random()*57);
      best=Math.max(best,size); count++;
      try{localStorage.setItem('yunseul.v1',JSON.stringify([count,best]));}catch(e){}
      show(fish+' '+size+'cm · 총 '+count+'마리 · 최고 '+best+'cm','다시 던지기');
    }
  }
  function makePanel(){
    panel=document.createElement('div');
    panel.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:23%;z-index:8;background:#103942ed;color:white;border-radius:22px;padding:10px 14px;font:bold 14px sans-serif;text-align:center;max-width:88vw;width:max-content;display:none';
    status=document.createElement('div'); panel.appendChild(status);
    function button(text,fn){
      const b=document.createElement('button');
      b.style.cssText='font:bold 14px sans-serif;background:#ffdf88;color:#163c43;border:0;border-radius:18px;padding:11px 17px;margin:7px 4px 0';
      b.textContent=text; b.onclick=fn; panel.appendChild(b); return b;
    }
    action=button('던지기',cast); button('닫기',()=>M.fishing.close());
    document.body.appendChild(panel);
    try{[count,best]=JSON.parse(localStorage.getItem('yunseul.v1')||'[0,0]');}catch(e){}
  }
  M.fishing={
    active:false,
    close(){phase='idle'; this.active=false; panel.style.display='none';},
    tick(t){
      rotor.rotation.y=t*0.32;
      const now=performance.now();
      if(phase==='wait' && now>=bite){phase='bite';show('입질이 왔어요!','지금 낚기');}
      if(phase==='bite' && now>bite+2200){phase='idle';show('놓쳤어요','다시 던지기');}
      const hit=phase==='bite';
      bob.position.y=hit?-0.14:0.23+0.065*Math.sin(t*3);
      ripple.scale.setScalar(hit?1.6+0.42*Math.sin(12*t):0.84+0.15*Math.sin(3*t));
    }
  };
  function destinations(){
    return {map:[305,88,1445,1.44,0],mirae:[678,-110,403,.93,-.08],rail:[370,-80,310,.75,.08],station:[240,-110,71,.46,-.38],central:[680,-110,261,1.07,.02],spring:[713,93,100,.86,-.22],campus:[910,-110,224,1.03,-1.48],twin:[415,-82,980,1.13,0],lake:[10,-263,353,1.15,0],fish:[10,pierZ-11,34,0.61,0.28],
      school:[82,-148,46,0.54,0.3],tech:[132,-157,64,0.62,-0.38],fusion:[187,-165,64,0.63,0.32]};
  }
  M.northView=function(name,c,aspect){
    const d=destinations()[name]; if(!d)return false;
    c.tx=d[0];c.tz=d[1];c.el=d[3];c.az=d[4];
    c.dist=Math.min(1450,d[2]*Math.max(1,(name==='lake'?1.26:0.75)/aspect));
    if(name==='fish'){
      M.fishing.active=true;panel.style.display='block';
      show('윤슬호 · '+count+'마리 · 최고 '+best+'cm','낚싯대 던지기');
    }
    return true;
  };
  M.visitNorth=function(p){
    if(p.z>-125)return false;
    for(const [name,d] of Object.entries(destinations())){
      if(name==='map'||name==='lake')continue;
      if(Math.hypot(p.x-d[0],p.z-d[1])<19){
        if(name==='fish' && M.fishing.active)cast();
        else window.PetApp.look(name);
        return true;
      }
    }
    return false;
  };
})(window.MV,window.THREE);
