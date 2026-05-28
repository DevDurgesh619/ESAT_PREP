// Cohort-phase terms of use. This is a placeholder reflecting the
// invite-only prototype posture; replace with a formal document before
// public sign-ups.
export const metadata = { title: "Terms of use — ESAT Prep" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <article className="prose-sm text-text">
        <h1 className="mb-2 text-3xl font-semibold">Terms of use</h1>
        <p className="text-xs text-text-subtle">Last updated: 2026-05-27</p>

        <h2 className="mt-8 text-lg font-semibold">1. Who can use the service</h2>
        <p className="mt-2 text-sm leading-relaxed">
          ESAT Prep is currently in a closed invite-only prototype phase.
          Accounts are issued to students preparing for the ESAT (Engineering
          and Science Admissions Test). If you received an invite, the
          service is intended for your personal study only.
        </p>

        <h2 className="mt-6 text-lg font-semibold">2. What we provide</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Practice questions, mock tests, a diagnostic, and a readiness
          dashboard built from your attempts. Question content is drawn from
          publicly available official sources (UAT-UK, ENGAA, NSAA, PAT) for
          this prototype phase. Score estimates are ranges with confidence
          framing, not point predictions, and should not be treated as
          guarantees of exam outcome.
        </p>

        <h2 className="mt-6 text-lg font-semibold">3. Your account</h2>
        <p className="mt-2 text-sm leading-relaxed">
          You are responsible for keeping your password confidential and for
          activity under your account. If you suspect unauthorised access,
          contact the operator.
        </p>

        <h2 className="mt-6 text-lg font-semibold">4. Acceptable use</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Do not share your account, scrape content, attempt to bypass
          authentication, or use the service to harass other users. We may
          suspend or remove accounts that violate these terms.
        </p>

        <h2 className="mt-6 text-lg font-semibold">5. No warranty</h2>
        <p className="mt-2 text-sm leading-relaxed">
          The prototype is provided as-is, without warranty of any kind.
          Content is being reviewed and may contain errors. Report issues to
          the operator.
        </p>

        <h2 className="mt-6 text-lg font-semibold">6. Changes</h2>
        <p className="mt-2 text-sm leading-relaxed">
          We may update these terms as the product develops. Continued use
          after an update constitutes acceptance.
        </p>

        <p className="mt-8 text-xs text-text-subtle">
          See also our{" "}
          <a href="/privacy" className="underline hover:text-text">
            privacy policy
          </a>
          .
        </p>
      </article>
    </main>
  );
}
