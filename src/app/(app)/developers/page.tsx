import { db } from "@/lib/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { DevelopersView } from "./developers-view";

export default async function Developers() {
  const ctx = await requireCtx();
  const admin = ctx.role === "ADMIN";
  const [keys, hooks] = admin
    ? await Promise.all([
        db.apiKey.findMany({ where: { workspaceId: ctx.workspace.id, revokedAt: null }, orderBy: { createdAt: "desc" } }),
        db.webhookEndpoint.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" } }),
      ])
    : [[], []];
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return (
    <>
      <PageHeader title="Developers" sub="Use Promisely from your own software: REST API, webhooks, and an MCP server for AI assistants." />
      <DevelopersView
        admin={admin} base={base}
        keys={keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, scopes: k.scopes, lastUsedAt: k.lastUsedAt?.toISOString() ?? null, createdAt: k.createdAt.toISOString() }))}
        hooks={hooks.map((h) => ({ id: h.id, url: h.url, secret: h.secret, events: h.events, active: h.active, lastStatus: h.lastStatus, lastAt: h.lastAt?.toISOString() ?? null, failures: h.failures }))}
      />
    </>
  );
}
