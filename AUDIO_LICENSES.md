# Audio licensing and attribution

Acquisition and renders were completed on **25 November 2026**. Bundled NPC dialogue is under [web/assets/audio/voices](web/assets/audio/voices). Bundled animal and ambience recordings are registered in the [runtime soundscape manifest](web/assets/audio/environment.json). The original synthesized cat comparison is under [web/dev/audio](web/dev/audio).

| Game asset IDs | Original source and creator | Terms, use and changes |
| --- | --- | --- |
| `animal.cat.soft-meow`, `animal.cat.food-meow`, `animal.cat.sleepy-purr` | Kerzoven's [Cat Purr & Meow](https://opengameart.org/content/cat-purr-meow). Original WAVs `cat_softmew.wav`, `cat_mewfood.wav`, `cat_purrsleepy_loop.wav`. | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Commercial use, redistribution and modification permitted without attribution required. Credit retained. The clips were filtered, levelled, faded and encoded as mono MP3. The purr is a three-second excerpt and plays as a one-shot. |
| All recorded `npc-voice` entries in the [production manifest](web/dev/audio/metadata/production-manifest.json) | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3), Supertone Inc., fixed presets F1–F5 and M1–M5. Rendered locally using the game's bilingual dialogue and concrete café menu variants. | The [Supertonic 3 OpenRAIL-M license](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE) §6 states that Supertone claims no rights in generated output subject to the licence. These outputs can be edited and redistributed, including commercially, subject to its use restrictions. Attachment A requires clear disclosure that the output is machine-generated. Dialogue, parents' settings and the review studio carry this disclosure. The model weights are absent from the studio and release. |
| Original synthesized cat comparison | Render of the project's existing `cat` Web Audio recipe from `web/scripts/audio.js`. | Project source audio, no external recording. The review file captures the generated call and is level-compensated for the review volume control and transcoded to MP3. |
| Original voice comparison | Project dialogue text and babble generator, plus browser/platform SpeechSynthesis. | Played through the original browser voice path. There are no distributed recordings of operating-system or browser voices. |
| Other existing audio | Runtime recipes in `web/scripts/audio.js`. | The repository inspection found no imported recordings or third-party audio library files to attribute. Project recipe authorship follows repository history. |

The user approved the twelve Stage B Emma and Benny clips, the three authentic cat recordings, and the complete Stage C NPC collection on 25 November 2026. Stage D's animal and environmental collection was approved on 26 November 2026. The production manifest records the voice scripts, sources and review status. No identifiable voice was cloned.

## Stage D recording rights

The runtime manifest records each exact game ID, original filename or publicly playable HQ preview, creator, source page, licence URL, download date and excerpt settings. The parents' settings include recording credits and licence links. All recordings were issued for reuse, with the US National Park Service material identified as a US federal public-domain work. CC0 permits commercial use and redistribution with or without modifications. CC BY permits commercial use, edits and redistribution with credit, a licence link and a description of changes. CC BY-SA also requires adapted recordings to remain under the matching ShareAlike terms. Those terms apply to the corresponding adapted audio files.

| Runtime assets | Recording credit and rights |
| --- | --- |
| `animals.cow.moo`, `animals.duck.quack-*`, `animals.pig.grunt-*`, `animals.sheep.bleat-1` | Secretlondon, [Mudchute City Farm recordings](https://opengameart.org/content/farm-animals), CC BY-SA 3.0. |
| `animals.sheep.bleat-2` and `animals.dog.bark-*` | mikewest and AntumDeluge, [Sheep Baa](https://opengameart.org/content/sheep-baa), and Brandon Morris, [Dog barking mono](https://opengameart.org/content/dog-barking-mono), CC0. |
| `animals.hen.cluck` | alys, [Hen announcing she’s lain an egg](https://commons.wikimedia.org/wiki/File:Hen_announcing_shes_lain_an_egg.ogg), public-domain field recording. The game uses a level-adjusted 2.45-second mono excerpt beginning at 0.22 seconds. |
| `animals.frog.croak`, `animals.owl.hoot`, `animals.bee.hive` | US National Park Service, [Pig Frog](https://commons.wikimedia.org/wiki/File:PigFrog_EvergladesNP.ogg), US public domain. Vianney Bajart, [Tawny Owl](https://commons.wikimedia.org/wiki/File:Strix_aluco_male.oga), CC BY-SA 4.0. Skinkie, [Honeybee hive](https://commons.wikimedia.org/wiki/File:Honeybee-hive.ogg), CC0. |
| `animals.horse.whinny` and `animals.bird.goldfinch-*` | Alexander, [Horse Neigh Sound](https://orangefreesounds.com/horse-neigh-sound/), CC BY 4.0. Roberto Picone and qubodup, [European Goldfinch Song](https://opengameart.org/content/birdsong-carduelis-carduelis-european-goldfinch), CC BY 3.0. |
| `animals.rabbit.nibble` and `animals.chick.peep` | voltiment555, [Rabbit Eating](https://opengameart.org/content/rabbit-eating), and Garuda1982, [chicks chirping](https://freesound.org/people/Garuda1982/sounds/692608/), CC0. |
| `ambience.fountain.basin`, `ambience.fishbowl.ripple`, `ambience.garden.leaves` | bassimat, [Fountain basin](https://freesound.org/people/bassimat/sounds/863058/), NichelleMedia, [Various Water Splashes](https://freesound.org/people/NichelleMedia/sounds/614850/), and Brandon Morris, [Moving leaves](https://opengameart.org/content/random-sounds-samples), CC0. |
| `ambience.town.bed`, `ambience.garden.bed`, `ambience.playground.bed` | Thimras, [Park ambiences](https://opengameart.org/content/park-ambiences), CC0. |
| `ambience.home.bed`, `ambience.bakery.bed`, `ambience.school.bed`, `ambience.clinic.bed` | artemditkovsky, [Room Tone Small Apartment](https://freesound.org/people/artemditkovsky/sounds/860933/), richwise, [Kitchen Room Tone](https://freesound.org/people/richwise/sounds/881436/), mht23SD, [Study Room Tone](https://freesound.org/people/mht23SD/sounds/707882/), and Soup_UnderScore, [Empty Office Space](https://freesound.org/people/Soup_UnderScore/sounds/708021/), CC0. |

Stage D edits comprise excerpts, filtering, gentle levelling, fade tails, mono or stereo MP3 encoding, and crossfaded loop seams on ambience. The three approved Kerzoven clips were copied byte for byte into the gameplay bundle.

## Stage E footsteps and Foley

Acquired and prepared on **26 November 2026**. These recordings were shortened to contact events, filtered, levelled, faded and encoded as mono MP3. The [runtime manifest](web/assets/audio/environment.json) associates every take with its original filename, recording credit, source page, licence, duration and approval status. The Parents area shows source and licence links.

| Assets | Source and terms |
| --- | --- |
| Grass, paved path, wood, carpet, glass contact and wooden toy | Kenney, [Impact Sounds](https://kenney.nl/assets/impact-sounds), from the [public mirror](https://instrictlogic.com/AssetLibrary/sounds/banks/material-impacts-footsteps-kenney-2362a2f7/). CC0. |
| Stone, sand and sandbox scuff | Fantozzi, edited by qubodup, [Fantozzi's Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone). CC0. |
| Soil and indoor tile | Sadiquecat, [Walking on dirt](https://freesound.org/people/Sadiquecat/sounds/802067/). jtnewlin13, tile recording edited by qubodup in [Footsteps w Clothes Loop](https://freesound.org/people/qubodup/sounds/816018/). CC0. |
| Wooden doors, wardrobe, drawer, toy box and seesaw pivot | Laleksic, [Various Sound Effects](https://opengameart.org/content/various-sound-effects). CC0. |
| Cloth, chair and paper | khenshom, [Fabric Rustle and Shuffle](https://freesound.org/people/khenshom/sounds/527698/). jashngooyen, [Squeaky Chair](https://freesound.org/people/jashngooyen/sounds/556763/). StarNinjas, [10 Book Page Flips](https://opengameart.org/content/10-book-page-flips). CC0. |
| Brush, ball and swing | Akseniya Avramova, [Brush painting sounds](https://freesound.org/people/digital.arts.MA/sounds/729108/). vhschool2019, [Basketball Bounce](https://freesound.org/people/vhschool2019/sounds/716925/). karlis.stigis, [Swing](https://freesound.org/people/karlis.stigis/sounds/168640/). CC0. |
| Fridge, plates, bowl and produce | Breviceps, [Open fridge](https://freesound.org/people/Breviceps/sounds/458402/). davjanus, [Plates Set Down](https://freesound.org/people/davjanus/sounds/420440/). simosco, [Spoon clanking in ceramic bowl](https://freesound.org/people/simosco/sounds/235573/). OwlStorm, [Fruit Impact 1](https://freesound.org/people/OwlStorm/sounds/209012/). CC0. |
| Chopping and boiling | DavidW, [Kitchen Ambience, SFX](https://opengameart.org/content/kitchen-ambience-sfx). CC BY 4.0, with attribution and edit disclosure as listed in the manifest. |
| Mixing, pan sizzle, pouring, running tap and watering can | dynamique, [Stirring Bowl](https://freesound.org/people/dynamique/sounds/554557/). Squidems, [Egg frying in pan](https://freesound.org/people/Squidems/sounds/709951/). Norcufe, [Cup of water](https://freesound.org/people/Norcufe/sounds/539830/). florianreichelt, [Sound of a water tap](https://freesound.org/people/florianreichelt/sounds/451761/). Bricklover, [Watering with a Watering Can](https://freesound.org/people/Bricklover/sounds/532890/). CC0. |

The user approved all 58 Stage E recordings on 26 November 2026. Their individual approval dates are stored in the runtime manifest.

## Stage F scene music

The six arrangements use Little Town Adventures' existing melody, tempo and harmony as their starting point. The acoustic instrument notes were pitched, edited, performed as new arrangements, mixed in stereo, levelled, and encoded for in-game loops. The source libraries dedicate these samples to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Credit is also available in the Studio and in the parents' area.

| Instrument | Recording source |
| --- | --- |
| Upright piano, concert harp and flute | Versilian Studios and contributors, [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/). Original samples in the [Upright Piano](https://github.com/sgossner/VSCO-2-CE/tree/master/Keys/Upright%20Piano), [Harp](https://github.com/sgossner/VSCO-2-CE/tree/master/Strings/Harp) and [Flute](https://github.com/sgossner/VSCO-2-CE/tree/master/Woodwinds/Flute) folders. |
| Marimba | Versilian Studios and contributors, [Versilian Community Sample Library](https://versilian-studios.com/vcsl/). Soft outrigger takes in the [Marimba folder](https://github.com/sgossner/VCSL/tree/master/Idiophones/Struck%20Idiophones/Marimba). |

The 120 ms playback-unlock file is generated digital silence.

The user approved the six Stage F music arrangements and mixer on 26 November 2026.

## Stage G recorded instructions

The 264 English and Indonesian narration recordings use the existing local [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) F2 preset from Supertone Inc. The [OpenRAIL-M output terms](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE) and machine-generated disclosure described above also apply to these recordings. The Studio lists each transcript, language, source and review status. Gameplay ships 24 kHz mono MP3 voice files. Model weights and PCM masters are kept outside the release. The user approved all 264 recordings in Stage G on 28 November 2026.

## Stage 9B voice review candidates

The 26 Stage 9B English and Indonesian clips were generated locally with the cached Supertonic 3 model. Each character has one independently weighted style across the two languages. Leo uses M2/F4 (68/32), Grandpa Henry uses M5/M1 (54/46), and Oscar uses M3/M4 (58/42). Mixing the model’s style and duration embeddings happens before inference. The encoded outputs are 24 kHz mono MP3. The existing Supertonic 3 OpenRAIL-M output terms and machine-generated disclosure apply.

The [Audio Review Studio manifest](web/dev/audio/metadata/production-manifest.json) identifies the source, style weights, language, transcript, encoded duration and candidate status per clip. Ten Leo clips ship for local offline gameplay. The sixteen Henry and Oscar samples are studio assets.

## Stage 9C farm dialogue

Stage 9C reuses Henry’s bilingual greeting and invitation and adds 34 locally generated instruction, adventure and feedback clips. The clips use the same Supertonic 3 M5/M1 style blend (54/46) and the existing OpenRAIL-M output terms and machine-generated disclosure. See the [Audio Review manifest](web/dev/audio/metadata/production-manifest.json) for scripts, file locations and candidate status. Both languages are included in the offline release.

## Stage 9E pond dialogue and cues

Willow Pond ships Oscar’s eight Stage 9B recordings and twelve new bilingual recordings made with his existing Supertonic 3 M3/M4 style blend (58/42). The same output terms and machine-generated disclosure apply. The pond ripple cue reuses the CC0 fishbowl splash listed above. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

## Stage 9F friendship voices

The release includes 24 English and Indonesian clips for Sophie, Noah and Amelia. The local Supertonic 3 style blends are F1/F4 (64/36) for Sophie, M2/M4 (62/38) for Noah and F3/F2 (71/29) for Amelia. The OpenRAIL-M output terms and machine-generated disclosure apply. Amelia reads the three original pages of *The Little Seed*. Ball passing uses the existing game effects. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

## Stage 9G picnic voices

Amelia’s invitation, step prompts, and completion line add 18 English and Indonesian recordings. They use her existing local Supertonic 3 F3/F2 voice blend (71/29) and the same OpenRAIL-M output terms and machine-generated disclosure. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

### Stage 9H Market Morning

Mrs. Clara’s 24 bilingual recordings use a locally generated Supertonic 3 F5/F2 style blend (73/27). The same OpenRAIL-M terms and machine-generated voice disclosure apply. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

### Stage 9I Butterfly Nature Trail

Sophie’s 18 bilingual trail prompts use her existing local Supertonic 3 F1/F4 voice blend (64/36). The goldfinch observation uses the existing bird recordings in the runtime soundscape manifest. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

### Stage 9I Little Story Library

Hazel’s 40 bilingual story, dialogue, and activity clips use a locally generated Supertonic 3 F2/F4 style blend (62/38). The existing OpenRAIL-M terms and machine-generated voice disclosure apply. *The Lantern in the Rain* is original to Little Town. *The Little Seed* reuses the original story and artwork from the playground reading activity with a new narration by Hazel. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

### Stage 9I Happy Hands Workshop

Toby’s 18 English and Indonesian dialogue and activity clips use a locally generated Supertonic 3 M4/M2 style blend (67/33). The existing OpenRAIL-M terms and machine-generated voice disclosures apply. The toy boat reuses the existing pond ripple cue. [Audio Review manifest](web/dev/audio/metadata/production-manifest.json)

## Stage 9K bilingual narration and soundscape

The release adds 132 local Supertonic 3 recordings. The narrator uses F2, while Sophie, Oscar, Noah and Toby retain their established voice blends. The English and Indonesian scripts, styles, durations and review status are listed in the [Audio Review Studio manifest](web/dev/audio/metadata/production-manifest.json). The OpenRAIL-M output terms and machine-generated voice disclosure apply.

The farm, pond and Nature Trail use the existing species recordings and outdoor room tones. Indoor ambience reuses the existing quiet recordings. Crafting and mini-game interactions reuse the credited paper, cloth, wooden toy, sand, produce and watering-can sounds. The farm hen excerpt comes from alys’s public-domain [hen recording](https://commons.wikimedia.org/wiki/File:Hen_announcing_shes_lain_an_egg.ogg). Exact source and adaptation details are in the [runtime soundscape manifest](web/assets/audio/environment.json).

### Release validation

Stage 9L validated that both locale voice maps and the recorded environment manifest are present in the built offline cache. The release browser tests exercised English and Indonesian voice playback, replay and cancellation. [Test report](docs/TEST_REPORT.md)
