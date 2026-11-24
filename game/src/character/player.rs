//! The child's character: movement, current target and pose.

use super::animation::{Anim, AnimState};
use super::movement::{Dir, Mover};
use crate::activities::cooking::Dish;
use crate::core::math::{Rect, Vec2};

/// Walking speed in world units per second (~3 tiles/s: calm but not sluggish).
pub const PLAYER_SPEED: f32 = 150.0;

/// The child's sprite box around the feet (see `CHARACTER_SPEC` in characters.js):
/// 72 units tall incl. hair, about 30 wide.
pub const VISUAL: Rect = Rect::new(-15.0, -74.0, 15.0, 0.0);

/// What a tap or the interact button is aimed at.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Target {
    Npc(usize),
    Prop(usize),
    Item(usize),
}

#[derive(Debug)]
pub struct Player {
    pub mover: Mover,
    pub anim: AnimState,
    /// Timed pose (happy jump, eating, sitting …) and seconds left.
    pub pose: Option<(Anim, f32)>,
    /// Walking towards this to use it on arrival.
    pub target: Option<Target>,
    pub ride: Option<usize>,
    pub carrying: Option<Dish>,
    step_t: f32,
}

impl Player {
    pub fn new(pos: Vec2) -> Player {
        Player { mover: Mover::new(pos, PLAYER_SPEED), anim: AnimState::default(), pose: None, target: None, ride: None, carrying: None, step_t: 0.0 }
    }

    pub fn pose(&mut self, anim: Anim, seconds: f32) {
        self.ride = None;
        self.pose = Some((anim, seconds));
        if anim.front_only() {
            self.mover.dir = Dir::Down;
        }
        self.anim.set(anim);
    }

    /// True while a pose should keep the child in place.
    pub fn busy(&self) -> bool {
        self.pose.is_some()
    }

    pub fn cancel_pose(&mut self) {
        self.pose = None;
        self.ride = None;
    }

    /// Choose the animation for this step. Returns true when a footstep sound is due.
    pub fn update_anim(&mut self, moving: bool, dt: f32) -> bool {
        if let Some((a, left)) = self.pose.as_mut() {
            *left -= dt;
            let a = *a;
            if *left <= 0.0 {
                self.cancel_pose();
            } else {
                self.anim.set(a);
                self.anim.update(dt);
                return false;
            }
        }
        let carrying = self.carrying.is_some();
        let a = match (moving, carrying) {
            (true, true) => Anim::CarryWalk,
            (true, false) => Anim::Walk,
            (false, true) => Anim::CarryIdle,
            (false, false) => Anim::Idle,
        };
        self.anim.set(a);
        self.anim.update(dt);
        if moving {
            self.step_t += dt;
            if self.step_t >= 0.3 {
                self.step_t = 0.0;
                return true;
            }
        } else {
            self.step_t = 0.25;
        }
        false
    }
}
