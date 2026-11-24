# Living residents

Each resident alternates between a home activity and a nearby work station. Benny visits the bakery preparation area, Mimi checks the vegetable rows, Oliver visits the pond bank, Luna visits the art corner, Emma moves between school activities, and Max checks on the sand toys. Residents walk there using collision-aware paths, work for a few seconds, and return. An activity picture appears when they reach the station. The scene simulator skips absent residents and updates distant ones four times a second. Cafe visitors retain their separate seating and serving behaviour.

A nearby resident turns to the player and waves. A conversation interrupts their route. Closing it releases them to return to work. Dialogue includes a portrait, authored lines, replay, exit, and an optional illustrated help invitation. A child can decline or accept, revisit the reminder, or put the request aside and take it up later by speaking to the resident again.

## Authoring

In web/assets/data/npcs.txt, append a second activity tile (x and y), the request target and a pictogram after the work direction. Choose a walkable tile in the resident's scene next to the relevant object. A positive legacy wander-radius field enables the walk. The resident uses the authored station as its destination. Leave the extra fields off cafe visitors.

For a discovery request, use an interactive prop kind in the resident's scene as the target. The child completes it by reaching and using a matching prop. The special target dish means delivering a carried plate to that resident. Use the illustrated object in the prompt and give it a help.<resident-id> key in both localisation files.

For conversation variants, edit the NPC.topic entry in dialogue.json. Node t identifies a translated line. Optional choices in c can include an icon i, label key t, action a and destination node n. Existing dialogue actions support reactions, replies, activities and opening the map or book.

## Review walkthrough

Choose Garden on the map, talk to Mimi and select the carrot help button. Accept, tap the reminder to hear the request again, then tap a carrot in the garden. Mimi thanks the child and the reminder clears. Try declining on another visit. At the bakery, accept Benny's request and hand him a plate from the kitchen or the home table. One request can be active at a time. Active requests are saved locally.
