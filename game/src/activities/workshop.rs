//! Wooden toy projects. Drafts and decoration are saved between workshop visits.
use std::fmt::Write;

use crate::activities::sequence;
use crate::character::{animation::Anim, player::Target};
use crate::core::game_state::Game;
use crate::emit;

pub(crate) const FLOAT_SECONDS: f32 = 4.2;
const COLOURS: [&str; 4] = ["blue", "red", "green", "yellow"];
const STAMPS: [&str; 3] = ["plain", "star", "heart"];
const PROJECTS: [(&str, &[&str]); 6] = [
    ("boat", &["hull", "mast", "sail"]),
    ("car", &["chassis", "cabin", "wheels"]),
    ("train", &["chassis", "engine", "wheels"]),
    ("birdhouse", &["house", "roof", "perch"]),
    ("tower", &["block", "arch", "roof"]),
    ("frame", &["frame", "picture", "corner"]),
];

impl Game {
    fn launch_prop(&self) -> Option<usize> {
        self.scene
            .props
            .iter()
            .position(|prop| self.data.props[prop.kind].id == "boat_launch")
    }

    pub(crate) fn workshop_command(&mut self, op: &str, id: &str, arg: &str, out: &mut String) {
        if op == "list" {
            for (project, order) in PROJECTS {
                let key = |part| format!("workshop-{project}-{part}");
                let placed = self.progress.value(&key("placed")).min(order.len() as u16);
                let colour = self.progress.value(&key("colour")).min(3);
                let stamp = self.progress.value(&key("stamp")).min(2);
                let finished = self.progress.value(&key("finished")) == 1;
                let _ = writeln!(
                    out,
                    "project {project} {placed} {colour} {stamp} {} {}",
                    u8::from(finished),
                    order.join(" ")
                );
            }
            let _ = writeln!(
                out,
                "launched {}",
                self.progress.value("workshop-boat-launched")
            );
            return;
        }
        if op == "launch" && !self.transition.active() && self.scene_name() == "town" {
            if self.progress.value("workshop-boat-finished") == 1 {
                if let Some(index) = self
                    .launch_prop()
                    .filter(|&i| self.in_range(Target::Prop(i)) && self.scene.props[i].timer == 0.0)
                {
                    let colour = self.progress.value("workshop-boat-colour").min(3);
                    let stamp = self.progress.value("workshop-boat-stamp").min(2);
                    self.scene.props[index].state = (4 + colour + stamp * 4) as u8;
                    self.scene.props[index].timer = FLOAT_SECONDS;
                    self.progress.set_value("workshop-boat-launched", 1);
                    self.player.pose(Anim::Interact, 0.65);
                    emit!(self.events, "foley pond_ripple");
                    self.mark_dirty();
                    out.push_str("ok\n");
                    return;
                }
            }
            out.push_str("err unavailable\n");
            return;
        }
        if self.transition.active() || self.scene_name() != "workshop" {
            out.push_str("err unavailable\n");
            return;
        }
        let Some((_, order)) = PROJECTS.into_iter().find(|(project, _)| *project == id) else {
            out.push_str("err unavailable\n");
            return;
        };
        let key = |part| format!("workshop-{id}-{part}");
        let placed = self.progress.value(&key("placed")) as usize;
        let complete = placed == order.len();
        let value = match op {
            "place" if !complete => {
                sequence::next(order, placed, &arg).map(|n| ("placed", n as u16))
            }
            "colour" if complete => COLOURS
                .iter()
                .position(|&colour| colour == arg)
                .map(|n| ("colour", n as u16)),
            "stamp" if complete => STAMPS
                .iter()
                .position(|&stamp| stamp == arg)
                .map(|n| ("stamp", n as u16)),
            "finish" if complete => Some(("finished", 1)),
            _ => {
                out.push_str("err unavailable\n");
                return;
            }
        };
        let Some((part, value)) = value else {
            out.push_str("err retry\n");
            return;
        };
        self.progress.set_value(&key(part), value);
        if part == "placed" {
            emit!(self.events, "sfx collect");
        } else if part == "finished" {
            emit!(self.events, "sfx cheer");
        }
        self.mark_dirty();
        out.push_str("ok\n");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::movement::Dir;
    use crate::core::{game_state::test_game, math::Vec2};

    fn cmd(game: &mut Game, text: &str) -> String {
        let mut out = String::new();
        game.command(text, &mut out);
        out
    }

    fn advance(game: &mut Game, seconds: usize) {
        for _ in 0..seconds * 60 {
            game.frame(1000.0 / 60.0);
        }
    }

    #[test]
    fn boat_draft_resumes_and_launches_only_from_the_bank() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(8, 17), Dir::Left);
        let workshop = game
            .scene
            .props
            .iter()
            .position(|prop| game.data.props[prop.kind].id == "house_workshop")
            .unwrap();
        game.go_to_target(Target::Prop(workshop));
        advance(&mut game, 6);
        assert_eq!(game.scene_name(), "workshop");
        assert_eq!(cmd(&mut game, "workshop place boat sail"), "err retry\n");
        assert_eq!(cmd(&mut game, "workshop finish boat"), "err unavailable\n");
        assert_eq!(cmd(&mut game, "workshop place boat hull"), "ok\n");
        let mut save = String::new();
        game.export_save(&mut save);
        let mut restored = test_game();
        restored.import_save(&save).unwrap();
        assert!(cmd(&mut restored, "workshop list").contains("project boat 1 0 0 0 hull mast sail"));

        for action in [
            "workshop place boat mast",
            "workshop place boat sail",
            "workshop colour boat green",
            "workshop stamp boat star",
            "workshop finish boat",
        ] {
            assert_eq!(cmd(&mut game, action), "ok\n", "{action}");
        }
        assert_eq!(cmd(&mut game, "workshop launch"), "err unavailable\n");
        assert!(game.goto_place("boat_launch"));
        advance(&mut game, 30);
        assert_eq!(game.scene_name(), "town");
        let launch = game.launch_prop().unwrap();
        assert_eq!(cmd(&mut game, "workshop launch"), "err unavailable\n");
        game.go_to_target(Target::Prop(launch));
        advance(&mut game, 6);
        assert!(game.in_range(Target::Prop(launch)));
        assert_eq!(cmd(&mut game, "workshop launch"), "ok\n");
        assert_eq!(game.scene.props[launch].state, 10);
        assert_eq!(cmd(&mut game, "workshop launch"), "err unavailable\n");
        advance(&mut game, 6);
        assert_eq!(game.scene.props[launch].state, 0);
        assert_eq!(cmd(&mut game, "workshop launch"), "ok\n");
        game.export_save(&mut save);
        restored.import_save(&save).unwrap();
        let collection = cmd(&mut restored, "workshop list");
        assert!(collection.contains("project boat 3 2 1 1 hull mast sail"));
        assert!(collection.contains("launched 1"));
    }
}
