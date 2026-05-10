"use client";
import { useActionState } from "react";
import Link from "next/link";
import { forgotPasswordAction, type ForgotPasswordActionState } from "./actions";

const initial: ForgotPasswordActionState = { sent: false, error: null };

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initial);

  if (state.sent) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="text-2xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-gray-600">
          If an account exists for that email, we've sent a reset link. The link
          expires in 1 hour.
        </p>
        <p className="mt-6 text-sm">
          <Link href="/signin" className="underline">Back to sign in</Link>
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Forgot password</h1>
      <p className="mt-2 text-sm text-gray-600">
        Enter the email on your account. We'll send a reset link.
      </p>
      <form action={action} className="mt-6 space-y-4">
        <label className="block">
          <span className="block text-sm font-medium">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          />
        </label>
        {state.error && (
          <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {pending ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </main>
  );
}
