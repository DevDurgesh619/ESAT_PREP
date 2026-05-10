// Drizzle's `sql` template binds JS arrays via row constructors, which PG
// rejects when the consumer expects text[] / uuid[]. These helpers emit
// proper PG ARRAY[...]::T[] literals while still parameterizing each value
// individually — no string concatenation, no SQL injection surface.
import { sql, type SQL } from "drizzle-orm";

function arrayLiteral(values: string[], cast: "text" | "uuid"): SQL {
  if (values.length === 0) {
    // An empty PG array of the right type — `ANY(empty)` matches nothing.
    return sql.raw(`ARRAY[]::${cast}[]`);
  }
  return sql`ARRAY[${sql.join(
    values.map((v) => sql`${v}`),
    sql`,`,
  )}]::${sql.raw(cast)}[]`;
}

export function pgTextArray(values: string[]): SQL {
  return arrayLiteral(values, "text");
}

export function pgUuidArray(values: string[]): SQL {
  return arrayLiteral(values, "uuid");
}
