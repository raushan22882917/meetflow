import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";

export default async function Decisions({ searchParams }: { searchParams: { q?: string } }) {
  const ctx = await requireCtx();
  const q = searchParams.q?.trim();
  const rows = await db.decision.findMany({
    where: { workspaceId: ctx.workspace.id, ...(q ? { OR: [{ text: { contains: q, mode: "insensitive" } }, { decidedBy: { contains: q, mode: "insensitive" } }] } : {}) },
    include: { meeting: { select: { id: true, title: true, startedAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <>
      <PageHeader title="Decision log" sub="Every decision made across meetings." />
      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Search decisions…" className="h-9 w-72 rounded-md border border-border px-3 text-sm" /></form>
      <Card className="divide-y divide-border">
        {rows.map((d) => (
          <div key={d.id} className="p-4 text-sm">
            <p className="font-medium">{d.text}</p>
            <p className="text-xs text-muted-foreground">{d.decidedBy && `${d.decidedBy} · `}<Link className="text-brand hover:underline" href={`/meetings/${d.meeting.id}`}>{d.meeting.title}</Link> · {d.meeting.startedAt.toLocaleDateString()}</p>
          </div>
        ))}
        {!rows.length && <p className="p-8 text-center text-sm text-muted-foreground">No decisions found.</p>}
      </Card>
    </>
  );
}
