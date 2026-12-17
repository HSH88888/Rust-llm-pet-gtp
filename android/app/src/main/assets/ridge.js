// 솔빛산. The local +Z axis points downhill, towards the village.
(function(M,T){
  'use strict';
  const pi=Math.PI, tau=2*pi, group=M.group, box=M.box, cyl=M.cyl;
  const stone=0xe6ceab, white=0xfff7df, slate=0x354861, cedar=0x873b26;
  const gold=0xffbd47, aqua=0x267985, glass=0x286899;
  let root;
  const step=3, size=88, heights=new Float32Array((size+1)**2);
  const trails=[];
  let seed=63;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}
  function smooth(a,b,d){let t=Math.min(1,Math.max(0,(d-a)/(b-a)));return t*t*(3-2*t);}
  function hill(x,z){
    let ridge=Math.max(0,1-Math.hypot(x/116,z/91));
    let h=65*ridge**1.44;
    for(const [px,pz,r,y] of [[-51,-14,47,34],[48,-19,53,31],[14,-48,42,24]]){
      h+=y*Math.max(0,1-Math.hypot(x-px,z-pz)/r)**1.45;
    }
    h+=Math.min(1,h/10)*(1.9*Math.sin(x*.19+z*.13)+1.1*Math.cos(z*.33)+rand()*1.4);
    h*=1-smooth(59,84,z);
    // Level the two foothill gardens and the temple terrace.
    for(const s of [-1,1])h*=smooth(20,36,Math.hypot(x-s*59,z-79));
    h=21+(h-21)*smooth(19,43,Math.hypot(x,z-43));
    return 61+(h-61)*smooth(6,14,Math.hypot(x,z));
  }
  function mesh(parent,verts,indices,mat,colors){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);m.receiveShadow=true;m.userData.noMerge=true;
    parent.add(m);return m;
  }
  function terrain(){
    const v=[],idx=[],colors=[];
    for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
      let x=(i-size/2)*step,z=(j-size/2)*step,k=j*(size+1)+i;
      let h=heights[k]=hill(x,z);
      v.push(x,h-0.14,z);
      let color=new T.Color(0x65aa43).lerp(new T.Color(0x246244),smooth(0,26,h))
        .lerp(new T.Color(0x818b82),smooth(28,48,h)).lerp(new T.Color(0xe1ebe6),smooth(49,61,h));
      color.multiplyScalar(.91+.12*rand());colors.push(color.r,color.g,color.b);
      if(i && j)idx.push(k-size-2,k-1,k-size-1,k,k-size-1,k-1);
    }
    mesh(root,v,idx,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1}),colors);
  }
  // Interpolate the actual triangles for the path, trees and camera.
  function ground(x,z){
    let u=x/step+size/2,v=z/step+size/2,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=size||j>=size)return 0;
    u-=i;v-=j;
    const k=j*(size+1)+i,a=heights[k],b=heights[k+1],c=heights[k+size+1],d=heights[k+size+2];
    return u+v<=1?a+(b-a)*u+(c-a)*v:d+(b-d)*(1-v)+(c-d)*(1-u);
  }
  M.ridgeHeight=(x,z)=>ground(80-x,243-z);
  function trail(points,w){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],0,p[1])));
    const v=[],idx=[],n=Math.ceil(curve.getLength()*2.4);
    for(let i=0;i<=n;i++){
      let p=curve.getPointAt(i/n),t=curve.getTangentAt(i/n);
      trails.push([p.x,p.z]);
      for(let j=0;j<=6;j++){
        let f=(j-3)*w/3,x=p.x+t.z*f,z=p.z-t.x*f,k=v.length/3;
        v.push(x,ground(x,z)+.19,z);
        if(i&&j)idx.push(k-8,k-1,k-7,k,k-7,k-1);
      }
    }
    mesh(root,v,idx,new T.MeshStandardMaterial({color:0xeac388,side:T.DoubleSide,roughness:1}));
  }
  function garden(x,z,r){
    const g=group(root,x,ground(x,z),z,0);
    cyl(g,r,r+.6,.45,0x93b757,0,.09,0,{seg:48});
    cyl(g,r-2,r-1.8,.23,0xdbbc88,0,.26,0,{seg:48});
    for(const s of [-1,1]){
      for(let i=0;i<5;i++){
        let a=.38+i*.45;
        pine(g,s*Math.sin(a)*(r-.9),.29,Math.cos(a)*(r-.9),3+rand()*2);
      }
      for(let i=0;i<12;i++){
        let a=.36+i*.071;
        M.sph(g,.65,0x408947,s*Math.sin(a)*(r-3),.59,Math.cos(a)*(r-3));
        M.sph(g,.26,i%2?0xff919f:0xffdb58,s*Math.sin(a)*(r-3),1.14,Math.cos(a)*(r-3));
      }
    }
    return g;
  }
  function pine(g,x,y,z,h){
    cyl(g,.16,.26,h*.58,0x714328,x,y+h*.19,z,{seg:6});
    for(let k=0;k<3;k++)M.cone(g,h*(.31-k*.057),h*.56,[0x18523e,0x277451,0x429357][k],x,y+h*(.43+k*.19),z,{seg:7});
  }
  function cross(g,x,y,z,s){
    box(g,.21*s,2.6*s,.21*s,gold,x,y+1.2*s,z);
    box(g,1.57*s,.22*s,.23*s,gold,x,y+1.68*s,z);
  }
  function arch(g,x,y,z,w,h,color){
    box(g,w,h-w*.5,.16,color,x,y+(h-w*.5)/2,z);
    cyl(g,w/2,w/2,.17,color,x,y+h-w*.5,z,{rx:pi/2,seg:20});
  }
  function gable(g,w,h,d,wall,roof){
    box(g,w,h,d,wall,0,h/2+.4,0);
    const shape=new T.Shape();shape.moveTo(-w/2,0);shape.lineTo(0,w*.39);shape.lineTo(w/2,0);
    const top=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),M.mat(wall));
    top.position.set(0,h+.39,-d/2);g.add(top);
    for(const s of [-1,1]){
      box(g,w*.71,.42,d+1.1,roof,s*w*.26,h+.43+w*.187,0,{rz:-s*.663});
      const side=group(g,s*w/2,0,0,s*pi/2);
      for(let i=-2;i<=2;i++){
        const x=i*d/5.4;
        arch(side,x,1.8,.05,1.7,h*.61,slate);
        arch(side,x,2,.15,1.33,h*.54,0x458eb2);
        box(side,.12,h*.49,.15,stone,x,2+h*.24,.26);
      }
    }
  }
  function cathedral(){
    const g=garden(-59,79,17);
    gable(g,12,11,17,stone,slate);
    for(const s of [-1,1]){
      const t=group(g,s*6.6,0,6,0);
      box(t,4.1,15,4.6,0xccab82,0,7.84,0);
      for(const y of [1,9,15.4])box(t,4.6,.5,5,white,0,y,0);
      for(const y of [3,10.2])arch(t,0,y,2.34,1.95,4,glass);
      for(const k of [-1,1])box(t,.4,14,.48,white,k*1.8,7.55,2.28);
      M.cone(t,3.37,8.1,slate,0,19.61,0,{seg:4,ry:pi/4});
      cross(t,0,23.54,0,.92);
    }
    cross(g,0,16,0,.82);
    arch(g,0,.4,8.57,4.6,6.1,white);arch(g,0,.4,8.72,3.8,5.6,cedar);
    box(g,.09,5.25,.12,gold,0,3.03,8.84);
    const rose=group(g,0,9.6,8.72,0);
    cyl(rose,2.75,2.75,.2,white,0,0,0,{rx:pi/2,seg:32});
    cyl(rose,2.47,2.47,.21,slate,0,0,.09,{rx:pi/2,seg:32});
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      const petal=M.sph(rose,1,[0x4bb6db,0xd35272,0x8584de][i%3],1.52*Math.sin(a),1.52*Math.cos(a),.22);
      petal.scale.set(.34,.79,.1);petal.rotation.z=-a;
    }
    M.sph(rose,.62,gold,0,0,.28);
    M.textPlane(g,['은빛성당'],4.1,0,6.41,8.97,{px:92,color:'#fff2ce',bg:'#503932'});
  }
  function chapel(){
    const g=garden(59,79,15);
    gable(g,9,6.9,13,white,0xa6382c);
    arch(g,0,.4,6.58,3.1,4.5,aqua);
    arch(g,0,.4,6.73,2.54,4,cedar);
    for(const s of [-1,1])arch(g,s*3,2,6.56,1.1,3.4,glass);
    const bell=group(g,0,0,3,0);
    box(bell,3,3,3,white,0,10,0);
    for(const s of [-1,1])for(const k of [-1,1])box(bell,.35,2.9,.35,white,s*1.3,12.75,k*1.3);
    cyl(bell,.4,.97,1.55,gold,0,12.6,0,{seg:12});
    M.cone(bell,2.7,4.5,0xad3830,0,16.29,0,{seg:4,ry:pi/4});
    cross(bell,0,18.45,0,1.1);
    M.textPlane(g,['새봄교회'],4.6,0,5.94,6.8,{px:96,bg:'#24594c',color:'#fff9dc'});
    for(const s of [-1,1])for(let i=0;i<3;i++){
      let x=s*7,z=-3+i*4;
      cyl(g,.18,.28,3,cedar,x,1.7,z);
      M.sph(g,1.75,0xffa0b4,x,3.88,z);
      M.sph(g,1.12,0xffc9ca,x+s,3.54,z+.86);
    }
  }
  // A curved tiled roof with lifted corners and a raised central ridge.
  function eaves(g,w,d,y,rise){
    for(const s of [-1,1]){
      const v=[],idx=[];
      function point(u,t){
        return new T.Vector3(u*(w-.15*w*(1-t)),y+rise*(1-t)**1.8+
          .17*rise*Math.pow(u,4)*(1+1.4*t),s*t*d);
      }
      for(let i=0;i<=8;i++)for(let j=0;j<=24;j++){
        let p=point(j/12-1,i/8),k=v.length/3;v.push(p.x,p.y,p.z);
        if(i&&j)idx.push(k-26,k-1,k-25,k,k-25,k-1);
      }
      mesh(g,v,idx,new T.MeshStandardMaterial({color:0x2b3c4d,side:T.DoubleSide,roughness:.83}));
      for(let i=0;i<=24;i++){
        const pts=[];
        for(let k=0;k<=8;k++)pts.push(point(i/12-1,k/8));
        g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),8,.081,5,false),M.mat(0x506779)));
        let p=pts[8];M.sph(g,.115,gold,p.x,p.y,p.z);
      }
      for(let j=0;j<24;j++){
        let p=point((j+.5)/12-1,1);
        box(g,w/11,.25,.28,j%2?cedar:0x19736a,p.x,p.y-.17,p.z);
      }
    }
    box(g,w*1.74,.36,.45,slate,0,y+rise+.12,0);
  }
  function temple(){
    const g=garden(-310,0,17),hall=group(g,0,0,-3,0);
    g.scale.setScalar(10);
    g.rotation.y=pi/2;
    box(hall,18,1.1,11,0xb0a893,0,.88,0);
    box(hall,17,.28,10.4,stone,0,1.5,0);
    box(hall,14.8,4.4,7.4,0x975336,0,3.81,0);
    for(let j=-2;j<=2;j++){
      box(hall,2.67,3.58,.2,0x186d60,j*2.94,3.48,3.84);
      for(let k=-2;k<=2;k++)box(hall,.39,2.54,.14,0xeab963,j*2.94+k*.472,3.87,3.99);
      for(let k=0;k<5;k++)box(hall,2.5,.075,.1,0x175c54,j*2.94,2.92+k*.48,4.1);
    }
    for(let j=0;j<=5;j++)for(const s of [-1,1]){
      const x=(j-2.5)*3.08;
      cyl(hall,.27,.35,5,cedar,x,3.96,s*4.59,{seg:10});
      box(hall,1.23,.37,1.74,0x1b8874,x,5.87,s*4.6);
      box(hall,.87,.31,2.55,0xd38b35,x,6.19,s*4.6);
    }
    for(const s of [-1,1])box(hall,18,.55,1,0x246457,0,6.4,s*5);
    box(hall,16,1.05,7,cedar,0,6.77,0);
    eaves(hall,10.6,6.3,6.68,3.74);
    M.textPlane(hall,['솔빛사'],4.3,0,5.55,6.38,{px:105,color:'#ffd779',bg:'#332721'});
    for(let i=0;i<5;i++)box(hall,5,.23,.67,stone,0,1.36-i*.22,5.74+i*.65);
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        const x=s*(3.8+i*.54),z=5.3+i*2.1;
        cyl(g,.07,.1,2.6,cedar,x,1.62,z);
        M.sph(g,.45,i%2?0xffb433:0xf1514e,x,3,z);
        cyl(g,.19,.2,.17,gold,x,3.44,z);
      }
    }
    const pagoda=group(g,-9,0,6,pi/4);
    for(let i=0;i<3;i++){
      const r=2.24-i*.36;
      box(pagoda,r,1.3,r,stone,0,1+i*1.98,0);
      cyl(pagoda,r*.5,r*1.18,.69,0x777b7e,0,1.96+i*1.98,0,{seg:4,ry:pi/4});
    }
    M.cone(pagoda,.5,1.8,gold,0,7,0,{seg:8});
    const pavilion=group(g,9,0,6,0);
    for(let x of [-1.6,1.6])for(let z of [-1.5,1.5])cyl(pavilion,.19,.23,3.6,cedar,x,2,z);
    cyl(pavilion,.72,1.05,2.1,0x60795d,0,2.55,0,{seg:16});
    eaves(pavilion,2.8,2.6,3.8,1.53);
  }
  M.buildRidge=function(){
    root=group(M.far,80,0,243,pi);
    terrain();
    trail([[-56,111],[-60,99],[-59,93],[-34,88],[0,86],[28,89],[54,92],[59,91]],1.6);
    trail([[0,86],[-9,79],[12,72],[3,64],[0,57]],1.12);
    trail([[0,57],[0,46],[18,54],[29,41],[36,27],[21,25],[11,19],[24,13],[15,7],[0,3]],1);
    trail([[-71,86],[-103,79],[-121,51],[-128,19],[-140,0]],3.5);
    for(let i=0;i<16;i++)box(root,1.35,.26+i*.23,21,stone,-140-i*1.3,i*.115,0);
    cathedral();chapel();temple();
    const top=group(root,0,61,0,0);
    cyl(top,4.2,4.5,.58,0xb88858,0,.33,0,{seg:12});
    for(let k=0;k<6;k++){
      let a=tau*k/6;
      cyl(top,.17,.23,3.6,cedar,2.9*Math.cos(a),2.36,2.9*Math.sin(a));
    }
    cyl(top,3.4,4.2,.43,0x39826f,0,4.06,0,{seg:6});
    M.cone(top,4.8,2.98,slate,0,5.69,0,{seg:6});
    M.sph(top,.32,gold,0,7.24,0);
    M.textPlane(top,['솔빛산'],3.2,0,3.47,3.11,{bg:'#47352a',color:'#ffda80'});
    for(let i=0;i<580;i++){
      const x=215*rand()-107.5,z=173*rand()-82,h=ground(x,z);
      if(h<.6||h>42||Math.hypot(x,z-43)<19||Math.hypot(Math.abs(x)-59,z-79)<19)continue;
      if(trails.some(p=>Math.abs(p[0]-x)<3.2&&Math.abs(p[1]-z)<3.2))continue;
      if(h>33||rand()<.18){
        const rock=new T.Mesh(new T.DodecahedronGeometry(1),M.mat(0x818681,{flat:true}));
        rock.scale.set(1+rand()*2,1+rand()*3,1.5);rock.position.set(x,h,z);root.add(rock);
      }else pine(root,x,h,z,2.6+rand()*4);
    }
  };
  const views={cathedral:[-59,79,10,56,.3,.36],church:[59,79,8,48,-.32,.35],
    temple:[-310,0,40,393,pi/2+.27,.44],mountain:[0,27,0.6,258,-.14,.58],summit:[0,0,3,28,-.68,.37]};
  M.ridgeView=function(name,c,aspect){
    if(!Object.hasOwnProperty.call(views,name))return false;
    const [x,z,y,d,a,e]=views[name];
    c.tx=80-x;c.tz=243-z;c.ty=y;c.az=pi+a;c.el=e;
    c.dist=d*Math.max(1,(name==='mountain'?1.25:.86)/aspect);return true;
  };
  M.pickRidge=function(ray){
    if(ray.direction.y>=0)return false;
    for(const name of ['summit','temple','cathedral','church']){
      const [x,z]=views[name],t=(ground(x,z)-ray.origin.y)/ray.direction.y;
      if(t>0 && Math.hypot(ray.origin.x+t*ray.direction.x-80+x,ray.origin.z+t*ray.direction.z-243+z)<(name==='summit'?6:name==='temple'?170:18)){
        window.PetApp.look(name);return true;
      }
    }
    return false;
  };
})(window.MV,window.THREE);
