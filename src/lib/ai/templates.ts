/** Meeting types double as summary templates: each adds focus instructions to the extraction prompt. */
export const TEMPLATES = {
  general: { label: "General meeting", focus: "" },
  standup: { label: "Daily stand-up", focus: "Per person: done, doing next, blockers. Put blockers in risks_or_blockers." },
  planning: { label: "Planning / roadmap", focus: "Capture scope decisions, priorities, owners and dates; list dependencies under risks_or_blockers." },
  sales: { label: "Sales call", focus: "Capture the customer's needs, budget, timeline and decision-makers, objections raised, competitors mentioned, and agreed next steps with dates. Objections and competitor names go under key_points." },
  discovery: { label: "Customer discovery", focus: "Capture the customer's problems in their own words, current workarounds, feature requests, and follow-ups promised to them." },
  interview: { label: "Interview", focus: "Capture the candidate's strengths, concerns and notable answers as key_points, any follow-up actions, and the stated hiring recommendation if one was made. Do not invent a recommendation." },
  support: { label: "Customer support", focus: "Capture the customer's issue, steps tried, resolution or the next step, any complaint or escalation signal, and promised follow-ups with deadlines." },
  one_on_one: { label: "1:1", focus: "Capture feedback given, goals and commitments for each person, and anything the manager must follow up on." },
  retro: { label: "Retrospective", focus: "Capture what went well, what didn't, and the improvement actions agreed." },
} as const;

export type TemplateId = keyof typeof TEMPLATES;
export const templateFocus = (id: string | null | undefined) => (TEMPLATES[(id ?? "general") as TemplateId] ?? TEMPLATES.general).focus;
export const templateLabel = (id: string | null | undefined) => (TEMPLATES[(id ?? "general") as TemplateId] ?? { label: id ?? "General meeting" }).label;
