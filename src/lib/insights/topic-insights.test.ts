import { describe, it, expect } from "vitest";
import {
  summarizeTopicInsights,
  TOPIC_INSIGHTS_VISIBLE,
  TOPIC_INSIGHTS_WINDOW_DAYS,
} from "./topic-insights";

type RawRow = Parameters<typeof summarizeTopicInsights>[0][number];

function row(partial: Partial<RawRow>): RawRow {
  return {
    topic_id: partial.topic_id ?? "t-x",
    slug: partial.slug ?? "x.slug",
    name: partial.name ?? "X",
    module: partial.module ?? "m1",
    attempted: partial.attempted ?? "0",
    correct: partial.correct ?? "0",
    wrong: partial.wrong ?? "0",
    abandoned: partial.abandoned ?? "0",
    last_attempted_at: partial.last_attempted_at ?? new Date("2026-05-28"),
  };
}

describe("summarizeTopicInsights", () => {
  it("returns empty lists when no rows", () => {
    const s = summarizeTopicInsights([]);
    expect(s.weakest).toEqual([]);
    expect(s.strongest).toEqual([]);
    expect(s.totalQualifyingTopics).toBe(0);
    expect(s.totalActions).toBe(0);
    expect(s.windowDays).toBe(TOPIC_INSIGHTS_WINDOW_DAYS);
  });

  it("surfaces single-attempt topics so every question shows up", () => {
    const oneWrong = row({
      topic_id: "t-single-wrong",
      attempted: "1",
      correct: "0",
      wrong: "1",
    });
    const oneRight = row({
      topic_id: "t-single-right",
      attempted: "1",
      correct: "1",
      wrong: "0",
    });
    const s = summarizeTopicInsights([oneWrong, oneRight]);
    expect(s.totalQualifyingTopics).toBe(2);
    expect(s.weakest.map((r) => r.topicId)).toEqual(["t-single-wrong"]);
    expect(s.strongest.map((r) => r.topicId)).toEqual(["t-single-right"]);
  });

  it("partitions topics by accuracy band (weakest below threshold, strongest at/above)", () => {
    const rows: RawRow[] = [
      row({ topic_id: "high", attempted: "10", correct: "9", wrong: "1" }),
      row({ topic_id: "low", attempted: "10", correct: "1", wrong: "9" }),
      row({ topic_id: "mid", attempted: "10", correct: "5", wrong: "5" }),
    ];
    const s = summarizeTopicInsights(rows);
    // low (10%) and mid (50%) below 2/3 threshold → weakest, ascending
    expect(s.weakest.map((r) => r.topicId)).toEqual(["low", "mid"]);
    // high (90%) at/above 2/3 → strongest
    expect(s.strongest.map((r) => r.topicId)).toEqual(["high"]);
  });

  it("breaks accuracy ties by attempted count (more data first)", () => {
    const rows: RawRow[] = [
      row({ topic_id: "few", attempted: "2", correct: "1", wrong: "1" }),
      row({ topic_id: "many", attempted: "20", correct: "10", wrong: "10" }),
    ];
    const s = summarizeTopicInsights(rows);
    // Both 50% → below threshold → weakest; higher attempted ranks first.
    expect(s.weakest.map((r) => r.topicId)).toEqual(["many", "few"]);
  });

  it("caps each list to TOPIC_INSIGHTS_VISIBLE", () => {
    const rows: RawRow[] = [];
    // Generate enough weak (0-40% accuracy) and strong (80-100%) topics to
    // overflow both lists.
    for (let i = 0; i < TOPIC_INSIGHTS_VISIBLE + 5; i++) {
      rows.push(
        row({
          topic_id: `weak-${i}`,
          slug: `weak-${i}`,
          attempted: "10",
          correct: "2",
          wrong: "8",
        }),
      );
    }
    for (let i = 0; i < TOPIC_INSIGHTS_VISIBLE + 5; i++) {
      rows.push(
        row({
          topic_id: `strong-${i}`,
          slug: `strong-${i}`,
          attempted: "10",
          correct: "9",
          wrong: "1",
        }),
      );
    }
    const s = summarizeTopicInsights(rows);
    expect(s.weakest).toHaveLength(TOPIC_INSIGHTS_VISIBLE);
    expect(s.strongest).toHaveLength(TOPIC_INSIGHTS_VISIBLE);
    const weakIds = new Set(s.weakest.map((w) => w.topicId));
    expect(s.strongest.some((sg) => weakIds.has(sg.topicId))).toBe(false);
  });

  it("computes accuracy = correct / attempted and exposes counts", () => {
    const r = row({
      topic_id: "p",
      attempted: "8",
      correct: "5",
      wrong: "2",
      abandoned: "1",
    });
    const s = summarizeTopicInsights([r]);
    // 5/8 = 62.5% — below 2/3 threshold → weakest
    expect(s.weakest[0]).toMatchObject({
      topicId: "p",
      attempted: 8,
      correct: 5,
      wrong: 2,
      abandoned: 1,
      accuracy: 5 / 8,
    });
  });
});
