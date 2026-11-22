# Little Town Adventures — Architecture

## Overview

```mermaid
flowchart LR
  subgraph Browser
    Input[input.js<br/>keys · pointer · joystick] -->|f32 input block, once per frame| WASM
    WASM[Rust core game.wasm<br/>simulation · rules · save format] -->|f32 render list + text events| Renderer[renderer.js<br/>Canvas 2D, sprite caches]
    UI[DOM overlays<br/>wardrobe · cooking · puzzles · dialogue] -->|text commands, on click| WASM
    WASM -->|events: sfx, dialogue, reward…| UI
    UI --> Audio[audio.js<br/>Web Audio synth + narration]
    Storage[storage.js<br/>IndexedDB] <-->|versioned save text| WASM
  end
  SW[service-worker.js] -.cache.-> Browser
```

* **Rust (`game/`)** owns every gameplay rule: scenes, collision, navigation, player and NPC
  state machines, cafe orders and recipe recognition, puzzle generation and answer checking,
  rewards/progression, settings validation and the save format. It has no dependencies and is
  compiled to `wasm32-unknown-unknown` with raw `extern "C"` exports (wasm-bindgen is not needed).
* **JavaScript (`web/scripts/`)** owns browser integration only: canvas drawing, DOM UI,
  input capture, audio, localisation, IndexedDB and the service worker.
* **Data (`web/assets/data/`)** — scenes, props, NPCs, recipes, wardrobe and reward rules are
  plain text files parsed by Rust at boot. Adding a recipe or a reward is a data change only.

## JS ⇄ WASM boundary

Two channels keep per-frame traffic to one call:

| Channel | Direction | Frequency | Format |
|---|---|---|---|
| Input block | JS → Rust | every frame (memory write, no call) | `f32[16]` at `lt_input_ptr()` |
| Frame | JS → Rust | one call per animation frame | `lt_frame(dt_ms) -> entry count` |
| Render list | Rust → JS | read from memory | header `f32[16]` + entries `f32[8]` |
| Events | Rust → JS | only when something happened | UTF-8 lines in the out buffer |
| Commands | JS → Rust | UI actions only | UTF-8 `verb args…` → UTF-8 response lines |
| Save | both | on change (debounced) / boot | versioned text blob with checksum |

### Input block (`f32[16]`)
`0` move x (-1..1) · `1` move y · `2` tap flag · `3` tap world x · `4` tap world y ·
`5` interact pressed · `6` UI blocking (1 = overlay open) · `7` view width (world units) ·
`8` view height (world units).

### Render header (`f32[16]`)
`0` entry count · `1` camera x (world, top-left) · `2` camera y · `3` fade alpha (0..1) ·
`4` scene index · `5` interact hint (0 none, 1 talk, 2 use, 3 door, 4 collect, 5 serve) ·
`6` player x · `7` player y · `8` sim time (s) · `9` carrying recipe slot (-1 none, else dish id) ·
`10` interpolation alpha.

### Render entry (`f32[8]`), already depth-sorted by ground line
`kind, id, x, y, dir, anim, frame, flags`

| kind | meaning | id |
|---|---|---|
| 1 | prop | index into the scene prop list (`scene info`) |
| 2 | player | 0 |
| 3 | npc | index into `npcs` list |
| 4 | collectible | index into scene item list |
| 5 | effect | effect type (0 heart, 1 sparkle, 2 note, 3 star, 4 crumb, 5 bubble) |
| 6 | bubble (drawn above everything) | owner npc index; `anim` = bubble type (0 order, 1 notice, 2 heart, 3 zzz, 4 thinking), `frame` = dish id for orders |

`dir`: 0 front (down), 1 back (up), 2 right, 3 left — four separately painted views, never mirrored.
`flags`: 2 occluding (draw semi-transparent: the prop hides the child's head while the child
stands behind its ground line) · 4 highlighted interact target · 8 carrying a dish. (Bit 1 is unused.)

### Animation table (shared by Rust `character/animation.rs` and `art/characters.js`)

| idx | name | frames | fps | directions |
|---|---|---|---|---|
| 0 | idle | 2 | 2 | front, back, right, left |
| 1 | walk | 4 | 8 | front, back, right, left |
| 2 | interact | 2 | 6 | front, back, right, left |
| 3 | happy | 2 | 5 | front |
| 4 | surprised | 2 | 4 | front |
| 5 | eat | 2 | 4 | front (seated visitors: right, left) |
| 6 | wave | 2 | 5 | front |
| 7 | carry_idle | 2 | 2 | front, back, right, left |
| 8 | carry_walk | 4 | 8 | front, back, right, left |
| 9 | work | 2 | 3 | front, back, right, left |
| 10 | sit | 2 | 2 | front, right, left |

Sprite frames, scale, anchor and layer order: [CHARACTERS.md](CHARACTERS.md).

## World units, anchors and bounds

* One tile = **48 world units**. All painters draw in world units; the renderer bakes them at
  `world scale × device pixel ratio` (capped by quality setting). Object sizes follow the
  child-relative scale in [WORLD_SCALE.md](WORLD_SCALE.md).
* Every sprite's anchor is its **ground contact point**: bottom-centre of a prop footprint,
  the feet of a character. Painters draw with the anchor at `(0, 0)`, extending upward (negative y).
* Prop footprint `fw × fh` tiles with top-left tile `(tx, ty)` → anchor
  `x = (tx + fw/2)·48`, `y = (ty + fh)·48`. The footprint only places the prop (and its door).
* Each prop kind has independent **visual bounds** (sprite box), **collision shapes** (circles,
  rects, capsules, convex polygons, ellipses on the ground), an **interaction zone** (where the
  child's feet must be to use it) and a **depth-sort line** (`props.txt`). Characters collide as
  a circle of radius 10 at the feet and are pushed out along contact normals, so they slide
  around trunks and posts.
* Depth sort key: characters' feet y; props' sort line (default: middle of their collision
  shapes). Never the sprite's top-left.
* Navigation: A* on a quarter-tile grid whose cells are free when the child fits there
  (built from the same collision shapes), then line-of-sight smoothing; unreachable taps lead
  to the closest reachable point.

## Ground codes

| code | char | name | walkable |
|---|---|---|---|
| 0 | `.` | grass | yes |
| 1 | `,` | flowers (grass with tiny flowers) | yes |
| 2 | `=` | path | yes |
| 3 | `#` | plaza paving | yes |
| 4 | `~` | water | no |
| 5 | `:` | sand | yes |
| 6 | `%` | soil (garden bed) | yes |
| 7 | `w` | wood floor | yes |
| 8 | `t` | tile floor | yes |
| 9 | `c` | carpet / rug | yes |
| 10 | `X` | wall | no |
| 11 | `m` | doormat (interior exit) | yes |
| 12 | `h` | hedge | no |
| 13 | ` ` | void (outside interior) | no |

## Art modules (`web/scripts/art/`)

All painters are pure functions over a `CanvasRenderingContext2D`; no DOM, no globals, no
randomness except `seeded()` from `palette.js`, so bakes are deterministic.

* `palette.js` — shared colours and helpers.
* `environment.js` — ground tiles, props, collectibles, town backdrop.
* `characters.js` — player (modular layers on a shared rig), NPCs, outfit icons, portraits.
* `food.js` — ingredients, containers, tools, dishes; `stickers.js` — stickers, illustrations.
* `pictures.js` — learning-activity pictures.
* `index.js` — `paintPicture(ctx, id, size)` dispatcher by id prefix.

Interfaces are documented at the top of each module.

## Events (Rust → JS, one per line)

`scene <name>` · `sfx <name>` · `animal <id>` · `notice <npc>` · `dialogue <npc> <topic> <variant>` ·
`open <wardrobe|cook|book|map>` · `activity <category>` · `activity_done <category>` ·
`reward <sticker|clothing|decoration|recipe|illustration> <id>` · `collect <item>` ·
`customer <npc> <recipe>` · `carry <container> <ingredients> <steps> <looks_like>` ·
`served <npc> <perfect|other|new> <order> <other|->` · `routine <name> [arg]` · `play <name>` · `outfit`

## Commands (JS → Rust)

| Command | Response |
|---|---|
| `settings get` / `settings set <key> <value>` | `key value` lines / `ok`, `err invalid` |
| `wardrobe get` / `wardrobe list` / `wardrobe set <slot> <id|none>` / `wardrobe close` | outfit lines / `slot id unlocked` / `ok`, `err locked` … |
| `wardrobe preset <boy|girl>` / `wardrobe preview <boy|girl>` | choose a body with its starting look / that look without applying it |
| `character state` / `character create` | `created 0|1` / `ok` (first-run creator done; saved as progress) |
| `debug shapes` | `solid <prop> <shape>`, `visual <prop> x0 y0 x1 y1`, `sort <prop> x y`, `use <prop> <shape>` (world units) |
| `scene info [name]` | `scene`, `row` (ground, `a`+code), `prop i kind x y visible variant interactive`, `item`, `place` |
| `npcs` / `recipes` / `progress` | listings |
| `cook state|add <ing>|undo|clear|step <cut|mix|cook>|container <c>|plate` | `order`, `dish`, `shelf`, `hints`, `looks_like` / `plated <recipe|->` |
| `puzzle start <category>|state|answer <i>|quit` | `category`, `variant`, `params`, `prompt`, `choices`, `round` / `correct`, `retry <hint|->`, `done` |
| `dialogue end <npc index> <happy|wave|surprised|->` | `ok` |
| `goto <place>` | walk there (leaving a building first) |
| `bench npcs <n>` / `bench clear` / `teleport <scene> <tx> <ty>` / `place <x> <y>` / `walk <x> <y>` / `state` | measurement and test helpers |

## Save format

```text
LTSAVE 1
sum <FNV-1a 32 of the body, hex>
outfit hat cap_red
counter meals 3
unlock sticker cupcake
found shell
met benny
setting lang id
```
Records use string ids, never indices, so content can change between releases. Unknown or
invalid records are dropped; a bad header/checksum rejects the blob and JS falls back to the
backup copy, then to defaults (the damaged copy is kept under `save-corrupt-<time>`).
`migrate()` in `persistence/save.rs` upgrades older versions step by step.

## Data files (`web/assets/data/`)

Whitespace-separated records, `#` comments, parsed by `game/src/data.rs` with line-numbered
errors: `props.txt` (`kind id fw fh interaction` + `visual`/`solid`/`use`/`sort` lines), `scenes/*.txt`
(`size`, `spawn`, `ground` rows between `|…|`, `prop`, `item`, `place`), `npcs.txt`,
`recipes.txt` (`ingredient`, `recipe id container a,b,c steps start|reward`), `wardrobe.txt` (`item`, `default`, `preset <body> <slot> <id>`),
`rewards.txt` (`reward counter threshold type id`). `dialogue.json` is read by JS only.
