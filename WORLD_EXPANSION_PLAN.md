# Little Town world expansion plan

Stage 9A proposal. Coordinates are zero-based tiles in the existing 40 × 30 town. One tile is 48 world units. The layout keeps the four existing building doors, the town square, playground, garden and pond in place. The proposed spaces and routes need playability checks with their eventual art, collision solids and use zones.

## Town layout

The east–west residential road stays the arrival route from Home. Town Square connects the west playground to the southern garden and eastern pond path. The new market sits between the garden and pond routes. A small shoreline trail branches off the pond, and two new doors serve short indoor activities.

```mermaid
flowchart TD
    Home[Home and residential road] --- Square[Town Square]
    Bakery[Benny's Bakery] --- Square
    School[Little School] --- Square
    Square --- Playground[Friendship Playground]
    Playground --- Library[Little Story Library]
    Square --- Market[Little Town Market]
    Playground --- Farm[Little Sunshine Farm and Mimi's garden]
    Market --- Farm
    Square --- Pond[Willow Pond]
    Market --- Pond
    Pond --- Trail[Butterfly Nature Trail]
    Market --- Clinic[Animal Clinic]
    Farm --- Workshop[Happy Hands Workshop]
    Workshop --- Trail
```

Lines show walking connections over shared paths. Library and Workshop use the normal door transitions.

| Location | Existing anchor or proposed placement | Meaningful activities and landmarks |
| --- | --- | --- |
| Residential road and square | Keep Home `(5,7)`, bakery `(19,7)`, school `(32,7)` and the square `(20,17)`. Preserve the main road at y7–8 and branch paths via x8–9, x19–20 and x27–28. | Wardrobe and home cooking, café preparation and deliveries, school games, fountain and signpost. Keep the clinic door threshold at `(32,20)`, its map waypoint at `(32,21)` and the approach open. |
| Friendship Playground | Existing west sand area x2–12, y19–24 and adjacent equipment. Keep the fence opening at x8–9. Author safe hiding and passing spots around the edges and keep the riding zones and picnic blanket. | Noah's hide-and-seek and ball passing, Amelia's sandcastle, follow-the-leader, toy sharing, and existing rides. Consider a small climbing prop only after the existing and cooperative use zones fit. |
| Little Town Market | Trial space near x25–28, y20–22, south of the square and west of the clinic footprint. Keep x27–28 available as a through route and a clear approach to x29–35, y20–21. Offset low stalls west/south of the through lane. | Clara beside an illustrated produce stall, sorting counter and delivery basket. Connect to farm and bakery requests. |
| Little Sunshine Farm | Existing garden at x15–24, y23–27 with basket near `(14,24)` and entry via x19–20, y22. Add an interactive teaching row within reach of the central walk aisle. Trial a small southern or eastern animal nook only after clearance checks. | Mimi keeps her station and request. Leo introduces planting, Henry receives produce, and the existing basket guides children toward the farm. Stage animal care by species as art and safe use zones permit. Reserve space for one fruit-tree interaction without moving the approved apple trees. |
| Willow Pond | Keep water edge x36–38 around y10–15 and west approach `(33,12)`. Trial staffed fishing at the west bank near x34–35, y12–14 and a separate sheltered south-bank picnic spot. | Oscar teaches cast, reel, identify and release. Sophie observes with the player. Retain existing duck calls, rocks, lily pads and shell. Reserve a separate toy-boat launch point away from fish, ducks and the primary path. |
| Butterfly Nature Trail | Use a short shoreline loop on the east edge, from the south bank near y16 toward x36–38, y20–27. Connect to the south path below the clinic. Keep y21 clinic entry clear. | Illustrated flower, butterfly and bird observation points, fallen leaves and a small bridge or boardwalk if its geometry fits. Preserve the existing finds. Validate the open corridor past the east-side bush, tree and hedge. |
| Little Story Library | Trial a small frontage near x3–6, y11–13 with a door facing the west branch, approached along y14 from x8–9. Keep the acorn and existing trees accessible. | Hazel hosts books, picture vocabulary and short story sessions. Review overhead art near the existing west-path trees. |
| Happy Hands Workshop | Trial a small frontage near x26–28, y25–27 with a door facing the southern loop. Check the tree at `(26,24)`, the pine at `(30,26)`, and the farm's east walk access. | The beaver craftsperson hosts shape, construction and decorating activities. The southern route leads back to the pond launch point. |

If the draft footprints conflict with a current route or approved prop, try a smaller frontage, a shared room or a shifted activity point first. Any boundary extension should be the smallest needed and come back for review with the affected walk routes.

## Authoring and review

- Store region bounds, entry landmarks, activity points and safe companion wait/return points as scene metadata. Use an overlap margin at boundaries. Keep static collision and walk targets available across the town. Activate nearby actors and hotspots while the renderer culls by camera; pause distant activity timers and release inactive art/audio. Keep in-progress state independent of resource activation.
- Keep town travel on the existing walk grid, including keyboard, touch, joystick and tap-to-walk. Extend the map and names in English and Indonesian. Reuse existing optional map travel and make passive adventure guidance a separate action. Use stable destination IDs so existing `garden` and `pond` routes and prompts remain valid, with the new names as localised labels or aliases.
- Measure the shortest reachable path for every neighbouring pair and record walking time at the shipped speed before polishing the map. Confirm that active NPCs, a companion and placement previews leave the doors, narrow lanes and use zones clear. Try reachability from four directions and both sides of the sort line. Make pond water solid and shore interactions reachable from land. Give the bridge a defined safe crossing if used.
- Review with Theo and Mia and an adult scale reference. Add region bounds, activity points, camera/ground anchors, path clearance and collision overlays to the existing lab when the first location enters development. Play the normal doors, current rides and Mimi's request again after each adjacent change.

## Stage 9L navigation check

The production browser suite follows every authored map route and opens each of the seven building doors. The indoor scenes are Home, Benny’s Bakery, Little School, the Animal Clinic, the Market, Little Story Library, and Happy Hands Workshop. The town contains the square, playground, garden, farmyard, pond, Nature Trail, and boat landing. The sustained route also leaves and re-enters each building, including the clinic.
