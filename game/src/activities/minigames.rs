//! Replayable local activities. Only successful rounds persist in the save.
use std::fmt::Write;

use crate::core::game_state::Game;
use crate::education::difficulty::Level;
use crate::emit;

use super::sequence;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MiniGame {
    Garden,
    Nature,
    Leader,
    Music,
    Grocery,
    Laundry,
}

impl MiniGame {
    pub(crate) fn parse(id: &str) -> Option<Self> {
        Some(match id {
            "garden_jobs" => Self::Garden,
            "nature_pairs" => Self::Nature,
            "follow_leader" => Self::Leader,
            "copy_tune" => Self::Music,
            "basket_count" => Self::Grocery,
            "laundry_sort" => Self::Laundry,
            _ => return None,
        })
    }

    fn id(self) -> &'static str {
        match self {
            Self::Garden => "garden_jobs",
            Self::Nature => "nature_pairs",
            Self::Leader => "follow_leader",
            Self::Music => "copy_tune",
            Self::Grocery => "basket_count",
            Self::Laundry => "laundry_sort",
        }
    }
}

const PRODUCE: [&str; 3] = ["apple", "carrot", "tomato"];
const CLOTHES: [&str; 7] = [
    "striped_shirt",
    "blue_sock",
    "green_towel",
    "red_sock",
    "yellow_shirt",
    "pink_towel",
    "orange_sock",
];
const LAUNDRY: [&str; 7] = ["shirt", "sock", "towel", "sock", "shirt", "towel", "sock"];

#[derive(Debug)]
enum Round {
    Order {
        choices: &'static [&'static str],
        pattern: Vec<&'static str>,
        placed: usize,
    },
    Laundry {
        sorted: usize,
        total: usize,
        offset: usize,
    },
    Count {
        found: [u8; 3],
        need: [u8; 3],
    },
    Pairs {
        cards: Vec<&'static str>,
        first: Option<usize>,
        second: Option<usize>,
        matched: u16,
    },
}

#[derive(Debug)]
pub struct MiniSession {
    game: MiniGame,
    round: Round,
}

impl MiniSession {
    fn new(game: MiniGame, level: Level, rng: &mut crate::core::rng::Rng) -> Self {
        let difficulty = match level {
            Level::Little => 0,
            Level::Growing => 1,
            Level::Big => 2,
        };
        let pattern = |choices: &'static [&str], order: &[&'static str]| Round::Order {
            choices,
            pattern: order.to_vec(),
            placed: 0,
        };
        let round = match game {
            MiniGame::Garden => {
                if difficulty == 0 {
                    pattern(
                        &["harvest", "plant", "water"],
                        &["plant", "water", "harvest"],
                    )
                } else {
                    pattern(
                        &["harvest", "plant", "soil", "water"],
                        &["soil", "plant", "water", "harvest"],
                    )
                }
            }
            MiniGame::Leader | MiniGame::Music => {
                let choices: &'static [&str] = if game == MiniGame::Leader {
                    &["wave", "sit", "cheer"]
                } else {
                    &["low", "middle", "high"]
                };
                let mut order = vec![choices[rng.below(3)]];
                for _ in 0..(2 + difficulty) {
                    let previous = choices
                        .iter()
                        .position(|choice| Some(choice) == order.last())
                        .unwrap();
                    order.push(choices[(previous + 1 + rng.below(2)) % choices.len()]);
                }
                pattern(choices, &order)
            }
            MiniGame::Laundry => Round::Laundry {
                sorted: 0,
                total: 3 + difficulty * 2,
                offset: rng.below(CLOTHES.len()),
            },
            MiniGame::Grocery => {
                let mut need = [
                    1 + difficulty as u8,
                    1 + difficulty as u8,
                    2 + difficulty as u8,
                ];
                need.rotate_left(rng.below(3));
                Round::Count {
                    found: [0; 3],
                    need,
                }
            }
            MiniGame::Nature => {
                let wildlife = ["butterfly", "leaf", "bird", "frog", "flower"];
                let mut cards: Vec<_> = wildlife[..3 + difficulty]
                    .iter()
                    .flat_map(|&id| [id, id])
                    .collect();
                for i in (1..cards.len()).rev() {
                    cards.swap(i, rng.below(i + 1));
                }
                Round::Pairs {
                    cards,
                    first: None,
                    second: None,
                    matched: 0,
                }
            }
        };
        Self { game, round }
    }

    fn done(&self) -> bool {
        match &self.round {
            Round::Order {
                placed, pattern, ..
            } => *placed == pattern.len(),
            Round::Laundry { sorted, total, .. } => sorted == total,
            Round::Count { found, need } => found == need,
            Round::Pairs { cards, matched, .. } => matched.count_ones() as usize == cards.len(),
        }
    }

    fn choose(&mut self, value: &str) -> &'static str {
        match &mut self.round {
            Round::Order {
                pattern, placed, ..
            } => {
                let Some(next) = sequence::next(pattern, *placed, &value) else {
                    return "retry";
                };
                *placed = next;
            }
            Round::Laundry { sorted, offset, .. } => {
                if LAUNDRY[(*offset + *sorted) % LAUNDRY.len()] != value {
                    return "retry";
                }
                *sorted += 1;
            }
            Round::Count { found, need } => {
                let Some(i) = PRODUCE.iter().position(|&id| id == value) else {
                    return "unavailable";
                };
                if found[i] >= need[i] {
                    return "retry";
                }
                found[i] += 1;
            }
            Round::Pairs {
                cards,
                first,
                second,
                matched,
            } => {
                let Ok(i) = value.parse::<usize>() else {
                    return "unavailable";
                };
                if i >= cards.len()
                    || second.is_some()
                    || *first == Some(i)
                    || *matched & (1 << i) != 0
                {
                    return "unavailable";
                }
                if let Some(j) = first.take() {
                    if cards[j] != cards[i] {
                        *first = Some(j);
                        *second = Some(i);
                        return "retry";
                    }
                    *matched |= (1 << i) | (1 << j);
                } else {
                    *first = Some(i);
                    return "reveal";
                }
            }
        }
        if self.done() {
            "done"
        } else {
            "ok"
        }
    }

    fn describe(&self, out: &mut String) {
        let _ = writeln!(
            out,
            "game {} {}",
            self.game.id(),
            if self.done() { "done" } else { "active" }
        );
        match &self.round {
            Round::Order {
                choices,
                pattern,
                placed,
            } => {
                let _ = writeln!(out, "options {}", choices.join(" "));
                let _ = writeln!(out, "pattern {}", pattern.join(" "));
                let _ = writeln!(out, "placed {placed}");
            }
            Round::Laundry {
                sorted,
                total,
                offset,
            } => {
                let _ = writeln!(out, "options shirt sock towel");
                let _ = writeln!(
                    out,
                    "laundry {} {sorted} {total}",
                    CLOTHES[(offset + sorted) % CLOTHES.len()]
                );
            }
            Round::Count { found, need } => {
                for i in 0..PRODUCE.len() {
                    let _ = writeln!(out, "produce {} {} {}", PRODUCE[i], found[i], need[i]);
                }
            }
            Round::Pairs {
                cards,
                first,
                second,
                matched,
            } => {
                let _ = writeln!(out, "cards {}", cards.join(" "));
                let _ = writeln!(out, "matched {matched}");
                for index in [first, second].into_iter().flatten() {
                    let _ = writeln!(out, "open {index}");
                }
            }
        }
    }
}

impl Game {
    pub(crate) fn open_mini(&mut self, game: MiniGame) {
        self.minigame = Some(MiniSession::new(game, self.level(), &mut self.rng));
        emit!(self.events, "open minigame {}", game.id());
    }

    pub(crate) fn mini_command(&mut self, op: &str, value: &str, out: &mut String) {
        if op == "cancel" {
            self.minigame = None;
            out.push_str("ok\n");
            return;
        }
        let level = self.level();
        let Some(session) = self.minigame.as_mut() else {
            out.push_str("unavailable\n");
            return;
        };
        match op {
            "state" => session.describe(out),
            "again" => {
                *session = MiniSession::new(session.game, level, &mut self.rng);
                out.push_str("ok\n");
            }
            "cover" => {
                if let Round::Pairs { first, second, .. } = &mut session.round {
                    if second.take().is_some() {
                        *first = None;
                    }
                }
                out.push_str("ok\n");
            }
            "choose" if !session.done() => {
                let reply = session.choose(value);
                if reply == "done" {
                    let key = format!("mini-{}", session.game.id());
                    self.progress
                        .set_value(&key, self.progress.value(&key).saturating_add(1));
                    self.mark_dirty();
                    emit!(self.events, "sfx cheer");
                }
                let _ = writeln!(out, "{reply}");
            }
            _ => out.push_str("unavailable\n"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::game_state::test_game;
    use crate::core::rng::Rng;

    #[test]
    fn rounds_match_the_selected_level() {
        let mut rng = Rng::new(15);
        for (extra, level) in [Level::Little, Level::Growing, Level::Big]
            .into_iter()
            .enumerate()
        {
            let game = MiniSession::new(MiniGame::Nature, level, &mut rng);
            let Round::Pairs { cards, .. } = game.round else {
                panic!("expected cards");
            };
            assert_eq!(cards.len(), 6 + 2 * extra);
            for name in &cards {
                assert_eq!(cards.iter().filter(|card| card == &name).count(), 2);
            }
            let game = MiniSession::new(MiniGame::Music, level, &mut rng);
            let Round::Order { pattern, .. } = game.round else {
                panic!("expected notes");
            };
            assert_eq!(pattern.len(), 3 + extra);
            assert!(pattern.windows(2).all(|notes| notes[0] != notes[1]));
        }
    }

    #[test]
    fn a_cancelled_round_does_not_overwrite_a_completed_round_in_the_save() {
        let mut game = test_game();
        let mut out = String::new();
        game.open_mini(MiniGame::Garden);
        let Some(MiniSession {
            round: Round::Order { pattern, .. },
            ..
        }) = &game.minigame
        else {
            panic!("expected garden sequence");
        };
        for step in pattern.clone() {
            game.mini_command("choose", step, &mut out);
        }
        assert!(out.ends_with("done\n"));
        game.mini_command("choose", "harvest", &mut out);
        assert!(out.ends_with("unavailable\n"));
        game.mini_command("again", "", &mut out);
        game.mini_command("cancel", "", &mut out);
        assert!(game.minigame.is_none());

        let mut save = String::new();
        game.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        assert_eq!(loaded.progress.value("mini-garden_jobs"), 1);
        assert!(loaded.minigame.is_none());
    }
}
