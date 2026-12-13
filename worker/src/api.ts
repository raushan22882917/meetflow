export type Job = { meetingId: string; url: string; title: string; botName: string; consentMessage: string; maxMinutes: number; waitMinutes?: number; answerChat?: boolean; googleState?: unknown };
export type Segment = { speaker: string; text: string; start: number; end: number };

const base = () => (process.env.ACTIONFLOW_URL ?? "http://localhost:3000").replace(/\/$/, "");
const hdr = () => ({ authorization: `Bearer ${process.env.WORKER_SECRET}`, "content-type": "application/json" });

export async function claim(): Promise<Job | null> {
  const r = await fetch(`${base()}/api/worker/claim`, { method: "POST", headers: hdr() });
  if (!r.ok) throw new Error(`claim failed: ${r.status} ${await r.text()}`);
  return (await r.json()).job;
}

export async function complete(meetingId: string, body: { segments?: Segment[]; error?: string; exchanges?: { question: string; answer: string; asker: string | null; via: string }[] }) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${base()}/api/worker/complete`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, ...body }) });
    if (r.ok) return;
    if (r.status < 500) throw new Error(`complete rejected: ${r.status} ${await r.text()}`);
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
  }
  throw new Error("complete failed after retries");
}

/** Heartbeat + "should I stop?" (a user pressed Stop, or the meeting is no longer recording). Network errors → keep going. */
export async function shouldStop(meetingId: string): Promise<boolean> {
  try {
    const r = await fetch(`${base()}/api/worker/ping?meetingId=${encodeURIComponent(meetingId)}`, { headers: hdr() });
    if (!r.ok) return false;
    return !!(await r.json()).stop;
  } catch {
    return false;
  }
}

/** Tell the app something the host should know (e.g. the recording notice could not be posted). Never throws. */
export async function reportNote(meetingId: string, note: string) {
  try {
    await fetch(`${base()}/api/worker/note`, { method: "POST", headers: { ...hdr(), "content-type": "application/json" }, body: JSON.stringify({ meetingId, note }) });
  } catch { /* best effort */ }
}

/** Ask the app to answer a chat question from the shared files. null = stay quiet (not covered, or answering is off). Never throws. */
export async function answerQuestion(meetingId: string, question: string, asker: string): Promise<string | null> {
  try {
    const r = await fetch(`${base()}/api/worker/answer`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, question, asker }) });
    if (!r.ok) return null;
    return (await r.json()).answer ?? null;
  } catch {
    return null;
  }
}

/** Ask the app to turn a line into speech (16-bit mono PCM, base64). null = not available. Never throws. */
export async function speak(meetingId: string, text: string): Promise<{ audioB64: string; rate: number } | null> {
  try {
    const r = await fetch(`${base()}/api/worker/speak`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, text }), signal: AbortSignal.timeout(110_000) });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.audioB64 ? { audioB64: String(j.audioB64), rate: Number(j.rate) || 24000 } : null;
  } catch {
    return null;
  }
}

/** Send a short audio clip (WAV, base64) for transcription. The app answers only when the bot is addressed by name. Never throws. */
export async function hear(meetingId: string, audioB64: string, prev: string): Promise<{ heard: string; answer: string | null } | null> {
  try {
    const r = await fetch(`${base()}/api/worker/hear`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, audioB64, prev }), signal: AbortSignal.timeout(110_000) });
    if (!r.ok) return null;
    const j = await r.json();
    return { heard: String(j.heard ?? ""), answer: j.answer ? String(j.answer) : null };
  } catch {
    return null;
  }
}

/** Ask the app for a live voice session (relay ticket, instructions with the workspace notes, tools). null = not available. Never throws. */
export async function live(meetingId: string): Promise<{ url: string; instruction: string; tools: unknown[]; vocab: string[] } | null> {
  try {
    const r = await fetch(`${base()}/api/worker/live`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId }), signal: AbortSignal.timeout(20_000) });
    if (!r.ok) { console.log(`[live] session refused: ${r.status} ${(await r.text().catch(() => "")).slice(0, 120)}`); return null; }
    const j = await r.json();
    return j?.url ? { url: String(j.url), instruction: String(j.instruction ?? ""), tools: Array.isArray(j.tools) ? j.tools : [], vocab: Array.isArray(j.vocab) ? j.vocab.map(String) : [] } : null;
  } catch {
    return null;
  }
}

/** A thing someone asked the bot to do out loud (and confirmed). Returns what to tell the room. Never throws. */
export async function action(meetingId: string, body: Record<string, unknown>): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await fetch(`${base()}/api/worker/action`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, ...body }), signal: AbortSignal.timeout(20_000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, message: String((j as { error?: string }).error ?? `It failed (${r.status}).`) };
    return { ok: (j as { ok?: boolean }).ok !== false, message: String((j as { message?: string }).message ?? "Done.") };
  } catch {
    return { ok: false, message: "I could not reach MeetFlow just now." };
  }
}

/** Lines heard or said so far, for the live transcript on the meeting page. Never throws; false means "send again next time". */
export async function lines(meetingId: string, items: { seq: number; speaker: string; text: string; at: number }[]): Promise<boolean> {
  try {
    const r = await fetch(`${base()}/api/worker/lines`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, lines: items }), signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch {
    return false;
  }
}
