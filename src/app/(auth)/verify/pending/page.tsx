export default function VerifyPendingPage() {
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="mt-2 text-sm text-gray-600">
        We've sent a verification link to your inbox. Click the link to activate
        your account and continue to onboarding.
      </p>
      <p className="mt-6 text-xs text-gray-500">
        Dev mode: the verification URL is also written to the server console and
        the <code>dev_email_outbox</code> table.
      </p>
    </main>
  );
}
