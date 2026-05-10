"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createDiagnosticSession } from "@/lib/diagnostic/diagnostic-session";

export async function beginDiagnostic(): Promise<void> {
  const r = await createDiagnosticSession();
  const c = await cookies();
  // 2-hour cookie scope. Used by /diagnostic/[sessionId] to verify the
  // visitor is the one who started this session. Not security-grade — the
  // diagnostic is anonymous and the only thing it gates is "no random
  // person can submit answers to your in-progress session."
  c.set("dx_session", r.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 2,
    path: "/diagnostic",
  });
  redirect(`/diagnostic/${r.sessionId}`);
}
