"use client";
import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { commitReview, type ReviewActionState } from "./actions";
import { Button } from "@/components/ui/button";

const initial: ReviewActionState = { error: null };

export function ReviewSubmit({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(commitReview, initial);
  return (
    <form action={action} className="contents">
      {state.error ? (
        <p
          data-testid="form-error"
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
        >
          {state.error}
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={disabled || pending}
        data-testid="confirm-onboarding"
        size="lg"
        className="w-full sm:w-auto"
      >
        {pending ? "Saving…" : "Confirm and continue"}
        {!pending ? <ArrowRight /> : null}
      </Button>
    </form>
  );
}
