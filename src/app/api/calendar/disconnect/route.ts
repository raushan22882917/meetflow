import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { audit } from "@/lib/audit";
import { disconnectMemberCalendar } from "@/lib/member-calendar";

/** Removes the stored calendar permission for the signed-in person. */
export const POST = handler(async () => {
  const ctx = await apiCtx("MEMBER");
  await disconnectMemberCalendar(ctx.workspace.id, ctx.user.id);
  await audit(ctx.workspace.id, ctx.user.id, "calendar.member_disconnected", "calendar", ctx.user.id);
  return { ok: true };
});
