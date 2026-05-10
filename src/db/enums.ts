// Single source of truth for enum-like field values.
// Spec §5.3 — adding a value is a one-line code change plus a migration.
// Drizzle pgEnum definitions reference these arrays so DB and code cannot drift.

import { pgEnum } from "drizzle-orm/pg-core";

// ── Modules ────────────────────────────────────────────────────────────────
export const MODULES = ["m1", "m2", "bio", "chem", "phys"] as const;
export type Module = (typeof MODULES)[number];
export const moduleEnum = pgEnum("module", MODULES);

// ── Users ──────────────────────────────────────────────────────────────────
export const USER_ROLES = ["student", "counsellor", "admin"] as const;
export const userRoleEnum = pgEnum("user_role", USER_ROLES);

export const USER_STATUSES = ["pending_verification", "active", "suspended"] as const;
export const userStatusEnum = pgEnum("user_status", USER_STATUSES);

// ── Universities ───────────────────────────────────────────────────────────
export const UNIVERSITIES = ["cambridge", "imperial", "ucl", "oxford"] as const;
export const universityEnum = pgEnum("university", UNIVERSITIES);

// ── Sittings ───────────────────────────────────────────────────────────────
export const SITTINGS = ["oct_2026", "jan_2027", "oct_2027", "jan_2028"] as const;
export const sittingEnum = pgEnum("sitting", SITTINGS);

// ── Parallel curricula ─────────────────────────────────────────────────────
export const PARALLEL_CURRICULA = [
  "jee_main",
  "jee_advanced",
  "ib_dp",
  "a_level",
  "cbse_xii",
  "icse_xii",
  "sat",
  "none",
] as const;

// ── JEE priority ───────────────────────────────────────────────────────────
export const JEE_PRIORITIES = ["esat_first", "jee_first", "balanced", "na"] as const;
export const jeePriorityEnum = pgEnum("jee_priority", JEE_PRIORITIES);

// ── Geography ──────────────────────────────────────────────────────────────
export const GEOGRAPHIES = [
  "india",
  "uk",
  "singapore",
  "uae",
  "china",
  "other",
] as const;
export const geographyEnum = pgEnum("geography", GEOGRAPHIES);

// ── Year ───────────────────────────────────────────────────────────────────
export const CURRENT_YEARS = ["year_12", "year_13", "gap_year", "other"] as const;
export const currentYearEnum = pgEnum("current_year", CURRENT_YEARS);

// ── Schools ────────────────────────────────────────────────────────────────
// v2.1 spec correction: 'cbse_aissce' dropped (AISSCE is the CBSE board's exam name;
// it was redundant with 'cbse'). See spec/01_decisions_log.md.
export const CURRICULUM_TYPES = [
  "ib_dp",
  "cbse",
  "icse",
  "cambridge_a_level",
  "edexcel_a_level",
  "other",
] as const;

export const SCHOOL_TIERS = ["top", "mid", "other"] as const;
export const schoolTierEnum = pgEnum("school_tier", SCHOOL_TIERS);

// ── Counsellor links ───────────────────────────────────────────────────────
export const LINK_STATUSES = ["pending", "active", "revoked"] as const;
export const linkStatusEnum = pgEnum("link_status", LINK_STATUSES);

export const LINK_INITIATORS = ["counsellor", "student"] as const;
export const linkInitiatorEnum = pgEnum("link_initiator", LINK_INITIATORS);

// ── Content items ──────────────────────────────────────────────────────────
export const ITEM_TYPES = ["exam_item", "drill_item", "lesson"] as const;
export const itemTypeEnum = pgEnum("item_type", ITEM_TYPES);

export const DIFFICULTY_BANDS = ["easy", "medium", "hard", "unrated"] as const;
export const difficultyBandEnum = pgEnum("difficulty_band", DIFFICULTY_BANDS);

export const RISK_LEVELS = ["none", "low", "medium", "high"] as const;
export const calculatorRiskEnum = pgEnum("calculator_risk", RISK_LEVELS);

export const ELIMINABILITY = ["easy", "medium", "hard", "na"] as const;
export const guessEliminabilityEnum = pgEnum("guess_eliminability", ELIMINABILITY);

export const OVERLAP = ["full", "partial", "none", "na"] as const;
export const overlapEnum = pgEnum("overlap", OVERLAP);

export const VALID_SOURCES = [
  "esat_specimen",
  "esat_sample",
  "engaa_section_1",
  "nsaa_section_1",
  "pat",
  "wallick_original",
] as const;
export const sourceEnum = pgEnum("source", VALID_SOURCES);

export const VALID_LICENSE_STATUSES = [
  "public_domain",
  "official_specimen_unlicensed",
  "licensed",
  "wallick_original",
  "unknown_pending_review",
] as const;
export const licenseStatusEnum = pgEnum("license_status", VALID_LICENSE_STATUSES);

export const VALID_RIGHTS_REVIEW_STATUSES = [
  "pending",
  "cleared",
  "requires_replacement",
] as const;
export const rightsReviewStatusEnum = pgEnum(
  "rights_review_status",
  VALID_RIGHTS_REVIEW_STATUSES,
);

export const REUSABILITY_RATINGS = [
  "high",
  "medium",
  "low",
  "use_as_is",
  "adapt_timing",
  "rewrite_numerics",
  "concept_only",
] as const;
export const reusabilityRatingEnum = pgEnum("reusability_rating", REUSABILITY_RATINGS);

export const CONTENT_ITEM_STATUSES = ["draft", "qa_pending", "active", "retired"] as const;
export const contentItemStatusEnum = pgEnum("content_item_status", CONTENT_ITEM_STATUSES);

export const TRAP_CLASSIFICATIONS = [
  "correct",
  "arithmetic_error",
  "concept_error",
  "unit_error",
  "sign_error",
  "distractor",
  "other",
] as const;

// ── Content sets ───────────────────────────────────────────────────────────
export const SET_TYPES = [
  "mock",
  "diagnostic",
  "practice_set",
  "endgame_scenario",
] as const;
export const setTypeEnum = pgEnum("set_type", SET_TYPES);

export const CONTENT_SET_STATUSES = ["draft", "active", "retired"] as const;
export const contentSetStatusEnum = pgEnum("content_set_status", CONTENT_SET_STATUSES);

// ── Course requirements ────────────────────────────────────────────────────
export const COURSE_EFFECTIVE_YEARS = ["oct_2024", "oct_2025", "oct_2026"] as const;
export const courseEffectiveYearEnum = pgEnum(
  "course_effective_year",
  COURSE_EFFECTIVE_YEARS,
);

// ── Action log ─────────────────────────────────────────────────────────────
export const ACTION_CONTEXTS = [
  "free_practice",
  "pacing_trainer",
  "mock",
  "diagnostic",
  "study_queue",
  "review",
  "drill",
] as const;
export type ActionContext = (typeof ACTION_CONTEXTS)[number];
export const actionContextEnum = pgEnum("action_context", ACTION_CONTEXTS);

export const OUTCOMES = [
  "correct",
  "incorrect",
  "skipped",
  "flagged_unanswered",
  "time_expired",
] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const outcomeEnum = pgEnum("outcome", OUTCOMES);

export const OUTCOME_CLASSIFICATIONS = [
  "correct_fast",
  "correct_slow",
  "wrong_fast",
  "wrong_slow",
  "wrong_strategic_abandon",
  "unanswered",
  "na",
] as const;
export type OutcomeClassification = (typeof OUTCOME_CLASSIFICATIONS)[number];
export const outcomeClassificationEnum = pgEnum(
  "outcome_classification",
  OUTCOME_CLASSIFICATIONS,
);

export const ANSWER_CONFIDENCES = ["sure", "partial_elimination", "guess"] as const;
export type AnswerConfidence = (typeof ANSWER_CONFIDENCES)[number];
export const answerConfidenceEnum = pgEnum("answer_confidence", ANSWER_CONFIDENCES);

// ── Sessions ───────────────────────────────────────────────────────────────
export const SESSION_CONTEXTS = ["mock", "diagnostic", "pacing_trainer", "drill"] as const;
export type SessionContext = (typeof SESSION_CONTEXTS)[number];
export const sessionContextEnum = pgEnum("session_context", SESSION_CONTEXTS);

export const SESSION_STATUSES = [
  "in_progress",
  "paused",
  "submitted",
  "expired",
  "abandoned",
] as const;
export const sessionStatusEnum = pgEnum("session_status", SESSION_STATUSES);

export const READINESS_CONFIDENCES = ["low", "medium", "high"] as const;
export const readinessConfidenceEnum = pgEnum(
  "readiness_confidence",
  READINESS_CONFIDENCES,
);

// ── Session events ─────────────────────────────────────────────────────────
export const SESSION_EVENT_TYPES = [
  "question_viewed",
  "answer_selected",
  "answer_changed",
  "option_eliminated",
  "option_eliminated_undone",
  "question_flagged",
  "question_unflagged",
  "navigation_next",
  "navigation_previous",
  "navigation_jump",
  "pause",
  "resume",
  "submit",
  "expire",
  "abandon",
  // Stage E: server-emitted when the mock selector falls back to unrated/adjacent
  // bands because the rated pool was insufficient. Internal-but-session-scoped.
  "mock_pool_substitution",
] as const;
export type SessionEventType = (typeof SESSION_EVENT_TYPES)[number];
export const sessionEventTypeEnum = pgEnum("session_event_type", SESSION_EVENT_TYPES);

// ── Curriculum ─────────────────────────────────────────────────────────────
export const TASK_TYPES = [
  "practice_set",
  "mock",
  "diagnostic",
  "lesson",
  "drill_block",
  "review",
  "rest",
] as const;
export const taskTypeEnum = pgEnum("task_type", TASK_TYPES);

export const TASK_STATUSES = [
  "pending",
  "in_progress",
  "completed",
  "skipped",
  "expired",
] as const;
export const taskStatusEnum = pgEnum("task_status", TASK_STATUSES);

export const TASK_GENERATORS = ["system", "student", "counsellor"] as const;
export const taskGeneratorEnum = pgEnum("task_generator", TASK_GENERATORS);

// ── Cross-curriculum ───────────────────────────────────────────────────────
export const EXTERNAL_CURRICULA = [
  "jee_main",
  "jee_advanced",
  "ib_dp_hl",
  "ib_dp_sl",
  "a_level_edexcel",
  "a_level_aqa",
  "cbse_xii",
  "icse_xii",
] as const;
export const externalCurriculumEnum = pgEnum("external_curriculum", EXTERNAL_CURRICULA);

export const CROSS_COVERAGE = ["full", "partial", "tangential", "none"] as const;
export const crossCoverageEnum = pgEnum("cross_coverage", CROSS_COVERAGE);

// ── Outcomes ───────────────────────────────────────────────────────────────
export const OUTCOME_VISIBILITY = ["public", "internal_only"] as const;
export const outcomeVisibilityEnum = pgEnum("outcome_visibility", OUTCOME_VISIBILITY);

// ── Pacing summary ─────────────────────────────────────────────────────────
export const PACING_SUMMARY = ["comfortable", "tight", "over_target"] as const;

// ── Auth tokens (Stage B) ──────────────────────────────────────────────────
export const AUTH_TOKEN_PURPOSES = ["email_verification", "password_reset"] as const;
export const authTokenPurposeEnum = pgEnum("auth_token_purpose", AUTH_TOKEN_PURPOSES);

// ── Content audit (Stage C) ────────────────────────────────────────────────
export const CONTENT_ITEM_AUDIT_ACTIONS = [
  "status_flip",
  "rights_status_flip",
  "qa_passed",
  "other",
] as const;
export const contentItemAuditActionEnum = pgEnum(
  "content_item_audit_action",
  CONTENT_ITEM_AUDIT_ACTIONS,
);
