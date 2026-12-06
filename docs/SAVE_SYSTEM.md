# Local saves

The Rust save module writes LTSAVE version 1 with a checksum and stable content identifiers for settings, wardrobe and progression. The browser stores the exported payload and backup in IndexedDB. Its load path tries the backup if the primary fails validation.

Stage 8A table contents and held dishes live in the simulation for the session, including visits to other scenes. A fresh game session restores authored table contents. World-state save migration belongs to Stage 8G. The service worker updates application caches independently of IndexedDB.

Stage 8B records the selected request in the existing version 1 progress counters using help_<resident-id>. Accepting, setting aside and completing a request mark the save dirty. Older saves begin with no request. A saved request resumes without needing the same player position or the same current resident animation.

## Stage 9C farm save records

The current save header is `LTSAVE 2`. Version 1 remains readable with its original counters and preferences. Its farm defaults to an empty basket, unprepared plots and an optional first harvest. Version 2 adds `farm_plot <id> <stage>`, `farm_basket <quantity>`, `farm_adventure <optional|active|complete>`, `farm_hand <0|1>`, and `farm_surface <scene_kind_x_y> <0|1>`. In the last two records the flag represents a basket visit. Only known plot IDs and authored surfaces are restored. Harvest transitions mark the save dirty through the existing batched IndexedDB writes.

Kitchen drafts remain session state. A reserved carrot is still saved in the hand, and successful plating commits its use. Finished dishes use the pre-existing carry and surface behaviour. See the [farming guide](../FARMING_SYSTEM.md).
