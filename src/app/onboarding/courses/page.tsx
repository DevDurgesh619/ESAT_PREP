import { readDraft } from "@/lib/onboarding/draft";
import { requireUser } from "@/lib/session";
import { CourseConfigurator } from "./CourseConfigurator";

export default async function CoursesStepPage() {
  const cu = await requireUser();
  const draft = await readDraft(cu.user.id);
  return <CourseConfigurator initial={draft.courses ?? null} />;
}
