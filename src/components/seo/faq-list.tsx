import { Plus } from "lucide-react";

/** Visible FAQ (native <details>, crawlable). Pair with faqLd() from the same data. */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="space-y-2.5">
      {items.map((f) => (
        <details key={f.q} className="group rounded-2xl border border-border bg-card/50 px-5 py-4 transition-colors open:bg-card hover:border-white/15 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
            <h3 className="text-[15px] font-medium">{f.q}</h3>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-transform duration-200 group-open:rotate-45 group-open:text-foreground" aria-hidden><Plus className="h-3.5 w-3.5" /></span>
          </summary>
          <p className="mt-3 pr-10 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
