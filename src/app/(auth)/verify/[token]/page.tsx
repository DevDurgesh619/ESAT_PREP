import { redirect } from "next/navigation";
import Link from "next/link";
import { verifyEmail } from "@/lib/auth/verifyEmail";

type Props = {
  params: Promise<{ token: string }>;
};

export default async function VerifyTokenPage({ params }: Props) {
  const { token } = await params;
  const result = await verifyEmail(token);

  if (result.ok) {
    // Account is active. Send them to signin so they can establish a session
    // (we don't auto-sign-in from a server component because Auth.js v5's
    // signIn must be called in a server action context).
    redirect("/signin?verified=1");
  }

  const message =
    result.reason === "expired"
      ? "This verification link has expired."
      : result.reason === "already_consumed"
        ? "This link has already been used."
        : "We couldn't find that verification link.";

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Verification failed</h1>
      <p className="mt-2 text-sm text-text-muted">{message}</p>
      <p className="mt-6 text-sm">
        <Link href="/signin" className="underline">Sign in</Link> and request a new link.
      </p>
    </main>
  );
}
