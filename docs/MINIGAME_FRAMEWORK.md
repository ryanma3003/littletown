# Stage 9J mini-game framework

A scene prop uses `minigame:<id>` in its interaction field. After the player reaches it, the Rust core creates one temporary session and emits `open minigame <id>`. The browser panel reads `minigame state` and drives it with `choose`, `cover`, `again`, and `cancel`. An accepted answer can advance the round or finish it. A wrong answer leaves the round available for a retry.

Garden Jobs, Follow Noah, and Xylophone Tunes use order matching. Nature Pairs, Market Basket, and Laundry Sort use pair matching, exact counts, and category selection. The learning level sets sequence lengths, pair counts, or quantities. Original tunes are played locally and are temporary.

Add translated titles, instructions, feedback, and a completion line for a new session. Provide button labels and a visible cue for each audio cue that conveys progress. Register its station art and check that the panel fits at phone width. Completing a round increments `mini-<id>` once. Closing, leaving the scene, or importing a save clears the session. The panel owns its timers and note output and cancels them on exit.

[Stations and gameplay](../ADVENTURE_SYSTEM.md#stage-9j-activities)
