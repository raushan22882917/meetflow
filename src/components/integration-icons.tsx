import { CalendarDays, CheckCircle2, Code2, FileSpreadsheet, Gamepad2, KanbanSquare, LayoutGrid, MessageCircle, MessageSquare, MessagesSquare, Send, Target, Users, Workflow, Zap, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Def = { Icon: LucideIcon; color: string } | { glyph: string; bg: string; fg: string };

/** Per-provider brand color/glyph. Approximate marks (no trademarked artwork), just enough to scan at a glance. */
const DEFS: Record<string, Def> = {
  notion: { glyph: "N", bg: "#ffffff", fg: "#111111" },
  jira: { Icon: Workflow, color: "#2684FF" },
  asana: { Icon: Target, color: "#F06A6A" },
  trello: { Icon: KanbanSquare, color: "#0079BF" },
  clickup: { Icon: Zap, color: "#7B68EE" },
  sheets: { Icon: FileSpreadsheet, color: "#0F9D58" },
  linear: { Icon: Workflow, color: "#5E6AD2" },
  monday: { Icon: LayoutGrid, color: "#FF3D57" },
  github: { Icon: Code2, color: "#8B949E" },
  todoist: { Icon: CheckCircle2, color: "#E44332" },
  slack: { Icon: MessagesSquare, color: "#ECB22E" },
  teams: { Icon: Users, color: "#6264A7" },
  discord: { Icon: Gamepad2, color: "#5865F2" },
  gchat: { Icon: MessageSquare, color: "#00AC47" },
  telegram: { Icon: Send, color: "#229ED9" },
  whatsapp: { Icon: MessageCircle, color: "#25D366" },
  "google-calendar": { Icon: CalendarDays, color: "#1A73E8" },
};

export function IntegrationIcon({ provider, size = 40, className }: { provider: string; size?: number; className?: string }) {
  const def = DEFS[provider];
  const style = { width: size, height: size };
  if (!def) {
    return <div className={cn("grid shrink-0 place-items-center rounded-xl bg-muted text-xs font-semibold text-muted-foreground", className)} style={style}>{provider[0]?.toUpperCase()}</div>;
  }
  if ("glyph" in def) {
    return (
      <div className={cn("grid shrink-0 place-items-center rounded-xl font-serif font-bold leading-none", className)} style={{ ...style, background: def.bg, color: def.fg, fontSize: size * 0.5 }}>
        {def.glyph}
      </div>
    );
  }
  const { Icon, color } = def;
  return (
    <div className={cn("grid shrink-0 place-items-center rounded-xl", className)} style={{ ...style, backgroundColor: `${color}1f`, color }}>
      <Icon style={{ width: size * 0.52, height: size * 0.52 }} />
    </div>
  );
}
