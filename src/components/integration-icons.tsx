import { siAsana, siClickup, siDiscord, siGithub, siGooglecalendar, siGooglechat, siGooglemeet, siGooglesheets, siJira, siLinear, siNotion, siTelegram, siTodoist, siTrello, siWhatsapp, siZoom } from "simple-icons";
import { cn } from "@/lib/utils";

type Brand = { path: string; hex: string };
type Def = { brand: Brand; tint?: string } | { custom: "slack" | "teams" | "monday" };

const b = (i: { path: string; hex: string }): Def => ({ brand: { path: i.path, hex: `#${i.hex}` } });
// Notion and GitHub are black marks: shown light-on-dark so they read on the dark theme.
const light = (i: { path: string }): Def => ({ brand: { path: i.path, hex: "#ededed" } });

/** Official brand marks (simple-icons) in their brand colors. Slack, Teams and Monday are drawn by hand (not in the set). */
const DEFS: Record<string, Def> = {
  notion: light(siNotion), jira: b(siJira), asana: b(siAsana), trello: b(siTrello), clickup: b(siClickup), linear: b(siLinear),
  github: light(siGithub), todoist: b(siTodoist), sheets: b(siGooglesheets), discord: b(siDiscord), gchat: b(siGooglechat),
  telegram: b(siTelegram), whatsapp: b(siWhatsapp), "google-calendar": b(siGooglecalendar), meet: b(siGooglemeet), zoom: b(siZoom),
  slack: { custom: "slack" }, teams: { custom: "teams" }, monday: { custom: "monday" },
};

export const hasBrandIcon = (provider: string) => provider in DEFS;

function Custom({ kind }: { kind: "slack" | "teams" | "monday" }) {
  if (kind === "slack")
    return (
      <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
        <rect x="9.5" y="2" width="3" height="8" rx="1.5" fill="#36C5F0" /><circle cx="6.5" cy="5.5" r="1.5" fill="#36C5F0" />
        <rect x="14" y="9.5" width="8" height="3" rx="1.5" fill="#2EB67D" /><circle cx="18.5" cy="6.5" r="1.5" fill="#2EB67D" />
        <rect x="11.5" y="14" width="3" height="8" rx="1.5" fill="#ECB22E" /><circle cx="17.5" cy="18.5" r="1.5" fill="#ECB22E" />
        <rect x="2" y="11.5" width="8" height="3" rx="1.5" fill="#E01E5A" /><circle cx="5.5" cy="17.5" r="1.5" fill="#E01E5A" />
      </svg>
    );
  if (kind === "teams")
    return (
      <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
        <circle cx="17.5" cy="6.5" r="2.5" fill="#7B83EB" /><rect x="14" y="10" width="8" height="8" rx="2" fill="#7B83EB" />
        <rect x="2" y="6" width="13" height="13" rx="2.5" fill="#5059C9" />
        <path d="M5.5 9.5h6M8.5 9.5v6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className="h-full w-full" aria-hidden>
      <circle cx="5.5" cy="15" r="3" fill="#F62B54" /><circle cx="12" cy="15" r="3" fill="#FFCC00" /><circle cx="18.5" cy="15" r="3" fill="#00CA72" />
    </svg>
  );
}

/** Rounded tile with the provider's brand mark. Unknown providers fall back to their initial. */
export function IntegrationIcon({ provider, size = 40, className }: { provider: string; size?: number; className?: string }) {
  const def = DEFS[provider];
  const style = { width: size, height: size };
  if (!def)
    return <div className={cn("grid shrink-0 place-items-center rounded-xl bg-muted text-xs font-semibold text-muted-foreground", className)} style={style}>{provider[0]?.toUpperCase()}</div>;
  const pad = size * 0.22;
  if ("custom" in def)
    return <div className={cn("shrink-0 rounded-xl border border-border bg-card", className)} style={{ ...style, padding: pad }}><Custom kind={def.custom} /></div>;
  const { path, hex } = def.brand;
  return (
    <div className={cn("shrink-0 rounded-xl border", className)} style={{ ...style, padding: pad, backgroundColor: `${hex}1f`, borderColor: `${hex}33` }}>
      <svg viewBox="0 0 24 24" className="h-full w-full" fill={hex} aria-hidden><path d={path} /></svg>
    </div>
  );
}
