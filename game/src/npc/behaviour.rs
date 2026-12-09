//! Resident NPC state machine:
//!
//! ```text
//! IDLE (activity at their spot) ──timer──▶ WANDER ──arrive──▶ RETURN_TO_ACTIVITY ──▶ IDLE
//!    │                                       │                     │
//!    └──────── player comes close (cooldown over) ────────▶ NOTICE_PLAYER ──player leaves──▶ RETURN
//!                                                                  │
//!                                                  player talks ──▶ INTERACT ──dialogue ends──▶ RETURN
//! ```
//!
//! Each update is O(1) except an occasional short A* when a walk starts. NPCs far from the
//! player are updated at a lower rate by the caller.

use super::npc::{Bubble, Npc, State};
use crate::character::animation::Anim;
use crate::character::movement::Step;
use crate::core::math::{Vec2, TILE};
use crate::core::rng::Rng;
use crate::data::NpcDef;
use crate::world::map::Grid;

use crate::world::navigation::Navigator;

pub struct Ctx<'a, G: Grid> {
    pub grid: &'a G,
    pub nav: &'a mut Navigator,
    pub rng: &'a mut Rng,
    pub player: Vec2,
    /// False while a menu/activity is open: NPCs then leave the child alone.
    pub player_free: bool,
}

#[derive(Debug, PartialEq)]
pub enum Outcome {
    None,
    Noticed,
}

const NOTICE_COOLDOWN: f32 = 14.0;
const TALK_COOLDOWN: f32 = 8.0;

/// Walkable spots beside tree canopies and awnings on the town map.
/// Keep doorways free and give neighbouring residents distinct destinations.
pub fn seek_cover(npc: &mut Npc, id: &str, raining: bool) {
    if npc.state == State::Interact || npc.bench || npc.shelter.is_some() == raining {
        return;
    }
    npc.shelter = if raining {
        let (x, y) = match id {
            "mimi" => (25, 24),
            "leo" => (14, 20),
            "grandpa_henry" => (13, 21),
            "luna" => (26, 11),
            "sophie" => (27, 10),
            "oscar" => (26, 9),
            "oliver" => (33, 20),
            "max" => (12, 20),
            "noah" => (12, 16),
            "amelia" => (13, 17),
            _ => return,
        };
        Some(Vec2::tile_center(x, y))
    } else {
        None
    };
    npc.mover.clear_path();
    npc.state = State::ReturnToActivity;
}

pub fn update<G: Grid>(npc: &mut Npc, def: &NpcDef, ctx: &mut Ctx<G>, dt: f32) -> Outcome {
    npc.tick_timers(dt);
    let d = npc.mover.pos.dist(ctx.player);
    let notice_r = def.notice * TILE;
    let can_notice = ctx.player_free && npc.cooldown <= 0.0 && d < notice_r && def.notice > 0.0;
    let mut outcome = Outcome::None;
    npc.mover.prev = npc.mover.pos;

    match npc.state {
        State::Idle => {
            npc.timer -= dt;
            if can_notice {
                outcome = notice(npc);
            } else if npc.shelter.is_none() && npc.timer <= 0.0 {
                if def.wander > 0 && start_station_walk(npc, def, ctx) {
                    npc.state = State::Wander;
                } else {
                    npc.timer = 3.0 + ctx.rng.unit() * 5.0;
                }
            } else {
                npc.mover.dir = def.work_dir;
            }
        }
        State::AtStation => {
            npc.timer -= dt;
            if can_notice {
                outcome = notice(npc);
            } else if npc.timer <= 0.0 {
                npc.state = State::ReturnToActivity;
            }
        }
        State::Wander | State::ReturnToActivity => {
            if can_notice {
                outcome = notice(npc);
            } else {
                if npc.state == State::ReturnToActivity && !npc.mover.has_path() {
                    let destination = npc.shelter.unwrap_or(npc.home);
                    if npc.mover.pos.dist(destination) < 4.0 || !ctx.nav.find(ctx.grid, npc.mover.pos, destination, &mut npc.mover.path) {
                        arrive_home(npc, def, ctx.rng);
                    } else {
                        npc.mover.path_i = 0;
                    }
                }
                match npc.mover.follow(ctx.grid, dt) {
                    Step::Moving => {},
                    Step::Arrived | Step::Stuck | Step::Idle => {
                        if npc.state == State::Wander {
                            npc.state = State::AtStation;
                            npc.timer = 4.0 + ctx.rng.unit() * 3.0;
                            npc.say_bubble(Bubble::Activity, 2.5);
                            npc.mover.dir = def.work_dir;
                        } else {
                            arrive_home(npc, def, ctx.rng);
                        }
                    }
                }
            }
        }
        State::NoticePlayer => {
            npc.timer -= dt;
            npc.mover.face_point(ctx.player);
            if d > notice_r + TILE * 1.5 || npc.timer <= 0.0 || !ctx.player_free {
                npc.cooldown = NOTICE_COOLDOWN;
                npc.state = State::ReturnToActivity;
            }
        }
        State::Interact => {
            if npc.pose.is_none() {
                npc.mover.face_point(ctx.player);
            }
        }
    }

    let travelled = npc.mover.pos.dist(npc.mover.prev);
    let at_station = def.station.is_some_and(|(x,y)| npc.mover.pos.dist(Vec2::tile_center(x,y)) < 4.0);
    let at_home = npc.mover.pos.dist(npc.home) < 4.0;
    // Luna's easel is beside her home position. Her second stop is the flowerbed.
    let working = at_home || (at_station && def.id != "luna");
    let anim = match npc.pose {
        _ if npc.state == State::Interact => Anim::Interact,
        Some((a, _)) => a,
        None if travelled > 0.01 => Anim::Walk,
        None if !working => Anim::Idle,
        None if matches!(npc.state, State::Idle | State::AtStation) => Anim::Work,
        None => Anim::Idle,
    };
    npc.anim.set(anim);
    let elapsed = if anim == Anim::Walk {
        travelled / super::npc::NPC_SPEED
    } else { dt };
    npc.anim.update(elapsed);
    outcome
}

fn notice(npc: &mut Npc) -> Outcome {
    npc.mover.clear_path();
    npc.state = State::NoticePlayer;
    npc.timer = 6.0;
    npc.say_bubble(Bubble::Notice, 1.4);
    npc.react(Anim::Wave, 1.2);
    Outcome::Noticed
}

fn arrive_home(npc: &mut Npc, def: &NpcDef, rng: &mut Rng) {
    npc.mover.clear_path();
    npc.state = State::Idle;
    npc.timer = 4.0 + rng.unit() * 6.0;
    npc.mover.dir = def.work_dir;
}

fn start_station_walk<G: Grid>(npc: &mut Npc, def: &NpcDef, ctx: &mut Ctx<G>) -> bool {
    let Some((tx, ty)) = def.station else { return false };
    let destination = Vec2::tile_center(tx, ty);
    if ctx.nav.find(ctx.grid, npc.mover.pos, destination, &mut npc.mover.path) && ctx.nav.reached {
        npc.mover.path_i = 0;
        true
    } else {
        npc.mover.clear_path();
        false
    }
}

/// The player started talking to this NPC.
pub fn begin_interaction(npc: &mut Npc, player: Vec2) {
    npc.mover.clear_path();
    npc.state = State::Interact;
    npc.mover.face_point(player);
    npc.bubble = None;
}

/// Dialogue closed; `react` is an optional reaction pose chosen by the dialogue.
pub fn end_interaction(npc: &mut Npc, react: Option<Anim>) {
    if npc.state != State::Interact {
        return;
    }
    npc.cooldown = TALK_COOLDOWN;
    npc.state = State::ReturnToActivity;
    if let Some(a) = react {
        npc.react(a, 1.6);
        npc.say_bubble(Bubble::Heart, 1.6);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::movement::Dir;
    use crate::world::map::test_grid::AsciiGrid;

    fn def() -> NpcDef {
        NpcDef {
            id: "max".into(),
            species: "puppy".into(),
            scene: Some("town".into()),
            spot: (5, 5),
            wander: 3,
            station: Some((7, 5)),
            request: None,
            pictogram: "-".into(),
            notice: 3.0,
            voice: 1.0,
            work_dir: Dir::Down,
        }
    }

    fn run(npc: &mut Npc, d: &NpcDef, g: &AsciiGrid, player: Vec2, secs: f32, free: bool) -> Vec<Outcome> {
        let mut nav = Navigator::default();
        let mut rng = Rng::new(5);
        let mut out = Vec::new();
        let mut t = 0.0;
        while t < secs {
            let mut ctx = Ctx { grid: g, nav: &mut nav, rng: &mut rng, player, player_free: free };
            out.push(update(npc, d, &mut ctx, 1.0 / 60.0));
            t += 1.0 / 60.0;
        }
        out
    }

    fn grid() -> AsciiGrid {
        AsciiGrid::new(&[".............."; 12])
    }

    #[test]
    fn baker_only_prepares_food_at_his_counter_and_stops_to_talk() {
        let mut d = def();
        d.id = "benny".into();
        let home = Vec2::tile_center(5, 5);
        let mut npc = Npc::new(0, Some(0), home);
        let far = Vec2::tile_center(13, 11);
        let g = grid();
        run(&mut npc, &d, &g, far, 0.1, true);
        assert_eq!(npc.anim.anim, Anim::Work);
        npc.mover.pos = Vec2::tile_center(6, 5);
        run(&mut npc, &d, &g, far, 0.1, true);
        assert_eq!(npc.anim.anim, Anim::Idle);
        begin_interaction(&mut npc, far);
        run(&mut npc, &d, &g, far, 0.1, false);
        assert_eq!(npc.anim.anim, Anim::Interact);
    }

    #[test]
    fn idles_then_wanders_then_returns() {
        let g = grid();
        let d = def();
        let mut npc = Npc::new(0, Some(0), Vec2::tile_center(5, 5));
        let far = Vec2::tile_center(13, 11);
        let mut states = Vec::new();
        let mut nav = Navigator::default();
        let mut rng = Rng::new(11);
        for _ in 0..(60 * 40) {
            let mut ctx = Ctx { grid: &g, nav: &mut nav, rng: &mut rng, player: far, player_free: true };
            update(&mut npc, &d, &mut ctx, 1.0 / 60.0);
            if states.last() != Some(&npc.state) {
                states.push(npc.state);
            }
        }
        assert!(states.contains(&State::AtStation));
        assert!(states.contains(&State::Wander), "{states:?}");
        assert!(states.contains(&State::ReturnToActivity), "{states:?}");
        assert!(npc.mover.pos.dist(npc.home) < TILE * 4.0);
    }

    #[test]
    fn notices_player_once_then_cools_down() {
        let g = grid();
        let d = def();
        let mut npc = Npc::new(0, Some(0), Vec2::tile_center(5, 5));
        let near = Vec2::tile_center(6, 5);
        let out = run(&mut npc, &d, &g, near, 3.0, true);
        assert_eq!(out.iter().filter(|o| **o == Outcome::Noticed).count(), 1);
        assert_eq!(npc.state, State::NoticePlayer);
        // player walks away: npc returns and does not immediately notice again
        let far = Vec2::tile_center(13, 11);
        run(&mut npc, &d, &g, far, 1.0, true);
        assert_ne!(npc.state, State::NoticePlayer);
        assert!(npc.cooldown > 0.0);
        let out = run(&mut npc, &d, &g, near, 2.0, true);
        assert!(!out.contains(&Outcome::Noticed), "cooldown respected");
    }

    #[test]
    fn interaction_freezes_until_dialogue_ends() {
        let g = grid();
        let d = def();
        let mut npc = Npc::new(0, Some(0), Vec2::tile_center(5, 5));
        let p = Vec2::tile_center(5, 7);
        begin_interaction(&mut npc, p);
        let start = npc.mover.pos;
        run(&mut npc, &d, &g, p, 5.0, false);
        assert_eq!(npc.state, State::Interact);
        assert_eq!(npc.mover.pos, start);
        assert_eq!(npc.mover.dir, Dir::Down);
        end_interaction(&mut npc, Some(Anim::Happy));
        assert_eq!(npc.state, State::ReturnToActivity);
        assert!(npc.pose.is_some());
    }

    #[test]
    fn no_noticing_while_child_is_in_a_menu() {
        let g = grid();
        let d = def();
        let mut npc = Npc::new(0, Some(0), Vec2::tile_center(5, 5));
        let out = run(&mut npc, &d, &g, Vec2::tile_center(5, 6), 2.0, false);
        assert!(!out.contains(&Outcome::Noticed));
    }
}
