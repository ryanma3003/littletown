//! Gameplay validation in the collision lab (`web/dev/scenes/lab.txt`): one tree, bench,
//! lamp, signpost, table, easel and some decorations with open space around each.
//! The same yard is playable in the browser at `/dev/lab.html`.

use crate::character::movement::Dir;
use crate::character::player::Target;
use crate::core::game_state::{test_game, IN_MOVE_X, IN_MOVE_Y};
use crate::core::math::{Vec2, TILE};
use crate::data::{DataKind, GameData};
use crate::rendering::sprites::{KIND_PLAYER, KIND_PROP};
use crate::world::collision::{blocked, RADIUS};
use crate::world::navigation::clear_line;
use crate::Game;

fn lab() -> Game {
    let mut g = test_game();
    g.data.load(DataKind::Scene, include_str!("../../../web/dev/scenes/lab.txt")).unwrap();
    let s = g.data.scene_index("lab").unwrap();
    g.enter_scene(s, Vec2::tile_center(8, 11), Dir::Down);
    g
}

fn prop(g: &Game, id: &str) -> usize {
    g.scene.props.iter().position(|p| g.data.props[p.kind].id == id).unwrap_or_else(|| panic!("{id} in lab"))
}

/// Run the simulation, asserting the child is never inside anything.
fn run(g: &mut Game, secs: f32) {
    for _ in 0..(secs * 60.0) as usize {
        g.frame(1000.0 / 60.0);
        assert!(!blocked(&g.scene, g.player.mover.pos, RADIUS), "inside a solid at {:?}", g.player.mover.pos);
    }
}

fn stick(g: &mut Game, d: Vec2) {
    g.input[IN_MOVE_X] = d.x;
    g.input[IN_MOVE_Y] = d.y;
}

const SOLID_PROPS: [&str; 6] = ["tree_round", "bench", "lamp", "signpost", "dining_table", "easel"];

/// Bounds of a prop's physical shapes in world space.
fn body(g: &Game, i: usize) -> crate::core::math::Rect {
    let p = &g.scene.props[i];
    g.data.props[p.kind].solid_bounds().unwrap().offset(p.anchor)
}

#[test]
fn walks_around_every_object() {
    let mut g = lab();
    for id in SOLID_PROPS {
        let i = prop(&g, id);
        let b = body(&g, i);
        let c = b.center();
        let m = RADIUS + 14.0;
        // Four points around the physical body (not the sprite): N, E, S, W.
        let around = [
            Vec2::new(c.x, b.y0 - m),
            Vec2::new(b.x1 + m, c.y),
            Vec2::new(c.x, b.y1 + m),
            Vec2::new(b.x0 - m, c.y),
        ];
        for k in 0..4 {
            let from = around[k];
            let to = around[(k + 2) % 4];
            assert!(!blocked(&g.scene, from, RADIUS), "{id}: {from:?} next to it is free");
            g.player.mover.teleport(from);
            let mut path = Vec::new();
            assert!(g.nav.find(&g.scene, from, to, &mut path), "{id}: path {k}");
            assert!(g.nav.reached, "{id}: other side reachable from side {k}");
            let mut a = from;
            for &p in &path {
                assert!(clear_line(&g.scene, a, p), "{id}: segment crosses a solid");
                a = p;
            }
            g.player.mover.path = path;
            g.player.mover.path_i = 0;
            run(&mut g, 5.0);
            assert!(g.player.mover.pos.dist(to) < 2.0, "{id}: walked round to {to:?}, at {:?}", g.player.mover.pos);
        }
    }
}

#[test]
fn approaching_from_four_directions_stops_at_the_physical_object_not_its_sprite() {
    let mut g = lab();
    for id in SOLID_PROPS {
        let i = prop(&g, id);
        let b = body(&g, i);
        let c = b.center();
        for (dir, from) in [
            (Vec2::new(0.0, 1.0), Vec2::new(c.x, b.y0 - 40.0)),
            (Vec2::new(0.0, -1.0), Vec2::new(c.x, b.y1 + 40.0)),
            (Vec2::new(1.0, 0.0), Vec2::new(b.x0 - 40.0, c.y)),
            (Vec2::new(-1.0, 0.0), Vec2::new(b.x1 + 40.0, c.y)),
        ] {
            g.player.mover.teleport(from);
            stick(&mut g, dir);
            run(&mut g, 1.5);
            stick(&mut g, Vec2::ZERO);
            let p = g.player.mover.pos;
            // Stopped (or slid) right at the shape: within a few units of touching it.
            let gap = b.expand(RADIUS + 3.0);
            assert!(gap.contains(p) || p.dist(from) > 60.0, "{id} from {dir:?}: stopped too early at {p:?} (body {b:?})");
            // Coming from behind, the child walks into the area covered by the sprite
            // (canopy, backrest, painting): the drawing itself never blocks.
            let v = g.scene.props[i].visual;
            assert!(v.contains(p) || dir.y <= 0.0, "{id} from {dir:?}: stopped by the sprite at {p:?} {v:?}");
        }
    }
}

#[test]
fn passes_beside_and_behind_the_bench_and_in_front_of_it() {
    let mut g = lab();
    let i = prop(&g, "bench");
    let pr = g.scene.props[i].clone();
    let b = body(&g, i);
    // Behind (north of the legs), in front (south) and along both ends.
    for y in [b.y0 - RADIUS - 2.0, b.y1 + RADIUS + 2.0] {
        g.player.mover.teleport(Vec2::new(b.x0 - 40.0, y));
        stick(&mut g, Vec2::new(1.0, 0.0));
        run(&mut g, 1.6);
        stick(&mut g, Vec2::ZERO);
        assert!(g.player.mover.pos.x > b.x1 + 20.0, "walked the whole length at y={y}: {:?}", g.player.mover.pos);
        assert!((g.player.mover.pos.y - y).abs() < 1.0, "straight line, no snagging");
    }
    // Drawn behind it when behind, in front when in front.
    let order = |g: &mut Game, p: Vec2| {
        g.player.mover.teleport(p);
        g.frame(16.7);
        let pi = g.entries.iter().position(|e| e.kind == KIND_PLAYER).unwrap();
        let bi = g.entries.iter().position(|e| e.kind == KIND_PROP && e.id as usize == i).unwrap();
        pi < bi
    };
    assert!(order(&mut g, Vec2::new(pr.anchor.x, b.y0 - RADIUS - 1.0)), "behind the bench: drawn first");
    assert!(!order(&mut g, Vec2::new(pr.anchor.x, b.y1 + RADIUS + 1.0)), "in front: drawn after");
    // Standing just behind it, the child's legs are inside the bench's sprite box: the overlap
    // is real and depth sorting (not collision) decides who is drawn on top.
    assert!(pr.visual.contains(Vec2::new(pr.anchor.x, b.y0 - RADIUS - 1.0 - 10.0)));
}

#[test]
fn walks_behind_and_in_front_of_the_tree() {
    let mut g = lab();
    let i = prop(&g, "tree_round");
    let t = g.scene.props[i].clone();
    for (y, behind) in [(t.anchor.y - 30.0, true), (t.anchor.y + 14.0, false)] {
        g.player.mover.teleport(Vec2::new(t.anchor.x - 60.0, y));
        stick(&mut g, Vec2::new(1.0, 0.0));
        let mut saw = false;
        for _ in 0..90 {
            g.frame(1000.0 / 60.0);
            let p = g.player.mover.pos;
            if (p.x - t.anchor.x).abs() < 10.0 {
                let pi = g.entries.iter().position(|e| e.kind == KIND_PLAYER).unwrap();
                let ti = g.entries.iter().position(|e| e.kind == KIND_PROP && e.id as usize == i).unwrap();
                assert_eq!(pi < ti, behind, "y={y}");
                saw = true;
            }
        }
        stick(&mut g, Vec2::ZERO);
        assert!(saw, "passed the trunk at y={y}");
    }
}

#[test]
fn every_interactive_object_is_usable_from_every_side() {
    let mut g = lab();
    for id in ["bench", "signpost", "easel"] {
        let i = prop(&g, id);
        let b = body(&g, i);
        let c = b.center();
        for from in [Vec2::new(c.x, b.y0 - 70.0), Vec2::new(c.x, b.y1 + 70.0), Vec2::new(b.x0 - 70.0, c.y), Vec2::new(b.x1 + 70.0, c.y)] {
            if blocked(&g.scene, from, RADIUS) {
                continue;
            }
            g.player.mover.teleport(from);
            g.player.cancel_pose();
            g.puzzle = None;
            g.events.clear();
            g.go_to_target(Target::Prop(i));
            run(&mut g, 4.0);
            let ev = g.events.as_str().to_string();
            let used = ev.contains("routine rest") || ev.contains("open map") || ev.contains("activity colors");
            assert!(used, "{id} from {from:?}: not used ({ev}), child at {:?}", g.player.mover.pos);
        }
    }
}

#[test]
fn never_gets_stuck_tapping_around_the_yard() {
    let mut g = lab();
    let mut rng = crate::core::rng::Rng::new(77);
    let (w, h) = (g.scene.w as f32 * TILE, g.scene.h as f32 * TILE);
    for _ in 0..120 {
        let p = Vec2::new(rng.unit() * w, rng.unit() * h);
        g.player.target = None;
        g.tap(p);
        // Taps may hit a prop (then the child walks to use it): either way the walk ends.
        let mut t = 0.0;
        while (g.player.mover.has_path() || g.player.target.is_some()) && t < 12.0 {
            run(&mut g, 0.25);
            t += 0.25;
        }
        assert!(t < 12.0, "walk to {p:?} never finished, at {:?}", g.player.mover.pos);
        g.player.cancel_pose();
        g.puzzle = None;
    }
}

#[test]
fn collision_is_much_smaller_than_the_sprite_for_every_object() {
    let d = GameData::for_tests();
    for k in &d.props {
        // Buildings are solid boxes; a bed lies on the floor seen from above, so its
        // drawing really is mostly footprint.
        if k.id.starts_with("house_") || k.id == "bed" {
            continue;
        }
        let solid: f32 = k.solids.iter().map(|s| s.area()).sum();
        let v = k.visual.area();
        assert!(solid <= v * 0.45, "{}: collision {solid:.0} vs sprite {v:.0}", k.id);
        if let Some(b) = k.solid_bounds() {
            assert!(b.x0 >= k.visual.x0 - 1.0 && b.x1 <= k.visual.x1 + 1.0, "{}: collision wider than the sprite", k.id);
            // Depth-sort line lies on the physical body.
            assert!(k.sort_dy >= b.y0 - 0.5 && k.sort_dy <= b.y1 + 0.5, "{}: sort line off the body", k.id);
        }
    }
}
