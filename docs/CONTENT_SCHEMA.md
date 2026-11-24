# Stage 8A content authoring

In web/assets/data/props.txt, use the action token surface on an upright table prop. Keep its authored visual bounds and collision shapes. The interaction uses the ordinary prop use zone. In a scene file, prop dining_table 12 6 apple starts that instance with a plated apple. Omit the ingredient to start empty. Initial contents must reference a declared ingredient in recipes.txt. A scene and its prop index identify a runtime slot for the session.

To add a recipe, declare its ID, container, comma-separated ingredients, preparation steps and starting availability in recipes.txt. Reuse existing food art. Add matching recipe names to both localisation files. See the comments in that content file for accepted values.

Translation keys are shared between web/assets/localisation/en.json and id.json. Run the developer browser suite after editing either language.
