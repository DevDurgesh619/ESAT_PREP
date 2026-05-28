"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ForcedAnswerDialog } from "@/components/forced-answer-dialog";

export function ForcedAnswerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => setOpen(true)}>
        Show §6.4 dialog (n=3)
      </Button>
      <ForcedAnswerDialog
        open={open}
        onOpenChange={setOpen}
        blankCount={3}
        onJumpToFirstBlank={() => setOpen(false)}
        onSubmitAnyway={() => setOpen(false)}
      />
    </div>
  );
}
