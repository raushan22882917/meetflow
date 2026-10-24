import { z } from "zod";

/** The block document behind Full notes (a Notion-style page). Inline formatting lives in `text` as markdown: **bold** *italic* ~~strike~~ `code` [link](url). */
export const BLOCK_TYPES = ["p", "h1", "h2", "h3", "bullet", "number", "todo", "quote", "callout", "code", "divider", "toggle"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export type Block = { id: string; type: BlockType; text: string; checked?: boolean; indent?: number; open?: boolean };

export const blockSchema = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(BLOCK_TYPES),
  text: z.string().max(20000),
  checked: z.boolean().optional(),
  indent: z.number().int().min(0).max(4).optional(),
  open: z.boolean().optional(),
});
export const blocksSchema = z.array(blockSchema).max(3000);

let n = 0;
export const newId = () => `b${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const block = (type: BlockType, text = "", extra: Partial<Block> = {}): Block => ({ id: newId(), type, text, ...extra });

/** AI-written sections (heading + bullets) as an editable page. */
export function sectionsToBlocks(notes: { sections: { heading: string; points: string[] }[]; next_steps?: string[] }): Block[] {
  // Ids are positional, not random: this runs on the server render and again in the browser, and the two must agree.
  const out: Block[] = [];
  const add = (type: BlockType, text: string, extra: Partial<Block> = {}) => out.push({ id: `s${out.length}`, type, text, ...extra });
  for (const s of notes.sections) {
    add("h2", s.heading);
    for (const p of s.points) add("bullet", p);
  }
  if (notes.next_steps?.length) {
    add("h2", "Next steps");
    for (const p of notes.next_steps) add("todo", p, { checked: false });
  }
  return out.length ? out : [EMPTY_PAGE_BLOCK()];
}
export const EMPTY_PAGE_BLOCK = (): Block => ({ id: "p0", type: "p", text: "" });

/** Markdown for copy/export. Numbered lists restart after any other block. */
export function blocksToMarkdown(blocks: Block[]): string {
  const lines: string[] = [];
  const counters: number[] = [];
  const LIST = ["bullet", "number", "todo", "toggle"];
  let prevList = false;
  for (const b of blocks) {
    if (prevList && !LIST.includes(b.type)) lines.push("");
    prevList = LIST.includes(b.type);
    const pad = "  ".repeat(b.indent ?? 0);
    if (b.type !== "number") counters.length = 0;
    switch (b.type) {
      case "h1": lines.push(`# ${b.text}`); break;
      case "h2": lines.push(`## ${b.text}`); break;
      case "h3": lines.push(`### ${b.text}`); break;
      case "bullet": lines.push(`${pad}- ${b.text}`); break;
      case "number": { const d = b.indent ?? 0; counters.length = d + 1; counters[d] = (counters[d] ?? 0) + 1; lines.push(`${pad}${counters[d]}. ${b.text}`); break; }
      case "todo": lines.push(`${pad}- [${b.checked ? "x" : " "}] ${b.text}`); break;
      case "quote": lines.push(`> ${b.text}`); break;
      case "callout": lines.push(`> 💡 ${b.text}`); break;
      case "toggle": lines.push(`${pad}- ▸ ${b.text}`); break;
      case "code": lines.push("```", b.text, "```"); break;
      case "divider": lines.push("---"); break;
      default: lines.push(b.text);
    }
    if (!["bullet", "number", "todo", "toggle"].includes(b.type)) lines.push("");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** Pasted markdown or plain text as blocks (one block per line; code fences stay together). */
export function markdownToBlocks(md: string): Block[] {
  const out: Block[] = [];
  const lines = md.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/^```/.test(raw)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(block("code", code.join("\n")));
      continue;
    }
    const indent = Math.min(4, Math.floor((raw.match(/^ */)![0].length) / 2));
    const t = raw.trim();
    if (!t) continue;
    let m: RegExpMatchArray | null;
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) out.push(block("divider"));
    else if ((m = t.match(/^(#{1,3})\s+(.*)$/))) out.push(block(`h${m[1].length}` as BlockType, m[2]));
    else if ((m = t.match(/^[-*+]\s+\[( |x|X)\]\s+(.*)$/))) out.push(block("todo", m[2], { checked: m[1] !== " ", indent }));
    else if ((m = t.match(/^[-*+]\s+(.*)$/))) out.push(block("bullet", m[1], { indent }));
    else if ((m = t.match(/^\d+[.)]\s+(.*)$/))) out.push(block("number", m[1], { indent }));
    else if ((m = t.match(/^>\s?💡\s*(.*)$/))) out.push(block("callout", m[1]));
    else if ((m = t.match(/^>\s?(.*)$/))) out.push(block("quote", m[1]));
    else out.push(block("p", t));
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const safeUrl = (u: string) => (/^(https?:|mailto:)/i.test(u) ? u : "#");

/** Inline markdown to HTML for display inside a block. Escapes everything first, so stored text can never inject markup. */
export function inlineToHtml(text: string): string {
  const lits: string[] = [];
  // A backslash keeps the next markdown character literal (the editor writes these for typed * ` ~ [ ]).
  let h = esc(text.replace(/\\([*`~\[\]\\])/g, (_m, c) => { lits.push(c); return `\u0001${lits.length - 1}\u0001`; }));
  const codes: string[] = [];
  h = h.replace(/`([^`]+)`/g, (_m, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t, u) => `<a href="${esc(safeUrl(u.replace(/&amp;/g, "&")))}" target="_blank" rel="noreferrer noopener">${t}</a>`);
  h = h.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>").replace(/~~([^~]+)~~/g, "<s>$1</s>");
  h = h.replace(/\u0000(\d+)\u0000/g, (_m, i) => `<code>${codes[Number(i)]}</code>`);
  h = h.replace(/\u0001(\d+)\u0001/g, (_m, i) => esc(lits[Number(i)]));
  return h.replace(/\n/g, "<br>");
}

/** Escape typed text so the characters the markdown uses stay literal when the block is read back. */
export const escapeInline = (t: string) => t.replace(/([*`~\[\]\\])/g, "\\$1");

/** Block types that continue as a new block of the same kind when you press Enter. */
export const CONTINUES: BlockType[] = ["bullet", "number", "todo", "toggle"];

/** Shortcut typed at the start of a paragraph (e.g. "## ") and the block it turns into. */
export function shortcut(text: string): { type: BlockType; rest: string; checked?: boolean } | null {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^(#{1,3}) (.*)$/s))) return { type: `h${m[1].length}` as BlockType, rest: m[2] };
  if ((m = text.match(/^[-*+] \[( |x)?\] (.*)$/s)) || (m = text.match(/^\[( |x)?\] (.*)$/s))) return { type: "todo", rest: m[2], checked: m[1] === "x" };
  if ((m = text.match(/^[-*+] (.*)$/s))) return { type: "bullet", rest: m[1] };
  if ((m = text.match(/^1[.)] (.*)$/s))) return { type: "number", rest: m[1] };
  if ((m = text.match(/^> (.*)$/s))) return { type: "quote", rest: m[1] };
  if ((m = text.match(/^>> (.*)$/s))) return { type: "toggle", rest: m[1] };
  if (/^```$/.test(text)) return { type: "code", rest: "" };
  if (/^---$/.test(text)) return { type: "divider", rest: "" };
  return null;
}

/** Slash menu entries. */
export const SLASH: { type: BlockType; label: string; hint: string; keywords: string }[] = [
  { type: "p", label: "Text", hint: "Plain paragraph", keywords: "text paragraph plain" },
  { type: "h1", label: "Heading 1", hint: "Big section heading", keywords: "h1 heading title large" },
  { type: "h2", label: "Heading 2", hint: "Medium heading", keywords: "h2 heading subtitle" },
  { type: "h3", label: "Heading 3", hint: "Small heading", keywords: "h3 heading small" },
  { type: "bullet", label: "Bulleted list", hint: "A simple list", keywords: "bullet list ul unordered" },
  { type: "number", label: "Numbered list", hint: "A list with numbers", keywords: "number list ol ordered" },
  { type: "todo", label: "To-do list", hint: "Track tasks with checkboxes", keywords: "todo task checkbox check" },
  { type: "toggle", label: "Toggle list", hint: "Hide and show content", keywords: "toggle collapse fold" },
  { type: "quote", label: "Quote", hint: "Capture a quote", keywords: "quote blockquote" },
  { type: "callout", label: "Callout", hint: "Make writing stand out", keywords: "callout note tip highlight" },
  { type: "code", label: "Code", hint: "Monospaced code block", keywords: "code snippet pre" },
  { type: "divider", label: "Divider", hint: "Visually divide sections", keywords: "divider line hr separator" },
];
export const filterSlash = (q: string) => { const s = q.toLowerCase().trim(); return s ? SLASH.filter((x) => x.label.toLowerCase().includes(s) || x.keywords.includes(s)) : SLASH; };
