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

pub const NPC_WALK_FPS: f32 = 12.0;
pub const NPC_WALK_FRAMES: u8 = 8;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FootContact {
    Left,
    Right,
}

impl FootContact {
    pub fn marker(self) -> &'static str {
        match self {
            Self::Left => "foot_contact_left",
            Self::Right => "foot_contact_right",
        }
    }
}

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

    /// Contact poses are at frames 0 and 2 on the child strip, and 0 and 4 on the NPC rigs.
    /// Return the latest crossed contact if a reduced-detail tick skips a passing frame.
    pub fn foot_contact(self, previous: Self, npc: bool) -> Option<FootContact> {
        if !matches!(self.anim, Anim::Walk | Anim::CarryWalk) {
            return None;
        }
        let (frames, fps) = if npc { (NPC_WALK_FRAMES, NPC_WALK_FPS) }
            else { (self.anim.frames(), self.anim.fps()) };
        let half = u32::from(frames / 2);
        let contact = (self.t * fps) as u32 / half;
        let prior = (previous.t * fps) as u32 / half;
        if self.anim == previous.anim && contact == prior {
            return None;
        }
        Some(if contact % 2 == 0 { FootContact::Left } else { FootContact::Right })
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

    #[test]
    fn contacts_follow_the_child_strip_and_eight_frame_npc_cycle() {
        for (npc, contact_frame, fps) in [(false, 2, 8.0), (true, NPC_WALK_FRAMES / 2, NPC_WALK_FPS)] {
            let idle = AnimState::default();
            let first = AnimState { anim: Anim::Walk, t: 0.01 };
            assert_eq!(first.foot_contact(idle, npc), Some(FootContact::Left));
            let passing = AnimState { anim: Anim::Walk, t: (f32::from(contact_frame) - 0.25) / fps };
            assert_eq!(passing.foot_contact(first, npc), None);
            let contact = AnimState { anim: Anim::Walk, t: (f32::from(contact_frame) + 0.25) / fps };
            assert_eq!(contact.foot_contact(passing, npc), Some(FootContact::Right));
            assert_eq!(contact.foot_contact(contact, npc), None);
            assert_eq!(idle.foot_contact(contact, npc), None);
        }
    }
}
