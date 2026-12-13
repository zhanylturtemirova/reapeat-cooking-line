import { pathToFileURL } from "node:url";
import { startRelayServer } from "./server.ts";

/** Plays a scripted call against the local relay server using synthetic Conversation Relay messages. */

type Out = { type: string; token?: string; last?: boolean };

class FakeCall {
  private readonly ws: WebSocket;
  private queue: Out[] = [];
  private waiter: (() => void) | null = null;
  readonly transcript: string[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      this.queue.push(JSON.parse(String(ev.data)) as Out);
      this.waiter?.();
    });
  }

  static async connect(url: string): Promise<FakeCall> {
    const ws = new WebSocket(url);
    await new Promise<void>((res, rej) => {
      ws.addEventListener("open", () => res());
      ws.addEventListener("error", () => rej(new Error("connect failed")));
    });
    return new FakeCall(ws);
  }

  send(msg: object): void {
    this.ws.send(JSON.stringify(msg));
  }

  /** Collect text tokens until one with last=true, or an `end` message. */
  async reply(timeoutMs = 2000): Promise<{ text: string; ended: boolean }> {
    let text = "";
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const m = this.queue.shift();
      if (!m) {
        if (Date.now() > deadline) throw new Error("timeout waiting for reply");
        await new Promise<void>((res) => {
          this.waiter = res;
          setTimeout(res, 20);
        });
        continue;
      }
      if (m.type === "end") return { text, ended: true };
      text += m.token ?? "";
      if (m.last) {
        // an `end` may follow right away
        await new Promise((r) => setTimeout(r, 30));
        const next = this.queue[0];
        if (next?.type === "end") {
          this.queue.shift();
          return { text, ended: true };
        }
        return { text, ended: false };
      }
    }
  }

  async expectSilence(ms = 80): Promise<void> {
    await new Promise((r) => setTimeout(r, ms));
    if (this.queue.length) throw new Error(`unexpected output: ${JSON.stringify(this.queue)}`);
  }

  async user(text: string, label = text): Promise<{ text: string; ended: boolean }> {
    this.transcript.push(`You: ${label}`);
    this.send({ type: "prompt", voicePrompt: text, lang: "en-US", last: true });
    const r = await this.reply();
    this.transcript.push(`Assistant: ${r.text}`);
    return r;
  }

  close(): void {
    this.ws.close();
  }
}

function check(cond: boolean, what: string): void {
  if (!cond) throw new Error(`Scenario check failed: ${what}`);
}

export async function runScenario(url: string): Promise<string[]> {
  const call = await FakeCall.connect(url);
  try {
    call.send({
      type: "setup",
      sessionId: "VXscenario0000000000000000000000000",
      callSid: "CAscenario0000000000000000000000000",
      direction: "inbound",
      customParameters: {},
    });
    const greeting = await call.reply();
    call.transcript.push(`Assistant: ${greeting.text}`);
    check(/Step 1 of 5/.test(greeting.text), "greeting reads step 1");

    // A partial transcript must not produce output or move the step.
    call.send({ type: "prompt", voicePrompt: "nex", lang: "en-US", last: false });
    await call.expectSilence();

    const next = await call.user("next");
    check(/Step 2 of 5/.test(next.text), "next goes to step 2");

    const garlic = await call.user("how much garlic?");
    check(/garlic: 1 clove/.test(garlic.text), "garlic amount comes from the recipe");
    check(!/Step \d of 5/.test(garlic.text), "quantity answer does not read a step");

    const rep = await call.user("repeat");
    check(/Step 2 of 5/.test(rep.text), "step is still 2 after the garlic question");

    const unclear = await call.user("blorp frobnicate");
    check(/only help with this recipe/.test(unclear.text), "unclear command gets the fallback");

    const bye = await call.user("goodbye");
    check(bye.ended, "goodbye ends the call");
    return call.transcript;
  } finally {
    call.close();
  }
}

// Run directly: node src/twilio/scenario.ts
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startRelayServer();
  try {
    const lines = await runScenario(server.url);
    console.log(lines.join("\n"));
    console.log("\nScenario passed.");
  } finally {
    await server.close();
  }
}
