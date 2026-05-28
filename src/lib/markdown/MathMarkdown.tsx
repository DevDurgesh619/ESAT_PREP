// Renders markdown + LaTeX via react-markdown, remark-math, rehype-katex.
// Used for question_body, options, and explanations across the trainer + mock + dashboard.
//
// Stage H: any markdown image whose src points at our content-image route is
// rendered through <QuestionImage> (light figure card + click-to-zoom). Other
// markdown images fall back to a plain <img>.
"use client";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import { QuestionImage } from "@/components/question-image";

const CONTENT_IMAGE_PREFIX = "/api/content-image/";

export function MathMarkdown({
  source,
  className,
  /** Pass `false` when rendering inside an outer interactive element (e.g. an
   * option-select button). Disables click-to-zoom on inline content-image
   * markdown so we don't produce nested-button hydration errors. */
  interactiveImages = true,
}: {
  source: string;
  className?: string;
  interactiveImages?: boolean;
}) {
  return (
    <div className={["math-md", className].filter(Boolean).join(" ")}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          img: ({ src, alt }) => {
            const url = typeof src === "string" ? src : "";
            if (url.startsWith(CONTENT_IMAGE_PREFIX)) {
              const path = url.slice(CONTENT_IMAGE_PREFIX.length);
              return (
                <QuestionImage
                  path={path}
                  alt={alt ?? undefined}
                  interactive={interactiveImages}
                />
              );
            }
            // Foreign images: render as a plain element. This path isn't
            // expected for our content but stays safe (no remote loading
            // hidden behind <QuestionImage>'s figure-card affordance).
            // eslint-disable-next-line @next/next/no-img-element
            return <img src={url} alt={alt ?? ""} loading="lazy" />;
          },
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
