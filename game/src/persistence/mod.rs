//! Save format and settings. Storage itself (IndexedDB) is done by `web/scripts/storage.js`;
//! Rust only produces and validates the text blob, so a future cloud sync can reuse it.
pub mod save;
pub mod settings;
