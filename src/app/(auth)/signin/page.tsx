"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signinAction, type SigninActionState } from "./actions";

const initial: SigninActionState = { error: null };

export default function SigninPage() {
  const [state, action, pending] = useActionState(signinAction, initial);

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 text-sm text-gray-600">
        Don't have an account? <Link href="/signup" className="underline">Create one</Link>.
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
        <label className="block">
          <span className="block text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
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
          {pending ? "Signing in…" : "Sign in"}
        </button>

        <p className="text-sm">
          <Link href="/forgot-password" className="underline">Forgot password?</Link>
        </p>
      </form>
    </main>
  );
}
