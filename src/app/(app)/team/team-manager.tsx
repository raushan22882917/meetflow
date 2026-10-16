"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";

type M = { id: string; membershipId: string; name: string; email: string | null; role: string };

export function TeamManager({ members, invites, me, isAdmin }: { members: M[]; invites: { id: string; email: string; role: string }[]; me: string; isAdmin: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const call = async (method: string, body?: unknown, qs = "") => {
    const r = await fetch(`/api/team${qs}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) alert((await r.json().catch(() => ({}))).error ?? "Failed");
    router.refresh();
    return r.ok;
  };
  return (
    <div className="max-w-3xl space-y-4">
      {isAdmin && (
        <Card><CardBody>
          <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await call("POST", { email, role })) setEmail(""); }}>
            <Input type="email" required placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select className="w-32" value={role} onChange={(e) => setRole(e.target.value)}><option value="ADMIN">Admin</option><option value="MEMBER">Member</option><option value="VIEWER">Viewer</option></Select>
            <Button>Invite</Button>
          </form>
        </CardBody></Card>
      )}
      <Card>
        <CardHeader><CardTitle>Members ({members.length})</CardTitle></CardHeader>
        <div className="divide-y divide-border">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between p-3 text-sm">
              <div><div className="font-medium">{m.name}{m.id === me && " (you)"}</div><div className="text-xs text-muted-foreground">{m.email}</div></div>
              <div className="flex items-center gap-2">
                <Select className="h-8 w-28 text-xs" disabled={!isAdmin} value={m.role} onChange={(e) => call("PATCH", { membershipId: m.membershipId, role: e.target.value })}><option value="ADMIN">Admin</option><option value="MEMBER">Member</option><option value="VIEWER">Viewer</option></Select>
                {isAdmin && m.id !== me && <Button size="sm" variant="ghost" onClick={() => confirm(`Remove ${m.name}?`) && call("DELETE", undefined, `?membershipId=${m.membershipId}`)}>Remove</Button>}
              </div>
            </div>
          ))}
          {invites.map((i) => <div key={i.id} className="flex justify-between p-3 text-sm text-muted-foreground"><span>{i.email} (invited)</span><span>{i.role.toLowerCase()}</span></div>)}
        </div>
      </Card>
    </div>
  );
}
