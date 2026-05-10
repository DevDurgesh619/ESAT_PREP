import { redirect } from "next/navigation";
import { db } from "@/db";
import { schools } from "@/db/schema/schools";
import { readDraft } from "@/lib/onboarding/draft";
import { requireUser } from "@/lib/session";
import { ContextForm } from "./ContextForm";

export default async function ContextStepPage() {
  const cu = await requireUser();
  const draft = await readDraft(cu.user.id);

  // The context step requires the courses step to be done first.
  if (!draft.courses) redirect("/onboarding/courses");

  const schoolRows = await db.select().from(schools).orderBy(schools.name);
  const schoolList = schoolRows.map((s) => ({
    id: s.id,
    name: s.name,
    city: s.city,
    country: s.country,
  }));

  return <ContextForm schools={schoolList} initial={draft.context ?? null} />;
}
