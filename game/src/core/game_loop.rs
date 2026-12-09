//! Per-frame entry point, fixed-step simulation and the shared interaction system.
//!
//! Every control scheme (tap, keyboard, joystick, HUD button) ends up in the same three
//! operations: `drive` (direct movement), `go_to` (walk to a point or target) and
//! `use_target`. That keeps desktop and touch behaviour identical.

use super::game_state::*;
use crate::activities::cooking::{Container, Dish, Verdict};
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
                self.go_to_target(t);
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

        if !blocking {
            if self.settings.weather == crate::persistence::settings::Weather::Auto {
                let was_raining = self.time.raining(self.settings.weather);
                self.time.weather_tick = (self.time.weather_tick + 1) % super::time_manager::WEATHER_TICKS;
                let raining = self.time.raining(self.settings.weather);
                if raining != was_raining {
                    if raining { self.water_exposed_plots(); }
                    self.mark_dirty();
                }
            }
            let duration = 60.0 * f64::from(self.settings.day_minutes);
            self.time.day_phase = (self.time.day_phase + f64::from(dt) / duration).fract();
            // Checkpoint occasionally. Menu and page-hide saves always capture the exact phase.
            if self.time.ticks % 1800 == 0 {
                self.mark_dirty();
            }
        }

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
        if let Some(contact) = self.player.update_anim(moving, dt) {
            self.events.footstep(&self.data.scenes[self.scene.index], self.player.mover.pos, contact, false);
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
        self.update_fishing(dt);
        self.update_friend_play(dt);
        self.update_adventures();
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
            Fade::Sleeping => {
                self.transition.t += dt;
                if self.transition.t >= SLEEP_SECONDS {
                    self.transition.fade = Fade::Out;
                    self.transition.t = 0.0;
                }
            }
            Fade::Out => {
                self.transition.t += dt;
                if self.transition.t >= FADE {
                    let tr = self.transition;
                    if tr.sleep {
                        self.time.day_phase = 0.0;
                        self.mark_dirty();
                        self.healed = 0;
                        emit!(self.events, "routine morning");
                        self.player.mover.teleport(tr.pos);
                        self.player.mover.dir = tr.dir;
                        self.apply_scene_states();
                    } else {
                        let previous = self.scene.index;
                        self.enter_scene(tr.scene, tr.pos, tr.dir);
                        self.animate_door(previous, 4);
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
        self.update_companion(dt, blocking);
        let following = self.following_friend();
        let raining = self.scene_name() == "town" && self.time.raining(self.settings.weather);
        let scene_idx = self.scene.index;
        let player = self.player.mover.pos;
        for i in 0..self.npcs.len() {
            let npc = &mut self.npcs[i];
            if npc.scene != Some(scene_idx) || following == Some(i) {
                continue;
            }
            let def = &self.data.npcs[npc.def];
            // Visitors are driven by the cafe.
            if def.scene.is_none() && !npc.bench {
                continue;
            }
            // Give the child a steady approach when they tap a new friend who is walking.
            if self.player.target == Some(Target::Npc(i)) && crate::activities::friends::FRIENDS.contains(&def.id.as_str()) {
                npc.mover.prev = npc.mover.pos;
                npc.mover.face_point(player);
                npc.tick_timers(dt);
                npc.anim.set(Anim::Idle);
                npc.anim.update(dt);
                continue;
            }
            if !blocking && self.player.target != Some(Target::Npc(i)) {
                behaviour::seek_cover(npc, &def.id, raining);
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
            let previous = npc.anim;
            if behaviour::update(npc, def, &mut ctx, step_dt) == Outcome::Noticed {
                emit!(self.events, "notice {}", def.id);
            }
            if !blocking && npc.mover.pos.dist(player) < LOD_DISTANCE {
                if let Some(contact) = npc.anim.foot_contact(previous, true) {
                    self.events.footstep(&self.data.scenes[scene_idx], npc.mover.pos, contact, true);
                }
            }
        }
    }

    // --- targeting ----------------------------------------------------------------

    /// What is under a tap at world point `p`?
    pub fn target_at(&self, p: Vec2) -> Option<Target> {
        let scene_idx = self.scene.index;
        for (i, n) in self.npcs.iter().enumerate() {
            if n.scene == Some(scene_idx) && !n.bench {
                let tall = self.data.npcs[n.def].id == "clara";
                let (height, radius) = if tall { (52.0, 44.0) } else { (28.0, 36.0) };
                let body = n.mover.pos - Vec2::new(0.0, height);
                if body.dist(p) < radius {
                    return Some(Target::Npc(i));
                }
            }
        }
        for (i, it) in self.scene.items.iter().enumerate() {
            if it.present && it.pos.dist(p) < 34.0 {
                return Some(Target::Item(i));
            }
        }
        // Prefer the front-most prop. An authored tap shape can reserve the
        // rest of a large sprite for movement, such as the ground under a roof.
        let mut best: Option<(usize, f32)> = None;
        for (i, pr) in self.scene.props.iter().enumerate() {
            let k = &self.data.props[pr.kind];
            if !pr.visible || !k.interact.is_some() || (k.interact == Interaction::HidingSpot && !self.seeking_friend()) {
                continue;
            }
            let hit = k.tap_zone.as_ref().map_or_else(
                || pr.visual.contains(p),
                |zone| zone.contains(p - pr.anchor),
            );
            if hit && best.map_or(true, |(_, y)| pr.sort_y > y) {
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
                    let destination = self.player.mover.destination().unwrap_or(from);
                    self.effects.spawn(EffectKind::Sparkle, destination, Vec2::ZERO, 0.4);
                }
            }
        }
    }

    pub fn go_to_target(&mut self, t: Target) {
        self.player.target = None;
        self.player.cancel_pose();
        self.player.mover.clear_path();
        if self.in_range(t) {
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
                        None => {
                            self.effects.spawn(EffectKind::Sparkle, self.player.mover.pos, Vec2::ZERO, 0.5);
                            return;
                        }
                    }
                }
            }
        };
        let from = self.player.mover.pos;
        if self.nav.find(&self.scene, from, goal, &mut self.player.mover.path) {
            self.player.mover.path_i = 0;
            self.player.target = Some(t);
            if !self.nav.reached {
                if let Some(point) = self.player.mover.destination() {
                    self.effects.spawn(EffectKind::Sparkle, point, Vec2::ZERO, 0.5);
                }
            }
        }
    }

    pub(crate) fn in_range(&self, t: Target) -> bool {
        let p = self.player.mover.pos;
        match t {
            Target::Npc(i) => self.npcs[i].scene == Some(self.scene.index) && self.npcs[i].mover.pos.dist(p) < TALK_RANGE,
            Target::Item(i) => self.scene.items[i].present && self.scene.items[i].pos.dist(p) < PICK_RANGE,
            Target::Prop(i) => {
                let pr = &self.scene.props[i];
                match self.data.props[pr.kind].interact {
                    Interaction::Enter(_) => p.tile() == (pr.tx + pr.fw / 2, pr.ty + pr.fh),
                    Interaction::HidingSpot => self.seeking_friend() && pr.use_zone.contains(p),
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
                if self.player.carrying.as_ref().is_some_and(Dish::is_prepared_food) && self.cafe.customer_of(i).is_some() {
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
        if self.deliver_first_harvest(i) {
            return;
        }
        // Serving a waiting cafe customer.
        if let (Some(dish), Some(_)) = (self.player.carrying.as_ref().filter(|d| d.is_prepared_food()), self.cafe.customer_of(i)) {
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
        if self.matches_request(crate::activities::adventures::RequestAction::DeliverMeal(i)) {
            self.player.carrying = None;
            emit!(self.events, "carry empty");
            self.finish_request();
            return;
        }
        let first = self.progress.meet(&id);
        let ctx = TalkContext {
            first_meeting: first,
            customer_waiting: self.cafe.waiting(),
            carrying: self.player.carrying.is_some(),
        };
        let topic = if id == crate::activities::farming::FARMER {
            match self.farm.adventure {
                crate::activities::farming::Adventure::Active => "harvest",
                crate::activities::farming::Adventure::Complete => "finished",
                _ => dialogue::choose(&id, &ctx).name(),
            }
        } else if id == crate::activities::fishing::MENTOR {
            self.pond_topic(first)
        } else {
            dialogue::choose(&id, &ctx).name()
        };
        behaviour::begin_interaction(&mut self.npcs[i], self.player.mover.pos);
        self.gift = None;
        self.talking_to = Some(i);
        emit!(self.events, "dialogue {} {} {}", id, topic, self.npcs[i].talks);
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

    fn finish_request(&mut self) {
        let Some(owner) = self.request_owner else { return };
        let id = &self.data.npcs[owner].id;
        emit!(self.events, "request done {}", id);
        let npc = &mut self.npcs[owner];
        npc.react(Anim::Happy, 1.6);
        npc.say_bubble(crate::npc::npc::Bubble::Heart, 1.6);
        self.set_request(None);
    }

    fn use_prop(&mut self, i: usize) {
        let pr = self.scene.props[i].clone();
        let interact = self.data.props[pr.kind].interact.clone();
        self.player.mover.face_point(pr.focus());
        let above = pr.anchor - Vec2::new(0.0, TILE);
        if self.matches_request(crate::activities::adventures::RequestAction::UseProp(&self.data.props[pr.kind].id)) {
            self.finish_request();
        }
        match interact {
            Interaction::TidyToy | Interaction::ToyBox => {
                use crate::activities::interactions::{ALL_TOYS, HOME_TOYS};
                let packed = self.progress.value("home_toys");
                let held = self.player.carrying.as_ref().map(|item| item.container);
                if interact == Interaction::TidyToy {
                    if held.is_some() {
                        if matches!(held, Some(Container::Toy(_))) { emit!(self.events, "tidy carry"); }
                        else { emit!(self.events, "tidy hands"); }
                        return;
                    }
                    let Some((slot, &toy)) = HOME_TOYS.iter().enumerate().find(|(_, toy)| **toy == self.data.scenes[self.scene.index].props[i].variant) else { return };
                    if packed & (1 << slot) != 0 { return; }
                    self.player.carrying = Some(Dish::new(Container::Toy(toy)));
                    emit!(self.events, "carry toy {} - -", toy);
                    emit!(self.events, "foley toy");
                    emit!(self.events, "tidy carry");
                } else if let Some(Container::Toy(toy)) = held {
                    let Some(slot) = HOME_TOYS.iter().position(|&id| id == toy) else { return };
                    let mask = packed | (1 << slot);
                    self.progress.set_value("home_toys", mask);
                    self.player.carrying = None;
                    emit!(self.events, "carry empty");
                    if mask == ALL_TOYS {
                        emit!(self.events, "tidy complete");
                        self.player.pose(Anim::Happy, 1.2);
                        emit!(self.events, "sfx cheer");
                    } else {
                        emit!(self.events, "tidy stored {}", mask.count_ones());
                    }
                    self.mark_dirty();
                } else if held.is_some() {
                    emit!(self.events, "tidy hands");
                    return;
                } else {
                    if packed == ALL_TOYS {
                        self.progress.set_value("home_toys", 0);
                        self.mark_dirty();
                    }
                    emit!(self.events, "tidy start");
                }
                self.apply_scene_states();
            }
            Interaction::FarmPlot => self.use_farm_plot(i),
            Interaction::FarmYard => self.use_farm_yard(i),
            Interaction::Fishing => self.use_fishing_spot(i),
            Interaction::HidingSpot => self.use_hiding_spot(i),
            Interaction::AdventureCollect => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Collect),
            Interaction::AdventurePack => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Pack),
            Interaction::AdventureShare => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Share),
            Interaction::AdventureSort => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Sort),
            Interaction::AdventureDeliver => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Deliver),
            Interaction::AdventureObserve => self.use_adventure_prop(i, crate::activities::adventures::StepKind::Observe),
            Interaction::TrailSpot(id) => self.use_trail_spot(i, id),
            Interaction::Library => emit!(self.events, "open library"),
            Interaction::LibraryShelf => emit!(self.events, "open library_shelf"),
            Interaction::Workshop => emit!(self.events, "open workshop"),
            Interaction::MiniGame(game) => self.open_mini(game),
            Interaction::BoatLaunch => emit!(self.events, "open boat_launch"),
            Interaction::Basket => {
                if self.use_farm_basket() { return; }
                use crate::activities::interactions::BASKET_CROPS;
                match self.player.carrying.as_ref().map(|dish| dish.container) {
                    Some(Container::LooseProduce(held)) => {
                        let Some((_, key)) = BASKET_CROPS.iter().find(|(crop, _)| *crop == held) else { return };
                        let Some(count) = self.progress.value(key).checked_add(1) else { return };
                        self.progress.set_value(key, count);
                        self.player.carrying = None;
                        emit!(self.events, "carry empty");
                    }
                    None => {
                        let Some((crop, key)) = BASKET_CROPS.into_iter().find(|(_, key)| self.progress.value(key) > 0) else { return };
                        self.progress.set_value(key, self.progress.value(key) - 1);
                        self.player.carrying = Some(Dish::new(Container::LooseProduce(crop)));
                        emit!(self.events, "carry produce {} - -", crop);
                    }
                    _ => return,
                }
                self.apply_scene_states();
                self.mark_dirty();
                emit!(self.events, "foley produce");
            }
            Interaction::Harvest(crop) => {
                if self.player.carrying.is_none() {
                    if crop != "apple" { self.progress.bump("harvest_veg", &self.data.rewards, &mut self.events); }
                    self.mark_dirty();
                    self.player.carrying = Some(Dish::new(Container::LooseProduce(crop)));
                    self.player.pose(Anim::CarryIdle, 0.25);
                    emit!(self.events, "carry produce {} - -", crop);
                    emit!(self.events, "foley produce");
                }
            }
            Interaction::Inspect => {
                self.player.pose(Anim::Interact, 0.5);
                self.effects.spawn(EffectKind::Sparkle, above, Vec2::ZERO, 0.6);
                emit!(self.events, "sfx collect");
            }
            Interaction::None => {}
            Interaction::Surface => {
                if matches!(self.player.carrying.as_ref().map(|d| d.container), Some(Container::Toy(_))) {
                    emit!(self.events, "tidy carry");
                    return;
                }
                let key = (self.scene.index, i);
                match (self.player.carrying.is_some(), self.surfaces.contains_key(&key)) {
                    (true, false) => {
                        let dish = self.player.carrying.take().unwrap();
                        let farm = dish.farm_carrot().is_some();
                        let mut desc = String::new();
                        dish.describe(&self.data.recipes, &mut desc);
                        self.surfaces.insert(key, dish);
                        emit!(self.events, "surface placed {} {}", i, desc);
                        emit!(self.events, "carry empty");
                        if farm { self.mark_dirty(); emit!(self.events, "farm changed"); }
                    }
                    (false, true) => {
                        let dish = self.surfaces.remove(&key).unwrap();
                        let farm = dish.farm_carrot().is_some();
                        let mut desc = String::new();
                        dish.describe(&self.data.recipes, &mut desc);
                        self.player.carrying = Some(dish);
                        emit!(self.events, "surface picked {}", i);
                        emit!(self.events, "carry {} -", desc);
                        if farm { self.mark_dirty(); emit!(self.events, "farm changed"); }
                    }
                    _ => {
                        self.effects.spawn(EffectKind::Sparkle, above, Vec2::ZERO, 0.5);
                        return;
                    }
                }
                self.player.pose(Anim::Interact, 0.35);
            }
            Interaction::Enter(scene) => {
                if let Some(s) = self.data.scene_index(&scene) {
                    let pos = self.interior_spawn(s);
                    self.begin_transition(s, pos, Dir::Up);
                }
            }
            Interaction::Wardrobe => {
                self.scene.props[i].state = 3;
                self.scene.props[i].timer = 0.35;
                self.player.pose(Anim::Interact, 0.5);
                emit!(self.events, "open wardrobe");
            }
            Interaction::Cook => {
                self.open_kitchen(self.cafe.current_order());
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
                self.scene.props[i].state = 1;
                self.scene.props[i].timer = 0.55;
                self.effects.spawn(EffectKind::Note, above, Vec2::new(10.0, -40.0), 1.2);
                emit!(self.events, "animal {} {:.1} {:.1}", animal, pr.anchor.x, pr.anchor.y);
            }
            Interaction::Play(name) => {
                self.scene.props[i].state = 1;
                self.scene.props[i].timer = 3.0;
                let ride = matches!(self.data.props[pr.kind].id.as_str(), "swings" | "seesaw" | "slide");
                self.player.pose(if ride { Anim::Sit } else { Anim::Happy }, if ride { 3.0 } else { 2.5 });
                if ride { self.player.ride = Some(i); }
                let mut r = || self.rng.unit();
                self.effects.burst(EffectKind::Star, above, 4, &mut r);
                emit!(self.events, "play {}", name);
                self.progress.bump("play", &self.data.rewards, &mut self.events);
                self.mark_dirty();
            }
            Interaction::Activity(cat) => {
                if matches!(self.data.props[pr.kind].id.as_str(), "easel" | "color_easel" | "clinic_sink") {
                    self.scene.props[i].state = 1;
                    self.scene.props[i].timer = 1.6;
                }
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

    fn open_kitchen(&mut self, order: Option<usize>) {
        self.kitchen.start(&self.data.recipes, order);
        self.player.pose(Anim::Interact, 0.5);
        emit!(self.events, "open cook");
    }

    fn routine(&mut self, r: Routine, prop: usize, above: Vec2) {
        let rnd_effects = |g: &mut Game, kind: EffectKind, n: usize| {
            let mut r = || g.rng.unit();
            g.effects.burst(kind, above, n, &mut r);
        };
        if matches!(r, Routine::Snack | Routine::Wash | Routine::Stove) {
            self.scene.props[prop].state = 1;
            self.scene.props[prop].timer = 1.6;
        }
        match r {
            Routine::Sleep => {
                self.scene.props[prop].state = 1;
                self.scene.props[prop].timer = SLEEP_SECONDS + FADE;
                let pos = self.player.mover.pos;
                self.transition = Transition { fade: Fade::Sleeping, t: 0.0, scene: self.scene.index, pos, dir: Dir::Down, sleep: true };
                emit!(self.events, "routine sleep");
            }
            Routine::Snack | Routine::Picnic => {
                self.player.pose(Anim::Eat, 2.0);
                rnd_effects(self, EffectKind::Heart, 3);
                emit!(self.events, "routine {}", r.name());
            }
            Routine::Wash => {
                self.player.pose(Anim::Interact, 1.6);
                rnd_effects(self, EffectKind::Bubble, 6);
                emit!(self.events, "routine wash");
            }
            Routine::Rest => {
                self.player.pose(Anim::Sit, 3.0);
                let seat = self.data.props[self.scene.props[prop].kind].id.as_str();
                if matches!(seat, "waiting_chairs" | "sofa" | "bench") {
                    self.player.ride = Some(prop);
                }
                emit!(self.events, "foley {}", if matches!(seat, "sofa" | "waiting_chairs") { "cloth" } else { "seat" });
                emit!(self.events, "routine rest");
            }
            Routine::Play | Routine::Hug => {
                self.player.pose(Anim::Happy, 1.6);
                rnd_effects(self, if r == Routine::Hug { EffectKind::Heart } else { EffectKind::Star }, 4);
                emit!(self.events, "routine {}", r.name());
                emit!(self.events, "foley {}", if r == Routine::Hug { "cloth" } else { "ball" });
            }
            Routine::Stove if self.player.carrying.as_ref().is_some_and(|dish| dish.farm_carrot().is_some()) => {
                self.open_kitchen(None);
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
    fn wardrobe_holds_open_and_closes_after_dismissal() {
        let mut g = test_game();
        let i = g.scene.props.iter().position(|p| g.data.props[p.kind].id == "wardrobe").unwrap();
        g.use_prop(i);
        assert_eq!(g.scene.props[i].state,3);
        run(&mut g,0.5);
        assert_eq!(g.scene.props[i].state,1);
        g.command("wardrobe close",&mut String::new());
        assert_eq!(g.scene.props[i].state,4);
        run(&mut g,0.5);
        assert_eq!(g.scene.props[i].state,0);
    }

    #[test]
    fn clinic_rest_uses_the_nearer_cushion_until_the_child_stands() {
        use crate::rendering::sprites::{FLAG_RIDER, KIND_PLAYER};
        let mut g = test_game();
        let clinic = g.data.scene_index("clinic").unwrap();
        for (tile, cushion) in [(2, 0), (3, 1)] {
            g.enter_scene(clinic, Vec2::tile_center(tile, 8), Dir::Up);
            let chair = g.scene.props.iter().position(|p| g.data.props[p.kind].id == "waiting_chairs").unwrap();
            g.use_prop(chair);
            run(&mut g, 0.25);
            let entry = g.entries.iter().find(|e| e.kind == KIND_PLAYER).unwrap();
            assert_ne!(entry.flags as u32 & FLAG_RIDER, 0);
            assert_eq!(entry.id as usize, chair);
            assert_eq!(entry.frame as usize / 2, cushion);
            run(&mut g, 3.1);
            assert!(g.player.ride.is_none());
        }
    }

    #[test]
    fn swing_rider_tracks_prop_without_moving_collision_position() {
        use crate::rendering::sprites::{FLAG_RIDER,KIND_PLAYER};
        let mut g=test_game();
        let town=g.data.scene_index("town").unwrap();
        g.enter_scene(town,Vec2::tile_center(9,21),Dir::Down);
        let i=g.scene.props.iter().position(|p|g.data.props[p.kind].id=="swings").unwrap();
        let origin=g.player.mover.pos;
        g.use_prop(i);
        run(&mut g,0.25);
        let rider=g.entries.iter().find(|e|e.kind==KIND_PLAYER).unwrap();
        assert_ne!(rider.flags as u32 & FLAG_RIDER,0);
        assert_eq!(rider.id as usize,i);
        assert_eq!(origin,g.player.mover.pos);
        g.input[IN_MOVE_X]=1.0;
        run(&mut g,0.1);
        assert!(g.player.ride.is_none());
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
    fn clinic_roof_allows_walking_behind_it_and_door_still_opens() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, Vec2::tile_center(27, 15), Dir::Right);
        let clinic = g.scene.props.iter().position(|p| g.data.props[p.kind].id == "house_clinic").unwrap();
        let roof = Vec2::tile_center(32, 15);
        assert!(g.scene.props[clinic].visual.contains(roof));
        assert!(g.target_at(roof).is_none());
        tap(&mut g, roof);
        run(&mut g, 5.0);
        assert_eq!(g.scene_name(), "town");
        assert!(g.player.mover.pos.dist(roof) < 3.0);

        let door = g.scene.props[clinic].anchor - Vec2::new(0.0, 70.0);
        assert_eq!(g.target_at(door), Some(Target::Prop(clinic)));
        tap(&mut g, door);
        run(&mut g, 12.0);
        assert_eq!(g.scene_name(), "clinic");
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
        g.progress.set_value("meals", 1); // One earlier meal towards Junior Chef.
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
        assert!(ev.contains("reward clothing plum_apron"), "{ev}");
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
    fn residents_reach_rain_cover_and_resume_their_routines() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, Vec2::tile_center(15, 2), Dir::Down);
        g.settings.set("weather", "rain");
        run(&mut g, 18.0);
        for npc in g.npcs.iter().filter(|n| n.scene == Some(town)) {
            let target = npc.shelter.unwrap();
            assert!(npc.mover.pos.tile() == target.tile(), "{} at {:?} wanted {:?}",
                g.data.npcs[npc.def].id, npc.mover.pos.tile(), target.tile());
        }
        g.settings.set("weather", "clear");
        run(&mut g, 1.0);
        assert!(g.npcs.iter().all(|n| n.shelter.is_none()));
    }

    #[test]
    fn day_clock_pauses_wraps_and_restores() {
        let mut g = test_game();
        assert_eq!(g.settings.day_minutes, 30);
        assert!(!g.settings.set("day_minutes", "0"));
        run(&mut g, 1.0);
        assert!((g.time.day_phase - 1.0 / 1800.0).abs() < 0.00001);
        g.input[IN_UI] = 1.0;
        let paused = g.time.day_phase;
        run(&mut g, 1.0);
        assert_eq!(g.time.day_phase, paused);
        g.input[IN_UI] = 0.0;
        assert!(g.settings.set("day_minutes", "10"));
        g.time.day_phase = 0.999;
        let mut save = String::new();
        g.export_save(&mut save);
        let mut restored = test_game();
        restored.import_save(&save).unwrap();
        assert_eq!(restored.settings.day_minutes, 10);
        assert!((restored.time.day_phase - 0.999).abs() < 0.000001);
        run(&mut restored, 1.0);
        assert!((restored.time.day_phase - 0.0006667).abs() < 0.00003);
    }

    #[test]
    fn sleeping_resets_clinic_pets_and_says_good_morning() {
        let mut g = test_game();
        g.healed = 0b1111;
        g.time.day_phase = 0.85;
        let bed = g.scene.props.iter().position(|p| g.data.props[p.kind].id == "bed").unwrap();
        g.use_target(Target::Prop(bed));
        run(&mut g, SLEEP_SECONDS - 0.5);
        assert_eq!(g.healed, 0b1111);
        assert_eq!(g.scene.props[bed].state, 1);
        assert_eq!(g.time.day_phase, 0.85);
        assert!(!g.events.as_str().contains("routine morning"));
        run(&mut g, 1.2);
        assert_eq!(g.scene.props[bed].state, 0);
        assert!(g.time.day_phase < 0.001);
        assert!(!g.transition.active());
        assert_eq!(g.healed, 0);
        assert!(g.events.as_str().contains("routine morning"));
        assert_eq!(g.scene_name(), "home");
    }

    #[test]
    fn tidy_round_restores_boxed_toys_and_restarts_after_completion() {
        let mut g = test_game();
        let props = &g.data.scenes[g.scene.index].props;
        let toys: Vec<_> = props.iter().enumerate().filter_map(|(i,p)|
            (g.data.props[p.kind].interact == Interaction::TidyToy).then_some(i)).collect();
        let toybox = props.iter().position(|p| g.data.props[p.kind].interact == Interaction::ToyBox).unwrap();
        assert_eq!(toys.len(), 3);
        for (count, &toy) in toys.iter().enumerate() {
            g.use_target(Target::Prop(toy));
            assert!(!g.scene.props[toy].visible);
            g.use_target(Target::Prop(toybox));
            assert!(g.player.carrying.is_none());
            assert_eq!(g.progress.value("home_toys").count_ones(), count as u32 + 1);
            let mut save = String::new();
            g.export_save(&mut save);
            g = test_game();
            g.import_save(&save).unwrap();
            assert!(!g.scene.props[toy].visible);
        }
        g.use_target(Target::Prop(toybox));
        assert!(toys.iter().all(|&i| g.scene.props[i].visible));
        assert_eq!(g.progress.value("home_toys"), 0);
    }

    #[test]
    fn all_farm_crops_can_be_picked_carried_and_placed() {
        for crop in ["carrot", "tomato", "cabbage"] {
            let mut g = test_game();
            let town = g.data.scene_index("town").unwrap();
            g.enter_scene(town, Vec2::tile_center(15, 24), Dir::Up);
            let bed = g.scene.props.iter().position(|p| g.data.props[p.kind].interact == Interaction::Harvest(crop)).unwrap();
            let target = g.scene.props[bed].anchor - Vec2::new(0.0, 12.0);
            assert_eq!(g.target_at(target), Some(Target::Prop(bed)));
            tap(&mut g, target);
            run(&mut g, 10.0);
            let picked = Dish::new(Container::LooseProduce(crop));
            assert_eq!(g.player.carrying.as_ref(), Some(&picked));
            let other = g.scene.props.iter().position(|p| matches!(g.data.props[p.kind].interact, Interaction::Harvest(id) if id != crop)).unwrap();
            g.use_prop(other);
            assert_eq!(g.player.carrying.as_ref(), Some(&picked));
            let bakery = g.data.scene_index("bakery").unwrap();
            g.enter_scene(bakery, g.interior_spawn(bakery), Dir::Up);
            let table = g.scene.props.iter().position(|p| g.data.props[p.kind].interact == Interaction::Surface).unwrap();
            g.use_prop(table);
            assert!(g.player.carrying.is_none());
            assert_eq!(g.surfaces.get(&(bakery, table)), Some(&picked));
            g.use_prop(table);
            assert_eq!(g.player.carrying.as_ref(), Some(&picked));
        }
    }

    #[test]
    fn pond_discoveries_survive_saves_and_require_release() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(33, 12), Dir::Up);
        let spot = game.scene.props.iter()
            .position(|prop| game.data.props[prop.kind].interact == Interaction::Fishing).unwrap();
        let oscar = game.npcs.iter()
            .position(|npc| game.data.npcs[npc.def].id == crate::activities::fishing::MENTOR).unwrap();
        fn pond(game: &mut Game, command: &str) -> String {
            let mut out = String::new();
            game.command(&format!("pond {command}"), &mut out);
            out
        }
        assert_eq!(pond(&mut game, "adventure start"), "err unavailable\n");
        game.go_to_target(Target::Npc(oscar));
        run(&mut game, 3.0);
        assert_eq!(pond(&mut game, "adventure start"), "ok\n");
        game.talking_to = None;
        game.go_to_target(Target::Prop(spot));
        run(&mut game, 4.0);
        assert!(pond(&mut game, "rod").starts_with("pond ready"));
        assert_eq!(pond(&mut game, "reel"), "err step\n");
        pond(&mut game, "cast");
        run(&mut game, 15.0);
        assert!(pond(&mut game, "state").starts_with("pond bite -"));
        pond(&mut game, "close");
        assert_eq!(pond(&mut game, "state"), "err unavailable\n");
        assert!(pond(&mut game, "album").contains("adventure active 0"));

        assert!(!game.progress.has(RewardKind::Clothing, "reed_vest"));
        game.go_to_target(Target::Prop(spot));
        run(&mut game, 4.0);
        pond(&mut game, "rod");
        for (fish, other) in [("goldfish", "bluegill"), ("bluegill", "goldfish"), ("", "")] {
            pond(&mut game, "cast");
            run(&mut game, 3.0);
            pond(&mut game, "reel");
            run(&mut game, 2.0);
            let observation = pond(&mut game, "state");
            let shown = observation.split_whitespace().nth(2).unwrap();
            if !fish.is_empty() {
                assert_eq!(shown, fish);
                assert_eq!(pond(&mut game, &format!("identify {other}")), "err fish\n");
            }
            assert!(pond(&mut game, &format!("identify {shown}")).starts_with("pond identified"));
            assert!(pond(&mut game, "release").starts_with("pond releasing"));
            assert_eq!(pond(&mut game, "release"), "err step\n");
            run(&mut game, 2.0);
            pond(&mut game, "again");
        }
        assert!(game.progress.has(RewardKind::Clothing, "reed_vest"));
        assert!(pond(&mut game, "album").contains("adventure complete 2"));
        let mut save = String::new();
        game.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        assert_eq!(pond(&mut loaded, "state"), "err unavailable\n");
        assert_eq!(pond(&mut loaded, "album"), "fish goldfish 1\nfish bluegill 1\nadventure complete 2\n");
    }

    #[test]
    fn apple_transfers_between_scenes_and_returns_to_the_hand() {
        let mut g = test_game();
        fn use_table(g: &mut Game) {
            let i = g.scene.props.iter().position(|p| g.data.props[p.kind].interact == Interaction::Surface).unwrap();
            g.go_to_target(Target::Prop(i));
            run(g, 8.0);
        }
        use_table(&mut g);
        let apple = g.player.carrying.clone().expect("picked up home apple");
        assert!(g.surfaces.is_empty());
        let bakery = g.data.scene_index("bakery").unwrap();
        g.enter_scene(bakery, g.interior_spawn(bakery), Dir::Up);
        use_table(&mut g);
        assert!(g.player.carrying.is_none());
        assert_eq!(g.surfaces.values().next(), Some(&apple));
        g.start_at_home();
        g.enter_scene(bakery, g.interior_spawn(bakery), Dir::Up);
        use_table(&mut g);
        assert_eq!(g.player.carrying, Some(apple));
        assert!(g.surfaces.is_empty());
    }

    #[test]
    fn residents_reach_authored_stations_and_go_back_to_work() {
        let mut g = test_game();
        for (i, def) in g.data.npcs.iter().enumerate() {
            let Some((x, y)) = def.station else { continue };
            let scene = g.npcs[i].scene.unwrap();
            let map = g.build_scene(scene);
            let npc = &mut g.npcs[i];
            let mut visited = false;
            let mut returned = false;
            for _ in 0..3600 {
                let mut ctx = Ctx { grid: &map, nav: &mut g.nav, rng: &mut g.rng,
                    player: Vec2::ZERO, player_free: false };
                behaviour::update(npc, def, &mut ctx, 1.0 / 60.0);
                visited |= npc.state == State::AtStation && npc.mover.pos.dist(Vec2::tile_center(x, y)) < 2.0;
                returned |= visited && npc.state == State::Idle && npc.mover.pos.dist(npc.home) < 4.0;
            }
            assert!(returned, "{} failed route", def.id);
        }
    }

    #[test]
    fn leo_is_reachable_from_the_garden_aisle_and_keeps_the_existing_request_slot_free() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        let leo = g.data.npcs.iter().position(|def| def.id == "leo").unwrap();
        g.enter_scene(town, Vec2::tile_center(20, 24), Dir::Left);
        let leo_pos = g.npcs[leo].mover.pos;
        tap(&mut g, leo_pos - Vec2::new(0.0, 18.0));
        run(&mut g, 5.0);
        assert_eq!(g.talking_to, Some(leo));
        assert!(g.events.as_str().contains("dialogue leo greet"));
        assert_eq!(g.request_owner, None);

        let mut reply = String::new();
        g.command(&format!("dialogue end {leo} wave"), &mut reply);
        assert!(g.talking_to.is_none());
        let mut save = String::new();
        g.export_save(&mut save);
        let mut restored = test_game();
        restored.import_save(&save).unwrap();
        assert!(restored.progress.met.iter().any(|id| id == "leo"));
    }

    #[test]
    fn accepted_requests_restore_and_complete_once_at_reachable_targets() {
        for i in 0..6 {
            let mut g = test_game();
            let scene = g.npcs[i].scene.unwrap();
            let home = g.npcs[i].home;
            g.enter_scene(scene, home, Dir::Down);
            g.use_target(Target::Npc(i));
            let mut reply = String::new();
            g.command("request accept", &mut reply);
            assert_eq!(reply, "ok\n");
            let mut save = String::new();
            g.export_save(&mut save);
            g.command("request pause", &mut reply);
            assert_eq!(g.request_owner, None);
            g.import_save(&save).unwrap();
            assert_eq!(g.request_owner, Some(i));
            g.command(&format!("dialogue end {i} wave"), &mut reply);
            let target = g.data.npcs[i].request.clone().unwrap();
            g.events.clear();
            if target == "dish" {
                g.player.carrying = g.surfaces.values().next().cloned();
                g.go_to_target(Target::Npc(i));
                assert!(g.player.carrying.is_none());
            } else {
                let props: Vec<_> = g.scene.props.iter().enumerate()
                    .filter(|(_, p)| g.data.props[p.kind].id == target).map(|(i, _)| i).collect();
                for p in props {
                    g.go_to_target(Target::Prop(p));
                    run(&mut g, 15.0);
                    if g.request_owner.is_none() { break; }
                }
            }
            assert_eq!(g.request_owner, None, "unreachable {target}");
            assert_eq!(g.events.as_str().matches("request done ").count(), 1);
        }
    }

    #[test]
    fn long_session_is_stable() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, Vec2::tile_center(19, 17), Dir::Down);
        let places = ["home", "bakery", "school", "clinic", "square", "playground", "garden", "pond", "nature_trail", "library", "workshop", "boat_launch"];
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
