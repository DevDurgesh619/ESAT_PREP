// Mock surface — gated to authenticated, active, onboarded students.
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/session";

export default async function MockLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (!cu.profile?.onboardingCompletedAt) redirect("/onboarding/courses");

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <h1 className="text-lg font-semibold">Mock</h1>
          <nav className="flex gap-4 text-sm">
            <Link href="/dashboard" className="underline">Dashboard</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-6">{children}</div>
    </div>
  );
}
