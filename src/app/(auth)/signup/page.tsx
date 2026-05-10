"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signupAction, type SignupActionState } from "./actions";

const initial: SignupActionState = { error: null };

export default function SignupPage() {
  const [state, action, pending] = useActionState(signupAction, initial);

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Create your ESAT Prep account</h1>
      <p className="mt-1 text-sm text-gray-600">
        Already have one? <Link href="/signin" className="underline">Sign in</Link>.
      </p>

      <form action={action} className="mt-6 space-y-4">
        <Field name="display_name" label="Display name" type="text" autoComplete="name" required />
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field
          name="password"
          label="Password (12+ characters)"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
        />

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="privacy_policy_accepted" required className="mt-1" />
          <span>
            I accept the privacy policy and consent to my data being processed under
            DPDP Act 2023 / GDPR.
          </span>
        </label>

        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" name="marketing_consent" className="mt-1" />
          <span>Send me product updates (optional).</span>
        </label>

        {state.error && (
          <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>
    </main>
  );
}

function Field({
  name, label, type, autoComplete, required, minLength,
}: {
  name: string;
  label: string;
  type: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
      />
    </label>
  );
}
