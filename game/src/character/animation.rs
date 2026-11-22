//! Character animation states. The table must match `ANIMS` in `web/scripts/art/characters.js`
//! (see docs/ARCHITECTURE.md, "Animation table").

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Anim {
    Idle = 0,
    Walk = 1,
    Interact = 2,
    Happy = 3,
    Surprised = 4,
    Eat = 5,
    Wave = 6,
    CarryIdle = 7,
    CarryWalk = 8,
    Work = 9,
    Sit = 10,
}

/// (frames, frames per second)
const TABLE: [(u8, f32); 11] = [
    (2, 2.0),
    (4, 8.0),
    (2, 6.0),
    (2, 5.0),
    (2, 4.0),
    (2, 4.0),
    (2, 5.0),
    (2, 2.0),
    (4, 8.0),
    (2, 3.0),
    (2, 2.0),
];

impl Anim {
    pub fn frames(self) -> u8 {
        TABLE[self as usize].0
    }
    pub fn fps(self) -> f32 {
        TABLE[self as usize].1
    }
    /// Expressive poses are only drawn facing the camera.
    pub fn front_only(self) -> bool {
        matches!(self, Anim::Happy | Anim::Surprised | Anim::Eat | Anim::Wave)
    }
}

#[derive(Clone, Copy, Debug)]
pub struct AnimState {
    pub anim: Anim,
    pub t: f32,
}

impl Default for AnimState {
    fn default() -> Self {
        AnimState { anim: Anim::Idle, t: 0.0 }
    }
}

impl AnimState {
    pub fn set(&mut self, a: Anim) {
        if self.anim != a {
            self.anim = a;
            self.t = 0.0;
        }
    }

    pub fn update(&mut self, dt: f32) {
        self.t += dt;
        // keep precision bounded during very long sessions
        if self.t > 3600.0 {
            self.t -= 3600.0;
        }
    }

    pub fn frame(&self) -> u8 {
        ((self.t * self.anim.fps()) as u32 % self.anim.frames() as u32) as u8
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_cycle_at_fps() {
        let mut a = AnimState::default();
        a.set(Anim::Walk);
        let mut seen = Vec::new();
        for _ in 0..60 {
            seen.push(a.frame());
            a.update(1.0 / 60.0);
        }
        // 8 fps for one second -> each of the 4 frames seen twice in sequence
        assert_eq!(seen[0], 0);
        assert!(seen.iter().all(|&f| f < 4));
        let threes = seen.iter().filter(|&&f| f == 3).count();
        assert!((14..=16).contains(&threes), "{threes}");
    }
}
