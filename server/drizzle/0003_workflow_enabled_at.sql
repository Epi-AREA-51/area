ALTER TABLE "workflows" ADD COLUMN "enabled_at" timestamp with time zone;--> statement-breakpoint
-- Workflows enabled before this column existed look for events from their last change.
UPDATE "workflows" SET "enabled_at" = "updated_at" WHERE "enabled";
