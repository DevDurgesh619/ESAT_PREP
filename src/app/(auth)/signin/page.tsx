"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signinAction, type SigninActionState } from "./actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initial: SigninActionState = { error: null };

export default function SigninPage() {
  const [state, action, pending] = useActionState(signinAction, initial);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <div className="text-center">
        <Link
          href="/"
          className="text-base font-semibold tracking-tight text-text"
        >
          ESAT Prep
        </Link>
      </div>

      <Card className="mt-6 gap-0">
        <div className="px-6 py-7 sm:px-8 sm:py-8">
          <h1 className="text-2xl font-semibold tracking-tight text-text">
            Sign in
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Don&rsquo;t have an account?{" "}
            <Link
              href="/signup"
              className="font-medium text-brand-400 hover:underline"
            >
              Create one
            </Link>
            .
          </p>

          <form action={action} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signin-email">Email</Label>
              <Input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signin-password">Password</Label>
              <Input
                id="signin-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>

            {state.error ? (
              <p data-testid="form-error" className="text-sm text-error">
                {state.error}
              </p>
            ) : null}

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? "Signing in…" : "Sign in"}
            </Button>

            <p className="text-sm">
              <Link
                href="/forgot-password"
                className="font-medium text-brand-400 hover:underline"
              >
                Forgot password?
              </Link>
            </p>
          </form>
        </div>
      </Card>
    </main>
  );
}
