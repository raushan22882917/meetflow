import type { Page } from "playwright-core";
import { answerQuestion } from "./api.js";
import { postChat, readChat } from "./join.js";
import type { Platform } from "./platform.js";

const WH = /^(what|how|when|where|why|who|whom|whose|which|can|could|should|would|will|is|are|do|does|did|has|have|kya|kaise|kab|kahan|kaha|kyun|kyu|kitna|kitne|kitni|kaun|kisko|kaunsa|kya)\b/i;

/** Cheap pre-filter in the worker so a busy chat does not call the server for every "hello". Works for English, Hindi (Devanagari) and Hinglish. */
export function isQuestion(raw: string): boolean {
  const t = raw.trim();
  if (t.length < 6 || t.length > 500) return false;
  if (/[?？]\s*$/.test(t) || /[?？]/.test(t)) return true;
  if (/(^|\s)@?(?:mishka|meetflow|notemaker)(\s+bot)?\b/i.test(t) && t.split(/\s+/).length >= 3) return true;
  if (/(क्या|कैसे|कब|कहाँ|कहां|क्यों|कौन|कितना|कितने|कितनी)/.test(t)) return true;
  return t.split(/\s+/).length >= 3 && WH.test(t);
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Watches the chat and answers questions from the host's shared files. Never answers its own messages or old history. */
export class ChatAnswerer {
  private seen = new Set<string>();
  private first = true;
  private lastRun = 0;
  private lastDbg = 0;
  private answered = new Map<string, number>();
  private mine: string[];
  private queue: { key: string; sender: string; text: string }[] = [];
  count = 0;
  constructor(private platform: Platform, private page: Page, private meetingId: string, consent: string, private log: (...a: unknown[]) => void, private onAnswered?: (answer: string) => Promise<void>, private onExchange?: (question: string, answer: string, asker: string) => void) {
    this.mine = [norm(consent).slice(0, 40), "meetflow bot", "notemaker bot", "mishka (recording)", "i am mishka"];
  }

  private isMine(text: string) {
    const n = norm(text);
    if (n.startsWith("mishka:") || n.includes("may i speak? say yes")) return true; // the bot's own lines, even when garbled
    return this.mine.some((m) => m && n.includes(m));
  }

  async tick() {
    if (Date.now() - this.lastRun < 4000) return;
    this.lastRun = Date.now();
    const msgs = await readChat(this.platform, this.page);
    if (Date.now() - this.lastDbg > 30_000) { this.lastDbg = Date.now(); this.log(`[${this.meetingId}] chat: ${msgs.length} messages visible, ${this.queue.length} queued`); }
    for (const m of msgs) {
      const key = `${m.id}|${norm(m.text)}`;
      if (this.seen.has(key)) continue;
      this.seen.add(key);
      if (this.first || this.isMine(m.text) || !isQuestion(m.text)) continue;
      const q = norm(m.text);
      if (this.answered.has(q) && Date.now() - this.answered.get(q)! < 10 * 60_000) continue; // the same question again
      this.queue.push({ key: q, sender: m.sender, text: m.text });
    }
    this.first = false;
    this.queue = this.queue.slice(-5);
    const next = this.queue.shift();
    if (!next) return;
    this.answered.set(next.key, Date.now());
    const answer = await answerQuestion(this.meetingId, next.text, next.sender);
    if (!answer) return;
    this.mine.push(norm(answer).slice(0, 40));
    if (await postChat(this.platform, this.page, answer)) { this.count++; this.onExchange?.(next.text, answer, next.sender); this.log(`[${this.meetingId}] answered in chat: ${next.text.slice(0, 60)}`); await this.onAnswered?.(answer).catch(() => {}); }
  }
}
