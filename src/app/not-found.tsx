import Link from "next/link";
import { Logo } from "@/components/logo";
import { ctaClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="hero-glow flex min-h-screen flex-col items-center justify-center gap-5 p-6 text-center">
      <Logo size={34} />
      <div className="font-display text-8xl">404</div>
      <p className="text-muted-foreground">We couldn&apos;t find that page.</p>
      <div className="flex gap-3"><Link href="/" className={ctaClass("outline")}>Home</Link><Link href="/dashboard" className={ctaClass()}>Dashboard</Link></div>
    </main>
  );
}
