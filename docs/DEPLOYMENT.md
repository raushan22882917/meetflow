# Deployment (Google Cloud Run)

Production runs on Google Cloud: the app and the voice relay are Cloud Run services, data is in Cloud SQL (Postgres 16), secrets are in Secret Manager, and the voice model is Gemini Live on Vertex AI.

## Layout

| Resource | Name | Notes |
|---|---|---|
| Project | `meetmind-live-85314` | Region `us-central1` |
| App | Cloud Run `meetflow-app` | Custom domain `meetflow.autobot360.com`; min 1, max 10 instances; health probe `/api/health` |
| Relay | Cloud Run `meetmind-live-relay` | Service account `live-relay` with `roles/aiplatform.user` only |
| Database | Cloud SQL `meetmind-db` | Database `meetflow`, user `meetflow_app`; backups, point-in-time recovery, deletion protection |
| Secrets | Secret Manager `meetflow-*`, `live-relay-ticket-secret` | Injected as env vars |
| Monitoring | Uptime checks and alert policies | Email channel; 5xx-rate and health alerts |

The app's service account (`meetflow-app`) has `cloudsql.client` and `secretmanager.secretAccessor`.

## Prerequisites
- `gcloud` logged in, billing enabled on the project.
- A filled `.env` (see `.env.example`). Never commit it.
- DNS: a `CNAME meetflow -> ghs.googlehosted.com` record, and the domain verified for your Google account (Search Console TXT record).

## Deploy

```bash
# 1. Voice relay (first, so the app can point at it)
GOOGLE_CLOUD_PROJECT=meetmind-live-85314 APP_ORIGIN=https://meetflow.autobot360.com bash deploy/relay/deploy.sh

# 2. App (creates the DB and user, pushes secrets, builds and deploys)
GOOGLE_CLOUD_PROJECT=meetmind-live-85314 bash deploy/app/deploy.sh
```

Both scripts are safe to re-run. The app script reads `.env`, stores secret values in Secret Manager and plain values as environment variables. The container runs `prisma db push` on start, so schema changes apply on deploy.

## Domain mapping

```bash
gcloud beta run domain-mappings create --service meetflow-app --domain meetflow.autobot360.com --region us-central1
gcloud beta run domain-mappings describe --domain meetflow.autobot360.com --region us-central1   # wait for Ready
```

## OAuth redirect URIs
Each provider must list the production callback:
- Google: `/api/auth/callback/google`, `/api/integrations/google-calendar/callback`, `/api/integrations/sheets/callback`
- Other integrations: `/api/integrations/<provider>/callback` (Slack, Jira, Notion, Linear, GitHub, Todoist, ...)

## Operating

```bash
gcloud run services logs read meetflow-app --region us-central1 --limit 100          # logs
gcloud run revisions list --service meetflow-app --region us-central1                # revisions
gcloud run services update-traffic meetflow-app --to-revisions <REV>=100 --region us-central1   # roll back
gcloud sql backups list --instance meetmind-db                                       # backups
```

Check health: `curl https://meetflow.autobot360.com/api/health` should return `{"ok":true}`.

### Rotating secrets
Add a new version (`gcloud secrets versions add <name> --data-file=-`), then redeploy so instances restart. Rotating `NEXTAUTH_SECRET` also requires updating `live-relay-ticket-secret` and redeploying the relay, and signs everyone out.

### Restoring the database
Use point-in-time recovery to **clone** to a new instance (`gcloud sql instances clone`), check the data, then switch the app's connection. Do not restore over production without a clone.

## Cost
Roughly 60 to 75 USD a month with the always-on instances and the 1 vCPU database. Lower it by setting `--min-instances 0` (adds cold starts) or using a smaller database tier. Create a budget alert on the billing account.

## Other targets
`Dockerfile`, `docker-compose.yml`, `railway.json` and `vercel.json` remain for self-hosting and other platforms. The voice relay needs a host that supports long-lived WebSockets.
