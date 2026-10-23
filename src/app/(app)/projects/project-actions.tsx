"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function NewProject() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!open) return <Button onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" />New project</Button>;
  return (
    <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) }); setName(""); setOpen(false); router.refresh(); }}>
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Project name" maxLength={80} className="h-9 rounded-md border border-border bg-background px-2 text-sm" />
      <Button disabled={!name.trim()}>Add</Button>
    </form>
  );
}

export function ProjectActions({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const router = useRouter();
  const patch = async (body: object) => { await fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); router.refresh(); };
  return (
    <span className="flex gap-1 text-muted-foreground">
      <button aria-label="Rename" title="Rename" className="rounded p-1 hover:bg-muted hover:text-foreground" onClick={() => { const n = prompt("Rename project", name)?.trim(); if (n && n !== name) patch({ name: n }); }}><Pencil className="h-3.5 w-3.5" /></button>
      <button aria-label={archived ? "Unarchive" : "Archive"} title={archived ? "Unarchive" : "Archive"} className="rounded p-1 hover:bg-muted hover:text-foreground" onClick={() => patch({ archived: !archived })}>{archived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}</button>
    </span>
  );
}
