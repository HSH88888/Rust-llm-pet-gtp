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
Object.assign(M,{far:new T.Group(),actors:new T.Group(),box:noop,rbox:noop,cyl:noop,sph:()=>new T.Group(),
  textPlane:noop,bakeStatic:noop,buildThemePark:noop,flowers:noop,bush:noop,bench:noop,lamp:noop,tree:noop,ribbon:noop,bakeRig:noop,mat:()=>new T.MeshBasicMaterial(),
  group(parent,x,y,z,a){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=a;parent.add(g);return g;}});
eval(fs.readFileSync(__dirname+"/../android/app/src/main/assets/loop.js","utf8"));
eval(fs.readFileSync(__dirname+'/../android/app/src/main/assets/mirae.js','utf8').replace('const stages=[]','const stages=M.stages=[]'));
const drivers=[];
window.PetRig={Robot:class {
  constructor(data,seat){assert(data.driving);drivers.push(this);this.group=new T.Group();seat.add(this.group);this.label={};this.bubble={};this.ring={};}
  tint(){} paint(){} update(dt,now){this.now=now;}
}};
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
// Top-down hit tests for both routes, including a moving car between stations.
M.loop.build();
const buttons=new Map();
global.document={body:{appendChild:noop},createElement:()=>({
  style:{},appendChild(b){if(b.onclick)buttons.set(b.textContent,b.onclick);}
})};
const cam={tx:20,tz:5,dist:50};
function rideAt(x,z,label){
  buttons.clear();
  const ray=new T.Ray(new T.Vector3(x,200,z),new T.Vector3(0,-1,0));
  assert(M.loop.pick(ray,cam));
  assert(buttons.has(label),[...buttons.keys()]);
  buttons.get(label)();
  assert(M.loop.active());
  const camera=new T.PerspectiveCamera();
  M.loop.view(camera);
  // Station buttons follow the selected train wherever it is. At t=0 both are at stop 0.
  const expected=label==='탑승'?[x,z]:point(0,label==='상행 탑승'?2.25:-2.25);
  assert(camera.position.distanceTo(new T.Vector3(expected[0],0,expected[1]))<16);
  for(const b of ['왼쪽','정면','오른쪽'])buttons.get(b)();
  cam.dist=10;
  buttons.get('하차')();
  assert(!M.loop.active() && cam.dist===50);
}
for(const d of stops){
  const [x,z]=point(d,8);
  rideAt(x,z,'상행 탑승');rideAt(x,z,'하행 탑승');
}
M.loop.tick(18);
assert(drivers.length===4 && drivers.every(d=>d.now===18000 && !d.label.visible));
for(let i=0;i<2;i++){
  const [x,z]=point(position(i,18),i?-2.25:2.25);
  rideAt(x,z,'탑승');
}
M.cityFrame({clock:90,city:{books:[0,0,0]}},0);
for(let z of [-111.7,-108.3])rideAt(370,z,'탑승');
for(let x of [240,500]){
  const ray=new T.Ray(new T.Vector3(x,200,-104),new T.Vector3(0,-1,0));
  buttons.clear();assert(M.loop.pick(ray,cam));
  assert(buttons.has('1호차 탑승')&&buttons.has('2호차 탑승'));
}
console.log('Board and exit checks passed');
