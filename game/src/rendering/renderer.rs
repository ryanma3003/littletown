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
use crate::activities::farm_care::Animal;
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

        let mut ride = None;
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
            let kind = self.data.props[p.kind].id.as_str();
            if kind == "hiding_spot" && !self.seeking_friend() {
                continue;
            }
            let mut state = p.state;
            let mut timing = 0.0;
            let frame = match kind {
                "farm_yard" => {
                    let variant = &self.data.scenes[self.scene.index].props[i].variant;
                    if let Some(animal) = Animal::parse(variant) {
                        timing = p.timer;
                        let eggs = if animal == Animal::Hen { self.collected_eggs() as u8 } else { 0 };
                        let motion = if timing > 0.0 { p.state } else { 0 };
                        state = self.care_flags(animal) as u8 | (eggs << 2) | (motion << 4);
                    }
                    time as f32
                }
                "trail_orange" | "trail_blue" | "trail_yellow" => prop_frame(time, 10.0) % 12.0,
                "boat_launch" if state != 0 => {
                    let duration = crate::activities::workshop::FLOAT_SECONDS;
                    (1.0 - p.timer / duration).clamp(0.0, 1.0)
                }
                "trail_bird" => prop_frame(time, 5.0) % 10.0,
                "wardrobe" | "house_home" | "house_school" | "house_bakery" | "house_clinic" if state != 0 => {
                    let duration = if kind == "wardrobe" { 0.35 } else { crate::core::game_state::FADE };
                    let progress = match state { 3 => 1.0 - p.timer/duration, 4 => p.timer/duration, _ => 1.0 };
                    (7.0 * progress.clamp(0.0,1.0)).round()
                }
                "sofa" | "bench" if self.player.ride == Some(i) => {
                    let offset = self.player.mover.pos.x - p.anchor.x;
                    let cushion = if offset < -14.0 { 0 } else if offset > 14.0 { 2 } else { 1 };
                    ride = Some((i, p.anchor.x, p.sort_y + 0.1, cushion * 2 + self.player.anim.frame() as u32));
                    flags &= !FLAG_OCCLUDING;
                    0.0
                }
                "waiting_chairs" if self.player.ride == Some(i) => {
                    let cushion = u32::from(self.player.mover.pos.x >= p.anchor.x);
                    ride = Some((i, p.anchor.x, p.sort_y + 0.1, cushion * 2 + self.player.anim.frame() as u32));
                    flags &= !FLAG_OCCLUDING;
                    0.0
                }
                "swings" | "seesaw" | "slide" if state != 0 => {
                    let elapsed=(3.0-p.timer).max(0.0);
                    let phase = if kind=="slide" { (elapsed*8.0) as u32 } else { (elapsed*16.0) as u32 % 24 };
                    if self.player.ride == Some(i) {
                        ride = Some((i, p.anchor.x, p.sort_y+0.1, phase));
                    }
                    phase as f32
                }
                "sandbox_toys" if state != 0 => prop_frame(time,8.0)%12.0,
                "duck" if state != 0 => (7.0*(1.0-p.timer/0.55)).clamp(0.0,7.0).round(),
                "fridge" if state != 0 => (7.0*((1.6-p.timer)/0.3).min(p.timer/0.3).clamp(0.0,1.0)).round(),
                "easel" | "color_easel" if state != 0 => (7.0*(1.0-p.timer/1.6)).clamp(0.0,7.0).round(),
                "easel" if self.npcs.iter().any(|n| n.scene == Some(self.scene.index) && self.data.npcs[n.def].id == "luna"
                    && n.anim.anim == crate::character::animation::Anim::Work && n.mover.pos.dist(p.anchor)<TILE*1.8) => {
                    state=1; prop_frame(time,3.0)%8.0
                }
                "kitchen_sink" | "clinic_sink" | "stove" if state != 0 => prop_frame(time,10.0)%8.0,
                "fountain" => prop_frame(time,10.0)%12.0,
                "oven" | "deco_fishbowl" => prop_frame(time,4.0),
                _ => 0.0
            };
            self.entries.push(RenderEntry {
                kind: KIND_PROP,
                id: i as f32,
                x: p.anchor.x,
                y: p.anchor.y,
                dir: timing,
                anim: state as f32,
                frame,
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

        // The occupied bed already shows the child under the quilt.
        if !(self.transition.sleep && matches!(self.transition.fade,
            crate::core::game_state::Fade::Sleeping | crate::core::game_state::Fade::Out)) {
            let mut pflags = 0;
            if self.player.carrying.is_some() {
                pflags |= FLAG_CARRY;
            }
            if ride.is_some() { pflags |= FLAG_RIDER; }
            self.entries.push(RenderEntry {
                kind: KIND_PLAYER,
                id: ride.map_or(0.0, |r|r.0 as f32),
                x: ride.map_or(player.x, |r|r.1),
                y: ride.map_or(player.y, |r|r.2),
                dir: self.player.mover.dir as u8 as f32,
                anim: self.player.anim.anim as u8 as f32,
                frame: ride.map_or(self.player.anim.frame() as f32, |r|r.3 as f32),
                flags: pflags as f32,
            });
        }

        let scene_idx = self.scene.index;
        for (i, n) in self.npcs.iter().enumerate() {
            if n.scene != Some(scene_idx) {
                continue;
            }
            let pos = n.mover.prev.lerp(n.mover.pos, alpha);
            let npc_id = self.data.npcs[n.def].id.as_str();
            let social = crate::activities::friends::FRIENDS.contains(&npc_id);
            let smooth_walk = social || matches!(npc_id, "leo" | "grandpa_henry" | "oscar" | "clara" | "hazel" | "workshop_beaver");
            let (half_width, height) = if npc_id == "oscar" { (TILE * 2.0, TILE * 4.0) } else { (TILE, TILE * 3.0) };
            if !visible(pos.x, pos.y, half_width, height) {
                continue;
            }
            let mut flags = 0;
            // Expressive poses are drawn facing the camera.
            let seated = self.cafe.customer_of(i).is_some_and(|c| matches!(self.cafe.customers[c].phase,
                crate::activities::serving::Phase::Waiting | crate::activities::serving::Phase::Eating));
            let dir = if !seated && n.anim.anim.front_only() { 0 } else { n.mover.dir as u8 };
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
                frame: {
                    use crate::character::animation::{Anim, NPC_WALK_FPS, NPC_WALK_FRAMES};
                    let anim = n.anim.anim;
                    let (count, fps) = match (npc_id, anim) {
                        (_, Anim::Walk) if smooth_walk => (NPC_WALK_FRAMES * 2, NPC_WALK_FPS * 2.0),
                        (_, Anim::Interact | Anim::Work) if social => (12, 8.0),
                        (_, Anim::Wave | Anim::Happy) if social => (12, 10.0),
                        (_, Anim::Idle) if social => (16, 8.0),
                        ("leo" | "clara" | "hazel" | "workshop_beaver", Anim::Work) => (16, 12.0),
                        ("grandpa_henry" | "oscar", Anim::Work) => (24, 16.0),
                        ("oscar", Anim::Interact) => (12, 8.0),
                        ("leo" | "grandpa_henry" | "oscar" | "clara" | "hazel" | "workshop_beaver", Anim::Wave | Anim::Happy) => (12, 10.0),
                        ("leo" | "grandpa_henry" | "oscar" | "clara" | "hazel" | "workshop_beaver", Anim::Idle) => (16, 8.0),
                        ("mimi", Anim::Work) => (12, 8.0),
                        ("benny", Anim::Wave) => (8, 9.0),
                        ("benny", Anim::Work) => (4, 5.0),
                        (_, Anim::Walk) => (NPC_WALK_FRAMES, NPC_WALK_FPS),
                        _ => (anim.frames(), anim.fps()),
                    };
                    // Match the denser walk samples to the interpolated world position.
                    let t = if smooth_walk && anim == Anim::Walk {
                        let distance = n.mover.prev.dist(n.mover.pos) * (1.0 - alpha);
                        (n.anim.t - distance / crate::npc::npc::NPC_SPEED).max(0.0)
                    } else {
                        n.anim.t
                    };
                    ((t * fps) as u32 % count as u32) as f32
                },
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
        h[11] = self.time.day_phase as f32;
        h[12] = u8::from(self.time.raining(self.settings.weather)) as f32;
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
        // tree_round at (13,16): stand just north of its trunk, under the canopy
        g.enter_scene(town, crate::core::math::Vec2::new(13.5 * 48.0, 17.0 * 48.0 - 26.0), crate::character::movement::Dir::Up);
        g.frame(16.7);
        let tree = g
            .entries
            .iter()
            .find(|e| e.kind == KIND_PROP && g.data.props[g.scene.props[e.id as usize].kind].id == "tree_round" && (e.x - 13.5 * 48.0).abs() < 1.0)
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
                .position(|e| e.kind == KIND_PROP && g.data.props[g.scene.props[e.id as usize].kind].id == "tree_round" && (e.x - 13.5 * 48.0).abs() < 1.0)
                .unwrap();
            pi < ti
        };
        assert!(order(&mut g, Vec2::new(13.5 * 48.0, 17.0 * 48.0 - 24.0)), "north of the trunk: behind the tree");
        assert!(!order(&mut g, Vec2::new(13.5 * 48.0, 17.0 * 48.0 + 14.0)), "south of the trunk: in front");
    }
}
