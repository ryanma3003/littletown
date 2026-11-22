# World scale, collision and navigation

## Scale: the child is the ruler

All objects are sized against the player child (72 units tall, 1 tile = 48 units):

| reference | height (units above the ground) |
|---|---|
| top of hair | 72 |
| eye level | 52 |
| shoulder | 37 |
| waist | 23 |
| hip / seat | 18 |
| knee | 9 |

| object | rule | size |
|---|---|---|
| bench | seat at hip, backrest at shoulder, fits two children | seat 18, back 38, 76 long |
| chairs, stools, sofa seat | seat at hip | 16–20 |
| tables, desks (child) | between waist and shoulder | 28–34 |
| teacher desk, counters, reception | adult furniture, still reachable | 38–46 |
| easel | canvas centred at eye level | canvas 36 × 30 at ≈ -48, 74 tall |
| signpost | boards at child eye level | 72 tall, boards -66 … -30 |
| street lamp | ≈ 1.7 × child | 120 |
| trees | ≈ 2.1–2.3 × child (canopy overhangs) | 150–165 |
| fountain | rim at waist | rim 22, basin 124 × 68 on the ground |
| mailbox | chest height | 50 (flag 58) |
| doors | adults (≤ 80) fit | 52 × 94 |
| shelves, wardrobes | ≈ 1.5 × child | ≤ 110 |

`/dev/gallery-env.html` draws the real child next to every prop with its sprite box. Objects are
never enlarged to make them easier to tap: tapping uses the whole sprite box, and using a prop
uses its interaction zone.

## Four kinds of bounds per prop (`web/assets/data/props.txt`)

| | used for | example: tree | example: bench |
|---|---|---|---|
| `visual` | culling, tap picking, see-through fade | whole tree incl. canopy | whole bench |
| `solid` | collision and navigation | trunk circle r 10 | legs + seat footprint 66 × 12 |
| `use` | where the feet must be to use it | — | area around the seat |
| `sort` | depth order | trunk base | middle of the legs |

Shapes are circles, rectangles, capsules, convex polygons and ellipses in anchor coordinates.
Decorative overhangs (canopies, backrests, lamp heads, paintings) never block. Buildings are the
only props whose collision is a large box. The lab and `cargo test` assert that collision stays
a small part of each sprite (< 45 %), never wider than it, and that the sort line lies on the
physical body.

## Collision and navigation

* Characters are a circle of radius 10 at the feet. Movement is sub-stepped; each step pushes the
  circle out of overlapping tiles/shapes along the contact normal, so children slide smoothly
  around trunks and posts and along bench ends. A step that cannot be resolved is refused, so a
  character is never inside anything.
* Pathfinding runs A* on a quarter-tile grid. A cell is walkable when the child fits on its
  centre, computed from the same shapes, so paths keep clearance and fit through any gap wider
  than the child. Paths are smoothed with line-of-sight checks against the real geometry.
* A tap on something unreachable (a trunk, the pond, behind a fence) walks to the closest
  reachable point. Using a prop walks to the best free spot in its interaction zone, preferring
  its front. Paths that stop making progress are abandoned, so nothing loops.

## Depth sorting

Everything on the ground is drawn in order of its ground line — the child's feet, a prop's sort
line — never the sprite's top-left. Standing north of a tree trunk draws the child behind the
canopy; south of it, in front. A prop that hides the child's head while the child is behind it is
drawn semi-transparent.

## Test yard

`web/dev/scenes/lab.txt` contains one tree, bench, lamp, signpost, table, easel and some
decorations with space around each. `/dev/lab.html` makes it playable with overlays for visual
bounds, collision shapes, interaction zones and sort lines, and runs the checks (walk round every
object, approach from four directions, behind/in front, random taps never get stuck, four-direction
art and clothing alignment). `game/src/world/lab_tests.rs` runs the gameplay part natively.
