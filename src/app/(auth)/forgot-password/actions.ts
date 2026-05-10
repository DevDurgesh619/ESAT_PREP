"use server";
import {
  forgotPasswordInputSchema,
  requestPasswordReset,
} from "@/lib/auth/forgotPassword";
import { getBaseUrl } from "@/lib/base-url";

export type ForgotPasswordActionState = { sent: boolean; error: string | null };

export async function forgotPasswordAction(
  _prev: ForgotPasswordActionState,
  form: FormData,
): Promise<ForgotPasswordActionState> {
  const parsed = forgotPasswordInputSchema.safeParse({
    email: form.get("email"),
  });
  if (!parsed.success) {
    return { sent: false, error: "Enter a valid email" };
  }
  await requestPasswordReset(parsed.data, getBaseUrl());
  return { sent: true, error: null };
}
