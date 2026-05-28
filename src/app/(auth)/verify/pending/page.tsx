import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { devEmailOutbox } from "@/db/schema/onboarding";

export const dynamic = "force-dynamic";

export default async function VerifyPendingPage() {
  const devLink = await loadLatestDevVerificationLink();

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="mt-2 text-sm text-text-muted">
        We&rsquo;ve sent a verification link to your inbox. Click the link to activate
        your account and continue to onboarding.
      </p>

      {devLink && (
        <div
          data-testid="dev-verify-card"
          className="mt-6 rounded border border-warning-border bg-warning-soft p-4 text-sm"
        >
          <p className="font-medium text-warning">Dev mode shortcut</p>
          <p className="mt-1 text-xs text-text-muted">
            Most recent verification email sent to{" "}
            <code className="rounded bg-surface px-1">{devLink.toEmail}</code>:
          </p>
          <Link
            href={devLink.url}
            data-testid="dev-verify-link"
            className="mt-3 inline-block rounded bg-primary px-3 py-2 font-medium text-primary-foreground"
          >
            Verify {devLink.toEmail}
          </Link>
        </div>
      )}

      <div className="mt-8 flex gap-3 text-sm">
        <Link href="/" className="underline">Back to home</Link>
        <Link href="/signin" className="underline">Sign in</Link>
      </div>

      <p className="mt-6 text-xs text-text-subtle">
        Dev mode: the verification URL is also written to the server console and
        the <code>dev_email_outbox</code> table.
      </p>
    </main>
  );
}

async function loadLatestDevVerificationLink(): Promise<
  { toEmail: string; url: string } | null
> {
  if (process.env.NODE_ENV === "production") return null;
  const rows = await db
    .select({
      toEmail: devEmailOutbox.toEmail,
      metadata: devEmailOutbox.metadata,
    })
    .from(devEmailOutbox)
    .where(sql`${devEmailOutbox.metadata}->>'type' = 'email_verification'`)
    .orderBy(sql`${devEmailOutbox.sentAt} DESC`)
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const meta = row.metadata as { verification_url?: string } | null;
  const url = meta?.verification_url;
  if (!url) return null;
  return { toEmail: row.toEmail, url };
}
