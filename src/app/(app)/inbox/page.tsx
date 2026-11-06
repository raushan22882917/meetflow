import Link from "next/link";
import { Bell } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { MarkRead } from "./mark-read";
import { Bell as HeaderIcon } from "lucide-react";

export default async function Inbox() {
  const ctx = await requireCtx();
  const tz = viewerTz(ctx.user.timezone);
  const rows = await db.notification.findMany({ where: { userId: ctx.user.id, workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 50 });
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <>
      <PageHeader icon={HeaderIcon} title="Inbox" sub="Mentions, assignments and other things for you.">{unread > 0 && <MarkRead />}</PageHeader>
      <Card className="max-w-3xl divide-y divide-border">
        {rows.map((n) => {
          const body = (
            <div className="flex items-start gap-3 p-3 text-sm">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-sky-400"}`} aria-label={n.readAt ? "read" : "unread"} />
              <div className="flex-1"><p className={n.readAt ? "text-muted-foreground" : ""}>{n.text}</p><p className="mt-0.5 text-xs text-muted-foreground">{fmtDateTime(n.createdAt, tz)}</p></div>
            </div>
          );
          return n.href ? <Link key={n.id} href={n.href} className="block hover:bg-muted/30">{body}</Link> : <div key={n.id}>{body}</div>;
        })}
        {!rows.length && <div className="flex flex-col items-center gap-2 p-10 text-sm text-muted-foreground"><Bell className="h-5 w-5" aria-hidden />Nothing yet. Mentions and assignments will show up here.</div>}
      </Card>
    </>
  );
}
