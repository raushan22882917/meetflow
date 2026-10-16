import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/site/chrome";
import { ResetForm } from "./form";

export const metadata = pageMeta({ title: "Choose a new password", description: "Reset your Promisely password.", path: "/reset", noindex: true });
export default function Reset({ searchParams }: { searchParams: { email?: string; token?: string } }) {
  return (
    <AuthShell title="Choose a new password" sub="Use at least 8 characters.">
      <ResetForm email={searchParams.email ?? ""} token={searchParams.token ?? ""} />
    </AuthShell>
  );
}
