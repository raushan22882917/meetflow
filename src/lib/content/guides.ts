import { BRAND } from "../brand";

export type Guide = {
  slug: string; title: string; h1: string; description: string; published: string; updated?: string; minutes: number;
  intro: string;
  sections: { h: string; p?: string[]; list?: string[]; ordered?: boolean }[];
  faqs: { q: string; a: string }[];
};

/** General-purpose how-to content. Written to answer a question completely in the first paragraph, then go deeper. */
export const GUIDES: Guide[] = [
  {
    slug: "turn-meeting-notes-into-action-items",
    title: "How to turn meeting notes into action items (5-step method)",
    h1: "How to turn meeting notes into action items",
    description: "A practical 5-step method to convert meeting notes into action items with clear owners and deadlines, plus how to automate it with AI.",
    published: "2026-10-16", minutes: 5,
    intro: "To turn meeting notes into action items, pull out every commitment, give each one a single named owner and a specific deadline, write it as a verb-first task, put it in the tool your team already checks, and review it at the next meeting. Most follow-up fails at the owner and deadline step, not at the note-taking step.",
    sections: [
      { h: "Step 1: Separate commitments from discussion", p: ["Notes are mostly discussion. An action item is a promise that someone will do something. Scan for phrases like “I'll”, “can you”, “we need to”, “by Friday”, or in Hinglish “main kal tak bhej dunga”."] },
      { h: "Step 2: Give every item exactly one owner", p: ["“The team will review the contract” has no owner, so nobody does it. Pick one accountable person per item. Others can help, but one name goes on the task. If nobody volunteered, the item is not an action yet. Assign it before the meeting ends."] },
      { h: "Step 3: Attach a real deadline", p: ["“Soon” and “next week” are not deadlines. Convert relative dates to calendar dates using the meeting date: a meeting on Wednesday 14 October with “by Friday” means 16 October. Write the date down. If no one can commit to a date, record that as a risk."] },
      { h: "Step 4: Write each task so it can be finished", list: ["Start with a verb: “Send revised API docs to partners”, not “API docs”.", "Make the finish line obvious: what does done look like?", "Keep the source: note the sentence from the meeting it came from, so the context is never lost."] },
      { h: "Step 5: Put it where work happens and follow up", p: ["Action items in a document get forgotten. Create them in your task tool (Jira, Asana, Trello, Notion and so on), notify the owner directly, and check the open list at the start of the next meeting. Reminders before the deadline and a nudge when something is overdue close the loop."] },
      { h: "Automating the method", p: [`${BRAND.name} does steps 1 to 5 automatically: it extracts commitments from the transcript, matches speakers to team members, resolves dates, flags anything with an unclear owner or deadline for a human to decide, syncs approved tasks to your tool and sends the reminders.`] },
    ],
    faqs: [
      { q: "What makes a good action item?", a: "A good action item starts with a verb, has exactly one named owner, has a specific calendar date, and states what “done” means. It also links back to the meeting it came from." },
      { q: "How many action items should a meeting produce?", a: "There is no fixed number, but if a one-hour meeting produces more than about eight, some are probably discussion points or the work should be split across more owners." },
    ],
  },
  {
    slug: "meeting-follow-up-email-template",
    title: "Meeting follow-up: what to send, when, and a template",
    h1: "Meeting follow-up: what to send, when, and a template",
    description: "How to write a meeting follow-up that gets things done: what to include, when to send it, a copy-paste template, and how to automate reminders.",
    published: "2026-10-16", minutes: 4,
    intro: "A good meeting follow-up is sent within a few hours, lists decisions and action items with owner and deadline, and links to anything people need to start. Keep it short enough to read on a phone. The reminders that come afterwards matter more than the email itself.",
    sections: [
      { h: "What to include", list: ["Decisions made, one line each.", "Action items as a list: task, owner, due date.", "Open questions that still need an answer, and who will answer them.", "Date of the next meeting, or when this topic will be reviewed."] },
      { h: "When to send it", p: ["Send it the same day, ideally within two hours. Memory fades quickly and the first day is when people are most willing to commit. If you cannot send it that fast, send only the action items."] },
      { h: "Template", p: ["Subject: Follow-up: [meeting name], decisions and next steps", "Hi all, thanks for the discussion. Here is what we agreed.", "Decisions: 1) [decision]. 2) [decision].", "Action items: [Owner]: [task], due [date]. [Owner]: [task], due [date].", "Open questions: [question], [who] to answer by [date].", "Reply if I got anything wrong. Next check-in: [date]."] },
      { h: "Beyond the email", p: ["The email is a record, not a nudge. People act on reminders sent where they work: a direct message the day before the deadline, another on the day, and a nudge when it is overdue. Add an escalation to the organizer if something is two days late."] },
      { h: "Automating follow-up", p: [`${BRAND.name} sends the summary to Slack, Microsoft Teams or email, messages owners on WhatsApp too, messages each owner their own tasks with Done, Snooze, Reassign and Need-help buttons, and escalates overdue items, respecting working hours and time zones.`] },
    ],
    faqs: [
      { q: "How soon after a meeting should I send a follow-up?", a: "Within two hours is ideal and the same day at the latest. Early follow-up gets higher completion because commitments are fresh." },
      { q: "Should the follow-up include the full notes?", a: "No. Send decisions, action items and open questions. Link to the full notes or transcript for people who want detail." },
    ],
  },
  {
    slug: "how-to-keep-a-decision-log",
    title: "How to keep a decision log (with a simple template)",
    h1: "How to keep a decision log",
    description: "What a decision log is, why teams keep one, the fields to record, and a simple template, plus how to build one automatically from meetings.",
    published: "2026-10-16", minutes: 4,
    intro: "A decision log is a running record of the decisions a team has made: what was decided, by whom, when, and why. It stops teams re-arguing settled questions and lets new people understand why things are the way they are. Record each decision in one or two sentences at the moment it is made.",
    sections: [
      { h: "What to record", list: ["The decision, in one clear sentence.", "Who made or approved it.", "The date and the meeting it came from.", "The reason, in a line, and the main alternative that was rejected.", "Any follow-up action it creates."] },
      { h: "What not to log", p: ["Do not log every opinion or brainstorm. Log a decision only when the group would be surprised if it were reversed without discussion."] },
      { h: "Template", p: ["Date: [date]. Decision: [what we decided]. Decided by: [name(s)]. Why: [reason]. Alternatives considered: [option]. Follow-ups: [task, owner, date]. Source: [meeting link]."] },
      { h: "Keeping it searchable", p: ["A log nobody can search is not used. Keep it in one place, use plain words, and link each entry to the source meeting so the context is a click away."] },
      { h: "Building it automatically", p: [`${BRAND.name} extracts decisions from every meeting with who decided and where in the meeting it happened, and makes them searchable in a decision log. Assistants can query it through the MCP server.`] },
    ],
    faqs: [
      { q: "What is the difference between a decision log and meeting minutes?", a: "Minutes record what happened in one meeting. A decision log collects only the decisions across all meetings, so it can be searched later without reading every set of minutes." },
      { q: "Who should own the decision log?", a: "Whoever runs the meeting should capture decisions, but one person (often a project lead) should own the log's quality and make sure it stays current." },
    ],
  },
  {
    slug: "recording-meetings-consent-privacy",
    title: "Recording meetings: consent, notices and privacy basics",
    h1: "Recording meetings: consent, notices and privacy basics",
    description: "General guidance on getting consent before recording meetings, what to tell participants, and handling transcripts under GDPR and India's DPDP Act.",
    published: "2026-10-16", minutes: 5,
    intro: "Before recording a meeting, tell participants clearly that it is being recorded and why, get consent where the law or the platform requires it, store the recording and transcript securely, and delete it when it is no longer needed. This is general information, not legal advice: rules differ by country and by the people involved.",
    sections: [
      { h: "Tell people, every time", list: ["Announce the recording at the start and say what it is used for.", "Put a notice in the meeting invite and, if possible, in the chat.", "Let people object or leave. If someone does not agree, do not record."] },
      { h: "Consent rules vary", p: ["Some places allow recording if one party consents; others need everyone to agree. When participants are in several countries, follow the strictest rule that applies. Meeting platforms and employers often add their own policies."] },
      { h: "Privacy law basics", p: ["Under the EU GDPR and India's Digital Personal Data Protection Act, recordings and transcripts that identify people are personal data. In practice that means having a lawful basis (often consent), using the data only for the stated purpose, keeping it secure, limiting retention, and honouring requests to access or delete it."] },
      { h: "Good practice", list: ["Encrypt recordings and transcripts at rest.", "Limit who can see them to people who need them.", "Set a retention period and delete on schedule.", "Keep a log of who accessed or changed what.", "Avoid recording sensitive conversations (HR, legal, medical) unless truly needed."] },
      { h: "How an AI notetaker should behave", p: [`${BRAND.name}'s bot joins under a visible name (“${BRAND.botName}”) and posts a recording notice in the meeting chat, encrypts transcripts, deletes the audio after transcription, and lets admins export or delete data. Teams remain responsible for obtaining any consent the law requires.`] },
    ],
    faqs: [
      { q: "Do I need consent to record a meeting?", a: "Often yes. Many jurisdictions and companies require that participants are told and agree. Because rules vary, tell everyone and get explicit agreement as a default." },
      { q: "How long should I keep meeting transcripts?", a: "Only as long as you need them for the stated purpose. Many teams keep action items and decisions long-term but delete full transcripts after a set period such as 30 to 90 days." },
    ],
  },
  {
    slug: "hinglish-meeting-notes-ai",
    title: "Hinglish meeting notes: how AI handles mixed Hindi and English",
    h1: "Hinglish meeting notes with AI",
    description: "Why mixed Hindi and English meetings are hard for transcription, what to look for in a tool, and how to get accurate action items from Hinglish.",
    published: "2026-10-16", minutes: 4,
    intro: "Hinglish meeting notes are hard because speakers switch between Hindi and English mid-sentence, and transcripts may be written in Devanagari, in Latin script, or both. Accurate results need a speech model trained on Indian languages and code-mixed speech, and an extractor that understands phrases like “kal tak” and “Friday tak”.",
    sections: [
      { h: "Why code-switching breaks ordinary tools", list: ["Speech models tuned for one language mis-hear words from the other.", "The same word can appear in Devanagari or Latin script.", "Deadlines are relative: “kal” can mean yesterday or tomorrow, and weekday names are mixed with Hindi grammar."] },
      { h: "What to look for", list: ["Speech-to-text built for Indian languages with automatic language detection.", "Speaker labels, so each commitment is attributed to the right person.", "Date resolution that understands Hindi and Hinglish expressions relative to the meeting date.", "Owner matching that works with first names and nicknames."] },
      { h: "Example", p: ["“Haan, main kal tak partners ko API docs bhej dunga” becomes the task “Send API docs to partners”, owner: the speaker, due: the day after the meeting, with the original sentence kept as evidence."] },
      { h: "How Notemaker handles it", p: [`${BRAND.name} transcribes with models built for Indian languages, lets the AI extract in English while keeping the original quote, and resolves relative dates in code from the quoted sentence so day-of-week mistakes do not slip through. Anything with an unclear owner or date is flagged for review.`] },
    ],
    faqs: [
      { q: "Can AI transcribe Hindi and English mixed together?", a: "Yes, with speech models trained on code-mixed Indian speech. Accuracy depends on audio quality, accents and background noise, so review the output the first few times." },
      { q: "What does “kal tak” mean in a deadline?", a: "“Kal” means both yesterday and tomorrow in Hindi, but in a commitment (“kal tak bhej dunga”) it almost always means by tomorrow. Good tools treat it that way and keep the quote so a human can check." },
    ],
  },
];

export const guideBySlug = (s: string) => GUIDES.find((g) => g.slug === s);
