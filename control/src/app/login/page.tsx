import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkPassword, createSession, currentAdmin, throttle } from "@/lib/auth";

async function login(form: FormData) {
  "use server";
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || (await headers()).get("x-real-ip") || "local";
  if (!throttle(ip)) redirect("/login?e=wait");
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  if (!checkPassword(email, password)) redirect("/login?e=bad");
  createSession(email);
  redirect("/");
}

export default async function LoginPage(props: { searchParams: Promise<{ e?: string }> }) {
  const searchParams = await props.searchParams;
  if (currentAdmin()) redirect("/");
  const configured = !!process.env.ADMIN_EMAIL && !!process.env.ADMIN_PASSWORD_HASH && (process.env.SESSION_SECRET?.length ?? 0) >= 32;
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <form action={login} className="card w-full max-w-sm space-y-4 p-6">
        <div>
          <p className="label">Autobot360</p>
          <h1 className="mt-1 text-xl font-semibold">Control panel</h1>
          <p className="mt-1 text-sm text-neutral-400">Admins only. Every change is logged.</p>
        </div>
        {!configured && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Set ADMIN_EMAIL, ADMIN_PASSWORD_HASH and SESSION_SECRET in the environment to enable sign-in.</p>}
        {searchParams.e === "bad" && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">Wrong email or password.</p>}
        {searchParams.e === "wait" && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">Too many attempts. Try again in 15 minutes.</p>}
        <label className="block space-y-1.5"><span className="label">Email</span><input name="email" type="email" required autoComplete="username" className="input" /></label>
        <label className="block space-y-1.5"><span className="label">Password</span><input name="password" type="password" required autoComplete="current-password" className="input" /></label>
        <button className="btn-primary w-full" disabled={!configured}>Sign in</button>
      </form>
    </main>
  );
}
