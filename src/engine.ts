import type { Recipe, RecipeIngredient } from "./recipe.ts";

/**
 * Dialogue engine. Pure TypeScript, no I/O, no telephony. Input is a text utterance (already
 * transcribed), output is a reply written to be spoken aloud.
 */

export type Intent =
  | "next"
  | "back"
  | "repeat"
  | "quantity"
  | "help"
  | "stop"
  | "silence"
  | "ambiguous"
  | "unknown"
  | "ended";

export interface SessionState {
  /** 0-based index into recipe.steps. */
  readonly stepIndex: number;
  readonly ended: boolean;
}

export interface Turn {
  state: SessionState;
  reply: string;
  intent: Intent;
  /** True when the caller asked to silence the current speech. The session continues. */
  stopSpeech?: boolean;
}

const HELP_HINT = "Say next, back or repeat, or ask how much of an ingredient you need.";

export const FALLBACK_UNKNOWN = `Sorry, I can only help with this recipe. ${HELP_HINT}`;
export const FALLBACK_AMBIGUOUS = `I wasn't sure what you meant, so I stayed on this step. ${HELP_HINT}`;

// ---------- text helpers ----------

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

function hasPhrase(tokens: string[], phrase: string): boolean {
  const p = phrase.split(" ");
  for (let i = 0; i + p.length <= tokens.length; i++) {
    if (p.every((w, j) => tokens[i + j] === w)) return true;
  }
  return false;
}

function stem(word: string): string {
  if (word === "chili") return "chilli";
  if (word.length > 4 && word.endsWith("oes")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const NAV_PHRASES: Record<"next" | "back" | "repeat" | "stop" | "silence" | "help", string[]> = {
  next: ["next", "continue", "go on", "move on", "done", "finished", "ready"],
  back: ["back", "previous", "go back"],
  repeat: ["repeat", "again", "say that", "what was that", "one more time", "pardon"],
  stop: ["goodbye", "bye", "quit", "hang up", "end call", "finish"],
  silence: ["stop", "quiet", "be quiet", "pause", "enough", "shush"],
  help: ["help", "what can i say"],
};

const QUANTITY_CUES = ["how much", "how many", "what amount", "amount", "quantity"];
const NEGATIONS = ["not", "dont", "never", "no", "wait"];

const QUANTITY_STOPWORDS = new Set([
  "how", "much", "many", "of", "do", "i", "need", "use", "for", "the", "a", "an", "does", "it",
  "call", "what", "is", "are", "should", "add", "recipe", "amount", "quantity", "to", "this",
  "we", "you", "will", "can", "tell", "me", "required", "in", "my", "much", "have", "put",
  "next", "back", "step", "please",
]);

// ---------- speech text ----------

function stepText(recipe: Recipe, index: number): string {
  return `Step ${index + 1} of ${recipe.steps.length}. ${recipe.steps[index]}`;
}

function ingredientAnswer(ing: RecipeIngredient): string {
  return ing.measure === null
    ? `The recipe does not give an amount for ${ing.name}.`
    : `The recipe lists ${ing.name}: ${ing.measure}.`;
}

// ---------- quantity lookup ----------

function answerQuantity(recipe: Recipe, tokens: string[]): { reply: string; intent: Intent } {
  const query = tokens.filter((t) => !QUANTITY_STOPWORDS.has(t)).map(stem);
  if (query.length === 0) {
    const names = recipe.ingredients.map((i) => i.name).join(", ");
    return { intent: "quantity", reply: `Which ingredient? This recipe has ${names}.` };
  }
  const querySet = new Set(query);
  const scored = recipe.ingredients.map((ing) => {
    const words = new Set(tokenize(ing.name).map(stem));
    const allQueryInIng = query.every((q) => words.has(q));
    const exact = allQueryInIng && words.size === querySet.size;
    return { ing, allQueryInIng, exact };
  });
  const exact = scored.filter((s) => s.exact);
  const matches = exact.length > 0 ? exact : scored.filter((s) => s.allQueryInIng);
  if (matches.length === 0) {
    return { intent: "quantity", reply: `I don't see that ingredient in this recipe. Ingredients are ${recipe.ingredients.map((i) => i.name).join(", ")}.` };
  }
  if (matches.length > 1) {
    const names = matches.map((m) => m.ing.name).join(" or ");
    return { intent: "quantity", reply: `Do you mean ${names}?` };
  }
  return { intent: "quantity", reply: ingredientAnswer(matches[0].ing) };
}

// ---------- public API ----------

export function startSession(recipe: Recipe): Turn {
  if (recipe.steps.length === 0) throw new Error("Recipe has no steps");
  const state: SessionState = { stepIndex: 0, ended: false };
  return {
    state,
    intent: "help",
    reply: `Let's make ${recipe.title}. There are ${recipe.steps.length} steps. ${stepText(recipe, 0)} ${HELP_HINT}`,
  };
}

export function respond(recipe: Recipe, state: SessionState, utterance: string): Turn {
  const stay = (reply: string, intent: Intent): Turn => ({ state, reply, intent });
  if (state.ended) return stay("This session has ended. Goodbye.", "ended");

  const tokens = tokenize(utterance);
  if (tokens.length === 0) return stay(FALLBACK_UNKNOWN, "unknown");

  // Questions about amounts never move the step, even if they contain "next" or "back".
  if (QUANTITY_CUES.some((c) => hasPhrase(tokens, c))) {
    const { reply, intent } = answerQuantity(recipe, tokens);
    return stay(reply, intent);
  }

  const matched = (Object.keys(NAV_PHRASES) as (keyof typeof NAV_PHRASES)[]).filter((k) =>
    NAV_PHRASES[k].some((p) => hasPhrase(tokens, p)),
  );
  if (matched.length === 0) return stay(FALLBACK_UNKNOWN, "unknown");
  if (matched.length > 1) return stay(FALLBACK_AMBIGUOUS, "ambiguous");
  if (NEGATIONS.some((n) => tokens.includes(n))) return stay(FALLBACK_AMBIGUOUS, "ambiguous");

  const last = recipe.steps.length - 1;
  switch (matched[0]) {
    case "next":
      if (state.stepIndex >= last) {
        return stay(`That was the last step. Enjoy your ${recipe.title}! Say repeat to hear it again, or goodbye to finish.`, "next");
      }
      return advance(recipe, state, state.stepIndex + 1, "next");
    case "back":
      if (state.stepIndex <= 0) {
        return stay(`You are on the first step. ${stepText(recipe, 0)}`, "back");
      }
      return advance(recipe, state, state.stepIndex - 1, "back");
    case "repeat":
      return stay(stepText(recipe, state.stepIndex), "repeat");
    case "help":
      return stay(`You are on step ${state.stepIndex + 1} of ${recipe.steps.length}. ${HELP_HINT}`, "help");
    case "silence":
      return { state, intent: "silence", stopSpeech: true, reply: "Okay, I'll stay quiet. Say repeat when you want to hear the step again." };
    case "stop":
      return { state: { ...state, ended: true }, intent: "stop", reply: "Goodbye, happy cooking!" };
  }
}

function advance(recipe: Recipe, state: SessionState, stepIndex: number, intent: Intent): Turn {
  return { state: { ...state, stepIndex }, intent, reply: stepText(recipe, stepIndex) };
}

/** Holds independent sessions by id (for example a future call id). */
export class DialogueEngine {
  private readonly sessions = new Map<string, SessionState>();
  private readonly recipe: Recipe;
  constructor(recipe: Recipe) {
    this.recipe = recipe;
  }

  start(sessionId: string): Turn {
    const turn = startSession(this.recipe);
    this.sessions.set(sessionId, turn.state);
    return turn;
  }

  handle(sessionId: string, utterance: string): Turn {
    const state = this.sessions.get(sessionId);
    if (!state) throw new Error(`Unknown session: ${sessionId}`);
    const turn = respond(this.recipe, state, utterance);
    this.sessions.set(sessionId, turn.state);
    return turn;
  }

  end(sessionId: string): void {
    this.sessions.delete(sessionId);
  }
}
