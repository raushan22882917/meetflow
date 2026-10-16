export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { consumeToken } from "@/lib/authtokens";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const email = (u.searchParams.get("email") ?? "").toLowerCase();
  const ok = email && (await consumeToken("verify", email, u.searchParams.get("token") ?? ""));
  if (ok) await db.user.updateMany({ where: { email, emailVerified: null }, data: { emailVerified: new Date() } });
  return NextResponse.redirect(`${process.env.APP_URL}/verified?ok=${ok ? 1 : 0}`);
}
