//! Runtime state of the current scene: ground solidity, physical obstacles, the
//! navigation grid, prop states and collectibles. Built from immutable [`SceneDef`] data
//! whenever the player changes scene.
//!
//! Two kinds of things block a character:
//! * ground tiles (walls, water, hedges, the void around the map), whole tiles;
//! * prop [`Shape`]s (trunks, bench legs, lamp posts …), small and exact.
//!
//! A prop's sprite never blocks anything by itself.

use super::collision::{blocked, RADIUS};
use super::navigation::{NAV, NAV_SUB};
use super::shape::Shape;
use crate::core::math::{Rect, Vec2, TILE};
use crate::data::{ground_solid, GameData, GROUND_DOORMAT};

/// Anything characters can walk in (scenes, test grids).
pub trait Grid {
    /// Size in tiles.
    fn size(&self) -> (i32, i32);
    /// Is ground tile (tx, ty) impassable? Outside the map is always solid.
    fn solid(&self, tx: i32, ty: i32) -> bool;
    /// Visit every obstacle shape whose bounds may overlap `area`.
    fn obstacles(&self, _area: Rect, _f: &mut dyn FnMut(&Shape)) {}
    /// Can a character stand at the centre of navigation cell (cx, cy)?
    /// Cells are `NAV` units; scenes precompute this, test grids compute it.
    fn nav_free(&self, cx: i32, cy: i32) -> bool {
        let (w, h) = self.size();
        if cx < 0 || cy < 0 || cx >= w * NAV_SUB || cy >= h * NAV_SUB {
            return false;
        }
        !blocked(self, nav_center(cx, cy), RADIUS)
    }
}

/// World position of a navigation cell centre.
pub fn nav_center(cx: i32, cy: i32) -> Vec2 {
    Vec2::new((cx as f32 + 0.5) * NAV, (cy as f32 + 0.5) * NAV)
}

#[derive(Clone, Debug)]
pub struct PropRt {
    pub kind: usize,
    pub visible: bool,
    /// 0 normal, 1 active (in use / happy pet / swinging).
    pub state: u8,
    /// Seconds until `state` returns to 0 (0 = stays).
    pub timer: f32,
    /// Ground anchor: bottom-centre of the tile footprint (world units).
    pub anchor: Vec2,
    pub tx: i32,
    pub ty: i32,
    pub fw: i32,
    pub fh: i32,
    /// Sprite box in world units.
    pub visual: Rect,
    /// Where the child's feet must be to use it (world units).
    pub use_zone: Shape,
    /// Depth-sort key: the ground line it stands on.
    pub sort_y: f32,
}

impl PropRt {
    /// Point the child turns to when using the prop (its base, on the ground).
    pub fn focus(&self) -> Vec2 {
        Vec2::new(self.anchor.x, self.sort_y)
    }
}

#[derive(Clone, Debug)]
pub struct ItemRt {
    pub pos: Vec2,
    pub present: bool,
}

#[derive(Clone, Debug)]
pub struct Obstacle {
    pub shape: Shape,
    pub bounds: Rect,
    /// Index into `SceneRuntime::props`.
    pub prop: usize,
}

pub struct SceneRuntime {
    pub index: usize,
    pub w: i32,
    pub h: i32,
    solid: Vec<bool>,
    pub props: Vec<PropRt>,
    pub items: Vec<ItemRt>,
    pub doormat: Option<(i32, i32)>,
    pub obstacles: Vec<Obstacle>,
    /// Per-tile obstacle lists (CSR layout): tile t owns `cell_items[cell_start[t]..cell_start[t+1]]`.
    cell_start: Vec<u32>,
    cell_items: Vec<u32>,
    /// Navigation cells where a character fits (NAV_SUB × NAV_SUB per tile).
    nav: Vec<bool>,
}

impl Grid for SceneRuntime {
    fn size(&self) -> (i32, i32) {
        (self.w, self.h)
    }
    fn solid(&self, tx: i32, ty: i32) -> bool {
        if tx < 0 || ty < 0 || tx >= self.w || ty >= self.h {
            return true;
        }
        self.solid[(ty * self.w + tx) as usize]
    }
    fn obstacles(&self, area: Rect, f: &mut dyn FnMut(&Shape)) {
        if self.obstacles.is_empty() {
            return;
        }
        let tx0 = ((area.x0 / TILE).floor() as i32).max(0);
        let ty0 = ((area.y0 / TILE).floor() as i32).max(0);
        let tx1 = ((area.x1 / TILE).floor() as i32).min(self.w - 1);
        let ty1 = ((area.y1 / TILE).floor() as i32).min(self.h - 1);
        // An obstacle spanning several tiles appears in several lists; a tiny query
        // (one character) touches at most four tiles, so visiting it twice is harmless.
        for ty in ty0..=ty1 {
            for tx in tx0..=tx1 {
                let t = (ty * self.w + tx) as usize;
                for &o in &self.cell_items[self.cell_start[t] as usize..self.cell_start[t + 1] as usize] {
                    let ob = &self.obstacles[o as usize];
                    if ob.bounds.overlaps(&area) {
                        f(&ob.shape);
                    }
                }
            }
        }
    }
    fn nav_free(&self, cx: i32, cy: i32) -> bool {
        let nw = self.w * NAV_SUB;
        if cx < 0 || cy < 0 || cx >= nw || cy >= self.h * NAV_SUB {
            return false;
        }
        self.nav[(cy * nw + cx) as usize]
    }
}

impl SceneRuntime {
    /// `visible(kind_id)` decides whether optional props (unlocked decorations) appear;
    /// `found(item_kind)` hides collectibles that were already picked up.
    pub fn build(data: &GameData, index: usize, visible: impl Fn(&str) -> bool, found: impl Fn(&str) -> bool) -> SceneRuntime {
        let def = &data.scenes[index];
        let props = def
            .props
            .iter()
            .map(|p| {
                let k = &data.props[p.kind];
                let anchor = Vec2::new((p.tx as f32 + k.fw as f32 / 2.0) * TILE, (p.ty + k.fh) as f32 * TILE);
                PropRt {
                    kind: p.kind,
                    visible: visible(&k.id),
                    state: 0,
                    timer: 0.0,
                    anchor,
                    tx: p.tx,
                    ty: p.ty,
                    fw: k.fw,
                    fh: k.fh,
                    visual: k.visual.offset(anchor),
                    use_zone: k.use_zone.translated(anchor),
                    sort_y: anchor.y + k.sort_dy,
                }
            })
            .collect();
        let items = def
            .items
            .iter()
            .map(|it| ItemRt { pos: Vec2::new((it.tx as f32 + 0.5) * TILE, (it.ty as f32 + 0.75) * TILE), present: !found(&it.kind) })
            .collect();
        let doormat = (0..def.h).flat_map(|y| (0..def.w).map(move |x| (x, y))).find(|&(x, y)| def.ground_at(x, y) == GROUND_DOORMAT);
        let mut s = SceneRuntime {
            index,
            w: def.w,
            h: def.h,
            solid: vec![false; (def.w * def.h) as usize],
            props,
            items,
            doormat,
            obstacles: Vec::new(),
            cell_start: Vec::new(),
            cell_items: Vec::new(),
            nav: Vec::new(),
        };
        s.rebuild_solids(data);
        s
    }

    /// Recompute ground solidity, obstacles and the navigation grid (after props
    /// appear/disappear).
    pub fn rebuild_solids(&mut self, data: &GameData) {
        let def = &data.scenes[self.index];
        for y in 0..self.h {
            for x in 0..self.w {
                self.solid[(y * self.w + x) as usize] = ground_solid(def.ground_at(x, y));
            }
        }
        self.obstacles.clear();
        for (i, p) in self.props.iter().enumerate() {
            if !p.visible {
                continue;
            }
            for s in &data.props[p.kind].solids {
                let shape = s.translated(p.anchor);
                self.obstacles.push(Obstacle { bounds: shape.bounds(), shape, prop: i });
            }
        }
        // Bucket obstacles per tile (counting pass, then fill).
        let tiles = (self.w * self.h) as usize;
        let span = |b: &Rect, w: i32, h: i32| {
            (
                ((b.x0 / TILE).floor() as i32).clamp(0, w - 1),
                ((b.y0 / TILE).floor() as i32).clamp(0, h - 1),
                ((b.x1 / TILE).floor() as i32).clamp(0, w - 1),
                ((b.y1 / TILE).floor() as i32).clamp(0, h - 1),
            )
        };
        let mut counts = vec![0u32; tiles + 1];
        for o in &self.obstacles {
            let (x0, y0, x1, y1) = span(&o.bounds, self.w, self.h);
            for ty in y0..=y1 {
                for tx in x0..=x1 {
                    counts[(ty * self.w + tx) as usize + 1] += 1;
                }
            }
        }
        for t in 0..tiles {
            counts[t + 1] += counts[t];
        }
        self.cell_items = vec![0; counts[tiles] as usize];
        let mut fill = counts.clone();
        for (i, o) in self.obstacles.iter().enumerate() {
            let (x0, y0, x1, y1) = span(&o.bounds, self.w, self.h);
            for ty in y0..=y1 {
                for tx in x0..=x1 {
                    let t = (ty * self.w + tx) as usize;
                    self.cell_items[fill[t] as usize] = i as u32;
                    fill[t] += 1;
                }
            }
        }
        self.cell_start = counts;
        // Navigation grid: a cell is free when a character standing on its centre fits.
        let (nw, nh) = (self.w * NAV_SUB, self.h * NAV_SUB);
        let mut nav = vec![false; (nw * nh) as usize];
        for cy in 0..nh {
            for cx in 0..nw {
                nav[(cy * nw + cx) as usize] = !blocked(&*self, nav_center(cx, cy), RADIUS);
            }
        }
        self.nav = nav;
    }

    pub fn bounds(&self) -> Vec2 {
        Vec2::new(self.w as f32 * TILE, self.h as f32 * TILE)
    }

    /// Advance prop timers (active swing, happy pet, open wardrobe …).
    pub fn update(&mut self, dt: f32) {
        for p in &mut self.props {
            if p.timer > 0.0 {
                p.timer -= dt;
                if p.timer <= 0.0 {
                    p.timer = 0.0;
                    p.state = u8::from(p.state == 3);
                }
            }
        }
    }
}

#[cfg(test)]
pub mod test_grid {
    use super::Grid;
    use crate::core::math::Rect;
    use crate::world::shape::Shape;

    /// ASCII grid for tests: `#` solid, anything else walkable, plus optional shapes.
    pub struct AsciiGrid {
        pub w: i32,
        pub h: i32,
        pub cells: Vec<bool>,
        pub shapes: Vec<Shape>,
    }

    impl AsciiGrid {
        pub fn new(rows: &[&str]) -> AsciiGrid {
            let w = rows[0].len() as i32;
            let cells = rows.iter().flat_map(|r| r.bytes().map(|b| b == b'#')).collect();
            AsciiGrid { w, h: rows.len() as i32, cells, shapes: Vec::new() }
        }

        pub fn with(mut self, shape: &str) -> AsciiGrid {
            self.shapes.push(Shape::parse(shape.split_whitespace()).unwrap());
            self
        }
    }

    impl Grid for AsciiGrid {
        fn size(&self) -> (i32, i32) {
            (self.w, self.h)
        }
        fn solid(&self, tx: i32, ty: i32) -> bool {
            tx < 0 || ty < 0 || tx >= self.w || ty >= self.h || self.cells[(ty * self.w + tx) as usize]
        }
        fn obstacles(&self, area: Rect, f: &mut dyn FnMut(&Shape)) {
            for s in &self.shapes {
                if s.bounds().overlaps(&area) {
                    f(s);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn buildings_block_and_doors_stay_open() {
        let d = GameData::for_tests();
        let town = d.scene_index("town").unwrap();
        let s = SceneRuntime::build(&d, town, |_| true, |_| false);
        // home footprint 3..8 x 3..6
        assert!(blocked(&s, Vec2::tile_center(4, 4), RADIUS));
        assert!(!blocked(&s, Vec2::tile_center(5, 6), RADIUS), "home door tile");
        assert!(s.solid(-1, 5) && s.solid(0, 5), "edges are closed");
    }

    #[test]
    fn hidden_decorations_do_not_block() {
        let d = GameData::for_tests();
        let home = d.scene_index("home").unwrap();
        let hidden = SceneRuntime::build(&d, home, |k| !k.starts_with("deco_"), |_| false);
        let shown = SceneRuntime::build(&d, home, |_| true, |_| false);
        let teddy = d.scenes[home].props.iter().position(|p| d.props[p.kind].id == "deco_teddy").unwrap();
        let at = shown.props[teddy].anchor - Vec2::new(0.0, 6.0);
        assert!(!blocked(&hidden, at, RADIUS));
        assert!(blocked(&shown, at, RADIUS));
        assert!(hidden.doormat.is_some());
    }

    #[test]
    fn tree_canopy_does_not_block_only_the_trunk() {
        let d = GameData::for_tests();
        let town = d.scene_index("town").unwrap();
        let s = SceneRuntime::build(&d, town, |_| true, |_| false);
        let tree = s.props.iter().find(|p| d.props[p.kind].id == "tree_round").unwrap();
        // Standing where the canopy is drawn (a tile above the trunk) is fine …
        assert!(!blocked(&s, tree.anchor - Vec2::new(0.0, TILE), RADIUS));
        assert!(tree.visual.contains(tree.anchor - Vec2::new(0.0, TILE)));
        // … the trunk itself is solid.
        assert!(blocked(&s, tree.anchor - Vec2::new(0.0, 4.0), RADIUS));
    }
}
