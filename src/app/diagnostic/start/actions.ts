"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { createDiagnosticSession } from "@/lib/diagnostic/diagnostic-session";

export async function beginDiagnostic(): Promise<void> {
  // If a signed-in user is starting the diagnostic, own the session by their
  // userId from the start — no anonymous sentinel + later link dance.
  // Their actions land in their account immediately and feed dashboard
  // readiness as soon as the diagnostic finishes.
  const session = await auth();
  const userId =
    typeof session?.user?.id === "string" ? session.user.id : undefined;

  const r = await createDiagnosticSession({ userId });
  const c = await cookies();
  // 2-hour cookie scope. Used by /diagnostic/[sessionId] to verify the
  // visitor is the one who started this session. Not security-grade.
  c.set("dx_session", r.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 2,
    path: "/diagnostic",
  });
  redirect(`/diagnostic/${r.sessionId}`);
}
