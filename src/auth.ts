// Auth.js v5 configuration. JWT sessions, Credentials provider hitting our
// spec-shaped `user` table. No Drizzle adapter — see Stage A decisions log.
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { verifyCredentials, signinInputSchema } from "@/lib/auth/signin";

// In production, AUTH_SECRET MUST be a strong random value. Missing or the
// `.env.example` placeholder degrades JWT signing to a forgeable derived
// key — anyone could mint a session for any user. Fail-fast at boot.
if (process.env.NODE_ENV === "production") {
  const secret = (process.env.AUTH_SECRET ?? "").trim();
  if (!secret || secret.startsWith("replace_me")) {
    throw new Error(
      "AUTH_SECRET must be set to a strong random value in production " +
        "(`openssl rand -base64 32`). Refusing to start with a missing or " +
        "placeholder secret.",
    );
  }
}

const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SEC },
  providers: [
    Credentials({
      name: "email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = signinInputSchema.safeParse(raw);
        if (!parsed.success) return null;
        const result = await verifyCredentials(parsed.data);
        if (!result.ok) return null;
        // Auth.js will JWT-sign whatever we return here. Keep it minimal —
        // no email, no PII; just id + status. Fresh status is reloaded
        // from the DB on each request via lib/session.ts.
        return { id: result.userId, status: result.status } as {
          id: string;
          status: string;
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = (user as { id: string }).id;
        token.status = (user as { status?: string }).status;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid && session.user) {
        (session.user as { id?: string }).id = token.uid as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/signin",
  },
});

// Module augmentation so session.user.id is typed.
declare module "next-auth" {
  interface Session {
    user: {
      id?: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}


// Eslint hush for the unused `z` import — keep the dep in case future callbacks
// need it.
void z;
