"use client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatBlankConfirmationCopy } from "@/lib/mock/forced-answer";

type ForcedAnswerDialogProps = {
  open: boolean;
  blankCount: number;
  onJumpToFirstBlank: () => void;
  onSubmitAnyway: () => void;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
};

export function ForcedAnswerDialog({
  open,
  blankCount,
  onJumpToFirstBlank,
  onSubmitAnyway,
  onOpenChange,
  pending,
}: ForcedAnswerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="blank-confirmation" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Hold on — blanks detected</DialogTitle>
          {/*
            Spec §6.4 verbatim. The string is produced by
            formatBlankConfirmationCopy() in src/lib/mock/forced-answer.ts and
            is guarded by src/lib/mock/forced-answer.test.ts. Do not
            interpolate, conditionalize, or reword.
          */}
          <DialogDescription
            data-testid="blank-confirmation-copy"
            className="text-text"
          >
            {formatBlankConfirmationCopy(blankCount)}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onJumpToFirstBlank}
            disabled={pending}
            data-testid="blank-go-back"
          >
            Go back to first blank
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onSubmitAnyway}
            disabled={pending}
            data-testid="blank-submit-anyway"
          >
            Submit anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
