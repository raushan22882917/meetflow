import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Activity as HeaderIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/app-ui";

const SAY: Record<string, string> = {
  "task.approved": "approved a task", "task.rejected": "rejected a task", "task.reassigned": "reassigned a task", "task.status": "changed a task's status", "task.edited": "edited a task", "task.created_api": "created a task", "task.pushed": "sent a task to a project tool",
  "meeting.processed": "finished processing a meeting", "meeting.updated": "updated a meeting", "meeting.notes_edited": "edited meeting notes", "meeting.recap_sent": "emailed a recap", "meeting.reprocessed": "re-ran extraction", "meeting.highlighted": "highlighted a moment",
  "transcript.edited": "edited a transcript", "transcript.exported": "exported a transcript", "comment.added": "commented", "bot.dispatched": "sent the bot to a meeting", "bot.completed": "bot finished recording", "bot.failed": "bot could not record",
  "integration.connected": "connected an integration", "integration.disconnected": "disconnected an integration", "integration.configured": "changed an integration", "ask.asked": "asked a question",
};
const SHOWN = Object.keys(SAY);

export default async function Activity() {
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const rows = await db.auditLog.findMany({ where: { workspaceId: ctx.workspace.id, action: { in: SHOWN } }, orderBy: { createdAt: "desc" }, take: 80 });
  const people = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId).filter(Boolean) as string[])] } }, select: { id: true, name: true, email: true } });
  const meetings = await db.meeting.findMany({ where: { id: { in: rows.filter((r) => r.entity === "meeting" && r.entityId).map((r) => r.entityId!) } }, select: { id: true, title: true } });
  return (
    <>
      <PageHeader icon={HeaderIcon} title="Activity" sub="What your team and the bot did recently." />
      <Card className="max-w-3xl divide-y divide-border">
        {rows.map((r) => {
          const who = r.actorId ? people.find((p) => p.id === r.actorId)?.name ?? people.find((p) => p.id === r.actorId)?.email ?? "Someone" : "Notemaker";
          const m = r.entity === "meeting" ? meetings.find((x) => x.id === r.entityId) : undefined;
          return (
            <div key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
              <p><span className="font-medium">{who}</span> {SAY[r.action]}{m && <> in <Link href={`/meetings/${m.id}`} className="underline underline-offset-4">{m.title}</Link></>}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(r.createdAt, tz)}</span>
            </div>
          );
        })}
        {!rows.length && <EmptyState icon={HeaderIcon} title="No activity yet" body="Meetings added, tasks approved and changes your team makes show up here as they happen." />}
      </Card>
    </>
  );
}
