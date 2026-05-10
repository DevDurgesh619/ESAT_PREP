"use client";
import { useActionState } from "react";
import { captureEmail, type SubmitDiagState } from "./actions";

const initial: SubmitDiagState = { error: null, ok: false };

export function EmailCaptureForm() {
  const [state, action, pending] = useActionState(captureEmail, initial);
  return (
    <form action={action} className="mt-6 space-y-3">
      <label className="block">
        <span className="block text-sm font-medium">Email</span>
        <input
          name="email"
          type="email"
          required
          className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          data-testid="diag-email"
        />
      </label>
      <label className="block">
        <span className="block text-sm font-medium">Display name (optional)</span>
        <input
          name="display_name"
          type="text"
          className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          data-testid="diag-display-name"
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          required
          name="privacy_policy_accepted"
          className="mt-1"
          data-testid="diag-privacy"
        />
        <span>
          I accept the privacy policy and consent to my email being processed
          under DPDP Act 2023 / GDPR.
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          name="marketing_consent"
          className="mt-1"
          data-testid="diag-marketing"
        />
        <span>Send me my result and product updates (optional).</span>
      </label>

      {state.error && (
        <p data-testid="diag-form-error" className="text-sm text-red-600">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        data-testid="diag-submit"
      >
        {pending ? "Saving…" : "Save result and continue"}
      </button>
    </form>
  );
}
