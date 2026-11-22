//! WebAssembly boundary (C ABI, no wasm-bindgen).
//!
//! Memory protocol:
//! * JS asks for an inbox with `lt_inbox(len)`, writes UTF-8 bytes there, then calls
//!   `lt_load` / `lt_command` / `lt_save_import` with the same length.
//! * Text results (events, command responses, save blobs, errors) are written to the out
//!   buffer; the call returns its length and `lt_out_ptr()` gives its address.
//! * Per-frame data never goes through text: JS writes the `f32[16]` input block at
//!   `lt_input_ptr()` and reads the render header/entries after `lt_frame`.
//!
//! Pointers into Vec buffers can change when they grow, so JS re-reads `lt_entries_ptr()`
//! each frame (and rebuilds typed-array views when `memory.buffer` changes).

use crate::core::game_state::Game;
use crate::data::DataKind;
use std::cell::RefCell;

struct Io {
    inbox: Vec<u8>,
    out: String,
}

thread_local! {
    static GAME: RefCell<Game> = RefCell::new(Game::new(1));
    static IO: RefCell<Io> = RefCell::new(Io { inbox: Vec::with_capacity(4096), out: String::with_capacity(4096) });
}

fn with_inbox_text<R>(len: u32, f: impl FnOnce(&str, &mut String) -> R) -> R {
    IO.with(|io| {
        let mut io = io.borrow_mut();
        let Io { inbox, out } = &mut *io;
        let n = (len as usize).min(inbox.len());
        let text = std::str::from_utf8(&inbox[..n]).unwrap_or("");
        f(text, out)
    })
}

fn out_len() -> u32 {
    IO.with(|io| io.borrow().out.len() as u32)
}

/// Reserve `len` bytes for JS to write into; returns their address.
#[no_mangle]
pub extern "C" fn lt_inbox(len: u32) -> *mut u8 {
    IO.with(|io| {
        let mut io = io.borrow_mut();
        io.inbox.clear();
        io.inbox.resize(len as usize, 0);
        io.inbox.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn lt_out_ptr() -> *const u8 {
    IO.with(|io| io.borrow().out.as_ptr())
}

#[no_mangle]
pub extern "C" fn lt_init(seed: u32) {
    GAME.with(|g| *g.borrow_mut() = Game::new(seed));
}

/// Length of the out buffer (error messages from `lt_load`, `lt_finish`, `lt_save_import`).
#[no_mangle]
pub extern "C" fn lt_out_len() -> u32 {
    out_len()
}

/// Load one data file (see `DataKind`). 0 = ok, -1 = error (message in out buffer).
#[no_mangle]
pub extern "C" fn lt_load(kind: u32, len: u32) -> i32 {
    with_inbox_text(len, |text, out| {
        out.clear();
        let Some(kind) = DataKind::from_u32(kind) else {
            out.push_str("unknown data kind");
            return -1;
        };
        GAME.with(|g| match g.borrow_mut().load_data(kind, text) {
            Ok(()) => 0,
            Err(e) => {
                out.push_str(&e);
                -1
            }
        })
    })
}

/// Validate data and build the world. 0 = ok, -1 = error (message in out buffer).
#[no_mangle]
pub extern "C" fn lt_finish() -> i32 {
    GAME.with(|g| match g.borrow_mut().finish_load() {
        Ok(()) => 0,
        Err(e) => {
            IO.with(|io| {
                let mut io = io.borrow_mut();
                io.out.clear();
                io.out.push_str(&e);
            });
            -1
        }
    })
}

#[no_mangle]
pub extern "C" fn lt_input_ptr() -> *mut f32 {
    GAME.with(|g| g.borrow_mut().input.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn lt_header_ptr() -> *const f32 {
    GAME.with(|g| g.borrow().header.as_ptr())
}

#[no_mangle]
pub extern "C" fn lt_entries_ptr() -> *const f32 {
    GAME.with(|g| g.borrow().entries.as_ptr() as *const f32)
}

/// Advance the simulation by real elapsed milliseconds and build the render list.
#[no_mangle]
pub extern "C" fn lt_frame(dt_ms: f32) -> u32 {
    GAME.with(|g| g.borrow_mut().frame(dt_ms) as u32)
}

/// Move pending events into the out buffer; returns their length (0 = none).
#[no_mangle]
pub extern "C" fn lt_events() -> u32 {
    GAME.with(|g| {
        let mut g = g.borrow_mut();
        if g.events.is_empty() {
            return 0;
        }
        IO.with(|io| {
            let mut io = io.borrow_mut();
            g.events.drain_into(&mut io.out);
            io.out.len() as u32
        })
    })
}

/// Run a text command from the inbox; returns the response length.
#[no_mangle]
pub extern "C" fn lt_command(len: u32) -> u32 {
    with_inbox_text(len, |text, out| {
        GAME.with(|g| g.borrow_mut().command(text, out));
    });
    out_len()
}

/// Serialise the save into the out buffer; returns its length. Clears the dirty flag.
#[no_mangle]
pub extern "C" fn lt_save_export() -> u32 {
    GAME.with(|g| {
        let mut g = g.borrow_mut();
        IO.with(|io| g.export_save(&mut io.borrow_mut().out));
        g.dirty = false;
    });
    out_len()
}

/// Load a save from the inbox. 0 = ok; otherwise an error code and its name in out.
#[no_mangle]
pub extern "C" fn lt_save_import(len: u32) -> i32 {
    with_inbox_text(len, |text, out| {
        out.clear();
        GAME.with(|g| match g.borrow_mut().import_save(text) {
            Ok(()) => 0,
            Err(e) => {
                out.push_str(e.name());
                1
            }
        })
    })
}

/// 1 if progress/settings changed since the last export.
#[no_mangle]
pub extern "C" fn lt_save_dirty() -> u32 {
    GAME.with(|g| u32::from(g.borrow().dirty))
}
