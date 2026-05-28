"use client";
import { use, useActionState } from "react";
import { resetAction, type ResetActionState } from "./actions";

const initial: ResetActionState = { error: null };

type Props = { params: Promise<{ token: string }> };

export default function ResetPasswordPage({ params }: Props) {
  const { token } = use(params);
  const [state, action, pending] = useActionState(resetAction, initial);

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <form action={action} className="mt-6 space-y-4">
        <input type="hidden" name="token" value={token} />
        <label className="block">
          <span className="block text-sm font-medium">New password (12+ characters)</span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            className="mt-1 block w-full rounded border border-border bg-surface px-3 py-2 text-text"
          />
        </label>
        {state.error && (
          <p data-testid="form-error" className="text-sm text-error">{state.error}</p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50"
        >
          {pending ? "Saving…" : "Reset password"}
        </button>
      </form>
    </main>
  );
}
