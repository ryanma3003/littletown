# Local saves

The Rust save module writes LTSAVE version 1 with a checksum and stable content identifiers for settings, wardrobe and progression. The browser stores the exported payload and backup in IndexedDB. Its load path tries the backup if the primary fails validation.

Stage 8A table contents and held dishes live in the simulation for the session, including visits to other scenes. A fresh game session restores authored table contents. World-state save migration belongs to Stage 8G. The service worker updates application caches independently of IndexedDB.

Stage 8B records the selected request in the existing version 1 progress counters using help_<resident-id>. Accepting, setting aside and completing a request mark the save dirty. Older saves begin with no request. A saved request resumes without needing the same player position or the same current resident animation.
