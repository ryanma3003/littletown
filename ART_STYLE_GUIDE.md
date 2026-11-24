# Little Town Adventures · Art style guide

## Master reference

Use Theo and Mia in `assets/characters/1x/{boy,girl}/views/`. Compare the front, three-quarter, both profiles and back at a common ground line before detailing any new silhouette. The approved PNGs depict slender children with substantial hair volume, small hands, narrow shoulders and clearly articulated knees, ankles and shoes. The measured head shares are 37.6% for Theo and 36.7% for Mia (concept/characters/out/measure.json). The live procedural rig uses different proportions. Its dimensions govern movement and framing only.

## Line, light and colour

The original illustration uses shaped paths, tapered interior marks and quiet local shading. At a roughly 600 px child height the master contour is 3.4 px of espresso brown (#5a3a30). Use this physical stroke scale across adjacent objects. Thin the marks around nostrils, lips, hair partings, seams and knuckles. Group hair into locks and foliage into branching masses. Leave breathing room between interior marks.

| Master swatches | Application |
|---|---|
| #7b4a2d, #8c4a2a, #5a3a30 | chestnut hair, wood, contour |
| #ffe1cd, #fff7ea, #fbf1de | player skin, warm whites, reflected light |
| #8fbde9, #5a74a2, #5f8dcd | jacket, denim, shoe blue |
| #f5a9bc, #e08aa2, #ec8ba2 | fabric base, fold, rose accent |
| #ffd35e, #a3e0c9 | small gold and mint accents |

Preserve the established range of skin tones. Use richer local colour at contact edges and a broad light from screen upper left across all directions. Reserve tiny bright marks for eyes, glass and polished metal. Give fabric one fold at a bend and a softly darker underside. Use sparse grain following wood length, broad value changes on stucco, short broken strokes on stone, and quiet edge reflections on glass. Keep texture below the contrast of facial features. At 72 units high the eyes, nose break, mouth and hand silhouettes take precedence over texture.

## Turnarounds

Place eyes below the forehead, ears beside the jaw hinge and a shallow chin beneath the mouth. In profile, draw the brow, bridge, nose tip, lips and chin as successive changes of contour. In three-quarter view compress the far cheek and far eye. Keep the back of the skull full and carry the hairline round the ears. Show adults through a longer rib cage and limbs, smaller head fraction and a stable stance. For animals establish the skull, muzzle length, ear insertion, paw shape and tail before clothing. In both profiles place the far limb behind the near limb and keep the light on the same screen side. Carry aprons, hair parts, pockets and accessories around the body.

## Scale chart and ground plane

Use H = 72 world units from ground contact to child crown. One tile is 48 units. Align the soles first. These are review targets. Record approved exceptions by prop before changing a scene.

| Subject or landmark | Target in H | Review cue |
|---|---:|---|
| Children / small animals | 0.85–1.15 | shoulder and eye contact |
| Adults / medium animals | 1.25–1.55 / 1.10–1.40 | hands at working surface |
| Large animals | 1.30–1.65 | distinguish skull from hat |
| Chair / bench seat | 0.35–0.45 | check existing seated pose at 18 units |
| Tabletop | 0.55–0.75 | check wrist and elbow |
| Sign / lamp | 1.30–1.80 / 2–3 | readable sign, clear overhead light |
| Door opening | 1.60–2.10 | adult and chef hat clearance |
| Small / mature tree | 2–3 / 3–5 | crown overhang and trunk clearance |

Use an upright front elevation with shallow visible tops. Keep vertical posts vertical, roof ridges and door lintels parallel to corresponding wall edges, and circular horizontal rims elliptical. Match table tops, paths and thresholds to the existing orthographic ground grid. Give objects weight at their points of contact. Keep tile edges continuous, distribute low-contrast texture across multiple tiles, and give paths a distinct value from grass.

## Frames, anchors and physical geometry

Approved single frames measure 296 × 613 with anchor (148,603). Half-size files rasterise to 148 × 307. Current bake frames in world units are 64 × 98 at (32,92) for players and 78 × 130 at (38,122) for NPCs. Keep PNG masters separate from runtime exports. Use front, three_quarter, left, right and back filenames, a common canvas per character, small transparent bleed, and an explicit between-feet anchor. Preserve one pixel-to-world scale across a turnaround. Pack animation frames only after approval.

For a placed prop store visual extents, bottom-centre ground anchor, solid shapes, use shape and sort offset in world units. Use trunk or base solids for trees, lamps and signs, and occupied ground for furniture. Leave flowers traversable. Doors must match scene entrances. Draw overhangs across neighbouring cells. Sort at the ground contact and pick or interact independently of the solid. Check both sides of the sort line in the existing developer lab and check colours, anatomy and edges beside both children at 1:1 gameplay size.
