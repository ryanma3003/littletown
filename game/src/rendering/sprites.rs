//! Render list ABI shared with `web/scripts/engine/renderer.js` (docs/ARCHITECTURE.md).

pub const KIND_PROP: f32 = 1.0;
pub const KIND_PLAYER: f32 = 2.0;
pub const KIND_NPC: f32 = 3.0;
pub const KIND_ITEM: f32 = 4.0;
pub const KIND_EFFECT: f32 = 5.0;
pub const KIND_BUBBLE: f32 = 6.0;

// Bit 1 was the old horizontal-mirror flag; every direction now has its own art.
pub const FLAG_OCCLUDING: u32 = 2;
pub const FLAG_HIGHLIGHT: u32 = 4;
pub const FLAG_CARRY: u32 = 8;
pub const FLAG_RIDER: u32 = 16;

pub const HEADER_LEN: usize = 16;
pub const ENTRY_LEN: usize = 8;

/// One drawable, eight f32 so JS reads it straight out of WASM memory.
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct RenderEntry {
    pub kind: f32,
    pub id: f32,
    pub x: f32,
    pub y: f32,
    pub dir: f32,
    pub anim: f32,
    pub frame: f32,
    pub flags: f32,
}

const _: () = assert!(std::mem::size_of::<RenderEntry>() == ENTRY_LEN * 4);
