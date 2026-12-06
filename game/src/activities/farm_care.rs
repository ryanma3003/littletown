//! Farmyard care uses saved progress counters and the normal prop interaction range.
use std::fmt::Write;

use crate::activities::interactions::Interaction;
use crate::activities::puzzles::PuzzleSession;
use crate::character::player::Target;
use crate::core::game_state::Game;
use crate::emit;

pub const ANIM_SECONDS: f32 = 2.4;
pub const FED: u16 = 1;
pub const WATERED: u16 = 2;
const CARE_DONE: u16 = FED | WATERED;
const EGG_COUNT: u16 = 2;
const EGGS: &str = "farm_eggs";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Animal {
    Hen,
    Duck,
    Sheep,
}

impl Animal {
    pub const ALL: [Self; 3] = [Self::Hen, Self::Duck, Self::Sheep];

    pub fn id(self) -> &'static str {
        match self { Self::Hen => "hen", Self::Duck => "duck", Self::Sheep => "sheep" }
    }

    pub fn parse(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|animal| animal.id() == id)
    }

    fn counter(self) -> &'static str {
        match self {
            Self::Hen => "farm_care_hen",
            Self::Duck => "farm_care_duck",
            Self::Sheep => "farm_care_sheep",
        }
    }

    fn feed(self) -> &'static str {
        match self { Self::Hen => "hen_feed", Self::Duck => "duck_feed", Self::Sheep => "hay" }
    }
}

impl Game {
    pub(crate) fn care_flags(&self, animal: Animal) -> u16 {
        self.progress.value(animal.counter()) & CARE_DONE
    }

    pub(crate) fn collected_eggs(&self) -> u16 {
        self.progress.value(EGGS).min(EGG_COUNT)
    }

    pub(crate) fn use_farm_yard(&mut self, index: usize) {
        self.farm_yard = Some(index);
        emit!(self.events, "open farm_care");
    }

    pub(crate) fn farm_care_command(&mut self, action: &str, item: &str, out: &mut String) {
        if action == "close" {
            self.farm_yard = None;
            out.push_str("ok\n");
            return;
        }
        let Some(index) = self.farm_yard.filter(|&index| {
            self.scene.props.get(index).is_some_and(|prop| {
                self.data.props[prop.kind].interact == Interaction::FarmYard
                    && prop.visible && self.in_range(Target::Prop(index))
            })
        }) else {
            out.push_str("err unavailable\n");
            return;
        };
        let variant = &self.data.scenes[self.scene.index].props[index].variant;
        let Some(animal) = Animal::parse(variant) else {
            out.push_str("err unavailable\n");
            return;
        };
        let flags = self.care_flags(animal);
        match action {
            "state" => {},
            "feed" if flags & FED != 0 => { out.push_str("err done\n"); return; }
            "feed" if item != animal.feed() => { out.push_str("err food\n"); return; }
            "feed" => {
                self.care_action(index, animal, flags, FED);
                emit!(self.events, "foley produce");
            }
            "water" if flags & WATERED == 0 => {
                self.care_action(index, animal, flags, WATERED);
                emit!(self.events, "foley watercan");
            }
            "egg" if animal == Animal::Hen && self.collected_eggs() < EGG_COUNT => {
                self.progress.set_value(EGGS, self.collected_eggs() + 1);
                self.mark_dirty();
                emit!(self.events, "foley produce");
                emit!(self.events, "sfx correct");
            }
            "again" if flags == CARE_DONE => {
                self.progress.set_value(animal.counter(), 0);
                self.mark_dirty();
            }
            "quiz" => {
                let session = PuzzleSession::farm_sounds(self.level(), &mut self.rng);
                session.describe(out);
                self.puzzle = Some(session);
                return;
            }
            _ => { out.push_str("err unavailable\n"); return; }
        }
        let _ = writeln!(out, "care {} {} {} {}", animal.id(), self.care_flags(animal),
            self.collected_eggs(), EGG_COUNT);
    }

    fn care_action(&mut self, index: usize, animal: Animal, flags: u16, action: u16) {
        self.progress.set_value(animal.counter(), flags | action);
        self.scene.props[index].state = action as u8;
        self.scene.props[index].timer = ANIM_SECONDS;
        self.mark_dirty();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::movement::Dir;
    use crate::core::game_state::test_game;
    use crate::core::math::Vec2;

    fn command(game: &mut Game, input: &str) -> String {
        let mut output = String::new();
        game.command(input, &mut output);
        output
    }

    fn approach(game: &mut Game, animal: Animal) {
        let town = game.data.scene_index("town").unwrap();
        let index = game.data.scenes[town].props.iter().position(|prop| {
            game.data.props[prop.kind].interact == Interaction::FarmYard && prop.variant == animal.id()
        }).unwrap();
        game.enter_scene(town, Vec2::tile_center(23, 22), Dir::Up);
        game.go_to_target(Target::Prop(index));
        for _ in 0..250 {
            game.frame(1000.0 / 60.0);
            if game.farm_yard == Some(index) { break; }
        }
        assert_eq!(game.farm_yard, Some(index), "yard must be reachable from the map waypoint");
    }

    #[test]
    fn care_validates_food_and_restores_progress_without_duplicate_eggs() {
        let mut game = test_game();
        assert_eq!(command(&mut game, "farm_care feed hen_feed"), "err unavailable\n");
        approach(&mut game, Animal::Hen);
        assert_eq!(command(&mut game, "farm_care feed hay"), "err food\n");
        assert_eq!(command(&mut game, "farm_care state"), "care hen 0 0 2\n");
        assert_eq!(command(&mut game, "farm_care feed hen_feed"), "care hen 1 0 2\n");
        assert_eq!(command(&mut game, "farm_care feed hen_feed"), "err done\n");
        assert_eq!(command(&mut game, "farm_care egg"), "care hen 1 1 2\n");
        let mut save = String::new();
        game.export_save(&mut save);

        let mut restored = test_game();
        restored.import_save(&save).unwrap();
        approach(&mut restored, Animal::Hen);
        assert_eq!(command(&mut restored, "farm_care water"), "care hen 3 1 2\n");
        assert_eq!(command(&mut restored, "farm_care egg"), "care hen 3 2 2\n");
        assert_eq!(command(&mut restored, "farm_care again"), "care hen 0 2 2\n");
        assert_eq!(command(&mut restored, "farm_care egg"), "err unavailable\n");
        approach(&mut restored, Animal::Duck);
        assert_eq!(command(&mut restored, "farm_care egg"), "err unavailable\n");
        assert_eq!(command(&mut restored, "farm_care feed duck_feed"), "care duck 1 2 2\n");
        approach(&mut restored, Animal::Sheep);
        assert_eq!(command(&mut restored, "farm_care feed hay"), "care sheep 1 2 2\n");
    }

    #[test]
    fn farm_quiz_uses_each_species_once() {
        let mut game = test_game();
        approach(&mut game, Animal::Duck);
        let mut question = command(&mut game, "farm_care quiz");
        let mut animals = std::collections::BTreeSet::new();
        for (round, _) in Animal::ALL.iter().enumerate() {
            let species = question.lines().find_map(|line| line.strip_prefix("prompt sound.")).unwrap();
            assert!(animals.insert(species.to_string()));
            let answer = game.puzzle.as_ref().unwrap().question.correct;
            assert_eq!(command(&mut game, &format!("puzzle answer {answer}")),
                if round == 2 { "done\n" } else { "correct\n" });
            question = command(&mut game, "puzzle state");
        }
        assert_eq!(game.progress.value("animals"), 1);
    }
}
