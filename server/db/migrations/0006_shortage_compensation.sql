CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"shortage_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"shortage_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"card_cents" integer NOT NULL,
	"voucher_cents" integer NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_shortage_id_unique" UNIQUE("shortage_id"),
	CONSTRAINT "refunds_amounts" CHECK ("refunds"."amount_cents" > 0 AND "refunds"."card_cents" >= 0 AND "refunds"."voucher_cents" >= 0 AND "refunds"."card_cents" + "refunds"."voucher_cents" = "refunds"."amount_cents")
);
--> statement-breakpoint
CREATE TABLE "shortage_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"items" jsonb NOT NULL,
	"amount_cents" integer NOT NULL,
	"reason" text NOT NULL,
	"state" text DEFAULT 'awaiting_choice' NOT NULL,
	"choice" text,
	"simulation" boolean NOT NULL,
	"token_hash" text NOT NULL,
	"token_version" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone,
	"voucher_id" uuid,
	"card_cents" integer DEFAULT 0 NOT NULL,
	"restored_cents" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shortage_cases_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "shortage_cases_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "shortage_cases_amounts" CHECK ("shortage_cases"."amount_cents" > 0 AND "shortage_cases"."card_cents" >= 0 AND "shortage_cases"."restored_cents" >= 0 AND "shortage_cases"."card_cents" + "shortage_cases"."restored_cents" <= "shortage_cases"."amount_cents"),
	CONSTRAINT "shortage_cases_state" CHECK ("shortage_cases"."state" IN ('awaiting_choice','resolved','needs_review','refund_pending')),
	CONSTRAINT "shortage_cases_choice" CHECK ("shortage_cases"."choice" IS NULL OR "shortage_cases"."choice" IN ('voucher','refund'))
);
--> statement-breakpoint
ALTER TABLE "email_deliveries" DROP CONSTRAINT "email_deliveries_event";--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "sealed_content" text;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "sealed_request" text;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_shortage_id_shortage_cases_id_fk" FOREIGN KEY ("shortage_id") REFERENCES "public"."shortage_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_shortage_id_shortage_cases_id_fk" FOREIGN KEY ("shortage_id") REFERENCES "public"."shortage_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shortage_cases" ADD CONSTRAINT "shortage_cases_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shortage_cases" ADD CONSTRAINT "shortage_cases_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shortage_cases_order_idx" ON "shortage_cases" USING btree ("order_id");--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_event" CHECK ("email_deliveries"."event" IN ('accepted_customer', 'accepted_shop', 'ready', 'cancelled', 'shortage_choice', 'shortage_voucher', 'shortage_refund'));