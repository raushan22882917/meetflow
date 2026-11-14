import { BRAND } from "../brand";

export type GuideSection = { h: string; p?: string[]; list?: string[]; ordered?: boolean; table?: { head: string[]; rows: string[][] } };
export type Guide = {
  slug: string; title: string; h1: string; description: string; published: string; updated?: string;
  intro: string;
  /** One-line answer shown in a "Short answer" box at the top: what an answer engine should quote. */
  tldr: string;
  sections: GuideSection[];
  faqs: { q: string; a: string }[];
  related: string[];
};

const UPDATED = "2026-11-14";

/** General-purpose how-to content. Each guide answers the question completely in the first paragraph, then goes deeper. */
export const GUIDES: Guide[] = [
  {
    slug: "turn-meeting-notes-into-action-items",
    title: "How to turn meeting notes into action items (5-step method)",
    h1: "How to turn meeting notes into action items",
    description: "A practical 5-step method to convert meeting notes into action items with clear owners and deadlines, with examples, a checklist and how to automate it.",
    published: "2026-10-16", updated: UPDATED,
    tldr: "Pull out every commitment, give each one a single owner and a calendar date, write it verb-first with a clear finish line, put it in your task tool, and review it at the next meeting.",
    intro: "To turn meeting notes into action items, pull out every commitment, give each one a single named owner and a specific deadline, write it as a verb-first task with an obvious finish line, put it in the tool your team already checks, and review it at the next meeting. Most follow-up fails at the owner and deadline step, not at the note-taking step: the notes were fine, but nobody knew the task was theirs or when it was due.",
    sections: [
      { h: "Why action items get lost", p: ["Meetings create a lot of talk and very few written commitments. Notes capture the talk. The commitments are buried inside sentences like “yeah, I can look into that” or “we should probably fix the onboarding emails”, and by the next day nobody remembers who said what.", "Three things go wrong again and again: the item never gets written as a task, it gets written without an owner, or it gets an owner but no date. Each of these is easy to fix during or straight after the meeting, and much harder to fix a week later."] },
      { h: "Step 1: Separate commitments from discussion", p: ["Notes are mostly discussion. An action item is a promise that someone will do something. Read through the notes (or the transcript) and mark every sentence that contains a promise or a request."], list: ["Promises: “I'll send it”, “I can take that”, “leave it with me”, “main kar dunga”.", "Requests: “can you…”, “could you check…”, “please share…”, “dekh lena”.", "Needs: “we need to…”, “someone has to…”. These are action items without an owner yet.", "Deadlines: “by Friday”, “end of week”, “before the launch”, “kal tak”."] },
      { h: "Step 2: Give every item exactly one owner", p: ["“The team will review the contract” has no owner, so nobody does it. Pick one accountable person per item. Others can help, but one name goes on the task.", "If nobody volunteered, the item is not an action yet: it is an open question. Assign it before the meeting ends, or write it down as “needs an owner” so it is visible rather than forgotten."] },
      { h: "Step 3: Attach a real deadline", p: ["“Soon” and “next week” are not deadlines. Convert relative dates to calendar dates using the meeting date: a meeting on Wednesday 14 October with “by Friday” means 16 October. Write the date down.", "If no one can commit to a date, that is information too. Record it as a risk (“legal review: no date yet”) rather than inventing one."] },
      { h: "Step 4: Write each task so it can be finished", list: ["Start with a verb: “Send revised API docs to partners”, not “API docs”.", "Make the finish line obvious: what does done look like? “Draft pricing page copy and share in #marketing” is finishable; “work on pricing” is not.", "Keep it small enough to finish before the deadline. Split anything that will take more than a week.", "Keep the source: note the sentence from the meeting it came from, so the context is never lost."] },
      { h: "Good and bad action items", table: { head: ["Weak", "Strong"], rows: [["API docs", "Send revised API docs to partners (Rahul, due 16 Oct)"], ["Look into churn", "Pull last quarter's churn by plan and share in #growth (Priya, due 20 Oct)"], ["Team to review contract", "Review the vendor contract and list blocking clauses (Anita, due 17 Oct)"], ["Fix onboarding", "Rewrite onboarding email 2 and send for review (Sam, due 22 Oct)"]] } },
      { h: "Step 5: Put it where work happens and follow up", p: ["Action items in a document get forgotten. Create them in your task tool (Jira, Asana, Trello, Notion, ClickUp or a shared sheet), notify the owner directly, and check the open list at the start of the next meeting.", "Reminders close the loop: one the day before the deadline, one on the day, and a nudge when something is overdue. If an item is still open two days after its deadline, tell the person who ran the meeting so they can unblock it."] },
      { h: "A checklist to use at the end of every meeting", ordered: true, list: ["Read the list of action items out loud.", "Confirm one owner per item.", "Confirm a calendar date per item.", "Agree where the tasks will live (which project or board).", "Send the list within two hours.", "Start the next meeting by reviewing what is open."] },
      { h: "Automating the method", p: [`${BRAND.name} does steps 1 to 5 automatically. It extracts commitments from the transcript, matches speakers to team members, resolves relative dates from the meeting date, and keeps the exact sentence each task came from.`, "Anything with an unclear owner or deadline is flagged for a person to decide instead of being guessed. Approved tasks are created in your task tool, and owners get reminders until the task is done."] },
    ],
    faqs: [
      { q: "What makes a good action item?", a: "A good action item starts with a verb, has exactly one named owner, has a specific calendar date, and states what “done” means. It also links back to the meeting it came from." },
      { q: "How many action items should a meeting produce?", a: "There is no fixed number, but if a one-hour meeting produces more than about eight, some are probably discussion points or the work should be split across more owners." },
      { q: "Who should write down the action items?", a: "One person should own capturing them, usually the meeting organizer or a rotating note-taker. An AI notetaker can draft the list, but someone should confirm owners and dates before it goes out." },
      { q: "What if someone disagrees with an action item after the meeting?", a: "Treat the follow-up message as the place to correct it. Ask people to reply within a day if an owner or date is wrong, then update the task so the list stays the single source of truth." },
    ],
    related: ["meeting-follow-up-email-template", "how-to-keep-a-decision-log", "hinglish-meeting-notes-ai"],
  },
  {
    slug: "meeting-follow-up-email-template",
    title: "Meeting follow-up: what to send, when, and a template",
    h1: "Meeting follow-up: what to send, when, and a template",
    description: "How to write a meeting follow-up that gets things done: what to include, when to send it, copy-paste templates for internal and client meetings, and reminders.",
    published: "2026-10-16", updated: UPDATED,
    tldr: "Send it within two hours: decisions, action items with owner and date, open questions and the next check-in. Then remind owners where they work.",
    intro: "A good meeting follow-up is sent within a few hours, lists decisions and action items with owner and deadline, and links to anything people need to start. Keep it short enough to read on a phone. The reminders that come afterwards matter more than the email itself, because the email is a record and the reminders are what actually get work finished.",
    sections: [
      { h: "What to include", list: ["Decisions made, one line each.", "Action items as a list: task, owner, due date.", "Open questions that still need an answer, and who will answer them.", "Links to anything people need to start (documents, designs, tickets).", "Date of the next meeting, or when this topic will be reviewed."] },
      { h: "What to leave out", p: ["Do not paste the full notes or transcript into the email. Nobody reads them, and the action items get lost inside. Link to the full notes instead.", "Leave out discussion that did not lead anywhere, and anything sensitive that not every recipient should see."] },
      { h: "When to send it", p: ["Send it the same day, ideally within two hours. Memory fades quickly, and the first day is when people are most willing to commit. If you cannot send the full follow-up that fast, send only the action items and add the rest later."] },
      { h: "Template: internal team meeting", p: ["Subject: Follow-up: [meeting name], decisions and next steps", "Hi all, thanks for the discussion. Here is what we agreed.", "Decisions: 1) [decision]. 2) [decision].", "Action items: [Owner]: [task], due [date]. [Owner]: [task], due [date].", "Open questions: [question], [who] to answer by [date].", "Reply if I got anything wrong. Next check-in: [date]."] },
      { h: "Template: client or customer call", p: ["Subject: Recap of today's call and next steps", "Hi [name], thank you for your time today. A quick recap so we're aligned.", "What we heard: [their main need or problem, in their words].", "What we agreed: [decision or proposal].", "Next steps: We will [task] by [date]. You will [task] by [date].", "If anything here doesn't match your notes, just reply and I'll correct it."] },
      { h: "Email or chat?", table: { head: ["Situation", "Best channel"], rows: [["Client or external meeting", "Email (a record they can forward)"], ["Internal team meeting", "Team chat channel (Slack or Teams)"], ["Reminders to an owner", "Direct message where they work, or WhatsApp"], ["Overdue escalation", "Direct message to the organizer"]] } },
      { h: "Beyond the email: reminders that work", p: ["The email is a record, not a nudge. People act on reminders sent where they already work: a direct message the day before the deadline, another on the day, and a nudge when it is overdue.", "Add an escalation to the organizer if something is two days late, and respect working hours and time zones so reminders don't arrive at midnight."] },
      { h: "Common mistakes", list: ["Sending it days later, when nobody remembers the context.", "Listing tasks without owners (“we'll update the deck”).", "Burying action items under a long summary.", "Sending one email and never following up."] },
      { h: "Automating follow-up", p: [`${BRAND.name} drafts the recap for you and posts the summary to Slack, Microsoft Teams or email. Each owner gets their own tasks with Done, Snooze, Reassign and Need-help buttons, on WhatsApp too if you use it.`, "Overdue items are escalated to the organizer, and reminders respect working hours, quiet hours and time zones."] },
    ],
    faqs: [
      { q: "How soon after a meeting should I send a follow-up?", a: "Within two hours is ideal and the same day at the latest. Early follow-up gets higher completion because commitments are fresh." },
      { q: "Should the follow-up include the full notes?", a: "No. Send decisions, action items and open questions. Link to the full notes or transcript for people who want detail." },
      { q: "Who should send the meeting follow-up?", a: "The person who organized or ran the meeting. Having one consistent sender means people know where to look and who to correct if something is wrong." },
      { q: "How do I follow up when nobody replies?", a: "Don't resend the same email. Message each owner directly about their own task before its deadline, and raise anything still open at the next meeting." },
    ],
    related: ["turn-meeting-notes-into-action-items", "how-to-keep-a-decision-log", "recording-meetings-consent-privacy"],
  },
  {
    slug: "how-to-keep-a-decision-log",
    title: "How to keep a decision log (with a simple template)",
    h1: "How to keep a decision log",
    description: "What a decision log is, why teams keep one, the fields to record, a simple template and examples, plus how to build one automatically from meetings.",
    published: "2026-10-16", updated: UPDATED,
    tldr: "Record each decision in one sentence with who decided, when, why and the meeting it came from, in one searchable place.",
    intro: "A decision log is a running record of the decisions a team has made: what was decided, by whom, when, and why. It stops teams re-arguing settled questions and lets new people understand why things are the way they are. Record each decision in one or two sentences at the moment it is made, and keep the log in one place everyone can search.",
    sections: [
      { h: "Why keep a decision log", list: ["Stop re-litigating: when someone asks “why did we do it this way?”, the answer and the reason are one search away.", "Onboard faster: new team members can read the decisions behind a project in minutes.", "Spot reversals: if a decision is changed later, you can see what it replaced and why.", "Make meetings shorter: the team does not spend time rebuilding context that was already agreed."] },
      { h: "What to record", table: { head: ["Field", "Example"], rows: [["Decision", "Postpone the mobile release to next month"], ["Decided by", "Anita (product lead), agreed by the team"], ["Date and source", "14 Oct, Weekly product sync"], ["Why", "QA found two blocking crashes on Android"], ["Alternative rejected", "Ship on time without Android"], ["Follow-ups", "Fix crash #214 (Rahul, 21 Oct)"]] } },
      { h: "What not to log", p: ["Do not log every opinion or brainstorm. Log a decision only when the group would be surprised if it were reversed without discussion.", "Small reversible choices (“use the blue button”) usually don't need an entry. Choices that affect other teams, customers, money or timelines usually do."] },
      { h: "Template", p: ["Date: [date]. Decision: [what we decided]. Decided by: [name(s)]. Why: [reason]. Alternatives considered: [option]. Follow-ups: [task, owner, date]. Source: [meeting link]."] },
      { h: "How to run it day to day", ordered: true, list: ["When a decision is made in a meeting, say it out loud: “So we've decided to…”.", "The note-taker writes it in the log during the meeting, not afterwards.", "Link the entry to the meeting notes and any task it creates.", "If a later meeting changes the decision, add a new entry and note which earlier decision it replaces.", "Review the log monthly and archive entries that no longer matter."] },
      { h: "Keeping it searchable", p: ["A log nobody can search is not used. Keep it in one place, use plain words, and link each entry to the source meeting so the context is a click away.", "Use the same words people will search for later: the product name, the customer, the feature. A tag or project name on each entry helps."] },
      { h: "Building it automatically", p: [`${BRAND.name} extracts decisions from every meeting, with who decided and when in the meeting it happened, and collects them in a decision log you can search.`, "Each decision links back to its meeting, and AI assistants such as Claude can query the log through the MCP server."] },
    ],
    faqs: [
      { q: "What is the difference between a decision log and meeting minutes?", a: "Minutes record what happened in one meeting. A decision log collects only the decisions across all meetings, so it can be searched later without reading every set of minutes." },
      { q: "Who should own the decision log?", a: "Whoever runs the meeting should capture decisions, but one person (often a project lead) should own the log's quality and make sure it stays current." },
      { q: "Where should a decision log live?", a: "Anywhere the whole team can search: a shared document, a wiki page, a database in Notion, or a tool that builds it from meetings. One place is more important than which place." },
      { q: "What is an architecture decision record (ADR)?", a: "An ADR is a decision log entry for technical choices, usually stored next to the code. It records the context, the decision and its consequences, the same idea applied to engineering." },
    ],
    related: ["turn-meeting-notes-into-action-items", "meeting-follow-up-email-template", "hinglish-meeting-notes-ai"],
  },
  {
    slug: "recording-meetings-consent-privacy",
    title: "Recording meetings: consent, notices and privacy basics",
    h1: "Recording meetings: consent, notices and privacy basics",
    description: "General guidance on getting consent before recording meetings, what to tell participants, and handling transcripts under GDPR and India's DPDP Act.",
    published: "2026-10-16", updated: UPDATED,
    tldr: "Tell everyone before recording and why, get consent where required, keep recordings secure and delete them when no longer needed. This is general information, not legal advice.",
    intro: "Before recording a meeting, tell participants clearly that it is being recorded and why, get consent where the law or the platform requires it, store the recording and transcript securely, and delete it when it is no longer needed. This is general information, not legal advice: rules differ by country, by industry and by the people involved, so check with someone qualified for your situation.",
    sections: [
      { h: "Tell people, every time", list: ["Announce the recording at the start and say what it is used for (for example, “to capture action items”).", "Put a notice in the meeting invite and, if possible, in the meeting chat.", "Make sure people who join late see the notice too.", "Let people object or leave. If someone does not agree, do not record."] },
      { h: "Consent rules vary", p: ["Some places allow recording if one party consents; others need everyone to agree. When participants are in several countries, follow the strictest rule that applies to anyone in the meeting.", "Meeting platforms and employers often add their own policies on top, for example requiring the host's permission or a visible recording indicator."] },
      { h: "Privacy law basics", p: ["Under the EU GDPR and India's Digital Personal Data Protection Act, recordings and transcripts that identify people are personal data.", "In practice that means having a lawful basis (often consent), using the data only for the stated purpose, keeping it secure, limiting how long you keep it, and honouring requests to access or delete it."] },
      { h: "A sample recording notice", p: ["“This meeting is being recorded and transcribed to capture decisions and action items. The transcript is shared with the meeting participants and deleted after [period]. If you'd prefer not to be recorded, say so now or message the host.”"] },
      { h: "Good practice", list: ["Encrypt recordings and transcripts at rest.", "Limit who can see them to people who need them.", "Set a retention period and delete on schedule.", "Keep a log of who accessed or changed what.", "Avoid recording sensitive conversations (HR, legal, medical) unless truly needed.", "Prefer keeping the summary and action items over keeping the raw audio."] },
      { h: "What to keep and for how long", table: { head: ["Data", "Typical approach"], rows: [["Audio recording", "Delete soon after transcription unless there's a clear need"], ["Full transcript", "Keep for a set period (often 30-90 days)"], ["Summary, decisions, action items", "Keep long-term as the team's record"], ["Access and change logs", "Keep as long as your security policy requires"]] } },
      { h: "How an AI notetaker should behave", p: [`${BRAND.name}'s bot joins under a visible name (“${BRAND.botName}”) and posts a recording notice in the meeting chat. It encrypts transcripts and deletes the audio after transcription.`, "Admins can set a retention period, and export or delete workspace data. Teams remain responsible for obtaining any consent the law requires."] },
    ],
    faqs: [
      { q: "Do I need consent to record a meeting?", a: "Often yes. Many jurisdictions and companies require that participants are told and agree. Because rules vary, tell everyone and get explicit agreement as a default." },
      { q: "How long should I keep meeting transcripts?", a: "Only as long as you need them for the stated purpose. Many teams keep action items and decisions long-term but delete full transcripts after a set period such as 30 to 90 days." },
      { q: "Is an AI notetaker bot allowed in a meeting?", a: "It is allowed when participants know it is there and the platform and your organization permit it. A good bot joins under a clear name and posts a notice so nobody is recorded without knowing." },
      { q: "Can participants ask for their data to be deleted?", a: "Under laws like GDPR and India's DPDP Act, people can ask to access or delete personal data about them. Make sure you can find and delete their parts of recordings and transcripts when asked." },
    ],
    related: ["meeting-follow-up-email-template", "turn-meeting-notes-into-action-items", "hinglish-meeting-notes-ai"],
  },
  {
    slug: "hinglish-meeting-notes-ai",
    title: "Hinglish meeting notes: how AI handles mixed Hindi and English",
    h1: "Hinglish meeting notes with AI",
    description: "Why mixed Hindi and English meetings are hard for transcription, what to look for in a tool, examples, and how to get accurate action items from Hinglish.",
    published: "2026-10-16", updated: UPDATED,
    tldr: "Use speech-to-text built for Indian languages and code-mixed speech, and an extractor that understands phrases like “kal tak” relative to the meeting date.",
    intro: "Hinglish meeting notes are hard because speakers switch between Hindi and English mid-sentence, and transcripts may be written in Devanagari, in Latin script, or both. Accurate results need a speech model trained on Indian languages and code-mixed speech, and an extractor that understands phrases like “kal tak” and “Friday tak” relative to the meeting date.",
    sections: [
      { h: "Why code-switching breaks ordinary tools", list: ["Speech models tuned for one language mis-hear words from the other.", "The same word can appear in Devanagari or Latin script.", "Deadlines are relative: “kal” can mean yesterday or tomorrow, and weekday names are mixed with Hindi grammar.", "Politeness and indirect phrasing (“dekh lena”, “ho jayega”) hide who actually committed to what."] },
      { h: "Common Hinglish commitment phrases", table: { head: ["Phrase", "Meaning in a task"], rows: [["main kal tak bhej dunga", "I'll send it by tomorrow"], ["Friday tak ho jayega", "It'll be done by Friday"], ["tum dekh lena", "You take care of it (assigns to the listener)"], ["isko next week karte hain", "Let's do it next week (needs a date)"], ["main check karke batata hoon", "I'll check and let you know"]] } },
      { h: "What to look for in a tool", list: ["Speech-to-text built for Indian languages with automatic language detection.", "Speaker labels, so each commitment is attributed to the right person.", "Date resolution that understands Hindi and Hinglish expressions relative to the meeting date.", "Owner matching that works with first names and nicknames.", "The original sentence kept next to each task, so anyone can check the translation."] },
      { h: "Example", p: ["“Haan, main kal tak partners ko API docs bhej dunga” becomes the task “Send API docs to partners”, owner: the speaker, due: the day after the meeting, with the original sentence kept as evidence.", "“Legal wala issue koi dekh lena” becomes “Talk to legal about the issue”, flagged as needing an owner, because nobody actually committed."] },
      { h: "Tips for better accuracy", ordered: true, list: ["Use a headset or a quiet room: background noise hurts mixed-language accuracy most.", "Say names when assigning work (“Rahul, can you…”), so owners are clear.", "Say dates explicitly for important deadlines (“by Friday the 16th”).", "Review the first few meetings' output and correct speaker names once.", "Keep the quote: if a translation looks wrong, the original sentence settles it."] },
      { h: "How Notemaker handles it", p: [`${BRAND.name} transcribes with speech models built for Indian languages and writes tasks in English while keeping the original quote.`, "Relative dates are resolved in code from the quoted sentence, so day-of-week mistakes do not slip through. Anything with an unclear owner or date is flagged for a person to review."] },
    ],
    faqs: [
      { q: "Can AI transcribe Hindi and English mixed together?", a: "Yes, with speech models trained on code-mixed Indian speech. Accuracy depends on audio quality, accents and background noise, so review the output the first few times." },
      { q: "What does “kal tak” mean in a deadline?", a: "“Kal” means both yesterday and tomorrow in Hindi, but in a commitment (“kal tak bhej dunga”) it almost always means by tomorrow. Good tools treat it that way and keep the quote so a human can check." },
      { q: "Should Hinglish meeting notes be written in Hindi or English?", a: "Most teams prefer the summary and tasks in English for their task tools, with the original Hinglish quote kept alongside so nothing is lost in translation." },
      { q: "Does the transcript need to be in Devanagari?", a: "No. Transcripts can mix Devanagari and Latin script. What matters is that the tool understands both and that tasks come out in one consistent language." },
    ],
    related: ["turn-meeting-notes-into-action-items", "meeting-follow-up-email-template", "recording-meetings-consent-privacy"],
  },
];

/** Reading time from the actual text (about 220 words a minute). */
export const readingMinutes = (g: Guide) => {
  const words = [g.intro, ...g.sections.flatMap((s) => [s.h, ...(s.p ?? []), ...(s.list ?? []), ...(s.table ? [...s.table.head, ...s.table.rows.flat()] : [])]), ...g.faqs.flatMap((f) => [f.q, f.a])].join(" ").split(/\s+/).length;
  return Math.max(2, Math.round(words / 220));
};
export const guideBySlug = (s: string) => GUIDES.find((g) => g.slug === s);
