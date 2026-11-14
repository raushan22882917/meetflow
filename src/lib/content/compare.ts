import { BRAND } from "../brand";

/**
 * Comparison pages. Competitor facts come only from each vendor's own public pages (linked in `sources`)
 * and were checked on CHECKED. Where a vendor doesn't document something we say "Not documented", never "No".
 * Re-check before changing any competitor fact: features and prices change often.
 */
export const CHECKED = "2026-11-14";

export type Row = { label: string; us: string; them: string };
export type Comparison = {
  slug: string; name: string; title: string; h1: string; description: string;
  tldr: string; intro: string;
  rows: Row[];
  chooseUs: string[]; chooseThem: string[];
  sources: [string, string][];
  faqs: { q: string; a: string }[];
};

const US = {
  platforms: "Bot joins Google Meet, Zoom and Microsoft Teams; paste a transcript or upload a recording. No desktop or mobile app.",
  hinglish: "English, Hindi and Hinglish (mixed in one sentence) on every plan, including Free.",
  actions: "Every action item gets an owner, a due date and the exact sentence it came from. Unclear owners or dates are flagged for review, never guessed.",
  review: "Yes: a review queue to approve tasks before they reach your task tool (or auto-approve above a confidence level).",
  tools: "Jira, Asana, Trello, Notion, ClickUp and Google Sheets.",
  sync: "Two-way for status: completing a task in the tool completes it in Notemaker and stops its reminders.",
  reminders: "Owners get reminders before and on the due date and when overdue, on Slack, Microsoft Teams, WhatsApp or email; the organizer is alerted when a task is 48 hours late.",
  decisions: "Yes: a searchable decision log across all meetings, with who decided.",
  dev: "REST API, signed webhooks and an MCP server.",
  price: "Priced in rupees: Free (1 hour of recording a month), Pro ₹999/month, Team Pro ₹2,999/month for 5 users.",
};

export const COMPARISONS: Comparison[] = [
  {
    slug: "otter-alternative",
    name: "Otter.ai",
    title: `${BRAND.name} vs Otter.ai: meeting follow-up and Hinglish compared`,
    h1: `${BRAND.name} vs Otter.ai`,
    description: `How ${BRAND.name} and Otter.ai compare on Hindi and Hinglish, action items with owners, two-way task sync, reminders and pricing. Facts checked ${CHECKED}.`,
    tldr: `Otter.ai is a strong transcription and meeting-notes app with desktop and mobile apps. ${BRAND.name} focuses on what happens after the meeting: action items with owners and due dates, two-way task sync and reminders until the work is done, in English, Hindi and Hinglish.`,
    intro: "Both tools join your calls and write up what was said. The difference is what they are built around. Otter.ai centres on transcription, searchable notes and AI chat across many apps and devices. Notemaker centres on follow-through: turning every commitment into a tracked task and chasing it until it is done.",
    rows: [
      { label: "How it joins meetings", us: US.platforms, them: "Bot (Otter Meeting Agent) for Zoom, Google Meet and Microsoft Teams, plus Mac, Windows and mobile apps and a Chrome extension." },
      { label: "Hindi and Hinglish", us: US.hinglish, them: "English, Spanish, French, German, Japanese and Chinese listed. Hindi is not listed on Otter's pricing page." },
      { label: "Action items", us: US.actions, them: "Summaries include action items, which can be assigned in the Takeaways panel." },
      { label: "Review before sending to tools", us: US.review, them: "Not documented." },
      { label: "Task tool integrations", us: US.tools, them: "Asana, Jira, ClickUp and Notion listed (marked “Contact sales”); Zapier on Pro and above." },
      { label: "Status synced back from the task tool", us: US.sync, them: "Not documented." },
      { label: "Reminders to task owners", us: US.reminders, them: "Not documented." },
      { label: "Decision log", us: US.decisions, them: "Not documented." },
      { label: "API, webhooks, MCP", us: US.dev, them: "MCP server listed on the free plan; API and webhooks on Enterprise." },
      { label: "Pricing", us: US.price, them: "Basic free (300 minutes a month, 30 minutes per conversation). Pro $16.99/user/month ($8.33 billed yearly). Business $30/user/month ($19.99 yearly). Enterprise custom." },
    ],
    chooseUs: ["Your meetings mix Hindi and English.", "You want every action item to land in Jira, Asana, Trello, Notion or ClickUp with an owner and a date.", "You want owners reminded on Slack, Teams or WhatsApp until tasks are done.", "You prefer rupee pricing with a 5-person team plan."],
    chooseThem: ["You mainly want transcripts and notes, and searching across them.", "You need desktop or mobile apps, or recording without a bot.", "Your meetings are in one of Otter's supported languages."],
    sources: [["Otter.ai pricing", "https://otter.ai/pricing"], ["Otter.ai integrations", "https://otter.ai/integrations"], ["Otter.ai home page", "https://otter.ai/"]],
    faqs: [
      { q: "Is Notemaker a good Otter.ai alternative for Hindi meetings?", a: `Yes. ${BRAND.name} transcribes English, Hindi and Hinglish on every plan and writes tasks in English while keeping the original sentence. Otter.ai's pricing page does not list Hindi as of ${CHECKED}.` },
      { q: "Can I use Notemaker and Otter.ai together?", a: "You can paste a transcript from any tool into Notemaker to extract action items, owners and due dates and send them to your task tool, so the two can be used side by side." },
    ],
  },
  {
    slug: "fireflies-alternative",
    name: "Fireflies.ai",
    title: `${BRAND.name} vs Fireflies.ai: action items, reminders and Hinglish`,
    h1: `${BRAND.name} vs Fireflies.ai`,
    description: `How ${BRAND.name} and Fireflies.ai compare on Hinglish, action items, two-way task sync, owner reminders and pricing. Facts checked ${CHECKED}.`,
    tldr: `Fireflies.ai supports 100+ languages and many integrations, and pushes tasks out one way. ${BRAND.name} is narrower but follows through: status comes back from your task tool and owners are reminded until tasks are done, with Hinglish on every plan.`,
    intro: "Fireflies.ai is a broad meeting assistant: many languages, many apps, recording through a bot, desktop app or browser extension, and a large integration list. Notemaker does fewer things on purpose and concentrates on the step most teams drop: making sure the promises made in a meeting are actually kept.",
    rows: [
      { label: "How it joins meetings", us: US.platforms, them: "Bot for Zoom, Google Meet, Microsoft Teams and other platforms, plus desktop app, Chrome extension, mobile apps and file upload." },
      { label: "Hindi and Hinglish", us: US.hinglish, them: "100+ languages including Hindi. Mixed Hindi-English in one meeting is supported by Multi-Language Mode (beta) on Business and Enterprise plans." },
      { label: "Action items", us: US.actions, them: "Extracts action items; in the ClickUp integration, owners are matched by email." },
      { label: "Review before sending to tools", us: US.review, them: "Integration rules can filter which meetings create tasks (Business and above)." },
      { label: "Task tool integrations", us: US.tools, them: "Asana, Jira, Trello, ClickUp, Linear and more." },
      { label: "Status synced back from the task tool", us: US.sync, them: "One way: Fireflies' ClickUp guide says changes made in ClickUp do not sync back." },
      { label: "Reminders to task owners", us: US.reminders, them: "Not documented." },
      { label: "Decision log", us: US.decisions, them: "Not documented." },
      { label: "API, webhooks, MCP", us: US.dev, them: "GraphQL API, webhooks and MCP access." },
      { label: "Pricing", us: US.price, them: "Free plan available. Pro $18/seat/month ($10 billed yearly), Business $29 ($19 yearly), Enterprise $39 (yearly), per Fireflies' July 2026 pricing post." },
    ],
    chooseUs: ["You want owners reminded on Slack, Teams or WhatsApp until each task is done.", "You want task status to come back from your task tool and stop reminders automatically.", "You want Hinglish on every plan, including Free.", "You want a review step and the exact quote behind every task."],
    chooseThem: ["You need many languages beyond English and Hindi.", "You need a task tool Notemaker doesn't support, such as Linear.", "You need a desktop app, browser extension or mobile app."],
    sources: [["Fireflies.ai pricing post (July 2026)", "https://fireflies.ai/blog/fireflies-pricing-which-plan-is-right-for-you"], ["Multi-Language Mode", "https://guide.fireflies.ai/articles/2585231364-transcribe-fireflies-meetings-in-multiple-languages-with-multi-language-mode-beta"], ["ClickUp integration guide", "https://guide.fireflies.ai/articles/8242549557-how-to-integrate-clickup-with-fireflies"], ["Fireflies.ai home page", "https://fireflies.ai/"]],
    faqs: [
      { q: "Does Fireflies.ai sync task status back from ClickUp or Jira?", a: `Fireflies' own ClickUp guide says changes made in ClickUp do not sync back (checked ${CHECKED}). ${BRAND.name} reads status back from your task tool and stops reminders when a task is done.` },
      { q: "Which is better for Hinglish meetings?", a: `Both can handle mixed Hindi and English. Fireflies offers it through Multi-Language Mode (beta) on Business and Enterprise plans; ${BRAND.name} includes it on every plan, including Free.` },
    ],
  },
  {
    slug: "fathom-alternative",
    name: "Fathom",
    title: `${BRAND.name} vs Fathom: task follow-up, Hinglish and pricing`,
    h1: `${BRAND.name} vs Fathom`,
    description: `How ${BRAND.name} and Fathom compare on Hinglish, action items with owners, task sync, reminders and pricing. Facts checked ${CHECKED}.`,
    tldr: `Fathom offers unlimited free recordings and clean recaps with timestamped action items. ${BRAND.name} goes further after the meeting: owners and due dates on every task, sync to your task tool and reminders until it's done, in Hinglish too.`,
    intro: "Fathom is known for fast, free recording and tidy recaps you can share. Notemaker starts where the recap ends: it turns each commitment into a task with a person and a date, puts it in your task tool, and keeps reminding people until it is done.",
    rows: [
      { label: "How it joins meetings", us: US.platforms, them: "Bot for Zoom, Google Meet, Microsoft Teams and Slack huddles; Mac app; iOS app for in-person meetings." },
      { label: "Hindi and Hinglish", us: US.hinglish, them: "38 languages including Hindi. Mixed-language meetings are not mentioned." },
      { label: "Action items", us: US.actions, them: "Action items in recaps, timestamped to the moment they were discussed. Owners and due dates are set in Asana after export." },
      { label: "Review before sending to tools", us: US.review, them: "Not documented." },
      { label: "Task tool integrations", us: US.tools, them: "Asana directly; Notion directly or through Zapier and Make." },
      { label: "Status synced back from the task tool", us: US.sync, them: "Not documented." },
      { label: "Reminders to task owners", us: US.reminders, them: "Not documented. Recaps and tracked moments can go to Slack or email." },
      { label: "Decision log", us: US.decisions, them: "Not documented." },
      { label: "API, webhooks, MCP", us: US.dev, them: "Public API, webhooks, SDKs and MCP support." },
      { label: "Pricing", us: US.price, them: "Free with unlimited recordings (AI features limited). Premium $20/user/month ($16 yearly), Team $19 ($15 yearly), Business $34 ($25 yearly), 2-user minimum on team plans." },
    ],
    chooseUs: ["You need tasks with owners and due dates created in Jira, Trello, ClickUp, Notion or Asana automatically.", "You want reminders and overdue alerts on Slack, Teams or WhatsApp.", "Your meetings mix Hindi and English.", "You prefer rupee pricing."],
    chooseThem: ["You mainly want free unlimited recording and shareable recaps.", "You record in-person meetings on iPhone or want a Mac app.", "You need Slack huddle recording."],
    sources: [["Fathom pricing", "https://www.fathom.ai/pricing"], ["Fathom overview", "https://www.fathom.ai/overview"], ["Fathom supported languages", "https://help.fathom.video/en/articles/296192"], ["Fathom project management integrations", "https://www.fathom.ai/integrations-project-management"]],
    faqs: [
      { q: "Does Fathom assign owners and due dates to action items?", a: `Fathom's recaps include timestamped action items; its Asana page describes assigning owners and due dates in Asana (checked ${CHECKED}). ${BRAND.name} assigns an owner and due date to each task when it is extracted.` },
      { q: "Is Notemaker free like Fathom?", a: `${BRAND.name} has a free plan with 1 hour of recording a month. Fathom's free plan offers unlimited recordings with limited AI features. Paid ${BRAND.name} plans start at ₹999 a month.` },
    ],
  },
];

export const compareBySlug = (s: string) => COMPARISONS.find((c) => c.slug === s);
