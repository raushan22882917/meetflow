import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { hasRole } from "@/lib/rbac";
import { fmtDateTime, viewerTz } from "@/lib/tz";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BotToggle } from "./bot-toggle";

const tone = { SCHEDULED: "gray", RECORDING: "blue", PROCESSING: "amber", REVIEW: "violet", DONE: "green", FAILED: "red" } as const;

export default async function Meetings({ searchParams }: { searchParams: { q?: string } }) {
  const ctx = await requireCtx();
  const tz = viewerTz(ctx.user.timezone);
  const q = searchParams.q?.trim();
  const scheduled = await db.meeting.findMany({ where: { workspaceId: ctx.workspace.id, status: "SCHEDULED" }, orderBy: { scheduledAt: "asc" }, take: 20 });
  const meetings = await db.meeting.findMany({
    where: { workspaceId: ctx.workspace.id, status: { not: "SCHEDULED" }, ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { summary: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: { startedAt: "desc" },
    take: 100,
    include: { _count: { select: { tasks: true } } },
  });
  return (
    <>
      <PageHeader title="Meetings" sub="Transcripts, summaries and the tasks they produced.">
        {hasRole(ctx.role, "MEMBER") && <Button asChild><Link href="/calendar?add=schedule">Add meeting</Link></Button>}
      </PageHeader>
      {scheduled.length > 0 && (
        <Card className="mb-4">
          <div className="border-b border-border px-4 py-2 text-sm font-semibold">Upcoming — bot joins when the toggle is on</div>
          <div className="divide-y divide-border">
            {scheduled.map((m) => (
              <div key={m.id} className="flex items-center justify-between p-3 text-sm">
                <div><div className="font-medium">{m.title}</div><div className="text-xs text-muted-foreground">{m.scheduledAt && fmtDateTime(m.scheduledAt, tz)}{m.seriesKey && " · recurring"}</div></div>
                <BotToggle id={m.id} enabled={m.botEnabled} disabled={!hasRole(ctx.role, "MEMBER")} />
              </div>
            ))}
          </div>
        </Card>
      )}
      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Search meetings…" className="h-9 w-72 rounded-md border border-border px-3 text-sm" /></form>
      <Card className="divide-y divide-border">
        {meetings.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No meetings yet. Paste a transcript or upload a recording.</p>}
        {meetings.map((m) => (
          <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center justify-between p-4 hover:bg-muted/50">
            <div>
              <div className="font-medium">{m.title}</div>
              <div className="text-xs text-muted-foreground">{fmtDateTime(m.startedAt, tz)} · {m._count.tasks} tasks · {m.source.toLowerCase()}</div>
            </div>
            <Badge tone={tone[m.status]}>{m.status.toLowerCase()}</Badge>
          </Link>
        ))}
      </Card>
    </>
  );
}
