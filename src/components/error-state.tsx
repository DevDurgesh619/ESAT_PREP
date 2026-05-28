import * as React from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  title?: string;
  body?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
};

export function ErrorState({
  title = "Something went wrong",
  body = "Try refreshing the page. If the problem persists, contact support.",
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-error/40 bg-error/5 px-6 py-10 text-center",
        className,
      )}
    >
      <TriangleAlert className="mb-3 size-6 text-error" aria-hidden="true" />
      <p className="text-base font-semibold text-text">{title}</p>
      {body ? <div className="mt-1 max-w-md text-sm text-text-muted">{body}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
