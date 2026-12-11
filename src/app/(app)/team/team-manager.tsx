"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, Eye, Mail, Pencil, Send, ShieldCheck, Sparkles, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type M = { id: string; membershipId: string; name: string; email: string | null; role: string };
type Role = "ADMIN" | "MEMBER" | "VIEWER";

const ROLES: { key: Role; label: string; icon: typeof ShieldCheck; tone: "brand" | "blue" | "gray"; desc: string; can: string[] }[] = [
  { key: "ADMIN", label: "Admin", icon: ShieldCheck, tone: "brand", desc: "Full control of the workspace", can: ["Invite and remove people", "Integrations, API keys, billing", "Everything Members can do"] },
  { key: "MEMBER", label: "Member", icon: Pencil, tone: "blue", desc: "Day-to-day work", can: ["Add meetings and review tasks", "Edit, assign and complete tasks", "Comment on tasks and meetings"] },
  { key: "VIEWER", label: "Viewer", icon: Eye, tone: "gray", desc: "Read only", can: ["See meetings, tasks and decisions", "Can't change anything"] },
];
const roleLabel = (r: string) => ROLES.find((x) => x.key === r)?.label ?? r;

function Avatar({ name, size = 9 }: { name: string; size?: number }) {
  const initials = (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <div className={cn("grid shrink-0 place-items-center rounded-full text-xs font-semibold text-white ring-1 ring-white/10", size === 9 ? "h-9 w-9" : "h-8 w-8")} style={{ background: `linear-gradient(135deg, hsl(${h} 32% 34%), hsl(${(h + 40) % 360} 28% 24%))` }}>
      {initials}
    </div>
  );
}

export function TeamManager({ members, invites, me, isAdmin, seats }: { members: M[]; invites: { id: string; email: string; role: string }[]; me: string; isAdmin: boolean; seats: { used: number; limit: number; plan: string } }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [busy, setBusy] = useState<string | null>(null);
  const full = seats.used >= seats.limit;
  const pct = Math.min(100, Math.round((seats.used / Math.max(1, seats.limit)) * 100));
  const admins = members.filter((m) => m.role === "ADMIN").length;

  const call = async (key: string, method: string, body?: unknown, qs = "", ok?: string) => {
    setBusy(key);
    try {
      const r = await fetch(`/api/team${qs}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) { toast((await r.json().catch(() => ({}))).error ?? "Something went wrong", "error"); return false; }
      if (ok) toast(ok);
      router.refresh();
      return true;
    } finally {
      setBusy(null);
    }
  };

  const stats: [string, React.ReactNode, React.ReactNode][] = [
    ["Seats", <>{seats.used}<span className="text-base text-muted-foreground"> / {seats.limit >= 1000 ? "Unlimited" : seats.limit}</span></>, (
      <div key="bar">
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className={cn("h-full rounded-full transition-all", full ? "bg-amber-400" : "bg-foreground")} style={{ width: `${pct}%` }} /></div>
        <p className="mt-2 text-xs text-muted-foreground">{full ? <>All seats on {seats.plan} are used. {isAdmin && <Link href="/billing" className="text-foreground underline underline-offset-2">Upgrade</Link>}</> : (seats.limit >= 1000 ? `Unlimited teammates on ${seats.plan} during launch` : `${seats.limit - seats.used} left on ${seats.plan}`)}</p>
      </div>
    )],
    ["Members", members.length, <p key="m" className="mt-3 text-xs text-muted-foreground">{admins} admin{admins === 1 ? "" : "s"} · {members.length - admins} other{members.length - admins === 1 ? "" : "s"}</p>],
    ["Pending invites", invites.length, <p key="i" className="mt-3 text-xs text-muted-foreground">{invites.length ? "Join when they sign in with that email" : "No invitations waiting"}</p>],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {stats.map(([label, value, extra]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-border bg-card/50 p-3.5 shadow-soft sm:p-5">
            <p className="eyebrow truncate !tracking-[0.12em] sm:!tracking-eyebrow">{label === "Pending invites" ? <><span className="sm:hidden">Invites</span><span className="hidden sm:inline">{label}</span></> : label}</p>
            <p className="font-display mt-1.5 text-2xl sm:mt-2 sm:text-3xl">{value}</p>
            <div className="hidden sm:block">{extra}</div>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" /> Members</CardTitle>
              <Badge tone="gray">{members.length}</Badge>
            </CardHeader>
            <ul className="divide-y divide-border">
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm transition-colors hover:bg-white/[0.02] sm:flex-nowrap">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
                    <div className="flex items-center gap-2 truncate font-medium">{m.name}{m.id === me && <Badge tone="gray">You</Badge>}</div>
                    <div className="truncate text-xs text-muted-foreground">{m.email}</div>
                  </div>
                  <div className="ml-12 flex shrink-0 items-center gap-2 sm:ml-0">
                    {isAdmin && m.id !== me ? (
                      <Select aria-label={`Role for ${m.name}`} className="h-8 w-28 text-xs" disabled={busy === m.membershipId} value={m.role}
                        onChange={(e) => call(m.membershipId, "PATCH", { membershipId: m.membershipId, role: e.target.value }, "", `${m.name} is now ${roleLabel(e.target.value)}`)}>
                        {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                      </Select>
                    ) : (
                      <Badge tone={ROLES.find((r) => r.key === m.role)?.tone ?? "gray"}>{roleLabel(m.role)}</Badge>
                    )}
                    {isAdmin && m.id !== me && (
                      <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-red-300" disabled={busy === m.membershipId}
                        onClick={() => confirm(`Remove ${m.name} from the workspace?`) && call(m.membershipId, "DELETE", undefined, `?membershipId=${m.membershipId}`, `${m.name} removed`)}>Remove</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {members.length <= 1 && invites.length === 0 && (
              <div className="border-t border-border p-8 text-center">
                <div className="mx-auto flex w-fit -space-x-2">
                  {["?", "?", "?"].map((_, i) => <span key={i} className="grid h-9 w-9 place-items-center rounded-full border border-dashed border-white/20 bg-background text-muted-foreground"><UserPlus className="h-4 w-4" /></span>)}
                </div>
                <p className="mt-4 font-medium">It&apos;s just you for now</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Invite the people from your meetings so action items can be assigned to them and they get reminders.</p>
              </div>
            )}
          </Card>

          {invites.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" /> Pending invitations</CardTitle>
                <Badge tone="amber">{invites.length}</Badge>
              </CardHeader>
              <ul className="divide-y divide-border">
                {invites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm sm:flex-nowrap">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-dashed border-white/20 text-muted-foreground"><Mail className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
                      <div className="truncate font-medium">{i.email}</div>
                      <div className="text-xs text-muted-foreground">Invited as {roleLabel(i.role)}</div>
                    </div>
                    {isAdmin && (
                      <div className="ml-12 flex shrink-0 gap-1 sm:ml-0">
                        <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" disabled={busy === i.id} onClick={() => call(i.id, "POST", { email: i.email, role: i.role }, "", `Invitation re-sent to ${i.email}`)}><Send className="h-3.5 w-3.5" />Resend</Button>
                        <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground hover:text-red-300" disabled={busy === i.id} onClick={() => call(i.id, "DELETE", undefined, `?inviteId=${i.id}`, "Invitation revoked")}><X className="h-3.5 w-3.5" />Revoke</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6 xl:sticky xl:top-6">
          {isAdmin && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-muted-foreground" /> Invite a teammate</CardTitle></CardHeader>
              <form className="space-y-4 p-5" onSubmit={async (e) => {
                e.preventDefault();
                if (await call("invite", "POST", { email, role }, "", `Invitation sent to ${email}`)) setEmail("");
              }}>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input type="email" required aria-label="Email address" placeholder="teammate@company.com" className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <fieldset>
                  <legend className="mb-2 text-xs font-medium text-muted-foreground">Role</legend>
                  <div className="grid gap-2">
                    {ROLES.map((r) => (
                      <label key={r.key} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors", role === r.key ? "border-white/25 bg-white/[0.06]" : "border-border hover:border-white/15")}>
                        <input type="radio" name="role" value={r.key} checked={role === r.key} onChange={() => setRole(r.key)} className="sr-only" />
                        <r.icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1"><span className="block font-medium">{r.label}</span><span className="block text-xs text-muted-foreground">{r.desc}</span></span>
                        <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full border", role === r.key ? "border-foreground bg-foreground text-background" : "border-white/25")}>{role === r.key && <Check className="h-2.5 w-2.5" strokeWidth={3} />}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Button variant="brand" className="w-full gap-2" disabled={busy === "invite" || full}><Send className="h-4 w-4" />{busy === "invite" ? "Sending…" : "Send invitation"}</Button>
                {full && <p className="flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-3 text-xs leading-5 text-amber-200/90"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>Every seat on {seats.plan} is in use. {seats.plan === "Team Pro" ? "Remove someone or revoke an invitation to free a seat." : <><Link href="/billing" className="font-medium underline underline-offset-2">Upgrade to Team Pro</Link> for up to 5 people.</>}</span></p>}
              </form>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>What each role can do</CardTitle></CardHeader>
            <ul className="divide-y divide-border">
              {ROLES.map((r) => (
                <li key={r.key} className="p-5">
                  <div className="flex items-center gap-2"><Badge tone={r.tone}>{r.label}</Badge><span className="text-xs text-muted-foreground">{r.desc}</span></div>
                  <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">{r.can.map((c) => <li key={c} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden />{c}</li>)}</ul>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
