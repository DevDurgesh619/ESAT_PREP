// Public diagnostic surface — NO auth gate. Cookie-scoped session id is used
// to scope which session a visitor can interact with.
import Link from "next/link";

export default function DiagnosticLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <h1 className="text-lg font-semibold">Free ESAT diagnostic</h1>
          <nav className="text-sm">
            <Link href="/signin" className="underline">Already have an account?</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-3xl p-6">{children}</div>
    </div>
  );
}
