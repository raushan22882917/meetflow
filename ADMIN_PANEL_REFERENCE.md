# MeetFlow: reference for a central admin panel

Everything an admin panel needs to read and manage MeetFlow in production. **No secret values are in this file**: passwords and keys live in env files on the server, and you copy them yourself.

---

## 1. Production server

| What | Value |
|---|---|
| VPS IP | `142.93.221.187` (Ubuntu, DigitalOcean-style droplet) |
| SSH | `ssh root@142.93.221.187` (key-based, from your Mac) |
| Public URL | https://notemaker.autobot360.com |
| Health check | `GET https://notemaker.autobot360.com/api/health` → 200 |
| Reverse proxy | Caddy on the host → `127.0.0.1:3010` (automatic HTTPS) |
| App folder | `/opt/projects/notemaker` (plain copy of the code, **not** a git checkout) |
| Compose folder | `/opt/projects/notemaker/deploy` (`docker-compose.yml`, `app.env`, `worker.env`) |
| Code backups | `/opt/projects/notemaker-backup-<date>.tgz`, one per deploy |
| DB backups | `deploy/backup.sh` → `/opt/backups/notemaker/notemaker-<date>.sql.gz`, kept 14 days |
| Repo | GitHub `raushan22882917/notemaker`, branch `main` |

### Containers (`docker compose ps` in the compose folder)

| Service | Container | What it does | Port |
|---|---|---|---|
| `postgres` | `deploy-postgres-1` | Postgres 16, db `notemaker`, user `notemaker` | 5432, **Docker network only** |
| `app` | `deploy-app-1` | Next.js 14 web app + API; runs `prisma db push` on start | `127.0.0.1:3010 → 3000` |
| `bot-worker` | `deploy-bot-worker-1` | Self-hosted meeting bot (Playwright): joins Meet/Zoom/Teams | none |
| `discord-bot` | `deploy-discord-bot-1` | Discord voice-call recorder | none |

### Commands

```bash
# status / logs / restart
ssh root@142.93.221.187 'cd /opt/projects/notemaker/deploy && docker compose ps'
ssh root@142.93.221.187 'cd /opt/projects/notemaker/deploy && docker compose logs --tail=100 app'
ssh root@142.93.221.187 'cd /opt/projects/notemaker/deploy && docker compose restart app'

# deploy current local HEAD (backs up first)
cd /Volumes/RaushanSSD/Autobot360/meeting-ai-handle && git archive --format=tar HEAD | ssh root@142.93.221.187 'set -e; cd /opt/projects; tar czf notemaker-backup-$(date +%Y%m%d-%H%M).tgz --exclude=node_modules --exclude=.next notemaker; cd notemaker; tar xf -; cd deploy; docker compose up -d --build; docker compose ps'

# open a psql shell
ssh -t root@142.93.221.187 'cd /opt/projects/notemaker/deploy && docker compose exec postgres psql -U notemaker -d notemaker'
```

---

## 2. How an admin panel can reach the data

Postgres is **not** exposed to the internet (good). Pick one:

**A. SSH tunnel (simplest for a panel running on your machine or another server)**
1. On the VPS, publish Postgres to localhost only: in `docker-compose.yml` under `postgres:` add `ports: ["127.0.0.1:5433:5432"]`, then `docker compose up -d postgres`.
2. From the admin machine: `ssh -N -L 5433:127.0.0.1:5433 root@142.93.221.187`
3. Connect with `postgresql://notemaker:<your-local-db-password>@localhost:5433/notemaker`.
   Use a **read-only role** for the panel:
   ```sql
   CREATE ROLE admin_ro LOGIN PASSWORD '<choose one>';
   GRANT CONNECT ON DATABASE notemaker TO admin_ro;
   GRANT USAGE ON SCHEMA public TO admin_ro;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO admin_ro;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO admin_ro;
   ```

**B. Run the panel on the same VPS** as another compose service on the same network; use host `postgres:5432` and put it behind Caddy with its own subdomain + auth (e.g. `admin.autobot360.com`).

**C. Add a super-admin API to MeetFlow** (`/api/admin/*`, guarded by an `ADMIN_API_KEY` env var). Best if the panel must *change* things (plans, suspend users) and you want the app's own validation and audit log to apply. Not built yet.

Note: the public REST API (`/api/v1/*`) is **per workspace** (key `af_…`, header `Authorization: Bearer af_…`, scopes `read`/`write`). It can't see across workspaces, so it's not enough for a central panel on its own.

---

## 3. Data model (Prisma, `prisma/schema.prisma`)

Table names equal model names (Prisma default, quoted in SQL: `"User"`, `"Workspace"` …). IDs are cuid strings.

### Core / tenancy
| Model | Key fields | Notes |
|---|---|---|
| `User` | id, name, email (unique), emailVerified, timezone, phone, passwordHash, slackUserId, createdAt | Never show `passwordHash`, `icsKey` |
| `Account`, `Session`, `VerificationToken` | NextAuth tables | Google / Microsoft (Azure AD) / GitHub / password login |
| `Workspace` | id, name, slug (unique), **plan** (FREE/PRO/BUSINESS), settings (JSON), createdAt | The tenant |
| `Membership` | workspaceId, userId, **role** (ADMIN/MEMBER/VIEWER), externalIds | unique (workspaceId, userId) |
| `Invite` | workspaceId, email, role, token, createdAt | Pending invites |

### Billing
| Model | Key fields |
|---|---|
| `Subscription` | workspaceId (unique), plan, provider (`stripe`/`razorpay`/`paypal`), customerId, subscriptionId, status, seats, currentPeriodEnd |
| `PaymentEvent` | id = `<provider>:<event id>`, type, createdAt (webhook dedupe log) |

### Meetings & output
| Model | Key fields |
|---|---|
| `Meeting` | workspaceId, organizerId, title, type, source (UPLOAD/TRANSCRIPT/BOT), **status** (SCHEDULED/RECORDING/PROCESSING/REVIEW/DONE/FAILED), scheduledAt, startedAt, durationSec, language, meetingUrl, botProvider (recall/self), summary, fullNotes, **aiTokens**, **error**, createdAt |
| `Transcript`, `TranscriptSegment` | transcript text and timed segments per meeting |
| `Decision` | decisions extracted per meeting |
| `NoteVersion`, `Comment` | note history, comments |

### Tasks
| Model | Key fields |
|---|---|
| `Task` | workspaceId, meetingId, title, **status** (PENDING_REVIEW/TODO/IN_PROGRESS/DONE/REJECTED), priority (LOW/MEDIUM/HIGH), ownerId, due, confidence, needsReview, project, completedAt, createdAt |
| `TaskView`, `TaskProperty`, `TaskDatabase`, `TaskTemplate` | Notion-style task database config |
| `Reminder` | kind (BEFORE_DUE/DUE_TODAY/OVERDUE_NUDGE/ESCALATION/DIGEST), channel (EMAIL/SLACK/TEAMS/WHATSAPP) |
| `Project` | projects per workspace |

### Integrations & developer
| Model | Notes |
|---|---|
| `Integration` | connected tools per workspace (tokens are **encrypted** with `ENCRYPTION_KEY`; never display) |
| `ExternalTaskLink` | task ↔ Jira/Asana/Notion/… item |
| `ApiKey` | name, prefix (safe to show), hash, scopes, lastUsedAt, revokedAt |
| `WebhookEndpoint` | url, events, active, failures, lastStatus, lastAt (`secret` never display) |
| `Automation`, `AutomationRun` | Team Pro automations |
| `DiscordLink`, `DiscordLinkCode`, `BotAccount`, `KnowledgeDoc`, `Notification` | misc |

### Audit
| Model | Key fields |
|---|---|
| `AuditLog` | workspaceId, actorId, action (e.g. `member.invite_revoked`, `meeting.fullnotes`), entity, entityId, meta, createdAt |

---

## 4. Plans (`src/lib/plans.ts`)

| Plan key | Name | INR / mo · yr | USD / mo · yr | Seats | Recording min / mo | AI questions | Integrations | History |
|---|---|---|---|---|---|---|---|---|
| `FREE` | Free | 0 | 0 | 1 | 60 | 5 | 0 | 30 days |
| `PRO` | Pro | 999 · 9,990 | 12 · 120 | 1 | 480 | 100 | 3 | unlimited |
| `BUSINESS` | Team Pro | 2,999 · 29,990 | 36 · 360 | 5 | 1,500 | 500 | unlimited | unlimited |

Pro adds WhatsApp and personal analytics; Team Pro adds team analytics and automations. Changing a workspace's plan by hand = update `Workspace.plan` (and `Subscription.plan` if a subscription row exists).

---

## 5. Useful admin queries

```sql
-- signups per day (last 30 days)
SELECT date_trunc('day', "createdAt") d, count(*) FROM "User" WHERE "createdAt" > now() - interval '30 days' GROUP BY 1 ORDER BY 1;

-- workspaces with plan, members, meetings
SELECT w.id, w.name, w.plan, w."createdAt",
  (SELECT count(*) FROM "Membership" m WHERE m."workspaceId" = w.id) members,
  (SELECT count(*) FROM "Meeting" mt WHERE mt."workspaceId" = w.id) meetings
FROM "Workspace" w ORDER BY w."createdAt" DESC;

-- paying customers
SELECT w.name, s.plan, s.provider, s.status, s.seats, s."currentPeriodEnd"
FROM "Subscription" s JOIN "Workspace" w ON w.id = s."workspaceId" WHERE s.plan <> 'FREE';

-- failed meetings (bot / processing problems)
SELECT id, "workspaceId", title, source, "botProvider", error, "createdAt" FROM "Meeting" WHERE status = 'FAILED' ORDER BY "createdAt" DESC LIMIT 50;

-- AI usage per workspace this month
SELECT "workspaceId", sum("aiTokens") tokens, count(*) meetings FROM "Meeting" WHERE "createdAt" >= date_trunc('month', now()) GROUP BY 1 ORDER BY 2 DESC NULLS LAST;

-- tasks kept vs made (all workspaces)
SELECT status, count(*) FROM "Task" GROUP BY status;

-- recent admin-relevant actions
SELECT "createdAt", "workspaceId", "actorId", action, entity, "entityId" FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 100;
```

---

## 6. Environment variables (names only)

Set in `deploy/app.env` (web app) and `deploy/worker.env` (bots). Values are secrets: read them on the server, never paste into chat or commit.

| Area | Variables |
|---|---|
| Core | `APP_URL`, `DATABASE_URL` (set by compose), `ENCRYPTION_KEY`, `CRON_SECRET`, `ENABLE_INTERNAL_CRON`, `WORKER_SECRET`, `ENABLE_DEMO_LOGIN` (must be off in prod) |
| Auth (NextAuth) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AZURE_AD_CLIENT_ID`, `AZURE_AD_CLIENT_SECRET`, `AZURE_AD_TENANT_ID`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` |
| AI | `AI_PROVIDER`, `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `OPENAI_MODEL`, `SARVAM_API_KEY`, `SARVAM_MODEL`, `SARVAM_STT_*` |
| Meeting bot | `BOT_PROVIDER`, `RECALL_API_KEY`, `RECALL_REGION`, `RECALL_WEBHOOK_SECRET`, `BOT_ACCOUNT_EMAIL`, `GOOGLE_STORAGE_STATE_B64`, `ACTIONFLOW_URL`, `ACTIONFLOW_KEY`, `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID` |
| Email | `RESEND_API_KEY` or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`; `EMAIL_FROM`, `SUPPORT_EMAIL` |
| WhatsApp | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_WA_TEMPLATE_SID` |
| Payments | PayPal: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`/`PAYPAL_MODE`, `PAYPAL_WEBHOOK_ID`; Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_*`; Stripe: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO` |
| Integrations | `ENABLED_INTEGRATIONS`, `LINEAR_WEBHOOK_SECRET`, `TODOIST_CLIENT_SECRET`, `AF_WEBHOOK_SECRET` |
| Jobs | `INNGEST_EVENT_KEY` |

---

## 7. App endpoints worth knowing

| Endpoint | Auth | Use in admin panel |
|---|---|---|
| `GET /api/health` | none | uptime check |
| `GET /api/v1/openapi.json` | none | full public API spec |
| `/api/v1/meetings`, `/tasks`, `/decisions`, `/members`, `/summary` | `Bearer af_…` (one workspace) | per-workspace data |
| `POST /api/cron/[job]` | `Bearer $CRON_SECRET` | trigger scheduled jobs manually |
| `/api/webhooks/{paypal,razorpay,stripe,recall}` | provider signatures | payment / bot events (don't call by hand) |
| `/api/mcp` | API key | MCP server for assistants |

---

## 8. Stack

Next.js 14 (App Router) · TypeScript · Tailwind · Prisma 5 + Postgres 16 · NextAuth · Playwright meeting bot · Docker Compose · Caddy. Local dev: `npm run dev` on port 3000; tests `npx vitest run`; typecheck `npx tsc --noEmit`.
