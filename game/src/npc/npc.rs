//! NPC entity. Residents live in one scene and follow [`super::behaviour`]; cafe visitors
//! are a small preallocated pool driven by `activities::serving`.

use crate::character::animation::{Anim, AnimState};
use crate::character::movement::Mover;
use crate::core::math::Vec2;

pub const NPC_SPEED: f32 = 80.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    /// At the activity spot, doing their thing (kneading, painting …).
    Idle,
    Wander,
    AtStation,
    NoticePlayer,
    Interact,
    ReturnToActivity,
}

impl State {
    pub fn name(self) -> &'static str {
        match self {
            State::Idle => "idle",
            State::Wander => "walking_to_station",
            State::AtStation => "working_at_station",
            State::NoticePlayer => "notice",
            State::Interact => "interact",
            State::ReturnToActivity => "return",
        }
    }
}

/// Thought/speech bubble above an NPC. Numbering is part of the render ABI.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Bubble {
    /// Cafe order; payload = recipe index.
    Order(u8),
    Notice,
    Heart,
    Zzz,
    Thinking,
    Activity,
}

impl Bubble {
    pub fn code(self) -> (f32, f32) {
        match self {
            Bubble::Order(r) => (0.0, r as f32),
            Bubble::Notice => (1.0, 0.0),
            Bubble::Heart => (2.0, 0.0),
            Bubble::Zzz => (3.0, 0.0),
            Bubble::Thinking => (4.0, 0.0),
            Bubble::Activity => (5.0, 0.0),
        }
    }
}

#[derive(Debug)]
pub struct Npc {
    /// Index into `GameData::npcs`.
    pub def: usize,
    /// Scene the NPC currently stands in (None = inactive pooled visitor).
    pub scene: Option<usize>,
    pub home: Vec2,
    pub shelter: Option<Vec2>,
    pub mover: Mover,
    pub anim: AnimState,
    pub state: State,
    pub timer: f32,
    /// Seconds before the NPC may notice the player again.
    pub cooldown: f32,
    /// Accumulated time for low-frequency updates when far from the player.
    pub lod_acc: f32,
    pub bubble: Option<(Bubble, f32)>,
    /// Timed reaction pose (happy after a chat, eating …).
    pub pose: Option<(Anim, f32)>,
    pub talks: u16,
    /// Extra NPCs spawned for performance measurement.
    pub bench: bool,
}

impl Npc {
    pub fn new(def: usize, scene: Option<usize>, home: Vec2) -> Npc {
        Npc {
            def,
            scene,
            home,
            shelter: None,
            mover: Mover::new(home, NPC_SPEED),
            anim: AnimState::default(),
            state: State::Idle,
            timer: 2.0,
            cooldown: 0.0,
            lod_acc: 0.0,
            bubble: None,
            pose: None,
            talks: 0,
            bench: false,
        }
    }

    pub fn say_bubble(&mut self, b: Bubble, seconds: f32) {
        self.bubble = Some((b, seconds));
    }

    pub fn react(&mut self, a: Anim, seconds: f32) {
        self.pose = Some((a, seconds));
        if a.front_only() {
            self.mover.dir = crate::character::movement::Dir::Down;
        }
    }

    /// Tick timers that run regardless of behaviour (bubbles, poses).
    pub fn tick_timers(&mut self, dt: f32) {
        if let Some((_, t)) = self.bubble.as_mut() {
            // Order bubbles (t < 0) stay until served.
            if *t > 0.0 {
                *t -= dt;
                if *t <= 0.0 {
                    self.bubble = None;
                }
            }
        }
        if let Some((_, t)) = self.pose.as_mut() {
            *t -= dt;
            if *t <= 0.0 {
                self.pose = None;
            }
        }
        if self.cooldown > 0.0 {
            self.cooldown -= dt;
        }
    }
}
