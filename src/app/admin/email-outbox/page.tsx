// Admin email-outbox viewer — the single delivery surface during the
// manual-relay cohort phase. The operator reads recent rows (verification
// links, password-reset links) here and forwards them to the student
// out-of-band (WhatsApp, direct email from a real inbox, etc.). The route
// is admin-gated via /admin/layout.tsx.
//
// Replace this whole page when a real transactional email provider is
// wired and dev_email_outbox is dropped.
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { devEmailOutbox } from "@/db/schema/onboarding";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function fmtMeta(meta: unknown): { kind: string; url: string | null } {
  if (!meta || typeof meta !== "object") return { kind: "—", url: null };
  const m = meta as Record<string, unknown>;
  const kind = typeof m.type === "string" ? m.type : "—";
  const url =
    typeof m.verification_url === "string"
      ? m.verification_url
      : typeof m.reset_url === "string"
        ? m.reset_url
        : null;
  return { kind, url };
}

export default async function EmailOutboxPage() {
  const rows = await db
    .select()
    .from(devEmailOutbox)
    .orderBy(desc(devEmailOutbox.sentAt))
    .limit(100);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">Email outbox</h1>
        <p className="mt-1 text-sm text-text-subtle">
          Last 100 messages. During the invited-cohort phase these are
          delivered by manually relaying the URL to the student. Pre-launch:
          wire a real transactional provider and retire this surface.
        </p>
      </header>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-text-subtle">
            No messages yet.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto px-0 py-0">
            <table data-testid="email-outbox-table" className="w-full text-sm">
              <thead className="bg-surface-1">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Sent</th>
                  <th className="px-3 py-2 text-left font-medium">To</th>
                  <th className="px-3 py-2 text-left font-medium">Kind</th>
                  <th className="px-3 py-2 text-left font-medium">Subject</th>
                  <th className="px-3 py-2 text-left font-medium">Link</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const { kind, url } = fmtMeta(r.metadata);
                  return (
                    <tr
                      key={r.id}
                      data-testid={`email-row-${r.id}`}
                      className="border-t border-border align-top"
                    >
                      <td className="whitespace-nowrap px-3 py-2 text-text-subtle">
                        {r.sentAt.toISOString().replace("T", " ").slice(0, 19)}
                      </td>
                      <td className="px-3 py-2">{r.toEmail}</td>
                      <td className="px-3 py-2">{kind}</td>
                      <td className="px-3 py-2">{r.subject}</td>
                      <td className="px-3 py-2">
                        {url ? (
                          <code className="break-all text-xs text-brand-400">{url}</code>
                        ) : (
                          <span className="text-text-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
