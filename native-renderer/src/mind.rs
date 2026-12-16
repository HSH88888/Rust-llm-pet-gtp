//! Expandable, bounded intent registry and consolidated episodic statistics.
//! This is a separate online classifier, not a new output layer in the emotional network.
use serde::{Serialize,Deserialize};
use std::collections::BTreeSet;
pub const MAX_INTENTS:usize=128;
pub const MAX_EXAMPLES:usize=8;
#[derive(Clone,Debug,PartialEq,Serialize,Deserialize)]
pub struct Intent{pub label:String,pub examples:Vec<String>,pub evidence:u32,pub goal:Option<usize>}
#[derive(Clone,Debug,Default,PartialEq,Serialize,Deserialize)]
pub struct Mind{pub intents:Vec<Intent>,pub episodes:[Aggregate;7]}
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
impl Mind{
    pub fn valid(&self)->bool{
        self.intents.len()<=MAX_INTENTS&&self.intents.iter().all(|i|!key(&i.label).is_empty()&&i.label.chars().count()<=32&&!i.examples.is_empty()&&i.examples.len()<=MAX_EXAMPLES&&i.examples.iter().all(|e|!key(e).is_empty()&&e.chars().count()<=160)&&i.goal.map_or(true,|g|g<7))
        &&self.intents.iter().map(|i|key(&i.label)).collect::<BTreeSet<_>>().len()==self.intents.len()
        &&self.episodes.iter().all(|e|e.reward_sum.unsigned_abs()<=e.count as u64*20)
    }
    pub fn teach(&mut self,label:&str,example:&str,goal:Option<usize>)->bool{
        let label=clean(label,32);let example=clean(example,160);
        if key(&label).is_empty()||key(&example).is_empty()||goal.is_some_and(|g|g>=7){return false;}
        let existing=self.intents.iter().position(|i|key(&i.label)==key(&label));
        // Never silently learn the same exact example under two different labels.
        if self.intents.iter().enumerate().any(|(j,i)|Some(j)!=existing&&i.examples.iter().any(|e|key(e)==key(&example))){return false;}
        if let Some(j)=existing{
            let i=&mut self.intents[j];if i.goal!=goal{return false;}
            if i.examples.iter().any(|e|key(e)==key(&example)){return false;}
            if i.examples.len()>=MAX_EXAMPLES{return false;}
            i.examples.push(example);i.evidence=i.evidence.saturating_add(1);return true;
        }
        if self.intents.len()>=MAX_INTENTS{return false;}
        self.intents.push(Intent{label,examples:vec![example],evidence:1,goal});true
    }
    pub fn classify(&self,text:&str)->Option<(&Intent,f32)>{
        let mut scores:Vec<_>=self.intents.iter().map(|i|(i,i.examples.iter().map(|e|score(e,text)).fold(0.,f32::max))).collect();
        scores.sort_by(|a,b|b.1.total_cmp(&a.1));
        let (i,s)=*scores.first()?;let second=scores.get(1).map_or(0.,|v|v.1);
        if s>=0.62&&s-second>=0.12{Some((i,s))}else{None}
    }
    pub fn remember(&mut self,goal:usize,reward:i16,tick:u64,phrase:&str){
        if goal>=7{return;}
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
    pub fn total(&self)->u64{self.episodes.iter().map(|e|e.count as u64).sum()}
}
#[cfg(test)]mod tests{
    use super::*;
    #[test]fn new_labels_and_abstention(){let mut m=Mind::default();assert!(m.teach("충전소 요청","충전소에 가고 싶어요",None));assert!(m.teach("충전소 요청","충전소에 가고 싶어",None));assert!(m.teach("정원 관찰","정원을 관찰하자",None));assert_eq!(m.classify("충전소에 가고 싶어").unwrap().0.label,"충전소 요청");assert!(m.classify("전혀 모르는 문장").is_none());assert!(!m.teach("충돌","정원을 관찰하자",None));assert!(m.valid());}
    #[test]fn consolidate_and_reload(){let mut m=Mind::default();for i in 0..300{m.remember(5,7,i,"맛있는 밥을 먹어서 행복해");}assert_eq!(m.total(),300);assert_eq!(m.intents.len(),1);assert_eq!(m.classify("맛있는 밥을 먹어서 행복해").unwrap().0.goal,Some(5));let restored:Mind=serde_json::from_str(&serde_json::to_string(&m).unwrap()).unwrap();assert_eq!(m,restored);}
}
