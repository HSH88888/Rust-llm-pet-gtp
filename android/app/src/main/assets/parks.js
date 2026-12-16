// Haesol greens. Preserve the shared 18 m footpath and the Rust navigation clearances.
(function(MV,T){
  'use strict';
  var tau=2*Math.PI, cream=0xffefcb, gold=0xffb535, ink=0x25375d;
  var palettes=[
    [0x70b651,0xec6896,0xffb4cc,0x428968],
    [0x51aeac,0x2088c9,0x96eced,0x16598e],
    [0x45417f,0x393a79,0xffcd62,0xb9b0fc],
    [0x90ad45,0xf1aa28,0xffdb52,0x6f9341],
    [0xcd756c,0x713563,0xffce72,0xc54f65],
    [0x5994c0,0x53a4d5,0xeefcff,0x7586d4]
  ];
  function oval(g,x,y,z,w,h,l,color,angle){
    var m=MV.sph(g,1,color,x,y,z,{sx:w,sy:h,sz:l,wseg:14,hseg:9});
    m.rotation.y=angle||0;
    return m;
  }
  function disk(g,r,y,h,c,n){
    return MV.cyl(g,r,r,h,c,0,y,0,{seg:n||48});
  }
  function hoop(g,r,t,c,y,tilt,spin){
    var m=new T.Mesh(new T.TorusGeometry(r,t,8,64),MV.mat(c,{rough:0.4}));
    m.position.y=y;
    m.rotation.set(tilt,spin||0,0,'YXZ');
    g.add(m);
  }
  function star(g,x,y,z,r,c){
    var shape=new T.Shape();
    for(var i=0;i<10;i++){
      var a=i*tau/10, rad=i%2?r*0.43:r;
      shape[i?'lineTo':'moveTo'](Math.sin(a)*rad,Math.cos(a)*rad);
    }
    shape.closePath();
    var mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:0.06,bevelEnabled:false}),MV.mat(c));
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y,z);
    g.add(mesh);
  }
  function lotus(g){
    disk(g,2.75,0.26,0.22,0x3cafa9);
    for(var layer=0;layer<3;layer++){
      for(var i=0;i<10-layer*2;i++){
        var p=MV.group(g,0,0,0,tau*i/(10-layer*2)+layer*0.35);
        var petal=oval(p,0,0.87+layer*0.66,1.45-layer*0.35,0.66,0.32,1.43,[0xdc4077,0xff84aa,0xffccd5][layer]);
        petal.rotation.x=-0.33-layer*0.31;
      }
    }
    oval(g,0,2.67,0,0.72,0.6,0.72,gold);
    for(var k=0;k<10;k++) oval(g,0.56*Math.cos(k*tau/10),3,0.56*Math.sin(k*tau/10),0.12,0.24,0.12,cream);
  }
  function whale(g){
    disk(g,2.68,0.28,0.3,0x319dd2);
    oval(g,-0.42,2.1,0,1.95,1.35,1.45,0x2766ad);
    oval(g,-0.62,1.68,0,1.74,1.02,1.41,0xcaeffa);
    oval(g,1.46,2.43,0,1.27,0.66,0.67,0x2766ad).rotation.z=0.55;
    [-1,1].forEach(function(s){
      oval(g,2.14,3.15,s*0.61,0.52,0.27,1.01,0x3382bb,-s*0.5);
      oval(g,-0.95,2.39,s*1.34,0.15,0.17,0.12,ink);
      oval(g,-1,2.45,s*1.43,0.055,0.055,0.055,0xffffff);
      oval(g,0.32,1.91,s*1.54,0.8,0.22,0.44,0x3488c9,-s*0.48);
      for(var j=0;j<9;j++) oval(g,-0.83+s*j*0.14,3.47+j*0.44-j*j*0.046,0,0.12,0.22,0.12,0x8deaff);
    });
    for(var i=0;i<14;i++) oval(g,2*Math.sin(i*0.45),0.53,2*Math.cos(i*0.45),0.6,0.37,0.6,0xdefaff);
  }
  function orrery(g){
    MV.cyl(g,0.44,1.78,1.5,ink,0,1,0,{seg:10});
    oval(g,0,3.3,0,1.05,1.05,1.05,gold);
    for(var i=0;i<3;i++){
      var frame=MV.group(g,0,3.3,0,i*1.05);
      frame.rotation.x=0.42+i*0.38;
      hoop(frame,2.1+i*0.28,0.105,[cream,gold,0x93eaf9][i],0,0);
      oval(frame,2.1+i*0.28,0,0,0.35,0.35,0.35,[0xf86283,0x56d6bd,0xb296f6][i]);
    }
  }
  function mill(g){
    MV.cyl(g,1.15,1.95,4.9,cream,0,2.65,0,{seg:12});
    MV.cone(g,1.85,1.9,0xb43a26,0,5.96,0,{seg:12});
    MV.box(g,1,1.66,0.25,0x764227,0,1.04,1.76);
    for(var j=0;j<8;j++){
      var wall=MV.group(g,0,0,0,j*tau/8);
      MV.box(wall,0.46,0.74,0.16,0x427887,0,2.96,1.5);
    }
    var rotor=MV.group(g,0,4.55,1.94);
    for(var i=0;i<4;i++){
      var blade=MV.group(rotor);
      blade.rotation.z=i*tau/4+0.69;
      MV.box(blade,0.16,3.1,0.17,0x773624,0,1.52,0);
      MV.box(blade,0.78,2.12,0.12,0xfff4cd,0.42,2.01,0);
      for(var b=0;b<5;b++) MV.box(blade,0.86,0.062,0.15,0xb27442,0.41,1+b*0.5,0);
    }
    oval(rotor,0,0,0,0.4,0.4,0.4,0xa43820);
  }
  function notes(g){
    disk(g,2.62,0.4,0.45,ink);
    disk(g,2.32,0.65,0.09,0xb34664);
    var pair=MV.group(g,0,0,0,-0.32);
    [-1,1].forEach(function(s){
      oval(pair,s*1.23-0.25,1.45+s*0.34,0,1.02,0.72,0.76,gold).rotation.z=0.32;
      MV.cyl(pair,0.2,0.2,3.75,gold,s*1.23+0.51,3.39+s*0.34,0);
    });
    MV.box(pair,2.95,0.93,0.43,gold,0.51,5.26,0,{rz:0.27});
    hoop(g,2.2,0.085,cream,0.78,Math.PI/2);
  }
  function crystals(g){
    for(var i=0;i<7;i++){
      var arm=MV.group(g,0,0,0,i*tau/6);
      var c=MV.group(arm,0,0.28,i?1.05:0);
      c.rotation.x=i?0.42:0;
      var h=i?1.6+(i%3)*0.59:4.8, r=i?0.65:1.03;
      MV.cyl(c,r,r*0.8,h,i%2?0x68bef4:0x798bec,0,h/2,0,{seg:6});
      MV.cone(c,r,r*1.45,0xd3fbff,0,h+r*0.725,0,{seg:6});
    }
  }
  var builders=[lotus,whale,orrery,mill,notes,crystals];
  MV.buildThemePark=function(root,d,x,z){
    var g=MV.group(root,x,0,z), p=palettes[d];
    g.name=['연꽃 정원','고래 물빛공원','별빛 천문공원','풍차 들판','멜로디 광장','수정 눈꽃공원'][d];
    disk(g,17.5,-0.04,0.11,p[0],96);
    // A different ground drawing for each park, visible even from the map camera.
    for(var i=0;i<12;i++){
      var a=(i+0.5)*tau/12, arm=MV.group(g,0,0,0,a);
      if(d===0){
        oval(arm,0,0.041,10.6,2.08,0.02,5.1,i%2?p[1]:p[2]);
        MV.flowers(arm,0,11,1.55,24,[cream,0xf34169,0xffac78],i+45);
      }else if(d===1){
        var wave=[];
        for(var w=0;w<=18;w++) wave.push([Math.sin(w*0.35+i)*1.2,5+w*0.61]);
        MV.ribbon(arm,wave,0.73,0.055,i%2?p[1]:p[2]);
        for(var j=0;j<4;j++) oval(arm,-1.4+j*0.64,0.17,13+Math.sin(j),0.35,0.35,0.35,j%2?cream:0xff8573);
      }else if(d===2){
        var orbit=7+(i*7%8);
        star(arm,0,0.06,orbit,i%2?1.34:0.91,i%2?p[2]:cream);
        star(arm,1,0.06,15,0.36,cream);
        var angle=tau/12, next=7+(((i+1)%12)*7%8);
        MV.ribbon(arm,[[0,orbit],[next*Math.sin(angle),next*Math.cos(angle)]],0.1,0.047,p[3]);
      }else if(d===3){
        for(var h=0;h<4;h++){
          var r=7+h*2.2;
          oval(arm,0,0.053,r,0.18*r,0.03,0.88,h%2?p[1]:p[2]);
          for(var b=0;b<5;b++){
            var u=(b-2)*r*0.063;
            MV.cyl(arm,0.045,0.05,0.65,p[3],u,0.35,r,{seg:5});
            oval(arm,u,0.76,r,0.31,0.22,0.33,0xffcb18);
            oval(arm,u,0.94,r,0.16,0.09,0.16,0x88452e);
          }
        }
      }else if(d===4){
        for(var key=0;key<4;key++){
          var piano=MV.group(arm,0,0,0,(key-1.5)*tau/48);
          MV.box(piano,1.5,0.045,3.3,cream,0,0.064,13);
          if((i*4+key)%7!==2&&(i*4+key)%7!==6) MV.box(piano,0.73,0.06,1.9,ink,0.77,0.112,12.2);
        }
        oval(arm,0,0.065,8.5,0.84,0.03,1.55,i%2?p[1]:p[2]);
      }else if(i%2===0){
        MV.box(arm,0.84,0.04,12,p[2],0,0.05,10);
        for(var n=0;n<3;n++) [-1,1].forEach(function(s){
          MV.box(arm,0.55,0.04,4,p[2],s*1.4,0.05,8+n*2.7,{ry:s*0.82});
        });
        star(arm,0,0.08,15,1.1,p[1]);
      }
    }
    function loop(radius,width,color,y){
      var pts=[];
      for(var k=0;k<96;k++) pts.push([radius*Math.sin(k*tau/96),radius*Math.cos(k*tau/96)]);
      MV.ribbon(g,pts,width,y,color,{closed:true,rough:1});
    }
    loop(18,1.35,0xead29f,0.055);
    loop(4,1.03,cream,0.092);
    if(d===2||d===4) [6,10.6,15.7].forEach(function(r){loop(r,0.10,p[2],0.07);});
    for(var side=0;side<4;side++){
      var lane=MV.group(g,0,0,0,side*tau/4), pts=[];
      for(var v=0;v<=18;v++) pts.push([Math.sin(v*Math.PI/18)*[0.8,-1.45,0,1.6,0,-0.46][d],4+14*v/18]);
      MV.ribbon(lane,pts,0.69,0.142,d===1?0xf3cf90:cream);
    }
    disk(g,2.83,0.14,0.26,p[3]);
    builders[d](g);
    // Match the landmark footprint where the former pond blocked the route.
    var bed=MV.group(g,-8.5,0,8);
    if(d===1 && MV.gardenPond) MV.gardenPond([x-8.5,z+8]);
    else {
      oval(bed,0,0.19,0,3.9,0.25,2.9,p[3]);
      for(var q=0;q<12;q++){
        var t=q*tau/12;
        oval(bed,3.1*Math.sin(t),0.48,2.1*Math.cos(t),0.55,0.48,0.55,q%2?p[2]:cream);
      }
      if(d===2||d===5) star(bed,0,0.48,0,1.92,p[2]);
      else MV.flowers(bed,0,0,1.8,42,[cream,p[1],p[2]],76);
    }
    return g;
  };
})(window.MV,window.THREE);
