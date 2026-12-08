//! Field notes record observations without removing wildlife from the trail.
use std::fmt::Write;

use crate::character::player::Target;
use crate::core::game_state::Game;
use crate::emit;

pub(crate) struct Butterfly {
    pub id: &'static str,
    pub target: &'static str,
    pub pattern: &'static str,
    pub colour: &'static str,
    key: &'static str,
}

const BUTTERFLIES: [Butterfly; 3] = [
    Butterfly {
        id: "orange",
        target: "trail_orange",
        pattern: "bands",
        colour: "orange",
        key: "trail-butterfly-orange",
    },
    Butterfly {
        id: "blue",
        target: "trail_blue",
        pattern: "spots",
        colour: "blue",
        key: "trail-butterfly-blue",
    },
    Butterfly {
        id: "yellow",
        target: "trail_yellow",
        pattern: "edges",
        colour: "yellow",
        key: "trail-butterfly-yellow",
    },
];

pub(crate) fn butterfly(target: &str) -> Option<&'static Butterfly> {
    BUTTERFLIES.iter().find(|entry| entry.target == target)
}

impl Game {
    pub(crate) fn record_butterfly(&mut self, entry: &Butterfly) {
        self.progress.set_value(entry.key, 1);
        self.mark_dirty();
    }

    pub(crate) fn knows_butterfly(&self, entry: &Butterfly) -> bool {
        self.progress.value(entry.key) == 1
    }

    pub(crate) fn use_trail_spot(&mut self, prop: usize, id: &str) {
        emit!(self.events, "open trail {} {}", id, prop);
    }

    pub(crate) fn trail_command(&mut self, op: &str, arg: &str, out: &mut String) {
        if op == "album" {
            for entry in &BUTTERFLIES {
                let known = u8::from(self.knows_butterfly(entry));
                let _ = writeln!(
                    out,
                    "butterfly {} {known} {} {}",
                    entry.id, entry.pattern, entry.colour
                );
            }
            let _ = writeln!(out, "leaf {}", self.progress.value("trail-fallen-leaf"));
            return;
        }
        if op == "leaf" {
            if let Some(i) = arg.parse::<usize>().ok().filter(|&i| {
                self.scene.props.get(i).is_some_and(|prop| {
                    self.data.props[prop.kind].id == "trail_leaf" && self.in_range(Target::Prop(i))
                })
            }) {
                if self.progress.value("trail-fallen-leaf") == 0 {
                    self.progress.set_value("trail-fallen-leaf", 1);
                    self.scene.props[i].visible = false;
                    emit!(self.events, "sfx collect");
                    emit!(self.events, "trail leaf {}", i);
                    self.mark_dirty();
                }
                out.push_str("ok\n");
                return;
            }
        }
        out.push_str("err unavailable\n");
    }
}
