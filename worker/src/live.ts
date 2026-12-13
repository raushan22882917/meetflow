import { spawn, type ChildProcess } from "node:child_process";
import WebSocket from "ws";
import type { Page } from "playwright-core";
import { action as doAction, lines as sendLines, live as fetchLive, type Segment } from "./api.js";
import { NO, YES, WAKE, heardStuck, isRealText } from "./listen.js";
import { Captions } from "./captions.js";
import { fixNames, echoOf, looksLikeQuestion, nameLike, nameLikeLoose } from "./name.js";
import { enqueueSpeech, setMic, speechPending, stopSpeech } from "./speech.js";

/**
 * Real-time voice: the call's audio streams to Gemini Live (through our relay on Google Cloud) and Gemini's speech streams back,
 * so a reply starts about a second after the question ends. Two guards keep the bot polite:
 *   1. its instructions say to stay silent unless addressed by name, and
 *   2. here, any audio it produces is dropped unless someone said its name a moment ago (or it is mid-conversation).
 * The microphone is only unmuted while audio is actually playing.
 */
const SOURCE = process.env.PULSE_SOURCE ?? "af_sink.monitor";
const HOLD_MS = 6000;
/** Replies that carry no information ("Yes?", "I apologize for the delay", "Could you clarify"): spoken to nobody in particular, so they are not kept or posted. */
const FILLER = /^(yes\??|yeah|sure|okay|ok|i apologi[sz]e|i'?m sorry|sorry|could you (please )?(clarify|repeat)|i am not designed|is there anything else|is there anything i can help|how can i help|i'?m not supposed to|i am not supposed to)/i;
/** BOT_WAKE_MODE=open: answer any spoken question in the call, no name needed (for small calls where the bot is part of the conversation). */
const OPEN = (process.env.BOT_WAKE_MODE ?? "name") === "open";
const CONVERSATION_MS = Number(process.env.BOT_CONVERSATION_SECONDS ?? 15) * 1000;
const FRAME_BYTES = 3200; // 100 ms of 16 kHz 16-bit mono

export type LiveHooks = { chat: (text: string) => Promise<boolean>; hand: (up: boolean) => Promise<boolean>; ready?: Promise<unknown> };

export class LiveBot {
  readonly segments: Segment[] = [];
  /** Spoken question and answer pairs, so the meeting page can list them. */
  readonly exchanges: { question: string; answer: string; asker: string | null; via: "voice" }[] = [];
  private chatQ: Promise<void> = Promise.resolve();
  private caps: Captions | null = null;
  private vocab: string[] = [];
  private linesTimer: NodeJS.Timeout | null = null;
  private linesSent = 0;
  private pushing = false;
  private people: number | null = null;
  private lastSaid = "";
  private lastSaidAt = 0;
  private ws: WebSocket | null = null;
  private ff: ChildProcess | null = null;
  private ready = false;
  private stopped = false;
  t0 = Date.now();
  private engagedUntil = 0;
  private lastAudioAt = 0;
  private heard = "";
  private heardSince = 0;
  private said = "";
  private spoke = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private micTimer: NodeJS.Timeout | null = null;
  private micOn = false;
  private micOnAt = 0;
  private askedUntil = 0;
  private recent: { t: number; text: string }[] = [];
  /** The model's audio that arrived before we knew it was addressed to it. Played the moment the name is confirmed, dropped otherwise. */
  private held: { t: number; b64: string }[] = [];
  private pendingText: string | null = null;
  private lastWake = 0;
  private coolUntil = 0;
  private sinceTurn = "";
  private permission: { done: (v: "yes" | "no") => void } | null = null;
  private pending = Buffer.alloc(0);
  private sessions = 0;
  private lastStart = 0;

  constructor(private page: Page, private meetingId: string, private log: (...a: unknown[]) => void, private hooks: LiveHooks) {}

  async start() {
    this.t0 = Date.now();
    this.startAudio();
    this.micTimer = setInterval(() => void this.micTick().catch(() => {}), 300);
    await this.connect();
    this.linesTimer = setInterval(() => void this.pushLines(), 1000); // the live transcript on the meeting page
    if (/meet\.google\.com/.test(this.page.url())) { const caps = new Captions(this.page, this.log); this.caps = caps; void (this.hooks.ready ?? Promise.resolve()).then(() => caps.start()); } // (after the recording notice is typed: switching captions on opens menus that close the chat box) // speaker names come from Meet's captions
  }

  /** Send the lines not yet sent. A failed send is retried on the next tick (lines are numbered, so repeats are harmless). */
  private async pushLines() {
    if (this.pushing || this.linesSent >= this.segments.length) return;
    this.pushing = true;
    try {
      const batch = this.segments.slice(this.linesSent, this.linesSent + 50).map((x, i) => ({ seq: this.linesSent + i, speaker: x.speaker, text: x.text.slice(0, 2000), at: Math.max(0, x.start) }));
      if (batch.length && (await sendLines(this.meetingId, batch))) this.linesSent += batch.length;
    } finally { this.pushing = false; }
  }

  async stop() {
    this.stopped = true;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.micTimer) clearInterval(this.micTimer);
    this.flushHeard();
    if (this.linesTimer) clearInterval(this.linesTimer);
    this.caps?.stop();
    try { this.ws?.close(); } catch { /* already closed */ }
    this.ff?.kill("SIGKILL");
    this.ff = null;
    await stopSpeech(this.page).catch(() => {});
    if (this.micOn) await setMic(this.page, false).catch(() => false);
  }

  // ---- audio in: the call, as the browser plays it, 100 ms at a time ----
  private startAudio() {
    this.ff = spawn("ffmpeg", ["-nostats", "-loglevel", "error", "-f", "pulse", "-i", SOURCE, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "inherit"] });
    this.ff.stdout?.on("data", (d: Buffer) => {
      this.pending = Buffer.concat([this.pending, d]);
      while (this.pending.length >= FRAME_BYTES) {
        const frame = this.pending.subarray(0, FRAME_BYTES);
        this.pending = this.pending.subarray(FRAME_BYTES);
        if (this.ready && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: frame.toString("base64"), mimeType: "audio/pcm;rate=16000" } } }));
      }
    });
    this.ff.on("error", (e) => this.log("[live] ffmpeg error:", e.message));
  }

  // ---- the Gemini Live session (reconnects on its own: sessions are short-lived) ----
  private async connect() {
    if (this.stopped) return;
    if (this.sessions > 0 && Date.now() - this.lastStart < 3000) await new Promise((r) => setTimeout(r, 3000));
    const info = await fetchLive(this.meetingId);
    if (!info) { this.log(`[${this.meetingId}] live voice unavailable`); throw new Error("live voice unavailable"); }
    this.sessions++;
    this.lastStart = Date.now();
    this.ready = false;
    this.vocab = info.vocab ?? [];
    const ws = new WebSocket(info.url);
    this.ws = ws;
    ws.on("open", () => {
      ws.send(JSON.stringify({
        setup: {
          model: "set-by-relay",
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.BOT_VOICE ?? "Kore" } } } },
          systemInstruction: { parts: [{ text: info.instruction + this.conversationSoFar() + (this.oneToOne() ? "\n\nOnly one person is in this call with you, so everything they say to the room is meant for you, even without your name. Reply briefly and helpfully to what they say or ask, and follow rule 5 for actions. Ignore background noise, other languages you cannot follow, half sentences and anything that is not clearly a question or request to you: say nothing at all for those, and never say that you are not supposed to speak." : OPEN ? "\n\nIn this call you are part of the conversation: answer any question put to the room that the NOTES can answer, even when your name is not said. Never interrupt people talking to each other with statements; only answer questions." : "\n\nPeople say your name Mishka in many accents; if a short question sounds like it begins with a name close to Mishka (Miska, Kiska, Misha), it is meant for you.") }] },
          tools: info.tools,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: { automaticActivityDetection: { startOfSpeechSensitivity: "START_SENSITIVITY_LOW", endOfSpeechSensitivity: "END_SENSITIVITY_HIGH", prefixPaddingMs: 100, silenceDurationMs: 450 } },
        },
      }));
    });
    ws.on("message", (raw) => { try { void this.onMessage(JSON.parse(raw.toString())); } catch { /* ignore non-JSON */ } });
    ws.on("close", (code, reason) => {
      this.ready = false;
      if (this.stopped) return;
      this.log(`[${this.meetingId}] live session closed (${code} ${reason.toString().slice(0, 80)}), reconnecting`);
      void this.connect().catch((e) => this.log("[live] reconnect failed:", (e as Error).message));
    });
    ws.on("error", (e) => this.log("[live] socket error:", e.message));
  }

  private async onMessage(m: any) {
    if (m.setupComplete) { this.ready = true; this.log(`[${this.meetingId}] live voice ready (session ${this.sessions})`); return; }
    if (m.toolCall?.functionCalls) { for (const c of m.toolCall.functionCalls) void this.onTool(c); return; }
    const sc = m.serverContent;
    if (!sc) return;
    if (sc.inputTranscription?.text) this.onHeard(String(sc.inputTranscription.text));
    if (sc.outputTranscription?.text) this.said += String(sc.outputTranscription.text);
    if (sc.interrupted) { this.held = []; this.pendingText = null; await stopSpeech(this.page).catch(() => {}); this.said = ""; }
    for (const p of sc.modelTurn?.parts ?? []) if (p.inlineData?.data) await this.onAudio(String(p.inlineData.data));
    if (sc.turnComplete) {
      const text = this.said.trim();
      this.said = "";
      if (this.spoke) this.finishTurn(text);
      else if (this.held.length) { this.pendingText = text; this.log(`[${this.meetingId}] the model answered but the name was not heard; holding ${this.held.length} audio chunks (heard: ${(this.sinceTurn || "").slice(0, 80)})`); } // the audio is still waiting for the name to be confirmed: finish the turn when it plays
      else this.sinceTurn = "";
    }
  }

  /** The bot has spoken a whole answer: keep it in the transcript, the chat and the question list. */
  private finishTurn(text: string) {
    if (text && FILLER.test(text.trim())) { this.log(`[${this.meetingId}] filler reply, not posted: ${text.slice(0, 60)}`); this.coolUntil = Date.now() + 5000; this.spoke = false; this.sinceTurn = ""; return; }
    if (text && isRealText(text)) {
      const near = this.recent.filter((r) => Date.now() - r.t <= 20_000).map((r) => r.text).join(" ");
      const q = (this.sinceTurn || near).replace(/\s+/g, " ").trim();
      if (q) this.exchanges.push({ question: q.slice(0, 300), answer: text.slice(0, 600), asker: null, via: "voice" });
      this.segments.push({ speaker: "Mishka", text, start: (Date.now() - this.t0) / 1000, end: (Date.now() - this.t0) / 1000 });
      this.log(`[${this.meetingId}] spoke: ${text.slice(0, 120)}`);
      this.chatQ = this.chatQ.then(() => this.hooks.chat(text.slice(0, 600))).then(() => {}, () => {}); // one chat message at a time: two typed at once come out jumbled
      this.lastSaid = text; this.lastSaidAt = Date.now();
    }
    this.coolUntil = Date.now() + 5000;
    this.spoke = false;
    this.sinceTurn = "";
  }

  /** Words heard from the room. Saying the bot's name opens the gate (and starts unmuting) before the model has even begun to answer. */
  private onHeard(text: string) {
    const now = Date.now();
    if (now - this.lastSaidAt < 20_000 && echoOf(text, this.lastSaid)) return; // the bot hearing its own voice back through someone's speakers
    if (!this.heard) this.heardSince = now;
    this.heard += text;
    this.recent.push({ t: now, text }); if (this.recent.length > 60) this.recent.shift();
    this.sinceTurn += text;
    if ((WAKE.test(this.heard) || (this.held.length > 0 && this.addressedLoosely(this.sinceTurn))) && now > this.engagedUntil) {
      this.engagedUntil = now + 12_000;
      this.lastWake = now;
      this.log(`[${this.meetingId}] called by name`);
      void this.setMic(true);
      void this.playHeld();
    }
    if (this.permission) {
      if (NO.test(text)) this.permission.done("no");
      else if (YES.test(text)) this.permission.done("yes");
    }
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flushHeard(), 1100);
  }

  private flushHeard() {
    const t = fixNames(this.heard.replace(/\s+/g, " ").trim(), this.vocab);
    this.heard = "";
    if (!t) return;
    this.log(`[${this.meetingId}] heard: ${t.slice(0, 140)}`);
    const prev = this.segments[this.segments.length - 1];
    if (prev && prev.text === t && (Date.now() - this.t0) / 1000 - prev.end < 10) return; // the same line twice in a row is a recogniser repeat
    this.segments.push({ speaker: this.caps?.speakerBetween(this.heardSince, Date.now()) ?? (this.oneToOne() ? this.caps?.lastHuman() : null) ?? "Speaker", text: t, start: Math.max(0, (this.heardSince - this.t0) / 1000), end: (Date.now() - this.t0) / 1000 });
  }

  /** The last part of this call as text, handed to every new Gemini session: sessions are short-lived and a fresh one remembers nothing. */
  private conversationSoFar(): string {
    const lines = this.segments.slice(-60).map((x) => `${x.speaker}: ${x.text}`);
    let out = lines.join("\n");
    if (out.length > 6000) out = out.slice(out.length - 6000);
    return out ? `\n\nCONVERSATION SO FAR (this call, oldest first; use it for questions about what was said):\n${out}` : "";
  }

  /** How many people are in the call (the bot counts as one); null while unknown. */
  setPeople(n: number | null) { if (n !== null && n > 0) this.people = n; }
  /** Just one person with the bot: there is nobody else they could be talking to, so no name is needed. */
  private oneToOne(): boolean { return this.people !== null && this.people <= 2; }

  private async onAudio(b64: string) {
    const now = Date.now();
    if (now > this.engagedUntil && (this.oneToOne() || this.softAddressed())) {
      this.engagedUntil = now + 12_000;
      this.lastWake = now;
      this.log(`[${this.meetingId}] called by name (fuzzy match)`);
      void this.setMic(true);
      this.held.push({ t: now, b64 });
      await this.playHeld();
      return;
    }
    if (now > this.engagedUntil) {
      // Not (yet) known to be addressed to us: keep a few seconds of it, since the transcript that confirms the name arrives later than the audio.
      this.held.push({ t: now, b64 });
      this.held = this.held.filter((h) => now - h.t <= HOLD_MS).slice(-150);
      return;
    }
    // Only the 15-second follow-up window is open (the name was not said this time): answer questions, never chatter or instructions meant for other people.
    if (!this.oneToOne() && now - this.lastWake > 12_000 && !looksLikeQuestion(this.sinceTurn || this.recent.filter((r) => now - r.t <= 8000).map((r) => r.text).join(" "))) {
      this.log(`[${this.meetingId}] follow-up window: not a question, stayed silent`);
      return;
    }
    if (now < this.coolUntil && !WAKE.test(this.sinceTurn)) return; // a second "yes" or "thanks" right after an answer must not make it repeat itself
    if (!this.micOn) await this.setMic(true);
    this.spoke = true;
    this.lastAudioAt = now;
    this.engagedUntil = Math.max(this.engagedUntil, now + CONVERSATION_MS);
    await enqueueSpeech(this.page, b64, 24000).catch(() => {});
  }

  /** The name was only roughly heard (Hinglish, noise) but what was said is a question and sounds like it starts with the name. */
  private softAddressed(): boolean {
    const t = this.sinceTurn || this.recent.filter((r) => Date.now() - r.t <= 8000).map((r) => r.text).join(" ");
    return this.addressedLoosely(t);
  }

  private addressedLoosely(t: string): boolean {
    if (!looksLikeQuestion(t)) return false;
    return OPEN || nameLikeLoose(t);
  }

  private async playHeld() {
    const now = Date.now();
    const chunks = this.held.filter((h) => now - h.t <= HOLD_MS);
    this.held = [];
    if (!chunks.length || (now < this.coolUntil && !WAKE.test(this.sinceTurn))) { this.pendingText = null; return; }
    if (!this.micOn) await this.setMic(true);
    this.spoke = true;
    this.lastAudioAt = Date.now();
    this.engagedUntil = Math.max(this.engagedUntil, Date.now() + CONVERSATION_MS);
    for (const h of chunks) await enqueueSpeech(this.page, h.b64, 24000).catch(() => {});
    if (this.pendingText !== null) { const t = this.pendingText; this.pendingText = null; this.finishTurn(t); }
  }

  private async setMic(on: boolean) {
    if (this.micOn === on) return;
    if (on) this.micOnAt = Date.now();
    this.micOn = on; // set first so overlapping calls do not click twice
    const ok = await setMic(this.page, on);
    if (!ok) this.micOn = !on;
  }

  /** Mute again once the speech has finished playing (or if the model decided to say nothing). */
  private async micTick() {
    if (!this.micOn) return;
    if ((await speechPending(this.page).catch(() => 0)) > 0.05) return;
    const now = Date.now();
    const spokeSince = this.lastAudioAt > this.micOnAt;
    if (now - Math.max(this.lastAudioAt, this.micOnAt) > (spokeSince ? 800 : 7000)) await this.setMic(false);
  }

  /** The model asks to speak unprompted (people are stuck): raise a hand, ask in chat, and wait for a yes. */
  /** Someone said yes after the bot last spoke (its read-back of what it is about to do). The model is told to wait for this; here it is enforced. */
  private confirmed(): boolean {
    const now = Date.now();
    return this.recent.some((r) => now - r.t <= 40_000 && r.t >= this.lastSaidAt - 1500 && YES.test(r.text) && !NO.test(r.text));
  }

  private async onTool(c: { id: string; name: string; args?: Record<string, unknown> & { summary?: string } }) {
    if (c.name === "get_recap") { // what was said lately, straight from this call's own transcript: no confirmation, nothing leaves the call
      const mins = Math.min(30, Math.max(1, Number(c.args?.minutes) || 5));
      const since = (Date.now() - this.t0) / 1000 - mins * 60;
      let text = this.segments.filter((x) => x.end >= since).map((x) => `${x.speaker}: ${x.text}`).join("\n");
      if (text.length > 3500) text = text.slice(text.length - 3500);
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { ok: true, transcript: text || "(nothing has been said yet)" } }] } }));
      return;
    }
    if (c.name === "schedule_meeting" || c.name === "add_task" || c.name === "complete_task" || c.name === "email_tasks" || c.name === "list_tasks" || c.name === "note_decision" || c.name === "email_summary") {
      let out: { ok: boolean; message: string };
      if (c.name !== "list_tasks" && !this.confirmed()) {
        this.log(`[${this.meetingId}] ${c.name} refused: nobody said yes yet`);
        out = { ok: false, message: "Nobody has said yes yet. Say back what you will do and ask 'shall I do that?', then wait for a yes." };
      } else {
        out = await doAction(this.meetingId, { action: c.name, ...(c.args ?? {}) });
        this.log(`[${this.meetingId}] ${c.name}: ${out.ok ? "done" : "failed"} - ${out.message.slice(0, 100)}`);
        if (out.ok) { this.recent = this.recent.filter((r) => !YES.test(r.text)); this.chatQ = this.chatQ.then(() => this.hooks.chat(`Mishka: ${out.message}`)).then(() => {}, () => {}); } // one yes covers one action
      }
      this.lastWake = Date.now(); this.engagedUntil = Math.max(this.engagedUntil, Date.now() + 20_000);
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: out }] } }));
      return;
    }
    let granted = false;
    // One request at a time, and not again for two minutes: the model must not nag the room.
    if (c.name === "request_to_speak" && (this.permission || Date.now() < this.askedUntil)) {
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { granted: false, note: "Already asked recently. Stay silent." } }] } }));
      return;
    }
    if (c.name === "request_to_speak" && !heardStuck(this.recent)) {
      // Nobody said they were stuck (background talk, a TV, small talk): do not raise a hand or interrupt.
      this.log(`[${this.meetingId}] ignored a request to speak: nobody said they were stuck`);
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { granted: false, note: "Nobody asked for help. Stay silent." } }] } }));
      return;
    }
    if (c.name === "request_to_speak") {
      this.askedUntil = Date.now() + 120_000;
      await this.hooks.hand(true);
      await this.hooks.chat("Mishka: it sounds like you are stuck on that, and I may have an answer from the shared notes. May I speak? Say yes or go ahead.").catch(() => false);
      this.log(`[${this.meetingId}] hand raised, asking permission: ${String(c.args?.summary ?? "").slice(0, 100)}`);
      const v = await new Promise<"yes" | "no" | "timeout">((resolve) => {
        const t = setTimeout(() => { this.permission = null; resolve("timeout"); }, Number(process.env.BOT_PERMISSION_SECONDS ?? 15) * 1000);
        this.permission = { done: (x) => { clearTimeout(t); this.permission = null; resolve(x); } };
      });
      await this.hooks.hand(false);
      granted = v === "yes";
      if (granted) { this.lastWake = Date.now(); this.engagedUntil = Date.now() + 30_000; void this.setMic(true); }
      this.log(`[${this.meetingId}] permission: ${v}`);
    }
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { granted } }] } }));
  }
}
