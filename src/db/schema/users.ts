// Spec §2.1, §2.2, §2.3, §2.5
import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  userRoleEnum,
  userStatusEnum,
  sittingEnum,
  jeePriorityEnum,
  geographyEnum,
  currentYearEnum,
  linkStatusEnum,
  linkInitiatorEnum,
  PARALLEL_CURRICULA,
  UNIVERSITIES,
} from "../enums";
import type { Module } from "../enums";
import { schools } from "./schools";

export const users = pgTable(
  "user",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // sha256(normalize(email)) for lookup/dedupe — unique
    emailHash: text("email_hash").notNull(),
    // AES-256-GCM ciphertext (base64) — never logged, never queried directly
    emailEncrypted: text("email_encrypted").notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name").notNull(),
    role: userRoleEnum("role").notNull(),
    status: userStatusEnum("status").notNull().default("pending_verification"),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    privacyPolicyAcceptedAt: timestamp("privacy_policy_accepted_at", {
      withTimezone: true,
    }).notNull(),
    dataRetentionDeleteAfter: timestamp("data_retention_delete_after", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  },
  (t) => ({
    emailHashUnique: uniqueIndex("user_email_hash_uq").on(t.emailHash),
    roleIdx: index("user_role_idx").on(t.role),
    lastActiveIdx: index("user_last_active_idx").on(t.lastActiveAt),
  }),
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ── Student profiles ───────────────────────────────────────────────────────

export type SelectedChoiceModule = {
  course_id: string; // composite, e.g. "ucl:H600"
  chosen_modules: Module[];
};

export const studentProfiles = pgTable("student_profile", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // text[] — values constrained to UNIVERSITIES at app layer
  targetUniversities: text("target_universities")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  // Composite course IDs e.g. ["imperial:H600", "cambridge:H100"]
  targetCourseIds: text("target_course_ids")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  selectedChoiceModules: jsonb("selected_choice_modules")
    .notNull()
    .default(sql`'[]'::jsonb`)
    .$type<SelectedChoiceModule[]>(),
  targetSitting: sittingEnum("target_sitting").notNull(),
  // Computed from targetCourseIds + selectedChoiceModules; stored explicitly per §2.2.
  targetModules: text("target_modules")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`)
    .$type<Module[]>(),
  parallelCurricula: text("parallel_curricula")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  jeePriority: jeePriorityEnum("jee_priority").notNull().default("na"),
  weeklyHoursAvailable: integer("weekly_hours_available").notNull(),
  geography: geographyEnum("geography").notNull(),
  schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
  currentYear: currentYearEnum("current_year").notNull(),
  onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
});

export type StudentProfile = typeof studentProfiles.$inferSelect;
export const VALID_PARALLEL_CURRICULA = PARALLEL_CURRICULA;
export const VALID_TARGET_UNIVERSITIES = UNIVERSITIES;

// ── Counsellor profiles ────────────────────────────────────────────────────

export const counsellorProfiles = pgTable("counsellor_profile", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  verified: boolean("verified").notNull().default(false),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

export type CounsellorProfile = typeof counsellorProfiles.$inferSelect;

// ── Counsellor-student links ───────────────────────────────────────────────

export const counsellorStudentLinks = pgTable(
  "counsellor_student_link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    counsellorUserId: uuid("counsellor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentUserId: uuid("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: linkStatusEnum("status").notNull().default("pending"),
    initiatedBy: linkInitiatorEnum("initiated_by").notNull(),
    initiatedAt: timestamp("initiated_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => ({
    counsellorIdx: index("link_counsellor_idx").on(t.counsellorUserId),
    studentIdx: index("link_student_idx").on(t.studentUserId),
    pairUnique: uniqueIndex("link_counsellor_student_uq").on(
      t.counsellorUserId,
      t.studentUserId,
    ),
  }),
);

export type CounsellorStudentLink = typeof counsellorStudentLinks.$inferSelect;
