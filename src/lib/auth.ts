import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import AzureADProvider from "next-auth/providers/azure-ad";
import GithubProvider from "next-auth/providers/github";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { db } from "./db";
import { verifyPassword } from "./password";
import { rateLimit } from "./ratelimit";

const providers: NextAuthOptions["providers"] = [];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}
if (process.env.AZURE_AD_CLIENT_ID && process.env.AZURE_AD_CLIENT_SECRET) {
  providers.push(
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET,
      tenantId: process.env.AZURE_AD_TENANT_ID ?? "common",
      allowDangerousEmailAccountLinking: true,
    }),
  );
}
// GitHub sign-in uses its own env pair so it can be a separate OAuth app from the GitHub Issues integration.
if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(GithubProvider({ clientId: process.env.AUTH_GITHUB_ID, clientSecret: process.env.AUTH_GITHUB_SECRET, allowDangerousEmailAccountLinking: true }));
}
// Email + password (real sign-up via /signup).
providers.push(
  CredentialsProvider({
    id: "password",
    name: "Email",
    credentials: { email: { type: "email" }, password: { type: "password" } },
    async authorize(creds) {
      const email = creds?.email?.toLowerCase().trim();
      if (!email || !creds?.password || !rateLimit(`login:${email}`, 10, 15 * 60_000)) return null;
      const u = await db.user.findUnique({ where: { email } });
      return u && (await verifyPassword(creds.password, u.passwordHash)) ? u : null;
    },
  }),
);
// Dev-only login so the app runs without OAuth credentials.
if (process.env.ENABLE_DEMO_LOGIN === "true" && process.env.NODE_ENV !== "production") {
  providers.push(
    CredentialsProvider({
      id: "demo",
      name: "Demo",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(creds) {
        const email = creds?.email?.toLowerCase().trim();
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) return null;
        return db.user.upsert({ where: { email }, update: {}, create: { email, name: email.split("@")[0] } });
      },
    }),
  );
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(db) as NextAuthOptions["adapter"],
  session: { strategy: "jwt" },
  providers,
  pages: { signIn: "/login" },
  events: {
    // Google/Microsoft have already verified the address.
    async signIn({ user, account }) {
      if (account?.type === "oauth" && user.id) await db.user.updateMany({ where: { id: user.id, emailVerified: null }, data: { emailVerified: new Date() } });
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.uid = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.uid) (session.user as { id?: string }).id = token.uid as string;
      return session;
    },
  },
};
