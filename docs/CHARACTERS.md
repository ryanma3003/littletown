# Character sprite specification

Every character — the player (boy and girl bodies) and every NPC — is painted procedurally by
`web/scripts/art/characters.js` on one shared pose rig. `CHARACTER_SPEC` in that module is the
machine-readable form of this page; new characters must follow it.

## Frame and anchor

| | player | NPCs |
|---|---|---|
| bake frame (world units) | 64 × 98 | 78 × 130 |
| anchor (feet, bottom-centre) inside the frame | (32, 92) | (38, 122) |

* The anchor is the **ground contact point**: the middle of the feet. Painters draw with it at
  `(0, 0)` and art extends upward (negative y). The same point is the character's position in the
  core, its collision circle centre (radius 10) and its depth-sort key.
* Frames are measured, not guessed: `/dev/gallery-characters.html?sec=bounds` paints every
  direction × animation × frame × wardrobe item for both bodies and every NPC and checks that
  nothing is clipped and padding stays ≤ 4 units. Re-run it after changing art.
* Transparent background; sprites are baked once per (look, direction, animation, frame).

## Scale and proportions

* 1 tile = 48 units. A standing child is **72 units** from feet to the top of the hair; the head
  (radius 17) is ≈ 0.47 of that height. Eye level ≈ -52, shoulder -37, waist -23, hip -18,
  knee -9. These are identical in all four views (checked by the lab, see below).
* Bodies: `boy` and `girl` share the rig and proportions so every garment fits both; the girl
  base is slightly narrower at the shoulders and rounder at the hips and has eyelashes. Clothing,
  hair and accessories are never restricted by body.

## Directions

`dir` 0 front, 1 back, 2 right, 3 left. Each is its own view:

* Front and back are painted separately (face vs back of head, backpack on the back, ponytail
  centred at the back, scarf tail side, …).
* Right and left share one side-pose geometry, but the left view is not a flipped right view:
  lighting stays top-left in screen space (shading crescents, hair shine, eye catchlights and lens
  glints are recomputed for the left view), and one-sided items sit on the side they are worn —
  the hair bow and the sun-hat ribbon are on the child's left, so they are fully visible in the
  left view and hidden behind the head / crown in the right view.
* Expressive poses (happy, surprised, wave, eat) face the camera.

## Animations

The table lives in both `ANIMS` (JS) and `character/animation.rs` (Rust) and is listed in
[ARCHITECTURE.md](ARCHITECTURE.md#animation-table-shared-by-rust-characteranimationrs-and-artcharactersjs).
Required in all four directions: idle (2 frames, 2 fps), walk (4 frames, 8 fps), interact
(2 frames, 6 fps); carry and work poses too. Optional: wave, happy, surprised, eat, sit.
The core picks the sequence from the movement direction (`Mover::face`): mostly horizontal
movement → right/left, otherwise front/back.

## Layers (draw order)

shadow · back items (cape, backpack body, far-side bow, back hair) · body · shoes ·
bottom or dress · top (with sleeves on the arms) · backpack straps · head · face · front hair ·
glasses · hat · hands over the face (eating) · accessory · backpack (back view).
Each layer reads only the rig (`rigFor(dir, anim, frame, build)`), so a new item is one painter
per layer and stays aligned in every direction and animation.

## Validation

`/dev/lab.html` (the collision lab) checks for both bodies that the four views differ, the left
view is not a mirrored right view, every walk/idle frame animates, and for every wardrobe item in
every direction that the feet stay on the same ground row, height is consistent and nothing
touches the frame edge.
