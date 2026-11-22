//! Non-competitive progression: counters only ever increase, and reaching a milestone in
//! `rewards.txt` unlocks a sticker, clothing, a home decoration, a recipe or a picture-book
//! illustration. There is no score, streak, timer or currency.

use crate::data::RewardRule;
use crate::core::event_system::EventQueue;
use crate::emit;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RewardKind {
    Sticker,
    Clothing,
    Decoration,
    Recipe,
    Illustration,
}

impl RewardKind {
    pub const ALL: [RewardKind; 5] =
        [RewardKind::Sticker, RewardKind::Clothing, RewardKind::Decoration, RewardKind::Recipe, RewardKind::Illustration];

    pub fn parse(s: &str) -> Option<RewardKind> {
        RewardKind::ALL.into_iter().find(|k| k.name() == s)
    }

    pub fn name(self) -> &'static str {
        match self {
            RewardKind::Sticker => "sticker",
            RewardKind::Clothing => "clothing",
            RewardKind::Decoration => "decoration",
            RewardKind::Recipe => "recipe",
            RewardKind::Illustration => "illustration",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Progress {
    pub counters: Vec<(String, u16)>,
    /// Unlocked ids per reward kind (indexed by `RewardKind as usize`).
    pub unlocked: [Vec<String>; 5],
    /// Collectibles found (scene item kinds).
    pub found: Vec<String>,
    /// NPCs the child has already met.
    pub met: Vec<String>,
}

impl Progress {
    pub fn value(&self, counter: &str) -> u16 {
        if counter == "stickers" {
            return self.unlocked[RewardKind::Sticker as usize].len() as u16;
        }
        self.counters.iter().find(|(n, _)| n == counter).map(|(_, v)| *v).unwrap_or(0)
    }

    pub fn set_value(&mut self, counter: &str, v: u16) {
        match self.counters.iter_mut().find(|(n, _)| n == counter) {
            Some(c) => c.1 = v,
            None => self.counters.push((counter.to_string(), v)),
        }
    }

    pub fn has(&self, kind: RewardKind, id: &str) -> bool {
        self.unlocked[kind as usize].iter().any(|s| s == id)
    }

    /// Unlock one reward; emits `reward <kind> <id>` if it is new.
    pub fn grant(&mut self, kind: RewardKind, id: &str, rules: &[RewardRule], ev: &mut EventQueue) -> bool {
        if self.has(kind, id) {
            return false;
        }
        self.unlocked[kind as usize].push(id.to_string());
        emit!(ev, "reward {} {}", kind.name(), id);
        if kind == RewardKind::Sticker {
            self.check(rules, ev);
        }
        true
    }

    /// Increase a counter and hand out any milestone it reaches. Returns the new value.
    pub fn bump(&mut self, counter: &str, rules: &[RewardRule], ev: &mut EventQueue) -> u16 {
        let v = self.value(counter).saturating_add(1);
        self.set_value(counter, v);
        self.check(rules, ev);
        v
    }

    /// Grant every rule whose threshold is reached and that is not yet unlocked. Running it
    /// after loading a save also hands out rewards added by a game update.
    pub fn check(&mut self, rules: &[RewardRule], ev: &mut EventQueue) {
        loop {
            let next = rules
                .iter()
                .find(|r| self.value(&r.counter) >= r.threshold && !self.has(r.kind, &r.id));
            match next {
                Some(r) => {
                    // grant() recurses into check() for stickers; that is bounded by the rule count.
                    self.grant(r.kind, &r.id.clone(), rules, ev);
                }
                None => break,
            }
        }
    }

    /// Mark an NPC as met; returns true the first time.
    pub fn meet(&mut self, npc: &str) -> bool {
        if self.met.iter().any(|m| m == npc) {
            return false;
        }
        self.met.push(npc.to_string());
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;

    #[test]
    fn milestones_unlock_once() {
        let d = GameData::for_tests();
        let mut p = Progress::default();
        let mut ev = EventQueue::default();
        p.bump("meals", &d.rewards, &mut ev);
        assert!(p.has(RewardKind::Sticker, "cupcake"));
        assert!(ev.as_str().contains("reward sticker cupcake"));
        ev.clear();
        p.bump("meals", &d.rewards, &mut ev);
        assert!(p.has(RewardKind::Recipe, "pancakes"));
        assert!(!ev.as_str().contains("cupcake"), "no duplicate reward");
    }

    #[test]
    fn sticker_count_unlocks_illustrations() {
        let d = GameData::for_tests();
        let mut p = Progress::default();
        let mut ev = EventQueue::default();
        for s in ["a", "b", "c", "d"] {
            p.grant(RewardKind::Sticker, s, &d.rewards, &mut ev);
        }
        assert!(!p.has(RewardKind::Illustration, "town_morning"));
        p.grant(RewardKind::Sticker, "e", &d.rewards, &mut ev);
        assert!(p.has(RewardKind::Illustration, "town_morning"));
    }

    #[test]
    fn rules_added_later_are_granted_on_check() {
        let d = GameData::for_tests();
        let mut p = Progress::default();
        p.set_value("collect", 6);
        let mut ev = EventQueue::default();
        p.check(&d.rewards, &mut ev);
        assert!(p.has(RewardKind::Clothing, "sandals"));
        assert!(p.has(RewardKind::Clothing, "dress_dots"));
        assert!(!p.has(RewardKind::Clothing, "cape_hero"));
    }
}
