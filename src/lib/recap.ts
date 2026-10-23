type RecapInput = {
  title: string;
  date: string;
  executiveSummary?: string | null;
  summary?: string | null;
  keyPoints?: string[];
  decisions?: { text: string; decidedBy?: string | null }[];
  tasks?: { title: string; owner?: string | null; due?: string | null }[];
  risks?: string[];
  openQuestions?: string[];
  url?: string;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Email-ready recap: plain text (for copy/paste into any tool) and simple, client-safe HTML. */
export function buildRecap(i: RecapInput) {
  const sec = (h: string, lines: string[]) => (lines.length ? { h, lines } : null);
  const sections = [
    sec("Summary", i.summary ? i.summary.split("\n").map((l) => l.replace(/^[•\-*]\s*/, "")).filter(Boolean) : []),
    sec("Key points", i.keyPoints ?? []),
    sec("Decisions", (i.decisions ?? []).map((d) => d.text + (d.decidedBy ? ` (${d.decidedBy})` : ""))),
    sec("Action items", (i.tasks ?? []).map((t) => `${t.title}${t.owner ? ` - ${t.owner}` : " - unassigned"}${t.due ? `, due ${t.due}` : ""}`)),
    sec("Risks and blockers", i.risks ?? []),
    sec("Open questions", i.openQuestions ?? []),
  ].filter((x): x is { h: string; lines: string[] } => !!x);
  const subject = `Recap: ${i.title} (${i.date})`;
  const text = [`${i.title} (${i.date})`, i.executiveSummary ?? "", ...sections.map((s) => `\n${s.h}\n${s.lines.map((l) => `- ${l}`).join("\n")}`), i.url ? `\nFull transcript and tasks: ${i.url}` : ""].filter((x) => x !== "").join("\n").trim();
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#111"><h2 style="margin:0 0 4px">${esc(i.title)}</h2><p style="color:#666;margin:0 0 12px">${esc(i.date)}</p>${i.executiveSummary ? `<p style="font-size:15px">${esc(i.executiveSummary)}</p>` : ""}${sections.map((s) => `<h3 style="margin:16px 0 4px;font-size:14px">${s.h}</h3><ul style="margin:0;padding-left:18px">${s.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`).join("")}${i.url ? `<p style="margin-top:20px"><a href="${esc(i.url)}">Open the meeting</a></p>` : ""}</div>`;
  return { subject, text, html };
}
