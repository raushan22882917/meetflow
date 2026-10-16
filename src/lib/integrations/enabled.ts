import { CATALOG, type CatalogItem } from "./catalog";

/**
 * The integrations Notemaker offers: the ones teams most commonly use after a meeting
 * (log the tasks, tell the team, remind the owner). Everything else stays in the code, dormant and hidden from the
 * app and website. To bring one back, add its id here (or set ENABLED_INTEGRATIONS="jira,slack,…" on the server).
 */
export const PUBLIC_INTEGRATIONS = ["jira", "asana", "trello", "notion", "clickup", "sheets", "slack", "teams", "whatsapp", "google-calendar"];

export const enabledProviders = (): string[] => {
  const raw = process.env.ENABLED_INTEGRATIONS?.split(",").map((s) => s.trim()).filter(Boolean);
  return raw?.length ? raw : PUBLIC_INTEGRATIONS;
};
export const isEnabled = (provider: string) => enabledProviders().includes(provider);

export const enabledCatalog = (): CatalogItem[] => enabledProviders().map((p) => CATALOG.find((c) => c.provider === p)).filter((c): c is CatalogItem => !!c);

const labels = (kind: CatalogItem["kind"]) => enabledCatalog().filter((c) => c.kind === kind).map((c) => c.label);
export const pmNames = () => labels("PM");
export const chatNames = () => labels("COMMS");
const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a.join(""));
export const pmList = () => list(pmNames());
export const chatList = () => list(chatNames());
