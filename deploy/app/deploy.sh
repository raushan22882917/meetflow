#!/usr/bin/env bash
# Deploy the app to Cloud Run, with Cloud SQL Postgres and Secret Manager.
#
#   PROJECT=my-project DB_PASSWORD=... APP_URL=https://meetflow.autobot360.com deploy/app/deploy.sh
#
# Reads settings from .env. Secret-looking values go to Secret Manager, the rest become plain env vars.
# Expects the Cloud SQL instance (default name meetmind-db) to exist. DATABASE_URL, APP_URL and NEXTAUTH_URL are set here.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${PROJECT:?Set PROJECT}"; : "${DB_PASSWORD:?Set DB_PASSWORD (password for the meetflow_app database user)}"; : "${APP_URL:?Set APP_URL}"
REGION="${REGION:-us-central1}"; SERVICE="${SERVICE:-meetflow-app}"; INSTANCE="${INSTANCE:-meetmind-db}"; DB_NAME="${DB_NAME:-meetflow}"
SA_NAME="${SA_NAME:-meetflow-app}"; SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"
CONN="$PROJECT:$REGION:$INSTANCE"
G="gcloud --project $PROJECT --quiet"

echo "==> APIs"; $G services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com sqladmin.googleapis.com
echo "==> Service account"
$G iam service-accounts describe "$SA" >/dev/null 2>&1 || $G iam service-accounts create "$SA_NAME" --display-name "MeetFlow app"
for r in roles/cloudsql.client roles/secretmanager.secretAccessor roles/aiplatform.user; do
  $G projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role "$r" --condition=None >/dev/null
done
echo "==> Database $DB_NAME"
$G sql databases describe "$DB_NAME" --instance "$INSTANCE" >/dev/null 2>&1 || $G sql databases create "$DB_NAME" --instance "$INSTANCE"
# Dedicated app user (owns the database); the postgres admin user is not used by the app.
$G sql users describe meetflow_app --instance "$INSTANCE" >/dev/null 2>&1 \
  && $G sql users set-password meetflow_app --instance "$INSTANCE" --password "$DB_PASSWORD" >/dev/null \
  || $G sql users create meetflow_app --instance "$INSTANCE" --password "$DB_PASSWORD" >/dev/null

echo "==> Env and secrets from .env"
PLAIN="$(mktemp)"; SECRETS=""; trap 'rm -f "$PLAIN"' EXIT
python3 - "$PLAIN" > /tmp/.meetflow-secret-keys <<'PY'
import re, sys, json
plain = {}; secret_keys = []
PLAIN_KEYS = {"GEMINI_MODEL","GEMINI_LIVE_MODEL","GEMINI_EMBED_MODEL","SMTP_HOST","SMTP_PORT","EMAIL_FROM","PAYPAL_ENV","ENABLE_DEMO_LOGIN","GOOGLE_CLOUD_PROJECT","GOOGLE_CLOUD_LOCATION","VERTEX_LIVE_RELAY_URL","VERTEX_LIVE_MODEL","GEMINI_LIVE_BACKEND"}
SKIP = {"DATABASE_URL","APP_URL","NEXTAUTH_URL","GOOGLE_APPLICATION_CREDENTIALS","VERTEX_LIVE_RELAY_ORIGINS"}
secrets = {}
for line in open(".env"):
    m = re.match(r'^([A-Z][A-Z0-9_]*)=(.*)$', line.rstrip("\n"))
    if not m: continue
    k, v = m.group(1), m.group(2).strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'": v = v[1:-1]
    if not v or k in SKIP: continue
    (plain if k in PLAIN_KEYS else secrets)[k] = v
json.dump({"plain": plain, "secrets": secrets}, open(sys.argv[1], "w"))
print(" ".join(secrets))
PY
SECRET_KEYS="$(cat /tmp/.meetflow-secret-keys)"; rm -f /tmp/.meetflow-secret-keys
for k in $SECRET_KEYS; do
  name="meetflow-$(echo "$k" | tr 'A-Z_' 'a-z-')"
  val="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["secrets"][sys.argv[2]],end="")' "$PLAIN" "$k")"
  if $G secrets describe "$name" >/dev/null 2>&1; then printf %s "$val" | $G secrets versions add "$name" --data-file=- >/dev/null
  else printf %s "$val" | $G secrets create "$name" --data-file=- >/dev/null; fi
  SECRETS="$SECRETS,$k=$name:latest"
done
printf %s "postgresql://meetflow_app:$DB_PASSWORD@localhost/$DB_NAME?host=/cloudsql/$CONN" > "$PLAIN.db"
$G secrets describe meetflow-database-url >/dev/null 2>&1 && $G secrets versions add meetflow-database-url --data-file="$PLAIN.db" >/dev/null || $G secrets create meetflow-database-url --data-file="$PLAIN.db" >/dev/null
rm -f "$PLAIN.db"; SECRETS="$SECRETS,DATABASE_URL=meetflow-database-url:latest"

python3 -c 'import json,sys;d=json.load(open(sys.argv[1]))["plain"];d["APP_URL"]=sys.argv[2];d["NEXTAUTH_URL"]=sys.argv[2];json.dump(d,open(sys.argv[1]+".env.json","w"))' "$PLAIN" "$APP_URL"
trap 'rm -f "$PLAIN" "$PLAIN.env.json"' EXIT

echo "==> Deploying $SERVICE"
$G run deploy "$SERVICE" --source . --region "$REGION" --service-account "$SA" --allow-unauthenticated \
  --add-cloudsql-instances "$CONN" --memory 2Gi --cpu 2 --timeout 3600 --min-instances 1 --max-instances 10 --concurrency 80 --cpu-boost \
  --startup-probe "httpGet.path=/api/health,httpGet.port=8080,initialDelaySeconds=5,timeoutSeconds=5,periodSeconds=10,failureThreshold=30" \
  --liveness-probe "httpGet.path=/api/health,httpGet.port=8080,timeoutSeconds=5,periodSeconds=30,failureThreshold=3" \
  --env-vars-file "$PLAIN.env.json" --set-secrets "${SECRETS#,}"
echo; $G run services describe "$SERVICE" --region "$REGION" --format 'value(status.url)'
