"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, ScrollText, ExternalLink } from "lucide-react";

type P = { id: string; name: string; url?: string; color: string; ok: boolean; tables: number; readOnly?: boolean };

export function Sidebar({ products, admin, logout }: { products: P[]; admin: string; logout: () => Promise<void> }) {
  const path = usePathname();
  const item = (href: string, active: boolean) => `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${active ? "bg-white/[0.08] text-white" : "text-neutral-400 hover:bg-white/[0.04] hover:text-white"}`;
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-white/[0.06] bg-[#0e0e10] p-3">
      <div className="px-2.5 pb-4 pt-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-500">Autobot360</p>
        <p className="text-base font-semibold">Control</p>
      </div>
      <nav className="space-y-0.5">
        <Link href="/" className={item("/", path === "/")}><LayoutDashboard className="h-4 w-4" />All products</Link>
        <Link href="/audit" className={item("/audit", path === "/audit")}><ScrollText className="h-4 w-4" />Change log</Link>
      </nav>
      <p className="mt-6 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Products</p>
      <nav className="mt-1.5 space-y-0.5" aria-label="Products">
        {products.map((p) => {
          const active = path.startsWith(`/p/${p.id}`);
          return (
            <Link key={p.id} href={`/p/${p.id}`} className={item(`/p/${p.id}`, active)}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.ok ? <span className="text-[10px] text-neutral-500">{p.tables} tables</span> : <span className="text-[10px] text-red-400">offline</span>}
            </Link>
          );
        })}
        {!products.length && <p className="px-2.5 text-xs text-neutral-500">No products configured. Set PRODUCTS in the environment.</p>}
      </nav>
      <div className="mt-auto space-y-2 border-t border-white/[0.06] pt-3">
        {products.filter((p) => p.url && path.startsWith(`/p/${p.id}`)).map((p) => <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className={item("", false)}><ExternalLink className="h-4 w-4" />Open {p.name}</a>)}
        <div className="flex items-center gap-2 px-2.5 text-xs text-neutral-400">
          <span className="min-w-0 flex-1 truncate">{admin}</span>
          <form action={logout}><button aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 hover:bg-white/[0.06] hover:text-white"><LogOut className="h-4 w-4" /></button></form>
        </div>
      </div>
    </aside>
  );
}
