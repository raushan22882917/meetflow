# Credentials you need (and how to get each one)

Production URL: `https://notemaker.autobot360.com`. Set every variable on the Railway service (`railway variable set --service actionflow KEY=value`), then redeploy.

**Already working with no credentials:** email + password sign-up and login (email delivery uses your SMTP mailbox). Everything below is optional and can be added one at a time.

## A. Sign-in (pick what your users want)

| Method | Time | Cost | Review needed? | Variables |
|---|---|---|---|---|
| **GitHub** | ~2 min | Free | None | `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` |
| **Google** | ~10 min | Free | None for basic sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft *(skipped: not enabled; the code is dormant until credentials are set)* | ~10 min | Free | None | `AZURE_AD_CLIENT_ID`, `AZURE_AD_CLIENT_SECRET`, `AZURE_AD_TENANT_ID=common` |

**GitHub (easiest).** github.com → Settings → Developer settings → OAuth Apps → *New OAuth App*.
Homepage `https://notemaker.autobot360.com`. Authorization callback URL: `https://notemaker.autobot360.com/api` (GitHub accepts any sub-path, so this one app also works for the GitHub Issues integration). Generate a client secret. Use the ID/secret for `AUTH_GITHUB_*` (and for `GITHUB_CLIENT_ID/SECRET` if you want the Issues integration).

**Google.** console.cloud.google.com → create a project → *APIs & Services → OAuth consent screen* (External; app name, support email; add your domain; set to *In production*) → *Credentials → Create credentials → OAuth client ID → Web application*. Authorized redirect URIs:
- `https://notemaker.autobot360.com/api/auth/callback/google` (sign-in)
- `https://notemaker.autobot360.com/api/integrations/google-calendar/callback` (calendar, optional)
- `https://notemaker.autobot360.com/api/integrations/sheets/callback` (Sheets, optional)

Basic sign-in (email + profile) needs no Google review. Calendar and Sheets scopes are "sensitive": until Google verifies the app you're limited to 100 test users and users see an "unverified app" screen.

**Microsoft.** entra.microsoft.com → App registrations → *New registration* → account type *Multitenant + personal Microsoft accounts*. Redirect (Web): `https://notemaker.autobot360.com/api/auth/callback/azure-ad`. *Certificates & secrets → New client secret* (note the expiry date; max 24 months). Add `https://notemaker.autobot360.com/api/integrations/outlook-calendar/callback` and API permission `Calendars.Read` if you want Outlook.

## B. Integrations (redirect URL is always `https://notemaker.autobot360.com/api/integrations/<provider>/callback`)

| Tool | Time | Review? | Where | Variables |
|---|---|---|---|---|
| **Linear** | 3 min | None | Settings → API → OAuth applications | `LINEAR_CLIENT_ID/SECRET` (+ `LINEAR_WEBHOOK_SECRET`) |
| **Todoist** | 3 min | None | developer.todoist.com → App Management | `TODOIST_CLIENT_ID/SECRET` |
| **GitHub Issues** | 2 min | None | same GitHub OAuth app as above | `GITHUB_CLIENT_ID/SECRET` |
| **Notion** | 5 min | None for your own workspace | notion.so/my-integrations → *Public* integration | `NOTION_CLIENT_ID/SECRET` |
| **Asana** | 5 min | None | app.asana.com/0/developer-console | `ASANA_CLIENT_ID/SECRET` |
| **ClickUp** | 5 min | None | Settings → Apps → create app | `CLICKUP_CLIENT_ID/SECRET` |
| **Trello** | 5 min | None | trello.com/power-ups/admin → API key | `TRELLO_API_KEY` |
| **Monday.com** | 10 min | None | developer center → OAuth app | `MONDAY_CLIENT_ID/SECRET` |
| **Jira** | 10 min | None | developer.atlassian.com → OAuth 2.0 (3LO) | `JIRA_CLIENT_ID/SECRET` |
| **Slack** | 10 min | None for your own workspace | api.slack.com/apps (needs HTTPS: you have it) | `SLACK_CLIENT_ID/SECRET/SIGNING_SECRET` |
| Teams, Discord, Google Chat, Telegram | 2 min | None | no app credentials: admins paste a webhook URL / bot token inside the app | none |
| **WhatsApp** | 15 min (sandbox), days for production | Meta/Twilio approval for production | console.twilio.com | `TWILIO_ACCOUNT_SID/AUTH_TOKEN/WHATSAPP_FROM` |

## C. Services
| Need | Where | Variables |
|---|---|---|
| AI extraction (**Sarvam**, already set) | dashboard.sarvam.ai | `SARVAM_API_KEY` |
| Email (**SMTP**, already set) | your mailbox / Google App Password | `SMTP_*`, `EMAIL_FROM` |
| Payments (USD) | developer.paypal.com (business account; see **PayPal** below) | `PAYPAL_*` |
| Payments (USD, alternative) | dashboard.stripe.com (live mode needs business verification) | `STRIPE_*` |
| Payments (INR) | dashboard.razorpay.com (KYC needed for live) | `RAZORPAY_*` |

### PayPal (USD payments)
The Billing page sends USD buyers to PayPal. By default each payment buys one month or one year of Pro / Team Pro (no auto-renew; admins are reminded 3 days before the end and the workspace drops to Free when it lapses). This works for India-based PayPal business accounts, which can't use PayPal subscriptions.

1. **App:** developer.paypal.com → Apps & Credentials → pick **Sandbox** or **Live** → Create App (type: Merchant). Copy the Client ID and Secret.
2. **Webhook:** open that app → Webhooks → Add Webhook. URL: `https://<your app domain>/api/webhooks/paypal`. Events:
   - `PAYMENT.CAPTURE.COMPLETED` (required: applies the plan if the buyer closes the tab before returning)
   - `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED` (logged in the workspace audit log; the plan is not changed automatically)
   - only with `PAYPAL_MODE=subscription`: `BILLING.SUBSCRIPTION.ACTIVATED`, `BILLING.SUBSCRIPTION.RE-ACTIVATED`, `BILLING.SUBSCRIPTION.CANCELLED`, `BILLING.SUBSCRIPTION.SUSPENDED`, `BILLING.SUBSCRIPTION.EXPIRED`, `PAYMENT.SALE.COMPLETED`

   Copy the **Webhook ID** it shows.
3. **Env (Railway / Vercel):** `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_ENV=sandbox` or `live` (`PAYPAL_MODE=sandbox|live` also accepted), and `APP_URL` must be the public https URL (PayPal returns buyers to `$APP_URL/billing`). Sandbox keys only work with `sandbox`, live keys only with `live`.
4. **Plan expiry:** Vercel runs `/api/cron/planExpiry` hourly from `vercel.json` (needs `CRON_SECRET`). On Railway set `ENABLE_INTERNAL_CRON=true` (or call `/api/cron/planExpiry` with `Authorization: Bearer $CRON_SECRET` from any scheduler).
5. **Test (sandbox):** developer.paypal.com → Sandbox accounts gives a personal buyer login. On Billing switch to **$ USD**, pick a plan, pay with that buyer, and you land back on Billing with the plan changed. Webhooks → "Webhook events" shows deliveries; a 200 means it was applied.

Optional recurring billing: set `PAYPAL_MODE=subscription` and create a product + 4 billing plans (Pro/Team Pro × monthly/yearly) in PayPal, then set `PAYPAL_PLAN_PRO`, `PAYPAL_PLAN_PRO_ANNUAL`, `PAYPAL_PLAN_BUSINESS`, `PAYPAL_PLAN_BUSINESS_ANNUAL`.

## Suggested order
1. GitHub sign-in (2 min) and Google sign-in (10 min).
2. Whichever task tool your team uses: Linear, Todoist, GitHub, Notion are the quickest.
3. Slack for reminders.
4. PayPal/Razorpay only when you're ready to charge (needs a verified business account / KYC).
