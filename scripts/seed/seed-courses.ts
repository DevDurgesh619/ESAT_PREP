import "../load-env";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { db } from "@/db";
import { courseRequirements } from "@/db/schema/courses";
import { parseCourseId } from "@/lib/ids";
import { COURSE_EFFECTIVE_YEARS, MODULES, UNIVERSITIES } from "@/db/enums";

const moduleSchema = z.enum(MODULES);
const courseSchema = z.object({
  id: z.string(),
  university: z.enum(UNIVERSITIES),
  ucas_course_code: z.string(),
  course_name: z.string(),
  required_modules: z.array(moduleSchema),
  choice_module_sets: z.array(z.array(moduleSchema)),
  total_modules_required: z.number().int().positive(),
  effective_from: z.enum(COURSE_EFFECTIVE_YEARS),
  effective_to: z.enum(COURSE_EFFECTIVE_YEARS).optional(),
  source_url: z.string().url(),
  last_verified_at: z.string().datetime(),
  notes: z.string().optional(),
  seed_skip: z.boolean().default(false),
  seed_skip_reason: z.string().optional(),
});

const fileSchema = z.object({
  _meta: z.unknown().optional(),
  courses: z.array(courseSchema),
});

async function main() {
  const path = resolve("content/courses.json");
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const parsed = fileSchema.parse(raw);

  let inserted = 0;
  let skipped = 0;
  for (const c of parsed.courses) {
    if (c.seed_skip) {
      skipped += 1;
      console.log(`  skip ${c.id} — ${c.seed_skip_reason ?? "skip flag set"}`);
      continue;
    }
    // Validate the composite ID is well-formed and matches the row's components.
    const parsedId = parseCourseId(c.id);
    if (
      parsedId.university !== c.university ||
      parsedId.ucasCourseCode !== c.ucas_course_code.toUpperCase()
    ) {
      throw new Error(
        `course id mismatch: ${c.id} vs ${c.university}/${c.ucas_course_code}`,
      );
    }

    await db
      .insert(courseRequirements)
      .values({
        id: c.id,
        university: c.university,
        ucasCourseCode: c.ucas_course_code,
        courseName: c.course_name,
        requiredModules: c.required_modules,
        choiceModuleSets: c.choice_module_sets,
        totalModulesRequired: c.total_modules_required,
        effectiveFrom: c.effective_from,
        effectiveTo: c.effective_to,
        sourceUrl: c.source_url,
        lastVerifiedAt: new Date(c.last_verified_at),
        notes: c.notes,
      })
      .onConflictDoNothing({ target: courseRequirements.id });
    inserted += 1;
  }

  console.log(`courses: ${inserted} inserted, ${skipped} skipped`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
