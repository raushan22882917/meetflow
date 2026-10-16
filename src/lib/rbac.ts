import type { Role } from "@prisma/client";

const rank: Record<Role, number> = { VIEWER: 0, MEMBER: 1, ADMIN: 2 };
export const hasRole = (role: Role, min: Role) => rank[role] >= rank[min];

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
