import { verifyRecall } from "@/lib/bot/recall";
import { dispatch } from "@/lib/jobs";
import { db } from "@/lib/db";

/** Recall.ai webhooks: bot.done / transcript.done → fetch + process transcript. Set URL to /api/webhooks/recall. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyRecall(raw, { id: req.headers.get("webhook-id") ?? req.headers.get("svix-id"), ts: req.headers.get("webhook-timestamp") ?? req.headers.get("svix-timestamp"), sig: req.headers.get("webhook-signature") ?? req.headers.get("svix-signature") }))
    return new Response("bad signature", { status: 401 });
  const ev = JSON.parse(raw);
  const botId: string | undefined = ev.data?.bot?.id ?? ev.data?.bot_id;
  if (!botId) return Response.json({ ok: true });
  if (ev.event === "bot.done" || ev.event === "transcript.done") await dispatch("bot/transcript", { botId });
  if (ev.event === "bot.joining_call" || ev.event === "bot.in_call_recording")
    await db.meeting.updateMany({ where: { botId, status: "SCHEDULED" }, data: { status: "RECORDING" } });
  return Response.json({ ok: true });
}
