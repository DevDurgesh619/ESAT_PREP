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
- [ ] Wire real transactional email (Resend / Postmark / SES) and DELETE the `dev_email_outbox` table AND remove the dev-sender code path in `lib/email.ts` (do not just gate it).
- [ ] Schedule cleanup job for `onboarding_draft` rows older than 30 days.
- [ ] Insert rate-limit middleware in front of `/signup`, `/signin`, `/forgot-password`, `/api/auth/*` action wrappers (handler shape is rate-limit-friendly per Stage B plan §3).
- [ ] DPDP/GDPR data-export endpoint.
- [ ] OAuth providers (Google, Apple) — adapter tables already in schema.
- [ ] Counsellor signup + onboarding (Stage G).
