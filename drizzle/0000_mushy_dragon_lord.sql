CREATE TYPE "public"."action_context" AS ENUM('free_practice', 'pacing_trainer', 'mock', 'diagnostic', 'study_queue', 'review', 'drill');--> statement-breakpoint
CREATE TYPE "public"."answer_confidence" AS ENUM('sure', 'partial_elimination', 'guess');--> statement-breakpoint
CREATE TYPE "public"."calculator_risk" AS ENUM('none', 'low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."content_item_status" AS ENUM('draft', 'qa_pending', 'active', 'retired');--> statement-breakpoint
CREATE TYPE "public"."content_set_status" AS ENUM('draft', 'active', 'retired');--> statement-breakpoint
CREATE TYPE "public"."course_effective_year" AS ENUM('oct_2024', 'oct_2025', 'oct_2026');--> statement-breakpoint
CREATE TYPE "public"."cross_coverage" AS ENUM('full', 'partial', 'tangential', 'none');--> statement-breakpoint
CREATE TYPE "public"."current_year" AS ENUM('year_12', 'year_13', 'gap_year', 'other');--> statement-breakpoint
CREATE TYPE "public"."difficulty_band" AS ENUM('easy', 'medium', 'hard', 'unrated');--> statement-breakpoint
CREATE TYPE "public"."external_curriculum" AS ENUM('jee_main', 'jee_advanced', 'ib_dp_hl', 'ib_dp_sl', 'a_level_edexcel', 'a_level_aqa', 'cbse_xii', 'icse_xii');--> statement-breakpoint
CREATE TYPE "public"."geography" AS ENUM('india', 'uk', 'singapore', 'uae', 'china', 'other');--> statement-breakpoint
CREATE TYPE "public"."guess_eliminability" AS ENUM('easy', 'medium', 'hard', 'na');--> statement-breakpoint
CREATE TYPE "public"."item_type" AS ENUM('exam_item', 'drill_item', 'lesson');--> statement-breakpoint
CREATE TYPE "public"."jee_priority" AS ENUM('esat_first', 'jee_first', 'balanced', 'na');--> statement-breakpoint
CREATE TYPE "public"."license_status" AS ENUM('public_domain', 'official_specimen_unlicensed', 'licensed', 'wallick_original', 'unknown_pending_review');--> statement-breakpoint
CREATE TYPE "public"."link_initiator" AS ENUM('counsellor', 'student');--> statement-breakpoint
CREATE TYPE "public"."link_status" AS ENUM('pending', 'active', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."module" AS ENUM('m1', 'm2', 'bio', 'chem', 'phys');--> statement-breakpoint
CREATE TYPE "public"."outcome_classification" AS ENUM('correct_fast', 'correct_slow', 'wrong_fast', 'wrong_slow', 'wrong_strategic_abandon', 'unanswered', 'na');--> statement-breakpoint
CREATE TYPE "public"."outcome" AS ENUM('correct', 'incorrect', 'skipped', 'flagged_unanswered', 'time_expired');--> statement-breakpoint
CREATE TYPE "public"."outcome_visibility" AS ENUM('public', 'internal_only');--> statement-breakpoint
CREATE TYPE "public"."overlap" AS ENUM('full', 'partial', 'none', 'na');--> statement-breakpoint
CREATE TYPE "public"."readiness_confidence" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."reusability_rating" AS ENUM('high', 'medium', 'low', 'use_as_is', 'adapt_timing', 'rewrite_numerics', 'concept_only');--> statement-breakpoint
CREATE TYPE "public"."rights_review_status" AS ENUM('pending', 'cleared', 'requires_replacement');--> statement-breakpoint
CREATE TYPE "public"."school_tier" AS ENUM('top', 'mid', 'other');--> statement-breakpoint
CREATE TYPE "public"."session_context" AS ENUM('mock', 'diagnostic', 'pacing_trainer', 'drill');--> statement-breakpoint
CREATE TYPE "public"."session_event_type" AS ENUM('question_viewed', 'answer_selected', 'answer_changed', 'option_eliminated', 'option_eliminated_undone', 'question_flagged', 'question_unflagged', 'navigation_next', 'navigation_previous', 'navigation_jump', 'pause', 'resume', 'submit', 'expire', 'abandon');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('in_progress', 'paused', 'submitted', 'expired', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."set_type" AS ENUM('mock', 'diagnostic', 'practice_set', 'endgame_scenario');--> statement-breakpoint
CREATE TYPE "public"."sitting" AS ENUM('oct_2026', 'jan_2027', 'oct_2027', 'jan_2028');--> statement-breakpoint
CREATE TYPE "public"."source" AS ENUM('esat_specimen', 'esat_sample', 'engaa_section_1', 'nsaa_section_1', 'pat', 'wallick_original');--> statement-breakpoint
CREATE TYPE "public"."task_generator" AS ENUM('system', 'student', 'counsellor');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('pending', 'in_progress', 'completed', 'skipped', 'expired');--> statement-breakpoint
CREATE TYPE "public"."task_type" AS ENUM('practice_set', 'mock', 'diagnostic', 'lesson', 'drill_block', 'review', 'rest');--> statement-breakpoint
CREATE TYPE "public"."university" AS ENUM('cambridge', 'imperial', 'ucl', 'oxford');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('student', 'counsellor', 'admin');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('pending_verification', 'active', 'suspended');--> statement-breakpoint
CREATE TABLE "school" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"country" text NOT NULL,
	"curriculum_types" text[] DEFAULT '{}'::text[] NOT NULL,
	"tier" "school_tier" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "counsellor_profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"school_id" uuid,
	"title" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "counsellor_student_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"counsellor_user_id" uuid NOT NULL,
	"student_user_id" uuid NOT NULL,
	"status" "link_status" DEFAULT 'pending' NOT NULL,
	"initiated_by" "link_initiator" NOT NULL,
	"initiated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "student_profile" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"target_universities" text[] DEFAULT '{}'::text[] NOT NULL,
	"target_course_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"selected_choice_modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"target_sitting" "sitting" NOT NULL,
	"target_modules" text[] DEFAULT '{}'::text[] NOT NULL,
	"parallel_curricula" text[] DEFAULT '{}'::text[] NOT NULL,
	"jee_priority" "jee_priority" DEFAULT 'na' NOT NULL,
	"weekly_hours_available" integer NOT NULL,
	"geography" "geography" NOT NULL,
	"school_id" uuid,
	"current_year" "current_year" NOT NULL,
	"onboarding_completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_hash" text NOT NULL,
	"email_encrypted" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text NOT NULL,
	"role" "user_role" NOT NULL,
	"status" "user_status" DEFAULT 'pending_verification' NOT NULL,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"privacy_policy_accepted_at" timestamp with time zone NOT NULL,
	"data_retention_delete_after" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "course_requirement" (
	"id" text PRIMARY KEY NOT NULL,
	"university" "university" NOT NULL,
	"ucas_course_code" text NOT NULL,
	"course_name" text NOT NULL,
	"required_modules" text[] DEFAULT '{}'::text[] NOT NULL,
	"choice_module_sets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_modules_required" integer NOT NULL,
	"effective_from" "course_effective_year" NOT NULL,
	"effective_to" "course_effective_year",
	"source_url" text NOT NULL,
	"last_verified_at" timestamp with time zone NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "cross_curriculum_mapping" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"esat_topic_id" uuid NOT NULL,
	"external_curriculum" "external_curriculum" NOT NULL,
	"external_topic_name" text NOT NULL,
	"coverage" "cross_coverage" NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "topic" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"level" smallint NOT NULL,
	"module" "module" NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"spec_reference" text,
	"is_examinable" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_item_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_item_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"question_body" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"correct_option_index" integer,
	"explanation_fast" text,
	"explanation_full" text,
	"explanation_traps" text,
	"target_seconds" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"change_summary" text NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_type" "item_type" NOT NULL,
	"module" "module" NOT NULL,
	"primary_topic_id" uuid NOT NULL,
	"secondary_topic_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"difficulty_band" "difficulty_band" DEFAULT 'unrated' NOT NULL,
	"calculator_risk" "calculator_risk" NOT NULL,
	"guess_eliminability" "guess_eliminability" NOT NULL,
	"jee_overlap" "overlap" DEFAULT 'na' NOT NULL,
	"ib_overlap" "overlap" DEFAULT 'na' NOT NULL,
	"a_level_overlap" "overlap" DEFAULT 'na' NOT NULL,
	"course_relevance" text[] DEFAULT '{}'::text[] NOT NULL,
	"source" "source" NOT NULL,
	"source_year" integer,
	"source_paper_ref" text,
	"source_url" text,
	"source_license_status" "license_status" NOT NULL,
	"rights_review_status" "rights_review_status" DEFAULT 'pending' NOT NULL,
	"reusability_rating" "reusability_rating",
	"default_target_seconds" integer NOT NULL,
	"status" "content_item_status" DEFAULT 'draft' NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone,
	"retired_reason" text
);
--> statement-breakpoint
CREATE TABLE "content_set_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_set_id" uuid NOT NULL,
	"content_item_id" uuid NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_set" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"set_type" "set_type" NOT NULL,
	"module" "module",
	"title" text NOT NULL,
	"description" text,
	"total_time_seconds" integer,
	"total_questions" integer NOT NULL,
	"status" "content_set_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"context" "session_context" NOT NULL,
	"content_set_id" uuid,
	"module" "module",
	"state" jsonb NOT NULL,
	"session_status" "session_status" DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"total_time_seconds" integer,
	"raw_score" integer,
	"readiness_estimate_low" double precision,
	"readiness_estimate_high" double precision,
	"readiness_confidence" "readiness_confidence"
);
--> statement-breakpoint
CREATE TABLE "session_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"event_type" "session_event_type" NOT NULL,
	"question_index" integer,
	"content_item_id" uuid,
	"content_item_version_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "action" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"content_item_id" uuid NOT NULL,
	"content_item_version_id" uuid NOT NULL,
	"context" "action_context" NOT NULL,
	"context_session_id" uuid,
	"outcome" "outcome" NOT NULL,
	"outcome_classification" "outcome_classification" NOT NULL,
	"selected_option_index" integer,
	"time_spent_seconds" integer NOT NULL,
	"was_within_target" boolean NOT NULL,
	"answer_confidence" "answer_confidence",
	"was_marked_guess" boolean DEFAULT false NOT NULL,
	"eliminated_option_indices" integer[] DEFAULT '{}'::int[] NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "curriculum_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"task_type" "task_type" NOT NULL,
	"content_filter" jsonb NOT NULL,
	"content_set_id" uuid,
	"prerequisite_task_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"priority_weight" double precision DEFAULT 0.5 NOT NULL,
	"estimated_duration_minutes" integer NOT NULL,
	"scheduled_for" timestamp with time zone,
	"hard_deadline" timestamp with time zone,
	"status" "task_status" DEFAULT 'pending' NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_session_id" uuid,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"generated_by" "task_generator" NOT NULL,
	CONSTRAINT "curriculum_task_priority_range" CHECK ("curriculum_task"."priority_weight" >= 0.0 AND "curriculum_task"."priority_weight" <= 1.0)
);
--> statement-breakpoint
CREATE TABLE "diagnostic_submission" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_hash" text NOT NULL,
	"email_encrypted" text NOT NULL,
	"display_name" text,
	"target_universities" text[],
	"diagnostic_session_id" uuid NOT NULL,
	"result_summary" jsonb NOT NULL,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"privacy_policy_accepted_at" timestamp with time zone NOT NULL,
	"data_retention_delete_after" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid
);
--> statement-breakpoint
CREATE TABLE "cohort_outcome" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_label" text NOT NULL,
	"cohort_definition" text NOT NULL,
	"sample_size" integer NOT NULL,
	"sitting" "sitting" NOT NULL,
	"metric_name" text NOT NULL,
	"metric_value" text NOT NULL,
	"caveat_notes" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"visibility" "outcome_visibility" DEFAULT 'internal_only' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"userId" uuid NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"providerAccountId" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "account_provider_providerAccountId_pk" PRIMARY KEY("provider","providerAccountId")
);
--> statement-breakpoint
CREATE TABLE "auth_session" (
	"sessionToken" text PRIMARY KEY NOT NULL,
	"userId" uuid NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_token" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	CONSTRAINT "verification_token_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
ALTER TABLE "counsellor_profile" ADD CONSTRAINT "counsellor_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counsellor_profile" ADD CONSTRAINT "counsellor_profile_school_id_school_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."school"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counsellor_student_link" ADD CONSTRAINT "counsellor_student_link_counsellor_user_id_user_id_fk" FOREIGN KEY ("counsellor_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counsellor_student_link" ADD CONSTRAINT "counsellor_student_link_student_user_id_user_id_fk" FOREIGN KEY ("student_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profile" ADD CONSTRAINT "student_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profile" ADD CONSTRAINT "student_profile_school_id_school_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."school"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cross_curriculum_mapping" ADD CONSTRAINT "cross_curriculum_mapping_esat_topic_id_topic_id_fk" FOREIGN KEY ("esat_topic_id") REFERENCES "public"."topic"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic" ADD CONSTRAINT "topic_parent_id_topic_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."topic"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_item_version" ADD CONSTRAINT "content_item_version_content_item_id_content_item_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_item_version" ADD CONSTRAINT "content_item_version_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_item" ADD CONSTRAINT "content_item_primary_topic_id_topic_id_fk" FOREIGN KEY ("primary_topic_id") REFERENCES "public"."topic"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_item" ADD CONSTRAINT "content_item_current_version_id_content_item_version_id_fk" FOREIGN KEY ("current_version_id") REFERENCES "public"."content_item_version"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_set_item" ADD CONSTRAINT "content_set_item_content_set_id_content_set_id_fk" FOREIGN KEY ("content_set_id") REFERENCES "public"."content_set"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_set_item" ADD CONSTRAINT "content_set_item_content_item_id_content_item_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_item"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_session" ADD CONSTRAINT "content_session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_session" ADD CONSTRAINT "content_session_content_set_id_content_set_id_fk" FOREIGN KEY ("content_set_id") REFERENCES "public"."content_set"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_event" ADD CONSTRAINT "session_event_session_id_content_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."content_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_event" ADD CONSTRAINT "session_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_event" ADD CONSTRAINT "session_event_content_item_id_content_item_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_event" ADD CONSTRAINT "session_event_content_item_version_id_content_item_version_id_fk" FOREIGN KEY ("content_item_version_id") REFERENCES "public"."content_item_version"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_content_item_id_content_item_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_item"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_content_item_version_id_content_item_version_id_fk" FOREIGN KEY ("content_item_version_id") REFERENCES "public"."content_item_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curriculum_task" ADD CONSTRAINT "curriculum_task_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curriculum_task" ADD CONSTRAINT "curriculum_task_content_set_id_content_set_id_fk" FOREIGN KEY ("content_set_id") REFERENCES "public"."content_set"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curriculum_task" ADD CONSTRAINT "curriculum_task_completed_session_id_content_session_id_fk" FOREIGN KEY ("completed_session_id") REFERENCES "public"."content_session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagnostic_submission" ADD CONSTRAINT "diagnostic_submission_diagnostic_session_id_content_session_id_fk" FOREIGN KEY ("diagnostic_session_id") REFERENCES "public"."content_session"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diagnostic_submission" ADD CONSTRAINT "diagnostic_submission_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_name_idx" ON "school" USING btree ("name");--> statement-breakpoint
CREATE INDEX "school_country_idx" ON "school" USING btree ("country");--> statement-breakpoint
CREATE INDEX "link_counsellor_idx" ON "counsellor_student_link" USING btree ("counsellor_user_id");--> statement-breakpoint
CREATE INDEX "link_student_idx" ON "counsellor_student_link" USING btree ("student_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "link_counsellor_student_uq" ON "counsellor_student_link" USING btree ("counsellor_user_id","student_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_hash_uq" ON "user" USING btree ("email_hash");--> statement-breakpoint
CREATE INDEX "user_role_idx" ON "user" USING btree ("role");--> statement-breakpoint
CREATE INDEX "user_last_active_idx" ON "user" USING btree ("last_active_at");--> statement-breakpoint
CREATE INDEX "course_requirement_university_idx" ON "course_requirement" USING btree ("university");--> statement-breakpoint
CREATE INDEX "course_requirement_ucas_idx" ON "course_requirement" USING btree ("ucas_course_code");--> statement-breakpoint
CREATE INDEX "xc_mapping_topic_idx" ON "cross_curriculum_mapping" USING btree ("esat_topic_id");--> statement-breakpoint
CREATE INDEX "xc_mapping_external_idx" ON "cross_curriculum_mapping" USING btree ("external_curriculum");--> statement-breakpoint
CREATE UNIQUE INDEX "topic_slug_uq" ON "topic" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "topic_parent_idx" ON "topic" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "topic_module_idx" ON "topic" USING btree ("module");--> statement-breakpoint
CREATE INDEX "civ_content_item_idx" ON "content_item_version" USING btree ("content_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "civ_item_version_uq" ON "content_item_version" USING btree ("content_item_id","version_number");--> statement-breakpoint
CREATE INDEX "content_item_module_idx" ON "content_item" USING btree ("module");--> statement-breakpoint
CREATE INDEX "content_item_primary_topic_idx" ON "content_item" USING btree ("primary_topic_id");--> statement-breakpoint
CREATE INDEX "content_item_status_idx" ON "content_item" USING btree ("status");--> statement-breakpoint
CREATE INDEX "content_item_rights_idx" ON "content_item" USING btree ("rights_review_status");--> statement-breakpoint
CREATE INDEX "csi_set_idx" ON "content_set_item" USING btree ("content_set_id");--> statement-breakpoint
CREATE UNIQUE INDEX "csi_set_position_uq" ON "content_set_item" USING btree ("content_set_id","position");--> statement-breakpoint
CREATE INDEX "content_set_type_idx" ON "content_set" USING btree ("set_type");--> statement-breakpoint
CREATE INDEX "content_set_module_idx" ON "content_set" USING btree ("module");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "content_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_context_idx" ON "content_session" USING btree ("context");--> statement-breakpoint
CREATE INDEX "session_status_idx" ON "content_session" USING btree ("session_status");--> statement-breakpoint
CREATE INDEX "session_event_session_idx" ON "session_event" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "session_event_user_idx" ON "session_event" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_event_occurred_idx" ON "session_event" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "action_user_idx" ON "action" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "action_content_item_idx" ON "action" USING btree ("content_item_id");--> statement-breakpoint
CREATE INDEX "action_version_idx" ON "action" USING btree ("content_item_version_id");--> statement-breakpoint
CREATE INDEX "action_session_idx" ON "action" USING btree ("context_session_id");--> statement-breakpoint
CREATE INDEX "action_occurred_idx" ON "action" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "curriculum_task_user_idx" ON "curriculum_task" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "curriculum_task_status_idx" ON "curriculum_task" USING btree ("status");--> statement-breakpoint
CREATE INDEX "curriculum_task_scheduled_idx" ON "curriculum_task" USING btree ("scheduled_for");--> statement-breakpoint
CREATE INDEX "diag_email_hash_idx" ON "diagnostic_submission" USING btree ("email_hash");--> statement-breakpoint
CREATE INDEX "diag_user_idx" ON "diagnostic_submission" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "cohort_outcome_sitting_idx" ON "cohort_outcome" USING btree ("sitting");--> statement-breakpoint
CREATE INDEX "cohort_outcome_visibility_idx" ON "cohort_outcome" USING btree ("visibility");