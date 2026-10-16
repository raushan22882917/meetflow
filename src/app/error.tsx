"use client";
import { useEffect } from "react";
import { Logo } from "@/components/logo";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <Logo size={40} />
      <h1 className="font-display text-3xl">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground">An unexpected error happened. It's been logged{error.digest ? ` (ref ${error.digest})` : ""}. Try again, or contact support with that reference.</p>
      <button onClick={reset} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-md hover:bg-primary/90">Try again</button>
    </main>
  );
}
