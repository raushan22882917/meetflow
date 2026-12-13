import { rememberMeeting } from "./knowledge";
import { db } from "./db";
import { loadSegments } from "./meetings";
import { createHash } from "crypto";
import { extractFromTranscript, normalizeTasks, parseExtraction } from "./ai/extract";
import { geminiModel, recordGeminiUsage } from "./ai/gemini";
import { parseSettings } from "./settings";
import { dispatch } from "./jobs";
import { audit } from "./audit";
import { runAutomations } from "./automations";

/** Transcript → structured extraction → decisions + tasks (pending review or auto-approved). Idempotent per meeting. */
export async function processMeeting(meetingId: string) {
  const meeting = await db.meeting.findUnique({ where: { id: meetingId }, include: { workspace: true } });
  if (!meeting) return;
  try {
    const segments = await loadSegments(meetingId);
    const memberships = await db.membership.findMany({ where: { workspaceId: meeting.workspaceId }, include: { user: true } });
    const members = memberships.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email }));
    // Same transcript + model + roster → reuse the stored extraction (re-runs cost zero tokens).
    const hash = createHash("sha256").update(JSON.stringify([segments.map((s) => [s.speaker, s.text]), geminiModel() + "|" + meeting.type + "|v3", members.map((m) => m.email).sort()])).digest("hex");
    let extraction;
    let tokens = 0;
    if (meeting.transcriptHash === hash && meeting.extractionJson) extraction = parseExtraction(meeting.extractionJson);
    else {
      ({ extraction, tokens } = await extractFromTranscript({ template: meeting.type, meetingTitle: meeting.title, meetingDate: meeting.startedAt, members, segments }));
      if (tokens > 0) await recordGeminiUsage({ workspaceId: meeting.workspaceId, meetingId, kind: "extract", outputTokens: tokens });
    }
    const tasks = normalizeTasks(extraction, meeting.startedAt, members);
    const settings = parseSettings(meeting.workspace.settings);

    const approvedIds: string[] = [];
    await db.$transaction(async (tx) => {
      await tx.task.deleteMany({ where: { meetingId, status: "PENDING_REVIEW" } });
      await tx.decision.deleteMany({ where: { meetingId, OR: [{ decidedBy: null }, { decidedBy: { not: "Noted aloud by Mishka" } }] } }); // keep decisions people had Mishka note aloud
      await tx.meeting.update({
        where: { id: meetingId },
        data: { summary: extraction.summary, executiveSummary: extraction.executive_summary || null, keyPoints: extraction.key_points, openQuestions: extraction.open_questions, risks: extraction.risks_or_blockers, chapters: extraction.chapters as never, error: null, transcriptHash: hash, extractionJson: extraction as never, ...(tokens ? { aiTokens: tokens } : {}) },
      });
      if (extraction.decisions.length)
        await tx.decision.createMany({
          data: extraction.decisions.map((d) => ({
            workspaceId: meeting.workspaceId,
            meetingId,
            text: d.text,
            decidedBy: d.decided_by ?? null,
            timestamp: d.timestamp ?? null,
          })),
        });
      for (const t of tasks) {
        const auto = settings.autoApprove && !t.needsReview && t.confidence >= settings.autoApproveMinConfidence;
        const row = await tx.task.create({
          data: { ...t, workspaceId: meeting.workspaceId, meetingId, status: auto ? "TODO" : "PENDING_REVIEW" },
        });
        if (auto) approvedIds.push(row.id);
      }
      await tx.meeting.update({ where: { id: meetingId }, data: { status: tasks.length && approvedIds.length < tasks.length ? "REVIEW" : "DONE" } });
    });
    for (const taskId of approvedIds) await dispatch("task/approved", { taskId });
    await dispatch("meeting/summary", { meetingId });
    await dispatch("webhook/emit", { workspaceId: meeting.workspaceId, event: "meeting.processed", meetingId });
    for (const taskId of approvedIds) await dispatch("webhook/emit", { workspaceId: meeting.workspaceId, event: "task.created", taskId });
    await audit(meeting.workspaceId, null, "meeting.processed", "meeting", meetingId, { tasks: tasks.length });
    await rememberMeeting(meetingId).catch((e) => console.warn("[knowledge] could not save meeting notes:", (e as Error).message));
    await runAutomations(meeting.workspaceId, "meeting.processed", { meetingId }).catch((e) => console.warn("[automations]", e.message));
  } catch (e) {
    await db.meeting.update({ where: { id: meetingId }, data: { status: "FAILED", error: String((e as Error).message).slice(0, 500) } });
    throw e;
  }
}
