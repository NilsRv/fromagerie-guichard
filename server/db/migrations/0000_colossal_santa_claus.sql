CREATE TYPE "public"."order_state" AS ENUM('awaiting_payment', 'accepted', 'preparing', 'ready', 'collected', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."voucher_entry_kind" AS ENUM('issued', 'reserved', 'released', 'consumed', 'restored');--> statement-breakpoint
CREATE TYPE "public"."voucher_state" AS ENUM('active', 'blocked', 'expired');--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"product_id" text NOT NULL,
	"name" text NOT NULL,
	"option" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"customization" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "order_items_values" CHECK ("order_items"."position" >= 0 AND "order_items"."quantity" > 0 AND "order_items"."unit_price_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"request_fingerprint" text NOT NULL,
	"reference" text NOT NULL,
	"state" "order_state" DEFAULT 'awaiting_payment' NOT NULL,
	"customer_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"billing_address" jsonb,
	"pickup_date" date NOT NULL,
	"pickup_period" text NOT NULL,
	"pickup_starts_at" timestamp with time zone NOT NULL,
	"pickup_ends_at" timestamp with time zone NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"discount_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer NOT NULL,
	"terms_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "orders_reference_unique" UNIQUE("reference"),
	CONSTRAINT "orders_amounts" CHECK ("orders"."subtotal_cents" >= 0 AND "orders"."discount_cents" >= 0 AND "orders"."discount_cents" <= "orders"."subtotal_cents" AND "orders"."total_cents" = "orders"."subtotal_cents" - "orders"."discount_cents"),
	CONSTRAINT "orders_currency" CHECK ("orders"."currency" = 'EUR'),
	CONSTRAINT "orders_pickup_period" CHECK ("orders"."pickup_period" IN ('morning', 'afternoon')),
	CONSTRAINT "orders_pickup_times" CHECK ("orders"."pickup_ends_at" > "orders"."pickup_starts_at")
);
--> statement-breakpoint
CREATE TABLE "pickup_closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"period" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pickup_closures_period" CHECK ("pickup_closures"."period" IN ('morning', 'afternoon'))
);
--> statement-breakpoint
CREATE TABLE "voucher_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voucher_id" uuid NOT NULL,
	"order_id" uuid,
	"operation_key" text NOT NULL,
	"kind" "voucher_entry_kind" NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voucher_entries_operation_key_unique" UNIQUE("operation_key"),
	CONSTRAINT "voucher_entries_amount" CHECK ("voucher_entries"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"initial_cents" integer NOT NULL,
	"available_cents" integer NOT NULL,
	"reserved_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"state" "voucher_state" DEFAULT 'active' NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "vouchers_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "vouchers_amounts" CHECK ("vouchers"."initial_cents" > 0 AND "vouchers"."available_cents" >= 0 AND "vouchers"."reserved_cents" >= 0 AND "vouchers"."available_cents" + "vouchers"."reserved_cents" <= "vouchers"."initial_cents"),
	CONSTRAINT "vouchers_currency" CHECK ("vouchers"."currency" = 'EUR'),
	CONSTRAINT "vouchers_expiration" CHECK ("vouchers"."expires_at" > "vouchers"."issued_at")
);
--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voucher_entries" ADD CONSTRAINT "voucher_entries_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voucher_entries" ADD CONSTRAINT "voucher_entries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "order_items_position_idx" ON "order_items" USING btree ("order_id","position");--> statement-breakpoint
CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "orders_pickup_idx" ON "orders" USING btree ("pickup_date","pickup_period");--> statement-breakpoint
CREATE UNIQUE INDEX "pickup_closures_date_period_idx" ON "pickup_closures" USING btree ("date","period");--> statement-breakpoint
CREATE INDEX "voucher_entries_voucher_idx" ON "voucher_entries" USING btree ("voucher_id");