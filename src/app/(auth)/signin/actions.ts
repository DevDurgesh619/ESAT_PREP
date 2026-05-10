"use server";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { signinInputSchema } from "@/lib/auth/signin";

export type SigninActionState = { error: string | null };

export async function signinAction(
  _prev: SigninActionState,
  form: FormData,
): Promise<SigninActionState> {
  const parsed = signinInputSchema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) {
    return { error: "Enter a valid email and password" };
  }

  try {
    // signIn invokes our Credentials.authorize which calls verifyCredentials.
    // On success, sets the JWT cookie. On failure, throws CredentialsSignin.
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch {
    return { error: "Invalid email or password" };
  }

  // Middleware will re-route based on status + onboarding state.
  redirect("/dashboard");
}
