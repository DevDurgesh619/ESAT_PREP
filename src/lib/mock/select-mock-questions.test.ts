import { describe, it, expect } from "vitest";
import {
  stratifyAndCap,
  TARGET_BY_BAND,
  MOCK_TOPIC_GROUP_CAP,
  type EligibleItem,
} from "./select-mock-questions";

let nextId = 0;
function it_(
  band: EligibleItem["difficultyBand"],
  group: string,
): EligibleItem {
  const id = `i${nextId++}`;
  return {
    contentItemId: id,
    contentItemVersionId: `v${id}`,
    difficultyBand: band,
    primaryTopicId: `pt-${group}-${id}`,
    level1GroupId: group,
  };
}

function pool(bands: Record<EligibleItem["difficultyBand"], number>, groupCount = 10): EligibleItem[] {
  const out: EligibleItem[] = [];
  let g = 0;
  for (const band of ["easy", "medium", "hard", "unrated"] as const) {
    for (let i = 0; i < (bands[band] ?? 0); i++) {
      out.push(it_(band, `g${g % groupCount}`));
      g += 1;
    }
  }
  return out;
}

describe("stratifyAndCap", () => {
  it("hits 30/50/20 distribution when bands have enough rated items", () => {
    const elig = pool({ easy: 20, medium: 30, hard: 15, unrated: 0 });
    const { questions, substitutionCount } = stratifyAndCap(elig);
    expect(questions).toHaveLength(27);
    expect(substitutionCount).toBe(0);
    const counts = { easy: 0, medium: 0, hard: 0, unrated: 0 };
    for (const q of questions) counts[q.difficultyBand] += 1;
    expect(counts.easy).toBe(TARGET_BY_BAND.easy);
    expect(counts.medium).toBe(TARGET_BY_BAND.medium);
    expect(counts.hard).toBe(TARGET_BY_BAND.hard);
  });

  it("falls back to 'unrated' when a band is short, counting substitutions", () => {
    // Only 3 hard items rated; rest are unrated.
    const elig = pool({ easy: 20, medium: 30, hard: 3, unrated: 20 });
    const { questions, substitutionCount } = stratifyAndCap(elig);
    expect(questions).toHaveLength(27);
    // hard is short by 5 - 3 = 2 → must come from unrated.
    expect(substitutionCount).toBeGreaterThanOrEqual(2);
  });

  it("never serves more than capPerGroup from one level-1 group", () => {
    // All 50 items in a single group → can only place 4.
    const elig: EligibleItem[] = [];
    for (let i = 0; i < 50; i++) elig.push(it_("medium", "g0"));
    const { questions } = stratifyAndCap(elig);
    expect(questions.length).toBe(MOCK_TOPIC_GROUP_CAP);
    for (const q of questions) expect(q.level1GroupId).toBe("g0");
  });

  it("returns fewer than 27 when the pool is sparse (graceful degrade)", () => {
    // 10 total items across 10 groups; can't reach 27.
    const elig = pool({ easy: 3, medium: 4, hard: 3, unrated: 0 }, 10);
    const { questions } = stratifyAndCap(elig);
    expect(questions.length).toBe(10);
  });

  it("handles all-unrated pool by sourcing 27 from unrated entirely", () => {
    const elig = pool({ easy: 0, medium: 0, hard: 0, unrated: 50 }, 30);
    const { questions, substitutionCount } = stratifyAndCap(elig);
    expect(questions).toHaveLength(27);
    // Every served item came from unrated → substitution count = 27.
    expect(substitutionCount).toBe(27);
  });

  it("respects cap during fill round 2 (sparse-pool top-up)", () => {
    // 30 items but split across only 5 groups. Cap=4 → max servable = 20.
    const elig: EligibleItem[] = [];
    for (let i = 0; i < 30; i++) elig.push(it_("medium", `g${i % 5}`));
    const { questions } = stratifyAndCap(elig);
    expect(questions.length).toBe(20);
    const perGroup: Record<string, number> = {};
    for (const q of questions)
      perGroup[q.level1GroupId] = (perGroup[q.level1GroupId] ?? 0) + 1;
    for (const v of Object.values(perGroup)) expect(v).toBeLessThanOrEqual(4);
  });

  it("does not mutate the input array's items (each item read-only)", () => {
    const elig = pool({ easy: 8, medium: 14, hard: 5, unrated: 0 });
    const before = elig.map((i) => ({ ...i }));
    stratifyAndCap(elig);
    // Items themselves are unchanged (we only splice copies in helper).
    for (let i = 0; i < before.length; i++) {
      expect(elig[i]!.contentItemId).toBe(before[i]!.contentItemId);
      expect(elig[i]!.difficultyBand).toBe(before[i]!.difficultyBand);
    }
  });
});
