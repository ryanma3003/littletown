# Gameplay systems

Rust owns player movement, target selection, meal ownership, surface contents, NPC simulation and progression. The browser supplies input, paints render entries and handles audio, overlays and IndexedDB. One Dish can occupy the player's hands or a table slot. A transfer moves ownership once when the child reaches the use zone. An occupied destination leaves both objects in place. Empty-handed interaction with an empty table gives a sparkle.

Surface events update the visible table only. Scene snapshots restore all visible dishes on entry. The existing carry flag, directional hand anchor and depth-sorted prop entry determine draw order. Event producers stop appending after the undrained buffer reaches 32 KiB. The normal frame and command paths drain it promptly.

## Stage 8B

The resident state machine now moves between authored stations and holds a working pose on arrival. Rust owns the current request and checks the prop or carried dish at interaction time. The browser displays the reminder, help choices and thank-you response from the resulting events. Cafe orders and resident requests use separate completion paths.
