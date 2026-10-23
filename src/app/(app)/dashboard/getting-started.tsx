"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, X } from "lucide-react";
import { Card } from "@/components/ui/card";

export type Step = { key: string; label: string; desc: string; href: string; done: boolean };

/** Setup checklist for new workspaces. Hides itself when finished or when dismissed. */
export function GettingStarted({ steps }: { steps: Step[] }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => { try { setHidden(localStorage.getItem("onboarding-hidden") === "1"); } catch { setHidden(false); } }, []);
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((s) => !s.done);
  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div>
          <div className="text-sm font-medium">Get started with Notemaker</div>
          <div className="text-xs text-muted-foreground">{done} of {steps.length} done</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden h-1.5 w-32 overflow-hidden rounded-full bg-muted sm:block" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length} aria-label="Setup progress"><div className="h-full rounded-full brand-gradient transition-all" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
          <button aria-label="Hide checklist" title="Hide" onClick={() => { try { localStorage.setItem("onboarding-hidden", "1"); } catch { /* ignore */ } setHidden(true); }} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
      </div>
      <ul className="divide-y divide-border">
        {steps.map((s) => (
          <li key={s.key}>
            <Link href={s.href} className={`flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/30 ${s === next ? "bg-brand/5" : ""}`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${s.done ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : "border-border text-transparent"}`}><Check className="h-3 w-3" /></span>
              <span className="flex-1"><span className={s.done ? "text-muted-foreground line-through" : "font-medium"}>{s.label}</span><span className="block text-xs text-muted-foreground">{s.desc}</span></span>
              {!s.done && <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
