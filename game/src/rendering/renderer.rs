//! Builds the render header and depth-sorted entry list once per animation frame.
//!
//! * Culling: only entries whose visual box can intersect the view are written.
//! * Interpolation: moving things are drawn between their previous and current simulation
//!   positions (`alpha`), so motion is smooth on 120 Hz screens with a 60 Hz simulation.
//! * See-through: props whose sprite covers the child while the child stands behind their
//!   ground line get `FLAG_OCCLUDING` so the renderer can fade them and the child never
//!   loses sight of their character.
//! * Depth: entries are ordered by their ground line (feet / prop `sort` line), not by
//!   where their sprite starts.

use super::animation::prop_frame;
use super::sprites::*;
use crate::character::player::Target;
use crate::core::game_state::Game;
use crate::core::math::{Rect, TILE};
use crate::world::depth_sort;

impl Game {
    pub fn build_render_list(&mut self) -> usize {
        let alpha = self.time.alpha();
        let cam = self.camera.top_left(alpha);
        let view = self.camera.view;
        let screen = Rect::new(cam.x, cam.y, cam.x + view.x, cam.y + view.y).expand(TILE);
        let visible = |x: f32, y: f32, half_w: f32, height: f32| screen.overlaps(&Rect::new(x - half_w, y - height, x + half_w, y + 1.0));

        self.entries.clear();
        self.overlay.clear();
        let player = self.player.mover.prev.lerp(self.player.mover.pos, alpha);
        let highlight = self.hint.1;
        let time = self.time.sim_time;

        let child = crate::character::player::VISUAL.offset(player);
        for (i, p) in self.scene.props.iter().enumerate() {
            if !p.visible || !screen.overlaps(&p.visual) {
                continue;
            }
            let mut flags = 0;
            // Only when the prop actually hides the child's head (a low bench in front of
            // the legs does not need fading).
            let hides_head = p.visual.y0 < child.y0 + child.h() * 0.4;
            if p.sort_y > player.y && hides_head && child.intersection(&p.visual).area() > child.area() * 0.25 {
                flags |= FLAG_OCCLUDING;
            }
            if highlight == Some(Target::Prop(i)) {
                flags |= FLAG_HIGHLIGHT;
            }
            self.entries.push(RenderEntry {
                kind: KIND_PROP,
                id: i as f32,
                x: p.anchor.x,
                y: p.anchor.y,
                dir: 0.0,
                anim: p.state as f32,
                frame: prop_frame(time, 4.0),
                flags: flags as f32,
            });
        }

        for (i, it) in self.scene.items.iter().enumerate() {
            if it.present && visible(it.pos.x, it.pos.y, TILE, TILE) {
                self.entries.push(RenderEntry {
                    kind: KIND_ITEM,
                    id: i as f32,
                    x: it.pos.x,
                    y: it.pos.y,
                    dir: 0.0,
                    anim: 0.0,
                    frame: prop_frame(time, 2.0),
                    flags: 0.0,
                });
            }
        }

        let mut pflags = 0;
        if self.player.carrying.is_some() {
            pflags |= FLAG_CARRY;
        }
        self.entries.push(RenderEntry {
            kind: KIND_PLAYER,
            id: 0.0,
            x: player.x,
            y: player.y,
            dir: self.player.mover.dir as u8 as f32,
            anim: self.player.anim.anim as u8 as f32,
            frame: self.player.anim.frame() as f32,
            flags: pflags as f32,
        });

        let scene_idx = self.scene.index;
        for (i, n) in self.npcs.iter().enumerate() {
            if n.scene != Some(scene_idx) {
                continue;
            }
            let pos = n.mover.prev.lerp(n.mover.pos, alpha);
            if !visible(pos.x, pos.y, TILE, TILE * 3.0) {
                continue;
            }
            let mut flags = 0;
            // Expressive poses are drawn facing the camera.
            let dir = if n.anim.anim.front_only() { 0 } else { n.mover.dir as u8 };
            if highlight == Some(Target::Npc(i)) {
                flags |= FLAG_HIGHLIGHT;
            }
            self.entries.push(RenderEntry {
                kind: KIND_NPC,
                id: i as f32,
                x: pos.x,
                y: pos.y,
                dir: dir as f32,
                anim: n.anim.anim as u8 as f32,
                frame: n.anim.frame() as f32,
                flags: flags as f32,
            });
            if let Some((b, _)) = n.bubble {
                let (anim, frame) = b.code();
                self.overlay.push(RenderEntry {
                    kind: KIND_BUBBLE,
                    id: i as f32,
                    x: pos.x,
                    y: pos.y,
                    dir: 0.0,
                    anim,
                    frame,
                    flags: 0.0,
                });
            }
        }

        let props = &self.scene.props;
        depth_sort::sort(&mut self.entries, |e| if e.kind == KIND_PROP { props[e.id as usize].sort_y } else { e.y });

        for e in &self.effects.list {
            if visible(e.pos.x, e.pos.y, TILE, TILE) {
                self.overlay.push(RenderEntry {
                    kind: KIND_EFFECT,
                    id: e.kind as u8 as f32,
                    x: e.pos.x,
                    y: e.pos.y,
                    dir: 0.0,
                    anim: 0.0,
                    frame: (e.age / e.life).clamp(0.0, 1.0),
                    flags: 0.0,
                });
            }
        }
        self.entries.extend_from_slice(&self.overlay);

        let h = &mut self.header;
        h[0] = self.entries.len() as f32;
        h[1] = cam.x;
        h[2] = cam.y;
        h[3] = self.transition.alpha();
        h[4] = self.scene.index as f32;
        h[5] = self.hint.0 as u8 as f32;
        h[6] = player.x;
        h[7] = player.y;
        h[8] = (time % 100_000.0) as f32;
        h[9] = if self.player.carrying.is_some() { 1.0 } else { -1.0 };
        h[10] = alpha;
        h[11] = 0.0;
        self.entries.len()
    }
}

#[cfg(test)]
mod tests {
    use crate::core::game_state::test_game;
    use crate::rendering::sprites::*;

    #[test]
    fn render_list_is_sorted_and_culled() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        g.enter_scene(town, crate::core::math::Vec2::tile_center(20, 17), crate::character::movement::Dir::Down);
        let n = g.frame(16.7);
        assert!(n > 0);
        let total_props = g.scene.props.len();
        let drawn_props = g.entries.iter().filter(|e| e.kind == KIND_PROP).count();
        assert!(drawn_props < total_props, "culling skipped off-screen props ({drawn_props}/{total_props})");
        let key = |e: &RenderEntry| if e.kind == KIND_PROP { g.scene.props[e.id as usize].sort_y } else { e.y };
        let ground: Vec<&RenderEntry> = g.entries.iter().filter(|e| e.kind < KIND_EFFECT).collect();
        for w in ground.windows(2) {
            assert!(key(w[0]) <= key(w[1]), "depth order");
        }
        assert_eq!(g.entries.iter().filter(|e| e.kind == KIND_PLAYER).count(), 1);
    }

    #[test]
    fn player_behind_a_tree_sees_through_it() {
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        // tree_round at (11,11): stand just north of its trunk, under the canopy
        g.enter_scene(town, crate::core::math::Vec2::new(11.5 * 48.0, 12.0 * 48.0 - 26.0), crate::character::movement::Dir::Up);
        g.frame(16.7);
        let tree = g
            .entries
            .iter()
            .find(|e| e.kind == KIND_PROP && g.data.props[g.scene.props[e.id as usize].kind].id == "tree_round" && (e.x - 11.5 * 48.0).abs() < 1.0)
            .unwrap();
        assert!(tree.flags as u32 & FLAG_OCCLUDING != 0);
    }

    #[test]
    fn walking_round_a_tree_switches_draw_order_at_the_trunk() {
        use crate::core::math::Vec2;
        let mut g = test_game();
        let town = g.data.scene_index("town").unwrap();
        let order = |g: &mut crate::Game, p: Vec2| {
            g.enter_scene(town, p, crate::character::movement::Dir::Down);
            g.frame(16.7);
            let pi = g.entries.iter().position(|e| e.kind == KIND_PLAYER).unwrap();
            let ti = g
                .entries
                .iter()
                .position(|e| e.kind == KIND_PROP && g.data.props[g.scene.props[e.id as usize].kind].id == "tree_round" && (e.x - 11.5 * 48.0).abs() < 1.0)
                .unwrap();
            pi < ti
        };
        assert!(order(&mut g, Vec2::new(11.5 * 48.0, 12.0 * 48.0 - 24.0)), "north of the trunk: behind the tree");
        assert!(!order(&mut g, Vec2::new(11.5 * 48.0, 12.0 * 48.0 + 14.0)), "south of the trunk: in front");
    }
}
