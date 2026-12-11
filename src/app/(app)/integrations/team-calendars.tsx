"use client";
import { useState } from "react";
import { CalendarCheck2, CalendarX2 } from "lucide-react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";

type Person = { id: string; name: string; email: string | null; connected: boolean };

/** Each person connects their own Google Calendar so the AI can find a time that suits everyone. */
export function TeamCalendars({ people, me, googleReady }: { people: Person[]; me: string; googleReady: boolean }) {
  const [list, setList] = useState(people);
  const mine = list.find((p) => p.id === me);
  const connected = list.filter((p) => p.connected).length;

  async function disconnect() {
    const r = await fetch("/api/calendar/disconnect", { method: "POST" }).catch(() => null);
    if (r?.ok) { setList((l) => l.map((p) => (p.id === me ? { ...p, connected: false } : p))); toast("Your calendar was disconnected"); }
    else toast("Could not disconnect. Try again.", "error");
  }

  return (
    <Card className="mb-6"><CardBody className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-sm font-medium"><CalendarCheck2 className="h-4 w-4 text-primary" /> Team calendars</div>
          <p className="mt-1 text-xs text-muted-foreground">Each person connects their own Google Calendar. When you ask the voice assistant to find a time, it checks everyone&apos;s free and busy slots with their own permission and suggests times that suit all of them. It only reads busy times, never event details, and you can disconnect any time.</p>
        </div>
        {googleReady ? (
          mine?.connected
            ? <Button type="button" size="sm" variant="outline" onClick={disconnect}>Disconnect my calendar</Button>
            : <a href="/api/calendar/connect"><Button type="button" size="sm">Connect my calendar</Button></a>
        ) : <span className="text-xs text-muted-foreground">Google sign-in is not configured on this server.</span>}
      </div>
      <div className="text-xs text-muted-foreground">{connected} of {list.length} people connected</div>
      <div className="divide-y divide-border rounded-lg border border-border">
        {list.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <div className="min-w-0"><div className="truncate font-medium">{p.name}{p.id === me ? " (you)" : ""}</div>{p.email && <div className="truncate text-xs text-muted-foreground">{p.email}</div>}</div>
            {p.connected
              ? <span className="flex items-center gap-1 text-xs text-emerald-400"><CalendarCheck2 className="h-3.5 w-3.5" /> Connected</span>
              : <span className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarX2 className="h-3.5 w-3.5" /> Not connected</span>}
          </div>
        ))}
      </div>
    </CardBody></Card>
  );
}
