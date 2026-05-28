"use client";
import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { captureEmail, type SubmitDiagState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const NATIVE_CHECKBOX_CLASSES =
  "mt-0.5 size-4 rounded border border-input bg-surface text-brand-500 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring accent-brand-500";

const initial: SubmitDiagState = { error: null, ok: false };

export function EmailCaptureForm() {
  const [state, action, pending] = useActionState(captureEmail, initial);
  return (
    <form action={action} className="mt-4 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="diag-email">Email</Label>
        <Input
          id="diag-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          data-testid="diag-email"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="diag-display-name">Display name (optional)</Label>
        <Input
          id="diag-display-name"
          name="display_name"
          type="text"
          data-testid="diag-display-name"
        />
      </div>

      <div className="flex items-start gap-2.5 text-sm">
        <input
          id="diag-privacy"
          name="privacy_policy_accepted"
          type="checkbox"
          required
          data-testid="diag-privacy"
          className={NATIVE_CHECKBOX_CLASSES}
        />
        <Label htmlFor="diag-privacy" className="cursor-pointer font-normal leading-snug">
          I accept the privacy policy and consent to my email being processed
          under DPDP Act 2023 / GDPR.
        </Label>
      </div>

      <div className="flex items-start gap-2.5 text-sm text-text-muted">
        <input
          id="diag-marketing"
          name="marketing_consent"
          type="checkbox"
          data-testid="diag-marketing"
          className={NATIVE_CHECKBOX_CLASSES}
        />
        <Label htmlFor="diag-marketing" className="cursor-pointer font-normal leading-snug">
          Send me my result and product updates (optional).
        </Label>
      </div>

      {state.error ? (
        <p data-testid="diag-form-error" className="text-sm text-error">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} data-testid="diag-submit">
        {pending ? "Saving…" : "Save result and continue"}
        {!pending ? <ArrowRight /> : null}
      </Button>
    </form>
  );
}
