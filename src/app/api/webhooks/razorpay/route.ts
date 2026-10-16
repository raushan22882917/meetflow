import { applyPlan, verifyRazorpay, workspaceIdBySubscription } from "@/lib/billing";
import type { Plan } from "@prisma/client";

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyRazorpay(raw, req.headers.get("x-razorpay-signature"))) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(raw);
  const sub = ev.payload?.subscription?.entity;
  if (!sub) return Response.json({ ok: true });
  const ws: string | null = sub.notes?.workspaceId ?? (await workspaceIdBySubscription(sub.id));
  if (!ws) return Response.json({ ok: true });
  const plan: Plan = sub.notes?.plan === "BUSINESS" ? "BUSINESS" : "PRO";
  const end = sub.current_end ? new Date(sub.current_end * 1000) : null;
  if (["subscription.activated", "subscription.charged", "subscription.resumed", "subscription.updated"].includes(ev.event))
    await applyPlan(ws, plan, { provider: "razorpay", subscriptionId: sub.id, status: "active", seats: sub.quantity ?? 1, currentPeriodEnd: end });
  else if (["subscription.cancelled", "subscription.completed", "subscription.halted", "subscription.paused"].includes(ev.event))
    await applyPlan(ws, "FREE", { provider: "razorpay", subscriptionId: sub.id, status: ev.event.split(".")[1] });
  return Response.json({ ok: true });
}
