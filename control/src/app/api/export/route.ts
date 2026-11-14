import { currentAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { listRows, mustTable } from "@/lib/db";
import { toText } from "@/lib/format";

export const dynamic = "force-dynamic";

/** CSV export of a table (up to 10,000 rows, protected fields left out). */
export async function GET(req: Request) {
  const admin = currentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  const u = new URL(req.url);
  try {
    const { p, t } = await mustTable(u.searchParams.get("product") ?? "", u.searchParams.get("table") ?? "");
    const cols = t.columns.filter((c) => !c.sensitive);
    const lines = [cols.map((c) => c.name)];
    for (let page = 1; page <= 50; page++) {
      const r = await listRows(p, t, { page, size: 200, search: u.searchParams.get("q") ?? undefined, dir: "asc", sort: t.pk[0] });
      for (const row of r.rows) lines.push(cols.map((c) => { const v = row[c.name]; return typeof v === "object" && v !== null && !Array.isArray(v) && !Buffer.isBuffer(v) ? JSON.stringify(v) : toText(v); }));
      if (page * 200 >= r.total) break;
    }
    const esc = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    await audit({ admin, product: p.id, table: t.key, action: "export", ok: true });
    return new Response(lines.map((l) => l.map((x) => esc(String(x))).join(",")).join("\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${p.id}-${t.name}.csv"`, "cache-control": "no-store" },
    });
  } catch (e) {
    return new Response((e as Error).message, { status: 400 });
  }
}
