// Gate /admin/* — must be authenticated, active, and role='admin'.
// Server-component check (not Edge middleware) because role lives in the DB
// and the JWT only carries id + status.
import { redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/session";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (cu.user.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <h1 className="text-lg font-semibold">Admin</h1>
          <nav className="flex gap-4 text-sm">
            <Link href="/admin/content" className="underline">Content</Link>
            <Link href="/dashboard" className="underline">Dashboard</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-6">{children}</div>
    </div>
  );
}
