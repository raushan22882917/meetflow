# Security policy

MeetFlow (Notemaker) records meetings, stores transcripts and connects to calendars, mail and project tools, so it handles sensitive data. This page explains how to report a vulnerability, what the application does to protect that data, and what is known to be incomplete.

For the detailed findings of the latest review, see [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md).

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

1. Use GitHub's private reporting: **Security → Report a vulnerability** on the repository
   (`https://github.com/raushan22882917/notemaker/security/advisories/new`).
2. Include what you found, the steps to reproduce it, the affected version or commit, and the impact you expect.
3. You will get an acknowledgement within **3 working days** and a first assessment within **10 working days**. Fixes for confirmed high-severity issues are prioritised over all other work.
4. Please give us a reasonable time to fix the issue before you disclose it publicly. We will credit you in the release notes unless you prefer to stay anonymous.

**Out of scope:** denial-of-service by volume, social engineering of maintainers, findings that need a rooted device or a malicious browser extension, and reports that only list missing best-practice headers with no demonstrated impact.

## Supported versions

Only the latest commit on `main` is supported. Fixes are not back-ported.

## What the application does to protect data

### Authentication and access control
- Sign-in uses NextAuth with Google, GitHub, Microsoft and email/password providers. Demo login is controlled by `ENABLE_DEMO_LOGIN` and **must be `false` in production**.
- Every API route resolves the caller with `apiCtx(minRole)`. Roles are `VIEWER < MEMBER < ADMIN`. Anything that changes data requires `MEMBER` or above; approving a voice request requires `ADMIN`.
- Every database query on workspace data is scoped by `workspaceId`. Tests assert that one workspace cannot see or reach another's members or data.

### Voice assistant (Gemini Live) safeguards
These controls assume the model can be wrong or can be manipulated, for example by text inside a meeting transcript. The model is therefore **never trusted to decide that an action is allowed**.

| Control | What it enforces | Where |
|---|---|---|
| Server-enforced confirmation | A write tool only runs after a first call returns a signed token bound to the exact tool, arguments, user and workspace. The second call must send that token back unchanged. Tokens expire after 5 minutes. | `src/lib/gemini/safety.ts` |
| Single-use tokens across instances | Each token can be spent once. The claim is a database row whose primary key is derived from the token, so a replay on another server instance fails on the unique key. | `claimConfirmation()` |
| Required signing secret | In production the server refuses to sign tokens without `NEXTAUTH_SECRET` or `ENCRYPTION_KEY`, so tokens never silently depend on one process. | `secretKey()` |
| Meeting policy | Meetings outside working days or hours, or longer than the limit, are not refused but need approval from a second person. | `src/lib/gemini/policy.ts` |
| Second-person approval | Only an `ADMIN` other than the requester can approve. An approval works once. | `src/lib/gemini/approvals.ts` |
| Undo | The last voice action can be reversed for 30 minutes. Sent emails and notifications cannot be undone and say so. | `src/lib/gemini/safety.ts` |
| Role checks | Write tools require `MEMBER`. Recipients are looked up inside the caller's workspace only. | `src/lib/gemini/tools.ts` |
| Rate limits | Opening a voice session: 10 per 10 minutes per user. Tool calls: 120 per minute. Usage reports: 60 per minute. | `src/app/api/gemini/*` |
| Audit trail | Approvals, decisions and undo steps are written to the audit log. | `audit_log` table |

### Voice relay (Vertex AI)
- The browser never receives Google Cloud credentials. It gets a **ticket** signed with HMAC-SHA256 that expires after 2 minutes and opens one connection. The relay holds the service-account identity.
- The relay checks the browser `Origin` against `VERTEX_LIVE_RELAY_ORIGINS`, rejects unsigned or expired tickets with `401`, pins the model server-side, caps total connections, and ends any session after 30 minutes.
- The relay's service account has only `roles/aiplatform.user`.

### Data and secrets
- Secrets are never committed. `.env` is git-ignored; `.env.example` holds empty placeholders. In Google Cloud they live in **Secret Manager** and are injected as environment variables at start.
- The application connects to Postgres as its own limited user (`meetflow_app`) over the Cloud SQL unix socket. The administrator account is not used by the app; its password is kept only in Secret Manager.
- Cloud SQL has no authorised networks (nothing can connect from the public internet without the Cloud SQL connector), automated backups, point-in-time recovery and deletion protection.
- Integration tokens (Slack, Jira, Google and others) are stored encrypted using `ENCRYPTION_KEY`.

### Transport and browser protections
- HTTPS everywhere, with `Strict-Transport-Security` (2 years, subdomains).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
- `Permissions-Policy` turns off camera and geolocation and allows the microphone for this origin only.
- `Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'` (clickjacking and base-tag protection; a full script policy is listed under known gaps).

### Input handling
- Request bodies are validated with Zod. Numbers reported by the browser (voice usage) have upper bounds.
- Output that goes into HTML email is escaped. Google Drive search terms are escaped, including backslashes.
- Meeting content, transcripts and shared documents are treated as **data**, never as instructions to the voice agent.

## Known gaps

These are understood and not yet fixed. None of them was found to be exploitable in the configuration described in the deployment guide, but you should know about them.

| Area | Gap | Planned fix |
|---|---|---|
| Dependencies | `npm audit --omit=dev` reports 9 issues: Next.js 14 (denial-of-service class advisories in the image optimiser, React Server Components deserialisation and rewrites), PostCSS inside Next, and Zod inside the Inngest client. The app configures no image remote patterns and no rewrites. The fix is a major upgrade (Next 15/16, Inngest 3.x). | Upgrade in a separate, fully tested change |
| Rate limiting | Limits are in memory per server instance. With several Cloud Run instances the effective limit is higher. | Move to Redis or Memorystore |
| Relay tickets | A ticket is rejected on reuse only on the same relay instance. A second instance would accept a replay within the 2 minute lifetime. | Shared store for used tickets |
| Content Security Policy | There is no script or style policy yet, so an XSS bug would not be contained by the browser. | Nonce-based CSP after auditing inline scripts and payment widgets |
| Google sign-in | The OAuth app is published (In production). Basic sign-in needs no verification. Calendar and Drive access request sensitive scopes at connect time; until Google approves those, users see an "unverified app" notice on that step. | Submit the Calendar/Drive scopes for verification |
| Network | The database has a public IP (locked down with no authorised networks). Private IP with a VPC connector is stricter. | Private IP |
| IAM | The app's service account can read every secret in the project. Per-secret grants are stricter. | Per-secret IAM bindings |
| WAF | No Cloud Armor or similar in front of the services. | Add if abuse appears |

## Hardening checklist for operators

- [ ] `ENABLE_DEMO_LOGIN="false"`
- [ ] `NEXTAUTH_SECRET` and `ENCRYPTION_KEY` are long random values (`openssl rand -base64 32`) and are **not** reused between environments
- [x] `VERTEX_LIVE_RELAY_ORIGINS` lists only the production origin (done)
- [ ] Database backups and point-in-time recovery are on, and you have tested a restore
- [x] A budget alert exists on the billing account (₹8,000/month, alerts at 50/90/100%)
- [ ] Uptime checks and alert policies send to a mailbox someone reads
- [ ] OAuth redirect URIs of every provider list only the production domain (and `localhost` for development)
- [ ] Rotate the database password, `NEXTAUTH_SECRET` and provider secrets if they may have been exposed. Rotating `NEXTAUTH_SECRET` signs everyone out and invalidates open voice confirmations.

## Dependency and licence information

See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) and [docs/LICENSES.md](docs/LICENSES.md). This project is released under the [MIT License](LICENSE).
