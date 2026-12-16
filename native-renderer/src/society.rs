//! Native society alpha. Existing shared emotional brain + bounded learned action
//! values. This is an independent save, not a second writer to the legacy town.
use rust_pet::{brain::PetBrain,geography::{self as g,RegionId},states};
use serde::{Serialize,Deserialize};
use std::{fs,io::{self,Write},path::{Path,PathBuf}};
pub const COUNT:usize=12;
pub const CHAT_LIMIT:usize=24;
pub const MEMORY_LIMIT:usize=128;
pub const MARKET_LIMIT:usize=128;
pub const ACTIONS:usize=7;
fn default_need()->i16{80}
fn load_values<'de,D:serde::Deserializer<'de>>(d:D)->Result<[f32;ACTIONS],D::Error>{let v=Vec::<f32>::deserialize(d)?;pad_values(v).map_err(serde::de::Error::custom)}
fn pad_values(v:Vec<f32>)->Result<[f32;ACTIONS],&'static str>{if v.len()!=5&&v.len()!=ACTIONS{return Err("action value count");}let mut a=[0.;ACTIONS];a[..v.len()].copy_from_slice(&v);Ok(a)}
fn load_contexts<'de,D:serde::Deserializer<'de>>(d:D)->Result<[[f32;ACTIONS];4],D::Error>{let v=Vec::<Vec<f32>>::deserialize(d)?;if v.len()!=4{return Err(serde::de::Error::custom("context count"));}let mut a=[[0.;ACTIONS];4];for (i,row) in v.into_iter().enumerate(){a[i]=pad_values(row).map_err(serde::de::Error::custom)?;}Ok(a)}
const MAX_REGION:i64=499_000;
const SAVE:&str="society-v1.json";
#[derive(Clone,Copy,Debug,PartialEq,Eq,Serialize,Deserialize)]
pub enum Goal{Rest,Work,Trade,Explore,Share,Eat,Play}
impl Goal{
    pub fn index(self)->usize{match self{Self::Rest=>0,Self::Work=>1,Self::Trade=>2,Self::Explore=>3,Self::Share=>4,Self::Eat=>5,Self::Play=>6}}
    fn all()->[Self;ACTIONS]{[Self::Rest,Self::Work,Self::Trade,Self::Explore,Self::Share,Self::Eat,Self::Play]}
    fn text(self)->&'static str{match self{Self::Rest=>"푹 쉬어서 마음이 편안해",Self::Work=>"열심히 일해서 정말 뿌듯해",Self::Trade=>"물건을 팔아서 기뻐",Self::Explore=>"새로운 마을을 발견해서 신기해",Self::Share=>"친구가 도와줘서 고마워",Self::Eat=>"맛있는 밥을 먹어서 행복해",Self::Play=>"공원에서 신나게 놀았어"}}
}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Memory{pub tick:u64,pub goal:Goal,pub region:[i64;2],pub reward:i16,pub peer:Option<usize>}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Robot{
    pub id:usize,pub name:String,pub x:f64,pub z:f64,pub region:[i64;2],pub destination:[i64;2],
    pub energy:i16,pub credits:u32,pub goods:u16,pub skills:[u16;3],#[serde(deserialize_with="load_values")]pub values:[f32;ACTIONS],
    pub goal:Goal,pub mood:usize,pub memory:Vec<Memory>,pub visits:u32,pub actions:u32,pub shares:u32,
    pub cooldown:u8,
    #[serde(default)]pub conversations:Vec<Conversation>,
    #[serde(default,deserialize_with="load_contexts")]pub context_values:[[f32;ACTIONS];4],
    #[serde(default="default_need")]pub hunger:i16,
    #[serde(default="default_need")]pub fun:i16,
    #[serde(default)]pub meals:u32,#[serde(default)]pub plays:u32,
    #[serde(default)]pub local_target:Option<[f64;2]>,
    #[serde(default)]pub action_context:usize,
    #[serde(default)]pub shuttle:bool,
    #[serde(default)]pub rides:u32,
    #[serde(default)]pub knowledge_received:u32,
    #[serde(default)]pub knowledge:Vec<Lesson>,
    #[serde(default)]pub mind:crate::mind::Mind,
    #[serde(default)]pub last_intent:String,
    #[serde(default)]pub requested:Vec<usize>,
    #[serde(default)]pub travel_direction:Option<usize>,
    #[serde(default)]pub ride_seat:Option<u8>,
    #[serde(default)]pub ride_ticks:u8,
    #[serde(default)]pub carousel_rides:u32,
}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Conversation{pub text:String,pub mood:usize,pub taught:bool}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Lesson{pub text:String,pub mood:usize,pub teacher:usize}
#[derive(Clone,Debug,Serialize)]
pub struct Profile{pub id:usize,pub name:String,pub intent_parameters:usize,pub requested:Vec<usize>,pub carousel_rides:u32,pub intent_count:usize,pub lifetime_memories:u64,pub last_intent:String,pub intent_labels:Vec<String>,pub rides:u32,pub knowledge_received:u32,pub energy:i16,pub hunger:i16,pub fun:i16,pub meals:u32,pub plays:u32,pub credits:u32,pub goods:u16,pub skills:[u16;3],pub goal:Goal,pub mood:usize,pub mood_name:String,pub memories:usize,pub visits:u32,pub shares:u32,pub recent:Vec<Conversation>}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Market{pub region:[i64;2],pub credits:u32,pub goods:u32}
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct State{version:u32,pub tick:u64,pub robots:Vec<Robot>,pub markets:Vec<Market>,pub minted:u64,pub consumed:u64,#[serde(default)]pub training_runs:u32,#[serde(default)]pub training_accepted:u32,#[serde(default)]pub training_report:String}
#[derive(Clone,Copy,Debug,Serialize)]
pub struct Avatar{pub id:usize,pub x:f64,pub y:f64,pub z:f64,pub goal:Goal,pub mood:usize,pub moving:bool,pub yaw:f32,pub shuttle:bool,pub ride_seat:Option<u8>}
#[derive(Clone,Debug,Default,Serialize)]
pub struct Snapshot{pub tick:u64,pub avatars:Vec<Avatar>,pub credits:u64,pub memories:usize,pub visits:u64,pub shares:u64,pub actions:u64,pub markets:usize,pub profiles:Vec<Profile>,pub training_runs:u32,pub training_accepted:u32,pub training_report:String}
fn region_ok(r:[i64;2])->bool{r.iter().all(|x|(-MAX_REGION..=MAX_REGION).contains(x))}
fn town(r:[i64;2])->g::Settlement{g::settlement(RegionId(r[0],r[1]))}
fn hash(mut x:u64)->u64{x^=x>>30;x=x.wrapping_mul(0xbf58476d1ce4e5b9);x^=x>>27;x=x.wrapping_mul(0x94d049bb133111eb);x^(x>>31)}
fn roll(t:u64,id:usize,s:u64)->f32{(hash(t.wrapping_mul(0x9e3779b97f4a7c15)^id as u64^s)>>40) as f32/16777216.}
impl State{
    pub fn fresh()->Self{
        let roster=rust_pet::persona::roster();let robots=(0..COUNT).map(|id|{
            let region=[0,0];let s=town(region);
            Robot{id,name:roster[id].name.into(),x:s.x,z:s.z+((id as f64)-5.5)*2.,region,destination:region,
                energy:75+(id%5) as i16*4,credits:100,goods:0,skills:[10+(id%3) as u16*5,10,10],
                values:[0.;ACTIONS],goal:Goal::Work,mood:44,memory:Vec::new(),visits:0,actions:0,shares:0,cooldown:(id%4) as u8,conversations:Vec::new(),context_values:[[0.;ACTIONS];4],hunger:80,fun:80,meals:0,plays:0,local_target:None,action_context:0,shuttle:false,rides:0,knowledge_received:0,knowledge:Vec::new(),mind:crate::mind::Mind::default(),last_intent:String::new(),requested:Vec::new(),travel_direction:None,ride_seat:None,ride_ticks:0,carousel_rides:0}
        }).collect();
        Self{version:1,tick:0,robots,markets:vec![Market{region:[0,0],credits:500,goods:0}],minted:0,consumed:0,training_runs:0,training_accepted:0,training_report:String::new()}
    }
    pub fn valid(&self)->bool{
        self.version==1&&self.robots.len()==COUNT&&self.markets.len()<=MARKET_LIMIT&&self.tick<u64::MAX-10000
        &&self.robots.iter().enumerate().all(|(i,r)|r.id==i&&r.name.len()<=64&&r.x.is_finite()&&r.z.is_finite()
            &&r.x.abs()<1_024_000_000.&&r.z.abs()<1_024_000_000.&&region_ok(r.region)&&region_ok(r.destination)
            &&r.requested.len()<=3&&r.requested.iter().all(|g|*g<ACTIONS)&&r.travel_direction.map_or(true,|d|d<4)&&r.ride_seat.map_or(r.ride_ticks==0,|seat|seat<4&&r.ride_ticks>0&&r.ride_ticks<=24&&r.goal==Goal::Play)
            &&r.mind.valid()&&r.last_intent.chars().count()<=32&&r.knowledge.len()<=24&&r.knowledge.iter().all(|l|l.teacher<COUNT&&l.mood<states::STATE_COUNT&&l.text.chars().count()<=160)
            &&r.action_context<4&&(0..=100).contains(&r.hunger)&&(0..=100).contains(&r.fun)&&r.local_target.map_or(true,|p|p.iter().all(|v|v.is_finite()&&v.abs()<1_024_000_000.))
            &&(0..=100).contains(&r.energy)&&r.credits<=1_000_000&&r.goods<=100&&r.skills.iter().all(|v|*v<=1000)
            &&r.values.iter().all(|v|v.is_finite()&&v.abs()<=20.)&&r.mood<states::STATE_COUNT&&r.memory.len()<=MEMORY_LIMIT
            &&r.conversations.len()<=CHAT_LIMIT&&r.conversations.iter().all(|c|c.text.chars().count()<=160&&c.mood<states::STATE_COUNT)
            &&r.context_values.iter().flatten().all(|v|v.is_finite()&&v.abs()<=20.)
            &&r.memory.iter().all(|m|m.tick<=self.tick&&region_ok(m.region)&&m.peer.map_or(true,|p|p<COUNT)&&(-20..=20).contains(&m.reward)))
        &&self.robots.iter().filter_map(|r|r.ride_seat.map(|seat|(r.region,seat))).collect::<std::collections::HashSet<_>>().len()==self.robots.iter().filter(|r|r.ride_seat.is_some()).count()
        &&self.training_report.len()<=2048&&self.training_accepted<=self.training_runs
        &&self.markets.iter().all(|m|region_ok(m.region)&&m.credits<=1_000_000&&m.goods<=10_000)
        &&self.markets.iter().map(|m|m.region).collect::<std::collections::HashSet<_>>().len()==self.markets.len()
    }
    pub fn snapshot(&self)->Snapshot{
        Snapshot{tick:self.tick,avatars:self.robots.iter().map(|r|{
            let y=rust_pet::infinite_map::height(r.x,r.z);
            // Same water crossing elevation rule as native roads; avatars use a small
            // vertical offset above the analytic terrain (not collision simulation).
            let f=g::surface(r.x,r.z);
            let y=if f.river.min(f.lake)<12.{y.max(g::WATER_LEVEL+0.55+(1.-(f.river.min(f.lake)/12.).clamp(0.,1.))*1.3)}else{y};
            let target=r.local_target.or_else(||if r.goal==Goal::Explore&&r.destination!=r.region{let t=town(r.destination);Some([t.x,t.z])}else{None});
            let yaw=target.map(|p|((r.x-p[0]).atan2(r.z-p[1])) as f32).unwrap_or(r.id as f32*2.39996);
            Avatar{id:r.id,x:r.x,y:y+0.2,z:r.z,goal:r.goal,mood:r.mood,moving:target.is_some(),yaw,shuttle:r.shuttle&&r.local_target.is_none()&&r.region!=r.destination,ride_seat:r.ride_seat}
        }).collect(),credits:self.robots.iter().map(|r|r.credits as u64).sum(),memories:self.robots.iter().map(|r|r.memory.len()).sum(),visits:self.robots.iter().map(|r|r.visits as u64).sum(),shares:self.robots.iter().map(|r|r.shares as u64).sum(),actions:self.robots.iter().map(|r|r.actions as u64).sum(),markets:self.markets.len(),profiles:self.robots.iter().map(|r|Profile{id:r.id,name:r.name.clone(),intent_parameters:r.mind.parameters(),requested:r.requested.clone(),carousel_rides:r.carousel_rides,intent_count:r.mind.intents.len(),lifetime_memories:r.mind.total(),last_intent:r.last_intent.clone(),intent_labels:r.mind.intents.iter().map(|i|i.label.clone()).collect(),rides:r.rides,knowledge_received:r.knowledge_received,energy:r.energy,hunger:r.hunger,fun:r.fun,meals:r.meals,plays:r.plays,credits:r.credits,goods:r.goods,skills:r.skills,goal:r.goal,mood:r.mood,mood_name:states::EMOTIONS[r.mood/4].into(),memories:r.memory.len(),visits:r.visits,shares:r.shares,recent:r.conversations.iter().rev().take(4).cloned().collect()}).collect(),training_runs:self.training_runs,training_accepted:self.training_accepted,training_report:self.training_report.clone()}
    }
    pub fn total_credits(&self)->u64{self.robots.iter().map(|r|r.credits as u64).sum::<u64>()+self.markets.iter().map(|m|m.credits as u64).sum::<u64>()}
    fn market(&mut self,region:[i64;2])->Option<usize>{
        if let Some(i)=self.markets.iter().position(|m|m.region==region){return Some(i);}
        if self.markets.len()>=MARKET_LIMIT{return None;}
        self.markets.push(Market{region,credits:300,goods:0});self.minted+=300;Some(self.markets.len()-1)
    }
    fn context(r:&Robot)->usize{if r.energy<45{0}else if r.goods>=4{1}else if r.credits<100{2}else{3}}
    pub fn speak(&mut self,i:usize,text:&str,target:Option<usize>,brain:&mut PetBrain)->bool{
        if i>=self.robots.len()||target.is_some_and(|t|t>=states::STATE_COUNT){return false;}
        let text=text.trim().chars().take(160).collect::<String>();if text.is_empty(){return false;}
        let recognized=self.robots[i].mind.classify(&text).map(|(v,_)|(v.label.clone(),v.actions()));
        self.robots[i].last_intent=recognized.as_ref().map(|v|v.0.clone()).unwrap_or_default();
        if target.is_none(){if let Some((_,plan))=recognized{if !plan.is_empty(){self.robots[i].requested=plan;self.robots[i].travel_direction=None;}}}
        let result=if let Some(t)=target{brain.teach_pet(i,&text,t)}else{brain.hear_pet(i,&text)};
        let remembered=if target.is_none()&&!result.remembered{self.robots[i].knowledge.iter().rev().find(|l|l.text==text).map(|l|l.mood)}else{None};
        let r=&mut self.robots[i];r.mood=remembered.unwrap_or(result.state);
        if let Some(mood)=target{r.knowledge.retain(|l|l.text!=text);if r.knowledge.len()>=24{r.knowledge.remove(0);}r.knowledge.push(Lesson{text:text.clone(),mood,teacher:i});}
        if r.conversations.len()>=CHAT_LIMIT{r.conversations.remove(0);}
        r.conversations.push(Conversation{text,mood:r.mood,taught:target.is_some()});true
    }
    pub fn teach_intent(&mut self,i:usize,label:&str,text:&str)->bool{self.teach_plan(i,label,text,Vec::new())}
    pub fn teach_plan(&mut self,i:usize,label:&str,text:&str,plan:Vec<usize>)->bool{self.robots.get_mut(i).is_some_and(|r|r.mind.teach_plan(label,text,plan))}
    pub fn travel_request(&mut self,i:usize,direction:usize)->bool{if direction>=4{return false;}let Some(r)=self.robots.get_mut(i)else{return false;};if r.region!=r.destination{return false;}let v=[[1,0],[-1,0],[0,1],[0,-1]][direction];if !region_ok([r.region[0]+v[0],r.region[1]+v[1]]){return false;}r.travel_direction=Some(direction);r.requested=vec![Goal::Explore.index()];true}
    pub fn request_play(&mut self,i:usize)->bool{let Some(r)=self.robots.get_mut(i)else{return false;};r.travel_direction=None;r.requested=vec![Goal::Play.index()];true}
    fn choose(&self,i:usize)->Goal{
        let r=&self.robots[i];
        if r.energy<20{return Goal::Rest;}
        if r.hunger<26{return Goal::Eat;}
        if r.fun<20{return Goal::Play;}
        if r.goods>=8{return Goal::Trade;}
        let emotion=r.mood/4;
        let curiosity=if emotion==9||emotion==7{0.9}else{0.};
        let social=if [2,5,6,21].contains(&emotion){0.7}else{0.};
        let peer=self.robots.iter().any(|q|q.id!=i&&q.region==r.region&&q.goal!=Goal::Explore&&(q.x-r.x).hypot(q.z-r.z)<40.);
        let mut scores=[(100-r.energy) as f32/16.-1.,2.5+(100u32.saturating_sub(r.credits)) as f32/100.,
            if r.goods>0{2.+r.goods as f32/3.}else{-8.},
            1.9+curiosity+if r.visits==0{0.8}else{0.},
            if peer{2.0+social}else{-8.},(100-r.hunger) as f32/15.-1.,(100-r.fun) as f32/17.-1.];
        for j in 0..ACTIONS{scores[j]+=r.values[j]*0.14+r.context_values[Self::context(r)][j]*0.18+roll(self.tick,i,j as u64)*2.0;}
        if roll(self.tick,i,99)<0.10{let j=(roll(self.tick,i,100)*ACTIONS as f32) as usize;if scores[j]>-5.{return Goal::all()[j];}}
        Goal::all()[(0..ACTIONS).max_by(|a,b|scores[*a].total_cmp(&scores[*b])).unwrap()]
    }
    fn record(&mut self,i:usize,goal:Goal,reward:i16,peer:Option<usize>,brain:&mut PetBrain){
        let r=&mut self.robots[i];let j=goal.index();r.values[j]=(r.values[j]*0.88+reward as f32*0.12).clamp(-20.,20.);
        let context=r.action_context.min(3);let v=&mut r.context_values[context][j];*v=(*v*0.88+reward as f32*0.12).clamp(-20.,20.);
        r.actions=r.actions.saturating_add(1);
        if r.memory.len()>=MEMORY_LIMIT{r.memory.remove(0);}
        r.memory.push(Memory{tick:self.tick,goal,region:r.region,reward,peer});
        r.mind.remember(j,reward,self.tick,goal.text());
        let text=if reward<0{"일이 잘 안 풀려서 속상해"}else{goal.text()};
        r.mood=brain.hear_pet(i,text).state;
    }
    pub fn step(&mut self,brain:&mut PetBrain){
        self.tick+=1;
        // Keep market lookups bounded. Sharing uses a snapshot of partner skills,
        // avoiding mutable aliasing and making knowledge transfer deterministic.
        for i in 0..self.robots.len(){
            let r=&mut self.robots[i];
            if self.tick%12==0{r.hunger=(r.hunger-1).max(0);}
            if self.tick%16==0{r.fun=(r.fun-1).max(0);}
            if r.ride_ticks>0{
                r.ride_ticks-=1;if r.ride_ticks==0{r.ride_seat=None;r.carousel_rides=r.carousel_rides.saturating_add(1);r.plays=r.plays.saturating_add(1);r.fun=(r.fun+50).min(100);r.energy=(r.energy-4).max(0);r.cooldown=5;let p=g::amenity_sites(town(r.region))[1];r.x=p[0];r.z=p[1]-6.;self.record(i,Goal::Play,8,None,brain);}continue;
            }
            let arrived=if let Some(p)=r.local_target{
                let dx=p[0]-r.x;let dz=p[1]-r.z;let dist=dx.hypot(dz);
                if dist>3.{r.x+=dx/dist*3.;r.z+=dz/dist*3.;continue;}
                r.x=p[0];r.z=p[1];r.local_target=None;true
            }else{false};
            if self.robots[i].goal==Goal::Explore&&self.robots[i].destination!=self.robots[i].region{
                let r=&mut self.robots[i];let s=town(r.destination);
                // Adjacent regions have centers on the same trunk road axis.
                let dx=s.x-r.x;let dz=s.z-r.z;let dist=dx.hypot(dz);
                let speed=if r.shuttle{28.}else{7.};if dist<=speed{
                    r.x=s.x;r.z=s.z;r.region=r.destination;if r.shuttle{r.rides=r.rides.saturating_add(1);}r.shuttle=false;r.visits=r.visits.saturating_add(1);
                    r.skills[1]=r.skills[1].saturating_add(5).min(1000);r.energy=(r.energy-8).max(0);
                    r.cooldown=2;self.record(i,Goal::Explore,8,None,brain);
                }else{r.x+=dx/dist*speed;r.z+=dz/dist*speed;}
                continue;
            }
            if !arrived{
                if self.robots[i].cooldown>0{self.robots[i].cooldown-=1;continue;}
                let natural=self.choose(i);let r=&mut self.robots[i];
                let urgent=r.energy<20||r.hunger<26;
                let goal=if !urgent&&!r.requested.is_empty(){Goal::all()[r.requested.remove(0)]}else{natural};r.goal=goal;r.action_context=Self::context(r);
                let c=town(r.region);
                let target=match goal{Goal::Eat=>Some([c.x+20.,c.z+4.]),Goal::Play=>Some([c.x-24.,c.z+13.]),Goal::Work=>Some([c.x,c.z+16.]),Goal::Trade=>Some([c.x,c.z-16.]),_=>None};
                if let Some(p)=target{if (p[0]-r.x).hypot(p[1]-r.z)>1.{r.local_target=Some(p);continue;}}
            }
            let goal=self.robots[i].goal;let region=self.robots[i].region;
            match goal{
                Goal::Explore=>{
                    let dirs=[[1,0],[-1,0],[0,1],[0,-1]];
                    let direction=self.robots[i].travel_direction.take().unwrap_or((roll(self.tick,i,4)*4.) as usize);let v=dirs[direction];
                    let next=[region[0]+v[0],region[1]+v[1]];
                    if region_ok(next){let r=&mut self.robots[i];r.destination=next;r.shuttle=r.credits>=12;if r.shuttle{r.credits-=12;self.consumed+=12;}let c=town(region);r.local_target=Some([c.x,c.z]);continue;}
                    self.record(i,goal,-2,None,brain);
                }
                Goal::Rest=>{
                    let r=&mut self.robots[i];r.energy=(r.energy+28).min(100);let cost=r.credits.min(2);
                    r.credits-=cost;self.consumed+=cost as u64;r.cooldown=4;self.record(i,goal,5,None,brain);
                }
                Goal::Work=>{
                    let r=&mut self.robots[i];r.energy=(r.energy-9).max(0);r.goods=(r.goods+1+(r.skills[0]/100).min(3)).min(100);
                    let wage=(6+(r.skills[0]/50) as u32).min(1_000_000-r.credits);
                    r.credits+=wage;self.minted+=wage as u64;r.skills[0]=(r.skills[0]+2).min(1000);r.cooldown=3;
                    self.record(i,goal,6,None,brain);
                }
                Goal::Trade=>{
                    let market=self.market(region);
                    let r=&mut self.robots[i];let mut reward=-2;
                    if let Some(m)=market{let m=&mut self.markets[m];let price=5+(m.goods<20) as u32*3;
                        let count=(r.goods as u32).min(4).min(m.credits/price).min(10_000-m.goods).min((1_000_000-r.credits)/price);
                        if count>0{r.goods-=count as u16;r.credits+=count*price;m.credits-=count*price;m.goods+=count;r.skills[2]=(r.skills[2]+3).min(1000);reward=8;}
                    }
                    r.energy=(r.energy-3).max(0);r.cooldown=3;self.record(i,goal,reward,None,brain);
                }
                Goal::Eat=>{
                    let r=&mut self.robots[i];let cost=r.credits.min(5);r.credits-=cost;self.consumed+=cost as u64;
                    r.hunger=(r.hunger+if cost>=5{48}else{22}).min(100);r.meals=r.meals.saturating_add(1);r.energy=(r.energy+5).min(100);r.cooldown=3;
                    self.record(i,goal,if cost>=5{7}else{2},None,brain);
                }
                Goal::Play=>{
                    let seat=(0u8..4).find(|seat|!self.robots.iter().any(|r|r.region==region&&r.ride_seat==Some(*seat)));
                    let r=&mut self.robots[i];
                    if let Some(seat)=seat{if r.credits>=2{r.credits-=2;self.consumed+=2;let p=g::amenity_sites(town(region))[1];r.x=p[0]-4.;r.z=p[1]+3.;r.ride_seat=Some(seat);r.ride_ticks=24;continue;}}
                    let cost=r.credits.min(2);r.credits-=cost;self.consumed+=cost as u64;
                    r.fun=(r.fun+42).min(100);r.plays=r.plays.saturating_add(1);r.energy=(r.energy-4).max(0);r.cooldown=5;
                    self.record(i,goal,6,None,brain);
                }
                Goal::Share=>{
                    let peer=self.robots.iter().filter(|q|q.id!=i&&q.region==region&&q.goal!=Goal::Explore&&(q.x-self.robots[i].x).hypot(q.z-self.robots[i].z)<40.)
                        .max_by_key(|q|q.skills.iter().sum::<u16>()).map(|q|(q.id,q.skills));
                    if let Some((j,skills))=peer{
                        let r=&mut self.robots[i];for k in 0..3{if skills[k]>r.skills[k]{r.skills[k]+=(skills[k]-r.skills[k]).min(3);}}
                        r.shares=r.shares.saturating_add(1);r.energy=(r.energy-2).max(0);r.cooldown=3;
                        brain.absorb(i,j,0.025);
                        let lesson=self.robots[j].knowledge.iter().rev().find(|l|!self.robots[i].knowledge.iter().any(|k|k.text==l.text)).cloned();
                        if let Some(l)=lesson{let r=&mut self.robots[i];if r.knowledge.len()>=24{r.knowledge.remove(0);}r.knowledge.push(l);r.knowledge_received=r.knowledge_received.saturating_add(1);}
                        let concept=self.robots[j].mind.intents.iter().find(|v|!self.robots[i].mind.intents.iter().any(|k|k.label==v.label)).cloned();
                        if let Some(v)=concept{if let Some(e)=v.examples.first(){let _=self.robots[i].mind.teach_plan(&v.label,e,v.actions());}}
                        self.record(i,goal,5,Some(j),brain);
                    }else{self.record(i,goal,-2,None,brain);}
                }
            }
        }
        // Goods are consumed by the local community; replenish treasury by a
        // recorded production dividend, not an untracked money transfer.
        if self.tick%20==0{for m in &mut self.markets{let n=m.goods.min(3);m.goods-=n;let add=(n*4).min(1_000_000-m.credits);m.credits+=add;self.minted+=add as u64;}}
    }
}
fn checksum(bytes:&[u8])->u64{bytes.iter().fold(0xcbf29ce484222325u64,|h,b|(h^*b as u64).wrapping_mul(0x100000001b3))}
pub fn load(dir:&Path)->io::Result<State>{
    let path=dir.join(SAVE);if fs::metadata(&path)?.len()>16_000_000{return Err(io::Error::new(io::ErrorKind::InvalidData,"society save too large"));}
    let raw=fs::read(path)?;let at=raw.iter().position(|b|*b==b'\n').ok_or_else(||io::Error::new(io::ErrorKind::InvalidData,"save header"))?;
    let expected=std::str::from_utf8(&raw[..at]).ok().and_then(|v|u64::from_str_radix(v,16).ok());
    let body=&raw[at+1..];if expected!=Some(checksum(body)){return Err(io::Error::new(io::ErrorKind::InvalidData,"save checksum"));}
    let mut s:State=serde_json::from_slice(body).map_err(|e|io::Error::new(io::ErrorKind::InvalidData,e))?;
    if !s.valid(){return Err(io::Error::new(io::ErrorKind::InvalidData,"save bounds"));}for r in &mut s.robots{r.mind.rebuild_missing_weights();}Ok(s)
}
pub fn save(dir:&Path,s:&State)->io::Result<()>{
    if !s.valid(){return Err(io::Error::new(io::ErrorKind::InvalidData,"invalid society"));}
    fs::create_dir_all(dir)?;let body=serde_json::to_vec(s).map_err(|e|io::Error::new(io::ErrorKind::InvalidData,e))?;
    let tmp=dir.join(".society-v1.tmp");let mut f=fs::File::create(&tmp)?;
    writeln!(f,"{:016x}",checksum(&body))?;f.write_all(&body)?;f.sync_all()?;drop(f);
    fs::rename(tmp,dir.join(SAVE))?;
    #[cfg(unix)]fs::File::open(dir)?.sync_all()?;
    Ok(())
}
/// Worker owns the only mutable neural model and economy. Queue holds one tick;
/// snapshots are replaced instead of accumulating. Drop flushes state and joins.
pub enum Work{Tick,Speak(usize,String,Option<usize>),TeachIntent(usize,String,String,Vec<usize>),Travel(usize,usize),Play(usize),Train}
pub struct Society{tx:Option<std::sync::mpsc::SyncSender<Work>>,latest:std::sync::Arc<std::sync::Mutex<Snapshot>>,join:Option<std::thread::JoinHandle<()>>}
impl Society{
    pub fn start(dir:Option<PathBuf>)->Self{
        let (tx,rx)=std::sync::mpsc::sync_channel(1);
        let latest=std::sync::Arc::new(std::sync::Mutex::new(State::fresh().snapshot()));let out=latest.clone();
        let join=std::thread::spawn(move||{
            let dir=dir.filter(|d|fs::create_dir_all(d).is_ok());
            let mut writable=true;
            let mut s=match dir.as_deref().map(load){Some(Ok(s))=>s,Some(Err(e)) if e.kind()!=io::ErrorKind::NotFound=>{
                // Preserve damaged data, do not silently overwrite it.
                log::error!("GTP society save rejected: {e}; running read-only");writable=false;State::fresh()
            },_=>State::fresh()};
            let mut brain=if writable{dir.as_deref().map(PetBrain::open).unwrap_or_else(PetBrain::in_memory)}else{PetBrain::in_memory()};
            log::info!("GTP society: {} robots, {} shared model parameters",s.robots.len(),brain.param_count());
            if let Ok(mut v)=out.lock(){*v=s.snapshot();}
            let flush=|s:&State,b:&mut PetBrain|{if writable{if let Some(d)=dir.as_deref(){if let Err(e)=save(d,s){log::error!("GTP society save: {e}");}if let Err(e)=b.save_if_dirty(){log::error!("GTP brain save: {e}");}}}};
            while let Ok(work)=rx.recv(){
                let mut persist=false;
                match work{
                    Work::Tick=>{s.step(&mut brain);persist=s.tick%80==0;}
                    Work::Speak(i,text,target)=>{persist=s.speak(i,&text,target,&mut brain);}
                    Work::TeachIntent(i,label,text,plan)=>{persist=s.teach_plan(i,&label,&text,plan);}
                    Work::Travel(i,d)=>{persist=s.travel_request(i,d);}
                    Work::Play(i)=>{persist=s.request_play(i);}
                    Work::Train=>{
                        let r=brain.self_improve(1,16,0.15);
                        s.training_runs=s.training_runs.saturating_add(1);
                        if r.gate.accepted{s.training_accepted=s.training_accepted.saturating_add(1);}
                        s.training_report=PetBrain::describe_self_improve(&r);persist=true;
                    }
                }
                if let Ok(mut v)=out.lock(){*v=s.snapshot();}if persist{flush(&s,&mut brain);}
            }
            flush(&s,&mut brain);
        });
        Self{tx:Some(tx),latest,join:Some(join)}
    }
    pub fn tick(&self){let _=self.submit(Work::Tick);}
    pub fn submit(&self,work:Work)->bool{self.tx.as_ref().is_some_and(|tx|tx.try_send(work).is_ok())}
    pub fn snapshot(&self)->Snapshot{self.latest.lock().map(|s|s.clone()).unwrap_or_default()}
}
impl Drop for Society{fn drop(&mut self){self.tx.take();if let Some(j)=self.join.take(){let _=j.join();}}}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn taught_action_plan_and_ride(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();
        for r in s.robots.iter_mut().skip(1){r.cooldown=255;}
        assert!(s.teach_plan(0,"즐거운 하루","밥먹고 놀자",vec![5,6]));
        assert!(s.speak(0,"밥먹고 놀자",None,&mut b));assert_eq!(s.robots[0].requested,vec![5,6]);
        let money=s.total_credits();for _ in 0..120{s.step(&mut b);}
        assert!(s.robots[0].meals>0&&s.robots[0].carousel_rides>0);assert!(s.valid());assert_eq!(s.total_credits()+s.consumed,money+s.minted);
    }
    #[test]fn expandable_intents_in_live_society(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();
        assert!(s.teach_intent(0,"날씨 질문","오늘 날씨 알려줘"));
        assert!(s.speak(0,"오늘 날씨 알려줘",None,&mut b));
        assert_eq!(s.snapshot().profiles[0].last_intent,"날씨 질문");
        for _ in 0..300{s.step(&mut b);}
        assert!(s.robots.iter().any(|r|r.mind.total()>0));assert!(s.valid());
    }
    #[test]fn human_lesson_is_retained_and_shuttle_accounted(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();
        assert!(s.speak(0,"새로운 마을이 좋아",Some(5),&mut b));
        assert_eq!(s.robots[0].knowledge[0].mood,5);
        let old=s.total_credits();for _ in 0..1200{s.step(&mut b);}
        assert_eq!(s.total_credits()+s.consumed,old+s.minted);
        assert!(s.robots.iter().any(|r|r.rides>0));assert!(s.valid());
    }
    #[test]fn old_action_values_and_needs_migrate(){
        let s=State::fresh();let mut v=serde_json::to_value(&s).unwrap();
        for r in v["robots"].as_array_mut().unwrap(){
            r["values"]=serde_json::json!([1.,2.,3.,4.,5.]);r["context_values"]=serde_json::json!(vec![vec![1.,2.,3.,4.,5.];4]);
            for k in ["hunger","fun","meals","plays","local_target","action_context"]{r.as_object_mut().unwrap().remove(k);}
        }
        let loaded:State=serde_json::from_value(v).unwrap();assert!(loaded.valid());assert_eq!(loaded.robots[0].values,[1.,2.,3.,4.,5.,0.,0.]);assert_eq!(loaded.robots[0].hunger,80);
    }
    #[test]fn residents_visit_cafe_and_park(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();
        s.robots[0].hunger=0;s.robots[0].cooldown=0;s.robots[1].fun=0;s.robots[1].cooldown=0;
        let total=s.total_credits();for _ in 0..80{s.step(&mut b);}
        assert!(s.robots[0].meals>0&&s.robots[1].plays>0);assert_eq!(s.total_credits()+s.consumed,total+s.minted);assert!(s.valid());
    }
    #[test]fn player_teaching_and_context_learning(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();
        assert!(s.speak(0,"새로운 친구를 만났어",Some(5),&mut b));
        assert!(s.speak(0,"새로운 친구를 만났어",None,&mut b));assert_eq!(s.robots[0].mood,5);
        assert!(!s.speak(COUNT,"invalid",None,&mut b));
        for _ in 0..100{s.step(&mut b);}
        assert!(s.robots.iter().any(|r|r.context_values.iter().flatten().any(|v|v.abs()>0.01)));
        assert_eq!(s.snapshot().profiles[0].recent.len(),2);assert!(s.valid());
    }
    #[test]fn economy_and_learning(){
        let mut s=State::fresh();let mut b=PetBrain::in_memory();let initial=s.total_credits();
        for _ in 0..1200{s.step(&mut b);}
        assert!(s.valid());assert_eq!(s.total_credits()+s.consumed,initial+s.minted);
        assert!(s.robots.iter().any(|r|r.visits>0));assert!(s.robots.iter().any(|r|r.shares>0));
        assert!(s.robots.iter().any(|r|r.values.iter().any(|v|v.abs()>0.1)));assert!(s.snapshot().actions>0);
        assert!(s.robots.iter().all(|r|r.memory.len()<=MEMORY_LIMIT));
    }
    #[test]fn durable_and_corrupt(){
        let d=std::env::temp_dir().join(format!("gtp-society-test-{}",std::process::id()));
        let _=fs::remove_dir_all(&d);let s=State::fresh();save(&d,&s).unwrap();assert_eq!(load(&d).unwrap(),s);
        fs::write(d.join(SAVE),b"bad").unwrap();assert!(load(&d).is_err());fs::remove_dir_all(d).unwrap();
    }
    #[test]fn worker_restart_and_corruption_preservation(){
        let d=std::env::temp_dir().join(format!("gtp-worker-test-{}",std::process::id()));
        let _=fs::remove_dir_all(&d);
        let await_tick=|s:&Society,min:u64|{
            let start=std::time::Instant::now();
            while s.snapshot().tick<min{
                assert!(start.elapsed()<std::time::Duration::from_secs(15),"worker did not advance");
                s.tick();std::thread::sleep(std::time::Duration::from_millis(10));
            }
        };
        {let s=Society::start(Some(d.clone()));await_tick(&s,20);assert!(s.snapshot().actions>0);}
        let before=load(&d).unwrap();assert!(before.tick>=20);
        {let s=Society::start(Some(d.clone()));await_tick(&s,before.tick+10);}
        let after=load(&d).unwrap();assert!(after.tick>=before.tick+10);
        assert!(after.snapshot().actions>=before.snapshot().actions);
        fs::write(d.join(SAVE),b"preserve damaged save").unwrap();
        {let s=Society::start(Some(d.clone()));await_tick(&s,2);}
        assert_eq!(fs::read(d.join(SAVE)).unwrap(),b"preserve damaged save");
        fs::remove_dir_all(d).unwrap();
    }
    #[test]fn travel_on_trunk(){
        for shuttle in [false,true]{
            let mut s=State::fresh();let mut b=PetBrain::in_memory();let dest=town([1,0]);
            let r=&mut s.robots[0];r.goal=Goal::Explore;r.destination=[1,0];r.z=1024.;r.shuttle=shuttle;
            let distance=(dest.x-r.x).hypot(dest.z-r.z);let speed=if shuttle{28.}else{7.};
            let ticks=(distance/speed).ceil() as usize;
            for n in 0..ticks{ s.step(&mut b);
                if n+1<ticks{assert_eq!(s.robots[0].region,[0,0]);}
            }
            assert_eq!(s.robots[0].region,[1,0]);assert_eq!(s.robots[0].visits,1);
            assert!((s.robots[0].x-dest.x).abs()<1e-6);assert!((s.robots[0].z-dest.z).abs()<1e-6);
            assert_eq!(s.robots[0].rides,u32::from(shuttle));
        }
    }
}
