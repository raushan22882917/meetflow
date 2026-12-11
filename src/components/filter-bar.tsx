"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

export type FilterField =
  | { name: string; type: "search"; placeholder: string }
  | { name: string; type: "select"; label: string; options: { value: string; label: string }[] };

/** Filters that apply as you change them (no Filter button): selects at once, the search box after you stop typing. Keeps other URL params such as the task view. */
export function FilterBar({ fields, resetKeys }: { fields: FilterField[]; resetKeys?: string[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [text, setText] = useState<Record<string, string>>(() => Object.fromEntries(fields.filter((f) => f.type === "search").map((f) => [f.name, sp.get(f.name) ?? ""])));

  const names = fields.map((f) => f.name);
  const active = names.filter((n) => sp.get(n)).length;

  function apply(name: string, value: string) {
    const p = new URLSearchParams(sp.toString());
    if (value) p.set(name, value); else p.delete(name);
    p.delete("page"); // a new filter starts from the first page
    p.delete("filter"); // legacy ?filter=overdue is replaced by the Due filter
    start(() => router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false }));
  }
  function reset() {
    const p = new URLSearchParams(sp.toString());
    [...names, ...(resetKeys ?? []), "page", "filter"].forEach((k) => p.delete(k));
    setText(Object.fromEntries(Object.keys(text).map((k) => [k, ""])));
    start(() => router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false }));
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className={`mb-4 flex flex-wrap items-center gap-2 text-sm ${pending ? "opacity-70" : ""}`} role="search">
      {fields.map((f) =>
        f.type === "search" ? (
          <label key={f.name} className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              value={text[f.name] ?? ""} placeholder={f.placeholder} aria-label={f.placeholder}
              onChange={(e) => { const v = e.target.value; setText({ ...text, [f.name]: v }); clearTimeout(timer.current); timer.current = setTimeout(() => apply(f.name, v.trim()), 350); }}
              className="h-9 w-64 rounded-md border border-border bg-background pl-8 pr-3"
            />
          </label>
        ) : (
          <select key={f.name} aria-label={f.label} value={sp.get(f.name) ?? ""} onChange={(e) => apply(f.name, e.target.value)}
            className={`h-9 rounded-md border bg-background px-2 ${sp.get(f.name) ? "border-brand/60" : "border-border"}`}>
            <option value="">{f.label}</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ),
      )}
      {active > 0 && <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" />Clear {active} filter{active === 1 ? "" : "s"}</button>}
    </div>
  );
}
