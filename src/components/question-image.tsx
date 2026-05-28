"use client";
// Stage UI.2 — renders a question/option diagram. Scanned exam diagrams are
// usually black-on-white, so we mount them on a light "figure card" that stays
// legible against the dark app theme. Tap/click opens a full-size zoom dialog.
import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { contentImageUrl } from "@/lib/content/image-url";
import { cn } from "@/lib/utils";

type QuestionImageProps = {
  path: string;
  alt?: string;
  /** Used to build a sensible default alt ("Figure for question" / "...option B"). */
  context?: string;
  className?: string;
  /**
   * Whether the figure is itself a button (Dialog trigger for click-to-zoom).
   * Pass `false` when this image is rendered inside another interactive element
   * (e.g. an option-select button) — nested buttons aren't valid HTML and
   * produce a hydration error. Default true (body diagrams zoom).
   */
  interactive?: boolean;
};

function MissingPlaceholder({ label }: { label: string }) {
  return (
    <div
      data-testid="question-image-missing"
      className="flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-surface-muted px-4 py-6 text-center"
    >
      <p className="text-sm font-medium text-text-subtle">
        Diagram not available
      </p>
      <p className="text-xs text-text-subtle/80">{label}</p>
    </div>
  );
}

export function QuestionImage({
  path,
  alt,
  context,
  className,
  interactive = true,
}: QuestionImageProps) {
  const src = contentImageUrl(path);
  const label = alt && alt.trim() !== "" ? alt : `Figure for ${context ?? "question"}`;
  const [hasError, setHasError] = React.useState(false);

  const figureClasses = cn(
    "mt-3 block w-full overflow-hidden rounded-lg border border-border bg-white p-2",
    className,
  );

  if (hasError) {
    // The image 404'd or otherwise failed to load. Render a graceful
    // placeholder instead of the browser's broken-image icon. Wrapped in the
    // same figure-card shell so layout is preserved.
    return (
      <div className={cn("mt-3 block w-full", className)}>
        <MissingPlaceholder label={label} />
      </div>
    );
  }

  if (!interactive) {
    return (
      <figure
        data-testid="question-image"
        aria-label={label}
        className={figureClasses}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          loading="lazy"
          onError={() => setHasError(true)}
          className="mx-auto max-h-[420px] w-auto max-w-full object-contain"
        />
      </figure>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          data-testid="question-image"
          aria-label={`${label} — tap to enlarge`}
          className={cn(
            "group block w-full transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            figureClasses,
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={label}
            loading="lazy"
            onError={() => setHasError(true)}
            className="mx-auto max-h-[420px] w-auto max-w-full object-contain"
          />
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <div className="overflow-auto rounded-md bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={label} className="mx-auto h-auto w-full object-contain" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
