import { spawn, type ChildProcess } from "node:child_process";
import WebSocket from "ws";
import type { Page } from "playwright-core";
import { live as fetchLive, type Segment } from "./api.js";
import { NO, YES } from "./listen.js";
import { enqueueSpeech, setMic, speechPending, stopSpeech } from "./speech.js";

/**
 * Real-time voice: the call's audio streams to Gemini Live (through our relay on Google Cloud) and Gemini's speech streams back,
 * so a reply starts about a second after the question ends. Two guards keep the bot polite:
 *   1. its instructions say to stay silent unless addressed by name, and
 *   2. here, any audio it produces is dropped unless someone said its name a moment ago (or it is mid-conversation).
 * The microphone is only unmuted while audio is actually playing.
 */
const SOURCE = process.env.PULSE_SOURCE ?? "af_sink.monitor";
const WAKE = /\b(mish?[ae]?ka|mishra|misra|misha|mishika|meesha|meet\s?flow|note\s?maker)\b/i;
const CONVERSATION_MS = Number(process.env.BOT_CONVERSATION_SECONDS ?? 15) * 1000;
const FRAME_BYTES = 3200; // 100 ms of 16 kHz 16-bit mono

export type LiveHooks = { chat: (text: string) => Promise<boolean>; hand: (up: boolean) => Promise<boolean> };

export class LiveBot {
  readonly segments: Segment[] = [];
  /** Spoken question and answer pairs, so the meeting page can list them. */
  readonly exchanges: { question: string; answer: string; asker: string | null; via: "voice" }[] = [];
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
  }

  async stop() {
    this.stopped = true;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.micTimer) clearInterval(this.micTimer);
    this.flushHeard();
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
    const ws = new WebSocket(info.url);
    this.ws = ws;
    ws.on("open", () => {
      ws.send(JSON.stringify({
        setup: {
          model: "set-by-relay",
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.BOT_VOICE ?? "Kore" } } } },
          systemInstruction: { parts: [{ text: info.instruction }] },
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
    if (sc.interrupted) { await stopSpeech(this.page).catch(() => {}); this.said = ""; }
    for (const p of sc.modelTurn?.parts ?? []) if (p.inlineData?.data) await this.onAudio(String(p.inlineData.data));
    if (sc.turnComplete) {
      const text = this.said.trim();
      this.said = "";
      if (this.spoke && text) {
        const q = this.sinceTurn.replace(/\s+/g, " ").trim();
        if (q) this.exchanges.push({ question: q.slice(0, 300), answer: text.slice(0, 600), asker: null, via: "voice" });
        this.segments.push({ speaker: "Mishka", text, start: (Date.now() - this.t0) / 1000, end: (Date.now() - this.t0) / 1000 });
        this.log(`[${this.meetingId}] spoke: ${text.slice(0, 120)}`);
        void this.hooks.chat(text.slice(0, 600)).catch(() => {});
      }
      if (this.spoke) this.coolUntil = Date.now() + 5000;
      this.spoke = false;
      this.sinceTurn = "";
    }
  }

  /** Words heard from the room. Saying the bot's name opens the gate (and starts unmuting) before the model has even begun to answer. */
  private onHeard(text: string) {
    const now = Date.now();
    if (!this.heard) this.heardSince = now;
    this.heard += text;
    this.sinceTurn += text;
    if (WAKE.test(this.heard) && now > this.engagedUntil) {
      this.engagedUntil = now + 12_000;
      this.log(`[${this.meetingId}] called by name`);
      void this.setMic(true);
    }
    if (this.permission) {
      if (NO.test(text)) this.permission.done("no");
      else if (YES.test(text)) this.permission.done("yes");
    }
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.flushHeard(), 1800);
  }

  private flushHeard() {
    const t = this.heard.replace(/\s+/g, " ").trim();
    this.heard = "";
    if (!t) return;
    this.log(`[${this.meetingId}] heard: ${t.slice(0, 140)}`);
    this.segments.push({ speaker: "Speaker", text: t, start: Math.max(0, (this.heardSince - this.t0) / 1000), end: (Date.now() - this.t0) / 1000 });
  }

  private async onAudio(b64: string) {
    const now = Date.now();
    if (now > this.engagedUntil) return; // not addressed: whatever the model produced stays unspoken
    if (now < this.coolUntil && !WAKE.test(this.sinceTurn)) return; // a second "yes" or "thanks" right after an answer must not make it repeat itself
    if (!this.micOn) await this.setMic(true);
    this.spoke = true;
    this.lastAudioAt = now;
    this.engagedUntil = Math.max(this.engagedUntil, now + CONVERSATION_MS);
    await enqueueSpeech(this.page, b64, 24000).catch(() => {});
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
  private async onTool(c: { id: string; name: string; args?: { summary?: string } }) {
    let granted = false;
    // One request at a time, and not again for two minutes: the model must not nag the room.
    if (c.name === "request_to_speak" && (this.permission || Date.now() < this.askedUntil)) {
      if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { granted: false, note: "Already asked recently. Stay silent." } }] } }));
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
      if (granted) { this.engagedUntil = Date.now() + 30_000; void this.setMic(true); }
      this.log(`[${this.meetingId}] permission: ${v}`);
    }
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { granted } }] } }));
  }
}
