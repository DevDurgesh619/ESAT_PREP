"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { createDiagnosticSession } from "@/lib/diagnostic/diagnostic-session";
import {
  normalizeDiagnosticModules,
  DiagnosticModuleSelectionError,
} from "@/lib/diagnostic/select-diagnostic-questions";
import { MODULES, type Module } from "@/db/enums";

export async function beginDiagnostic(formData: FormData): Promise<void> {
  // Read the modules the student chose. normalizeDiagnosticModules forces
  // m1 to be present even if the checkbox was somehow stripped client-side.
  const raw = formData.getAll("modules").map((v) => String(v));
  const valid = raw.filter((m) =>
    (MODULES as readonly string[]).includes(m),
  );

  let modules: Module[];
  try {
    modules = normalizeDiagnosticModules(valid);
  } catch (e) {
    const msg =
      e instanceof DiagnosticModuleSelectionError
        ? e.message
        : "invalid_selection";
    redirect(`/diagnostic/start?error=${encodeURIComponent(msg)}`);
  }

  // If a signed-in user is starting the diagnostic, own the session by their
  // userId from the start — no anonymous sentinel + later link dance.
  const session = await auth();
  const userId =
    typeof session?.user?.id === "string" ? session.user.id : undefined;

  const r = await createDiagnosticSession({ userId, modules });
  const c = await cookies();
  c.set("dx_session", r.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 2,
    path: "/diagnostic",
  });
  redirect(`/diagnostic/${r.sessionId}`);
}
