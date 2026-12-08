# Companions

Sophie, Noah, and Amelia can follow the player after a dialogue invitation. The Rust core stores one active companion and restores the previous friend’s normal town routine when a child selects a different friend, dismisses the current friend, or enters a building.

The companion yields when the child passes close by and uses shared town pathfinding to close longer gaps. If separation persists past the recovery threshold, the core chooses a nearby walkable position and posts a rejoin prompt. Adventures that require a friend check the expected companion before the final interaction. After an indoor stop or reload, the guide can direct the player to invite that friend again.

Companion movement, an unfinished activity and a hiding round are session state. Completed friendship memories use stable progress counters. When adding a new shared activity, verify that exiting restores the NPC’s world state and that repeated completion leaves a single album entry.

[Friendship play guide](../FRIENDSHIP_SYSTEM.md)
