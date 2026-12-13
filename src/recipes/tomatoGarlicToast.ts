import type { Recipe } from "../recipe.ts";

/**
 * Provenance: original demo recipe written for this repository on 2026-12-10.
 * Not copied from ReapEat's pilot catalog or any website. Licence: same as this repository.
 * The shape follows ReapEat's Recipe type (title, ordered steps, ingredients) but is simplified.
 */
export const tomatoGarlicToast: Recipe = {
  id: "demo-tomato-garlic-toast",
  title: "Tomato garlic toast",
  source: "Original demo recipe, written for reapeat-cooking-line, 2026-12-10",
  ingredients: [
    { name: "bread", measure: "4 slices" },
    { name: "ripe tomatoes", measure: "3 medium" },
    { name: "garlic", measure: "1 clove" },
    { name: "olive oil", measure: "2 tablespoons" },
    { name: "chilli oil", measure: "1 teaspoon, optional" },
    { name: "fresh basil", measure: "6 leaves" },
    { name: "salt", measure: "a pinch" },
  ],
  steps: [
    "Dice the tomatoes and put them in a bowl. Tear in the basil leaves and add a pinch of salt.",
    "Peel the garlic clove and cut it in half.",
    "Brush both sides of the bread with the olive oil and toast it in a hot pan for two minutes per side, until golden.",
    "Rub the cut side of the garlic over the warm toast.",
    "Spoon the tomatoes onto the toast. Add chilli oil if you like, and serve right away.",
  ],
};
