import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Email verification", robots: { index: false, follow: false } };

export default async function Verified(props: { searchParams: Promise<{ ok?: string }> }) {
  const searchParams = await props.searchParams;
  const ok = searchParams.ok === "1";
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo size={36} />
      <h1 className="font-display text-3xl">{ok ? "Email verified ✓" : "That link didn't work"}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{ok ? "Thanks, your email is confirmed." : "It may have expired or already been used. Log in and request a new verification email."}</p>
      <Link href={ok ? "/dashboard" : "/login"} className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-md hover:bg-primary/90">{ok ? "Go to dashboard" : "Log in"}</Link>
    </main>
  );
}
