import { createInterface } from "node:readline";
import { DialogueEngine } from "./engine.ts";
import { tomatoGarlicToast } from "./recipes/tomatoGarlicToast.ts";
import { MacSaySpeech, type SpeechOutput } from "./speech.ts";

// Usage: npm run cli [-- --say]   (works with piped stdin too)
const speech: SpeechOutput | null = process.argv.includes("--say") ? new MacSaySpeech() : null;
const engine = new DialogueEngine(tomatoGarlicToast);
const SESSION = "local";

async function say(reply: string): Promise<void> {
  console.log(`Assistant: ${reply}`);
  if (speech) await speech.speak(reply);
}

await say(engine.start(SESSION).reply);

const rl = createInterface({ input: process.stdin });
for await (const line of rl) {
  if (!line.trim()) continue;
  if (!process.stdin.isTTY) console.log(`You: ${line}`);
  const turn = engine.handle(SESSION, line);
  if (turn.stopSpeech) speech?.stop();
  await say(turn.reply);
  if (turn.state.ended) break;
}
rl.close();
