//! Local friendship activities. Invitations and rounds are temporary; shared memories are saved.
use std::fmt::Write;

use crate::character::animation::Anim;
use crate::character::movement::Dir;
use crate::character::player::Target;
use crate::core::game_state::Game;
use crate::core::math::{Vec2, TILE};
use crate::emit;
use crate::npc::npc::{Bubble, State, NPC_SPEED};
use crate::world::collision::{blocked, move_and_slide, RADIUS};

pub const FRIENDS: [&str; 3] = ["sophie", "noah", "amelia"];
const HIDING_SPOTS: [&str; 3] = ["leaf", "flag", "shell"];
const ACTIVITIES: [&str; 9] = ["seek", "ball", "sand", "draw", "read", "share", "observe", "picnic", "storytime"];
const FOLLOW_INTERVAL: f32 = 0.44;
const PERSONAL_SPACE: f32 = RADIUS * 2.5;
const SAND_SLOTS: u8 = 8;

pub(crate) fn has_memory_activity(activity: &str) -> bool {
    ACTIVITIES.contains(&activity)
}

#[derive(Debug)]
pub struct Companion {
    npc: usize,
    retry: f32,
    separated: f32,
}

#[derive(Debug)]
struct Search {
    npc: usize,
    spot: usize,
    start: Vec2,
}

#[derive(Debug)]
struct Play {
    npc: usize,
    activity: &'static str,
    pieces: Vec<u8>,
    turn: &'static str,
    elapsed: f32,
}

#[derive(Default, Debug)]
pub struct Friends {
    companion: Option<Companion>,
    search: Option<Search>,
    last_spot: Option<usize>,
    play: Option<Play>,
}

fn offered(id: &str, activity: &str) -> bool {
    matches!(
        (id, activity),
        ("noah", "seek" | "ball" | "share")
            | ("amelia", "sand" | "draw" | "read")
            | ("sophie", "observe" | "draw")
    )
}

impl Game {
    fn friend_id(&self, index: usize) -> &str {
        &self.data.npcs[self.npcs[index].def].id
    }

    fn talking_friend(&self) -> Option<usize> {
        self.talking_to
            .filter(|&i| FRIENDS.contains(&self.friend_id(i)) && self.in_range(Target::Npc(i)))
    }

    pub(crate) fn reset_friends(&mut self, keep_companion: bool) {
        if !keep_companion { self.dismiss_companion(); }
        self.end_search(false);
        self.friends.play = None;
    }

    fn dismiss_companion(&mut self) {
        if let Some(companion) = self.friends.companion.take() {
            let npc = &mut self.npcs[companion.npc];
            if npc.scene != self.data.scene_index("town") {
                npc.scene = self.data.scene_index("town");
                npc.mover.teleport(npc.home);
            }
            npc.state = State::ReturnToActivity;
            npc.cooldown = 14.0;
            npc.mover.clear_path();
            npc.mover.speed = NPC_SPEED;
            emit!(self.events, "friends changed");
        }
    }

    pub(crate) fn following_friend(&self) -> Option<usize> {
        self.friends.companion.as_ref().map(|friend| friend.npc)
    }

    pub(crate) fn place_companion_in_scene(&mut self) {
        let Some(index) = self.following_friend() else { return };
        let player = self.player.mover.pos;
        let pos = self.companion_anchors().into_iter()
            .find(|&point| !blocked(&self.scene, point, RADIUS))
            .unwrap_or(player);
        let npc = &mut self.npcs[index];
        npc.scene = Some(self.scene.index);
        npc.mover.teleport(pos);
        npc.mover.dir = self.player.mover.dir;
        npc.bubble = None;
        npc.pose = None;
    }

    pub(crate) fn seeking_friend(&self) -> bool {
        self.friends.search.is_some()
    }

    /// Anchor near the player, preferring open space to the side or behind them.
    fn companion_anchors(&self) -> [Vec2; 6] {
        let player = self.player.mover.pos;
        let forward = match self.player.mover.dir {
            Dir::Down => Vec2::new(0.0, 1.0),
            Dir::Up => Vec2::new(0.0, -1.0),
            Dir::Left => Vec2::new(-1.0, 0.0),
            Dir::Right => Vec2::new(1.0, 0.0),
        };
        let side = Vec2::new(-forward.y, forward.x);
        [
            side * 41.0 - forward * 19.0,
            side * -41.0 - forward * 19.0,
            forward * -47.0,
            side * 53.0,
            side * -53.0,
            forward * 48.0,
        ]
        .map(|offset| player + offset)
    }

    pub(crate) fn update_companion(&mut self, dt: f32, blocking: bool) {
        let Some(friend) = self.friends.companion.as_ref() else {
            return;
        };
        let index = friend.npc;
        let anchors = self.companion_anchors();
        let player = self.player.mover.pos;
        let player_delta = player - self.player.mover.prev;
        let friend = self.friends.companion.as_mut().unwrap();
        let npc = &mut self.npcs[index];
        npc.mover.prev = npc.mover.pos;
        npc.tick_timers(dt);
        let distance = npc.mover.pos.dist(player);
        npc.mover.speed = if distance > 100.0 { 181.0 } else { 164.0 };
        if distance < PERSONAL_SPACE + 8.0 {
            // The friend yields the walking space rather than blocking the child.
            let away = if distance > 0.5 {
                (npc.mover.pos - player).normalized()
            } else {
                (anchors[0] - player).normalized()
            };
            let candidates = [away, Vec2::new(-away.y, away.x), Vec2::new(away.y, -away.x)];
            if let Some(candidate) = candidates
                .into_iter()
                .map(|d| move_and_slide(&self.scene, npc.mover.pos, d * 150.0 * dt, RADIUS))
                .find(|candidate| candidate.dist(player) > distance + 0.01)
            {
                npc.mover.face(candidate - npc.mover.pos);
                npc.mover.pos = candidate;
                npc.mover.clear_path();
            }
        } else if !blocking
            && self.talking_to != Some(index)
            && self.player.target != Some(Target::Npc(index))
        {
            friend.retry -= dt;
            friend.separated = if distance > TILE * 4.0 {
                friend.separated + dt
            } else {
                0.0
            };
            // Reconnect out of view at a clear, reachable spot if the normal walk fell far behind.
            if distance > TILE * 7.0 && friend.separated > 3.5 && friend.retry <= 0.0 {
                let mut path = Vec::new();
                if let Some(anchor) = anchors.into_iter().find(|&p| {
                    !blocked(&self.scene, p, RADIUS)
                        && self.nav.find(&self.scene, p, player, &mut path)
                        && self.nav.reached
                }) {
                    npc.mover.teleport(anchor);
                    npc.mover.face_point(player);
                    friend.separated = 0.0;
                    emit!(
                        self.events,
                        "friends reunited {}",
                        self.data.npcs[npc.def].id
                    );
                }
                friend.retry = FOLLOW_INTERVAL;
            } else {
                let needs_follow =
                    distance > 67.0 || (player_delta.len() > 0.01 && distance > 48.0);
                if !needs_follow {
                    npc.mover.clear_path();
                } else if friend.retry <= 0.0 {
                    friend.retry = FOLLOW_INTERVAL;
                    let current = npc.mover.pos;
                    let side = anchors[..2]
                        .iter()
                        .min_by(|a, b| current.dist(**a).total_cmp(&current.dist(**b)))
                        .copied();
                    let goal = side
                        .into_iter()
                        .chain(anchors)
                        .find(|&point| !blocked(&self.scene, point, RADIUS));
                    if let Some(goal) = goal {
                        let fresh_goal =
                            !npc.mover.destination().is_some_and(|p| p.dist(goal) < 12.0);
                        if fresh_goal
                            && self
                                .nav
                                .find(&self.scene, current, goal, &mut npc.mover.path)
                        {
                            npc.mover.path_i = 0;
                        } else if fresh_goal {
                            npc.mover.clear_path();
                        }
                    }
                }
                let _ = npc.mover.follow(&self.scene, dt);
                if npc.mover.pos.dist(player) < PERSONAL_SPACE
                    && npc.mover.pos.dist(player) < distance
                {
                    npc.mover.pos = npc.mover.prev;
                    npc.mover.clear_path();
                }
            }
        }
        let travel = npc.mover.pos.dist(npc.mover.prev);
        let anim = if travel > 0.01 {
            Anim::Walk
        } else if self.talking_to == Some(index) {
            Anim::Interact
        } else if let Some((pose, _)) = npc.pose {
            pose
        } else if self.player.anim.anim == Anim::Sit && distance <= 80.0 {
            npc.mover.dir = Dir::Down;
            Anim::Sit
        } else {
            Anim::Idle
        };
        let previous = npc.anim;
        npc.anim.set(anim);
        npc.anim.update(if anim == Anim::Walk {
            travel / NPC_SPEED
        } else {
            dt
        });
        if let Some(contact) = npc.anim.foot_contact(previous, true) {
            self.events.footstep(
                &self.data.scenes[self.scene.index],
                npc.mover.pos,
                contact,
                true,
            );
        }
    }

    fn remember(&mut self, index: usize, activity: &str) {
        let id = self.friend_id(index).to_string();
        self.record_shared_memory(&id, activity);
    }

    pub(crate) fn record_shared_memory(&mut self, id: &str, activity: &str) {
        let bit = 1
            << ACTIVITIES
                .iter()
                .position(|&value| value == activity)
                .unwrap();
        let key = format!("mem_{id}");
        let original = self.progress.value(&key);
        if original & bit == 0 {
            self.progress.set_value(&key, original | bit);
            self.mark_dirty();
        }
    }

    pub(crate) fn use_hiding_spot(&mut self, prop: usize) {
        let Some(search) = &self.friends.search else {
            return;
        };
        let marker = &self.data.scenes[self.scene.index].props[prop].variant;
        if marker != HIDING_SPOTS[search.spot] {
            emit!(self.events, "friends missed");
            return;
        }
        self.end_search(true);
        emit!(self.events, "friends found");
        emit!(self.events, "sfx correct");
    }

    fn end_search(&mut self, found: bool) {
        let Some(search) = self.friends.search.take() else {
            return;
        };
        let scene = self.data.npcs[self.npcs[search.npc].def]
            .scene
            .as_deref()
            .unwrap_or("town");
        let npc = &mut self.npcs[search.npc];
        npc.scene = self.data.scene_index(scene);
        let player = self.player.mover.pos;
        let pos = if found {
            let origin = self.data.scenes[self.scene.index]
                .props
                .iter()
                .find(|prop| prop.variant == HIDING_SPOTS[search.spot])
                .map(|prop| Vec2::tile_center(prop.tx, prop.ty))
                .unwrap_or(search.start);
            [
                Vec2::new(32.0, 0.0),
                Vec2::new(-32.0, 0.0),
                Vec2::new(0.0, 39.0),
                Vec2::new(0.0, -39.0),
            ]
            .into_iter()
            .map(|offset| origin + offset)
            .find(|&p| p.dist(player) >= PERSONAL_SPACE && !blocked(&self.scene, p, RADIUS))
            .unwrap_or(search.start)
        } else {
            search.start
        };
        npc.mover.teleport(pos);
        npc.state = State::ReturnToActivity;
        npc.cooldown = 12.0;
        if found {
            npc.react(Anim::Happy, 2.0);
            npc.say_bubble(Bubble::Heart, 2.3);
            self.remember(search.npc, "seek");
        }
        emit!(self.events, "friends changed");
    }

    fn launch_friend_activity(&mut self, npc: usize, activity: &'static str) {
        if activity == "seek" {
            if self.following_friend() == Some(npc) {
                self.dismiss_companion();
            }
            let spot = match self.friends.last_spot {
                Some(previous) => {
                    (previous + 1 + self.rng.below(HIDING_SPOTS.len() - 1)) % HIDING_SPOTS.len()
                }
                None => self.rng.below(HIDING_SPOTS.len()),
            };
            self.friends.last_spot = Some(spot);
            self.friends.search = Some(Search {
                npc,
                spot,
                start: self.npcs[npc].mover.pos,
            });
            self.npcs[npc].scene = None;
            self.npcs[npc].mover.clear_path();
            emit!(self.events, "friends changed");
        } else {
            self.friends.play = Some(Play {
                npc,
                activity,
                pieces: Vec::with_capacity(12),
                turn: "ready",
                elapsed: 0.0,
            });
        }
    }

    pub(crate) fn update_friend_play(&mut self, dt: f32) {
        let Some(play) = self.friends.play.as_mut() else {
            return;
        };
        if !matches!(play.turn, "out" | "back" | "partner") {
            return;
        }
        play.elapsed += dt;
        let duration = if play.turn == "partner" { 0.48 } else { 0.67 };
        if play.elapsed < duration {
            return;
        }
        play.elapsed = 0.0;
        if play.turn == "out" {
            play.turn = "back";
        } else {
            if play.activity == "ball" {
                play.pieces.push(0);
            } else if play.activity == "sand" {
                let previous = *play.pieces.last().unwrap();
                let slot = previous / 3;
                let next = (0..SAND_SLOTS)
                    .filter(|&s| !play.pieces.iter().any(|&piece| piece / 3 == s))
                    .min_by_key(|&s| (s % 4).abs_diff(slot % 4) + 2 * (s / 4).abs_diff(slot / 4));
                if let Some(next) = next {
                    play.pieces.push(next * 3 + (previous + 1) % 3);
                }
            } else if play.activity == "draw" {
                let previous = *play.pieces.last().unwrap();
                play.pieces.push((previous + 1) % 3);
            }
            play.turn = if matches!(play.activity, "ball" | "observe" | "share")
                && play.pieces.len() == 3
            {
                "done"
            } else {
                "ready"
            };
        }
        emit!(self.events, "friends turn");
        if play.turn == "done" {
            let (npc, activity) = (play.npc, play.activity);
            self.remember(npc, activity);
        }
    }

    pub(crate) fn friend_command(&mut self, action: &str, arg: &str, out: &mut String) {
        match action {
            "status" => {
                let friend = self
                    .following_friend()
                    .map(|npc| self.friend_id(npc))
                    .unwrap_or("-");
                let clue = self
                    .friends
                    .search
                    .as_ref()
                    .map(|s| HIDING_SPOTS[s.spot])
                    .unwrap_or("-");
                let _ = writeln!(out, "friends {friend} {clue}");
            }
            "memories" => {
                for id in FRIENDS {
                    let bits = self.progress.value(&format!("mem_{id}"));
                    for (i, activity) in ACTIVITIES.iter().enumerate() {
                        if bits & (1 << i) != 0 {
                            let _ = writeln!(out, "memory {id} {activity}");
                        }
                    }
                }
            }
            "invite" => {
                let Some(npc) = self.talking_friend() else {
                    out.push_str("err unavailable\n");
                    return;
                };
                if self.following_friend() != Some(npc) {
                    self.dismiss_companion();
                    self.npcs[npc].mover.clear_path();
                    self.friends.companion = Some(Companion {
                        npc,
                        retry: 0.0,
                        separated: 0.0,
                    });
                    emit!(self.events, "friends changed");
                }
                out.push_str("ok\n");
            }
            "dismiss" => {
                self.dismiss_companion();
                out.push_str("ok\n");
            }
            "cancel_search" => {
                self.end_search(false);
                out.push_str("ok\n");
            }
            "start" => {
                let Some(npc) = self.talking_friend() else {
                    out.push_str("err unavailable\n");
                    return;
                };
                let Some(activity) = ACTIVITIES
                    .into_iter()
                    .find(|&act| act == arg && offered(self.friend_id(npc), act))
                else {
                    out.push_str("err activity\n");
                    return;
                };
                if (activity == "seek" && self.friends.search.is_some())
                    || self.friends.play.is_some()
                {
                    out.push_str("err busy\n");
                    return;
                }
                self.launch_friend_activity(npc, activity);
                out.push_str("ok\n");
            }
            "play" => {
                if let Some(play) = &self.friends.play {
                    let _ = write!(
                        out,
                        "play {} {} {}",
                        self.friend_id(play.npc),
                        play.activity,
                        play.turn
                    );
                    for piece in &play.pieces {
                        let _ = write!(out, " {piece}");
                    }
                    out.push('\n');
                }
            }
            "close" => {
                self.friends.play = None;
                out.push_str("ok\n");
            }
            "turn" | "finish" | "again" | "undo" | "page" => {
                let Some(play) = self.friends.play.as_mut() else {
                    out.push_str("err unavailable\n");
                    return;
                };
                let creative = matches!(play.activity, "sand" | "draw");
                match action {
                    "again" if play.turn == "done" => {
                        play.pieces.clear();
                        play.turn = "ready";
                    }
                    "finish" if creative && play.turn == "ready" && !play.pieces.is_empty() => {
                        play.turn = "done";
                        let (npc, activity) = (play.npc, play.activity);
                        self.remember(npc, activity);
                    }
                    "undo" if creative && play.turn == "ready" => {
                        play.pieces.truncate(play.pieces.len().saturating_sub(2));
                    }
                    "page" if play.activity == "read" && play.turn == "reading" => {
                        if play.pieces.len() == 3 {
                            play.turn = "done";
                            let npc = play.npc;
                            self.remember(npc, "read");
                        } else {
                            play.turn = "ready";
                        }
                    }
                    "turn" if play.turn == "ready" && play.activity == "ball" => play.turn = "out",
                    "turn" if play.turn == "ready" && play.pieces.len() < 12 => {
                        let limit = if play.activity == "sand" {
                            SAND_SLOTS * 3
                        } else {
                            3
                        };
                        let Some(piece) = arg.parse::<u8>().ok().filter(|&p| p < limit) else {
                            out.push_str("err piece\n");
                            return;
                        };
                        let occupied = match play.activity {
                            "sand" => play.pieces.iter().any(|&other| other / 3 == piece / 3),
                            "observe" | "share" => play.pieces.contains(&piece),
                            "read" => usize::from(piece) != play.pieces.len(),
                            _ => false,
                        };
                        if occupied {
                            out.push_str("err repeat\n");
                            return;
                        }
                        play.pieces.push(piece);
                        play.turn = if play.activity == "read" {
                            "reading"
                        } else {
                            "partner"
                        };
                    }
                    _ => {
                        out.push_str("err step\n");
                        return;
                    }
                }
                emit!(self.events, "friends turn");
                out.push_str("ok\n");
            }
            _ => out.push_str("err action\n"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::activities::interactions::Interaction;
    use crate::core::game_state::test_game;

    fn command(game: &mut Game, action: &str) -> String {
        let mut out = String::new();
        game.command(&format!("friends {action}"), &mut out);
        out
    }

    fn advance(game: &mut Game, seconds: f32) {
        for _ in 0..(seconds * 60.0) as u32 {
            game.frame(1000.0 / 60.0);
        }
    }

    fn friend(game: &Game, id: &str) -> usize {
        game.npcs
            .iter()
            .position(|n| game.data.npcs[n.def].id == id)
            .unwrap()
    }

    fn speak_to(game: &mut Game, index: usize) {
        let spot = game.npcs[index].mover.pos;
        game.player.mover.teleport(spot + Vec2::new(32.0, 0.0));
        game.go_to_target(Target::Npc(index));
        assert_eq!(game.talking_to, Some(index));
    }

    fn end_talk(game: &mut Game, index: usize) {
        game.command(&format!("dialogue end {index} -"), &mut String::new());
    }

    #[test]
    fn companion_yields_recovers_and_returns() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(7, 22), Dir::Down);
        let noah = friend(&game, "noah");
        let sophie = friend(&game, "sophie");
        assert_eq!(command(&mut game, "invite"), "err unavailable\n");
        speak_to(&mut game, noah);
        assert_eq!(command(&mut game, "invite"), "ok\n");
        end_talk(&mut game, noah);
        assert!(game.goto_place("square"));
        advance(&mut game, 5.0);
        let near = game.player.mover.pos;
        let gap = game.npcs[noah].mover.pos.dist(near);
        assert!(gap < 100.0, "companion falls behind by {gap:.1} units");
        assert!(game.npcs[noah].mover.pos.dist(near) >= PERSONAL_SPACE);
        assert!(!blocked(&game.scene, game.npcs[noah].mover.pos, RADIUS));

        let distant = Vec2::tile_center(31, 8);
        game.player.mover.teleport(distant);
        advance(&mut game, 4.5);
        assert!(game.npcs[noah].mover.pos.dist(distant) <= 75.0);
        assert!(!blocked(&game.scene, game.npcs[noah].mover.pos, RADIUS));
        speak_to(&mut game, sophie);
        command(&mut game, "invite");
        end_talk(&mut game, sophie);
        assert_eq!(game.following_friend(), Some(sophie));
        assert_eq!(game.npcs[noah].state, State::ReturnToActivity);
        command(&mut game, "dismiss");
        assert_eq!(game.following_friend(), None);
        assert_eq!(game.npcs[sophie].state, State::ReturnToActivity);
    }

    #[test]
    fn hiding_places_are_reachable_and_only_success_makes_a_memory() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(7, 22), Dir::Down);
        let noah = friend(&game, "noah");
        let markers: Vec<_> = game
            .scene
            .props
            .iter()
            .enumerate()
            .filter(|(_, p)| game.data.props[p.kind].interact == Interaction::HidingSpot)
            .map(|(i, _)| i)
            .collect();
        assert_eq!(markers.len(), 3);
        let mut previous = None;
        for _ in 0..3 {
            speak_to(&mut game, noah);
            assert_eq!(command(&mut game, "start seek"), "ok\n");
            end_talk(&mut game, noah);
            let chosen = game.friends.search.as_ref().unwrap().spot;
            assert_ne!(previous, Some(chosen));
            previous = Some(chosen);
            let correct = markers[chosen];
            assert!(game.npcs[noah].scene.is_none());
            game.go_to_target(Target::Prop(markers[(chosen + 1) % 3]));
            advance(&mut game, 12.0);
            assert!(game.seeking_friend());
            game.go_to_target(Target::Prop(correct));
            advance(&mut game, 12.0);
            assert!(!game.seeking_friend());
            assert_eq!(game.npcs[noah].scene, Some(town));
        }
        assert_eq!(command(&mut game, "memories"), "memory noah seek\n");

        speak_to(&mut game, noah);
        command(&mut game, "start seek");
        end_talk(&mut game, noah);
        let home = game.data.scene_index("home").unwrap();
        game.enter_scene(home, game.interior_spawn(home), Dir::Down);
        assert!(!game.seeking_friend());
        assert_eq!(game.npcs[noah].scene, Some(town));
    }

    #[test]
    fn cooperative_turns_validate_placement_and_save_the_completed_memories() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(7, 22), Dir::Down);
        let noah = friend(&game, "noah");
        speak_to(&mut game, noah);
        assert_eq!(command(&mut game, "start sand"), "err activity\n");
        command(&mut game, "start ball");
        end_talk(&mut game, noah);
        command(&mut game, "turn");
        assert_eq!(command(&mut game, "turn"), "err step\n");
        command(&mut game, "close");
        assert!(command(&mut game, "memories").is_empty());
        speak_to(&mut game, noah);
        command(&mut game, "start ball");
        end_talk(&mut game, noah);
        for _ in 0..3 {
            assert_eq!(command(&mut game, "turn"), "ok\n");
            advance(&mut game, 1.5);
        }
        assert_eq!(command(&mut game, "play"), "play noah ball done 0 0 0\n");
        command(&mut game, "close");
        let amelia = friend(&game, "amelia");
        speak_to(&mut game, amelia);
        command(&mut game, "start sand");
        end_talk(&mut game, amelia);
        assert_eq!(command(&mut game, "turn 24"), "err piece\n");
        assert_eq!(command(&mut game, "turn 18"), "ok\n");
        advance(&mut game, 0.6);
        assert_eq!(command(&mut game, "play"), "play amelia sand ready 18 16\n");
        assert_eq!(command(&mut game, "turn 20"), "err repeat\n");
        command(&mut game, "undo");
        assert_eq!(command(&mut game, "play"), "play amelia sand ready\n");
        command(&mut game, "turn 4");
        advance(&mut game, 0.6);
        command(&mut game, "finish");
        let mut save = String::new();
        game.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        assert!(command(&mut loaded, "play").is_empty());
        assert_eq!(command(&mut loaded, "status"), "friends - -\n");
        assert_eq!(
            command(&mut loaded, "memories"),
            "memory noah ball\nmemory amelia sand\n"
        );
    }
}
