import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { PageHeader } from "@/components/page-header";
import { workspaceMembers } from "@/components/members";
import { ReviewList } from "./review-list";
import { ClipboardCheck as HeaderIcon } from "lucide-react";

export default async function Review() {
  const ctx = await requireCtx();
  const [tasks, members] = await Promise.all([
    db.task.findMany({ where: { workspaceId: ctx.workspace.id, status: "PENDING_REVIEW" }, include: { meeting: true }, orderBy: [{ needsReview: "desc" }, { createdAt: "desc" }] }),
    workspaceMembers(ctx.workspace.id),
  ]);
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Tasks" title="Review tasks" sub="Approve, edit, reassign or delete. Approved tasks sync to your project tool and owners get notified." />
      <ReviewList
        canEdit={hasRole(ctx.role, "MEMBER")}
        members={members.map((m) => ({ id: m.id, name: m.name }))}
        initial={tasks.map((t) => ({
          id: t.id, title: t.title, ownerId: t.ownerId, ownerName: t.ownerName, due: t.due?.toISOString() ?? null, priority: t.priority,
          confidence: t.confidence, needsReview: t.needsReview, sourceQuote: t.sourceQuote, timestamp: t.timestamp, meetingId: t.meetingId,
          meetingTitle: t.meeting?.title ?? "No meeting",
        }))}
      />
    </>
  );
}
