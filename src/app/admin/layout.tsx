// Gate /admin/* — must be authenticated, active, and role='admin'.
// Server-component check (not Edge middleware) because role lives in the DB
// and the JWT only carries id + status.
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { AppHeader } from "../AppHeader";
import { MobileBottomNav } from "../MobileBottomNav";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (cu.user.role !== "admin") redirect("/dashboard");

  return (
    <div className="min-h-dvh bg-surface-muted pb-20 md:pb-0">
      <AppHeader title="ESAT Prep — Admin" role="admin" />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>
      <MobileBottomNav />
    </div>
  );
}
