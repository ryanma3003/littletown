//! Authored adventure steps advance from world actions. Save keys depend on IDs, not step order.
use std::fmt::Write;

use crate::activities::{cooking, discovery, interactions::Interaction};
use crate::character::{animation::Anim, player::Target};
use crate::core::{
    game_state::Game,
    math::{Vec2, TILE},
};
use crate::data::GameData;
use crate::education::progression::RewardKind;
use crate::emit;

const ACTIVE: u16 = 1;
const PAUSED: u16 = 2;
const DONE: u16 = 3;
const LANDMARK_RADIUS: f32 = 2.4 * TILE;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StepKind {
    Visit,
    Collect,
    Pack,
    With,
    Share,
    Sort,
    Deliver,
    Observe,
}

impl StepKind {
    fn id(self) -> &'static str {
        match self {
            Self::Visit => "visit",
            Self::Collect => "collect",
            Self::Pack => "pack",
            Self::With => "with",
            Self::Share => "share",
            Self::Sort => "sort",
            Self::Deliver => "deliver",
            Self::Observe => "observe",
        }
    }

    fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "visit" => Self::Visit,
            "collect" => Self::Collect,
            "pack" => Self::Pack,
            "with" => Self::With,
            "share" => Self::Share,
            "sort" => Self::Sort,
            "deliver" => Self::Deliver,
            "observe" => Self::Observe,
            _ => return None,
        })
    }
}

#[derive(Debug)]
pub struct Requirement {
    id: String,
    key: String,
    quantity: u16,
}

#[derive(Debug)]
pub struct AdventureStep {
    id: String,
    key: String,
    kind: StepKind,
    scene: String,
    place: String,
    target: String,
    items: Vec<Requirement>,
}

#[derive(Debug)]
pub struct Definition {
    id: String,
    key: String,
    owner: String,
    illustration: Option<String>,
    memory: Option<String>,
    keep_progress: bool,
    steps: Vec<AdventureStep>,
}

fn id_ok(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 18
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

pub fn parse(text: &str) -> Result<Vec<Definition>, String> {
    let mut result = Vec::new();
    let mut current: Option<Definition> = None;
    for (index, line) in text.lines().enumerate() {
        let line = line.split('#').next().unwrap_or("").trim();
        let fields: Vec<_> = line.split_whitespace().collect();
        let error = || format!("adventures line {}: invalid or misplaced record", index + 1);
        match fields.as_slice() {
            [] => (),
            ["adventure", id, owner, reward, memory, cancel]
                if current.is_none()
                    && id_ok(id)
                    && id_ok(owner)
                    && matches!(*cancel, "keep" | "reset")
                    && [*reward, *memory].into_iter().all(|s| s == "-" || id_ok(s)) =>
            {
                current = Some(Definition {
                    id: (*id).into(),
                    key: format!("adv-{id}"),
                    owner: (*owner).into(),
                    illustration: (*reward != "-").then(|| (*reward).into()),
                    memory: (*memory != "-").then(|| (*memory).into()),
                    keep_progress: *cancel == "keep",
                    steps: Vec::new(),
                });
            }
            ["step", id, kind, scene, place, target, items]
                if [*id, *scene, *place].into_iter().all(id_ok)
                    && (*target == "-" || id_ok(target)) =>
            {
                let adventure = current.as_mut().ok_or_else(error)?;
                let kind = StepKind::parse(kind).ok_or_else(error)?;
                let mut requirements = Vec::new();
                if *items != "-" {
                    for item in items.split(',') {
                        let (item, quantity) = item.split_once(':').ok_or_else(error)?;
                        let quantity = quantity
                            .parse::<u16>()
                            .ok()
                            .filter(|&n| (1..=99).contains(&n))
                            .ok_or_else(error)?;
                        if !id_ok(item) || requirements.iter().any(|r: &Requirement| r.id == item) {
                            return Err(error());
                        }
                        requirements.push(Requirement {
                            id: item.into(),
                            key: format!("{}-item-{item}", adventure.key),
                            quantity,
                        });
                    }
                }
                let valid = match kind {
                    StepKind::Visit => *target == "-" && requirements.is_empty(),
                    StepKind::With | StepKind::Observe => *target != "-" && requirements.is_empty(),
                    StepKind::Collect | StepKind::Pack => *target != "-" && requirements.len() == 1,
                    StepKind::Share | StepKind::Sort | StepKind::Deliver => {
                        *target != "-" && !requirements.is_empty()
                    }
                };
                if !valid || adventure.steps.iter().any(|s| s.id == *id) {
                    return Err(error());
                }
                adventure.steps.push(AdventureStep {
                    id: (*id).into(),
                    key: format!("{}-step-{id}", adventure.key),
                    kind,
                    scene: (*scene).into(),
                    place: (*place).into(),
                    target: (*target).into(),
                    items: requirements,
                });
            }
            ["end"] => {
                let adventure = current
                    .take()
                    .filter(|a| !a.steps.is_empty())
                    .ok_or_else(error)?;
                if result
                    .iter()
                    .any(|a: &Definition| a.id == adventure.id || a.owner == adventure.owner)
                {
                    return Err(error());
                }
                result.push(adventure);
            }
            _ => return Err(error()),
        }
    }
    if current.is_some() {
        return Err("adventures: missing end".into());
    }
    Ok(result)
}

pub fn validate(data: &GameData) -> Result<(), String> {
    let town = &data.scenes[data.scene_index("town").ok_or("missing town")?];
    for adventure in &data.adventures {
        let error = |where_: &str| format!("adventure {}: invalid {where_}", adventure.id);
        if !data
            .npcs
            .iter()
            .any(|npc| npc.id == adventure.owner && npc.scene.is_some())
        {
            return Err(error("owner"));
        }
        if adventure.memory.as_deref().is_some_and(|memory| {
            !crate::activities::friends::has_memory_activity(memory)
                || !crate::activities::friends::FRIENDS.contains(&adventure.owner.as_str())
        }) {
            return Err(error("memory"));
        }
        let mut available = std::collections::BTreeMap::new();
        for (index, step) in adventure.steps.iter().enumerate() {
            let Some(scene) = data.scene_index(&step.scene) else {
                return Err(error(&step.id));
            };
            if !town.places.iter().any(|place| place.name == step.place) {
                return Err(error(&step.id));
            }
            match step.kind {
                StepKind::Visit => (),
                StepKind::With
                    if step.scene == "town"
                        && crate::activities::friends::FRIENDS.contains(&step.target.as_str()) =>
                {
                    ()
                }
                StepKind::With => return Err(error(&step.id)),
                _ => {
                    let interaction = match step.kind {
                        StepKind::Collect => Interaction::AdventureCollect,
                        StepKind::Pack => Interaction::AdventurePack,
                        StepKind::Sort => Interaction::AdventureSort,
                        StepKind::Deliver => Interaction::AdventureDeliver,
                        StepKind::Observe => Interaction::AdventureObserve,
                        _ => Interaction::AdventureShare,
                    };
                    if !data.scenes[scene].props.iter().any(|p| {
                        data.props[p.kind].id == step.target
                            && data.props[p.kind].interact == interaction
                    }) {
                        return Err(error(&step.id));
                    }
                    if step.kind == StepKind::Observe {
                        if discovery::butterfly(&step.target).is_none() {
                            return Err(error(&step.id));
                        }
                    } else if matches!(step.kind, StepKind::Collect | StepKind::Pack) {
                        let item = &step.items[0];
                        let valid = if step.kind == StepKind::Collect {
                            data.recipes.ingredient(&item.id).is_some()
                        } else {
                            data.recipes.recipe(&item.id).is_some()
                        };
                        if !valid || available.insert(&item.id, item.quantity).is_some() {
                            return Err(error(&step.id));
                        }
                    } else if (step.kind != StepKind::Sort && index + 1 != adventure.steps.len())
                        || (step.kind == StepKind::Sort && (step.items.len() < 2 || step.items.len() > 6 || index + 1 == adventure.steps.len()))
                        || step.items.iter().any(|item| {
                            available.get(&item.id).copied().unwrap_or(0) != item.quantity
                        })
                    {
                        return Err(error(&step.id));
                    }
                }
            }
        }
    }
    Ok(())
}

pub(crate) enum RequestAction<'a> {
    UseProp(&'a str),
    DeliverMeal(usize),
}

impl Game {
    /// Legacy single-step requests run through the same world action boundaries.
    pub(crate) fn matches_request(&self, action: RequestAction<'_>) -> bool {
        let Some(owner) = self.request_owner else {
            return false;
        };
        let npc = &self.data.npcs[owner];
        match action {
            RequestAction::UseProp(kind) => {
                npc.scene.as_deref() == Some(self.scene_name())
                    && npc.request.as_deref() == Some(kind)
            }
            RequestAction::DeliverMeal(index) => {
                self.npcs[index].def == owner
                    && npc.request.as_deref() == Some("dish")
                    && self
                        .player
                        .carrying
                        .as_ref()
                        .is_some_and(cooking::Dish::is_prepared_food)
            }
        }
    }

    fn active_adventure(&self) -> Option<usize> {
        self.data
            .adventures
            .iter()
            .position(|a| self.progress.value(&a.key) == ACTIVE)
    }

    fn next_step(&self, a: &Definition) -> Option<usize> {
        a.steps.iter().position(|s| {
            let completed = self.progress.value(&s.key) == 1;
            let stocked = !matches!(s.kind, StepKind::Collect | StepKind::Pack)
                || s.items
                    .iter()
                    .all(|item| self.progress.value(&item.key) >= item.quantity);
            !completed || !stocked
        })
    }

    fn companion_is(&self, id: &str) -> bool {
        self.following_friend()
            .is_some_and(|npc| self.data.npcs[self.npcs[npc].def].id == id)
    }

    fn guide_step(&self, a: &Definition) -> Option<(usize, bool)> {
        let next = self.next_step(a)?;
        let rejoin = a.steps[..next]
            .iter()
            .enumerate()
            .find(|(_, step)| step.kind == StepKind::With && !self.companion_is(&step.target));
        Some(rejoin.map_or((next, false), |(index, _)| (index, true)))
    }

    fn at_adventure_place(&self, step: &AdventureStep) -> bool {
        if self.scene_name() != step.scene {
            return false;
        }
        if step.scene != "town" {
            return true;
        }
        self.data.scenes[self.scene.index]
            .places
            .iter()
            .find(|p| p.name == step.place)
            .is_some_and(|p| {
                self.player.mover.pos.dist(Vec2::tile_center(p.tx, p.ty)) <= LANDMARK_RADIUS
            })
    }

    pub(crate) fn update_adventures(&mut self) {
        if self.transition.active() {
            return;
        }
        let Some(index) = self.active_adventure() else {
            return;
        };
        let a = &self.data.adventures[index];
        let Some(i) = self.next_step(a) else { return };
        let step = &a.steps[i];
        let complete = match step.kind {
            StepKind::Visit => self.at_adventure_place(step),
            StepKind::With => self.scene_name() == step.scene && self.companion_is(&step.target),
            _ => false,
        };
        if complete {
            self.complete_adventure_step(index, i);
        }
    }

    fn complete_adventure_step(&mut self, index: usize, i: usize) {
        let a = &self.data.adventures[index];
        self.progress.set_value(&a.steps[i].key, 1);
        if i + 1 == a.steps.len() {
            self.progress.set_value(&a.key, DONE);
            if let Some(reward) = &a.illustration {
                self.progress.grant(
                    RewardKind::Illustration,
                    reward,
                    &self.data.rewards,
                    &mut self.events,
                );
            }
            let memory = a.memory.clone();
            let owner = a.owner.clone();
            emit!(self.events, "adventure complete {}", a.id);
            if let Some(memory) = memory {
                self.record_shared_memory(&owner, &memory);
            }
        } else {
            emit!(self.events, "adventure changed");
        }
        self.mark_dirty();
    }

    fn matching_step_at_prop(&self, prop: usize, kind: StepKind) -> Option<(usize, usize)> {
        let index = self.active_adventure()?;
        let a = &self.data.adventures[index];
        let i = self.next_step(a)?;
        let step = &a.steps[i];
        let placed = self.scene.props.get(prop)?;
        (step.kind == kind
            && step.scene == self.scene_name()
            && self.data.props[placed.kind].id == step.target
            && self.in_range(Target::Prop(prop)))
        .then_some((index, i))
    }

    pub(crate) fn use_adventure_prop(&mut self, prop: usize, kind: StepKind) {
        // A child may arrive at the source on the same tick as the location step.
        self.update_adventures();
        let Some((index, step_index)) = self.matching_step_at_prop(prop, kind) else {
            let target = &self.data.props[self.scene.props[prop].kind].id;
            if kind == StepKind::Observe {
                if let Some(entry) = discovery::butterfly(target) {
                    let known = u8::from(self.knows_butterfly(entry));
                    emit!(self.events, "open trail_preview {} {known}", entry.id);
                }
                return;
            }
            let status = self
                .data
                .adventures
                .iter()
                .find(|adventure| {
                    adventure
                        .steps
                        .iter()
                        .any(|step| step.target == *target && step.scene == self.scene_name())
                })
                .map(|adventure| (self.progress.value(&adventure.key), adventure.id.as_str()));
            let hint = match status.map(|(status, _)| status) {
                Some(DONE) => "complete",
                Some(ACTIVE) => "inactive",
                _ => "invitation",
            };
            let id = status.map_or("-", |(_, id)| id);
            emit!(self.events, "adventure hint {} {} {}", hint, target, id);
            return;
        };
        let a = &self.data.adventures[index];
        let step = &a.steps[step_index];
        if kind == StepKind::Observe {
            if let Some(entry) = discovery::butterfly(&step.target) {
                emit!(self.events, "open trail_match {} {} {}", a.id, prop, entry.id);
            }
            return;
        }
        if matches!(kind, StepKind::Share | StepKind::Sort | StepKind::Deliver) {
            emit!(self.events, "open adventure_{} {} {}", kind.id(), a.id, prop);
            return;
        }
        let item = &step.items[0];
        if kind == StepKind::Pack {
            let Some(dish) = self.player.carrying.as_ref() else {
                emit!(self.events, "adventure hint missing_meal {}", step.target);
                return;
            };
            let recipe = cooking::recognise(&self.data.recipes, dish)
                .map(|r| self.data.recipes.recipes[r].id.as_str());
            if recipe != Some(&item.id) {
                emit!(self.events, "adventure hint wrong_meal {}", step.target);
                return;
            }
            self.player.carrying = None;
            emit!(self.events, "carry empty");
        }
        let count = self
            .progress
            .value(&item.key)
            .saturating_add(1)
            .min(item.quantity);
        self.progress.set_value(&item.key, count);
        if kind == StepKind::Collect && matches!(item.id.as_str(), "carrot" | "tomato" | "cabbage") {
            self.progress.bump("harvest_veg", &self.data.rewards, &mut self.events);
        }
        emit!(self.events, "sfx collect");
        emit!(
            self.events,
            "adventure counted {} {} {} {} {}",
            a.id,
            step.id,
            count,
            item.quantity,
            step.target
        );
        if count == item.quantity {
            self.complete_adventure_step(index, step_index);
        } else {
            self.mark_dirty();
        }
    }

    // Deal the collected produce in rounds so each choice is a fresh picture match.
    fn sort_item<'a>(&self, step: &'a AdventureStep) -> Option<&'a str> {
        let mut remaining = self.progress.value(&Self::sort_key(step));
        let rounds = step.items.iter().map(|item| item.quantity).max()?;
        for round in 0..rounds {
            for item in step.items.iter().filter(|item| item.quantity > round) {
                if remaining == 0 {
                    return Some(item.id.as_str());
                }
                remaining -= 1;
            }
        }
        None
    }

    fn sort_key(step: &AdventureStep) -> String {
        format!("{}-sorted", step.key)
    }

    fn sort_adventure(&mut self, id: &str, prop: usize, choice: &str) -> Result<(), &'static str> {
        let (index, i) = self.matching_step_at_prop(prop, StepKind::Sort).ok_or("unavailable")?;
        let a = &self.data.adventures[index];
        if a.id != id {
            return Err("unavailable");
        }
        let step = &a.steps[i];
        let Some(item) = self.sort_item(step) else {
            return Err("unavailable");
        };
        if item != choice {
            return Err("sort_again");
        }
        let key = Self::sort_key(step);
        let count = self.progress.value(&key) + 1;
        self.progress.set_value(&key, count);
        emit!(self.events, "sfx collect");
        if count == step.items.iter().map(|item| item.quantity).sum::<u16>() {
            self.complete_adventure_step(index, i);
        } else {
            self.mark_dirty();
        }
        Ok(())
    }

    fn deliver_adventure(&mut self, id: &str, prop: usize) -> Result<(), &'static str> {
        let (index, i) = self.matching_step_at_prop(prop, StepKind::Deliver).ok_or("unavailable")?;
        let a = &self.data.adventures[index];
        if a.id != id {
            return Err("unavailable");
        }
        let step = &a.steps[i];
        if step.items.iter().any(|item| self.progress.value(&item.key) < item.quantity) {
            return Err("supplies");
        }
        for item in &step.items {
            self.progress.set_value(&item.key, self.progress.value(&item.key) - item.quantity);
        }
        self.progress.bump("produce_given", &self.data.rewards, &mut self.events);
        self.player.pose(Anim::Happy, 1.8);
        emit!(self.events, "sfx cheer");
        self.complete_adventure_step(index, i);
        Ok(())
    }

    fn observe_adventure(&mut self, id: &str, prop: usize, answer: &str) -> Result<(), &'static str> {
        let (index, i) = self.matching_step_at_prop(prop, StepKind::Observe).ok_or("unavailable")?;
        let adventure = &self.data.adventures[index];
        if adventure.id != id {
            return Err("unavailable");
        }
        let entry = discovery::butterfly(&adventure.steps[i].target).ok_or("unavailable")?;
        let (pattern, colour) = answer.split_once(':').ok_or("observe_again")?;
        if pattern != entry.pattern || colour != entry.colour {
            return Err("observe_again");
        }
        self.record_butterfly(entry);
        emit!(self.events, "sfx collect");
        self.complete_adventure_step(index, i);
        Ok(())
    }

    fn share_adventure(&mut self, id: &str, prop: usize) -> Result<(), &'static str> {
        let Some((index, i)) = self.matching_step_at_prop(prop, StepKind::Share) else {
            return Err("unavailable");
        };
        let a = &self.data.adventures[index];
        if a.id != id {
            return Err("unavailable");
        }
        if a.steps[..i]
            .iter()
            .any(|s| s.kind == StepKind::With && !self.companion_is(&s.target))
        {
            return Err("companion");
        }
        let step = &a.steps[i];
        if step
            .items
            .iter()
            .any(|item| self.progress.value(&item.key) < item.quantity)
        {
            return Err("supplies");
        }
        for item in &step.items {
            self.progress
                .set_value(&item.key, self.progress.value(&item.key) - item.quantity);
        }
        self.player.pose(Anim::Sit, 2.3);
        if let Some(friend) = self.following_friend() {
            self.npcs[friend].react(Anim::Sit, 2.3);
        }
        emit!(self.events, "sfx cheer");
        self.complete_adventure_step(index, i);
        Ok(())
    }

    fn go_to_adventure_step(&mut self, index: usize) -> bool {
        let a = &self.data.adventures[index];
        let Some((i, _)) = self.guide_step(a) else {
            return false;
        };
        let step = &a.steps[i];
        if self.scene_name() == step.scene {
            if step.kind == StepKind::With {
                if let Some(npc) = self.npcs.iter().position(|n| {
                    n.scene == Some(self.scene.index) && self.data.npcs[n.def].id == step.target
                }) {
                    self.go_to_target(Target::Npc(npc));
                    return true;
                }
            } else if step.kind != StepKind::Visit {
                let cook = step.kind == StepKind::Pack && self.player.carrying.is_none();
                if let Some(prop) = self.scene.props.iter().position(|prop| {
                    let kind = &self.data.props[prop.kind];
                    if cook {
                        kind.interact == Interaction::Cook
                    } else {
                        kind.id == step.target
                    }
                }) {
                    self.go_to_target(Target::Prop(prop));
                    return true;
                }
            } else if step.scene != "town" {
                return false;
            }
        } else if self.scene_name() == "town" && step.scene != "town" {
            if let Some(door) = self.scene.props.iter().position(|prop|
                matches!(&self.data.props[prop.kind].interact, Interaction::Enter(scene) if scene == &step.scene)) {
                self.go_to_target(Target::Prop(door));
                return true;
            }
        }
        let place = step.place.clone();
        self.goto_place(&place)
    }

    pub(crate) fn describe_adventure(&self, index: usize, out: &mut String) {
        let a = &self.data.adventures[index];
        let status = match self.progress.value(&a.key) {
            ACTIVE => "active",
            PAUSED => "paused",
            DONE => "done",
            _ => "optional",
        };
        let _ = writeln!(
            out,
            "adventure {} {} {} {}",
            a.id,
            status,
            a.owner,
            a.illustration.as_deref().unwrap_or("-")
        );
        if status != "done" {
            let _ = writeln!(out, "hands {}", u8::from(self.player.carrying.is_some()));
            if let Some((i, rejoin)) = self.guide_step(a) {
                let step = &a.steps[i];
                let _ = writeln!(
                    out,
                    "step {} {} {} {} {} {}",
                    step.id,
                    step.scene,
                    step.place,
                    step.target,
                    u8::from(rejoin),
                    step.kind.id()
                );
                if step.kind == StepKind::Sort {
                    if let Some(item) = self.sort_item(step) {
                        let count = self.progress.value(&Self::sort_key(step));
                        let total = step.items.iter().map(|item| item.quantity).sum::<u16>();
                        let _ = writeln!(out, "sorting {item} {count} {total}");
                    }
                }
            }
        }
        for step in &a.steps {
            if matches!(step.kind, StepKind::Collect | StepKind::Pack) {
                for item in &step.items {
                    let count = self.progress.value(&item.key).min(item.quantity);
                    let art = if step.kind == StepKind::Pack {
                        "recipe"
                    } else {
                        "ingredient"
                    };
                    let _ = writeln!(out, "item {} {} {} {}", item.id, count, item.quantity, art);
                }
            }
        }
    }

    pub(crate) fn adventure_command(&mut self, op: &str, id: &str, arg: &str, out: &mut String) {
        if op == "active" {
            if let Some(index) = self.active_adventure() {
                self.describe_adventure(index, out);
            }
            return;
        }
        if op == "offer" {
            for a in self.data.adventures.iter().filter(|a| a.owner == id) {
                let _ = writeln!(out, "offer {}", a.id);
            }
            return;
        }
        let Some(index) = self.data.adventures.iter().position(|a| a.id == id) else {
            out.push_str("err adventure\n");
            return;
        };
        let a = &self.data.adventures[index];
        let status = self.progress.value(&a.key);
        match op {
            "state" => {
                self.describe_adventure(index, out);
                return;
            }
            "start" if status == DONE || status == ACTIVE => (),
            "start"
                if self.active_adventure().is_none()
                    && self.talking_to.is_some_and(|n| {
                        self.data.npcs[self.npcs[n].def].id == a.owner
                            && self.in_range(Target::Npc(n))
                    }) =>
            {
                self.progress.set_value(&a.key, ACTIVE);
                self.mark_dirty();
                emit!(self.events, "adventure changed");
            }
            "pause" if status == ACTIVE => {
                self.progress
                    .set_value(&a.key, if a.keep_progress { PAUSED } else { 0 });
                if !a.keep_progress {
                    for step in &a.steps {
                        self.progress.set_value(&step.key, 0);
                        if step.kind == StepKind::Sort {
                            self.progress.set_value(&Self::sort_key(step), 0);
                        }
                        for item in &step.items {
                            self.progress.set_value(&item.key, 0);
                        }
                    }
                }
                self.mark_dirty();
                emit!(self.events, "adventure changed");
            }
            "guide" if status == ACTIVE => {
                out.push_str(if self.go_to_adventure_step(index) {
                    "ok\n"
                } else {
                    "err here\n"
                });
                return;
            }
            "share" | "sort" | "deliver" | "observe" => {
                let (prop, choice) = arg.split_once(':').unwrap_or((arg, ""));
                let result = prop.parse().map_err(|_| "unavailable").and_then(|prop| match op {
                    "sort" => self.sort_adventure(id, prop, choice),
                    "deliver" => self.deliver_adventure(id, prop),
                    "observe" => self.observe_adventure(id, prop, choice),
                    _ => self.share_adventure(id, prop),
                });
                if let Err(reason) = result {
                    let _ = writeln!(out, "err {reason}");
                    return;
                }
            }
            _ => {
                out.push_str("err unavailable\n");
                return;
            }
        }
        out.push_str("ok\n");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::character::movement::Dir;
    use crate::core::game_state::test_game;

    fn command(game: &mut Game, input: &str) -> String {
        let mut out = String::new();
        game.command(input, &mut out);
        out
    }

    fn advance(game: &mut Game, seconds: u32) {
        for _ in 0..seconds * 60 {
            game.frame(1000.0 / 60.0);
        }
    }

    fn prop(game: &Game, kind: &str) -> usize {
        game.scene
            .props
            .iter()
            .position(|p| game.data.props[p.kind].id == kind)
            .unwrap()
    }

    fn talk(game: &mut Game, id: &str) -> usize {
        let i = game
            .npcs
            .iter()
            .position(|n| game.data.npcs[n.def].id == id)
            .unwrap();
        let near = game.npcs[i].mover.pos + Vec2::new(0.0, 34.0);
        game.player.mover.teleport(near);
        game.go_to_target(Target::Npc(i));
        assert_eq!(game.talking_to, Some(i));
        i
    }

    fn end(game: &mut Game, npc: usize) {
        command(game, &format!("dialogue end {npc} -"));
    }

    fn cook(game: &mut Game, ingredients: &[&str], recipe: &str) {
        let counter = prop(game, "counter");
        game.go_to_target(Target::Prop(counter));
        advance(game, 8);
        assert!(game.in_range(Target::Prop(counter)));
        command(game, "cook container board");
        for ingredient in ingredients {
            assert!(!command(game, &format!("cook add {ingredient}")).starts_with("err"));
        }
        command(game, "cook step cut");
        assert_eq!(command(game, "cook plate"), format!("plated {recipe}\n"));
    }

    #[test]
    fn trail_observations_survive_reload_and_leave_butterflies_in_place() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(29, 12), Dir::Right);
        let sophie = talk(&mut game, "sophie");
        assert_eq!(command(&mut game, "adventure start butterfly_trail"), "ok\n");
        end(&mut game, sophie);
        assert_eq!(command(&mut game, "adventure guide butterfly_trail"), "ok\n");
        advance(&mut game, 25);
        assert!(command(&mut game, "adventure active").contains("step orange"));
        let orange = prop(&game, "trail_orange");
        let blue = prop(&game, "trail_blue");
        let yellow = prop(&game, "trail_yellow");
        let observe = |game: &mut Game, i, answer| {
            command(game, &format!("adventure observe butterfly_trail {i}:{answer}"))
        };
        assert_eq!(observe(&mut game, blue, "spots:blue"), "err unavailable\n");
        game.tap(game.scene.props[orange].anchor - Vec2::new(0.0, 28.0));
        advance(&mut game, 8);
        assert!(game.events.as_str().contains("open trail_match butterfly_trail"));
        assert_eq!(observe(&mut game, orange, "spots:orange"), "err observe_again\n");
        assert_eq!(observe(&mut game, orange, "bands:blue"), "err observe_again\n");
        assert_eq!(observe(&mut game, orange, "bands:orange"), "ok\n");
        assert!(game.scene.props[orange].visible);
        let leaf = prop(&game, "trail_leaf");
        game.go_to_target(Target::Prop(leaf));
        advance(&mut game, 8);
        assert!(game.events.as_str().contains("open trail leaf"));
        assert_eq!(command(&mut game, &format!("trail leaf {leaf}")), "ok\n");

        let mut save = String::new();
        game.export_save(&mut save);
        game = test_game();
        game.import_save(&save).unwrap();
        game.enter_scene(town, Vec2::tile_center(29, 25), Dir::Right);
        assert!(!game.scene.props[leaf].visible);
        assert!(command(&mut game, "trail album").contains("butterfly orange 1 bands orange"));
        for (i, answer) in [(blue, "spots:blue"), (yellow, "edges:yellow")] {
            assert_eq!(command(&mut game, "adventure guide butterfly_trail"), "ok\n");
            advance(&mut game, 15);
            assert_eq!(observe(&mut game, i, answer), "ok\n");
            assert!(game.scene.props[i].visible);
        }
        assert!(command(&mut game, "adventure state butterfly_trail").contains("butterfly_trail done"));
        assert_eq!(observe(&mut game, yellow, "edges:yellow"), "err unavailable\n");
        assert_eq!(command(&mut game, "trail album"),
            "butterfly orange 1 bands orange\nbutterfly blue 1 spots blue\nbutterfly yellow 1 edges yellow\nleaf 1\n");
    }

    #[test]
    fn market_order_saves_partial_sort_and_delivers_once() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        let market = game.data.scene_index("market").unwrap();
        game.enter_scene(town, Vec2::tile_center(5, 14), Dir::Up);
        game.go_to_target(Target::Prop(prop(&game, "house_market")));
        advance(&mut game, 4);
        assert_eq!(game.scene_name(), "market");

        let clara = talk(&mut game, "clara");
        assert_eq!(command(&mut game, "adventure start market_morning"), "ok\n");
        end(&mut game, clara);
        assert_eq!(command(&mut game, "adventure guide market_morning"), "ok\n");
        advance(&mut game, 25);
        assert_eq!(game.scene_name(), "town");
        assert!(command(&mut game, "adventure active").contains("step apples"));

        for (target, item, quantity) in [
            ("market_apples", "apple", 2),
            ("market_carrots", "carrot", 3),
            ("market_tomatoes", "tomato", 1),
        ] {
            let source = prop(&game, target);
            for count in 1..=quantity {
                game.go_to_target(Target::Prop(source));
                advance(&mut game, 7);
                assert!(command(&mut game, "adventure active")
                    .contains(&format!("item {item} {count} {quantity}")));
            }
            game.go_to_target(Target::Prop(source));
        }
        assert_eq!(command(&mut game, "adventure guide market_morning"), "ok\n");
        advance(&mut game, 25);
        assert_eq!(game.scene_name(), "market");
        let sorting = prop(&game, "market_sort");
        let delivery = prop(&game, "market_delivery");
        let sort = |game: &mut Game, item: &str| {
            command(game, &format!("adventure sort market_morning {sorting}:{item}"))
        };
        let deliver = |game: &mut Game| {
            command(game, &format!("adventure deliver market_morning {delivery}"))
        };
        assert_eq!(sort(&mut game, "apple"), "err unavailable\n");
        assert_eq!(deliver(&mut game), "err unavailable\n");
        assert_eq!(command(&mut game, "adventure guide market_morning"), "ok\n");
        advance(&mut game, 8);
        assert!(game.events.as_str().contains("open adventure_sort market_morning"));
        assert_eq!(sort(&mut game, "carrot"), "err sort_again\n");
        assert!(command(&mut game, "adventure active").contains("sorting apple 0 6"));
        assert_eq!(sort(&mut game, "apple"), "ok\n");

        let mut save = String::new();
        game.export_save(&mut save);
        game = test_game();
        game.import_save(&save).unwrap();
        game.enter_scene(market, game.interior_spawn(market), Dir::Up);
        assert!(command(&mut game, "adventure active").contains("sorting carrot 1 6"));
        game.go_to_target(Target::Prop(sorting));
        advance(&mut game, 8);
        for item in ["carrot", "tomato", "apple", "carrot", "carrot"] {
            assert_eq!(sort(&mut game, item), "ok\n");
        }
        assert_eq!(deliver(&mut game), "err unavailable\n");
        assert_eq!(command(&mut game, "adventure guide market_morning"), "ok\n");
        advance(&mut game, 8);
        assert!(game.events.as_str().contains("open adventure_deliver market_morning"));
        assert!(!game.progress.has(RewardKind::Clothing, "berry_scarf"));
        assert_eq!(deliver(&mut game), "ok\n");
        assert!(game.progress.has(RewardKind::Clothing, "berry_scarf"));
        assert_eq!(deliver(&mut game), "err unavailable\n");
        assert!(command(&mut game, "adventure state market_morning").contains("market_morning done"));
        assert_eq!(game.progress.value("basket_carrot"), 0);
        assert!(game.player.carrying.is_none());
    }

    #[test]
    fn picnic_crosses_real_locations_and_resumes_without_duplicating_food_or_rewards() {
        let mut game = test_game();
        let town = game.data.scene_index("town").unwrap();
        game.enter_scene(town, Vec2::tile_center(10, 24), Dir::Right);
        assert_eq!(
            command(&mut game, "adventure start picnic"),
            "err unavailable\n"
        );
        let amelia = talk(&mut game, "amelia");
        assert_eq!(command(&mut game, "adventure start picnic"), "ok\n");
        end(&mut game, amelia);

        assert_eq!(command(&mut game, "adventure guide picnic"), "ok\n");
        advance(&mut game, 10);
        let fruit = prop(&game, "picnic_fruit");
        game.go_to_target(Target::Prop(fruit));
        advance(&mut game, 5);
        assert!(game.in_range(Target::Prop(fruit)));
        assert!(command(&mut game, "adventure active").contains("item strawberry 1 2 ingredient"));
        command(&mut game, "adventure pause picnic");
        assert!(command(&mut game, "adventure active").is_empty());
        game.go_to_target(Target::Prop(fruit));
        assert!(
            command(&mut game, "adventure state picnic").contains("item strawberry 1 2 ingredient")
        );

        let mut save = String::new();
        game.export_save(&mut save);
        game = test_game();
        game.import_save(&save).unwrap();
        game.enter_scene(town, Vec2::tile_center(10, 24), Dir::Right);
        assert!(command(&mut game, "adventure state picnic").contains("adventure picnic paused"));
        let amelia = talk(&mut game, "amelia");
        assert_eq!(command(&mut game, "adventure start picnic"), "ok\n");
        end(&mut game, amelia);
        game.go_to_target(Target::Prop(fruit));
        advance(&mut game, 10);
        let state = command(&mut game, "adventure active");
        assert!(
            state.contains("step bakery bakery") && state.contains("item strawberry 2 2"),
            "{state}"
        );
        game.go_to_target(Target::Prop(fruit));
        assert!(command(&mut game, "adventure active").contains("item strawberry 2 2"));

        assert_eq!(command(&mut game, "adventure guide picnic"), "ok\n");
        advance(&mut game, 22);
        assert_eq!(game.scene_name(), "bakery");
        let basket = prop(&game, "picnic_pack");
        game.go_to_target(Target::Prop(basket));
        advance(&mut game, 8);
        assert!(game.events.as_str().contains("adventure hint missing_meal"));
        cook(
            &mut game,
            &["bread", "lettuce", "tomato", "cucumber"],
            "veggie_sandwich",
        );
        game.go_to_target(Target::Prop(basket));
        advance(&mut game, 8);
        assert!(game.player.carrying.is_some());
        assert!(command(&mut game, "adventure active").contains("item fruit_sandwich 0 2"));
        let table = prop(&game, "cafe_table");
        game.go_to_target(Target::Prop(table));
        advance(&mut game, 8);
        assert!(game.player.carrying.is_none());

        for n in 1..=2 {
            cook(
                &mut game,
                &["bread", "strawberry", "banana"],
                "fruit_sandwich",
            );
            game.go_to_target(Target::Prop(basket));
            advance(&mut game, 8);
            assert!(game.in_range(Target::Prop(basket)));
            assert!(game.player.carrying.is_none());
            assert!(command(&mut game, "adventure active")
                .contains(&format!("item fruit_sandwich {n} 2")));
        }
        assert!(command(&mut game, "adventure active").contains("step companion"));
        assert_eq!(command(&mut game, "adventure guide picnic"), "ok\n");
        advance(&mut game, 25);
        assert_eq!(game.scene_name(), "town");
        let amelia = talk(&mut game, "amelia");
        assert_eq!(command(&mut game, "friends invite"), "ok\n");
        end(&mut game, amelia);
        advance(&mut game, 1);
        assert!(command(&mut game, "adventure active").contains("step pond"));
        assert_eq!(command(&mut game, "adventure guide picnic"), "ok\n");
        advance(&mut game, 24);
        let blanket = prop(&game, "pond_picnic");
        game.go_to_target(Target::Prop(blanket));
        advance(&mut game, 5);
        assert!(game.in_range(Target::Prop(blanket)));
        assert_eq!(command(&mut game, "friends dismiss"), "ok\n");
        assert_eq!(
            command(&mut game, &format!("adventure share picnic {blanket}")),
            "err companion\n"
        );

        game.export_save(&mut save);
        game = test_game();
        game.import_save(&save).unwrap();
        game.enter_scene(town, Vec2::tile_center(10, 24), Dir::Right);
        let resumed = command(&mut game, "adventure active");
        assert!(resumed.contains("step companion town playground amelia 1 with"));
        assert!(resumed.contains("item fruit_sandwich 2 2"));
        let amelia = talk(&mut game, "amelia");
        command(&mut game, "friends invite");
        end(&mut game, amelia);
        assert!(
            command(&mut game, &format!("adventure share picnic {blanket}")).starts_with("err")
        );
        game.go_to_target(Target::Prop(blanket));
        advance(&mut game, 24);
        assert_eq!(
            command(&mut game, &format!("adventure share picnic {blanket}")),
            "ok\n"
        );
        assert!(command(&mut game, "adventure state picnic").contains("adventure picnic done"));
        assert_eq!(
            command(&mut game, "friends memories"),
            "memory amelia picnic\n"
        );
        assert!(game
            .progress
            .has(RewardKind::Illustration, "picnic_friends"));
        assert_eq!(
            command(&mut game, &format!("adventure share picnic {blanket}")),
            "err unavailable\n"
        );
        command(&mut game, "adventure start picnic");
        assert!(command(&mut game, "adventure active").is_empty());
        assert_eq!(game.progress.value("adv-picnic-item-strawberry"), 0);
        assert_eq!(game.progress.value("adv-picnic-item-fruit_sandwich"), 0);
    }
}
