"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { block, BLOCK_TYPES, EMPTY_PAGE_BLOCK, CONTINUES, escapeInline, filterSlash, inlineToHtml, markdownToBlocks, shortcut, SLASH, type Block, type BlockType } from "@/lib/blocks";

/* ---------- DOM <-> inline markdown ---------- */
function serialize(node: Node, plain = false): string {
  let out = "";
  node.childNodes.forEach((c) => {
    if (c.nodeType === Node.TEXT_NODE) { const t = (c.textContent ?? "").replace(/​/g, ""); out += plain ? t : escapeInline(t); return; }
    if (c.nodeType !== Node.ELEMENT_NODE) return;
    const el = c as HTMLElement, tag = el.tagName;
    const inner = serialize(el, plain);
    if (plain) { out += tag === "BR" ? "\n" : tag === "DIV" || tag === "P" ? `\n${inner}` : inner; return; }
    if (tag === "BR") out += "\n";
    else if (tag === "B" || tag === "STRONG") out += inner ? `**${inner}**` : "";
    else if (tag === "I" || tag === "EM") out += inner ? `*${inner}*` : "";
    else if (tag === "S" || tag === "STRIKE" || tag === "DEL") out += inner ? `~~${inner}~~` : "";
    else if (tag === "CODE") out += inner ? `\`${(el.textContent ?? "").replace(/`/g, "")}\`` : "";
    else if (tag === "A") out += `[${inner}](${el.getAttribute("href") ?? ""})`;
    else if (tag === "DIV" || tag === "P") out += `\n${inner}`;
    else out += inner;
  });
  return out;
}
const read = (el: HTMLElement, plain: boolean) => serialize(el, plain).replace(/^\n/, "").replace(/\n$/, "");

function placeCaret(el: HTMLElement, where: "start" | "end" | number) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  if (where === "start") { r.setStart(el, 0); r.collapse(true); }
  else if (where === "end") { r.selectNodeContents(el); r.collapse(false); }
  else {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = where, node: Node | null = null, n: Node | null;
    while ((n = walker.nextNode())) { const len = n.textContent?.length ?? 0; node = n; if (left <= len) { r.setStart(n, left); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); return; } left -= len; }
    if (node) { r.setStart(node, node.textContent?.length ?? 0); r.collapse(true); } else { r.selectNodeContents(el); r.collapse(false); }
  }
  sel.removeAllRanges(); sel.addRange(r);
}
function splitAtCaret(el: HTMLElement, plain: boolean): [string, string] | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
  const r = sel.getRangeAt(0);
  const pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset);
  const post = document.createRange(); post.selectNodeContents(el); post.setStart(r.endContainer, r.endOffset);
  const wrap = (f: DocumentFragment) => { const d = document.createElement("div"); d.appendChild(f); return read(d, plain); };
  return [wrap(pre.cloneContents()), wrap(post.cloneContents())];
}
const atStart = (el: HTMLElement) => { const s = window.getSelection(); if (!s || !s.rangeCount || !s.isCollapsed) return false; const p = document.createRange(); p.selectNodeContents(el); p.setEnd(s.anchorNode!, s.anchorOffset); return p.toString().replace(/​/g, "") === ""; };
const atEnd = (el: HTMLElement) => { const s = window.getSelection(); if (!s || !s.rangeCount || !s.isCollapsed) return false; const p = document.createRange(); p.selectNodeContents(el); p.setStart(s.anchorNode!, s.anchorOffset); return p.toString().replace(/​/g, "") === ""; };
function onEdgeLine(el: HTMLElement, dir: "up" | "down") {
  const s = window.getSelection(); if (!s || !s.rangeCount || !s.isCollapsed) return false;
  const rect = s.getRangeAt(0).getClientRects()[0] ?? el.getBoundingClientRect();
  const box = el.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
  return dir === "up" ? rect.top - box.top < lh * 0.8 : box.bottom - rect.bottom < lh * 0.8;
}

/* ---------- one editable text field ---------- */
function Editable({ id, text, plain, placeholder, className, readOnly, onInput, onKeyDown, onPaste }: {
  id: string; text: string; plain?: boolean; placeholder?: string; className: string; readOnly: boolean;
  onInput: (t: string) => void; onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => void; onPaste: (e: React.ClipboardEvent<HTMLDivElement>, el: HTMLDivElement) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Only touch the DOM when it differs from the state (undo, restore, merge, a typing shortcut): while typing they are equal, so the caret never moves.
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    if (read(el, !!plain) !== text) el.innerHTML = plain ? text.replace(/&/g, "&amp;").replace(/</g, "&lt;") : inlineToHtml(text);
  });
  return (
    <div ref={ref} data-bid={id} data-placeholder={placeholder} contentEditable={!readOnly} suppressContentEditableWarning spellCheck
      className={`block-editable outline-none ${plain ? "whitespace-pre-wrap" : "whitespace-pre-wrap break-words"} ${className}`}
      onInput={(e) => onInput(read(e.currentTarget, !!plain))}
      onKeyDown={(e) => onKeyDown(e, e.currentTarget)}
      onPaste={(e) => onPaste(e, e.currentTarget)} />
  );
}

const STYLE: Record<BlockType, string> = {
  p: "py-[3px] text-[16px] leading-[1.65]",
  h1: "mt-7 mb-1 py-[3px] text-[30px] font-bold leading-[1.25]",
  h2: "mt-5 mb-1 py-[3px] text-[24px] font-semibold leading-[1.3]",
  h3: "mt-3 py-[3px] text-[19px] font-semibold leading-[1.35]",
  bullet: "py-[3px] text-[16px] leading-[1.65]",
  number: "py-[3px] text-[16px] leading-[1.65]",
  todo: "py-[3px] text-[16px] leading-[1.65]",
  toggle: "py-[3px] text-[16px] leading-[1.65]",
  quote: "border-l-[3px] border-foreground/80 pl-4 py-[3px] text-[17px] leading-[1.6]",
  callout: "py-[3px] text-[16px] leading-[1.65]",
  code: "font-mono text-[13.5px] leading-[1.6]",
  divider: "",
};
const LABEL: Record<BlockType, string> = { p: "Text", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", bullet: "Bulleted list", number: "Numbered list", todo: "To-do", toggle: "Toggle", quote: "Quote", callout: "Callout", code: "Code", divider: "Divider" };
const PLACEHOLDER: Partial<Record<BlockType, string>> = { p: "Type '/' for commands", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", bullet: "List", number: "List", todo: "To-do", toggle: "Toggle", quote: "Quote", callout: "Type something", code: "" };

type Pos = "start" | "end" | number;
type Menu = { id: string; q: string; sel: number } | null;
type Bar = { x: number; y: number } | null;

export function BlockEditor({ initial, readOnly, onChange, saveState }: { initial: Block[]; readOnly: boolean; onChange: (b: Block[]) => void; saveState: string }) {
  const [blocks, setBlocks] = useState<Block[]>(() => (initial.length ? initial : [EMPTY_PAGE_BLOCK()]));
  const ref = useRef(blocks); ref.current = blocks;
  const focusNext = useRef<{ id: string; pos: Pos } | null>(null);
  const past = useRef<Block[][]>([]), future = useRef<Block[][]>([]), lastPush = useRef(0);
  const [menu, setMenu] = useState<Menu>(null);
  const [bar, setBar] = useState<Bar>(null);
  const [handle, setHandle] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const dragId = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const commit = useCallback((next: Block[], opts: { focus?: { id: string; pos: Pos }; snapshot?: boolean } = {}) => {
    const now = Date.now();
    if (opts.snapshot !== false && (opts.snapshot || now - lastPush.current > 700)) { past.current.push(ref.current); if (past.current.length > 100) past.current.shift(); future.current = []; }
    lastPush.current = now;
    if (opts.focus) focusNext.current = opts.focus;
    ref.current = next; setBlocks(next); onChange(next);
  }, [onChange]);

  useEffect(() => {
    const f = focusNext.current; if (!f) return;
    focusNext.current = null;
    const el = root.current?.querySelector<HTMLElement>(`[data-bid="${f.id}"]`);
    if (el) placeCaret(el, f.pos);
  });

  const idx = (id: string) => ref.current.findIndex((b) => b.id === id);
  const patch = (id: string, p: Partial<Block>, opts?: Parameters<typeof commit>[1]) => commit(ref.current.map((b) => (b.id === id ? { ...b, ...p } : b)), opts);
  const turn = (id: string, type: BlockType, text?: string, extra: Partial<Block> = {}) => {
    const cur = ref.current[idx(id)]; if (!cur) return;
    if (type === "divider") {
      const next = [...ref.current]; const i = idx(id); const nb = block("p");
      next.splice(i, 1, { ...cur, type: "divider", text: "", checked: undefined }, nb);
      return commit(next, { focus: { id: nb.id, pos: "start" }, snapshot: true });
    }
    patch(id, { type, ...(text !== undefined ? { text } : {}), checked: type === "todo" ? (extra.checked ?? false) : undefined, ...(type === "code" || type.startsWith("h") ? { indent: 0 } : {}) }, { focus: { id, pos: text !== undefined ? "start" : "end" }, snapshot: true });
  };

  /* undo / redo */
  const undo = () => { const p = past.current.pop(); if (!p) return; future.current.push(ref.current); ref.current = p; setBlocks(p); onChange(p); };
  const redo = () => { const n = future.current.pop(); if (!n) return; past.current.push(ref.current); ref.current = n; setBlocks(n); onChange(n); };

  /* typing */
  const onInput = (b: Block, text: string, el: HTMLElement) => {
    // Markdown shortcuts only fire from a plain paragraph, the way Notion does.
    if (b.type === "p") {
      const sc = shortcut(text.replace(/ /g, " "));
      if (sc) { setMenu(null); return sc.type === "divider" ? turn(b.id, "divider") : (turn(b.id, sc.type, sc.rest, { checked: sc.checked }), void 0); }
    }
    const m = text.match(/^\/([\w ]*)$/);
    if (m && b.type !== "code") setMenu({ id: b.id, q: m[1], sel: 0 }); else if (menu?.id === b.id) setMenu(null);
    patch(b.id, { text });
    void el;
  };

  const pickSlash = (id: string, type: BlockType) => { setMenu(null); const cur = ref.current[idx(id)]; if (cur) turn(id, type, ""); };

  const onKeyDown = (b: Block, e: React.KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => {
    const mod = e.metaKey || e.ctrlKey;
    if (menu?.id === b.id) {
      const items = filterSlash(menu.q);
      if (e.key === "ArrowDown") { e.preventDefault(); return setMenu({ ...menu, sel: (menu.sel + 1) % Math.max(1, items.length) }); }
      if (e.key === "ArrowUp") { e.preventDefault(); return setMenu({ ...menu, sel: (menu.sel + items.length - 1) % Math.max(1, items.length) }); }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); const it = items[menu.sel]; return it ? pickSlash(b.id, it.type) : setMenu(null); }
      if (e.key === "Escape") { e.preventDefault(); return setMenu(null); }
    }
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
    if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); return redo(); }
    if (mod && e.key.toLowerCase() === "e" && b.type !== "code") { e.preventDefault(); return wrapCode(); }
    if (mod && e.key.toLowerCase() === "k" && b.type !== "code") { e.preventDefault(); return link(); }
    if (mod && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); document.execCommand("strikeThrough"); return el.dispatchEvent(new Event("input", { bubbles: true })); }
    if (mod && /^[bi]$/i.test(e.key) && b.type === "code") return e.preventDefault();
    if (mod && e.key === "Enter" && b.type === "todo") { e.preventDefault(); return patch(b.id, { checked: !b.checked }, { snapshot: true }); }
    const i = idx(b.id), isCode = b.type === "code";

    if (e.key === "Tab") {
      e.preventDefault();
      if (!CONTINUES.includes(b.type) && b.type !== "quote" && b.type !== "p" && b.type !== "callout") return;
      const cur = b.indent ?? 0, prev = ref.current[i - 1];
      const max = prev ? (prev.indent ?? 0) + 1 : 0;
      const next = e.shiftKey ? Math.max(0, cur - 1) : Math.min(max, cur + 1);
      if (next !== cur) patch(b.id, { indent: next }, { focus: { id: b.id, pos: "end" }, snapshot: true });
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      if (isCode) return; // newline inside code; leave with the menu or arrows
      e.preventDefault();
      const parts = splitAtCaret(el, false); if (!parts) return;
      const [pre, post] = parts;
      if (CONTINUES.includes(b.type) && !pre && !post) { // empty list item: Enter ends the list
        if ((b.indent ?? 0) > 0) return patch(b.id, { indent: (b.indent ?? 0) - 1 }, { focus: { id: b.id, pos: "start" }, snapshot: true });
        return turn(b.id, "p", "");
      }
      const keep = CONTINUES.includes(b.type) || b.type === "quote" || b.type === "callout";
      const nb = block(b.type.startsWith("h") ? "p" : keep ? (b.type === "toggle" && b.open !== false ? "p" : b.type) : "p", post, b.type === "todo" ? { checked: false, indent: b.indent } : keep ? { indent: b.indent } : {});
      if (b.type === "toggle") { nb.indent = (b.indent ?? 0) + 1; }
      const next = [...ref.current]; next.splice(i, 1, { ...b, text: pre }, nb);
      return commit(next, { focus: { id: nb.id, pos: "start" }, snapshot: true });
    }
    if (e.key === "Backspace" && atStart(el)) {
      if (b.type !== "p" || (b.indent ?? 0) > 0) { e.preventDefault(); return b.indent ? patch(b.id, { indent: b.indent - 1 }, { snapshot: true }) : turn(b.id, "p"); }
      const prev = ref.current[i - 1];
      if (!prev) return;
      e.preventDefault();
      if (prev.type === "divider") return commit(ref.current.filter((x) => x.id !== prev.id), { focus: { id: b.id, pos: "start" }, snapshot: true });
      const pel = root.current?.querySelector<HTMLElement>(`[data-bid="${prev.id}"]`);
      const joinAt = pel ? (pel.textContent ?? "").replace(/​/g, "").length : 0;
      const next = ref.current.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? { ...x, text: x.text + b.text } : x));
      return commit(next, { focus: { id: prev.id, pos: joinAt }, snapshot: true });
    }
    if (e.key === "Delete" && atEnd(el) && b.text === "" && ref.current.length > 1) { e.preventDefault(); const nx = ref.current[i + 1] ?? ref.current[i - 1]; return commit(ref.current.filter((x) => x.id !== b.id), { focus: { id: nx.id, pos: "start" }, snapshot: true }); }
    const move = (dir: 1 | -1, pos: Pos) => { for (let j = i + dir; j >= 0 && j < ref.current.length; j += dir) { if (ref.current[j].type === "divider") continue; const t = ref.current[j]; e.preventDefault(); placeCaret(root.current!.querySelector<HTMLElement>(`[data-bid="${t.id}"]`)!, pos); return; } };
    if (e.key === "ArrowUp" && !e.shiftKey && onEdgeLine(el, "up")) move(-1, "end");
    if (e.key === "ArrowDown" && !e.shiftKey && onEdgeLine(el, "down")) move(1, "start");
    if (e.key === "ArrowLeft" && !e.shiftKey && atStart(el)) move(-1, "end");
    if (e.key === "ArrowRight" && !e.shiftKey && atEnd(el)) move(1, "start");
    if (e.key === "Escape") { setMenu(null); setBar(null); }
  };

  const onPaste = (b: Block, e: React.ClipboardEvent<HTMLDivElement>, el: HTMLDivElement) => {
    e.preventDefault();
    const t = e.clipboardData.getData("text/plain");
    if (!t) return;
    if (b.type === "code" || (!t.includes("\n") && !/^(#{1,3} |[-*+] |\d+[.)] |> |```)/.test(t))) { document.execCommand("insertText", false, t); return; }
    const pasted = markdownToBlocks(t); if (!pasted.length) return;
    const i = idx(b.id);
    const next = [...ref.current];
    if (!b.text.trim()) next.splice(i, 1, ...pasted); else next.splice(i + 1, 0, ...pasted);
    commit(next, { focus: { id: pasted[pasted.length - 1].id, pos: "end" }, snapshot: true });
    void el;
  };

  /* inline formatting toolbar */
  useEffect(() => {
    if (readOnly) return;
    const h = () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || !s.rangeCount || !root.current?.contains(s.anchorNode) || (s.anchorNode as HTMLElement)?.closest?.('[data-code]')) return setBar(null);
      const r = s.getRangeAt(0).getBoundingClientRect();
      if (!r.width) return setBar(null);
      const host = root.current!.getBoundingClientRect();
      setBar({ x: Math.max(8, Math.min(host.width - 220, r.left - host.left + r.width / 2 - 105)), y: r.top - host.top - 44 });
    };
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, [readOnly]);
  const fire = () => { const el = (window.getSelection()?.anchorNode as HTMLElement | null)?.parentElement?.closest("[data-bid]"); el?.dispatchEvent(new Event("input", { bubbles: true })); };
  const exec = (cmd: string) => { document.execCommand(cmd); fire(); };
  const wrapCode = () => { const t = window.getSelection()?.toString(); if (!t) return; document.execCommand("insertHTML", false, `<code>${t.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</code>&#8203;`); fire(); };
  const link = () => { const sel = window.getSelection(); if (!sel || sel.isCollapsed) return; const saved = sel.getRangeAt(0).cloneRange(); const u = window.prompt("Link to (https://…)"); if (!u) return; sel.removeAllRanges(); sel.addRange(saved); document.execCommand("createLink", false, /^(https?:|mailto:)/i.test(u) ? u : `https://${u}`); fire(); };

  /* block actions */
  const remove = (id: string) => { const i = idx(id); const next = ref.current.filter((b) => b.id !== id); const t = next[Math.min(i, next.length - 1)]; commit(next.length ? next : [block("p")], { focus: t ? { id: t.id, pos: "start" } : undefined, snapshot: true }); };
  const duplicate = (id: string) => { const i = idx(id); const c = { ...ref.current[i], id: block("p").id }; const next = [...ref.current]; next.splice(i + 1, 0, c); commit(next, { focus: { id: c.id, pos: "end" }, snapshot: true }); };
  const addBelow = (id: string) => { const i = idx(id); const nb = block("p"); const next = [...ref.current]; next.splice(i + 1, 0, nb); commit(next, { focus: { id: nb.id, pos: "start" }, snapshot: true }); setTimeout(() => { setMenu({ id: nb.id, q: "", sel: 0 }); }, 0); patchSlash(nb.id); };
  const patchSlash = (id: string) => { const next = ref.current.map((b) => (b.id === id ? { ...b, text: "/" } : b)); ref.current = next; setBlocks(next); focusNext.current = { id, pos: "end" }; };
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const reorder = (from: string, to: string, after: boolean) => {
    if (from === to) return;
    const list = [...ref.current]; const fi = list.findIndex((b) => b.id === from); const [mv] = list.splice(fi, 1);
    const ti = list.findIndex((b) => b.id === to); list.splice(ti + (after ? 1 : 0), 0, mv);
    commit(list, { snapshot: true });
  };

  /* display helpers: numbering and collapsed toggles */
  const view = useMemo(() => {
    const out: { b: Block; n: number; hidden: boolean }[] = [];
    const counters: number[] = []; let hideBelow: number | null = null;
    for (const b of blocks) {
      const d = b.indent ?? 0;
      if (hideBelow !== null && d <= hideBelow) hideBelow = null;
      const hidden = hideBelow !== null;
      if (b.type !== "number") counters.length = 0; else { counters.length = d + 1; counters[d] = (counters[d] ?? 0) + 1; }
      out.push({ b, n: b.type === "number" ? counters[d] : 0, hidden });
      if (!hidden && b.type === "toggle" && b.open === false) hideBelow = d;
    }
    return out;
  }, [blocks]);

  const items = menu ? filterSlash(menu.q) : [];
  useEffect(() => { if (menu && !items.length && menu.q.length > 8) setMenu(null); });

  return (
    <div ref={root} className="relative" onClick={(e) => { if (!(e.target as HTMLElement).closest("[data-menu]")) { setMenuFor(null); } }}>
      {bar && !readOnly && (
        <div style={{ left: bar.x, top: bar.y }} className="absolute z-30 flex items-center gap-0.5 rounded-lg border border-border bg-card p-1 text-sm shadow-xl" onMouseDown={(e) => e.preventDefault()}>
          <button className="h-8 w-8 rounded font-bold hover:bg-muted" title="Bold ⌘B" onClick={() => exec("bold")}>B</button>
          <button className="h-8 w-8 rounded italic hover:bg-muted" title="Italic ⌘I" onClick={() => exec("italic")}>I</button>
          <button className="h-8 w-8 rounded line-through hover:bg-muted" title="Strikethrough ⌘⇧S" onClick={() => exec("strikeThrough")}>S</button>
          <button className="h-8 w-8 rounded font-mono hover:bg-muted" title="Code ⌘E" onClick={wrapCode}>{"</>"}</button>
          <button className="h-8 rounded px-2 hover:bg-muted" title="Link ⌘K" onClick={link}>Link</button>
        </div>
      )}
      {view.map(({ b, n, hidden }) => {
        if (hidden) return null;
        const ind = (b.indent ?? 0) * 24;
        const showHandle = !readOnly && handle === b.id;
        const common = { id: b.id, text: b.text, readOnly, onInput: (t: string, el?: HTMLElement) => onInput(b, t, el as HTMLElement), onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>, el: HTMLDivElement) => onKeyDown(b, e, el), onPaste: (e: React.ClipboardEvent<HTMLDivElement>, el: HTMLDivElement) => onPaste(b, e, el) };
        const field = (cls: string, plain?: boolean) => <Editable {...common} plain={plain} className={`${cls} ${plain ? "" : ""}`} placeholder={PLACEHOLDER[b.type]} />;
        return (
          <div key={b.id} className="group/row relative" onMouseEnter={() => setHandle(b.id)}
            onDragOver={(e) => { if (!dragId.current) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDrop({ id: b.id, after: e.clientY > r.top + r.height / 2 }); }}
            onDrop={(e) => { e.preventDefault(); if (dragId.current && drop) reorder(dragId.current, drop.id, drop.after); dragId.current = null; setDrop(null); }}>
            {drop?.id === b.id && <div className={`pointer-events-none absolute left-0 right-0 z-10 h-[3px] rounded bg-brand/70 ${drop.after ? "bottom-0" : "top-0"}`} />}
            {!readOnly && (
              <div className={`absolute -left-[52px] top-[5px] flex items-center transition-opacity ${showHandle ? "opacity-100" : "opacity-0"}`} data-menu>
                <button aria-label="Add a block below" title="Click to add a block below" className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => addBelow(b.id)}><Plus className="h-4 w-4" /></button>
                <button aria-label="Drag to move, click for options" title="Drag to move · click for options" draggable className="cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onDragStart={(e) => { dragId.current = b.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.id); }} onDragEnd={() => { dragId.current = null; setDrop(null); }}
                  onClick={() => setMenuFor(menuFor === b.id ? null : b.id)}><GripVertical className="h-4 w-4" /></button>
                {menuFor === b.id && (
                  <div className="absolute left-0 top-7 z-40 w-52 rounded-lg border border-border bg-card p-1 text-sm shadow-xl">
                    <div className="px-2 py-1 text-xs text-muted-foreground">Turn into</div>
                    <div className="max-h-52 overflow-auto">{BLOCK_TYPES.filter((t) => t !== "divider").map((t) => <button key={t} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-muted ${t === b.type ? "text-brand" : ""}`} onClick={() => { setMenuFor(null); turn(b.id, t); }}>{LABEL[t]}{t === b.type && <Check className="h-3.5 w-3.5" />}</button>)}</div>
                    <div className="my-1 border-t border-border" />
                    <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted" onClick={() => { setMenuFor(null); duplicate(b.id); }}><Copy className="h-3.5 w-3.5" />Duplicate</button>
                    <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-red-400 hover:bg-muted" onClick={() => { setMenuFor(null); remove(b.id); }}><Trash2 className="h-3.5 w-3.5" />Delete</button>
                  </div>
                )}
              </div>
            )}
            <div style={{ paddingLeft: ind }}>
              {b.type === "divider" ? <div className="py-3" tabIndex={0} onKeyDown={(e) => { if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); remove(b.id); } }}><hr className="border-border" /></div> : (
                // One fixed shape for every text block, so changing the type (a shortcut, the slash menu) keeps the same DOM element and the caret.
                <div className={b.type === "callout" ? "my-1 flex gap-3 rounded-lg border border-border bg-muted/40 p-3" : b.type === "code" ? "my-1 rounded-lg bg-muted/60 p-4" : "flex gap-2"} data-code={b.type === "code" ? "" : undefined}>
                  {b.type === "bullet" ? <span aria-hidden className="w-5 shrink-0 select-none text-center text-[18px] leading-[1.65]">{["•", "◦", "▪"][(b.indent ?? 0) % 3]}</span>
                    : b.type === "number" ? <span aria-hidden className="w-5 shrink-0 select-none text-right leading-[1.65] text-muted-foreground">{n}.</span>
                    : b.type === "todo" ? <input type="checkbox" aria-label="Done" disabled={readOnly} checked={!!b.checked} onChange={(e) => patch(b.id, { checked: e.target.checked }, { snapshot: true })} className="mt-[7px] h-4 w-4 shrink-0 accent-white" />
                    : b.type === "toggle" ? <button aria-label={b.open === false ? "Expand" : "Collapse"} className="mt-[5px] h-6 w-6 shrink-0 rounded text-muted-foreground hover:bg-muted" onClick={() => patch(b.id, { open: b.open === false }, { snapshot: false })}><ChevronRight className={`mx-auto h-4 w-4 transition-transform ${b.open === false ? "" : "rotate-90"}`} /></button>
                    : b.type === "callout" ? <span aria-hidden className="select-none text-[20px] leading-[1.4]">💡</span>
                    : null}
                  <div className={`min-w-0 flex-1 ${b.type === "todo" && b.checked ? "text-muted-foreground line-through" : ""}`}>{field(STYLE[b.type], b.type === "code")}</div>
                </div>
              )}
            </div>
      {menu && menu.id === b.id && !readOnly && (
        <div data-menu className="absolute left-0 top-full z-40 mt-1 w-72 rounded-lg border border-border bg-card p-1 shadow-xl">
          <div className="px-2 py-1 text-xs text-muted-foreground">Basic blocks</div>
          <div className="max-h-72 overflow-auto">
            {items.length === 0 && <div className="px-2 py-3 text-sm text-muted-foreground">No results</div>}
            {items.map((it, i) => (
              <button key={it.type} onMouseDown={(e) => { e.preventDefault(); pickSlash(menu.id, it.type); }} onMouseEnter={() => setMenu({ ...menu, sel: i })} className={`flex w-full items-center gap-3 rounded px-2 py-1.5 text-left ${i === menu.sel ? "bg-muted" : ""}`}>
                <span className="grid h-9 w-9 place-items-center rounded border border-border text-sm font-semibold">{it.type === "p" ? "Aa" : it.type.startsWith("h") ? `H${it.type[1]}` : it.type === "bullet" ? "•" : it.type === "number" ? "1." : it.type === "todo" ? "☑" : it.type === "toggle" ? "▸" : it.type === "quote" ? "❝" : it.type === "callout" ? "💡" : it.type === "code" ? "</>" : "—"}</span>
                <span><span className="block text-sm">{it.label}</span><span className="block text-xs text-muted-foreground">{it.hint}</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
          </div>
        );
      })}
      <div className="sr-only" aria-live="polite">{saveState}</div>
      <div className="h-24 cursor-text" onClick={() => { const last = ref.current[ref.current.length - 1]; if (readOnly) return; if (last && (last.type !== "p" || last.text)) { const nb = block("p"); commit([...ref.current, nb], { focus: { id: nb.id, pos: "start" }, snapshot: true }); } else if (last) placeCaret(root.current!.querySelector<HTMLElement>(`[data-bid="${last.id}"]`)!, "end"); }} />
    </div>
  );
}
