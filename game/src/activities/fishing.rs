//! Willow Pond records a discovery only when the fish is safely released.
use std::fmt::Write;

use crate::character::player::Target;
use crate::core::game_state::Game;
use crate::emit;

pub const MENTOR: &str = "oscar";
const ALBUM: &str = "pond_fish";
const ADVENTURE: &str = "pond_adventure";
const ALL_FISH: u16 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Fish {
    Goldfish,
    Bluegill,
}

impl Fish {
    const ALL: [Self; 2] = [Self::Goldfish, Self::Bluegill];

    fn id(self) -> &'static str {
        match self {
            Self::Goldfish => "goldfish",
            Self::Bluegill => "bluegill",
        }
    }

    fn bit(self) -> u16 {
        match self {
            Self::Goldfish => 1,
            Self::Bluegill => 2,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Stage {
    Choose,
    Ready,
    Casting,
    Waiting,
    Bite,
    Reeling,
    Observe,
    Identified,
    Releasing,
    Done,
}

impl Stage {
    fn id(self) -> &'static str {
        match self {
            Self::Choose => "choose",
            Self::Ready => "ready",
            Self::Casting => "casting",
            Self::Waiting => "waiting",
            Self::Bite => "bite",
            Self::Reeling => "reeling",
            Self::Observe => "observe",
            Self::Identified => "identified",
            Self::Releasing => "releasing",
            Self::Done => "done",
        }
    }

    fn timed(self) -> Option<(f32, Self)> {
        match self {
            Self::Casting => Some((0.85, Self::Waiting)),
            Self::Waiting => Some((1.75, Self::Bite)),
            Self::Reeling => Some((1.08, Self::Observe)),
            Self::Releasing => Some((1.12, Self::Done)),
            _ => None,
        }
    }
}

#[derive(Debug)]
pub struct Fishing {
    spot: usize,
    stage: Stage,
    elapsed: f32,
    fish: Option<Fish>,
}

impl Fishing {
    fn enter(&mut self, stage: Stage) {
        self.stage = stage;
        self.elapsed = 0.0;
    }
}

impl Game {
    fn pond_adventure(&self) -> &'static str {
        match self.progress.value(ADVENTURE) {
            1 => "active",
            2 => "complete",
            _ => "optional",
        }
    }

    pub(crate) fn pond_topic(&self, first: bool) -> &'static str {
        match self.pond_adventure() {
            "active" => "pond_active",
            "complete" => "pond_done",
            _ if first => "greet",
            _ => "chat",
        }
    }

    pub(crate) fn use_fishing_spot(&mut self, spot: usize) {
        if self.fishing.is_some() {
            return;
        }
        self.fishing = Some(Fishing {
            spot,
            stage: Stage::Choose,
            elapsed: 0.0,
            fish: None,
        });
        emit!(self.events, "open pond");
    }

    pub(crate) fn update_fishing(&mut self, dt: f32) {
        let Some(session) = &mut self.fishing else {
            return;
        };
        let Some((duration, next)) = session.stage.timed() else {
            return;
        };
        session.elapsed += dt;
        if session.elapsed >= duration {
            session.enter(next);
            emit!(self.events, "pond {}", next.id());
        }
    }

    pub(crate) fn pond_command(&mut self, action: &str, arg: &str, out: &mut String) {
        let album = self.progress.value(ALBUM) & ALL_FISH;
        match (action, arg) {
            ("album", _) => {
                for fish in Fish::ALL {
                    let _ = writeln!(
                        out,
                        "fish {} {}",
                        fish.id(),
                        u8::from(album & fish.bit() != 0)
                    );
                }
                let _ = writeln!(
                    out,
                    "adventure {} {}",
                    self.pond_adventure(),
                    album.count_ones()
                );
                return;
            }
            ("adventure", "start") => {
                let with_oscar = self
                    .talking_to
                    .is_some_and(|i| self.data.npcs[self.npcs[i].def].id == MENTOR);
                if !with_oscar {
                    out.push_str("err unavailable\n");
                    return;
                }
                self.set_pond_adventure(if album == ALL_FISH { 2 } else { 1 });
                out.push_str("ok\n");
                return;
            }
            ("adventure", "pause") if self.pond_adventure() == "active" => {
                self.set_pond_adventure(0);
                out.push_str("ok\n");
                return;
            }
            ("close", _) => {
                self.fishing = None;
                out.push_str("ok\n");
                return;
            }
            _ => {}
        }

        let Some(session) = self
            .fishing
            .as_ref()
            .filter(|f| self.in_range(Target::Prop(f.spot)))
        else {
            out.push_str("err unavailable\n");
            return;
        };
        let fish = session.fish;
        let next = match (session.stage, action) {
            (_, "state") => None,
            (Stage::Choose, "rod") => Some(Stage::Ready),
            (Stage::Ready, "cast") => Some(Stage::Casting),
            (Stage::Bite, "reel") => Some(Stage::Reeling),
            (Stage::Observe, "identify") if fish.is_some_and(|fish| fish.id() == arg) => {
                Some(Stage::Identified)
            }
            (Stage::Observe, "identify") => {
                out.push_str("err fish\n");
                return;
            }
            (Stage::Identified, "release") => Some(Stage::Releasing),
            (Stage::Done, "again") => Some(Stage::Ready),
            _ => {
                out.push_str("err step\n");
                return;
            }
        };
        if let Some(next) = next {
            let session = self.fishing.as_mut().unwrap();
            session.enter(next);
            if next == Stage::Casting {
                session.fish = Some(
                    Fish::ALL
                        .into_iter()
                        .find(|fish| album & fish.bit() == 0)
                        .unwrap_or_else(|| Fish::ALL[self.rng.below(Fish::ALL.len())]),
                );
            } else if next == Stage::Ready {
                session.fish = None;
            } else if next == Stage::Releasing {
                let updated = album | fish.unwrap().bit();
                if updated != album {
                    self.progress.set_value(ALBUM, updated);
                    self.progress.check(&self.data.rewards, &mut self.events);
                    self.mark_dirty();
                }
                if updated == ALL_FISH && self.pond_adventure() == "active" {
                    self.set_pond_adventure(2);
                }
            }
            emit!(self.events, "pond {}", next.id());
        }
        self.describe_fishing(out);
    }

    fn set_pond_adventure(&mut self, state: u16) {
        if self.progress.value(ADVENTURE) != state {
            self.progress.set_value(ADVENTURE, state);
            self.mark_dirty();
            emit!(self.events, "pond adventure");
        }
    }

    fn describe_fishing(&self, out: &mut String) {
        let Some(session) = &self.fishing else { return };
        let duration = session
            .stage
            .timed()
            .map(|(seconds, _)| seconds)
            .unwrap_or(0.0);
        let showing = matches!(
            session.stage,
            Stage::Observe | Stage::Identified | Stage::Releasing | Stage::Done
        );
        let fish = session
            .fish
            .filter(|_| showing)
            .map(Fish::id)
            .unwrap_or("-");
        let _ = writeln!(
            out,
            "pond {} {} {:.2} {}",
            session.stage.id(),
            fish,
            duration,
            self.pond_adventure()
        );
    }
}
