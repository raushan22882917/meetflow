import { createHmac, timingSafeEqual } from "crypto";
import { db } from "../db";
import { completeTask, snoozeTask } from "../tasks";
import { sendEmail } from "./email";
import type { Task } from "@prisma/client";

const norm = (p: string) => p.replace(/^whatsapp:/, "").replace(/[^\d+]/g, "");

export async function whatsappEnabled(workspaceId: string) {
  return !!(await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider: "whatsapp" } } }));
}

/** Twilio WhatsApp. Uses a quick-reply Content template when TWILIO_WA_TEMPLATE_SID is set, else a free-form body (24h session). */
export async function sendWhatsApp(to: string, body: string, vars?: Record<string, string>) {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) throw new Error("Twilio is not configured");
  const form = new URLSearchParams({ To: `whatsapp:${norm(to)}`, From: process.env.TWILIO_WHATSAPP_FROM ?? "whatsapp:+14155238886" });
  if (process.env.TWILIO_WA_TEMPLATE_SID && vars) {
    form.set("ContentSid", process.env.TWILIO_WA_TEMPLATE_SID);
    form.set("ContentVariables", JSON.stringify(vars));
  } else form.set("Body", body);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export async function whatsappTask(task: Task, intro: string): Promise<boolean> {
  if (!task.ownerId || !(await whatsappEnabled(task.workspaceId))) return false;
  const user = await db.user.findUnique({ where: { id: task.ownerId } });
  if (!user?.phone) return false;
  const due = task.due ? task.due.toISOString().slice(0, 10) : "no deadline";
  await sendWhatsApp(user.phone, `${intro}\n*${task.title}*\nDue: ${due}\n\nReply: 1 = Done · 2 = Snooze 24h · 3 = Need help`, { "1": task.title, "2": due });
  await db.auditLog.create({ data: { workspaceId: task.workspaceId, actorId: user.id, action: "wa.sent", entity: "task", entityId: task.id, meta: { phone: norm(user.phone) } } });
  return true;
}

export type WaReply = "done" | "snooze" | "help" | null;
export function parseReply(text: string, buttonText?: string): WaReply {
  const t = `${buttonText ?? ""} ${text}`.trim().toLowerCase();
  if (/^(1|done|✅)|\bdone\b|ho gaya|हो गया/.test(t)) return "done";
  if (/^(2|snooze|😴)|\bsnooze\b|\blater\b|baad me/.test(t)) return "snooze";
  if (/^(3|help|🆘)|\bhelp\b|\bneed help\b|madad/.test(t)) return "help";
  return null;
}

/** Apply a reply to the task this phone was last asked about. Returns a confirmation message. */
export async function handleInbound(from: string, text: string, buttonText?: string): Promise<string> {
  const phone = norm(from);
  const reply = parseReply(text, buttonText);
  if (!reply) return "Reply 1 = Done, 2 = Snooze 24h, 3 = Need help.";
  const last = await db.auditLog.findFirst({ where: { action: "wa.sent", meta: { path: ["phone"], equals: phone } }, orderBy: { createdAt: "desc" } });
  const task = last?.entityId ? await db.task.findUnique({ where: { id: last.entityId }, include: { meeting: { include: { organizer: true } } } }) : null;
  if (!task) return "I couldn't find a recent task for this number.";
  if (reply === "done") { await completeTask(task.id, task.ownerId, "whatsapp"); return `✅ Marked done: ${task.title}`; }
  if (reply === "snooze") { await snoozeTask(task.id, 24, task.ownerId, "whatsapp"); return `😴 Snoozed 24h: ${task.title}`; }
  if (task.meeting?.organizer?.email) await sendEmail(task.meeting.organizer.email, `Help needed: ${task.title}`, `<p>${task.ownerName ?? "The owner"} asked for help on <b>${task.title}</b> via WhatsApp.</p>`);
  return `🆘 I've asked the organizer to help with: ${task.title}`;
}

/** Twilio signature: base64 HMAC-SHA1 of URL + sorted POST params concatenated. */
export function verifyTwilio(url: string, params: Record<string, string>, signature: string | null, token = process.env.TWILIO_AUTH_TOKEN ?? "") {
  if (!signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const exp = createHmac("sha1", token).update(data).digest("base64");
  return exp.length === signature.length && timingSafeEqual(Buffer.from(exp), Buffer.from(signature));
}
