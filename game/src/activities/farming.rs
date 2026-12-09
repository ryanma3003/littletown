//! The first harvest uses the same hand, surfaces and kitchen as other items.
use std::{collections::BTreeMap, fmt::Write};

use crate::activities::cooking::{Container, Dish};
use crate::activities::interactions::Interaction;
use crate::character::{animation::Anim, player::Target};
use crate::core::game_state::Game;
use crate::data::GameData;
use crate::education::progression::RewardKind;
use crate::emit;
use crate::npc::npc::Bubble;

pub const FARMER: &str = "grandpa_henry";

#[repr(u8)]
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Plot {
    #[default]
    Soil,
    Prepared,
    Seed,
    Sprout,
    Growing,
    Ripe,
}

impl Plot {
    pub fn name(self) -> &'static str {
        ["soil", "prepared", "seed", "sprout", "growing", "ripe"][self as usize]
    }

    pub fn parse(value: &str) -> Option<Self> {
        [Self::Prepared, Self::Seed, Self::Sprout, Self::Growing, Self::Ripe]
            .into_iter().find(|stage| stage.name() == value)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Adventure {
    #[default]
    Optional,
    Active,
    Complete,
}

impl Adventure {
    pub fn name(self) -> &'static str {
        match self {
            Self::Optional => "optional",
            Self::Active => "active",
            Self::Complete => "complete",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Farm {
    pub plots: BTreeMap<String, Plot>,
    pub basket: u16,
    pub adventure: Adventure,
}

impl Farm {
    pub fn plot(&self, id: &str) -> Plot {
        self.plots.get(id).copied().unwrap_or_default()
    }
}

/// Surface identity is scoped to the scene and the authored footprint.
pub fn surface_id(data: &GameData, scene: usize, prop: usize) -> String {
    let s = &data.scenes[scene];
    let p = &s.props[prop];
    format!("{}_{}_{}_{}", s.name, data.props[p.kind].id, p.tx, p.ty)
}

impl Game {
    /// Rain reaches the town beds even when the player is in a building.
    pub(crate) fn water_exposed_plots(&mut self) {
        let Some(town) = self.data.scene_index("town") else { return };
        let mut changed = false;
        for (i, prop) in self.data.scenes[town].props.iter().enumerate() {
            if self.data.props[prop.kind].interact != Interaction::FarmPlot { continue; }
            if let Some(stage) = self.farm.plots.get_mut(&prop.variant) {
                if matches!(*stage, Plot::Seed | Plot::Sprout) {
                    *stage = Plot::Growing;
                    if self.scene.index == town { self.scene.props[i].state = *stage as u8; }
                    changed = true;
                }
            }
        }
        if changed {
            self.mark_dirty();
            emit!(self.events, "farm changed");
        }
    }

    pub(crate) fn use_farm_plot(&mut self, index: usize) {
        self.farm_plot = Some(index);
        emit!(self.events, "open farm");
    }

    pub(crate) fn farm_command(&mut self, op: &str, arg: &str, out: &mut String) {
        match (op, arg) {
            ("adventure", "status") => {
                let guide = if self.player.carrying.as_ref().is_some_and(|d| d.container == Container::FarmCarrot(true)) {
                    "deliver"
                } else if self.player.carrying.as_ref().is_some_and(|d| d.farm_carrot().is_some()) {
                    "basket"
                } else if self.farm.basket > 0 {
                    "take"
                } else {
                    "grow"
                };
                let _ = writeln!(out, "adventure {} {guide}", self.farm.adventure.name());
            }
            ("adventure", "start") if self.farm.adventure != Adventure::Complete && self.talking_to
                .is_some_and(|i| self.data.npcs[self.npcs[i].def].id == FARMER) =>
            {
                self.farm.adventure = Adventure::Active;
                self.mark_dirty();
                emit!(self.events, "farm changed");
                out.push_str("ok\n");
            }
            ("adventure", "pause") if self.farm.adventure == Adventure::Active => {
                self.farm.adventure = Adventure::Optional;
                self.mark_dirty();
                emit!(self.events, "farm changed");
                out.push_str("ok\n");
            }
            ("plot", "close") => {
                self.farm_plot = None;
                out.push_str("ok\n");
            }
            ("plot", action) => self.advance_farm_plot(action, out),
            _ => out.push_str("err unavailable\n"),
        }
    }

    fn advance_farm_plot(&mut self, action: &str, out: &mut String) {
        let Some(index) = self.farm_plot.filter(|&i| self.in_range(Target::Prop(i))) else {
            out.push_str("err unavailable\n");
            return;
        };
        let prop = &self.data.scenes[self.scene.index].props[index];
        let id = prop.variant.as_str();
        let current = self.farm.plot(id);
        if action == "state" {
            let _ = writeln!(out, "plot {}", current.name());
            return;
        }
        let next = match (current, action) {
            (Plot::Soil, "prepare") => Plot::Prepared,
            (Plot::Prepared, "carrot") if self.scene_name() == "town"
                && self.time.raining(self.settings.weather) => Plot::Growing,
            (Plot::Prepared, "carrot") => Plot::Seed,
            (Plot::Seed, "water") => Plot::Sprout,
            (Plot::Sprout, "tend") => Plot::Growing,
            (Plot::Growing, "check") => Plot::Ripe,
            (Plot::Ripe, "harvest") if self.player.carrying.is_some() => {
                out.push_str("err hands_full\n");
                return;
            }
            (Plot::Ripe, "harvest") => {
                self.player.carrying = Some(Dish::new(Container::FarmCarrot(false)));
                self.player.pose(Anim::CarryIdle, 0.25);
                emit!(self.events, "carry produce carrot - -");
                emit!(self.events, "foley produce");
                self.progress.bump("harvest_veg", &self.data.rewards, &mut self.events);
                Plot::Soil
            }
            _ => {
                out.push_str("err step\n");
                return;
            }
        };
        if next == Plot::Soil {
            self.farm.plots.remove(id);
        } else {
            self.farm.plots.insert(id.into(), next);
        }
        self.scene.props[index].state = next as u8;
        self.mark_dirty();
        if matches!(action, "water" | "tend") {
            emit!(self.events, "foley watercan");
        }
        emit!(self.events, "farm changed");
        let _ = writeln!(out, "plot {}", next.name());
    }

    /// The existing basket keeps its old crops and stores grown carrots separately.
    pub(crate) fn use_farm_basket(&mut self) -> bool {
        match self.player.carrying.as_ref().map(|dish| dish.container) {
            Some(Container::FarmCarrot(_)) => {
                let Some(next) = self.farm.basket.checked_add(1) else {
                    emit!(self.events, "farm basket_full");
                    return true;
                };
                self.farm.basket = next;
                self.player.carrying = None;
                emit!(self.events, "carry empty");
                emit!(self.events, "farm stored");
            }
            None if self.farm.basket > 0 => {
                self.farm.basket -= 1;
                self.player.carrying = Some(Dish::new(Container::FarmCarrot(true)));
                emit!(self.events, "carry produce carrot - -");
                emit!(self.events, "farm taken");
            }
            _ => return false,
        }
        self.apply_scene_states();
        self.mark_dirty();
        emit!(self.events, "foley produce");
        emit!(self.events, "farm changed");
        true
    }

    pub(crate) fn deliver_first_harvest(&mut self, npc: usize) -> bool {
        if self.farm.adventure != Adventure::Active ||
            self.data.npcs[self.npcs[npc].def].id != FARMER ||
            !self.player.carrying.as_ref().is_some_and(|dish| dish.container == Container::FarmCarrot(true))
        {
            return false;
        }
        self.farm.adventure = Adventure::Complete;
        self.progress.bump("produce_given", &self.data.rewards, &mut self.events);
        self.player.carrying = None;
        self.progress.grant(RewardKind::Recipe, "veggie_soup", &self.data.rewards, &mut self.events);
        self.npcs[npc].react(Anim::Happy, 1.2);
        self.npcs[npc].say_bubble(Bubble::Heart, 1.6);
        self.player.pose(Anim::Happy, 1.0);
        emit!(self.events, "carry empty");
        emit!(self.events, "farm delivered");
        emit!(self.events, "farm changed");
        self.mark_dirty();
        true
    }

    pub(crate) fn restore_farm_surfaces(&mut self, saved: &BTreeMap<String, bool>) {
        self.surfaces.retain(|_, dish| dish.farm_carrot().is_none());
        for (scene, s) in self.data.scenes.iter().enumerate() {
            for (index, p) in s.props.iter().enumerate() {
                if self.data.props[p.kind].interact == Interaction::Surface {
                    if let Some(basketed) = saved.get(&surface_id(&self.data, scene, index)) {
                        self.surfaces.insert((scene, index), Dish::new(Container::FarmCarrot(*basketed)));
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::movement::Dir;
    use crate::core::game_state::test_game;
    use crate::core::math::Vec2;

    fn cmd(game: &mut Game, command: &str) -> String {
        let mut out = String::new();
        game.command(command, &mut out);
        out
    }

    fn select_plot(game: &mut Game) {
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::new(840.0, 1068.0), Dir::Up);
        let plot = game.data.scenes[town].props.iter().position(|p| p.variant == "sunshine_west").unwrap();
        game.use_target(Target::Prop(plot));
    }

    fn grow(game: &mut Game, actions: &[&str]) {
        for action in actions {
            assert!(cmd(game, &format!("farm plot {action}")).starts_with("plot "), "{action}");
        }
    }

    #[test]
    fn rain_waters_seeds_once_even_while_indoors_and_survives_reload() {
        let mut g = test_game();
        select_plot(&mut g);
        grow(&mut g, &["prepare", "carrot"]);
        assert_eq!(g.farm.plot("sunshine_west"), Plot::Seed);
        g.farm.plots.insert("sunshine_east".into(), Plot::Sprout);
        g.start_at_home();
        g.time.weather_tick = 4 * 60 * 60 - 1;
        g.input[crate::core::game_state::IN_UI] = 1.0;
        g.step(crate::core::time_manager::STEP);
        assert_eq!(g.farm.plot("sunshine_west"), Plot::Seed);
        g.input[crate::core::game_state::IN_UI] = 0.0;
        g.step(crate::core::time_manager::STEP);
        assert_eq!(g.farm.plot("sunshine_west"), Plot::Growing);
        assert_eq!(g.farm.plot("sunshine_east"), Plot::Growing);
        let mut save = String::new();
        g.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        assert!(loaded.time.raining(loaded.settings.weather));
        select_plot(&mut loaded);
        assert_eq!(cmd(&mut loaded, "farm plot state"), "plot growing\n");
        grow(&mut loaded, &["check", "harvest", "prepare", "carrot"]);
        assert_eq!(loaded.farm.plot("sunshine_west"), Plot::Growing);
        loaded.time.weather_tick = crate::core::time_manager::WEATHER_TICKS - 1;
        loaded.step(crate::core::time_manager::STEP);
        assert!(!loaded.time.raining(loaded.settings.weather));
        assert_eq!(loaded.farm.plot("sunshine_west"), Plot::Growing);
    }

    #[test]
    fn harvest_resumes_after_reload_and_real_carrots_deliver_once_and_cook() {
        let mut game = test_game();
        select_plot(&mut game);
        let henry = game.npcs.iter().position(|npc| game.data.npcs[npc.def].id == FARMER).unwrap();
        game.use_target(Target::Npc(henry));
        assert_eq!(cmd(&mut game, "farm adventure start"), "ok\n");
        assert_eq!(cmd(&mut game, &format!("dialogue end {henry} wave")), "ok\n");
        assert_eq!(cmd(&mut game, "farm plot harvest"), "err step\n");
        grow(&mut game, &["prepare", "carrot", "water"]);
        let mut saved = String::new();
        game.export_save(&mut saved);

        let mut game = test_game();
        game.import_save(&saved).unwrap();
        assert_eq!(game.farm.adventure, Adventure::Active);
        select_plot(&mut game);
        assert_eq!(cmd(&mut game, "farm plot state"), "plot sprout\n");
        grow(&mut game, &["tend", "check"]);
        game.player.carrying = Some(Dish::new(Container::LooseProduce("carrot")));
        assert_eq!(cmd(&mut game, "farm plot harvest"), "err hands_full\n");
        assert!(!game.deliver_first_harvest(henry));
        game.player.carrying = None;
        assert!(!game.progress.has(RewardKind::Clothing, "field_hat"));
        grow(&mut game, &["harvest"]);
        assert!(game.progress.has(RewardKind::Clothing, "field_hat"));
        assert_eq!(cmd(&mut game, "farm plot harvest"), "err step\n");
        assert!(!game.deliver_first_harvest(henry));
        let basket = game.scene.props.iter().position(|p| game.data.props[p.kind].interact == Interaction::Basket).unwrap();
        game.use_target(Target::Prop(basket));
        assert_eq!(game.farm.basket, 1);
        assert_eq!(game.progress.value("basket_carrot"), 0);
        game.use_target(Target::Prop(basket));
        game.use_target(Target::Npc(henry));
        assert_eq!(game.farm.adventure, Adventure::Complete);
        assert!(game.progress.has(RewardKind::Clothing, "berry_scarf"));
        assert!(!game.deliver_first_harvest(henry));
        assert!(game.recipe_unlocked(game.data.recipes.recipe("veggie_soup").unwrap()));

        select_plot(&mut game);
        grow(&mut game, &["prepare", "carrot", "water", "tend", "check", "harvest"]);
        game.start_at_home();
        let kitchen = game.scene.props.iter().position(|p| game.data.props[p.kind].id == "stove").unwrap();
        game.use_target(Target::Prop(kitchen));
        assert!(cmd(&mut game, "cook harvest").contains("harvest added"));
        assert!(cmd(&mut game, "cook undo").contains("harvest available"));
        assert!(cmd(&mut game, "cook harvest").contains("harvest added"));
        assert_eq!(cmd(&mut game, "cook cancel"), "ok\n");
        assert_eq!(game.player.carrying.as_ref().and_then(Dish::farm_carrot), Some(false));
        game.export_save(&mut saved);

        let mut restored = test_game();
        restored.import_save(&saved).unwrap();
        restored.use_target(Target::Prop(kitchen));
        cmd(&mut restored, "cook container pot");
        assert!(cmd(&mut restored, "cook harvest").contains("dish pot carrot"));
        assert_eq!(cmd(&mut restored, "cook harvest"), "err\n");
        cmd(&mut restored, "cook add potato");
        cmd(&mut restored, "cook add tomato");
        cmd(&mut restored, "cook step cut");
        cmd(&mut restored, "cook step cook");
        assert_eq!(cmd(&mut restored, "cook plate"), "plated veggie_soup\n");
        assert!(restored.player.carrying.as_ref().unwrap().is_prepared_food());
        assert_eq!(restored.farm.basket, 0);
    }

    #[test]
    fn a_carrot_put_on_a_table_restores_with_one_owner() {
        let mut game = test_game();
        let home = game.scene.index;
        let table = game.scene.props.iter().position(|p| game.data.props[p.kind].interact == Interaction::Surface).unwrap();
        game.surfaces.remove(&(home, table));
        game.player.carrying = Some(Dish::new(Container::FarmCarrot(true)));
        game.use_target(Target::Prop(table));
        let mut saved = String::new();
        game.export_save(&mut saved);
        let mut restored = test_game();
        restored.import_save(&saved).unwrap();
        assert!(restored.player.carrying.is_none());
        restored.use_target(Target::Prop(table));
        assert_eq!(restored.player.carrying.as_ref().and_then(Dish::farm_carrot), Some(true));
        assert!(!restored.surfaces.contains_key(&(home, table)));
    }
}
