# Security review: voice assistant, Vertex relay and Cloud deployment

**Date:** 11 December 2026
**Scope:** the Gemini voice assistant (`src/lib/gemini/*`, `src/app/api/gemini/*`), the Google Workspace file integration, the Vertex AI relay (`scripts/vertex-live-relay.ts`), the deploy scripts (`deploy/*`), the Google Cloud resources they create, dependency vulnerabilities and licences.
**Method:** manual code review, `npm audit`, review of IAM roles and Cloud SQL settings, live tests against the deployed relay and app, and the automated test suite.
**Not covered:** the rest of the product (older integrations, billing webhooks, the meeting bot worker, the `control/` admin panel). They were not changed by this work and were not re-reviewed.

This is an internal review by the developer and an AI assistant, not an independent penetration test.

## Summary

| Severity | Found | Fixed | Remaining |
|---|---|---|---|
| High | 3 | 3 | 0 |
| Medium | 5 | 4 | 1 |
| Low | 4 | 4 | 0 |
| Dependency advisories | 13 (2 critical, 5 high) | 4 | 9 (see below) |

## Findings and status

### High

| # | Finding | Risk | Status |
|---|---|---|---|
| H1 | **Backups were disabled** on the production Cloud SQL instance, with no deletion protection. | One mistake or failure would lose all data with no way back. | **Fixed.** Daily backups (14 kept), point-in-time recovery, deletion protection, and a manual baseline backup. |
| H2 | **Confirmation tokens could be replayed across server instances.** Single-use tracking lived in each process's memory, and the signing secret fell back to a random per-process value. With several Cloud Run instances a spent token was accepted again elsewhere, and tokens issued on one instance failed on another. | The "confirm before acting" safeguard for sending mail, cancelling meetings and creating tasks could be bypassed by replay. | **Fixed.** Spent tokens are recorded in the database under a key derived from the token (atomic, first writer wins). In production the server refuses to sign without a configured secret. Tests added. |
| H3 | **The application connected to the database as the `postgres` administrator.** | A single SQL injection or code bug would have full control of the database server. | **Fixed.** The app uses `meetflow_app`, which owns only its database. The admin password is held in Secret Manager and not used by the app. |

### Medium

| # | Finding | Risk | Status |
|---|---|---|---|
| M1 | No rate limit on opening voice sessions or running voice tools. | A signed-in user could open many paid Gemini Live sessions or hammer tools. | **Fixed.** 10 sessions per 10 minutes, 120 tool calls per minute, 60 usage reports per minute, per user. |
| M2 | The usage endpoint accepted unbounded numbers from the browser and let any workspace member overwrite another member's session record. | Poisoned cost analytics, database errors, tampering with another user's usage. | **Fixed.** Upper bounds on every field, and only the session's owner can update it. |
| M3 | The relay accepted unlimited connections, allowed a ticket to be reused, and had no maximum session length. | Resource exhaustion and unbounded spend through one stolen ticket. | **Fixed.** Connection cap (default 200), 30 minute session limit, one use per ticket per instance. |
| M4 | The app's service account held `roles/aiplatform.user`, which it does not use. | Needless blast radius if the app were compromised. | **Fixed.** Role removed from the account and from the deploy script. |
| M5 | Rate limits and relay ticket tracking are per instance. | Limits are higher than configured when several instances run. | **Open.** Documented in `SECURITY.md`. Needs a shared store. |

### Low

| # | Finding | Status |
|---|---|---|
| L1 | Google Drive search escaped quotes but not backslashes, and the term had no length limit. | **Fixed.** |
| L2 | Tool names in the voice tool route had no length limit. | **Fixed.** |
| L3 | No `Content-Security-Policy`, no `Cross-Origin-Opener-Policy`, and no explicit microphone policy. | **Fixed (partly).** Added `frame-ancestors`, `base-uri`, `object-src`, COOP and a microphone policy. A full script policy is open (see `SECURITY.md`). |
| L4 | Local scratch files held database passwords after deployment. | **Fixed.** Removed. |

### Reviewed and found sound
- **Approvals.** Only an `ADMIN` who is not the requester can decide; a decided approval cannot be decided again; an approval is consumed on use.
- **Workspace isolation.** Recipient and meeting lookups are scoped to the caller's workspace. A test fails if a tool does a global user lookup.
- **Confirmation binding.** A token fails if the tool, any argument, the user or the workspace differs, or if it is older than 5 minutes.
- **Prompt-injection posture.** Write actions cannot be unlocked by text the model reads, because the token is minted and checked by the server.
- **Relay authentication.** Forged, expired and missing tickets get `401`. A wrong browser origin gets `403`.
- **Secrets.** A scan of the diff and of new files for API keys, private keys and tokens found none. `.env` is git-ignored.

## Dependency vulnerabilities

`npm audit fix` resolved 4 of 13. The 9 that remain need major upgrades:

| Package | Severity | Why it remains | Exposure in this app |
|---|---|---|---|
| `next` 14.2 | critical (several advisories) | Fix is Next 16, a breaking upgrade | The advisories concern denial of service through the image optimiser's remote patterns, React Server Components request deserialisation, and request smuggling in rewrites. The app defines no image remote patterns and no rewrites. Denial of service remains possible through the deserialisation issue. |
| `postcss` (inside Next) | high | Comes with Next | Build-time tool. Affects processing of untrusted CSS, which the app does not do at runtime. |
| `inngest`, `zod` (inside it) | high | Fix is a breaking Inngest upgrade | Memory exhaustion on oversized validated collections, inside the background-job client. |
| `nodemailer`, `gaxios`, `glob`, others | moderate | Transitive | Low exposure. |

**Recommendation:** schedule an upgrade to a supported Next.js release and Inngest 3.x as its own change with a full regression run, then re-run `npm audit`.

## Residual risks, ranked

1. Next.js 14 advisories (denial of service) until the major upgrade.
2. No script-level CSP: an XSS bug would not be contained by the browser.
3. Per-instance rate limits and ticket tracking.
4. Calendar and Drive scopes are not yet verified by Google, so connecting them shows an "unverified app" notice.
5. Public database IP (no authorised networks, so unreachable without the connector) and project-wide secret access for the app account.

## How to re-run these checks

```bash
npm test                      # 353 tests, including replay, tampering and workspace-isolation cases
npx tsc --noEmit -p .         # type check
npm audit --omit=dev          # known vulnerabilities in production dependencies
git diff | grep -nE "GOCSPX-|AIza|sk_live|BEGIN .*PRIVATE KEY|ghp_|xox[bp]-"   # secret scan before committing
```

## Update: Next.js 16 upgrade

Next.js 14.2 was upgraded to **16.5.1** (React 19) on branch `chore/upgrade-next`. This cleared the critical `next` and the high `postcss` advisories. `npm audit --omit=dev` now reports 7 issues (5 moderate, 2 high), none critical:

| Package | Severity | Note |
|---|---|---|
| `inngest` / `zod` 3.25 | high | Zod 3 is bundled inside the Inngest client; the fix is in Zod 4, which Inngest does not yet use. Exposure: memory use when validating oversized collections inside background-job payloads. |
| `glob`, `minimatch`, `rimraf`, `gaxios`, `gcp-metadata` | moderate | Transitive; fixes are breaking or not yet released. |

Code changes needed by the upgrade: request APIs (`cookies`, route `params`) are now async. `handler()` and `v1()` resolve route params for every API route (covered by `tests/api-handler-params.test.ts`); `viewerTz()` is async. The build uses `--webpack` because the project customises webpack.
