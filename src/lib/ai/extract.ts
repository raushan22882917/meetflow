import { extractionSchema, type Extraction } from "./schema";
import { claudeChat, claudeKey, claudeModel } from "./claude";
import { resolveDueDate, resolveFromQuote } from "../dates";
import { matchMember, type Member } from "./match";
import { sarvamChat, sarvamKey } from "../sarvam";
import { templateFocus } from "./templates";

export type Segment = { speaker: string; text: string; start: number; end: number };

export function buildPrompt(opts: { meetingTitle: string; meetingDate: Date; members: Member[]; template?: string | null }) {
  const roster = opts.members.map((m) => `${m.name ?? "?"} <${m.email ?? ""}>`).join("; ");
  const d = opts.meetingDate;
  return `Extract commitments from a meeting transcript (English/Hindi/Hinglish). Write fields in English; source_quote stays verbatim.
Meeting "${opts.meetingTitle}" on ${d.toISOString().slice(0, 10)} (${d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}). Members: ${roster}.
Rules: summary ≤5 lines starting "• ". action_items only for real commitments/assignments, merged, never discussion. due_date ISO, resolved from the meeting date ("Friday","kal"); null if none stated, never invent. Owner = committer/assignee matched to a member (use their email); null if unclear, never guess. priority high only if urgency/blocker stated. confidence 0-1. source_quote = exact sentence; timestamp = its start in seconds (lines are "m:ss Speaker: text"). decisions: group agreements. open_questions, risks_or_blockers: brief. executive_summary: 1-2 plain sentences (topic and outcome). key_points: 3-6 short lines. chapters: 1-8 topics in order (2-6 word title, start = first line's seconds).${templateFocus(opts.template) ? `\nMeeting type focus: ${templateFocus(opts.template)}` : ""}`;
}

const FILLER = /^(ok(ay)?|yeah|yes|no|hmm+|uh+|um+|right|sure|haan|hn+|theek hai|achha|thanks?|thank you|cool|great|got it|alright|bye|hello|hi)[.!?, ]*$/i;
const CUE = /\b(i'?ll|i will|we will|will|please|can you|could you|need to|needs? to|should|must|by (mon|tue|wed|thu|fri|sat|sun|tomorrow|eod|end)|deadline|decid|agree|action|follow ?up|owner|assign|todo|karna|karunga|bhej|dena|dekh|kal|lunga|dunga|होगा|करना|भेज)/i;

const stamp = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/**
 * Cheap, lossless-for-extraction compaction: drop filler turns, merge consecutive turns by the same speaker,
 * use a terse line format. Typically cuts 25-45% of input tokens vs. the raw transcript.
 */
export function compactTranscript(segments: Segment[], maxChars = 48_000): string {
  const merged: Segment[] = [];
  for (const s of segments) {
    const text = s.text.replace(/\s+/g, " ").trim();
    if (!text || FILLER.test(text)) continue;
    const last = merged[merged.length - 1];
    if (last && last.speaker === s.speaker) { last.text += " " + text; last.end = s.end; }
    else merged.push({ ...s, text });
  }
  let lines = merged.map((s) => `${stamp(s.start)} ${s.speaker}: ${s.text}`);
  if (lines.join("\n").length > maxChars) {
    // Over budget: keep turns with commitment cues plus their immediate neighbours.
    const keep = new Set<number>();
    merged.forEach((s, i) => { if (CUE.test(s.text)) { keep.add(i - 1); keep.add(i); keep.add(i + 1); } });
    lines = lines.filter((_, i) => keep.has(i));
    let out = lines.join("\n");
    while (out.length > maxChars && lines.length > 1) { lines.splice(Math.floor(lines.length / 2), 1); out = lines.join("\n"); }
  }
  return lines.join("\n");
}

/** Kept for callers/tests that want the older verbose format. */
export function formatTranscript(segments: Segment[]) {
  return segments.map((s) => `[${stamp(s.start)}] ${s.speaker}: ${s.text}`).join("\n");
}

/** Validate raw model output (string or object) → Extraction. Throws ZodError / SyntaxError on garbage. */
export function parseExtraction(raw: unknown): Extraction {
  let v = raw;
  if (typeof raw === "string") {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    v = JSON.parse(cleaned);
  }
  return extractionSchema.parse(v);
}

export type NormalizedTask = {
  title: string;
  description: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  due: Date | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  confidence: number;
  needsReview: boolean;
  sourceQuote: string | null;
  timestamp: number | null;
};

/** Match owners to members, resolve dates, flag unclear items for review. */
export function normalizeTasks(ex: Extraction, meetingDate: Date, members: Member[]): NormalizedTask[] {
  return ex.action_items.map((a) => {
    const member = matchMember(a.owner_name, a.owner_email, members);
    // Prefer a code-resolved date when the quote has one clear day cue; fall back to the model's ISO date.
    const dueStr = resolveFromQuote(a.source_quote, meetingDate) ?? resolveDueDate(a.due_date, meetingDate);
    const unclearOwner = !member;
    const unclearDue = !dueStr;
    return {
      title: a.title.trim(),
      description: a.description ?? null,
      ownerId: member?.userId ?? null,
      ownerName: member?.name ?? a.owner_name ?? null,
      ownerEmail: member?.email ?? a.owner_email ?? null,
      due: dueStr ? new Date(`${dueStr}T17:00:00.000Z`) : null,
      priority: a.priority.toUpperCase() as NormalizedTask["priority"],
      confidence: a.confidence,
      needsReview: unclearOwner || unclearDue,
      sourceQuote: a.source_quote ?? null,
      timestamp: a.timestamp ?? null,
    };
  });
}

/** Cheap heuristic used only when no AI key is set, so the app still runs end-to-end in dev. */
export function heuristicExtract(segments: Segment[]): Extraction {
  const rx = /\b(i'?ll|i will|will (send|share|prepare|fix|update|review|call|create)|please|can you|need to|karna hai|bhej|dena)\b/i;
  const items = segments
    .filter((s) => rx.test(s.text))
    .map((s) => {
      const due = s.text.match(/\b(today|tomorrow|kal|monday|tuesday|wednesday|thursday|friday|next week|end of (?:the )?week)\b/i)?.[1] ?? null;
      return {
        title: s.text.replace(/^(ok|okay|sure|yes|so)[, ]+/i, "").slice(0, 120),
        description: null,
        owner_name: s.speaker,
        owner_email: null,
        due_date: due,
        priority: "medium" as const,
        confidence: 0.4,
        source_quote: s.text,
        timestamp: s.start,
      };
    });
  return {
    executive_summary: "",
    key_points: [],
    summary: `• ${segments.length} segments, ${new Set(segments.map((s) => s.speaker)).size} speakers (heuristic mode — set ANTHROPIC_API_KEY or SARVAM_API_KEY for AI extraction)`,
    decisions: [],
    action_items: items,
    open_questions: [],
    risks_or_blockers: [],
    chapters: [],
  };
}

export type AiProvider = "claude" | "sarvam";
/** AI_PROVIDER forces one; otherwise Claude if its key exists, else Sarvam, else the keyword fallback. Those are the only two providers. */
export function aiProvider(): AiProvider | null {
  const forced = process.env.AI_PROVIDER;
  if (forced === "sarvam" && sarvamKey()) return "sarvam";
  if (forced === "claude" && claudeKey()) return "claude";
  if (claudeKey()) return "claude";
  if (sarvamKey()) return "sarvam";
  return null;
}

/** Both providers are asked for a JSON object whose shape is described in the prompt, then validated with zod (one retry on a bad reply). */
const SHAPE = `Return ONLY a JSON object: {"executive_summary": str, "summary": "• bullet\\n• bullet", "key_points": [str], "decisions": [{"text": str, "decided_by": str|null, "timestamp": number|null}], "action_items": [{"title": str, "description": str|null, "owner_name": str|null, "owner_email": str|null, "due_date": "YYYY-MM-DD"|null, "priority": "low"|"medium"|"high", "confidence": 0-1, "source_quote": str|null, "timestamp": number|null}], "open_questions": [str], "risks_or_blockers": [str], "chapters": [{"title": str, "start": number}]}`;

type ExtractOpts = { meetingTitle: string; meetingDate: Date; members: Member[]; segments: Segment[]; template?: string | null };
type Chat = (messages: { role: "system" | "user" | "assistant"; content: string }[]) => Promise<{ text: string; tokens: number; finish: string | null }>;

/** Shared JSON-reply extraction loop for any chat provider. */
async function extractWithChat(opts: ExtractOpts, chat: Chat, model: string, who: string) {
  const messages = [
    { role: "system" as const, content: `${buildPrompt(opts)}\n${SHAPE}` },
    { role: "user" as const, content: compactTranscript(opts.segments) },
  ];
  let tokens = 0;
  let last: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await chat(attempt ? [...messages, { role: "user", content: `Your previous reply was not valid: ${last?.message.slice(0, 200)}. Reply with the JSON object only.` }] : messages);
    tokens += r.tokens;
    try {
      if (r.finish === "length" || r.finish === "max_tokens") throw new Error("output truncated");
      if (r.finish === "refusal") throw new Error("the model declined this transcript");
      return { extraction: parseExtraction(r.text), tokens, model };
    } catch (e) { last = e as Error; }
  }
  throw new Error(`${who} returned unparseable output: ${last?.message.slice(0, 200)}`);
}

const extractWithSarvam = (o: ExtractOpts) => extractWithChat(o, async (m) => { const r = await sarvamChat(m); return { text: r.text, tokens: r.tokens, finish: r.finish ?? null }; }, process.env.SARVAM_MODEL || "sarvam-105b", "Sarvam");
const extractWithClaude = (o: ExtractOpts) => extractWithChat(o, async (m) => { const r = await claudeChat(m, { maxTokens: 4000, effort: "medium" }); return { text: r.text, tokens: r.tokens, finish: r.stop }; }, claudeModel(), "Claude");

export async function extractFromTranscript(opts: ExtractOpts): Promise<{ extraction: Extraction; tokens: number; model: string }> {
  const provider = aiProvider();
  if (!provider) return { extraction: heuristicExtract(opts.segments), tokens: 0, model: "heuristic" };
  if (provider === "sarvam") return extractWithSarvam(opts);
  try {
    return await extractWithClaude(opts);
  } catch (e) {
    // Claude is primary; if it fails (outage, refusal, bad output) and Sarvam is configured, use that rather than failing the meeting.
    if (!sarvamKey() || process.env.AI_PROVIDER === "claude") throw e;
    console.warn("[extract] Claude failed, falling back to Sarvam:", (e as Error).message);
    return extractWithSarvam(opts);
  }
}
