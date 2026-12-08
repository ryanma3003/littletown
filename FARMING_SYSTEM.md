# Little Sunshine Farm

Stage 9C adds two teaching plots beside the existing garden path and brings Grandpa Henry into the town. The existing Mimi conversation, harvest props, basket and delivery request still work. The teaching plots grow carrots in the first playable farming slice.

## Play the first harvest

1. Open the map and choose **Mimi’s Garden**. Look for Grandpa Henry and the two small soil beds just northwest of the garden waypoint.
2. Talk to Henry and choose **Help me grow a carrot**. Close the reminder to play. The carrot button opens the current reminder. Planting also works before accepting the adventure.
3. Tap a teaching plot. Prepare the soil, plant the carrot seed, water it, tend the sprout and check beneath the leaves. Each action updates the bed immediately. Harvest when the root is ready and your hands are free.
4. Tap the existing harvest basket to store the carrot. Tap it again with empty hands to take it out. Bring that carrot to Henry to finish **My First Harvest** and unlock vegetable soup. The original café reward route also unlocks the recipe.
5. Grow a separate carrot. Carry it to your home stove or the bakery counter and choose **Use my garden carrot**. For vegetable soup, use the soup pot, add a potato and a tomato, then cut, cook and plate the soup.

The plot panel shows one illustrated action and can replay Henry's instruction. The adventure can be set aside without changing any planted crops. Reopening Henry's conversation lets the player resume. The picture-book garden lesson with Leo is still available.

## Ownership and saves

| State | Authoritative record |
| --- | --- |
| Plot | Stable scene variant ID and soil → prepared → seed → sprout → growing → ripe. Harvest resets only that plot after the carrot is placed in an empty hand. |
| Hand / table | A grown carrot uses the existing carried-item and surface slots. A separate bit records whether it has been through the basket. |
| Basket | The existing basket displays both kinds of carrots. Grown carrots are withdrawn first while available. Older produce counts keep their original save keys. |
| Henry | One basketed carrot is consumed after accepting the adventure. Completion persists and a repeated visit cannot grant the reward again. |
| Cooking | The garden carrot remains in the hand until plating succeeds. Undo, clear and leaving the kitchen release the draft reservation. Plating replaces the held carrot with the prepared dish. The dish uses the existing prepared-food behaviour. |

V2 stores plot stages, the farm basket, the adventure state, and any grown carrots held or placed at recognised tables. Loading a v1 save starts the farm empty and retains legacy produce, requests, unlocked recipes and settings. Growth depends on play actions, so quitting mid-stage or playing offline is safe.

## Care for the farm animals

Choose **Farmyard** on the map. The hen, duck and sheep pens sit in a row along the path north of the garden. Tap a pen to walk up and open its illustrated care card.

1. Choose the animal’s feed. The hen and duck each have their own pellets, and the sheep gets hay. The animal walks to the feeder and eats. Top up the drinking water in any order. [University of Minnesota Extension](https://extension.umn.edu/agriculture/animals-and-livestock/poultry/raising-chickens-for-eggs) · [NC State Extension](https://poultry.ces.ncsu.edu/backyard-flocks-eggs/other-fowl/feeding-ducks/) · [Penn State Extension](https://extension.psu.edu/feeding-the-flock)
2. Collect the two eggs already in the hen’s nest. The basket count persists, and practising care again keeps the nest empty after both eggs are collected.
3. Listen to the animal or start **Match animal sounds** from any pen. Each round covers a different farmyard animal. The same three-round activity uses picture matching when sound is muted.

The feed and water marks persist independently in the existing progress records. Practice resets only those two marks for the current pen. The game has no care countdown. Each animal has a local walk cycle, a blink, and a head movement for feeding and drinking. The hen’s new field recording and the existing duck and sheep calls are packaged for offline play. [Audio credits](AUDIO_LICENSES.md)

## Implementation and review

- Add an authored `farm_plot` instance with a unique stable variant ID. The definition contains the clickable footprint, solid and use zone. The painter redraws the same bed for each stage.
- Farmer dialogue, plot audio and the current objective are bilingual. Recordings are local, stage review candidates and use Henry’s Stage 9B voice design.
- Run the native checks and the browser suite, then play the normal map-to-plot, basket, delivery and kitchen routes. Check a save after watering and an offline reload. Try closing the kitchen after adding a carrot, then reopen and plate it.

## Integration review

The Stage 9L endurance route repeatedly prepares, grows, harvests and baskets a carrot. The Rust suite covers using a separately harvested carrot in a recipe and restoring saved farm state. [Test report](docs/TEST_REPORT.md)
