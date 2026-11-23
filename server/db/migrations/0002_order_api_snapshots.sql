ALTER TABLE "order_items" ALTER COLUMN "customization" SET DEFAULT '{"extras":[],"comment":""}'::jsonb;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "supplement_to_confirm" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment" jsonb;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "consent" boolean DEFAULT false NOT NULL;