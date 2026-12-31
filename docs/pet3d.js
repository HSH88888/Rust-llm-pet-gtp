/*!
 * 러스트 펫 3D 마을 — v3.2.0 (클로드 축척 마을 · 디테일)
 *
 * · 승인 시안(core/town/works/fun/solar)의 마을을 그대로 쓴다:
 *   북쪽 3배 놀이공원 · 남쪽 그랑프리 서킷 · 북서 협동조합 공장 · 서쪽 태양광 11열.
 * · 러스트 엔진(world.rs·econ.rs·새 뇌)이 0.5초마다 내려주는 스냅샷을 60fps 로 보간한다.
 * · 로봇 15마리 · 놀이기구 실제 탑승 · 1인칭 · 건물 27곳 실내(지붕·앞벽 컷어웨이) ·
 *   감정 아이콘·몸짓 · 지도식 두 손가락 팬/줌/회전 · 이름표 좌표를 HUD 에 넘긴다.
 */
(function () {
  'use strict';

  var T = window.THREE;
  var MV = window.MV;
  var errEl = document.getElementById('err');
  var canvas = document.getElementById('gl');
  var Android = window.Android || null;

  function fail(msg) {
    if (errEl) { errEl.hidden = false; errEl.textContent = msg; }
    if (Android && Android.error) { try { Android.error(msg); } catch (e) {} }
  }
  // 안드로이드 WebView 의 @JavascriptInterface 는 **매개변수 개수까지** 맞아야 호출된다.
  // 인자가 없는 메서드(ready·screenTap)에 undefined 를 하나 넘기면 호출이 거부되고,
  // 예전엔 그 예외를 아래 try/catch 가 삼켜서 `ready()` 가 한 번도 실행되지 않았다 —
  // 그래서 가슴 LED 프레임 표(window.__CHEST__)가 영영 오지 않아 가슴 창이 꺼져 있었다(v4.1.3).
  function bridge(name, arg) {
    if (!Android) return;
    try {
      var fn = Android[name];
      if (typeof fn !== 'function') return;
      if (arguments.length < 2 || arg === undefined) fn.call(Android);
      else fn.call(Android, arg);
    } catch (e) {}
  }
  if (!T || !MV) { fail('three.js 를 불러오지 못했어요.'); return; }
  window.addEventListener('error', function (ev) {
    if (ev && ev.message) fail('화면 오류: ' + ev.message);
  });

  // ------------------------------------------------------------ 도구
  var D2R = Math.PI / 180;
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function approach(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }
  function wrapPi(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function hexColor(c) { return (clamp(c[0] | 0, 0, 255) << 16) | (clamp(c[1] | 0, 0, 255) << 8) | clamp(c[2] | 0, 0, 255); }

  // ------------------------------------------------------------ 스냅샷 보간
  // 자바가 0.5초마다 스냅샷을 밀어 준다. 두 장을 들고 **0.5초 늦춰** 그 사이를 이어 그리면
  // 로봇이 프레임마다 같은 속도로 계속 걷는다(예전엔 0.11초에 목표를 다 먹고 나머지 0.39초를
  // 얼음처럼 서 있었다). 패킷이 늦으면 짧게 외삽하고, 순간이동(집 귀가·기구 탑승·경기 배치)은
  // 이동 구간을 그리지 않고 그 자리에서 옮긴다.
  var LAG = 0.5;        // 초 — 그리는 시각 = 지금 - LAG
  var EXTRAP = 0.30;    // 패킷이 늦을 때 앞으로 이어 그리는 한계
  // 경주차(자동차 경기)는 아래처럼 스냅숏의 진행도(pg)로 서킷 곡선을 따라 이어 그리므로 이 문턱을 쓰지 않는다.
  // v4.2.2 에서 차 최고 속도가 2배(21 m/s, 튜닝·스퍼트 포함 최대 ~40 m/s)가 되어 한 틱에 10~20m 를 달려도
  // 진행도 보간이라 순간이동 판정이 나지 않는다. 이 4m 는 걷기·탑승 같은 일반 이동의 텔레포트 판정용.
  var SNAP_DIST = 4.0;  // 경주차 경로(path)가 아닌 일반 이동이 한 틱(0.5초)에 이만큼 뛰면 순간이동으로 본다
  // 서킷 진행도 표본의 '없음' 표식은 -1. 그랑프리 뒷줄처럼 출발선 뒤 진행도(-0.01 안팎)는 유효한 값이다.
  function hasPg(pg) { return pg !== undefined && pg !== null && pg > -0.5; }

  function Track() {
    var cap = 8;
    this.cap = cap;
    this.n = 0;
    this.w = 0;
    this.t = new Float64Array(cap);
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.z = new Float64Array(cap);
    this.yaw = new Float64Array(cap);
    this.snap = new Uint8Array(cap);
    // 경주차 전용 — 서킷 **진행도**(바퀴)와 차선 오프셋. -1 이면 그냥 좌표로 잇는다.
    //  (0.5초에 100m 를 달려도 곡선을 제대로 따라가게, 진행도로 이어 그린다 — v4.1.2)
    this.pg = new Float64Array(cap);
    this.off = new Float64Array(cap);
    // path=true 면 서킷 진행도로 이은 자리 — 화면 쪽에서 한 번 더 감쇠시키면 안 된다(경주차).
    this.out = { x: 0, y: 0, z: 0, yaw: 0, snap: false, empty: true, path: false };
  }
  Track.prototype.push = function (t, x, y, z, yaw, pg, off) {
    var cap = this.cap, i = this.w, q = (this.w - 1 + cap) % cap;
    var jump = false;
    // 서킷 위를 달리는 주자(자동차 경기)는 한 틱에 10~20m 를 가는 것이 정상이다 —
    // 좌표가 멀다고 순간이동으로 보면 매 틱 끊긴다(v4.2.2). 진행도로 이어 그리고,
    // 점프 판정은 화면 복귀·높이 변화만 본다.
    var curPg = hasPg(pg);
    var path = curPg && this.pg[q] > -0.5;
    // 출발(Call→Run) 첫 스냅숏은 앞 표본에 진행도가 없다 — 그리드에서 첫 틱 달린 자리까지
    // 최고 속도 차는 10m 안팎이라 SNAP_DIST 로 끊기지 않게 경로 진입으로 본다.
    // 이 스냅숏의 좌표는 아직 걷기(Call) 때 좌표일 수 있으므로(엔진이 그 틱에 경로 위를 그리기 전)
    // 진행도가 가리키는 서킷 위 좌표로 맞춰, 다음 틱의 곡선 보간과 1m 안팎 어긋나지 않게 한다.
    var entering = curPg && this.n > 0 && this.pg[q] <= -0.5;
    if (entering) {
      var cq = circuitAt(pg, off || 0, tmpPath);
      x = cq.x; z = cq.z; yaw = cq.yaw;
    }
    if (this.n > 0) {
      var gap = t - this.t[q];
      var dx = x - this.x[q], dz = z - this.z[q];
      if (gap > 1.6) jump = true;                                       // 화면 복귀·일시정지
      else if (!path && !entering && Math.sqrt(dx * dx + dz * dz) > SNAP_DIST) jump = true;  // 텔레포트
      else if (Math.abs(y - this.y[q]) > 1.2) jump = true;              // 기구 탑승·하차
    }
    this.yaw[i] = this.n > 0 ? this.yaw[q] + wrapPi(yaw - this.yaw[q]) : yaw;
    this.t[i] = t; this.x[i] = x; this.y[i] = y; this.z[i] = z;
    this.pg[i] = curPg ? pg : -1;
    this.off[i] = off || 0;
    this.snap[i] = jump ? 1 : 0;
    this.w = (i + 1) % cap;
    if (this.n < cap) this.n++;
    return this;
  };
  /** 서킷 진행도(0..laps)와 차선 오프셋으로 그 순간의 좌표를 만든다. */
  function circuitAt(pg, off, o) {
    var q = circuitPoint(pg);
    var d = circuitDir(pg);
    // 차선은 진행 방향의 오른쪽 법선 — 엔진 `car_track_point` 와 같은 식.
    o.x = q[0] + d[1] * off;
    o.z = q[1] - d[0] * off;
    // 엔진 yaw 규약: 방향각 + 90° (로봇은 face = π - yaw 로 받는다)
    o.yaw = Math.atan2(d[1], d[0]) + Math.PI / 2;
    return o;
  }
  var tmpPath = { x: 0, z: 0, yaw: 0 };
  /** rt 초에 보일 좌표 — out 객체를 그대로 돌려준다(프레임당 할당 없음). */
  Track.prototype.at = function (rt) {
    var o = this.out, cap = this.cap;
    o.empty = true;
    o.path = false;
    if (this.n === 0) return o;
    o.empty = false;
    var newest = (this.w - 1 + cap) % cap;
    if (rt >= this.t[newest]) {
      var p2 = (newest - 1 + cap) % cap;
      var dtv = this.n > 1 ? this.t[newest] - this.t[p2] : 0;
      var ahead = rt - this.t[newest];
      o.x = this.x[newest]; o.y = this.y[newest]; o.z = this.z[newest]; o.yaw = this.yaw[newest];
      if (this.n > 1 && dtv > 0.02 && ahead <= EXTRAP && !this.snap[newest]) {
        if (this.pg[newest] > -0.5 && this.pg[p2] > -0.5) {
          // 서킷 위 — 좌표 대신 진행도를 앞으로 이어 그린다.
          var dp = this.pg[newest] - this.pg[p2];
          var q = circuitAt(this.pg[newest] + dp / dtv * ahead, this.off[newest], tmpPath);
          o.x = q.x; o.z = q.z; o.yaw = q.yaw;
          o.path = true;
        } else {
          o.x += (this.x[newest] - this.x[p2]) / dtv * ahead;
          o.y += (this.y[newest] - this.y[p2]) / dtv * ahead;
          o.z += (this.z[newest] - this.z[p2]) / dtv * ahead;
        }
      }
      o.snap = false;
      return o;
    }
    var older = newest, newer = newest, found = false;
    for (var k = 1; k < this.n; k++) {
      newer = (newest - k + 1 + cap) % cap;
      older = (newest - k + cap) % cap;
      if (this.t[older] <= rt) { found = true; break; }
    }
    if (!found) { older = newer = (newest - this.n + 1 + cap * 2) % cap; }
    var span = this.t[newer] - this.t[older];
    var u = span > 0.0001 ? (rt - this.t[older]) / span : 1;
    if (u < 0) u = 0; else if (u > 1) u = 1;
    if (this.snap[newer]) u = 0;   // 순간이동 — 이전 자리에 머물다 다음 장에서 옮긴다
    o.x = this.x[older] + (this.x[newer] - this.x[older]) * u;
    o.y = this.y[older] + (this.y[newer] - this.y[older]) * u;
    o.z = this.z[older] + (this.z[newer] - this.z[older]) * u;
    o.yaw = this.yaw[older] + (this.yaw[newer] - this.yaw[older]) * u;
    // 서킷 위를 달리는 주자(자동차 경기)는 **곡선을 따라** 잇는다 — 0.5초에 100m 를
    // 달려도 직선 코드로 코너를 가로지르지 않는다(v4.1.2).
    if (this.pg[newer] > -0.5 && this.pg[older] > -0.5 && !this.snap[newer]) {
      var pg = this.pg[older] + (this.pg[newer] - this.pg[older]) * u;
      var off = this.off[older] + (this.off[newer] - this.off[older]) * u;
      var cq = circuitAt(pg, off, tmpPath);
      o.x = cq.x; o.z = cq.z; o.yaw = cq.yaw;
      o.path = true;
    }
    o.snap = false;
    return o;
  };

  // ------------------------------------------------------------ 마을 짓기
  try {
    MV.init('gl');
    MV.buildTown();
    MV.buildWorks();
    MV.buildAmusement();
    if (MV.buildHarbor) MV.buildHarbor();
    MV.buildSolar();
  } catch (e) {
    fail('마을을 짓지 못했어요: ' + e.message);
    return;
  }
  var renderer = MV.renderer;
  var scene = MV.scene;
  var camera = MV.camera;
  // 화소 상한은 MV.init 이 정한다(v1.4.2 와 같은 Math.min(dpr, 1.5)) — 예전엔 여기서 1 로 덮어썼다.
  // v5.7.1 — PCFSoft → PCF(가벼운 그림자) · 그림자 지도는 필요할 때만 다시 그린다(autoUpdate=false, updateSunShadow).
  try { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; } catch (e) {}
  camera.fov = 42;
  camera.near = 0.1;
  camera.far = 5000;
  // v5.8.1 — 더 축소 가능하게: 최대 카메라 거리 1,450m → 4,200m.
  //  Fold8 세로 화면(가로/세로 0.75)에서도 해솔·미래시·로켓 마을 + 외곽 철도를 한 화면에 담는다.
  var MAX_DIST = 4200;
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  var RIDES = MV.rides || {};
  var GROUND = MV.GROUND || { X0: -118, X1: 216, Z: 128, R: 16 };

  // ------------------------------------------------------------ 효과음 (v4.2.1)
  //  외부 음원 0개 — WebAudio 오실레이터·노이즈·MIDI 음계만(audio.js).
  //  AudioContext 는 **첫 사용자 터치**에서 만든다(모바일 WebView 자동재생 정책).
  var AUDIO = (typeof window.PetAudio === 'function') ? new window.PetAudio() : null;
  var audioRight = new T.Vector3();
  (function audioUnlock() {
    var events = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];
    function once() {
      if (AUDIO) AUDIO.unlock();
      events.forEach(function (ev) { window.removeEventListener(ev, once); });
    }
    events.forEach(function (ev) { window.addEventListener(ev, once, { passive: true }); });
  })();

  // ------------------------------------------------------------ 건물 목록(27곳)
  var SHOP_NAMES = ['씽씽 장비', '뚝딱 건축', '포근 가구', '냠냠 마트', '달콤 카페', '번쩍 충전소'];
  var HOUSE_COLORS = [0xf4826a, 0x63c9a8, 0x6fa8f0, 0xb491e0, 0xf2c14e, 0xe98fb4, 0x7fd1d1, 0xf0b06a, 0x9fd16f, 0xc8a0e8];
  var BUILDINGS = [];
  (function () {
    // v3.3 — 집 15채가 24° 고리 하나에(마을 10 + 역할 로봇 5). house 번호 = 로봇 번호.
    for (var k = 0; k < 15; k++) {
      var slot = MV.HOUSE_SLOTS[k];
      var a = MV.slotAngle(slot);
      var hp = MV.slotPos(slot, 1.0);
      BUILDINGS.push({
        id: BUILDINGS.length, kind: 'house', house: k,
        name: '보금자리 ' + (k + 1) + '호',
        x: hp[0], z: hp[1],
        w: 4.1, d: 3.7, yaw: a + Math.PI, color: HOUSE_COLORS[k % 10]
      });
    }
    for (var s = 0; s < 6; s++) {
      var spot = MV.marketShop(s);
      BUILDINGS.push({
        id: BUILDINGS.length, kind: 'shop', shop: s,
        name: SHOP_NAMES[s], x: spot.x, z: spot.z,
        w: 3.6, d: 4.9, yaw: spot.yaw, color: 0xead9b8
      });
    }
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'garage', name: '차고 · 자동차 판매', x: 3, z: 37.5, w: 6.8, d: 5.2, yaw: 0, color: 0xcfd6dc });
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'repair', name: '수리소 · 튜닝', x: 20, z: 37.5, w: 7.2, d: 6, yaw: 0, color: 0xd8d0c0 });
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'factory', name: '협동조합 공장', x: -76, z: -48, w: 12.8, d: 10.4, yaw: Math.PI, color: 0xd9c8a4 });
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'bank', name: '마을 은행', x: 55.0, z: 35.5, w: 8.4, d: 6.4, yaw: 0, color: 0xe8e2d0 });
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'ticket', name: '놀이공원 매표소', x: 8.6, z: -37.6, w: 3.2, d: 2.6, yaw: 0, color: 0xffd7b0 });
    BUILDINGS.push({ id: BUILDINGS.length, kind: 'music', name: '마을 광장 · 음악당', x: 54.0, z: -26.0, w: 8.0, d: 6.0, yaw: 0, color: 0xf2e4c8 });
  })();
  // Match east.rs: six circular neighborhoods with clear cardinal entrances.
  function buildHaesol() {
    var root = MV.root, path = 0xead29f;
    var flowers = [[0xff99ac,0xfff3ea,0xf06483],[0xc3a2f6,0xffeaaa,0xfff9f0],[0xffc344,0xff9477,0xffffe6]];
    var styles = [14,9,0,12,2,8,11,5,19,1,15,4,21,13,17,18,3,10,16,6,7,20,22,23,24,25,26,27,28,29];
    function road(points,width) { MV.ribbon(root,points,width,0.048,path,{rough:1}); }
    road([[74,0],[86,0],[104,0]],1.5);
    var greens=[[113,-69],[178,-81],[122,0],[187,-10],[114,75],[184,66]];
    // Fill the grass-side corner with a tangent quarter-circle. Local +X and
    // +Z are the two street edges. A short overlap hides seams on curved paths.
    function corner(cx,cz,ux,uz,vx,vz,r,overlap) {
      var boundary=[], curb=[];
      function point(a,b){return [cx+ux*a+vx*b,cz+uz*a+vz*b];}
      boundary.push(point(-overlap,-overlap),point(r,-overlap));
      for(var i=0;i<=24;i++){
        var angle=i*Math.PI/48;
        var a=r*(1-Math.sin(angle)), b=r*(1-Math.cos(angle));
        boundary.push(point(a,b));
        curb.push(point(a-0.055*Math.sin(angle),b-0.055*Math.cos(angle)));
      }
      boundary.push(point(-overlap,r));
      var shape=new T.Shape(boundary.map(function(p){return new T.Vector2(p[0],-p[1]);}));
      var apron=new T.Mesh(new T.ShapeGeometry(shape),MV.mat(path,{rough:1}));
      apron.rotation.x=-Math.PI/2;
      apron.position.y=0.061;
      apron.receiveShadow=true;
      root.add(apron);
      if(r>2) MV.ribbon(root,curb,0.055,0.069,0xd0ad79,{rough:1});
    }
    // Market junction. Wider turns on the house side, shorter beside the shop awnings.
    [-1,1].forEach(function(sx){
      [-1,1].forEach(function(sz){
        corner(89+sx*1.5,sz*1.5,sx,0,0,sz,sx>0?4.4:3.25,0.15);
      });
    });
    function ringEntrance(center,dx,dz,halfWidth,radius){
      // The outside edge is a 19.35 m circle. Tangency to that circle and
      // the straight curb fixes the fillet centre without a squared-off lip.
      var outer=19.35, lateral=halfWidth+radius;
      var along=Math.sqrt((outer+radius)*(outer+radius)-lateral*lateral);
      [-1,1].forEach(function(sign){
        var sideX=-dz*sign,sideZ=dx*sign;
        var cx=center[0]+along*dx+lateral*sideX;
        var cz=center[1]+along*dz+lateral*sideZ;
        var turn=Math.atan2(along,lateral), shape=new T.Shape();
        function add(u,v,first){
          var x=cx-u*dx-v*sideX,z=cz-u*dz-v*sideZ;
          shape[first?'moveTo':'lineTo'](x,-z);
        }
        add(radius+0.52,radius+0.32,true);
        add(0,radius+0.32);
        for(var i=0;i<=20;i++) add(radius*Math.sin(turn*i/20),radius*Math.cos(turn*i/20));
        add(radius+0.52,radius*Math.cos(turn));
        var apron=new T.Mesh(new T.ShapeGeometry(shape),MV.mat(path,{rough:1}));
        apron.rotation.x=-Math.PI/2;
        apron.position.y=0.061;
        apron.receiveShadow=true;
        root.add(apron);
      });
    }
    ringEntrance(greens[2],-1,0,1.5,2.15);
    function connect(points) {
      var curve=new T.CatmullRomCurve3(points.map(function(p){return new T.Vector3(p[0],0,p[1]);}));
      road(curve.getPoints(30).map(function(v){return [v.x,v.z];}),1.45);
    }
    for (var d=0; d<greens.length; d++) {
      var x=greens[d][0], z=greens[d][1];
      var pos=function(a,r){return [x+r*Math.sin(a),z+r*Math.cos(a)];};
      MV.buildThemePark(root,d,x,z);
      if(d%2===0) {
        var e=greens[d+1];
        ringEntrance(greens[d],1,0,1.45,2.15);
        ringEntrance(e,-1,0,1.45,2.15);
        connect([[x+18,z],[x+27,z],[e[0]-27,e[1]],[e[0]-18,e[1]]]);
      }
      if(d<4) {
        var south=greens[d+2];
        ringEntrance(greens[d],0,1,1.45,2.15);
        ringEntrance(south,0,-1,1.45,2.15);
        connect([[x,z+18],[x,z+27],[south[0],south[1]-27],[south[0],south[1]-18]]);
      }
      // Low borders keep the sight lines between the four entrances open.
      for (var border=0;border<8;border++) {
        var theta=(border+0.5)*Math.PI/4+0.03*Math.sin(d+border);
        for (var shrub=0;shrub<5;shrub++) {
          var edge=pos(theta+(shrub-2)*0.062,15.55+0.28*Math.cos(shrub*2));
          MV.bush(root,edge[0],edge[1],1.1+(shrub%2)*0.35,shrub%2?0x508944:0x72ac4c);
        }
        var verge=pos(theta,28.8);
        MV.tree(verge[0],verge[1],0.84,{kind:['pine','round','blossom','autumn'][(border+d)%4]});
        MV.bush(root,verge[0]+1.45,verge[1]-0.8,1.7);
        MV.bush(root,verge[0]+2.3,verge[1]-1.1,1.1);
      }
      MV.gardenPavilion([x+8.5,z-8]);
      for (var seat=0;seat<4;seat++) {
        var bearing=seat*Math.PI/2+0.28;
        var bench=pos(bearing,14.6);
        MV.bench(bench[0],bench[1],bearing+Math.PI);
        var tree=pos(bearing+0.18,14.2);
        MV.tree(tree[0],tree[1],0.74,{kind:['blossom','round','pine','autumn','blossom','pine'][d]});
      }
      for(var j=0;j<12;j++) {
        var t=j*Math.PI/6, lamp=pos(t+0.1,16.3);
        if(j%2===0) MV.lamp(lamp[0],lamp[1],2.3);
        if(j===11 && d!==5) continue;
        var k=d*11+j, angle=t+Math.PI/12, c=pos(angle,23);
        var tint=HOUSE_COLORS[(k*3)%10];
        var house=MV.makeHouse(root,{x:c[0],z:c[1],house:k,color:tint,style:styles[k%styles.length]});
        house.rotation.y=angle+Math.PI;
        BUILDINGS.push({id:BUILDINGS.length,kind:'house',house:33+k,name:'해솔마을 '+(k+1)+'호',
          x:c[0],z:c[1],w:4.5,d:3.7,yaw:angle+Math.PI,color:tint});
        road([pos(angle,18),pos(angle,21.5)],0.62);
        ringEntrance(greens[d],Math.sin(angle),Math.cos(angle),0.62,0.84);
        for(var h=0;h<4;h++) {
          var u=pos(angle+0.125+h*0.028,22.1);
          MV.bush(root,u[0],u[1],1.04,h%2?0x5a9952:0x83b95e);
        }
        var bed=pos(angle-0.083,20.7);
        MV.flowers(root,bed[0],bed[1],0.62,9,flowers[d%3],55+k);
      }
    }
  }
  buildHaesol();
  MV.buildNorth();
  MV.buildRidge();
  MV.buildMirae(BUILDINGS);
  if (MV.buildRocket) MV.buildRocket();   // v5.8.0 🚀 로켓 마을 — 미래시 동쪽
  MV.loop.build();
  // v5.8.1 — 세 도시·외곽 철도·강·호수가 다 지어진 뒤, 그 바깥에만 부드러운 언덕을 세운다(겹침 0).
  if (MV.buildHills) MV.buildHills();
  if (MV.buildHanok) MV.buildHanok();   // v5.9.19 🏯 한옥 강변 마을 — 유기적 분산 100채(굽은 돌길·돌담 마당·높은 아치 다리 2개)
  var HOUSES = BUILDINGS.filter(function (b) { return b.kind === 'house'; });

  // 문 앞을 건물 id 로 고르는 픽 박스 — 보이지 않지만 레이캐스트는 된다.
  var pickMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  var pickBoxes = [];
  var pickGroup = new T.Group();
  pickGroup.scale.setScalar(MV.S);      // 마을과 같은 축척
  pickGroup.userData.pick = true;
  scene.add(pickGroup);
  BUILDINGS.forEach(function (b) {
    var h = b.kind === 'house' ? 2.4 : 3.6;
    var m = new T.Mesh(new T.BoxGeometry(b.w, h, b.d), pickMat);
    m.position.set(b.x, h / 2, b.z);
    m.rotation.y = b.yaw;
    m.userData.building = b.id;
    pickGroup.add(m);
    pickBoxes.push(m);
  });

  // ------------------------------------------------------------ 상태
  var app = {
    world: null,
    pets: [],
    robots: [],
    clock: 0,
    selected: 0,
    eye: -1,
    interior: -1,
    interiorGroup: null,
    interiorBuilding: null,
    cam: { az: -0.35, el: 0.60, dist: 70, tx: 22, tz: 2 },
    houseStyles: {},
    camGoal: null,
    night: false,
    /** v5.9.13 — 🌙 야경 모드(사용자가 HUD 🌙 를 누른 동안만): 마을은 원래 늘 낮이지만 이때만 밤 조명 + 맨해튼 창문 불빛. */
    nightPreview: false,
    lastOverlay: 0,
    vnow: 0,
    ready: false,
    listening: false,
    glanceUntil: 0,
    parked: [],
    /** 헤드리스 검사용 — true 면 화면 루프가 계산·그리기를 건너뛴다(앱에서는 늘 false). */
    paused: false
  };

  /// 이 거리(m) 밖의 로봇은 대체 메시 하나로 그린다(v4.1.0).
  // v4.1.3 — 30m 는 기본 시점(카메라 70m)에서 화면에 크게 보이는 중거리 로봇까지
  // 3조각 나무토막으로 바뀌어 팔·고개·눈·바퀴가 사라졌다. 68m 로 넓혀 화면에 보이는
  // 로봇은 모두 온전한 리그로 그린다(그리는 값은 perf-check 로 33마리 60fps 여유 확인).
  // v5.7.1 — 이제 카메라 거리에 비례로 바꾼다(lodFarNow): 가까이 보면 68m 그대로(전과 같음),
  //  기본 시점(카메라 70m)에선 42m, 전체 보기(110m+)에선 32m 라 먼 로봇이 대체 메시로 빠져
  //  그리기 호출·삼각형·리그 갱신이 준다. 경계에서 깜빡이지 않게 로봇별 히스테리시스(12%)를 둔다.
  var LOD_FAR = 68;
  function lodFarNow() {
    if (app.eye >= 0 || app.interior >= 0) return LOD_FAR;
    var d = app.cam.dist || 70;
    if (d <= 30) return LOD_FAR;                     // 30m 안쪽(가까이 보기) — 온전한 리그 그대로
    if (d >= 110) return 32;                         // 전체 보기
    if (d <= 70) return LOD_FAR - (d - 30) * (26 / 40);   // 30m 68 → 70m 42
    return 42 - (d - 70) * (10 / 40);                // 70m 42 → 110m 32
  }

  // ------------------------------------------------------------ 카메라
  function eyeHeight(p) { return (p.ride ? 1.0 : 0.0); }
  // Reserve depth precision for the ground layers at map scale. Keep the
  // short near plane for interiors, eye view and low passes near buildings.
  function updateDepthRange() {
    var near = 0.1;
    if (!app.freeCam && app.eye < 0 && app.interior < 0) {
      var height = camera.position.y - MV.ridgeHeight(camera.position.x,camera.position.z);
      near = Math.max(near, Math.min(0.24*height, Math.max(0,height-16)*0.5),
        Math.min(0.8, height*0.065));
      near = Math.min(near, app.cam.dist * 0.15);
    }
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }
  // Allow upward views from the valley in both touch and mouse controls.
  function orbitElevation(angle) {
    return clamp(angle, app.interior >= 0 ? 0.12 : -0.85, 1.45);
  }
  /** 역 둘레인가 — 승강기 탑과 역 건물은 높아서 카메라가 넘어다보지 못한다 */
  var stationList = null;
  function nearStation(m) {
    if (m.sky || !MV.loop.stations) return false;
    stationList = stationList || MV.loop.stations();
    var near = 0;
    stationList.forEach(function (s) { var d = Math.hypot(s.x - m.x, s.z - m.z); if (d < 80) near = s.hub && d < 24 ? 2 : 1; });
    return near;
  }
  function updateCamera(dt) {
    if(MV.loop.active()){
      // v5.9.14 — 🌍 궤도 비행(지구 한 바퀴): 카메라·렌즈·장면 전환을 orbit.js 가 직접 세운다
      if(MV.orbit && MV.orbit.active()){ MV.orbit.camera(camera); return; }
      MV.loop.view(camera);
      var rideFov=MV.loop.fov?MV.loop.fov():68;
      // v5.9.12 — 1,800m 궤도 거주지·로켓 상승 시점에서도 지면·산이 잘리지 않게 far 를 고도에 맞춰 키운다.
      var rideFar=Math.max(5000,3600+Math.max(0,camera.position.y)*2.6);
      if(camera.fov!==rideFov||camera.near!==.08||camera.far!==rideFar){camera.fov=rideFov;camera.near=.08;camera.far=rideFar;camera.updateProjectionMatrix();}
    }else{
      if(camera.fov!==42){camera.fov=42;camera.updateProjectionMatrix();}
      positionCamera(dt);
      updateDepthRange();
      // v5.8.1 — 축소 거리에 맞춰 far 평면을 키운다(지면·먼 언덕이 잘리지 않게). 기본 근접 시점은 5,000 그대로.
      // v5.9.12 — 1,800m 우주 마을 시점에서는 최소 7,000m 이상(고도 비례)으로 far 를 더 키운다.
      var wantFar=(app.eye>=0||app.interior>=0)?5000:5000+Math.max(0,(app.cam.dist||70)-200)*1.4;
      var camAlt=camera.position.y-(MV.ridgeHeight?MV.ridgeHeight(camera.position.x,camera.position.z):0);
      if(camAlt>130) wantFar=Math.max(wantFar,3600+camAlt*2.6);
      if(camera.far!==wantFar){camera.far=wantFar;camera.updateProjectionMatrix();}
    }
    // v5.8.1 — 멀리 줄일수록 안개도 함께 뒤로 물러난다(기본 시점 70m 의 느낌은 그대로).
    //  안 하면 4,200m 에서 도시 뒤쪽 절반과 바깥 언덕이 회색 안개(bg 색)에 통째로 묻혔다.
    if (scene.fog) {
      var span = app.eye<0 && app.interior<0 ? app.cam.dist : 0;
      var fk = Math.max(0, Math.min(1.3, (span - 220) / 2000));
      scene.fog.near=Math.max(460,span*1.05,span+1300*fk);
      scene.fog.far=Math.max(1400,span+950+4200*fk);
      // v5.9.11 — 🛸 궤도 거주지(1,000m)·로켓 탑승처럼 높이 올라가면 안개를 뒤로 물린다(아래 마을·지평선이 안개에 묻히지 않게)
      // v5.9.12 — 1,800m 궤도 수준으로 올라가면(350~850m 전환): 하늘을 우주 그라디언트로 바꾸고, 안개를 짙은 남색으로
      //  물들여 아래 마을이 푸른 대기 너머 지구처럼 보이게 한다.
      var camH = camera.position.y - (MV.ridgeHeight ? MV.ridgeHeight(camera.position.x, camera.position.z) : 0);
      if (camH > 130) {
        scene.fog.near = Math.max(scene.fog.near, camH * 1.3);
        scene.fog.far = Math.max(scene.fog.far, 2200 + camH * 4.2);
      }
      var hiSky = Math.max(0, Math.min(1, (camH - 650) / 650));
      if (MV.setSkyMode) MV.setSkyMode(hiSky > 0.5);
      if (hiSky > 0) {
        var dNear = Math.max(600, camH * 0.45, (app.eye < 0 && app.interior < 0 ? (app.cam.dist || 0) : 0) * 1.35 + 320);
        var dFar = Math.max(camH * 1.6 + 1500, dNear + 2600);
        scene.fog.near = scene.fog.near + (dNear - scene.fog.near) * hiSky;
        scene.fog.far = scene.fog.far + (dFar - scene.fog.far) * hiSky;
        scene.fog.color.setRGB(0.749 + (0.075 - 0.749) * hiSky, 0.894 + (0.153 - 0.894) * hiSky, 1.0 + (0.306 - 1.0) * hiSky);
      } else if (app.nightPreview) {
        // v5.9.13 — 🌙 야경: 안개를 짙은 남야로 물들여 먼 언덕이 밤 하늘에 잠기게(낮의 #bfe4ff 그대로면 밝은 띠가 남는다)
        scene.fog.color.setRGB(0.12, 0.18, 0.33);
      } else {
        scene.fog.color.setRGB(0.749, 0.894, 1.0);
      }
    }
    if(MV.dome) MV.dome.position.copy(camera.position);
    if(MV.skyStars) MV.skyStars.group.position.copy(camera.position);
  }
  function positionCamera(dt) {
    // 검사용 고정 시점(헤드리스 렌더) — 앱 동작에는 쓰지 않는다.
    if (app.freeCam) {
      camera.position.set(app.freeCam.p[0], app.freeCam.p[1], app.freeCam.p[2]);
      camera.lookAt(app.freeCam.t[0], app.freeCam.t[1], app.freeCam.t[2]);
      return;
    }
    if (app.eye >= 0 && app.robots[app.eye]) {
      var r = app.robots[app.eye];
      var p = app.pets[app.eye];
      var eyeOff = 0.94;
      if (p && p.ride) eyeOff = 1.55;
      camera.position.set(r.group.position.x, r.group.position.y + eyeOff, r.group.position.z);
      // v4.1.5 — 엔진 스냅숏(0.5초)의 p.yaw 를 그대로 읽으면 1인칭 시선이 2fps 로 계단처럼 끊겼다.
      //  화면 쪽에서 60fps 로 보간되는 **로봇 몸통 방향**(r.face = robot.js 가 group.rotation.y 로 쓰는 값)을
      //  그대로 쓴다. r.face 는 걸음 방향(가감속)·경주차 곡선·놀이기구 좌석·대화 상대를 모두 따라가므로
      //  걷기·주행·탑승에서 시선이 몸과 같은 방향을 본다.
      //  규약 확인: 로봇 몸통 정면 = (sin(π-face), -cos(π-face)) = 카메라 시선 규약 (sin yaw, -cos yaw)
      //  → yaw = π - r.face. (robot.js·pet3d.js 가 함께 쓰는 `face = π - yaw` 규약의 역변환)
      var baseYaw = (typeof r.face === 'number') ? (Math.PI - r.face) : (p ? p.yaw : 0);
      var yaw = baseYaw + app.eyeLookYaw;
      var pitch = app.eyePitch;
      var look = new T.Vector3(
        camera.position.x + Math.sin(yaw) * Math.cos(pitch) * 6,
        camera.position.y + Math.sin(pitch) * 6,
        camera.position.z - Math.cos(yaw) * Math.cos(pitch) * 6
      );
      camera.lookAt(look);
      return;
    }
    if (app.interior >= 0) {
      var b = app.interiorBuilding;
      var base = interiorOrigin(b);
      var c = app.cam;
      var tgt = new T.Vector3(base.x, base.y + 0.9, base.z);
      camera.position.set(
        tgt.x + Math.sin(c.az) * Math.cos(c.el) * c.dist,
        tgt.y + Math.sin(c.el) * c.dist,
        tgt.z + Math.cos(c.az) * Math.cos(c.el) * c.dist
      );
      camera.lookAt(tgt);
      return;
    }
    var c2 = app.cam;
    // 그랑프리 출발선으로 부드럽게 이동 — 사용자가 화면을 만지면 곧바로 수동 시점으로 풀린다.
    if (app.camGoal) {
      var k = clamp((dt || 0.016) * 1.6, 0, 0.25);
      c2.tx += (app.camGoal.tx - c2.tx) * k;
      c2.tz += (app.camGoal.tz - c2.tz) * k;
      if (app.camGoal.dist !== undefined) c2.dist += (app.camGoal.dist - c2.dist) * k;
      if (app.camGoal.el !== undefined) c2.el += (app.camGoal.el - c2.el) * k;
      if (app.camGoal.az !== undefined) c2.az += (app.camGoal.az - c2.az) * k;
      // 목표 높이도 옮긴다 — 시상식처럼 무대가 지면보다 높을 때(기본 0.6m)
      if (app.camGoal.ty !== undefined) {
        c2.ty = c2.ty === undefined ? 0.6 : c2.ty;
        c2.ty += (app.camGoal.ty - c2.ty) * k;
      }
      var ddx = app.camGoal.tx - c2.tx, ddz = app.camGoal.tz - c2.tz;
      if (ddx * ddx + ddz * ddz < 0.04 && (!app.camGoal.dist || Math.abs(app.camGoal.dist - c2.dist) < 0.3)) {
        app.camGoal = null;
      }
    }
    // v5.9.20 — 🌐 멀티: 접속자가 조종 중이면 그 로봇을 3인칭으로 부드럽게 따라간다(끌어서 돌리면 그 둘레를 돈다).
    var mfol = window.PetMulti && window.PetMulti.followTarget ? window.PetMulti.followTarget() : null;
    if (mfol) {
      var mk = clamp((dt || 0.016) * 9, 0, 1);
      c2.tx += (mfol.x - c2.tx) * mk;
      c2.tz += (mfol.z - c2.tz) * mk;
      c2.ty = 0.6 + ((mfol.y || 0) - (MV.ridgeHeight ? MV.ridgeHeight(mfol.x, mfol.z) : 0));
      // v5.12.0 — 건물·기둥이 로봇을 가리면 카메라를 그만큼 당긴다(부드럽게)
      var gd = window.RustPet && window.RustPet.ground;
      var free = gd ? gd.camera(mfol.sky, mfol.x, mfol.z, c2.az, c2.el, c2.dist, nearStation(mfol) ? 15 : 4) : c2.dist;
      if (nearStation(mfol) === 2) free = Math.min(free, 6);            // 중앙역 대합실 — 천장 밑에 머문다
      if (mfol.hold) free = Math.min(c2.dist, 6.5);      // 승강장 위에 서 있을 때는 땅의 벽과 상관없다
      else if (gd && gd.sight && !mfol.sky && MV.ridgeHeight && MV.ridgeHeight(mfol.x, mfol.z) > 3) free = Math.min(free, gd.sight(mfol.x, mfol.z, (mfol.y || 0) + 0.6, c2.az, c2.el, c2.dist));
      app.camPull = app.camPull === undefined ? free : app.camPull + (Math.min(free, c2.dist) - app.camPull) * clamp((dt || 0.016) * (free < app.camPull ? 10 : 3), 0, 1);
    }
    else app.camPull = undefined;
    c2.dist   = clamp(c2.dist, 2.0, MAX_DIST);
    var reach = app.camPull === undefined ? c2.dist : Math.min(c2.dist, app.camPull);
    c2.el = orbitElevation(c2.el);
    var target = new T.Vector3(c2.tx, c2.ty === undefined ? 0.6 : c2.ty, c2.tz);
    camera.position.set(
      target.x + Math.sin(c2.az) * Math.cos(c2.el) * reach,
      target.y + Math.sin(c2.el) * reach,
      target.z + Math.cos(c2.az) * Math.cos(c2.el) * reach
    );
    target.y += MV.ridgeHeight(target.x,target.z);
    camera.position.y += MV.ridgeHeight(target.x,target.z);
    camera.position.y = Math.max(camera.position.y,MV.ridgeHeight(camera.position.x,camera.position.z)+1.1);
    // At ground level, continue tilting the sight line instead of burying the camera.
    if (c2.el < 0) target.y = camera.position.y - Math.sin(c2.el) * c2.dist;
    camera.lookAt(target);
  }

  /** 해 그림자 상자를 보는 곳으로 옮긴다 — 120m 상자라 발밑 그림자가 또렷하다.
   *  v5.7.1 — 그림자 지도를 매 프레임 다시 그리지 않는다(renderer.shadowMap.autoUpdate=false).
   *   · 낮: 그림자 상자 중심이 0.6m 넘게 움직였거나 20프레임마다 한 번만 needsUpdate
   *        (걷는 로봇 그림자는 반영되고, 그림자 패스는 1/20로 줄어든다).
   *   · 밤: 그림자를 아예 끈다(shadowMap.enabled=false, sun.castShadow=false) — 밤 화면이 깨끗하고 패스 비용 0. */
  var SUN_DIR = null;
  var shadowNight = false;
  var shadowLastX = 1e9, shadowLastZ = 1e9, shadowAge = 999;
  var SHADOW_REFRESH_FRAMES = 20;
  // v5.9.11 — 그림자 상자 반폭(m). 근접(거리 ≤95m)은 ±48m 로 촘촘하게, 멀리 축소하면 최대 ±220m 까지 넓혀
  //  144m 금융허브 마천루의 그림자가 상자 밖에서 대각선으로 잘리지 않게 한다(그리기 호출 +0).
  var shadowBox = 0;
  function setShadowDay(night, daylight) {
    var off = !!night || (daylight !== undefined && daylight < 0.30);
    if (off === shadowNight) return;
    shadowNight = off;
    try {
      renderer.shadowMap.enabled = !off;
      if (MV.sun) MV.sun.castShadow = !off;
      renderer.shadowMap.needsUpdate = true;
    } catch (e) {}
    shadowLastX = 1e9; shadowAge = 999;   // 다시 켤 때 곧바로 한 장 갱신
  }
  function updateSunShadow() {
    if (MV.orbit && MV.orbit.active()) return;   // v5.9.14 — 궤도 비행 중에는 궤도가 해 빛을 직접 둔다
    var S = MV.sun;
    if (!S) return;
    if (!SUN_DIR) SUN_DIR = new T.Vector3(15, 25, 13).normalize().multiplyScalar(215);
    // v5.9.11 — 그림자 상자를 카메라 거리에 맞춰 자동 확대: 근접 ≤95m → ±48m · 축소 → 최대 ±220m
    var camDist = app.cam.dist || 70;
    var wantBox = camDist <= 95 ? 48 : Math.min(220, Math.max(48, camDist * 0.62));
    if (Math.abs(wantBox - shadowBox) > 6) {
      shadowBox = wantBox;
      var sc = S.shadow.camera;
      sc.left = -shadowBox; sc.right = shadowBox; sc.top = shadowBox; sc.bottom = -shadowBox;
      sc.far = 520 + Math.max(0, shadowBox - 48) * 1.6;   // 넓힌 상자의 모서리까지 — 220m 에서 795m
      sc.updateProjectionMatrix();
      shadowLastX = 1e9; shadowAge = 999;                 // 바꾼 뒤 곧바로 한 장 다시 그린다
    }
    var cx = app.cam.tx, cz = app.cam.tz;
    if (app.eye >= 0 && app.robots[app.eye]) {
      cx = app.robots[app.eye].group.position.x;
      cz = app.robots[app.eye].group.position.z;
    } else if (app.interior >= 0 && app.interiorBuilding) {
      cx = app.interiorBuilding.x; cz = app.interiorBuilding.z;
    }
    // v5.8.1 — 로켓 마을(x 1018..1350)까지 그림자 상자가 따라가게 넓혔다.
    cx = clamp(cx, -360, 1660);   // v5.9.8 — 달빛 정원 마을(1200,600) · 하늘공항 동쪽(1650)까지 그림자
    cz = clamp(cz, -400, 820);
    S.position.set(cx + SUN_DIR.x, SUN_DIR.y, cz + SUN_DIR.z);
    S.target.position.set(cx, 0, cz);
    S.target.updateMatrixWorld();
    if (shadowNight) return;
    shadowAge++;
    var moved = Math.abs(cx - shadowLastX) + Math.abs(cz - shadowLastZ);
    if (moved > 0.6 || shadowAge >= SHADOW_REFRESH_FRAMES) {
      shadowLastX = cx; shadowLastZ = cz; shadowAge = 0;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function panCamera(dx, dy) {
    if (window.PetMulti && window.PetMulti.panHook && window.PetMulti.panHook(dx, dy)) return;   // v5.9.20 — 🌐 조종 중 한 손가락 끌기 = 내 로봇 둘레 회전
    if(MV.loop.active()){MV.loop.drag(dx,dy);return;}
    // v5.9.12 — 🛸 우주 마을(시선 중심이 1,800m 상공)에서는 한 손가락 드래그도 지도 이동 대신 **궤도 회전**.
    //  (예전처럼 ty 가 0.6 으로 가라앉지 않고 거주지 둘레를 자유롭게 돌며 내려다본다)
    if (app.cam.ty > 500) {
      app.cam.az -= dx * 0.008;
      app.cam.el = orbitElevation(app.cam.el + dy * 0.006);
      return;
    }
    // 지도 앱과 같은 1:1 감각 — 손가락이 흐른 방향·거리만큼 마을이 따라온다.
    //  화면 1px 이 마을 몇 단위인지: 2·tan(fov/2)·dist / 화면높이 (원근 그대로)
    //  땅을 비스듬히 내려다보므로 세로는 1/sin(고도) 만큼 더 늘인다.
    var c = app.cam;
    var hPx = Math.max(1, window.innerHeight);
    var k = 2 * Math.tan((camera.fov * D2R) / 2) * c.dist / hPx;
    var kd = k / Math.max(0.30, Math.sin(c.el));
    // 화면 오른쪽 = (cos az, -sin az) · 화면 안쪽(멀어지는 쪽) = (sin az, cos az)
    var rightX = Math.cos(c.az), rightZ = -Math.sin(c.az);
    var inX = Math.sin(c.az), inZ = Math.cos(c.az);
    // (sin az, cos az) 는 시점에서 **카메라 쪽**으로 향하는 벡터다. 손가락을 아래로 밀면(dy>0)
    // 마을이 아래로 흐르도록 시점을 카메라 반대쪽(멀어지는 쪽)으로 옮긴다.
    if (app.interior >= 0) {
      c.tx -= rightX * dx * k + inX * dy * kd;
      c.tz -= rightZ * dx * k + inZ * dy * kd;
      return;
    }
    c.tx -= rightX * dx * k + inX * dy * kd;
    c.tz -= rightZ * dx * k + inZ * dy * kd;
    if (c.ty > .6) c.ty = .6 + (c.ty - .6) * Math.exp(-Math.hypot(dx*k,dy*kd)/100);
    // Leave room at the outer edge of the terrain for the whole viewport.
    // v5.8.1 — 멀리 축소(4,200m)한 채 세 도시 사이를 옮겨 다닐 수 있게 시선 중심 범위를 넓혔다.
    c.tx = clamp(c.tx, -2200, 3200);
    c.tz = clamp(c.tz, -2200, 3200);
  }

  // ------------------------------------------------------------ 로봇
  var GLYPHS = {
    joy: '😊', flutter: '💓', love: '❤️', touched: '🥹', proud: '😤', grateful: '🙏',
    cheer: '💪', excited: '🤩', playful: '😜', curious: '🤔', focus: '🧐', calm: '😌',
    languid: '😑', sleepy: '😴', spacedout: '💫', hungry: '🍙', shy: '😳', surprise: '😮',
    flustered: '😵', bewildered: '😕', relief: '😊', comfort: '🤗', sorry: '😢',
    gloomy: '😔', sulky: '😒', wronged: '😣', jealous: '😠', wary: '👀', grumble: '😤', exhausted: '🥵'
  };
  var iconCache = {};
  function emotionIcon(key, color) {
    var k = key + '|' + color;
    if (iconCache[k]) return iconCache[k];
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    g.beginPath();
    g.arc(64, 64, 54, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.94)';
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = '#' + ('000000' + color.toString(16)).slice(-6);
    g.stroke();
    g.font = '64px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(GLYPHS[key] || '🙂', 64, 70);
    var tex = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(0.62, 0.62, 1);
    sp.renderOrder = 20;
    iconCache[k] = sp;
    return sp;
  }

  // ------------------------------------------------------------ 감정 기호 (v1.4.2 3e6b605 그대로 이식)
  //  v1.4.2 는 로봇이 감정을 느낄 때마다 머리 위로 하트·음표·번개 같은 기호를 띄웠다.
  //  v3.x 로 다시 쓰면서 이 조각(글리프 텍스처·effect 스프라이트)이 통째로 빠져
  //  "애들 감정 표현하는 게 사라졌다"는 제보가 왔다 — 원본을 손대지 않고 그대로 되살린다.
  var glyphCache = {};
  function glyphTexture(kind, colorHex) {
    var key = kind + '|' + colorHex;
    if (glyphCache[key]) return glyphCache[key];
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = colorHex;
    g.strokeStyle = colorHex;
    g.shadowColor = colorHex;
    g.shadowBlur = 12;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (kind === 'heart') {
      g.beginPath();
      g.moveTo(64, 104);
      g.bezierCurveTo(20, 74, 24, 34, 50, 30);
      g.bezierCurveTo(60, 28, 64, 38, 64, 42);
      g.bezierCurveTo(64, 38, 68, 28, 78, 30);
      g.bezierCurveTo(104, 34, 108, 74, 64, 104);
      g.closePath();
      g.fill();
    } else if (kind === 'note') {
      g.beginPath();
      g.ellipse(50, 92, 22, 16, -0.4, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(70, 90);
      g.lineTo(70, 28);
      g.lineTo(96, 40);
      g.lineTo(96, 58);
      g.lineTo(78, 50);
      g.lineTo(78, 90);
      g.stroke();
    } else if (kind === 'bolt') {
      g.beginPath();
      g.moveTo(74, 14);
      g.lineTo(38, 70);
      g.lineTo(60, 70);
      g.lineTo(52, 114);
      g.lineTo(92, 56);
      g.lineTo(68, 56);
      g.closePath();
      g.fill();
    } else if (kind === 'star' || kind === 'sparkle') {
      g.beginPath();
      g.moveTo(64, 12);
      g.quadraticCurveTo(70, 58, 116, 64);
      g.quadraticCurveTo(70, 70, 64, 116);
      g.quadraticCurveTo(58, 70, 12, 64);
      g.quadraticCurveTo(58, 58, 64, 12);
      g.closePath();
      g.fill();
    } else if (kind === 'cloud') {
      g.beginPath();
      g.arc(46, 66, 22, 0, Math.PI * 2);
      g.arc(72, 58, 26, 0, Math.PI * 2);
      g.arc(94, 70, 18, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 'drop') {
      g.beginPath();
      g.moveTo(64, 20);
      g.bezierCurveTo(92, 60, 96, 78, 96, 88);
      g.arc(64, 88, 32, 0, Math.PI, false);
      g.bezierCurveTo(32, 78, 36, 60, 64, 20);
      g.closePath();
      g.fill();
    } else if (kind === 'anger') {
      g.beginPath();
      g.moveTo(64, 22);
      g.lineTo(76, 54);
      g.lineTo(108, 54);
      g.lineTo(82, 74);
      g.lineTo(92, 108);
      g.lineTo(64, 86);
      g.lineTo(36, 108);
      g.lineTo(46, 74);
      g.lineTo(20, 54);
      g.lineTo(52, 54);
      g.closePath();
      g.fill();
    } else if (kind === 'zzz') {
      g.font = 'bold 74px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('z', 44, 84);
      g.font = 'bold 50px Georgia, serif';
      g.fillText('z', 86, 50);
      g.font = 'bold 34px Georgia, serif';
      g.fillText('z', 108, 24);
    } else {
      // ?, !, ~ — 글꼴이 있는 문자만 쓴다.
      g.font = 'bold 92px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(kind === 'question' ? '?' : (kind === 'alert' ? '!' : kind), 64, 66);
    }
    var tex = new T.CanvasTexture(c);
    glyphCache[key] = tex;
    return tex;
  }

  var GLYPH_BY_EFFECT = {
    heart: 'heart', note: 'note', question: 'question', bolt: 'bolt', zzz: 'zzz',
    sparkle: 'sparkle', star: 'star', drop: 'drop', anger: 'anger', cloud: 'cloud',
    exclaim: 'alert', dots: '~', food: 'note', steam: '~', none: 'note'
  };

  /** 상태 색(배열)을 CSS 색으로. */
  function cssRgb(rgb) {
    if (!rgb || rgb.length < 3) return '#ffd27a';
    return 'rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')';
  }

  // ------------------------------------------------------------ 상태 이펙트 (v1.4.2 그대로)
  var effects = [];
  function spawnEffect(rig, kind, colorHex) {
    var tex = glyphTexture(GLYPH_BY_EFFECT[kind] || 'note', colorHex || '#ffd27a');
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    var base = rig.headWorld(new T.Vector3());
    sp.position.set(base.x + (Math.random() - 0.5) * 0.3, base.y + 0.35, base.z + (Math.random() - 0.5) * 0.2);
    var sc = 0.16 + Math.random() * 0.1;
    sp.scale.set(sc, sc, 1);
    scene.add(sp);
    effects.push({ sprite: sp, life: 0, ttl: 1.6 + Math.random() * 1.2, vy: 0.32 + Math.random() * 0.2, sc: sc });
  }
  function updateEffects(dt) {
    for (var i = effects.length - 1; i >= 0; i--) {
      var e = effects[i];
      e.life += dt;
      e.sprite.position.y += e.vy * dt;
      var k = e.life / e.ttl;
      e.sprite.material.opacity = k < 0.2 ? k / 0.2 : (k > 0.65 ? (1 - k) / 0.35 : 1);
      e.sprite.position.x += Math.sin(e.life * 3 + i) * 0.02 * dt * 10;
      if (k >= 1) {
        scene.remove(e.sprite);
        e.sprite.material.dispose();
        effects.splice(i, 1);
      }
    }
  }

  /** 감정 표현 — v1.4.2 처는 로봇마다 1.4~3.0초에 한 번 머리 위로 기호를 띄운다. */
  function spawnEmotionEffects(dt) {
    for (var i = 0; i < app.robots.length; i++) {
      var r = app.robots[i];
      if (!r || !r.group || !r.group.visible) continue;
      var p = r.data || r.pet;
      if (!p || !p.state) continue;
      // 충전소에서 충전 중이면 번쩍번쩍
      if (p.errand && p.errand.shop === 5 && p.hint && p.hint.indexOf('충전 중') >= 0) {
        r.nextCharge = (r.nextCharge === undefined ? 0.3 : r.nextCharge) - dt;
        if (r.nextCharge <= 0) {
          spawnEffect(r, 'bolt', '#8fe0ff');
          r.nextCharge = 0.7 + Math.random() * 0.5;
        }
      }
      // 감정 이펙트 — 가끔 머리 위로
      if (r.nextEffect === undefined || r.nextEffect > 3.2) r.nextEffect = 1 + Math.random() * 2;
      r.nextEffect -= dt;
      if (r.nextEffect <= 0) {
        var st = p.state;
        var face = st.face || {};
        var count = Math.max(1, Math.min(3, face.effectCount || 1));
        var kind = face.effect || 'none';
        if (kind !== 'none') {
          var hex = cssRgb(st.accent || st.color || p.color);
          for (var c = 0; c < count; c++) spawnEffect(r, kind, hex);
        }
        r.nextEffect = 1.4 + Math.random() * 1.6;
      }
    }
  }

  function makeRobot(p, i) {
    // 클로드판 로봇 리그(robot.js) 그대로 — 트레드·집게 팔·쌍안경 헤드·가슴 도트 LED·이름표.
    if (!window.PetRig) return null;
    var r = new PetRig.Robot(p, MV.actors);
    if (!r || !r.group) return null;
    r.group.userData.petIndex = i;
    r.group.traverse(function (o) { o.userData.petIndex = i; });
    r.pet = p;
    r.track = new Track();
    // 머리 위 이모지 표정 — 이름표 오른쪽 위에 둥실 (v3 방식 그대로)
    var icon = emotionIcon(p.state ? p.state.emotionKey : 'calm', (p.state ? hexColor(p.state.color) : hexColor(p.color)));
    var holder = new T.Group();
    holder.position.set(0.40, 1.95, 0);
    holder.add(icon);
    r.group.add(holder);
    r.icon = icon;
    r.iconHolder = holder;
    app.robots[i] = r;
    // 리그 굽기 — 팔·머리·집게 같은 애니메이션 그룹은 그대로 두고, 그 안의 고정 조각만 합친다.
    // 눈동자·안테나 끝·바퀴·선택 링은 개별로 움직이므로 남긴다. (1마리 52메시 → 20여 개)
    if (MV.bakeRig) {
      try {
        MV.bakeRig(r.group, [r.pupils, r.tips, r.wheels, r.ring, r.shadow, r.label, r.iconHolder]);
      } catch (e) { /* 굽기 실패해도 그대로 그린다 */ }
    }
    return r;
  }

  // ------------------------------------------------------------ 먼 로봇 대체 메시 (v4.1.0 · 30마리 60fps)
  // 로봇 한 마리는 구운 뒤에도 20여 개 메시다. 33마리를 다 그리면 그리기 호출이 40% 늘어
  // 폰에서 60fps 여유가 줄어든다. 그래서 **카메라에서 먼 로봇**(28m 밖, 선택·대화·운전 중이
  // 아닌)은 같은 생김새의 3조각짜리 대체 메시 하나로 그린다(구워서 1번의 그리기 호출).
  function farProxyFor(p) {
    var g = new T.Group();
    var body = MV.mat(hexColor(p.color), { metal: 0.05, rough: 0.72 });
    var accent = MV.mat(hexColor(p.accent), { metal: 0.05, rough: 0.62 });
    var dark = MV.mat(0x2a2c33, { metal: 0.1, rough: 0.8 });
    MV.box(g, 0.22, 0.20, 0.52, null, 0.00, 0.10, 0.23, { material: dark, shadow: false });
    MV.box(g, 0.22, 0.20, 0.52, null, 0.00, 0.10, -0.23, { material: dark, shadow: false });
    MV.rbox(g, 0.64, 0.38, 0.42, 0.08, null, 0, 0.38, 0, { material: body, shadow: false });
    MV.rbox(g, 0.5, 0.1, 0.34, 0.04, null, 0, 0.60, 0, { material: accent, shadow: false });
    MV.rbox(g, 0.56, 0.28, 0.28, 0.06, null, 0, 0.80, 0, { material: body, shadow: false });
    MV.rbox(g, 0.46, 0.10, 0.24, 0.03, null, 0, 0.86, 0.02, { material: accent, shadow: false });
    if (MV.flatten) {
      try { MV.flatten(g); } catch (e) { /* 굽기 실패해도 그린다 */ }
    }
    g.traverse(function (o) { o.userData.petIndex = p.id; });
    return g;
  }

  function rebuildRobots() {
    app.robots.forEach(function (r) { if (r && r.group) MV.actors.remove(r.group); });
    app.robots = [];
    app.pets.forEach(function (p, i) { makeRobot(p, i); });
  }

  // ------------------------------------------------------------ 놀이기구 애니메이션
  // 롤러코스터 운행표 (v4.2.0) — 1바퀴 주행 + 승강장 정차.
  //  예전에는 `t = c * 0.055` 로 쉬지 않고 돌아서, 타고 내릴 틈이 없었다(사용자 지적).
  //  한 주기 = 정차 5.5초 + 주행 18.2초. 주행 구간은 **양 끝에서 속도가 0 인** 곡선
  //  (사이클로이드: s - sin(2πs)/2π)으로 이어 출발·도착이 부드럽다.
  var COASTER_DWELL = 5.5;          // 승강장(t=0) 정차(초)
  var COASTER_LAP = 18.2;           // 한 바퀴 주행(초) — 예전 0.055/s 와 같은 평균 속도
  var COASTER_CYCLE = COASTER_DWELL + COASTER_LAP;
  function coasterProgress(clock) {
    var u = ((clock % COASTER_CYCLE) + COASTER_CYCLE) % COASTER_CYCLE;
    if (u < COASTER_DWELL) return 0;                  // 승강장에 서서 타고 내린다
    var s = (u - COASTER_DWELL) / COASTER_LAP;
    return s - Math.sin(s * Math.PI * 2) / (Math.PI * 2);
  }
  // ------------------------------------------------------------ 범퍼카 주행 물리 (v4.2.0)
  //  경기장(넓은 사각형) 안에서 차 8대가 서로 부딪히고 벽에 튕긴다. 실제 범퍼카처럼
  //   - 벽: 법선 반사 + 속도 0.88 (고무 범퍼가 흡수)
  //   - 차끼리: 질량 같은 탄성 충돌 + 밀어내기(겹침 해소) + 스파크
  //  로봇이 타면(p.ride === 'bumper') 그 차에 태워 보낸다 — `seatFor` 가 차 행렬을 쓴다.
  var bumperState = null;
  function bumperInit() {
    var B = RIDES.bumper;
    var st = [];
    var homes = B.home || [];
    for (var i = 0; i < B.cars.length; i++) {
      var h = homes[i % homes.length] || [0, 0, 0];
      var a = h[2] || 0;
      var speed = 2.4 + (i % 4) * 0.35;
      st.push({
        x: h[0], z: h[1], a: a,
        vx: Math.sin(a) * speed, vz: Math.cos(a) * speed,
        wheel: 0
      });
      B.cars[i].position.set(h[0], 0, h[1]);
      B.cars[i].rotation.y = a;
    }
    bumperState = { cars: st, sparks: [], pool: [], acc: 0 };
    B.state = bumperState;
  }
  function bumperSpark(st, x, z, y) {
    var sp = null;
    for (var i = 0; i < st.pool.length; i++) {
      if (!st.pool[i].visible) { sp = st.pool[i]; break; }
    }
    if (!sp) {
      if (st.pool.length >= 14) return;
      sp = new T.Mesh(new T.SphereGeometry(0.16, 6, 5),
        new T.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.95 }));
      st.pool.push(sp);
      MV.root.add(sp);
    }
    sp.visible = true;
    sp.position.set(x, y, z);
    sp.scale.setScalar(0.6 + Math.random() * 0.7);
    sp.userData.life = 0.28;
    sp.material.opacity = 0.95;
  }
  function bumperTick(dt, clock) {
    var B = RIDES.bumper;
    if (!bumperState) bumperInit();
    var st = bumperState;
    var step = Math.min(dt, 0.05);
    var hw = B.arena.hw - 1.15, hd = B.arena.hd - 1.15;   // 차 반지름만큼 안쪽
    var n = st.cars.length;
    var i, j;
    // 태운 로봇이 있나 — 없으면 차들이 제자리로 돌아가 **정차·정리**한다(브리프 요구).
    var ridden = false;
    if (app.pets) {
      for (var rp = 0; rp < app.pets.length; rp++) {
        if (app.pets[rp] && app.pets[rp].ride === 'bumper') { ridden = true; break; }
      }
    }
    var drive = B.drive || {};           // v5.13.0 — 사람이 모는 차 {번호: 함수(차, dt)} (web/site/fair.js)
    for (var dk in drive) ridden = true;
    st.ridden = ridden;
    for (i = 0; i < n; i++) {
      var c = st.cars[i];
      // 조향 — 벽에 붙으면 살짝 돌려 나가게(실제 범퍼카처럼 계속 달린다)
      var steer = Math.sin(clock * 0.9 + i * 2.1) * 0.9;
      var sp = Math.hypot(c.vx, c.vz);
      if (drive[i]) drive[i](c, step);
      else if (sp > 0.2) {
        var ang = Math.atan2(c.vx, c.vz) + steer * step * (ridden ? 1 : 0);
        c.vx = Math.sin(ang) * sp;
        c.vz = Math.cos(ang) * sp;
      }
      c.x += c.vx * step;
      c.z += c.vz * step;
      c.wheel += sp * step * 3.0;
      // 벽 반사
      if (c.x > hw) { c.x = hw - (c.x - hw); c.vx = -Math.abs(c.vx) * 0.88; bumperSpark(st, B.arena.cx + hw, B.arena.cz + c.z, 0.55); if (AUDIO) AUDIO.hit(B.arena.cx + hw, 0.55, B.arena.cz + c.z, 0.45); }
      if (c.x < -hw) { c.x = -hw + (-hw - c.x); c.vx = Math.abs(c.vx) * 0.88; bumperSpark(st, B.arena.cx - hw, B.arena.cz + c.z, 0.55); if (AUDIO) AUDIO.hit(B.arena.cx - hw, 0.55, B.arena.cz + c.z, 0.45); }
      if (c.z > hd) { c.z = hd - (c.z - hd); c.vz = -Math.abs(c.vz) * 0.88; bumperSpark(st, B.arena.cx + c.x, B.arena.cz + hd, 0.55); if (AUDIO) AUDIO.hit(B.arena.cx + c.x, 0.55, B.arena.cz + hd, 0.45); }
      if (c.z < -hd) { c.z = -hd + (-hd - c.z); c.vz = Math.abs(c.vz) * 0.88; bumperSpark(st, B.arena.cx + c.x, B.arena.cz - hd, 0.55); if (AUDIO) AUDIO.hit(B.arena.cx + c.x, 0.55, B.arena.cz - hd, 0.45); }
      // 최소 속도 — 서 있지 않게 (로봇이 없으면 천천히 제자리로 돌아간다)
      var v = Math.hypot(c.vx, c.vz);
      if (drive[i]) { /* 사람이 몬다 — 벽과 부딪힘만 받는다 */ }
      else if (!ridden) {
        var h0 = (B.home && B.home[i % B.home.length]) || [0, 0, 0];
        var dxh = h0[0] - c.x, dzh = h0[1] - c.z;
        var dh = Math.hypot(dxh, dzh);
        if (dh > 0.5) {
          c.vx += (dxh / dh * 1.1 - c.vx) * Math.min(1, step * 1.4);
          c.vz += (dzh / dh * 1.1 - c.vz) * Math.min(1, step * 1.4);
        } else {
          c.vx *= Math.max(0, 1 - step * 2.4);
          c.vz *= Math.max(0, 1 - step * 2.4);
        }
      } else if (v < 1.6) {
        var na = Math.atan2(c.vx, c.vz) + (i % 2 ? 0.12 : -0.12);
        c.vx = Math.sin(na) * 1.7;
        c.vz = Math.cos(na) * 1.7;
      } else if (v > 5.2) {
        c.vx *= 5.2 / v; c.vz *= 5.2 / v;
      }
    }
    // 차끼리 탄성 충돌 (가벼운 반발력 + 방향 전환 + 스파크)
    var R = 2.05;                       // 두 차 반지름 합(범퍼 링 포함)
    for (i = 0; i < n; i++) {
      for (j = i + 1; j < n; j++) {
        var a = st.cars[i], b = st.cars[j];
        var dx = b.x - a.x, dz = b.z - a.z;
        var d = Math.hypot(dx, dz);
        if (d > R || d < 1e-4) continue;
        var nx = dx / d, nz = dz / d;
        var overlap = (R - d) * 0.5;
        a.x -= nx * overlap; a.z -= nz * overlap;
        b.x += nx * overlap; b.z += nz * overlap;
        var va = a.vx * nx + a.vz * nz;
        var vb = b.vx * nx + b.vz * nz;
        if (va - vb > 0) {
          var imp = (va - vb) * 0.94;    // 거의 완전 탄성
          a.vx -= nx * imp; a.vz -= nz * imp;
          b.vx += nx * imp; b.vz += nz * imp;
          if (imp > 0.7 && st.ridden) bumperSpark(st, B.arena.cx + (a.x + b.x) / 2, B.arena.cz + (a.z + b.z) / 2, 0.6);
          if (imp > 0.7 && AUDIO) {
            AUDIO.hit(B.arena.cx + (a.x + b.x) / 2, 0.6, B.arena.cz + (a.z + b.z) / 2, Math.min(1, imp / 3.2));
          }
        }
      }
    }
    // 차체 자리·방향 반영
    for (i = 0; i < n; i++) {
      var car = B.cars[i], cs = st.cars[i];
      car.position.set(cs.x, 0, cs.z);
      car.rotation.y = drive[i] ? cs.a : Math.atan2(cs.vx, cs.vz);
      car.userData.wheel = cs.wheel;
      car.updateMatrixWorld(true);      // 로봇 좌석이 이 행렬을 쓴다
    }
    // 스파크 수명
    for (i = 0; i < st.pool.length; i++) {
      var s2 = st.pool[i];
      if (!s2.visible) continue;
      s2.userData.life -= dt;
      var lf = s2.userData.life;
      if (lf <= 0) { s2.visible = false; continue; }
      s2.scale.multiplyScalar(1 + dt * 3.2);
      s2.material.opacity = Math.max(0, lf * 3.2);
    }
  }

  var COASTER_T = 0;
  /** 놀이기구 시계 — 함께 있는 사람들이 같은 모습을 보도록 마을 시계를 따른다(v5.13.0) */
  function rideClock() { return app.rideClock === undefined ? app.clock : app.rideClock; }
  MV.rideClock = rideClock;
  function animateRides(dt) {
    var c = rideClock();
    if (RIDES.ferris) {
      RIDES.ferris.wheel.rotation.z = -c * 0.16;
      // 캐빈은 중력대로 수직을 유지한다(바퀴가 돌아도 뒤집히지 않게).
      if (RIDES.ferris.cabs) RIDES.ferris.cabs.forEach(function (cab) { cab.rotation.z = -RIDES.ferris.wheel.rotation.z; });
      RIDES.ferris.wheel.updateMatrixWorld(true);
    }
    if (RIDES.carousel) { RIDES.carousel.spin.rotation.y = c * 0.5; RIDES.carousel.spin.updateMatrixWorld(true); }
    if (RIDES.viking) {
      // v4.2.0 — 실제 바이킹의 **진자 운동**. 0(수직) 기준 좌우 대칭으로 흔들리고,
      //  아래(0)에서 가장 빠르며 양쪽 최고점(±57°)에서 잠깐 멈추듯 느려진다.
      //  주기 7.5초 = 진자 길이 12m·중력(2π√(L/g)) — 실제 대형 바이킹과 같은 결.
      //  (예전 `0.36 + sin(c*0.62)*0.5` 는 중심이 0.36 만큼 치우쳐 한쪽으로만 크게 흔들렸다.)
      var VK_A = 1.0, VK_W = 2 * Math.PI / 7.5;      // 진폭 1.0 rad ≈ 57° · 각진동수
      var vk = VK_A * Math.sin(c * VK_W), vs = MV.vikingSwing && MV.vikingSwing(c);   // 웹은 쉬는 때가 있는 흔들림(러스트)
      if (vs) vk = vs[0];
      RIDES.viking.ship.rotation.z = vk;
      RIDES.viking.angle = vk;
      RIDES.viking.omega = vs ? vs[1] : VK_A * VK_W * Math.cos(c * VK_W);
    }
    if (RIDES.drop) {
      var t = c % 26;
      var y = 13.0;
      if (t < 9) y = 2.0 + (t / 9) * 20.0;
      else if (t < 11.5) y = 22.0;
      else if (t < 13.5) y = 22.0 - ((t - 11.5) / 2) * 19.0;
      else y = 3.0 + Math.sin((t - 13.5) * 0.6) * 0.15;
      RIDES.drop.car.position.y = y;
    }
    if (RIDES.bumper) bumperTick(dt, c);
    if (RIDES.cruise && MV.cruisePose) {
      // 유람선 — 강물 수로를 따라 정박·왕복(layout.rs cruise_pose 와 같은 식).
      var cp = MV.cruisePose(c);
      RIDES.cruise.g.position.set(cp.x, 0, cp.z);
      RIDES.cruise.g.rotation.y = cp.yaw;
      // 물 위에서 살짝 흔들린다(정박 중에도).
      RIDES.cruise.g.position.y = Math.sin(c * 1.1) * 0.045;
      RIDES.cruise.g.rotation.z = Math.sin(c * 0.8 + 0.5) * 0.012;
      RIDES.cruise.g.updateMatrixWorld(true);
    }
    if (RIDES.coaster && RIDES.coaster.cars.length) {
      // v4.1.2 — 열차가 레일의 **3D 접선**(오르막·내리막)만큼 같이 기운다.
      // 예전엔 `rotation.y`(요)만 맞춰서 경사면에서도 차체가 수평으로 떠 있었다.
      // 규약: 열차 차체는 **+z 가 정면**, `rotation.order='YXZ'` → R = Ry(요)·Rx(피치).
      RIDES.coaster.cars.forEach(function (car, k) {
        var base = coasterProgress(c);
        var t = ((base - k * 0.012) % 1 + 1) % 1;
        var pos = RIDES.coaster.curve.getPoint(t);
        var tan = RIDES.coaster.curve.getTangent(t);
        car.position.set(pos.x, pos.y + 0.16, pos.z);
        car.rotation.order = 'YXZ';
        car.rotation.y = Math.atan2(tan.x, tan.z);
        //  three.js 의 Rx(θ) 는 +z 를 (0, -sinθ, cosθ) 로 보낸다 — 오르막(tan.y>0)에서
        //  차체 앞이 들리려면 회전은 **음수**다(브리프 그대로 -asin).
        car.rotation.x = -Math.asin(clamp(tan.y, -0.995, 0.995));
        car.userData.t = t;
        car.updateMatrixWorld(true); // 좌석(로봇)이 이 행렬로 자리를 잡는다
      });
    }
    // 서킷 위 고정 더미 차 2대는 v4.2.0 에서 없앴다 — 트랙 위에 세워 둔 차가 주행을 막았고,
    //  사용자가 사진으로 지적했다. 차고 앞·마을 주차장 차량(MV.makeCar)은 그대로 둔다.
  }

  // ------------------------------------------------------------ 신호 빛 구슬
  var orbPool = [];
  function orbAt(i) {
    if (orbPool[i]) return orbPool[i];
    var m = new T.Mesh(new T.SphereGeometry(0.075, 8, 6),
      new T.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc94e, emissiveIntensity: 1.6, roughness: 0.3 }));
    m.visible = false;
    scene.add(m);
    orbPool[i] = m;
    return m;
  }
  function animateTalks() {
    var talks = (app.world && app.world.talk) || [];
    var used = 0;
    talks.forEach(function (t) {
      var a = app.robots[t.fromId], b = app.robots[t.toId];
      if (!a || !b || app.interior >= 0) return;
      var p0 = a.group.position, p1 = b.group.position;
      for (var k = 0; k < 3; k++) {
        var u = clamp((t.progress || 0) - k * 0.11, 0, 1);
        var orb = orbAt(used++);
        orb.visible = true;
        orb.position.set(
          lerp(p0.x, p1.x, u),
          lerp(p0.y + 1.25, p1.y + 1.25, u) + Math.sin(u * Math.PI) * 0.85,
          lerp(p0.z, p1.z, u)
        );
        orb.material.emissive.setHex(t.replyType === 'comfort' ? 0x8fe8c4 : 0xffc94e);
      }
    });
    for (var i = used; i < orbPool.length; i++) orbPool[i].visible = false;
  }

  // ------------------------------------------------------------ 서킷 경로(화면용)
  // 시상대(포디움) — 엔진(`layout.rs`)의 `PODIUM_*` 와 같은 값이어야 한다.
  //  `layout::tests::the_js_podium_matches_the_engine` 가 두 값을 묶어 둔다.
  var PODIUM_X = -56.0;
  var PODIUM_Z = 62.0;
  var PODIUM_YAW = 3.14159265;
  var PODIUM_STEP_X = [0.0, -2.2, 2.2];
  var PODIUM_STEP_Y = [1.05, 0.70, 0.40];
  var PODIUM_STEP_W = 2.0;

  var CIRCUIT_CTRL = [
    [-56, 74], [-26, 74], [4, 74], [34, 74], [56, 72.5], [74, 66], [81, 56], [72, 48],
    [56, 49.5], [42, 55.5], [28, 47.5], [14, 55], [0, 47.5], [-14, 55], [-28, 48],
    [-40, 46.5], [-56, 46.5], [-70, 48], [-86, 51], [-100, 57], [-102, 67], [-92, 73.5], [-74, 74]
  ];
  var CIRCUIT_PTS = (function () {
    var out = [], n = CIRCUIT_CTRL.length, SEG = 24;
    function cr(a, b, c, d, t) {
      var t2 = t * t, t3 = t2 * t;
      var f = function (p0, p1, p2, p3) {
        return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      };
      return [f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])];
    }
    for (var i = 0; i < n; i++) {
      for (var k = 0; k < SEG; k++) out.push(cr(CIRCUIT_CTRL[(i + n - 1) % n], CIRCUIT_CTRL[i], CIRCUIT_CTRL[(i + 1) % n], CIRCUIT_CTRL[(i + 2) % n], k / SEG));
    }
    return out;
  })();
  // 길이 표 — 표본 사이를 **거리로 보간**한다. v3.4 는 floor 로 표본을 골라 차가 1m 씩 툭툭 튀었다(사용자 제보 "벌써 차").
  var CIRCUIT_LEN = (function () {
    var out = [0], sum = 0;
    for (var i = 1; i <= CIRCUIT_PTS.length; i++) {
      var a = CIRCUIT_PTS[i - 1], b = CIRCUIT_PTS[i % CIRCUIT_PTS.length];
      sum += Math.hypot(b[0] - a[0], b[1] - a[1]);
      out.push(sum);
    }
    return out;
  })();
  var CIRCUIT_TOTAL = CIRCUIT_LEN[CIRCUIT_LEN.length - 1];
  /** p(0..1) → 경로 위 좌표 — 표본 사이를 선형 보간해 매 프레임 부드럽게 움직인다. */
  function circuitPoint(p) {
    var u = ((p % 1) + 1) % 1;
    var d = u * CIRCUIT_TOTAL;
    var lo = 0, hi = CIRCUIT_LEN.length - 1;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (CIRCUIT_LEN[mid] <= d) lo = mid; else hi = mid;
    }
    var a = CIRCUIT_PTS[lo % CIRCUIT_PTS.length], b = CIRCUIT_PTS[(lo + 1) % CIRCUIT_PTS.length];
    var seg = CIRCUIT_LEN[lo + 1] - CIRCUIT_LEN[lo];
    var t = seg > 0.0001 ? (d - CIRCUIT_LEN[lo]) / seg : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  /** 진행 방향 — 앞뒤 0.25m 를 잡아 직선 구간 경계에서도 각이 튀지 않는다. */
  function circuitDir(p) {
    var e = 0.25 / CIRCUIT_TOTAL;
    var a = circuitPoint(p - e), b = circuitPoint(p + e);
    var dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1;
    return [dx / d, dz / d];
  }
  (function buildCars() {
    // v4.2.0 — 서킷 위를 도는 더미 차 2대는 없앴다(사용자 지적: 트랙 위 방해물).
    //  app.parked 는 옛 검사 도구가 참조하므로 빈 배열로 남겨 둔다.
  })();

  // ------------------------------------------------------------ 시상대 · 시상식 (v4.1.2)
  // 경기(자동차 레이싱·그랑프리)가 끝나면 엔진이 우승자를 `layout::podium_step` 자리로 옮긴다.
  // 여기서는 **1·2·3단 포디움 · 배너 · 트로피 · 왕관 · 조명 · 꽃가루**를 그린다.
  // 시상식이 없을 때는 통째로 숨겨 두므로 그리기 호출이 늘지 않는다(필요할 때 한 번 짓는다).
  var PODIUM = { g: null, crown: null, rain: null, burst: null, beams: [], risen: 0 };
  var CER = {
    seq: -1, active: false, t: 0, duration: 16, winner: -1,
    data: null, nextBurst: 0.8, shown: false
  };

  function makeConfetti(n, size) {
    var geo = new T.BufferGeometry();
    var pos = new Float32Array(n * 3);
    var col = new Float32Array(n * 3);
    var cols = [[1, 0.85, 0.35], [0.95, 0.42, 0.36], [0.45, 0.72, 1.0], [0.55, 0.9, 0.66], [1, 1, 1], [0.85, 0.55, 0.95]];
    for (var i = 0; i < n; i++) {
      var c = cols[i % cols.length];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      pos[i * 3] = 0; pos[i * 3 + 1] = -50; pos[i * 3 + 2] = 0;
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    var mat = new T.PointsMaterial({
      size: size || 0.24, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true
    });
    var pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    MV.root.add(pts);
    return { pts: pts, pos: pos, vel: new Float32Array(n * 3), n: n, geo: geo, life: new Float32Array(n) };
  }

  function buildPodium() {
    if (PODIUM.g) return PODIUM.g;
    // 로컬 +z 가 시상대 정면 — 엔진 `podium_yaw()`(π)는 로봇 yaw 규약이라
    // 로봇이 서는 방향은 화면의 +z 다(face = π - yaw). 그래서 그룹은 돌리지 않는다.
    var g = MV.group(MV.root, PODIUM_X, 0, PODIUM_Z, 0);
    var carpet = MV.mat(0x2f6f4e, { rough: 0.92 });
    var carpetEdge = MV.mat(0xf6f1e2, { rough: 0.9 });
    var stepMat = [MV.mat(0xe8c46a, { rough: 0.72 }), MV.mat(0xcdd4dc, { rough: 0.7 }), MV.mat(0xd8a074, { rough: 0.75 })];
    var capMat = MV.mat(0xfbf7ec, { rough: 0.85 });
    // 초록 카펫 + 흰 테두리
    MV.box(g, 8.6, 0.06, 5.6, null, 0, 0.03, 1.5, { material: carpet });
    MV.box(g, 8.9, 0.04, 0.24, null, 0, 0.05, 4.35, { material: carpetEdge, shadow: false });
    MV.box(g, 0.24, 0.04, 5.6, null, -4.35, 0.05, 1.5, { material: carpetEdge, shadow: false });
    MV.box(g, 0.24, 0.04, 5.6, null, 4.35, 0.05, 1.5, { material: carpetEdge, shadow: false });
    // 1·2·3단 — 엔진이 로봇을 올리는 자리와 같은 좌표·높이
    for (var k = 0; k < 3; k++) {
      var w = PODIUM_STEP_W, h = PODIUM_STEP_Y[k], x = PODIUM_STEP_X[k];
      MV.box(g, w, h, w, null, x, h / 2, 0, { material: stepMat[k] });
      // 단 정면에 흰 번호판 — 1·2·3 이 한눈에 보인다.
      MV.box(g, 1.0, 0.62, 0.06, null, x, h * 0.55, w / 2 + 0.01,
        { material: capMat, shadow: false });
      MV.textPlane(g, [String(k + 1)], 0.62, x, h * 0.55, w / 2 + 0.05, 0.62,
        { px: 110, color: '#3b3a36', pad: 0.24, bg: 'rgba(255,252,244,0.94)' });
    }
    // 뒤쪽 배너 아치 — 포디움에서 4m 뒤, 로봇 머리보다 높게(로봇을 가리지 않게).
    var pole = MV.mat(0xdfe3e6, { metal: 0.4, rough: 0.4 });
    [[-3.0, -4.2], [3.0, -4.2]].forEach(function (p) {
      MV.cyl(g, 0.07, 0.08, 5.0, null, p[0], 2.5, p[1], { material: pole, seg: 8 });
    });
    MV.box(g, 6.4, 0.16, 0.16, null, 0, 5.0, -4.2, { material: pole, shadow: false });
    MV.box(g, 5.4, 0.74, 0.1, null, 0, 4.52, -4.2, { material: MV.mat(0xd2503c, { rough: 0.8 }) });
    // 1:1 레이싱과 그랑프리 모두 쓰는 시상대라 문구는 '시상식' 하나로 둔다.
    //  (글자 높이를 배너 띠에 맞춘다 — textPlane 은 글자 비율대로 크기가 정해진다)
    var banner = MV.textPlane(g, ['시상식'], 4.6, 0, 4.52, -4.14,
      { px: 240, color: '#fff6e2', pad: 0.26, bg: 'rgba(120,44,32,0.82)' });
    var bh = banner.geometry && banner.geometry.parameters ? banner.geometry.parameters.height : 0;
    if (bh > 0) banner.scale.setScalar(0.68 / bh);
    // 깃발 4개
    [[-4.1, 3.5, 0xffd166], [4.1, 3.5, 0x6fa8f0], [-4.1, -0.6, 0x8fd6b4], [4.1, -0.6, 0xff9d8a]].forEach(function (f) {
      MV.cyl(g, 0.045, 0.05, 2.2, null, f[0], 1.1, f[1], { material: pole, seg: 6 });
      MV.box(g, 0.02, 0.42, 0.62, f[2], f[0], 1.9, f[1] + 0.34, { material: MV.mat(f[2], { rough: 0.8 }), shadow: false });
    });
    // 트로피 — 앞가운데 작은 받침 위에.
    var gold = MV.mat(0xe8b93e, { metal: 0.85, rough: 0.24 });
    MV.cyl(g, 0.34, 0.4, 0.18, null, 0, 0.22, 2.7, { material: MV.mat(0x8a6a48, { rough: 0.9 }), seg: 12 });
    MV.cyl(g, 0.09, 0.11, 0.22, null, 0, 0.42, 2.7, { material: gold, seg: 10 });
    MV.cone(g, 0.3, 0.46, null, 0, 0.72, 2.7, { material: gold, seg: 14 });
    MV.sph(g, 0.1, null, 0, 0.97, 2.7, { material: gold, wseg: 10, hseg: 8 });
    // 시상대를 굽는다 — 40여 조각 → 몇 번의 그리기 호출.
    try { MV.bakeRig(g, []); } catch (e) {}
    // 왕관(우승자 머리 위) · 조명 빔은 움직이므로 따로
    var crown = new T.Group();
    var bandGeo = new T.TorusGeometry(0.28, 0.045, 6, 18);
    crown.add(new T.Mesh(bandGeo, MV.mat(0xf6cf4a, { metal: 0.9, rough: 0.2 })));
    for (var c2 = 0; c2 < 6; c2++) {
      var a2 = c2 / 6 * Math.PI * 2;
      var spike = new T.Mesh(MV.coneGeo(0.055, 0.2, 5), MV.mat(0xf6cf4a, { metal: 0.9, rough: 0.2 }));
      spike.position.set(Math.cos(a2) * 0.28, 0.09, Math.sin(a2) * 0.28);
      crown.add(spike);
    }
    crown.visible = false;
    MV.root.add(crown);
    PODIUM.crown = crown;
    // 조명 빔 — 1등 자리 위로 내리쬐는 반투명 원뿔 2개(빛을 더하지 않고 메시로만).
    var beamMat = new T.MeshBasicMaterial({
      color: 0xfff3c4, transparent: true, opacity: 0.12, depthWrite: false,
      side: T.DoubleSide, blending: T.AdditiveBlending
    });
    for (var b = 0; b < 2; b++) {
      var beam = new T.Mesh(MV.coneGeo(1.5, 5.6, 16), beamMat);
      beam.position.set(PODIUM_STEP_X[0] + (b ? 1.3 : -1.3), 4.2, 0.2);
      beam.rotation.z = b ? 0.14 : -0.14;
      g.add(beam);
      PODIUM.beams.push(beam);
    }
    g.visible = false;
    PODIUM.rain = makeConfetti(190, 0.22);
    PODIUM.burst = makeConfetti(110, 0.3);
    PODIUM.g = g;
    return g;
  }

  function startCeremony(c) {
    buildPodium();
    CER.seq = c.seq;
    CER.active = true;
    CER.t = 0;
    CER.duration = c.duration || 16;
    CER.winner = c.winnerId;
    CER.data = c;
    CER.nextBurst = 0.8;
    CER.shown = true;
    CER.ids = {};
    (c.podium || []).forEach(function (e) { CER.ids[e.id] = 1; });
    // 시상식이 끝나면 보던 시점으로 돌아온다(무대 높이도 지면 기준으로 되돌린다).
    CER.camBack = {
      tx: app.cam.tx, tz: app.cam.tz, dist: app.cam.dist, el: app.cam.el, az: app.cam.az, ty: 0.6
    };
    PODIUM.g.visible = true;
    PODIUM.risen = 0;
    if (AUDIO) AUDIO.fanfare(PODIUM_X, 2.0, PODIUM_Z);
    // 꽃가루를 포디움 위에서 다시 뿌린다.
    respawnConfetti(PODIUM.rain, 9.6);
    PODIUM.burst.pts.visible = false;
    for (var i = 0; i < PODIUM.burst.n; i++) PODIUM.burst.life[i] = 0;
  }

  function endCeremony() {
    CER.active = false;
    CER.winner = -1;
    CER.shown = false;
    if (PODIUM.g) PODIUM.g.visible = false;
    if (PODIUM.crown) PODIUM.crown.visible = false;
    if (PODIUM.rain) PODIUM.rain.pts.visible = false;
    if (PODIUM.burst) PODIUM.burst.pts.visible = false;
    if (CER.camBack && app.eye < 0 && app.interior < 0) {
      app.camGoal = CER.camBack;
      CER.camBack = null;
    }
  }

  function respawnConfetti(sys, height) {
    var p = sys.pos, v = sys.vel;
    for (var i = 0; i < sys.n; i++) {
      p[i * 3] = PODIUM_X + (Math.random() - 0.5) * 11.0;
      p[i * 3 + 1] = height + Math.random() * 5.0;
      p[i * 3 + 2] = PODIUM_Z + (Math.random() - 0.5) * 8.0;
      v[i * 3] = (Math.random() - 0.5) * 1.1;
      v[i * 3 + 1] = -(1.6 + Math.random() * 2.2);
      v[i * 3 + 2] = (Math.random() - 0.5) * 1.1;
    }
    sys.geo.attributes.position.needsUpdate = true;
    sys.pts.visible = true;
  }

  /** 꽃가루 한 번 터뜨리기 — 포디움 위 하늘에서 사방으로. */
  function fireworkBurst() {
    var sys = PODIUM.burst;
    if (!sys) return;
    var cx = PODIUM_X + (Math.random() - 0.5) * 4.0;
    var cy = 8.0 + Math.random() * 3.0;
    var cz = PODIUM_Z + (Math.random() - 0.5) * 3.0;
    var p = sys.pos, v = sys.vel;
    for (var i = 0; i < sys.n; i++) {
      var a = Math.random() * Math.PI * 2;
      var el = Math.random() * Math.PI * 0.55;
      var sp = 3.2 + Math.random() * 3.6;
      p[i * 3] = cx; p[i * 3 + 1] = cy; p[i * 3 + 2] = cz;
      v[i * 3] = Math.cos(a) * Math.cos(el) * sp;
      v[i * 3 + 1] = Math.sin(el) * sp * 0.9;
      v[i * 3 + 2] = Math.sin(a) * Math.cos(el) * sp;
      sys.life[i] = 1.4 + Math.random() * 0.6;
    }
    sys.geo.attributes.position.needsUpdate = true;
    sys.pts.visible = true;
  }

  function stepConfetti(sys, dt, gravity) {
    if (!sys || !sys.pts.visible) return;
    var p = sys.pos, v = sys.vel;
    for (var i = 0; i < sys.n; i++) {
      var i3 = i * 3;
      p[i3] += v[i3] * dt;
      p[i3 + 1] += v[i3 + 1] * dt;
      p[i3 + 2] += v[i3 + 2] * dt;
      v[i3 + 1] -= gravity * dt;
      v[i3] *= 0.995;
      v[i3 + 2] *= 0.995;
    }
    sys.geo.attributes.position.needsUpdate = true;
  }

  /** 시상식 연출 — 포디움 솟기 · 왕관 · 꽃가루 · 조명. */
  function animateCeremony(dt) {
    if (!CER.active || !PODIUM.g) return;
    CER.t += dt;
    var g = PODIUM.g;
    // 0.9초 동안 땅에서 솟아오른다.
    var rise = clamp(CER.t / 0.9, 0, 1);
    var ease = 1 - (1 - rise) * (1 - rise);
    g.position.y = -1.5 * (1 - ease);
    // 조명 빔은 살포시 흔들린다.
    for (var b = 0; b < PODIUM.beams.length; b++) {
      var beam = PODIUM.beams[b];
      beam.rotation.z = (b ? 0.16 : -0.16) + Math.sin(CER.t * 0.8 + b) * 0.03;
      beam.material.opacity = 0.10 + 0.07 * ease + Math.sin(CER.t * 1.7 + b) * 0.02;
    }
    // 우승자 머리 위 왕관
    var winner = app.robots[CER.winner];
    var crown = PODIUM.crown;
    if (winner && crown) {
      crown.visible = true;
      var wp = winner.group.position;
      crown.position.set(wp.x, wp.y + 1.62 + Math.sin(CER.t * 2.4) * 0.05, wp.z);
      crown.rotation.y = CER.t * 1.4;
    }
    // 꽃가루 — 계속 내리고, 가끔 터진다.
    stepConfetti(PODIUM.rain, dt, 0.0);
    var rain = PODIUM.rain;
    for (var i = 0; i < rain.n; i++) {
      if (rain.pos[i * 3 + 1] < 0.08) {
        rain.pos[i * 3] = PODIUM_X + (Math.random() - 0.5) * 11.0;
        rain.pos[i * 3 + 1] = 10.5 + Math.random() * 3.0;
        rain.pos[i * 3 + 2] = PODIUM_Z + (Math.random() - 0.5) * 8.0;
        rain.vel[i * 3 + 1] = -(1.6 + Math.random() * 2.2);
      }
    }
    rain.geo.attributes.position.needsUpdate = true;
    if (CER.t > CER.nextBurst) {
      fireworkBurst();
      CER.nextBurst = CER.t + 2.6 + Math.random() * 1.8;
    }
    var burst = PODIUM.burst;
    if (burst && burst.pts.visible) {
      stepConfetti(burst, dt, 6.5);
      var alive = 0;
      for (var j = 0; j < burst.n; j++) {
        if (burst.life[j] > 0) {
          burst.life[j] -= dt;
          if (burst.life[j] <= 0) { burst.pos[j * 3 + 1] = -50; }
          else alive++;
        }
      }
      burst.geo.attributes.position.needsUpdate = true;
      if (!alive) burst.pts.visible = false;
    }
    if (CER.t > CER.duration) endCeremony();
  }

  // ------------------------------------------------------------ 정적 마을 굽기 (v4.0.0)
  // 마을을 다 지은 뒤 **한 번** 정적 조각을 재질별 큰 메시로 굽는다 — 그리기 호출의 대부분이 사라진다.
  // 움직이는 것만 남긴다: 서킷 자동차 · 집 15채(집 모양이 바뀌면 다시 짓는다) · 놀이기구의 움직이는 부분.
  //   v3.4.0: 4,996 호출 · 삼각형 43만 → 굽고 나면 아래 검사 수치 참고.
  var BAKE = { done: false };
  function bakeVillage() {
    if (BAKE.done || !MV.bakeStatic) return;
    BAKE.done = true;
    var keep = [];      // 굽지 않고 통째로 남길 그룹(집·자동차·기구 날개)
    var rigs = [];      // 남기되 **그 안쪽 고정 조각은 합칠** 그룹(기구 날개·자동차)
    (app.parked || []).forEach(function (c) { keep.push(c); rigs.push(c); });
    // 집 15채 — 집 모양이 바뀌면 다시 지으므로 굽지 않는다(집 안은 houses.js 가 이미 구워 둔다).
    (MV.houses || []).forEach(function (h) { if (h && h.group) keep.push(h.group); });
    var R = MV.rides || {};
    function held(g) { if (g) { keep.push(g); rigs.push(g); } }
    if (R.ferris) held(R.ferris.wheel);
    if (R.carousel) held(R.carousel.spin);
    if (R.viking) held(R.viking.ship);
    if (R.drop) held(R.drop.car);
    if (R.bumper && R.bumper.cars) R.bumper.cars.forEach(held);
    if (R.cruise && R.cruise.g) held(R.cruise.g);
    if (R.coaster && R.coaster.cars) R.coaster.cars.forEach(held);
    try {
      var t0 = performance.now();
      BAKE.result = MV.bakeStatic(MV.root, keep);
      // 먼 들판·강가 숲도 같은 방식으로 굽는다(나무 700여 그루가 개별 메시였다).
      BAKE.far = MV.bakeStatic(MV.far, []);
      // 남긴(움직이는) 그룹도 **그 안쪽의 고정 조각**은 합친다 — 관람차 바퀴 113조각 → 몇 개.
      if (MV.bakeRig) rigs.forEach(function (g) { try { MV.bakeRig(g, []); } catch (e) {} });
      BAKE.ms = Math.round(performance.now() - t0);
    } catch (e) {
      BAKE.error = String(e && e.message || e);
    }
  }
  bakeVillage();
  window.__bake = BAKE;

  // ------------------------------------------------------------ 서킷 위 경주차 — 진행도로 잇기
  // 0.5초마다 오는 스냅샷은 자동차가 100m 넘게 뛰어 있다. 그 두 장을 **좌표끼리** 이으면
  // 코너를 가로지르는 직선이 생기고(그리고 4m 넘으면 순간이동으로 보여 뚝뚝 끊긴다).
  // 그래서 경주 중인 자동차는 스냅샷의 **진행도**(엔진이 아는 바퀴 수)로 이어 그린다.
  // 차선 오프셋은 좌표에서 직접 재므로 상수를 따로 맞출 필요가 없다(v4.1.2).
  function racerProgress(w, p) {
    var r = w.race;
    if (r && r.kind === 'car' && r.phase === 'run') {
      if (p.id === r.aId) return r.progressA;
      if (p.id === r.bId) return r.progressB;
    }
    var g = w.grand;
    if (g && g.kind === 'car' && g.phase === 'run' && g.entrants) {
      for (var k = 0; k < g.entrants.length; k++) {
        if (g.entrants[k].id === p.id) {
          // 결승선을 지난 차는 그 자리(결승선 바로 안쪽)에 서 있다 — 진행도가 laps 를 넘으면
          //  `circuitPoint` 가 0 으로 감아 출발선에 순간이동한 것처럼 보인다(v4.1.4).
          var laps = g.laps || 1;
          return g.entrants[k].progress >= laps ? laps - 0.002 : g.entrants[k].progress;
        }
      }
    }
    return -1;
  }
  /** 그 좌표가 중심선에서 차선 방향으로 얼마나 떨어졌는가(m). */
  function circuitOffset(x, z, pg) {
    var c = circuitPoint(pg), d = circuitDir(pg);
    return (x - c[0]) * d[1] - (z - c[1]) * d[0];
  }
  /** 스냅숏이 알려 준 차선(m) — 좌표에서 재면 한 틱 늦은 좌표 때문에 코너에서 어긋난다(v4.1.4). */
  function racerLane(w, p) {
    var r = w.race;
    if (r && r.kind === 'car' && r.phase === 'run') {
      if (p.id === r.aId && r.laneA !== undefined) return r.laneA;
      if (p.id === r.bId && r.laneB !== undefined) return r.laneB;
    }
    var g = w.grand;
    if (g && g.kind === 'car' && g.phase === 'run' && g.entrants) {
      for (var k = 0; k < g.entrants.length; k++) {
        var e = g.entrants[k];
        if (e.id === p.id && e.lane !== undefined) return e.lane;
      }
    }
    return null;
  }

  // ------------------------------------------------------------ 스냅샷
  function applySnapshot(w) {
    app.world = w;
    app.selected = w.selected | 0;
    app.pets = w.pets || [];
    if (app.robots.length !== app.pets.length) rebuildRobots();
    var nowSec = (app.vnow || performance.now()) / 1000;
    app.pets.forEach(function (p, i) {
      var r = app.robots[i];
      if (!r) { r = makeRobot(p, i); if (!r) return; }
      r.pet = p;
      r.say = p.say || '';
      if (p.state && p.state.id !== r.lastState) {
        r.lastState = p.state.id;
        r.iconHolder.remove(r.icon);
        r.icon = emotionIcon(p.state.emotionKey, hexColor(p.state.color || p.color));
        r.iconHolder.add(r.icon);
        chimeFor(r, p);
      }
      r.apply(p, true);
      // 보간용 표본 — 0.5초마다 오는 스냅샷 두 장 사이를 이어 그린다.
      // 엔진은 설계 단위로 말하고 마을은 ×LAYOUT_SCALE 로 그려진다 — 화면 좌표로 옮겨 적는다.
      if (r.track) {
        var sx = (p.x || 0) * MV.S, sy = Math.max(0, p.y || 0) * MV.S, sz = (p.z || 0) * MV.S;
        var pg = racerProgress(w, p);
        var ln = hasPg(pg) ? racerLane(w, p) : null;
        r.track.push(nowSec, sx, sy, sz, p.yaw || 0, pg, hasPg(pg) ? (ln === null ? circuitOffset(sx, sz, pg) : ln) : 0);
      }
      // 집 모양 — 로봇이 집을 올려 새 템플릿을 고르면 그 집만 다시 짓는다.
      if (i < 30 && p.houseStyle !== undefined && MV.setHouseStyle) {
        var slot = MV.HOUSE_SLOTS[Math.floor(i / 2)];
        if (app.houseStyles[slot] !== p.houseStyle) {
          app.houseStyles[slot] = p.houseStyle;
          MV.setHouseStyle(slot, p.houseStyle);
        }
      }
    });
    // 그랑프리 카메라 — 새 대회(seq)가 열리면 출발선·심판 자리로 초점을 옮긴다.
    // v5.14.0 — 로봇을 조종하는 중에는 내 카메라를 끌고 가지 않는다
    var mine = !!(window.PetMulti && window.PetMulti.isPiloting && window.PetMulti.isPiloting());
    if (!MV.onCable() && !MV.fishing.active && w.focus && w.focus.kind === 'grandprix') {
      if (app.grandFocusSeq !== w.focus.seq) {
        app.grandFocusSeq = w.focus.seq;
        if (!mine) app.camGoal = { tx: (w.focus.x || 0) * MV.S, tz: (w.focus.z || 0) * MV.S, dist: 32, el: 0.40 };
      }
    }
    // 시상식 — 엔진이 우승자를 포디움으로 옮기고 화면이 연출을 켠다(v4.1.2).
    if (w.ceremony && w.ceremony.kind) {
      if (CER.seq !== w.ceremony.seq) {
        startCeremony(w.ceremony);
        // 카메라도 시상식 쪽으로 — 포디움 남쪽에서 바라본다.
        if (!mine && !MV.onCable() && !MV.fishing.active && w.focus && w.focus.kind === 'podium') {
          app.camGoal = {
            tx: (w.focus.x || 0) * MV.S, tz: ((w.focus.z || 0) - 0.6) * MV.S,
            ty: 1.7, dist: 15, el: 0.26, az: 0.10
          };
        }
      }
      CER.data = w.ceremony;
      // 엔진 시간이 더 흘렀으면 그쪽을 따른다(화면이 잠깐 멈췄을 때)
      if (w.ceremony.t > CER.t) CER.t = w.ceremony.t;
    } else if (CER.active) {
      endCeremony();
    }
    // 밤낮
    var hour = w.time ? w.time.hour : 12;
    applyTime(hour, w.time ? w.time.night : false, w.time && w.time.daylight !== undefined ? w.time.daylight : 1);
    // 운동장 HUD 정보
    app.summary = w.summary || '';
  }

  function applyTime(hour, night, daylight) {
    // v5.8.1 — "로봇 마을은 밤을 없애 줘라": 24시간 시계·일과(로켓 발사·기사 교대·배당)는 그대로 돌지만
    //  화면은 언제나 맑은 낮이다. 스냅숏의 night/daylight 는 무시하고 항상 낮 조명·하늘·그림자를 쓴다.
    // v5.9.13 — 🌙 야경 모드(app.nightPreview): 사용자가 HUD 🌙(지도와 목적지 패널의 야경 버튼)을 누른 동안만
    //  밤 조명으로 바꾼다 — 금융허브 맨해튼 100동의 창문 불빛·네온 첨탑·옥상 조명이 빛나는 야경.
    if (app.nightPreview) { night = true; daylight = 0; }
    else { night = false; daylight = 1; }
    app.night = night;
    var day = clamp(daylight === undefined ? 1 : daylight, 0, 1);
    // v5.7.1 — 밤에는 그림자 끄기, 낮에는 그림자 지도 갱신을 띄엄띄엄(updateSunShadow).
    setShadowDay(night, day);
    // v4.0.0 — v1.4.2 의 낮 조도 그대로: 해 1.0 · 하늘빛 0.5 · 찬 반사 0.26 · 따뜻한 반사 0.2.
    // (v3.x 는 해 0.82 · 하늘빛 0.32 · 반사 0.09 로 낮춰 두어 그늘이 회색으로 빠지고 창백했다)
    //  밤에는 세기를 낮추고 해 색을 찬 밤빛으로 바꿔 어둡게 만든다 — v1.4.2 는 빛 색으로 밤을 냈다.
    if (MV.sun) {
      MV.sun.intensity = 0.28 + 0.72 * day;
      var sc = MV.sun.color;
      if (sc && sc.setRGB) sc.setRGB(0.62 + 0.38 * day, 0.70 + 0.26 * day, 0.85 + 0.02 * day);
    }
    if (MV.hemi) MV.hemi.intensity = 0.18 + 0.32 * day;
    if (MV.fill) MV.fill.intensity = 0.10 + 0.16 * day;
    if (MV.warm) MV.warm.intensity = 0.2 * day;
    // v5.9.13 — 🌙 야경: 밤 배경·안개를 더 깊은 남야(0x0e1b33 쪽 0.9)로 — 맨해튼 창문 불빛이 또렷하게.
    var bg = new T.Color(0xbfe4ff).lerp(new T.Color(app.nightPreview ? 0x0e1b33 : 0x22314f), night ? 0.90 : 0.0);
    if (scene.background && scene.background.setHex) scene.background = bg;
    else scene.background = bg;
    if (scene.fog) scene.fog.color.copy(bg);
    // 가로등 아래 빛 웅덩이 — 해가 지면 켠다.
    if (MV.setNight) MV.setNight(night, clamp(1 - day * 1.6, 0, 1));
    // v5.9.13 — 🗽 맨해튼 스카이라인 밤 조명(창문 불빛·네온 첨탑·빨간 장애등) — 낮에는 0 · 밤엔 구름도 어둑하게
    if (MV.setSkylineNight) MV.setSkylineNight(night ? 1 : 0);
    if (MV.setCloudNight) MV.setCloudNight(night ? 1 : 0);
    var dome = MV.dome;
    // v5.9.17 — 고침: 궤도 비행(orbit.js worldSky)의 하늘 섞기 ShaderMaterial 에는 color 가 없다.
    //  예전엔 0.5초 스냅숏마다 여기서 'Cannot read properties of undefined (reading setRGB)' 로 장면 JSON 오류가 났다.
    if (dome && dome.material && dome.material.color && dome.material.color.setRGB) {
      dome.material.color.setRGB(night ? 0.13 : 1, night ? 0.18 : 1, night ? 0.37 : 1);
    }
    // 먼 산맥 — MeshBasicMaterial(빛을 안 받는다)이라 밤에는 재질 색을 곱해 어둡게 낮춘다.
    if (MV.ridgeMats) {
      MV.ridgeMats.forEach(function (rm) {
        if (rm && rm.color) rm.color.setRGB(night ? 0.15 : 1, night ? 0.19 : 1, night ? 0.33 : 1);
      });
    }
  }

  // ------------------------------------------------------------ 1인칭 / 실내
  app.eyeLookYaw = 0;
  app.eyePitch = -0.05;

  function interiorOrigin(b) {
    return { x: 0, y: 600, z: b.id * 26 - 340 };
  }
  function clearInterior() {
    if (app.interiorGroup) {
      app.interiorGroup.traverse(function (o) {
        if (o.material && o.material.dispose) { try { o.material.dispose(); } catch (e) {} }
      });
      scene.remove(app.interiorGroup);
      app.interiorGroup = null;
    }
    if (app.hidden) {
      app.hidden.forEach(function (c) { c.visible = true; });
      app.hidden = null;
    }
    app.interior = -1;
    app.interiorBuilding = null;
  }

  function furnitureRoom(group, b, h) {
    var w = 7.0, d = 5.6;
    var wood = MV.mat(0xc9a276, { rough: 0.8 });
    var soft = MV.mat(0xf4e6cf, { rough: 0.9 });
    MV.box(group, w, 0.12, d, null, 0, 0.06, 0, { material: MV.mat(0xe6d6b8, { rough: 0.95 }), shadow: false });
    // 벽 3면(앞벽은 컷어웨이)
    MV.box(group, w, h, 0.16, null, 0, h / 2, -d / 2, { material: MV.mat(0xf6efe2, { rough: 0.95 }) });
    MV.box(group, 0.16, h, d, null, -w / 2, h / 2, 0, { material: MV.mat(0xefe6d6, { rough: 0.95 }) });
    MV.box(group, 0.16, h, d, null, w / 2, h / 2, 0, { material: MV.mat(0xefe6d6, { rough: 0.95 }) });
    // 문틀(앞벽 자리)
    // 앞벽은 완전히 걷어 낸다(컷어웨이) — 문턱만 낮게 남긴다.
    MV.box(group, w, 0.1, 0.2, null, 0, 0.06, d / 2, { material: MV.mat(0xd9c8a4, { rough: 0.95 }), shadow: false });
    var kind = b.kind;
    if (kind === 'house') {
      MV.rbox(group, 1.9, 0.4, 1.2, 0.15, null, -2.2, 0.42, -1.5, { material: soft });
      MV.rbox(group, 1.5, 0.6, 0.3, 0.12, null, -2.2, 0.9, -2.05, { material: wood });
      MV.box(group, 1.4, 0.7, 0.8, null, 1.8, 0.45, -1.6, { material: wood });
      MV.cyl(group, 0.36, 0.42, 0.5, 0xd8b27a, 1.8, 1.05, -1.6, { seg: 12, rough: 0.7 });
      MV.box(group, 1.7, 0.05, 1.0, null, 0.4, 0.04, 0.6, { material: MV.mat(0xf0b6a6, { rough: 0.95 }), shadow: false });
      MV.box(group, 0.7, 1.1, 0.3, null, 2.9, 0.6, 1.4, { material: wood });
      MV.sph(group, 0.28, 0x7fb069, -2.8, 0.9, 1.9, { wseg: 8, hseg: 6 });
      for (var s = 0; s < 3; s++) {
        MV.box(group, 0.35, 0.35, 0.05, null, -1.2 + s * 0.5, 0.6, -2.4, { material: MV.mat(0x8fb8d8), shadow: false });
      }
    } else if (kind === 'shop') {
      MV.box(group, 4.2, 0.9, 0.7, null, 0, 0.45, 0.4, { material: wood });
      MV.box(group, 4.4, 0.09, 0.8, null, 0, 0.94, 0.4, { material: MV.mat(0xfff3d8) });
      for (var k = 0; k < 5; k++) {
        MV.box(group, 0.7, 1.7, 0.4, null, -2.6, 0.85, -1.9, { material: MV.mat(0xe2d2b4) });
        MV.sph(group, 0.16, [0xff9d8a, 0xffd166, 0x8fd6b4, 0x9fc2f2, 0xc7a9ef][k], -2.6, 0.45, -1.5, { wseg: 7, hseg: 5 });
      }
    } else if (kind === 'garage') {
      for (var c2 = 0; c2 < 2; c2++) {
        var car = MV.makeCar(-1.6 + c2 * 3.2, 0.2, 0.4, [0xe05a4a, 0x6fa8f0][c2]);
        if (car) { car.position.set(-1.2 + c2 * 2.4, 0.05, 0.2); group.add(car); }
      }
      MV.box(group, 0.4, 2.2, 0.4, null, -2.8, 1.1, -1.6, { material: MV.mat(0x9aa3ab, { metal: 0.5 }) });
      MV.box(group, 0.4, 2.2, 0.4, null, 2.8, 1.1, -1.6, { material: MV.mat(0x9aa3ab, { metal: 0.5 }) });
    } else if (kind === 'repair') {
      MV.box(group, 2.4, 0.3, 1.4, null, 0, 1.1, -1.4, { material: MV.mat(0x8a949c, { metal: 0.4 }) });
      MV.box(group, 0.3, 1.0, 0.3, null, 0, 0.5, -1.4, { material: MV.mat(0x6d7681) });
      for (var t2 = 0; t2 < 4; t2++) {
        MV.cyl(group, 0.34, 0.34, 0.22, 0x2a2a32, -2.6, 0.12 + t2 * 0.24, 0.8, { seg: 10, rough: 0.9 });
      }
      MV.box(group, 1.0, 0.8, 0.5, null, 2.4, 0.5, 0.9, { material: MV.mat(0xd35a42) });
    } else if (kind === 'factory') {
      MV.box(group, 5.6, 0.5, 1.0, null, 0, 0.5, 0.2, { material: MV.mat(0x5b6069, { metal: 0.5 }) });
      for (var m = 0; m < 3; m++) {
        MV.box(group, 1.0, 1.5, 1.0, null, -2.2 + m * 2.2, 0.85, -1.6, { material: MV.mat(0x78909c, { metal: 0.4 }) });
        MV.cyl(group, 0.22, 0.22, 0.7, 0xc9d2d8, -2.2 + m * 2.2, 1.6, -1.6, { seg: 8, rough: 0.5 });
      }
      for (var bx = 0; bx < 4; bx++) {
        MV.box(group, 0.7, 0.7, 0.7, null, 2.2 + (bx % 2) * 0.8, 0.4 + (bx > 1 ? 0.7 : 0), -0.9, { material: MV.mat(0xc9a276) });
      }
    } else if (kind === 'bank') {
      MV.box(group, 4.6, 1.0, 0.8, null, 0, 0.5, 0.6, { material: MV.mat(0xdcd3bd) });
      MV.box(group, 4.8, 0.1, 0.9, null, 0, 1.03, 0.6, { material: MV.mat(0xfff6e2) });
      MV.box(group, 1.8, 2.2, 1.4, null, 2.3, 1.1, -1.7, { material: MV.mat(0x8d949b, { metal: 0.6 }) });
      MV.sph(group, 0.16, 0xffd166, 0, 1.35, -2.4, { wseg: 7, hseg: 5 });
    } else if (kind === 'ticket') {
      MV.box(group, 3.2, 0.9, 0.8, null, 0, 0.45, 0.3, { material: MV.mat(0xffc59a) });
      MV.box(group, 3.4, 0.08, 0.9, null, 0, 0.92, 0.3, { material: MV.mat(0xfff3d8) });
      MV.box(group, 0.5, 1.0, 0.5, null, -2.2, 0.5, 1.4, { material: MV.mat(0xd35a42) });
      MV.box(group, 0.5, 1.0, 0.5, null, 2.2, 0.5, 1.4, { material: MV.mat(0xd35a42) });
    } else if (kind === 'music') {
      MV.box(group, 5.2, 0.5, 2.2, null, 0, 0.25, -1.6, { material: MV.mat(0xa9714a) });
      MV.box(group, 1.2, 0.9, 0.5, null, -1.4, 0.9, -1.6, { material: MV.mat(0x2b2b33) });
      MV.box(group, 1.8, 0.12, 0.6, null, 1.1, 1.0, -1.4, { material: MV.mat(0xfff3d8) });
      for (var sd = 0; sd < 4; sd++) {
        MV.rbox(group, 0.8, 0.5, 0.6, 0.12, null, -1.8 + sd * 1.2, 0.3, 1.4, { material: MV.mat(0xc86a5a) });
      }
    }
  }

  function enterBuilding(id) {
    var b = BUILDINGS[id];
    if (!b) return;
    clearInterior();
    app.eye = -1;
    app.interior = id;
    app.interiorBuilding = b;
    var base = interiorOrigin(b);
    var group = new T.Group();
    group.position.set(base.x, base.y, base.z);
    furnitureRoom(group, b, 2.6);
    scene.add(group);
    app.interiorGroup = group;
    // 실내에 있는 동안 마을·들판·산을 감춘다 — 로봇(방 안으로 옮겨 앉힐 몸)은 남긴다.
    app.hidden = [];
    scene.children.forEach(function (c) {
      if (c === group || c.isLight || c === MV.actors) return;
      if (c.visible) { c.visible = false; app.hidden.push(c); }
    });
    app.cam.az = -0.55;
    app.cam.el = 0.55;
    app.cam.dist = 12.5;
    // 실내 손님 자리
    app.interiorSeats = [];
    var occupants = interiorOccupants(b);
    occupants.forEach(function (idx, k) {
      app.interiorSeats.push({ pet: idx, x: -1.8 + (k % 4) * 1.2, z: 1.6 - Math.floor(k / 4) * 1.1 });
    });
    bridge('buildingInfo', buildingInfoText(b));
  }

  function interiorOccupants(b) {
    var out = [];
    app.pets.forEach(function (p, i) {
      if (b.kind === 'house') {
        // 집 주인은 언제나 방 안에 있다 — 밖에 있으면 잠시 들어와 있는 셈으로 보여 준다.
        if (i === b.house) out.push(i);
        else if (p.atHome) {
          var hb = HOUSE_BY_POS(p.homeX, p.homeZ);
          if (hb && hb.house === b.house) out.push(i);
        }
      } else if (b.kind === 'shop') {
        if (p.mode === 'shop' && Math.hypot(p.x - b.x, p.z - b.z) < 4.3) out.push(i);
      } else if (b.kind === 'factory') {
        if (p.mode === 'job' && Math.abs(p.x + 76) < 8 && Math.abs(p.z + 48) < 7) out.push(i);
      } else if (b.kind === 'bank') {
        if (p.mode === 'bank') out.push(i);
      } else if (b.kind === 'park') {
        if (p.mode === 'park') out.push(i);
      }
    });
    return out.slice(0, 8);
  }
  function HOUSE_BY_POS(x, z) {
    var best = null, bd = 3.0;
    HOUSES.forEach(function (b) {
      var d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = b; }
    });
    return best;
  }

  function buildingInfoText(b) {
    // PetHud 가 읽는 key=value 형식 — name · owner · tier · detail · state
    var out = ['name=' + b.name];
    if (b.kind === 'house') {
      var own = app.pets[b.house];
      if (own) out.push('owner=' + own.name);
      out.push('tier=' + (own ? (own.house || 1) : 1));
      out.push('detail=가구 ' + ((own && own.furniture && own.furniture.join(', ')) || '아직 없음'));
      out.push('state=' + (own ? (own.homeActivityLabel || own.hint || '쉬는 중') : '빈 집'));
    } else if (b.kind === 'shop') {
      out.push('owner=상인 장돌');
      out.push('state=상가 6칸 중 ' + (b.shop + 1) + '번째');
      if (app.world && app.world.shops && app.world.shops[b.shop]) out.push('detail=매출 ' + fmt(app.world.shops[b.shop].revenue));
    } else if (b.kind === 'factory') {
      out.push('owner=협동조합');
      var f = app.world && app.world.factory;
      if (f) out.push('state=금고 ' + fmt(f.vault) + ' · 생산 ' + fmt(f.production));
      var pw = app.world && app.world.power;
      if (pw) out.push('detail=태양광 ' + Math.round(pw.kw) + 'kW / 수요 ' + Math.round(pw.demand) + 'kW · 자급 ' + Math.round(pw.supplyRate * 100) + '%');
    } else if (b.kind === 'bank') {
      out.push('owner=은행장 금술');
      var bk = app.world && app.world.bank;
      if (bk) out.push('state=예금 ' + fmt(bk.deposits) + ' · 대출 ' + fmt(bk.loans));
    } else {
      out.push('state=문이 열려 있어요');
    }
    return out.join('\n');
  }
  function fmt(v) { v = Math.round(v || 0); return v.toLocaleString('ko-KR') + '원'; }

  function exitInterior() {
    clearInterior();
    app.cam.az = -0.35; app.cam.el = 0.60; app.cam.dist = 70; app.cam.tx = 22; app.cam.tz = 2;
    bridge('buildingInfo', '');
  }

  // ------------------------------------------------------------ 로봇 애니메이션
  var tmpV = new T.Vector3();
  function seatFor(p, r) {
    var c = rideClock();
    if (p.ride === 'ferris' && RIDES.ferris) {
      // 바퀴는 animateRides 가 돌리고, 좌석은 **바퀴의 지역 각도**에 둔 뒤 localToWorld 로 옮긴다.
      // (전에는 시간을 한 번 더 더해 로봇이 기구와 두 배로 돌았다 — v3.2 에서 맞췄다.)
      var k = (p.id || 0) % RIDES.ferris.cabins;
      var v = new T.Vector3(Math.cos(k / RIDES.ferris.cabins * Math.PI * 2) * RIDES.ferris.r,
        Math.sin(k / RIDES.ferris.cabins * Math.PI * 2) * RIDES.ferris.r - 0.95, 0);
      RIDES.ferris.wheel.localToWorld(v);
      return { pos: v, yaw: 0 };
    }
    if (p.ride === 'carousel' && RIDES.carousel) {
      var k2 = (p.id || 0) % RIDES.carousel.horses;
      var a2 = k2 / RIDES.carousel.horses * Math.PI * 2;
      var v2 = new T.Vector3(Math.cos(a2) * RIDES.carousel.r,
        1.18 + Math.abs(Math.sin(c * 2.4 + k2)) * 0.2, Math.sin(a2) * RIDES.carousel.r);
      RIDES.carousel.spin.localToWorld(v2);
      return { pos: v2, yaw: -a2 + Math.PI / 2 };
    }
    if (p.ride === 'bumper' && RIDES.bumper && RIDES.bumper.cars.length) {
      // 차는 pet3d.js 의 물리가 굴린다 — 좌석은 그 차의 행렬에서 잡는다.
      var kb = (p.id || 0) % RIDES.bumper.cars.length;
      var bcar = RIDES.bumper.cars[kb];
      var vb = new T.Vector3(0, 0.72, -0.12);
      bcar.localToWorld(vb);
      return { pos: vb, yaw: bcar.rotation.y };
    }
    if (p.ride === 'cruise' && RIDES.cruise) {
      var kc = (p.id || 0) % 4;
      var off = [[-1.35, -0.6], [1.35, -0.6], [-1.35, -4.0], [1.35, -4.0]][kc];
      var vc = new T.Vector3(off[0], 1.55, off[1]);
      RIDES.cruise.g.localToWorld(vc);
      return { pos: vc, yaw: RIDES.cruise.g.rotation.y };
    }
    if (p.ride === 'coaster' && RIDES.coaster) {
      // 좌석은 열차 **자체의 행렬**로 잡는다 — 경사진 차체 위의 좌석(0, 0.62, 0)이
      // 그대로 로봇 발이 되므로, 오르막·내리막에서 로봇이 차 밖으로 뜨지 않는다(v4.1.2).
      var k3 = (p.id || 0) % 4;
      var car = RIDES.coaster.cars[k3];
      if (car) {
        var v3 = new T.Vector3(0, 0.62, 0);
        car.localToWorld(v3);
        var tan3 = RIDES.coaster.curve.getTangent(((coasterProgress(c) - k3 * 0.012) % 1 + 1) % 1);
        return {
          pos: v3,
          // 엔진 규약(방향각 + 90°)으로 돌려준다 — 좌석은 `face = π - yaw` 로 받는다.
          // 차체 규약(atan2(tan.x, tan.z))을 그대로 넣으면 로봇이 반대를 봤다(v4.1.2 수정).
          yaw: Math.atan2(tan3.z, tan3.x) + Math.PI / 2,
          pitch: -Math.asin(clamp(tan3.y, -0.995, 0.995))
        };
      }
      var t = ((coasterProgress(c) - k3 * 0.012) % 1 + 1) % 1;
      var q = RIDES.coaster.curve.getPoint(t);
      var tan = RIDES.coaster.curve.getTangent(t);
      return {
        pos: new T.Vector3(q.x, q.y + 0.5, q.z),
        yaw: Math.atan2(tan.z, tan.x) + Math.PI / 2,
        pitch: -Math.asin(clamp(tan.y, -0.995, 0.995))
      };
    }
    return null;
  }

  // 경기 중 두 로봇의 자리 — 이제 엔진(world.rs)이 pos·yaw 를 직접 밀어 준다(보간이 그대로 먹는다).

  // v5.7.1 — 중거리 리그 갱신 주기(≈15Hz). 18m 안·선택·대화·운전·탑승 로봇은 매 프레임.
  var RIG_INTERVAL = 0.066;
  var RIG_FULL_RATE_DIST = 18;
  /** 이름표 다시 그리기 최소 간격(3.0~5.0초) — 로봇마다 어긋나게 두어 한 프레임에 몰리지 않게. */
  function labelGapMs(r) { return 3000 + ((r.id * 397 + 1237) % 2000); }

  var tmpTalk = null;
  function animatePets(dt, nowMs) {
    var rt = nowMs / 1000 - LAG;
    var talks = (app.world && app.world.talk) || [];
    var looks = app.listening || nowMs < app.glanceUntil;
    var lodFar = lodFarNow();
    // v5.9.3 — 근무 중인 버스 기사 로봇(실제 배우)은 숨긴다 — 운전석 안에는 전용 기사 모델(mirae.js 의 b.driver)이
    //  이미 앉아 있다. 예전에는 실제 로봇이 15 m/s 버스를 6 m/s 보간으로 쫓아가며 뒤에 붙어 다녔다.
    //  교대 준비 30분(autonomous)에는 기사가 버스를 내려 맨몸으로 걸어 다니므로 다시 보인다.
    var busDrivers = null;
    var tbuses = app.world && app.world.transit && app.world.transit.buses;
    if (tbuses) for (var bd = 0; bd < tbuses.length; bd++) {
      var bsv = tbuses[bd];
      if (bsv && !bsv.autonomous && bsv.driverId !== undefined && bsv.driverId !== null && bsv.driverId >= 0) {
        (busDrivers || (busDrivers = {}))[bsv.driverId] = 1;
      }
    }
    app.pets.forEach(function (p, i) {
      var r = app.robots[i];
      if (!r) return;
      var g = r.group;
      var inRoom = null;
      if (app.interior >= 0 && app.interiorSeats) {
        for (var k = 0; k < app.interiorSeats.length; k++) {
          if (app.interiorSeats[k].pet === i) { inRoom = app.interiorSeats[k]; break; }
        }
      }
      var seat = (app.interior < 0 && !p.atHome && p.ride) ? seatFor(p, r) : null;
      var visible = app.eye !== i;
      var hidden = false;
      // v5.9.3 — 버스 기사로 일하는 로봇은 버스 안(운전석)에 앉아 있으니 도로의 배우 로봇은 숨긴다.
      if (busDrivers && (busDrivers[p.id] || busDrivers[i])) hidden = true;

      // v5.9.20 — 🌐 웹 멀티(multi.js): ① 내가 이 로봇을 직접 조종 중이면 자율 AI 대신 내 위치를 따라간다
      //   ② 다른 접속자가 이 로봇을 조종 중이면 이 NPC 는 숨긴다(그 자리엔 접속자 로봇이 대신 선다).
      var PM = window.PetMulti;
      var pil = (PM && PM.pilotFor) ? PM.pilotFor(i) : null;
      if (pil) hidden = false;
      else if (PM && PM.isRemotePossessed && PM.isRemotePossessed(i)) hidden = true;

      if (pil) {
        // 접속자가 몰고 있는 로봇 — 자율 이동(경로·좌석·집)을 잠시 멈추고 접속자 자리를 따라간다.
        r.driven = true;
        r.seated = false;
        if (r.tilt) r.tilt = 0;
        if (g.scale.x !== 1) g.scale.setScalar(1);
        r.follow(pil.x, pil.y, pil.z, !pil.snap, pil.snap === true);
        r.targetFace = pil.face;
        if (pil.snap === true) r.face = pil.face;
      } else if (app.interior >= 0) {
        if (inRoom) {
          var base = interiorOrigin(app.interiorBuilding);
          r.driven = false;
          g.position.set(base.x + inRoom.x, base.y + 0.13, base.z + inRoom.z);
          r.cur.x = g.position.x; r.cur.y = g.position.y; r.cur.z = g.position.z;
          r.target.x = r.cur.x; r.target.y = r.cur.y; r.target.z = r.cur.z;
          r.targetFace = Math.atan2(base.x - g.position.x, base.z - g.position.z);
          r.face = r.targetFace;
          r.seated = true;
        } else {
          hidden = true;
        }
      } else if (seat) {
        // 놀이기구 — 기구 메시가 계산한 자리에 그대로 앉힌다(바퀴·관람차 회전과 어긋나지 않게).
        r.driven = false;
        r.seated = true;
        r.cur.x = seat.pos.x; r.cur.y = seat.pos.y; r.cur.z = seat.pos.z;
        r.target.x = r.cur.x; r.target.y = r.cur.y; r.target.z = r.cur.z;
        r.targetFace = Math.PI - seat.yaw;
        // 롤러코스터는 차체와 같이 기운다 — 로봇도 레일 경사(pitch)를 따른다(v4.1.2).
        r.tilt = seat.pitch || 0;
        r.tiltFace = seat.yaw;
        g.scale.setScalar(0.86);
      } else if (p.atHome) {
        // 집에 들어가 쉬는 로봇 — 마을에서는 보이지 않는다(집 안은 따로 그린다).
        hidden = true;
      } else {
        r.seated = false;
        if (r.tilt) r.tilt = 0;
        var s = r.track.at(rt);
        if (!s.empty) {
          r.driven = true;
          // v4.1.3 — 스냅숏 사이를 그대로 붙이면(0.5초 직선 보간) 틱 마다 속도가 툭 바뀌고
          // 서 있을 때도 가속 없이 튀어나가 기계처럼 보인다. 걷는 로봇은 화면 쪽에서 한 번 더
          // 용수철 감쇠(claude 식)로 이어 그려 출발·정지에 가감속이 붙고 코너도 끊기지 않는다.
          // 서킷 경주차(s.path)는 v4.1.2 의 60fps 곡선 보간 그대로 — 한 프레임도 늦지 않는다.
          // v5.12.0 — 광장·기단 위의 로봇은 발이 묻히지 않게 바닥 높이만큼 올린다
          var lift = 0, gnd = window.RustPet && window.RustPet.ground;
          if (gnd && !s.path && s.y < 0.3 && Math.abs(s.x - camera.position.x) + Math.abs(s.z - camera.position.z) < 160) { lift = gnd.floor(false, s.x, s.z); if (!(lift > 0 && lift <= 0.6)) lift = 0; }
          r.follow(s.x, s.y + lift, s.z, !s.path, s.snap);
          r.targetFace = Math.PI - s.yaw;
          if (s.snap) r.face = r.targetFace;
        } else {
          r.driven = true;
        }
        if (g.scale.x !== 1) g.scale.setScalar(1);
      }
      // 대화 중이면 상대를 마주 본다(엔진도 고정하지만, 걸어오는 사이에도 시선이 먼저 간다).
      // (v4.1.3 — 대체 메시 판정보다 앞으로 옮겼다. 예전엔 var 호이스팅으로 여기서 늘 undefined 라
      //  말하는 로봇도 나무토막이 될 수 있었다.)
      var talk = null, other = null;
      for (var t = 0; t < talks.length; t++) {
        var ex = talks[t];
        if (ex.fromId === p.id || ex.toId === p.id) {
          talk = ex;
          var o = app.robots[ex.fromId === p.id ? ex.toId : ex.fromId];
          if (o) other = { x: o.group.position.x, z: o.group.position.z };
          break;
        }
      }
      // v4.1.0 — 먼 로봇은 대체 메시로(그리기 호출 절약). 선택·대화·운전·탑승 중이면 늘 상세히.
      // v5.7.1 — LOD_FAR 는 카메라 거리에 비례(lodFarNow), 경계 깜빡임을 막는 회복 히스테리시스(12%).
      var far = false;
      var inCer = CER.active && CER.ids && CER.ids[p.id];
      var isSel = i === app.selected;
      if (!hidden && visible && app.interior < 0 && !p.driving && !seat && !inCer && !isSel && !talk && !pil) {
        var dx = g.position.x - camera.position.x, dz = g.position.z - camera.position.z;
        var d2 = dx * dx + dz * dz;
        var back = lodFar * 0.88;
        far = r.proxyOn ? d2 > back * back : d2 > lodFar * lodFar;
      }
      r.proxyOn = far;
      if (hidden || !visible) {
        // v5.7.1 — 숨은 로봇(집에 있거나 다른 로봇 1인칭)은 리그 갱신을 통째로 건너뛴다.
        if (r.proxy) r.proxy.visible = false;
        g.visible = false;
        r.rigAcc = 0;
        return;
      }
      if (far) {
        // v5.7.1 — 먼 로봇: 이동(위치·방향)만 가볍게 보간하고 무거운 리그(고개·팔·눈·가슴 LED)는 건너뛴다.
        if (!r.proxy) { r.proxy = farProxyFor(p); MV.actors.add(r.proxy); }
        r.proxy.visible = true;
        g.visible = false;
        r.label.visible = false;
        r.iconHolder.visible = false;
        if (r.kart) r.kart.visible = false;
        r.rigAcc = 0;
        r.update(dt, nowMs, false, null, null, false, 0);
        r.proxy.position.copy(g.position);
        r.proxy.rotation.y = r.face;
        return;
      }
      if (r.proxy) r.proxy.visible = false;
      g.visible = true;
      // v5.7.1 — 가까운·선택·대화·운전·탑승·시상식 로봇은 매 프레임, 그 밖의 중거리 리그는 ~15Hz 로만
      //  무거운 리그를 갱신한다(위치·방향 보간은 늘 매 프레임 — 걷는 움직임은 끊기지 않는다).
      var cdx = g.position.x - camera.position.x, cdz = g.position.z - camera.position.z;
      var cd2 = cdx * cdx + cdz * cdz;
      var fullRate = isSel || !!talk || !!seat || !!p.driving || !!inCer || !!pil || cd2 < RIG_FULL_RATE_DIST * RIG_FULL_RATE_DIST;
      var rigDt = 0;
      if (fullRate) { rigDt = dt; r.rigAcc = 0; }
      else {
        r.rigAcc = (r.rigAcc || 0) + dt;
        if (r.rigAcc >= RIG_INTERVAL) { rigDt = r.rigAcc; r.rigAcc = 0; }
      }
      // 가슴 LED 캔버스 갱신 간격 — 가까우면 매번, 멀수록 성기게.
      r.chestGap = fullRate ? 0 : (cd2 < 28 * 28 ? 220 : 600);
      r.update(dt, nowMs, isSel, talk, other, looks, rigDt);
      // v5.9.20 — 🌐 멀티: 조종 중인 로봇의 손 흔들기 같은 몸짓을 리그 위에 얹는다.
      if (pil && PM.afterPilot) PM.afterPilot(i, r, dt, nowMs);
      // 시상식 — 우승자는 포디움 위에서 깡증깡증(팔은 응원 상태가 이미 들고 있다).
      if (CER.active && CER.winner === p.id) {
        g.position.y += Math.abs(Math.sin(nowMs * 0.006)) * 0.24;
      }
      // 탑승 자세 — 롤러코스터 차체와 같은 경사로 몸을 기울인다(업데이트가 회전.y 를 덮은 뒤에).
      if (r.tilt) {
        g.rotation.order = 'YXZ';
        g.rotation.x = r.tilt;
      } else if (g.rotation.x !== 0) {
        g.rotation.x = 0;
        g.rotation.order = 'XYZ';
      }
      // 차를 몰고 가면 카트에 태운다 — 맨몸으로 트랙을 달리지 않게.
      if (MV.makeKart) {
        if (p.driving && !hidden && app.interior < 0) {
          if (!r.kart) r.kart = MV.makeKart(MV.actors, hexColor(p.color));
          r.kart.visible = true;
          r.kart.position.set(g.position.x, g.position.y, g.position.z);
          // 카트 정면은 +X, 로봇 정면은 +Z — 로봇이 트랙 진행 방향을 보게 90° 돌린다(v4.1.0 수정).
          r.kart.rotation.y = r.face - Math.PI / 2;
          // v4.2.0 — 핸들·앞바퀴 조향. 60fps 로 보간되는 r.face 의 **각속도**에서 조향각을 만든다
          //  (스냅숏 0.5초가 아니라 화면 프레임 기준). 순간이동(0.5 rad 넘는 한 프레임)은 0 으로 본다.
          var dF = wrapPi(r.face - (r.kartFace === undefined ? r.face : r.kartFace));
          r.kartFace = r.face;
          var yawRate = (dt > 1e-4 && Math.abs(dF) < 0.5) ? dF / dt : 0;
          // face 가 커지면 왼쪽으로 도는 회전이다(카트 로컬 +Y 회전 = 왼쪽). 조향각도 같은 부호를 쓴다 —
          //  +steer 면 앞바퀴가 왼쪽, 핸들도 왼쪽으로 돈다. 화면에서 핸들이 먼저 돌고 바퀴가 따라온다.
          r.steer = approach(r.steer === undefined ? 0 : r.steer, clamp(yawRate * 1.8, -1, 1), 8, dt);
          var ku = r.kart.userData || {};
          if (ku.frontWheels) ku.frontWheels.forEach(function (hub) { hub.rotation.y = r.steer * 0.35; });
          if (ku.rim) ku.rim.rotation.z = r.steer * 1.55;
          p.steer = r.steer;         // 로봇 팔(robot.js)이 같은 조향각으로 핸들을 잡는다
          // 운전석 바닥(0.30m)에 발을 딛게 올린다.
          g.position.y += 0.30;
        } else if (r.kart) {
          r.kart.visible = false;
          r.steer = 0;
          if (p.steer) p.steer = 0;
        }
      }
      // 이름표·이모지는 로봇이 설 때만, 화면을 향하게(먼 대체 메시에는 붙이지 않는다).
      // v5.8.1 — 멀리 축소한 조감(1,800m 밖)에서는 250개 이름표·감정 아이콘을 숨긴다(그리기 호출·겹침 감소).
      var showLabel = visible && app.interior < 0 && !p.ride && !(app.eye < 0 && app.cam.dist > 1800) && !pil;   // v5.9.20 — 조종 중이면 이름표는 multi.js 의 HTML 태그로
      r.label.visible = showLabel;
      r.iconHolder.visible = showLabel;
      if (showLabel) {
        r.iconHolder.position.y = 1.95 + Math.sin(nowMs * 0.0024 + i * 1.3) * 0.045;
        // v5.7.1 — 이름·금액 이름표는 선택 로봇만 즉시, 나머지는 로봇마다 시점을 흩어 3~5초에 한 번만 다시 그린다
        //  (0.5초 스냅숏마다 200장 텍스처를 한꺼번에 올려 생기던 마이크로 스터터 제거).
        if (r.labelKey !== r.wantLabelKey) {
          if (isSel || !r.labelAt || (nowMs - r.labelAt) >= labelGapMs(r)) {
            r.drawLabel(r.data);
            r.labelAt = nowMs;
          }
        }
      }
    });
  }

  // ------------------------------------------------------------ 손짓(터치)
  var touch = { active: false, x: 0, y: 0, startX: 0, startY: 0, at: 0, moved: false, multi: false, dist: 0, ang: 0, mx: 0, my: 0, acc: 0 };
  function dist2(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
  function angle2(a, b) { return Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); }
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    if (e.touches.length === 1) {
      var t = e.touches[0];
      touch.active = true; touch.multi = false; touch.moved = false; touch.acc = 0;
      touch.x = touch.startX = t.clientX; touch.y = touch.startY = t.clientY;
      touch.at = Date.now();
      // 사용자가 화면을 만지면 자동 카메라(그랑프리 출발선)는 즉시 수동으로 풀린다.
      app.camGoal = null;
      CER.camBack = null; // 시상식 뒤 "보던 시점으로" 되돌리지도 않는다(사용자가 잡은 화면 그대로)
    } else if (e.touches.length >= 2) {
      touch.multi = true; touch.active = false;
      touch.dist = dist2(e.touches[0], e.touches[1]);
      touch.ang = angle2(e.touches[0], e.touches[1]);
      touch.mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      touch.my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    if (e.touches.length >= 2) {
      // ---- 두 손가락 = **각도·확대** (v4.1.4)
      //  지도 앱처럼 한 손가락은 이동, 두 손가락만 회전·확대를 맡는다(사용자 요청).
      touch.multi = true;
      var d = dist2(e.touches[0], e.touches[1]);
      var a = angle2(e.touches[0], e.touches[1]);
      var mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      var my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      if (app.eye >= 0) {
        // 1인칭에서는 두 손가락도 시선만 — 확대·지도 각도는 없다.
        // v5.8.0 — 1인칭(로봇 뷰·탑승)은 손가락으로 화면을 잡고 미는 방향 그대로 좌우·상하 시선이 따라간다(반전).
        if (Math.abs(mx - touch.mx) > 0.5 || Math.abs(my - touch.my) > 0.5) {
          app.eyeLookYaw += (mx - touch.mx) * 0.005;
          app.eyePitch = clamp(app.eyePitch - (my - touch.my) * 0.004, -0.9, 0.7);
        }
      } else {
        if (touch.dist > 4 && d > 4) {
          app.cam.dist = clamp(app.cam.dist / (d / touch.dist), 2.0, MAX_DIST);
        }
        // 두 손가락을 비틀면 마을이 그 방향으로 돌아간다.
        var da = wrapPi(a - touch.ang);
        if (Math.abs(da) > 0.004 && Math.abs(da) < 0.6) app.cam.az += da;
        // 두 손가락을 위아래로 끌면 내려다보는 각도(고도)가 바뀐다 — 손끝 100px 에 23°.
        if (Math.abs(my - touch.my) > 0.5) {
          app.cam.el = orbitElevation(app.cam.el + (my - touch.my) * 0.004);
        }
      }
      touch.dist = d; touch.ang = a; touch.mx = mx; touch.my = my;
      return;
    }
    if (!touch.active || e.touches.length !== 1) return;
    var t = e.touches[0];
    var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch.x = t.clientX; touch.y = t.clientY;
    if (Math.abs(t.clientX - touch.startX) > 8 || Math.abs(t.clientY - touch.startY) > 8) touch.moved = true;
    // ---- 한 손가락 = **지도 이동**(일반 시점) / 시선 돌리기(1인칭) (v4.1.4)
    //   예전에는 반대였다 — 한 손가락이 각도를 돌리고 두 손가락이 지도를 밀었다.
    touch.acc += Math.abs(dx) + Math.abs(dy);
    if (app.eye >= 0) {
      // v5.8.0 — 1인칭 로봇 뷰: 좌우·상하 드래그 반전(파노라마처럼 화면을 직접 민다).
      app.eyeLookYaw += dx * 0.005;
      app.eyePitch = clamp(app.eyePitch - dy * 0.004, -0.9, 0.7);
    } else if (dx !== 0 || dy !== 0) {
      panCamera(dx, dy);
    }
  }, { passive: false });
  canvas.addEventListener('touchend', function (e) {
    e.preventDefault();
    if (touch.active && !touch.multi && !touch.moved && Date.now() - touch.at < 340) {
      tapAt(touch.startX, touch.startY);
    }
    touch.active = false;
    if (e.touches.length === 0) touch.multi = false;
  }, { passive: false });
  canvas.addEventListener('touchcancel', function () { touch.active = false; touch.multi = false; }, { passive: false });

  // 마우스(데스크톱 브라우저 확인용)
  var mouse = { down: false, x: 0, y: 0, moved: false, at: 0, sx: 0, sy: 0 };
  canvas.addEventListener('mousedown', function (e) { mouse.down = true; mouse.moved = false; mouse.at = Date.now(); mouse.x = mouse.sx = e.clientX; mouse.y = mouse.sy = e.clientY; });
  canvas.addEventListener('mousemove', function (e) {
    if (!mouse.down) return;
    var dx = e.clientX - mouse.x, dy = e.clientY - mouse.y;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (Math.abs(e.clientX - mouse.sx) > 6 || Math.abs(e.clientY - mouse.sy) > 6) mouse.moved = true;
    if(MV.loop.active()){MV.loop.drag(dx,dy);return;}
    if (app.eye >= 0) { app.eyeLookYaw += dx * 0.005; app.eyePitch = clamp(app.eyePitch - dy * 0.004, -0.9, 0.7); }
    else { app.cam.az -= dx * 0.008; app.cam.el = orbitElevation(app.cam.el + dy * 0.006); }   // 3인칭 오빗 — 기존 그대로
  });
  canvas.addEventListener('mouseup', function (e) {
    if (mouse.down && !mouse.moved && Date.now() - mouse.at < 340) tapAt(mouse.sx, mouse.sy);
    mouse.down = false;
  });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (app.eye < 0) app.cam.dist = clamp(app.cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 2.0, MAX_DIST);
  }, { passive: false });

  var raycaster = new T.Raycaster();
  function tapAt(cx, cy) {
    if(MV.loop.active())return;
    var rect = canvas.getBoundingClientRect();
    var nx = ((cx - rect.left) / rect.width) * 2 - 1;
    var ny = -((cy - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new T.Vector2(nx, ny), camera);
    if(app.eye<0 && app.interior<0 && MV.loop.pick(raycaster.ray,app.cam))return;
    if(app.eye<0 && app.interior<0 && MV.pickRidge(raycaster.ray)) return;
    var shoreHit = raycaster.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());
    if(shoreHit && app.eye<0 && app.interior<0 && MV.visitNorth(shoreHit)) return;
    // 로봇 먼저
    var robotGroups = app.robots.filter(function (r) { return r && r.group && r.group.visible; }).map(function (r) { return r.group; });
    var hits = raycaster.intersectObjects(robotGroups, true);
    if (hits.length) {
      var o = hits[0].object;
      while (o && o.parent && o.userData.petIndex === undefined) o = o.parent;
      if (o && o.userData.petIndex !== undefined) {
        bridge('pick', o.userData.petIndex | 0);
        bridge('screenTap');
        return;
      }
    }
    // 건물
    var bh = raycaster.intersectObjects(pickBoxes, false);
    if (bh.length) {
      var bid = bh[0].object.userData.building | 0;
      bridge('screenTap');
      bridge('building', bid);
      // 상가를 누르면 진열장 패널 — 무엇을 얼마에 파는지 바로 보인다.
      var bb = BUILDINGS[bid];
      if (bb && bb.kind === 'shop') showGoods(bb.shop);
      return;
    }
    var gp = document.getElementById('goods');
    if (gp && !gp.hidden) gp.hidden = true;
    bridge('screenTap');
    bridge('pick', -1);
  }

  // ------------------------------------------------------------ 화면 좌표(HUD 이름표)
  function headPoint(p, i) {
    var r = app.robots[i];
    if (!r || !r.group) return null;
    if (r.group.visible === false) return null;
    if (app.interior >= 0) {
      var seated = false;
      if (app.interiorSeats) {
        for (var k = 0; k < app.interiorSeats.length; k++) if (app.interiorSeats[k].pet === i) seated = true;
      }
      if (!seated) return null;
    } else if (p && p.atHome) {
      return null;
    }
    tmpV.set(r.group.position.x, r.group.position.y + 2.02, r.group.position.z);
    tmpV.project(camera);
    if (tmpV.z < -1 || tmpV.z > 1) return null;
    var rect = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var x = (tmpV.x * 0.5 + 0.5) * rect.width * dpr;
    var y = (-tmpV.y * 0.5 + 0.5) * rect.height * dpr;
    return [x, y];
  }
  function postOverlay() {
    if (!Android) return;
    var parts = [];
    for (var i = 0; i < app.pets.length; i++) {
      var q = headPoint(app.pets[i], i);
      if (!q) { parts.push('x'); continue; }
      parts.push(Math.round(q[0]) + ',' + Math.round(q[1]));
    }
    // 화면 px 기준 — WebView 와 네이티브 뷰가 같은 크기다(HUD 가 dp 로 보정).
    bridge('overlay', parts.join(' '));
  }

  // ------------------------------------------------------------ 루프
  var last = performance.now();
  /** 한 프레임의 계산 — 그리기는 빼 두었다(헤드리스 검사가 같은 계산만 60fps 로 돌려 본다). */
  // ------------------------------------------------------------ 소리 갱신 (v4.2.1)
  //  거리 감쇠 — 카메라(눈)에서 각 소리 발생원까지의 거리를 매 프레임 재어 게인·좌우를 잡는다.
  //  가까이 확대할수록 그쪽 소리가 커지고, 멀어지면 자연스럽게 잠긴다(audio.js spatialGain).
  var audioPrev = {};
  function audioFrame(dt) {
    if (!AUDIO || !AUDIO.ready) return;
    var srcs = [];
    var i, g, pv, v;
    // 1) 레이싱 카트 — 대회 중 로봇이 타고 달리는 카트
    for (i = 0; i < app.robots.length; i++) {
      var r = app.robots[i];
      if (!r || !r.kart || !r.kart.visible) continue;
      g = r.group.position;
      pv = audioPrev['k' + i] || (audioPrev['k' + i] = { x: g.x, z: g.z });
      v = Math.hypot(g.x - pv.x, g.z - pv.z) / Math.max(dt, 0.001);
      pv.x = g.x; pv.z = g.z;
      srcs.push({ id: 'kart' + i, kind: 'kart', x: g.x, y: g.y + 0.4, z: g.z, speed: clamp(v / 15, 0, 1) });
    }
    // 2) 범퍼카 경기장 — 차 8대의 평균 자리와 속도
    var B = RIDES.bumper;
    if (B && B.arena && B.state && B.state.cars.length) {
      var cars = B.state.cars, n = cars.length, sx = 0, sz = 0, sp = 0;
      for (i = 0; i < n; i++) { sx += cars[i].x; sz += cars[i].z; sp += Math.hypot(cars[i].vx, cars[i].vz); }
      srcs.push({
        id: 'bumper', kind: 'bumper', x: B.arena.cx + sx / n, z: B.arena.cz + sz / n,
        speed: clamp((sp / n) / 5.0, 0, 1)
      });
    }
    // 3) 롤러코스터 — 열차가 레일 위를 얼마나 빨리 가는가
    var RC = RIDES.coaster;
    if (RC && RC.cars && RC.cars.length) {
      var car = RC.cars[0];
      var t = car.userData.t === undefined ? 0 : car.userData.t;
      pv = audioPrev.coaster || (audioPrev.coaster = { t: t });
      var dtt = Math.abs(t - pv.t);
      if (dtt > 0.4) dtt = 0;                       // 순간이동·첫 프레임
      pv.t = t;
      srcs.push({
        id: 'coaster', kind: 'coaster', x: car.position.x, y: car.position.y, z: car.position.z,
        speed: clamp(dtt / Math.max(dt, 0.001) * 22, 0, 1)
      });
    }
    // 4) 유람선 — 강물 위를 다니거나 정박 중
    var CR = RIDES.cruise;
    if (CR && CR.g) {
      g = CR.g.position;
      pv = audioPrev.cruise || (audioPrev.cruise = { x: g.x, z: g.z });
      var mv = Math.hypot(g.x - pv.x, g.z - pv.z) / Math.max(dt, 0.001);
      pv.x = g.x; pv.z = g.z;
      srcs.push({ id: 'cruise', kind: 'cruise', x: g.x, z: g.z, moving: mv > 0.4 ? 1 : 0 });
    }
    // 5) 바이킹 — 진자 속도(가운데를 지날 때 가장 빠르다)
    if (RIDES.viking && RIDES.viking.ship) {
      RIDES.viking.ship.getWorldPosition(audioRight);
      srcs.push({
        id: 'viking', kind: 'viking', x: audioRight.x, z: audioRight.z,
        swing: clamp(Math.abs(RIDES.viking.omega || 0) / 0.84, 0, 1)
      });
    }
    // ── v5.9.12 — 🔊 전 시설 효과음: 순환열차·버스·여객기·스타쉽·곤돌라·수덕사·우주 마을·윤슬호 ──
    var rid = (MV.loop && MV.loop.rideInfo) ? MV.loop.rideInfo() : { train: -1, bus: -1, rocket: -1, gondola: -1, plane: -1 };
    // 6) 순환열차 2편성 — 실제 속도(m/s)로 철커덕·전동 모터·차임/경적·공기제동
    if (MV.loop && MV.loop.trainStates) {
      var tss = MV.loop.trainStates();
      for (i = 0; i < tss.length; i++) {
        g = tss[i];
        pv = audioPrev['t' + i] || (audioPrev['t' + i] = { x: g.x, z: g.z });
        var tm = Math.hypot(g.x - pv.x, g.z - pv.z) / Math.max(dt, 0.001);
        if (tm > 60) tm = 0;
        pv.x = g.x; pv.z = g.z;
        srcs.push({ id: 'loop' + i, kind: 'loop', x: g.x, y: g.y, z: g.z,
          speed: clamp(tm / 19, 0, 1), mps: tm, ride: rid.train === i });
      }
    }
    // 7) 버스 4대 — 저음 엔진 + 공압 브레이크
    if (MV.buses) {
      for (i = 0; i < MV.buses.length; i++) {
        var bg = MV.buses[i] && MV.buses[i].g;
        if (!bg) continue;
        g = bg.position;
        pv = audioPrev['b' + i] || (audioPrev['b' + i] = { x: g.x, z: g.z });
        var bm = Math.hypot(g.x - pv.x, g.z - pv.z) / Math.max(dt, 0.001);
        if (bm > 40) bm = 0;
        pv.x = g.x; pv.z = g.z;
        srcs.push({ id: 'bus' + i, kind: 'bus', x: g.x, y: g.y, z: g.z, speed: clamp(bm / 15, 0, 1), ride: rid.bus === i });
      }
    }
    // 8) 하늘공항 여객기 2대 — 터빈 드론 + 활공 바람
    if (MV.airportPlanes) {
      for (i = 0; i < MV.airportPlanes.length; i++) {
        var ap = MV.airportPlanes[i];
        var aq = ap && ap.pose;
        if (aq) srcs.push({ id: 'plane' + i, kind: 'plane', x: aq.x, y: aq.y, z: aq.z, speed: clamp((aq.speed || 0) / 36, 0, 1), ride: rid.plane === i });
      }
    }
    // 9) 장거리 곤돌라 캐빈 6대 — 케이블 허밍 + 산바람
    if (MV.rocketGondola) {
      for (i = 0; i < MV.rocketGondola.length; i++) {
        g = MV.rocketGondola[i].position;
        pv = audioPrev['g' + i] || (audioPrev['g' + i] = { x: g.x, y: g.y, z: g.z });
        var gm = Math.hypot(g.x - pv.x, g.y - pv.y, g.z - pv.z) / Math.max(dt, 0.001);
        if (gm > 60) gm = 0;
        pv.x = g.x; pv.y = g.y; pv.z = g.z;
        srcs.push({ id: 'gondola' + i, kind: 'gondola', x: g.x, y: g.y, z: g.z, speed: clamp(gm / 10.8, 0, 1), ride: rid.gondola === i });
      }
    }
    // 10) 스타쉽 — 카운트다운 비프·2단 분리 쿵·캐치 클랭크·역추진 굉음(tau 로 사건을 잡는다)
    if (MV.rocket && MV.rocketState) {
      var RS = MV.rocketState();
      var th = 0;
      for (i = 0; i < 2; i++) {
        try {
          var spn = MV.rocket.shipPose(RS.tau[i], i);
          var bpn = MV.rocket.boosterPose(RS.tau[i]);
          if (spn && spn.flame > th) th = spn.flame;
          if (bpn && bpn.flame > th) th = bpn.flame;
        } catch (e2) {}
      }
      var rr = rid.rocket === 1;
      srcs.push({ id: 'rocket', kind: 'rocket',
        x: rr && RS.ship ? RS.ship.x : MV.rocket.LAUNCH[0],
        y: rr && RS.ship ? RS.ship.y + 12 : 4,
        z: rr && RS.ship ? RS.ship.z : MV.rocket.LAUNCH[1],
        speed: th, tau: RS.tau, ride: rr });
    }
    // 11) 수덕사(415, 380) — 범종·풍경 / 윤슬호(10, -270) — 잔물결 바람
    srcs.push({ id: 'sudeoksa', kind: 'sudeoksa', x: 415, y: 8, z: 380, speed: 1 });
    srcs.push({ id: 'lake', kind: 'lake', x: 10, y: 0.5, z: -270, speed: 1 });
    // 12) 우주 마을 — 고도 600m 위(궤도 거주지 전망·우주 탑승)에서만 궤도 앰비언트
    if (MV.habitat && camera.position.y > 600) {
      var hc = MV.habitat.center;
      srcs.push({ id: 'space', kind: 'space', x: hc[0], y: hc[1], z: hc[2], speed: 1, ride: rid.rocket === 2 });
    }
    // 13) v5.9.15 — 🚁 관광 헬기 2기: 저주파 로터 두두두두 + 터빈 윙(1인칭 탑승 ride 부스트 · 거리 감쇠)
    if (MV.heli && MV.heli.audioSources) {
      var hsrc = MV.heli.audioSources();
      for (i = 0; i < hsrc.length; i++) srcs.push(hsrc[i]);
    }
    // 14) v5.9.16 — 🌍 궤도 비행 전용 로켓: 전용 궤도 발사장 점화·수직 이륙·중력 턴·착륙 굉음(기존 rocket 보이스 재사용)
    if (MV.orbit && MV.orbit.audioSource) {
      var osrc = MV.orbit.audioSource();
      if (osrc) srcs.push(osrc);
    }
    // 카메라 오른쪽 벡터 — 좌우(팬) 계산용
    audioRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    app.audioPlan = AUDIO.tick(dt, camera.position, srcs, { x: audioRight.x, z: audioRight.z });
  }

  /** 로봇 감정이 바뀌면 짧은 MIDI '띠링' — 가까이 있을 때만, 1.1초에 한 번. */
  var lastChime = -9;
  function chimeFor(r, p) {
    if (!AUDIO || !AUDIO.ready) return;
    if (app.clock - lastChime < 1.1) return;
    var key = p.state && p.state.emotionKey;
    if (!(key === 'joy' || key === 'excited' || key === 'love' || key === 'flutter'
      || key === 'surprise' || key === 'cheer' || key === 'proud')) return;
    var g = r.group.position;
    if (Math.hypot(g.x - camera.position.x, g.z - camera.position.z) > 45) return;
    lastChime = app.clock;
    AUDIO.bell(g.x, g.y + 1.3, g.z, (key === 'surprise' || key === 'proud') ? 'low' : 'high');
  }

  function stepFrame(dt, now) {
    app.vnow = now;
    app.clock += dt;
    if (MV.sharedClock === undefined) app.rideClock = app.clock;
    else { var rg = MV.sharedClock - rideClock(); app.rideClock = rideClock() + (Math.abs(rg) > 3 ? rg : dt + rg * Math.min(1, dt)); }
    animateRides(dt);
    MV.restoreCableRider();
    animatePets(dt, now);
    animateCeremony(dt);
    animateTalks();
    spawnEmotionEffects(dt);
    updateEffects(dt);
    // 호수 물결 — 텍스처를 아주 천천히 흘려 수면이 반짝이게 한다(그리기 호출은 그대로).
    MV.fishing.tick(app.clock);
    MV.cityFrame(app.world,dt,app.robots);
    if (MV.rocketFrame) MV.rocketFrame(app.world, dt);   // v5.8.0 🚀 로켓 발사·곤돌라
    MV.loop.tick(dt);
    if (MV.lakeTex) {
      MV.lakeTex.offset.x = (app.clock * 0.006) % 1;
      MV.lakeTex.offset.y = (app.clock * 0.0035) % 1;
    }
    // v5.9.2 — 하류 큰 호수 물결 텍스처와 그 위를 천천히 떠도는 흰 돛단배 2척
    if (MV.bigLakeTex) {
      MV.bigLakeTex.offset.x = (app.clock * 0.0038) % 1;
      MV.bigLakeTex.offset.y = (app.clock * 0.0021) % 1;
    }
    if (MV.bigLakeBoats) {
      for (var bb = 0; bb < MV.bigLakeBoats.length; bb++) {
        var bt = MV.bigLakeBoats[bb], ud = bt.userData;
        var ba = app.clock * ud.spd + ud.ph;
        bt.position.x = ud.cx + Math.cos(ba) * ud.rad;
        bt.position.z = ud.cz + Math.sin(ba) * ud.rad * ud.ell;
        bt.position.y = (MV.bigLakeY || 0.05) + 0.16 * Math.sin(app.clock * 1.1 + bb * 1.7);
        bt.rotation.y = -ba - Math.PI / 2;
        bt.rotation.z = 0.045 * Math.sin(app.clock * 1.35 + bb);
        bt.rotation.x = 0.022 * Math.sin(app.clock * 0.9 + bb * 2.1);
      }
    }
    // v5.9.6 — 🦆 오리배: 타원/8자 경로를 따라 미끄러지고 물결에 살짝 둥실둥실(배 앞머리 +Z)
    if (MV.duckBoats) {
      for (var db = 0; db < MV.duckBoats.length; db++) {
        var dg = MV.duckBoats[db], du = dg.userData;
        var dt2 = app.clock * du.spd + du.ph, dx2, dz2, dvx, dvz;
        if (du.fig8) {
          dx2 = du.cx + du.rx * Math.sin(dt2);
          dz2 = du.cz + du.rz * Math.sin(dt2) * Math.cos(dt2) * 2;
          dvx = du.rx * Math.cos(dt2);
          dvz = du.rz * 2 * Math.cos(dt2 * 2);
        } else {
          dx2 = du.cx + du.rx * Math.cos(dt2);
          dz2 = du.cz + du.rz * Math.sin(dt2);
          dvx = -du.rx * Math.sin(dt2);
          dvz = du.rz * Math.cos(dt2);
        }
        dg.position.set(dx2, (du.wy || 0.05) + 0.03 * Math.sin(app.clock * 1.6 + du.ph * 3), dz2);
        dg.rotation.y = Math.atan2(dvx, dvz);
        dg.rotation.z = 0.05 * Math.sin(app.clock * 1.75 + du.ph * 2);
        dg.rotation.x = 0.03 * Math.sin(app.clock * 1.15 + du.ph);
      }
    }
    if (MV.orbit) MV.orbit.tick(dt, now);   // v5.9.14 — 🌍 궤도 비행 진행
    if (MV.heli) MV.heli.tick(dt, now);     // v5.9.15 — 🚁 관광 헬기 순환 비행(2기 · H 헬리패드)
    updateCamera(dt);
    MV.moveCable(dt,app.clock,app.robots,camera,function(id){
      window.PetApp.look('summit');
      bridge('cableArrived',id);
    });
    updateSunShadow();
    audioFrame(dt);
    if (now - app.lastOverlay > 90) { app.lastOverlay = now; postOverlay(); }
  }
  // ------------------------------------------------------------ v5.7.1 — 동적 DPR (해상도 자동 조절)
  //  상한은 그대로 1.5(devicePixelRatio 가 1.5 보다 크면 1.5). 프레임이 오래걸리면
  //  1.5 → 1.25 → 1.0 으로 한 단계씩 내리고(히스테리시스: 24ms 초과가 1.2초 지속),
  //  여유가 돌아오면(14ms 미만 4초 지속) 한 단계씩 천천히 올린다. 1.0 아래로는 내리지 않는다.
  var DPR_CAP = Math.min(window.devicePixelRatio || 1, 1.5);
  var DPR_LEVELS = [];
  (function () {
    if (DPR_CAP > 1.0 + 0.01) {
      DPR_LEVELS.push(DPR_CAP);
      var mid = DPR_CAP * (1.25 / 1.5);
      if (mid > 1.02 && mid < DPR_CAP - 0.02) DPR_LEVELS.push(mid);
      DPR_LEVELS.push(1.0);
    } else {
      DPR_LEVELS.push(DPR_CAP);
    }
  })();
  var dprLevel = 0, dprLocked = -1;
  var dprEma = 16.7, dprBad = 0, dprGood = 0, dprCooldown = 0, dprWarm = 0;
  function applyDprLevel() {
    var p = DPR_LEVELS[dprLocked >= 0 ? dprLocked : dprLevel];
    if (p && Math.abs(renderer.getPixelRatio() - p) > 0.001) {
      try { renderer.setPixelRatio(p); } catch (e) {}
    }
  }
  function tickDpr(rawMs) {
    if (rawMs > 1500) { dprWarm = 0; return; }   // 탭 전환·정지에서 돌아온 프레임은 빼고 본다
    if (dprWarm < 1.5) { dprWarm += rawMs / 1000; return; }   // 로딩 직후 셰이더 컴파일은 세지 않는다
    var a = 1 - Math.exp(-rawMs / 220);          // 시간 기준 EMA(프레임률과 무관)
    dprEma += (rawMs - dprEma) * a;
    var sec = rawMs / 1000;
    if (dprCooldown > 0) dprCooldown -= sec;
    if (dprEma > 24) { dprBad += sec; dprGood = 0; }
    else if (dprEma < 14) { dprGood += sec; dprBad = 0; }
    else { dprBad = Math.max(0, dprBad - sec * 0.5); dprGood = 0; }
    var level = dprLocked >= 0 ? dprLocked : dprLevel;
    if (dprBad > 1.2 && level < DPR_LEVELS.length - 1) {
      dprLevel = level + 1; dprBad = 0; dprGood = 0; dprCooldown = 2;
      applyDprLevel();
    } else if (dprGood > 4.0 && level > 0 && dprCooldown <= 0) {
      dprLevel = level - 1; dprGood = 0; dprBad = 0; dprCooldown = 6;
      applyDprLevel();
    }
  }

  function frame(now) {
    var raw = now - last;
    var dt = Math.min(0.05, Math.max(0.001, raw / 1000));
    last = now;
    if (app.paused) { requestAnimationFrame(frame); return; }
    try {
      stepFrame(dt, now);
      renderer.render(scene, camera);
      if (!document.hidden) tickDpr(raw);
    } catch (e) {
      if (!app.errOnce) { app.errOnce = true; fail('그리기 오류: ' + e.message); }
    }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ Java → JS
  window.PetApp = {
    /** Java 가 처음 한 번 넘기는 장면 정보 — 가슴 LED 프레임 표를 받아 둔다. */
    chest: function (json) {
      try {
        var sc = JSON.parse(json);
        var table = sc && sc.chest;
        if (!table || table.w !== 9 || table.h !== 7 || !Array.isArray(table.states) ||
            table.states.length !== 120 || !table.states.every(function(entry) {
              return entry && Array.isArray(entry.f) && entry.f.length === 8 &&
                entry.f.every(function(frame) { return typeof frame === 'string' && /^[0-9]{63}$/.test(frame); });
            })) return false;
        window.__CHEST__ = table;
        return true;
      } catch (e) { return false; }
    },
    push: function (json) {
      try {
        var w = JSON.parse(json);
        if (!w || w.ok === false) return;
        applySnapshot(w);
        if (!app.ready) { app.ready = true; bridge('ready'); }
        if (app.interior >= 0 && app.interiorBuilding) bridge('buildingInfo', buildingInfoText(app.interiorBuilding));
      } catch (e) {
        fail('장면 JSON 오류: ' + e.message);
      }
    },
    setEye: function (id) {
      MV.loop.select("");
      id = id | 0;
      if (id < 0 || id >= app.pets.length) { app.eye = -1; return; }
      app.eye = id;
      app.eyeLookYaw = 0;
      app.eyePitch = -0.05;
      bridge('eyeChanged', id);
    },
    enterBuilding: function (id) { enterBuilding(id | 0); },
    exitInterior: function () { exitInterior(); },
    home: function () {
      MV.loop.select("");
      MV.cancelCable();
      MV.fishing.close(); app.camGoal=null; app.cam.ty=0.6; CER.camBack=null;
      app.eye = -1;
      exitInterior();
      app.cam.az = -0.35; app.cam.el = 0.60; app.cam.dist = 70; app.cam.tx = 22; app.cam.tz = 2;
    },
    look: function (name) { // front · side · top · park · circuit · coop
      app.eye = -1;
      exitInterior();
      app.camGoal = null;
      MV.fishing.close(); app.cam.ty=0.6; CER.camBack=null;
      MV.cancelCable();
      // v5.9.12 — 🛸 우주 마을 바로가기: 1,800m 궤도 거주지로 **부드럽게 날아가** 자유 궤도 시점.
      //  (camGoal 이 tx·tz·ty·dist·az·el 을 함께 보간 — 도착한 뒤에는 두 손가락/한 손가락 드래그로 거주지 둘레를 자유롭게 돈다)
      if (name === 'spaceVillage' || name === 'space') {
        // v5.13.1 — 조종 중이면 로봇도 함께 우주 마을로 간다(카메라만 가면 로봇 쪽으로 도로 끌려왔다)
        if (window.PetMulti && window.PetMulti.goSpace && window.PetMulti.goSpace()) return;
        var HABc = MV.rocket && MV.rocket.HAB;
        if (HABc) {
          MV.loop.select('', app.cam);
          // v5.9.17 — 10배 우주 도시(에코 헥사 스카이 시티 · 지름 약 640m) 전체가 한눈에 들어오도록
          //  화면 가로 폭에 맞춰 거리를 자동으로 잡는다(좁은 화면일수록 더 멀리 — 최소 1,150m).
          var fitD = Math.max(1150, 330 / (Math.tan(camera.fov * Math.PI / 360) * Math.max(0.42, camera.aspect || 0.8)));
          app.camGoal = { tx: HABc[0], tz: HABc[2], ty: HABc[1] + 6, dist: fitD, az: 0.62, el: 0.15 };
          return;
        }
      }
      if(MV.loop.select(name,app.cam)||MV.landmarkView(name,app.cam))return;
      if (name.indexOf('cable:')===0) { MV.boardCable(name.slice(6).split(',').map(Number)); return; }
      if (MV.ridgeView(name,app.cam,camera.aspect)) return;
      if (name === 'president' && app.world && app.world.city) {
        var elected = app.pets[app.world.city.president];
        if(elected) Object.assign(app.cam,{tx:elected.x,tz:elected.z,ty:(elected.y||0)+1,el:.54,az:.38,dist:elected.atHome?16:8});
        return;
      }
      if (MV.northView(name,app.cam,camera.aspect)) return;
      if (name === 'east') { app.cam.az = -0.21; app.cam.el = 0.69; app.cam.dist = 64; app.cam.tx = 122*MV.S; app.cam.tz = 0; }
      else if (name === 'top') { app.cam.el = 1.38; app.cam.dist = 280; app.cam.tx = -8; app.cam.tz = 0; }
      else if (name === 'park') { app.cam.el = 0.55; app.cam.dist = 110; app.cam.tx = 33; app.cam.tz = -81; }
      else if (name === 'coop') { app.cam.el = 0.5; app.cam.dist = 72; app.cam.tx = -129; app.cam.tz = -57; }
      else if (name === 'circuit') { app.cam.el = 0.6; app.cam.dist = 180; app.cam.tx = 0; app.cam.tz = 90; }
      else { app.cam.el = 0.60; app.cam.dist = 112; app.cam.tx = -2; app.cam.tz = 2; }
    },
    pause: function () { app.paused = true; if (AUDIO) AUDIO.suspend(); return true; },
    resume: function () { app.paused = false; last = performance.now(); if (AUDIO) AUDIO.wake(); return true; },
    /** 효과음 켜기/끄기 — HUD 의 🔊 동그라미가 부른다. */
    setSound: function (on) {
      if (!AUDIO) return false;
      if (on) AUDIO.unlock();
      AUDIO.setEnabled(!!on);
      return AUDIO.enabled;
    },
    /** v5.9.13 — 🌙 야경 모드: 누르는 동안만 마을을 밤 조명으로(금융허브 맨해튼 야경 · 가로등 · 창문 불빛). 끄면 늘 낮. */
    setNightMode: function (on) {
      app.nightPreview = !!on;
      applyTime(app.world && app.world.time ? app.world.time.hour : 12, app.nightPreview, app.nightPreview ? 0 : 1);
      return app.nightPreview;
    },
    /** 야경 모드가 켜져 있는가. */
    nightMode: function () { return !!app.nightPreview; },
    /** 효과음 상태·이번 프레임의 거리 감쇠 계획(검사용). */
    audio: function () {
      if (!AUDIO) return null;
      var s = AUDIO.state();
      s.plan = app.audioPlan || [];
      s.camera = { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2) };
      return s;
    }
  };

  // v5.13.2 — 로봇을 조종하는 중의 구경과 바로가기.
  //  look(이름) — 화면만 그곳을 본다(예전에는 카메라가 로봇에게 도로 끌려왔다). 걷기 시작하면 로봇에게 돌아온다.
  //  go(이름)   — 🧭 메뉴의 장소: 로봇도 함께 간다. 전체 지도 같은 전망은 look 과 같다.
  var lookOnly = window.PetApp.look;
  var GO = {
    hubStation: [836, 476, '금융허브 중앙역'], hub: [906, 590, '금융허브'], district: [1200, 618.4, '달빛 정원 마을'], airport: [1490, -88, '하늘공항'],
    hanok: [1136, 930, '한옥 강변 마을'], temple: [425, 392, '수덕사'], summit: [80, 383, '솔빛산 정상'], rocket: [1148, 36, '로켓 마을'],
    orbitPad: [1323, -154, '궤도 발사장'], gondola: [1045, 114, '곤돌라 승강장'], lake: [14, -179, '윤슬호'], fish: [14, -179, '윤슬호 낚시터']
  };
  window.PetApp.look = function (name) {
    var PM = window.PetMulti, on = !!(PM && PM.isPiloting && PM.isPiloting()), cam = Object.assign({}, app.cam);
    lookOnly(name);
    if (on && !MV.loop.active() && name !== 'spaceVillage' && name !== 'space') PM.lookAway(cam);
  };
  window.PetApp.go = function (name) {
    var PM = window.PetMulti, g = Object.prototype.hasOwnProperty.call(GO, name) && GO[name];
    MV.fishing.close();
    if (g && PM && PM.goTo && PM.goTo(g[0], g[1], false, g[2])) { if (name === 'fish') window.PetApp.look('fish'); return true; }
    window.PetApp.look(name);
    return false;
  };

  // 디버그(헤드리스 검사용) — 궤도 카메라를 직접 세운다.
  window.__cam = function (az, el, dist, tx, tz) {
    app.cam.az = az; app.cam.el = el; app.cam.dist = dist; app.cam.tx = tx; app.cam.tz = tz;
    app.camGoal = null;
    return [az, el, dist, tx, tz];
  };

  window.__screen = function (i) {
    var q = headPoint(app.pets[i], i);
    return q ? [q[0] / (window.devicePixelRatio || 1), q[1] / (window.devicePixelRatio || 1)] : null;
  };

  /** 검사용 고정 시점 — 본 카메라를 그대로 둔다(앱 동작에는 안 쓴다). null 이면 해제. */
  window.__camFree = function (px, py, pz, tx, ty, tz) {
    if (px === null || px === undefined) {
      app.freeCam = null;
      return null;
    }
    app.freeCam = { p: [px, py, pz], t: [tx, ty, tz] };
    return app.freeCam;
  };

  // 디버그(헤드리스 검사용) — 로봇 한 마리를 코앞에서 본다.
  window.__focus = function (i, dist, az) {
    var r = app.robots[i | 0];
    if (!r) return null;
    app.eye = -1;
    app.cam.tx = r.group.position.x;
    app.cam.tz = r.group.position.z;
    app.cam.dist = dist || 4.0;
    app.cam.az = (az === undefined ? -0.3 : az);
    app.cam.el = 0.35;
    return [r.group.position.x, r.group.position.y, r.group.position.z];
  };
  window.__rigs = function () {
    return app.robots.map(function (r) {
      return r ? { pos: r.group.position.toArray(), face: r.face, vis: r.group.visible,
        label: r.label ? r.label.visible : null, name: r.data && r.data.name } : null;
    });
  };

  // 디버그(헤드리스 검사용) — 측정 도구가 마을·로봇·차를 직접 본다.
  window.__step = function (dtMs) {
    // 렌더 없이 한 프레임 진행 — 헤드리스에서 60fps 등가 측정을 하기 위한 것(앱 동작에는 쓰지 않는다).
    if (!app.vnow) app.vnow = performance.now();
    app.vnow += dtMs;
    var dt = dtMs / 1000;
    app.clock += dt;
    if (MV.sharedClock === undefined) app.rideClock = app.clock;
    else { var rg = MV.sharedClock - rideClock(); app.rideClock = rideClock() + (Math.abs(rg) > 3 ? rg : dt + rg * Math.min(1, dt)); }
    animateRides(dt);
    animatePets(dt, app.vnow);
    animateCeremony(dt);
    animateTalks();
    spawnEmotionEffects(dt);
    updateEffects(dt);
    MV.cityFrame(app.world, dt, app.robots);
    if (MV.rocketFrame) MV.rocketFrame(app.world, dt);
    return app.robots.map(function (r) {
      return r ? { x: r.group.position.x, z: r.group.position.z, face: r.face, vis: r.group.visible } : null;
    });
  };

  window.__debug = {
    buildings: BUILDINGS,
    /** 헤드리스 검사용 — 화면 루프를 멈추고 시간을 직접 밀어 계산만 돌린다(앱 동작에는 안 쓴다). */
    pause: function (on) { app.paused = !!on; return app.paused; },
    /** 렌더 없이 n 프레임을 돌며 카메라 시선(yaw)과 로봇 몸 방향(face)을 잰다.
     *  n=0 이면 시각만 맞춰 둔다(다음 push 의 표본 시각). */
    frames: function (n, nowMs, dtMs) {
      var out = [];
      var V3 = camera.position.constructor;
      var dt = (dtMs || 1000 / 60) / 1000;
      app.vnow = nowMs;
      for (var k = 0; k < (n | 0); k++) {
        var t = nowMs + k * dt * 1000;
        stepFrame(dt, t);
        var d = new V3();
        camera.getWorldDirection(d);
        var r0 = app.robots[app.eye >= 0 ? app.eye : app.selected];
        out.push({
          t: +t.toFixed(2),
          x: +camera.position.x.toFixed(4),
          y: +camera.position.y.toFixed(4),
          z: +camera.position.z.toFixed(4),
          yaw: +Math.atan2(d.x, -d.z).toFixed(6),
          face: r0 ? +r0.face.toFixed(6) : null
        });
      }
      return out;
    },
    /** 가슴 LED 프레임 표가 화면에 도착했는가(검사용). */
    chestTable: function () {
      var t = window.__CHEST__;
      return t && t.states ? { w: t.w, h: t.h, frames: t.frames, states: t.states.length, fps0: t.states[0].fps } : null;
    },
    /** 로봇 한 마리의 가슴 LED 캔버스에 실제로 켜진 점 수(검사용). */
    chestDots: function (i) {
      var r = app.robots[i | 0];
      if (!r || !r.chestCanvas) return null;
      var g = r.chestCanvas.getContext('2d');
      var d = g.getImageData(0, 0, r.chestCanvas.width, r.chestCanvas.height).data;
      var lit = 0, best = 0, sum = 0;
      for (var k = 0; k + 3 < d.length; k += 4) {
        var v = (d[k] + d[k + 1] + d[k + 2]) / 3;
        // 배경(어두운 패널 #16131f)보다 밝으면 켜진 점으로 본다.
        if (v > 90 && d[k + 3] > 40) { lit++; if (v > best) best = v; sum += v; }
      }
      return { lit: lit, of: r.chestCanvas.width * r.chestCanvas.height, brightest: Math.round(best),
        mean: lit ? Math.round(sum / lit) : 0, state: (r.data && r.data.chest && r.data.chest.id),
        hasTable: !!(window.__CHEST__ && window.__CHEST__.states) };
    },
    world: function () { return app.world; },
    rigs: function () {
      return app.robots.map(function (r) {
        return r ? { x: r.group.position.x, y: r.group.position.y, z: r.group.position.z,
          face: r.face, vis: r.group.visible, name: r.data && r.data.name,
          home: !!(r.data && r.data.atHome), ride: r.data && r.data.ride } : null;
      });
    },
    cam: function () { return { tx: app.cam.tx, tz: app.cam.tz, ty: app.cam.ty, az: app.cam.az, el: app.cam.el, dist: app.cam.dist, goal: app.camGoal ? true : false }; },
    karts: function () {
      // 운전석에 올라탄 카트 — 차체 정면(+X)과 진행 방향이 맞는지 검사한다.
      return app.robots.map(function (r) {
        if (!r || !r.kart || !r.kart.visible) return null;
        var v = new T.Vector3(1, 0, 0).applyQuaternion(r.kart.quaternion);
        return {
          id: r.data && r.data.id,
          name: r.data && r.data.name,
          x: r.kart.position.x, z: r.kart.position.z,
          fx: v.x, fz: v.z, ry: r.kart.rotation.y,
          riderY: r.group.position.y, kartY: r.kart.position.y
        };
      }).filter(Boolean);
    },
    lod: function () {
      var far = 0, near = 0;
      app.robots.forEach(function (r) {
        if (!r) return;
        if (r.proxy && r.proxy.visible) far++;
        else if (r.group.visible) near++;
      });
      return { far: far, near: near, lodFar: +lodFarNow().toFixed(1) };
    },
    /** v5.7.1 — 로봇 한 마리의 성능 상태(검사용): 이름표 예약/그리기, 프리록시, 리그 갱신 횟수. */
    robot: function (i) {
      var r = app.robots[i | 0];
      if (!r) return null;
      return {
        labelKey: r.labelKey, wantLabelKey: r.wantLabelKey, labelAt: r.labelAt || 0,
        labelVisible: !!(r.label && r.label.visible), proxyOn: !!r.proxyOn,
        proxyVisible: !!(r.proxy && r.proxy.visible), groupVisible: r.group.visible,
        rigFrames: r.rigFrames || 0, chestFrame: r.chestFrame,
        x: +r.group.position.x.toFixed(2), z: +r.group.position.z.toFixed(2),
        face: +r.face.toFixed(3), rigAcc: +(r.rigAcc || 0).toFixed(3), chestGap: r.chestGap
      };
    },
    /** v5.7.1 — 성능 설정 상태(검사용): DPR 단계·그림자 상태·LOD 거리. */
    perf: function () {
      return {
        dpr: +renderer.getPixelRatio().toFixed(3),
        dprCap: +DPR_CAP.toFixed(3), dprLevels: DPR_LEVELS.map(function (v) { return +v.toFixed(3); }),
        dprLevel: dprLocked >= 0 ? dprLocked : dprLevel, dprLocked: dprLocked,
        dprEma: +dprEma.toFixed(1),
        shadowNight: shadowNight, shadowEnabled: renderer.shadowMap.enabled,
        shadowAge: shadowAge, lodFar: +lodFarNow().toFixed(1)
      };
    },
    /** 검사용 — DPR 단계를 고정한다(값 < 0 이면 자동으로 되돌림). */
    dprLock: function (level) {
      dprLocked = (level === undefined || level === null || level < 0) ? -1 : Math.min(DPR_LEVELS.length - 1, level | 0);
      if (dprLocked >= 0) { dprLevel = dprLocked; applyDprLevel(); }
      return dprLocked;
    },
    parked: function () {
      return app.parked.map(function (c) {
        var v = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion);
        return { x: c.position.x, z: c.position.z, fx: v.x, fz: v.z, ry: c.rotation.y };
      });
    },
    project: function (x, y, z) {
      var v = new T.Vector3(x, y, z).project(camera);
      return [(v.x * 0.5 + 0.5) * canvas.clientWidth, (-v.y * 0.5 + 0.5) * canvas.clientHeight];
    },
    /** 롤러코스터 열차가 레일 경사를 따라 가는가 — 차체 정면(+)와 접선 사이 각(도). */
    coaster: function () {
      var out = [];
      var list = (RIDES.coaster && RIDES.coaster.cars) || [];
      list.forEach(function (car, k) {
        var t = car.userData.t === undefined
          ? ((coasterProgress(app.clock) - k * 0.012) % 1 + 1) % 1
          : car.userData.t;
        var tan = RIDES.coaster.curve.getTangent(t);
        var fwd = new T.Vector3(0, 0, 1).applyQuaternion(car.quaternion);
        var dot = fwd.dot(tan);
        var ang = Math.acos(clamp(dot, -1, 1)) * 180 / Math.PI;
        out.push({
          car: k,
          t: +t.toFixed(4),
          yawDeg: +(car.rotation.y * 180 / Math.PI).toFixed(1),
          pitchDeg: +(-car.rotation.x * 180 / Math.PI).toFixed(1),
          tangentPitchDeg: +(Math.asin(clamp(tan.y, -1, 1)) * 180 / Math.PI).toFixed(1),
          angleToRailDeg: +ang.toFixed(2),
          pos: [+car.position.x.toFixed(2), +car.position.y.toFixed(2), +car.position.z.toFixed(2)]
        });
      });
      return out;
    },
    /** 시계를 옮겨 그 순간의 열차 자세를 본다(헤드리스 검사용). */
    coasterAt: function (clock) {
      app.clock = app.rideClock = clock;
      animateRides(0.016);
      return this.coaster();
    },
    /** 시상식 상태 — 포디움이 보이고 왕관·꽃가루가 켜졌는가. */
    ceremony: function () {
      return {
        active: CER.active, t: +CER.t.toFixed(2), duration: CER.duration,
        winner: CER.winner, podiumVisible: !!(PODIUM.g && PODIUM.g.visible),
        crownVisible: !!(PODIUM.crown && PODIUM.crown.visible),
        rainVisible: !!(PODIUM.rain && PODIUM.rain.pts.visible),
        burstVisible: !!(PODIUM.burst && PODIUM.burst.pts.visible),
        podiumY: PODIUM.g ? +PODIUM.g.position.y.toFixed(2) : null,
        cam: { tx: +app.cam.tx.toFixed(1), tz: +app.cam.tz.toFixed(1), az: +app.cam.az.toFixed(2), dist: +app.cam.dist.toFixed(1) }
      };
    },
    /** 다음 프레임에 시상식을 바로 띄워 본다(헤드리스 렌더용 — 앱 동작에는 안 쓴다). */
    ceremonyDemo: function (json) {
      var c = typeof json === 'string' ? JSON.parse(json) : json;
      startCeremony(c);
      return this.ceremony();
    },
    carCheck: function (clock) {
      // 서킷 위 차체(+x 정면)와 길의 진행 방향이 이루는 각 — 차가 옆으로 가면 90° 가 된다.
      app.clock = app.rideClock = clock;
      animateRides(0.016);
      var out = [];
      var n = CIRCUIT_PTS.length;
      app.parked.forEach(function (c) {
        // 차와 가장 가까운 표본을 찾고, 그 구간 안에서의 거리 비율로 **정확한 진행 방향**을 잡는다.
        var best = 0, bd = 1e9;
        for (var i = 0; i < n; i++) {
          var ddx = CIRCUIT_PTS[i][0] - c.position.x, ddz = CIRCUIT_PTS[i][1] - c.position.z;
          var d = ddx * ddx + ddz * ddz;
          if (d < bd) { bd = d; best = i; }
        }
        var a0 = CIRCUIT_PTS[best], b0 = CIRCUIT_PTS[(best + 1) % n];
        var segx = b0[0] - a0[0], segz = b0[1] - a0[1];
        var segL = Math.hypot(segx, segz) || 1;
        var t = clamp(((c.position.x - a0[0]) * segx + (c.position.z - a0[1]) * segz) / (segL * segL), 0, 1);
        var arc = (CIRCUIT_LEN[best] + segL * t) / CIRCUIT_TOTAL;
        var dir = circuitDir(arc);
        var tx = dir[0], tz = dir[1];
        var v = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion);
        var dot = v.x * tx + v.z * tz;
        out.push({ x: +c.position.x.toFixed(2), z: +c.position.z.toFixed(2),
          errDeg: +(Math.acos(clamp(dot, -1, 1)) * 180 / Math.PI).toFixed(2) });
      });
      return out;
    },
    /** 바이킹 진자 — 시계를 옮겨 각도·각속도를 잰다(검사용). */
    vikingAt: function (clock) {
      app.clock = app.rideClock = clock;
      animateRides(0.016);
      return { angle: +RIDES.viking.angle.toFixed(4), omega: +RIDES.viking.omega.toFixed(4) };
    },
    /** 롤러코스터 운행표 — 그 시각의 진행도(t)와 초당 진행도(정차면 0). */
    coasterPath: function (clock) {
      var t0 = coasterProgress(clock), t1 = coasterProgress(clock + 0.05);
      app.clock = app.rideClock = clock;
      animateRides(0.016);
      var car = RIDES.coaster.cars[0];
      return {
        t: +t0.toFixed(5), speedPerSec: +((t1 - t0) / 0.05).toFixed(5),
        dwell: COASTER_DWELL, lap: COASTER_LAP, cycle: COASTER_CYCLE,
        carY: car ? +car.position.y.toFixed(3) : null
      };
    },
    /** 카트 조향 — 운전 중인 로봇의 조향각·앞바퀴 방향·좌우 팔 각(검사용). */
    steering: function () {
      return app.robots.map(function (r) {
        if (!r || !r.kart || !r.kart.visible) return null;
        var u = r.kart.userData || {};
        var wheelDeg = null, rimDeg = null, hubYawDeg = null;
        if (u.frontWheels && u.frontWheels[0]) {
          var q = u.frontWheels[0].getWorldQuaternion(new T.Quaternion());
          var v = new T.Vector3(1, 0, 0).applyQuaternion(q);
          wheelDeg = +(Math.atan2(-v.z, v.x) * 180 / Math.PI).toFixed(2);
          hubYawDeg = +(u.frontWheels[0].rotation.y * 180 / Math.PI).toFixed(2);
        }
        if (u.rim) rimDeg = +(u.rim.rotation.z * 180 / Math.PI).toFixed(1);
        return {
          id: r.data && r.data.id, name: r.data && r.data.name,
          steer: r.steer === undefined ? null : +r.steer.toFixed(3),
          wheelDeg: wheelDeg, hubYawDeg: hubYawDeg, rimDeg: rimDeg,
          kartYaw: +(r.kart.rotation.y * 180 / Math.PI).toFixed(2),
          armX: r.arms ? r.arms.map(function (a) { return +a.rotation.x.toFixed(3); }) : null,
          armZ: r.arms ? r.arms.map(function (a) { return +a.rotation.z.toFixed(3); }) : null
        };
      }).filter(Boolean);
    },
    setCam: function (o) {
      if (o.tx !== undefined) app.cam.tx = o.tx;
      if (o.tz !== undefined) app.cam.tz = o.tz;
      if (o.dist !== undefined) app.cam.dist = o.dist;
      if (o.el !== undefined) app.cam.el = o.el;
      if (o.az !== undefined) app.cam.az = o.az;
      app.eye = -1; app.interior = -1;
      updateCamera(0.016);
      return app.cam;
    },
    pan: function (dx, dy) { panCamera(dx, dy); updateCamera(0.016); },
    twist: function (da) { app.cam.az += da; updateCamera(0.016); },
    pinch: function (scale) { app.cam.dist = clamp(app.cam.dist / scale, 2.0, MAX_DIST); updateCamera(0.016); },
    /** v5.8.0 — 지금 카메라 시선(검사용). 1인칭 드래그 반전·3인칭 오빗 확인에 쓴다. */
    view: function () {
      var d = new T.Vector3(); camera.getWorldDirection(d);
      return { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3),
        dx: +d.x.toFixed(4), dy: +d.y.toFixed(4), dz: +d.z.toFixed(4),
        yaw: +Math.atan2(d.x, -d.z).toFixed(4), pitch: +Math.asin(clamp(d.y, -1, 1)).toFixed(4) };
    },
    /** v5.8.0 — 로봇 1인칭(눈) 시선 상태(검사용). */
    eyeLook: function () { return { yaw: +app.eyeLookYaw.toFixed(4), pitch: +app.eyePitch.toFixed(4), eye: app.eye }; },
    stats: function () {
      // 한 프레임을 그린 직후의 그리기 호출·삼각형 수(헤드리스 검사용)
      renderer.render(scene, camera);
      var i = renderer.info.render;
      return { calls: i.calls, tris: i.triangles, geos: renderer.info.memory.geometries, texs: renderer.info.memory.textures };
    }
  };

  // v5.8.0 — 그림자 감사(검사용): 로봇 250마리·차량·열차·로켓·곤돌라에 castShadow 가 남아 있지 않고
  //  공유 blobShadow(한 벌의 지오메트리·재질)가 붙어 있는지 센다.
  window.__shadowAudit = function () {
    function audit(root) {
      var cast = 0, blob = 0, meshes = 0, mats = {}, geos = {};
      if (!root) return { cast: 0, blob: 0, meshes: 0, mats: 0, geos: 0 };
      root.traverse(function (m) {
        if (!m.isMesh) return;
        meshes++;
        if (m.castShadow) cast++;
        if (m.userData && m.userData.blob) {
          blob++; mats[m.material.uuid] = 1; geos[m.geometry.uuid] = 1;
        }
      });
      return { cast: cast, blob: blob, meshes: meshes, mats: Object.keys(mats).length, geos: Object.keys(geos).length };
    }
    var out = { robots: 0, robotCast: 0, robotBlob: 0, blobMats: {}, blobGeos: {}, vehicles: {} };
    var rm = {}, rg = {};
    app.robots.forEach(function (r) {
      if (!r) return;
      var a = audit(r.group);
      out.robots++; out.robotCast += a.cast; if (a.blob > 0) out.robotBlob++;
      if (r.shadow) { rm[r.shadow.material.uuid] = 1; rg[r.shadow.geometry.uuid] = 1; }
    });
    out.blobMats.robots = Object.keys(rm).length; out.blobGeos.robots = Object.keys(rg).length;
    function veh(name, list) {
      var cast = 0, blob = 0, mats = {}, geos = {}, n = 0;
      (list || []).forEach(function (g) {
        if (!g) return;
        var a = audit(g);
        n++; cast += a.cast; blob += a.blob;
        g.traverse(function (m) { if (m.isMesh && m.userData && m.userData.blob) { mats[m.material.uuid] = 1; geos[m.geometry.uuid] = 1; } });
      });
      out.vehicles[name] = { n: n, cast: cast, blob: blob, mats: Object.keys(mats).length, geos: Object.keys(geos).length };
    }
    veh('buses', (window.MV && MV.buses) ? MV.buses.map(function (b) { return b.g; }) : []);
    veh('gondola', window.MV && MV.rocketGondola);
    veh('rocket', window.MV && MV.rocketParts ? [MV.rocketParts.booster()] : []);
    veh('karts', app.robots.map(function (r) { return r && r.kart && r.kart.visible ? r.kart : null; }).filter(Boolean));
    veh('trains', (window.MV && MV.loop && MV.loop.vehicleGroups) ? MV.loop.vehicleGroups() : []);
    // v5.9.7 — ✈️ 움직이는 여객기 2대(하늘공항 이착륙·선회) — 그림자 캐스트 0 + 공유 blob
    veh('planes', (window.MV && MV.airportPlanes) ? MV.airportPlanes.map(function (p) { return p.g; }) : []);
    return out;
  };

  // v5.8.0 — 검사용: 세계 시각을 원하는 순간으로 고정한다(로켓 발사·착륙 화면 검증용, 앱 동작에는 안 쓴다).
  window.__freezeWorld = function (patch) {
    if (!app.world) return null;
    var base = JSON.parse(JSON.stringify(app.world));
    if (patch) for (var k in patch) base[k] = patch[k];
    var orig = window.__origPush || (window.__origPush = window.PetApp.push);
    window.PetApp.push = function () { return orig(JSON.stringify(base)); };
    return orig(JSON.stringify(base));
  };

  // 디버그(헤드리스 검사용) — 앱 동작에는 쓰지 않는다.
  window.__peek = function () {
    return {
      interior: app.interior, seats: app.interiorSeats,
      robot0: app.robots[0] ? {
        vis: app.robots[0].group.visible,
        pos: app.robots[0].group.position.toArray(),
        parentVis: app.robots[0].group.parent ? app.robots[0].group.parent.visible : null,
        hidden: app.hidden ? app.hidden.length : -1
      } : null,
      cam: camera.position.toArray()
    };
  };

  // 로봇 그룹에 petIndex 를 붙인다(레이캐스트에서 찾기).
  var origMake = makeRobot;
  makeRobot = function (p, i) {
    var r = origMake(p, i);
    if (r && r.group) r.group.userData.petIndex = i;
    return r;
  };

  // 디버그 — 지금 떠 있는 감정 기호 수(헤드리스 검사용).
  window.__fx = function () { return { live: effects.length }; };

  // 첫 화면도 PetApp.home() 과 같은 시점 — v4.0.0 은 여기만 200m 로 더 멀리 두어서
  // 시작하자마자 로봇이 4~5px 로 보였다(가슴 LED·감정 기호가 "사라졌다"는 제보의 절반).
  app.cam.az = -0.35;
  app.cam.el = 0.60;
  app.cam.dist = 70;
  app.cam.tx = 22;
  app.cam.tz = 2;
  updateCamera(0.016);
  // 화면이 준비됐다고 알린다 — Java 가 마지막 스냅샷을 다시 밀어 준다.
  // ------------------------------------------------------------ 상점 진열장
  function won(n) {
    var v = Math.round(n || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원';
  }
  function showGoods(idx) {
    var el = document.getElementById('goods');
    if (!el) {
      el = document.createElement('div');
      el.id = 'goods';
      el.className = 'panel';
      document.body.appendChild(el);
    }
    var sh = (app.world && app.world.shops && app.world.shops[idx]) || null;
    var name = sh ? sh.name : (SHOP_NAMES[idx] || '상점');
    var kinds = { gear: '달리기 장비', build: '집 짓기', furniture: '집 안 가구', food: '먹을거리', cafe: '카페 · 디저트', charge: '배터리 충전' };
    var head = kinds[sh ? sh.kind : ''] || '상점';
    var list = (sh && sh.goods) || [];
    var rows = list.map(function (g) {
      return '<li><span class="n">' + g.name + '</span><span class="e">' + g.effect + '</span><span class="p">' + won(g.price) + '</span></li>';
    }).join('');
    el.innerHTML = '<div class="hd"><div><b>' + name + '</b><i>' + head + (sh && sh.open === false ? ' · 지금은 문 닫음' : '') + '</i></div>' +
      '<button id="goodsX">닫기</button></div>' +
      (sh && sh.last ? '<div class="last">최근 거래 · ' + sh.last + '</div>' : '') +
      (rows ? '<ul>' + rows + '</ul>' : '<div class="empty">아직 진열한 물건이 없어요</div>') +
      '<div class="tip">로봇들이 실제로 사는 값이에요 · ' + list.length + '가지</div>';
    el.hidden = false;
    var x = document.getElementById('goodsX');
    if (x) x.onclick = function () { el.hidden = true; };
    bridge('goods', idx);
    return list.length;
  }
  window.__showGoods = showGoods;
  window.__goodsOpen = function () { var e = document.getElementById('goods'); return !!(e && !e.hidden); };

  // v5.9.20 — 🌐 웹 멀티(multi.js)가 쓰는 최소 연결부 — 화면 투영 · 지면/다리 높이 · 카메라 시점 · 로봇 손잡이.
  var stageV = new T.Vector3();
  window.PetStage = {
    /** 월드 좌표 → 화면 CSS px([x, y]) 또는 카메라 뒤면 null */
    project: function (x, y, z) {
      stageV.set(x, y, z).project(camera);
      if (stageV.z < -1 || stageV.z > 1) return null;
      var rect = canvas.getBoundingClientRect();
      return [(stageV.x * 0.5 + 0.5) * rect.width + rect.left, (-stageV.y * 0.5 + 0.5) * rect.height + rect.top];
    },
    /** 발밑 높이 — 마을 땅(외곽 언덕 포함)과 한옥 아치 다리 위를 그대로 쓴다. */
    groundY: function (x, z, sky) {
      var g = window.RustPet && window.RustPet.ground, f = g && g.ready() ? Math.max(0, g.floor(!!sky, x, z)) : (sky ? 0.7 : 0);
      if (sky) return MV.rocket.HAB[1] + f;       // 🛸 우주 마을은 땅과 겹치는 자리라 층을 따로 센다
      return MV.walkBase(x, z) + f;
    },
    /** 언덕 높이만(우주 마당처럼 언덕이 아닌 발밑은 0) — 카메라 목표 높이 보정용. */
    ridgeHeight: function (x, z) { return MV.ridgeHeight ? MV.ridgeHeight(x, z) : 0; },
    robotPos: function (i) {
      var r = app.robots[i | 0];
      if (!r || !r.group) return null;
      return { x: r.cur.x, y: r.cur.y, z: r.cur.z, face: r.face };
    },
    robotGroup: function (i) { var r = app.robots[i | 0]; return r ? r.group : null; },
    robotSay: function (i, text, ms) { var r = app.robots[i | 0]; if (r && r.say) { r.say(text, ms); return true; } return false; },
    robotBubble: function (i) { var r = app.robots[i | 0]; return !!(r && r.bubble && r.bubble.visible); },
    petInfo: function (i) {
      var p = app.pets[i | 0];
      return p ? { id: p.id, name: p.name, houseName: p.houseName || '', state: p.state ? p.state.name : '', atHome: !!p.atHome, ride: p.ride || null } : null;
    },
    pets: function () { return app.pets; },
    /** (x,z) 위에 분수·건물 같은 큰 것이 없어 새 로봇을 세울 수 있는 빈 땅인가 — 정적 마을(MV.root)만 본다. */
    spotFree: function (x, z) {
      var gy = 0;
      if (MV.ridgeHeight) gy = Math.max(gy, MV.ridgeHeight(x, z));
      if (MV.hanok && MV.hanok.bridgeY) gy = Math.max(gy, MV.hanok.bridgeY(x, z));
      if (!MV.root) return true;
      var rc = new T.Raycaster(new T.Vector3(x, gy + 4.0, z), new T.Vector3(0, -1, 0), 0, 4.8);
      var hits = rc.intersectObject(MV.root, true);
      for (var i = 0; i < hits.length; i++) {
        if (!hits[i].object.visible) continue;
        if (hits[i].point.y - gy > 0.8) return false;
      }
      return true;
    },
    camGet: function () { return { az: app.cam.az, el: app.cam.el, dist: app.cam.dist, tx: app.cam.tx, tz: app.cam.tz, ty: app.cam.ty }; },
    camSet: function (o) {
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) app.cam[k] = o[k];
      app.camGoal = null;
    },
    selected: function () { return app.selected | 0; },
    actorRoot: MV.actors,
    version: '5.14.0'
  };

  setTimeout(function () { bridge('ready'); }, 0);
  requestAnimationFrame(frame);
})();
