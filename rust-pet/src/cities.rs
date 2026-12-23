// Shared coordinates with mirae.js. Children are dependants, outside the adult
// wallet and actor index space, so old IDs never change.
#[derive(Clone,Copy,Default)]
pub struct Family {
    pub visits:u8,
    pub born:f32,
    pub reaction:u8,
    pub mix:[f32;6],
}
fn scheduled(i:usize)->bool { (44..56).contains(&i) || i>=100 }
type Point=(f32,f32);
fn lerp_city(a:Point,b:Point,t:f32)->Point {
    let u=t.clamp(0.,1.);
    (a.0+(b.0-a.0)*u,a.1+(b.1-a.1)*u)
}
fn station(east:bool,bus:bool)->Point {
    (if east {500.} else {240.},if bus {-50.} else {-110.})
}
fn commute_place(east:bool,n:usize)->Point {
    let angle=std::f32::consts::TAU*n as f32/12.;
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
        for i in (44..56).chain(100..200) {
            let future=i>=100;
            let n=if future {i-100} else {i-44};
            let guest=n<12 && (n+day)%2==future as usize;
            let bus=n%4>=2;
            let p=&mut self.pets[i];
            let home=(p.home_x,p.home_z);
            let mut y=0.;
            let mut text="집에서 충전 중";
            let mut q=home;
            let rest=t>=5100. || p.stay_until>self.clock;
            if !rest && n<12 {
                let dest=commute_place(if guest {!future} else {future},n);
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
                    y=if bus {1.24}else{3.25};
                    text=if bus {"도시 순환버스 탑승"}else{"해솔 미래선 열차 탑승"};
                }else{
                    q=lerp_city(end,dest,((t-750.)/120.).min((3630.-t)/300.));
                    text=if back {"귀가편 대기"}else if future {"해솔 관광과 교류"}else{"미래시 출근과 교류"};
                }
            }else if !rest {
                let (cx,cz)=crate::east::center(crate::east::district(i-33));
                let a=crate::east::angle(i-33)+t/190.;
                let plaza=(cx+15.*a.sin(),cz+15.*a.cos());
                let work=(cx+(n%5) as f32*2.-4.,if cz< -100. {-130.}else{-90.});
                let commute=((t-400.)/250.).min((3800.-t)/300.).clamp(0.,1.);
                q=lerp_city(home,lerp_city(plaza,work,commute),(t/300.).min((5100.-t)/450.));
                text=if commute>0.9 {"미래시 연구·제작 근무"}else{"근린공원 산책"};
            }
            let dx=q.0-p.pos[0];let dz=q.1-p.pos[2];
            if dx.abs()+dz.abs()>0.001 {p.yaw=dx.atan2(dz);}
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
            if crossed(1800.) {
                let price=if guest {7500}else{2300};
                if self.pets[i].wallet.money>=econ::RESERVE+price {
                    self.pets[i].wallet.money-=price;
                    self.factory_vault+=price;self.factory_in+=price;
                    self.city_books[if guest==future {1}else{2}]+=price;
                    self.record(DealKind::Buy,i,MERCHANT,None,if guest==future {"해솔 특산품"}else{"미래 부품 상점"}.into(),-price);
                }
            }
            if crossed(2850.) && n%3!=0 && !self.pets[i].wallet.has_car()
                && self.pets[i].wallet.money>econ::Plan::Car(1).price()+econ::RESERVE {
                self.tune_car_inner(i,0);
            }
            if crossed(3000.) && (future || guest) {
                let wage=self.factory_vault.min(3500).max(0);
                if wage>0 {
                    self.factory_vault-=wage;self.pets[i].wallet.money+=wage;self.pets[i].wallet.jobs+=1;
                    self.record(DealKind::Job,i,MERCHANT,None,"도시 협력 일자리".into(),wage);
                }
            }
        }
        if crossed(2400.) {
            for k in 0..12 {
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
        let kids=self.families.iter().enumerate().filter(|(_,f)|f.born>0.).map(|(k,f)|{
            let style=(0..6).max_by(|&a,&b|f.mix[a].total_cmp(&f.mix[b])).unwrap();
            format!(r#"{{"k":{},"born":{},"style":"{}","mix":{:?},"reaction":"{}"}}"#,k,f.born,crate::persona::STYLE_NAMES[style],f.mix,crate::states::EMOTIONS[f.reaction as usize])
        }).collect::<Vec<_>>().join(",");
        format!(r#""city":{{"books":{:?},"children":[{}]}},"#,self.city_books,kids)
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
        w.catch_up(690.);
        assert!(w.pets[44].pos[0]>340. && w.pets[44].pos[0]<400.);
        assert_eq!(w.pets[44].pos[1],3.25);
        assert_eq!(w.pets[103].pos[1],1.24);
        w.catch_up(1800.);
        assert!(w.city_books.iter().all(|v|*v>0));
        assert!((w.total_money()-w.money_created()-initial).abs()<=2);
        assert_eq!(w.families[0].visits,1);
        w.catch_up(14400.);
        let b=crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        let profiles=crate::persona::roster();
        assert!(b.families[0].born>0.);
        for e in 0..6 {assert_eq!(b.families[0].mix[e],(profiles[44].mix[e]+profiles[100].mix[e])*0.5);}
        assert_eq!(b.city_books,w.city_books);
    }
}
