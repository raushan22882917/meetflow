"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import type { ToastKind } from "@/lib/toast";

type T = { id: number; message: string; kind: ToastKind };

/** Renders toasts raised with toast() from @/lib/toast. Polite live region so screen readers hear them. */
export function ToastHost() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { message, kind } = (e as CustomEvent<{ message: string; kind: ToastKind }>).detail;
      const id = ++n;
      setItems((x) => [...x.slice(-3), { id, message, kind }]);
      setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3500);
    };
    window.addEventListener("app:toast", on);
    return () => window.removeEventListener("app:toast", on);
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => {
        const Icon = t.kind === "success" ? CheckCircle2 : t.kind === "error" ? XCircle : Info;
        return (
          <div key={t.id} className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-border bg-card px-3.5 py-3 text-sm shadow-xl">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${t.kind === "success" ? "text-emerald-400" : t.kind === "error" ? "text-red-400" : "text-sky-400"}`} aria-hidden />
            <span>{t.message}</span>
          </div>
        );
      })}
    </div>
  );
}
