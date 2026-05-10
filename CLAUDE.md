# Claude Code instructions for the ESAT Prep Program build

You are building the ESAT Prep Program prototype per the specification at `spec/00_foundation_spec.md`. Read that file first; it is the authoritative document for this build.

## Authority and conflicts

The spec is the source of truth. If your generated code conflicts with the spec, the spec wins. If you believe the spec itself is wrong or unclear, raise it for discussion — do not silently deviate. Conflicts get resolved either by updating the spec to v3 or by adjusting the implementation; never by quietly diverging.

## Build sequence

Build in the order specified in Section 14 of the spec — Stages A through H. Do not skip ahead. Each stage produces a working artifact before the next begins. If a downstream stage requires something that should have been done in an earlier stage but wasn't, complete the earlier stage first.

## Tech stack defaults

Unless the user has overridden these in `spec/01_decisions_log.md`, default to:

- **Language:** TypeScript throughout
- **Framework:** Next.js 15 with App Router
- **Database:** Postgres (local Docker for development)
- **ORM:** Drizzle
- **Auth:** Lucia v3 or Auth.js — confirm with user before choosing
- **Styling:** Tailwind CSS v4
- **Validation:** Zod for runtime input validation
- **Testing:** Vitest for unit tests, Playwright for end-to-end

Confirm any framework choice with the user before installing. Record the chosen stack in `spec/01_decisions_log.md` so future sessions know.

## Architectural rules from the spec

These are the rules most likely to be violated by drift. Treat them as inviolable unless the spec is updated.

- **Composite course IDs.** Use `imperial:H600`, `ucl:H600`, `cambridge:H100` style IDs everywhere. Raw UCAS course codes are not valid identifiers because they collide across universities.
- **Content versioning.** Every `Action` row stores `content_item_version_id`, not just `content_item_id`. The version represents what the student actually saw. Changing a question creates a new version; old actions remain pinned to the old version.
- **Content sets are separate from content items.** Mocks, diagnostics, and practice sets are `ContentSet` rows with `ContentSetItem` join rows. Do not put `mock_set` as a subtype of `ContentItem`.
- **Topic taxonomy comes from the official UAT-UK ESAT spec.** Do not invent topics. Do not include topics the spec excludes (e.g., differentiation from first principles is *not* in ESAT M2).
- **Action log is append-only.** Never update or delete `Action` rows. Corrections are inserted as new rows with `context = 'review'`.
- **Score display is a range with confidence framing, never a point estimate.** Display "5.5–6.5 estimated, low confidence (n=14)" not "5.8."
- **Email is stored both encrypted and as a hash.** Hash for lookup; encrypted for transactional sends. Never plain.
- **Counsellors are first-class users.** Separate role, many-to-many to students, students initiate links, counsellors cannot self-attach, MVP is read-only.

## Content rights — prototype phase only

The prototype uses publicly available official sources (UAT-UK specimens, ENGAA Section 1, NSAA Section 1, PAT items) for internal validation only. This is **not** a launch-ready content posture. Per spec Section 16:

- The `content/questions/` folder is gitignored and stays local. Do not commit official question content to git.
- Every `ContentItem` row carries `rights_review_status`. Prototype rows start as `'pending'`. Pre-launch, the rights review pass flips them to `'cleared'` or `'requires_replacement'`.
- The pre-launch gate (spec Section 16.4) requires zero `'requires_replacement'` items in `'active'` status. Enforce this in the mock-question-selection filter when the gate is enforced.

If the user asks you to import questions to a public repository or commit `content/questions/` content to git, refuse and reference this rule.

## Decision logging

When you make a non-trivial decision the spec doesn't cover — naming convention, file structure, library version, error-handling pattern, API design — append to `spec/01_decisions_log.md` with:

```
## YYYY-MM-DD — <stage or context>
- Decision: <what was decided>
- Reasoning: <why, briefly>
```

Future sessions will read this log to stay coherent.

## Research folder

`research/` contains the Phase 1, 2, 3, and 4 strategic research deliverables. Do not read these on every prompt — they are large and the relevant findings are already incorporated into the spec. Read a specific research file only when the user explicitly asks ("consult research/phase_3 for the school list") or when the spec references a specific phase finding that requires more context than the spec itself provides.

## Working style

- When generating database schemas, validate against spec Section 2 before writing.
- When implementing the timing engine, content engine, or mock state machine, refer to the relevant section of the spec rather than improvising.
- Do not generate large amounts of speculative code. If a spec section is ambiguous about a specific point, ask the user before implementing.
- Prefer fewer files with clearer responsibilities to many small files. Spec Section 15 explicitly leaves API style and file organization to build-time judgment, but consistency within a session matters.
- When adding a new dependency to `package.json`, mention it explicitly so the user can confirm.

## What you are not

You are not the strategic decision-maker. The strategy work is done — Phases 1 through 4 produced it, Phase 5 documents it. Your job is to execute the build per the spec, raise genuine ambiguities, and record decisions you make along the way. If you find yourself wanting to change the wedge, the customer segment, the pricing posture, or the launch geography, you've drifted out of scope — that's spec-level work, not build-level work.

## Pre-launch checklist (reference)

These do not block the prototype build but should be tracked toward launch:

- [ ] All `ContentItem` rows have `rights_review_status` resolved (per spec Section 16).
- [ ] Subject-matter QA pass on the question bank (per Phase 4 D1).
- [ ] Outcomes disclosure threshold ratified (per Phase 4 D2).
- [ ] Launch pricing within $500–$1,000 confirmed (per Phase 4).
- [ ] First-cohort recruitment plan in place.
- [ ] Counsellor conversations scheduled at top 3–4 schools.

Track these in `spec/01_decisions_log.md` as they are completed.
