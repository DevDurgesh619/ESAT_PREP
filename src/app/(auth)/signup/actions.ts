"use server";
import { redirect } from "next/navigation";
import { createAccount, signupInputSchema } from "@/lib/auth/signup";
import { getBaseUrl } from "@/lib/base-url";

export type SignupActionState = { error: string | null };

export async function signupAction(
  _prev: SignupActionState,
  form: FormData,
): Promise<SignupActionState> {
  const parsed = signupInputSchema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
    display_name: form.get("display_name"),
    marketing_consent: form.get("marketing_consent") === "on",
    privacy_policy_accepted: form.get("privacy_policy_accepted") === "on",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const result = await createAccount(parsed.data, getBaseUrl());
  if (!result.ok) {
    if (result.reason === "email_taken") {
      return { error: "An account with that email already exists. Try signing in." };
    }
    return { error: "Could not create account" };
  }

  redirect("/verify/pending");
}
