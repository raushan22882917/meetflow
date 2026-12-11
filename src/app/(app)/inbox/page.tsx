import Link from "next/link";
import { AtSign, Bell, Inbox as InboxIcon, UserCheck } from "lucide-react";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/app-ui";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { MarkRead } from "./mark-read";
import { Bell as HeaderIcon } from "lucide-react";

export default async function Inbox() {
  const ctx = await requireCtx();
  const tz = await viewerTz(ctx.user.timezone);
  const rows = await db.notification.findMany({ where: { userId: ctx.user.id, workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" }, take: 50 });
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <>
      <PageHeader icon={HeaderIcon} title="Inbox" sub="Mentions, assignments and other things for you.">{unread > 0 && <MarkRead />}</PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="overflow-hidden">
          <CardHeader><CardTitle>Notifications</CardTitle>{unread > 0 ? <Badge tone="blue">{unread} new</Badge> : <Badge tone="gray">All read</Badge>}</CardHeader>
          {rows.length ? (
            <ul className="divide-y divide-border">
              {rows.map((n) => {
                const Icon = n.type === "mention" ? AtSign : n.type === "assigned" ? UserCheck : Bell;
                const body = (
                  <div className={`flex items-start gap-3 px-5 py-3.5 text-sm ${n.readAt ? "" : "bg-sky-400/[0.03]"}`}>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border ${n.readAt ? "border-border text-muted-foreground" : "border-sky-400/30 bg-sky-400/10 text-sky-300"}`}><Icon className="h-3.5 w-3.5" aria-hidden /></span>
                    <div className="min-w-0 flex-1"><p className={n.readAt ? "text-muted-foreground" : "font-medium"}>{n.text}</p><p className="mt-0.5 text-xs text-muted-foreground">{fmtDateTime(n.createdAt, tz)}</p></div>
                    {!n.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-400" aria-label="unread" />}
                  </div>
                );
                return <li key={n.id}>{n.href ? <Link href={n.href} className="block transition-colors hover:bg-white/[0.03]">{body}</Link> : body}</li>;
              })}
            </ul>
          ) : <EmptyState icon={InboxIcon} title="You're all caught up" body="Mentions, task assignments and alerts for you show up here." />}
        </Card>
        <Card className="hidden xl:block">
          <CardHeader><CardTitle>What lands here</CardTitle></CardHeader>
          <ul className="space-y-3 p-5 text-sm text-muted-foreground">
            {([[AtSign, "When someone @mentions you in a comment"], [UserCheck, "Tasks assigned to you"], [Bell, "Automation alerts and billing notices"]] as const).map(([I, t]) => <li key={t} className="flex gap-2.5"><I className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t}</li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}
