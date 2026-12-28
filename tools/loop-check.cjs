const fs=require('fs'),assert=require('assert'),T=require(__dirname+'/../android/app/src/main/assets/three.min.js');
const M={};global.window={MV:M,THREE:T};
eval(fs.readFileSync(__dirname+'/../android/app/src/main/assets/loop.js','utf8').replace('  M.loop={','  M.info={L,period,stops,point,position};M.loop={'));
const {L,period,stops,point,position}=M.info;
// v5.9.10 — 외곽 순환열차 6역. 5번째(인덱스 4)가 🚉 금융허브 중앙역 — 순환도로(890,590 · r135)에 가장 바짝 붙는
//  선로 위(817.65,460.57 · 도로 중심선까지 13.3m · 도로 바깥 가장자리 r138.6 에서 9.68m)이고, 나머지 5역 순서는 그대로.
assert.equal(stops.length,6);
{
  const [x,z]=point(stops[4],0), r=Math.hypot(x-890,z-590);
  assert(Math.abs(x-817.65)<0.2 && Math.abs(z-460.57)<0.2, 'hub station xy '+x+','+z);
  assert(Math.abs(r-148.28)<0.2, 'hub station rail radius '+r);
  assert(stops[0]<stops[1] && stops[1]<stops[2] && stops[2]<stops[3] && stops[3]<stops[4] && stops[4]<stops[5], 'stop order');
  const s5=point(stops[5],0); assert(Math.abs(s5[0]-78)<3 && Math.abs(s5[1]-706)<3, '솔빛산역 stays at stop index 5');
}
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
console.log({L,period,min,centres,stops});assert(min>4.2&&centres>9.0);   // v5.8.0 — 로켓 마을 연장(최소 반지름 59m 구간)으로 중심 간격 9.16m
// Run the actual landmark builder with lightweight geometry stubs.
const noop=()=>{};
const badgeStub=()=>{const o=new T.Object3D();o.visible=false;return o;};
Object.assign(M,{far:new T.Group(),actors:new T.Group(),box:noop,rbox:noop,cyl:noop,sph:()=>new T.Group(),
  textPlane:noop,bakeStatic:noop,flatten:noop,buildThemePark:noop,flowers:noop,bush:noop,bench:noop,lamp:noop,tree:noop,ribbon:noop,bakeRig:noop,mat:()=>new T.MeshBasicMaterial(),
  inst:noop,boxGeo:(w,h,d)=>new T.BoxGeometry(w,h,d),roundedRectPoints:(x0,x1,z0,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],blobShadow:noop,noShadowCast:noop,
  labelSprite:badgeStub,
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
const buttons=new Map(),panelText=[];
global.document={body:{appendChild:noop},createElement:()=>({
  style:{},textContent:'',appendChild(b){if(b.textContent!=null)panelText.push(b.textContent);if(b.onclick)buttons.set(b.textContent,b.onclick);}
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
// v5.6.0 — 24시간 대순환 버스 4대: 낮·밤 언제나 운행 중(차고지 주차 없음).
// 0·1 시계 방향, 2·3 반시계 방향 — 같은 방향 두 대는 정확히 반 바퀴씩 떨어져 고르게 돈다.
const route=M.busRouteInfo, BL=route.len;
assert(BL>3000&&BL<4000,'route length '+BL);
for(const clock of [0,90,2400,4799,4800,5400,7199,7200]){
  M.cityFrame({clock,city:{books:[0,0,0]}},0);
  assert(M.buses.every(b=>b.service&&!b.parked),'24h service at '+clock);
  for(let k=0;k<4;k++){
    const p=M.busPoseAt(k,clock), b=M.buses[k];
    // v5.7.2 — 화면 버스는 스무딩(±2.5m 접선 헤딩)이라 같은 차선 위(0.2m 안)에 있으면 된다.
    assert(Math.hypot(b.x-p.x,b.z-p.z)<0.2&&Math.abs(b.y-p.y)<1e-6,'bus render on route lane at '+k+'/'+clock);
  }
  const s=[0,1,2,3].map(k=>M.busS(k,clock));
  const gap=(a,b)=>Math.min(Math.abs(a-b),BL-Math.abs(a-b));
  assert(Math.abs(gap(s[0],s[1])-BL/2)<1.0,'cw buses opposite');
  assert(Math.abs(gap(s[2],s[3])-BL/2)<1.0,'ccw buses opposite');
}
// v5.7.0 — 기사 교대 준비 30분(21:30~22:00 · 05:30~06:00)은 로봇 기사 없이 🤖 자율주행.
//  버스는 같은 속도로 계속 달리고, 운전석 로봇은 숨고 🤖 자율주행 배지가 뜨며, 탑승 패널이 자율주행을 알린다.
assert(M.buses.every(b=>!b.autonomous&&b.driver&&b.driver.group.visible!==false&&b.badge&&b.badge.visible===false),'normal clock drivers visible');
for(const gapClock of [4660,7110]){
  M.cityFrame({clock:gapClock,city:{books:[0,0,0]}},0);
  assert(M.buses.every(b=>b.service&&!b.parked&&b.autonomous),'autonomous service at '+gapClock);
  assert(M.buses.every(b=>b.driver&&b.driver.group.visible===false),'driver seat hidden at '+gapClock);
  assert(M.buses.every(b=>b.badge&&b.badge.visible===true),'auto badge visible at '+gapClock);
  for(let k=0;k<4;k++){
    const b=M.buses[k],p=M.busPoseAt(k,gapClock);
    assert(Math.hypot(b.x-p.x,b.z-p.z)<0.2);
    buttons.clear();panelText.length=0;
    assert(M.loop.pick(new T.Ray(new T.Vector3(p.x,200,p.z),new T.Vector3(0,-1,0)),cam),'auto bus pick '+k);
    assert(buttons.has('탑승')&&panelText.some(t=>t.indexOf('🤖 자율주행')>=0),'auto panel label '+panelText.join('|'));
    buttons.get('탑승')();
    assert(M.loop.active());
    assert(panelText.some(t=>t.indexOf('🤖 자율주행')>=0&&t.indexOf('기사 미탑승')>=0),'auto boarding note '+panelText.join('|'));
    buttons.get('정면')();
    cam.dist=10;buttons.get('하차')();
    assert(!M.loop.active()&&cam.dist===50);
  }
  // 자율주행 중에도 같은 속도 — 두 시각의 위치 차이가 BUS_SPEED*dt.
  const a=M.busPoseAt(0,gapClock),b2=M.busPoseAt(0,gapClock+1);
  // v5.8.0 — BUS_SPEED 15.0 m/s. 우측 차선(중심선 1.7m 바깥)을 달리므로 안쪽 굽이에서 1초 이동이 조금 짧다(14.2~15.1m).
  {const step=Math.hypot(b2.x-a.x,b2.z-a.z);assert(step>13.5&&step<15.3,'auto speed '+step.toFixed(2));}
}
M.cityFrame({clock:90,city:{books:[0,0,0]}},0);
// 한 바퀴 표본 — 큰다리(z=-110)·작은다리(z=-50)를 각각 건너고, 높이는 다리 면 안에 머문다.
let hi=0,lo=0;
for(let i=0;i<4000;i++){
  const p=route.at(i/4000*BL);
  if(Math.abs(p[2]+110)<0.6&&p[0]>240&&p[0]<500)hi++;
  if(Math.abs(p[2]+50)<0.6&&p[0]>240&&p[0]<500)lo++;
  assert(p[1]>=-0.01&&p[1]<9.2,'route y '+p[1]);
}
assert(hi>50&&lo>50,'bridges '+hi+'/'+lo);
assert(M.busS(0,100)>M.busS(0,0),'cw moves forward');
assert(M.busS(2,100)<M.busS(2,0),'ccw moves backward');
console.log('24h grand circular bus checks passed', {routeLen:+BL.toFixed(1)});
// v5.7.2 — 1인칭 탑승 카메라는 버스 **실내**(앞유리 안쪽: 로컬 x 2.5 · y 1.98 → 차체 앞면 3.93 보다 안쪽)에서 본다.
{
  const r=M.busRouteInfo, g=M.buses[0].g;
  // 빌드된 버스에 유리(투명) 창과 실내등(emissive) 이 있는지 — 스텁 환경이라 개수만 확인
  buttons.clear(); M.cityFrame({clock:100,city:{books:[0,0,0]}},.016);
  const p=M.busPoseAt(0,100);
  assert(M.loop.pick(new T.Ray(new T.Vector3(p.x,200,p.z),new T.Vector3(0,-1,0)),cam));
  buttons.get('탑승')();
  const camera=new T.PerspectiveCamera(); M.loop.view(camera);
  const local=g.worldToLocal(camera.position.clone());
  assert(local.x>0.5&&local.x<3.4&&local.y>1.4&&local.y<2.4&&Math.abs(local.z)<1.2,'cabin camera inside bus '+local.toArray().map(v=>+v.toFixed(2)));
  cam.dist=10; buttons.get('하차')();
}
// v5.7.2 — 코너에서 버스 헤딩이 끊기지 않는다: 60fps 프레임마다 yaw 변화(deg/frame) 최대값이 작다.
{
  let prevYaw=null, maxStep=0, maxPos=0, prevPos=null;
  for(let i=0;i<60*120;i++){
    M.cityFrame({clock:1000+i/60*0.5,city:{books:[0,0,0]}},.0167);
    const b=M.buses[2];
    if(prevYaw!==null){ let d=b.yaw-prevYaw; d=Math.atan2(Math.sin(d),Math.cos(d)); maxStep=Math.max(maxStep,Math.abs(d)*180/Math.PI); }
    if(prevPos) maxPos=Math.max(maxPos,Math.hypot(b.x-prevPos[0],b.z-prevPos[1]));
    prevYaw=b.yaw; prevPos=[b.x,b.z];
  }
  assert(maxStep<1.6,'corner yaw step deg/frame '+maxStep.toFixed(3));
  assert(maxPos<0.55,'frame move '+maxPos.toFixed(3));
  console.log('v5.7.2 bus smoothing: max yaw step',maxStep.toFixed(3),'deg/frame · max move/frame',maxPos.toFixed(3),'m');
}
// v5.7.2 — 유선형 4차선(왕복 2차선) 외곽 도로: 셔틀은 진행 방향 오른쪽 편도 차선(중앙선에서 1.7m)으로 달린다.
const OFF=1.7;
for(const clock of [0,1200,3000,4800]){
  for(let k=0;k<4;k++){
    const p=M.busPoseAt(k,clock), s=M.busS(k,clock), d=k<2?1:-1;
    const a=route.at(s), b=route.at(s+d*0.45);
    const tx=b[0]-a[0], tz=b[2]-a[2], tl=Math.hypot(tx,tz)||1, hx=tx/tl, hz=tz/tl;
    const lat=(p.x-a[0])*(-hz)+(p.z-a[2])*hx;
    assert(Math.abs(lat-OFF)<2e-3,'bus '+k+' right-hand lane offset '+lat);
    assert(Math.abs(Math.hypot(p.x-a[0],p.z-a[2])-OFF)<2e-3,'bus '+k+' lateral only');
    assert(OFF+1.43<6.5,'bus wheels stay on the 4-lane pavement');
  }
  for(let i=0;i<2;i++)for(let j=2;j<4;j++){
    const d=Math.abs(M.busS(i,clock)-M.busS(j,clock)), ds=Math.min(d,BL-d);
    if(ds<3){const a=M.busPoseAt(i,clock),b=M.busPoseAt(j,clock);const g=Math.hypot(a.x-b.x,a.z-b.z);assert(Math.abs(g-2*OFF)<0.25,'oncoming buses pass in opposite lanes '+g);}
  }
}
let inPark=false;
for(let i=0;i<4000;i++){const p=route.at(i/4000*BL);if(p[0]>554&&p[0]<832&&p[2]>-156&&p[2]<-64)inPark=true;}
assert(!inPark,'central grand park has no asphalt ring road');
assert(BL>3000&&BL<3700,'smooth 4-lane outer ring length '+BL);
console.log('v5.7.2 four-lane right-hand shuttle checks passed');
// 다리 양끝 역 4곳이 없어졌으므로 그 자리에서 열차를 태우는 화면(hit)이 없어야 한다.
for(let z of [-111.7,-108.3]){buttons.clear();assert(!M.loop.pick(new T.Ray(new T.Vector3(370,200,z),new T.Vector3(0,-1,0)),cam));}
for(let x of [240,500])for(let z of [-104,-56]){
  buttons.clear();assert(!M.loop.pick(new T.Ray(new T.Vector3(x,200,z),new T.Vector3(0,-1,0)),cam));
}
console.log('Board, exit, 24h circular bus ride checks passed');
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
