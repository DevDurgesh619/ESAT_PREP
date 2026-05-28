import Link from "next/link";
import { BookOpen } from "lucide-react";
import { requireUser } from "@/lib/session";
import { loadHistoryForUser, HISTORY_LIMIT } from "@/lib/sessions/load-history";
import { HistoryRowCard } from "@/components/history-row-card";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default async function HistoryPage() {
  const cu = await requireUser();
  const rows = await loadHistoryForUser(cu.user.id);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Session history
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Every submitted or timed-out session, newest first.
        </p>
      </header>

      {rows.length === 0 ? (
        <div className="mt-8" data-testid="history-empty-wrapper">
          <EmptyState
            icon={<BookOpen className="size-6" />}
            title="No completed sessions yet"
            body={
              <span data-testid="history-empty">
                Start with the{" "}
                <Link href="/diagnostic/start" className="underline">
                  free diagnostic
                </Link>{" "}
                or a{" "}
                <Link href="/practice/pacing/start" className="underline">
                  practice trainer set
                </Link>
                .
              </span>
            }
            action={
              <div className="flex gap-2">
                <Button asChild>
                  <Link href="/diagnostic/start">Take diagnostic</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/practice/pacing/start">Practice</Link>
                </Button>
              </div>
            }
          />
        </div>
      ) : (
        <ol className="mt-6 space-y-3" data-testid="history-list">
          {rows.map((row) => (
            <li key={row.id}>
              <HistoryRowCard row={row} />
            </li>
          ))}
        </ol>
      )}

      {rows.length >= HISTORY_LIMIT ? (
        <p className="mt-4 text-xs text-text-subtle">
          Showing latest {HISTORY_LIMIT} sessions.
        </p>
      ) : null}
    </main>
  );
}
