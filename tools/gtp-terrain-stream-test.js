'use strict';
// Exercises actual Three.js meshes without requiring a GPU or Android emulator.
const assert=require('node:assert/strict');
const T=require('../android/app/src/main/assets/three.min.js');
global.THREE=T;
require('../android/app/src/main/assets/gtp-terrain.js');
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,0.1,2000);
scene.fog=new T.Fog(0xbfe4ff,460,1400);
let req=null;
const bridge={terrainRequest(id,x,z){assert.equal(req,null);req={id,x,z};return true;}};
const terrain=global.GtpTerrain.create({scene},bridge);
function answer(){
  const q=req;req=null;const n=289;
  terrain.deliver(q.id,JSON.stringify({cx:q.x,cz:q.z,size:128,steps:16,h:Array(n).fill(5),
    n:Array.from({length:n*3},(_,i)=>i%3===1?1:0),c:Array(n*3).fill(0.5),trees:[[32,5,32,1,1],[50,5,50,1,0]]}));
}
camera.position.set(1000000,100,-1000000);
for(let i=0;i<169;i++){terrain.update(camera,true);assert(req);answer();}
terrain.update(camera,true);assert.equal(req,null);
assert.equal(terrain.stats().loaded,169);assert.equal(scene.children.length,170);
let disposed=0;
scene.children.filter(x=>x.isGroup).forEach(g=>g.children[0].geometry.addEventListener('dispose',()=>disposed++));
camera.position.x+=128;terrain.update(camera,true);
assert.equal(terrain.stats().loaded,156);assert.equal(disposed,13);
camera.position.set(1000000001,100,-1000000001);terrain.update(camera,true);
assert.equal(terrain.stats().loaded,0);assert.equal(disposed,169);
answer();assert.equal(terrain.stats().loaded,0);
terrain.update(camera,true);assert(req);answer();assert.equal(terrain.stats().loaded,1);
terrain.render({render(s,c){s.updateMatrixWorld(true);c.updateMatrixWorld(true);assert(Math.abs(c.position.x)<128&&Math.abs(c.position.z)<128);}},scene,camera);
assert.equal(camera.position.x,1000000001);
terrain.update(camera,false);assert(scene.children.every(g=>!g.visible));
console.log('Three.js chunk streaming, disposal, stale reply and rebase tests passed');
