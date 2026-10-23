import { db } from "./db";

/** Make sure a Project row exists for a task's project label (case-insensitive). Returns the canonical name. */
export async function ensureProject(workspaceId: string, name: string | null | undefined): Promise<string | null> {
  const n = name?.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!n) return null;
  const existing = await db.project.findFirst({ where: { workspaceId, name: { equals: n, mode: "insensitive" } } });
  if (existing) return existing.name;
  const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#0ea5e9", "#a855f7", "#14b8a6"];
  const count = await db.project.count({ where: { workspaceId } });
  const p = await db.project.create({ data: { workspaceId, name: n, color: COLORS[count % COLORS.length] } }).catch(() => null);
  return p?.name ?? n;
}
