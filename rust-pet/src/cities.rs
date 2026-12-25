// Shared coordinates with mirae.js. Children are dependants, outside the adult
// wallet and actor index space, so old IDs never change.
#[derive(Clone,Copy,Default)]
pub struct Family {
    pub visits:u8,
    pub born:f32,
    pub reaction:u8,
    pub mix:[f32;6],
}
fn city_resident(i:usize)->bool { (44..56).contains(&i) || i>=100 }
type Point=(f32,f32);
// Stops follow gaps between front doors on the park walk in mirae.js.
const STOP_ANGLES:[f32;4]=[1.,3.,6.,9.];
#[derive(Clone,Copy,Default,PartialEq,Debug)]
enum Outing { #[default] Decide, Walk, Charge, Shop, Play, Social, Home, Park }
#[derive(Clone,Copy,Default)]
struct Choice {
    goal:Outing,
    point:Point,
    until:f32,
    arrived:bool,
    park_leg:u8,
}
fn walk_lane(i:usize)->f32 { (i%10) as f32*0.22-0.99 }

// ---------------------------------------------------------------- v5.5.0 무상교통 · 차고지 · 버스 기사
/// 해솔·미래 다리 왕복 버스 4대의 전담 기사 — 해솔 2명(56·57) · 미래시 2명(112·113).
pub const BUS_DRIVERS: [usize; 4] = [56, 57, 112, 113];
/// 버스 4대 이름 — 0·2는 해솔 차고지, 1·3은 미래 차고지. 0·1은 큰다리(z=-110), 2·3은 작은다리(z=-50).
pub fn bus_name(k: usize) -> &'static str {
    ["해솔 1호 · 큰다리", "미래 1호 · 큰다리", "해솔 2호 · 작은다리", "미래 2호 · 작은다리"][k.min(3)]
}
/// 버스 차고지 기준점 — mirae.js 의 해솔·미래 버스 차고지와 같은 좌표.
pub const HAESOL_DEPOT: Point = (206.0, -128.0);
pub const MIRAE_DEPOT: Point = (516.0, -128.0);
/// 버스별 야간 주차 베이 — 같은 도시 차고지의 두 칸(mirae.js DEPOT_SLOTS 와 1:1).
pub fn depot_slot(k: usize) -> Point {
    match k { 0 => (206.0, -128.0), 2 => (206.0, -131.4), 1 => (516.0, -128.0), _ => (516.0, -131.4) }
}
/// 다리 좌표 — mirae.js 의 bridges() 와 같다(해솔 끝 240 · 미래 끝 500, 큰다리 z=-110 · 작은다리 z=-50).
const BRIDGE_X0: f32 = 240.0;
const BRIDGE_X1: f32 = 500.0;
fn bridge_deck(x: f32, high: bool) -> f32 {
    let u = ((x - 240.0).min(500.0 - x) - 15.0) / 60.0;
    let u = u.clamp(0.0, 1.0);
    let base = if high { 2.8 } else { 0.74 };
    base + (9.0 - base) * u * u * (3.0 - 2.0 * u)
}
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BusPose {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub yaw: f32,
    /// 운행 시간(06:00~22:30) — 기사가 타고 있다.
    pub service: bool,
    /// 차고지에 주차 중.
    pub parked: bool,
}
/// 버스 한 대의 지금 자리 — 06:00 출차 → 06:06~21:30 매시 왕복 → 22:00 차고지 입고 → 밤에는 차고지 대기.
pub fn bus_pose(k: usize, clock: f32) -> BusPose {
    let k = k.min(3);
    let high = k < 2;
    let zb = if high { -110.0 } else { -50.0 };
    let p = k % 2;
    let t = clock.rem_euclid(7200.0);
    let h = (t / 300.0).floor() as usize;
    let u = t - h as f32 * 300.0;
    let east = (h + p) % 2 == 0;
    let z = zb + if east { 1.7 } else { -1.7 };
    let yaw = if east { 0.0 } else { std::f32::consts::PI };
    let (dx, dz) = depot_slot(k);
    if h <= 15 {
        if h == 0 && u < 30.0 {
            // 아침 출차 — 차고지에서 다리 입구로.
            let sx = if east { BRIDGE_X0 } else { BRIDGE_X1 };
            let f = (u / 30.0).clamp(0.0, 1.0);
            let s = f * f * (3.0 - 2.0 * f);
            return BusPose {
                x: dx + (sx - dx) * s,
                y: 0.2 + (bridge_deck(sx, high) - 0.2) * s,
                z: dz + (z - dz) * s,
                yaw,
                service: true,
                parked: false,
            };
        }
        if u < 30.0 {
            let x = if east { BRIDGE_X0 } else { BRIDGE_X1 };
            BusPose { x, y: bridge_deck(x, high), z, yaw, service: true, parked: false }
        } else if u < 150.0 {
            let f = (u - 30.0) / 120.0;
            let x = BRIDGE_X0 + (BRIDGE_X1 - BRIDGE_X0) * if east { f } else { 1.0 - f };
            BusPose { x, y: bridge_deck(x, high), z, yaw, service: true, parked: false }
        } else {
            let x = if east { BRIDGE_X1 } else { BRIDGE_X0 };
            BusPose { x, y: bridge_deck(x, high), z, yaw, service: true, parked: false }
        }
    } else if h == 16 {
        // 22:00~22:30 차고지 입고.
        let z15 = zb + if p == 1 { 1.7 } else { -1.7 };
        let home_x = if p == 0 { BRIDGE_X0 } else { BRIDGE_X1 };
        let yaw15 = if p == 1 { 0.0 } else { std::f32::consts::PI };
        if u < 30.0 {
            BusPose { x: home_x, y: bridge_deck(home_x, high), z: z15, yaw: yaw15, service: true, parked: false }
        } else if u < 150.0 {
            let f = (u - 30.0) / 120.0;
            let s = f * f * (3.0 - 2.0 * f);
            BusPose {
                x: home_x + (dx - home_x) * s,
                y: bridge_deck(home_x, high) * (1.0 - s) + 0.2 * s,
                z: z15 + (dz - z15) * s,
                yaw: yaw15,
                service: true,
                parked: false,
            }
        } else {
            BusPose { x: dx, y: 0.2, z: dz, yaw: 0.0, service: false, parked: true }
        }
    } else {
        BusPose { x: dx, y: 0.2, z: dz, yaw: 0.0, service: false, parked: true }
    }
}
pub fn is_bus_driver(i: usize) -> bool { BUS_DRIVERS.contains(&i) }
pub fn driver_bus_of(i: usize) -> Option<usize> { BUS_DRIVERS.iter().position(|&d| d == i) }
impl World {
    /// 이 로봇이 지금 버스를 몰고 있는가.
    pub fn driving_bus(&self, i: usize) -> bool {
        driver_bus_of(i).map(|k| bus_pose(k, self.clock).service).unwrap_or(false)
    }
}

impl World {
    fn choose_outing(&mut self,i:usize)->Choice {
        let p=&self.pets[i];
        let (cx,cz)=crate::east::center(crate::east::district(i-33));
        let r=self.rng.f32();
        let wants_savings=p.wallet.money < econ::RESERVE+p.wallet.next_gear_cost().unwrap_or(0);
        let games=0.09+0.27*econ::race_urge(p.key)+0.08*p.skill+if wants_savings {0.15}else{0.};
        let social=0.12+0.19*econ::cafe_urge(p.key);
        let shop=0.04+0.075*econ::shop_urge(p.key);
        let goal=if p.stay_until>self.clock || p.energy<0.14 || (self.night() && self.rng.f32()<0.15*econ::home_urge(p.key)) {
            Outing::Home
        } else if p.energy<0.43 {
            Outing::Charge
        } else if solo_mood(dominant(&p.mood)) && r<0.45 {
            Outing::Home
        } else if p.energy>0.56 && self.rng.f32()<0.14 {
            return Choice {goal:Outing::Park, point:(cx+walk_lane(i),cz+(-110.-cz).signum()*18.5), ..Choice::default()};
        } else if r<games && self.clock>=p.job_ready {
            Outing::Play
        } else if r<games+social {
            Outing::Social
        } else if r<games+social+shop && self.clock>=p.shop_ready && p.wallet.money>econ::RESERVE+10000 {
            Outing::Shop
        } else {Outing::Walk};
        let index=match goal {Outing::Charge=>0,Outing::Shop=>1,Outing::Play=>2,_=>3};
        let mut a=STOP_ANGLES[index]*std::f32::consts::TAU/10.+self.rng.range(-0.087,0.087);
        if goal==Outing::Walk { a=self.rng.range(0.,std::f32::consts::TAU); }
        if goal==Outing::Social {
            // Visit a friend staying in this park, or meet someone at the communal table.
            let mut best=0.2;
            for other in i/10*10..i/10*10+10 {
                if i==other || !city_resident(other) {continue;}
                let friend=&self.pets[other];
                let (x,z)=(friend.pos[0]-cx,friend.pos[2]-cz);
                if !friend.at_home && x.hypot(z)<20. && p.affinity[other]>best {
                    best=p.affinity[other];a=x.atan2(z)+0.045;
                }
            }
        }
        let radius=self.rng.range(17.9,18.88);
        let point=if goal==Outing::Home {(p.home_x,p.home_z)}else{(cx+radius*a.sin(),cz+radius*a.cos())};
        Choice {goal,point,..Choice::default()}
    }

    fn local_life(&mut self,i:usize,dt:f32){
        if self.talking(i) {return;}
        let now=self.clock;

        if self.pets[i].at_home {
            let p=&mut self.pets[i];
            p.energy=(p.energy+dt*0.012).min(1.);
            if now<p.stay_until || p.energy<0.83 {return;}
            p.at_home=false;
            self.choices[i]=Choice::default();
        }
        // A reload outside the neighbourhood resumes the walk back to the gate.
        let (hx,hz)=crate::east::center(crate::east::district(i-33));
        if self.choices[i].goal==Outing::Decide && (self.pets[i].pos[2]-hz).abs()>26. {
            self.choices[i]=Choice{goal:Outing::Park,park_leg:3,point:(hx+walk_lane(i),-110.+(hz+110.).signum()*15.),..Choice::default()};
        }
        if self.choices[i].park_leg>0 {
            self.park_walk(i,dt,hx,hz);
            return;
        }
        let c=self.choices[i];
        if c.arrived {
            if now<c.until {return;}
            if c.goal==Outing::Play { self.finish_signal_game(i); }
            self.choices[i]=Choice::default();
            return;
        }
        if c.goal==Outing::Decide {
            self.choices[i]=self.choose_outing(i);
        }
        let c=self.choices[i];
        let (cx,cz)=crate::east::center(crate::east::district(i-33));
        let p=&mut self.pets[i];
        let (x,z)=(p.pos[0],p.pos[2]);
        let speed=DESIGNS[i].speed.clamp(0.8,1.8);
        // Walk the shorter arc, never take a straight shortcut through a house.
        let a=(x-cx).atan2(z-cz);
        let radius=(x-cx).hypot(z-cz);
        let dest=(c.point.0-cx,c.point.1-cz);
        let delta=(dest.0.atan2(dest.1)-a+std::f32::consts::PI).rem_euclid(std::f32::consts::TAU)-std::f32::consts::PI;
        let step=speed*dt;
        let new_a=a+delta.clamp(-step/18.5,step/18.5);
        let new_r=radius+(dest.0.hypot(dest.1)-radius).clamp(-step,step);
        let (nx,nz)=(cx+new_r*new_a.sin(),cz+new_r*new_a.cos());
        p.pos=[nx,0.,nz];
        p.target=[c.point.0,0.,c.point.1];
        p.yaw=(nx-x).atan2(nz-z);
        p.vel=[(nx-x)/dt,0.,(nz-z)/dt];
        p.energy=(p.energy-dt*0.00085).max(0.);
        p.hint=match c.goal {
            Outing::Park=>"중앙공원에 가는 중",
            Outing::Home=>"집으로 돌아가는 중",Outing::Charge=>"충전 쉼터로 이동 중",
            Outing::Play=>"신호 게임을 하러 가요",Outing::Social=>"친구를 만나러 가요",
            Outing::Shop=>"생활 상점을 구경하러 가요",_=>"공원 산책 중"
        }.into();
        if (nx-c.point.0).hypot(nz-c.point.1)>0.68 {return;}
        p.vel=[0.;3];
        let stop=&mut self.choices[i];
        if c.goal==Outing::Park {
            stop.park_leg=1;
            stop.point=(cx+walk_lane(i),-110.+(cz+110.).signum()*15.);
            return;
        }
        stop.arrived=true;
        stop.until=now+self.rng.range(2.,6.);
        match c.goal {
            Outing::Home=>{
                p.at_home=true;p.home_since=now;p.stay_until=p.stay_until.max(now+40.);
                p.hint="집에서 쉬고 있어요".into();
            }
            Outing::Charge=>{
                p.energy=(p.energy+0.56).min(1.);p.hint="충전 쉼터에서 쉬는 중".into();
            }
            Outing::Social=>p.hint="친구와 인사하는 중".into(),
            Outing::Play=>{p.hint="신호 기억 게임 중".into();stop.until=now+7.;}
            Outing::Shop=>{
                let reserve=econ::RESERVE;
                let item=econ::plan_snack(&p.wallet,p.energy)
                    .or_else(|| if self.rng.f32()<0.045 {econ::plan_purchase(&p.wallet,reserve)}
                              else {econ::plan_drink(&p.wallet,i)});
                if let Some(item)=item.filter(|v|p.wallet.money-v.price()>=reserve){
                    let before=p.wallet.money;
                    p.errand=Some(item);
                    self.finish_shopping(i);
                    self.local_sales+=before-self.pets[i].wallet.money;
                    self.pets[i].shop_ready=now+420.;
                }else{p.hint="생활 상점을 구경했어요".into();}
            }
            _=>p.hint="산책로에서 풍경을 보는 중".into()
        }
        // v5.5.0 — 친구를 만나 인사하면 교류 마일리지(스탬프 '교류').
        if c.goal==Outing::Social {
            self.add_mileage(i, econ::MILEAGE_SOCIAL);
            self.stamp_bit(i, 4);
        }
    }

    // No entry fee or loss. Completion improves skill, successful recall can
    // earn a prize from the existing shared fund without creating new cash.
    // Neighbourhood gate -> path beside the lawn -> bench -> gate.
    fn park_walk(&mut self, i:usize, dt:f32, x:f32, z:f32) {
        let c=&mut self.choices[i];
        let p=&mut self.pets[i];
        if self.clock<c.until { return; }
        let side=(z+110.).signum();
        let dx=c.point.0-p.pos[0];
        let dz=c.point.1-p.pos[2];
        let dist=dx.hypot(dz);
        let step=(dt*DESIGNS[i].speed.clamp(0.8,1.8)/dist.max(0.001)).min(1.);
        p.target=[c.point.0,0.,c.point.1];
        p.yaw=dx.atan2(dz);
        p.vel=[dx*step/dt,0.,dz*step/dt];
        p.pos=[p.pos[0]+dx*step,0.,p.pos[2]+dz*step];
        p.energy=(p.energy-dt*0.0007).max(0.);
        p.hint="미래시 중앙공원 산책 중".into();
        if dist*(1.-step)>0.55 {return;}
        p.vel=[0.;3];
        match c.park_leg {
            1=>{
                c.point=(x+self.rng.range(-18.,18.),-110.+side*15.);
                c.park_leg=2;
            }
            2=>{
                p.hint="중앙공원에서 쉬는 중".into();
                p.energy=(p.energy+0.08).min(1.);
                set_state(p,11*VARIANT_COUNT+1,0.6);
                c.until=self.clock+self.rng.range(8.,20.);
                c.point=(x+walk_lane(i),-110.+side*15.);
                c.park_leg=3;
            }
            3=>{c.point=(x+walk_lane(i),z-side*18.5);c.park_leg=4;}
            _=>*c=Choice::default(),
        }
    }
    fn finish_signal_game(&mut self,i:usize){
        let p=&mut self.pets[i];
        let accuracy=0.74+0.18*p.skill+0.06*p.energy;
        let hits=(0..5).filter(|_|self.rng.f32()<accuracy).count();
        p.job_ready=self.clock+120.;
        p.skill+=(1.-p.skill)*0.001;
        p.energy=(p.energy-0.025).max(0.);
        let prize=if hits>=4 {self.factory_vault.clamp(0,if hits==5 {1200}else{600})}else{0};
        p.hint=format!("신호 기억 게임 {hits}/5 · 상금 {prize}원");
        if prize>0 {
            self.factory_vault-=prize;
            p.wallet.money+=prize;
            self.record(DealKind::Race,i,i,None,"신호 기억 게임 상금".into(),prize);
        }
    }
}

// ---------------------------------------------------------------- v5.5.0 자율 나들이(무상 버스·열차)
/// 자율 타 도시 나들이 — 스크립트로 묶어 두지 않고 스스로 떠나고 돌아온다(저장하지 않음).
#[derive(Clone, Copy)]
struct CityTrip {
    /// 0 출발 정류장으로 · 1 탑승 · 2 타 도시 방문 중 · 3 귀가 정류장으로 · 4 복귀 탑승
    leg: u8,
    bus: bool,
    from_mirae: bool,
    leg_start: f32,
    dest: Point,
    partner: i16,
}
const TRIP_RIDE_SECS: f32 = 40.0;
const TRIP_VISIT_SECS: f32 = 150.0;

/// 정류장 좌표 — 다리 입구 도로변(탑승 차선). from_mirae 쪽은 서쪽 차선, 해솔 쪽은 동쪽 차선.
fn trip_stop(from_mirae: bool, bus: bool, returning: bool) -> Point {
    let x = if from_mirae { BRIDGE_X1 } else { BRIDGE_X0 };
    let base = if bus { -50.0 } else { -110.0 };
    let lane = if from_mirae { -1.7 } else { 1.7 };
    if returning { (BRIDGE_X0 + BRIDGE_X1 - x, base - lane) } else { (x, base + lane) }
}

impl World {
    fn neighbors(&self)->Vec<(usize,Vec<usize>)>{
        let mut cells=std::collections::HashMap::<(i32,i32),Vec<usize>>::new();
        let mut out=Vec::new();
        for (i,p) in self.pets.iter().enumerate(){
            if p.at_home || p.pos[1]>1. || self.driving_bus(i) {continue}
            let x=(p.pos[0]/2.).floor() as i32;
            let z=(p.pos[2]/2.).floor() as i32;
            let mut near=Vec::new();
            for dx in -1..=1 {for dz in -1..=1 {
                if let Some(ids)=cells.get(&(x+dx,z+dz)){near.extend_from_slice(ids);}
            }}
            if !near.is_empty(){out.push((i,near));}
            cells.entry((x,z)).or_default().push(i);
        }
        out
    }
    fn city_tick(&mut self,dt:f32){
        let t=self.clock.rem_euclid(7200.);
        let h=(t/300.) as usize;
        let u=t-h as f32*300.;
        // 매시 정각 — 나들이를 떠날 로봇이 스스로 정한다(강제 아님).
        if h<15 && u<dt && !self.night() { self.maybe_start_trips(); }
        for i in (44..56).chain(100..200) {
            if self.driving_bus(i) { continue; } // 운행 중 기사는 transit_tick 이 버스 자리에 둔다
            if self.trips[i].is_some() { self.city_trip_tick(i,dt); continue; }
            // v5.5.0 — 44~55(해솔) · 100~199(미래시) 모두 자율 이동만 한다(스크립트 강제 없음).
            if i>=100 { self.local_life(i,dt); }
            else if !self.talking(i) { self.walk(i,dt); }
        }
        // 짝꿍(해솔 44+k ↔ 미래 100+k)이 실제로 가까이 마주치면 그때 친밀도·교류.
        for k in 0..12 { self.pair_meet(k); }
    }

    fn maybe_start_trips(&mut self) {
        let mut started: Vec<usize> = Vec::new();
        for i in (44..56).chain(100..200) {
            if self.trips[i].is_some() || is_bus_driver(i) { continue; }
            let p = &self.pets[i];
            if p.at_home || p.energy < 0.42 || self.talking(i) { continue; }
            let k = if i < 56 { i - 44 } else { i - 100 };
            let chance = if k < 12 { 0.10 } else { 0.02 };
            if self.rng.f32() < chance {
                started.push(i);
            }
        }
        for i in started {
            let k = if i < 56 { i - 44 } else { i - 100 };
            let paired = k < 12;
            let partner: i16 = if paired { if i < 56 { (100 + k) as i16 } else { (44 + k) as i16 } } else { -1 };
            let from_mirae = i >= 100;
            let dest = if partner >= 0 {
                let q = &self.pets[partner as usize];
                (q.home_x, q.home_z)
            } else if from_mirae { (226.0, -80.0) } else { (548.0, -81.0) };
            let bus = self.rng.f32() < 0.6;
            self.trips[i] = Some(CityTrip { leg: 0, bus, from_mirae, leg_start: self.clock, dest, partner });
            self.pets[i].at_home = false;
            self.pets[i].stay_until = 0.0;
            self.choices[i] = Choice::default();
        }
    }

    /// 정류장까지 곧장 걷는다(자율 나들이 — 길찾기 경유점 없이 다리 입구로).
    fn trip_walk(&mut self, i: usize, tx: f32, tz: f32, speed: f32, dt: f32) {
        let p = &mut self.pets[i];
        let dx = tx - p.pos[0];
        let dz = tz - p.pos[2];
        let d = dx.hypot(dz);
        let step = (speed * dt).min(d);
        if d > 0.001 {
            p.pos[0] += dx / d * step;
            p.pos[2] += dz / d * step;
            p.yaw = dx.atan2(dz);
            p.vel = [dx / d * speed, 0., dz / d * speed];
        }
        p.pos[1] = 0.0;
        p.target = [tx, 0., tz];
        p.energy = (p.energy - dt * 0.0007).max(0.2);
        p.at_home = false;
    }

    fn city_trip_tick(&mut self, i: usize, dt: f32) {
        let Some(trip) = self.trips[i] else { return };
        let clock = self.clock;
        let speed = (DESIGNS[i].speed.clamp(1.1, 2.2) * 1.9).max(2.2);
        match trip.leg {
            0 | 3 => {
                let returning = trip.leg == 3;
                let (tx, tz) = trip_stop(trip.from_mirae, trip.bus, returning);
                self.trip_walk(i, tx, tz, speed, dt);
                let d = (self.pets[i].pos[0] - tx).hypot(self.pets[i].pos[2] - tz);
                {
                    let p = &mut self.pets[i];
                    p.hint = if returning {
                        "무료 버스·열차 타러 돌아가는 정류장으로".into()
                    } else if trip.bus {
                        "무료 버스 타러 정류장으로".into()
                    } else {
                        "무료 열차 타러 정류장으로".into()
                    };
                }
                if d < 1.0 {
                    let t = self.trips[i].as_mut().unwrap();
                    t.leg = if returning { 4 } else { 1 };
                    t.leg_start = clock;
                    // 무상교통 — 요금은 0원, 탑승 횟수와 마일리지만 쌓인다.
                    if trip.bus {
                        self.bus_rides = self.bus_rides.saturating_add(1);
                        self.bus_rides_today = self.bus_rides_today.saturating_add(1);
                    } else {
                        self.train_rides = self.train_rides.saturating_add(1);
                        self.train_rides_today = self.train_rides_today.saturating_add(1);
                    }
                    self.add_mileage(i, if trip.bus { econ::MILEAGE_BUS } else { econ::MILEAGE_TRAIN });
                    self.stamp_bit(i, 2);
                }
            }
            1 | 4 => {
                let returning = trip.leg == 4;
                let u = ((clock - trip.leg_start) / TRIP_RIDE_SECS).clamp(0.0, 1.0);
                let high = !trip.bus;
                let base = if high { -110.0 } else { -50.0 };
                let lane = if trip.from_mirae { -1.7 } else { 1.7 };
                let xa = if trip.from_mirae { BRIDGE_X1 } else { BRIDGE_X0 };
                let xb = if trip.from_mirae { BRIDGE_X0 } else { BRIDGE_X1 };
                let (x0, x1, z) = if returning { (xb, xa, base - lane) } else { (xa, xb, base + lane) };
                let x = x0 + (x1 - x0) * u;
                let y = bridge_deck(x, high) + if trip.bus { 0.5 } else { 0.45 };
                {
                    let p = &mut self.pets[i];
                    p.pos = [x, y, z];
                    p.target = p.pos;
                    p.yaw = if x1 > x0 { std::f32::consts::FRAC_PI_2 } else { -std::f32::consts::FRAC_PI_2 };
                    p.vel = [(x1 - x0) / TRIP_RIDE_SECS, 0., 0.];
                    p.energy = (p.energy - dt * 0.00003).clamp(0.2, 1.0);
                    p.hint = if returning {
                        if trip.bus { "무상 버스 타고 집으로" } else { "무상 열차 타고 집으로" }
                    } else if trip.bus { "무상 버스 타고 다른 도시로" } else { "무상 열차 타고 다른 도시로" }.into();
                }
                if u >= 1.0 {
                    let (ex, ez) = trip_stop(trip.from_mirae, trip.bus, returning);
                    if returning {
                        self.trips[i] = None;
                        let p = &mut self.pets[i];
                        p.pos = [ex, 0.0, ez];
                        p.vel = [0.; 3];
                        p.hint = "무료 나들이를 마치고 돌아왔어요".into();
                    } else {
                        let t = self.trips[i].as_mut().unwrap();
                        t.leg = 2;
                        t.leg_start = clock;
                        self.pets[i].pos = [ex, 0.0, ez];
                        self.pets[i].vel = [0.; 3];
                        self.arrive_other_city(i, trip);
                    }
                }
            }
            _ => {
                // 2: 타 도시 방문 — 짝꿍이 있으면 그 곁으로 걸어가 인사한다(고정 좌표 아님).
                let mut target = trip.dest;
                if trip.partner >= 0 {
                    let k = trip.partner as usize;
                    let q = &self.pets[k];
                    if !q.at_home && q.pos[1] < 1.0 && self.trips[k].is_none() {
                        target = (q.pos[0], q.pos[2]);
                    }
                }
                let p = &self.pets[i];
                let d = (p.pos[0] - target.0).hypot(p.pos[2] - target.1);
                if d < 2.2 {
                    // 목적지 곁을 천천히 맴돈다 — 서서 굳어 있지 않게.
                    let a = clock * 0.55 + i as f32;
                    target = (target.0 + 2.0 * a.cos(), target.1 + 2.0 * a.sin());
                }
                self.trip_walk(i, target.0, target.1, speed, dt);
                {
                    let p = &mut self.pets[i];
                    p.hint = if trip.from_mirae { "해솔마을 무료 나들이 중" } else { "미래시 무료 나들이 중" }.into();
                }
                let low = self.pets[i].energy < 0.3;
                if clock - trip.leg_start >= TRIP_VISIT_SECS || low {
                    let t = self.trips[i].as_mut().unwrap();
                    t.leg = 3;
                    t.leg_start = clock;
                }
            }
        }
    }

    fn arrive_other_city(&mut self, i: usize, trip: CityTrip) {
        let arriving_haesol = trip.from_mirae; // 미래시 주민이 해솔마을에 왔다
        self.add_mileage(i, econ::MILEAGE_VISIT);
        self.stamp_bit(i, 1);
        {
            let p = &mut self.pets[i];
            p.hint = if arriving_haesol { "해솔마을에 무료 나들이 왔어요" } else { "미래시에 무료 나들이 왔어요" }.into();
        }
        // 그 도시 특산품을 산다 — 무상교통으로 아낀 돈으로. 그린 등급 할인이 실제 구매가에 붙는다.
        let base = if arriving_haesol { 7_500 } else { 2_300 };
        let price = econ::discount_price(base, econ::mileage_discount_bps(self.pets[i].mileage_total));
        let urge = econ::shop_urge(self.pets[i].key);
        if self.rng.f32() < 0.55 * urge && self.pets[i].wallet.money >= price {
            self.pets[i].wallet.money -= price;
            self.factory_vault += price;
            self.factory_in += price;
            let book = if arriving_haesol { 1 } else { 2 };
            self.city_books[book] += price;
            let item = if arriving_haesol { "해솔 특산품" } else { "미래 부품 상점" };
            self.record(DealKind::Buy, i, MERCHANT, None, item.into(), -price);
            let name = self.pets[i].name;
            let place = if arriving_haesol { "해솔마을" } else { "미래시" };
            self.push_log(i, MERCHANT, format!("{}가 {}에서 '{}'을 샀어요 · {}", name, place, item, econ::short_money(price)));
        }
    }

    fn add_mileage(&mut self, i: usize, points: u32) {
        let p = &mut self.pets[i];
        p.mileage_today = p.mileage_today.saturating_add(points);
        p.mileage_total = p.mileage_total.saturating_add(points);
    }

    /// 오늘의 스탬프(방문 + 탑승 + 교류)를 모두 모은 선착순 20명에게 소액 보너스 — 금고 여력 안에서.
    fn stamp_bit(&mut self, i: usize, bit: u8) {
        self.pets[i].stamps |= bit;
        if self.pets[i].stamps & 0b111 != 0b111 || self.pets[i].stamps & 8 != 0 {
            return;
        }
        if self.stamp_claims_today >= econ::STAMP_LIMIT {
            return;
        }
        let bonus = econ::vault_capped(self.factory_vault, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
        if bonus <= 0 {
            return;
        }
        self.factory_vault -= bonus;
        self.pets[i].wallet.money += bonus;
        self.pets[i].stamps |= 8;
        self.stamp_paid += bonus;
        self.stamp_paid_today += bonus;
        self.stamp_claims_today += 1;
        let name = self.pets[i].name;
        self.record(DealKind::Stamp, i, MERCHANT, None, "일일 스탬프 릴레이 보너스".into(), bonus);
        self.push_log(
            i,
            i,
            format!(
                "{}: 일일 스탬프 릴레이 달성! {} (선착순 {}/{})",
                name,
                econ::short_money(bonus),
                self.stamp_claims_today,
                econ::STAMP_LIMIT
            ),
        );
    }

    /// 짝꿍 두 로봇(해솔 44+k ↔ 미래 100+k)이 실제로 가까이 마주치면 친밀도·교류.
    fn pair_meet(&mut self, k: usize) {
        if k >= 12 { return; }
        let (a, b) = (44 + k, 100 + k);
        if a >= self.pets.len() || b >= self.pets.len() { return; }
        if self.pets[a].at_home || self.pets[b].at_home { return; }
        if self.pets[a].pos[1] > 1.0 || self.pets[b].pos[1] > 1.0 { return; }
        let dx = self.pets[a].pos[0] - self.pets[b].pos[0];
        let dz = self.pets[a].pos[2] - self.pets[b].pos[2];
        if dx.hypot(dz) > 2.5 { return; }
        if self.clock < self.pair_meet_at[k] { return; }
        self.pair_meet_at[k] = self.clock + 420.0;
        for (i, j) in [(a, b), (b, a)] {
            let p = &mut self.pets[i];
            p.affinity[j] = (p.affinity[j] + 0.18).min(1.0);
            set_state(p, 2 * VARIANT_COUNT, 0.86);
        }
        let (na, nb) = (self.pets[a].name, self.pets[b].name);
        self.pets[a].hint = format!("{}를 만나 교류했어요", nb);
        self.pets[b].hint = format!("{}를 만나 교류했어요", na);
        let f = &mut self.families[k];
        f.visits = f.visits.saturating_add(1);
        let born_now = f.visits >= 3 && f.born == 0. && self.pets[a].affinity[b].min(self.pets[b].affinity[a]) >= 0.7;
        if born_now {
            let profiles = crate::persona::roster();
            for e in 0..6 { f.mix[e] = (profiles[a].mix[e] + profiles[b].mix[e]) * 0.5; }
            f.born = self.clock;
        }
        if born_now {
            self.push_log(a, b, format!("{}와 {}의 아이 별솔{} 탄생", na, nb, k + 1));
        }
        self.add_mileage(a, econ::MILEAGE_INTERACT);
        self.add_mileage(b, econ::MILEAGE_INTERACT);
        self.stamp_bit(a, 4);
        self.stamp_bit(b, 4);
    }

    /// 자정(24:00 · t=5400) 정산 — 버스 기사 일급 · 오늘의 이동·교류왕 Top 10 · 일일 기록 초기화.
    fn settle_midnight(&mut self) {
        let mut total_wage = 0i64;
        for k in 0..4 {
            let i = BUS_DRIVERS[k];
            if i >= self.pets.len() { continue; }
            let wage = econ::vault_capped(self.factory_vault, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS);
            if wage > 0 {
                self.factory_vault -= wage;
                self.pets[i].wallet.money += wage;
                self.driver_wages += wage;
                self.driver_wage_today += wage;
                total_wage += wage;
                let trips = self.driver_trips[k];
                let who = self.pets[i].name;
                self.record(DealKind::Wage, i, MERCHANT, None, format!("버스 기사 일급 · {}", bus_name(k)), wage);
                self.push_log(i, MERCHANT, format!("{}: 버스 기사 일급 {} ({}회 운행)", who, econ::short_money(wage), trips));
                self.pets[i].hint = format!("🚌 버스 기사 · 오늘 {}회 운행 · 일급 {}", trips, econ::short_money(wage));
            }
            // 왕관 회수 — 오늘 상위 10명에게 새로 준다.
        }
        // 오늘의 이동·교류왕 Top 10 — 마일리지 순. 상금은 금고의 8% 한도 안에서 비례 감액.
        let mut order: Vec<usize> = (0..self.pets.len()).filter(|&i| self.pets[i].mileage_today > 0).collect();
        order.sort_by(|&a, &b| {
            self.pets[b].mileage_today.cmp(&self.pets[a].mileage_today)
                .then(self.pets[b].mileage_total.cmp(&self.pets[a].mileage_total))
                .then(a.cmp(&b))
        });
        let top: Vec<usize> = order.into_iter().take(10).collect();
        for p in self.pets.iter_mut() { p.crown = false; }
        let base_total: i64 = econ::KING_PRIZES.iter().sum();
        let pool = econ::vault_capped(self.factory_vault, base_total, econ::KING_VAULT_BPS);
        let mut kings: Vec<KingEntry> = Vec::with_capacity(top.len());
        let mut paid_king = 0i64;
        for (rank, &i) in top.iter().enumerate() {
            let mileage = self.pets[i].mileage_today;
            let prize = (econ::KING_PRIZES[rank] * pool / base_total).max(0).min(self.factory_vault);
            if prize > 0 {
                self.factory_vault -= prize;
                self.pets[i].wallet.money += prize;
                self.king_paid += prize;
                self.king_paid_today += prize;
                paid_king += prize;
                self.record(DealKind::King, i, MERCHANT, None, format!("오늘의 이동·교류왕 {}위 상금", rank + 1), prize);
            }
            self.pets[i].crown = true;
            kings.push(KingEntry { id: i, mileage, prize });
        }
        if let Some(first) = kings.first() {
            let name = self.pets[first.id].name;
            self.push_log(
                MERCHANT,
                MERCHANT,
                format!(
                    "자정 정산 — 오늘의 이동·교류왕 1위 {} ({}마일 · {}원) · 기사 일급 {} · 상금 {}",
                    name,
                    first.mileage,
                    first.prize,
                    econ::short_money(total_wage),
                    econ::short_money(paid_king)
                ),
            );
        } else {
            self.push_log(
                MERCHANT,
                MERCHANT,
                format!("자정 정산 — 오늘의 이동왕 없음 · 기사 일급 {}", econ::short_money(total_wage)),
            );
        }
        self.last_kings = kings;
        // 오늘 기록 초기화.
        for p in self.pets.iter_mut() {
            p.mileage_today = 0;
            p.stamps = 0;
        }
        self.bus_rides_today = 0;
        self.train_rides_today = 0;
        self.driver_trips = [0; 4];
        self.stamp_claims_today = 0;
        self.stamp_paid_today = 0;
        self.driver_wage_today = 0;
        self.king_paid_today = 0;
    }

    /// v5.5.0 — 무상교통 집계 · 버스 기사 위치 · 짝꿍 교류 · 자산 격차 경고(1분마다).
    fn transit_tick(&mut self, dt: f32) {
        let t = self.clock.rem_euclid(7200.);
        let h = (t / 300.) as usize;
        let u = t - h as f32 * 300.;
        // 매시 06분 출발 — 버스별 오늘 운행 횟수.
        if h <= 15 && u >= 30.0 && u - dt < 30.0 {
            for k in 0..4 {
                self.driver_trips[k] = self.driver_trips[k].saturating_add(1);
                self.driver_trips_total[k] = self.driver_trips_total[k].saturating_add(1);
            }
        }
        // 자정 정산(24:00).
        if t >= 5400.0 && t - dt < 5400.0 {
            self.settle_midnight();
        }
        // 버스 기사 — 운행 시간에는 자기 버스 자리에 함께 움직인다.
        for k in 0..4 {
            let i = BUS_DRIVERS[k];
            if i >= self.pets.len() { continue; }
            let pose = bus_pose(k, self.clock);
            if pose.service {
                let trips = self.driver_trips[k];
                let p = &mut self.pets[i];
                p.at_home = false;
                p.vel = [0.0; 3];
                p.pos = [pose.x, pose.y + 0.85, pose.z];
                p.target = p.pos;
                p.yaw = pose.yaw;
                p.energy = (p.energy - dt * 0.00002).clamp(0.3, 1.0);
                p.hint = format!("🚌 버스 기사 · {} 운전 중 (오늘 {}회)", bus_name(k), trips);
            }
        }
        // 자산 격차 10배 경고 — 넘어설 때 로그에 1회.
        if self.clock >= self.next_wealth_check_at {
            self.next_wealth_check_at = self.clock + 60.0;
            let (r10, rmm, alert) = self.wealth_spread();
            if alert && !self.wealth_alert_logged {
                self.wealth_alert_logged = true;
                self.push_log(
                    BANKER,
                    BANKER,
                    format!(
                        "⚠️ 자산 격차 {:.1}배 초과 — 상위 10% ÷ 하위 10% (최고 ÷ 최저 {:.1}배) · 경제 점검 필요",
                        r10, rmm
                    ),
                );
            } else if !alert {
                self.wealth_alert_logged = false;
            }
        }
    }

    pub fn city_json(&self)->String {
        let mut activities=[0usize;7];
        for i in 100..200 {
            let index=if self.pets[i].at_home {0}
            else if self.trips[i].is_some() {6}
            else { match self.choices[i].goal {
                Outing::Charge=>1, Outing::Shop=>2, Outing::Play=>3, Outing::Social=>4, _=>5
            }};
            activities[index]+=1;
        }
        let kids=self.families.iter().enumerate().filter(|(_,f)|f.born>0.).map(|(k,f)|{
            let style=(0..6).max_by(|&a,&b|f.mix[a].total_cmp(&f.mix[b])).unwrap();
            format!(r#"{{"k":{},"born":{},"style":"{}","mix":{:?},"reaction":"{}"}}"#,k,f.born,crate::persona::STYLE_NAMES[style],f.mix,crate::states::EMOTIONS[f.reaction as usize])
        }).collect::<Vec<_>>().join(",");
        let c=self.council;
        let president=if c.term==0 {-1} else {c.president as i32};
        let name=if c.term==0 {"선거 준비 중"} else {self.pets[c.president].name};
        let (term,votes,built,stage)=(c.term,c.votes,c.built,c.built/STAGE_COST);
        let work=WORKS.get(stage as usize).unwrap_or(&"완공");
        format!(r#""city":{{"president":{president},"leader":"{name}","term":{term},"votes":{votes},"built":{built},"stage":{stage},"work":"{work}","books":{:?},"living":{},"activities":{:?},"children":[{}]}},"#,self.city_books,self.local_sales,activities,kids)
    }
}

#[cfg(test)]
mod twin_tests{
    use super::*;
    #[test]
    fn twins_keep_471_and_inherit(){
        let mut w=World::new();
        w.pets[99].wallet.money=1234567;w.pets[2].affinity[99]=0.91;w.solar_hours[99]=12.;
        let mut w=crate::store::decode_world(&crate::store::encode_world_as(&w,11)).unwrap();
        assert_eq!(w.pets.len(),200);assert_eq!(w.pets[99].wallet.money,1234567);
        assert_eq!(w.pets[2].affinity[99],0.91);assert_eq!(w.solar_hours[99],12.);
        let initial=w.total_money()-w.money_created();
        // v5.5.0 — 스크립트 대신 실제로 마주치면 친밀도가 오르고, 세 번 만나면 별솔이 태어난다.
        for round in 0..3 {
            w.trips.fill(None);
            w.clock = 1000.0 + round as f32 * 500.0;
            w.pets[44].at_home = false; w.pets[100].at_home = false;
            w.pets[44].pos = [600.0, 0.0, -80.0];
            w.pets[100].pos = [600.2, 0.0, -79.9];
            w.tick(0.05);
        }
        assert_eq!(w.families[0].visits, 3);
        assert!(w.families[0].born > 0.);
        let profiles=crate::persona::roster();
        for e in 0..6 {assert_eq!(w.families[0].mix[e],(profiles[44].mix[e]+profiles[100].mix[e])*0.5);}
        assert!(w.pets[44].affinity[100] >= 0.7);
        // 무료 나들이와 무상교통은 돈을 새로 만들지 않는다(옮겨질 뿐).
        let back=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(back.families[0].born, w.families[0].born);
        assert!((w.total_money()-w.money_created()-initial).abs()<=2);
    }
    #[test]
    fn free_choice_and_visit_save_round_trip() {
        let mut w=World::new();
        w.clock=299.5;
        w.pets[100].energy=0.21;
        w.tick(0.5);
        assert!(!w.visiting[0]);
        assert_eq!(w.choices[100].goal,Outing::Charge);
        w.visiting[2]=true;w.local_sales=12500;
        let restored=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(restored.visiting,w.visiting);assert_eq!(restored.local_sales,12500);
        let old=crate::store::decode_world(&crate::store::encode_world_as(&w,12)).unwrap();
        assert_eq!(old.visiting,[false;12]);
        assert_eq!(old.pets[100].wallet.money,w.pets[100].wallet.money);
    }

    #[test]
    fn night_walk_returns_from_park() {
        let mut w=World::new();
        w.clock=6000.;
        let i=152;
        let p=&mut w.pets[i];
        p.at_home=true;
        p.energy=1.;
        p.stay_until=0.;
        // A resident may choose another rest, but must be able to leave before sunrise.
        for _ in 0..360 {
            w.clock+=0.5;
            w.local_life(i,0.5);
            if !w.pets[i].at_home {break;}
        }
        assert!(!w.pets[i].at_home);
        w.choices[i]=Choice{goal:Outing::Park,point:(548.,-51.5),..Choice::default()};
        let mut reached=false;
        for _ in 0..800 {
            w.clock+=0.5;
            w.local_life(i,0.5);
            reached |= (w.pets[i].pos[2]+95.).abs()<0.7;
            if w.choices[i].goal==Outing::Decide {break;}
        }
        assert!(reached);
        assert_eq!(w.choices[i].park_leg,0);
        assert!((w.pets[i].pos[2]+51.5).abs()<0.8);
    }

    #[test]
    fn playground_and_charger_only_act_after_arrival(){
        let mut w=World::new();
        w.clock=1500.;
        w.factory_vault=10000;
        let i=134;
        let balance=w.total_money();
        for goal in [Outing::Play,Outing::Charge] {
            let p=&mut w.pets[i];p.energy=0.5;
            let point=(p.home_x,p.home_z);
            w.choices[i]=Choice{goal,point,..Choice::default()};
            let before=p.skill;
            w.local_life(i,0.5);
            if goal==Outing::Play {
                assert_eq!(before,w.pets[i].skill);
                w.clock+=8.;
                w.local_life(i,0.5);
                assert!(w.pets[i].skill>before);
                assert_eq!(balance,w.total_money());
            }else{assert!(w.pets[i].energy>0.9);}
        }
        assert_eq!(w.pets[i].wallet.jobs,0);
    }

    #[test]
    fn mirae_afternoon_has_no_frozen_or_stacked_residents() {
        // Day 2, 13:31. The simulation starts at 06:00, five seconds per minute.
        let mut w=World::new();
        w.catch_up(7200.+451.*5.);
        assert!(w.pets[100..].iter().all(|p|p.wallet.jobs==0));
        let start:Vec<_>=w.pets.iter().map(|p| p.pos).collect();
        let mut travel=vec![0.0f32;w.pets.len()];
        for _ in 0..40 {
            w.tick(0.5);
            for i in 100..200 {
                let p=w.pets[i].pos;
                travel[i]=travel[i].max((p[0]-start[i][0]).hypot(p[2]-start[i][2]));
            }
        }
        let moving=travel[100..].iter().filter(|&&d| d>1.).count();
        let stacked=(100..200).filter(|&i| (100..i).any(|j| {
            (start[i][0]-start[j][0]).hypot(start[i][2]-start[j][2])<0.01
        })).count();
        eprintln!("13:31 +20s: moving={moving}, stacked={stacked}");
        assert!(moving>=80);
        assert_eq!(stacked,0);
    }

    // ---------------------------------------------------------------- v5.5.0 무상교통 · 자율 이동
    #[test]
    fn city_residents_are_no_longer_scripted_onto_the_plaza_or_bridge() {
        // 옛 스크립트(visiting · commute_place · lerp_city)가 남긴 문구·강제 좌표가 없어야 한다.
        let mut w = World::new();
        let old_hints = [
            "교류 광장에서 친구 맞이", "환승역으로 이동", "도시 순환버스 탑승",
            "해솔 미래선 열차 탑승", "해솔 관광과 교류", "미래시 관광과 교류", "귀가편 대기",
        ];
        for step in 0..900 {
            w.tick(1.0);
            assert!(w.visiting.iter().all(|v| !*v), "visiting 강제가 되살아났다");
            for i in (44..56).chain(100..112) {
                let h = w.pets[i].hint.as_str();
                assert!(!old_hints.contains(&h), "{}: 옛 스크립트 힌트 {h}", w.pets[i].name);
            }
            let _ = step;
        }
        // 한 사람도 새 스크립트 없이 각자 자율 로직으로 움직인다 — 선택(choices)도 스스로 고른다.
        let roaming = (100..200).filter(|&i| !matches!(w.choices[i].goal, Outing::Decide)).count();
        assert!(roaming >= 60, "자율 선택 로직이 도는 로봇 {roaming}");
    }

    #[test]
    fn free_trips_charge_zero_won_and_earn_mileage() {
        let mut w = World::new();
        w.factory_vault = 0; // 금고가 비어 있어도 무상 탑승은 그대로
        let i = 100;
        w.clock = 400.0; // t=400 (06:00 기준 07:20) — 시간 경계 아님
        w.pets[i].at_home = false;
        w.pets[i].energy = 0.8;
        let (sx, sz) = trip_stop(true, true, false); // 미래시 → 해솔 무상 버스 정류장
        w.pets[i].pos = [sx, 0.0, sz];
        w.choices[i] = Choice::default();
        let money_before = w.pets[i].wallet.money;
        let initial = w.total_money() - w.money_created();
        w.trips[i] = Some(CityTrip { leg: 0, bus: true, from_mirae: true, leg_start: w.clock, dest: (226.0, -80.0), partner: -1 });
        w.tick(0.5);
        // 탑승 — 요금 0원(잔고 그대로), 탑승 횟수·마일리지·스탬프만 쌓인다.
        assert_eq!(w.pets[i].wallet.money, money_before, "무상교통인데 돈이 빠졌다");
        assert_eq!(w.bus_rides_today, 1);
        assert_eq!(w.bus_rides, 1);
        assert_eq!(w.city_books[0], 0, "교통 수입은 0원이어야 한다");
        assert_eq!(w.pets[i].mileage_today, econ::MILEAGE_BUS);
        assert_eq!(w.pets[i].stamps & 2, 2);
        // 다리를 건너 타 도시에 닿으면 방문 마일리지·스탬프.
        for _ in 0..120 { w.tick(0.5); if w.trips[i].map(|t| t.leg).unwrap_or(0) == 2 { break; } }
        assert_eq!(w.trips[i].map(|t| t.leg), Some(2), "무료 나들이가 도착하지 못했다: {:?}", w.pets[i].hint);
        assert!(w.pets[i].mileage_today >= econ::MILEAGE_BUS + econ::MILEAGE_VISIT);
        assert_eq!(w.pets[i].stamps & 1, 1);
        assert_eq!(w.city_books[0], 0);
        // 돌아오기까지 — 요금은 여전히 0원, 다른 도시 특산품 구매만 잔고에서 나간다.
        for _ in 0..600 { w.tick(0.5); if w.trips[i].is_none() { break; } }
        assert!(w.trips[i].is_none(), "무료 나들이가 돌아오지 못했다: {:?}", w.pets[i].hint);
        assert_eq!(w.city_books[0], 0);
        assert!(w.bus_rides >= 2, "복귀 탑승도 무상 버스로 집계");
        // 무상교통은 돈을 옮기지도 새로 만들지도 않는다(공장 생산만 새 돈).
        assert_eq!(w.total_money() - w.money_created(), initial);
    }

    #[test]
    fn driver_wage_and_king_prizes_never_exceed_the_vault() {
        let mut w = World::new();
        // 금고가 0이면 아무도 받지 못한다(마이너스·무한 발행 금지).
        let cash0 = w.total_money();
        w.settle_midnight();
        assert_eq!(w.driver_wages, 0);
        assert_eq!(w.king_paid, 0);
        assert_eq!(w.factory_vault, 0);
        assert_eq!(w.total_money(), cash0);
        // 금고에 실제 매출이 쌓였을 때만 급여·상금이 나온다.
        w.factory_vault = 1_000_000;
        for k in 0..12 { w.pets[44 + k].mileage_today = 100 - k as u32 * 5; w.pets[100 + k].mileage_today = 90 - k as u32 * 5; }
        for k in 0..4 { w.driver_trips[k] = 16; }
        let before = w.total_money();
        let made = w.money_created();
        w.settle_midnight();
        // 기사 4명 — 1인 1.5% 한도(최대 20,000원) 안에서 지급.
        let mut vault = 1_000_000i64;
        let mut expect_wage = 0i64;
        let mut first_wage = 0i64;
        for k in 0..4 {
            let wge = econ::vault_capped(vault, econ::BUS_DRIVER_DAILY_CAP, econ::BUS_DRIVER_VAULT_BPS);
            if k == 0 { first_wage = wge; }
            vault -= wge;
            expect_wage += wge;
        }
        assert!(first_wage > 0 && first_wage <= 20_000);
        assert_eq!(w.driver_wages, expect_wage);
        assert_eq!(w.pets[BUS_DRIVERS[0]].wallet.money, econ::START_MONEY + first_wage);
        // 이동왕 Top 10 — 금고의 8% 한도 안에서 비례 감액, 1위가 가장 많이.
        let pool = econ::vault_capped(1_000_000 - expect_wage, econ::KING_PRIZES.iter().sum(), econ::KING_VAULT_BPS);
        let base_total: i64 = econ::KING_PRIZES.iter().sum();
        let expect_king: i64 = econ::KING_PRIZES.iter().map(|b| b * pool / base_total).sum();
        assert_eq!(w.king_paid, expect_king);
        assert!(w.king_paid <= pool);
        assert_eq!(w.last_kings.len(), 10);
        assert!(w.last_kings[0].prize >= w.last_kings[9].prize);
        assert!(w.last_kings[0].prize <= econ::KING_PRIZES[0]);
        let crown_count = w.pets.iter().filter(|p| p.crown).count();
        assert_eq!(crown_count, 10);
        assert!(w.pets.iter().all(|p| p.mileage_today == 0), "오늘 마일리지는 자정에 초기화");
        // 엔진 밖 돈은 생기지 않았고 금고는 음수가 아니다(옮겨졌을 뿐).
        assert_eq!(w.factory_vault, 1_000_000 - w.driver_wages - w.king_paid);
        assert!(w.factory_vault >= 0);
        assert_eq!(w.total_money(), before);
        assert_eq!(w.money_created(), made);
        // 장부 기록이 남는다(급여 4줄 + 상금 10줄).
        assert!(w.deals.iter().any(|d| d.kind == DealKind::Wage && d.amount == first_wage));
        assert!(w.deals.iter().any(|d| d.kind == DealKind::King));
        // 금고가 작아도 비례해서만 지급한다.
        let mut small = World::new();
        small.factory_vault = 50_000;
        small.pets[44].mileage_today = 30;
        let small_before = small.total_money();
        small.settle_midnight();
        let mut sv = 50_000i64;
        let mut sw = 0i64;
        for _ in 0..4 { let g = econ::vault_capped(sv, 20_000, 150); sv -= g; sw += g; }
        assert_eq!(small.driver_wages, sw);
        let small_pool = econ::vault_capped(50_000 - small.driver_wages, econ::KING_PRIZES.iter().sum(), 800);
        let small_expect: i64 = econ::KING_PRIZES.iter().take(1).map(|b| b * small_pool / base_total).sum();
        assert_eq!(small.king_paid, small_expect);
        assert!(small.factory_vault >= 0);
        assert_eq!(small.total_money(), small_before);
    }

    #[test]
    fn stamp_relay_is_first_twenty_and_vault_linked() {
        let mut w = World::new();
        w.factory_vault = 2_000_000;
        let bonus = econ::vault_capped(2_000_000, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
        assert!(bonus > 0 && bonus <= econ::STAMP_BONUS_CAP);
        let before = w.total_money();
        let mut vault = 2_000_000i64;
        let mut expect = 0i64;
        for _ in 0..econ::STAMP_LIMIT {
            let b = econ::vault_capped(vault, econ::STAMP_BONUS_CAP, econ::STAMP_VAULT_BPS);
            vault -= b;
            expect += b;
        }
        for i in 0..30 {
            w.pets[i].stamps = 0b110; // 방문·탑승은 이미 했다
            w.stamp_bit(i, 1);
        }
        assert_eq!(w.stamp_claims_today, econ::STAMP_LIMIT);
        assert_eq!(w.stamp_paid, expect);
        assert!(w.stamp_paid <= bonus * econ::STAMP_LIMIT as i64);
        assert!(w.pets[0].stamps & 8 == 8);
        assert!(w.pets[19].stamps & 8 == 8);
        assert!(w.pets[20].stamps & 8 == 0, "선착순 20명 밖은 받지 못한다");
        assert_eq!(w.total_money(), before);
        assert_eq!(w.money_created(), 0);
        // 금고가 비면 보너스도 0(선착순 자리도 소모하지 않는다).
        let mut poor = World::new();
        poor.factory_vault = 0;
        for i in 0..5 { poor.pets[i].stamps = 0b110; poor.stamp_bit(i, 1); }
        assert_eq!(poor.stamp_claims_today, 0);
        assert_eq!(poor.stamp_paid, 0);
        assert!(poor.factory_vault >= 0);
    }

    #[test]
    fn wealth_gap_over_ten_times_logs_once_and_alerts() {
        // 평범한 마을 — 10배 미만이라 경고 없음.
        let mut calm = World::new();
        let (r10, rm, alert) = calm.wealth_spread();
        assert!(r10 < 10.0 && !alert, "기본 마을 격차 {r10} / {rm}");
        for _ in 0..5 { calm.tick(0.5); }
        assert!(!calm.log.iter().any(|l| l.text.contains("자산 격차")));
        // 격차를 10배 이상으로 벌리면 경고 배지 + 로그 1회.
        let mut w = World::new();
        for i in 0..20 { w.pets[i].wallet.money = 0; w.pets[i].wallet.deposit = 0; w.pets[i].wallet.house = 1; }
        for i in 20..80 { w.pets[i].wallet.money = 90_000_000; }
        let (r10, rm, alert) = w.wealth_spread();
        assert!(r10 >= 10.0 && alert, "격차 {r10} / {rm}");
        for _ in 0..30 { w.tick(0.5); }
        let logs = w.log.iter().filter(|l| l.text.contains("자산 격차")).count();
        assert_eq!(logs, 1, "경고 로그는 1회만");
        assert!(w.wealth_alert_logged);
        let j = crate::json::world_json(&w);
        assert!(j.contains("\"wealth_alert\":true"), "장부 JSON 경고 플래그");
        assert!(j.contains("\"wealth_ratio_top10_bot10\":"));
        assert!(j.contains("\"wealth_ratio_max_min\":"));
    }

    #[test]
    fn v15_save_round_trip_and_old_save_defaults() {
        let mut w = World::new();
        w.bus_rides = 7; w.train_rides = 3; w.bus_rides_today = 2; w.train_rides_today = 1;
        w.driver_wages = 90_000; w.driver_wage_today = 20_000;
        w.driver_trips = [1, 2, 3, 4]; w.driver_trips_total = [5, 6, 7, 8];
        w.stamp_paid = 5_000; w.stamp_paid_today = 5_000; w.stamp_claims_today = 1;
        w.king_paid = 42_000; w.king_paid_today = 42_000;
        w.wealth_alert_logged = true;
        w.last_kings.push(KingEntry { id: 44, mileage: 120, prize: 42_000 });
        w.pets[44].mileage_today = 33; w.pets[44].mileage_total = 410; w.pets[44].stamps = 0b111; w.pets[44].crown = true;
        let back = crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!((back.bus_rides, back.train_rides, back.bus_rides_today, back.train_rides_today), (7, 3, 2, 1));
        assert_eq!((back.driver_wages, back.driver_wage_today), (90_000, 20_000));
        assert_eq!(back.driver_trips, [1, 2, 3, 4]);
        assert_eq!(back.driver_trips_total, [5, 6, 7, 8]);
        assert_eq!((back.stamp_paid, back.stamp_paid_today, back.stamp_claims_today), (5_000, 5_000, 1));
        assert_eq!((back.king_paid, back.king_paid_today), (42_000, 42_000));
        assert!(back.wealth_alert_logged);
        assert_eq!(back.last_kings, w.last_kings);
        assert_eq!((back.pets[44].mileage_today, back.pets[44].mileage_total, back.pets[44].stamps, back.pets[44].crown), (33, 410, 0b111, true));
        // 구버전(v14) 세이브 — 새 필드는 안전한 기본값으로.
        let old = crate::store::decode_world(&crate::store::encode_world_as(&w, 14)).unwrap();
        assert_eq!((old.bus_rides, old.train_rides, old.driver_wages, old.king_paid), (0, 0, 0, 0));
        assert!(old.last_kings.is_empty());
        assert!(!old.pets[44].crown);
        assert_eq!((old.pets[44].mileage_today, old.pets[44].mileage_total, old.pets[44].stamps), (0, 0, 0));
        assert_eq!(old.pets[44].wallet.money, w.pets[44].wallet.money);
    }

    #[test]
    fn green_grade_discount_applies_to_real_shop_purchase() {
        let mut w = World::new();
        let i = 5;
        w.pets[i].mileage_total = econ::MILEAGE_GOLD; // 골드 15% 할인
        w.pets[i].shop_ready = 0.0;
        w.pets[i].mode = Mode::Shop;
        w.pets[i].errand = Some(Purchase::Charge);
        w.pets[i].energy = 0.4;
        let base = econ::Purchase::Charge.price();
        let want = econ::discount_price(base, econ::DISCOUNT_GOLD_BPS);
        assert!(want < base);
        let before = w.pets[i].wallet.money;
        w.finish_shopping(i);
        let spent = before - w.pets[i].wallet.money;
        assert_eq!(spent, want, "실제 구매가에 할인이 반영");
        assert_eq!(w.bank_capital, econ::BANK_START);
        assert_eq!(w.money_created(), 0);
        // 할인 전에는 정가.
        let mut plain = World::new();
        plain.pets[i].mode = Mode::Shop;
        plain.pets[i].errand = Some(Purchase::Charge);
        plain.pets[i].energy = 0.4;
        let b0 = plain.pets[i].wallet.money;
        plain.finish_shopping(i);
        assert_eq!(b0 - plain.pets[i].wallet.money, base);
    }
}
