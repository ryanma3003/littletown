//! Per-frame entry point, fixed-step simulation and the shared interaction system.
//!
//! Every control scheme (tap, keyboard, joystick, HUD button) ends up in the same three
//! operations: `drive` (direct movement), `go_to` (walk to a point or target) and
//! `use_target`. That keeps desktop and touch behaviour identical.

use super::game_state::*;
use crate::activities::cooking::Verdict;
use crate::activities::interactions::{Interaction, Routine};
use crate::activities::puzzles::PuzzleSession;
use crate::character::animation::Anim;
use crate::character::movement::{Dir, Step};
use crate::character::player::Target;
use crate::core::math::{Vec2, TILE};
use crate::core::time_manager::STEP;
use crate::data::GROUND_DOORMAT;
use crate::education::progression::RewardKind;
use crate::emit;
use crate::npc::behaviour::{self, Ctx, Outcome};
use crate::npc::dialogue::{self, TalkContext};
use crate::npc::npc::State;
use crate::rendering::animation::EffectKind;

/// How close the child must be to talk / pick up (world units). Props use their own
/// interaction zones from props.txt.
const TALK_RANGE: f32 = TILE * 1.5;
const PICK_RANGE: f32 = TILE * 0.7;
/// NPCs further than this are simulated at a lower rate.
const LOD_DISTANCE: f32 = TILE * 10.0;
const LOD_INTERVAL: f32 = 0.25;

impl Game {
    /// Called once per animation frame by JS. Returns the number of render entries.
    pub fn frame(&mut self, dt_ms: f32) -> usize {
        if !self.ready {
            return 0;
        }
        self.camera.view = Vec2::new(self.input[IN_VIEW_W].max(64.0), self.input[IN_VIEW_H].max(64.0));
        self.handle_one_shot_input();
        let steps = self.time.advance(dt_ms / 1000.0);
        for _ in 0..steps {
            self.step(STEP);
        }
        self.build_render_list()
    }

    fn ui_blocking(&self) -> bool {
        self.input[IN_UI] > 0.5 || self.transition.active()
    }

    fn handle_one_shot_input(&mut self) {
        let tap = self.input[IN_TAP] > 0.5;
        let interact = self.input[IN_INTERACT] > 0.5;
        self.input[IN_TAP] = 0.0;
        self.input[IN_INTERACT] = 0.0;
        if self.ui_blocking() {
            return;
        }
        if interact {
            if let Some(t) = self.nearest_target() {
                self.use_target(t);
            }
        }
        if tap {
            let p = Vec2::new(self.input[IN_TAP_X], self.input[IN_TAP_Y]);
            self.tap(p);
        }
    }

    pub fn step(&mut self, dt: f32) {
        self.time.on_step();
        self.update_transition(dt);
        let blocking = self.ui_blocking();

        // --- player ---------------------------------------------------------
        self.player.mover.prev = self.player.mover.pos;
        let mut moving = false;
        if !blocking {
            let joy = Vec2::new(self.input[IN_MOVE_X], self.input[IN_MOVE_Y]);
            if joy.len() > 0.15 {
                self.player.mover.clear_path();
                self.player.target = None;
                self.player.cancel_pose();
                moving = self.player.mover.drive(&self.scene, joy, dt);
            } else if !self.player.busy() {
                match self.player.mover.follow(&self.scene, dt) {
                    Step::Moving => moving = true,
                    Step::Arrived | Step::Stuck => {
                        if let Some(t) = self.player.target.take() {
                            if self.in_range(t) {
                                self.use_target(t);
                            }
                        }
                    }
                    Step::Idle => {}
                }
                if let Some(t) = self.player.target {
                    if self.in_range(t) {
                        self.player.target = None;
                        self.player.mover.clear_path();
                        self.use_target(t);
                    }
                }
            }
        }
        self.moved = moving;
        if self.player.update_anim(moving, dt) {
            emit!(self.events, "sfx step");
        }
        if !blocking {
            self.check_doors();
            self.pick_up_items();
        }

        // --- world ------------------------------------------------------------
        self.update_npcs(dt, blocking);
        let bakery = self.data.scene_index("bakery");
        if bakery == Some(self.scene.index) {
            let level = self.level();
            let unlocked: Vec<bool> = (0..self.data.recipes.recipes.len()).map(|r| self.recipe_unlocked(r)).collect();
            self.cafe.update(
                dt,
                self.scene.index,
                level.max_customers(),
                |r| unlocked[r],
                &self.data,
                &mut self.npcs,
                &self.scene,
                &mut self.nav,
                &mut self.rng,
                &mut self.events,
            );
        }
        self.scene.update(dt);
        self.effects.update(dt);
        let top = self.data.scenes[self.scene.index].backdrop * TILE;
        // Look slightly ahead of the child so they see where they are going.
        self.camera.update(self.player.mover.pos - Vec2::new(0.0, TILE * 0.5), self.scene.bounds(), top, dt);
        self.hint = match self.nearest_target() {
            Some(t) => (self.hint_for(t), Some(t)),
            None => (Hint::None, None),
        };
    }

    fn update_transition(&mut self, dt: f32) {
        match self.transition.fade {
            Fade::None => {}
            Fade::Out => {
                self.transition.t += dt;
                if self.transition.t >= FADE {
                    let tr = self.transition;
                    if tr.sleep {
                        self.healed = 0;
                        emit!(self.events, "routine morning");
                        self.player.mover.teleport(tr.pos);
                        self.player.mover.dir = tr.dir;
                        self.apply_scene_states();
                    } else {
                        self.enter_scene(tr.scene, tr.pos, tr.dir);
                    }
                    self.transition.fade = Fade::In;
                    self.transition.t = 0.0;
                }
            }
            Fade::In => {
                self.transition.t += dt;
                if self.transition.t >= FADE {
                    self.transition.fade = Fade::None;
                }
            }
        }
    }

    fn update_npcs(&mut self, dt: f32, blocking: bool) {
        let scene_idx = self.scene.index;
        let player = self.player.mover.pos;
        for i in 0..self.npcs.len() {
            let npc = &mut self.npcs[i];
            if npc.scene != Some(scene_idx) {
                continue;
            }
            let def = &self.data.npcs[npc.def];
            // Visitors are driven by the cafe.
            if def.scene.is_none() && !npc.bench {
                continue;
            }
            // Level of detail: far NPCs think four times a second instead of sixty.
            let mut step_dt = dt;
            if npc.mover.pos.dist(player) > LOD_DISTANCE && npc.state != State::Interact {
                npc.lod_acc += dt;
                if npc.lod_acc < LOD_INTERVAL {
                    npc.mover.prev = npc.mover.pos;
                    continue;
                }
                step_dt = npc.lod_acc;
                npc.lod_acc = 0.0;
            }
            let mut ctx = Ctx { grid: &self.scene, nav: &mut self.nav, rng: &mut self.rng, player, player_free: !blocking };
            if behaviour::update(npc, def, &mut ctx, step_dt) == Outcome::Noticed {
                emit!(self.events, "notice {}", def.id);
            }
        }
    }

    // --- targeting ----------------------------------------------------------------

    /// What is under a tap at world point `p`?
    pub fn target_at(&self, p: Vec2) -> Option<Target> {
        let scene_idx = self.scene.index;
        for (i, n) in self.npcs.iter().enumerate() {
            if n.scene == Some(scene_idx) && !n.bench {
                let body = n.mover.pos - Vec2::new(0.0, 28.0);
                if body.dist(p) < 36.0 {
                    return Some(Target::Npc(i));
                }
            }
        }
        for (i, it) in self.scene.items.iter().enumerate() {
            if it.present && it.pos.dist(p) < 34.0 {
                return Some(Target::Item(i));
            }
        }
        // Front-most prop first (deepest ground line), using its visual box: tapping
        // anywhere on the drawn object selects it, without enlarging its physical shape.
        let mut best: Option<(usize, f32)> = None;
        for (i, pr) in self.scene.props.iter().enumerate() {
            let k = &self.data.props[pr.kind];
            if !pr.visible || !k.interact.is_some() {
                continue;
            }
            if pr.visual.contains(p) && best.map_or(true, |(_, y)| pr.sort_y > y) {
                best = Some((i, pr.sort_y));
            }
        }
        best.map(|(i, _)| Target::Prop(i))
    }

    pub fn tap(&mut self, p: Vec2) {
        self.player.cancel_pose();
        match self.target_at(p) {
            Some(t) => self.go_to_target(t),
            None => {
                self.player.target = None;
                let from = self.player.mover.pos;
                if self.nav.find(&self.scene, from, p, &mut self.player.mover.path) {
                    self.player.mover.path_i = 0;
                    self.effects.spawn(EffectKind::Sparkle, p, Vec2::ZERO, 0.4);
                }
            }
        }
    }

    pub fn go_to_target(&mut self, t: Target) {
        if self.in_range(t) {
            self.player.mover.clear_path();
            self.use_target(t);
            return;
        }
        let goal = match t {
            Target::Npc(i) => self.npcs[i].mover.pos,
            Target::Item(i) => self.scene.items[i].pos,
            Target::Prop(i) => {
                let pr = &self.scene.props[i];
                if let Interaction::Enter(_) = self.data.props[pr.kind].interact {
                    Vec2::tile_center(pr.tx + pr.fw / 2, pr.ty + pr.fh)
                } else {
                    match crate::world::navigation::approach_point(&self.scene, &pr.use_zone, pr.sort_y, self.player.mover.pos) {
                        Some(p) => p,
                        None => return,
                    }
                }
            }
        };
        let from = self.player.mover.pos;
        if self.nav.find(&self.scene, from, goal, &mut self.player.mover.path) {
            self.player.mover.path_i = 0;
            self.player.target = Some(t);
        }
    }

    fn in_range(&self, t: Target) -> bool {
        let p = self.player.mover.pos;
        match t {
            Target::Npc(i) => self.npcs[i].scene == Some(self.scene.index) && self.npcs[i].mover.pos.dist(p) < TALK_RANGE,
            Target::Item(i) => self.scene.items[i].present && self.scene.items[i].pos.dist(p) < PICK_RANGE,
            Target::Prop(i) => {
                let pr = &self.scene.props[i];
                match self.data.props[pr.kind].interact {
                    Interaction::Enter(_) => p.tile() == (pr.tx + pr.fw / 2, pr.ty + pr.fh),
                    _ => pr.use_zone.contains(p),
                }
            }
        }
    }

    /// Closest usable thing within reach (for the E/Space key and the HUD hand button).
    pub fn nearest_target(&self) -> Option<Target> {
        let p = self.player.mover.pos;
        let mut best: Option<(Target, f32)> = None;
        let mut consider = |t: Target, d: f32| {
            if best.map_or(true, |(_, bd)| d < bd) {
                best = Some((t, d));
            }
        };
        for (i, n) in self.npcs.iter().enumerate() {
            if n.scene == Some(self.scene.index) && !n.bench {
                let d = n.mover.pos.dist(p);
                if d < TALK_RANGE {
                    consider(Target::Npc(i), d - 8.0);
                }
            }
        }
        for (i, pr) in self.scene.props.iter().enumerate() {
            let k = &self.data.props[pr.kind];
            if !pr.visible || !k.interact.is_some() {
                continue;
            }
            let t = Target::Prop(i);
            if self.in_range(t) {
                consider(t, pr.focus().dist(p));
            }
        }
        best.map(|(t, _)| t)
    }

    fn hint_for(&self, t: Target) -> Hint {
        match t {
            Target::Item(_) => Hint::Collect,
            Target::Npc(i) => {
                if self.player.carrying.is_some() && self.cafe.customer_of(i).is_some() {
                    Hint::Serve
                } else {
                    Hint::Talk
                }
            }
            Target::Prop(i) => match self.data.props[self.scene.props[i].kind].interact {
                Interaction::Enter(_) => Hint::Door,
                _ => Hint::Use,
            },
        }
    }

    // --- using things --------------------------------------------------------------

    pub fn use_target(&mut self, t: Target) {
        self.player.target = None;
        match t {
            Target::Npc(i) => self.talk_or_serve(i),
            Target::Item(i) => self.collect(i),
            Target::Prop(i) => self.use_prop(i),
        }
    }

    fn talk_or_serve(&mut self, i: usize) {
        self.player.mover.face_point(self.npcs[i].mover.pos);
        // Serving a waiting cafe customer.
        if let (Some(dish), Some(_)) = (self.player.carrying.as_ref(), self.cafe.customer_of(i)) {
            let dish = dish.clone();
            if let Some((verdict, order)) = self.cafe.serve(i, &dish, &self.data.recipes, &mut self.npcs) {
                self.player.carrying = None;
                let other = match verdict {
                    Verdict::Other(r) => self.data.recipes.recipes[r].id.as_str(),
                    _ => "-",
                };
                emit!(
                    self.events,
                    "served {} {} {} {}",
                    self.data.npcs[self.npcs[i].def].id,
                    verdict.name(),
                    self.data.recipes.recipes[order].id,
                    other
                );
                emit!(self.events, "sfx yum");
                let pos = self.npcs[i].mover.pos - Vec2::new(0.0, 60.0);
                let mut r = || self.rng.unit();
                self.effects.burst(EffectKind::Heart, pos, 5, &mut r);
                self.player.pose(Anim::Happy, 1.2);
                self.progress.bump("meals", &self.data.rewards, &mut self.events);
                self.mark_dirty();
                return;
            }
        }
        let def = &self.data.npcs[self.npcs[i].def];
        let id = def.id.clone();
        if def.scene.is_none() {
            // Cafe visitor: a friendly hello and their order picture again.
            emit!(self.events, "dialogue {} visitor {}", id, self.npcs[i].talks);
            self.npcs[i].talks = self.npcs[i].talks.wrapping_add(1);
            return;
        }
        let first = self.progress.meet(&id);
        let ctx = TalkContext {
            first_meeting: first,
            customer_waiting: self.cafe.waiting(),
            carrying: self.player.carrying.is_some(),
        };
        let topic = dialogue::choose(&id, &ctx);
        behaviour::begin_interaction(&mut self.npcs[i], self.player.mover.pos);
        self.talking_to = Some(i);
        emit!(self.events, "dialogue {} {} {}", id, topic.name(), self.npcs[i].talks);
        self.npcs[i].talks = self.npcs[i].talks.wrapping_add(1);
        if first {
            self.progress.bump(&format!("met_{id}"), &self.data.rewards, &mut self.events);
            self.mark_dirty();
        }
    }

    fn collect(&mut self, i: usize) {
        if !self.scene.items[i].present {
            return;
        }
        self.scene.items[i].present = false;
        let kind = self.data.scenes[self.scene.index].items[i].kind.clone();
        if !self.progress.found.contains(&kind) {
            self.progress.found.push(kind.clone());
        }
        emit!(self.events, "collect {}", kind);
        emit!(self.events, "sfx collect");
        let pos = self.scene.items[i].pos - Vec2::new(0.0, 16.0);
        let mut r = || self.rng.unit();
        self.effects.burst(EffectKind::Sparkle, pos, 8, &mut r);
        self.player.pose(Anim::Happy, 1.0);
        self.progress.grant(RewardKind::Sticker, &kind, &self.data.rewards, &mut self.events);
        self.progress.bump("collect", &self.data.rewards, &mut self.events);
        self.mark_dirty();
    }

    fn pick_up_items(&mut self) {
        let p = self.player.mover.pos;
        if let Some(i) = self.scene.items.iter().position(|it| it.present && it.pos.dist(p) < PICK_RANGE * 0.8) {
            self.collect(i);
        }
    }

    fn use_prop(&mut self, i: usize) {
        let pr = self.scene.props[i].clone();
        let interact = self.data.props[pr.kind].interact.clone();
        self.player.mover.face_point(pr.focus());
        let above = pr.anchor - Vec2::new(0.0, TILE);
        match interact {
            Interaction::None => {}
            Interaction::Enter(scene) => {
                if let Some(s) = self.data.scene_index(&scene) {
                    let pos = self.interior_spawn(s);
                    self.begin_transition(s, pos, Dir::Up);
                }
            }
            Interaction::Wardrobe => {
                self.scene.props[i].state = 1;
                self.player.pose(Anim::Interact, 0.5);
                emit!(self.events, "open wardrobe");
            }
            Interaction::Cook => {
                let order = self.cafe.current_order();
                self.kitchen.start(&self.data.recipes, order);
                self.player.pose(Anim::Interact, 0.5);
                emit!(self.events, "open cook");
            }
            Interaction::Book => emit!(self.events, "open book"),
            Interaction::Map => emit!(self.events, "open map"),
            Interaction::Wish => {
                let mut r = || self.rng.unit();
                self.effects.burst(EffectKind::Sparkle, above, 10, &mut r);
                self.player.pose(Anim::Happy, 1.5);
                emit!(self.events, "routine wish");
                emit!(self.events, "sfx sparkle");
            }
            Interaction::Deco => {
                let mut r = || self.rng.unit();
                self.effects.burst(EffectKind::Star, above, 4, &mut r);
                emit!(self.events, "routine deco {}", self.data.props[pr.kind].id);
            }
            Interaction::Sound(animal) => {
                self.effects.spawn(EffectKind::Note, above, Vec2::new(10.0, -40.0), 1.2);
                emit!(self.events, "animal {}", animal);
            }
            Interaction::Play(name) => {
                self.scene.props[i].state = 1;
                self.scene.props[i].timer = 3.0;
                self.player.pose(Anim::Happy, 2.5);
                let mut r = || self.rng.unit();
                self.effects.burst(EffectKind::Star, above, 4, &mut r);
                emit!(self.events, "play {}", name);
                self.progress.bump("play", &self.data.rewards, &mut self.events);
                self.mark_dirty();
            }
            Interaction::Activity(cat) => {
                let practice = self.progress.value(cat.counter());
                let mut s = PuzzleSession::new(cat, self.level(), practice, &mut self.rng);
                let variant = &self.data.scenes[self.scene.index].props[i].variant;
                if !variant.is_empty() {
                    s.set_pet(variant, &mut self.rng);
                }
                self.puzzle = Some(s);
                self.player.pose(Anim::Interact, 0.5);
                emit!(self.events, "activity {}", cat.name());
            }
            Interaction::Routine(r) => self.routine(r, i, above),
        }
    }

    fn routine(&mut self, r: Routine, prop: usize, above: Vec2) {
        let rnd_effects = |g: &mut Game, kind: EffectKind, n: usize| {
            let mut r = || g.rng.unit();
            g.effects.burst(kind, above, n, &mut r);
        };
        match r {
            Routine::Sleep => {
                self.scene.props[prop].state = 1;
                self.scene.props[prop].timer = FADE * 2.0 + 0.5;
                let pos = self.player.mover.pos;
                self.transition = Transition { fade: Fade::Out, t: 0.0, scene: self.scene.index, pos, dir: Dir::Down, sleep: true };
                emit!(self.events, "routine sleep");
            }
            Routine::Snack | Routine::Picnic => {
                self.player.pose(Anim::Eat, 2.0);
                rnd_effects(self, EffectKind::Heart, 3);
                emit!(self.events, "routine {}", r.name());
                emit!(self.events, "sfx yum");
            }
            Routine::Wash => {
                self.player.pose(Anim::Interact, 1.6);
                rnd_effects(self, EffectKind::Bubble, 6);
                emit!(self.events, "routine wash");
                emit!(self.events, "sfx wash");
            }
            Routine::Rest => {
                self.player.pose(Anim::Sit, 3.0);
                emit!(self.events, "routine rest");
            }
            Routine::Play | Routine::Hug => {
                self.player.pose(Anim::Happy, 1.6);
                rnd_effects(self, if r == Routine::Hug { EffectKind::Heart } else { EffectKind::Star }, 4);
                emit!(self.events, "routine {}", r.name());
                emit!(self.events, "sfx bounce");
            }
            Routine::Stove | Routine::Bell => {
                self.player.pose(Anim::Interact, 0.8);
                emit!(self.events, "routine {}", r.name());
                if r == Routine::Bell {
                    emit!(self.events, "sfx bell");
                }
            }
        }
    }

    /// Building doors and interior doormats trigger when walked into.
    fn check_doors(&mut self) {
        if self.transition.active() || !self.moved {
            return;
        }
        let (tx, ty) = self.player.mover.pos.tile();
        if self.scene_name() == "town" {
            if self.player.mover.dir != Dir::Up {
                return;
            }
            let hit = self.scene.props.iter().find_map(|pr| match &self.data.props[pr.kind].interact {
                Interaction::Enter(s) if (pr.tx + pr.fw / 2, pr.ty + pr.fh) == (tx, ty) => Some(s.clone()),
                _ => None,
            });
            // Only when actually pressing against the door, not when passing by.
            let door_y = (ty as f32) * TILE;
            if let Some(s) = hit {
                if self.player.mover.pos.y < door_y + TILE * 0.45 {
                    if let Some(si) = self.data.scene_index(&s) {
                        let pos = self.interior_spawn(si);
                        self.begin_transition(si, pos, Dir::Up);
                    }
                }
            }
        } else if self.data.scenes[self.scene.index].ground_at(tx, ty) == GROUND_DOORMAT && self.player.mover.dir == Dir::Down {
            self.exit_to_town();
        }
    }

    /// Map travel: walk to a named place in town (leaving the current building first).
    pub fn goto_place(&mut self, name: &str) -> bool {
        let Some(town) = self.data.scene_index("town") else { return false };
        let Some(place) = self.data.scenes[town].places.iter().find(|p| p.name == name) else { return false };
        let goal = Vec2::tile_center(place.tx, place.ty);
        self.player.target = None;
        self.player.cancel_pose();
        if self.scene.index == town {
            let from = self.player.mover.pos;
            if self.nav.find(&self.scene, from, goal, &mut self.player.mover.path) {
                self.player.mover.path_i = 0;
            }
        } else {
            self.pending_goto = Some(goal);
            self.exit_to_town();
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::game_state::test_game;

    fn run(g: &mut Game, secs: f32) {
        let frames = (secs * 60.0) as usize;
        for _ in 0..frames {
            g.frame(1000.0 / 60.0);
        }
    }

    fn tap(g: &mut Game, p: Vec2) {
        g.input[IN_TAP] = 1.0;
        g.input[IN_TAP_X] = p.x;
        g.input[IN_TAP_Y] = p.y;
    }

    #[test]
    fn starts_at_home_and_walks_out_into_town() {
        let mut g = test_game();
        assert_eq!(g.scene_name(), "home");
        let mat = g.scene.doormat.unwrap();
        tap(&mut g, Vec2::tile_center(mat.0, mat.1));
        run(&mut g, 6.0);
        assert_eq!(g.scene_name(), "town");
        assert!(g.events.as_str().contains("scene town"));
        // standing in front of the home door
        assert_eq!(g.player.mover.pos.tile(), g.door_of("home").unwrap());
    }

    #[test]
    fn tapping_a_building_enters_it() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, Vec2::tile_center(19, 8), Dir::Down);
        let bakery_prop = g
            .scene
            .props
            .iter()
            .position(|p| g.data.props[p.kind].id == "house_bakery")
            .unwrap();
        let p = g.scene.props[bakery_prop].anchor - Vec2::new(0.0, TILE * 2.0);
        tap(&mut g, p);
        run(&mut g, 4.0);
        assert_eq!(g.scene_name(), "bakery");
    }

    #[test]
    fn joystick_moves_and_walls_block() {
        let mut g = test_game();
        let start = g.player.mover.pos;
        g.input[IN_MOVE_X] = 1.0;
        run(&mut g, 0.5);
        assert!(g.player.mover.pos.x > start.x + 50.0);
        // keep pushing right: stopped by the kitchen/home wall, never inside it
        run(&mut g, 10.0);
        assert!(!crate::world::collision::blocked(&g.scene, g.player.mover.pos, crate::world::collision::RADIUS));
        g.input[IN_MOVE_X] = 0.0;
    }

    #[test]
    fn ui_blocks_movement() {
        let mut g = test_game();
        let start = g.player.mover.pos;
        g.input[IN_UI] = 1.0;
        g.input[IN_MOVE_X] = 1.0;
        run(&mut g, 1.0);
        assert_eq!(g.player.mover.pos, start);
    }

    #[test]
    fn talking_to_an_npc_the_first_time_gives_a_friend_sticker() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        let mimi = g.npcs.iter().position(|n| g.data.npcs[n.def].id == "mimi").unwrap();
        let near = g.npcs[mimi].mover.pos + Vec2::new(TILE, 0.0);
        g.enter_scene(town, near, Dir::Down);
        g.events.clear();
        g.input[IN_INTERACT] = 1.0;
        run(&mut g, 0.1);
        let ev = g.events.as_str().to_string();
        assert!(ev.contains("dialogue mimi greet"), "{ev}");
        assert!(ev.contains("reward sticker bunny"), "{ev}");
        assert_eq!(g.npcs[mimi].state, State::Interact);
    }

    #[test]
    fn full_cafe_loop_rewards_any_dish() {
        let mut g = test_game();
        let bakery = g.data.scene_index("bakery").unwrap();
        let spawn = g.interior_spawn(bakery);
        g.enter_scene(bakery, spawn, Dir::Up);
        run(&mut g, 12.0);
        assert!(g.cafe.waiting(), "a customer arrived and sat down");
        let c = g.cafe.customers[0].clone();
        // cook something different from the order — still celebrated
        g.kitchen.start(&g.data.recipes, Some(c.order));
        g.kitchen.add(g.data.recipes.ingredient("honey").unwrap());
        g.player.carrying = g.kitchen.plate();
        let pos = g.npcs[c.npc].mover.pos + Vec2::new(0.0, TILE);
        g.player.mover.teleport(pos);
        g.events.clear();
        g.use_target(Target::Npc(c.npc));
        let ev = g.events.as_str().to_string();
        assert!(ev.contains("served") && ev.contains(" new "), "{ev}");
        assert!(ev.contains("reward sticker cupcake"), "{ev}");
        assert!(g.player.carrying.is_none());
        run(&mut g, 15.0);
        assert!(g.cafe.customers.iter().all(|cc| cc.npc != c.npc || cc.phase != crate::activities::serving::Phase::Eating));
    }

    #[test]
    fn collectibles_are_found_once() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        let item = &g.data.scenes[town].items[0];
        let pos = Vec2::tile_center(item.tx, item.ty) + Vec2::new(TILE * 1.2, 0.0);
        g.enter_scene(town, pos, Dir::Down);
        g.input[IN_MOVE_X] = -1.0;
        run(&mut g, 0.6);
        g.input[IN_MOVE_X] = 0.0;
        assert!(g.progress.found.contains(&"shell".to_string()));
        assert!(g.progress.has(RewardKind::Sticker, "shell"));
        // re-entering the scene keeps it gone
        g.enter_scene(town, pos, Dir::Down);
        assert!(!g.scene.items[0].present);
    }

    #[test]
    fn map_travel_from_inside_a_building() {
        let mut g = test_game();
        assert!(g.goto_place("playground"));
        run(&mut g, 30.0);
        assert_eq!(g.scene_name(), "town");
        let place = g.data.scenes[g.scene.index].places.iter().find(|p| p.name == "playground").unwrap();
        assert!(g.player.mover.pos.dist(Vec2::tile_center(place.tx, place.ty)) < TILE, "{:?}", g.player.mover.pos.tile());
    }

    #[test]
    fn sleeping_resets_clinic_pets_and_says_good_morning() {
        let mut g = test_game();
        g.healed = 0b1111;
        let bed = g.scene.props.iter().position(|p| g.data.props[p.kind].id == "bed").unwrap();
        g.use_target(Target::Prop(bed));
        run(&mut g, 1.0);
        assert_eq!(g.healed, 0);
        assert!(g.events.as_str().contains("routine morning"));
        assert_eq!(g.scene_name(), "home");
    }

    #[test]
    fn long_session_is_stable() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, Vec2::tile_center(19, 17), Dir::Down);
        let places = ["home", "bakery", "school", "clinic", "square", "playground", "garden", "pond"];
        for (k, p) in places.iter().cycle().take(40).enumerate() {
            g.goto_place(p);
            run(&mut g, 8.0);
            if k % 3 == 0 {
                g.events.clear();
            }
            assert!(g.entries.len() <= 512, "render list bounded");
            assert!(!crate::world::collision::blocked(&g.scene, g.player.mover.pos, crate::world::collision::RADIUS));
        }
        assert!(g.entries.capacity() <= 1024);
    }
}
