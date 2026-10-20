"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type M = { id: string; membershipId: string; name: string; email: string | null; role: string };

const roleTone = { ADMIN: "brand", MEMBER: "blue", VIEWER: "gray" } as const;

function Avatar({ name }: { name: string }) {
  const initials = (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full brand-gradient text-xs font-semibold text-brand-foreground">{initials}</div>;
}

export function TeamManager({ members, invites, me, isAdmin }: { members: M[]; invites: { id: string; email: string; role: string }[]; me: string; isAdmin: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [inviting, setInviting] = useState(false);
  const call = async (method: string, body?: unknown, qs = "") => {
    const r = await fetch(`/api/team${qs}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) alert((await r.json().catch(() => ({}))).error ?? "Failed");
    router.refresh();
    return r.ok;
  };
  return (
    <div className="max-w-3xl space-y-5">
      {isAdmin && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-brand" /> Invite a teammate</CardTitle></CardHeader>
          <CardBody>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={async (e) => {
                e.preventDefault();
                setInviting(true);
                if (await call("POST", { email, role })) setEmail("");
                setInviting(false);
              }}
            >
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="email" required placeholder="teammate@company.com" className="pl-9" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Select className="sm:w-36" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="ADMIN">Admin</option>
                <option value="MEMBER">Member</option>
                <option value="VIEWER">Viewer</option>
              </Select>
              <Button variant="brand" disabled={inviting}>{inviting ? "Inviting…" : "Invite"}</Button>
            </form>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader><CardTitle>Members</CardTitle><Badge tone="gray">{members.length}</Badge></CardHeader>
        <div className="divide-y divide-border">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 p-3.5 text-sm transition-colors hover:bg-muted/30">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={m.name} />
                <div className="min-w-0">
                  <div className="truncate font-medium">{m.name}{m.id === me && <span className="ml-1.5 font-normal text-muted-foreground">(you)</span>}</div>
                  <div className="truncate text-xs text-muted-foreground">{m.email}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isAdmin ? (
                  <Select className="h-8 w-28 text-xs" disabled={!isAdmin} value={m.role} onChange={(e) => call("PATCH", { membershipId: m.membershipId, role: e.target.value })}>
                    <option value="ADMIN">Admin</option>
                    <option value="MEMBER">Member</option>
                    <option value="VIEWER">Viewer</option>
                  </Select>
                ) : (
                  <Badge tone={roleTone[m.role as keyof typeof roleTone] ?? "gray"}>{m.role.charAt(0) + m.role.slice(1).toLowerCase()}</Badge>
                )}
                {isAdmin && m.id !== me && <Button size="sm" variant="ghost" onClick={() => confirm(`Remove ${m.name}?`) && call("DELETE", undefined, `?membershipId=${m.membershipId}`)}>Remove</Button>}
              </div>
            </div>
          ))}
          {invites.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-3 p-3.5 text-sm text-muted-foreground">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-dashed border-border text-muted-foreground"><Mail className="h-4 w-4" /></div>
                <span>{i.email}</span>
              </div>
              <Badge tone="amber">invited · {i.role.toLowerCase()}</Badge>
            </div>
          ))}
          {!members.length && !invites.length && <p className="p-5 text-sm text-muted-foreground">No teammates yet.</p>}
        </div>
      </Card>
    </div>
  );
}
