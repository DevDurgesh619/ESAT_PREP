// Auth.js v5 placeholder. Stage A scope is configuration shape only.
//
// IMPORTANT — Stage B integration note:
// The @auth/drizzle-adapter expects the users table to expose Auth.js's
// canonical columns (name, email, emailVerified, image). Our application
// `user` table (spec §2.1) instead stores email_hash + email_encrypted,
// display_name, password_hash, and the privacy fields (DPDP/GDPR). These
// shapes are incompatible.
//
// Stage B must decide between:
//   (a) Use NextAuth's default adapter tables for auth state, and FK them
//       to our application `user.id`. The adapter never sees email_hash.
//   (b) Replace the Drizzle adapter with a custom adapter that maps the
//       Auth.js user shape onto our spec-shaped table.
//   (c) Drop the adapter entirely and run JWT sessions backed by our own
//       `user` table directly via a Credentials provider.
//
// Until that decision is made, this module exports a configured NextAuth
// instance with JWT sessions and no adapter — sufficient for Stage A
// typechecking and for routing scaffolds in Stage B to compile against.
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      name: "email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(_credentials) {
        // Stage B implements: hashEmail → lookup → argon2 verify → status check.
        return null;
      },
    }),
  ],
  pages: {
    signIn: "/signin",
  },
});
