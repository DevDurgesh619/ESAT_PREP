import type { FocusTopic } from "@/lib/readiness/focus-topics";

const MODULE_LABEL: Record<string, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export function JeeFocusPanel({ topics }: { topics: FocusTopic[] }) {
  if (topics.length === 0) return null;
  return (
    <section
      data-testid="jee-focus-panel"
      className="rounded border border-amber-300 bg-amber-50 p-4 text-sm"
    >
      <h3 className="font-medium">Focus areas your JEE prep doesn&rsquo;t cover</h3>
      <ul className="mt-2 space-y-1">
        {topics.map((t) => (
          <li
            key={t.topicId}
            data-testid={`jee-focus-${t.slug}`}
            className="flex items-center gap-2"
          >
            <span className="font-medium">{t.name}</span>
            <span className="text-xs text-gray-600">
              ({MODULE_LABEL[t.module] ?? t.module})
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
