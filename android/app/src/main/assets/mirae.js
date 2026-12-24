// Stations and timetables share metre coordinates and village seconds with cities.rs.
(function(M,T){
  'use strict';
  const group=M.group,box=M.box,cyl=M.cyl,round=M.rbox,tau=Math.PI*2;
  const pearl=0xf9f8ee,blue=0x236387,mint=0x19b6a5,ink=0x243956,sun=0xffae35;
  const colors=[mint,0x588ed8,0xee8660,0x7275bb,0x2a9d78];
  let root,train=[],bus=[],kids=[],orb,last=-1,elapsed=0;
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
    if(/^amenity[0-3]$/.test(name)){
      const a=tau*stops[+name.slice(-1)]/10;
      Object.assign(cam,{tx:548+21*Math.sin(a),tz:-187+21*Math.cos(a),ty:1.4,az:a+Math.PI+.3,el:.43,dist:15});
      return true;
    }
    if(!/^land[0-9]$/.test(name))return false;
    const d=+name[4];
    Object.assign(cam,{tx:548+66*(d%5),tz:d<5?-239:19,ty:7,az:d<5?.39:Math.PI+.39,el:.4,dist:49});
    return true;
  };
  function landmark(d){
    const x=548+66*(d%5),z=d<5?-239:19,rot=d<5?0:Math.PI;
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
  // The two long walks meet the neighbourhood gates at z=-125 and -95.
  function centralPark(){
    const grass=0x91ce68, sand=0xffedc5, lake=0x39b7ca;
    const strip=group(root,680,0,-110,0);
    box(strip,286,.06,46,grass,0,.01,0);
    for(const side of [-1,1]){
      pad(group(strip,side*143,0,0,0),23,-.02,grass);
      const path=[];
      for(let x=517;x<=843;x+=2){
        const t=Math.max(0,Math.abs((x-515)%66-33)-18)/15;
        path.push([x,-110+side*(15-5*t*t)]);
      }
      M.ribbon(root,path,1.75,.19,sand);
      for(let k=0;k<5;k++){
        const x=548+66*k;
        road([[x,-110+side*15],[x,-110+side*22],[x,-110+side*30]],1.46,sand,.18);
        for(const s of [-1,1]){
          M.bench(x+s*12,-110+side*17.8,side>0?Math.PI:0);
          M.lamp(x+s*15,-110+side*18,3.25);
          M.flowers(root,x+s*8,-110+side*19,2.25,28,[pearl,sun,0xff8f9d],k*13+s+1);
          for(let j=0;j<3;j++)grove(root,x+s*(19+j*3),-110+side*(19+Math.sin(j*4+k)*1.6),k===4?2:k+j);
        }
      }
    }
    road([[511,-110],[525,-110],[548,-110]],2,sand,.17);
    road([[813,-110],[852,-110],[882,-110]],2,sand,.17);
    for(let k=0;k<5;k++){
      const x=548+66*k,g=group(root,x,0,-110,0);
      for(const s of [-1,1]){
        road([[x+31*s,-110],[x+23*s,-109],[x+17*s,-102],[x+6*s,-95]],1.13,sand,.16);
        road([[x+31*s,-110],[x+23*s,-111],[x+17*s,-118],[x+6*s,-125]],1.13,sand,.16);
      }
      if(k===0){
        pad(g,12,.13,sand);ring(g,10,.24,bronze,.18);
        for(let j=0;j<3;j++){
          const r=[7,3.7,1.6][j],y=.56+j*1.8;
          cyl(g,r,r-.5,.6,stone,0,y,0,{seg:40});
          pad(g,r-.21,y+.3,lake);ring(g,r,y+.32,pearl,.21);
          cyl(g,.61,1,1.85,stone,0,y+1,0);
          if(j)for(let i=0;i<12;i++){
            const q=group(g,0,y,0,tau*i/12);
            for(let n=0;n<6;n++)M.sph(q,.19,0xa0f8ff,0,.29-.054*n*n,r+.19*n);
          }
        }
        M.sph(g,1,sun,0,5.82,0);
      }else if(k===1){
        // Overlapping coves at different depths avoid coincident water surfaces.
        for(let j=-1;j<=1;j++){
          const q=group(g,11*j,0,2*Math.sin(4*j),j*.27);
          q.scale.x=1.28;
          pad(q,10.1,.08,stone);pad(q,9.47,.17+j*.012,lake);
          for(let n=0;n<7;n++)box(q,1+n%3,.027,.12,0x9ce8e3,Math.sin(n*4)*5,.26,n*1.7-5);
        }
        for(let n=-14;n<=14;n++){
          const y=.27+1.2*Math.cos(n*Math.PI/28);
          box(g,3.6,.2,.93,oak,0,y,n);
          for(const side of [-1,1]){
            if(n%2===0)cyl(g,.09,.13,1.13,ink,side*1.61,y+.53,n);
            box(g,.15,.13,1.05,bronze,side*1.61,y+1.07,n,{rx:.13*Math.sin(n*Math.PI/28)});
          }
        }
      }else if(k===2){
        pad(g,14,.14,sand);pad(g,8,.24,0x234960);ring(g,11,.25,mint,.31);
        for(let j=0;j<12;j++){
          const q=group(g,0,0,0,j*tau/12);
          box(q,.49,.08,2.1,bronze,0,.23,9.48);
          M.sph(q,.36,pearl,0,.51,11);
        }
        for(let j=0;j<3;j++){
          const q=group(g,0,0,0,tau*j/3);
          ring(q,6.3,6.62,[mint,pearl,bronze][j],.43).rotation.x=.37;
        }
        M.sph(g,2.3,sun,0,6.57,0);
      }else if(k===3){
        const stage=group(g,0,0,-5,0);
        pad(stage,6,.34,oak);
        for(let j=0;j<=14;j++){
          const q=group(stage,0,0,0,Math.PI*(.5+j/14));
          const h=4+3*Math.sin(j*Math.PI/14);
          cyl(q,.46,.51,h,j%2?pearl:bronze,0,h/2,5.7);
        }
        for(let j=0;j<3;j++)for(let n=-5;n<=5;n++){
          const q=group(stage,0,0,0,n*.195);
          box(q,1.54,.55,.87,oak,0,.42,9+j*2.6);
        }
      }else{
        pad(g,6,.14,sand);
        for(let j=0;j<8;j++){
          const q=group(g,0,0,0,tau*j/8);
          cyl(q,.16,.22,3.9,pearl,0,2,4);
          for(let n=0;n<3;n++)M.flowers(q,n-1,8+n,1.3,24,[0xf582a3,pearl,0xad83df],31*j+n);
          if(j%2)grove(q,0,14,2);
        }
        cyl(g,.8,5.7,2.6,0xb45454,0,5.08,0,{seg:8});
        M.sph(g,.47,sun,0,6.54,0);
      }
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
    const x=882+70*dx,z=-110+70*dz;
    const g=group(root,x,0,z,-Math.PI/2-a),c=colors[k];
    road([[882+11*dx,-110+11*dz],[882+29*dx-3*dz,-110+29*dz+3*dx],[x-19*dx,z-19*dz]],2,pearl,.17);
    pad(g,25,.07,0xcbe3be);pad(g,21,.16,0xf1dfbc);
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
    for(let s of [-1,1])for(let i=0;i<4;i++)grove(g,21*s,-10+i*6,k+i);
  }
  function station(x,z,rail){
    const g=group(root,x,0,z,0);
    box(g,32,rail?2.7:.68,16,pearl,0,rail?1.34:.33,0);
    for(let side of [-1,1]){
      for(let j=-1;j<=1;j++)cyl(g,.32,.41,7,ink,j*13,3.5,side*6.5);
      round(g,31,.72,4.4,.33,rail?blue:mint,0,7.2,side*6);
    }
    if(rail){
      for(let k=-4;k<=4;k++)box(g,32,.35,1.7,0x559bd3,0,9.6-k*k*.14,k*1.48,{rx:k*.18});
    }
    if(rail && M.loop)M.loop.terminal(g,x<300?'해솔역':'미래역');
    sign(g,(x<300?'해솔':'미래')+(rail?'역':' 터미널'),10,6.32,7.1);
  }
  function deck(x,rail){
    const u=Math.min(1,Math.max(0,(Math.min(x-240,500-x)-15)/60));
    const base=rail?2.8:.74;
    return base+(9-base)*u*u*(3-2*u);
  }
  function bridges(){
    for(let x of [240,500]){
      station(x,-110,true);station(x,-50,false);
      const cx=x===240?226:514,g=group(root,cx,0,-80,0);
      pad(g,10,.15,0xfad891);pad(g,4,.24,mint);ring(g,2.7,3,pearl,.52).rotation.x=.26;
      road([[x,-110],[cx,-91],[cx,-80],[cx,-67],[x,-50]],2);
    }
    road([[196,-81],[211,-81],[227,-80]],2);
    road([[205,-10],[222,-13],[228,-39],[240,-50]],4,0x586470);
    road([[500,-50],[514,-55],[527,-78],[548,-81]],4,0x586470);
    road([[500,-110],[513,-123],[530,-139],[548,-139]],2);
    for(const rail of [true,false]){
      const z=rail?-110:-50,y=rail?2.8:.74;
      // Leave a clear 8 m navigation channel with graded approaches.
      for(let x=240;x<500;x+=5){
        const l=deck(x,rail),r=deck(x+5,rail),slope={rz:Math.atan2(r-l,5)};
        const h=(r+l)/2,w=Math.hypot(5,r-l)+.015;
        box(root,w,.68,10,rail?ink:0x535f70,x+2.5,h-.34,z,slope);
        for(const s of [-1,1]){
          box(root,.19,1.12,.19,pearl,x,l+.56,z+s*4.85);
          box(root,w,.18,.24,pearl,x+2.5,h+1,z+s*4.85,slope);
          if(rail)for(const j of [-1,1])box(root,w,.15,.16,0xbec7d2,x+2.5,h+.13,z+s*1.7+j*.83,slope);
        }
        if(rail)for(const d of [1,3.5])box(root,.33,.09,6.7,0x8e7765,x+d,deck(x+d,rail)+.04,z);
        else box(root,3,.05,.14,0xffde80,x+2.5,h+.04,z,slope);
        if(x%20===0 && (x<300 || x>430))box(root,2.3,l-.6,7,pearl,x,(l-.6)/2,z);
      }
      for(let side of [-1,1]){
        const g=group(M.actors,0,y,z+side*1.7,side===1?0:Math.PI);
        if(rail && M.loop){M.loop.commuter(g,train.length);train.push(g);continue;}
        for(let j=rail?-1:0;j<=(rail?1:0);j++){
          const car=group(g,j*8.3,0,0,0);
          round(car,8,.76,2.85,.36,rail?pearl:sun,0,.63,0);
          round(car,7.93,1.52,2.73,.43,blue,0,1.72,0);
          round(car,8,.48,2.85,.21,rail?pearl:sun,0,2.61,0);
          for(let s of [-1,1])for(let k=-2;k<=2;k++)box(car,.12,1.54,.09,pearl,k*1.37,1.68,s*1.38);
          for(let s of [-1,1])for(let t of [-1,1])cyl(car,.43,.43,.29,ink,s*2.46,.43,t*1.33,{rx:Math.PI/2});
        }
        (rail?train:bus).push(g);
      }
    }
  }
  M.buildMirae=function(buildings){
    root=M.far;
    bridges();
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
      road([[x,-177],[x,-138],[x+1,-112],[x,-80],[x,-43]],1.85);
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
  M.cityFrame=function(w,dt){
    if(!w)return;
    if(last!==w.clock){
      works.forEach((g,i)=>{g.visible=i<((w.city||{}).stage||0);});
      const sales=w.city && w.city.books ? w.city.books[2] : 0;
      for(const stage of stages)stage.wing.visible=sales>=stage.threshold;elapsed=0;last=w.clock;}
    elapsed=Math.min(.6,elapsed+dt);
    const t=(last+elapsed)%7200,h=Math.floor(t/300),v=Math.max(0,Math.min(1,(t%300-30)/120));
    const f=h>=17?1:(h%2===0?v:1-v);
    for(const fleet of [train,bus])for(let i=0;i<2;i++){
      const x=240+260*(i?f:1-f),rail=fleet===train;
      fleet[i].position.set(x,deck(x,rail),rail?-110+(i?1:-1)*1.7:-50+(i?1:-1)*1.7);
      fleet[i].rotation.order='ZXY';
      fleet[i].rotation.z=Math.atan2(deck(x+1,rail)-deck(x-1,rail),2);
    }
    train.forEach((g,i)=>g.rotation.y=(!!i===(h%2===0))?0:Math.PI);
    orb.rotation.y+=dt*.44;
    for(const g of kids)g.visible=false;
    for(const kid of (w.city||{}).children||[]){
      const g=kids[kid.k],host=w.pets[(Math.floor(last/7200)+kid.k)%2===0?100+kid.k:44+kid.k];
      if(!host||host.atHome)continue;
      const angle=t*(.28+kid.mix[1]*.46)+kid.k;
      const radius=1.4+kid.mix[2]*1.4;
      g.visible=true;g.position.set(host.x+radius*Math.cos(angle),0,host.z+radius*Math.sin(angle));
      g.rotation.y=-angle;
    }
  };
})(window.MV,window.THREE);
