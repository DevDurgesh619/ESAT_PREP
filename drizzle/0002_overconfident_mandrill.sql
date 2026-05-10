CREATE TYPE "public"."content_item_audit_action" AS ENUM('status_flip', 'rights_status_flip', 'qa_passed', 'other');--> statement-breakpoint
CREATE TABLE "content_item_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"content_item_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"action_type" "content_item_audit_action" NOT NULL,
	"from_value" text,
	"to_value" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notes" text
);
--> statement-breakpoint
ALTER TABLE "content_item" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "content_item_audit" ADD CONSTRAINT "content_item_audit_content_item_id_content_item_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."content_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_item_audit" ADD CONSTRAINT "content_item_audit_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_item_audit_item_idx" ON "content_item_audit" USING btree ("content_item_id");--> statement-breakpoint
CREATE INDEX "content_item_audit_actor_idx" ON "content_item_audit" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "content_item_audit_occurred_idx" ON "content_item_audit" USING btree ("occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "content_item_external_id_uq" ON "content_item" USING btree ("external_id");