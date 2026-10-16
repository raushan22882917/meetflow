import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/site/chrome";
import { ForgotForm } from "./form";

export const metadata = pageMeta({ title: "Forgot password", description: "Reset your Promisely password.", path: "/forgot", noindex: true });
export default function Forgot() {
  return (
    <AuthShell title="Reset your password" sub="Enter your email and we'll send you a reset link.">
      <ForgotForm />
    </AuthShell>
  );
}
