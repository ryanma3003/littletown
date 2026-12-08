# Stage 9B character review

Leo is playable in Mimi’s Garden. Grandpa Henry and Oscar the Otter are available in the development studios. The three designs and their voice pilots are candidates for review.

## Play and review

1. From the project root, run `tools/build.sh` and then `node tools/serve.mjs web 8081`.
2. Open the game at `http://localhost:8081/`. Choose **Play** and finish the character setup if prompted. Open the map and choose **Mimi’s Garden**. The player walks there along the town’s existing paths.
3. Look for Leo in the sage-green overalls near the carrot beds, just west of the garden waypoint. Tap him, choose **Find a carrot**, and pick one of the pictures. Tomato leads to a spoken and written hint. Carrot leads to a short explanation of the root. The child can decline, close the conversation or replay the line. Switch the game language to try the Bahasa Indonesia version.
4. Open `http://localhost:8081/dev/art-studio.html#phase-9b`. Choose each character and direction. Compare feet, height and silhouette beside Theo and Mia. Use **Walk in place** to compare the strides, or **Walk across** to check foot contact during travel. Pause and step through the sixteen samples. The character selector also switches the five-view sheet and link to the corresponding Audio Review Studio samples. Review the job action and the pickup, hold, give and receive motions with the hand and held object in view.
5. For the offline check, serve `dist` from a different port. Let the release install fully, go offline and reload. The complete Leo conversation and both voices are included in the build.

## Runtime details

| Character | Scale and anatomy | Actions and integration |
| --- | --- | --- |
| Leo | About 76 world units to crown in the standing front pose, close to the 72-unit player reference. Tousled hair, visibly projecting nose in profile, mustard shirt, sage-green overalls and caramel boots. | Lives at tile `(16,24)` and visits `(18,24)` using existing NPC navigation. Checking a carrot and returning to his station use the existing NPC loop. The authored dialogue introduces the crop through two large picture choices. |
| Grandpa Henry | About 104 world units with hat, with a longer torso and limbs and a defined hat, nose and beard profile. | Directional rig and watering demonstration in the studio. The can tracks the hand through the pour. |
| Oscar | About 90 world units with hat. Rounded otter ears, a broad low muzzle, separate paws and a tapered articulated tail. | Directional rig and casting demonstration in the studio. The rod originates at the hand and the line has no visible hook. |

The three prototypes share the Canvas character rig, and their faces, hair, hats, clothing and paws are drawn from the moving joints. The walk advances on sixteen samples at 24 fps. On a side-on step, the stance foot travels backward relative to the body at the same rate that the body moves forward. The other foot lifts and arcs past it, the knee bends, and the arms counter-swing. The upper body shifts over the stance leg. Leo, Henry and Oscar use different arm swing, foot clearance and torso sway within the same movement model. Oscar’s tail follows his stride. Leo’s in-world gait remains tied to travel distance and uses the same two footstep contacts per cycle.

**Turn** steps through the four gameplay directions in the studio. The fifth angle is part of each reference turnaround. Pickup, give, receive and play are review poses at this stage. Leo’s live encounter also uses the existing wave, notice, talk and reaction states. Leo’s garden activity is optional and does not create or consume an inventory item. His first meeting uses the existing saved `met` record, and the activity shares no request slot with Mimi.

The [turnaround masters](../assets/references/phase-9b/) retain transparent source art. The approved player and resident illustrations were visual references for the built-in ImageGen runs. [Prompt set](../assets/references/phase-9b/prompts.md) · [Art style guide](../ART_STYLE_GUIDE.md)

The [exporter](../tools/export-phase-9b.py) uses Pillow to align the five static reference views for the Art Studio. Run it from the repository with `python3 tools/export-phase-9b.py` after changing a prototype master. Leo’s ten conversation clips ship with the game. Henry and Oscar’s sixteen clips and all three reference sheets are available under the developer studio directory. Both studios are excluded by the release build.

The recorded voice candidates use separate fixed Supertonic 3 style blends across both languages. There are five clips per locale for Leo and four each for Henry and Oscar. They retain the existing recorded-audio mixer and offline path. Review the delivery, age fit and native pronunciation in both languages before cast approval. [Voice profiles](../web/dev/audio/metadata/voice-profiles.json) · [Audio licensing](../AUDIO_LICENSES.md)

## Phase 9 cast and activity review

The nine speaking residents introduced in Phase 9 are Leo, Grandpa Henry, Oscar, Sophie, Noah, Amelia, Clara, Hazel, and Toby. All use the existing world renderer and speaker-specific English and Indonesian clip maps. The studio previews the resident directions, walking frames, waves and working animations. The game uses dedicated action poses for fishing, ball passing, binoculars, produce handling and story illustrations.

The browser suite verifies distinct lower-body walk samples in all four directions for Leo, Henry and Oscar. Activity tests cover the player-facing flows for the market, butterfly trail, library, and workshop. Pose-by-pose visual approval is recorded separately from working activity controls. [Art Review Studio](../web/dev/art-studio.html) · [Test report](TEST_REPORT.md)
