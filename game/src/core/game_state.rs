//! The whole game state and scene management.

use crate::activities::cooking::{Container, Dish, Kitchen};
use crate::activities::farming::{self, Farm};
use crate::activities::interactions::Interaction;
use crate::activities::puzzles::PuzzleSession;
use crate::activities::serving::Cafe;
use crate::character::movement::Dir;
use crate::character::player::{Player, Target};
use crate::character::wardrobe::{Outfit, Slot};
use crate::core::event_system::EventQueue;
use crate::core::math::{Vec2, TILE};
use crate::core::rng::Rng;
use crate::core::time_manager::TimeManager;
use crate::data::{DataKind, GameData};
use crate::education::difficulty::Level;
use crate::education::progression::{Progress, RewardKind};
use crate::emit;
use crate::npc::npc::Npc;
use crate::persistence::save::{self, SaveData, SaveError};
use crate::persistence::settings::{Quality, Settings};
use crate::rendering::animation::{Effects, MAX_EFFECTS};
use crate::rendering::sprites::{RenderEntry, HEADER_LEN};
use crate::world::camera::Camera;
use crate::world::map::SceneRuntime;
use crate::world::navigation::Navigator;

/// Input block layout (JS writes it every frame; see docs/ARCHITECTURE.md).
pub const INPUT_LEN: usize = 16;
pub const IN_MOVE_X: usize = 0;
pub const IN_MOVE_Y: usize = 1;
pub const IN_TAP: usize = 2;
pub const IN_TAP_X: usize = 3;
pub const IN_TAP_Y: usize = 4;
pub const IN_INTERACT: usize = 5;
pub const IN_UI: usize = 6;
pub const IN_VIEW_W: usize = 7;
pub const IN_VIEW_H: usize = 8;

/// Fade duration for scene changes (each half).
pub const FADE: f32 = 0.28;
pub const SLEEP_SECONDS: f32 = 5.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Fade {
    None,
    Sleeping,
    Out,
    In,
}

#[derive(Clone, Copy, Debug)]
pub struct Transition {
    pub fade: Fade,
    pub t: f32,
    pub scene: usize,
    pub pos: Vec2,
    pub dir: Dir,
    /// Event to announce at the darkest point (e.g. good night → good morning).
    pub sleep: bool,
}

impl Transition {
    pub fn active(&self) -> bool {
        self.fade != Fade::None
    }

    pub fn alpha(&self) -> f32 {
        match self.fade {
            Fade::None | Fade::Sleeping => 0.0,
            Fade::Out => (self.t / FADE).min(1.0),
            Fade::In => 1.0 - (self.t / FADE).min(1.0),
        }
    }
}

/// Interaction hint shown on the HUD button. Numbering is part of the render header ABI.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Hint {
    None = 0,
    Talk = 1,
    Use = 2,
    Door = 3,
    Collect = 4,
    Serve = 5,
}

pub struct Game {
    pub data: GameData,
    pub ready: bool,
    pub time: TimeManager,
    pub rng: Rng,
    pub events: EventQueue,
    pub settings: Settings,
    pub progress: Progress,
    pub outfit: Outfit,
    pub scene: SceneRuntime,
    pub nav: Navigator,
    pub camera: Camera,
    pub player: Player,
    pub npcs: Vec<Npc>,
    pub cafe: Cafe,
    pub kitchen: Kitchen,
    pub farm: Farm,
    pub farm_plot: Option<usize>,
    pub farm_yard: Option<usize>,
    pub fishing: Option<crate::activities::fishing::Fishing>,
    pub friends: crate::activities::friends::Friends,
    pub surfaces: std::collections::BTreeMap<(usize, usize), crate::activities::cooking::Dish>,
    pub puzzle: Option<PuzzleSession>,
    pub minigame: Option<crate::activities::minigames::MiniSession>,
    pub effects: Effects,
    pub transition: Transition,
    pub hint: (Hint, Option<Target>),
    /// Raw input block written by JS.
    pub input: [f32; INPUT_LEN],
    pub header: [f32; HEADER_LEN],
    pub entries: Vec<RenderEntry>,
    pub overlay: Vec<RenderEntry>,
    /// Progress or settings changed since the last save export.
    pub dirty: bool,
    /// Clinic pets cared for (bit per pet, reset by sleeping).
    pub healed: u8,
    pub(crate) gift: Option<crate::activities::gifting::Gift>,
    pub(crate) gift_serial: u32,
    pub talking_to: Option<usize>,
    /// Resident whose optional helping activity is selected.
    pub request_owner: Option<usize>,
    pub pending_goto: Option<Vec2>,
    /// Whether the player moved during the last simulation step.
    pub moved: bool,
}

impl Default for Game {
    fn default() -> Self {
        Game::new(1)
    }
}

impl Game {
    pub fn new(seed: u32) -> Game {
        Game {
            data: GameData::default(),
            ready: false,
            time: TimeManager::default(),
            rng: Rng::new(seed),
            events: EventQueue::default(),
            settings: Settings::default(),
            progress: Progress::default(),
            outfit: Outfit { items: [None; crate::character::wardrobe::SLOT_COUNT] },
            scene: SceneRuntime::empty(),
            nav: Navigator::default(),
            camera: Camera { view: Vec2::new(800.0, 600.0), ..Default::default() },
            player: Player::new(Vec2::ZERO),
            npcs: Vec::new(),
            cafe: Cafe::default(),
            kitchen: Kitchen::default(),
            farm: Farm::default(),
            farm_plot: None,
            farm_yard: None,
            fishing: None,
            friends: Default::default(),
            surfaces: Default::default(),
            puzzle: None,
            minigame: None,
            effects: Effects::default(),
            transition: Transition { fade: Fade::None, t: 0.0, scene: 0, pos: Vec2::ZERO, dir: Dir::Down, sleep: false },
            hint: (Hint::None, None),
            input: [0.0; INPUT_LEN],
            header: [0.0; HEADER_LEN],
            entries: Vec::with_capacity(512),
            overlay: Vec::with_capacity(MAX_EFFECTS + 16),
            dirty: false,
            healed: 0,
            talking_to: None,
            gift: None,
            gift_serial: 0,
            request_owner: None,
            pending_goto: None,
            moved: false,
        }
    }

    pub fn load_data(&mut self, kind: DataKind, text: &str) -> Result<(), String> {
        self.data.load(kind, text)
    }

    /// Called once every data file is loaded: validates and builds the starting world.
    pub fn finish_load(&mut self) -> Result<(), String> {
        self.data.validate()?;
        self.outfit = Outfit::defaults(&self.data.wardrobe);
        self.npcs.clear();
        for (i, def) in self.data.npcs.iter().enumerate() {
            let scene = def.scene.as_ref().and_then(|s| self.data.scene_index(s));
            self.npcs.push(Npc::new(i, scene, Vec2::tile_center(def.spot.0, def.spot.1)));
        }
        let bakery = self.data.scene_index("bakery").ok_or("no bakery")?;
        let bakery_rt = SceneRuntime::build(&self.data, bakery, |_| true, |_| false);
        self.cafe = Cafe::setup(&self.data, &bakery_rt);
        self.surfaces.clear();
        self.player.carrying = None;
        for (scene, def) in self.data.scenes.iter().enumerate() {
            for (index, prop) in def.props.iter().enumerate() {
                if self.data.props[prop.kind].interact == Interaction::Surface && !prop.variant.is_empty() {
                    let ingredient = self.data.recipes.ingredient(&prop.variant)
                        .ok_or_else(|| format!("unknown surface ingredient {}", prop.variant))?;
                    let mut dish = crate::activities::cooking::Dish::new(crate::activities::cooking::Container::Board);
                    dish.items.push(ingredient);
                    self.surfaces.insert((scene, index), dish);
                }
            }
        }
        self.ready = true;
        self.start_at_home();
        Ok(())
    }

    pub fn start_at_home(&mut self) {
        let home = self.data.scene_index("home").unwrap_or(0);
        let spawn = self.data.scenes[home].spawn.unwrap_or((self.data.scenes[home].w / 2, self.data.scenes[home].h / 2));
        self.enter_scene(home, Vec2::tile_center(spawn.0, spawn.1), Dir::Down);
    }

    pub fn scene_name(&self) -> &str {
        &self.data.scenes[self.scene.index].name
    }

    pub fn level(&self) -> Level {
        self.settings.difficulty
    }

    pub fn recipe_unlocked(&self, r: usize) -> bool {
        let rec = &self.data.recipes.recipes[r];
        rec.starts_unlocked || self.progress.has(RewardKind::Recipe, &rec.id)
    }

    pub(crate) fn build_scene(&self, index: usize) -> SceneRuntime {
        let progress = &self.progress;
        SceneRuntime::build(
            &self.data,
            index,
            |kind| !kind.starts_with("deco_") || progress.has(RewardKind::Decoration, kind),
            |item| progress.found.iter().any(|f| f == item),
        )
    }

    /// Switch scene immediately (the fade is handled by [`Game::begin_transition`]).
    pub fn enter_scene(&mut self, index: usize, pos: Vec2, dir: Dir) {
        let previous = self.scene_name();
        let destination = self.data.scenes[index].name.as_str();
        let keep_companion = matches!((previous, destination), ("town", "library") | ("library", "town"));
        self.gift = None;
        self.reset_friends(keep_companion);
        self.farm_plot = None;
        self.farm_yard = None;
        self.fishing = None;
        self.minigame = None;
        self.kitchen.clear();
        if let Some(i) = self.talking_to.take() {
            crate::npc::behaviour::end_interaction(&mut self.npcs[i], None);
        }
        self.scene = self.build_scene(index);
        self.apply_scene_states();
        self.player.mover.teleport(pos);
        self.player.mover.dir = dir;
        if keep_companion { self.place_companion_in_scene(); }
        self.player.target = None;
        self.player.cancel_pose();
        self.effects.clear();
        self.talking_to = None;
        let top = self.data.scenes[index].backdrop * TILE;
        self.camera.snap(pos, self.scene.bounds(), top);
        emit!(self.events, "scene {}", self.data.scenes[index].name);
        // Arriving in town after choosing a place on the map: walk there.
        if let Some(goal) = self.pending_goto.take() {
            if self.scene_name() == "town" {
                self.player.mover.clear_path();
                self.nav.find(&self.scene, pos, goal, &mut self.player.mover.path);
            }
        }
    }

    /// Prop states that depend on progress (happy clinic pets).
    pub(crate) fn apply_scene_states(&mut self) {
        let basket = self.data.prop_kind("pet_basket");
        let harvest = self.data.prop_kind("harvest_basket");
        let packed = self.progress.value("home_toys");
        let held = self.player.carrying.as_ref().map(|item| item.container);
        let toy = self.data.prop_kind("floor_toy");
        let toybox = self.data.prop_kind("toybox");
        let trail_leaf = self.data.prop_kind("trail_leaf");
        let contents = crate::activities::interactions::BASKET_CROPS.iter().enumerate()
            .fold(0u8, |bits, (i, (_, key))| {
                let count = self.progress.value(key).saturating_add(if i == 0 { self.farm.basket } else { 0 });
                bits | ((count.min(2) as u8) << (2*i))
            });
        let def = &self.data.scenes[self.scene.index];
        for (i, p) in self.scene.props.iter_mut().enumerate() {
            if Some(p.kind) == trail_leaf { p.visible = self.progress.value("trail-fallen-leaf") == 0; }
            if Some(p.kind) == toybox { p.state = packed as u8; }
            if Some(p.kind) == toy {
                if let Some((slot, &id)) = crate::activities::interactions::HOME_TOYS.iter()
                    .enumerate().find(|(_, id)| **id == def.props[i].variant) {
                    p.visible = packed & (1 << slot) == 0 && held != Some(crate::activities::cooking::Container::Toy(id));
                }
            }
            if Some(p.kind) == harvest { p.state = contents; }
            if self.data.props[p.kind].interact == Interaction::FarmPlot {
                p.state = self.farm.plot(&def.props[i].variant) as u8;
            }
            if Some(p.kind) == basket {
                let pet = &def.props[i].variant;
                if let Some(bit) = crate::activities::puzzles::pet_bit(pet) {
                    p.state = u8::from(self.healed & bit != 0);
                }
            }
        }
    }

    // Opening and closing use the same leaf artwork in opposite phase order.
    pub(crate) fn animate_door(&mut self, destination: usize, state: u8) {
        let name = &self.data.scenes[destination].name;
        if let Some(door) = self.scene.props.iter_mut().find(|p|
            matches!(&self.data.props[p.kind].interact, crate::activities::interactions::Interaction::Enter(id) if id == name)) {
            door.state = state;
            door.timer = FADE;
        }
    }

    pub fn begin_transition(&mut self, scene: usize, pos: Vec2, dir: Dir) {
        if self.transition.active() {
            return;
        }
        self.player.mover.clear_path();
        self.animate_door(scene, 3);
        self.transition = Transition { fade: Fade::Out, t: 0.0, scene, pos, dir, sleep: false };
    }

    /// Door tile in town for the building leading into `scene`.
    pub fn door_of(&self, scene: &str) -> Option<(i32, i32)> {
        let town = self.data.scene_index("town")?;
        self.data.scenes[town].props.iter().find_map(|p| {
            let k = &self.data.props[p.kind];
            match &k.interact {
                Interaction::Enter(s) if s == scene => Some((p.tx + k.fw / 2, p.ty + k.fh)),
                _ => None,
            }
        })
    }

    /// Spawn point just inside an interior (one tile above its doormat).
    pub fn interior_spawn(&self, scene: usize) -> Vec2 {
        let def = &self.data.scenes[scene];
        for y in 0..def.h {
            for x in 0..def.w {
                if def.ground_at(x, y) == crate::data::GROUND_DOORMAT {
                    return Vec2::tile_center(x, y - 1);
                }
            }
        }
        Vec2::tile_center(def.w / 2, def.h / 2)
    }

    /// Leave the current interior to the town, in front of its door.
    pub fn exit_to_town(&mut self) {
        let Some(town) = self.data.scene_index("town") else { return };
        let name = self.scene_name().to_string();
        let door = self.door_of(&name).unwrap_or((5, 7));
        self.begin_transition(town, Vec2::tile_center(door.0, door.1) + Vec2::new(0.0, TILE * 0.3), Dir::Down);
    }

    pub fn mark_dirty(&mut self) {
        self.dirty = true;
    }

    /// Effects budget follows the graphics quality setting.
    pub fn apply_quality(&mut self) {
        self.effects.budget = if self.settings.quality == Quality::Low { MAX_EFFECTS / 2 } else { MAX_EFFECTS };
    }

    pub fn export_save(&self, out: &mut String) {
        let outfit = Slot::ALL
            .iter()
            .map(|&s| (s.name().to_string(), self.outfit.id(&self.data.wardrobe, s).to_string()))
            .collect();
        let farm_surfaces = self.surfaces.iter().filter_map(|(&(scene, prop), dish)| {
            dish.farm_carrot().map(|basketed| (farming::surface_id(&self.data, scene, prop), basketed))
        }).collect();
        let data = SaveData {
            weather_tick: self.time.weather_tick,
            day_millionths: (self.time.day_phase * 1_000_000.0) as u32,
            outfit, progress: self.progress.clone(), settings: self.settings.clone(),
            farm: self.farm.clone(),
            loose_held: self.player.carrying.as_ref().and_then(|dish| match dish.container {
                Container::LooseProduce(crop) => Some(crop), _ => None,
            }),
            farm_held: self.player.carrying.as_ref().and_then(Dish::farm_carrot),
            farm_surfaces,
        };
        save::write(&data, out);
    }

    /// Load a save. On error nothing changes (JS then tries the backup, then defaults).
    pub fn import_save(&mut self, text: &str) -> Result<(), SaveError> {
        let d = save::read(text)?;
        self.gift = None;
        self.reset_friends(false);
        self.progress = d.progress;
        self.farm = d.farm;
        self.farm.plots.retain(|id, _| self.data.scenes.iter().any(|s| s.props.iter().any(|prop| {
            self.data.props[prop.kind].interact == Interaction::FarmPlot && prop.variant == *id
        })));
        self.farm_plot = None;
        self.farm_yard = None;
        self.fishing = None;
        self.minigame = None;
        self.kitchen.clear();
        self.restore_farm_surfaces(&d.farm_surfaces);
        if let Some(basketed) = d.farm_held {
            self.player.carrying = Some(Dish::new(Container::FarmCarrot(basketed)));
            emit!(self.events, "carry produce carrot - -");
        } else if let Some(crop) = d.loose_held {
            self.player.carrying = Some(Dish::new(Container::LooseProduce(crop)));
            emit!(self.events, "carry produce {} - -", crop);
        } else if self.player.carrying.as_ref().is_some_and(|dish| matches!(dish.container, Container::FarmCarrot(_) | Container::LooseProduce(_))) {
            self.player.carrying = None;
            emit!(self.events, "carry empty");
        }
        self.request_owner = self.data.npcs.iter().position(|n| n.request.is_some()
            && self.progress.value(&format!("help_{}", n.id)) == 1);
        self.time.day_phase = f64::from(d.day_millionths) / 1_000_000.0;
        self.time.weather_tick = d.weather_tick;
        self.settings = d.settings;
        if self.time.raining(self.settings.weather) {
            self.water_exposed_plots();
        }
        let mut outfit = Outfit::defaults(&self.data.wardrobe);
        for (slot, id) in &d.outfit {
            if let Some(slot) = Slot::parse(slot) {
                if id == "none" {
                    if slot.optional() {
                        outfit.items[slot as usize] = None;
                    }
                } else if let Some(i) = self.data.wardrobe.find(slot, id) {
                    outfit.items[slot as usize] = Some(i);
                }
            }
        }
        // Earlier releases recorded these successful deliveries in the adventures.
        let first_harvest = self.farm.adventure == crate::activities::farming::Adventure::Complete;
        let market_harvest = self.progress.value("adv-market_morning-item-carrot") > 0
            || self.progress.value("adv-market_morning-step-carrots") > 0;
        if (first_harvest || market_harvest || self.farm.basket > 0 || d.farm_held.is_some()
            || !d.farm_surfaces.is_empty()) && self.progress.value("harvest_veg") == 0 {
            self.progress.set_value("harvest_veg", 1);
        }
        if (first_harvest || self.progress.value("adv-market_morning-step-deliver") > 0)
            && self.progress.value("produce_given") == 0 {
            self.progress.set_value("produce_given", 1);
        }
        // Check new milestones before validating the equipped slots from an older save.
        let mut quiet = EventQueue::default();
        self.progress.check(&self.data.rewards, &mut quiet);
        let progress = &self.progress;
        outfit.sanitize(&self.data.wardrobe, |id| progress.has(RewardKind::Clothing, id));
        self.outfit = outfit;
        self.apply_quality();
        // Rebuild the current scene so unlocked decorations / found items show correctly.
        let idx = self.scene.index;
        self.scene = self.build_scene(idx);
        self.apply_scene_states();
        self.dirty = false;
        Ok(())
    }
}

impl SceneRuntime {
    /// Placeholder before data is loaded.
    pub fn empty() -> SceneRuntime {
        let mut d = GameData::default();
        d.scenes.push(crate::data::SceneDef {
            name: String::new(),
            w: 1,
            h: 1,
            ground: vec![crate::data::GROUND_VOID],
            props: Vec::new(),
            items: Vec::new(),
            places: Vec::new(),
            spawn: None,
            backdrop: 0.0,
        });
        SceneRuntime::build(&d, 0, |_| false, |_| false)
    }
}

#[cfg(test)]
pub fn test_game() -> Game {
    let mut g = Game::new(1234);
    let d = GameData::for_tests();
    g.data = d;
    g.finish_load().unwrap();
    g.input[IN_VIEW_W] = 900.0;
    g.input[IN_VIEW_H] = 600.0;
    g
}
