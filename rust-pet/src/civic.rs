// Town time starts at 06:00. Elections and funding are independent of render ticks.
const TERM: f32 = 7. * 7200.;
const WORKS: [&str; 6] = ["진입도로", "만남 광장", "충전 쉼터", "생활 상점", "첫 주택 4채", "둘째 주택 4채"];
pub(crate) const STAGE_COST: i64 = 500_000;
pub(crate) const BUILD_LIMIT: i64 = STAGE_COST * WORKS.len() as i64;

#[derive(Default, Clone, Copy, Debug, PartialEq)]
pub struct Council {
    pub president: usize,
    pub votes: usize,
    pub term: usize,
    pub built: i64, // cumulative payments to the cooperative, never a second balance
}

impl World {
    fn civic_tick(&mut self, dt: f32) {
        let term = (self.clock / TERM) as usize + 1;
        if self.council.term != term {
            let mut ballots = [0usize; ACTOR_COUNT];
            for (i, voter) in self.pets.iter().enumerate() {
                let mut best = (f32::NEG_INFINITY, 0);
                for (j, candidate) in self.pets.iter().enumerate() {
                    if i == j { continue; }
                    let score = voter.affinity[j] + candidate.mind.effect(crate::mind::SOCIAL) * 0.10 + candidate.mind.effect(crate::mind::JUDGE) * 0.05
                        + self.rng.f32() * 0.35;
                    if score > best.0 { best = (score, j); }
                }
                ballots[best.1] += 1;
            }
            let votes = *ballots.iter().max().unwrap();
            let tied: Vec<_> = (0..ACTOR_COUNT).filter(|&i| ballots[i] == votes).collect();
            let id = tied[(self.rng.f32() * tied.len() as f32) as usize % tied.len()];
            self.council = Council { president: id, votes, term, ..self.council };
            self.push_log(id, id, format!("제{term}대 대통령 {} 당선 · {votes}표", self.pets[id].name));
        }
        // One decision per village hour, including coarse offline simulation.
        let first = ((self.clock - dt) / 300.) as usize + 1;
        for hour in first..= (self.clock / 300.) as usize {
            if self.council.built >= BUILD_LIMIT { break; }
            for offset in 0..ACTOR_COUNT {
                let i = (hour + offset) % ACTOR_COUNT;
                let p = &self.pets[i];
                let spare = p.wallet.money.saturating_sub(econ::START_MONEY);
                if spare < 100_000 || p.wallet.loan > 0 || p.at_home { continue; }
                let president_plan = self.pets[self.council.president.min(ACTOR_COUNT-1)].mind.effect(crate::mind::PLAN);
                let chance = 0.05 * (econ::home_urge(p.key) + econ::cafe_urge(p.key)) * (0.7 + president_plan * 0.6);
                if self.rng.f32() >= chance { continue; }
                let stage = self.council.built / STAGE_COST;
                let cost = (spare / 10).min(50_000).min(STAGE_COST - self.council.built % STAGE_COST);
                self.pets[i].wallet.money -= cost;
                self.factory_vault += cost;
                self.factory_in += cost;
                self.council.built += cost;
                let work = WORKS[stage as usize];
                self.record(DealKind::Buy, i, i, None, format!("새봄마을 {work} 건설"), cost);
                if self.council.built % STAGE_COST == 0 {
                    self.push_log(i, self.council.president, format!("주민 공동 건설 · 새봄마을 {work} 완공"));
                    break;
                }
            }
        }
    }
}

#[cfg(test)]
mod civic_tests {
    use super::*;
    #[test]
    fn vote_build_save_and_cap() {
        let mut w = World::new();
        for p in &mut w.pets {
            p.wallet.money = econ::START_MONEY;
            p.affinity.fill(0.);
            p.affinity[121] = 1.;
        }
        w.clock = 300.;
        w.civic_tick(1.);
        assert_eq!(w.council.president, 121);
        assert_eq!(w.council.votes, ACTOR_COUNT - 1);
        assert_eq!(w.council.built, 0);
        for p in &mut w.pets { p.wallet.money += 2_000_000; p.at_home = false; }
        w.pets[2].wallet.loan = 1;
        let cash = w.total_money();
        for _ in 0..25 {
            w.clock += 300.;
            w.civic_tick(1.);
            assert_eq!(cash, w.total_money());
        }
        assert_eq!(w.pets[2].wallet.money, econ::START_MONEY + 2_000_000);
        assert_eq!(w.council.built, BUILD_LIMIT);
        let back = crate::store::decode_world(&crate::store::encode_world(&w)).unwrap();
        assert_eq!(back.council, w.council);
        let old = crate::store::decode_world(&crate::store::encode_world_as(&w, 13)).unwrap();
        assert_eq!(old.council, Council::default());
        w.clock = TERM;
        w.civic_tick(1.);
        assert_eq!(w.council.term, 2);
    }
}
