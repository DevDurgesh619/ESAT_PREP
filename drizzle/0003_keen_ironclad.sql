ALTER TYPE "public"."session_event_type" ADD VALUE 'mock_pool_substitution';--> statement-breakpoint
ALTER TABLE "content_item" ADD COLUMN "diagnostic_anchor" boolean DEFAULT false NOT NULL;