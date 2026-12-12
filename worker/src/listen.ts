import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { answerQuestion, hear, type Segment } from "./api.js";

/**
 * Live listening. Cuts the call audio (the same PulseAudio monitor the recorder reads) into short clips, drops the silent ones,
 * and sends the rest to the app, which transcribes them and answers when someone addresses the bot by name
 * ("MeetFlow, what is the launch code word?"). An answer comes back as text and is handed to `onAnswer` (spoken and posted in chat).
 */
const SEG_SECONDS = Number(process.env.LISTEN_SEGMENT_SECONDS ?? 4);
const MIN_RMS = Number(process.env.LISTEN_MIN_RMS ?? 450); // out of 32768: below this the clip is silence or background hiss
const MAX_CLIPS = 900; // a hard cap per meeting so a long call cannot run up the speech-to-text bill

export const SMALL_TALK = /\b(can you hear|do you hear|are you there|are you listening|hello|hi mishka|hey)\b/i;
export const WAKE = /(?:\b(?:mish?[ae]?ka|mishra|misra|misha|mishika|meesha|mushka|meshka|miss\s?kh?[ae]n?|meet\s?flow|meat\s?flow|meet\s?flo|note\s?maker)\b|मि[शसष]्?[कख]ा|मि[शस]ा|मीशा|मिश्रा|मिस\s?खान|मिस\s?का|मीट\s?फ़?्?लो|नोट\s?मेकर)/i;

/** The question to answer when someone addressed the bot by name (also catches how speech recognition spells it), else null. */
export function wakeQuestion(heard: string, prev = ""): string | null {
  const joined = `${prev} ${heard}`.replace(/\s+/g, " ").trim();
  const m = WAKE.exec(joined);
  if (!m) return null;
  const after = joined.slice(m.index + m[0].length).replace(/^[\s,:;.\-!?]+/, "").replace(/^(bot|ai)\b[\s,:;.\-]*/i, "").trim();
  return after.split(/\s+/).filter(Boolean).length >= 3 ? after.slice(0, 500) : null;
}

/** Phrases that mean the people on the call are stuck on something ("I don't know", "pata nahi"...). */
export const STUCK = /\b(stuck hoon|stuck hu|atak gaya|main atak|yaad nahi aa|i don'?t know|i do not know|not sure|no idea|can'?t answer|cannot answer|we are stuck|i'?m stuck|pata nahi|pata nhi|nahi pata|nahin pata|maloom nahi|samajh nahi aa|kuch samajh nahi)\b/i;
export const YES = /\b(yes|yeah|yep|sure|go ahead|please|okay|ok|haan|han|ha|bolo|boliye|bataiye|batao)\b/i;
export const NO = /\b(no|nope|wait|hold on|not now|stop|nahi|nahin|ruko|mat)\b/i;

/** Root-mean-square level of a 16-bit mono WAV (44-byte header). */
export function wavRms(buf: Buffer): number {
  const n = (buf.length - 44) >> 1;
  if (n <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = buf.readInt16LE(44 + 2 * i);
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

export class Listener {
  private p: ChildProcess | null = null;
  private timer: NodeJS.Timeout | null = null;
  private done = new Set<string>();
  private prev = "";
  private clips = 0;
  private busy = false;
  /** Set true while the bot itself is talking so it never hears (and answers) its own voice. */
  muted = false;
  /** Everything heard, as transcript segments (used as the meeting record when no other transcription is available). */
  readonly segments: Segment[] = [];
  private recent: { at: number; text: string }[] = [];
  private waiters: { re: RegExp; no: RegExp; done: (v: "yes" | "no") => void }[] = [];
  t0 = Date.now();
  private delivering = false;
  /** After the bot answers it stays in the conversation for a while: a follow-up needs no "Mishka" first. */
  private engagedUntil = 0;

  constructor(
    private dir: string,
    private meetingId: string,
    private log: (...a: unknown[]) => void,
    private onAnswer: (answer: string, heard: string, kind: "asked" | "stuck") => Promise<void>,
    private source = process.env.PULSE_SOURCE ?? "af_sink.monitor",
  ) {}

  /** Resolves "yes" or "no" when someone says it, or "timeout". Hearing continues while waiting. */
  waitForReply(ms: number): Promise<"yes" | "no" | "timeout"> {
    return new Promise((resolve) => {
      const w = { re: YES, no: NO, done: (v: "yes" | "no") => { clearTimeout(t); this.waiters = this.waiters.filter((x) => x !== w); resolve(v); } };
      const t = setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); resolve("timeout"); }, ms);
      this.waiters.push(w);
    });
  }

  async start() {
    this.t0 = Date.now();
    await rm(this.dir, { recursive: true, force: true });
    await mkdir(this.dir, { recursive: true });
    this.p = spawn("ffmpeg", ["-nostats", "-loglevel", "error", "-f", "pulse", "-i", this.source, "-ac", "1", "-ar", "16000", "-f", "segment", "-segment_time", String(SEG_SECONDS), "-segment_format", "wav", "-reset_timestamps", "1", `${this.dir}/clip-%05d.wav`], { stdio: ["ignore", "ignore", "inherit"] });
    this.p.on("error", (e) => this.log("[listen] ffmpeg error:", e.message));
    this.timer = setInterval(() => void this.tick().catch((e) => this.log("[listen] error:", (e as Error).message)), 2000);
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.p?.kill("SIGKILL");
    this.p = null;
    await rm(this.dir, { recursive: true, force: true }).catch(() => {});
  }

  private async tick() {
    if (this.busy) return;
    const files = (await readdir(this.dir)).filter((f) => f.endsWith(".wav")).sort();
    // ffmpeg is still writing the newest clip: only the older ones are finished.
    const ready = files.slice(0, -1).filter((f) => !this.done.has(f));
    if (!ready.length) return;
    this.busy = true;
    try {
      for (const f of ready) {
        this.done.add(f);
        const path = `${this.dir}/${f}`;
        const buf = await readFile(path).catch(() => null);
        await rm(path, { force: true });
        if (!buf || this.muted || this.clips >= MAX_CLIPS) continue;
        if (wavRms(buf) < MIN_RMS) { this.prev = ""; continue; }
        this.clips++;
        const r = await hear(this.meetingId, buf.toString("base64"), this.prev);
        if (!r) continue;
        if (r.heard) {
          this.log(`[${this.meetingId}] heard: ${r.heard.slice(0, 120)}`);
          const now = Date.now();
          this.segments.push({ speaker: "Speaker", text: r.heard, start: Math.max(0, (now - this.t0) / 1000 - SEG_SECONDS), end: (now - this.t0) / 1000 });
          this.recent = [...this.recent.filter((x) => now - x.at < 45_000), { at: now, text: r.heard }];
          for (const w of [...this.waiters]) { if (w.no.test(r.heard)) w.done("no"); else if (w.re.test(r.heard)) w.done("yes"); }
        }
        let answer = r.answer;
        let kind: "asked" | "stuck" = "asked";
        if (!answer) {
          const q = wakeQuestion(r.heard, this.prev);
          if (q) { this.log(`[${this.meetingId}] addressed: ${q.slice(0, 100)}`); answer = await answerQuestion(this.meetingId, q, "voice"); }
        }
        const addressed = wakeQuestion(r.heard, this.prev) !== null;
        // Called by name with nothing (or nothing the notes cover) after it: never stay silent.
        if (!answer && r.heard && !this.delivering && WAKE.test(`${this.prev} ${r.heard}`)) {
          const said = r.heard.replace(WAKE, "").trim();
          if (addressed) answer = SMALL_TALK.test(`${this.prev} ${r.heard}`) ? "Yes, I can hear you clearly." : "I do not have that in the shared notes yet. You can add a file in MeetFlow and I will use it.";
          else if (Date.now() >= this.engagedUntil && said.split(/\s+/).filter(Boolean).length < 3) answer = "Yes, I am here. How can I help?";
        }
        if (!answer && r.heard && Date.now() < this.engagedUntil && !this.delivering && r.heard.trim().split(/\s+/).length >= 3 && !STUCK.test(r.heard)) {
          this.log(`[${this.meetingId}] follow-up: ${r.heard.slice(0, 100)}`);
          answer = (await answerQuestion(this.meetingId, r.heard.trim(), "follow-up")) ?? (SMALL_TALK.test(r.heard) ? "Yes, I can hear you clearly." : null);
        }
        if (!answer && r.heard && STUCK.test(r.heard) && !this.delivering) {
          const ctx = this.recent.slice(0, -1).map((x) => x.text).join(" ").slice(-400).trim();
          if (ctx.split(/\s+/).length >= 4) { this.log(`[${this.meetingId}] people look stuck on: ${ctx.slice(-100)}`); answer = await answerQuestion(this.meetingId, ctx, "stuck"); kind = "stuck"; }
        }
        this.prev = answer ? "" : (r.heard ?? "").slice(-200);
        if (answer && !this.delivering) {
          this.log(`[${this.meetingId}] answering ${kind === "stuck" ? "after people got stuck" : "spoken question"}`);
          this.delivering = true;
          const a = answer, h = r.heard ?? "", k = kind;
          // Not awaited: hearing must go on while the bot asks permission to speak.
          this.engagedUntil = Date.now() + Number(process.env.BOT_CONVERSATION_SECONDS ?? 25) * 1000;
          void this.onAnswer(a, h, k).catch((e) => this.log("[listen] answer failed:", (e as Error).message)).finally(() => { this.delivering = false; this.engagedUntil = Date.now() + Number(process.env.BOT_CONVERSATION_SECONDS ?? 25) * 1000; });
        }
      }
    } finally {
      this.busy = false;
    }
  }
}

/** The bot may only ask to speak unprompted when someone just said, in words, that they are stuck. Background talk must not trigger it. */
export function heardStuck(recent: { t: number; text: string }[], now = Date.now(), windowMs = 25_000): boolean {
  return STUCK.test(recent.filter((r) => now - r.t <= windowMs).map((r) => r.text).join(" "));
}

/** A spoken answer worth keeping: has real words, not just punctuation or a stray sound. */
export const isRealText = (t: string) => /[\p{L}\p{N}]{2,}/u.test(t);
