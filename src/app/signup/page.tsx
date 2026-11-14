import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/site/chrome";
import { AuthForm } from "../login/buttons";

export const metadata = pageMeta({ title: "Create your free account", description: "Create a free Notemaker account: 1 hour of meeting recording a month, no card needed.", path: "/signup", noindex: false });

export default async function Signup() {
  if (await getServerSession(authOptions)) redirect("/dashboard");
  return (
    <AuthShell title="Create your account" sub="Start free. Set up your workspace in two minutes.">
      <AuthForm mode="signup" google={!!process.env.GOOGLE_CLIENT_ID} microsoft={!!process.env.AZURE_AD_CLIENT_ID} github={!!process.env.AUTH_GITHUB_ID} demo={false} />
    </AuthShell>
  );
}
