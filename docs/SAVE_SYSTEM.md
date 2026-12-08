# Local saves

The Rust save module writes LTSAVE version 1 with a checksum and stable content identifiers for settings, wardrobe and progression. The browser stores the exported payload and backup in IndexedDB. Its load path tries the backup if the primary fails validation.

Stage 8A table contents and held dishes live in the simulation for the session, including visits to other scenes. A fresh game session restores authored table contents. World-state save migration belongs to Stage 8G. The service worker updates application caches independently of IndexedDB.

Stage 8B records the selected request in the existing version 1 progress counters using help_<resident-id>. Accepting, setting aside and completing a request mark the save dirty. Older saves begin with no request. A saved request resumes without needing the same player position or the same current resident animation.

## Stage 9C farm save records

The current save header is `LTSAVE 2`. Version 1 remains readable with its original counters and preferences. Its farm defaults to an empty basket, unprepared plots and an optional first harvest. Version 2 adds `farm_plot <id> <stage>`, `farm_basket <quantity>`, `farm_adventure <optional|active|complete>`, `farm_hand <0|1>`, and `farm_surface <scene_kind_x_y> <0|1>`. In the last two records the flag represents a basket visit. Only known plot IDs and authored surfaces are restored. Harvest transitions mark the save dirty through the existing batched IndexedDB writes.

Kitchen drafts remain session state. A reserved carrot is still saved in the hand, and successful plating commits its use. Finished dishes use the pre-existing carry and surface behaviour. See the [farming guide](../FARMING_SYSTEM.md).

## Stage 9G adventure progress

Version 2 stores adventure state and progress as existing counters. The picnic uses `adv-picnic` for status, `adv-picnic-step-<id>` for completed steps, and `adv-picnic-item-<id>` for deposited supplies. Stable authoring IDs preserve progress when locations or presentation change. This uses the existing checksum and backup handling.

The picnic saves strawberries and packed sandwiches. Loose plates and the current companion are session state, so the guide can send a returning player to the counter or to Amelia. Sharing validates supplies and company before consuming the basket contents and recording the completion and memory.

## Stage 9L migration and recovery

The upgrade fixture is exported by the original Phase 8 WebAssembly build at commit `3b0e253`. The fixture was created by playing a colour activity and accepting Mimi’s request with the Indonesian locale, reduced motion, and a customised outfit. The current runtime retains those records and exports version 2 on the next save. [Historical save fixture](../web/dev/fixtures/phase-8-save.txt)

Save writes commit in request order. If a write fails after the Rust export clears the dirty flag, autosave retries on its next interval. The parent update button waits for a successful write before activating the replacement worker. If the primary cannot be read, a valid backup is restored. If both copies are unreadable, play can continue in memory and the original records are preserved until a grown-up confirms **Start over**.
