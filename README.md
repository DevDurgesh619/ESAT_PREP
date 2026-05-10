# ESAT Prep Program

Build folder for the ESAT (Engineering and Science Admissions Test) preparation product. India-first launch. A constraint-aware preparation platform addressing three things no competitor currently does well: 89-second no-calculator pacing, the answering strategy that no negative marking rewards, and module-level score reporting.

## What's in this folder

**`spec/00_foundation_spec.md`** is the authoritative document for the build. Read this first. Refer back to it during any architectural decision. If generated code conflicts with the spec, the spec wins.

**`spec/01_decisions_log.md`** records build-time decisions that aren't covered by the spec — framework choices, naming conventions, library picks, anything decided during a session that future sessions need to know. Append to it as decisions get made.

**`research/`** contains the four phases of strategic research that produced the spec. Reference these when context on *why* a decision was made would help, but don't re-read them on every prompt — the spec is self-contained for the build.

**`content/`** holds seed data (topic taxonomy, course requirements, schools, questions). Populated during Stage A and Stage C of the build per the spec. Note: the `content/questions/` subfolder is gitignored — official ESAT, ENGAA, and NSAA questions used in the prototype phase are not committed to the repository.

**`src/`** is where the codebase lives. Built stage by stage per Section 14 of the spec.

## Build sequence

Eight stages, in order, per spec Section 14:

- Stage A — Schema and seed
- Stage B — Authentication, onboarding, configurator
- Stage C — Content engine and version control
- Stage D — Timing engine, pacing trainer, session events
- Stage E — Mock engine and diagnostic
- Stage F — Readiness dashboard and curriculum engine
- Stage G — Counsellor view
- Stage H — Outcomes scaffolding

Each stage gets its own Claude Code session. The `CLAUDE.md` file at the root carries the persistent build rules so each session starts coherent.

## Honest timeline

Per spec Section 14.4: 5–8 weeks from kickoff to a pilot-ready prototype. Technical build is 2–3 weeks. Content authoring is variable depending on the rights-resolution path chosen pre-launch (see spec Section 16). Pilot testing is ~1 week with 8–12 friendly users.

## Pre-launch gates

Before any paying customer touches the platform, the spec Section 16.4 checklist must be all-green. The most consequential item: every `ContentItem` row must have `rights_review_status = 'cleared'`. Prototype-stage content (publicly available official questions) is acceptable for internal validation only.
