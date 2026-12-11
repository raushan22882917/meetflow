import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { TasksDatabasePage } from "../load";

export const dynamic = "force-dynamic";

/** A task as a full page (shareable link). Closing it goes back to the task database. */
export default async function TaskFullPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const ctx = await requireCtx();
  const t = await db.task.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true, status: true } });
  if (!t) notFound();
  if (t.status === "PENDING_REVIEW" || t.status === "REJECTED") redirect("/review");
  return <TasksDatabasePage ctx={ctx} sp={searchParams} openId={t.id} full />;
}
