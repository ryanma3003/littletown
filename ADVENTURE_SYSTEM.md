# Adventures

Talk to Amelia at the Playground and choose **A Picnic with Friends**. The book icon on the left opens Amelia’s guide with pictures, quantities, narration and directions for the current step.

1. Visit the Farmyard. Use the strawberry crate beside the animal pens twice.
2. Visit Benny’s Bakery. On the cutting board, add bread, strawberry and banana, then cut and plate the fruit sandwich. Bring each plate to the picnic basket beside the counter. Repeat for the second sandwich.
3. Return to Amelia and choose **Come with me**. Head to Willow Pond and use the small blanket on the west bank. Choose **Share the picnic** to finish.
4. Look for Amelia’s picnic in the book’s **Memories** and the picture in **Pictures**.

**Pause adventure** hides the reminder and saves the current step and basket contents. Talk to Amelia again to continue. After a reload, invite Amelia again if the guide asks for her. A sandwich is saved once it is packed. If you leave before packing a plate, you can make another at the counter.

## Market Morning

Visit **Mrs. Clara** inside **Little Town Market** and accept her shopping request. The illustrated guide shows two apples, three carrots and one tomato. Pick up the produce from the three crates at Little Sunshine Farm, then return to the market. At the sorting table, match each piece to its pictured bin. Bring the packed basket to Clara’s counter and confirm delivery.

Pausing or reloading preserves the basket contents and sorting progress. Clara’s order uses its own saved quantities, separate from the farm’s harvest basket and the bakery kitchen. After delivery, Clara suggests using apples to make fruit salad at Benny’s Bakery.

## Butterfly Discovery

Talk to **Sophie** by **Willow Pond** and pick **Butterfly Discovery**. The guide takes you to the trail southeast of the clinic. Observe the orange butterfly by the entrance, then cross the bridge to the blue and yellow butterflies. For each one, match the wing pattern and identify the colour to save its picture.

The **Discovery Album** in the book shows your saved pictures and any fallen leaf you collected. You can also match a wildflower and listen to the goldfinch at the lookout. Saved observations remain after closing the game, and the butterflies stay on the trail.

## Storytime with Friends

Enter **Little Story Library** on the main street and talk to **Hazel the Hedgehog** or use a bookshelf. Choose *The Lantern in the Rain* or *The Little Seed*, turn through the narrated pages, then match a picture to a spoken word, put the pictures in story order, and find an object in the illustration. The book cart also lets you match books to shelves by colour.

Use **Invite a friend** to find Amelia, Noah, or Sophie, then ask them to come with you. Friends can follow through the library door in either direction. Finishing a story with a companion adds a memory to the book. Page and puzzle progress and shelved books remain after reload.

## Build a Toy Boat

Visit **Happy Hands Workshop** on the west side of town. Talk to **Toby the Beaver** or use the workbench. Build the hull, mast and sail in order. Drag each piece to its outline, or select the piece and tap the outline. Choose a colour and stamp, then save the toy.

Use **Go to the boat landing** to visit the creek below the trail bridge. Tap the launch marker to float the boat from the bank and watch it return. The workshop has five other projects and the **Creations** album shows completed toys. Drafts, decorations and completed projects are saved.

## Adventure definitions

The Rust core loads and validates [adventures.txt](web/assets/data/adventures.txt). A definition names the owner, a possible picture and friendship memory, a pause policy, and a list of stable step IDs. Each step names its scene, map destination and any required prop, companion, item or quantity. Localised titles and instructions use the form `adventure.<id>.<step>`. Recorded prompts use those same keys under the owner’s voice entries.

The picnic uses location, collection, recipe packing, companion, and sharing steps. Market Morning reuses location and collection steps and adds sorting and delivery steps. Existing help requests continue to use their saved progress and are handled at the same world interaction boundaries. Only one authored adventure can be active at a time.

Adventure state, completed steps and deposited quantities use stable keys in the existing checksummed save. Actions validate the active step, scene, proximity and quantities before consuming anything. When an adventure grants a friendship memory or a picture, completion records it once.

## Stage 9J activities

| Station | Activity |
| --- | --- |
| Sprout sign at Sunshine Garden | Sequence the jobs that grow a carrot. |
| Butterfly sign on the Nature Trail | Turn over cards and match pairs of nature pictures. |
| Movement sign at the playground | Watch Noah and copy his moves in order. |
| Xylophone in the school | Copy a tune, or make and replay a tune of your own. |
| Produce basket in the market | Count fruit and vegetables into an order. |
| Laundry basket at home | Sort shirts, socks and towels into baskets. |

The stations use the selected learning level to set round length or quantities. Each round has a close button and can be replayed. The save records completed rounds. The current round, card positions and original tunes are held only while the activity is open.

The [adventure engine](docs/ADVENTURE_ENGINE.md) and [mini-game framework](docs/MINIGAME_FRAMEWORK.md) describe the authoring and save boundaries for adding content.
