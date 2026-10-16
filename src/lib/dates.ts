const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
// Hindi / Hinglish weekday and relative words
const HI_DAYS: Record<string, number> = {
  ravivar: 0, somvar: 1, mangalvar: 2, budhvar: 3, guruvar: 4, veervar: 4, shukravar: 5, shanivar: 6,
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

/**
 * Resolve an ISO date or a relative phrase ("Friday", "next week", "kal", "tomorrow", "in 3 days")
 * relative to the meeting date. Returns YYYY-MM-DD or null when it can't be resolved.
 */
export function resolveDueDate(input: string | null | undefined, meetingDate: Date): string | null {
  if (!input) return null;
  const s = input.trim().toLowerCase();
  if (!s) return null;
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const d = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : iso(d);
  }
  const base = new Date(Date.UTC(meetingDate.getUTCFullYear(), meetingDate.getUTCMonth(), meetingDate.getUTCDate()));
  if (/\b(today|aaj)\b/.test(s)) return iso(base);
  if (/\b(tomorrow|kal)\b/.test(s)) return iso(addDays(base, 1));
  if (/\b(day after tomorrow|parso)\b/.test(s)) return iso(addDays(base, 2));
  if (/end of (the )?week|eow/.test(s)) return iso(addDays(base, (5 - base.getUTCDay() + 7) % 7 || 7));
  if (/next week|agle hafte|agla hafta/.test(s)) return iso(addDays(base, ((8 - base.getUTCDay()) % 7) || 7)); // next Monday
  if (/end of (the )?month|eom/.test(s)) return iso(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)));
  const inN = s.match(/in (\d+) (day|week)s?/);
  if (inN) return iso(addDays(base, Number(inN[1]) * (inN[2] === "week" ? 7 : 1)));
  const wd = DAYS.findIndex((d) => s.includes(d) || s.includes(d.slice(0, 3) + " ") || s === d.slice(0, 3));
  const hi = Object.keys(HI_DAYS).find((k) => s.includes(k));
  const target = wd >= 0 ? wd : hi ? HI_DAYS[hi] : -1;
  if (target >= 0) {
    let diff = (target - base.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7;
    if (/next /.test(s) && diff <= 3 && wd >= 0) diff += 7 - 0; // "next Friday" said on Wednesday → following week
    return iso(addDays(base, diff));
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : iso(parsed);
}

const CUES = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|ravivar|somvar|mangalvar|budhvar|guruvar|veervar|shukravar|shanivar|today|aaj|tomorrow|kal|parso)\b/gi;

/**
 * LLMs are unreliable at calendar arithmetic. If the quoted sentence contains exactly one distinct day cue
 * ("Thursday tak", "kal"), resolve it in code and return that; otherwise null (caller keeps the model's date).
 * "kal" alone is ambiguous in Hindi (yesterday/tomorrow) — it is treated as tomorrow, the usual meaning for commitments.
 */
export function resolveFromQuote(quote: string | null | undefined, meetingDate: Date): string | null {
  if (!quote) return null;
  const cues = new Set((quote.match(CUES) ?? []).map((c) => c.toLowerCase()));
  if (cues.size !== 1) return null;
  return resolveDueDate([...cues][0], meetingDate);
}
