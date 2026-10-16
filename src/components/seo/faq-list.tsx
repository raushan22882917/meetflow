/** Visible FAQ (native <details>, crawlable). Pair with faqLd() from the same data. */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-card/50">
      {items.map((f) => (
        <details key={f.q} className="group px-6 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
            <h3 className="pr-4 text-sm font-medium">{f.q}</h3>
            <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>+</span>
          </summary>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
