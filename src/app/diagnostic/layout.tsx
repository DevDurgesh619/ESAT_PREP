// Public diagnostic surface — NO auth gate. Cookie-scoped session id is used
// to scope which session a visitor can interact with.
import Link from "next/link";

export default function DiagnosticLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-surface-muted">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="text-base font-semibold tracking-tight text-text">
            ESAT Prep
          </Link>
          <Link
            href="/signin"
            className="text-sm font-medium text-text-muted hover:text-text"
          >
            Already have an account?
          </Link>
        </div>
      </header>
      <div>{children}</div>
    </div>
  );
}
