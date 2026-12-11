import Link from "next/link";
import { notFound } from "next/navigation";
import { Key, Lock, Trash2 } from "lucide-react";
import { productById } from "@/lib/products";
import { getRow, table, type Column } from "@/lib/db";
import { decodePk, isBool, isJson, isLongText, isTime, toText } from "@/lib/format";
import { ConfirmButton } from "@/components/confirm-button";
import { removeRow, saveRow } from "../actions";

export default async function RowPage(
  props: { params: Promise<{ product: string; table: string }>; searchParams: Promise<{ pk?: string; err?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const p = productById(params.product);
  if (!p) notFound();
  const key = decodeURIComponent(params.table);
  const t = await table(p, key).catch(() => null);
  if (!t) notFound();
  const pk = decodePk(searchParams.pk);
  const row = pk ? await getRow(p, t, pk) : null;
  if (pk && !row) notFound();
  const isNew = !pk;
  const readOnly = !!p.readOnly || !t.pk.length;
  const back = `/p/${p.id}/t/${encodeURIComponent(t.key)}`;
  const save = saveRow.bind(null, p.id, t.key, searchParams.pk ?? null);
  const del = searchParams.pk ? removeRow.bind(null, p.id, t.key, searchParams.pk) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-6 lg:p-8">
      <header>
        <nav className="label"><Link href={`/p/${p.id}`} className="hover:text-white">{p.name}</Link> / <Link href={back} className="mono normal-case hover:text-white">{t.name}</Link></nav>
        <h1 className="mt-1 text-xl font-semibold">{isNew ? "New row" : readOnly ? "View row" : "Edit row"}</h1>
        {pk && <p className="mono mt-1 text-xs text-neutral-400">{Object.entries(pk).map(([k, v]) => `${k} = ${v}`).join(" · ")}</p>}
      </header>
      {searchParams.err && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">{searchParams.err}</p>}
      {isNew && <p className="text-sm text-neutral-400">Leave a field empty to use the database default. Fields marked * are required.</p>}

      <form action={save} className="card space-y-4 p-5">
        {t.columns.map((c) => <Field key={c.name} c={c} value={row?.[c.name]} isNew={isNew} readOnly={readOnly} />)}
        {!readOnly && (
          <div className="flex items-center gap-2 border-t border-white/[0.06] pt-4">
            <button className="btn-primary">{isNew ? "Create row" : "Save changes"}</button>
            <Link href={back} className="btn">Cancel</Link>
          </div>
        )}
      </form>

      {del && !readOnly && (
        <form action={del} className="card flex flex-wrap items-center justify-between gap-3 border-red-500/20 p-5">
          <div><p className="font-medium">Delete this row</p><p className="text-sm text-neutral-400">This can&apos;t be undone. Rows that depend on it may block the delete or be removed with it, depending on the database&apos;s rules.</p></div>
          <ConfirmButton className="btn-danger" message={`Delete this row from ${t.name}? This can't be undone.`}><Trash2 className="h-4 w-4" />Delete</ConfirmButton>
        </form>
      )}
    </div>
  );
}

function Field({ c, value, isNew, readOnly }: { c: Column; value: unknown; isNew: boolean; readOnly: boolean }) {
  const text = toText(value);
  const isNull = !isNew && (value === null || value === undefined);
  const locked = readOnly || c.sensitive || c.generated || (!isNew && c.isPk);
  const required = isNew && !c.nullable && !c.hasDefault;
  const name = `v:${c.name}`;
  const head = (
    <span className="flex items-center gap-2">
      <span className="label normal-case tracking-normal text-neutral-300">{c.isPk && <Key className="mr-1 inline h-3 w-3 text-amber-300" />}{c.name}{required && " *"}</span>
      <span className="mono text-[10px] text-neutral-600">{c.type}</span>
      {c.hasDefault && isNew && <span className="text-[10px] text-neutral-500">has default</span>}
    </span>
  );
  if (c.sensitive) return <div className="space-y-1.5">{head}<p className="flex items-center gap-1.5 text-sm text-neutral-500"><Lock className="h-3.5 w-3.5" />{value ? "Set (hidden)" : isNew ? "Protected: set it in the product itself" : "Empty"}. Protected fields can&apos;t be viewed or changed here.</p></div>;
  if (locked) return <div className="space-y-1.5">{head}<pre className="mono max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 px-3 py-2 text-xs text-neutral-300">{isNull ? "null" : text || "—"}</pre></div>;

  let input: React.ReactNode;
  if (c.enumValues) {
    input = <select name={name} defaultValue={text} className="input">{isNew && <option value="">(default)</option>}{c.enumValues.map((v) => <option key={v} value={v}>{v}</option>)}</select>;
  } else if (isBool(c)) {
    input = <select name={name} defaultValue={text || (isNew ? "" : "false")} className="input">{isNew && <option value="">(default)</option>}<option value="true">true</option><option value="false">false</option></select>;
  } else if (isLongText(c)) {
    input = <textarea name={name} defaultValue={text} rows={isJson(c) ? 8 : 3} className="input mono text-xs" placeholder={isJson(c) ? '{"key": "value"}' : c.udt.startsWith("_") ? "{a,b,c}" : ""} />;
  } else {
    input = <input name={name} defaultValue={text} className="input mono text-xs" placeholder={isTime(c) ? "2026-11-14T10:00:00Z" : ""} />;
  }
  return (
    <div className="space-y-1.5">
      {head}
      <input type="hidden" name={`set:${c.name}`} value="1" />
      {!isNew && <><input type="hidden" name={`orig:${c.name}`} value={text} /><input type="hidden" name={`wasnull:${c.name}`} value={isNull ? "1" : "0"} /></>}
      {input}
      {c.nullable && <label className="flex items-center gap-1.5 text-xs text-neutral-400"><input type="checkbox" name={`null:${c.name}`} defaultChecked={isNull} /> Set to null</label>}
    </div>
  );
}
