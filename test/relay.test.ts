import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DialogueEngine } from "../src/engine.ts";
import { tomatoGarlicToast as recipe } from "../src/recipes/tomatoGarlicToast.ts";
import { RelayConnection, type RelayOut } from "../src/twilio/relay.ts";
import { startRelayServer } from "../src/twilio/server.ts";
import { runScenario } from "../src/twilio/scenario.ts";

const setup = (id: string) => ({ type: "setup", sessionId: id, callSid: `CA${id}`, direction: "inbound", customParameters: {} });
const prompt = (voicePrompt: string, last = true) => ({ type: "prompt", voicePrompt, lang: "en-US", last });
const text = (msgs: RelayOut[]) => msgs.map((m) => (m.type === "text" ? m.token : "")).join("");

function newCall(engine = new DialogueEngine(recipe), id = "VX1") {
  const conn = new RelayConnection(engine);
  const greeting = conn.receive(setup(id));
  return { conn, engine, greeting };
}

test("setup starts a session and greets with step 1", () => {
  const { conn, greeting } = newCall();
  assert.equal(conn.sessionId, "VX1");
  assert.match(text(greeting.messages), /Step 1 of 5/);
});

test("replies use only valid Conversation Relay fields and end with last=true", () => {
  const { conn, greeting } = newCall();
  const r = conn.receive(prompt("next"));
  for (const m of [...greeting.messages, ...r.messages]) {
    assert.deepEqual(Object.keys(m).sort(), ["interruptible", "last", "token", "type"]);
  }
  const lasts = r.messages.map((m) => (m.type === "text" ? m.last : null));
  assert.equal(lasts.at(-1), true);
  assert.equal(lasts.slice(0, -1).every((l) => l === false), true);
  assert.equal(text(r.messages), "Step 2 of 5. Peel the garlic clove and cut it in half.");
});

test("partial prompt does not reach the engine, send anything, or change the step", () => {
  const { conn } = newCall();
  const partial = conn.receive(prompt("next", false));
  assert.deepEqual(partial.messages, []);
  // Step is still 1: repeat reads step 1.
  assert.match(text(conn.receive(prompt("repeat")).messages), /Step 1 of 5/);
});

test("partial then final prompt moves exactly one step", () => {
  const { conn } = newCall();
  conn.receive(prompt("ne", false));
  conn.receive(prompt("next", false));
  assert.match(text(conn.receive(prompt("next")).messages), /Step 2 of 5/);
  assert.match(text(conn.receive(prompt("repeat")).messages), /Step 2 of 5/);
});

test("empty final prompt and invalid input are ignored", () => {
  const { conn } = newCall();
  assert.deepEqual(conn.receive(prompt("   ")).messages, []);
  assert.deepEqual(conn.receive("not json").messages, []);
  assert.deepEqual(conn.receive("42").messages, []);
  assert.deepEqual(conn.receive({ type: "dtmf", digit: "1" }).messages, []);
  assert.deepEqual(conn.receive({ type: "mystery" }).messages, []);
});

test("prompt before setup is ignored", () => {
  const conn = new RelayConnection(new DialogueEngine(recipe));
  assert.deepEqual(conn.receive(prompt("next")).messages, []);
});

test("interrupt cancels the unsent part of the old reply and does not move the step", () => {
  const { conn } = newCall();
  const next = conn.receive(prompt("next"));
  assert.ok(next.messages.length >= 2);
  assert.equal(conn.isCurrent(next.replyId), true);
  const before = conn.receive({ type: "interrupt", utteranceUntilInterrupt: "Step 2 of 5.", durationUntilInterruptMs: 900 });
  assert.deepEqual(before.messages, []);
  assert.equal(conn.isCurrent(next.replyId), false);
  assert.equal(conn.interruptions, 1);
  // The step stayed at 2: repeat reads step 2, not 3 and not 1.
  assert.match(text(conn.receive(prompt("repeat")).messages), /Step 2 of 5/);
});

test("interrupt followed by a command acts on the current step", () => {
  const { conn } = newCall();
  conn.receive(prompt("next"));
  conn.receive({ type: "interrupt" });
  assert.match(text(conn.receive(prompt("next")).messages), /Step 3 of 5/);
});

test("quantity answer keeps the step and uses the recipe measure", () => {
  const { conn } = newCall();
  conn.receive(prompt("next"));
  assert.equal(text(conn.receive(prompt("how much garlic?")).messages), "The recipe lists garlic: 1 clove.");
  assert.match(text(conn.receive(prompt("repeat")).messages), /Step 2 of 5/);
});

test("goodbye sends text then end, and later input is ignored", () => {
  const { conn } = newCall();
  const r = conn.receive(prompt("goodbye"));
  assert.equal(r.messages.at(-1)?.type, "end");
  assert.deepEqual(conn.receive(prompt("next")).messages, []);
});

test("close clears the call state and the engine session", () => {
  const { conn, engine } = newCall();
  conn.close();
  assert.throws(() => engine.handle("VX1", "next"), /Unknown session/);
  assert.deepEqual(conn.receive(prompt("next")).messages, []);
  // Closing twice or before setup is harmless.
  conn.close();
  new RelayConnection(engine).close();
});

test("two calls on one engine are independent", () => {
  const engine = new DialogueEngine(recipe);
  const a = newCall(engine, "VXa");
  const b = newCall(engine, "VXb");
  a.conn.receive(prompt("next"));
  a.conn.receive(prompt("next"));
  assert.match(text(b.conn.receive(prompt("repeat")).messages), /Step 1 of 5/);
  b.conn.receive({ type: "interrupt" });
  a.conn.close();
  assert.match(text(b.conn.receive(prompt("next")).messages), /Step 2 of 5/);
  assert.equal(a.conn.isCurrent(0), false);
});

test("engine and recipe sources do not import Twilio or ws", () => {
  for (const f of ["engine.ts", "recipe.ts", "recipes/tomatoGarlicToast.ts"]) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /from\s+["'](ws|twilio|\.\/twilio|\.\.\/twilio)/i, f);
  }
  assert.ok(readdirSync(new URL("../src/twilio", import.meta.url)).includes("relay.ts"));
});

// ---- over a real local WebSocket ----

test("scripted call over WebSocket: greeting, next, garlic, repeat, unclear, goodbye", async () => {
  const server = await startRelayServer();
  try {
    const lines = await runScenario(server.url);
    assert.equal(lines.length, 11);
    assert.match(lines[2], /^Assistant: Step 2 of 5/);
    assert.equal(lines[4], "Assistant: The recipe lists garlic: 1 clove.");
    assert.match(lines[6], /^Assistant: Step 2 of 5/);
    assert.equal(lines.at(-1), "Assistant: Goodbye, happy cooking!");
  } finally {
    await server.close();
  }
});

test("over WebSocket: an interrupt does not move the step; two connections stay independent", async () => {
  const server = await startRelayServer();
  const open = async () => {
    const ws = new WebSocket(server.url);
    const got: any[] = [];
    ws.addEventListener("message", (e) => got.push(JSON.parse(String(e.data))));
    await new Promise<void>((r) => ws.addEventListener("open", () => r()));
    return { ws, got };
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    const a = await open();
    const b = await open();
    a.ws.send(JSON.stringify(setup("VXa")));
    b.ws.send(JSON.stringify(setup("VXb")));
    await wait(100);
    a.got.length = 0;
    a.ws.send(JSON.stringify(prompt("next")));
    a.ws.send(JSON.stringify({ type: "interrupt" }));
    await wait(150);
    // a is on step 2 regardless of the interrupt; b is still on step 1.
    a.got.length = 0;
    a.ws.send(JSON.stringify(prompt("repeat")));
    b.ws.send(JSON.stringify(prompt("repeat")));
    await wait(150);
    assert.match(a.got.map((m) => m.token).join(""), /Step 2 of 5/);
    assert.match(b.got.map((m) => m.token).join(""), /Step 1 of 5/);
    a.ws.close();
    b.ws.close();
    await wait(50);
  } finally {
    await server.close();
  }
});
