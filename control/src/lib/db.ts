import { Pool, types, type PoolClient } from "pg";
import { productById, type Product } from "./products";

// Keep dates and timestamps as the exact text Postgres sends. Parsing them into JS Dates applies the server's
// time zone to "timestamp without time zone" columns, which would shift values when they're saved back.
for (const oid of [1082, 1114, 1184]) types.setTypeParser(oid, (v: string) => v);
// Big integers (counts, bigint ids) stay exact as text instead of losing precision as JS numbers.
types.setTypeParser(20, (v: string) => v);

/* ---------- connections ---------- */

const g = globalThis as unknown as { __controlPools?: Map<string, Pool> };
const pools = (g.__controlPools ??= new Map());

export function pool(p: Product): Pool {
  let pl = pools.get(p.id);
  if (!pl) {
    pl = new Pool({ connectionString: p.db, max: 4, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 8_000, statement_timeout: 15_000, application_name: "autobot-control" });
    pl.on("error", (e: Error) => console.error(`[control] ${p.id} pool error:`, e.message));
    pools.set(p.id, pl);
  }
  return pl;
}

export async function q<T = Record<string, unknown>>(p: Product, sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool(p).query(sql, params);
  return r.rows as T[];
}

export async function tx<T>(p: Product, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool(p).connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export function mustProduct(id: string): Product {
  const p = productById(id);
  if (!p) throw new Error("Unknown product");
  return p;
}

/* ---------- schema introspection ---------- */

export type Column = {
  name: string; type: string; udt: string; nullable: boolean; hasDefault: boolean; generated: boolean;
  isPk: boolean; sensitive: boolean; enumValues: string[] | null; position: number;
};
export type Table = { schema: string; name: string; key: string; columns: Column[]; pk: string[]; estRows: number; createdCol: string | null };

/** Column names whose values never leave the server and can't be edited from the panel. */
const SENSITIVE = /(pass(word|wd)?|_hash$|^hash$|hash$|secret|token|api_?key|private_?key|ics_?key|feed_?key|encryption|salt|otp|totp|mfa|credential|refresh|session_?state|storage_?state|signature)/i;
/** Timestamp columns that mean "row created at", in priority order. */
const CREATED = ["created_at", "createdat", "created", "inserted_at", "date_joined", "created_on", "createdon", "signup_at"];

const SYS_SCHEMAS = "('pg_catalog','information_schema','pg_toast')";

const schemaCache = new Map<string, { at: number; tables: Table[] }>();
const SCHEMA_TTL = 60_000;

export async function tables(p: Product, fresh = false): Promise<Table[]> {
  const hit = schemaCache.get(p.id);
  if (!fresh && hit && Date.now() - hit.at < SCHEMA_TTL) return hit.tables;
  const cols = await q<{ schema: string; table: string; name: string; type: string; udt: string; nullable: boolean; has_default: boolean; generated: boolean; position: number; enum_values: string[] | null }>(p, `
    select n.nspname as schema, c.relname as table, a.attname as name,
           format_type(a.atttypid, a.atttypmod) as type, t.typname as udt,
           not a.attnotnull as nullable, (a.atthasdef or a.attidentity <> '') as has_default,
           (a.attgenerated <> '') as generated, a.attnum as position,
           case when t.typtype = 'e' then (select array_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid) end as enum_values
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid and c.relkind in ('r','p')
    join pg_namespace n on n.oid = c.relnamespace and n.nspname not in ${SYS_SCHEMAS} and n.nspname not like 'pg_temp%'
    join pg_type t on t.oid = a.atttypid
    where a.attnum > 0 and not a.attisdropped
    order by n.nspname, c.relname, a.attnum`);
  const pks = await q<{ schema: string; table: string; col: string; ord: number }>(p, `
    select n.nspname as schema, c.relname as table, a.attname as col, k.ord
    from pg_index i
    join pg_class c on c.oid = i.indrelid
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
    join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
    where i.indisprimary and n.nspname not in ${SYS_SCHEMAS}
    order by k.ord`);
  const est = await q<{ schema: string; table: string; n: string }>(p, `
    select n.nspname as schema, c.relname as table, greatest(c.reltuples, 0)::bigint as n
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r','p') and n.nspname not in ${SYS_SCHEMAS}`);

  const byKey = new Map<string, Table>();
  for (const c of cols) {
    const key = `${c.schema}.${c.table}`;
    let t = byKey.get(key);
    if (!t) { t = { schema: c.schema, name: c.table, key, columns: [], pk: [], estRows: 0, createdCol: null }; byKey.set(key, t); }
    t.columns.push({ name: c.name, type: c.type, udt: c.udt, nullable: c.nullable, hasDefault: c.has_default, generated: c.generated, isPk: false, sensitive: SENSITIVE.test(c.name), enumValues: c.enum_values, position: c.position });
  }
  for (const k of pks) { const t = byKey.get(`${k.schema}.${k.table}`); if (t) { t.pk.push(k.col); const col = t.columns.find((x) => x.name === k.col); if (col) { col.isPk = true; col.sensitive = false; } } }
  for (const e of est) { const t = byKey.get(`${e.schema}.${e.table}`); if (t) t.estRows = Number(e.n); }
  for (const t of byKey.values()) {
    const ts = t.columns.filter((c) => /^timestamp|^date$/.test(c.type));
    t.createdCol = CREATED.map((n) => ts.find((c) => c.name.toLowerCase() === n)?.name).find(Boolean) ?? null;
  }
  const list = [...byKey.values()].sort((a, b) => (a.schema === b.schema ? a.name.localeCompare(b.name) : a.schema === "public" ? -1 : b.schema === "public" ? 1 : a.schema.localeCompare(b.schema)));
  schemaCache.set(p.id, { at: Date.now(), tables: list });
  return list;
}

export async function table(p: Product, key: string): Promise<Table> {
  const t = (await tables(p)).find((x) => x.key === key);
  if (!t) throw new Error("Unknown table");
  return t;
}

/* ---------- safe SQL building (identifiers only ever come from introspection) ---------- */

export const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
export const qualified = (t: Table) => `${ident(t.schema)}.${ident(t.name)}`;
const col = (t: Table, name: string) => { const c = t.columns.find((x) => x.name === name); if (!c) throw new Error(`Unknown column ${name}`); return c; };

/** Value from a form string → SQL parameter, cast by the column's real type in the query. */
function param(c: Column, raw: string | null): string | null {
  if (raw === null) return null;
  if (c.udt === "bool") return /^(true|t|1|yes|on)$/i.test(raw.trim()) ? "true" : "false";
  return raw;
}

export type ListOpts = { page: number; size: number; sort?: string; dir?: "asc" | "desc"; search?: string; filterCol?: string; filterVal?: string };

export async function listRows(p: Product, t: Table, o: ListOpts) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (o.search?.trim()) {
    const searchable = t.columns.filter((c) => !c.sensitive && !["bytea"].includes(c.udt));
    params.push(`%${o.search.trim()}%`);
    where.push(`(${searchable.map((c) => `${ident(c.name)}::text ilike $${params.length}`).join(" or ")})`);
  }
  if (o.filterCol && o.filterVal !== undefined) {
    const c = col(t, o.filterCol);
    if (!c.sensitive) { params.push(o.filterVal); where.push(`${ident(c.name)}::text = $${params.length}`); }
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const sortCol = o.sort && t.columns.some((c) => c.name === o.sort && !c.sensitive) ? o.sort : t.createdCol ?? t.pk[0] ?? t.columns[0]?.name;
  const order = sortCol ? `order by ${ident(sortCol)} ${o.dir === "asc" ? "asc" : "desc"} nulls last` : "";
  const size = Math.min(Math.max(o.size, 5), 200);
  const offset = Math.max(0, (o.page - 1) * size);
  const select = t.columns.map((c) => (c.sensitive ? `(${ident(c.name)} is not null) as ${ident(c.name)}` : ident(c.name))).join(", ");
  const rows = await q(p, `select ${select} from ${qualified(t)} ${w} ${order} limit ${size} offset ${offset}`, params);
  const total = Number((await q<{ n: string }>(p, `select count(*)::bigint as n from ${qualified(t)} ${w}`, params))[0]?.n ?? 0);
  return { rows, total, size, sortCol, dir: o.dir === "asc" ? "asc" : "desc" };
}

export type Pk = Record<string, string>;
const pkWhere = (t: Table, pk: Pk, start = 1) => {
  if (!t.pk.length) throw new Error("This table has no primary key, so rows can't be edited or deleted safely.");
  const params: unknown[] = [];
  const sql = t.pk.map((k, i) => { params.push(pk[k]); return `${ident(k)}::text = $${start + i}`; }).join(" and ");
  if (t.pk.some((k) => pk[k] === undefined)) throw new Error("Missing primary key value");
  return { sql, params };
};

export async function getRow(p: Product, t: Table, pk: Pk) {
  const { sql, params } = pkWhere(t, pk);
  const select = t.columns.map((c) => (c.sensitive ? `(${ident(c.name)} is not null) as ${ident(c.name)}` : ident(c.name))).join(", ");
  return (await q(p, `select ${select} from ${qualified(t)} where ${sql} limit 1`, params))[0] ?? null;
}

/** Values: column → string (set), null (set NULL). Columns not present are left alone / use their default. */
export type Values = Record<string, string | null>;

function writable(t: Table, values: Values) {
  return Object.entries(values).map(([name, v]) => {
    const c = col(t, name);
    if (c.sensitive) throw new Error(`${name} is a protected field and can't be changed here.`);
    if (c.generated) throw new Error(`${name} is generated by the database.`);
    if (v === null && !c.nullable) throw new Error(`${name} can't be empty.`);
    return { c, v: param(c, v) };
  });
}

export async function insertRow(p: Product, t: Table, values: Values) {
  const w = writable(t, values);
  const sql = w.length
    ? `insert into ${qualified(t)} (${w.map(({ c }) => ident(c.name)).join(", ")}) values (${w.map(({ c }, i) => `$${i + 1}::${c.type}`).join(", ")}) returning ${t.pk.length ? t.pk.map(ident).join(", ") : "1 as ok"}`
    : `insert into ${qualified(t)} default values returning ${t.pk.length ? t.pk.map(ident).join(", ") : "1 as ok"}`;
  const r = await q(p, sql, w.map(({ v }) => v));
  return r[0] ?? null;
}

export async function updateRow(p: Product, t: Table, pk: Pk, values: Values) {
  const w = writable(t, values);
  if (!w.length) return 0;
  const sets = w.map(({ c }, i) => `${ident(c.name)} = $${i + 1}::${c.type}`).join(", ");
  const where = pkWhere(t, pk, w.length + 1);
  return tx(p, async (c) => {
    const r = await c.query(`update ${qualified(t)} set ${sets} where ${where.sql}`, [...w.map(({ v }) => v), ...where.params]);
    if ((r.rowCount ?? 0) > 1) throw new Error("More than one row matched; nothing was changed.");
    return r.rowCount ?? 0;
  });
}

export async function deleteRow(p: Product, t: Table, pk: Pk) {
  const where = pkWhere(t, pk);
  return tx(p, async (c) => {
    const r = await c.query(`delete from ${qualified(t)} where ${where.sql}`, where.params);
    if ((r.rowCount ?? 0) > 1) throw new Error("More than one row matched; nothing was deleted.");
    return r.rowCount ?? 0;
  });
}

/* ---------- growth analytics ---------- */

export type Series = { day: string; n: number }[];

/** New rows per day for the last `days` days (zero-filled). */
export async function dailySeries(p: Product, t: Table, days = 30): Promise<Series> {
  if (!t.createdCol) return [];
  const c = ident(t.createdCol);
  const rows = await q<{ day: string; n: string }>(p, `
    select to_char(d, 'YYYY-MM-DD') as day, coalesce(x.n, 0)::bigint as n
    from generate_series((now() - ($1::int - 1) * interval '1 day')::date, now()::date, interval '1 day') d
    left join (select ${c}::date as day, count(*) as n from ${qualified(t)} where ${c} >= now()::date - $1::int group by 1) x on x.day = d::date
    order by d`, [days]);
  return rows.map((r) => ({ day: r.day, n: Number(r.n) }));
}

/** Rows created in the last N days and the N days before that. */
export async function periodCounts(p: Product, t: Table, days: number) {
  if (!t.createdCol) return null;
  const c = ident(t.createdCol);
  const r = (await q<{ cur: string; prev: string; total: string }>(p, `
    select count(*) filter (where ${c} >= now() - $1::int * interval '1 day')::bigint as cur,
           count(*) filter (where ${c} <  now() - $1::int * interval '1 day' and ${c} >= now() - 2 * $1::int * interval '1 day')::bigint as prev,
           count(*)::bigint as total
    from ${qualified(t)}`, [days]))[0];
  const cur = Number(r.cur), prev = Number(r.prev);
  return { cur, prev, total: Number(r.total), change: prev ? (cur - prev) / prev : cur ? 1 : 0 };
}

/** Weekly new rows for the last `weeks` weeks (for sparklines). */
export async function weeklySeries(p: Product, t: Table, weeks = 12): Promise<number[]> {
  if (!t.createdCol) return [];
  const c = ident(t.createdCol);
  const rows = await q<{ n: string }>(p, `
    select coalesce(x.n, 0)::bigint as n
    from generate_series(date_trunc('week', now()) - ($1::int - 1) * interval '1 week', date_trunc('week', now()), interval '1 week') as s(wk)
    left join (select date_trunc('week', ${c}) as wk, count(*) as n from ${qualified(t)} where ${c} >= date_trunc('week', now()) - $1::int * interval '1 week' group by 1) x on x.wk = s.wk
    order by s.wk`, [weeks]);
  return rows.map((r) => Number(r.n));
}

/** The table that best represents "users" or "customers" for headline growth. */
export function peopleTable(ts: Table[]): Table | null {
  const names = ["users", "user", "auth_user", "accounts_user", "customers", "customer", "members", "profiles", "accounts"];
  for (const n of names) { const t = ts.find((x) => x.name.toLowerCase() === n && x.createdCol); if (t) return t; }
  return ts.find((x) => /user|customer|member/i.test(x.name) && x.createdCol) ?? null;
}

export async function ping(p: Product): Promise<{ ok: boolean; ms: number; error?: string; version?: string }> {
  const t0 = Date.now();
  try {
    const r = await q<{ v: string }>(p, "select split_part(version(), ' ', 2) as v");
    return { ok: true, ms: Date.now() - t0, version: r[0]?.v };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, error: (e as Error).message.slice(0, 200) };
  }
}

export const mustTable = async (productId: string, key: string) => { const p = mustProduct(productId); return { p, t: await table(p, key) }; };
