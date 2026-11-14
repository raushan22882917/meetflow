import { z } from "zod";

export const extractionSchema = z.object({
  executive_summary: z.string().nullable().optional().transform((x) => x ?? ""),
  key_points: z.array(z.string()).default([]),
  summary: z.union([z.string(), z.array(z.string())]).transform((s) => (Array.isArray(s) ? s.map((x) => `• ${x}`).join("\n") : s)),
  decisions: z
    .array(z.object({ text: z.string().min(1), decided_by: z.string().nullable().optional(), timestamp: z.number().nullable().optional() }))
    .default([]),
  action_items: z
    .array(
      z.object({
        title: z.string().min(1).max(300),
        description: z.string().nullable().optional(),
        owner_name: z.string().nullable().optional(),
        owner_email: z.string().nullable().optional(),
        due_date: z.string().nullable().optional(),
        priority: z.enum(["low", "medium", "high"]).catch("medium"),
        confidence: z.number().catch(0.5).transform((n) => Math.min(1, Math.max(0, n))),
        source_quote: z.string().nullable().optional(),
        timestamp: z.number().nullable().optional(),
      }),
    )
    .default([]),
  open_questions: z.array(z.string()).default([]),
  risks_or_blockers: z.array(z.string()).default([]),
  chapters: z.array(z.object({ title: z.string().min(1).max(120), start: z.number().catch(0) })).catch([]).default([]),
});

export type Extraction = z.infer<typeof extractionSchema>;

const nullableStr = { type: ["string", "null"] };
const nullableNum = { type: ["number", "null"] };

/** JSON Schema for OpenAI structured outputs (strict mode: every property required, no extras). */
export const extractionJsonSchema = {
  name: "meeting_extraction",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["executive_summary", "summary", "key_points", "decisions", "action_items", "open_questions", "risks_or_blockers", "chapters"],
    properties: {
      executive_summary: { type: "string", description: "One or two plain sentences: what the meeting was about and its outcome" },
      summary: { type: "string", description: "At most 5 bullet points, one per line" },
      key_points: { type: "array", items: { type: "string" }, description: "3 to 6 key discussion points, one short line each" },
      decisions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["text", "decided_by", "timestamp"],
          properties: { text: { type: "string" }, decided_by: nullableStr, timestamp: nullableNum },
        },
      },
      action_items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "description", "owner_name", "owner_email", "due_date", "priority", "confidence", "source_quote", "timestamp"],
          properties: {
            title: { type: "string" },
            description: nullableStr,
            owner_name: nullableStr,
            owner_email: nullableStr,
            due_date: { type: ["string", "null"], description: "ISO 8601 date (YYYY-MM-DD) or null if unclear" },
            priority: { type: "string", enum: ["low", "medium", "high"] },
            confidence: { type: "number" },
            source_quote: nullableStr,
            timestamp: nullableNum,
          },
        },
      },
      open_questions: { type: "array", items: { type: "string" } },
      risks_or_blockers: { type: "array", items: { type: "string" } },
      chapters: {
        type: "array",
        description: "Topic sections in order: a short title and the start (seconds) of its first line",
        items: { type: "object", additionalProperties: false, required: ["title", "start"], properties: { title: { type: "string" }, start: { type: "number" } } },
      },
    },
  },
} as const;
