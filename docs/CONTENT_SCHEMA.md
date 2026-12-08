# Stage 8A content authoring

In web/assets/data/props.txt, use the action token surface on an upright table prop. Keep its authored visual bounds and collision shapes. The interaction uses the ordinary prop use zone. In a scene file, prop dining_table 12 6 apple starts that instance with a plated apple. Omit the ingredient to start empty. Initial contents must reference a declared ingredient in recipes.txt. A scene and its prop index identify a runtime slot for the session.

To add a recipe, declare its ID, container, comma-separated ingredients, preparation steps and starting availability in recipes.txt. Reuse existing food art. Add matching recipe names to both localisation files. See the comments in that content file for accepted values.

Translation keys are shared between web/assets/localisation/en.json and id.json. Run the developer browser suite after editing either language.

## Phase 9 activities and bilingual audio

- Add town map destinations as stable `place <id> <tx> <ty>` entries. Put doorway collision and tap areas in the prop definition and keep an unblocked landing tile for both entry and exit.
- Define reusable adventure steps in `adventures.txt`. The loader validates scene, place, owner, target, and resource references. Changing an ID changes the matching saved counter. [Adventure engine](ADVENTURE_ENGINE.md)
- Place mini-game stations by adding a prop with `minigame:<id>` and referencing it in a scene. Keep interface text and spoken lines in both locales. [Mini-game framework](MINIGAME_FRAMEWORK.md)
- Register local dialogue clips in each locale’s `_voice` map and in the Audio Review Studio manifest. Store dynamic narrator variants using the translation key followed by its ordered arguments, such as `carefarm.welcome|word.hen`. Keep recording sources and exact excerpts in the environment manifest.
