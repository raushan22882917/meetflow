import { BRAND, abs } from "./brand";
import { PLAN_CARDS } from "@/components/plan-cards";
import { FAQS } from "./content/faq";
import { GUIDES } from "./content/guides";
import { CONNECT_PAGES } from "./content/connect";

/** llms.txt (llmstxt.org): a concise, link-rich map of the site for AI assistants and answer engines. */
export function llmsTxt() {
  return `# ${BRAND.name}

> ${BRAND.definition}

${BRAND.name} is a web app (${abs("/")}). Key facts: extracts action items, owners, deadlines and decisions from meeting transcripts; languages: English, Hindi, Hinglish; task tools: Jira, Notion, GitHub Issues, Linear, Asana, Trello, ClickUp, Monday.com, Todoist, Google Sheets; messaging: Slack, Microsoft Teams, WhatsApp, Discord, Google Chat, Telegram, email; developer surface: REST API, webhooks, MCP server.

## Product
- [Home](${abs("/")}): what ${BRAND.name} does and how it works
- [Pricing](${abs("/pricing")}): ${PLAN_CARDS.map((p) => `${p.name} ${p.usd ? `$${p.usd}/user/month` : "free"}`).join(", ")}
- [Integrations](${abs("/connect")}): every supported tool and how it syncs

## Developers
- [Documentation](${abs("/docs")}): setup for every integration, REST API, webhooks, MCP server
- [OpenAPI spec](${abs("/api/v1/openapi.json")}): machine-readable REST API description
- [MCP server endpoint](${abs("/api/mcp")}): Streamable HTTP, authenticated with an API key

## Guides
${GUIDES.map((g) => `- [${g.h1}](${abs(`/guides/${g.slug}`)}): ${g.description}`).join("\n")}

## Integrations
${CONNECT_PAGES.map((p) => `- [${p.name}](${abs(`/connect/${p.slug}`)}): ${p.what[0]}`).join("\n")}

## Optional
- [Privacy Policy](${abs("/privacy")})
- [Terms of Service](${abs("/terms")})
- [Full content for LLMs](${abs("/llms-full.txt")})
`;
}

/** llms-full.txt: the substantive content in one markdown document. */
export function llmsFullTxt() {
  return `# ${BRAND.name}: full reference

${BRAND.definition}

## Pricing
${PLAN_CARDS.map((p) => `### ${p.name}${p.usd ? ` ($${p.usd}/user/month, ₹${p.inr})` : " (free)"}\n${p.blurb}\n${p.features.map((f) => `- ${f}`).join("\n")}`).join("\n\n")}

## Frequently asked questions
${FAQS.map((f) => `### ${f.q}\n${f.a}`).join("\n\n")}

## Integrations
${CONNECT_PAGES.map((p) => `### ${p.name}\n${p.what.map((w) => `- ${w}`).join("\n")}\nSetup:\n${p.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`).join("\n\n")}

## Guides
${GUIDES.map((g) => `### ${g.h1}\n${g.intro}\n${g.sections.map((s) => `#### ${s.h}\n${[...(s.p ?? []), ...(s.list ?? []).map((l) => `- ${l}`)].join("\n")}`).join("\n")}\n${g.faqs.map((f) => `**${f.q}** ${f.a}`).join("\n")}`).join("\n\n")}

## API quick start
Create an API key in the app (Developers → API keys). Base URL: ${abs("/api/v1")}. Authenticate with \`Authorization: Bearer af_…\`. Endpoints: GET/POST /tasks, GET/PATCH/DELETE /tasks/{id}, GET/POST /meetings, GET /meetings/{id}, GET /decisions, GET /members, GET /summary. Webhook events: meeting.processed, task.created, task.updated, task.completed, signed with HMAC-SHA256 in the X-Webhook-Signature header. MCP server: ${abs("/api/mcp")}.
`;
}
