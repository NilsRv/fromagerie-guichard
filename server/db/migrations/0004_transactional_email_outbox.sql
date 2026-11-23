CREATE TYPE "public"."email_state" AS ENUM('queued', 'processing', 'submitted', 'failed', 'unknown', 'skipped');--> statement-breakpoint
CREATE TABLE "email_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"operation_key" text NOT NULL,
	"event" text NOT NULL,
	"recipient" text,
	"simulation" boolean NOT NULL,
	"content" jsonb NOT NULL,
	"state" "email_state" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_token" uuid,
	"lease_until" timestamp with time zone,
	"provider_key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"request" jsonb,
	"first_attempt_at" timestamp with time zone,
	"provider_message_id" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_deliveries_operation_key_unique" UNIQUE("operation_key"),
	CONSTRAINT "email_deliveries_attempts" CHECK ("email_deliveries"."attempts" >= 0),
	CONSTRAINT "email_deliveries_event" CHECK ("email_deliveries"."event" IN ('accepted_customer', 'accepted_shop', 'ready', 'cancelled')),
	CONSTRAINT "email_deliveries_lease" CHECK (("email_deliveries"."state" = 'processing') = ("email_deliveries"."lease_token" IS NOT NULL AND "email_deliveries"."lease_until" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_deliveries_pending_idx" ON "email_deliveries" USING btree ("state","available_at");--> statement-breakpoint
CREATE INDEX "email_deliveries_order_idx" ON "email_deliveries" USING btree ("order_id");