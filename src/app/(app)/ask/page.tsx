import { requireCtx } from "@/lib/session";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { AskChat } from "./ask-chat";
import { Sparkles as HeaderIcon } from "lucide-react";

export default async function AskPage(props: { searchParams: Promise<{ meeting?: string; q?: string }> }) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  const m = searchParams.meeting ? await db.meeting.findFirst({ where: { id: searchParams.meeting, workspaceId: ctx.workspace.id }, select: { id: true, title: true } }) : null;
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Knowledge" title="Ask" sub={m ? `Ask about “${m.title}”` : "Ask anything about your meetings. Answers cite the exact moment."} />
      <AskChat meetingId={m?.id} meetingTitle={m?.title} initialQuestion={searchParams.q} />
    </>
  );
}
