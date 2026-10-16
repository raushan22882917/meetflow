import { PrismaClient } from "@prisma/client";
import { createCipheriv, randomBytes } from "crypto";
import "dotenv/config";

const db = new PrismaClient();
const enc = (plain: string) => {
  const raw = process.env.ENCRYPTION_KEY!;
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
};
const day = (n: number) => new Date(Date.now() + n * 86400000);

async function main() {
  const ws = await db.workspace.upsert({ where: { slug: "acme-demo" }, update: {}, create: { name: "Acme Demo", slug: "acme-demo", plan: "PRO", subscription: { create: { plan: "PRO", seats: 4 } } } });
  const people = [
    ["demo@actionflow.dev", "Demo Admin", "ADMIN"], ["priya@acme.test", "Priya Sharma", "MEMBER"],
    ["rahul@acme.test", "Rahul Verma", "MEMBER"], ["anita@acme.test", "Anita Desai", "VIEWER"],
  ] as const;
  const users: Record<string, string> = {};
  for (const [email, name, role] of people) {
    const u = await db.user.upsert({ where: { email }, update: {}, create: { email, name, timezone: "Asia/Kolkata" } });
    users[name] = u.id;
    await db.membership.upsert({ where: { workspaceId_userId: { workspaceId: ws.id, userId: u.id } }, update: {}, create: { workspaceId: ws.id, userId: u.id, role } });
  }
  if (await db.meeting.count({ where: { workspaceId: ws.id } })) return console.log("Seed already applied.");

  const lines: [string, string][] = [
    ["Priya Sharma", "Launch is next Friday. I'll finalize the pricing page by Wednesday."],
    ["Rahul Verma", "I will send the revised API docs to the partners tomorrow."],
    ["Priya Sharma", "Rahul, please also check why the webhook retries are failing."],
    ["Rahul Verma", "Haan, main kal tak dekh lunga."],
    ["Anita Desai", "We decided to postpone the mobile release to next month."],
    ["Anita Desai", "Someone needs to talk to legal about the data retention wording."],
  ];
  const m = await db.meeting.create({
    data: { workspaceId: ws.id, organizerId: users["Priya Sharma"], title: "Weekly product sync", type: "sync", source: "TRANSCRIPT", status: "REVIEW", startedAt: day(-1), durationSec: 1800,
      summary: "• Launch planned for next Friday\n• Pricing page due Wednesday\n• Mobile release postponed to next month", openQuestions: ["Who owns the legal review?"], risks: ["Webhook retry failures could affect partners"] },
  });
  await db.transcript.create({ data: { meetingId: m.id, fullTextEnc: enc(lines.map((l) => l.join(": ")).join("\n")), segments: { create: lines.map(([s, t], idx) => ({ idx, speaker: s, textEnc: enc(t), start: idx * 20, end: idx * 20 + 18 })) } } });
  await db.decision.create({ data: { workspaceId: ws.id, meetingId: m.id, text: "Postpone the mobile release to next month", decidedBy: "Anita Desai", timestamp: 80 } });
  const tasks = [
    { title: "Finalize pricing page", owner: "Priya Sharma", due: day(2), priority: "HIGH", status: "TODO", quote: lines[0][1] },
    { title: "Send revised API docs to partners", owner: "Rahul Verma", due: day(0), priority: "MEDIUM", status: "TODO", quote: lines[1][1] },
    { title: "Investigate failing webhook retries", owner: "Rahul Verma", due: day(-2), priority: "HIGH", status: "IN_PROGRESS", quote: lines[2][1] },
    { title: "Talk to legal about data retention wording", owner: null, due: null, priority: "MEDIUM", status: "PENDING_REVIEW", quote: lines[5][1] },
    { title: "Draft launch announcement", owner: "Priya Sharma", due: day(-6), priority: "LOW", status: "DONE", quote: null },
  ] as const;
  for (const t of tasks)
    await db.task.create({ data: { workspaceId: ws.id, meetingId: m.id, title: t.title, ownerId: t.owner ? users[t.owner] : null, ownerName: t.owner, due: t.due, priority: t.priority, status: t.status, sourceQuote: t.quote, confidence: 0.9, needsReview: !t.owner || !t.due, completedAt: t.status === "DONE" ? day(-1) : null } });
  console.log("Seeded. Sign in with demo@actionflow.dev (ENABLE_DEMO_LOGIN=true).");
}
main().finally(() => db.$disconnect());
