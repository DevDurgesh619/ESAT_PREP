// Test-only content fixture for the Playwright pacing-trainer timer test.
//
// Inserts ContentItem `test_short_timer_q01` with `default_target_seconds = 1`
// and a v1 ContentItemVersion with `target_seconds = 1`. The Playwright
// webServer runs with `PACING_HARD_STOP_GRACE_SECONDS=2` so the auto-submit
// fires at 1 + 2 = 3 seconds, keeping the timer test under 10s wall-clock.
//
// Refuses to run when NODE_ENV='production'. Intentional to prevent the
// fixture from leaking into a real database. Run via:
//   pnpm tsx scripts/seed-test-content.ts
import "./load-env";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { topics } from "@/db/schema/topics";
import { users } from "@/db/schema/users";

const EXTERNAL_ID = "test_short_timer_q01";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "scripts/seed-test-content.ts refuses to run with NODE_ENV='production'.",
    );
  }

  // Find a topic to attach to. Any active level-2 m1 topic works; the fixture
  // is content-irrelevant. Pick the first.
  const topicRow = await db
    .select({ id: topics.id })
    .from(topics)
    .where(eq(topics.module, "m1"))
    .limit(1);
  if (!topicRow[0]) {
    throw new Error("No m1 topic in DB. Run pnpm db:seed:topics first.");
  }
  const topicId = topicRow[0].id;

  // Find any user to attribute the version to (createdBy FK is NOT NULL).
  const userRow = await db.select({ id: users.id }).from(users).limit(1);
  if (!userRow[0]) {
    throw new Error(
      "No users in DB. Sign up at least one user before seeding test content.",
    );
  }
  const userId = userRow[0].id;

  // Idempotent: if the fixture already exists, leave it alone.
  const existing = await db
    .select({ id: contentItems.id })
    .from(contentItems)
    .where(eq(contentItems.externalId, EXTERNAL_ID))
    .limit(1);
  if (existing[0]) {
    console.log(`test fixture ${EXTERNAL_ID} already present (id=${existing[0].id})`);
    process.exit(0);
  }

  await db.transaction(async (tx) => {
    const [item] = await tx
      .insert(contentItems)
      .values({
        externalId: EXTERNAL_ID,
        itemType: "exam_item",
        module: "m1",
        primaryTopicId: topicId,
        difficultyBand: "easy",
        calculatorRisk: "none",
        guessEliminability: "easy",
        jeeOverlap: "na",
        ibOverlap: "na",
        aLevelOverlap: "na",
        source: "wallick_original",
        sourceLicenseStatus: "wallick_original",
        rightsReviewStatus: "cleared",
        defaultTargetSeconds: 1,
        status: "active",
      })
      .returning({ id: contentItems.id });

    const [version] = await tx
      .insert(contentItemVersions)
      .values({
        contentItemId: item!.id,
        versionNumber: 1,
        questionBody: "TEST: pick option B (this is a fixture for the timer test).",
        options: [
          { index: 0, body: "wrong", trap_classification: "distractor" },
          { index: 1, body: "right", trap_classification: "correct" },
          { index: 2, body: "wrong", trap_classification: "distractor" },
          { index: 3, body: "wrong", trap_classification: "distractor" },
        ],
        correctOptionIndex: 1,
        explanationFast: "Option B is correct by fixture construction.",
        targetSeconds: 1,
        createdBy: userId,
        changeSummary: "test fixture",
        isCurrent: true,
      })
      .returning({ id: contentItemVersions.id });

    await tx
      .update(contentItems)
      .set({ currentVersionId: version!.id, updatedAt: sql`now()` })
      .where(eq(contentItems.id, item!.id));
  });

  console.log(`inserted test fixture ${EXTERNAL_ID}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
