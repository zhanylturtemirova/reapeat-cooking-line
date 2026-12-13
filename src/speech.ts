import { spawn, type ChildProcess } from "node:child_process";

/** Output side of the voice loop. The engine never imports this. */
export interface SpeechOutput {
  speak(text: string): Promise<void>;
  /** Cut off speech that is playing now. Does not end the dialogue. */
  stop(): void;
}

/** macOS only: uses the built-in `say` command. Input stays text. */
export class MacSaySpeech implements SpeechOutput {
  private current: ChildProcess | null = null;

  speak(text: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const p = spawn("say", ["--", text], { stdio: "ignore" });
      this.current = p;
      p.on("error", reject);
      p.on("close", () => {
        if (this.current === p) this.current = null;
        resolve();
      });
    });
  }

  stop(): void {
    this.current?.kill("SIGTERM");
  }
}
