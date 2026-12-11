import { FilterBar } from "@/components/filter-bar";
import { pastRange } from "@/lib/filters";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { BookMarked as HeaderIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/app-ui";

export default async function Decisions(
  props: { searchParams: Promise<{ q?: string; meeting?: string; when?: string }> }
) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const q = searchParams.q?.trim();
  const range = pastRange(searchParams.when);
  const meetings = await db.meeting.findMany({ where: { workspaceId: ctx.workspace.id, decisions: { some: {} } }, select: { id: true, title: true }, orderBy: { startedAt: "desc" }, take: 50 });
  const rows = await db.decision.findMany({
    where: { workspaceId: ctx.workspace.id, ...(searchParams.meeting ? { meetingId: searchParams.meeting } : {}), ...(range ? { createdAt: range } : {}), ...(q ? { OR: [{ text: { contains: q, mode: "insensitive" } }, { decidedBy: { contains: q, mode: "insensitive" } }] } : {}) },
    include: { meeting: { select: { id: true, title: true, startedAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Tasks" title="Decision log" sub="Every decision made across meetings." />
      <FilterBar fields={[
        { name: "q", type: "search", placeholder: "Search decisions or who decided…" },
        { name: "meeting", type: "select", label: "All meetings", options: meetings.map((m) => ({ value: m.id, label: m.title })) },
        { name: "when", type: "select", label: "Any time", options: [{ value: "7d", label: "Last 7 days" }, { value: "30d", label: "Last 30 days" }, { value: "90d", label: "Last 90 days" }] },
      ]} />
      <Card className="divide-y divide-border">
        {rows.map((d) => (
          <div key={d.id} className="p-4 text-sm">
            <p className="font-medium">{d.text}</p>
            <p className="text-xs text-muted-foreground">{d.decidedBy && `${d.decidedBy} · `}<Link className="text-brand hover:underline" href={`/meetings/${d.meeting.id}`}>{d.meeting.title}</Link> · {d.meeting.startedAt.toLocaleDateString()}</p>
          </div>
        ))}
        {!rows.length && <EmptyState icon={HeaderIcon} title="No decisions found" body="Decisions the AI finds in your meetings are logged here with who made them and where." />}
      </Card>
    </>
  );
}
