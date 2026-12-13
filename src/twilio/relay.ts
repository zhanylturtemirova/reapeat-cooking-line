import type { DialogueEngine } from "../engine.ts";

/**
 * Conversation Relay adapter, transport-free. One RelayConnection per WebSocket connection (one call).
 * Message shapes follow https://www.twilio.com/docs/voice/conversationrelay/websocket-messages
 * (read 2026-12-10). The dialogue engine knows nothing about this file.
 */

/** Messages we send to Twilio. Twilio rejects unknown fields, so keep these exact. */
export type RelayOut =
  | { type: "text"; token: string; last: boolean; interruptible: boolean }
  | { type: "end" };

export interface RelayResult {
  /** Identifies this reply. Check isCurrent(replyId) before sending each message. */
  replyId: number;
  messages: RelayOut[];
}

const EMPTY = (replyId: number): RelayResult => ({ replyId, messages: [] });

function splitSentences(text: string): string[] {
  return text.split(/(?<=[.?!])\s+/).filter((s) => s.length > 0);
}

/** Sentence tokens. Non-final tokens keep a trailing space, as Twilio asks. */
function toTokens(reply: string, interruptible: boolean): RelayOut[] {
  const parts = splitSentences(reply);
  return parts.map((p, i) => {
    const last = i === parts.length - 1;
    return { type: "text", token: last ? p : `${p} `, last, interruptible };
  });
}

export class RelayConnection {
  private readonly engine: DialogueEngine;
  private callId: string | null = null;
  private replyId = 0;
  private finished = false;
  private ending = false;
  private interruptCount = 0;

  constructor(engine: DialogueEngine) {
    this.engine = engine;
  }

  get sessionId(): string | null {
    return this.callId;
  }
  get interruptions(): number {
    return this.interruptCount;
  }

  /** False once a newer reply, an interrupt or a close has superseded this reply. */
  isCurrent(replyId: number): boolean {
    return !this.finished && replyId === this.replyId;
  }

  /** Handle one message from Twilio (raw JSON text or an already parsed object). */
  receive(raw: string | unknown): RelayResult {
    const msg = parse(raw);
    if (!msg || this.finished || this.ending) return EMPTY(this.replyId);

    switch (msg.type) {
      case "setup": {
        const id = str(msg.sessionId) || str(msg.callSid);
        if (!id || this.callId) return EMPTY(this.replyId);
        this.callId = id;
        const turn = this.engine.start(id);
        return this.reply(turn.reply, false);
      }
      case "prompt": {
        // Partial transcripts (last !== true) never reach the engine.
        if (msg.last !== true || !this.callId) return EMPTY(this.replyId);
        const text = str(msg.voicePrompt).trim();
        if (!text) return EMPTY(this.replyId);
        const turn = this.engine.handle(this.callId, text);
        return this.reply(turn.reply, turn.state.ended);
      }
      case "interrupt": {
        // Twilio has already stopped playback. Drop whatever we have not sent yet. No engine call.
        this.interruptCount++;
        this.replyId++;
        return EMPTY(this.replyId);
      }
      default:
        // dtmf, info, error and unknown types are ignored.
        return EMPTY(this.replyId);
    }
  }

  /** Call when the WebSocket closes. Removes the call's state. */
  close(): void {
    if (this.callId) this.engine.end(this.callId);
    this.callId = null;
    this.finished = true;
    this.replyId++;
  }

  private reply(text: string, endCall: boolean): RelayResult {
    this.replyId++;
    const messages = toTokens(text, !endCall);
    if (endCall) {
      this.ending = true;
      messages.push({ type: "end" });
    }
    return { replyId: this.replyId, messages };
  }
}

type Incoming = { type: string } & Record<string, unknown>;

function parse(raw: unknown): Incoming | null {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof value !== "object" || value === null) return null;
  const t = (value as Record<string, unknown>).type;
  return typeof t === "string" ? (value as Incoming) : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
