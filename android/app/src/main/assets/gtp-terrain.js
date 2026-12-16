/* GTP stage 2: Rust owns world generation; JS only streams and renders chunk data. */
(function (global) {
  'use strict';
  var SIZE = 128, CORE = 640, RADIUS = 6, MAX_CHUNK = 8000000;
  var PAN_LIMIT = MAX_CHUNK * SIZE - 2048;
  var current = null;
  function available() { return !!(global.Android && typeof global.Android.terrainRequest === 'function'); }
  function key(x,z) { return x + ':' + z; }
  function core(x,z) { return x >= -CORE/SIZE && x < CORE/SIZE && z >= -CORE/SIZE && z < CORE/SIZE; }
  function plan(x,z) {
    var cx=Math.floor(x/SIZE), cz=Math.floor(z/SIZE), list=[];
    for(var dz=-RADIUS;dz<=RADIUS;dz++) for(var dx=-RADIUS;dx<=RADIUS;dx++){
      var a=cx+dx,b=cz+dz;
      if(Math.abs(a)>MAX_CHUNK||Math.abs(b)>MAX_CHUNK||core(a,b)) continue;
      list.push({x:a,z:b,k:key(a,b),d:dx*dx+dz*dz});
    }
    list.sort(function(a,b){return a.d-b.d||a.x-b.x||a.z-b.z;});
    return list;
  }
  function origin(x,z){
    return Math.max(Math.abs(x),Math.abs(z))<2048?[0,0]:[Math.floor(x/SIZE)*SIZE,Math.floor(z/SIZE)*SIZE];
  }
  function triHeight(h,n,size,x,z) {
    var u=Math.max(0,Math.min(n,x/size*n)),v=Math.max(0,Math.min(n,z/size*n));
    var i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v));
    u-=i;v-=j;var a=h[j*(n+1)+i],b=h[j*(n+1)+i+1],d=h[(j+1)*(n+1)+i],e=h[(j+1)*(n+1)+i+1];
    return u+v<=1?a+(b-a)*u+(d-a)*v:e+(d-e)*(1-u)+(b-e)*(1-v);
  }
  // Logical world coordinates never change. Rebase only the draw pass; restore before
  // raycasting, audio, robot updates and overlay projection. Also shift light targets.
  function renderAtOrigin(renderer,scene,camera,ox,oz){
    if(!ox&&!oz){renderer.render(scene,camera);return;}
    var objects=scene.children.slice();if(objects.indexOf(camera)<0)objects.push(camera);
    var old=objects.map(function(o){return [o.position.x,o.position.z];});
    try{
      objects.forEach(function(o){o.position.x-=ox;o.position.z-=oz;});
      renderer.render(scene,camera);
    }finally{
      objects.forEach(function(o,i){o.position.x=old[i][0];o.position.z=old[i][1];});
      scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    }
  }
  function create(MV,bridge){
    var active=!!(bridge&&typeof bridge.terrainRequest==='function');
    var loaded=new Map(), desired=new Map(), failed=new Map(), queue=[];
    var lastCell='',pending=null,serial=0,enabled=true,lastOrigin=[0,0],fallback=null,shared=null;
    var T=global.THREE, scene=MV.scene;
    function materials(){
      if(shared)return shared;
      shared={
        terrain:new T.MeshStandardMaterial({vertexColors:true,roughness:0.95,metalness:0}),
        trunkGeo:new T.CylinderGeometry(0.15,0.24,2.1,6),
        pineGeo:new T.ConeGeometry(1.6,4.5,7),leafGeo:new T.IcosahedronGeometry(1.65,1),
        trunk:new T.MeshStandardMaterial({color:0x66513b,roughness:1}),
        pine:new T.MeshStandardMaterial({color:0x396f42,roughness:0.93}),
        leaf:new T.MeshStandardMaterial({color:0x60934b,roughness:0.93})
      };return shared;
    }
    function make(data){
      var n=data.steps,count=(n+1)*(n+1),m=materials();
      if(n!==16||data.size!==SIZE||!Array.isArray(data.h)||data.h.length!==count||
         !Array.isArray(data.n)||data.n.length!==count*3||!Array.isArray(data.c)||data.c.length!==count*3||
         !Array.isArray(data.trees)||data.trees.length>36||
         !data.h.concat(data.n,data.c).every(Number.isFinite)||
         !data.trees.every(function(t){return Array.isArray(t)&&t.length===5&&t.every(Number.isFinite);}))throw Error('Invalid terrain payload');
      var pos=new Float32Array(count*3),idx=new Uint16Array(n*n*6),p=0;
      for(var z=0;z<=n;z++)for(var x=0;x<=n;x++){var k=(z*(n+1)+x)*3;pos[k]=x/n*SIZE;pos[k+1]=data.h[k/3];pos[k+2]=z/n*SIZE;}
      for(var j=0;j<n;j++)for(var i=0;i<n;i++){var a=j*(n+1)+i,b=a+1,d=a+n+1,e=d+1;idx[p++]=a;idx[p++]=d;idx[p++]=b;idx[p++]=b;idx[p++]=d;idx[p++]=e;}
      var geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.Float32BufferAttribute(data.n,3));geo.setAttribute('color',new T.Float32BufferAttribute(data.c,3));geo.setIndex(new T.BufferAttribute(idx,1));geo.computeBoundingSphere();
      var group=new T.Group(),mesh=new T.Mesh(geo,m.terrain),trees=new T.Group();
      group.position.set(data.cx*SIZE,0,data.cz*SIZE);mesh.receiveShadow=true;group.add(mesh);group.add(trees);
      var dummy=new T.Object3D(), all=data.trees, pine=all.filter(function(t){return t[4]===1;}), leaf=all.filter(function(t){return t[4]!==1;});
      function instances(arr,geometry,material,y,kind){
        if(!arr.length)return;
        var inst=new T.InstancedMesh(geometry,material,arr.length);
        arr.forEach(function(t,i){var s=t[3];dummy.position.set(t[0],t[1]+y*s,t[2]);dummy.scale.set(s,s*(kind===2?0.85:1),s);dummy.rotation.set(0,(i*2.399963)%6.283,0);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});
        inst.instanceMatrix.needsUpdate=true;inst.frustumCulled=false;inst.castShadow=false;inst.receiveShadow=false;trees.add(inst);
      }
      instances(all,m.trunkGeo,m.trunk,1.05,0);instances(pine,m.pineGeo,m.pine,3.8,1);instances(leaf,m.leafGeo,m.leaf,3.0,2);
      scene.add(group);
      return {group:group,geo:geo,mesh:mesh,trees:trees,h:data.h,n:n,cx:data.cx,cz:data.cz};
    }
    function remove(k,v){scene.remove(v.group);v.geo.dispose();v.trees.children.forEach(function(o){if(typeof o.dispose==='function')o.dispose();});loaded.delete(k);}
    function ensureFallback(){
      if(fallback)return;
      // Low placeholder only: avoids blank sky through chunks awaiting generation.
      var g=new T.PlaneGeometry(SIZE*(RADIUS*2+3),SIZE*(RADIUS*2+3));
      fallback=new T.Mesh(g,new T.MeshStandardMaterial({color:0x7fb857,roughness:1}));
      fallback.rotation.x=-Math.PI/2;fallback.position.y=-0.18;scene.add(fallback);
      if(scene.fog){scene.fog.near=340;scene.fog.far=730;}
      [MV.fill,MV.warm].forEach(function(l){if(l&&l.target&&!l.target.parent)scene.add(l.target);});
    }
    function update(camera,outdoors){
      if(!active)return;
      enabled=outdoors;
      if(!outdoors){if(fallback)fallback.visible=false;loaded.forEach(function(v){v.group.visible=false;});return;}
      ensureFallback();fallback.visible=true;
      var cx=Math.floor(camera.position.x/SIZE),cz=Math.floor(camera.position.z/SIZE),cell=key(cx,cz);
      fallback.position.x=(cx+0.5)*SIZE;fallback.position.z=(cz+0.5)*SIZE;
      if(cell!==lastCell){
        lastCell=cell;queue=plan(camera.position.x,camera.position.z);
        desired=new Map(queue.map(function(v){return [v.k,v];}));
        loaded.forEach(function(v,k){if(!desired.has(k))remove(k,v);});
        failed.forEach(function(v,k){if(!desired.has(k))failed.delete(k);});
      }
      loaded.forEach(function(v){
        var dx=(v.cx+0.5)*SIZE-camera.position.x,dz=(v.cz+0.5)*SIZE-camera.position.z,d2=dx*dx+dz*dz;
        v.group.visible=true;v.trees.visible=d2<430*430;
        v.mesh.receiveShadow=d2<220*220;
        v.trees.children.forEach(function(o){o.castShadow=d2<140*140;});
      });
      var now=global.performance?global.performance.now():Date.now();
      if(pending&&now-pending.at>12000){failed.set(pending.k,now+2000);pending=null;}
      if(pending)return;
      for(var i=0;i<queue.length;i++){
        var q=queue[i];if(loaded.has(q.k)||(failed.get(q.k)||0)>now)continue;
        serial=serial>=2147483646?1:serial+1;
        pending={id:serial,k:q.k,x:q.x,z:q.z,at:now};
        try{if(!bridge.terrainRequest(serial,q.x,q.z)){pending=null;failed.set(q.k,now+250);}}catch(e){pending=null;failed.set(q.k,now+2000);}
        break; // at most one request per animation frame
      }
    }
    function deliver(id,payload){
      if(!pending||pending.id!==id)return;
      var q=pending;pending=null;
      if(!desired.has(q.k)||loaded.has(q.k))return;
      try{
        var data=JSON.parse(payload);
        if(!data||data.cx!==q.x||data.cz!==q.z)throw Error('Missing or mismatched Rust chunk');
        var v=make(data);v.group.visible=enabled;loaded.set(q.k,v);failed.delete(q.k);
      }catch(e){failed.set(q.k,(global.performance?global.performance.now():Date.now())+4000);}
    }
    function heightAt(x,z){
      var cx=Math.floor(x/SIZE),cz=Math.floor(z/SIZE);if(core(cx,cz))return 0;
      var c=loaded.get(key(cx,cz));return c?triHeight(c.h,c.n,SIZE,x-cx*SIZE,z-cz*SIZE):null;
    }
    function render(renderer,scene,camera){
      if(MV.dome)MV.dome.position.copy(camera.position);
      lastOrigin=origin(camera.position.x,camera.position.z);
      renderAtOrigin(renderer,scene,camera,lastOrigin[0],lastOrigin[1]);
    }
    var api={active:active,update:update,deliver:deliver,heightAt:heightAt,render:render,stats:function(){return {active:active,loaded:loaded.size,desired:desired.size,pending:pending?1:0,origin:lastOrigin.slice(),max:169};}};
    if(active)current=api;
    return api;
  }
  global.GtpTerrain={SIZE:SIZE,CORE:CORE,PAN_LIMIT:PAN_LIMIT,available:available,create:create,plan:plan,origin:origin,triHeight:triHeight,renderAtOrigin:renderAtOrigin,deliver:function(id,payload){if(current)current.deliver(id,payload);}};
})(typeof window!=='undefined'?window:globalThis);
