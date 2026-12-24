const fs=require('fs'),assert=require('assert'),T=require(__dirname+'/../android/app/src/main/assets/three.min.js');
const M={};global.window={MV:M,THREE:T};
eval(fs.readFileSync(__dirname+'/../android/app/src/main/assets/loop.js','utf8').replace('  M.loop={','  M.info={L,period,stops,point,position};M.loop={'));
const {L,period,stops,point,position}=M.info;
let min=100,centres=100;
for(let t=0;t<period;t+=.02){
 for(let i=0;i<2;i++){
  const d=position(i,t),next=position(i,t+.02);
  const move=((next-d)*(i?-1:1)+L)%L;
  assert(move<.5);
  const [x,z]=point(d,i?-2.25:2.25);
  for(let j=0;j<3;j++){
   const [u,v]=point(position(1-i,t)+(i?-1:1)*j*9.55,i?2.25:-2.25);
   min=Math.min(min,Math.hypot(x-u,z-v));
  }
  const [u,v]=point(d+(i?1:-1)*9.55,i?-2.25:2.25);
  centres=Math.min(centres,Math.hypot(x-u,z-v));
 }
}
for(let i=0;i<2;i++)for(let stop of stops){
 let n=0;for(let t=0;t<period;t+=.1)if(position(i,t)===stop)n++;
 assert(n>=89);
}
console.log({L,period,min,centres,stops});assert(min>4.2&&centres>9.2);
// Run the actual landmark builder with lightweight geometry stubs.
const noop=()=>{};
Object.assign(M,{far:new T.Group(),actors:new T.Group(),box:noop,rbox:noop,cyl:noop,sph:noop,
  textPlane:noop,ribbon:noop,bakeRig:noop,mat:()=>new T.MeshBasicMaterial(),
  group(parent,x,y,z,a){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=a;parent.add(g);return g;}});
eval(fs.readFileSync(__dirname+'/../android/app/src/main/assets/mirae.js','utf8').replace('const stages=[]','const stages=M.stages=[]'));
M.buildMirae([]);
assert.equal(M.stages.length,20);
let clock=0;
for(let k=0;k<=20;k++){
  for(const sales of [250000*k,250000*k+249999]){
    M.cityFrame({clock:clock++,city:{books:[0,0,sales]}},.01);
    assert.equal(M.stages.filter(s=>s.wing.visible).length,k);
  }
}
console.log('All 20 construction thresholds passed');
