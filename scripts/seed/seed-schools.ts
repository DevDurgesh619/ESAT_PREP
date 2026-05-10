import "../load-env";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { db } from "@/db";
import { schools, VALID_SCHOOL_CURRICULUM_TYPES } from "@/db/schema/schools";
import { SCHOOL_TIERS } from "@/db/enums";
import { eq, and } from "drizzle-orm";

const schoolSchema = z.object({
  name: z.string(),
  city: z.string(),
  country: z.string(),
  curriculum_types: z.array(z.enum(VALID_SCHOOL_CURRICULUM_TYPES)),
  tier: z.enum(SCHOOL_TIERS),
});

const fileSchema = z.object({
  _meta: z.unknown().optional(),
  schools: z.array(schoolSchema),
});

async function main() {
  const path = resolve("content/schools.json");
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const parsed = fileSchema.parse(raw);

  let inserted = 0;
  let existing = 0;
  for (const s of parsed.schools) {
    // Idempotency: dedupe on (name, city, country) since School has no natural unique key.
    const existingRow = await db
      .select({ id: schools.id })
      .from(schools)
      .where(and(eq(schools.name, s.name), eq(schools.city, s.city), eq(schools.country, s.country)))
      .limit(1);

    if (existingRow.length > 0) {
      existing += 1;
      continue;
    }

    await db.insert(schools).values({
      name: s.name,
      city: s.city,
      country: s.country,
      curriculumTypes: s.curriculum_types,
      tier: s.tier,
    });
    inserted += 1;
  }

  console.log(`schools: ${inserted} inserted, ${existing} already present`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
