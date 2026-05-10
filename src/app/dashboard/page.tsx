import { redirect } from "next/navigation";
import Link from "next/link";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/session";

export default async function DashboardPage() {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (!cu.profile?.onboardingCompletedAt) redirect("/onboarding/courses");

  const tm = cu.profile.targetModules.join(", ") || "—";

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Welcome, {cu.user.displayName}</h1>
      <p className="mt-2 text-sm text-gray-600">
        Onboarding is complete. Your dashboard ships in Stage F.
      </p>
      <div className="mt-6 rounded border border-gray-300 bg-white p-4 text-sm">
        <p><strong>Target modules:</strong> <span data-testid="dashboard-target-modules">{tm}</span></p>
        <p><strong>Target sitting:</strong> {cu.profile.targetSitting}</p>
        <p><strong>Weekly hours:</strong> {cu.profile.weeklyHoursAvailable}</p>
      </div>
      <div className="mt-6 flex gap-3">
        <Link
          href="/practice/pacing/start"
          className="rounded bg-black px-4 py-2 text-sm text-white"
          data-testid="dashboard-pacing-link"
        >
          Pacing trainer
        </Link>
      </div>

      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/signin" });
        }}
        className="mt-6"
      >
        <button type="submit" className="rounded border border-gray-300 px-3 py-1 text-sm">
          Sign out
        </button>
      </form>
    </main>
  );
}
