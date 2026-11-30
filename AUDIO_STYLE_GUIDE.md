# Little Town Adventures audio style guide

## Performance

Aim for an intimate, warm storybook reading for children aged 3–7. Give important words room, leave short pauses for the child to respond, and preserve natural breathing and consonants. Record distinct takes for neutral delivery, delight, curiosity, surprise, reassurance, gratitude and gentle laughter when the scene calls for them. Direct speakers through the child's immediate situation. Avoid post-process pitch changes and caricature growls, squeaks or shouty peaks.

The [voice profiles](web/dev/audio/metadata/voice-profiles.json) cover all six residents, four cafe visitors, Theo, Mia and educational narration. Filter the [production manifest](web/dev/audio/metadata/production-manifest.json) by character and language to see the clip IDs and scripts. Each of the ten NPCs uses a distinct fixed neural preset across both languages. Theo, Mia and educational narration still await casting. Review spoken Bahasa Indonesia for local rhythm and everyday phrasing, including address forms such as Bu Emma. Review English for natural stress and clear educational vocabulary. Use native language reviewers and preserve each character's personality across languages even if casting differs.

Storybook animals speak with a character voice. Small nonverbal reactions belong at specific moments. Ordinary animals use authenticated species recordings, selected for calm calls and recognisable character. For species that are typically quiet, a nearby step, rustle or water movement can convey presence. Keep quiz samples free of music or dialogue that would obscure the identifying sound.

## Places and interactions

| Location | Sound direction |
| --- | --- |
| Town centre | Gentle breeze, scattered birdsong and restrained nearby activity. Fade with distance and building entry. |
| Home | Soft room tone, wood, books, fabric and gentle kitchen actions. Space household events apart. |
| Bakery | Quiet kitchen bed, ceramic contact, wood counter, bowls and real mixing. Keep instructions foregrounded. |
| Garden, in town | Leaf movement, natural watering and infrequent birds or insects. |
| Playground, in town | Outdoor bed with swing hardware and ball contact timed to visible movement. |
| School | Quiet indoor bed, paper and gentle activity cues. Make teaching words easy to hear. |
| Clinic | Calm room tone, very soft equipment Foley and quiet, authentic animal cues. |

Record wooden doors, drawers and furniture with gentle weight. Use fabric for clothing, paper for pages, ceramic for dishes and appropriate recorded water for filling or pouring. Build short non-repeating takes for the actual walking surfaces in town and interiors. Use foot contacts for steps, and retain the real material as it changes. Start hand, door and object sounds at visible contact. End sustained sounds when the action stops. Keep generated effects for short UI and abstract rewards where they fit.

Music should leave dialogue room, favouring acoustic colours, soft piano, light woodwinds and gentle percussion. Prepare loop points and crossfade scene changes. Duck music and competing ambience during important speech. Use a simple distance and pan curve for nonessential sources. Instructions remain intelligible with centred speech, subtitles and manual replay. Celebrate selectively, with friendly bilingual feedback. Give repeated instruction and encouragement the same care as positive feedback.

## Files, mix and review

- Keep full-resolution source recordings and consent records outside the runtime bundle. Use stable IDs, scene-aware load policies, and separately tracked compressed and decoded sizes. NPC dialogue MP3s are mono 24 kHz, 64 kbps. Use stereo where the scene bed or music benefits.
- Use clean edits, gentle filtering and restrained compression. Keep short lead-in and tails. Pilot targets are around −22 LUFS for voice, −26 LUFS for close animal calls and gentler levels for quiet purrs. Check encoded peaks and playback through the game mixer. Preserve comfortable playback on speakers and headphones.
- Give instructions first priority, followed by conversational speech, essential interaction cues and decorative audio. Reduce the number of concurrent instances before raising levels. Verify that muted play still explains the activity.
- Review the same transcript across original and candidate playback. Listen for pacing, emotional intent, native pronunciation, missing phonemes, clicks, noise, clipping, repetition and whether the sound fits the creature or action. Mark approval only after user review and link the approved take to its licence. Ship essential bilingual audio as local files after review.
