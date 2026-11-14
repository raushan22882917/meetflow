import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { endSession, requireAdmin } from "@/lib/auth";
import { colorOf, products } from "@/lib/products";
import { ping, tables } from "@/lib/db";

async function logout() {
  "use server";
  endSession();
  redirect("/login");
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = requireAdmin();
  const list = await Promise.all(products().map(async (p, i) => {
    const s = await ping(p);
    const n = s.ok ? (await tables(p).catch(() => [])).length : 0;
    return { id: p.id, name: p.name, url: p.url, color: colorOf(p, i), ok: s.ok, tables: n, readOnly: p.readOnly };
  }));
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar products={list} admin={admin} logout={logout} />
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
