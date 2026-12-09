//! Text commands from the UI (JS → Rust). Only used for discrete actions such as a button
//! press, never per frame. Each command writes a short text response.
//!
//! Responses are `key value…` lines; `ok` / `err <reason>` for actions.

use super::game_state::Game;
use crate::activities::cooking::{step_bit, Container};
use crate::activities::puzzles::{pet_bit, Answer};
use crate::character::animation::Anim;
use crate::character::wardrobe::{Slot, WearError};
use crate::core::math::Vec2;
use crate::data::GROUND_VOID;
use crate::education::progression::RewardKind;
use crate::emit;
use crate::npc::behaviour;

/// Progress counter set once the child has confirmed their character (saved with progress).
pub const CHARACTER_CREATED: &str = "character_created";
use crate::npc::npc::Npc;
use std::fmt::Write;

impl Game {
    pub fn command(&mut self, text: &str, out: &mut String) {
        out.clear();
        if !self.ready {
            out.push_str("err not_ready\n");
            return;
        }
        let mut t = text.split_whitespace();
        let verb = t.next().unwrap_or("");
        let a = t.next().unwrap_or("");
        let b = t.next().unwrap_or("");
        let c = t.next().unwrap_or("");
        match (verb, a) {
            ("settings", "get") => self.settings.describe(out),
            ("settings", "set") => {
                if self.settings.set(b, c) {
                    if b == "weather" && self.time.raining(self.settings.weather) {
                        self.water_exposed_plots();
                    }
                    self.apply_quality();
                    self.mark_dirty();
                    out.push_str("ok\n");
                } else {
                    out.push_str("err invalid\n");
                }
            }
            ("wardrobe", "get") => self.outfit.describe(&self.data.wardrobe, out),
            ("wardrobe", "goals") => {
                for rule in self.data.rewards.iter().filter(|r| r.kind == RewardKind::Clothing) {
                    let earned = self.progress.has(rule.kind, &rule.id);
                    let count = self.progress.value(&rule.counter).min(rule.threshold);
                    let _ = writeln!(out, "{} {} {} {} {} {}", rule.id, rule.counter, count,
                        rule.threshold, u8::from(earned), rule.quest.as_deref().unwrap_or("-"));
                }
            }
            ("wardrobe", "list") => {
                for it in &self.data.wardrobe.items {
                    let unlocked = it.start || self.progress.has(RewardKind::Clothing, &it.id);
                    let _ = writeln!(out, "{} {} {}", it.slot.name(), it.id, u8::from(unlocked));
                }
            }
            ("wardrobe", "set") => {
                let Some(slot) = Slot::parse(b) else {
                    out.push_str("err slot\n");
                    return;
                };
                let progress = &self.progress;
                match self.outfit.wear(&self.data.wardrobe, slot, c, |id| progress.has(RewardKind::Clothing, id)) {
                    Ok(()) => {
                        self.mark_dirty();
                        emit!(self.events, "outfit");
                        out.push_str("ok\n");
                    }
                    Err(WearError::Locked) => out.push_str("err locked\n"),
                    Err(WearError::Required) => out.push_str("err required\n"),
                    Err(WearError::UnknownItem) => out.push_str("err unknown\n"),
                }
            }
            ("wardrobe", "close") => {
                let wardrobe = self.data.prop_kind("wardrobe");
                for p in &mut self.scene.props {
                    if Some(p.kind) == wardrobe && p.state != 0 {
                        p.timer = if p.state == 3 { (0.35 - p.timer).max(0.001) } else { 0.35 };
                        p.state = 4;
                    }
                }
                self.player.pose(Anim::Happy, 1.2);
                out.push_str("ok\n");
            }
            // The look a body's preset would give, without changing anything (creator cards).
            ("wardrobe", "preview") => {
                let mut o = self.outfit.clone();
                match o.apply_preset(&self.data.wardrobe, b) {
                    Ok(()) => o.describe(&self.data.wardrobe, out),
                    Err(_) => out.push_str("err unknown\n"),
                }
            }
            ("wardrobe", "preset") => match self.outfit.apply_preset(&self.data.wardrobe, b) {
                Ok(()) => {
                    self.mark_dirty();
                    emit!(self.events, "outfit");
                    out.push_str("ok\n");
                }
                Err(_) => out.push_str("err unknown\n"),
            },
            // First-run character creation: shown until the child confirms a character.
            ("character", "state") => {
                let _ = writeln!(out, "created {}", self.progress.value(CHARACTER_CREATED).min(1));
            }
            ("character", "create") => {
                self.progress.set_value(CHARACTER_CREATED, 1);
                self.mark_dirty();
                out.push_str("ok\n");
            }
            // Collision geometry of the current scene, for the debug overlay / test lab.
            ("debug", "navigation") => {
                use crate::world::map::Grid;
                use crate::world::navigation::{NAV, NAV_SUB};
                let (w, h) = self.scene.size();
                let _ = writeln!(out, "cell {NAV}");
                for y in 0..h * NAV_SUB {
                    for x in 0..w * NAV_SUB {
                        out.push(if self.scene.nav_free(x, y) { '1' } else { '0' });
                    }
                    out.push('\n');
                }
            }
            ("debug", "shapes") => {
                for o in &self.scene.obstacles {
                    let _ = write!(out, "solid {} ", o.prop);
                    o.shape.describe(out);
                    out.push('\n');
                }
                for (i, p) in self.scene.props.iter().enumerate() {
                    if !p.visible {
                        continue;
                    }
                    let v = p.visual;
                    let _ = writeln!(out, "visual {i} {:.1} {:.1} {:.1} {:.1}", v.x0, v.y0, v.x1, v.y1);
                    let _ = writeln!(out, "sort {i} {:.1} {:.1}", p.anchor.x, p.sort_y);
                    if self.data.props[p.kind].interact.is_some() {
                        let _ = write!(out, "use {i} ");
                        p.use_zone.describe(out);
                        out.push('\n');
                    }
                }
            }
            // Walk to a world point along a navigation path, ignoring what is drawn there
            // (tests, lab). Responds whether the exact point is reachable.
            ("walk", x) => {
                let (Ok(x), Ok(y)) = (x.parse::<f32>(), b.parse::<f32>()) else {
                    out.push_str("err args\n");
                    return;
                };
                self.player.target = None;
                self.player.cancel_pose();
                let from = self.player.mover.pos;
                if self.nav.find(&self.scene, from, Vec2::new(x, y), &mut self.player.mover.path) {
                    self.player.mover.path_i = 0;
                    let _ = writeln!(out, "ok {}", u8::from(self.nav.reached));
                } else {
                    out.push_str("err no_path\n");
                }
            }
            // Put the child at an exact world position in the current scene (tests, lab).
            ("place", x) => {
                let (Ok(x), Ok(y)) = (x.parse::<f32>(), b.parse::<f32>()) else {
                    out.push_str("err args\n");
                    return;
                };
                let p = Vec2::new(x, y);
                if crate::world::collision::blocked(&self.scene, p, crate::world::collision::RADIUS) {
                    out.push_str("err blocked\n");
                    return;
                }
                self.player.mover.teleport(p);
                self.player.target = None;
                self.player.cancel_pose();
                out.push_str("ok\n");
            }
            ("scene", "info") => {
                if b.is_empty() || b == self.scene_name() {
                    self.describe_scene(&self.scene, out);
                } else if let Some(idx) = self.data.scene_index(b) {
                    let rt = self.build_scene(idx);
                    self.describe_scene(&rt, out);
                } else {
                    out.push_str("err scene\n");
                }
            }
            ("npcs", _) => {
                for (i, n) in self.npcs.iter().enumerate() {
                    let d = &self.data.npcs[n.def];
                    let _ = writeln!(out, "npc {} {} {} {} {}", i, d.id, d.species, d.voice, d.pictogram);
                }
            }
            ("recipes", _) => {
                for (i, r) in self.data.recipes.recipes.iter().enumerate() {
                    let _ = write!(out, "recipe {} {} ", r.id, r.container.name());
                    for (k, &ing) in r.ingredients.iter().enumerate() {
                        if k > 0 {
                            out.push(',');
                        }
                        out.push_str(&self.data.recipes.ingredients[ing as usize]);
                    }
                    out.push(' ');
                    crate::activities::cooking::write_steps(out, r.steps);
                    let _ = writeln!(out, " {}", u8::from(self.recipe_unlocked(i)));
                }
            }
            ("cook", _) => self.cook_command(a, b, out),
            ("gift", _) => self.gift_command(a, b, c, out),
            ("farm", _) => self.farm_command(a, b, out),
            ("farm_care", _) => self.farm_care_command(a, b, out),
            ("pond", _) => self.pond_command(a, b, out),
            ("friends", _) => self.friend_command(a, b, out),
            ("adventure", _) => self.adventure_command(a, b, c, out),
            ("trail", _) => self.trail_command(a, b, out),
            ("library", _) => self.library_command(a, b, c, out),
            ("workshop", _) => self.workshop_command(a, b, c, out),
            ("minigame", _) => self.mini_command(a, b, out),
            ("puzzle", "start") => match crate::education::learning::Category::parse(b) {
                Some(cat) => {
                    let practice = self.progress.value(cat.counter());
                    let s = crate::activities::puzzles::PuzzleSession::new(cat, self.level(), practice, &mut self.rng);
                    s.describe(out);
                    self.puzzle = Some(s);
                }
                None => out.push_str("err category\n"),
            },
            ("puzzle", _) => self.puzzle_command(a, b, out),
            ("dialogue", "end") => {
                let react = match c {
                    "happy" => Some(Anim::Happy),
                    "wave" => Some(Anim::Wave),
                    "surprised" => Some(Anim::Surprised),
                    _ => None,
                };
                if let Ok(i) = b.parse::<usize>() {
                    if let Some(n) = self.npcs.get_mut(i) {
                        behaviour::end_interaction(n, react);
                    }
                }
                self.gift = None;
                self.talking_to = None;
                out.push_str("ok\n");
            }
            ("request", "state") => {
                let owner = self.request_owner.map(|i| self.data.npcs[i].id.as_str()).unwrap_or("-");
                let _ = writeln!(out, "request {owner}");
            }
            ("request", "accept") => {
                if let Some(i) = self.talking_to.filter(|&i| self.request_owner.is_none()
                    && self.data.npcs[self.npcs[i].def].request.is_some()) {
                    self.set_request(Some(self.npcs[i].def));
                    out.push_str("ok\n");
                } else { out.push_str("err unavailable\n"); }
            }
            ("request", "pause") => {
                self.set_request(None);
                out.push_str("ok\n");
            }
            ("progress", _) => self.describe_progress(out),
            ("goto", place) => {
                out.push_str(if self.goto_place(place) { "ok\n" } else { "err place\n" });
            }
            ("bench", "npcs") => {
                let n: usize = b.parse().unwrap_or(0).min(200);
                self.bench_npcs(n);
                let _ = writeln!(out, "ok {}", self.npcs.iter().filter(|n| n.bench).count());
            }
            ("bench", "clear") => {
                self.npcs.retain(|n| !n.bench);
                out.push_str("ok\n");
            }
            ("teleport", scene) => {
                let (Some(si), Ok(x), Ok(y)) = (self.data.scene_index(scene), b.parse::<i32>(), c.parse::<i32>()) else {
                    out.push_str("err args\n");
                    return;
                };
                self.enter_scene(si, Vec2::tile_center(x, y), crate::character::movement::Dir::Down);
                out.push_str("ok\n");
            }
            ("state", _) => {
                let p = self.player.mover.pos;
                let _ = writeln!(out, "scene {}", self.scene_name());
                let _ = writeln!(out, "player {:.1} {:.1} {}", p.x, p.y, self.player.mover.dir as u8);
                let _ = writeln!(out, "carrying {}", u8::from(self.player.carrying.is_some()));
                let _ = writeln!(out, "customers {}", self.cafe.customers.len());
                let _ = writeln!(out, "npcs {}", self.npcs.len());
                let _ = writeln!(out, "ticks {}", self.time.ticks);
            }
            _ => out.push_str("err unknown_command\n"),
        }
    }

    pub(crate) fn set_request(&mut self, owner: Option<usize>) {
        if let Some(i) = self.request_owner {
            self.progress.set_value(&format!("help_{}", self.data.npcs[i].id), 0);
        }
        self.request_owner = owner;
        if let Some(i) = owner {
            self.progress.set_value(&format!("help_{}", self.data.npcs[i].id), 1);
        }
        emit!(self.events, "request changed");
        self.mark_dirty();
    }

    fn describe_scene(&self, rt: &crate::world::map::SceneRuntime, out: &mut String) {
        let def = &self.data.scenes[rt.index];
        let _ = writeln!(out, "scene {} {} {} {}", def.name, def.w, def.h, def.backdrop);
        for y in 0..def.h {
            out.push_str("row ");
            for x in 0..def.w {
                let code = def.ground_at(x, y);
                // compact: one char per tile, 'a' + code
                out.push((b'a' + code.min(GROUND_VOID)) as char);
            }
            out.push('\n');
        }
        for (i, p) in rt.props.iter().enumerate() {
            let k = &self.data.props[p.kind];
            let v = &def.props[i].variant;
            let _ = writeln!(
                out,
                "prop {} {} {} {} {} {} {}",
                i,
                k.id,
                p.anchor.x,
                p.anchor.y,
                u8::from(p.visible),
                if v.is_empty() { "-" } else { v },
                u8::from(k.interact.is_some())
            );
        }
        for (&(_, i), dish) in self.surfaces.range((rt.index, 0)..=(rt.index, usize::MAX)) {
            let _ = write!(out, "surface {i} ");
            dish.describe(&self.data.recipes, out);
            out.push('\n');
        }
        for (i, it) in def.items.iter().enumerate() {
            let _ = writeln!(out, "item {} {} {}", i, it.kind, u8::from(rt.items[i].present));
        }
        for p in &def.places {
            let _ = writeln!(out, "place {} {} {}", p.name, p.tx, p.ty);
        }
    }

    fn describe_progress(&self, out: &mut String) {
        for (n, v) in &self.progress.counters {
            let _ = writeln!(out, "counter {n} {v}");
        }
        for k in RewardKind::ALL {
            for id in &self.progress.unlocked[k as usize] {
                let _ = writeln!(out, "unlock {} {}", k.name(), id);
            }
        }
        for f in &self.progress.found {
            let _ = writeln!(out, "found {f}");
        }
        for m in &self.progress.met {
            let _ = writeln!(out, "met {m}");
        }
    }

    fn cook_command(&mut self, op: &str, arg: &str, out: &mut String) {
        let book = &self.data.recipes;
        let holding_harvest = self.player.carrying.as_ref().is_some_and(|dish| dish.farm_carrot().is_some());
        let using_harvest = self.kitchen.harvest.is_some();
        let ok = match op {
            "state" => true,
            "add" => book.ingredient(arg).map_or(false, |i| self.kitchen.add(i)),
            "harvest" if holding_harvest => book.ingredient("carrot").is_some_and(|i| self.kitchen.add_harvest(i)),
            "cancel" => { self.kitchen.clear(); out.push_str("ok\n"); return; }
            "undo" => {
                self.kitchen.remove_last();
                true
            }
            "clear" => {
                self.kitchen.clear();
                true
            }
            "step" => step_bit(arg).map_or(false, |s| self.kitchen.step(s)),
            "container" => Container::parse(arg).map(|c| self.kitchen.set_container(c)).is_some(),
            "plate" if self.player.carrying.is_some() && !(holding_harvest && using_harvest) => {
                out.push_str("err hands_full\n");
                return;
            }
            "plate" if using_harvest && !holding_harvest => {
                out.push_str("err hands_full\n");
                return;
            }
            "plate" => match self.kitchen.plate() {
                Some(d) => {
                    let mut desc = String::new();
                    d.describe(book, &mut desc);
                    let looks = crate::activities::cooking::recognise(book, &d)
                        .map(|r| book.recipes[r].id.clone())
                        .unwrap_or_else(|| "-".into());
                    emit!(self.events, "carry {} {}", desc, looks);
                    emit!(self.events, "foley plate");
                    self.player.carrying = Some(d);
                    if using_harvest {
                        self.mark_dirty();
                        emit!(self.events, "farm changed");
                    }
                    let _ = writeln!(out, "plated {looks}");
                    return;
                }
                None => false,
            },
            _ => false,
        };
        if !ok {
            out.push_str("err\n");
            return;
        }
        self.kitchen.describe(book, self.settings.difficulty, out);
        if holding_harvest {
            let state = if self.kitchen.harvest.is_some() { "added" } else { "available" };
            let _ = writeln!(out, "harvest {state}");
        }
    }

    fn puzzle_command(&mut self, op: &str, arg: &str, out: &mut String) {
        let Some(session) = self.puzzle.as_mut() else {
            out.push_str("err no_puzzle\n");
            return;
        };
        match op {
            "state" => session.describe(out),
            "answer" => {
                let Ok(i) = arg.parse::<usize>() else {
                    out.push_str("err args\n");
                    return;
                };
                match session.answer(i, &mut self.rng) {
                    Answer::Correct { done: false } => {
                        out.push_str("correct\n");
                        emit!(self.events, "sfx correct");
                    }
                    Answer::Correct { done: true } => {
                        let cat = session.category;
                        let pet = session.pet;
                        self.puzzle = None;
                        out.push_str("done\n");
                        emit!(self.events, "sfx cheer");
                        emit!(self.events, "activity_done {}", cat.name());
                        if cat == crate::education::learning::Category::Care {
                            if let Some(bit) = pet_bit(pet) {
                                self.healed |= bit;
                                self.apply_scene_states();
                            }
                        }
                        self.player.pose(Anim::Happy, 1.5);
                        self.progress.bump(cat.counter(), &self.data.rewards, &mut self.events);
                        self.mark_dirty();
                    }
                    Answer::Retry { hint } => {
                        emit!(self.events, "sfx tryagain");
                        match hint {
                            Some(h) => {
                                let _ = writeln!(out, "retry {h}");
                            }
                            None => out.push_str("retry -\n"),
                        }
                    }
                }
            }
            "quit" => {
                self.puzzle = None;
                out.push_str("ok\n");
            }
            _ => out.push_str("err\n"),
        }
    }

    /// Spawn extra wandering NPCs in the current scene for FPS measurements.
    fn bench_npcs(&mut self, n: usize) {
        let template = self.data.npcs.iter().position(|d| d.scene.is_some() && d.wander > 0).unwrap_or(0);
        let mut placed = 0;
        let mut tries = 0;
        while placed < n && tries < n * 20 {
            tries += 1;
            let tx = self.rng.range(1, self.scene.w - 2);
            let ty = self.rng.range(1, self.scene.h - 2);
            if crate::world::collision::blocked(&self.scene, Vec2::tile_center(tx, ty), crate::world::collision::RADIUS) {
                continue;
            }
            let mut npc = Npc::new(template, Some(self.scene.index), Vec2::tile_center(tx, ty));
            npc.bench = true;
            self.npcs.push(npc);
            placed += 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::core::game_state::test_game;

    fn cmd(g: &mut crate::Game, c: &str) -> String {
        let mut out = String::new();
        g.command(c, &mut out);
        out
    }

    #[test]
    fn clothing_adventures_restore_earned_items_without_equipping_them() {
        let mut g = test_game();
        cmd(&mut g, "wardrobe preset girl");
        cmd(&mut g, "wardrobe set hat cap_red");
        let original = cmd(&mut g, "wardrobe get");
        assert_eq!(cmd(&mut g, "wardrobe set hat field_hat"), "err locked\n");
        // Existing save evidence predates the wearable rewards.
        g.farm.adventure = crate::activities::farming::Adventure::Complete;
        for (key, value) in [("meals", 2), ("pond_fish", 2), ("library-lantern", 8)] {
            g.progress.set_value(key, value);
        }
        let mut save = String::new();
        g.export_save(&mut save);
        let mut loaded = test_game();
        loaded.import_save(&save).unwrap();
        let goals = cmd(&mut loaded, "wardrobe goals");
        let quests: Vec<_> = goals.lines().filter(|l| !l.ends_with(" -")).collect();
        assert_eq!(quests.len(), 5);
        assert!(quests.iter().all(|l| l.split_whitespace().nth(4) == Some("1")));
        assert_eq!(cmd(&mut loaded, "wardrobe get"), original);
        assert!(!loaded.events.as_str().contains("reward clothing"));
        assert_eq!(cmd(&mut loaded, "wardrobe set top lemon_raincoat"), "ok\n");
        loaded.progress.set_value("library-lantern", 0); // Story can be reread.
        loaded.export_save(&mut save);
        g.import_save(&save).unwrap();
        assert!(cmd(&mut g, "wardrobe get").contains("top lemon_raincoat"));
    }

    #[test]
    fn wardrobe_commands() {
        let mut g = test_game();
        assert_eq!(cmd(&mut g, "wardrobe set hat cap_red"), "ok\n");
        assert!(cmd(&mut g, "wardrobe get").contains("hat cap_red"));
        assert_eq!(cmd(&mut g, "wardrobe set hat crown_flower"), "err locked\n");
        assert!(cmd(&mut g, "wardrobe list").contains("hat crown_flower 0"));
        assert!(g.dirty);
    }

    #[test]
    fn cooking_commands_produce_a_carried_dish() {
        let mut g = test_game();
        assert!(cmd(&mut g, "cook state").contains("order -"));
        assert_eq!(cmd(&mut g, "cook step cut"), "err\n", "nothing to cut yet");
        cmd(&mut g, "cook add bread");
        cmd(&mut g, "cook add strawberry");
        cmd(&mut g, "cook add banana");
        let s = cmd(&mut g, "cook step cut");
        assert!(s.contains("dish board bread,strawberry,banana cut"), "{s}");
        assert!(s.contains("looks_like fruit_sandwich"), "{s}");
        assert_eq!(cmd(&mut g, "cook plate"), "plated fruit_sandwich\n");
        assert!(g.player.carrying.is_some());
        assert!(g.events.as_str().contains("carry board bread,strawberry,banana cut fruit_sandwich"));
    }

    #[test]
    fn puzzle_flow_through_commands() {
        let mut g = test_game();
        let mut s = crate::activities::puzzles::PuzzleSession::new(
            crate::education::learning::Category::Shapes,
            g.level(),
            0,
            &mut g.rng,
        );
        let total = s.total;
        s.round = 0;
        g.puzzle = Some(s);
        for k in 0..total {
            let correct = g.puzzle.as_ref().unwrap().question.correct;
            let wrong = (correct + 1) % g.puzzle.as_ref().unwrap().question.choices.len();
            assert!(cmd(&mut g, &format!("puzzle answer {wrong}")).starts_with("retry"));
            let r = cmd(&mut g, &format!("puzzle answer {correct}"));
            if k + 1 == total {
                assert_eq!(r, "done\n");
            } else {
                assert_eq!(r, "correct\n");
            }
        }
        assert!(g.events.as_str().contains("reward sticker shapes"));
        assert_eq!(g.progress.value("shapes"), 1);
    }

    #[test]
    fn scene_info_lists_ground_and_props() {
        let mut g = test_game();
        let s = cmd(&mut g, "scene info");
        assert!(s.starts_with("scene home 17 12"));
        assert_eq!(s.lines().filter(|l| l.starts_with("row ")).count(), 12);
        assert!(s.contains(" wardrobe "));
    }

    #[test]
    fn settings_and_save_round_trip() {
        let mut g = test_game();
        assert_eq!(cmd(&mut g, "settings set lang id"), "ok\n");
        assert_eq!(cmd(&mut g, "settings set music nope"), "err invalid\n");
        cmd(&mut g, "wardrobe set hairstyle curly");
        let mut save = String::new();
        g.export_save(&mut save);
        let mut h = test_game();
        h.import_save(&save).unwrap();
        assert_eq!(h.settings.lang, "id");
        assert!(cmd(&mut h, "wardrobe get").contains("hairstyle curly"));
    }

    #[test]
    fn character_creation_picks_a_body_and_is_remembered() {
        let mut g = test_game();
        assert_eq!(cmd(&mut g, "character state"), "created 0\n");
        assert_eq!(cmd(&mut g, "wardrobe preset girl"), "ok\n");
        let look = cmd(&mut g, "wardrobe get");
        assert!(look.contains("body girl") && look.contains("hairstyle pigtails"), "{look}");
        // Nothing is locked by body: a girl can wear the cap, a boy the skirt.
        assert_eq!(cmd(&mut g, "wardrobe set hat cap_red"), "ok\n");
        assert_eq!(cmd(&mut g, "wardrobe preset boy"), "ok\n");
        assert_eq!(cmd(&mut g, "wardrobe set bottom skirt_pink"), "ok\n");
        assert_eq!(cmd(&mut g, "wardrobe preset nobody"), "err unknown\n");
        cmd(&mut g, "wardrobe preset girl");
        assert_eq!(cmd(&mut g, "character create"), "ok\n");
        let mut save = String::new();
        g.export_save(&mut save);
        let mut h = test_game();
        h.import_save(&save).unwrap();
        assert_eq!(cmd(&mut h, "character state"), "created 1\n");
        assert!(cmd(&mut h, "wardrobe get").contains("body girl"));
    }

    #[test]
    fn debug_shapes_lists_collision_separately_from_visuals() {
        let mut g = test_game();
        let s = cmd(&mut g, "debug shapes");
        assert!(s.lines().any(|l| l.starts_with("solid ")));
        assert!(s.lines().any(|l| l.starts_with("visual ")));
        assert!(s.lines().any(|l| l.starts_with("use ")));
        assert_eq!(cmd(&mut g, "place 1 1"), "err blocked\n", "inside the wall");
    }

    #[test]
    fn bench_spawns_and_clears() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, crate::core::math::Vec2::tile_center(20, 17), crate::character::movement::Dir::Down);
        assert!(cmd(&mut g, "bench npcs 50").starts_with("ok 50"));
        for _ in 0..120 {
            g.frame(16.7);
        }
        cmd(&mut g, "bench clear");
        assert!(g.npcs.iter().all(|n| !n.bench));
    }
}
