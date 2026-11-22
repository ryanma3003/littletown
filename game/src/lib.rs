//! Little Town Adventures — game core.
//!
//! Everything that decides *what happens* lives here: scenes, collision, navigation,
//! player and NPC behaviour, the cafe, learning activities, rewards and the save format.
//! The browser side (`web/scripts`) only draws, plays sounds and forwards input.
//!
//! The crate has no dependencies. `api` exposes a small C ABI for WebAssembly; every other
//! module is plain Rust and is unit-tested on the host with `cargo test`.

pub mod activities;
pub mod api;
pub mod character;
pub mod core;
pub mod data;
pub mod education;
pub mod npc;
pub mod persistence;
pub mod rendering;
pub mod world;

pub use crate::core::game_state::Game;
