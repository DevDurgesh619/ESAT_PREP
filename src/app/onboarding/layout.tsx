// Gate /onboarding/* — must be authenticated and email-verified.
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cu = await getCurrentUser();
  if (!cu) redirect("/signin");
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (cu.profile && cu.profile.onboardingCompletedAt) redirect("/dashboard");

  return (
    <div className="min-h-dvh bg-surface-muted">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-4 sm:px-6">
          <p className="text-base font-semibold tracking-tight text-text">
            ESAT Prep
            <span className="ml-2 text-text-subtle">· Onboarding</span>
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-6 sm:px-6 sm:pb-12 sm:pt-8">
        {children}
      </main>
    </div>
  );
}
