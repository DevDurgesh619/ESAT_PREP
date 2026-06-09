# Build Decisions Log

Append-only record of decisions made during the build that the spec doesn't cover or that resolve genuine ambiguities. Per CLAUDE.md, future sessions read this log to stay coherent.

Format:

```
## YYYY-MM-DD — <stage or context>
- Decision: <what>
- Reasoning: <why>
```

---

## 2026-05-26 — Stage H — Real-content cutover + dev_fixture decommission

- Decision: Imported the full ENGAA 2017–2022 + NSAA 2016–2023 paper set (886 active items across 5 modules) and decommissioned the 250 synthetic `dev_fixture_*` rows via `scripts/clear-dev-fixtures.ts`. The clear cascaded to 79 Actions, 21 ContentSets, 310 ContentSetItems, 4 ContentSessions tied to fixture-only sets. The one non-fixture `wallick_original` row (test-short-timer fixture) and all imported content stayed intact. Diagnostic anchors were re-seeded from real content via `scripts/seed-diagnostic-anchors.ts` (3 per module — m1/m2/bio/chem/phys = 15 anchors, all engaa_/nsaa_ rows) to preserve spec §11 cross-cohort comparability. ENGAA 2016 + ENGAA 2023 + the three truly missing PNGs (q97 in NSAA 2016 e13, q85 in NSAA 2019 e07, q05 in NSAA 2023 a05) are pending image extraction; the rest is 99% diagram-complete.
- Reasoning: The synthetic dev_fixtures would have shipped fake questions to real users and biased every selection surface (practice trainer, mock engine, diagnostic, dashboard). The cutover was gated on per-paper sign-off via the /internal/ui-kit/q preview built during this stage. NSAA needed a year-aware section→paperQ mapping (18/section + E for 2016–2019; 20/section, no E for 2020–2023) — a CSV-vs-disk audit + 90 marker edits (72 initial + 8 residual fixups + 26 NSAA 2020+ corrections after fixing the mapping bug) wired every body diagram, options table, and per-option diagram across the 15 papers.

## 2026-05-26 — Stage H — `[OPTIONS_TABLE]` marker + per-version field

- Decision: Added a third CSV marker convention `[OPTIONS_TABLE: <desc>]` for questions whose answer choices are presented as a single composite image (a table of rows the student reads, then picks the matching letter button). New persisted field `content_item_version.options_table_image_path` (text, nullable, migration `0005_lively_selene.sql`) — full `/api/content-image/<slug>/<filename>` URL stored at import time so renderers can show the figure above the lettered option buttons in QuestionCard / DiagnosticRunner / MockRunner / PacingRunner. File-lookup priority (resolved at import time via a `fileExists` callback): `qNN_OptionTable.png` (Stage H canonical) → `qNN_optA.png` (NSAA legacy single-file convention) → `qNNb.png` (ENGAA legacy when body has exactly 1 [DIAGRAM] marker). Diff-versioned so re-imports correctly bump versions and Action rows stay pinned to prior versions.
- Reasoning: The user's CSV authoring captured option text as short headers ("A: 20", "B: 30") while the source paper showed multi-column option tables with full per-row context. Wiring the table image above lettered buttons preserves the full detail and keeps the click-to-select interaction trivial; replicating the table inline per option would have required image-cropping or extensive CSV re-authoring. The three-file-convention lookup priority absorbs both NSAA and ENGAA disk realities without requiring a mass disk rename.

## 2026-05-13 — Stage UI.2 — "Modern Product" dark theme + electric-cyan accent

- Decision: Replaced the Stage UI light/ink-blue theme with a dark-only "Modern Product" theme (Linear-like): charcoal-navy surface ladder (`--background` page → `--surface` cards → `--surface-muted` fills), near-white text re-tuned for AA on dark, and an **electric-cyan brand ladder** (`--brand-50..900`, primary ≈ `oklch(0.78 0.145 197)`) used for primary buttons, focus rings, links, selected states, and the readiness range fill. Added **semantic sentiment tokens** (`--success/-soft/-border`, same for warning/error) and swept every hardcoded Tailwind palette class (`bg-emerald-50`, `text-rose-800`, `bg-amber-50`, `bg-black`, `text-gray-600`, etc.) across `src/components` + `src/app` onto these tokens. The cool "ink" ladder was repointed to a dark slate ramp; `text-ink-700` link/accent usages were bulk-swapped to `text-brand-400`. shadcn's `--accent` was kept as a neutral hover surface (distinct from the brand cyan) to avoid clobbering ghost/select hovers.
- Reasoning: User reviewed the Stage UI result and found it flat/generic; chose (via plan-mode questions) a premium-tech dark aesthetic with cyan. Dark-only (no toggle) keeps scope contained; sentiment tokens are the load-bearing change that makes the dark migration correct rather than patchwork. Full axe re-scan on dark passed (0 serious/critical) — the prior light-theme contrast pass was invalidated by the theme change and had to be redone.

## 2026-05-13 — Stage UI.2 — Brand identity

- Decision: Created a brand identity: an SVG mark (`src/components/brand/Mark.tsx` — three ascending bars climbing to a target ring, "readiness rising toward target", single-color via `currentColor`), a wordmark lockup (`Logo.tsx`, "ESAT Prep" with cyan "Prep"), and a favicon (`src/app/icon.svg`). Root metadata gained a title template + `themeColor`/`colorScheme: dark`. Product name unchanged ("ESAT Prep") — renaming is strategy-level, out of build scope.
- Reasoning: The app had text-only branding and no identity. The mark encodes the product's core idea (readiness → target) and renders cleanly at favicon size and in the header (wordmark on ≥sm, mark-only on mobile).

## 2026-05-13 — Stage UI.2 — Question/option image support

- Decision: Added image support to content. Schema: `content_item_version.question_image_path` (nullable text, migration `0004_lively_terrax.sql`) + `ContentOption.image_path?` inside the existing `options` JSONB (additive, backward-compatible). CSV: optional `question_image_path` + `option_0_image_path..option_7_image_path` columns (existing text-only CSVs import unchanged). Image changes are **versioned content** (threaded through `diffVersioned` + `VERSIONED_FIELDS`). `buildOptions` now treats an option as present if it has a body **or** an image (image-only options like "which graph?" are common in ESAT/NSAA). Serving: a new `/api/content-image/[...path]` route streams files from the gitignored `content/questions/images/` directory with a path-traversal guard, an extension allowlist, and immutable cache headers — **never** copied into `public/` or committed (rights posture per CLAUDE.md §16). Rendering: a `<QuestionImage>` client component renders diagrams on a light "figure card" (so scanned black-on-white diagrams stay legible on the dark theme) with click-to-zoom via the dialog primitive; wired into all three runners (diagnostic/pacing/mock) + session-review `QuestionCard`, for both question body and per-option.
- Reasoning: Real ESAT (2016–2023) and NSAA questions being imported contain diagrams; the app previously had zero image support. Serving from disk via an API route (not `public/`) keeps rights-sensitive official-exam diagrams out of the git/static bundle while still rendering them. Live smoke test confirmed: valid → 200 image/png, missing → 404, bad extension → 404, encoded `../` traversal → 400 (blocked).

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

## 2026-05-10 — Stage B — JWT sessions, Credentials only, no Drizzle adapter

- Decision: Auth.js v5 configured with `session: { strategy: "jwt", maxAge: 30d }`, a single Credentials provider, and no Drizzle adapter. The Credentials `authorize()` calls `verifyCredentials()` against our spec-shaped `user` table (lookup by `email_hash`, argon2id verify). The Stage A adapter tables (`account`, `auth_session`, `verification_token`) remain in the schema for future OAuth use but are unused at MVP.
- Reasoning: Closes the Stage A "Auth.js adapter integration deferred to Stage B" decision. The adapter's canonical user shape (`name`, `email`, `emailVerified`, `image`) conflicts with our privacy fields. JWT-only with our own user table is the simplest of the three documented options and adds no DB writes per request beyond a `last_active_at` bump on successful signin.

## 2026-05-10 — Stage B — Email verification: full token flow, logged-only sender

- Decision: Implemented the complete verification flow: signup writes a `pending_verification` user, issues an `auth_token` row with `purpose='email_verification'` (token stored as SHA-256 hash), and sends an email via `lib/email.ts`. The dev sender prints the URL to the server console AND inserts a row into `dev_email_outbox`. Real SMTP/transactional email is a pre-launch task.
- Reasoning: Spec §2.1 has a verification status; not implementing it would mean the column ships with a value the code never sets. The logged-only sender keeps the prototype scope tight while making the surface fully testable end-to-end (Playwright reads `dev_email_outbox` to follow the link).

## 2026-05-10 — Stage B — `lib/email.ts` THROWS on `NODE_ENV='production'`

- Decision: The dev sender hard-throws if invoked in production. Pre-launch task: drop the `dev_email_outbox` table AND remove the dev-sender code path entirely (do not just gate it).
- Reasoning: A no-op in production would silently swallow real verification emails — the worst possible failure mode. A throw guarantees a loud test-time failure if anyone tries to ship the dev sender. User-confirmed at plan approval.

## 2026-05-10 — Stage B — `auth_token` table separate from Auth.js's `verification_token`

- Decision: New `auth_token` table with columns `(id, user_id, purpose, token_hash, expires_at, consumed_at, created_at)` and a partial unique index on `(user_id, purpose) WHERE consumed_at IS NULL`. Tokens stored as SHA-256 hashes; raw tokens delivered only via email URLs. Used for both email verification and password reset via the `auth_token_purpose` enum.
- Reasoning: The Stage A `verification_token` follows Auth.js's `(identifier, token)` PK shape designed for the adapter we're skipping. Keeping the two separate avoids re-purposing a library-shaped table and prevents replay attacks if the DB is leaked. Default TTLs: 24h for email verification, 1h for password reset.

## 2026-05-10 — Stage B — `onboarding_draft` table resolves NOT NULL conflict

- Decision: Multi-step onboarding state held in a new `onboarding_draft (user_id PK, step_completed, draft jsonb, updated_at)` table. Final review step transactionally INSERTs `student_profile` (with computed `target_modules` and `onboarding_completed_at = now()`) and DELETEs the draft.
- Reasoning: `student_profile` has NOT NULL constraints on `weekly_hours_available`, `geography`, `current_year`, `target_sitting`. Stepwise persistence into `student_profile` would have required relaxing these or seeding placeholder values. The draft table is a clean separation: profile rows are always complete; partial state is its own concern.

## 2026-05-10 — Stage B — Pure-function seam for rate-limit-friendly handlers

- Decision: Domain logic for each auth flow lives in `src/lib/auth/<flow>.ts` (signup, signin, verifyEmail, forgotPassword, resetPassword) as a function returning a result discriminated union. Route `actions.ts` wrappers do FormData → Zod → call → redirect/error. Future rate-limit middleware can intercept at the action boundary without rewriting domain logic.
- Reasoning: User-requested refinement during plan approval. Stage B doesn't ship the rate limiter, but the seam is in place; pre-launch task wraps these functions.

## 2026-05-10 — Stage B — Password length minimum: 12 characters; argon2id

- Decision: 12-character minimum enforced both client-side (HTML `minlength`) and server-side (Zod). Hashing via `@node-rs/argon2` with algorithm pinned to `2` (argon2id) — pinned numerically because TypeScript's `isolatedModules` can't import the library's `const enum`.
- Reasoning: 12 chars + argon2id is the OWASP 2026 baseline. Under 12 is too weak for an admissions product handling parent contact details.

## 2026-05-10 — Stage B — Session config: JWT, 30-day max-age

- Decision: `session: { strategy: "jwt", maxAge: 2592000 }` (30 days). httpOnly + Secure (in prod) + SameSite=lax cookie via Auth.js defaults. JWT carries `uid` and `status` claims; everything else (display name, profile data) is loaded from the DB by `lib/session.ts` per request so updates aren't stale.
- Reasoning: Spec is silent. 30 days is the conventional balance for consumer apps. Stale-status protection: even if JWT lasts 30 days, status is loaded fresh from DB on every request.

## 2026-05-10 — Stage B — Post-onboarding landing route is `/dashboard` (placeholder)

- Decision: `/dashboard` is the canonical landing route after onboarding completes. The Stage B implementation is a placeholder showing `target_modules`, `target_sitting`, `weekly_hours_available`, and a sign-out form. Stage F replaces it with the real readiness dashboard.
- Reasoning: Spec §14.1 doesn't name the landing route. `/dashboard` is the obvious convention.

## 2026-05-10 — Stage B — Don't-leak email enumeration in `/forgot-password`

- Decision: The forgot-password endpoint always returns "Check your email" regardless of whether the email matches an account. No timing-side-channel hardening yet (token issuance only happens for real accounts, so timing differs); rate-limit middleware in front will blunt enumeration probes.
- Reasoning: Standard defense for password-reset surfaces. Documented so anyone reviewing the auth surface knows the always-success response is intentional, not a bug.

## 2026-05-10 — Stage B — Marketing consent default false

- Decision: `marketing_consent` defaults to false in both DB schema and signup form (unchecked checkbox). The privacy-policy checkbox is required to submit; marketing is opt-in only.
- Reasoning: DPDP/GDPR posture. Pre-checked marketing boxes are non-compliant.

---

## 2026-05-10 — Stage C — `content_item.external_id` for idempotent re-imports

- Decision: New nullable `text UNIQUE` column on `content_item`. CSV's `content_item_external_id` maps directly. Re-import looks up `WHERE external_id = $1` to find the existing row.
- Reasoning: Spec doesn't name an idempotency key; without one, re-imports duplicate. Nullable so future Wallick-original items written via an admin UI don't need an external id.

## 2026-05-10 — Stage C — `content_item_audit` table (data-only at MVP)

- Decision: New table `(id, content_item_id, actor_user_id, action_type, from_value, to_value, occurred_at, notes)` plus enum `content_item_audit_action` ∈ {`status_flip`, `rights_status_flip`, `qa_passed`, `other`}. Every admin flip of `status` or `rights_review_status` writes a row in the same transaction as the update. **No admin UI displays the table at MVP** — it's a data-only paper trail.
- Reasoning: User-approved Stage C addition. Cheap to add now, expensive to retrofit because historical decisions can't be reconstructed. Admin UI to browse the log lands when QA workflows need it.

## 2026-05-10 — Stage C — QA-flag detection rule

- Decision: Import sets `status = 'qa_pending'` if the CSV `question_body` contains `[DIAGRAM:` OR `See source PDF`; else `status = 'active'`. Verified against the ENGAA fixture: 8 rows match (Q4, Q5, Q6, Q7, Q12, Q15, Q27, Q31). On re-import, status is **not** reset — manual admin flips win.
- Reasoning: Spec doesn't define a marker convention; the captured ENGAA dataset uses these two textual markers consistently per its companion audit. Pinning the rule lets the importer choose the correct initial status without per-row metadata.

## 2026-05-10 — Stage C — v2.1 spec correction: option count widens to 4–8

- Decision: ContentItem option count accepted as 4–8 (was 4–5 per spec §5.1). Validation in `src/lib/content/validation.ts` enforces the new range.
- Reasoning: Real ENGAA Section 1 questions have up to 8 options (A–H). Spec §16.1 lists ENGAA as legitimate prototype content. The 4–5 limit reflects ESAT alone (A–E) and is too tight for the ENGAA / NSAA / PAT subset the prototype uses. v2.1 spec correction needed; flagged in the v2.1 candidate list.

## 2026-05-10 — Stage C — v2.1 spec correction: secondary topics may cross modules

- Decision: Secondary topic slugs may resolve to a different module than `content_item.module`. The `TopicResolver.resolve(slug, module)` (module-strict) is used for primary; `resolveAny(slug)` is used for secondaries. Spec §5.2 ("secondary_topic_ids must reference Topics with the same module as primary_topic_id") is widened.
- Reasoning: The audit-validated ENGAA fixture intentionally uses cross-module secondaries to capture genuine cross-module skill exercise. Example: Q15 is m2 (laws_of_indices) with secondary `m1.algebra.solving_quadratic_equations` — the question genuinely exercises m1 skill as a sub-step. Forcing same-module would silently lose this signal. v2.1 spec correction.

## 2026-05-10 — Stage C — Versioned-field set (re-import → v2 trigger)

- Decision: A re-import bumps version (`is_current` flips, new `ContentItemVersion` inserted) iff one of these fields differs from the current version: `questionBody`, `options` (full ordered array including trap_classification), `correctOptionIndex`, `explanationFast`, `explanationFull`, `explanationTraps`, `targetSeconds`. All other CSV-driven changes (difficulty_band, calculator_risk, source_paper_ref, secondary_topic_ids, etc.) update the `ContentItem` row in place.
- Reasoning: Spec §2.7 defines the version as "what the student actually saw." Tagging metadata and source provenance don't change what a student sees, so they don't deserve a new version row. Per-spec, per-§2.7-intent, per-user-approved.

## 2026-05-10 — Stage C — Per-row transactionality on bulk import

- Decision: Each CSV row's upsert + version creation runs in its own `db.transaction()`. One bad row reports an error and the rest still apply. `--strict` flag aborts on first error. Final summary: `N inserted | M updated | K unchanged | E errored`.
- Reasoning: The CSV is hand-curated — partial failures are realistic. Per-file all-or-nothing makes a single typo block 30 rows; per-row makes the failure surface obvious and the recoverable rows still land.

## 2026-05-10 — Stage C — Admin bootstrap via CLI promotion script

- Decision: `pnpm tsx scripts/make-admin.ts <email>` promotes an existing active user to `role='admin'`. No env-var "magic admin," no signup-with-token. Writes to `scripts/admin_promotions.log` (gitignored, append-only) with timestamp, email hash, and command-line invocation.
- Reasoning: Keeps the signup surface single-purpose and avoids a "magic admin" code path that needs documenting and rotating pre-launch. The log file is a paper trail outside "I remember running it" — addresses user-raised concern about untraceable role escalation.

## 2026-05-10 — Stage C — Pre-launch rights-gate filter deferred to Stage E

- Decision: Stage C does NOT filter content by `rights_review_status = 'cleared'`. Every imported row stays `rights_review_status = 'pending'` and the admin can flip to `cleared` / `requires_replacement` via the admin UI. The mock-question selection algorithm in Stage E will gain the gate filter, gated by an env flag (off in prototype, on pre-launch).
- Reasoning: Spec §16.3 explicitly keeps the filter off in prototype. Adding it in Stage C would break mock generation in Stages D/E where there are no `cleared` rows yet.

## 2026-05-10 — Stage C — Integration test default-RUNNING posture

- Decision: `scripts/import-content/importer.integration.test.ts` runs against the real ENGAA CSV by default in `pnpm test`. Skipped only when `SKIP_DB_TESTS=1` is set (for known-no-DB CI contexts). If DB is unavailable without that flag, the test FAILS LOUDLY.
- Reasoning: User-approved tightening at plan approval. This test is the proof-of-correctness for the entire stage; silent skipping would erode confidence. Opt-out is a deliberate explicit step, not a default.

## 2026-05-10 — Stage D — Action insert deferred until after confidence prompt

- Decision: When the user commits an answer in the pacing trainer, no Action row is written immediately. The UI locks the option, fires `answer_selected` SessionEvent, then renders the confidence prompt panel. Once the user picks a confidence value or skips, a single INSERT writes the Action row with the chosen `answer_confidence`.
- Reasoning: Spec §6.5 says the confidence prompt is captured "after submit but before explanation," but the Action table is append-only (Stage A trigger). Splitting the write into INSERT-with-NULL-then-UPDATE would violate the trigger. One write at the end of the user-perceived "submit" preserves the spec's intent without conflicting with append-only.

## 2026-05-10 — Stage D — `time_expired` preserves `selected_option_index`

- Decision: When the timer hits `target_seconds + grace`, the auto-submit fires `outcome='time_expired'` with whatever option (if any) the user had tentatively selected. Classification is still `'unanswered'` — the partial selection is purely an analytic signal.
- Reasoning: Spec §6.3 unambiguously maps `time_expired` to `'unanswered'`. But discarding the selected option throws away signal about what the student was leaning toward. Preserving it costs nothing and feeds future analytics.

## 2026-05-10 — Stage D — Trainer shape: one ContentSession wraps N questions

- Decision: A pacing-trainer "session" is one `content_session` row (`context='pacing_trainer'`) with N questions in its `state` jsonb (default 10, range 1–25). Sequential play; per-question feedback; results screen at the end. No mid-session pause/resume in MVP.
- Reasoning: User-approved at plan time. Matches the way mocks/diagnostics work — same `ContentSession` row, just a smaller `state.questions` array. Reuses the timing engine + SessionEvent helpers Stage E will need anyway.

## 2026-05-10 — Stage D — 7-day anti-repetition window

- Decision: `selectPracticeQuestions` excludes any `content_item` the user has an Action for in the last 7 days. The window is a single named constant (`ANTI_REPEAT_DAYS = 7`) in `src/lib/practice/select-questions.ts`. Tunable but not user-configurable in MVP.
- Reasoning: User-approved at plan time. Long enough that repeats feel intentional, short enough that students who burn through a small pool aren't blocked for weeks. A `ContentFilter.exclude_seen_recently_days` field on curriculum tasks (Stage F) will replace this constant for finer-grained control.

## 2026-05-10 — Stage D — KaTeX rendering via remark-math + rehype-katex

- Decision: `MathMarkdown.tsx` (client component) wraps `react-markdown` with `remarkMath` + `rehypeKatex`. KaTeX CSS is imported once at the practice layout. Four new dependencies: `katex`, `react-markdown`, `remark-math`, `rehype-katex`.
- Reasoning: Best-supported pure-JS LaTeX renderer (vs MathJax — heavier, asynchronous). Display + inline both work. ENGAA + UAT-UK content embeds `$x^2$` and `$$\dfrac{1}{2}$$` directly in question_body and option text; this lets us serve item bodies as Markdown-with-LaTeX directly without a custom parser.

## 2026-05-10 — Stage D — Lightweight SessionEvent policy implementation

- Decision: `logEvent(context, eventType, ...)` no-ops when the policy says skip. Policy: if `context ∈ {mock, diagnostic}` log everything; else log only `question_viewed`, `answer_selected`, `submit`. Helper lives in `src/lib/timing/session-event.ts`. Stage E will lean on the same helper for full mock event capture — same call sites, different policy outcome.
- Reasoning: Spec §2.13 differentiates the two regimes. Centralizing the gate in one helper (rather than scattering `if (context === 'mock')` through every UI/server-action) makes the policy auditable and makes Stage E a no-code-change behavior shift for the practice surface.

## 2026-05-10 — Stage D — Mark-as-guess and answer_confidence are independent signals

- Decision: The "mark as guess" toggle (mid-flow, before commit) does NOT auto-fill the post-commit confidence prompt. The two are stored independently on the Action row (`was_marked_guess` boolean, `answer_confidence` enum). They CAN disagree, and the disagreement is itself analytic signal (e.g., "marked guess but picked 'I knew it'" → under-confidence pattern Stage F may flag).
- Reasoning: User-approved at plan time. Auto-filling would conflate a tactical choice ("I'm guessing — abandon strategically") with a metacognitive reflection ("how confident was I, in retrospect"). Spec §6.5 is silent on the relationship; the safer default is independence.

## 2026-05-10 — Stage D — DB fixture (not URL param) for short-timer Playwright test

- Decision: The timer-expiry test uses a seeded `content_item` with `external_id='test_short_timer_q01'`, `default_target_seconds=1`, `version.target_seconds=1`. Inserted by `scripts/seed-test-content.ts` which refuses to run when `NODE_ENV='production'`. Combined with `PACING_HARD_STOP_GRACE_SECONDS=2` env var (set by Playwright's webServer), the hard-stop fires at 1+2=3s.
- Reasoning: User-approved at plan time. URL-param "test mode" timers were rejected — they leave a client-controllable timer attack surface in production code. DB-fixture + env-var both NODE_ENV-gated means production has no path to a sub-89s timer.

## 2026-05-10 — Stage D — `PACING_HARD_STOP_GRACE_SECONDS` env override

- Decision: `getPacingHardStopGraceSeconds()` (in `src/lib/timing/target-seconds.ts`) reads `process.env.PACING_HARD_STOP_GRACE_SECONDS` if set, falling back to the spec default 30. The env var is ignored when `NODE_ENV='production'` — production cannot reach this code path.
- Reasoning: Pairs with the DB-fixture decision above. Lets the Playwright webServer set 2s for the timer test without touching production behavior.

## 2026-05-10 — Stage E — Refresh-resilient state via single atomic server action

- Decision: Every navigation event in a mock (`view`, `select`, `change`, `eliminate`, `flag`, `navigate`) routes through one `recordTransition(sessionId, transition)` server action. The action runs in a single DB transaction: SELECT state → apply pure transition → UPDATE state → INSERT SessionEvent. No localStorage as the source of truth — `Cmd-R` reloads the canonical server state and the runner resumes at `current_question_index` with all selections, eliminations, and flags intact.
- Reasoning: Spec §7.3 demands "loss of state on page refresh is unacceptable." A multi-action API would race a refresh against an in-flight transition. One transaction guarantees atomic durable state per event.

## 2026-05-10 — Stage E — Time computation always server-side

- Decision: `state.time_remaining_seconds` is recomputed on every `recordTransition` from `total_time_seconds - (now - started_at)`, clamped at zero. The client renders a countdown for display but never reports elapsed time to the server. When a transition arrives and computed remaining ≤ 0, the server forces `status='expired'`, fires the `expire` SessionEvent, and inserts `outcome='time_expired'` Actions for any unanswered questions. Spec §6.2 — in mock context the timer is module-level; individual questions don't hard-stop.
- Reasoning: A client-trustworthy timer is a cheating surface. Server-canonical eliminates the seam without making the UI sluggish (the server's response includes the freshly recomputed `time_remaining_seconds`).

## 2026-05-10 — Stage E — Sparse-content stratification fallback

- Decision: When a difficulty band is short (e.g., not enough `hard` items in m1), the mock selector falls back to `unrated` first, then to adjacent bands. Mock creation never throws "not enough hard questions"; instead it emits a `mock_pool_substitution` SessionEvent (new enum value) recording the substitution count, served count, and pool size. The start page surfaces "this mock has 24 questions instead of 27, content for this module is still being seeded" when the pool can't fill 27.
- Reasoning: The prototype's content has `difficulty_band='unrated'` for every imported ENGAA item. Strict 30/50/20 enforcement would break mock creation entirely. Pre-launch QA flips items into bands; until then, the engine degrades gracefully and logs every substitution for audit.

## 2026-05-10 — Stage E — Diagnostic-anchor column + 3-per-module convention

- Decision: `content_item.diagnostic_anchor boolean NOT NULL DEFAULT false`. The diagnostic selector prefers up to 3 anchored items per module. Anchors are flipped by `scripts/seed-diagnostic-anchors.ts` (idempotent; run manually). Without anchors, the diagnostic falls back to pure random within each module, but cross-cohort comparability of the per-module range estimates is lost.
- Reasoning: Free diagnostic per spec §11 needs a stable "everyone-saw-this" question set so per-module range buckets across diagnostic-takers compare like-with-like. A column + script avoids an admin UI in this stage.

## 2026-05-10 — Stage E — Sentinel system user with database-immutable triggers (user-revised)

- Decision: A single sentinel user (id=`00000000-0000-0000-0000-000000000000`, role=admin, status=suspended, display_name='system', unguessable random password) seeded by Stage E migration. Anonymous diagnostic ContentSessions point at this user until signup links them to a real user. Two BEFORE-UPDATE/DELETE triggers (`user_sentinel_no_update`, `user_sentinel_no_delete`) RAISE EXCEPTION when any operation touches the sentinel row. Same pattern as `action_no_mutation` on the action table.
- Reasoning: Cleaner than relaxing `content_session.user_id NOT NULL`. Defense-in-depth: a future migration that cascades through "user" without thinking would otherwise orphan every historical diagnostic ContentSession.

## 2026-05-10 — Stage E — Unlimited-retake diagnostic dedupe (user-revised)

- Decision: Anonymous retakes are unlimited. Every retake by the same `email_hash` writes a new `DiagnosticSubmission` row; the public results page reads the most recent anonymous submission for the email_hash. Signed-up users see *full* history (every prior submission) on their dashboard. No 90-day exclusion window.
- Reasoning: Counsellors recommending the diagnostic to multiple students at the same school will hit dedupe collisions if we exclude. Anonymous = "latest is canonical"; signed-up = "we kept everything." Rate-limiting at the submit endpoint (IP + email_hash) is the abuse-protection lever, deferred to pre-launch.

## 2026-05-10 — Stage E — Difficulty-weighted diagnostic scoring (v2.1 spec correction candidate)

- Decision: Per-module diagnostic score is computed as `sum(weight(item) for correct items) / sum(weight(item) for all items)` with `weight = { easy: 1, medium: 2, hard: 3, unrated: 2 }`. The 1–9 mapping then runs against this weighted score.
- Reasoning: A student who gets all hard items right shouldn't rank the same as one who got all easy items right. Stage F applies the same weighting principle across every readiness surface. **Promoted to v2.1 spec correction candidate 2026-05-11** — when the spec refreshes, the weighted formula becomes canonical and §9.1's "honest readiness estimation" intent is served by an explicit, documented difficulty signal rather than a footnote. The 5-bucket 1–9 mapping plus the difficulty weights are explicitly flagged as "tune post-pilot" — both are heuristics, not derived from data we don't yet have.

## 2026-05-10 — Stage E — Explicit-evidence diagnostic results copy (user-revised)

- Decision: Every per-module readiness display on the diagnostic results page reads, verbatim shape: *"Based on N questions, your m1 readiness range is L–H (low confidence — this estimate widens with more practice)."* Sample size N and confidence label are required parts of the rendered string. `formatModuleRangeCopy(...)` enforces the format; tests assert it can never be displayed without N and the confidence words.
- Reasoning: Spec §9 forbids point estimates and demands range framing. Explicit textual N + confidence prevents a counsellor reading over a student's shoulder from skimming "5–7" and treating it as "your score is 6." False precision is the failure mode this rule blocks.

## 2026-05-10 — Stage E — Constants split into `src/lib/mock/constants.ts`

- Decision: Mock numeric constants (`MOCK_TOTAL_QUESTIONS`, `MOCK_TOTAL_TIME_SECONDS`, `MOCK_ANTI_REPEAT_DAYS`, `MOCK_TOPIC_GROUP_CAP`, `TARGET_BY_BAND`) live in a dedicated client+server-safe module. The selector and session lifecycle re-export them from `select-mock-questions.ts` for backwards compatibility.
- Reasoning: The Start page's client form needs `MOCK_TOTAL_QUESTIONS` to render warnings, but `select-mock-questions.ts` imports `db` (server-only). Sharing the constant via a separate file is the simplest fix that keeps client/server boundaries clean.

## 2026-05-10 — Stage E — `MOCK_TOTAL_TIME_SECONDS_OVERRIDE` env override

- Decision: `getMockTotalTimeSeconds()` reads `process.env.MOCK_TOTAL_TIME_SECONDS_OVERRIDE` if set, falling back to the spec default of 2400. The env var is ignored when `NODE_ENV='production'`. Same NODE_ENV-gating pattern as `PACING_HARD_STOP_GRACE_SECONDS` from Stage D.
- Reasoning: Lets a future Playwright timer-expiry test set a 5s mock without the spec's 40-minute path being short-circuit-able in production. Stage E doesn't include the timer-expiry e2e test (estimated time risk vs. value); the override is in place for when we add it.

## 2026-05-10 — Stage E — Refactor: `withActionTriggersDisabled()` test helper extracted

- Decision: The drop-cascade-restore pattern Stage D duplicated three times now lives in one helper at `tests/e2e/helpers.ts:withActionTriggersDisabled<T>(fn)`. `clearEngaaContent`, `deleteUserByEmail`, `clearActionsForUser` all call it. Stage E's diagnostic afterAll uses it for cross-table cleanup.
- Reasoning: User-flagged at Stage E plan approval. Three identical copies would have grown to five during Stage E. Centralization keeps the trigger names in exactly one place.

## 2026-05-10 — Stage E — Refactor: `pgTextArray()` / `pgUuidArray()` typed array binding helpers

- Decision: `src/lib/db/pg-array.ts` exports two helpers that emit `ARRAY[$1, $2, ...]::T[]` literals while still parameterizing each value individually. The pacing-trainer pool query (Stage D's per-module loop) is refactored to use it; the mock selector's topic-group join uses it from day one.
- Reasoning: User-flagged at Stage E plan approval. Drizzle's `${arr}::text[]` binds JS arrays as record-typed parameters which PG rejects — a per-element loop was Stage D's workaround. The helper resolves the bug class cleanly with no SQL-injection surface.

## 2026-05-11 — Stage F — Difficulty-weighted readiness unified with diagnostic via `lib/readiness/weights.ts`

- Decision: `DIFFICULTY_WEIGHTS = { easy: 1, medium: 2, hard: 3, unrated: 2 }` lives in one module (`src/lib/readiness/weights.ts`). Stage E's diagnostic and Stage F's rolling-30d readiness both import the same constant. The Stage E private `WEIGHT` constant in `compute-result.ts` is removed.
- Reasoning: Promoted to v2.1 spec correction candidate on 2026-05-11. Two consumers of the same number must never disagree; centralizing the constant makes a future spec refresh a one-line change.

## 2026-05-11 — Stage F — Linear (not bucketed) raw→center calibration via `lib/readiness/calibration.ts`

- Decision: `rawToCenter(raw)` is linear: `center = 4.5 + (raw - 0.5) × (2.5 / 0.35)`, clamped to `[1.0, 9.0]`. Anchors are the spec §9.1 reference points (median raw → 4.5, 90th percentile raw → 7.0). Stage E's bucketed `scoreToBand` is removed; both the diagnostic and the dashboard readiness use this shared function.
- Reasoning: Buckets create a UI artifact — students within a bucket see identical ranges regardless of progress, and crossing a boundary causes a jarring jump. Linear is more honest until pilot data lets us calibrate the curve properly (post-pilot fit).

## 2026-05-11 — Stage F — Confidence thresholds tied to spec §9.1 verbatim

- Decision: `confidenceBandForN(n)` returns `{band: 0.7, label: 'low'}` for `n<20`, `{band: 0.4, label: 'medium'}` for `20≤n<50`, `{band: 0.2, label: 'high'}` for `n≥50`. The diagnostic keeps Stage E's n<4/≤8/>8 thresholds (its sample size is always ~3 per module).
- Reasoning: Spec §9.1 step 3 is unambiguous. The dashboard's rolling-30d window often hits these counts; the diagnostic doesn't.

## 2026-05-11 — Stage F — Lazy task generation on dashboard load (vs eager onboarding-time)

- Decision: `replanForUser` is called on every dashboard render. There is no signup-time / onboarding-time task bootstrap. Idempotency is the entire safety contract — re-running the dashboard generates zero new tasks unless the underlying state changed.
- Reasoning: Eager bootstrap creates failure modes (signup races, transactional emails dependent on task creation). Lazy is simpler and the dashboard is a natural render boundary. Stage F's Playwright suite asserts that a refresh inserts zero new tasks (passed).

## 2026-05-11 — Stage F — Replan call sites; `insertAction` deliberately not touched

- Decision: `replanForUser(userId, reason)` is called on: `dashboard_load` (every render); `diagnostic_complete` (in `linkDiagnosticToUser`); `mock_complete` (in `submitMock`); `profile_changed` (when target_modules / weekly_hours_available change — when that surface exists). `action_wrong_slow` is NOT a call site — Stage D's `insertAction` stays pure.
- Reasoning: Wiring replan inside `insertAction` would couple a write-path helper to a generation engine and create a real-time review-injection ergonomic that the next dashboard load already achieves. Acceptable for MVP; flagged for post-pilot if students complain about latency.

## 2026-05-11 — Stage F — Task generation idempotency via `task_key` in `content_filter.metadata`

- Decision: Every generated task carries a deterministic `task_key` string stored on `content_filter.metadata.task_key`. Generator skips if a pending/in_progress task with the same key already exists. Keys: `practice_set:<module>:weekof:YYYY-WW`, `mock:<module>:after_practice`, `review:<topicId>:weekof:YYYY-WW`, `rest:day:YYYY-MM-DD`, `diagnostic:once`.
- Reasoning: Idempotency without a unique constraint. Buckets (week / day / once) drive when a key changes naturally; stale tasks are dropped by `replan` when the week rolls over.

## 2026-05-11 — Stage F — JEE-overlap modal computed from the FULL eligible pool, stored on metadata

- Decision: For each generated task, the modal `jee_overlap` value across the **full eligible pool of items the task could draw from** (not a pre-selected subset) is computed at generation time and stored as `content_filter.metadata.jee_overlap_modal`. Practice tasks use the module-level pool; review tasks use the topic-level pool. The dashboard reads this for the JEE badge; `replan` reads it to re-apply modulation when weekly_hours changes.
- Reasoning: Tasks don't have a `jee_overlap` column. Computing modal at generation time avoids a column addition and keeps modulation algorithmic. User-clarified at Stage F plan approval — the full pool, not a sample.

## 2026-05-11 — Stage F — Review-trigger threshold relaxed: ≥1 wrong_slow OR ≥1 wrong_strategic_abandon

- Decision: Review tasks are generated for topics with **at least one** `wrong_slow` or `wrong_strategic_abandon` Action in the last 7 days. (Stage F plan originally drafted ≥2; user-revised at approval.)
- Reasoning: The higher bar rarely fires organically — most students hit one wrong_slow per topic per week, not two. Cost of injecting a 5-minute review on a single signal is small; cost of NOT injecting when the student is clearly weak is bigger.

## 2026-05-11 — Stage F — Rest-task threshold raised from 5 days to 14 days

- Decision: Rest tasks fire when the user has had ≥1 Action on each of the last **14 calendar days**. (Stage F plan originally drafted 5; user-revised at approval.) Copy: "You've practiced 14 days running — take a rest day."
- Reasoning: Five days is the baseline expectation for an ESAT candidate 2–3 months from sitting; rest acknowledgment at that frequency is patronizing. Fourteen-day streaks are genuine and worth celebrating.

## 2026-05-11 — Stage F — Default readiness target hardcoded at 7.0

- Decision: The dashboard's "Target: 7.0+" comparison uses a global default. No per-user / per-module target field exists yet.
- Reasoning: Spec §9.2 says default 7.0, configurable. Configurability deferred to post-MVP. Flagged on pre-launch checklist.

## 2026-05-11 — Stage F — Diagnostic banner threshold: 14 days

- Decision: The dashboard's "Your diagnostic from N days ago" banner renders only when the most-recent linked DiagnosticSubmission has `submitted_at` within the last 14 days. Older diagnostics surface in history (post-MVP UI) but not as a banner.
- Reasoning: A diagnostic from 30 days ago has lost informational value as a "compare against your current readiness" trigger. The banner is a temporal nudge, not a permanent record.

## 2026-05-12 — Stage F.5 — Templated insight engine with pluggable hook

- Decision: Post-session insights (the new ResultsInsight panel on every result page) are generated by a pure deterministic walker in [src/lib/results/insights.ts](src/lib/results/insights.ts) (`generateInsight(SessionContext) → InsightCopy`). The function is exported behind an `InsightProvider` interface; `defaultInsightProvider` points to the heuristic walker. The result pages import the provider, not the function — an LLM-backed provider can be swapped at the import site without touching surface code.
- Reasoning: LLM-generated insight copy is more nuanced but adds API dependency, latency, and per-page cost. The MVP needs to ship deterministic, offline, unit-testable copy. The pluggable hook makes the LLM path a one-import swap later. Tracked on the pre-launch checklist.

## 2026-05-12 — Stage F.5 — Insight heuristic thresholds

- Decision: Headlines are walked in fixed order; first match wins. Thresholds:
  - `fast_failing` — avg(time/target) < 0.7 AND wrong-rate > 0.40
  - `fast_inaccurate` — avg(time/target) < 0.7 AND wrong-rate in [0.25, 0.40]
  - `slow_accurate` — avg(time/target) > 1.3 AND correct-rate ≥ 0.7
  - `abandoned_well` — wrong_strategic_abandon-rate ≥ 0.2 AND correct-rate ≥ 0.5
  - `time_ran_out` — unanswered-rate ≥ 0.25
  - `strong_session` — correct_fast-rate ≥ 0.75
  - `mixed` — fallback; takeaways still apply where they trigger.
- Reasoning: `fast_failing` was split from `fast_inaccurate` (single threshold treated "rushing" and "failing" identically, which masked the most actionable signal). `strong_session` tightened from 0.60 to 0.75 — 60% correct-and-fast is mid-tier for a 7.0+ target; the headline should be earned. Threshold-boundary tests pinned at wrong-rate = 0.40/0.41 and correct_fast-rate = 0.74/0.75.

## 2026-05-12 — Stage F.5 — Topic-concentration takeaway suppressed below total_wrong = 5

- Decision: The "X of Y wrong answers were on <topic>" bullet emits only when `total_wrong ≥ 5` AND `top_group_count / total_wrong ≥ 0.30`.
- Reasoning: On smaller samples (3-question trainer, 2 wrong answers on the same topic) the bullet is noise: it reads as if the system has identified a weakness when it has only seen two data points. Spec §9's "honest evidence" principle applies to insight copy as much as to readiness ranges. Unit-tested at total_wrong = 4 (no bullet) and 5 (bullet emitted).

## 2026-05-12 — Stage F.5 — Voice direction for insight copy

- Decision: Insight headlines and takeaways are written declarative, observational, not congratulatory. Example: "You held the line on accuracy and pace" — not "Strong session — accurate and within pace across the board."
- Reasoning: Congratulatory copy ages badly when a student sits many sessions; observational copy doesn't. The product reads as a tool that notices things, not a tool that praises. Future copy reviews should write 2–3 alternatives per headline and pick the most observational one.

## 2026-05-12 — Stage F.5 — Suggested action = deep-link, no curriculum-task side-effect

- Decision: The ResultsInsight panel's CTA points at `/practice/pacing/start?module=<m>&topic_group=<slug>&count=<n>` or `/mock/start?module=<m>`. No server action creates a `curriculum_task` row when the button is clicked. The replan-on-dashboard-load already injects review tasks from action signals; this stage doesn't duplicate that.
- Reasoning: Creating a task on click would either (a) duplicate Stage F's replan logic or (b) risk the user changing direction mid-session and ending up with stale tasks pinned to a stale insight. Deep-linking keeps the start-pages as the single mechanism for session creation. The pacing-start and mock-start pages were extended to honor `?module`, `?count`, `?topic_group` query params.

## 2026-05-12 — Stage F.5 — Session Review + History scope: completed sessions, owned by current user

- Decision: `/sessions/[sessionId]` and `/history` only show sessions where `user_id = current_user` AND `session_status IN ('submitted', 'expired')`. In-progress sessions route to a 403-style "Session in progress" page on `/sessions/<id>`. Counsellor visibility is Stage G territory.
- Reasoning: In-progress sessions would leak partial data and confuse readers (the student could open the review in another tab mid-mock and effectively peek). Abandoned sessions don't have meaningful results to review. Spec §6 (pacing trainer) treats post-submission visibility as the canonical surface; review surface follows that principle.

## 2026-05-12 — Stage F.5 — Diagnostic banner href bug — root cause and fix

- Decision: The dashboard's diagnostic-banner loader at [src/app/dashboard/page.tsx](src/app/dashboard/page.tsx) now selects `diagnosticSubmissions.diagnosticSessionId` (FK to content_session.id) instead of `diagnosticSubmissions.id` (the submission row's UUID). The banner's prop was renamed `submissionId → sessionId` for honesty. The href `/diagnostic/results/${sessionId}` now resolves correctly.
- Reasoning: The diagnostic results route is keyed on content_session.id; pre-F.5 the banner was passing the submission row id, producing a 404 on every banner click. One-field fix; no schema change.

## 2026-05-12 — Stage F.5 — `single_or_flat_comparison_copy` field on DiagnosticResult

- Decision: `DiagnosticResult` (jsonb in [src/db/schema/diagnostic.ts](src/db/schema/diagnostic.ts)) gains an optional `single_or_flat_comparison_copy?: string` field. The compute function in [src/lib/diagnostic/compute-result.ts](src/lib/diagnostic/compute-result.ts) sets it whenever `strongest_module === weakest_module` — covering both shapes: (a) only one module had data, (b) multiple modules with identical mid-readiness. Renderers fall through to that copy and suppress the strongest/weakest/suggested-focus stanza.
- Reasoning: Broadened from "single module" to "strongest === weakest" because both shapes produced the same misleading "Strongest: m1, Weakest: m1" output. No migration — `jsonb` accepts the new field, and old rows simply don't have it. The renderers default-render the original stanza when the field is absent.

## 2026-05-12 — Stage F.5 — Dev-fixture banner gate

- Decision: A dev-mode banner ("Demo mode — using placeholder content...") appears on /dashboard and on every result page when `count(content_item WHERE external_id LIKE 'dev_fixture_%') / count(content_item)` over active exam_items is `> 0.5` AND `NODE_ENV !== 'production'`. Implementation in [src/lib/dev-mode/fixture-banner.ts](src/lib/dev-mode/fixture-banner.ts) wrapped in React's `cache()` so multiple mounts on the same page share one query.
- Reasoning: With the synthetic `dev_fixture_*` dataset loaded (Stage F's demo unblock), the dashboard's readiness ranges and the result-page insights are computed against placeholder content. Without an admission banner the product reads as if it's saying something specific about the student's prep. The banner makes the demo-mode caveat visible. Threshold is strict `>` so exactly 50/50 doesn't trigger (the user can disable by replacing half the dataset with real content). Production paths are hard-gated to never render the banner.

## 2026-05-13 — Stage G.1 — Trainer completion fires `replanForUser`

- Decision: Added `"trainer_complete"` to `ReplanReason` and call `replanForUser(userId, "trainer_complete")` inside `advanceTrainer` immediately after `markTaskCompletedFromSession(sessionId)` when the trainer advances past the last question. Mirrors the existing pattern in `submitMock`. Idempotent; wrapped in try/catch with a non-fatal log.
- Reasoning: Trainers are the most frequent session type but were the only one whose completion didn't refresh the curriculum queue. The dashboard's "Up next" panel could sit a full dashboard-load behind reality. The original deferral noted "the dashboard would have idempotently no-op'd anyway" — that's true for cost, but the UX gap is real: a student lands on results expecting the next-up to reflect what they just did. Replan is idempotent so the only cost is one extra DB roundtrip on the submit path.

## 2026-05-13 — Stage G.1 — Readiness "ready in N weeks" projection

- Decision: `loadReadinessForUser` now attaches a `projection: ReadinessProjection | null` to each `ReadinessResult`. Computed by `projectReadiness` in `src/lib/readiness/project-readiness.ts`: four 30-day rolling windows (offset by 0/1/2/3 weeks), linear regression over the centerScores, projection capped at 12 weeks. Returns `null` when any window has < 20 samples OR R² < 0.5 OR slope ≤ 0 (in the off_track branch). UI renders qualitative copy only (`"~3 weeks"`, never `"exactly 3 weeks"`). The `<ReadinessCard />` exposes `data-projection-status` for assertion in tests.
- Reasoning: "Am I on track?" is the single most common student question and the dashboard had no answer. `computeReadiness` is pure-from-actions, so historical readiness is re-derivable without storing snapshots — no schema work needed. The R² + sample-size gates are explicit honesty guards: with 4 noisy weekly points we cannot do real statistical inference, so we suppress the line entirely rather than ship a misleading number. Re-evaluate the heuristic after 100 user-weeks of real data.

## 2026-05-13 — Stage G.1 — Layered LLM cross-session insight provider

- Decision: Added a new layer that runs ALONGSIDE (never replaces) `defaultInsightProvider`. `llmCrossSessionInsight` reads the current session plus the last 4 completed same-context-type sessions, calls Anthropic Claude (`claude-sonnet-4-6` by default), validates the structured JSON response via Zod, and returns a `CrossSessionNarrative` rendered below the templated headline by `<CrossSessionInsight />`. Gated by `ENABLE_LLM_INSIGHTS=true` AND `ANTHROPIC_API_KEY`. Hard 8-second timeout; 100-entry in-memory LRU keyed by `(userId, sessionId)`. Fail-silent: any error/timeout/missing-key/malformed-response → returns `null` and the section is omitted. Hallucination guard: patterns whose `topic` isn't in the input topic set are filtered out before render. Wired into pacing-trainer and mock results pages; intentionally NOT wired into diagnostic results (anonymous + first-session by design — no prior sessions to cross-reference).
- Reasoning: The templated insight engine emits one of 7 fixed headlines per session — useful but visibly thin once a student has 4+ sessions of history. The pluggable `InsightProvider` interface was added in F.5 specifically for this layer. Layered (not replaced) preserves spec-canonical copy from §F.5 (`git diff --stat src/lib/results/insights.ts == 0` at end-of-stage); flag-gated keeps production cost predictable and CI green without an API key; fail-silent means results pages stay reliable when the API is slow or down.

## 2026-06-09 — Heather feedback Pass 2 — student-picked diagnostic modules

- Decision: The diagnostic now requires the student to pick their modules on `/diagnostic/start` before beginning. Maths 1 is always included (compulsory ESAT module, rendered as a locked chip in the picker). The student adds up to 2 more from {Maths 2, Bio, Chem, Phys}. Selection is enforced by `normalizeDiagnosticModules` server-side. `selectDiagnosticQuestions(modules)` now takes the picked list as a parameter — the previous "rotating third module from {bio,chem,phys}" heuristic is gone. Per-module anchor cap scales as `ceil(12 / modules.length)` so 1-module → 12, 2-module → 6 each, 3-module → 4 each.
- Reasoning: Heather demoed the app and got a Biology question even though her hypothetical student is targeting Maths 1, Maths 2, and Physics. Root cause: `select-diagnostic-questions.ts` hardcoded the module set to `[m1, m2, dayBucket-rotated-third]`, ignoring the individual student's target modules. The rotation was originally for cross-cohort comparability, but it makes the per-student diagnostic surface irrelevant content. Asking the student up front fixes the relevance problem and (bonus) makes the result page label its coverage honestly — "your performance in Physics", not "in the module the rotation happened to pick today."
- Side effects: Dashboard `loadDiagnosticBanner` no longer cuts off after 14 days. A returner who took the diagnostic anonymously months ago and just signed up should still see their result. A new "Take the diagnostic" CTA is shown on the dashboard when no submission exists.

## 2026-05-11 — Dev/demo — Synthetic `dev_fixture_*` content bank

- Decision: A development-only synthetic question bank (`external_id LIKE 'dev_fixture_%'`) is seeded by `scripts/seed-dev-fixtures.ts` — 280 items total (80 each for m1/m2/phys, 20 each for bio/chem) with per-module distributions of 30/50/20 difficulty, 40/30/30 jee_overlap (full/partial/none), 50/30/20 option-count (4/5/6), and 3 diagnostic anchors per module. Companion `scripts/clear-dev-fixtures.ts` deletes only `dev_fixture_*` rows (preserves ENGAA, test-timer, and any other content). `scripts/verify-dev-fixtures.ts` calls every selector (trainer / mock / diagnostic) and prints distributions.
- Reasoning: The real-content pool (30 ENGAA items across 3 modules, all unrated for difficulty) is too thin to exercise the selectors and surfaces visibly during demo. Mock selection couldn't fill 27 questions; trainer ran dry after 2 sessions; JEE modulation had no observable surface because nothing was tagged `jee_overlap='none'`. The synthetic dataset is content-irrelevant (placeholder math/physics) but exercises every code path. Must be deleted before any pilot user touches the system — surfaced on the pre-launch checklist below. Idempotent: re-runs skip existing external_ids. Plays nicely with `scripts/seed-diagnostic-anchors.ts` (the script's "first 3 by external_id" rule picks the same items the fixture pre-flags, so re-runs are no-ops).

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
- [ ] Apply v2.1 spec correction: §5.1 option count widens from 4–5 to 4–8 (accommodates ENGAA A–H).
- [ ] Apply v2.1 spec correction: §5.2 secondary_topic_ids may cross modules (cross-module skill linkage is legitimate).
- [ ] Apply v2.1 spec correction: §9.1 readiness/diagnostic scoring uses **difficulty-weighted** ratio, not flat `correct/total`. Weights: `{ easy: 1, medium: 2, hard: 3, unrated: 2 }`. Spec §9.1's intent is honest readiness estimation; the weighted formula serves that intent better than the unweighted one (a student who gets all hard items right must rank above one who got all easy items right).
- [ ] Wire pre-launch rights-gate filter (`rights_review_status = 'cleared'`) into Stage E mock-question selection; gate via env flag.
- [ ] Build admin UI for `content_item_audit` (browse + filter by actor / action_type / time range).
- [ ] Wire real transactional email (Resend / Postmark / SES) and DELETE the `dev_email_outbox` table AND remove the dev-sender code path in `lib/email.ts` (do not just gate it).
- [ ] Schedule cleanup job for `onboarding_draft` rows older than 30 days.
- [ ] Insert rate-limit middleware in front of `/signup`, `/signin`, `/forgot-password`, `/api/auth/*` action wrappers (handler shape is rate-limit-friendly per Stage B plan §3).
- [ ] DPDP/GDPR data-export endpoint.
- [ ] OAuth providers (Google, Apple) — adapter tables already in schema.
- [ ] Counsellor signup + onboarding (Stage G).
- [ ] Replace `ANTI_REPEAT_DAYS` constant with per-curriculum-task `ContentFilter.exclude_seen_recently_days` (Stage F).
- [ ] Drill items (`item_type='drill_item'`) for the trainer — post-MVP. Trainer is exam_items only today.
- [ ] Pause / resume for pacing trainer — deferred (mocks need it more, Stage E will introduce the state machine).
- [ ] Rate-limit `submitAttempt` server action so a runaway client cannot DoS the action table.
- [ ] Accessibility audit for `MathMarkdown` output: KaTeX HTML with screen-reader fallback (`aria-hidden` math span + MathML alternative).
- [ ] QA-rate every active item into easy/medium/hard before launch (current default `unrated` makes 30/50/20 stratification AND difficulty-weighted diagnostic scoring meaningless).
- [ ] Tune the 1–9 mapping heuristic AND the diagnostic difficulty weights {1,2,3,2} against pilot results.
- [ ] Diagnostic submit endpoint rate-limiting (IP + email_hash) — needed precisely because dedupe is permissive.
- [ ] Replace sentinel system user with proper anonymous-session model post-MVP if diagnostic volume grows.
- [ ] Build admin UI for flagging diagnostic anchors (currently flipped via `scripts/seed-diagnostic-anchors.ts`).
- [ ] Wire pre-launch rights-gate filter into the mock + diagnostic selectors (currently relaxed per spec §16.3).
- [ ] Mock pause/resume — deferred. Consider when mock volume picks up; refresh-resilience handles short interruptions today.
- [ ] Mock review screen with explanation toggles + per-question replay (Stage F territory, but flagged here).
- [ ] Tune the linear calibration anchor points (median 0.50→4.5, 90th-pct 0.85→7.0) against pilot data.
- [ ] Per-user readiness target column on `student_profile` (§9.2 says configurable; MVP hardcodes 7.0).
- [ ] Real-time review-task injection inside `insertAction` (currently deferred to next dashboard load).
- [ ] Replace task-`generation_bucket = weekof` with calendar-day rollover if students complain about week-long task persistence.
- [ ] Trend over last N sessions (§9.2). MVP shows current rolling-30d readiness only.
- [ ] `CrossCurriculumMapping` table population for the full JEE-to-ESAT overlap mapper (§10.4 post-MVP).
- [x] ~~Delete all `dev_fixture_*` rows before any pilot user touches the system. Run `pnpm tsx scripts/clear-dev-fixtures.ts`~~ — done 2026-05-26 (Stage H decommission, see decisions log).
- [ ] Re-add admin gate on `/internal/ui-kit/q` (currently open to all users for spot-check; see TODO comments in the page files).
- [ ] Extract the three remaining missing PNGs: `q97.png` (nsaa_2016 e13), `q85.png` (nsaa_2019 e07), `q05.png` (nsaa_2023 a05).
- [ ] Fix `nsaa_2016_s1_d18` CSV: `correct_option_index=4` but the option with `trap_classification='correct'` is at index 1 (importer flags it).
- [ ] QA-rate the 184 NSAA `qa_pending` rows currently filtered out of selection (raise to `active` per spec §16 once their CSV body issues are reviewed).
