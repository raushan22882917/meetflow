import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { colorOf, products } from "@/lib/products";
import { dailySeries, peopleTable, periodCounts, ping, tables } from "@/lib/db";
import { BarChart, Delta, Kpi } from "@/components/charts";
import { num } from "@/lib/format";

export default async function Home() {
  const rows = await Promise.all(products().map(async (p, i) => {
    const color = colorOf(p, i);
    const health = await ping(p);
    if (!health.ok) return { p, color, health, ts: [], people: null, growth: null, series: [] };
    const ts = await tables(p);
    const people = peopleTable(ts);
    const [growth, series] = people ? await Promise.all([periodCounts(p, people, 30), dailySeries(p, people, 30)]) : [null, []];
    return { p, color, health, ts, people, growth, series };
  }));
  const totalPeople = rows.reduce((s, r) => s + (r.growth?.total ?? 0), 0);
  const new30 = rows.reduce((s, r) => s + (r.growth?.cur ?? 0), 0);
  const prev30 = rows.reduce((s, r) => s + (r.growth?.prev ?? 0), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6 lg:p-8">
      <header>
        <p className="label">Overview</p>
        <h1 className="mt-1 text-2xl font-semibold">All products</h1>
        <p className="mt-1 text-sm text-neutral-400">Health, users and growth across every product, from each product&apos;s own database.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Products" value={rows.length} sub={`${rows.filter((r) => r.health.ok).length} online`} />
        <Kpi label="Users (all products)" value={num(totalPeople)} sub="From each product's users table" />
        <Kpi label="New users, last 30 days" value={num(new30)}>{<p className="mt-1"><Delta change={prev30 ? (new30 - prev30) / prev30 : new30 ? 1 : 0} /> <span className="text-xs text-neutral-500">vs previous 30 days</span></p>}</Kpi>
        <Kpi label="Tables" value={num(rows.reduce((s, r) => s + r.ts.length, 0))} sub={`${num(rows.reduce((s, r) => s + r.ts.reduce((a, t) => a + t.estRows, 0), 0))} rows (estimate)`} />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {rows.map(({ p, color, health, ts, people, growth, series }) => (
          <article key={p.id} className="card flex flex-col p-5">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
              <h2 className="font-semibold">{p.name}</h2>
              <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] ${health.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>{health.ok ? `online · ${health.ms} ms` : "offline"}</span>
            </div>
            {health.ok ? (
              <>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="text-xs text-neutral-500">{people ? "Users" : "Tables"}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{num(people ? growth?.total ?? 0 : ts.length)}</dd></div>
                  <div><dt className="text-xs text-neutral-500">New, 30 days</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{growth ? num(growth.cur) : "—"}</dd></div>
                  <div><dt className="text-xs text-neutral-500">Growth</dt><dd className="mt-1">{growth ? <Delta change={growth.change} /> : "—"}</dd></div>
                </dl>
                <div className="mt-4 flex-1"><BarChart data={series} height={90} color={color} label={`${p.name} new users per day`} /></div>
                {people && <p className="mt-2 text-xs text-neutral-500">From <span className="mono">{people.key}</span></p>}
              </>
            ) : <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-xs text-red-300">{health.error}</p>}
            <Link href={`/p/${p.id}`} className="btn mt-4 self-start">Open {p.name} <ArrowRight className="h-3.5 w-3.5" /></Link>
          </article>
        ))}
        {!rows.length && <p className="card p-6 text-sm text-neutral-400">No products yet. Add them to the PRODUCTS environment variable (see README).</p>}
      </section>
    </div>
  );
}
