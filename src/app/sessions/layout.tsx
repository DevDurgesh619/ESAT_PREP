// Session Review surface — gated to authenticated, active, onboarded students.
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { AppHeader } from "../AppHeader";

export default async function SessionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (!cu.profile?.onboardingCompletedAt) redirect("/onboarding/courses");

  return (
    <div className="min-h-dvh bg-surface-muted">
      <AppHeader title="ESAT Prep" role={cu.user.role === "admin" ? "admin" : "student"} />
      <div>{children}</div>
    </div>
  );
}
