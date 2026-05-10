"use client";
import { useActionState } from "react";
import { commitReview, type ReviewActionState } from "./actions";

const initial: ReviewActionState = { error: null };

export function ReviewSubmit({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(commitReview, initial);
  return (
    <form action={action} className="mt-8">
      {state.error && (
        <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
      )}
      <button
        type="submit"
        disabled={disabled || pending}
        data-testid="confirm-onboarding"
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
      >
        {pending ? "Saving…" : "Confirm and continue"}
      </button>
    </form>
  );
}
