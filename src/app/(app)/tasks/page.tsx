import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ListTodo as HeaderIcon } from "lucide-react";
import { TasksDatabasePage } from "./load";

export const dynamic = "force-dynamic";

export default async function Tasks(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const searchParams = await props.searchParams;
  const ctx = await requireCtx();
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Tasks" title="Tasks" sub="Everything that was promised, in one place. Table, board, calendar and timeline views of the same tasks." />
      <TasksDatabasePage ctx={ctx} sp={searchParams} />
    </>
  );
}
