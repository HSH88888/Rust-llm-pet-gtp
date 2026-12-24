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
fn lerp_city(a:Point,b:Point,t:f32)->Point {
    let u=t.clamp(0.,1.);
    (a.0+(b.0-a.0)*u,a.1+(b.1-a.1)*u)
}
fn station(east:bool,bus:bool)->Point {
    (if east {500.} else {240.},if bus {-50.} else {-110.})
}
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
fn commute_place(east:bool,n:usize,t:f32)->Point {
    // Partners walk together and remain within conversation range.
    let angle=std::f32::consts::TAU*n as f32/12.+(t-870.).clamp(0.,2460.)*0.105;
    (if east {514.} else {226.}+angle.cos()*7.,-80.+angle.sin()*7.)
}
impl World {
    fn neighbors(&self)->Vec<(usize,Vec<usize>)>{
        let mut cells=std::collections::HashMap::<(i32,i32),Vec<usize>>::new();
        let mut out=Vec::new();
        for (i,p) in self.pets.iter().enumerate(){
            if p.at_home || p.pos[1]>1. {continue}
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
        let day=(self.clock/7200.).floor() as usize;
        let crossed=|at:f32| t>=at && t-dt<at;
        // An invitation is optional. No transaction unless the trip actually happens.
        if crossed(300.) {
            for k in 0..12 {
                let mut accepted=true;
                for id in [44+k,100+k] {
                    let p=&self.pets[id];
                    let partner=if id<100 {100+k}else{44+k};
                    let interest=0.56+0.25*econ::cafe_urge(p.key)+0.26*p.affinity[partner];
                    accepted &= p.energy>=0.4 && p.wallet.money>=econ::RESERVE+4000
                        && p.stay_until<=self.clock && !solo_mood(dominant(&p.mood))
                        && self.rng.f32()<interest;
                }
                self.visiting[k]=accepted;
                if accepted {
                    for id in [44+k,100+k] {
                        self.choices[id]=Choice::default();
                        self.pets[id].at_home=false;
                    }
                }
            }
        }
        if t<300. || t>=4060. {self.visiting.fill(false);}
        for i in (44..56).chain(100..200) {
            let future=i>=100;
            let n=if future {i-100} else {i-44};
            if n>=12 || !self.visiting[n] {
                if future {self.local_life(i,dt);}
                else if !self.talking(i) {self.walk(i,dt);}
                continue;
            }
            let guest=n<12 && (n+day)%2==future as usize;
            let bus=n%4>=2;
            let p=&mut self.pets[i];
            let home=(p.home_x,p.home_z);
            let mut y=0.;
            let mut text="집에서 충전 중";
            let mut q=home;
            let rest=t>=5100. || p.stay_until>self.clock;
            if !rest && n<12 {
                let dest=commute_place(if guest {!future} else {future},n,t);
                let dest=(dest.0+if guest {0.46}else{-0.46},dest.1);
                let start=station(future,bus);
                let end=station(!future,bus);
                let lane=if future {-1.7} else {1.7};
                let stop=(start.0+(n%3) as f32-1.,start.1+lane);
                let back=t>=3330.;
                let u=if back {t-3600.}else{t-600.};
                if !guest {
                    q=lerp_city(home,dest,((t-300.)/510.).min((4060.-t)/370.));
                    text="교류 광장에서 친구 맞이";
                }else if t<630. || t>=3750. {
                    q=lerp_city(home,stop,((t-300.)/300.).min((4050.-t)/300.));
                    text=if back {"집으로 돌아가는 길"}else{"환승역으로 이동"};
                }else if u>=30. && u<150. {
                    let v=(u-30.)/120.;
                    q=lerp_city(start,end,if back {1.-v}else{v});
                    q.0+=(n/4) as f32*1.25-1.25;
                    q.1+=if back {-lane}else{lane};
                    let u=((q.0-255.).min(485.-q.0)/60.).clamp(0.,1.);
                    let base=if bus {0.74}else{2.8};
                    y=base+(9.-base)*u*u*(3.-2.*u)+if bus {0.5}else{0.45};
                    text=if bus {"도시 순환버스 탑승"}else{"해솔 미래선 열차 탑승"};
                }else{
                    q=lerp_city(end,dest,((t-750.)/120.).min((3630.-t)/300.));
                    text=if back {"귀가편 대기"}else if future {"해솔 관광과 교류"}else{"미래시 관광과 교류"};
                }
            }
            let dx=q.0-p.pos[0];let dz=q.1-p.pos[2];
            if dx.abs()+dz.abs()>0.001 {p.yaw=dx.atan2(dz);}
            p.vel=if rest || y>0. { [0.;3] } else { [dx/dt,0.,dz/dt] };
            p.pos=[q.0,y,q.1];p.at_home=rest || q==home;
            p.hint=text.into();
            p.energy=(p.energy+dt*if rest {0.0003}else{-0.000055}).clamp(0.2,1.);
            if rest {continue}
            if guest && (crossed(750.)||crossed(3750.)){
                let fare=if bus {1200}else{2000};
                if p.wallet.money>=econ::RESERVE+fare {
                    p.wallet.money-=fare;self.factory_vault+=fare;self.factory_in+=fare;
                    self.city_books[0]+=fare;
                    self.record(DealKind::Buy,i,MERCHANT,None,if bus {"도시 버스"}else{"해솔 미래선"}.into(),-fare);
                }
            }
            if crossed(1800.) && self.rng.f32()<0.55*econ::shop_urge(self.pets[i].key) {
                let price=if guest {7500}else{2300};
                if self.pets[i].wallet.money>=econ::RESERVE+price {
                    self.pets[i].wallet.money-=price;
                    self.factory_vault+=price;self.factory_in+=price;
                    self.city_books[if guest==future {1}else{2}]+=price;
                    self.record(DealKind::Buy,i,MERCHANT,None,if guest==future {"해솔 특산품"}else{"미래 부품 상점"}.into(),-price);
                }
            }
        }
        if crossed(2400.) {
            for k in 0..12 {
                if !self.visiting[k] {continue;}
                let (a,b)=(44+k,100+k);
                if self.pets[a].at_home || self.pets[b].at_home {continue}
                let x=self.pets[a].pos;let y=self.pets[b].pos;
                if (x[0]-y[0]).hypot(x[2]-y[2])>2.5 {continue}
                for (i,j) in [(a,b),(b,a)]{
                    let p=&mut self.pets[i];
                    p.affinity[j]=(p.affinity[j]+0.18).min(1.);
                    set_state(p,2*VARIANT_COUNT,0.86);
                }
                let f=&mut self.families[k];
                f.visits=f.visits.saturating_add(1);
                if f.visits>=3 && f.born==0. && self.pets[a].affinity[b].min(self.pets[b].affinity[a])>=0.7 {
                    let profiles=crate::persona::roster();
                    for e in 0..6 {f.mix[e]=(profiles[a].mix[e]+profiles[b].mix[e])*0.5;}
                    f.born=self.clock;
                    self.push_log(a,b,format!("{}와 {}의 아이 별솔{} 탄생",self.pets[a].name,self.pets[b].name,k+1));
                }
            }
        }
    }
    pub fn city_json(&self)->String {
        let mut activities=[0usize;7];
        for i in 100..200 {
            let index=if self.pets[i].at_home {0}
            else if i<112 && self.visiting[i-100] {6}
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
        // Exercise a mutually accepted trip independently of invitation randomness.
        w.catch_up(300.);
        w.visiting.fill(true);
        w.catch_up(390.);
        assert!(w.pets[44].pos[0]>340. && w.pets[44].pos[0]<400.);
        assert_eq!(w.pets[44].pos[1],9.45);
        assert_eq!(w.pets[103].pos[1],9.5);
        w.catch_up(1800.);
        assert!(w.city_books.iter().all(|v|*v>0));
        assert!((w.total_money()-w.money_created()-initial).abs()<=2);
        assert_eq!(w.families[0].visits,1);
        for _ in 0..2 {
            w.catch_up(5010.);
            w.visiting[0]=true;
            w.catch_up(2190.);
        }
        let b=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        let profiles=crate::persona::roster();
        assert!(b.families[0].born>0.);
        for e in 0..6 {assert_eq!(b.families[0].mix[e],(profiles[44].mix[e]+profiles[100].mix[e])*0.5);}
        assert_eq!(b.city_books,w.city_books);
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
}
