//! Character collision: a circle at the feet against ground tiles and prop shapes.
//!
//! Movement is sub-stepped and every step resolves overlaps by pushing the circle out
//! along the contact normal. That slides characters smoothly along walls and around round
//! trunks and posts (no snagging on corners) — important for small children using the
//! joystick. A step that cannot be resolved (a gap narrower than the character) is
//! refused, so a character never ends up inside anything.

use super::map::Grid;
use super::shape::Shape;
use crate::core::math::{Rect, Vec2, TILE};

/// Character collision radius at the feet (world units): about half the stance width.
pub const RADIUS: f32 = 10.0;

/// Largest push needed to free a circle at `p`, considering tiles and obstacles.
fn deepest_push(g: &(impl Grid + ?Sized), p: Vec2, r: f32, fallback: Vec2) -> Option<Vec2> {
    let mut best: Option<Vec2> = None;
    let mut keep = |d: Vec2| {
        if best.map_or(true, |b| d.len() > b.len()) {
            best = Some(d);
        }
    };
    let tx0 = ((p.x - r) / TILE).floor() as i32;
    let tx1 = ((p.x + r) / TILE).floor() as i32;
    let ty0 = ((p.y - r) / TILE).floor() as i32;
    let ty1 = ((p.y + r) / TILE).floor() as i32;
    for ty in ty0..=ty1 {
        for tx in tx0..=tx1 {
            if g.solid(tx, ty) {
                let tile = Shape::Rect(Rect::new(tx as f32 * TILE, ty as f32 * TILE, (tx + 1) as f32 * TILE, (ty + 1) as f32 * TILE));
                if let Some(d) = tile.push_out(p, r, fallback) {
                    keep(d);
                }
            }
        }
    }
    g.obstacles(Rect::around(p, r, r), &mut |s| {
        if let Some(d) = s.push_out(p, r, fallback) {
            keep(d);
        }
    });
    best
}

/// Does a circle at `p` overlap any solid tile or obstacle?
pub fn blocked(g: &(impl Grid + ?Sized), p: Vec2, r: f32) -> bool {
    deepest_push(g, p, r, Vec2::new(0.0, 1.0)).is_some()
}

/// Move a circle out of overlaps. `None` if it cannot be freed (squeezed between shapes).
fn resolve(g: &impl Grid, mut p: Vec2, r: f32, fallback: Vec2) -> Option<Vec2> {
    for _ in 0..6 {
        match deepest_push(g, p, r, fallback) {
            None => return Some(p),
            // A hair extra so float error never leaves us touching.
            Some(d) => p = p + d + d.normalized() * 0.01,
        }
    }
    None
}

/// Move by `delta`, sliding along walls and around obstacles. Returns the new position.
pub fn move_and_slide(g: &impl Grid, pos: Vec2, delta: Vec2, r: f32) -> Vec2 {
    let mut p = pos;
    // Sub-step so fast moves never tunnel through a thin post.
    let steps = ((delta.len() / (r * 0.4)).ceil() as i32).max(1);
    let d = delta * (1.0 / steps as f32);
    let back = d.normalized() * -1.0;
    for _ in 0..steps {
        match resolve(g, p + d, r, back) {
            // Never let the push carry us further than we tried to move (no popping
            // through to the far side of something).
            Some(q) if q.dist(p) <= d.len() * 1.5 + 0.05 => p = q,
            _ => {
                // Squeezed: try the two axes on their own before giving up this step.
                let x = Vec2::new(p.x + d.x, p.y);
                let y = Vec2::new(p.x, p.y + d.y);
                if !blocked(g, x, r) {
                    p = x;
                } else if !blocked(g, y, r) {
                    p = y;
                } else {
                    break;
                }
            }
        }
    }
    p
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::map::test_grid::AsciiGrid;

    #[test]
    fn walls_stop_movement() {
        let g = AsciiGrid::new(&["....", "..#.", "...."]);
        let start = Vec2::tile_center(0, 1);
        let end = move_and_slide(&g, start, Vec2::new(200.0, 0.0), RADIUS);
        assert!(end.x <= 2.0 * TILE - RADIUS + 0.05, "{end:?}");
        assert!(!blocked(&g, end, RADIUS));
    }

    #[test]
    fn diagonal_slides_along_wall() {
        let g = AsciiGrid::new(&["####", "....", "...."]);
        let start = Vec2::tile_center(1, 1);
        let end = move_and_slide(&g, start, Vec2::new(30.0, -30.0), RADIUS);
        assert!(end.x > start.x + 29.0, "x motion kept: {end:?}");
        assert!(end.y >= TILE + RADIUS - 0.05);
    }

    #[test]
    fn never_tunnels() {
        let g = AsciiGrid::new(&["..#.."]);
        let end = move_and_slide(&g, Vec2::tile_center(0, 0), Vec2::new(1000.0, 0.0), RADIUS);
        assert!(end.x < 2.0 * TILE);
        // Nor through a thin post.
        let g = AsciiGrid::new(&["......"]).with("circle 144 24 3");
        let end = move_and_slide(&g, Vec2::new(24.0, 24.0), Vec2::new(400.0, 0.0), RADIUS);
        assert!(end.x < 144.0, "{end:?}");
    }

    #[test]
    fn walking_into_a_trunk_slides_around_it() {
        // Head-on (slightly off-centre) into a round trunk: the child curves around it
        // instead of getting stuck.
        let g = AsciiGrid::new(&["......", "......", "......"]).with("circle 144 72 9");
        let mut p = Vec2::new(60.0, 73.0);
        for _ in 0..120 {
            p = move_and_slide(&g, p, Vec2::new(2.5, 0.0), RADIUS);
            assert!(!blocked(&g, p, RADIUS));
        }
        assert!(p.x > 170.0, "got past the trunk: {p:?}");
    }

    #[test]
    fn small_shapes_leave_room_beside_them() {
        // A bench footprint 72×12: the child walks right past its end and behind it.
        let g = AsciiGrid::new(&["......", "......", "......"]).with("rect 108 80 180 92");
        assert!(!blocked(&g, Vec2::new(144.0, 69.0), RADIUS), "just behind the bench");
        assert!(!blocked(&g, Vec2::new(191.0, 86.0), RADIUS), "just past its end");
        assert!(blocked(&g, Vec2::new(144.0, 86.0), RADIUS));
    }
}
