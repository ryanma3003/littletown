# Asset inventory · Phase 2 review

The source catalogue contains 10 NPCs, four enterable buildings, five scenes and two approved player designs. Runtime world art is painted into Canvas 2D caches. The creator and wardrobe also call the procedural player painter. The approved player exports and their generating concept files are the visual references. The built distribution mirrors the web application.

## Locked references and existing runtime characters

Each player has five approved directions, seven front expressions and four-direction idle and walk sequences. Each resolution includes 88 PNGs across both bodies, including animation strips. The 1× frames measure 296 × 613 px and the ½× frames 148 × 307 px. Strip widths are two or four frame widths. Files follow `assets/characters/{1x,0.5x}/{boy,girl}/{views,expressions,anim/idle,anim/walk}/`. The master paths, palette sources, concept sheets and rendered proof images in `concept/characters/` are retained. The original mood sheet is `concept/Pastel Boy and Girl Character Design Sheet.png`.

Live player frames use 64 × 98 world units. NPC frames use 78 × 130 with anchor (38,122). Movement uses a radius of 10 at the feet. Each live NPC uses a procedural pose rig in `web/scripts/art/characters.js`. The registry has one human adult and nine clothed animals. Character portrait IDs reuse the same painter. Keep identity, work poses, clothing, dialogue keys and saved IDs.

| ID | Category / location | Art finding and next treatment | Replacement status |
|---|---|---|---|
| benny | bear / bakery | Model projecting cream muzzle and apron ties | Approved PNGs in `assets/characters/npc/animal/benny/` |
| mimi | rabbit / town | Shape paired ears, cheek and cotton tail | Approved PNGs in `assets/characters/npc/animal/mimi/` |
| oliver | fox / town | Lengthen muzzle and carry tail markings around body | Approved PNGs in `assets/characters/npc/animal/oliver/` |
| luna | cat / town | Keep cheek planes, whiskers and tail visible | Approved PNGs in `assets/characters/npc/animal/luna/` |
| emma | human / school | Separate forehead, nose and chin; give cardigan and skirt visible weight | Approved PNGs in `assets/characters/npc/human/emma/` |
| max | puppy / town | Give snout depth and floppy ears weight | Approved PNGs in `assets/characters/npc/animal/max/` |
| pip | pig / visitor | Project snout and articulate hooves | Approved PNGs in `assets/characters/npc/animal/pip/` |
| coco | mouse / visitor | Narrow nose, rounded ears and fine tail | Approved PNGs in `assets/characters/npc/animal/coco/` |
| kiki | cat / visitor | Keep cheek planes, whiskers and tail visible | Approved PNGs in `assets/characters/npc/animal/kiki/` |
| bun | rabbit / visitor | Shape paired ears, cheek and cotton tail | Approved PNGs in `assets/characters/npc/animal/bun/` |

## Placed assets

All rows use `web/scripts/art/environment.js#PROPS` and matching records in `web/assets/data/props.txt`. Dimensions are world units. Solids are ground-plane coordinates relative to the placement anchor. Each painter currently supplies readable game cues with geometric contours. Every original remains live pending environment review. The treatment column identifies the main visual change to evaluate.

| ID | Category | Frame | Frame anchor | Solid geometry | Treatment |
|---|---|---:|---:|---|---|
| house_home | Architecture | 254 × 260 | 127, 251 | rect -110 -144 110 -4 | Unify roof pitch, door clearance and window recesses |
| house_bakery | Architecture | 362 × 243 | 181, 234 | rect -164 -144 164 -4 | Unify roof pitch, door clearance and window recesses |
| house_school | Architecture | 362 × 312 | 181, 303 | rect -164 -144 164 -4 | Unify roof pitch, door clearance and window recesses |
| house_clinic | Architecture | 362 × 241 | 181, 232 | rect -164 -144 164 -4 | Unify roof pitch, door clearance and window recesses |
| tree_round | Vegetation | 116 × 163 | 58, 154 | circle 0 -4 10 | Group foliage around stems; soften plane transitions |
| tree_pine | Vegetation | 72 × 158 | 36, 150 | circle 0 -4 9 | Group foliage around stems; soften plane transitions |
| tree_blossom | Vegetation | 108 × 161 | 54, 152 | circle 0 -4 10 | Group foliage around stems; soften plane transitions |
| bush | Vegetation | 58 × 52 | 29, 46 | ellipse 0 -8 22 8 | Group foliage around stems; soften plane transitions |
| flowerbed | Vegetation | 104 × 48 | 52, 45 | none | Group foliage around stems; soften plane transitions |
| bench | Street | 86 × 43 | 43, 41 | rect -33 -13 33 -1 | Resolve base, joinery and material highlights |
| lamp | Street | 50 × 123 | 25, 120 | circle 0 -4 7 | Resolve base, joinery and material highlights |
| fountain | Street | 134 × 112 | 67, 119 | ellipse 0 -48 62 34 | Resolve base, joinery and material highlights |
| signpost | Street | 62 × 79 | 31, 76 | circle 0 -3 4 | Resolve base, joinery and material highlights |
| fence | Street | 52 × 51 | 26, 48 | rect -24 -8 24 -1 | Resolve base, joinery and material highlights |
| slide | Playground | 143 × 104 | 69, 97 | rect -66 -20 72 -2 | Clarify supports, handholds and contact surfaces |
| swings | Playground | 144 × 138 | 72, 131 | rect -72 -10 -44 -1, rect 44 -10 72 -1 | Clarify supports, handholds and contact surfaces |
| seesaw | Playground | 142 × 56 | 71, 50 | capsule -58 -6 58 -6 5 | Clarify supports, handholds and contact surfaces |
| sandbox_toys | Playground | 52 × 41 | 23, 37 | none | Clarify supports, handholds and contact surfaces |
| easel | Learning / art | 47 × 78 | 22, 74 | poly -15,0 15,0 0,-10 | Keep teaching marks readable at child scale |
| veg_carrot | Vegetation | 40 × 38 | 20, 36 | ellipse 0 -6 14 6 | Group foliage around stems; soften plane transitions |
| veg_cabbage | Vegetation | 44 × 31 | 22, 29 | ellipse 0 -6 14 6 | Group foliage around stems; soften plane transitions |
| veg_tomato | Vegetation | 40 × 52 | 20, 50 | ellipse 0 -6 14 6 | Group foliage around stems; soften plane transitions |
| mailbox | Street | 42 × 62 | 16, 59 | circle 0 -3 4 | Resolve base, joinery and material highlights |
| rock | Natural object | 51 × 41 | 25, 37 | ellipse 0 -6 22 8 | Break regular edges and shade broad planes |
| duck | Ordinary animal / habitat | 46 × 41 | 22, 34 | none | Keep bill, ears or fins distinct in silhouette |
| lilypad | Vegetation | 41 × 37 | 20, 37 | none | Group foliage around stems; soften plane transitions |
| picnic_blanket | Furniture / interior | 96 × 95 | 49, 95 | none | Model edges, thickness and contact points |
| bed | Furniture / interior | 106 × 148 | 53, 145 | rect -47 -125 47 -6 | Model edges, thickness and contact points |
| wardrobe | Furniture / interior | 120 × 111 | 60, 107 | rect -48 -20 48 -2 | Model edges, thickness and contact points |
| toybox | Furniture / interior | 50 × 56 | 25, 52 | rect -22 -16 22 -2 | Model edges, thickness and contact points |
| bookshelf | Furniture / interior | 102 × 115 | 51, 111 | rect -46 -18 46 -2 | Model edges, thickness and contact points |
| fridge | Furniture / interior | 50 × 104 | 25, 101 | rect -22 -20 22 -2 | Model edges, thickness and contact points |
| stove | Furniture / interior | 50 × 97 | 25, 94 | rect -22 -20 22 -2 | Model edges, thickness and contact points |
| kitchen_sink | Furniture / interior | 52 × 79 | 26, 76 | rect -22 -20 22 -2 | Model edges, thickness and contact points |
| dining_table | Furniture / interior | 118 × 75 | 59, 75 | ellipse 0 -17 28 13, rect -52 -13 -36 -1, rect 36 -13 52 -1 | Model edges, thickness and contact points |
| sofa | Furniture / interior | 148 × 52 | 74, 47 | rect -70 -14 70 -2 | Model edges, thickness and contact points |
| plant_pot | Vegetation | 40 × 63 | 20, 60 | circle 0 -6 11 | Group foliage around stems; soften plane transitions |
| window | Furniture / interior | 114 × 78 | 57, 101 | none | Model edges, thickness and contact points |
| deco_plant | Vegetation | 70 × 64 | 35, 60 | circle 0 -6 12 | Group foliage around stems; soften plane transitions |
| deco_fishbowl | Ordinary animal / habitat | 44 × 68 | 22, 66 | circle 0 -6 11 | Keep bill, ears or fins distinct in silhouette |
| deco_starlamp | Street | 50 × 87 | 25, 85 | circle 0 -5 9 | Resolve base, joinery and material highlights |
| deco_teddy | Furniture / interior | 36 × 42 | 18, 39 | circle 0 -5 9 | Model edges, thickness and contact points |
| deco_painting | Furniture / interior | 54 × 56 | 27, 81 | none | Model edges, thickness and contact points |
| counter | Furniture / interior | 346 × 102 | 173, 96 | rect -168 -20 168 -2 | Model edges, thickness and contact points |
| oven | Furniture / interior | 102 × 118 | 51, 112 | rect -46 -20 46 -2 | Model edges, thickness and contact points |
| flour_shelf | Furniture / interior | 102 × 111 | 51, 107 | rect -46 -18 46 -2 | Model edges, thickness and contact points |
| display_case | Furniture / interior | 102 × 79 | 51, 74 | rect -46 -20 46 -2 | Model edges, thickness and contact points |
| cafe_table | Furniture / interior | 122 × 61 | 61, 61 | ellipse 0 -10 18 9, circle -48 -4 8, circle 48 -4 8 | Model edges, thickness and contact points |
| blackboard | Learning / art | 122 × 68 | 61, 93 | none | Keep teaching marks readable at child scale |
| teacher_desk | Furniture / interior | 98 × 72 | 49, 68 | rect -44 -16 44 -2 | Model edges, thickness and contact points |
| kid_desk | Furniture / interior | 94 × 55 | 47, 53 | rect -42 -22 42 -1 | Model edges, thickness and contact points |
| color_easel | Learning / art | 47 × 78 | 22, 74 | poly -15,0 15,0 0,-10 | Keep teaching marks readable at child scale |
| shape_table | Learning / art | 98 × 58 | 49, 54 | rect -44 -16 44 -2 | Keep teaching marks readable at child scale |
| abacus | Learning / art | 52 × 76 | 26, 72 | rect -22 -12 22 -2 | Keep teaching marks readable at child scale |
| letter_board | Learning / art | 50 × 85 | 25, 81 | rect -22 -10 22 -2 | Keep teaching marks readable at child scale |
| reception_desk | Furniture / interior | 150 × 72 | 75, 67 | rect -70 -18 70 -2 | Model edges, thickness and contact points |
| waiting_chairs | Furniture / interior | 98 × 47 | 49, 43 | rect -44 -16 44 -2 | Model edges, thickness and contact points |
| exam_table | Furniture / interior | 98 × 48 | 49, 44 | rect -44 -18 44 -2 | Model edges, thickness and contact points |
| pet_basket | Ordinary animal / habitat | 56 × 65 | 28, 61 | ellipse 0 -10 24 10 | Keep bill, ears or fins distinct in silhouette |
| clinic_sink | Furniture / interior | 52 × 80 | 26, 77 | rect -22 -20 22 -2 | Model edges, thickness and contact points |
| med_shelf | Furniture / interior | 102 × 111 | 51, 107 | rect -46 -18 46 -2 | Model edges, thickness and contact points |
| animal_poster | Learning / art | 58 × 52 | 29, 79 | none | Keep teaching marks readable at child scale |

Clinic basket variants are kitten, puppy, bunny and chick. Doors and windows on building facades, shelf contents, seats attached to desks and easel equipment belong to their parent painter and share its footprint. Scene layouts and prop variants are in `web/assets/data/scenes/{town,home,bakery,school,clinic}.txt`.

## Ground and picture registries

Within each row the source, dimensions, footprint, art assessment and status apply to every listed identifier. All entries retain their originals. UI dimensions are caller-selected logical pixels. Canvas pictures have no world collider.

| Family / renderer under web/scripts/art | IDs | Dimensions / collision | Quality and review action |
|---|---|---|---|
| Terrain · environment.js | grass, flowers, path, plaza, sand, soil, wood, tilefloor, carpet, doormat | 48 × 48 / walkable | Retain route boundaries; review seams and repeated motifs |
| Terrain · environment.js | water, wall, hedge, void | 48 × 48 / whole tile | Retain route boundaries; review seams and repeated motifs |
| Collectibles · environment.js | shell, leaf, feather, pinecone, ladybug, acorn, snail, butterfly, starstone, bluebell | 40 × 40 / none | Match book sticker markings to world find |
| Food · food.js | bread, strawberry, banana, apple, grapes, blueberry, lettuce, tomato, cucumber, cheese, egg, flour, milk, honey, carrot, potato | square / none | Keep ingredient recognisable whole, sliced and on plate |
| Kitchen vessels · food.js | board, bowl, pan, pot | square / none | Resolve rim depth and material |
| Kitchen tools · food.js | cut, mix, cook | square / none | Keep handle and working end distinct |
| Book stickers · stickers.js | shell, leaf, feather, pinecone, ladybug, acorn, snail, butterfly, starstone, bluebell, bear, bunny, fox, cat, apple_teacher, puppy, colors, shapes, numbers, animals, letters, kindness, cupcake, chef_hat, rainbow | square / none | Retain die-cut border and match world identity |
| Unlock illustrations · stickers.js | town_morning, bakery_party, rainbow_school, picnic_friends | requested width × height / none | Recompose figures using approved anatomy |
| Learning pictures · pictures.js | act.help, act.share, act.hug, act.wave, act.ignore | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | animal.cow, animal.dog, animal.cat, animal.duck, animal.sheep, animal.pig, animal.frog, animal.bird, animal.horse, animal.owl, animal.fish, animal.bee | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | balloon.red, balloon.orange, balloon.yellow, balloon.green, balloon.blue, balloon.purple, balloon.pink, balloon.brown | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | car.red, car.orange, car.yellow, car.green, car.blue, car.purple, car.pink, car.brown | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | face.happy, face.sad, face.surprised, face.sleepy | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | flower.red, flower.orange, flower.yellow, flower.green, flower.blue, flower.purple, flower.pink, flower.brown | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | habitat.farm, habitat.pond, habitat.tree, habitat.hive, habitat.house | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | num.0, num.1, num.2, num.3, num.4, num.5, num.6, num.7, num.8, num.9, num.10 | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | obj.strawberry, obj.ladybug, obj.carrot, obj.pumpkin, obj.banana, obj.sun, obj.leaf, obj.frog, obj.blueberry, obj.whale, obj.grapes, obj.eggplant, obj.pig, obj.flamingo, obj.acorn, obj.teddy, obj.ball, obj.clock, obj.cookie, obj.window, obj.gift, obj.cracker, obj.pizza, obj.tent, obj.cheese, obj.door, obj.book, obj.bus, obj.apple, obj.duck, obj.star, obj.fish, obj.flower, obj.cup, obj.hat, obj.tree, obj.moon, obj.bed, obj.breakfast, obj.bath | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | pet.kitten.sad, pet.kitten.happy, pet.puppy.sad, pet.puppy.happy, pet.bunny.sad, pet.bunny.happy, pet.chick.sad, pet.chick.happy | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | scene.lost_ball, scene.birthday, scene.fell_down, scene.surprise_gift, scene.bedtime | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | shape.circle, shape.square, shape.triangle, shape.rectangle | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | swatch.red, swatch.orange, swatch.yellow, swatch.green, swatch.blue, swatch.purple, swatch.pink, swatch.brown | square / none | Keep answer cue and count legible; harmonise contour |
| Learning pictures · pictures.js | tool.soap, tool.toothbrush, tool.towel, tool.comb, tool.stethoscope, tool.sponge, tool.bandage, tool.waterbowl, tool.heart | square / none | Keep answer cue and count legible; harmonise contour |
| Dishes · food.js | fruit_sandwich, veggie_sandwich, fruit_salad, pancakes, veggie_soup | square / none | Retain data-driven ingredient and preparation variants |
| Wardrobe · characters.js / body | boy, girl | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / skin | skin1, skin2, skin3, skin4, skin5, skin6 | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / hairstyle | short, bob, pigtails, curly, ponytail, bun | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / haircolor | brown, dark, blonde, ginger, lavender, mint | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / eyes | round, sparkle, sleepy | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / expression | smile, grin, calm | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / top | tee_sun, tee_stripe, hoodie_mint, shirt_star | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / bottom | jeans_blue, shorts_red, skirt_pink, skirt_tutu | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / dress | dress_sun, dress_dots | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / shoes | sneakers_white, boots_yellow, sandals | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / hat | hat_sun, cap_red, beanie_purple, crown_flower | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / glasses | glasses_round, sunglasses_star | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / backpack | bag_bear, bag_star | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| Wardrobe · characters.js / accessory | scarf_teal, bow_pink, cape_hero | character frame or square icon / none independently | Retain all selectable layers and item IDs |
| UI symbols · web/assets/sprites/ui.svg | play, back, close, menu, map, book, settings, hand, music, sound, voice, mute, lock, gift, check, star, globe, parent, person, plate, undo, trash, replay, heart, refresh, arrow-up, arrow-down, arrow-left, arrow-right, sparkle, pause, plus, minus, door, cook, puzzle | 48 × 48 viewBox / none | Retain functional shapes and accessible contrast |

Additional generated images include the scene-width tree-line backdrop (environment.js), sticker-slot and grouped counting pictures, assembled dish cards, outfit and NPC portraits, prop thumbnails and the town map. The map composites the town ground and prop painters at half world resolution. These reuse their parent sources without independent solids. App branding in `web/assets/icons/` includes icon.svg and 192, 512 and maskable 512 px PNGs. Retain app identity. Localisation, dialogue and rewards are data inputs.

## Rendering and validation

`web/scripts/engine/renderer.js` selects player, NPC and prop frames and ground-sort positions. `sprites.js` lazily bakes and evicts canvases and accounts for four decoded bytes per raster pixel. `game/src/world/map.rs` builds navigation from tile solidity and prop solids. The existing developer lab and character, environment, food and picture galleries provide later integration checks. Stage B is an offline comparison board with ten independent PNGs. Its runtime frame-rate and decoded-memory impact has not been benchmarked; the live client loads none of the review files. Compare actual device timings and decoded allocations during Stage F.

The replacement mapping for Emma and Benny records frame sizes, between-feet anchors, view names and proposed scale in `assets/references/character-turnarounds/stage-b.json`. Both designs received explicit user approval.

All eight Stage C five-view sets received explicit user approval. The complete NPC mapping, proposed heights and approval states are in `assets/references/character-turnarounds/stage-c.json`. The review gallery and lineup include the two player masters.

## Stage D environment prototypes

Nine transparent masters and their proposed dimensions are indexed in [the Stage D mapping](assets/references/object-scale/stage-d.json). The table and chair are components of the existing dining-table placement. The apple inventory icon uses the food master. Existing collision shapes in the mapping are recorded for integration review; the new artwork requires placement and clearance testing before runtime use. All nine Stage D designs and their proposed relative sizes received user approval.

## Stage E artwork for review

The [offline gallery](assets/references/stage-e/gallery.html) displays the individual masters. Search by source identifier, select a collection, or enable the world-scale comparison to see placed props beside Theo. Select an illustration to inspect the original PNG.

The [catalogue](assets/references/stage-e/catalogue.json) maps all 62 placed prop kinds, their scene variants, terrain, kitchen items, dishes, nature finds, stickers and learning pictures. Shared world and inventory images resolve to the same master. The home, dining-table components and other approved Stage D references retain their original files. The 23 literal teaching symbols (numerals, geometry and colour swatches) and the blank map boundary retain their existing renderers.

### Scale and placement

The [town building lineup](assets/references/stage-e/town-buildings.png) uses one child scale across all four entrances. The three new public buildings have a proposed roof width of 350 world units against their existing 328-unit-wide solid bodies. Their illustrated proportions determine the height. The catalogue records the live frame, solid geometry, use area and sort offset separately. World sizes and anchors are art-review candidates awaiting placement tests.

The [terrain proof](assets/references/stage-e/terrain.png) shows four adjacent 48-unit columns per material. Each 384-pixel texture covers a four-by-four tile region, with matching pixels along opposite edges. The four room wallpaper variants carry the home, bakery, school and clinic colours.

### States and integration

The swing has separately illustrated seats and a four-frame movement sequence. The wardrobe and bed include open and occupied artwork. Each clinic species has healthy and bandaged basket variants. The five named recipes link to matching finished-dish pictures. The live compositors still own free-form cooking combinations, animated water and other effects, navigation, map transitions and interactive states. Validate these paths with the approved artwork in Stage F.

The user approved the Stage E artwork and proposed world sizes on 23 November 2026. They are stored outside the live web bundle.


## Stage F runtime mapping

The renderer resolves approved source IDs through `web/scripts/art/atlas.js`. The exporter reads the Stage C and E mappings, packages shared WebP textures in `web/assets/art/`, and derives Canvas frame bounds and the matching Rust visual rectangles. Collision, use zones and sort lines live separately in `web/assets/data/props.txt`.

Run `python3 tools/export-art.py` with Pillow after changing an approved master, then run `tools/build.sh`. The release includes the generated WebPs in its versioned offline cache. The developer studio uses reference-only player sheets in `web/dev/player-art/`. The live player retains the existing wardrobe and animation rig. See [Stage F validation](docs/STAGE_F_VALIDATION.md) for measurements and test coverage.

## Phase 9 production inventory

Stage 9A planning. The cast, art, audio and content below are proposed. Keep existing asset IDs and approved files. The [art guide](ART_STYLE_GUIDE.md), [audio guide](AUDIO_STYLE_GUIDE.md) and [Phase 9 plan](PHASE_9_PLAN.md) define review and integration.

### Speaking cast

All nine new NPCs need original five-view references (front, three-quarter, left, right, back), runtime directional clips, portrait art, reviewed English and Indonesian scripts and playable voices. Reuse the approved animation controller and hand attachment approach. Review idle, walk, turn, talk, wave, happy, sit, pick up, hold, give, receive and play, plus the occupation actions below. Require genuine limb motion on all runtime walks, stable ground anchors, side-profile anatomy, directional consistency and comparison beside both players. Repeated common actions can reuse rig timing where the new design's movement remains natural.

| Stage | Character and proposed role | First activity, visual direction and casting brief |
| --- | --- | --- |
| 9B | Leo, human child, 6 | Curious and patient. Plant, water, collect crops and feed animals. Child proportions, distinct workwear and watering-can grip. Bright, unhurried voice. |
| 9B | Grandpa Henry, human adult | Calm farm mentor. Prepare soil, water crops, demonstrate care and receive baskets. Older adult posture, sleeves, basket and watering grips. Warm, steady voice with room for responses. |
| 9B | Oscar, anthropomorphic otter | Gentle fishing guide. Observe the pond, demonstrate cast and release, and identify fish. Otter muzzle, small ears, tapered tail and rod attachment. Quiet, friendly voice. |
| 9F | Sophie, human child, 7 | Observant explorer. Kneel to observe, point out fish, gather fallen leaves and recognise butterflies. Attentive, curious delivery. |
| 9F | Noah, human child, 5 | Playful playground friend. Hide, peek, throw, catch and model movements. Lively delivery at a comfortable volume. |
| 9F | Amelia, human child, 5 | Imaginative friend. Draw, read, build sandcastles and prepare a picnic. Cheerful, reassuring delivery with distinct rhythm. |
| 9H | Mrs. Clara, human adult | Organised market keeper. Arrange fruit, count, sort and receive baskets. Clear quantity phrasing and friendly pauses. |
| 9I | Hazel, anthropomorphic hedgehog | Patient librarian. Sort books, point to pictures, turn pages and read seated. Defined snout and stable quill silhouette. Gentle storytelling voice. |
| 9I | Theo, proposed anthropomorphic beaver | Practical craftsperson. Assemble and decorate toy parts. Beaver muzzle, incisors and paddle-tail silhouette. Encouraging, slightly deliberate voice. **Name conflict:** the approved boy is already called Theo in the Art Studio. Reserve a distinct ID such as `workshop_beaver` and propose **Toby** as the display name, subject to approval. Preserve the player's name and assets. |

None of the other proposed names appears in the current runtime NPC definitions or the player/studio naming checked in this audit. Stage 9B voice pilots should cover greeting, invitation, one activity instruction and a warm response in each language. Confirm recording rights and pronunciation, preserve identity across both languages, and log approval per clip in the Audio Review Studio and existing licence records. Use approved pre-generated or licensed human recordings. Fully local, production-quality recordings are a stage dependency.

### Farm animals and wildlife

| Species | Existing reusable material | Production required |
| --- | --- | --- |
| Chicken | Clinic chick illustration and approved peep recording, egg ingredient icon | Adult hen and chick family silhouettes, directional idle/walk/eat, egg-laying/nest states and licensed authentic adult calls. |
| Duck | Approved pond duck prop and quacks | Directional walking/swimming/eating for a mobile farm animal. Show appropriate feed, such as duck pellets, and a clear water station. |
| Cow and sheep | Learning cards and approved cow moo/sheep bleats | Full-body directional idle/walk/eat and brush poses, textured species silhouettes and appropriate feed. |
| Goat | No matching authentic clip in the current soundscape manifest | Full-body directional idle/walk/eat and brush poses, species-appropriate feeding and authentic licensed goat calls. |
| Rabbit | Clinic art and approved rabbit nibble | Full-body directional rest/hop/eat and a sheltered pen. Reuse nibble or quiet movement where appropriate. |
| Trail birds and insects | Approved goldfinch and bee cues, generic nature icons, foliage | Match recordings to the illustrated species, animate perch/fly/observe, and illustrate three butterfly patterns and identified flowers. Use calm observation cues and no capture affordance. |
| Willow Pond fish | Generic learning card, fishbowl ripple reference | At least two recognisable fish for the first adventure, with localised fact, colour and size; expand with species illustrations and motion. Record restrained ripples/splash and reel Foley if existing water recordings are unsuitable. |

### Locations, items and content packs

| Stage | Reuse | Needed for review and production |
| --- | --- | --- |
| 9C Farm | Soil, paths, fences, basket, watering and produce Foley, existing carrot/tomato/cabbage props, approved produce icons | Prepared soil, seed packets, watering tool and contact FX, plant stages for carrot, tomato, potato, strawberry, pumpkin, corn, lettuce, cucumber, apple tree and sunflower. Include seed, sprout, growth and ripe states appropriate to each crop, including a flowering/fruiting tree and distinct lettuce/cabbage. Potato and several others already have ingredient pictures, but need world growth art. Add crop and quantity tiles for delivery. |
| 9D Farm care | Fences, approved calm animal sounds, clinic picture vocabulary, existing food icon family | Feed, troughs, safe pen footprints, brush, nest/egg state, world-scale animals, animal families and visual/audio recognition prompts. |
| 9E Pond | Existing shoreline, water, duck and lily pads | Fishing marker, rod and line attachment, cast/hold/reel/show/release animations, visual bite cue, ripples, album illustrations and dual-language narration. |
| 9F Playground | Rides, sandbox, picnic blanket, floor toys, hats, furniture and ball/sand Foley | Safe hiding clues, trajectories and hands for ball passes, sand pieces/decor, group poses, invitations, leader action icons, picnic/shared-meal props and friendship memory thumbnails. |
| 9G–9H Adventure and market | Existing map, request pictograms, fruit and vegetable icons, baskets and café items | Landmark/quantity guidance, market stall and display states, basket quantities, sorting markers, prepared picnic basket, teddy clues and delivery handoffs. |
| 9I Nature, library and workshop | Trees, flowers, water, existing collectibles, bookcase and page/wood Foley | Trail sign/bridge, observation art and species cards. Two scale-matched doors/interiors with reachable props. Original or licensed story illustrations, English/Indonesian page scripts and recordings. Snap pieces and finished art for car, boat, train, birdhouse, shape tower and frame. Include a visual boat float effect and safe bench tools. |
| 9J–9K Activities and accessibility | Existing UI symbols and approved feedback, puzzles and cooking visuals | Activity-specific pictures, hint and selection states, bilingual replayable instructions, optional pack readiness and mute-friendly cues. Author equivalent large touch targets and keyboard options. |

Track each new source with a stable asset ID, stage, owner/source/licence, approval status, source/runtime paths, dimensions or audio length, compressed and estimated decoded bytes, locale and activation policy. Track story art and audio by page for on-demand use. Record the finished sizes as exports enter review. Keep masters outside the runtime bundle and keep sample playback in the development studios.

### Stage 9B outputs

Three original transparent turnaround masters are stored under [phase-9b](assets/references/phase-9b/). Each has five views. Runtime heads, hair, hats, clothing and limbs use Canvas geometry and move with the character rig. The Art Studio shows the five-view reference sheets and lets developers compare the animated prototypes with Theo and Mia. Leo has ten bilingual clips in the game. Henry and Oscar have review animations and sixteen bilingual clips in the studios. All new voices are review candidates. See the [character review guide](docs/CHARACTER_GUIDE.md) for the encounter, anchor checks and export workflow.

### Stage 9L release inventory

Build `0df648309684` ships 1,272 original files including the generated service worker. The browser cache lists 1,271 entries. It includes 904 MP3s, 279 WebP images and the 416,036-byte WebAssembly module. Each locale has 404 voice-map entries. The build checks referenced audio exists before creating the cache. Developer studios, endurance fixtures, historical saves, and model files are outside the release. [Performance report](docs/PERFORMANCE_REPORT.md)
