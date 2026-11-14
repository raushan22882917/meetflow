import { recentAudit } from "@/lib/audit";
import { productById } from "@/lib/products";

export default async function AuditPage() {
  const rows = await recentAudit(300);
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6 lg:p-8">
      <header>
        <p className="label">Security</p>
        <h1 className="mt-1 text-2xl font-semibold">Change log</h1>
        <p className="mt-1 text-sm text-neutral-400">Every create, edit, delete and export made through this panel, newest first.</p>
      </header>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-400"><tr><th className="px-4 py-2.5 font-medium">When (UTC)</th><th className="px-4 py-2.5 font-medium">Admin</th><th className="px-4 py-2.5 font-medium">Product</th><th className="px-4 py-2.5 font-medium">Action</th><th className="px-4 py-2.5 font-medium">Table / row</th><th className="px-4 py-2.5 font-medium">Result</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-white/[0.05] align-top">
                <td className="mono whitespace-nowrap px-4 py-2 text-xs">{r.at.replace("T", " ").slice(0, 19)}</td>
                <td className="px-4 py-2 text-xs">{r.admin}</td>
                <td className="px-4 py-2 text-xs">{productById(r.product)?.name ?? r.product}</td>
                <td className="px-4 py-2"><span className={`rounded px-1.5 py-0.5 text-[11px] ${r.action === "delete" ? "bg-red-500/10 text-red-300" : r.action === "insert" ? "bg-emerald-500/10 text-emerald-300" : "bg-white/[0.06] text-neutral-300"}`}>{r.action}</span></td>
                <td className="mono px-4 py-2 text-xs">{r.table}{r.pk && <span className="block text-neutral-500">{Object.entries(r.pk).map(([k, v]) => `${k}=${v}`).join(" ")}</span>}{r.changed?.length ? <span className="block text-neutral-500">changed: {r.changed.join(", ")}</span> : null}</td>
                <td className="px-4 py-2 text-xs">{r.ok ? <span className="text-emerald-300">ok</span> : <span className="text-red-300" title={r.error}>failed: {r.error?.slice(0, 80)}</span>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">No changes yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
