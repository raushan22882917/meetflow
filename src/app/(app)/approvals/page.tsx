import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { ShieldCheck as HeaderIcon } from "lucide-react";
import { listPendingApprovals } from "@/lib/gemini/approvals";
import { ApprovalList } from "./approval-list";

export default async function Approvals() {
  const ctx = await requireCtx("ADMIN");
  const pending = await listPendingApprovals(ctx.workspace.id);
  const rows = pending.map((a) => ({
    id: a.id, summary: a.summary, reasons: a.reasons, requester: a.requesterEmail ?? "a teammate",
    at: a.createdAt.toISOString(), own: a.requesterId === ctx.user.id,
  }));
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Workspace" title="Voice approvals" sub="Requests made by voice that break the meeting policy. A second person has to decide each one." />
      {rows.length === 0 ? <Card className="p-6 text-sm text-muted-foreground">Nothing waiting for approval.</Card> : <ApprovalList rows={rows} />}
    </>
  );
}
