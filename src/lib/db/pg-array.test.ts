import { describe, it, expect } from "vitest";
import { pgTextArray, pgUuidArray } from "./pg-array";

// We verify the rendered SQL via Drizzle's internal toQuery shape.
// Drizzle's SQL nodes expose a `.queryChunks` we can flatten — but the
// stable public surface is calling `.getSQL()` on a SQL value. Instead
// we use the inline-string compilation by building a mock dialect.
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const d = new PgDialect();

function render(sqlNode: ReturnType<typeof sql>) {
  const q = d.sqlToQuery(sqlNode);
  return { sql: q.sql, params: q.params };
}

describe("pgTextArray", () => {
  it("emits ARRAY[]::text[] for empty input", () => {
    const r = render(sql`SELECT 1 WHERE 'x' = ANY(${pgTextArray([])})`);
    expect(r.sql).toContain("ARRAY[]::text[]");
    expect(r.params).toEqual([]);
  });

  it("parameterizes each value with a text cast", () => {
    const r = render(sql`SELECT 1 WHERE m = ANY(${pgTextArray(["m1", "m2"])})`);
    expect(r.sql).toContain("::text[]");
    expect(r.params).toEqual(["m1", "m2"]);
  });

  it("does NOT inject the value (parameter is bound, not concatenated)", () => {
    const evil = "x'; DROP TABLE foo; --";
    const r = render(sql`SELECT 1 WHERE m = ANY(${pgTextArray([evil])})`);
    expect(r.params).toEqual([evil]);
    expect(r.sql).not.toContain("DROP TABLE");
  });
});

describe("pgUuidArray", () => {
  it("emits ::uuid[] cast", () => {
    const r = render(
      sql`SELECT 1 WHERE id = ANY(${pgUuidArray(["00000000-0000-0000-0000-000000000001"])})`,
    );
    expect(r.sql).toContain("::uuid[]");
    expect(r.params).toEqual(["00000000-0000-0000-0000-000000000001"]);
  });

  it("emits empty uuid[] for empty input", () => {
    const r = render(sql`SELECT 1 WHERE id = ANY(${pgUuidArray([])})`);
    expect(r.sql).toContain("ARRAY[]::uuid[]");
  });
});
