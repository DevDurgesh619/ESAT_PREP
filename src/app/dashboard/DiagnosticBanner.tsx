import Link from "next/link";
import type { DiagnosticResult } from "@/db/schema/diagnostic";

const MODULE_LABEL: Record<string, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export function DiagnosticBanner({
  submissionId,
  submittedAt,
  result,
}: {
  submissionId: string;
  submittedAt: Date;
  result: DiagnosticResult;
}) {
  const daysAgo = Math.max(
    0,
    Math.floor((Date.now() - submittedAt.getTime()) / (24 * 60 * 60 * 1000)),
  );
  const focus = result.recommended_focus_topics.slice(0, 3).join(", ");
  return (
    <section
      data-testid="diagnostic-banner"
      data-days-ago={daysAgo}
      className="rounded border-l-4 border-blue-600 bg-blue-50 p-3 text-sm"
    >
      <p>
        <strong>Your diagnostic from {daysAgo === 0 ? "today" : `${daysAgo} day${daysAgo === 1 ? "" : "s"} ago`}.</strong>{" "}
        Strongest:{" "}
        <span data-testid="diagnostic-banner-strongest">
          {MODULE_LABEL[result.strongest_module] ?? result.strongest_module}
        </span>
        . Weakest:{" "}
        <span data-testid="diagnostic-banner-weakest">
          {MODULE_LABEL[result.weakest_module] ?? result.weakest_module}
        </span>
        .{focus && <> Suggested focus: {focus}.</>}{" "}
        <Link
          href={`/diagnostic/results/${submissionId}`}
          className="underline"
          data-testid="diagnostic-banner-link"
        >
          See full diagnostic
        </Link>
      </p>
    </section>
  );
}
