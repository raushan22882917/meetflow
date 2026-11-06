import Link from "next/link";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { parseSettings } from "@/lib/settings";
import { PLANS } from "@/lib/plans";
import { PageHeader } from "@/components/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { FilesView } from "./files-view";
import { FileUp as HeaderIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function Files() {
  const ctx = await requireCtx("VIEWER");
  const limit = PLANS[ctx.workspace.plan].knowledgeDocs;
  const [docs, answers] = await Promise.all([
    db.knowledgeDoc.findMany({ where: { workspaceId: ctx.workspace.id }, select: { id: true, name: true, kind: true, sizeBytes: true, chars: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
    db.auditLog.count({ where: { workspaceId: ctx.workspace.id, action: "bot.answered" } }),
  ]);
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Knowledge" title="Shared files" sub="Give the bot your decks, PDFs and documents. When someone asks a question in the meeting chat, it answers from these files so you don't have to stop and type." />
      {!limit ? (
        <Card><CardBody>Sharing files with the bot is part of the Pro plan. <Link className="text-brand hover:underline" href="/billing">Upgrade</Link></CardBody></Card>
      ) : (
        <FilesView
          initial={docs.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() }))}
          limit={limit === Infinity ? null : limit}
          answerOn={parseSettings(ctx.workspace.settings).botAnswerChat}
          answers={answers}
          canEdit={["MEMBER", "ADMIN", "OWNER"].includes(ctx.role)}
          isAdmin={["ADMIN", "OWNER"].includes(ctx.role)}
        />
      )}
    </>
  );
}
