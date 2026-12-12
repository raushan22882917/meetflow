import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { BookText } from "lucide-react";
import { EmptyState, StatCard } from "@/components/ui/app-ui";
import { describeLedger, type LedgerEntry } from "@/lib/gemini/ledger";

export const dynamic = "force-dynamic";

const STEP: Record<string, string> = {
  "ledger.entry": "Recorded", "gemini.undone": "Undone by voice", "meeting.scheduled": "Meeting scheduled", "meeting.cancelled": "Meeting cancelled",
  "gemini.undo": "Undo", "task.created_api": "Task created",
};

export default async function Ledger() {
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id, action: "ledger.entry", createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 200 });
  const entries = rows.map((r) => ({ id: r.id, at: r.createdAt, e: (r.meta as any)?.entry as LedgerEntry, voided: !!(r.meta as any)?.voided, conf: String((r.meta as any)?.confidence ?? "high") }));
  const live = entries.filter((x) => !x.voided);
  const total = live.reduce((a, x) => a + (x.e.amountInr ?? 0), 0);
  const day = new Date(Date.now() - 86_400_000);
  const timeline = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id, action: { in: Object.keys(STEP) }, createdAt: { gte: day } }, orderBy: { createdAt: "desc" }, take: 40 });
  const pending = await db.auditLog.count({ where: { workspaceId: ctx.workspace.id, action: "gemini.approval.requested", createdAt: { gte: since } } }).catch(() => 0);
  return (
    <>
      <PageHeader icon={BookText} title="Voice ledger" sub="Business records taken by voice: each one read back, confirmed and undoable." />
      <div className="mb-4 grid max-w-3xl gap-3 sm:grid-cols-3">
        <StatCard label="Entries (30 days)" value={live.length} />
        <StatCard label="Amount recorded" value={`₹${total.toLocaleString("en-IN")}`} />
        <StatCard label="Undone or voided" value={entries.length - live.length} hint={pending ? `${pending} sent for approval` : undefined} />
      </div>
      <Card className="mb-4 max-w-3xl divide-y divide-border">
        {entries.map((x) => (
          <div key={x.id} className="flex items-start justify-between gap-3 p-3 text-sm">
            <p className={x.voided ? "text-muted-foreground line-through" : ""}>
              {describeLedger(x.e)} {x.conf === "medium" && <span className="text-xs text-muted-foreground">(heard with medium confidence)</span>}
            </p>
            <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(x.at, tz)}</span>
          </div>
        ))}
        {!entries.length && <EmptyState icon={BookText} title="No entries yet" body="Open the voice assistant and say, for example: “Raju ko 40 boxes deliver kiye, 12000 rupaye.”" />}
      </Card>
      <h2 className="mb-2 text-sm font-medium">What the agent did in the last 24 hours</h2>
      <Card className="max-w-3xl divide-y divide-border">
        {timeline.map((r) => {
          const m = r.meta as any;
          const detail = r.action === "ledger.entry" && m?.entry ? describeLedger(m.entry) : m?.tool ?? "";
          return (
            <div key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
              <p><span className="font-medium">{STEP[r.action]}</span>{detail && <span className="text-muted-foreground"> · {detail}</span>}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(r.createdAt, tz)}</span>
            </div>
          );
        })}
        {!timeline.length && <p className="p-3 text-sm text-muted-foreground">Nothing yet.</p>}
      </Card>
    </>
  );
}
