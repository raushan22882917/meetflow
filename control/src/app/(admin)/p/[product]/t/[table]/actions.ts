"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { deleteRow, insertRow, mustTable, updateRow, type Values } from "@/lib/db";
import { decodePk } from "@/lib/format";

const base = (product: string, key: string) => `/p/${product}/t/${encodeURIComponent(key)}`;
const msg = (e: unknown) => ((e as { message?: string }).message ?? "Something went wrong").slice(0, 300);

/** Form fields are named "v:<column>"; a checked "null:<column>" box sends NULL; "set:<column>" marks the field as touched. */
function readValues(form: FormData, mode: "insert" | "update"): Values {
  const out: Values = {};
  for (const k of form.keys()) {
    if (!k.startsWith("set:")) continue;
    const name = k.slice(4);
    const isNull = form.get(`null:${name}`) === "on";
    const raw = form.get(`v:${name}`);
    const val = typeof raw === "string" ? raw : "";
    if (mode === "update") {
      // Only write fields that actually changed, so untouched values are never rewritten.
      const wasNull = form.get(`wasnull:${name}`) === "1";
      if (isNull === wasNull && (isNull || val === String(form.get(`orig:${name}`) ?? ""))) continue;
    }
    if (isNull) { out[name] = null; continue; }
    // On insert, an empty field means "use the column default".
    if (mode === "insert" && val === "") continue;
    out[name] = val;
  }
  return out;
}

export async function saveRow(productId: string, key: string, pkToken: string | null, form: FormData) {
  const admin = requireAdmin();
  const { p, t } = await mustTable(productId, key);
  if (p.readOnly) redirect(`${base(productId, key)}?err=${encodeURIComponent("This product is view only.")}`);
  const pk = decodePk(pkToken ?? undefined);
  const values = readValues(form, pk ? "update" : "insert");
  let dest: string;
  try {
    if (pk) {
      const n = await updateRow(p, t, pk, values);
      await audit({ admin, product: p.id, table: t.key, action: "update", pk, changed: Object.keys(values), ok: true });
      dest = `${base(productId, key)}?ok=${encodeURIComponent(n ? "Row updated." : "Nothing changed.")}`;
    } else {
      const created = await insertRow(p, t, values);
      await audit({ admin, product: p.id, table: t.key, action: "insert", pk: created ? Object.fromEntries(Object.entries(created).map(([k, v]) => [k, String(v)])) : undefined, changed: Object.keys(values), ok: true });
      dest = `${base(productId, key)}?ok=${encodeURIComponent("Row created.")}`;
    }
  } catch (e) {
    await audit({ admin, product: p.id, table: t.key, action: pk ? "update" : "insert", pk: pk ?? undefined, changed: Object.keys(values), ok: false, error: msg(e) });
    dest = `${base(productId, key)}/row?${pkToken ? `pk=${pkToken}&` : ""}err=${encodeURIComponent(msg(e))}`;
  }
  redirect(dest);
}

export async function removeRow(productId: string, key: string, pkToken: string) {
  const admin = requireAdmin();
  const { p, t } = await mustTable(productId, key);
  if (p.readOnly) redirect(`${base(productId, key)}?err=${encodeURIComponent("This product is view only.")}`);
  const pk = decodePk(pkToken);
  if (!pk) redirect(`${base(productId, key)}?err=${encodeURIComponent("Missing row key.")}`);
  let dest: string;
  try {
    const n = await deleteRow(p, t, pk);
    await audit({ admin, product: p.id, table: t.key, action: "delete", pk, ok: true });
    dest = `${base(productId, key)}?ok=${encodeURIComponent(n ? "Row deleted." : "Row was already gone.")}`;
  } catch (e) {
    await audit({ admin, product: p.id, table: t.key, action: "delete", pk, ok: false, error: msg(e) });
    dest = `${base(productId, key)}/row?pk=${pkToken}&err=${encodeURIComponent(msg(e))}`;
  }
  redirect(dest);
}
