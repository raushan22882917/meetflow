import { Activity, BarChart3, Bell, BookMarked, BookText, CalendarDays, ClipboardCheck, Code2, CreditCard, FileText, FileUp, FolderKanban, LayoutDashboard, ListTodo, type LucideIcon, Plug, ScrollText, Search, Settings, ShieldCheck, Sparkles, Users, Video, Workflow } from "lucide-react";

export type NavLeaf = { href: string; label: string; icon: LucideIcon; badge?: "pending" | "unread" };
export type NavGroup = { key: string; label: string; icon: LucideIcon; children: NavLeaf[] };
export type NavItem = NavLeaf | NavGroup;
export const isGroup = (i: NavItem): i is NavGroup => "children" in i;

/** The sidebar: single links and collapsible groups with sub-menus. */
export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "meetings", label: "Meetings", icon: Video, children: [
    { href: "/meetings", label: "All meetings", icon: Video },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
  ] },
  { key: "tasks", label: "Tasks", icon: ListTodo, children: [
    { href: "/tasks", label: "All tasks", icon: ListTodo },
    { href: "/review", label: "Review", icon: ClipboardCheck, badge: "pending" },
    { href: "/projects", label: "Projects", icon: FolderKanban },
    { href: "/decisions", label: "Decisions", icon: BookMarked },
  ] },
  { key: "knowledge", label: "Knowledge", icon: Sparkles, children: [
    { href: "/ask", label: "Ask AI", icon: Sparkles },
    { href: "/files", label: "Shared files", icon: FileUp },
    { href: "/search", label: "Search", icon: Search },
    { href: "/digest", label: "Digest", icon: FileText },
  ] },
  { href: "/inbox", label: "Inbox", icon: Bell, badge: "unread" },
  { href: "/ledger", label: "Voice ledger", icon: BookText },
  { href: "/activity", label: "Activity", icon: Activity },
  { key: "connect", label: "Connect", icon: Plug, children: [
    { href: "/integrations", label: "Integrations", icon: Plug },
    { href: "/automations", label: "Automations", icon: Workflow },
    { href: "/developers", label: "Developers", icon: Code2 },
  ] },
  { key: "workspace", label: "Workspace", icon: Settings, children: [
    { href: "/team", label: "Team", icon: Users },
    { href: "/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/billing", label: "Billing", icon: CreditCard },
    { href: "/audit", label: "Audit log", icon: ScrollText },
    { href: "/approvals", label: "Voice approvals", icon: ShieldCheck },
    { href: "/settings", label: "Settings", icon: Settings },
  ] },
];

const leaves = NAV.flatMap((i) => (isGroup(i) ? i.children : [i]));

/** The link that matches the current path. The longest matching prefix wins, so /meetings/new beats /meetings. */
export function activeHref(path: string): string | null {
  const hits = leaves.filter((l) => path === l.href || path.startsWith(l.href + "/"));
  return hits.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;
}

/** The group that contains the current page (so it opens by itself). */
export const activeGroup = (path: string): string | null => {
  const href = activeHref(path);
  return NAV.find((i): i is NavGroup => isGroup(i) && i.children.some((c) => c.href === href))?.key ?? null;
};
