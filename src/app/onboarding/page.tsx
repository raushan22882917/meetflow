import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCtx } from "@/lib/session";
import { Wizard } from "./wizard";

export default async function Onboarding() {
  if (!(await getServerSession(authOptions))) redirect("/login");
  const ctx = await getCtx();
  return <Wizard hasWorkspace={!!ctx} workspaceName={ctx?.workspace.name} />;
}
