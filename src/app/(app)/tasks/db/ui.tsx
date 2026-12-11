"use client";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlignLeft, Calendar, CheckSquare, ChevronDown, CircleDot, Clock, Hash, Link2, List, Type, User, UserCircle } from "lucide-react";
import type { Color, PropType } from "@/lib/task-db";
import { cn } from "@/lib/utils";

/* ---------- colours (Notion palette, tuned for the dark UI) ---------- */
export const CHIP: Record<Color, string> = {
  gray: "bg-white/[0.08] text-zinc-200",
  brown: "bg-amber-900/45 text-amber-100",
  orange: "bg-orange-500/20 text-orange-200",
  yellow: "bg-yellow-500/20 text-yellow-100",
  green: "bg-emerald-500/20 text-emerald-200",
  blue: "bg-sky-500/20 text-sky-200",
  purple: "bg-purple-500/20 text-purple-200",
  pink: "bg-pink-500/20 text-pink-200",
  red: "bg-red-500/20 text-red-200",
};
export const DOT: Record<Color, string> = {
  gray: "bg-zinc-400", brown: "bg-amber-700", orange: "bg-orange-400", yellow: "bg-yellow-400", green: "bg-emerald-400",
  blue: "bg-sky-400", purple: "bg-purple-400", pink: "bg-pink-400", red: "bg-red-400",
};
export const BAR: Record<Color, string> = {
  gray: "bg-zinc-500/40 border-zinc-400/40", brown: "bg-amber-800/50 border-amber-600/40", orange: "bg-orange-500/30 border-orange-400/40", yellow: "bg-yellow-500/30 border-yellow-400/40",
  green: "bg-emerald-500/30 border-emerald-400/40", blue: "bg-sky-500/30 border-sky-400/40", purple: "bg-purple-500/30 border-purple-400/40", pink: "bg-pink-500/30 border-pink-400/40", red: "bg-red-500/30 border-red-400/40",
};

export function Chip({ color = "gray", children, className, dot }: { color?: Color; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs leading-[1.15rem]", CHIP[color], className)}>
      {dot && <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[color])} aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

const ICONS: Record<PropType, React.ComponentType<{ className?: string }>> = {
  title: Type, text: AlignLeft, number: Hash, select: ChevronDown, multi_select: List, status: CircleDot, date: Calendar,
  person: User, checkbox: CheckSquare, url: Link2, created_time: Clock, updated_time: Clock, created_by: UserCircle, updated_by: UserCircle,
};
export function PropIcon({ type, className }: { type: PropType; className?: string }) {
  const I = ICONS[type] ?? AlignLeft;
  return <I className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", className)} aria-hidden />;
}

/* ---------- popovers (portalled, so they escape scrolling tables) ---------- */
const Level = createContext(0);
const stack: number[] = [];
let seq = 0;

export function Popover({ anchor, open, onClose, children, width = 260, align = "start", className }: {
  anchor: React.RefObject<HTMLElement | null>; open: boolean; onClose: () => void; children: React.ReactNode; width?: number | "anchor"; align?: "start" | "end"; className?: string;
}) {
  const level = useContext(Level) + 1;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; w: number; maxH: number } | null>(null);
  const id = useRef(++seq);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.min(width === "anchor" ? Math.max(a.width, 180) : width, vw - 16);
      let left = align === "end" ? a.right - w : a.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      const h = ref.current?.offsetHeight ?? 200;
      const below = vh - a.bottom - 8, above = a.top - 8;
      const flip = h > below && above > below;
      const maxH = Math.max(160, (flip ? above : below) - 4);
      const top = flip ? Math.max(8, a.top - Math.min(h, maxH) - 4) : a.bottom + 4;
      setPos({ top, left, w, maxH });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, anchor, width, align]);

  useEffect(() => {
    if (!open) return;
    const me = id.current;
    stack.push(me);
    const down = (e: MouseEvent | TouchEvent) => {
      const t = e.target as HTMLElement;
      const inPop = t.closest?.("[data-pop-level]") as HTMLElement | null;
      if (inPop && Number(inPop.dataset.popLevel) >= level) return;
      if (anchor.current?.contains(t)) return;
      close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && stack[stack.length - 1] === me) { e.stopPropagation(); e.preventDefault(); close.current(); }
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("touchstart", down);
      window.removeEventListener("keydown", key, true);
      const i = stack.indexOf(me); if (i !== -1) stack.splice(i, 1);
    };
  }, [open, level, anchor]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <Level.Provider value={level}>
      <div ref={ref} data-pop-level={level} role="dialog"
        style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.w ?? (typeof width === "number" ? width : 240), maxHeight: pos?.maxH, zIndex: 70 + level }}
        className={cn("overflow-auto rounded-xl border border-white/10 bg-card p-1 text-sm shadow-2xl shadow-black/60", className)}
        onKeyDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </Level.Provider>,
    document.body,
  );
}

/** A button that opens a popover. `children` gets a close function. */
export function PopButton({ label, children, className, width, align, title, disabled, active }: {
  label: React.ReactNode; children: (close: () => void) => React.ReactNode; className?: string; width?: number | "anchor"; align?: "start" | "end"; title?: string; disabled?: boolean; active?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button ref={ref} type="button" title={title} aria-label={title} aria-expanded={open} disabled={disabled} onClick={() => setOpen((v) => !v)}
        className={cn(className, (open || active) && "bg-white/[0.07] text-foreground")}>{label}</button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={width} align={align}>{children(() => setOpen(false))}</Popover>
    </>
  );
}

export function MenuItem({ icon: Icon, children, onClick, danger, active, hint, disabled }: { icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode; onClick?: () => void; danger?: boolean; active?: boolean; hint?: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.06] disabled:opacity-40", danger ? "text-red-300" : "text-foreground", active && "bg-white/[0.06]")}>
      {Icon && <Icon className={cn("h-4 w-4 shrink-0", danger ? "text-red-300" : "text-muted-foreground")} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>}
    </button>
  );
}
export const MenuSep = () => <div className="my-1 h-px bg-white/[0.07]" />;
export const MenuLabel = ({ children }: { children: React.ReactNode }) => <div className="px-2 pb-1 pt-1.5 text-[11px] font-medium text-muted-foreground">{children}</div>;

export const smallBtn = "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-40";
export const fieldCls = "h-8 w-full rounded-md border border-white/10 bg-background px-2 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-brand/60";
