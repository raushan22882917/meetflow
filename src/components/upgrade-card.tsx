import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Check, Lock } from "lucide-react";
import { ctaClass } from "./ui/button";

/** Locked-feature state: what the feature does, which plan has it, and the way to get it. */
export function UpgradeCard({ icon: Icon = Lock, title, plan, body, perks }: { icon?: LucideIcon; title: string; plan: string; body: string; perks: string[] }) {
  return (
    <div className="hero-frame max-w-3xl">
      <div className="hero-spotlight relative overflow-hidden rounded-[15px] bg-card p-6 sm:p-8">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(70%_80%_at_80%_0%,black,transparent)]" aria-hidden />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-border bg-background"><Icon className="h-5 w-5" aria-hidden /></span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium"><Lock className="h-3 w-3" aria-hidden />{plan} feature</span>
          </div>
          <h2 className="font-display mt-5 text-2xl sm:text-3xl">{title}</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{body}</p>
          <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
            {perks.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />{p}</li>)}
          </ul>
          <Link href="/billing" className={`${ctaClass("primary")} group mt-7 gap-1.5`}>See plans <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
        </div>
      </div>
    </div>
  );
}
