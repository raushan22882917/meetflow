import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifySlackSignature, slackToken, slack, taskBlocks } from "@/lib/comms/slack";
import { completeTask, reassignTask, snoozeTask } from "@/lib/tasks";
import { notifyTaskOwner } from "@/lib/comms/notify";
import { sendEmail } from "@/lib/comms/email";

/** Slack interactive components (buttons + select menus). Set the Request URL to /api/slack/interactions. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySlackSignature(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature")))
    return new NextResponse("bad signature", { status: 401 });
  const payload = JSON.parse(new URLSearchParams(raw).get("payload") ?? "{}");
  const action = payload.actions?.[0];
  if (!action) return NextResponse.json({});

  // Map the Slack user to an Notemaker member via cached externalIds.slack (set when we DM'd them).
  const task = await db.task.findUnique({ where: { id: action.value ?? action.selected_option?.value?.split("|")[0] } });
  if (!task) return NextResponse.json({ text: "Task not found" });
  const actor = await db.membership.findFirst({
    where: { workspaceId: task.workspaceId, externalIds: { path: ["slack"], equals: payload.user?.id } },
  });
  const actorId = actor?.userId ?? null;
  const respond = (text: string, blocks?: unknown[]) =>
    fetch(payload.response_url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ replace_original: true, text, blocks }) });

  switch (action.action_id) {
    case "task_done":
      await completeTask(task.id, actorId, "slack");
      await respond(`✅ Marked done: ${task.title}`);
      break;
    case "task_snooze":
      await snoozeTask(task.id, 24, actorId, "slack");
      await respond(`😴 Snoozed 24h: ${task.title}`);
      break;
    case "task_help": {
      const meeting = task.meetingId ? await db.meeting.findUnique({ where: { id: task.meetingId }, include: { organizer: true } }) : null;
      if (meeting?.organizer?.email)
        await sendEmail(meeting.organizer.email, `Help needed: ${task.title}`, `<p>${task.ownerName ?? "The owner"} asked for help on <b>${task.title}</b>.</p>`);
      await respond(`🆘 Asked the organizer to help with: ${task.title}`, taskBlocks(task));
      break;
    }
    case "task_reassign": {
      const members = await db.membership.findMany({ where: { workspaceId: task.workspaceId }, include: { user: true }, take: 100 });
      await respond(`Reassign *${task.title}* to:`, [
        { type: "section", text: { type: "mrkdwn", text: `Reassign *${task.title}* to:` }, accessory: {
          type: "static_select", action_id: "task_reassign_to", placeholder: { type: "plain_text", text: "Pick teammate" },
          options: members.map((m) => ({ text: { type: "plain_text", text: m.user.name ?? m.user.email ?? "?" }, value: `${task.id}|${m.userId}` })),
        } },
      ]);
      break;
    }
    case "task_reassign_to": {
      const [, userId] = action.selected_option.value.split("|");
      const t = await reassignTask(task.id, userId, actorId, "slack");
      await respond(`👥 Reassigned: ${task.title}`);
      await notifyTaskOwner(t, "A task was reassigned to you");
      break;
    }
  }
  return NextResponse.json({});
}
