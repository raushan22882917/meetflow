import { db } from "@/lib/db";

export async function workspaceMembers(workspaceId: string) {
  const ms = await db.membership.findMany({ where: { workspaceId }, include: { user: true }, orderBy: { createdAt: "asc" } });
  return ms.map((m) => ({ id: m.userId, membershipId: m.id, name: m.user.name ?? m.user.email ?? "Unknown", email: m.user.email, role: m.role }));
}
