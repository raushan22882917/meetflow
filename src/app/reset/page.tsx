import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/site/chrome";
import { ResetForm } from "./form";

export const metadata = pageMeta({ title: "Choose a new password", description: "Reset your Notemaker password.", path: "/reset", noindex: true });
export default async function Reset(props: { searchParams: Promise<{ email?: string; token?: string }> }) {
  const searchParams = await props.searchParams;
  return (
    <AuthShell title="Choose a new password" sub="Use at least 8 characters.">
      <ResetForm email={searchParams.email ?? ""} token={searchParams.token ?? ""} />
    </AuthShell>
  );
}
