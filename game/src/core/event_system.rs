//! Outgoing event queue (Rust → JS).
//!
//! Events are rare (a door opened, a sticker earned), so they are encoded as short text
//! lines `verb arg arg…` into one reusable buffer. JS drains the buffer after each frame
//! or command. No allocation happens once the buffer has grown to its working size.
use std::fmt::Write;
use crate::character::animation::FootContact;
use crate::core::math::Vec2;
use crate::data::SceneDef;

#[derive(Default, Debug)]
pub struct EventQueue {
    buf: String,
}

impl EventQueue {
    pub fn footstep(&mut self, scene: &SceneDef, pos: Vec2, contact: FootContact, npc: bool) {
        let (tx, ty) = pos.tile();
        let surface = match scene.ground_at(tx, ty) {
            0 | 1 => "grass",
            2 => "pavement",
            3 => "stone",
            5 => "sand",
            6 => "dirt",
            7 => "wood",
            8 => "tile",
            9 | 11 => "carpet",
            _ => return,
        };
        let actor = if npc { "npc" } else { "player" };
        self.push(format_args!("footstep {actor} {} {surface} {:.1} {:.1}", contact.marker(), pos.x, pos.y));
    }

    pub fn push(&mut self, args: std::fmt::Arguments) {
        // The browser drains once per frame. Bound undrained feedback in a stalled client.
        if self.buf.len() >= 32 * 1024 {
            return;
        }
        let _ = self.buf.write_fmt(args);
        self.buf.push('\n');
    }

    pub fn is_empty(&self) -> bool {
        self.buf.is_empty()
    }

    pub fn as_str(&self) -> &str {
        &self.buf
    }

    pub fn clear(&mut self) {
        self.buf.clear();
    }

    /// Take the pending events, leaving the queue empty (keeps capacity in `self`).
    pub fn drain_into(&mut self, out: &mut String) {
        out.clear();
        out.push_str(&self.buf);
        self.buf.clear();
    }
}

/// `emit!(queue, "sfx {}", name)`
#[macro_export]
macro_rules! emit {
    ($q:expr, $($arg:tt)*) => { $q.push(format_args!($($arg)*)) };
}
