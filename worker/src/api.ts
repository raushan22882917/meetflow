export type Job = { meetingId: string; url: string; title: string; botName: string; consentMessage: string; maxMinutes: number; waitMinutes?: number; answerChat?: boolean; googleState?: unknown };
export type Segment = { speaker: string; text: string; start: number; end: number };

const base = () => (process.env.ACTIONFLOW_URL ?? "http://localhost:3000").replace(/\/$/, "");
const hdr = () => ({ authorization: `Bearer ${process.env.WORKER_SECRET}`, "content-type": "application/json" });

export async function claim(): Promise<Job | null> {
  const r = await fetch(`${base()}/api/worker/claim`, { method: "POST", headers: hdr() });
  if (!r.ok) throw new Error(`claim failed: ${r.status} ${await r.text()}`);
  return (await r.json()).job;
}

export async function complete(meetingId: string, body: { segments?: Segment[]; error?: string }) {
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
    const r = await fetch(`${base()}/api/worker/speak`, { method: "POST", headers: hdr(), body: JSON.stringify({ meetingId, text }) });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.audioB64 ? { audioB64: String(j.audioB64), rate: Number(j.rate) || 24000 } : null;
  } catch {
    return null;
  }
}
