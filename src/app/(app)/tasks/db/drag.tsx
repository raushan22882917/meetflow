"use client";
import { useCallback, useRef, useState } from "react";

/** Where a dragged task was dropped. Drop zones are marked with data-drop plus data-drop-group / data-drop-before / data-drop-day. */
export type DropTarget = { group?: string; before?: string | null; day?: string };

function targetAt(x: number, y: number): DropTarget | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const z = el?.closest("[data-drop]") as HTMLElement | null;
  if (!z) return null;
  return { group: z.dataset.dropGroup, before: z.dataset.dropBefore ?? null, day: z.dataset.dropDay };
}

/**
 * Pointer-based drag and drop (mouse, pen and touch). On touch, press and hold to pick a card up so normal scrolling still works.
 * `bind(id, from)` goes on the draggable element (or its handle); clicks right after a drag are swallowed.
 */
export function useDnd(onDrop: (id: string, from: string, t: DropTarget) => void, enabled = true) {
  const [drag, setDrag] = useState<{ id: string; from: string } | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const suppress = useRef(false);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  const bind = useCallback((id: string, from: string, ghostFrom?: (el: HTMLElement) => HTMLElement | null) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (t.closest("[data-nodrag], input, textarea, select, a")) return;
      const src = ghostFrom?.(e.currentTarget) ?? e.currentTarget;
      const x0 = e.clientX, y0 = e.clientY;
      const touch = e.pointerType !== "mouse";
      let started = false, ghost: HTMLElement | null = null, off = { x: 0, y: 0 };
      let timer: ReturnType<typeof setTimeout> | undefined;
      let raf = 0;
      const start = () => {
        started = true;
        const r = src.getBoundingClientRect();
        off = { x: x0 - r.left, y: y0 - r.top };
        ghost = src.cloneNode(true) as HTMLElement;
        Object.assign(ghost.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, pointerEvents: "none", zIndex: "95", opacity: "0.92", transform: "rotate(1.5deg)", boxShadow: "0 18px 40px -12px rgba(0,0,0,.7)" });
        document.body.appendChild(ghost);
        document.body.style.userSelect = "none";
        setDrag({ id, from });
        if (touch && navigator.vibrate) navigator.vibrate(10);
      };
      const cleanup = () => {
        clearTimeout(timer); cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", cleanup);
        window.removeEventListener("touchmove", block);
        ghost?.remove(); ghost = null;
        document.body.style.userSelect = "";
        setDrag(null); setOver(null);
      };
      const move = (ev: PointerEvent) => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!started) {
          if (touch) { if (Math.hypot(dx, dy) > 8) cleanup(); return; }
          if (Math.hypot(dx, dy) < 5) return;
          start();
        }
        if (ghost) { ghost.style.left = `${ev.clientX - off.x}px`; ghost.style.top = `${ev.clientY - off.y}px`; }
        cancelAnimationFrame(raf);
        const x = ev.clientX, y = ev.clientY;
        raf = requestAnimationFrame(() => {
          setOver(targetAt(x, y));
          // Scroll the page or the nearest horizontal scroller near the edges.
          const edge = 60;
          if (y < edge) window.scrollBy(0, -12); else if (y > window.innerHeight - edge) window.scrollBy(0, 12);
          const sc = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest("[data-hscroll]") as HTMLElement | null;
          if (sc) { const b = sc.getBoundingClientRect(); if (x < b.left + edge) sc.scrollLeft -= 14; else if (x > b.right - edge) sc.scrollLeft += 14; }
        });
      };
      const up = (ev: PointerEvent) => {
        if (started) {
          suppress.current = true;
          setTimeout(() => { suppress.current = false; }, 0);
          const tgt = targetAt(ev.clientX, ev.clientY);
          if (tgt) drop.current(id, from, tgt);
        }
        cleanup();
      };
      const block = (ev: TouchEvent) => { if (started) ev.preventDefault(); };
      if (touch) timer = setTimeout(start, 350);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", cleanup);
      window.addEventListener("touchmove", block, { passive: false });
    },
    onClickCapture: (e: React.MouseEvent) => { if (suppress.current) { e.stopPropagation(); e.preventDefault(); } },
    onContextMenu: (e: React.MouseEvent) => { if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === "touch") e.preventDefault(); },
  }), [enabled]);

  return { drag, over, bind };
}
