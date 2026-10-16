import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";

/**
 * Records everything the browser plays from the PulseAudio null sink's monitor (see entrypoint.sh).
 * MP3 @ 32 kbps mono 16 kHz ≈ 14 MB/hour: accepted by Sarvam, Deepgram and Whisper, and small enough for Whisper's 25 MB cap.
 */
export class Recorder {
  private p: ChildProcess | null = null;
  constructor(readonly file: string, private source = process.env.PULSE_SOURCE ?? "af_sink.monitor") {}

  start() {
    this.p = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "pulse", "-i", this.source, "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "32k", this.file], { stdio: ["pipe", "inherit", "inherit"] });
    this.p.on("error", (e) => console.error("[ffmpeg]", e.message));
  }

  async stop() {
    if (!this.p) return;
    this.p.stdin?.write("q"); // graceful: finalizes the container so the file is playable
    const t = setTimeout(() => this.p?.kill("SIGKILL"), 8000);
    await once(this.p, "exit").catch(() => {});
    clearTimeout(t);
    this.p = null;
  }
}

/**
 * Watches the same audio source for silence. If nobody has spoken (and no sound has played) for a while, the meeting is
 * almost certainly over or everyone left. Uses ffmpeg's silencedetect and parses its log lines.
 */
export class SilenceMonitor {
  private p: ChildProcess | null = null;
  private silentSince: number | null = null;
  constructor(private source = process.env.PULSE_SOURCE ?? "af_sink.monitor", private noiseDb = process.env.SILENCE_DB ?? "-45dB") {}

  start() {
    this.p = spawn("ffmpeg", ["-nostats", "-f", "pulse", "-i", this.source, "-af", `silencedetect=noise=${this.noiseDb}:d=2`, "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] });
    let buf = "";
    this.p.stderr?.on("data", (d: Buffer) => {
      buf += d.toString();
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (line.includes("silence_start")) this.silentSince = Date.now() - 2000; // detection fires after d=2s
        else if (line.includes("silence_end")) this.silentSince = null;
      }
    });
    this.p.on("error", () => {});
  }

  /** Milliseconds of continuous silence (0 while there's sound). */
  silentForMs() {
    return this.silentSince ? Date.now() - this.silentSince : 0;
  }

  stop() {
    this.p?.kill("SIGKILL");
    this.p = null;
  }
}
