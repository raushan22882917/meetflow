"use client";
import { createContext, useContext } from "react";
import type { Ctx, CustomType, Option, PropDef, Row, StatusOption } from "@/lib/task-db";

export type Member = { id: string; name: string; email?: string | null };
export type CustomProp = { id: string; name: string; type: CustomType; options: Option[]; position: number };
export type Template = { id: string; name: string; data: Record<string, unknown> };
export type OpenMode = "peek" | "full";

/** Everything views and the task page need, provided by TaskDatabase. */
export type DbApi = {
  rows: Row[];
  props: PropDef[];
  custom: CustomProp[];
  statuses: StatusOption[];
  tags: Option[];
  members: Member[];
  meetings: Option[];
  templates: Template[];
  ctx: Ctx;
  canEdit: boolean;
  /** Optimistic single-task update. `quiet` skips the undo stack (typing in the page body). */
  update: (id: string, patch: Record<string, unknown>, opts?: { quiet?: boolean; label?: string }) => void;
  updateMany: (ids: string[], patch: Record<string, unknown>, label?: string) => void;
  /** Persist manual order for many rows at once (drag reordering). */
  setOrders: (items: { id: string; sortOrder: number }[]) => void;
  create: (init?: Record<string, unknown>, opts?: { open?: boolean | OpenMode; templateId?: string }) => Promise<Row | null>;
  remove: (ids: string[]) => void;
  duplicate: (ids: string[]) => void;
  open: (id: string | null, mode?: OpenMode) => void;
  saveStatuses: (s: StatusOption[]) => Promise<boolean>;
  addOption: (prop: PropDef, name: string) => Promise<Option | null>;
  saveOptions: (prop: PropDef, options: Option[]) => Promise<void>;
  addProperty: (name: string, type: CustomType) => Promise<CustomProp | null>;
  editProperty: (id: string, patch: { name?: string; type?: CustomType; options?: Option[] }) => Promise<void>;
  deleteProperty: (id: string) => Promise<void>;
  saveTemplate: (name: string, data: Record<string, unknown>) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  undo: () => void;
  /** Change a row in the browser only (e.g. the comment count after posting). */
  local: (id: string, partial: Partial<import("@/lib/task-db").Row>) => void;
};

export const Db = createContext<DbApi | null>(null);
export function useDb(): DbApi {
  const v = useContext(Db);
  if (!v) throw new Error("useDb outside TaskDatabase");
  return v;
}

export async function api<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? "Something went wrong");
  return j as T;
}
