"use client";
import { Suspense, useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Info } from "lucide-react";
import { signupAction, type SignupActionState } from "./actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initial: SignupActionState = { error: null };

function SignupForm() {
  const [state, action, pending] = useActionState(signupAction, initial);
  const params = useSearchParams();
  const prefillEmail = params.get("diagnostic_email") ?? "";
  const fromDiagnostic = prefillEmail.length > 0;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <div className="text-center">
        <Link href="/" className="text-base font-semibold tracking-tight text-text">
          ESAT Prep
        </Link>
      </div>

      <Card className="mt-6 gap-0">
        <div className="px-6 py-7 sm:px-8 sm:py-8">
          <h1 className="text-2xl font-semibold tracking-tight text-text">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Already have one?{" "}
            <Link href="/signin" className="font-medium text-brand-400 hover:underline">
              Sign in
            </Link>
            .
          </p>

          {fromDiagnostic ? (
            <Alert
              data-testid="signup-diagnostic-banner"
              className="mt-4 border-brand-500/30 bg-brand-500/[0.06] text-text"
            >
              <Info aria-hidden="true" />
              <AlertTitle>Saving your diagnostic</AlertTitle>
              <AlertDescription>
                We&rsquo;ll save your diagnostic results to this account. Use the
                same email below.
              </AlertDescription>
            </Alert>
          ) : null}

          <form action={action} className="mt-6 space-y-4">
            <Field
              id="signup-display-name"
              name="display_name"
              label="Display name"
              type="text"
              autoComplete="name"
              required
            />
            <Field
              id="signup-email"
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              defaultValue={prefillEmail}
            />
            <Field
              id="signup-password"
              name="password"
              label="Password (12+ characters)"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
            />

            {state.error ? (
              <p data-testid="form-error" className="text-sm text-error">
                {state.error}
              </p>
            ) : null}

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Creating account…" : "Create account"}
            </Button>

            <p className="text-center text-xs leading-relaxed text-text-subtle">
              By creating an account you agree to our{" "}
              <a href="/terms" className="underline hover:text-text">
                terms of use
              </a>{" "}
              and our{" "}
              <a href="/privacy" className="underline hover:text-text">
                privacy policy
              </a>
              {" "}(DPDP Act 2023 / GDPR).
            </p>
          </form>
        </div>
      </Card>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center p-8 text-sm text-text-muted">
          Loading…
        </main>
      }
    >
      <SignupForm />
    </Suspense>
  );
}

function Field({
  id,
  name,
  label,
  type,
  autoComplete,
  required,
  minLength,
  defaultValue,
}: {
  id: string;
  name: string;
  label: string;
  type: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  defaultValue?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        defaultValue={defaultValue}
      />
    </div>
  );
}
