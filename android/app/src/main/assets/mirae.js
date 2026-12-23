// Stations and timetables share metre coordinates and village seconds with cities.rs.
(function(M,T){
  'use strict';
  const group=M.group,box=M.box,cyl=M.cyl,round=M.rbox,tau=Math.PI*2;
  const pearl=0xf9f8ee,blue=0x236387,mint=0x19b6a5,ink=0x243956,sun=0xffae35;
  const colors=[mint,0x588ed8,0xee8660,0x7275bb,0x2a9d78];
  let root,train=[],bus=[],kids=[],boat,orb,last=-1,elapsed=0;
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
  function quarter(d,buildings){
    const x=548+d%5*66,z=d<5?-187:-33,c=colors[d%5],g=group(root,x,0,z,0);
    pad(g,27,.02,0x92c468);pad(g,19.9,.11,0xf0e1bb);pad(g,16.4,.19,0x90d98a);
    for(let j=0;j<10;j++){
      const a=tau*(j+.5)/10,dx=Math.sin(a),dz=Math.cos(a),id=100+d*10+j;
      const h=group(g,23*dx,0,23*dz,a+Math.PI);
      box(h,2.2,.12,4,pearl,0,.13,2.7);
      round(h,5.7,3.2,4.8,.74,pearl,0,1.71,0);
      round(h,5.79,1.26,4.93,.53,blue,0,2.22,0);
      round(h,6.03,.51,5.23,.22,c,0,3.37,0);
      box(h,1.19,2.35,.2,ink,0,1.25,2.45);
      box(h,.92,1.81,.15,0xffd380,0,1.22,2.6);
      if((d+j)%3===0){
        round(h,3.9,1.9,3.4,.56,pearl,0,4.47,-.5);
        box(h,2.86,.9,.1,blue,0,4.52,1.22);
      }else box(h,3.3,.13,2.41,0x355980,0,3.73,0,{rx:-.08});
      buildings.push({id:buildings.length,kind:'house',house:id,name:'미래시 '+(id-99)+'호',x:x+23*dx,z:z+23*dz,w:5.8,d:5,yaw:a+Math.PI,color:c});
      if(j%5)grove(g,13*dx,13*dz,j+d);
    }
    pad(g,6,.28,pearl);pad(g,5,.36,0x48bcca);
    const sculpture=group(g,0,0,0,d);
    ring(sculpture,2.95,3.36,c,.39).rotation.x=d*.31;
    M.sph(g,1.03,sun,0,3,0);
    road([[x,z],[x+2,z+(d<5?10:-10)],[x,z+(d<5?30:-30)],[x,z< -100?-139:-81]],1.4,0xf9e8c4,.32);
  }
  function campus(k){
    const x=548+66*k,g=group(root,x,0,-110,0),c=colors[k];
    pad(g,25,.07,0xcbe3be);pad(g,21,.16,0xf1dfbc);
    if(k===0){
      for(const s of [-1,1]) {
        round(g,11,6,20,1.6,pearl,14*s,3.25,0);
        for(let j=0;j<6;j++)box(g,8,.25,1.4,blue,14*s,6.36,j*3-7.5);
      }
      for(let i=0;i<5;i++)cyl(g,.5,.62,7,pearl,i*3-6,3.72,5);
      box(g,18,7,8,blue,0,3.6,-1);box(g,21,.9,15,pearl,0,7.2,0);
      cyl(g,2,4,4,c,0,9.4,0);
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
    sign(g,['미래대학교','로봇연구원','핵융합 센터','생태 온실','정밀부품 공장'][k],14,4,16);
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
    sign(g,(x<300?'해솔':'미래')+(rail?'역':' 터미널'),10,6.32,7.1);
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
      box(root,260,.68,10,rail?ink:0x535f70,370,y-.34,z);
      for(let x=260;x<500;x+=20){
        box(root,2.3,y,7,pearl,x,y/2,z);
        for(let s of [-1,1]){
          box(root,.24,1.2,.24,pearl,x,y+.6,z+s*4.85);
          if(rail){
            box(root,.54,7,.54,0x146455,x,y+3.5,z+s*4.8);
            box(root,21.1,.49,.49,0x22846c,x+10,y+3.5,z+s*4.8,{rz:(x%40?1:-1)*.337});
          }
        }
      }
      for(let s of [-1,1]){
        box(root,260,.32,.33,pearl,370,y+1,z+s*4.85);
        if(rail){
          box(root,240,.55,.59,0x16715e,370,y+7,z+s*4.8);
          for(let j of [-1,1])box(root,260,.15,.16,0xbec7d2,370,y+.13,z+s*1.7+j*.83);
        }
      }
      if(rail)for(let x=245;x<500;x+=2)box(root,.33,.09,6.7,0x8e7765,x,y+.04,z);
      else for(let x=245;x<500;x+=6)box(root,3,.05,.14,0xffde80,x,y+.04,z);
      for(let side of [-1,1]){
        const g=group(M.actors,0,y,z+side*1.7,side===1?0:Math.PI);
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
    boat=group(M.actors,370,.3,-80,0);
    round(boat,5,1.3,12,.55,pearl,0,.65,0);
    round(boat,4,2.3,7,.61,blue,0,2,0);
    round(boat,4.6,.43,8,.19,sun,0,3.25,0);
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
    for(let i=0;i<10;i++)quarter(i,buildings);
    for(let i=0;i<5;i++)campus(i);
    for(let i=0;i<=5;i++){
      const x=515+i*66;
      road([[x,-187],[x,-138],[x+1,-112],[x,-80],[x,-33]],1.85);
    }
    for(let i=0;i<68;i++)grove(root,523+i*4.6,-224+3*Math.sin(i*.37),i);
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
    if(last!==w.clock){elapsed=0;last=w.clock;}
    elapsed=Math.min(.6,elapsed+dt);
    const t=(last+elapsed)%7200,h=Math.floor(t/300),v=Math.max(0,Math.min(1,(t%300-30)/120));
    const f=h>=17?1:(h%2===0?v:1-v);
    for(const fleet of [train,bus])for(let i=0;i<2;i++)fleet[i].position.x=240+260*(i?f:1-f);
    boat.position.z=-80+13*Math.sin(t*.05);boat.position.x=364+(boat.position.z+80)*.52;
    boat.rotation.y=.49;orb.rotation.y+=dt*.44;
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
