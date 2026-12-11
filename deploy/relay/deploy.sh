#!/usr/bin/env bash
# Deploy the Vertex AI Live relay to Cloud Run.
#
#   PROJECT=my-gcp-project APP_ORIGIN=https://app.example.com deploy/relay/deploy.sh
#
# Needs: gcloud logged in, billing on, and the same NEXTAUTH_SECRET the app uses (read from .env or the shell).
# APP_ORIGIN may be several origins separated by commas.
# Optional: REGION (default us-central1), SERVICE (default meetmind-live-relay).
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${PROJECT:?Set PROJECT to your Google Cloud project id}"
: "${APP_ORIGIN:?Set APP_ORIGIN to the public URL of the app, e.g. https://app.example.com}"
REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-meetmind-live-relay}"
SA_NAME="${SA_NAME:-live-relay}"
SA="$SA_NAME@$PROJECT.iam.gserviceaccount.com"

if [ -z "${NEXTAUTH_SECRET:-}" ] && [ -f .env ]; then
  NEXTAUTH_SECRET="$(grep -E '^NEXTAUTH_SECRET=' .env | head -1 | cut -d= -f2- | tr -d '"')"
fi
: "${NEXTAUTH_SECRET:?NEXTAUTH_SECRET not found in the shell or .env}"

echo "==> Enabling APIs"
gcloud services enable run.googleapis.com aiplatform.googleapis.com secretmanager.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project "$PROJECT"

echo "==> Service account $SA (Vertex AI user only)"
gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "$SA_NAME" --display-name "Live relay" --project "$PROJECT"
gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role roles/aiplatform.user --condition=None >/dev/null

echo "==> Secret NEXTAUTH_SECRET (shared with the app, signs tickets)"
if gcloud secrets describe live-relay-ticket-secret --project "$PROJECT" >/dev/null 2>&1; then
  printf %s "$NEXTAUTH_SECRET" | gcloud secrets versions add live-relay-ticket-secret --data-file=- --project "$PROJECT" >/dev/null
else
  printf %s "$NEXTAUTH_SECRET" | gcloud secrets create live-relay-ticket-secret --data-file=- --project "$PROJECT" >/dev/null
fi
gcloud secrets add-iam-policy-binding live-relay-ticket-secret --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor --project "$PROJECT" >/dev/null

echo "==> Staging build context"
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/scripts" "$STAGE/src/lib/gemini"
cp deploy/relay/Dockerfile "$STAGE/Dockerfile"
cp scripts/vertex-live-relay.ts "$STAGE/scripts/"
cp src/lib/gemini/vertex.ts "$STAGE/src/lib/gemini/"
node -e '
const p=require("./package.json");
const d=p.dependencies;
require("fs").writeFileSync(process.argv[1]+"/package.json",JSON.stringify({name:"live-relay",private:true,dependencies:{ws:d.ws,"google-auth-library":d["google-auth-library"],tsx:(p.devDependencies||{}).tsx||d.tsx}},null,2));
' "$STAGE"

echo "==> Deploying $SERVICE to Cloud Run ($REGION)"
gcloud run deploy "$SERVICE" --source "$STAGE" --project "$PROJECT" --region "$REGION" \
  --service-account "$SA" --allow-unauthenticated \
  --timeout 3600 --concurrency 80 --min-instances 1 --max-instances 10 \
  --set-env-vars "^@^GOOGLE_CLOUD_PROJECT=$PROJECT@GOOGLE_CLOUD_LOCATION=$REGION@VERTEX_LIVE_RELAY_ORIGINS=$APP_ORIGIN" \
  --set-secrets "NEXTAUTH_SECRET=live-relay-ticket-secret:latest"

URL="$(gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format 'value(status.url)')"
echo
echo "Relay is up: $URL"
echo "Add to the app's environment:"
echo "  GOOGLE_CLOUD_PROJECT=$PROJECT"
echo "  GOOGLE_CLOUD_LOCATION=$REGION"
echo "  VERTEX_LIVE_RELAY_URL=${URL/https:/wss:}"
