import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock, Table2 } from "lucide-react";
import { colorOf, productById, products } from "@/lib/products";
import { dailySeries, peopleTable, periodCounts, ping, tables, weeklySeries } from "@/lib/db";
import { BarChart, Delta, Kpi, Sparkline } from "@/components/charts";
import { num, tableParam } from "@/lib/format";

export default async function ProductPage(
  props: { params: Promise<{ product: string }>; searchParams: Promise<{ q?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const p = productById(params.product);
  if (!p) notFound();
  const color = colorOf(p, products().indexOf(p));
  const health = await ping(p);
  if (!health.ok) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-semibold">{p.name}</h1>
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">Can&apos;t reach this product&apos;s database: {health.error}</p>
      </div>
    );
  }
  const ts = await tables(p, true);
  const people = peopleTable(ts);
  const timed = ts.filter((t) => t.createdCol);
  const [p7, p30, series, growth] = await Promise.all([
    people ? periodCounts(p, people, 7) : null,
    people ? periodCounts(p, people, 30) : null,
    people ? dailySeries(p, people, 90) : [],
    Promise.all(timed.map(async (t) => ({ t, c: await periodCounts(p, t, 30), w: await weeklySeries(p, t, 12) }))),
  ]);
  growth.sort((a, b) => (b.c?.cur ?? 0) - (a.c?.cur ?? 0));
  const q = searchParams.q?.toLowerCase().trim();
  const shown = q ? ts.filter((t) => t.key.toLowerCase().includes(q)) : ts;
  const activeTables = growth.filter((g) => (g.c?.cur ?? 0) > 0).length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: color }} />Product</p>
          <h1 className="mt-1 text-2xl font-semibold">{p.name}</h1>
          <p className="mt-1 text-sm text-neutral-400">PostgreSQL {health.version} · {health.ms} ms · {ts.length} tables{p.readOnly ? " · view only" : ""}</p>
        </div>
        {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="btn">Open site</a>}
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={people ? "Users" : "Rows (estimate)"} value={num(people ? p30?.total ?? 0 : ts.reduce((s, t) => s + t.estRows, 0))} sub={people ? <>From <span className="mono">{people.key}</span></> : "No users table found"} />
        <Kpi label="New users, 7 days" value={p7 ? num(p7.cur) : "—"}>{p7 && <p className="mt-1"><Delta change={p7.change} /> <span className="text-xs text-neutral-500">vs prior 7 days</span></p>}</Kpi>
        <Kpi label="New users, 30 days" value={p30 ? num(p30.cur) : "—"}>{p30 && <p className="mt-1"><Delta change={p30.change} /> <span className="text-xs text-neutral-500">vs prior 30 days</span></p>}</Kpi>
        <Kpi label="Active tables, 30 days" value={`${activeTables} / ${timed.length}`} sub="Tables that got new rows" />
      </section>

      {people && (
        <section className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">New users per day, last 90 days</h2><span className="text-xs text-neutral-500">{num(series.reduce((s, d) => s + d.n, 0))} in 90 days</span></div>
          <div className="mt-4"><BarChart data={series} height={170} color={color} label="New users per day" /></div>
        </section>
      )}

      {growth.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-white/[0.06] px-5 py-3"><h2 className="font-semibold">Growth by table</h2><p className="text-xs text-neutral-500">New rows in the last 30 days vs the 30 days before, and the last 12 weeks.</p></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-500"><tr><th className="px-5 py-2 font-medium">Table</th><th className="px-3 py-2 text-right font-medium">Total</th><th className="px-3 py-2 text-right font-medium">Last 30 days</th><th className="px-3 py-2 text-right font-medium">Change</th><th className="px-5 py-2 font-medium">12 weeks</th></tr></thead>
              <tbody>
                {growth.map(({ t, c, w }) => (
                  <tr key={t.key} className="border-t border-white/[0.05] hover:bg-white/[0.02]">
                    <td className="px-5 py-2"><Link href={`/p/${p.id}/t/${tableParam(t)}`} className="mono hover:underline">{t.schema === "public" ? t.name : t.key}</Link></td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(c?.total ?? 0)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(c?.cur ?? 0)}</td>
                    <td className="px-3 py-2 text-right">{c ? <Delta change={c.change} /> : "—"}</td>
                    <td className="px-5 py-2"><Sparkline values={w} color={color} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">All tables <span className="text-neutral-500">({ts.length})</span></h2>
          <form><input name="q" defaultValue={searchParams.q} placeholder="Filter tables…" className="input w-56" /></form>
        </div>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((t) => (
            <li key={t.key}>
              <Link href={`/p/${p.id}/t/${tableParam(t)}`} className="card flex h-full flex-col p-4 transition-colors hover:border-white/20">
                <span className="flex items-center gap-2"><Table2 className="h-4 w-4 text-neutral-500" /><span className="mono truncate text-sm">{t.schema === "public" ? t.name : t.key}</span></span>
                <span className="mt-2 text-xs text-neutral-500">~{num(t.estRows)} rows · {t.columns.length} columns</span>
                <span className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                  {!t.pk.length && <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-300">no primary key: view only</span>}
                  {t.columns.some((c) => c.sensitive) && <span className="inline-flex items-center gap-1 rounded bg-white/[0.05] px-1.5 py-0.5 text-neutral-400"><Lock className="h-2.5 w-2.5" />{t.columns.filter((c) => c.sensitive).length} hidden</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
