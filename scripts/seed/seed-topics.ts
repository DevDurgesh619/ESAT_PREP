import "../load-env";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { db } from "@/db";
import { topics } from "@/db/schema/topics";
import { MODULES } from "@/db/enums";
import { eq } from "drizzle-orm";

// Topic JSON shape — keyed by slug for human-friendly editing.
// Module roots have parent_slug = null. Hierarchy: 0 = module, 1 = group, 2 = specific.
const topicSchema = z.object({
  slug: z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)*$/),
  name: z.string().min(1),
  parent_slug: z.string().nullable(),
  level: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  module: z.enum(MODULES),
  spec_reference: z.string().nullable().optional(),
  is_examinable: z.boolean().default(true),
  display_order: z.number().int().nonnegative().default(0),
});

const fileSchema = z.object({
  _meta: z.unknown().optional(),
  topics: z.array(topicSchema),
});

const TAXONOMY_PATH = resolve("content/topic_taxonomy.json");

// Spec §3.4 negative test — these are excluded from ESAT M2 by the official spec.
const M2_FORBIDDEN_FRAGMENTS = [
  "first_principles",
  "chain_rule",
  "product_rule",
  "quotient_rule",
];

async function main() {
  if (!existsSync(TAXONOMY_PATH)) {
    console.error(
      `\ncontent/topic_taxonomy.json not found.\n\n` +
        `Stage A loader is gated on this file. Per the approved plan, the user is\n` +
        `hand-building it from the official UAT-UK ESAT Content Specification (April 2025).\n` +
        `Drop the file at content/topic_taxonomy.json and re-run \`pnpm db:seed:topics\`.\n`,
    );
    process.exit(2);
  }

  const raw = JSON.parse(readFileSync(TAXONOMY_PATH, "utf8")) as unknown;
  const parsed = fileSchema.parse(raw);

  // Validation passes before any insert — fail loud, fail early.
  const bySlug = new Map<string, (typeof parsed.topics)[number]>();
  for (const t of parsed.topics) {
    if (bySlug.has(t.slug)) {
      throw new Error(`Duplicate slug: ${t.slug}`);
    }
    bySlug.set(t.slug, t);
  }

  for (const t of parsed.topics) {
    if (t.level === 0 && t.parent_slug !== null) {
      throw new Error(`Level-0 topic ${t.slug} must have parent_slug = null`);
    }
    if (t.level !== 0 && t.parent_slug === null) {
      throw new Error(`Level-${t.level} topic ${t.slug} must have a parent_slug`);
    }
    if (t.parent_slug && !bySlug.has(t.parent_slug)) {
      throw new Error(`Topic ${t.slug} references unknown parent ${t.parent_slug}`);
    }
    if (t.parent_slug) {
      const parent = bySlug.get(t.parent_slug)!;
      if (parent.level !== t.level - 1) {
        throw new Error(
          `Topic ${t.slug} (level ${t.level}) parent ${parent.slug} must be level ${t.level - 1}, got ${parent.level}`,
        );
      }
      if (parent.module !== t.module) {
        throw new Error(
          `Topic ${t.slug} module ${t.module} differs from parent ${parent.slug} module ${parent.module}`,
        );
      }
    }
  }

  // Spec §3.4 negative test on M2.
  for (const t of parsed.topics) {
    if (t.module !== "m2") continue;
    for (const frag of M2_FORBIDDEN_FRAGMENTS) {
      if (t.slug.includes(frag)) {
        throw new Error(
          `M2 contains forbidden topic ${t.slug} — spec §3.4 excludes ${frag.replace(/_/g, " ")} from ESAT Mathematics 2`,
        );
      }
    }
  }

  // Insert in topological order (level 0 → 1 → 2) so parent_id resolves.
  const sorted = [...parsed.topics].sort((a, b) => a.level - b.level);
  const slugToId = new Map<string, string>();
  let inserted = 0;
  let skipped = 0;

  for (const t of sorted) {
    const existing = await db
      .select({ id: topics.id })
      .from(topics)
      .where(eq(topics.slug, t.slug))
      .limit(1);

    if (existing.length > 0) {
      slugToId.set(t.slug, existing[0]!.id);
      skipped += 1;
      continue;
    }

    const parentId = t.parent_slug ? slugToId.get(t.parent_slug) : null;
    if (t.parent_slug && !parentId) {
      throw new Error(`internal: parent ${t.parent_slug} not yet inserted for ${t.slug}`);
    }

    const [row] = await db
      .insert(topics)
      .values({
        parentId: parentId ?? null,
        level: t.level,
        module: t.module,
        name: t.name,
        slug: t.slug,
        specReference: t.spec_reference ?? null,
        isExaminable: t.is_examinable,
        displayOrder: t.display_order,
      })
      .returning({ id: topics.id });

    slugToId.set(t.slug, row!.id);
    inserted += 1;
  }

  console.log(`topics: ${inserted} inserted, ${skipped} already present (${parsed.topics.length} total)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
