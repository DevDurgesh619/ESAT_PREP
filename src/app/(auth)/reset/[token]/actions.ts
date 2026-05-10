"use server";
import { redirect } from "next/navigation";
import { resetPassword, resetPasswordInputSchema } from "@/lib/auth/resetPassword";

export type ResetActionState = { error: string | null };

export async function resetAction(
  _prev: ResetActionState,
  form: FormData,
): Promise<ResetActionState> {
  const parsed = resetPasswordInputSchema.safeParse({
    token: form.get("token"),
    password: form.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const result = await resetPassword(parsed.data);
  if (!result.ok) {
    if (result.reason === "expired") return { error: "This reset link has expired." };
    if (result.reason === "already_consumed")
      return { error: "This reset link has already been used." };
    return { error: "We couldn't find that reset link." };
  }

  redirect("/signin?reset=1");
}
