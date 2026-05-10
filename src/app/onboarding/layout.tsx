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
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-3xl px-6 py-4">
          <h1 className="text-lg font-semibold">Onboarding</h1>
        </div>
      </header>
      <div className="mx-auto max-w-3xl p-6">{children}</div>
    </div>
  );
}
