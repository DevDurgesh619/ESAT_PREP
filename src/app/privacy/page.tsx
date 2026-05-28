// Cohort-phase privacy notice. Replace with a counsel-reviewed document
// before opening public sign-ups.
export const metadata = { title: "Privacy policy — ESAT Prep" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <article className="prose-sm text-text">
        <h1 className="mb-2 text-3xl font-semibold">Privacy policy</h1>
        <p className="text-xs text-text-subtle">Last updated: 2026-05-27</p>

        <h2 className="mt-8 text-lg font-semibold">What we collect</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
          <li>
            <strong>Account</strong>: display name, email address, password
            (stored as an argon2id hash, never plain).
          </li>
          <li>
            <strong>Onboarding context</strong>: target universities, target
            sitting, current year, parallel curricula, weekly hours,
            geography.
          </li>
          <li>
            <strong>Study activity</strong>: question attempts, timings,
            chosen answers, session events. Stored against your account in
            an append-only log.
          </li>
        </ul>

        <h2 className="mt-6 text-lg font-semibold">How we use it</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Solely to operate the prep service for you — generate your
          readiness scores, your task queue, your session history. We do
          not sell, rent, or share your data with third parties. We may use
          aggregated, de-identified statistics to improve the product.
        </p>

        <h2 className="mt-6 text-lg font-semibold">How we store it</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Email addresses are stored both encrypted (for transactional sends)
          and as a hash (for lookup). Passwords are argon2id-hashed. The
          database is hosted on infrastructure we control; we do not back up
          to third-party providers during the prototype phase.
        </p>

        <h2 className="mt-6 text-lg font-semibold">Your rights</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Under the DPDP Act 2023 (India) and GDPR (EU/UK) you may request a
          copy of your data, correct it, or delete your account. Contact the
          operator using the address you received your invite from. We will
          respond within 30 days.
        </p>

        <h2 className="mt-6 text-lg font-semibold">Email</h2>
        <p className="mt-2 text-sm leading-relaxed">
          During the invited-cohort phase, password-reset and verification
          emails are relayed manually by the operator from a real inbox.
          Pre-public-launch we will switch to a regulated transactional
          email provider.
        </p>

        <h2 className="mt-6 text-lg font-semibold">Changes</h2>
        <p className="mt-2 text-sm leading-relaxed">
          We will update this notice and post a new &ldquo;last updated&rdquo;
          date when the product or the legal posture changes materially.
        </p>

        <p className="mt-8 text-xs text-text-subtle">
          See also our{" "}
          <a href="/terms" className="underline hover:text-text">
            terms of use
          </a>
          .
        </p>
      </article>
    </main>
  );
}
