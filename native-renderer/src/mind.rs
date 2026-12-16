//! Expandable, bounded intent registry and consolidated episodic statistics.
//! This is a separate online classifier, not a new output layer in the emotional network.
use serde::{Serialize,Deserialize};
use std::collections::BTreeSet;
pub const MAX_INTENTS:usize=128;
pub const MAX_EXAMPLES:usize=8;
pub const INPUTS:usize=128;
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Intent{pub label:String,pub examples:Vec<String>,pub evidence:u32,pub goal:Option<usize>,#[serde(default)]pub weights:Vec<f32>,#[serde(default)]pub plan:Vec<usize>}
#[derive(Clone,Debug,Default,PartialEq,Serialize,Deserialize)]
pub struct Mind{pub intents:Vec<Intent>,pub episodes:[Aggregate;7],#[serde(default)]pub transitions:[[u16;7];7],#[serde(default)]pub previous:Option<usize>}
#[derive(Clone,Copy,Debug,Default,PartialEq,Serialize,Deserialize)]
pub struct Aggregate{pub count:u32,pub reward_sum:i64,pub last_tick:u64}
fn clean(text:&str,n:usize)->String{text.trim().chars().take(n).collect()}
fn key(text:&str)->String{text.to_lowercase().chars().filter(|c|c.is_alphanumeric()).collect()}
fn grams(text:&str)->BTreeSet<String>{
    let c:Vec<char>=key(text).chars().collect();let mut s=BTreeSet::new();
    for w in c.windows(2){s.insert(w.iter().collect());}s
}
fn score(a:&str,b:&str)->f32{
    let ka=key(a);let kb=key(b);if ka.is_empty()||kb.is_empty(){return 0.;}if ka==kb{return 1.;}
    let a=grams(a);let b=grams(b);let n=a.union(&b).count();if n==0{0.}else{a.intersection(&b).count() as f32/n as f32}
}
// Expandable single-layer intent network: normalized hashed bigrams feed one
// learned prototype neuron per label. New labels append weights without
// changing existing neurons; this is separate from the emotional network.
fn features(text:&str)->Vec<f32>{
    let mut x=vec![0.;INPUTS];
    for g in grams(text){let h=g.bytes().fold(2166136261u32,|h,b|(h^b as u32).wrapping_mul(16777619));x[h as usize%INPUTS]+=1.;}
    normalize(&mut x);x
}
fn normalize(x:&mut [f32]){let n=x.iter().map(|v|v*v).sum::<f32>().sqrt();if n>0.{for v in x{*v/=n;}}}
fn fit(examples:&[String])->Vec<f32>{let mut w=vec![0.;INPUTS];for e in examples{for (v,x) in w.iter_mut().zip(features(e)){*v+=x;}}normalize(&mut w);w}
impl Intent{
    pub fn actions(&self)->Vec<usize>{if self.plan.is_empty(){self.goal.into_iter().collect()}else{self.plan.clone()}}
    fn activation(&self,x:&[f32])->f32{
        if self.weights.len()==INPUTS{self.weights.iter().zip(x).map(|(w,v)|w*v).sum()}else{fit(&self.examples).iter().zip(x).map(|(w,v)|w*v).sum()}
    }
}
impl Mind{
    pub fn valid(&self)->bool{
        self.intents.len()<=MAX_INTENTS&&self.intents.iter().all(|i|!key(&i.label).is_empty()&&i.label.chars().count()<=32&&!i.examples.is_empty()&&i.examples.len()<=MAX_EXAMPLES&&i.examples.iter().all(|e|!key(e).is_empty()&&e.chars().count()<=160)&&i.goal.map_or(true,|g|g<7)&&i.plan.len()<=3&&i.plan.iter().all(|g|*g<7)&&(i.weights.is_empty()||i.weights.len()==INPUTS&&i.weights.iter().all(|w|w.is_finite()&&*w>=0.&&*w<=1.01)))
        &&self.intents.iter().map(|i|key(&i.label)).collect::<BTreeSet<_>>().len()==self.intents.len()
        &&self.previous.map_or(true,|v|v<7)&&self.episodes.iter().all(|e|e.reward_sum.unsigned_abs()<=e.count as u64*20)
    }
    pub fn teach(&mut self,label:&str,example:&str,goal:Option<usize>)->bool{self.teach_plan(label,example,goal.into_iter().collect())}
    pub fn teach_plan(&mut self,label:&str,example:&str,plan:Vec<usize>)->bool{
        if plan.len()>3||plan.iter().any(|g|*g>=7){return false;}let goal=if plan.len()==1{Some(plan[0])}else{None};
        let label=clean(label,32);let example=clean(example,160);
        if key(&label).is_empty()||key(&example).is_empty()||goal.is_some_and(|g|g>=7){return false;}
        let existing=self.intents.iter().position(|i|key(&i.label)==key(&label));
        // Never silently learn the same exact example under two different labels.
        if self.intents.iter().enumerate().any(|(j,i)|Some(j)!=existing&&i.examples.iter().any(|e|key(e)==key(&example))){return false;}
        if let Some(j)=existing{
            let i=&mut self.intents[j];if i.actions()!=plan{return false;}
            if i.examples.iter().any(|e|key(e)==key(&example)){return false;}
            if i.examples.len()>=MAX_EXAMPLES{return false;}
            i.examples.push(example);i.weights=fit(&i.examples);i.evidence=i.evidence.saturating_add(1);return true;
        }
        if self.intents.len()>=MAX_INTENTS{return false;}
        let examples=vec![example];let weights=fit(&examples);self.intents.push(Intent{label,examples,evidence:1,goal,weights,plan});true
    }
    pub fn classify(&self,text:&str)->Option<(&Intent,f32)>{
        let k=key(text);if k.is_empty(){return None;}
        if let Some(i)=self.intents.iter().find(|i|i.examples.iter().any(|e|key(e)==k)){return Some((i,1.));}
        let input=features(text);
        let mut scores:Vec<_>=self.intents.iter().map(|i|{let lexical=i.examples.iter().map(|e|score(e,text)).fold(0.,f32::max);let neural=i.activation(&input);(i,0.65*lexical+0.35*neural)}).collect();
        scores.sort_by(|a,b|b.1.total_cmp(&a.1));
        let (i,s)=*scores.first()?;let second=scores.get(1).map_or(0.,|v|v.1);
        if s>=0.62&&s-second>=0.12{Some((i,s))}else{None}
    }
    pub fn remember(&mut self,goal:usize,reward:i16,tick:u64,phrase:&str){
        if goal>=7{return;}
        let previous=self.previous;self.previous=if reward>=3{Some(goal)}else{None};
        if reward>=3{if let Some(a)=previous{if a!=goal{let n=&mut self.transitions[a][goal];*n=n.saturating_add(1);if *n==3{let names=["휴식","생산","거래","탐험","공유","식사","놀이"];let label=format!("연속:{}→{}",names[a],names[goal]);let phrase=format!("{}하고 {}하기",names[a],names[goal]);let _=self.teach_plan(&label,&phrase,vec![a,goal]);}}}}
        let e=&mut self.episodes[goal];
        if e.count<u32::MAX{e.count+=1;e.reward_sum+=reward.clamp(-20,20) as i64;}
        e.last_tick=tick;
        // Only observed successful repeated actions create autonomous concepts.
        // They map to known executable goals, not invented game capabilities.
        if e.count>=3&&e.reward_sum>=e.count as i64*3{
            let labels=["경험:휴식","경험:생산","경험:거래","경험:탐험","경험:공유","경험:식사","경험:놀이"];
            let _=self.teach(labels[goal],phrase,Some(goal));
        }
    }
    pub fn rebuild_missing_weights(&mut self){for i in &mut self.intents{if i.weights.is_empty(){i.weights=fit(&i.examples);}}}
    pub fn parameters(&self)->usize{self.intents.len()*INPUTS}
    pub fn total(&self)->u64{self.episodes.iter().map(|e|e.count as u64).sum()}
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn new_labels_and_abstention(){let mut m=Mind::default();assert!(m.teach("충전소 요청","충전소에 가고 싶어요",None));assert!(m.teach("충전소 요청","충전소에 가고 싶어",None));assert!(m.teach("정원 관찰","정원을 관찰하자",None));assert_eq!(m.classify("충전소에 가고 싶어").unwrap().0.label,"충전소 요청");assert!(m.classify("전혀 모르는 문장").is_none());assert!(!m.teach("충돌","정원을 관찰하자",None));assert!(m.valid());}
    #[test]fn network_grows_and_discovers_sequences(){
        let mut m=Mind::default();assert_eq!(m.parameters(),0);
        assert!(m.teach_plan("일하고 먹기","일하고 식사하자",vec![1,5]));assert_eq!(m.parameters(),INPUTS);
        assert_eq!(m.classify("일하고 식사하자").unwrap().0.actions(),vec![1,5]);
        for t in 0..3{m.remember(1,6,t*2,"일했어");m.remember(5,6,t*2+1,"식사했어");}
        assert!(m.intents.iter().any(|i|i.actions()==vec![1,5]&&i.label.starts_with("연속:")));
        assert!(m.parameters()>=2*INPUTS);assert!(m.valid());
    }
    #[test]fn consolidate_and_reload(){let mut m=Mind::default();for i in 0..300{m.remember(5,7,i,"맛있는 밥을 먹어서 행복해");}assert_eq!(m.total(),300);assert_eq!(m.intents.len(),1);assert_eq!(m.classify("맛있는 밥을 먹어서 행복해").unwrap().0.goal,Some(5));let restored:Mind=serde_json::from_str(&serde_json::to_string(&m).unwrap()).unwrap();assert_eq!(m,restored);}
}
