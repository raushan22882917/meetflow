import type { Column, Pk, Table } from "./db";

/** Row key in URLs: base64url JSON of the primary-key values. */
export const encodePk = (t: Table, row: Record<string, unknown>) => Buffer.from(JSON.stringify(Object.fromEntries(t.pk.map((k) => [k, toText(row[k])])))).toString("base64url");
export function decodePk(s: string | undefined): Pk | null {
  if (!s) return null;
  try { const v = JSON.parse(Buffer.from(s, "base64url").toString()); return v && typeof v === "object" ? v : null; } catch { return null; }
}
export const tableParam = (t: Table) => encodeURIComponent(t.key);

/** Any database value → plain text (what the edit form shows). */
export function toText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return isNaN(v.getTime()) ? "" : v.toISOString();
  if (Buffer.isBuffer(v)) return `\\x${v.toString("hex")}`;
  if (Array.isArray(v)) return `{${v.map((x) => (typeof x === "string" ? `"${x.replace(/"/g, '\\"')}"` : toText(x))).join(",")}}`;
  if (typeof v === "object") return JSON.stringify(v, null, 2);
  return String(v);
}

/** Short cell text for the grid. */
export function cell(v: unknown, c: Column): { text: string; muted?: boolean; title?: string } {
  if (c.sensitive) return { text: v ? "•••• hidden" : "—", muted: true };
  if (v === null || v === undefined) return { text: "null", muted: true };
  if (v instanceof Date) return { text: v.toISOString().replace("T", " ").slice(0, 19), title: v.toISOString() };
  if (typeof v === "boolean") return { text: v ? "true" : "false" };
  if (Buffer.isBuffer(v)) return { text: `${v.length} bytes`, muted: true };
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return { text: s.length > 80 ? `${s.slice(0, 80)}…` : s, title: s.length > 80 ? s.slice(0, 2000) : undefined };
}

export const isJson = (c: Column) => c.udt === "json" || c.udt === "jsonb";
export const isLongText = (c: Column) => c.udt === "text" || isJson(c) || c.udt.startsWith("_");
export const isBool = (c: Column) => c.udt === "bool";
export const isTime = (c: Column) => /^timestamp|^date$/.test(c.type);

export const num = (n: number) => new Intl.NumberFormat("en-IN").format(n);
export const pct = (x: number) => `${x >= 0 ? "+" : ""}${Math.round(x * 100)}%`;
