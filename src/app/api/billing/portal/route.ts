import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { stripe } from "@/lib/billing";

export const POST = handler(async () => {
  const ctx = await apiCtx("ADMIN");
  const sub = await db.subscription.findUnique({ where: { workspaceId: ctx.workspace.id } });
  if (sub?.provider !== "stripe" || !sub.customerId) throw new HttpError(400, "No Stripe subscription to manage");
  const s = await stripe().billingPortal.sessions.create({ customer: sub.customerId, return_url: `${process.env.APP_URL}/billing` });
  return { url: s.url };
});
