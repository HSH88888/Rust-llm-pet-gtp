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
  textPlane:noop,bakeStatic:noop,flatten:noop,buildThemePark:noop,flowers:noop,bush:noop,bench:noop,lamp:noop,tree:noop,ribbon:noop,bakeRig:noop,mat:()=>new T.MeshBasicMaterial(),
  group(parent,x,y,z,a){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=a;parent.add(g);return g;}});
eval(fs.readFileSync(__dirname+"/../android/app/src/main/assets/loop.js","utf8"));
eval(fs.readFileSync(__dirname+'/../android/app/src/main/assets/mirae.js','utf8').replace('const works=[]','const works=M.works=[]').replace('const stages=[]','const stages=M.stages=[]'));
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
M.inWater=()=>false;
require("../android/app/src/main/assets/cruise.js");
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
// 외곽 순환선 열차 2편만 운행한다(다리 위 직행 열차는 역 4곳 제거와 함께 없앴다).
// v5.5.0 — 버스 기사 4명이 먼저(빌드 때) 만들어지고, 그 뒤 열차 기관사 2명이 붙는다.
const trainDrivers=drivers.slice(-2);
assert(drivers.length===6 && trainDrivers.every(d=>d.now===18000 && !d.label.visible));
assert(drivers.slice(0,4).every(d=>d && d.group), 'bus drivers 4');
for(let i=0;i<2;i++){
  const [x,z]=point(position(i,18),i?-2.25:2.25);
  rideAt(x,z,'탑승');
}
M.cityFrame({clock:90,city:{books:[0,0,0]}},0);
// v5.5.0 — 무상 버스 4대: 클릭 → 탑승 패널(왼쪽/정면/오른쪽/하차) → 1인칭 시점.
assert.equal(M.buses.length,4);
for(let k=0;k<4;k++){
  const b=M.buses[k],pos=b.g.position;
  assert(b.service && !b.parked,'bus '+k+' service at clock 90');
  buttons.clear();
  assert(M.loop.pick(new T.Ray(new T.Vector3(pos.x,200,pos.z),new T.Vector3(0,-1,0)),cam),'bus '+k+' pick');
  assert(buttons.has('탑승'),[...buttons.keys()]);
  buttons.get('탑승')();
  assert(M.loop.active());
  const camera=new T.PerspectiveCamera();
  M.loop.view(camera);
  assert(camera.position.distanceTo(pos)<12,'bus cam '+k+' '+camera.position.distanceTo(pos));
  for(const lab of ['왼쪽','정면','오른쪽'])buttons.get(lab)();
  cam.dist=10;
  buttons.get('하차')();
  assert(!M.loop.active() && cam.dist===50);
}
// 밤(23시)에는 버스 4대가 차고지 베이에 주차하고 다리 위에서 잡히지 않는다.
M.cityFrame({clock:17*300+60,city:{books:[0,0,0]}},0);
assert(M.buses.every(b=>b.parked&&!b.service),'night parked');
assert(M.buses.every(b=>Math.abs(b.g.position.y-0.2)<0.01),'depot bay y');
assert(M.buses.filter(b=>b.g.position.x<300).length===2 && M.buses.filter(b=>b.g.position.x>500).length===2,'two buses per depot');
// 다리 양끝 역 4곳이 없어졌으므로 그 자리에서 열차를 태우는 화면(hit)이 없어야 한다.
for(let z of [-111.7,-108.3]){buttons.clear();assert(!M.loop.pick(new T.Ray(new T.Vector3(370,200,z),new T.Vector3(0,-1,0)),cam));}
for(let x of [240,500])for(let z of [-104,-56]){
  buttons.clear();assert(!M.loop.pick(new T.Ray(new T.Vector3(x,200,z),new T.Vector3(0,-1,0)),cam));
}
console.log('Board, exit, bus ride and depot night parking checks passed');
for(let stage=0;stage<=6;stage++){
  M.cityFrame({clock:120+stage,city:{stage}},.01);
  assert.equal(M.works.filter(g=>g.visible).length,stage);
}
const tour=M.tour;
assert.equal(tour.ports.length,3);
function embark(g){
  buttons.clear();
  const v=g.position;
  assert(M.loop.pick(new T.Ray(new T.Vector3(v.x,100,v.z),new T.Vector3(0,-1,0)),cam));
  buttons.get('탑승')();
  const camera=new T.PerspectiveCamera();
  M.loop.view(camera);
  assert(camera.position.distanceTo(tour.ship.position)<6);
  for(const label of ['왼쪽','정면','오른쪽','하선'])buttons.get(label)();
  assert(!M.loop.active() && cam.dist===50);
}
for(const port of tour.ports)embark(port.g);
const dwellTimes=tour.stops.map(()=>0);
let last;
for(let i=0;i<=Math.ceil(tour.period*20);i++){
  const t=Math.min(i/20,tour.period);
  tour.tick(t);
  const at=tour.stops.indexOf(tour.distance(t));
  if(at>=0)dwellTimes[at]+=.05;
  if(last)assert(tour.ship.position.distanceTo(last)<.66);
  last=tour.ship.position.clone();
  if(i===700)embark(tour.ship);
  // Project hull stations onto each pier to catch collisions at turns.
  tour.ship.updateMatrixWorld(true);
  for(const {g} of tour.ports){
    if(g.position.distanceTo(last)>34)continue;
    for(const [z,b] of [[-9,1.8],[-8,2.9],[-6,3.35],[3,3.35],[6,2.8],[8,1.85],[10,.1]]){
      for(const side of [-1,1]){
        const p=g.worldToLocal(tour.ship.localToWorld(new T.Vector3(b*side,1,z)));
        assert(Math.abs(p.x)>10 || p.z<-.5 || p.z>6.5,JSON.stringify({t,p,port:g.position}));
      }
    }
  }
}
assert(dwellTimes.every(s=>s>11.9));
console.log('Six construction stages, cruise boarding, disembarking and full circuit passed',dwellTimes);
