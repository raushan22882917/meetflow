import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiCtx } from "@/lib/session";
import { handler } from "@/lib/api";
import { HttpError } from "@/lib/rbac";
import { loadSegments } from "@/lib/meetings";
import { FORMATS, clock, toMd, toSrt, toTxt, toVtt, type Format } from "@/lib/transcript-export";
import { PLANS } from "@/lib/plans";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const ctx = await apiCtx("VIEWER");
  const format = (new URL(req.url).searchParams.get("format") ?? "txt") as Format;
  if (!(format in FORMATS)) throw new HttpError(400, "format must be txt, md, srt, vtt, docx or json");
  if (!PLANS[ctx.workspace.plan].exports.includes(format)) throw new HttpError(402, `The ${PLANS[ctx.workspace.plan].name} plan can export plain text only. Upgrade to export ${format.toUpperCase()}.`);
  const m = await db.meeting.findFirst({ where: { id: params.id, workspaceId: ctx.workspace.id }, select: { id: true, title: true, startedAt: true, summary: true } });
  if (!m) throw new HttpError(404, "Not found");
  const segs = await loadSegments(m.id);
  if (!segs.length) throw new HttpError(409, "This meeting has no transcript yet");
  const date = m.startedAt.toISOString().slice(0, 10);
  const name = `${m.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "meeting"}-${date}.${format}`;
  let body: string | Buffer;
  if (format === "txt") body = toTxt(m.title, segs);
  else if (format === "md") body = toMd(m.title, date, segs);
  else if (format === "srt") body = toSrt(segs);
  else if (format === "vtt") body = toVtt(segs);
  else if (format === "json") body = JSON.stringify({ title: m.title, date, summary: m.summary, segments: segs }, null, 2);
  else {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import("docx");
    const doc = new Document({
      sections: [{
        children: [
          new Paragraph({ text: m.title, heading: HeadingLevel.TITLE }),
          new Paragraph({ children: [new TextRun({ text: date, italics: true })] }),
          ...segs.flatMap((s) => [
            new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: s.speaker, bold: true }), new TextRun({ text: `  ${clock(s.start)}`, color: "888888" })] }),
            new Paragraph({ text: s.text }),
          ]),
        ],
      }],
    });
    body = Buffer.from(await Packer.toBuffer(doc));
  }
  await audit(ctx.workspace.id, ctx.user.id, "transcript.exported", "meeting", m.id, { format });
  return new NextResponse(body as BodyInit, { headers: { "content-type": FORMATS[format], "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" } });
});
