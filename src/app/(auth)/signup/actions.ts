"use server";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { createAccount, signupInputSchema } from "@/lib/auth/signup";

export type SignupActionState = { error: string | null };

export async function signupAction(
  _prev: SignupActionState,
  form: FormData,
): Promise<SignupActionState> {
  const parsed = signupInputSchema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
    display_name: form.get("display_name"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const result = await createAccount(parsed.data);
  if (!result.ok) {
    if (result.reason === "email_taken") {
      return { error: "An account with that email already exists. Try signing in." };
    }
    return { error: "Could not create account" };
  }

  // Stage UI.3 — auto-signin after account creation so the user lands
  // logged-in on the onboarding flow. Auth.js sets the JWT session cookie
  // synchronously; redirect: false prevents a server-side redirect inside
  // the signIn call (we issue our own redirect below).
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch (e) {
    // If auto-signin fails for any reason, send them to /signin to log in
    // manually — the account exists and is active.
    console.error("[signup] auto-signin failed", e);
    redirect("/signin");
  }

  redirect("/onboarding/courses");
}
