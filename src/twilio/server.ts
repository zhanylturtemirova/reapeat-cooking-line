import { WebSocketServer } from "ws";
import { DialogueEngine } from "../engine.ts";
import { tomatoGarlicToast } from "../recipes/tomatoGarlicToast.ts";
import { RelayConnection } from "./relay.ts";

/**
 * Local WebSocket server for Conversation Relay messages. Binds to 127.0.0.1 only.
 * NOT safe to expose: it does not validate X-Twilio-Signature yet (see docs/TWILIO-SPIKE-PLAN.md).
 */
export interface RelayServer {
  url: string;
  close(): Promise<void>;
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export function startRelayServer(options: { port?: number; engine?: DialogueEngine } = {}): Promise<RelayServer> {
  const engine = options.engine ?? new DialogueEngine(tomatoGarlicToast);
  const wss = new WebSocketServer({ host: "127.0.0.1", port: options.port ?? 0 });

  wss.on("connection", (ws) => {
    const conn = new RelayConnection(engine);
    ws.on("message", async (data) => {
      const { replyId, messages } = conn.receive(data.toString());
      for (const m of messages) {
        if (!conn.isCurrent(replyId) || ws.readyState !== ws.OPEN) break;
        ws.send(JSON.stringify(m));
        await tick(); // let an incoming interrupt run before the next token
      }
    });
    ws.on("close", () => conn.close());
    ws.on("error", () => conn.close());
  });

  return new Promise((resolve, reject) => {
    wss.on("error", reject);
    wss.on("listening", () => {
      const addr = wss.address();
      if (typeof addr === "string" || addr === null) return reject(new Error("no address"));
      resolve({
        url: `ws://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((res) => {
            for (const c of wss.clients) c.terminate();
            wss.close(() => res());
          }),
      });
    });
  });
}
