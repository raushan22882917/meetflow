import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Landing } from "@/components/landing";

export default async function Home() {
  if (await getServerSession(authOptions)) redirect("/dashboard");
  return <Landing />;
}
