import "server-only";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Every write is appended to a JSON-lines file (a Docker volume in production) and printed to the logs. */
const file = () => process.env.AUDIT_LOG_PATH ?? "./data/audit.log";
export type AuditEntry = { at: string; admin: string; product: string; table?: string; action: string; pk?: Record<string, string>; changed?: string[]; ok: boolean; error?: string };

export async function audit(e: Omit<AuditEntry, "at">) {
  const line: AuditEntry = { at: new Date().toISOString(), ...e };
  console.log("[control:audit]", JSON.stringify(line));
  try {
    await mkdir(dirname(file()), { recursive: true });
    await appendFile(file(), JSON.stringify(line) + "\n");
  } catch (err) {
    console.error("[control] audit write failed:", (err as Error).message);
  }
}

export async function recentAudit(limit = 200): Promise<AuditEntry[]> {
  const raw = await readFile(file(), "utf8").catch(() => "");
  return raw.trim().split("\n").filter(Boolean).slice(-limit).reverse()
    .map((l) => { try { return JSON.parse(l) as AuditEntry; } catch { return null; } })
    .filter((x): x is AuditEntry => !!x);
}
