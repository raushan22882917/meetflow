import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Key, Lock, Plus } from "lucide-react";
import { productById } from "@/lib/products";
import { listRows, table } from "@/lib/db";
import { cell, encodePk, num } from "@/lib/format";

type SP = { page?: string; size?: string; sort?: string; dir?: string; q?: string; ok?: string; err?: string };

export default async function TablePage(
  props: { params: Promise<{ product: string; table: string }>; searchParams: Promise<SP> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const p = productById(params.product);
  if (!p) notFound();
  const key = decodeURIComponent(params.table);
  const t = await table(p, key).catch(() => null);
  if (!t) notFound();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const size = Number(searchParams.size) || 50;
  const res = await listRows(p, t, { page, size, sort: searchParams.sort, dir: searchParams.dir === "asc" ? "asc" : "desc", search: searchParams.q }).catch((e: Error) => ({ error: e.message }));
  const href = (o: Partial<SP>) => {
    const sp = new URLSearchParams();
    const m = { page: String(page), size: String(size), sort: searchParams.sort, dir: searchParams.dir, q: searchParams.q, ...o };
    for (const [k, v] of Object.entries(m)) if (v) sp.set(k, v);
    return `?${sp}`;
  };
  const editable = !!t.pk.length && !p.readOnly;
  const base = `/p/${p.id}/t/${encodeURIComponent(t.key)}`;

  return (
    <div className="space-y-5 p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <nav className="label"><Link href={`/p/${p.id}`} className="hover:text-white">{p.name}</Link> / tables</nav>
          <h1 className="mono mt-1 truncate text-xl font-semibold">{t.schema === "public" ? t.name : t.key}</h1>
          <p className="mt-1 text-sm text-neutral-400">{"error" in res ? "—" : `${num(res.total)} rows`} · {t.columns.length} columns · key: {t.pk.length ? <span className="mono">{t.pk.join(", ")}</span> : <span className="text-amber-300">none (view only)</span>}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export?product=${p.id}&table=${encodeURIComponent(t.key)}${searchParams.q ? `&q=${encodeURIComponent(searchParams.q)}` : ""}`} className="btn"><Download className="h-4 w-4" />Export CSV</a>
          {editable && <Link href={`${base}/row`} className="btn-primary"><Plus className="h-4 w-4" />New row</Link>}
        </div>
      </header>

      {searchParams.ok && <p role="status" className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">{searchParams.ok}</p>}
      {searchParams.err && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">{searchParams.err}</p>}

      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={searchParams.q} placeholder="Search every column…" className="input max-w-sm" />
        {searchParams.sort && <input type="hidden" name="sort" value={searchParams.sort} />}
        {searchParams.dir && <input type="hidden" name="dir" value={searchParams.dir} />}
        <select name="size" defaultValue={String(size)} className="input w-auto">{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} per page</option>)}</select>
        <button className="btn">Apply</button>
        {searchParams.q && <Link href={href({ q: undefined, page: "1" })} className="text-sm text-neutral-400 hover:text-white">Clear</Link>}
      </form>

      {"error" in res ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{res.error}</p>
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#16161a] text-left text-xs text-neutral-400">
                <tr>
                  {t.columns.map((c) => {
                    const active = res.sortCol === c.name;
                    return (
                      <th key={c.name} scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">
                        {c.sensitive ? <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" />{c.name}</span> : (
                          <Link href={href({ sort: c.name, dir: active && res.dir === "desc" ? "asc" : "desc", page: "1" })} className="inline-flex items-center gap-1 hover:text-white">
                            {c.isPk && <Key className="h-3 w-3 text-amber-300" />}{c.name}{active && (res.dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                          </Link>
                        )}
                        <span className="block font-normal text-[10px] text-neutral-600">{c.type}</span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {res.rows.map((r, i) => {
                  const rowHref = t.pk.length ? `${base}/row?pk=${encodePk(t, r)}` : null;
                  return (
                    <tr key={i} className="border-t border-white/[0.05] hover:bg-white/[0.03]">
                      {t.columns.map((c, j) => {
                        const v = cell(r[c.name], c);
                        const inner = <span className={`mono block max-w-[22rem] truncate text-xs ${v.muted ? "text-neutral-600" : ""}`} title={v.title}>{v.text}</span>;
                        return <td key={c.name} className="whitespace-nowrap px-3 py-2">{rowHref && j === 0 ? <Link href={rowHref} className="text-sky-300 hover:underline">{inner}</Link> : inner}</td>;
                      })}
                    </tr>
                  );
                })}
                {!res.rows.length && <tr><td colSpan={t.columns.length} className="px-3 py-10 text-center text-neutral-500">No rows{searchParams.q ? " match your search" : ""}.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm text-neutral-400">
            <span>{res.total ? `${num((page - 1) * res.size + 1)}–${num(Math.min(page * res.size, res.total))} of ${num(res.total)}` : "0 rows"}</span>
            <div className="flex gap-2">
              {page > 1 ? <Link href={href({ page: String(page - 1) })} className="btn"><ChevronLeft className="h-4 w-4" />Previous</Link> : <span className="btn opacity-40"><ChevronLeft className="h-4 w-4" />Previous</span>}
              {page * res.size < res.total ? <Link href={href({ page: String(page + 1) })} className="btn">Next<ChevronRight className="h-4 w-4" /></Link> : <span className="btn opacity-40">Next<ChevronRight className="h-4 w-4" /></span>}
            </div>
          </div>
          {t.pk.length > 0 && <p className="text-xs text-neutral-500">Click a value in the first column to view, edit or delete that row.</p>}
        </>
      )}
    </div>
  );
}
