import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readAction } from "@/lib/comms/actions";
import { completeTask, snoozeTask } from "@/lib/tasks";
import { sendEmail } from "@/lib/comms/email";

const page = (body: string) =>
  new NextResponse(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:system-ui;max-width:420px;margin:15vh auto;padding:0 16px;text-align:center">${body}</body>`, { headers: { "content-type": "text/html; charset=utf-8" } });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const verbs = { done: "Mark as done", snooze: "Snooze for 24 hours", help: "Ask for help" };

export async function GET(_: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const a = readAction(params.token);
  const task = a && (await db.task.findUnique({ where: { id: a.t } }));
  if (!a || !task) return page("<h3>This link is invalid or has expired.</h3>");
  return page(`<h3>${esc(task.title)}</h3><form method="post"><button style="padding:10px 20px;font-size:16px;border-radius:8px;border:0;background:#5b4bdb;color:#fff;cursor:pointer">${verbs[a.a]}</button></form>`);
}

export async function POST(_: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const a = readAction(params.token);
  const task = a && (await db.task.findUnique({ where: { id: a.t }, include: { meeting: { include: { organizer: true } } } }));
  if (!a || !task) return page("<h3>This link is invalid or has expired.</h3>");
  if (a.a === "done") await completeTask(task.id, task.ownerId, "email");
  else if (a.a === "snooze") await snoozeTask(task.id, 24, task.ownerId, "email");
  else if (task.meeting?.organizer?.email) await sendEmail(task.meeting.organizer.email, `Help needed: ${task.title}`, `<p>${esc(task.ownerName ?? "The owner")} asked for help on <b>${esc(task.title)}</b>.</p>`);
  return page(`<h3>✅ Done — ${verbs[a.a].toLowerCase()}.</h3><p>${esc(task.title)}</p>`);
}
