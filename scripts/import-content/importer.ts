// Per-row transactional importer. One bad row reports an error and the
// rest still apply. With --strict, the first error aborts the batch.
import { existsSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { courseRequirements } from "@/db/schema/courses";
import type { CsvRow } from "@/lib/content/csv-shape";
import { rowToCandidate, type ItemCandidate } from "@/lib/content/candidate";
import { TopicResolver } from "@/lib/content/topic-resolver";
import {
  validateCandidate,
  CandidateValidationError,
} from "@/lib/content/validation";
import { initialStatusFromBody } from "@/lib/content/qa-flags";
import { diffVersioned } from "@/lib/content/version-control";

export type RowOutcome =
  | { externalId: string; result: "inserted"; itemId: string; versionNumber: 1 }
  | { externalId: string; result: "updated"; itemId: string; versionNumber: number }
  | { externalId: string; result: "unchanged"; itemId: string; versionNumber: number }
  | { externalId: string; result: "errored"; error: string };

export type ImageWarning = {
  externalId: string;
  filename: string;
  reason: "missing";
};

export type ImportSummary = {
  inserted: number;
  updated: number;
  unchanged: number;
  errored: number;
  outcomes: RowOutcome[];
  /** Stage H — diagram filenames the marker transform expects but couldn't find on disk. */
  imageWarnings: ImageWarning[];
  /** Stage H — total diagram filenames the transform produced across all rows. */
  imagesExpected: number;
  /** Stage H — count of expected filenames that resolved on disk. */
  imagesPresent: number;
};

export type ImportOptions = {
  strict?: boolean;
  // System actor for ContentItemVersion.created_by — bulk imports record an
  // admin user (or a designated "system import" user) as the version author.
  // The admin promote script + signup mean an admin user exists by Stage C.
  importerUserId: string;
  /**
   * Stage H — when supplied, inline `[DIAGRAM …]` / `[IMAGE]` markers in the
   * CSV's question_body and option columns are rewritten to markdown images
   * referencing `/api/content-image/<paperSlug>/<filename>`. The importer
   * also verifies each expected file exists under `<imagesRoot>/<paperSlug>_images/`
   * and emits a non-fatal warning when a file is missing.
   */
  paperSlug?: string;
  imagesRoot?: string;
};

export async function importRows(
  rows: CsvRow[],
  opts: ImportOptions,
): Promise<ImportSummary> {
  const resolver = await TopicResolver.fromDb();
  const courseIdRows = await db.select({ id: courseRequirements.id }).from(courseRequirements);
  const knownCourseIds = new Set(courseIdRows.map((r) => r.id));

  const summary: ImportSummary = {
    inserted: 0,
    updated: 0,
    unchanged: 0,
    errored: 0,
    outcomes: [],
    imageWarnings: [],
    imagesExpected: 0,
    imagesPresent: 0,
  };

  const paperImagesDir =
    opts.paperSlug && opts.imagesRoot
      ? path.resolve(opts.imagesRoot, `${opts.paperSlug}_images`)
      : null;

  // Disk-presence predicate used by the marker transform to pick the right
  // options-table filename across the three supported conventions.
  const fileExists = paperImagesDir
    ? (filename: string) => existsSync(path.resolve(paperImagesDir, filename))
    : undefined;

  for (const row of rows) {
    let candidate: ItemCandidate;
    try {
      candidate = rowToCandidate(row, {
        paperSlug: opts.paperSlug,
        fileExists,
      });
      validateCandidate(candidate, { knownCourseIds });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      summary.errored += 1;
      summary.outcomes.push({ externalId: row.content_item_external_id, result: "errored", error: msg });
      if (opts.strict) return summary;
      continue;
    }

    // Stage H — file-existence check for any images the marker transform
    // expects. Missing files don't block import (the alt text remains a
    // usable fallback), but every miss is reported.
    if (paperImagesDir && candidate.expectedImages.length > 0) {
      for (const filename of candidate.expectedImages) {
        summary.imagesExpected += 1;
        const onDisk = path.resolve(paperImagesDir, filename);
        if (existsSync(onDisk)) {
          summary.imagesPresent += 1;
        } else {
          summary.imageWarnings.push({
            externalId: candidate.externalId,
            filename,
            reason: "missing",
          });
        }
      }
    }

    try {
      const outcome = await applyRow(candidate, resolver, opts.importerUserId);
      summary.outcomes.push(outcome);
      if (outcome.result === "inserted") summary.inserted += 1;
      else if (outcome.result === "updated") summary.updated += 1;
      else summary.unchanged += 1;
    } catch (e) {
      const msg =
        e instanceof CandidateValidationError ? e.message
        : e instanceof Error ? e.message
        : String(e);
      summary.errored += 1;
      summary.outcomes.push({ externalId: candidate.externalId, result: "errored", error: msg });
      if (opts.strict) return summary;
    }
  }
  return summary;
}

async function applyRow(
  c: ItemCandidate,
  resolver: TopicResolver,
  importerUserId: string,
): Promise<RowOutcome> {
  const primary = resolver.resolve(c.primaryTopicSlug, c.module);
  // Secondary topics may legitimately cross modules (v2.1 spec correction
  // logged in 01_decisions_log.md). Use resolveAny which skips the module check.
  const secondaryIds = c.secondaryTopicSlugs.map((slug) => resolver.resolveAny(slug).id);

  return await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(contentItems)
      .where(eq(contentItems.externalId, c.externalId))
      .limit(1);

    if (existing.length === 0) {
      // First import: insert ContentItem + v1 ContentItemVersion in one transaction.
      const initialStatus = initialStatusFromBody(c.questionBody);

      const [item] = await tx
        .insert(contentItems)
        .values({
          externalId: c.externalId,
          itemType: c.itemType,
          module: c.module,
          primaryTopicId: primary.id,
          secondaryTopicIds: secondaryIds,
          difficultyBand: c.difficultyBand,
          calculatorRisk: c.calculatorRisk,
          guessEliminability: c.guessEliminability,
          jeeOverlap: c.jeeOverlap,
          ibOverlap: c.ibOverlap,
          aLevelOverlap: c.aLevelOverlap,
          courseRelevance: c.courseRelevance,
          source: c.source,
          sourceYear: c.sourceYear,
          sourcePaperRef: c.sourcePaperRef,
          sourceUrl: c.sourceUrl,
          sourceLicenseStatus: c.sourceLicenseStatus,
          rightsReviewStatus: "pending",
          reusabilityRating: c.reusabilityRating ?? null,
          defaultTargetSeconds: c.defaultTargetSeconds,
          status: initialStatus,
        })
        .returning({ id: contentItems.id });

      const [version] = await tx
        .insert(contentItemVersions)
        .values({
          contentItemId: item!.id,
          versionNumber: 1,
          questionBody: c.questionBody,
          questionImagePath: c.questionImagePath,
          optionsTableImagePath: c.optionsTableImagePath,
          options: c.options,
          correctOptionIndex: c.correctOptionIndex,
          explanationFast: c.explanationFast,
          explanationFull: c.explanationFull,
          explanationTraps: c.explanationTraps,
          targetSeconds: c.targetSeconds,
          createdBy: importerUserId,
          changeSummary: "Initial import",
          isCurrent: true,
        })
        .returning({ id: contentItemVersions.id });

      await tx
        .update(contentItems)
        .set({ currentVersionId: version!.id })
        .where(eq(contentItems.id, item!.id));

      return {
        externalId: c.externalId,
        result: "inserted",
        itemId: item!.id,
        versionNumber: 1,
      };
    }

    // Existing item: update non-versioned fields in place; check for version diff.
    const item = existing[0]!;
    if (!item.currentVersionId) {
      throw new Error(`${c.externalId}: existing content_item has no current_version_id`);
    }
    const currentVersionRows = await tx
      .select()
      .from(contentItemVersions)
      .where(eq(contentItemVersions.id, item.currentVersionId))
      .limit(1);
    const currentVersion = currentVersionRows[0]!;

    // In-place update of non-versioned fields. Status and rights_review_status
    // are deliberately preserved — admin flips win over CSV reimports.
    await tx
      .update(contentItems)
      .set({
        itemType: c.itemType,
        module: c.module,
        primaryTopicId: primary.id,
        secondaryTopicIds: secondaryIds,
        difficultyBand: c.difficultyBand,
        calculatorRisk: c.calculatorRisk,
        guessEliminability: c.guessEliminability,
        jeeOverlap: c.jeeOverlap,
        ibOverlap: c.ibOverlap,
        aLevelOverlap: c.aLevelOverlap,
        courseRelevance: c.courseRelevance,
        source: c.source,
        sourceYear: c.sourceYear,
        sourcePaperRef: c.sourcePaperRef,
        sourceUrl: c.sourceUrl,
        sourceLicenseStatus: c.sourceLicenseStatus,
        reusabilityRating: c.reusabilityRating ?? null,
        defaultTargetSeconds: c.defaultTargetSeconds,
        updatedAt: new Date(),
      })
      .where(eq(contentItems.id, item.id));

    const diff = diffVersioned(currentVersion, c);
    if (diff === "no-change") {
      return {
        externalId: c.externalId,
        result: "unchanged",
        itemId: item.id,
        versionNumber: currentVersion.versionNumber,
      };
    }

    // Flip current version off, then insert v(N+1) with is_current=true.
    // Postgres evaluates the partial unique index after the statement, so the
    // sequence "UPDATE ... is_current=false; INSERT ... is_current=true" inside
    // a single transaction satisfies civ_one_current_per_item_uq.
    await tx
      .update(contentItemVersions)
      .set({ isCurrent: false })
      .where(eq(contentItemVersions.id, currentVersion.id));

    const nextNumber = currentVersion.versionNumber + 1;
    const [newVersion] = await tx
      .insert(contentItemVersions)
      .values({
        contentItemId: item.id,
        versionNumber: nextNumber,
        questionBody: c.questionBody,
        questionImagePath: c.questionImagePath,
        optionsTableImagePath: c.optionsTableImagePath,
        options: c.options,
        correctOptionIndex: c.correctOptionIndex,
        explanationFast: c.explanationFast,
        explanationFull: c.explanationFull,
        explanationTraps: c.explanationTraps,
        targetSeconds: c.targetSeconds,
        createdBy: importerUserId,
        changeSummary: "Re-import: versioned field changed",
        isCurrent: true,
      })
      .returning({ id: contentItemVersions.id });

    await tx
      .update(contentItems)
      .set({ currentVersionId: newVersion!.id })
      .where(eq(contentItems.id, item.id));

    return {
      externalId: c.externalId,
      result: "updated",
      itemId: item.id,
      versionNumber: nextNumber,
    };
  });
}
