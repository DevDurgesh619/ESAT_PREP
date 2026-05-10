# Build Decisions Log

Append-only record of decisions made during the build that the spec doesn't cover or that resolve genuine ambiguities. Per CLAUDE.md, future sessions read this log to stay coherent.

Format:

```
## YYYY-MM-DD — <stage or context>
- Decision: <what>
- Reasoning: <why>
```

---

## 2026-05-10 — Stage A — Auth library

- Decision: Auth.js v5 + `@auth/drizzle-adapter`. Lucia v3 ruled out.
- Reasoning: CLAUDE.md offered Lucia v3 or Auth.js. Lucia v3 was deprecated by its maintainer in March 2025; committing to a frozen library through launch is unwise. Auth.js v5 is actively maintained, Next.js 15 App Router compatible, and has a Drizzle adapter. User confirmed.

## 2026-05-10 — Stage A — Auth.js adapter integration deferred to Stage B

- Decision: Stage A ships `src/auth.ts` as a typesafe placeholder (JWT sessions, no adapter, stub `Credentials.authorize`). Stage B picks the integration path.
- Reasoning: The `@auth/drizzle-adapter` requires a users table with Auth.js's canonical columns (`name`, `email`, `emailVerified`, `image`). Our spec §2.1 `user` table stores `email_hash`, `email_encrypted`, `display_name`, `password_hash`, and DPDP/GDPR privacy fields — incompatible shapes. Stage B chooses between (a) running adapter tables alongside the application `user` table FK'd by id, (b) writing a custom adapter that maps Auth.js's shape onto our spec-shaped table, or (c) JWT sessions backed by our own `user` table via Credentials only. All three preserve spec privacy guarantees; the choice is ergonomic.

## 2026-05-10 — Stage A — Email encryption posture

- Decision: Prototype uses Node `crypto` AES-256-GCM with `EMAIL_ENC_KEY` env var (32 bytes, base64). All encrypt/decrypt routed through `src/lib/crypto.ts` so the key source is a one-file change.
- Reasoning: Spec §2.1 says "AES-256 with key in KMS" but no KMS is provisioned for the prototype. Env-var key meets the prototype's threat model (no paying customers; internal validation only). Migrating to KMS becomes a pre-launch gate item — the seam is already factored.

## 2026-05-10 — Stage A — Pre-launch: migrate `EMAIL_ENC_KEY` to KMS

- Decision: Tracked as a pre-launch gate item.
- Reasoning: Prototype encrypts with an env-held key; production must source the key from a managed KMS (AWS/GCP). The application surface is a single helper module so the migration is contained.

## 2026-05-10 — Stage A — Password hashing: argon2id

- Decision: `@node-rs/argon2` with argon2id default parameters.
- Reasoning: CLAUDE.md leaves bcrypt vs argon2 open. argon2 is preferred per OWASP 2026 guidance for new applications; argon2id offers the best resistance to both side-channel and GPU attacks.

## 2026-05-10 — Stage A — Append-only enforcement on `action`

- Decision: BEFORE UPDATE / BEFORE DELETE triggers raising `EXCEPTION` rather than role-level REVOKE.
- Reasoning: Plan §4.3 originally proposed `REVOKE UPDATE, DELETE`. In local dev the connection role is the database owner and bypasses GRANT/REVOKE. Triggers fire for all roles regardless and produce a clear error message ("action table is append-only … use INSERT with context='review' for corrections"). Spec §2.12 calls this rule inviolable; the trigger makes the violation impossible at the data layer.

## 2026-05-10 — Stage A — `is_current` invariant on `content_item_version`

- Decision: Partial unique index `civ_one_current_per_item_uq ON content_item_version (content_item_id) WHERE is_current = true`.
- Reasoning: Spec §2.7 ("exactly one ContentItemVersion per ContentItem may have is_current = true"). Partial unique index enforces this declaratively.

## 2026-05-10 — Stage A — `target_seconds` resolution rule

- Decision: `ContentItem.default_target_seconds` is the default for new versions; `ContentItemVersion.target_seconds` is canonical at read time.
- Reasoning: Spec §2.6 and §2.7 both define a target-seconds field; the spec doesn't explicitly arbitrate. The version-level field already varies across versions ("can vary across versions if calibration changes" — §2.7), so the version is the authoritative read source. The item-level field is the seed value used when creating the next version.

## 2026-05-10 — Stage A — Composite course ID format & helpers

- Decision: `<university>:<UCASCODE>` with university lowercase and UCAS code uppercase. Helpers in `src/lib/ids.ts`.
- Reasoning: Spec §4.1 mandates the composite, lowercase form for the ID. The UCAS code is uppercase by convention in admissions material (`H600`, `H100`, `BCF0`); preserving that improves human readability while keeping the ID literal as a single canonical string.

## 2026-05-10 — Stage A — JSON seed format chosen over TS modules

- Decision: `content/courses.json`, `content/schools.json`, and the upcoming `content/topic_taxonomy.json` are JSON files, not TS source.
- Reasoning: These are content artifacts edited by non-engineers (rights reviewers, subject-matter QA). JSON keeps them out of the type-checked source tree and avoids tsc churn on every content edit.

## 2026-05-10 — Stage A — Spec correction (v2.1 candidate): drop `cbse_aissce`

- Decision: Removed `'cbse_aissce'` from `School.curriculum_types` enum (`src/db/enums.ts` `CURRICULUM_TYPES`).
- Reasoning: AISSCE is the CBSE board's Class XII exam name; `'cbse'` already represents the curriculum. Listing both invites inconsistency in seed data and queries. Spec §2.4 should be updated to v2.1 dropping `'cbse_aissce'`.

## 2026-05-10 — Stage A — Spec ambiguity (held): Oxford ESAT requirements

- Decision: Oxford courses (`oxford:H100`, `oxford:F300`, `oxford:V500`, `oxford:B900`) are in `content/courses.json` with `seed_skip = true` until verified. Stage A seed inserted 14 of 18 rows.
- Reasoning: Spec §4.2 lists these as ESAT-required, but Oxford historically uses PAT for Physics/Engineering Science. User is verifying against Phase 1 deliverable + current UAT-UK / Oxford pages. Resolution path: flip `seed_skip` to false and re-run `pnpm db:seed:courses` (idempotent), OR log a v2.1 spec correction removing the rows.

## 2026-05-10 — Stage A — Spec clarification (held): PAT items as legitimate prototype content

- Decision: Treat PAT items (per spec §2.6 source enum and §16.1) as valid prototype content tagged to whichever ESAT module the topic maps to.
- Reasoning: Spec §16.1 names PAT items in the prototype source list alongside ESAT specimens, ENGAA, NSAA. Spec §2.6 enumerates `'pat'` as a valid `source` value. The spec does not state which test PAT items belong to; treating them as ESAT-mapped prototype content is consistent with the Phase 1 syllabus-overlap rationale.

## 2026-05-10 — Stage A — Schools tiering default

- Decision: All seeded schools default to `tier = 'top'`.
- Reasoning: The spec §2.4 list is itself the Phase 3 §3.1 named-target school set — by definition tier-1. Defensible default; specific rows can be downgraded later without a schema change. User confirmed.

## 2026-05-10 — Stage A — Schema file organization

- Decision: 12 schema files under `src/db/schema/` (one per spec §2 subsection group plus `auth.ts` for adapter tables) plus `src/db/enums.ts` as the single source of truth for enum values.
- Reasoning: Spec §15 leaves API style and file organization open; CLAUDE.md says prefer fewer clearer files over many small ones. Mirroring the spec's own §2 subsections makes spec → code traceability obvious. Enum re-exports from `schema/index.ts` are required for drizzle-kit to emit `CREATE TYPE` in migrations.

## 2026-05-10 — Stage A — Manual SQL migration directory

- Decision: `drizzle/manual/*.sql` files run after drizzle-kit migrations, in lexicographic order, by `scripts/migrate.ts`.
- Reasoning: drizzle-kit doesn't generate triggers, partial-unique indexes, or REVOKE statements cleanly. Keeping these in versioned SQL alongside the auto-generated migrations preserves replayability without forking drizzle-kit's flow.

## 2026-05-10 — Stage A — Topic taxonomy source version

- Decision: Taxonomy built from UAT-UK ESAT Content Specification, April 2025 (cover: "for assessment in October 2025 and January 2026"). Recorded in `content/topic_taxonomy.json` `source` and `source_url` fields. Companion methodology in `content/topic_taxonomy_audit.md`.
- Reasoning: UAT-UK historically publishes a yearly spec update around April. The April 2025 edition is what's in scope for the 2026 sittings the prototype targets. Re-validate the taxonomy when the April 2026 spec is published — diff likely affects Topic.name and possibly adds/removes Level-2 rows; slugs are immutable per spec §3.3.

## 2026-05-10 — Stage A — `is_examinable` is uniformly true in v1 of the taxonomy

- Decision: Every Topic row in `content/topic_taxonomy.json` has `is_examinable = true`.
- Reasoning: The April 2025 ESAT spec doesn't currently distinguish examinable from assumed prior knowledge in a way that produces non-examinable rows in our captured set. The schema field (spec §2.8) is preserved for future use — e.g., a future spec edition adding a non-assessed background section, or cross-module dependency tracking where a topic is referenced but not directly tested. Not actively differentiating rows yet; do not query on `is_examinable = false` expecting non-empty results until a future spec edition introduces them.

## 2026-05-10 — Stage A — Oxford ESAT requirements: verified, seeded

- Decision: Flipped `seed_skip` to `false` for `oxford:H100`, `oxford:F300`, `oxford:V500`, `oxford:B900` in `content/courses.json` and re-ran the courses seed. All four rows now in `course_requirement`.
- Reasoning: User verified against Phase 1 and Phase 3 research that Oxford has adopted ESAT for 2027 entry across these courses; PAT and BMSAT are retired. Resolves the "ambiguity 3" hold from the Stage A plan. The earlier "PAT items as legitimate prototype content" decision still stands — PAT items in the prototype source mix are legacy items used because they cover the right syllabus, not because Oxford still uses PAT.

## 2026-05-10 — Stage A — Housekeeping (committed)

- Decision: Renamed `spec/00_foundation_spec.md\ .md` → `spec/00_foundation_spec.md`; renamed `Research/` → `research/`; initialized git repository.
- Reasoning: Both README and CLAUDE.md reference the canonical filenames. macOS is case-insensitive but Linux CI is not; fixing now avoids future breakage. User-approved.

---

## Pre-launch checklist (open items)

Tracked here for visibility — do not block prototype build but must be resolved before launch.

- [ ] Migrate `EMAIL_ENC_KEY` from env var to KMS-sourced key (see decision above).
- [ ] All `ContentItem` rows have `rights_review_status` resolved (per spec §16.4).
- [ ] Subject-matter QA pass on the question bank (per Phase 4 D1).
- [ ] Outcomes disclosure threshold ratified (per Phase 4 D2).
- [ ] Launch pricing within $500–$1,000 confirmed (per Phase 4).
- [ ] First-cohort recruitment plan in place.
- [ ] Counsellor conversations scheduled at top 3–4 schools.
- [x] Verify Oxford ESAT requirements — confirmed 2026-05-10 (Phase 1 + Phase 3 research).
- [ ] Apply v2.1 spec correction: drop `cbse_aissce` from §2.4 enum.
