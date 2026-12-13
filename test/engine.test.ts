import assert from "node:assert/strict";
import { test } from "node:test";
import { DialogueEngine, FALLBACK_AMBIGUOUS, FALLBACK_UNKNOWN } from "../src/engine.ts";
import { tomatoGarlicToast as recipe } from "../src/recipes/tomatoGarlicToast.ts";

const LAST = recipe.steps.length - 1;
const setup = (id = "s") => {
  const e = new DialogueEngine(recipe);
  e.start(id);
  return e;
};
const step = (e: DialogueEngine, id = "s") => e.handle(id, "repeat").state.stepIndex;

test("start reads step 1 of 5", () => {
  const t = new DialogueEngine(recipe).start("s");
  assert.equal(t.state.stepIndex, 0);
  assert.match(t.reply, /Step 1 of 5/);
  assert.match(t.reply, /Dice the tomatoes/);
});

test("next and back move one step and read it", () => {
  const e = setup();
  let t = e.handle("s", "next");
  assert.equal(t.state.stepIndex, 1);
  assert.match(t.reply, /Step 2 of 5.*garlic/);
  t = e.handle("s", "go back");
  assert.equal(t.state.stepIndex, 0);
});

test("back on the first step stays and says so", () => {
  const e = setup();
  const t = e.handle("s", "back");
  assert.equal(t.state.stepIndex, 0);
  assert.match(t.reply, /first step/);
});

test("next on the last step stays and says so, repeatedly", () => {
  const e = setup();
  for (let i = 0; i < LAST; i++) e.handle("s", "next");
  for (let i = 0; i < 3; i++) {
    const t = e.handle("s", "next");
    assert.equal(t.state.stepIndex, LAST);
    assert.match(t.reply, /last step/);
  }
});

test("repeat does not move, and repeated repeats are identical", () => {
  const e = setup();
  e.handle("s", "next");
  const a = e.handle("s", "say that again");
  const b = e.handle("s", "repeat");
  assert.equal(a.state.stepIndex, 1);
  assert.equal(a.reply, b.reply);
});

test("repeated next advances each time", () => {
  const e = setup();
  e.handle("s", "next");
  e.handle("s", "next");
  assert.equal(step(e), 2);
});

test("quantity answers use the recipe measure text verbatim", () => {
  const e = setup();
  assert.match(e.handle("s", "How much garlic do I need?").reply, /garlic: 1 clove/);
  assert.match(e.handle("s", "how many tomatoes").reply, /ripe tomatoes: 3 medium/);
  assert.match(e.handle("s", "how much bread").reply, /4 slices/);
});

test("salt answer matches the step that says a pinch", () => {
  const t = setup().handle("s", "how much salt?");
  assert.match(t.reply, /salt: a pinch/);
  assert.match(recipe.steps[0], /a pinch of salt/);
});

test("a truly unknown measure is stated, not invented", () => {
  const custom = { ...recipe, ingredients: [...recipe.ingredients, { name: "paprika", measure: null }] };
  const e = new DialogueEngine(custom);
  e.start("s");
  const t = e.handle("s", "how much paprika?");
  assert.equal(t.intent, "quantity");
  assert.match(t.reply, /does not give an amount for paprika/);
  assert.doesNotMatch(t.reply, /\d/);
});

test("every ingredient in the demo recipe has a measure", () => {
  for (const i of recipe.ingredients) assert.notEqual(i.measure, null, i.name);
});

test("stop silences speech but keeps the session and step", () => {
  const e = setup();
  e.handle("s", "next");
  for (const u of ["stop", "be quiet", "pause"]) {
    const t = e.handle("s", u);
    assert.equal(t.intent, "silence", u);
    assert.equal(t.stopSpeech, true);
    assert.equal(t.state.ended, false);
    assert.equal(t.state.stepIndex, 1);
  }
  assert.match(e.handle("s", "repeat").reply, /Step 2 of 5/);
});

test("quantity questions never advance the step, even with next/back in them", () => {
  const e = setup();
  e.handle("s", "next");
  for (const u of ["how much garlic for the next step", "how much bread back there", "how much salt"]) {
    assert.equal(e.handle("s", u).state.stepIndex, 1, u);
  }
});

test("quantity answer is given even when the question also says next", () => {
  const t = setup().handle("s", "how much olive oil, next");
  assert.match(t.reply, /2 tablespoons/);
  assert.equal(t.state.stepIndex, 0);
});

test("ambiguous ingredient asks which one", () => {
  const t = setup().handle("s", "how much oil");
  assert.match(t.reply, /olive oil or chilli oil/);
  assert.equal(t.state.stepIndex, 0);
});

test("exact name wins over partial match", () => {
  assert.match(setup().handle("s", "how much olive oil").reply, /2 tablespoons/);
});

test("quantity with no ingredient named asks which", () => {
  const t = setup().handle("s", "how much");
  assert.match(t.reply, /Which ingredient/);
});

test("ingredient not in the recipe gets an explicit answer", () => {
  const t = setup().handle("s", "how much butter");
  assert.match(t.reply, /don't see that ingredient/);
});

test("out-of-scope and empty input get the unknown fallback without moving", () => {
  const e = setup();
  e.handle("s", "next");
  for (const u of ["what's the weather", "", "   ", "how long does it bake"]) {
    const t = e.handle("s", u);
    assert.equal(t.state.stepIndex, 1, u);
    assert.equal(t.intent === "unknown" || t.intent === "quantity", true, u);
  }
  assert.equal(e.handle("s", "tell me a joke").reply, FALLBACK_UNKNOWN);
});

test("conflicting or negated commands are ambiguous and do not move", () => {
  const e = setup();
  e.handle("s", "next");
  for (const u of ["next and back", "don't go back", "not next"]) {
    const t = e.handle("s", u);
    assert.equal(t.intent, "ambiguous", u);
    assert.equal(t.reply, FALLBACK_AMBIGUOUS);
    assert.equal(t.state.stepIndex, 1, u);
  }
});

test("goodbye ends the session; later input does not move", () => {
  const e = setup();
  assert.equal(e.handle("s", "goodbye").state.ended, true);
  const t = e.handle("s", "next");
  assert.equal(t.intent, "ended");
  assert.equal(t.state.stepIndex, 0);
});

test("sessions are independent", () => {
  const e = new DialogueEngine(recipe);
  e.start("a");
  e.start("b");
  e.handle("a", "next");
  e.handle("a", "next");
  e.handle("b", "goodbye");
  assert.equal(e.handle("a", "repeat").state.stepIndex, 2);
  assert.equal(e.handle("b", "repeat").intent, "ended");
  e.start("c");
  assert.equal(e.handle("c", "repeat").state.stepIndex, 0);
});

test("unknown session id throws", () => {
  assert.throws(() => new DialogueEngine(recipe).handle("nope", "next"), /Unknown session/);
});
