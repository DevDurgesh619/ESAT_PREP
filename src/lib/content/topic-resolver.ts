// Build an in-memory slug → topic map once per import run, then resolve slugs
// against it. Constructor takes an array (testable without DB) or a db handle.
import { db } from "@/db";
import { topics } from "@/db/schema/topics";
import type { Module } from "@/db/enums";

export class SlugNotFoundError extends Error {
  constructor(slug: string) {
    super(`Topic slug not found: ${slug}`);
    this.name = "SlugNotFoundError";
  }
}

export class ModuleMismatchError extends Error {
  constructor(slug: string, expected: Module, actual: Module) {
    super(`Topic ${slug} is in module '${actual}' but candidate row is module '${expected}'`);
    this.name = "ModuleMismatchError";
  }
}

export type TopicLite = { id: string; slug: string; module: Module };

export class TopicResolver {
  private bySlug: Map<string, TopicLite>;

  constructor(rows: TopicLite[]) {
    this.bySlug = new Map(rows.map((r) => [r.slug, r]));
  }

  static async fromDb(): Promise<TopicResolver> {
    const rows = await db
      .select({ id: topics.id, slug: topics.slug, module: topics.module })
      .from(topics);
    return new TopicResolver(rows as TopicLite[]);
  }

  /** Resolve a slug, enforcing module match (use for primary topics). */
  resolve(slug: string, expectedModule: Module): TopicLite {
    const t = this.bySlug.get(slug);
    if (!t) throw new SlugNotFoundError(slug);
    if (t.module !== expectedModule) {
      throw new ModuleMismatchError(slug, expectedModule, t.module);
    }
    return t;
  }

  /**
   * Resolve a slug WITHOUT enforcing module match. Use for secondary topics
   * where cross-module skill linkage is legitimate (e.g. an m2 question whose
   * solution exercises m1.algebra.solving_quadratic_equations as a sub-step).
   *
   * Spec §5.2 says secondary_topic_ids must share the primary's module —
   * but the audit-validated ENGAA fixture uses cross-module secondaries
   * intentionally to capture genuine cross-module skill exercise. Resolution
   * (logged in 01_decisions_log.md as a v2.1 spec correction): widen §5.2 to
   * allow cross-module secondaries; primary stays module-strict.
   */
  resolveAny(slug: string): TopicLite {
    const t = this.bySlug.get(slug);
    if (!t) throw new SlugNotFoundError(slug);
    return t;
  }
}
