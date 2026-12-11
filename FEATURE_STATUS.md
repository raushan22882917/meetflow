# Notemaker: real feature status (checked against the code, 2026-11-14)

Status of every item in the 94-item spec, verified by reading the code, not taken from the spec's own "Existing" labels.

**Legend:** ✅ Built · 🟡 Partly built (what's missing is noted) · ⬜ Not built

**Score (94 items): 29 built · 32 partly built · 33 not built**

---

## 1. Meeting capture (6 ✅ · 2 🟡 · 3 ⬜)
| # | Feature | Status | Notes from the code |
|---|---|---|---|
| 1.1 | Meeting bot | ✅ | Meet, Zoom, Teams; visible name; consent notice; self-hosted worker or Recall.ai; retries joining up to 3 times |
| 1.2 | Discord recording | ✅ | `discord-bot` container |
| 1.3 | Calendar auto-join | ✅ | Google Calendar on; **Outlook Calendar code also exists** (`src/lib/calendar.ts`) but isn't in the enabled list |
| 1.4 | Join now | ✅ | Paste link on dashboard |
| 1.5 | Recording uploads | ✅ | Upload audio or paste transcript |
| 1.6 | Live status | 🟡 | Statuses: Scheduled, Recording, Processing, Review, Done, Failed. No separate "Joining" or "Transcribing" state in the database |
| 1.7 | Bot controls | ✅ | Stop, reply mode (off / files / any), custom instructions |
| 1.8 | Recording playback & video intelligence | ⬜ | No audio/video player, clips, chapters or screenshots. Audio isn't kept by default (`KEEP_AUDIO`) |
| 1.9 | In-person recording (mobile) | ⬜ | No mobile app |
| 1.10 | Multilingual | 🟡 | English, Hindi, Hinglish only. No auto-detect for other Indian languages, no translation |
| — | Video intelligence | ⬜ | Counted with 1.8 in the spec's tracker; nothing beyond the transcript |

## 2. AI intelligence (1 ✅ · 5 🟡 · 4 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 2.1 | Summaries | 🟡 | Summary, executive summary, key points, decisions, open questions, risks. **No short / standard / detailed choice** |
| 2.2 | Meeting-type extraction | ✅ | 9 types (general, stand-up, planning, sales, discovery, interview, support, 1:1, retro) |
| 2.3 | Decision extraction | 🟡 | Stores text, who decided, timestamp, meeting. **No title, quote, project, confidence or status fields** |
| 2.4 | Question extraction | 🟡 | Open questions list only; no asker/answerer, no answered/unanswered tracking |
| 2.5 | Risk detection | 🟡 | Risks list only; no severity, owner or resolution status |
| 2.6 | Contradiction detection | ⬜ | |
| 2.7 | Topic extraction | ⬜ | Meeting type exists, but no topic tags or filtering |
| 2.8 | Sentiment insights | ⬜ | |
| 2.9 | Meeting effectiveness score | ⬜ | |
| 2.10 | AI quality evaluation | 🟡 | Tasks carry a confidence score and the review queue records approvals/rejections. **No accuracy dashboard** |

## 3. Live copilot (0 ✅ · 1 🟡 · 6 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 3.1 | Live AI chat | ⬜ | Ask AI works only after the meeting |
| 3.2 | Suggested answers | ⬜ | |
| 3.3 | Unanswered question detection (live) | ⬜ | |
| 3.4 | Smart meeting suggestions | ⬜ | |
| 3.5 | Historical context during meetings | ⬜ | |
| 3.6 | Private copilot | ⬜ | |
| 3.7 | Custom copilot instructions | 🟡 | The bot can answer questions in the meeting chat from your files, with host instructions. Not a private copilot |

## 4. Notes and documents (3 ✅ · 2 🟡 · 1 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 4.1 | Quick notes | ✅ | |
| 4.2 | Full notes editor | ✅ | Slash menu, markdown, drag, toggles, to-dos, autosave, versions, AI first draft |
| 4.3 | Transcript viewer | 🟡 | Speakers, timestamps, search, export (txt/md/docx/srt/vtt/json). **No editing, no jump-to-audio** (no player) |
| 4.4 | Comments | ✅ | Comments + highlights with @mentions (mentions go to the inbox). **No replies or resolve** |
| 4.5 | AI document generation (PRD, proposal…) | ⬜ | Only recap email and full notes |
| 4.6 | Meeting sharing (public links) | 🟡 | Copy / email recap only. **No share links, expiry or external access** |

## 5. Tasks and decisions (5 ✅ · 2 🟡 · 2 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 5.1 | Automatic action items | ✅ | Owner, due, priority, quote, timestamp, confidence; never guesses |
| 5.2 | Approval queue | ✅ | Review page, approve/reject, bulk |
| 5.3 | Task database | ✅ | Board/table/list, views, custom props/statuses, tags, assignees, sub-tasks, checklists, templates, bulk + undo, recurring, snooze |
| 5.4 | Project management | 🟡 | Name, description, colour, archive. **No project owner, deadline or progress tracking** |
| 5.5 | Decision log | ✅ | Searchable, who decided, meeting, date |
| 5.6 | Decision lifecycle | ⬜ | |
| 5.7 | Commitment tracking | ✅ | Effectively built: every spoken promise becomes a task with owner, due date, quote and status; weekly "promises made vs kept" |
| 5.8 | Dependencies | ⬜ | Sub-tasks only (`parentId`); no blocked-by |
| 5.9 | Task verification | 🟡 | Two-way sync marks a task done when it's closed in Jira/Asana/etc. No PR-merged / document-approved checks |

## 6. Follow-ups (3 ✅ · 2 🟡 · 1 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 6.1 | Smart reminders | ✅ | Before due, due day, overdue nudge, escalation (hours configurable, default 48), quiet hours |
| 6.2 | Notification channels | ✅ | Email, Slack, Teams, WhatsApp, in-app inbox |
| 6.3 | Weekly digest | ✅ | Plus agenda emails before recurring meetings (`src/lib/agenda.ts`) |
| 6.4 | Follow-up generator | 🟡 | Recap email only; no customer follow-up / status-request templates |
| 6.5 | Follow-up tracking | ⬜ | No tracking of whether an email was sent or answered |
| 6.6 | Escalation workflows | 🟡 | One escalation step (owner → organizer). **No multi-level rules (2/5/7 days → PM → admin)** |

## 7. Company memory (2 ✅ · 3 🟡 · 2 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 7.1 | Ask AI | ✅ | Across transcripts and knowledge files |
| 7.2 | Source citations | ✅ | Answers return cited source chunks and a confidence level |
| 7.3 | Cross-meeting memory | 🟡 | Ask AI searches many meetings, but no project timeline summary |
| 7.4 | Knowledge graph | ⬜ | |
| 7.5 | Semantic search | 🟡 | **Keyword search** (BM25 for Ask AI, exact/phrase + `speaker:` for Search). No embeddings / search by meaning |
| 7.6 | Knowledge base | 🟡 | Upload pdf/pptx/docx/text, delete, used by the bot. No folders or per-file access control |
| 7.7 | Memory timeline | ⬜ | |

## 8. AI agents and automation (0 ✅ · 2 🟡 · 6 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 8.1 | Specialized agents | ⬜ | |
| 8.2 | Agent builder | ⬜ | |
| 8.3 | Workflow automation | 🟡 | Rules with conditions + actions and a run log. **Only two triggers: `meeting.processed`, `task.created`** (correction to my earlier list, which overstated this) |
| 8.4 | Advanced triggers | ⬜ | |
| 8.5 | Workflow actions | 🟡 | Basic actions exist; no CRM, GitHub issue, document generation or approval actions |
| 8.6 | Human approvals | ⬜ | (Task review queue is the only approval step) |
| 8.7 | Automation templates | ⬜ | |
| 8.8 | Execution history | ⬜ | Automation runs are logged; there are no agents to log |

## 9. Analytics (1 ✅ · 3 🟡 · 4 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 9.1 | Personal analytics | 🟡 | Promises made vs kept, open/overdue tasks. No meeting-hours breakdown |
| 9.2 | Team analytics | 🟡 | Team Pro; completion by person. No per-department view |
| 9.3 | Speaker analytics | ✅ | Talk time, share, turns, questions, longest monologue per meeting (`src/lib/insights.ts`) |
| 9.4 | Project intelligence | ⬜ | |
| 9.5 | Sales intelligence | ⬜ | (Sales meeting type extracts objections, but no dashboard) |
| 9.6 | Customer intelligence | ⬜ | |
| 9.7 | Executive dashboard | ⬜ | |
| 9.8 | Scheduled reports | 🟡 | Weekly digest + recurring-meeting agenda only |

## 10. Integrations and developer (5 ✅ · 4 🟡 · 2 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 10.1 | Task integrations | ✅ | 10 built; **6 switched on** (Jira, Asana, Trello, Notion, ClickUp, Sheets); Linear, Monday, GitHub, Todoist built but off |
| 10.2 | Communication integrations | ✅ | Slack, Teams, WhatsApp on; Discord, Google Chat, Telegram built but off |
| 10.3 | Calendar integrations | 🟡 | Google on, Outlook built but off, `.ics` task feed. No Apple Calendar |
| 10.4 | CRM integrations | ⬜ | No Salesforce/HubSpot/Zoho/Pipedrive |
| 10.5 | Email integrations (Gmail/Outlook mail) | ⬜ | Sends email via Resend/SMTP only |
| 10.6 | REST API | 🟡 | Meetings, tasks, decisions, members, summary + OpenAPI. No transcripts/notes/projects/knowledge/automations endpoints, no idempotency keys or usage dashboard |
| 10.7 | Webhooks | ✅ | 4 events, HMAC-signed, failure count + last status. No full delivery log |
| 10.8 | MCP server | ✅ | Tools: workspace summary, list/get/create/update/complete task, list/get meeting, add meeting from transcript, search decisions, list members. Missing: transcript, knowledge, project tools |
| 10.9 | Integration marketplace | 🟡 | `/connect` pages per tool + in-app Integrations page with connect/disconnect |
| 10.10 | Integration health | 🟡 | Test-connection and sync routes exist; no health dashboard, retry history or manual resync UI |
| 10.11 | Zapier, Make, n8n | ✅ | Through API + webhooks; no ready-made templates |

## 11. Administration (3 ✅ · 6 🟡 · 2 ⬜)
| # | Feature | Status | Notes |
|---|---|---|---|
| 11.1 | Workspace management | 🟡 | Create + switch + settings. **No workspace delete or rename UI verified** |
| 11.2 | Team management | ✅ | Invite, resend, revoke, change role, remove member, seat count |
| 11.3 | Advanced roles | ⬜ | Admin / Member / Viewer only |
| 11.4 | Audit logs | 🟡 | Key actions logged (invites, roles, notes, etc.). No login or recording-access logging |
| 11.5 | Enterprise security (SSO/SAML, SCIM, MFA) | ⬜ | OAuth logins only |
| 11.6 | Consent management | 🟡 | Consent notice in meeting chat; no per-participant consent records |
| 11.7 | Data management | 🟡 | Export my data, export workspace, delete account, retention days setting. No deletion-completion tracking |
| 11.8 | Billing | 🟡 | 3 plans, monthly/annual, PayPal/Razorpay/Stripe, usage limits. **No invoices page, coupons, trials or dunning** |
| 11.9 | Usage analytics | 🟡 | Recording minutes, AI questions, seats per month; `aiTokens` stored per meeting. No cost dashboard |
| 11.10 | Onboarding | ✅ | Onboarding flow exists |
| 11.11 | Public website & docs | ✅ | Landing, pricing, integrations, guides, docs, status, legal, sitemap, robots, llms.txt. No changelog, case studies, help center |

---

## What I'd build first (fits the spec's own P0 list, smallest first)

1. **Recording playback + jump-to-timestamp** (keep audio, add a player synced to the transcript). Foundation for clips/chapters later.
2. **Richer decisions & risks** (quote, confidence, status/severity, owner): small schema change + extraction prompt update; unlocks decision lifecycle.
3. **More automation triggers** (`task.overdue`, `task.completed`, `decision.created`, `risk.detected`) + multi-level escalation rules.
4. **Semantic search** with pgvector embeddings, then cross-meeting timelines on top.
5. **Meeting share links** (expiring, view-only).
6. **Live copilot (private)**: biggest differentiator, also the biggest build (needs live transcript streaming from the bot worker).
