"use client";
import { formatBlankConfirmationCopy } from "@/lib/mock/forced-answer";

export function BlankConfirmation({
  blankCount,
  onJumpToFirstBlank,
  onSubmitAnyway,
  pending,
}: {
  blankCount: number;
  onJumpToFirstBlank: () => void;
  onSubmitAnyway: () => void;
  pending: boolean;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="blank-confirmation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
    >
      <div className="max-w-md rounded bg-white p-6 shadow">
        <h3 className="text-lg font-semibold">Hold on — blanks detected</h3>
        <p data-testid="blank-confirmation-copy" className="mt-3 text-sm">
          {formatBlankConfirmationCopy(blankCount)}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onJumpToFirstBlank}
            disabled={pending}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm"
            data-testid="blank-go-back"
          >
            Go back to first blank
          </button>
          <button
            type="button"
            onClick={onSubmitAnyway}
            disabled={pending}
            className="rounded bg-red-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            data-testid="blank-submit-anyway"
          >
            Submit anyway
          </button>
        </div>
      </div>
    </div>
  );
}
