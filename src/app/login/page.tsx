import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/site/chrome";
import { AuthForm } from "./buttons";

export const metadata = pageMeta({ title: "Log in", description: "Log in to your Promisely workspace.", path: "/login", noindex: true });

export default async function Login() {
  if (await getServerSession(authOptions)) redirect("/dashboard");
  return (
    <AuthShell title="Welcome back" sub="Log in to your Promisely workspace.">
      <AuthForm mode="login" google={!!process.env.GOOGLE_CLIENT_ID} microsoft={!!process.env.AZURE_AD_CLIENT_ID} github={!!process.env.AUTH_GITHUB_ID} demo={process.env.ENABLE_DEMO_LOGIN === "true" && process.env.NODE_ENV !== "production"} />
    </AuthShell>
  );
}
