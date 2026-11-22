//! A* for tap-to-move and NPC walks, on a fine navigation grid built from the real
//! collision geometry (ground tiles + prop shapes), not from sprite sizes.
//!
//! Cells are a quarter tile. A cell is walkable when a character standing on its centre
//! does not touch anything (so paths keep the character's clearance). 8-directional
//! without corner cutting, octile heuristic. All buffers are owned by the [`Navigator`]
//! and reused, so pathfinding does not allocate after the first call on the largest
//! scene. When the goal is not reachable (a tap on a tree trunk, a pond, the far side of
//! a fence) the path leads to the closest reachable cell instead, so a tap always does
//! something sensible and never loops. The cell path is then shortened with
//! line-of-sight checks against the same geometry so characters walk in natural straight
//! lines.

use super::collision::{blocked, RADIUS};
use super::map::{nav_center, Grid};
use super::shape::Shape;
use crate::core::math::{Vec2, TILE};
use std::cmp::Ordering;
use std::collections::BinaryHeap;

/// Navigation cells per tile side.
pub const NAV_SUB: i32 = 4;
/// Navigation cell size (world units).
pub const NAV: f32 = TILE / NAV_SUB as f32;

#[derive(Copy, Clone, PartialEq)]
struct Node {
    f: f32,
    idx: u32,
}
impl Eq for Node {}
impl Ord for Node {
    fn cmp(&self, o: &Self) -> Ordering {
        // min-heap on f
        o.f.partial_cmp(&self.f).unwrap_or(Ordering::Equal).then_with(|| o.idx.cmp(&self.idx))
    }
}
impl PartialOrd for Node {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}

#[derive(Default)]
pub struct Navigator {
    g: Vec<f32>,
    came: Vec<u32>,
    stamp: Vec<u32>,
    closed: Vec<u32>,
    gen: u32,
    open: BinaryHeap<Node>,
    cells: Vec<(i32, i32)>,
    corners: Vec<Vec2>,
    /// Whether the last successful `find` reached the requested goal (false = it leads
    /// to the closest reachable point instead).
    pub reached: bool,
}

const NONE: u32 = u32::MAX;
const DIRS: [(i32, i32, f32); 8] = [
    (1, 0, 1.0),
    (-1, 0, 1.0),
    (0, 1, 1.0),
    (0, -1, 1.0),
    (1, 1, std::f32::consts::SQRT_2),
    (1, -1, std::f32::consts::SQRT_2),
    (-1, 1, std::f32::consts::SQRT_2),
    (-1, -1, std::f32::consts::SQRT_2),
];

fn octile(ax: i32, ay: i32, bx: i32, by: i32) -> f32 {
    let dx = (ax - bx).abs() as f32;
    let dy = (ay - by).abs() as f32;
    dx.max(dy) + (std::f32::consts::SQRT_2 - 1.0) * dx.min(dy)
}

pub fn nav_cell(p: Vec2) -> (i32, i32) {
    ((p.x / NAV).floor() as i32, (p.y / NAV).floor() as i32)
}

impl Navigator {
    /// Find a path from world point `from` to `to`. Writes world-space waypoints
    /// (excluding the start) into `out`. Returns false if no step is possible.
    pub fn find(&mut self, g: &impl Grid, from: Vec2, to: Vec2, out: &mut Vec<Vec2>) -> bool {
        out.clear();
        self.reached = false;
        let (tw, th) = g.size();
        let (w, h) = (tw * NAV_SUB, th * NAV_SUB);
        let n = (w * h) as usize;
        if self.g.len() < n {
            self.g.resize(n, 0.0);
            self.came.resize(n, NONE);
            self.stamp.resize(n, 0);
            self.closed.resize(n, 0);
        }
        self.gen = self.gen.wrapping_add(1);
        if self.gen == 0 {
            self.stamp.iter_mut().for_each(|s| *s = 0);
            self.closed.iter_mut().for_each(|s| *s = 0);
            self.gen = 1;
        }
        let gen = self.gen;
        let (sx, sy) = nav_cell(from);
        let (gx, gy) = nav_cell(to);
        if sx < 0 || sy < 0 || sx >= w || sy >= h {
            return false;
        }
        let idx = |x: i32, y: i32| (y * w + x) as usize;
        // The start cell counts as free even if its centre is not: the character is
        // standing there legitimately (cells are coarser than positions).
        let free = |x: i32, y: i32| (x == sx && y == sy) || g.nav_free(x, y);
        self.open.clear();
        let s = idx(sx, sy);
        self.g[s] = 0.0;
        self.came[s] = NONE;
        self.stamp[s] = gen;
        self.open.push(Node { f: octile(sx, sy, gx, gy), idx: s as u32 });
        let mut best = s;
        let mut best_h = octile(sx, sy, gx, gy);
        let mut best_g = 0.0;

        while let Some(Node { idx: cur, .. }) = self.open.pop() {
            let cur = cur as usize;
            if self.closed[cur] == gen {
                continue;
            }
            self.closed[cur] = gen;
            let cx = (cur as i32) % w;
            let cy = (cur as i32) / w;
            let hcur = octile(cx, cy, gx, gy);
            // Closest reachable cell to the goal; ties go to the shorter walk.
            if hcur < best_h - 1e-3 || (hcur < best_h + 1e-3 && self.g[cur] < best_g) {
                best_h = hcur;
                best_g = self.g[cur];
                best = cur;
            }
            if cx == gx && cy == gy {
                break;
            }
            for (dx, dy, cost) in DIRS {
                let nx = cx + dx;
                let ny = cy + dy;
                if !free(nx, ny) {
                    continue;
                }
                // no squeezing between diagonal neighbours
                if dx != 0 && dy != 0 && (!free(cx + dx, cy) || !free(cx, cy + dy)) {
                    continue;
                }
                let ni = idx(nx, ny);
                if self.closed[ni] == gen {
                    continue;
                }
                let ng = self.g[cur] + cost;
                if self.stamp[ni] != gen || ng < self.g[ni] {
                    self.stamp[ni] = gen;
                    self.g[ni] = ng;
                    self.came[ni] = cur as u32;
                    self.open.push(Node { f: ng + octile(nx, ny, gx, gy), idx: ni as u32 });
                }
            }
        }

        let goal_in_map = gx >= 0 && gy >= 0 && gx < w && gy < h;
        let reached_goal = goal_in_map && self.closed[idx(gx, gy)] == gen;
        let end = if reached_goal { idx(gx, gy) } else { best };
        // Exact final point: the tapped spot when it is free, else the cell centre.
        let last_point = if reached_goal && !blocked(g, to, RADIUS) { to } else { nav_center(end as i32 % w, end as i32 / w) };

        self.cells.clear();
        let mut c = end;
        while c != s {
            self.cells.push(((c as i32) % w, (c as i32) / w));
            let p = self.came[c];
            if p == NONE {
                break;
            }
            c = p as usize;
        }
        self.cells.reverse();
        self.reached = reached_goal && last_point == to;
        if self.cells.is_empty() {
            // Already in the end cell: allow the final in-cell step.
            if last_point.dist(from) > 0.5 && clear_line(g, from, last_point) {
                out.push(last_point);
                return true;
            }
            return false;
        }

        // Keep only the cells where the direction changes, then string-pull: from each
        // anchor jump to the farthest corner in direct line of sight.
        self.corners.clear();
        let count = self.cells.len();
        for i in 0..count {
            let turn = i + 1 == count || {
                let (ax, ay) = if i == 0 { (sx, sy) } else { self.cells[i - 1] };
                let (bx, by) = self.cells[i];
                let (cx, cy) = self.cells[i + 1];
                (bx - ax, by - ay) != (cx - bx, cy - by)
            };
            if turn {
                let p = if i + 1 == count { last_point } else { nav_center(self.cells[i].0, self.cells[i].1) };
                self.corners.push(p);
            }
        }
        let mut anchor = from;
        let mut i = 0;
        let m = self.corners.len();
        while i < m {
            let mut j = m - 1;
            while j > i && !clear_line(g, anchor, self.corners[j]) {
                j -= 1;
            }
            // Even the next corner can be hidden behind a rounded shape; fall back to it
            // anyway (A* guarantees the cells between are free).
            let p = self.corners[j];
            out.push(p);
            anchor = p;
            i = j + 1;
        }
        true
    }
}

/// Can a character walk in a straight line from `a` to `b`?
pub fn clear_line(g: &impl Grid, a: Vec2, b: Vec2) -> bool {
    let d = b - a;
    let len = d.len();
    let steps = (len / 4.0).ceil().max(1.0) as i32;
    for k in 1..=steps {
        let p = a + d * (k as f32 / steps as f32);
        if blocked(g, p, RADIUS) {
            return false;
        }
    }
    true
}

/// Best spot to stand when using something: a free point inside its interaction zone,
/// preferring the front (south of `front_y`, where the object faces the viewer) and then
/// the spot closest to where the child already is. `None` if nowhere in the zone fits.
pub fn approach_point(g: &impl Grid, zone: &Shape, front_y: f32, from: Vec2) -> Option<Vec2> {
    if zone.contains(from) && !blocked(g, from, RADIUS) {
        return Some(from);
    }
    let b = zone.bounds();
    let (x0, y0) = nav_cell(Vec2::new(b.x0, b.y0));
    let (x1, y1) = nav_cell(Vec2::new(b.x1, b.y1));
    let mut best: Option<(Vec2, f32)> = None;
    for cy in y0..=y1 {
        for cx in x0..=x1 {
            let p = nav_center(cx, cy);
            if !zone.contains(p) || !g.nav_free(cx, cy) {
                continue;
            }
            // "Front" = clearly south of the ground line, not merely beside the object.
            let behind = if p.y < front_y + NAV { TILE * 1.25 } else { 0.0 };
            let cost = p.dist(from) + behind;
            if best.map_or(true, |(_, c)| cost < c) {
                best = Some((p, cost));
            }
        }
    }
    best.map(|(p, _)| p)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::map::test_grid::AsciiGrid;

    fn walk_ok(g: &AsciiGrid, from: Vec2, path: &[Vec2]) {
        let mut a = from;
        for &p in path {
            assert!(clear_line(g, a, p), "segment {a:?}->{p:?} crosses something");
            a = p;
        }
    }

    #[test]
    fn finds_path_around_wall() {
        let g = AsciiGrid::new(&[".....", ".###.", ".....", "....."]);
        let mut nav = Navigator::default();
        let mut out = Vec::new();
        let from = Vec2::tile_center(2, 0);
        let to = Vec2::tile_center(2, 2);
        assert!(nav.find(&g, from, to, &mut out));
        assert!(nav.reached);
        assert_eq!(*out.last().unwrap(), to);
        walk_ok(&g, from, &out);
    }

    #[test]
    fn unreachable_goal_goes_to_closest_point() {
        let g = AsciiGrid::new(&["..#..", "..#..", "..#.."]);
        let mut nav = Navigator::default();
        let mut out = Vec::new();
        assert!(nav.find(&g, Vec2::tile_center(0, 1), Vec2::tile_center(4, 1), &mut out));
        assert!(!nav.reached);
        let end = *out.last().unwrap();
        assert!(end.x > 2.0 * TILE - RADIUS - NAV && end.x < 2.0 * TILE, "stops next to the wall: {end:?}");
    }

    #[test]
    fn tap_on_a_trunk_walks_next_to_it() {
        let g = AsciiGrid::new(&["......", "......", "......"]).with("circle 144 72 9");
        let mut nav = Navigator::default();
        let mut out = Vec::new();
        assert!(nav.find(&g, Vec2::new(30.0, 72.0), Vec2::new(144.0, 72.0), &mut out));
        let end = *out.last().unwrap();
        assert!(!blocked(&g, end, RADIUS));
        assert!(end.dist(Vec2::new(144.0, 72.0)) < 9.0 + RADIUS + NAV * 1.5, "{end:?}");
    }

    #[test]
    fn path_threads_between_close_props() {
        // Two lamp posts 40 apart leave a 26-unit gap: wider than a child (20).
        let g = AsciiGrid::new(&["......", "......", "......"]).with("circle 124 72 7").with("circle 164 72 7");
        let mut nav = Navigator::default();
        let mut out = Vec::new();
        let from = Vec2::new(144.0, 20.0);
        let to = Vec2::new(144.0, 130.0);
        assert!(nav.find(&g, from, to, &mut out));
        assert!(nav.reached);
        walk_ok(&g, from, &out);
        assert!(out.len() <= 2, "goes straight through the gap: {out:?}");
    }

    #[test]
    fn straight_paths_are_single_segment() {
        let g = AsciiGrid::new(&["........"]);
        let mut nav = Navigator::default();
        let mut out = Vec::new();
        nav.find(&g, Vec2::tile_center(0, 0), Vec2::tile_center(7, 0), &mut out);
        assert_eq!(out.len(), 1);
    }

    #[test]
    fn approach_prefers_front() {
        let g = AsciiGrid::new(&["......", "......", "......"]).with("rect 108 80 180 92");
        let zone = Shape::parse("rect 84 56 204 116".split_whitespace()).unwrap();
        let p = approach_point(&g, &zone, 86.0, Vec2::new(260.0, 86.0)).unwrap();
        assert!(p.y > 92.0, "front chosen: {p:?}");
        assert!(!blocked(&g, p, RADIUS));
    }

    #[test]
    fn reuses_buffers_across_many_calls() {
        let g = AsciiGrid::new(&["..........", "..........", ".........."]);
        let mut nav = Navigator::default();
        let mut out = Vec::with_capacity(16);
        for i in 0..300 {
            nav.find(&g, Vec2::tile_center(0, i % 3), Vec2::tile_center(9, 2 - i % 3), &mut out);
            assert!(!out.is_empty());
        }
    }
}
