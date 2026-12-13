export interface RecipeIngredient {
  name: string;
  /** Plain text measure exactly as written, e.g. "2 tablespoons". null = the recipe gives no amount. */
  measure: string | null;
}

export interface Recipe {
  id: string;
  title: string;
  ingredients: RecipeIngredient[];
  /** Ordered cooking instructions. */
  steps: string[];
  source: string;
}
