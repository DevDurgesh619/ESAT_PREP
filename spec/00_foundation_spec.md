# ESAT Prep Program — Phase 5 v2: Prototype Foundation Specification

**Engagement:** Wallick Global Consulting — ESAT Prep Program
**Phase:** 5 v2 — Prototype Foundation Specification (revised)
**Audience:** the builder (you), to be open during the build
**Date:** 9 May 2026
**Status:** build-ready (revised after independent review)

---

## What changed in v2 and why

This revision incorporates fixes from an independent review of v1. Twelve issues were raised; eleven are adopted in this revision (some with modifications), and one is held with explicit reasoning. The most important changes:

**Fixed (must-fix):**

- **Course identifiers are now composite.** v1 used raw UCAS course codes as primary keys. Imperial H600 and UCL H600 share the four-letter code, making `target_courses: string[]` ambiguous. v2 uses `"imperial:H600"`, `"ucl:H600"` style stable IDs across every reference.
- **Content versioning is added.** v1 had no way to preserve "what version of a question did the student actually see?" If a question is edited after attempts exist, analytics corrupt silently. v2 adds `ContentItemVersion` and stores `content_item_version_id` on every action.
- **Mock sets moved out of `ContentItem`.** v1 overloaded `ContentItem` with a `mock_set` subtype, which doesn't fit the per-row schema (mocks are collections, not items). v2 introduces `ContentSet` and `ContentSetItem` join table.
- **Taxonomy examples corrected.** v1 listed non-ESAT topics like "differentiation from first principles," "chain rule," and "product rule" as Maths 2 examples. The official ESAT specification excludes these. v2 replaces examples with topics actually drawn from the spec.

**Added (significant):**

- **`SessionEvent` table** for behavioural events during a mock — navigation, flagging, answer changes, pause/resume. Required for Endgame Simulator (post-MVP) and behavioural analytics.
- **Strategic-answering fields** on `Action` and `SessionQuestion` — confidence, eliminated options, was-marked-guess. Without these, "guessing strategy" analytics are fake.
- **Content provenance and rights-status fields** — `source_url`, `source_license_status`, `rights_review_status`. Even at prototype stage, every question records its provenance.
- **Privacy fields on diagnostic submissions** — encrypted email alongside hash, marketing consent, policy acceptance, retention dates. DPDP Act 2023 (India) and GDPR table stakes.
- **JEE-aware display rules** — using existing schema fields. Not a new feature; a UI variation on existing data, surfaced for students with parallel JEE curricula.

**Modified:**

- **Score display reframed.** v1 displayed estimated 1.0–9.0 scores as point values. v2 displays *ranges with explicit confidence framing*. The numeric scale is preserved; the false precision is removed.
- **Build sequence honest about content bottleneck.** v1 estimated 13–22 days. v2 separates technical build (~2–3 weeks) from content authoring (variable, depending on source-licensing decision) from pilot testing (~1 week). Total: 5–8 weeks realistically.
- **Question source for prototype phase.** Wallick uses publicly available official sources (UAT-UK specimens, Pearson VUE samples, ENGAA/NSAA Section 1) for the prototype. This is a *prototype-only* posture, marked as a hard pre-launch gate. No paying customer touches the platform until the content rights question is resolved (Section 16).

**Held (explicit reasoning):**

- **JEE-aware as a feature vs. as a display rule.** The reviewer suggested adding a JEE-aware MVP feature. v2 holds this as a *display rule* using existing schema fields rather than a new feature, to keep MVP scope tight. This is a deliberate choice and is documented in Section 10.4.

---

## How to use this document

This is a foundation spec, not a full product spec. It defines the data model, the schemas, the engines, and the architectural rules that the MVP must get right because changing them later is expensive. Feature-level UI flows, copy, visual design, and product details that will evolve during the build are deliberately out of scope — those are better worked out iteratively with Claude Code while building.

Open this file in a side window during the build. When Claude Code generates code that touches the data model, the topic taxonomy, the action log, the curriculum graph, the mock state machine, or any of the other foundation pieces, refer back to this spec and verify the generated code matches. If Claude Code suggests an approach that conflicts with the rules here, the rules win — they were chosen deliberately to support v2 features without rebuilding.

The spec uses TypeScript-like type notation throughout. The actual implementation language is your choice — the schemas translate directly to Postgres tables, Prisma schemas, Drizzle schemas, or any other ORM. The principle is that the *shape* of the data must match this spec; the syntax is flexible.

---

## Section 1 — Foundation principles

Five principles govern every choice in this document. They are not negotiable during the MVP build because each one is a load-bearing decision for v2 features identified in Phase 4.

**Principle 1: Everything is data-driven.**
The curriculum is data, not code. The topic taxonomy is data. The course-to-module mapping is data. The diagnostic is a query over the existing content stack, not a separate codebase. No hardcoded curricula, no hardcoded course mappings, no hardcoded module relationships. If a future feature is "show users different content based on their target university," the right answer is to filter on a `course_relevance` field, not to write a new branch of code.

**Principle 2: Content is one type with subtypes for items, with a separate model for sets.**
A single `content_item` table holds exam questions, drill items, and lessons. Mocks, diagnostics, and practice sets are collections, modeled separately as `content_set`. MVP only ships exam-question content, but the schema accommodates the other subtypes from day one.

**Principle 3: Every user interaction is logged at the atomic level, against an explicit content version.**
Every question attempt, drill, lesson view, mock submission — logged with timestamp, content reference (including version), outcome, time spent, and outcome classification. Behavioural events during a session — navigation, flagging, option elimination — are captured in a separate event stream. Readiness scores are deterministically reproducible from this log.

**Principle 4: The curriculum is a graph, not a list.**
Tasks have prerequisites, priority weights, estimated duration, and an optional scheduled date. MVP renders the highest-priority unblocked tasks as a flat queue; the Dual-Track Calendar Builder is a later view layer over the same graph; the Marginal Score Gain Planner is a later optimizer over the same graph. None of those features will require a schema change.

**Principle 5: Counsellors are first-class users.**
Not a permission flag bolted onto students. A separate user role with a many-to-many relationship to students, distinct permission scope, and dedicated views. The counsellor channel is core to the go-to-market; the data model treats it as core.

---

## Section 2 — Data model

The complete relational data model. Tables marked **(MVP)** ship in the prototype. Tables marked **(post-MVP)** are scoped here so MVP migrations don't have to be redone — they're empty in the MVP database but the schema is committed.

### 2.1 Users

```ts
type User = {
  id: uuid;
  email_hash: string;        // for lookup and dedupe; sha256 of normalized email
  email_encrypted: string;   // for transactional sends; AES-256 with key in KMS
  password_hash: string;     // bcrypt or argon2; never plain
  display_name: string;
  role: 'student' | 'counsellor' | 'admin';
  status: 'pending_verification' | 'active' | 'suspended';
  marketing_consent: boolean;
  privacy_policy_accepted_at: timestamp;
  data_retention_delete_after: timestamp | null;
  created_at: timestamp;
  updated_at: timestamp;
  last_active_at: timestamp | null;
};
```

**Indexes:** `email_hash` (unique), `role`, `last_active_at`.

**Privacy notes:** the email is stored encrypted (decrypted only for transactional sends) and as a hash (used for lookup and dedupe). This pattern supports both account-recovery flows and DPDP Act 2023 / GDPR data-subject deletion requests. `data_retention_delete_after` is set on signup to a default retention horizon (e.g., 24 months of inactivity); a scheduled job purges users past this date with their consent or by policy.

### 2.2 Student profiles

One row per `User` with `role = 'student'`. Created on signup, populated during onboarding.

```ts
type StudentProfile = {
  user_id: uuid;             // FK to User, primary key
  target_universities: ('cambridge' | 'imperial' | 'ucl' | 'oxford')[];
  target_course_ids: string[]; // composite course IDs e.g.
                               // ["imperial:H600", "cambridge:H100"]
                               // see Section 4 for the canonical list
  selected_choice_modules: SelectedChoiceModule[];
                             // for courses with optional modules,
                             // record what the student picked
  target_sitting: 'oct_2026' | 'jan_2027' | 'oct_2027' | 'jan_2028';
  target_modules: ('m1' | 'm2' | 'bio' | 'chem' | 'phys')[];
                             // computed from target_course_ids +
                             // selected_choice_modules; stored explicitly
  parallel_curricula: ('jee_main' | 'jee_advanced' | 'ib_dp' | 'a_level'
                       | 'cbse_xii' | 'icse_xii' | 'sat' | 'none')[];
  jee_priority: 'esat_first' | 'jee_first' | 'balanced' | 'na';
                             // MVP onboarding question; powers JEE-aware
                             // display rules in Section 10.4
  weekly_hours_available: number; // 1-40, set during onboarding, adjustable
  geography: 'india' | 'uk' | 'singapore' | 'uae' | 'china' | 'other';
  school_id: uuid | null;    // FK to School, optional
  current_year: 'year_12' | 'year_13' | 'gap_year' | 'other';
  onboarding_completed_at: timestamp | null;
};

type SelectedChoiceModule = {
  course_id: string;         // e.g., "ucl:H600"
  chosen_modules: ('m2' | 'bio' | 'chem' | 'phys')[];
                             // student's optional-module choice for this course
};
```

**Critical:** `target_modules` is computed from `target_course_ids` and `selected_choice_modules` (the course-to-module configurator) but stored explicitly so queries don't have to recompute it on every page load and so it remains stable if the course-to-module mapping is updated later. When a student changes target courses or choice modules, recompute and write `target_modules` in the same transaction.

### 2.3 Counsellor profiles

```ts
type CounsellorProfile = {
  user_id: uuid;             // FK to User, primary key
  school_id: uuid | null;    // primary school affiliation
  title: string;             // e.g., "IB Diploma Coordinator"
  verified: boolean;         // verified manually by admin
  verified_at: timestamp | null;
};
```

### 2.4 Schools

```ts
type School = {
  id: uuid;
  name: string;
  city: string;
  country: string;
  curriculum_types: ('ib_dp' | 'cbse' | 'icse' | 'cambridge_a_level'
                     | 'edexcel_a_level' | 'cbse_aissce' | 'other')[];
  tier: 'top' | 'mid' | 'other'; // internal segmentation, see Phase 3 Section 3.1
};
```

Pre-seed with the schools identified in Phase 3 Section 3.1: DAIS, BIS, Oberoi, Cathedral, B.D. Somani, AES Delhi, British School Delhi, Pathways, TISB, Stonehill, Indus, Inventure, Oakridge, Modern Vasant Vihar, Doon School, Mayo College, plus any additional schools surfaced during early counsellor conversations.

### 2.5 Counsellor-student links

```ts
type CounsellorStudentLink = {
  id: uuid;
  counsellor_user_id: uuid;
  student_user_id: uuid;
  status: 'pending' | 'active' | 'revoked';
  initiated_by: 'counsellor' | 'student';
  initiated_at: timestamp;
  accepted_at: timestamp | null;
  revoked_at: timestamp | null;
};
```

**Permission rule:** counsellors see student progress only when `status = 'active'`. Either party can revoke. Students must explicitly accept counsellor invitations — counsellors cannot self-attach to students.

### 2.6 Content items

The core content table. One row per question, drill item, or lesson. Mock sets, diagnostics, and practice sets are modeled separately in `ContentSet` (Section 2.10).

```ts
type ContentItem = {
  id: uuid;
  item_type: 'exam_item' | 'drill_item' | 'lesson';

  // Module and topic
  module: 'm1' | 'm2' | 'bio' | 'chem' | 'phys';
  primary_topic_id: uuid;           // FK to Topic
  secondary_topic_ids: uuid[];      // FK to Topic, can be empty

  // Format and constraints
  difficulty_band: 'easy' | 'medium' | 'hard' | 'unrated';
  calculator_risk: 'none' | 'low' | 'medium' | 'high';
                                    // how much arithmetic the question
                                    // demands without a calculator
  guess_eliminability: 'easy' | 'medium' | 'hard' | 'na';
                                    // how easy it is to eliminate wrong
                                    // options for strategic guessing

  // Cross-curriculum coverage (for JEE-aware features later)
  jee_overlap: 'full' | 'partial' | 'none' | 'na';
  ib_overlap: 'full' | 'partial' | 'none' | 'na';
  a_level_overlap: 'full' | 'partial' | 'none' | 'na';

  // Course relevance — supports the Do-Not-Study List feature later
  course_relevance: string[];       // composite course IDs; empty = all courses
                                    // see Section 4 for the canonical list

  // Source provenance and rights
  source: 'esat_specimen' | 'esat_sample' | 'engaa_section_1'
        | 'nsaa_section_1' | 'pat' | 'wallick_original';
  source_year: number | null;       // e.g., 2018 for an ENGAA 2018 paper
  source_paper_ref: string | null;  // e.g., "ENGAA 2018 Section 1 Q12"
  source_url: string | null;        // direct URL to the source document
  source_license_status: 'public_domain' | 'official_specimen_unlicensed'
                       | 'licensed' | 'wallick_original' | 'unknown_pending_review';
  rights_review_status: 'pending' | 'cleared' | 'requires_replacement';
                                    // every prototype item starts as 'pending';
                                    // pre-launch gate flips items to 'cleared'
                                    // or marks for replacement

  // Reusability rating from Phase 1 syllabus-overlap matrix
  reusability_rating: 'high' | 'medium' | 'low' | 'use_as_is'
                    | 'adapt_timing' | 'rewrite_numerics' | 'concept_only';

  // Default timing (specific value lives on the version, but recorded here too)
  default_target_seconds: number;   // 89 default for ESAT exam_items;
                                    // variable for drills; null-able for lessons

  // Lifecycle
  status: 'draft' | 'qa_pending' | 'active' | 'retired';
  current_version_id: uuid | null;  // FK to ContentItemVersion; nullable until first version
  created_at: timestamp;
  updated_at: timestamp;
  retired_at: timestamp | null;
  retired_reason: string | null;
};
```

The actual content (question body, options, explanations) lives on `ContentItemVersion`, not on `ContentItem`. This is the version-control change from v1.

### 2.7 Content item versions

Critical addition. Every edit to a question's body, options, or correct answer creates a new version. Actions reference the specific version the student saw.

```ts
type ContentItemVersion = {
  id: uuid;
  content_item_id: uuid;            // FK to ContentItem
  version_number: number;           // monotonically increasing; 1 for first version

  // Content body (the editable parts)
  question_body: text;              // markdown with LaTeX support
  options: ContentOption[];         // empty for lessons
  correct_option_index: number | null; // null for lessons
  explanation_fast: text | null;    // ≤90-second solution path
  explanation_full: text | null;    // complete teaching explanation
  explanation_traps: text | null;   // why wrong options tempt
  target_seconds: number;           // can vary across versions if calibration changes

  // Versioning metadata
  created_at: timestamp;
  created_by: uuid;                 // FK to User (admin who created the version)
  change_summary: text;             // freeform note: "fixed correct answer"
  is_current: boolean;              // exactly one version per content_item is current
};

type ContentOption = {
  index: number;                    // 0-based
  body: text;                       // markdown with LaTeX
  trap_classification: 'correct' | 'arithmetic_error' | 'concept_error'
                     | 'unit_error' | 'sign_error' | 'distractor' | 'other';
};
```

**Indexes:** `content_item_id`, `(content_item_id, is_current)` — partial unique on `is_current = true`.

**Critical rules:**

- A `ContentItem` always has exactly one `ContentItemVersion` with `is_current = true` once it has content. Editing creates a new version and flips the `is_current` flag transactionally.
- `Action` rows store `content_item_version_id` (Section 2.13), not `content_item_id`, so historical attempts always reference what the student actually saw.
- When rendering content for a fresh attempt, query the current version. When rendering a historical attempt for review, query the version stored on the `Action`.
- Retiring a question (`ContentItem.status = 'retired'`) preserves all versions for analytics integrity; it just stops the question from being served.

### 2.8 Topics

Three-level hierarchy: module → topic group → specific topic. The taxonomy is the single most expensive thing to get wrong (Section 3 details why), so it gets its own table with explicit parent-child structure.

```ts
type Topic = {
  id: uuid;
  parent_id: uuid | null;           // null for level-0 (module roots)
  level: 0 | 1 | 2;                 // 0 = module, 1 = topic group, 2 = specific topic
  module: 'm1' | 'm2' | 'bio' | 'chem' | 'phys';
  name: string;                     // e.g., "Stationary points"
  slug: string;                     // e.g., "m2.differentiation.stationary_points"
  spec_reference: string | null;    // section number from UAT-UK ESAT
                                    // Content Specification (April 2025)
  is_examinable: boolean;           // true for examinable, false for assumed
                                    // prior knowledge
  display_order: number;            // for consistent UI ordering
};
```

**Indexes:** `parent_id`, `module`, `slug` (unique).

**Build directive:** the topic tree is populated from the official UAT-UK ESAT Content Specification (April 2025), captured in the Phase 1 deliverable. Do not invent the taxonomy. Do not flatten the hierarchy "to keep it simple." See Section 3 for the canonical mapping process and Section 3.4 for valid examples.

### 2.9 Cross-curriculum mappings

Maps ESAT topics to topics in other curricula (JEE, IB, A-level, CBSE). MVP creates the table empty; populated when JEE Overlap Mapper feature ships post-MVP.

```ts
type CrossCurriculumMapping = {
  id: uuid;
  esat_topic_id: uuid;              // FK to Topic
  external_curriculum: 'jee_main' | 'jee_advanced' | 'ib_dp_hl' | 'ib_dp_sl'
                     | 'a_level_edexcel' | 'a_level_aqa' | 'cbse_xii' | 'icse_xii';
  external_topic_name: string;
  coverage: 'full' | 'partial' | 'tangential' | 'none';
  notes: text | null;
};
```

The denormalized `jee_overlap` field on `ContentItem` is derivable from this table once populated. MVP uses the denormalized field directly (set at content-tagging time); v2 maintenance keeps the two consistent.

### 2.10 Content sets

Mocks, diagnostics, practice sets, and (post-MVP) endgame scenarios. A set is an ordered collection of content items with metadata about how it should be sat.

```ts
type ContentSet = {
  id: uuid;
  set_type: 'mock' | 'diagnostic' | 'practice_set' | 'endgame_scenario';
  module: 'm1' | 'm2' | 'bio' | 'chem' | 'phys' | null;
                                    // null for cross-module diagnostics
  title: string;
  description: text | null;
  total_time_seconds: number | null; // 2400 for ESAT module mocks
  total_questions: number;
  status: 'draft' | 'active' | 'retired';
  created_at: timestamp;
};

type ContentSetItem = {
  id: uuid;
  content_set_id: uuid;             // FK to ContentSet
  content_item_id: uuid;            // FK to ContentItem
  position: number;                 // 0-based ordering within the set
};
```

**MVP usage:**
- Diagnostic sets are pre-built (one cross-module diagnostic seeded at launch).
- Mock sets are generated on-demand per session (the question-selection algorithm in Section 7.4 builds a `ContentSet` row each time a student starts a fresh mock, and the mock session references it).
- Practice sets are generated by the curriculum engine.

### 2.11 Course module requirements

Static lookup. Composite primary key `(university, ucas_course_code)` with stable composite ID for foreign references.

```ts
type CourseRequirement = {
  id: string;                       // composite e.g., "imperial:H600"; primary key
  university: 'cambridge' | 'imperial' | 'ucl' | 'oxford';
  ucas_course_code: string;
  course_name: string;
  required_modules: ('m1' | 'm2' | 'bio' | 'chem' | 'phys')[];
                                    // must take ALL of these
  choice_module_sets: ('m1' | 'm2' | 'bio' | 'chem' | 'phys')[][];
                                    // each inner array is a choice set:
                                    // pick at least one from each
  total_modules_required: number;   // typically 3
  effective_from: 'oct_2024' | 'oct_2025' | 'oct_2026';
  effective_to: 'oct_2024' | 'oct_2025' | 'oct_2026' | null;
                                    // null = currently effective
  source_url: string;               // university page where requirement was verified
  last_verified_at: timestamp;
  notes: text | null;
};
```

The composite ID format is `<university>:<ucas_course_code>`, all lowercase, e.g., `imperial:H600`, `ucl:H600`, `cambridge:H100`, `oxford:H100`. This is referenced everywhere (`StudentProfile.target_course_ids`, `ContentItem.course_relevance`, `SelectedChoiceModule.course_id`).

### 2.12 Action log

Every user interaction with content. Append-only. Never updated, never deleted. Source of truth for all derived metrics.

```ts
type Action = {
  id: uuid;
  user_id: uuid;
  content_item_id: uuid;
  content_item_version_id: uuid;    // CRITICAL: the version the student actually saw
  context: 'free_practice' | 'pacing_trainer' | 'mock' | 'diagnostic'
         | 'study_queue' | 'review' | 'drill';
  context_session_id: uuid | null;  // groups actions within a single mock,
                                    // diagnostic, or trainer session

  outcome: 'correct' | 'incorrect' | 'skipped' | 'flagged_unanswered'
         | 'time_expired';
  outcome_classification: 'correct_fast' | 'correct_slow' | 'wrong_fast'
                        | 'wrong_slow' | 'wrong_strategic_abandon'
                        | 'unanswered' | 'na';
                                    // five-way (plus na for non-question content)
                                    // — see Section 6.3 for derivation rules

  selected_option_index: number | null;     // null for skipped/unanswered
  time_spent_seconds: number;               // measured wall-clock time
  was_within_target: boolean;               // time_spent_seconds <= target_seconds

  // Strategic-answering fields (new in v2)
  answer_confidence: 'sure' | 'partial_elimination' | 'guess' | null;
                                            // user-reported; null for mock context
                                            // (mock mode does not prompt for
                                            // confidence to preserve realism)
  was_marked_guess: boolean;                // user explicitly marked as guess
  eliminated_option_indices: number[];      // options the user marked eliminated

  occurred_at: timestamp;
};
```

**Indexes:** `user_id`, `content_item_id`, `context_session_id`, `occurred_at`, `content_item_version_id`.

**Critical rules:**

- Append-only. Never update an Action row. Corrections are made by inserting a compensating Action with `context = 'review'` if a student or counsellor revisits a question.
- `outcome_classification` is the five-way classification surfaced in the 89-Second Pacing Trainer. Rules in Section 6.3 are deterministic given inputs. Compute and store at insert time, don't recompute on read.
- `content_item_version_id` is non-nullable. Every action is bound to a specific version of the question.
- `answer_confidence` is null in mock context (preserves exam realism) and optional in practice/trainer contexts (offered to users who want better strategic-answering analytics).

### 2.13 Session events

Behavioural events during a session — navigation, flagging, answer changes, pause/resume, option elimination. Separate from the action log because actions are final per-question outcomes; events are the granular behaviour leading to them.

```ts
type SessionEvent = {
  id: uuid;
  session_id: uuid;                 // FK to ContentSession
  user_id: uuid;
  event_type: 'question_viewed' | 'answer_selected' | 'answer_changed'
            | 'option_eliminated' | 'option_eliminated_undone'
            | 'question_flagged' | 'question_unflagged'
            | 'navigation_next' | 'navigation_previous' | 'navigation_jump'
            | 'pause' | 'resume' | 'submit' | 'expire' | 'abandon';
  question_index: number | null;    // 0-based within the session
  content_item_id: uuid | null;
  content_item_version_id: uuid | null;
  payload: jsonb;                   // event-specific data: previous answer,
                                    // option index, time at event, etc.
  occurred_at: timestamp;
};
```

**Indexes:** `session_id`, `user_id`, `occurred_at`.

**Logging policy at MVP:**
- **Mock and diagnostic contexts:** full event logging. Every navigation, flag, answer change, option elimination is captured. This is what powers the post-mock review and the (post-MVP) Endgame Simulator.
- **Practice and drill contexts:** lightweight logging. Only `question_viewed`, `answer_selected`, `submit`. Heavier events would generate too much volume for analytical value at MVP.

### 2.14 Content sessions

Every mock, diagnostic, trainer session, or practice block creates a `ContentSession` row. Holds the timer state, question sequence, flagged set, and lifecycle status.

```ts
type ContentSession = {
  id: uuid;
  user_id: uuid;
  context: 'mock' | 'diagnostic' | 'pacing_trainer' | 'drill';
  content_set_id: uuid | null;      // FK to ContentSet, when applicable
  module: 'm1' | 'm2' | 'bio' | 'chem' | 'phys' | null;
  state: SessionState;              // see Section 7
  started_at: timestamp;
  completed_at: timestamp | null;
  total_time_seconds: number | null;
  raw_score: number | null;         // count correct, populated on completion
  readiness_estimate_low: number | null;  // e.g., 5.5 — low end of estimated range
  readiness_estimate_high: number | null; // e.g., 6.5 — high end of estimated range
  readiness_confidence: 'low' | 'medium' | 'high' | null;
};
```

The change from v1: `module_score` was a single number; v2 stores a range with explicit confidence framing. UI displays "5.5–6.5 estimated, low confidence" rather than "5.8."

### 2.15 Curriculum tasks

The DAG that powers the study queue (MVP), the calendar (post-MVP), and the planner (post-MVP).

```ts
type CurriculumTask = {
  id: uuid;
  user_id: uuid;
  task_type: 'practice_set' | 'mock' | 'diagnostic' | 'lesson' | 'drill_block'
           | 'review' | 'rest';

  // Content reference
  content_filter: ContentFilter;    // a query spec, see below
  content_set_id: uuid | null;      // for pre-built tasks pointing at a specific set

  // Graph structure
  prerequisite_task_ids: uuid[];    // tasks that must be completed first
  priority_weight: number;          // 0.0 to 1.0; higher = more urgent
  estimated_duration_minutes: number;

  // Scheduling (nullable for flat-queue MVP)
  scheduled_for: timestamp | null;
  hard_deadline: timestamp | null;  // tied to ESAT sitting, UCAS deadline, etc.

  // Status
  status: 'pending' | 'in_progress' | 'completed' | 'skipped' | 'expired';
  completed_at: timestamp | null;
  completed_session_id: uuid | null; // FK to ContentSession if applicable
  generated_at: timestamp;
  generated_by: 'system' | 'student' | 'counsellor';
};

type ContentFilter = {
  modules?: ('m1' | 'm2' | 'bio' | 'chem' | 'phys')[];
  topic_ids?: uuid[];
  difficulty_bands?: ('easy' | 'medium' | 'hard')[];
  count: number;
  exclude_seen_recently_days?: number; // anti-repetition
};
```

**Critical rules:**
- Curriculum is per-user. Tasks are generated programmatically by the curriculum engine (Section 8), not authored by hand.
- The DAG structure is enforced at insert time: `prerequisite_task_ids` must reference tasks belonging to the same user, and the resulting graph must be acyclic. Reject inserts that create cycles.

### 2.16 Cohort outcomes (post-MVP, schema only)

The outcomes data product. Modeled now so v2 doesn't restructure.

```ts
type CohortOutcome = {
  id: uuid;
  cohort_label: string;             // e.g., "October 2026 sitting — first cohort"
  cohort_definition: text;          // methodology notes (NON-NULLABLE)
  sample_size: number;              // n
  sitting: 'oct_2026' | 'jan_2027' | 'oct_2027' | 'jan_2028';
  metric_name: string;
  metric_value: text;
  caveat_notes: text;               // (NON-NULLABLE) what the metric does NOT show
  published_at: timestamp;
  visibility: 'public' | 'internal_only';
};
```

Database-level non-null constraints on `cohort_definition`, `sample_size`, and `caveat_notes`. No row can be inserted without disclosure rigor.

### 2.17 Free diagnostic submissions

The free pre-signup diagnostic. Privacy fields per DPDP / GDPR table stakes.

```ts
type DiagnosticSubmission = {
  id: uuid;
  email_hash: string;               // for lookup and dedupe
  email_encrypted: string;          // for transactional follow-up
  display_name: string | null;
  target_universities: string[] | null;
  diagnostic_session_id: uuid;      // FK to ContentSession
  result_summary: DiagnosticResult;
  marketing_consent: boolean;
  privacy_policy_accepted_at: timestamp;
  data_retention_delete_after: timestamp;
  submitted_at: timestamp;
  user_id: uuid | null;             // populated if user later creates account
};

type DiagnosticResult = {
  modules_assessed: string[];
  per_module_estimated_range: Record<string, { low: number; high: number }>;
  per_module_confidence: Record<string, 'low' | 'medium' | 'high'>;
  weakest_module: string;
  strongest_module: string;
  recommended_focus_topics: string[];
  pacing_summary: 'comfortable' | 'tight' | 'over_target';
};
```

Email is stored encrypted (decrypted only for sends) and as a hash (lookup). Marketing consent is captured explicitly. Retention is set on submission (default 18 months for un-converted submissions).

---

## Section 3 — Topic taxonomy

The single architectural decision most likely to be regretted later. Get it right at MVP and every later feature compounds; get it wrong and every later feature suffers.

### 3.1 Source

The taxonomy is **derived directly** from the official UAT-UK ESAT Content Specification (April 2025), captured as a Tier 1 source in the Phase 1 deliverable. The specification defines the topics for each of the five modules (Mathematics 1, Mathematics 2, Biology, Chemistry, Physics) and distinguishes examinable topics from assumed prior knowledge. That distinction is preserved in the `is_examinable` field on the `Topic` table.

### 3.2 Hierarchy rules

**Level 0 (module):** five rows. M1, M2, Bio, Chem, Phys.

**Level 1 (topic group):** the major topic groupings within each module as listed in the specification. Use the specification's own grouping. Do not collapse groups; do not split groups that the specification keeps together.

**Level 2 (specific topic):** the specific examinable topics listed under each topic group, fine-grained enough to support per-topic weakness identification.

### 3.3 Slug convention

Each topic has a slug for stable cross-reference. Format: `<module>.<group>.<specific>` using snake_case for each segment.

Slugs are immutable once published. If a topic name changes (typo correction), update `name` but never `slug`.

### 3.4 Valid taxonomy examples (revised in v2)

The examples below are drawn from the actual ESAT specification topics. They are correct examples for tagging purposes. **Do not seed the taxonomy from these examples alone** — the full taxonomy comes from a complete read of the spec. These are illustrative.

For Mathematics 2, under the differentiation topic group:

```text
m2.differentiation.gradient_of_tangent
m2.differentiation.rate_of_change
m2.differentiation.power_rule_rational_powers
m2.differentiation.second_derivative
m2.differentiation.tangents_and_normals
m2.differentiation.stationary_points
m2.differentiation.increasing_decreasing_functions
```

ESAT Mathematics 2 explicitly excludes differentiation from first principles, the chain rule, the product rule, and the quotient rule. **Do not include these in the taxonomy.**

For Mathematics 1, examples under number and arithmetic:

```text
m1.number.fractions_decimals_percentages
m1.number.standard_form
m1.number.surds_simplification
m1.number.indices_rules
m1.number.exact_value_arithmetic
```

For Physics, under electricity:

```text
phys.electricity.current_voltage_resistance
phys.electricity.series_parallel_circuits
phys.electricity.power_dissipation
phys.electricity.kirchhoff_laws
```

For Chemistry, under physical chemistry:

```text
chem.physical.equilibria
chem.physical.energetics_enthalpy
chem.physical.kinetics_rate
chem.physical.acids_bases_ph
```

For Biology, under cells:

```text
bio.cells.eukaryotic_structure
bio.cells.prokaryotic_structure
bio.cells.transport_mechanisms
bio.cells.cell_cycle
```

These are illustrative, not exhaustive. The complete taxonomy is built by walking the official spec from top to bottom and creating one Topic row per listed topic.

### 3.5 What not to do

- Do not invent your own taxonomy. The official spec is the canonical source.
- Do not flatten. A two-level taxonomy ("module + topic") looks simpler at MVP but makes per-topic-group analytics impossible without a refactor.
- Do not let topic names drift from the spec wording. Marketing-friendly names belong in lesson content, not in the taxonomy.
- Do not include topics the spec excludes. v1 of this document made this mistake; v2 corrects it.

---

## Section 4 — Course-to-module mapping

The first thing a user touches in the onboarding flow. Static lookup table; no algorithm. Composite IDs throughout.

### 4.1 Composite ID convention

Every course is referenced by `<university>:<ucas_course_code>`, e.g., `imperial:H600`, `ucl:H600`, `cambridge:H100`, `oxford:H100`. This is the primary key on `CourseRequirement` and the foreign-key reference everywhere else. Raw UCAS codes are never used as identifiers because they collide across universities.

### 4.2 Canonical seed data

These rows are populated at MVP launch from the per-university admissions pages captured in Phase 1 and Phase 3.

**Cambridge (October 2024 onward):**
- `cambridge:H100` Engineering — required: m1, m2, phys; total: 3
- `cambridge:H810` Chemical Engineering and Biotechnology — required: m1; choice: pick 2 from {m2, bio, chem, phys}; total: 3
- `cambridge:BCF0` Natural Sciences — required: m1; choice: pick 2 from {m2, bio, chem, phys}; total: 3
- `cambridge:D100` Veterinary Medicine — required: m1; choice: pick 2 from {m2, bio, chem, phys}; total: 3

**Imperial (October 2026 onward / 2027 entry):**
- `imperial:H400` Aeronautical Engineering — required: m1, m2, phys; total: 3
- `imperial:H801` Chemical Engineering — required: m1, m2, chem; total: 3
- `imperial:H200` Civil and Environmental Engineering — required: m1, m2, phys; total: 3
- `imperial:H171` Dyson School of Design Engineering — required: m1, m2, phys; total: 3
- `imperial:H600` Electrical and Electronic Engineering — required: m1, m2, phys; total: 3
- `imperial:C100` Life Sciences — required: m1, bio, chem; total: 3
- `imperial:H300` Mechanical Engineering — required: m1, m2, phys; total: 3
- `imperial:F300` Physics — required: m1, m2, phys; total: 3

**UCL (October 2024 onward):**
- `ucl:H600` Electronic and Electrical Engineering BEng — required: m1; choice: pick 2 from {m2, phys, chem, bio}; total: 3
- `ucl:H601` Electronic and Electrical Engineering MEng — required: m1; choice: pick 2 from {m2, phys, chem, bio}; total: 3

**Oxford (October 2026 onward / 2027 entry):**
- `oxford:H100` Engineering Science — required: m1, m2, phys; total: 3
- `oxford:F300` Physics — required: m1, m2, phys; total: 3
- `oxford:V500` Physics and Philosophy — required: m1, m2, phys; total: 3
- `oxford:B900` Biomedical Sciences — required: m1; choice: pick 2 from {bio, chem, phys}; total: 3

**Note:** `imperial:H600` and `ucl:H600` are different courses at different universities. The composite ID disambiguates. v1 of this spec used raw UCAS codes and would have collided here; v2 fixes this.

### 4.3 Computation rule

When a student enters their `target_course_ids` and `selected_choice_modules` during onboarding, `target_modules` is computed as follows:

1. For each `course_id` in `target_course_ids`, look up the row in `CourseRequirement`.
2. Union all `required_modules` across courses → these are unconditionally required.
3. For courses with `choice_module_sets`, look up the matching entry in `selected_choice_modules` and add the chosen modules.
4. The final `target_modules` set is the union, with M1 included by default.

Recompute and write `target_modules` whenever `target_course_ids` or `selected_choice_modules` changes.

---

## Section 5 — Content tagging schema

Tagging is content work, not engineering work, but the engineering must enforce that tags are present and valid. Every `ContentItem` (and `ContentItemVersion`) inserted into the production database must pass these validation rules.

### 5.1 Mandatory fields

For `item_type = 'exam_item'`, on the `ContentItem` row:
- `module`, `primary_topic_id` — non-null; `primary_topic_id.module` must equal `module`
- `difficulty_band`, `calculator_risk`, `guess_eliminability` — non-null
- `jee_overlap`, `ib_overlap`, `a_level_overlap` — all non-null (use `'na'` if not applicable)
- `source`, `source_license_status`, `rights_review_status` — non-null
- `default_target_seconds` — non-null, range 30–300

On the `ContentItemVersion` row:
- `question_body` — non-null, non-empty
- `options` — array of length 4 or 5, exactly one with `trap_classification = 'correct'`
- `correct_option_index` — non-null, must match the `correct` option's index
- `target_seconds` — non-null

For `item_type` in `('drill_item', 'lesson')` (post-MVP), the mandatory field set differs.

### 5.2 Validation guards

- `secondary_topic_ids` — must reference Topics with the same `module` as `primary_topic_id`.
- `course_relevance` — if non-empty, every entry must be a valid composite course ID in `CourseRequirement`.
- `correct_option_index` (on version) — must match the index of the option with `trap_classification = 'correct'`.
- `status = 'active'` — only allowed if all mandatory fields populated AND content has been QA-passed AND `rights_review_status` is `'cleared'` (admin operation; relaxed at prototype stage per Section 16).
- Exactly one `ContentItemVersion` per `ContentItem` may have `is_current = true`.

### 5.3 Tag dictionaries

The valid values for the enum-like fields are defined in code, not in the database. This means adding a new value (e.g., a new `source` for a custom Wallick-original question type) is a one-line code change plus a migration; the schema enforces the existing values until then.

```ts
const VALID_SOURCES = [
  'esat_specimen',
  'esat_sample',
  'engaa_section_1',
  'nsaa_section_1',
  'pat',
  'wallick_original',
] as const;

const VALID_LICENSE_STATUSES = [
  'public_domain',
  'official_specimen_unlicensed',
  'licensed',
  'wallick_original',
  'unknown_pending_review',
] as const;

const VALID_RIGHTS_REVIEW_STATUSES = [
  'pending',
  'cleared',
  'requires_replacement',
] as const;
```

### 5.4 Bulk-import workflow

For the prototype phase (per Section 16), the first content load is a bulk import of approximately 400–500 official questions from publicly available sources.

1. Curate a CSV with one row per question, columns matching the `ContentItem` and `ContentItemVersion` schemas.
2. Run a validation pass before insert — every row must pass Section 5.1 and 5.2 rules.
3. Insert with `ContentItem.status = 'draft'`, `source_license_status = 'official_specimen_unlicensed'` (for ESAT specimens, ENGAA, NSAA, PAT items), and `rights_review_status = 'pending'`.
4. Subject-matter QA pass flips `status` to `'qa_pending'` then `'active'`.
5. Pre-launch rights review pass flips `rights_review_status` to `'cleared'` for items confirmed safe to ship, or `'requires_replacement'` for items needing a Wallick-original rewrite.
6. Only `status = 'active'` content is served to students. Pre-launch, only `status = 'active' AND rights_review_status = 'cleared'` is served.

---

## Section 6 — Timing engine and outcome classification

The behavioural core of the product. Every timed surface uses the same timing engine.

### 6.1 Engine contract

```ts
type TimingEngineInput = {
  content_item: ContentItem;
  content_item_version: ContentItemVersion; // explicit version
  session_id: uuid;
  user_id: uuid;
  context: ActionContext;
};

type TimingEngineOutput = {
  action: Action;
  display_payload: {
    correct_option_index: number;
    explanation_fast: text;
    explanation_full: text;
    explanation_traps: text;
    outcome_classification: OutcomeClassification;
    time_pressure_feedback: 'within_target' | 'slow' | 'expired';
  };
};
```

The engine is generic: it does not know whether the question is part of a mock, a drill, or a diagnostic. It reads `target_seconds` from the version, runs the timer, captures the answer, and emits a structured action with `content_item_version_id` set.

### 6.2 Timer rules

- Timer starts when the question is rendered, not when the user clicks "start." Reading time is part of the budget, matching real ESAT conditions.
- Timer hard-stops at `target_seconds + 30` for non-mock contexts. In mock context, the timer is module-level (40 minutes) and individual questions don't hard-stop — matching real ESAT conditions.
- `time_spent_seconds` is wall-clock time from render to answer submit, capped at `target_seconds + 60`.

### 6.3 Five-way outcome classification

Computed deterministically at action insert time:

```
classify(outcome, was_within_target, selected_option_index, correct_option_index, was_marked_guess):
  if outcome == 'unanswered' or outcome == 'time_expired':
    return 'unanswered'
  if selected_option_index == correct_option_index:
    if was_within_target: return 'correct_fast'
    else: return 'correct_slow'
  else:
    if was_within_target:
      if was_marked_guess: return 'wrong_strategic_abandon'
      else: return 'wrong_fast'
    else:
      return 'wrong_slow'
```

The five categories drive the pacing trainer's feedback display, the slow-correct report, and the per-module readiness calculation.

### 6.4 Forced-answer enforcement (mock mode only)

In `context = 'mock'`, the module submission flow blocks until every question has either an answer or an explicit "leave blank" confirmation. The blank-confirmation step displays the cost: "You're leaving 3 questions blank. With no negative marking, this is up to 3 raw marks unrecovered." This is the Forced-Answer Mock Mode feature.

In `context != 'mock'` (practice, drill, diagnostic), unanswered questions are allowed without confirmation.

### 6.5 Strategic-answering capture

In practice and trainer contexts (not mock), the UI may optionally prompt for `answer_confidence` after the answer is submitted but before showing the explanation. Three options: "I knew it," "I narrowed it down," "I guessed." This is the user-reported confidence captured on `Action.answer_confidence`. Optional — students who skip the prompt have `null` recorded.

The UI also exposes an "eliminate this option" interaction during the question. Eliminated options are recorded on `Action.eliminated_option_indices` and emitted as `option_eliminated` `SessionEvent` rows. This powers later analytics like "you eliminated 2 options on questions you got wrong; partial elimination plus strategic guessing recovers ~X marks per mock."

In mock context, the confidence prompt is suppressed (preserves exam realism). Option elimination remains available as an in-question UI affordance — students mark options as eliminated for their own working, and these marks are captured but not used to prompt them differently.

---

## Section 7 — Mock state machine

Mocks are first-class sessions with serializable state. Supports MVP fresh-start mocks and post-MVP state-loaded mocks (Endgame Simulator) without architectural change.

### 7.1 State definition

```ts
type SessionState = {
  module: 'm1' | 'm2' | 'bio' | 'chem' | 'phys';
  content_set_id: uuid;             // the ContentSet this session uses
  total_questions: number;          // 27 for ESAT modules
  total_time_seconds: number;       // 2400 for ESAT modules

  questions: SessionQuestion[];     // ordered list, length = total_questions
  current_question_index: number;
  flagged_question_indices: number[];
  time_remaining_seconds: number;

  status: 'in_progress' | 'paused' | 'submitted' | 'expired' | 'abandoned';
  started_at: timestamp;
  last_activity_at: timestamp;
  submitted_at: timestamp | null;
};

type SessionQuestion = {
  content_item_id: uuid;
  content_item_version_id: uuid;    // pinned at session start
  selected_option_index: number | null;
  flagged: boolean;
  time_spent_seconds: number;
  visited_count: number;
  eliminated_option_indices: number[];
  answer_confidence: 'sure' | 'partial_elimination' | 'guess' | null;
                                    // null in mock context
  was_marked_guess: boolean;
};
```

### 7.2 State transitions

Identical to v1: start (fresh), start (loaded for Endgame Simulator post-MVP), pause, resume, submit, expire, abandon.

### 7.3 Persistence

Session state is persisted on every navigation event. This is what `SessionEvent` captures. Loss of state on page refresh is unacceptable. Use server-side state with optimistic local caching, not local-storage-only.

### 7.4 Question selection algorithm (MVP)

For a fresh mock:

1. Identify the student's `target_modules`. Reject mock starts for modules not in target.
2. Filter `ContentItem` to: `module = target`, `status = 'active'`, `item_type = 'exam_item'`, current version exists, rights cleared (post pre-launch gate; relaxed at prototype stage).
3. Exclude items the student has seen in the last 30 days.
4. Stratify by `difficulty_band` to match a target distribution: 30% easy, 50% medium, 20% hard.
5. Stratify by `primary_topic_id` to ensure topic-group coverage. No more than 4 questions from the same level-1 topic group.
6. Randomize within strata. Return 27 questions.
7. Create a `ContentSet` row with `set_type = 'mock'` referencing the selected items, then create the `ContentSession` referencing the set.

Store the question sequence and the version IDs in `SessionQuestion[]`. Even if content is later edited, the historical attempt references the version the student saw.

---

## Section 8 — Curriculum engine

Unchanged from v1 except for the `content_set_id` link on `CurriculumTask` allowing a task to point at a pre-built set instead of generating one from a content filter.

(Sections 8.1–8.3 carry over from v1 verbatim — task generation rules, queue rendering, adaptive replan triggers.)

---

## Section 9 — Score estimation

The Module-Level Readiness Dashboard reports per-module readiness on the ESAT 1.0–9.0 scale **as a range with explicit confidence framing**. This is the v2 change: no point estimates.

### 9.1 Estimation method

ESAT uses Rasch IRT equating. Without access to Pearson VUE's item parameters, we approximate using a model that's honest about its limitations:

1. For each module, compute a raw score from the user's recent 30-day rolling activity in that module: number of `correct_fast` + 0.7 × `correct_slow`, divided by total questions attempted.
2. Map raw score to an estimated 1.0–9.0 scale using a calibration curve seeded from public ESAT data (median raw → 4.5; 90th percentile raw → 7.0).
3. Compute a confidence band based on sample size: small samples (n<20) get a wider band (±0.7 from the central estimate); medium samples (20≤n<50) get ±0.4; larger samples (n≥50) get ±0.2.
4. Display the range with explicit "estimated, [confidence] confidence" framing. Never as a single number.

### 9.2 Display rules

The readiness dashboard shows:
- **Estimated module score range** (e.g., "5.5–6.5") rather than a point estimate
- **Confidence label** ("low", "medium", "high") tied to sample size
- **Comparison to target** (default 7.0; configurable)
- **Trend over last N sessions** (range over time)

It does **not** show:
- A single global "ESAT score" — ESAT does not have one, scores are reported per module.
- A predicted offer probability — Phase 2 outcome-claim audit found competitor offer-probability claims are statistically meaningless.
- A precise numeric score that implies false precision.

### 9.3 Confidence framing language

Examples of how the UI surfaces this:

> Maths 2: estimated **5.5–6.5** equivalent (low confidence, based on 14 attempts)
> Target: 7.0+ for Cambridge Engineering offer holders
> Main risk areas: graph transformations, integration setup
> Next session will tighten the estimate.

This framing is intentionally less crisp than "your score is 6.4." It's also more honest. Students respond to honest framing better than to false precision; in our customer segment (Indian top-1% professional families), parents will recognize false precision and discount the product. The confidence band is a feature, not a hedge.

---

## Section 10 — Counsellor data product and JEE-aware display

### 10.1 Permission model

Unchanged from v1. Active link required; counsellor read-only at MVP; students initiate links, not counsellors.

### 10.2 Counsellor dashboard data

Unchanged from v1. Per linked student: onboarding status, target courses, module readiness ranges (with confidence labels per Section 9), last activity, total practice hours, latest mock results, recent significant events.

### 10.3 Privacy guards

Unchanged from v1. Students see linked counsellors; can revoke; counsellors cannot self-attach; data exports require per-export consent.

### 10.4 JEE-aware display rules

This is the v2 addition. Not a separate feature — a UI variation on existing data, surfaced for students whose `parallel_curricula` includes `jee_main` or `jee_advanced`.

When a student has `'jee_main' ∈ parallel_curricula`:

- **Onboarding** captures `jee_priority` (esat_first / jee_first / balanced) and `weekly_hours_available`. Both fields already exist in `StudentProfile`.
- **Study queue** displays a JEE-aware tag on items where `jee_overlap = 'full'` or `'partial'`: a small marker that says "JEE-overlapping — light review." Items with `jee_overlap = 'none'` get a different marker: "ESAT-specific — focus here." This uses existing `ContentItem.jee_overlap` data; no new field.
- **Readiness dashboard** adds a "Focus areas your JEE prep doesn't cover" panel — a query for high-priority topics where `jee_overlap = 'none'` and the student's readiness range is below target. Uses existing schema.
- **Curriculum engine** modulates priority weights: if `jee_priority = 'balanced'` and `weekly_hours_available ≤ 5`, deprioritize tasks with `jee_overlap = 'full'` (already covered by JEE prep) and prioritize tasks with `jee_overlap = 'none'`.

This is the minimum viable JEE-aware experience using existing schema fields. The full JEE-to-ESAT Overlap Mapper (a topic-by-topic mapping with ESAT adaptation guidance) remains a post-MVP feature requiring `CrossCurriculumMapping` table population. The v2 display rules ship at MVP without that work.

---

## Section 11 — Free diagnostic flow

Unchanged from v1 in flow. Privacy fields on `DiagnosticSubmission` are now spelled out (Section 2.17). Result display uses range framing per Section 9.

---

## Section 12 — Outcomes data product

Unchanged from v1. Schema-level non-null constraints on `cohort_definition`, `sample_size`, `caveat_notes` remain.

---

## Section 13 — What is deliberately out of scope

UI framework, hosting, auth library, copy, visual design, specific endpoints, payment provider — all out of scope. Iterate during build.

---

## Section 14 — Build sequence (revised)

The MVP foundation in build order. v2 separates technical build, content authoring, and pilot testing as distinct phases.

### 14.1 Technical build (~2–3 weeks of focused engineering)

**Stage A — Schema and seed (2–3 days):**
- Database schema: every table in Section 2.
- Topic taxonomy seed from the official ESAT spec.
- Course-to-module mapping seed with composite IDs.
- School seed.

**Stage B — Authentication, onboarding, configurator (2–3 days):**
- Signup with privacy fields, login, password reset.
- Student onboarding: target courses → choice modules → computed target modules → parallel curricula → `jee_priority` → weekly hours.
- Course-to-module configurator (MVP feature 1).

**Stage C — Content engine and version control (2–3 days):**
- `ContentItem` + `ContentItemVersion` insertion with full validation.
- Bulk-import workflow.
- Admin interface for content QA.

**Stage D — Timing engine, pacing trainer, session events (3–4 days):**
- Generic timing engine (Section 6).
- Five-way outcome classification at insert time.
- `SessionEvent` logging in mock and diagnostic contexts.
- 89-Second Pacing Trainer view (MVP feature 3).

**Stage E — Mock engine and diagnostic (3–4 days):**
- `ContentSession` state machine (Section 7).
- Question selection algorithm with content-set creation.
- Forced-answer mock mode (MVP feature 4).
- Free pre-signup diagnostic with privacy capture (Section 11).

**Stage F — Readiness dashboard and curriculum engine (2–3 days):**
- Range-based score estimation per Section 9.
- `CurriculumTask` generation per Section 8.
- Module-level readiness dashboard with confidence framing (MVP feature 5).
- JEE-aware display rules per Section 10.4.

**Stage G — Counsellor view (1–2 days):**
- `CounsellorStudentLink` flow.
- Counsellor dashboard.

**Stage H — Outcomes scaffolding (half a day):**
- `CohortOutcome` table, public `/outcomes` page (empty at launch, populated post first-cohort).

### 14.2 Content authoring (variable; see Section 16)

For prototype testing, content authoring is fast: importing 400–500 publicly available official questions with metadata tagging. Realistically 1–2 weeks of focused tagging work alongside the technical build.

For pre-launch, content authoring is slower if Wallick-original questions are required. ~400 original questions across five modules is 2–4 weeks of subject-matter expert time, depending on whether the Phase 1 syllabus-overlap matrix items can be used as templates.

The content path is the critical bottleneck to launch, not the technical build. v1 understated this; v2 is honest about it.

### 14.3 Pilot testing (~1 week)

Once the prototype is functional and content is loaded, a small pilot with friendly users (8–12 students recruited through Wallick or counsellor networks). Goal: surface UX issues, validate the timing engine under real exam pressure, and check that the readiness dashboard's range framing is intelligible to students and parents.

### 14.4 Total honest estimate

5–8 weeks from kickoff to a pilot-ready prototype. The lower end assumes prototype-stage content (publicly available questions, deferred rights review) and a smooth technical build. The upper end accounts for content-authoring slippage if Wallick-original questions are required earlier than planned.

---

## Section 15 — What this spec does not say

Unchanged from v1. API style, server framework, database choice, hosting, auth library, logging — all left to build-time judgment.

---

## Section 16 — Content rights — prototype vs. pre-launch

This section is new in v2 and is a hard pre-launch gate.

### 16.1 The position

For the **prototype phase** (technical build, internal testing, friendly-user pilot), Wallick uses publicly available official sources: UAT-UK ESAT specimens, Pearson VUE published samples, ENGAA Section 1 archive (2016–2023), NSAA Section 1 archive (2016–2023), and selected PAT items. These are the same questions Phase 1 identified as the official-source ESAT-aligned content base.

This is acceptable for a prototype because: (a) no paying customer is on the platform, (b) no public marketing of the product is using these questions as sales material, (c) the prototype is internal-validation-only.

### 16.2 What changes before launch

Before the first paying customer touches the platform, the rights question must be resolved. Three paths:

**Path 1 — Wallick-original questions.** Replace all imported official questions with Wallick-original equivalents written against the same syllabus topics, using the same format and constraints. Estimated effort: ~400 original questions, 2–4 weeks of subject-matter expert time. This is the recommended path because it's the most defensible and creates a content asset Wallick fully owns.

**Path 2 — Licensed reproduction.** Approach Pearson VUE / UAT-UK / Cambridge Assessment for explicit licensing of the official archives. This is uncertain — these organizations don't typically license to commercial prep providers, and even if they do, the terms may be costly. Worth exploring as a fallback if Path 1 is delayed.

**Path 3 — Metadata-only with external links.** Keep the metadata (topic tags, difficulty, source reference) but require students to access the original questions via external links to UAT-UK / Pearson VUE published archives. Wallick's value-add is the curriculum overlay, the pacing trainer, the analytics. The questions live where they're already legally hosted.

Path 3 is materially weaker than Paths 1 or 2 because it breaks the user experience (constant context switching) and reduces Wallick's content moat. Mention only as a fallback.

### 16.3 Schema enforcement

Every `ContentItem` row carries `source_license_status` and `rights_review_status`. At the pre-launch gate, a database query identifies all items with `rights_review_status != 'cleared'` and the launch checklist requires zero rows in that result. Items requiring replacement are flipped to `requires_replacement` and Wallick-original equivalents written; items that pass review are flipped to `cleared`.

The mock question selection algorithm (Section 7.4) gains a filter for `rights_review_status = 'cleared'` once the gate is enforced. Until then (prototype phase), the filter is omitted.

### 16.4 The pre-launch checklist

This list must be all-green before any paying customer touches the platform:

- [ ] All `ContentItem` rows have `rights_review_status` set to `'cleared'` or `'requires_replacement'`.
- [ ] Zero rows with `rights_review_status = 'requires_replacement'` and `status = 'active'`.
- [ ] At least the minimum question volume per module to support a credible mock (target: 80 active items per target module, accounting for stratification needs).
- [ ] Rights documentation (license agreements, original-authorship records) stored in a designated location accessible to legal review.

This is the hardest gate in the launch sequence. v2 makes it explicit and structurally enforced rather than informally noted.

---

## Section 17 — Decisions still open

These do not block prototype build but should be resolved before launch.

1. **Outcomes disclosure threshold (D2 from Phase 4).** Recommendation: n=8. Schema supports any choice.

2. **Geography of the prototype build (D3 from Phase 4).** Recommendation: India-first content with global infrastructure. Architecture supports both.

3. **Subject-matter QA reviewer identity (D1 from Phase 4 revised).** Recent Cambridge or Imperial engineering graduate, ~4–6 hours paid review of the question bank.

4. **Launch pricing within the $500–$1,000 conservative band.**

5. **Content rights path (Section 16).** Path 1 (Wallick-original), Path 2 (licensed), or Path 3 (metadata-only). Recommendation: Path 1.

---

## Appendix A — Cross-references to earlier phases

- **Phase 1 deliverable** — ESAT specification, syllabus-overlap matrix, source provenance for the question bank seed. Used in Sections 2.6, 3, 5, 16.
- **Phase 2 deliverable** — competitive landscape, gap analysis against three constraints, outcome-claim audit. Used in Sections 6, 12.
- **Phase 3 deliverable** — Indian customer profile, school list, willingness-to-pay validation. Used in Sections 2.4, 10.
- **Phase 4 deliverable** — strategic wedge memo. Product thesis, MVP feature list, foundation architecture principles. Used in Sections 1, 14.

---

## Appendix B — Summary of v1 → v2 changes

For any reader comparing this revision to v1:

| Change | Type | Section affected |
|---|---|---|
| Composite course IDs (`imperial:H600`) | Must-fix | 2.2, 2.11, 4 |
| `ContentItemVersion` table | Must-fix | 2.6, 2.7, 2.12, 7 |
| `ContentSet` + `ContentSetItem` separation | Must-fix | 2.10, 7 |
| Taxonomy examples corrected | Must-fix | 3.4 |
| `SessionEvent` table | Significant addition | 2.13, 7 |
| Strategic-answering fields on `Action` | Significant addition | 2.12, 6.5 |
| Privacy fields on `User` and `DiagnosticSubmission` | Significant addition | 2.1, 2.17 |
| `source_url`, `source_license_status`, `rights_review_status` | Significant addition | 2.6, 5, 16 |
| Score display reframed as range with confidence | Modification | 2.14, 9 |
| Build sequence honest about content bottleneck | Modification | 14 |
| JEE-aware display rules (using existing schema) | Modification | 10.4 |
| Section 16 — content rights position | New section | 16 |

Total: 12 changes documented. None require structural rework of the v1 architecture; all are refinements within the same architectural vision.

---

*End of Phase 5 v2 specification.*
