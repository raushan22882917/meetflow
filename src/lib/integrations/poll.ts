import { db } from "../db";
import { getAdapter } from "./registry";
import { adapterCtx } from "./store";
import { applyExternalStatus, backfillUnsynced } from "./sync";
import { sheetSnapshot } from "./adapters/sheets";

/**
 * Safety-net reconciliation, run by the `poll` cron: providers without webhooks (Sheets) are read in bulk;
 * for everything else, open linked tasks are re-checked so a missed webhook is healed within the hour.
 */
export async function pollSweep() {
  const integrations = await db.integration.findMany({ where: { kind: "PM" } });
  let changed = 0;
  // Pushes that failed (rate limit, expired token, no database yet) are retried here; in-process jobs have no retry queue.
  for (const ws of new Set(integrations.map((i) => i.workspaceId))) await backfillUnsynced(ws, 5).catch((e) => console.warn("[poll] backfill", e.message));
  for (const i of integrations) {
    try {
      const adapter = getAdapter(i.provider);
      const ctx = await adapterCtx(i, adapter);
      if (i.provider === "sheets") {
        for (const row of await sheetSnapshot(ctx)) if (await applyExternalStatus("sheets", row.externalId, row.status)) changed++;
        continue;
      }
      const links = await db.externalTaskLink.findMany({ where: { provider: i.provider, task: { workspaceId: i.workspaceId, status: { in: ["TODO", "IN_PROGRESS"] } } }, take: 100 });
      for (const l of links) if (await applyExternalStatus(i.provider, l.externalId, await adapter.getTaskStatus(ctx, l.externalId))) changed++;
    } catch (e) {
      console.warn("[poll]", i.provider, (e as Error).message);
    }
  }
  return { changed };
}
