//! Parsers for the plain-text data files in `web/assets/data/`.
//!
//! The format is deliberately trivial (one record per line, whitespace separated, `#`
//! comments) so designers can edit it by hand and Rust needs no parsing dependency.
//! JS fetches the files and hands them to [`GameData::load`]; the same files are compiled
//! into the unit tests with `include_str!`.

use crate::activities::cooking::Container;
use crate::activities::interactions::Interaction;
use crate::character::movement::Dir;
use crate::character::wardrobe::{Slot, SLOT_COUNT};
use crate::education::progression::RewardKind;
use crate::core::math::{Rect, TILE};
use crate::world::shape::Shape;

/// Gap kept between a prop's physical shapes and its default interaction zone.
pub const USE_MARGIN: f32 = 24.0;

/// One kind of prop. All geometry is relative to the prop's ground anchor: the
/// bottom-centre of its tile footprint. Visual, physical and interaction bounds are
/// deliberately independent: a tree is drawn 160 units tall but only its trunk blocks.
pub struct PropKind {
    pub id: String,
    /// Tile footprint, used for placement and doors (not for collision).
    pub fw: i32,
    pub fh: i32,
    pub interact: Interaction,
    /// Sprite box (culling, default tap picking, see-through). Matches `PROP_ART` in environment.js.
    pub visual: Rect,
    /// Optional tap shape in prop-local coordinates.
    pub tap_zone: Option<Shape>,
    /// Physical ground shapes. Empty = decorative, never blocks.
    pub solids: Vec<Shape>,
    /// Where the child's feet must be to use the prop.
    pub use_zone: Shape,
    /// Depth-sort ground line (y offset from the anchor).
    pub sort_dy: f32,
}

impl PropKind {
    /// Union of the physical shapes, if any.
    pub fn solid_bounds(&self) -> Option<Rect> {
        self.solids.iter().map(Shape::bounds).reduce(|a, b| a.union(&b))
    }
}

pub struct PropInst {
    pub kind: usize,
    pub tx: i32,
    pub ty: i32,
    pub variant: String,
}

pub struct ItemInst {
    pub kind: String,
    pub tx: i32,
    pub ty: i32,
}

pub struct Place {
    pub name: String,
    pub tx: i32,
    pub ty: i32,
}

pub struct SceneDef {
    pub name: String,
    pub w: i32,
    pub h: i32,
    pub ground: Vec<u8>,
    pub props: Vec<PropInst>,
    pub items: Vec<ItemInst>,
    pub places: Vec<Place>,
    pub spawn: Option<(i32, i32)>,
    /// Rows of backdrop visible above the map (town only).
    pub backdrop: f32,
}

impl SceneDef {
    pub fn ground_at(&self, tx: i32, ty: i32) -> u8 {
        if tx < 0 || ty < 0 || tx >= self.w || ty >= self.h {
            GROUND_VOID
        } else {
            self.ground[(ty * self.w + tx) as usize]
        }
    }
}

pub struct NpcDef {
    pub id: String,
    pub species: String,
    /// `None` for cafe visitors.
    pub scene: Option<String>,
    pub spot: (i32, i32),
    pub wander: i32,
    pub station: Option<(i32, i32)>,
    pub request: Option<String>,
    pub pictogram: String,
    pub notice: f32,
    pub voice: f32,
    pub work_dir: Dir,
}

pub struct Recipe {
    pub id: String,
    pub container: Container,
    /// Ingredient indices (into `RecipeBook::ingredients`), sorted, unique.
    pub ingredients: Vec<u8>,
    /// Bit mask of `cooking::STEP_*`.
    pub steps: u8,
    pub starts_unlocked: bool,
}

#[derive(Default)]
pub struct RecipeBook {
    pub ingredients: Vec<String>,
    pub recipes: Vec<Recipe>,
}

impl RecipeBook {
    pub fn ingredient(&self, id: &str) -> Option<u8> {
        self.ingredients.iter().position(|s| s == id).map(|i| i as u8)
    }
    pub fn recipe(&self, id: &str) -> Option<usize> {
        self.recipes.iter().position(|r| r.id == id)
    }
}

pub struct WardrobeItem {
    pub slot: Slot,
    pub id: String,
    pub start: bool,
}

#[derive(Default)]
pub struct WardrobeCatalog {
    pub items: Vec<WardrobeItem>,
    /// Default item index per slot (`None` = nothing worn).
    pub defaults: [Option<u16>; SLOT_COUNT],
    /// Starting look for each body (applied once when the body is chosen).
    pub presets: Vec<Preset>,
}

pub struct Preset {
    pub body: String,
    pub slot: Slot,
    pub item: Option<u16>,
}

impl WardrobeCatalog {
    pub fn find(&self, slot: Slot, id: &str) -> Option<u16> {
        self.items.iter().position(|it| it.slot == slot && it.id == id).map(|i| i as u16)
    }
    pub fn find_any(&self, id: &str) -> Option<u16> {
        self.items.iter().position(|it| it.id == id).map(|i| i as u16)
    }
}

pub struct RewardRule {
    pub quest: Option<String>,
    pub counter: String,
    pub threshold: u16,
    pub kind: RewardKind,
    pub id: String,
}

#[derive(Default)]
pub struct GameData {
    pub props: Vec<PropKind>,
    pub scenes: Vec<SceneDef>,
    pub npcs: Vec<NpcDef>,
    pub recipes: RecipeBook,
    pub wardrobe: WardrobeCatalog,
    pub rewards: Vec<RewardRule>,
    pub adventures: Vec<crate::activities::adventures::Definition>,
}

/// Which file is being loaded (numbering is part of the JS ABI: `lt_load(kind, len)`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum DataKind {
    Props = 0,
    Scene = 1,
    Npcs = 2,
    Recipes = 3,
    Wardrobe = 4,
    Rewards = 5,
    Adventures = 6,
}

impl DataKind {
    pub fn from_u32(v: u32) -> Option<DataKind> {
        Some(match v {
            0 => DataKind::Props,
            1 => DataKind::Scene,
            2 => DataKind::Npcs,
            3 => DataKind::Recipes,
            4 => DataKind::Wardrobe,
            5 => DataKind::Rewards,
            6 => DataKind::Adventures,
            _ => return None,
        })
    }
}

pub const GROUND_WATER: u8 = 4;
pub const GROUND_WALL: u8 = 10;
pub const GROUND_DOORMAT: u8 = 11;
pub const GROUND_HEDGE: u8 = 12;
pub const GROUND_VOID: u8 = 13;

pub fn ground_code(c: char) -> Option<u8> {
    Some(match c {
        '.' => 0,
        ',' => 1,
        '=' => 2,
        '#' => 3,
        '~' => GROUND_WATER,
        ':' => 5,
        '%' => 6,
        'w' => 7,
        't' => 8,
        'c' => 9,
        'X' => GROUND_WALL,
        'm' => GROUND_DOORMAT,
        'h' => GROUND_HEDGE,
        ' ' => GROUND_VOID,
        _ => return None,
    })
}

pub fn ground_solid(code: u8) -> bool {
    matches!(code, GROUND_WATER | GROUND_WALL | GROUND_HEDGE | GROUND_VOID)
}

/// Meaningful lines with comments stripped, paired with 1-based line numbers.
fn lines(text: &str) -> impl Iterator<Item = (usize, &str)> {
    text.lines().enumerate().filter_map(|(i, l)| {
        let l = match l.find('#') {
            // Ground rows are `|…|` and may contain '#' (plaza); never strip inside them.
            Some(p) if !l.trim_start().starts_with('|') => &l[..p],
            _ => l,
        };
        let t = l.trim_end();
        if t.trim().is_empty() {
            None
        } else {
            Some((i + 1, t))
        }
    })
}

fn num<T: std::str::FromStr>(tok: Option<&str>, line: usize, what: &str) -> Result<T, String> {
    tok.and_then(|t| t.parse().ok())
        .ok_or_else(|| format!("line {line}: expected number for {what}"))
}

fn word<'a>(tok: Option<&'a str>, line: usize, what: &str) -> Result<&'a str, String> {
    tok.ok_or_else(|| format!("line {line}: missing {what}"))
}

impl GameData {
    pub fn load(&mut self, kind: DataKind, text: &str) -> Result<(), String> {
        match kind {
            DataKind::Props => self.load_props(text),
            DataKind::Scene => self.load_scene(text),
            DataKind::Npcs => self.load_npcs(text),
            DataKind::Recipes => self.load_recipes(text),
            DataKind::Wardrobe => self.load_wardrobe(text),
            DataKind::Rewards => self.load_rewards(text),
            DataKind::Adventures => {
                self.adventures = crate::activities::adventures::parse(text)?;
                Ok(())
            }
        }
    }

    pub fn prop_kind(&self, id: &str) -> Option<usize> {
        self.props.iter().position(|p| p.id == id)
    }

    pub fn scene_index(&self, name: &str) -> Option<usize> {
        self.scenes.iter().position(|s| s.name == name)
    }

    fn load_props(&mut self, text: &str) -> Result<(), String> {
        // Kinds are finished (defaults filled in) once all their attribute lines are read.
        struct Pending {
            visual: Option<Rect>,
            use_zone: Option<Shape>,
            sort_dy: Option<f32>,
        }
        let first = self.props.len();
        let mut pending: Vec<Pending> = Vec::new();
        for (ln, l) in lines(text) {
            let mut t = l.split_whitespace();
            let verb = t.next();
            if verb == Some("kind") {
                let id = word(t.next(), ln, "kind id")?.to_string();
                let fw = num(t.next(), ln, "footprint w")?;
                let fh = num(t.next(), ln, "footprint h")?;
                let interact = Interaction::parse(word(t.next(), ln, "interaction")?)
                    .ok_or_else(|| format!("line {ln}: unknown interaction"))?;
                if self.prop_kind(&id).is_some() {
                    return Err(format!("line {ln}: duplicate prop kind {id}"));
                }
                let placeholder = Shape::Rect(Rect::default());
                self.props.push(PropKind { id, fw, fh, interact, visual: Rect::default(), tap_zone: None, solids: Vec::new(), use_zone: placeholder, sort_dy: 0.0 });
                pending.push(Pending { visual: None, use_zone: None, sort_dy: None });
                continue;
            }
            if pending.is_empty() {
                return Err(format!("line {ln}: expected 'kind'"));
            }
            let (Some(kind), Some(p)) = (self.props.last_mut(), pending.last_mut()) else { unreachable!() };
            let shape = |t: std::str::SplitWhitespace| Shape::parse(t).map_err(|e| format!("line {ln}: {e}"));
            match verb {
                Some("visual") => {
                    let (x0, y0, x1, y1): (f32, f32, f32, f32) = (num(t.next(), ln, "x0")?, num(t.next(), ln, "y0")?, num(t.next(), ln, "x1")?, num(t.next(), ln, "y1")?);
                    p.visual = Some(Rect::new(x0, y0, x1, y1));
                }
                Some("solid") => kind.solids.push(shape(t)?),
                Some("tap") => kind.tap_zone = Some(shape(t)?),
                Some("use") => p.use_zone = Some(shape(t)?),
                Some("sort") => p.sort_dy = Some(num(t.next(), ln, "sort dy")?),
                _ => return Err(format!("line {ln}: expected kind/visual/solid/tap/use/sort")),
            }
        }
        for (k, p) in self.props[first..].iter_mut().zip(pending) {
            k.visual = p.visual.ok_or_else(|| format!("prop kind {}: missing 'visual'", k.id))?;
            let footprint = Rect::new(-k.fw as f32 * TILE * 0.5, -k.fh as f32 * TILE, k.fw as f32 * TILE * 0.5, 0.0);
            let body = k.solid_bounds();
            k.use_zone = p.use_zone.unwrap_or_else(|| Shape::Rect(body.unwrap_or(footprint).expand(USE_MARGIN)));
            k.sort_dy = p.sort_dy.unwrap_or_else(|| body.map_or(0.0, |b| b.center().y));
        }
        Ok(())
    }

    fn load_scene(&mut self, text: &str) -> Result<(), String> {
        let mut scene = SceneDef {
            name: String::new(),
            w: 0,
            h: 0,
            ground: Vec::new(),
            props: Vec::new(),
            items: Vec::new(),
            places: Vec::new(),
            spawn: None,
            backdrop: 0.0,
        };
        let mut in_ground = false;
        let mut rows = 0;
        for (ln, l) in lines(text) {
            if in_ground {
                if l.trim() == "end" {
                    in_ground = false;
                    continue;
                }
                let row = l.trim_start();
                let row = row
                    .strip_prefix('|')
                    .and_then(|r| r.strip_suffix('|'))
                    .ok_or_else(|| format!("line {ln}: ground rows must be written |…|"))?;
                if row.chars().count() as i32 != scene.w {
                    return Err(format!("line {ln}: ground row width != {}", scene.w));
                }
                for c in row.chars() {
                    scene
                        .ground
                        .push(ground_code(c).ok_or_else(|| format!("line {ln}: unknown ground '{c}'"))?);
                }
                rows += 1;
                continue;
            }
            let mut t = l.split_whitespace();
            match t.next() {
                Some("scene") => scene.name = word(t.next(), ln, "scene name")?.to_string(),
                Some("size") => {
                    scene.w = num(t.next(), ln, "width")?;
                    scene.h = num(t.next(), ln, "height")?;
                }
                Some("spawn") => scene.spawn = Some((num(t.next(), ln, "x")?, num(t.next(), ln, "y")?)),
                Some("backdrop") => scene.backdrop = num(t.next(), ln, "rows")?,
                Some("ground") => in_ground = true,
                Some("prop") => {
                    let k = word(t.next(), ln, "prop kind")?;
                    let kind = self.prop_kind(k).ok_or_else(|| format!("line {ln}: unknown prop kind {k}"))?;
                    let tx = num(t.next(), ln, "tx")?;
                    let ty = num(t.next(), ln, "ty")?;
                    let variant = t.next().unwrap_or("").to_string();
                    scene.props.push(PropInst { kind, tx, ty, variant });
                }
                Some("item") => scene.items.push(ItemInst {
                    kind: word(t.next(), ln, "item kind")?.to_string(),
                    tx: num(t.next(), ln, "tx")?,
                    ty: num(t.next(), ln, "ty")?,
                }),
                Some("place") => scene.places.push(Place {
                    name: word(t.next(), ln, "place name")?.to_string(),
                    tx: num(t.next(), ln, "tx")?,
                    ty: num(t.next(), ln, "ty")?,
                }),
                Some(other) => return Err(format!("line {ln}: unknown directive {other}")),
                None => {}
            }
        }
        if scene.name.is_empty() || rows != scene.h || scene.w <= 0 {
            return Err(format!("scene '{}': missing name/size or wrong row count ({rows})", scene.name));
        }
        if let Some(i) = self.scene_index(&scene.name) {
            self.scenes[i] = scene;
        } else {
            self.scenes.push(scene);
        }
        Ok(())
    }

    fn load_npcs(&mut self, text: &str) -> Result<(), String> {
        for (ln, l) in lines(text) {
            let mut t = l.split_whitespace();
            if t.next() != Some("npc") {
                return Err(format!("line {ln}: expected 'npc'"));
            }
            let id = word(t.next(), ln, "id")?.to_string();
            let species = word(t.next(), ln, "species")?.to_string();
            let scene = word(t.next(), ln, "scene")?;
            let spot = (num(t.next(), ln, "spot x")?, num(t.next(), ln, "spot y")?);
            let wander = num(t.next(), ln, "wander")?;
            let notice = num(t.next(), ln, "notice")?;
            let voice = num(t.next(), ln, "voice")?;
            let work_dir = match t.next().unwrap_or("down") {
                "down" => Dir::Down,
                "up" => Dir::Up,
                "right" => Dir::Right,
                "left" => Dir::Left,
                other => return Err(format!("line {ln}: work_dir must be down/up/right/left, not {other}")),
            };
            let station = if let Some(x) = t.next() {
                Some((num(Some(x), ln, "station x")?, num(t.next(), ln, "station y")?))
            } else { None };
            let request = t.next().map(str::to_string);
            self.npcs.push(NpcDef {
                station,
                request,
                pictogram: t.next().unwrap_or("-").into(),
                id,
                species,
                scene: if scene == "visitor" { None } else { Some(scene.to_string()) },
                spot,
                wander,
                notice,
                voice,
                work_dir,
            });
        }
        Ok(())
    }

    fn load_recipes(&mut self, text: &str) -> Result<(), String> {
        let mut book = RecipeBook::default();
        for (ln, l) in lines(text) {
            let mut t = l.split_whitespace();
            match t.next() {
                Some("ingredient") => book.ingredients.push(word(t.next(), ln, "ingredient")?.to_string()),
                Some("recipe") => {
                    let id = word(t.next(), ln, "recipe id")?.to_string();
                    let container = Container::parse(word(t.next(), ln, "container")?)
                        .ok_or_else(|| format!("line {ln}: unknown container"))?;
                    let mut ingredients = Vec::new();
                    for name in word(t.next(), ln, "ingredients")?.split(',') {
                        ingredients
                            .push(book.ingredient(name).ok_or_else(|| format!("line {ln}: unknown ingredient {name}"))?);
                    }
                    ingredients.sort_unstable();
                    ingredients.dedup();
                    let steps = crate::activities::cooking::parse_steps(word(t.next(), ln, "steps")?)
                        .ok_or_else(|| format!("line {ln}: unknown step"))?;
                    let starts_unlocked = word(t.next(), ln, "unlock")? == "start";
                    book.recipes.push(Recipe { id, container, ingredients, steps, starts_unlocked });
                }
                _ => return Err(format!("line {ln}: expected 'ingredient' or 'recipe'")),
            }
        }
        if book.ingredients.len() > 64 {
            return Err("at most 64 ingredients are supported".into());
        }
        self.recipes = book;
        Ok(())
    }

    fn load_wardrobe(&mut self, text: &str) -> Result<(), String> {
        let mut cat = WardrobeCatalog::default();
        let mut defaults: Vec<(usize, Slot, String)> = Vec::new();
        let mut presets: Vec<(usize, String, Slot, String)> = Vec::new();
        for (ln, l) in lines(text) {
            let mut t = l.split_whitespace();
            let verb = t.next();
            let body = if verb == Some("preset") { Some(word(t.next(), ln, "body")?.to_string()) } else { None };
            let slot = Slot::parse(word(t.next(), ln, "slot")?).ok_or_else(|| format!("line {ln}: unknown slot"))?;
            let id = word(t.next(), ln, "id")?.to_string();
            match verb {
                Some("item") => {
                    let start = word(t.next(), ln, "unlock")? == "start";
                    cat.items.push(WardrobeItem { slot, id, start });
                }
                Some("default") => defaults.push((ln, slot, id)),
                Some("preset") => presets.push((ln, body.unwrap_or_default(), slot, id)),
                _ => return Err(format!("line {ln}: expected 'item', 'default' or 'preset'")),
            }
        }
        let resolve = |cat: &WardrobeCatalog, ln: usize, slot: Slot, id: &str| -> Result<Option<u16>, String> {
            if id == "none" {
                return if slot.optional() { Ok(None) } else { Err(format!("line {ln}: slot {} cannot be empty", slot.name())) };
            }
            let i = cat.find(slot, id).ok_or_else(|| format!("line {ln}: {id} not in catalogue"))?;
            Ok(Some(i))
        };
        for (ln, slot, id) in defaults {
            cat.defaults[slot as usize] = if id == "none" { None } else { resolve(&cat, ln, slot, &id)? };
        }
        for (ln, body, slot, id) in presets {
            if cat.find(Slot::Body, &body).is_none() {
                return Err(format!("line {ln}: preset for unknown body {body}"));
            }
            let item = resolve(&cat, ln, slot, &id)?;
            if item.map_or(false, |i| !cat.items[i as usize].start) {
                return Err(format!("line {ln}: presets may only use starting items"));
            }
            cat.presets.push(Preset { body, slot, item });
        }
        self.wardrobe = cat;
        Ok(())
    }

    fn load_rewards(&mut self, text: &str) -> Result<(), String> {
        let mut rules = Vec::new();
        for (ln, l) in lines(text) {
            let mut t = l.split_whitespace();
            if t.next() != Some("reward") {
                return Err(format!("line {ln}: expected 'reward'"));
            }
            let counter = word(t.next(), ln, "counter")?.to_string();
            let threshold = num(t.next(), ln, "threshold")?;
            let kind = RewardKind::parse(word(t.next(), ln, "type")?).ok_or_else(|| format!("line {ln}: unknown type"))?;
            let id = word(t.next(), ln, "id")?.to_string();
            let quest = t.next().map(str::to_owned);
            if t.next().is_some() || (quest.is_some() && kind != RewardKind::Clothing) {
                return Err(format!("line {ln}: invalid clothing adventure"));
            }
            rules.push(RewardRule { counter, threshold, kind, id, quest });
        }
        self.rewards = rules;
        Ok(())
    }

    /// Cross-file consistency checks, run once after every file is loaded.
    pub fn validate(&self) -> Result<(), String> {
        for name in ["town", "home", "bakery", "school", "clinic"] {
            if self.scene_index(name).is_none() {
                return Err(format!("missing scene {name}"));
            }
        }
        let mut farm_plots = std::collections::BTreeSet::new();
        let mut farm_yards = std::collections::BTreeSet::new();
        for s in &self.scenes {
            for p in &s.props {
                if self.props[p.kind].interact == Interaction::FarmPlot
                    && (p.variant.is_empty() || p.variant.len() > 48
                        || !p.variant.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
                        || !farm_plots.insert(p.variant.as_str()))
                {
                    return Err(format!("scene {}: invalid or duplicate farm plot ID {}", s.name, p.variant));
                }
                if self.props[p.kind].interact == Interaction::FarmYard
                    && (crate::activities::farm_care::Animal::parse(&p.variant).is_none()
                        || !farm_yards.insert(p.variant.as_str()))
                {
                    return Err(format!("scene {}: invalid or duplicate farm yard {}", s.name, p.variant));
                }
                if let Interaction::Enter(target) = &self.props[p.kind].interact {
                    if self.scene_index(target).is_none() {
                        return Err(format!("scene {}: door to unknown scene {target}", s.name));
                    }
                }
            }
        }
        for n in &self.npcs {
            if let Some(sc) = &n.scene {
                if self.scene_index(sc).is_none() {
                    return Err(format!("npc {}: unknown scene {sc}", n.id));
                }
            }
        }
        if self.recipes.recipes.is_empty() {
            return Err("no recipes".into());
        }
        for slot in [Slot::Skin, Slot::Hairstyle, Slot::Haircolor, Slot::Eyes, Slot::Expression, Slot::Shoes, Slot::Body] {
            if self.wardrobe.defaults[slot as usize].is_none() {
                return Err(format!("wardrobe: slot {} needs a default", slot.name()));
            }
        }
        for r in &self.rewards {
            let ok = match r.kind {
                RewardKind::Clothing => self.wardrobe.find_any(&r.id).is_some(),
                RewardKind::Recipe => self.recipes.recipe(&r.id).is_some(),
                RewardKind::Decoration => self.prop_kind(&r.id).is_some(),
                RewardKind::Sticker | RewardKind::Illustration => true,
            };
            if !ok {
                return Err(format!("reward {} {} refers to unknown id", r.counter, r.id));
            }
        }
        crate::activities::adventures::validate(self)
    }

    /// The real data files, compiled in for host tests.
    #[cfg(test)]
    pub fn for_tests() -> GameData {
        let mut d = GameData::default();
        let files: [(DataKind, &str); 14] = [
            (DataKind::Props, include_str!("../../web/assets/data/props.txt")),
            (DataKind::Npcs, include_str!("../../web/assets/data/npcs.txt")),
            (DataKind::Recipes, include_str!("../../web/assets/data/recipes.txt")),
            (DataKind::Wardrobe, include_str!("../../web/assets/data/wardrobe.txt")),
            (DataKind::Rewards, include_str!("../../web/assets/data/rewards.txt")),
            (DataKind::Adventures, include_str!("../../web/assets/data/adventures.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/town.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/home.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/bakery.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/school.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/clinic.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/market.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/library.txt")),
            (DataKind::Scene, include_str!("../../web/assets/data/scenes/workshop.txt")),
        ];
        for (k, t) in files {
            d.load(k, t).unwrap_or_else(|e| panic!("{k:?}: {e}"));
        }
        d.validate().unwrap();
        d
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repository_data_parses_and_validates() {
        let d = GameData::for_tests();
        assert_eq!(d.scenes.len(), 8);
        assert_eq!(d.npcs.iter().filter(|n| n.scene.is_some()).count(), 15);
        assert_eq!(d.recipes.recipes.len(), 5);
        let town = &d.scenes[d.scene_index("town").unwrap()];
        assert_eq!((town.w, town.h), (40, 30));
        // plaza '#' inside ground rows must not be treated as a comment
        assert_eq!(town.ground_at(15, 12), 3);
    }

    #[test]
    fn bad_rows_are_reported_with_line_numbers() {
        let mut d = GameData::default();
        let err = d.load(DataKind::Scene, "scene x\nsize 3 1\nground\n|..|\nend\n").unwrap_err();
        assert!(err.contains("line 4"), "{err}");
    }

    #[test]
    fn every_door_has_a_walkable_front_tile_and_every_scene_an_exit() {
        let d = GameData::for_tests();
        let town = &d.scenes[d.scene_index("town").unwrap()];
        for p in &town.props {
            let k = &d.props[p.kind];
            if let Interaction::Enter(_) = k.interact {
                let door = (p.tx + k.fw / 2, p.ty + k.fh);
                assert!(!ground_solid(town.ground_at(door.0, door.1)), "{} door blocked", k.id);
            }
        }
        for s in d.scenes.iter().filter(|s| s.name != "town") {
            assert!(s.ground.contains(&GROUND_DOORMAT), "{} has no exit", s.name);
        }
    }
}
