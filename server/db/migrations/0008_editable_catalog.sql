CREATE TABLE "catalog_changes" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"fingerprint" text NOT NULL,
	"actor" text NOT NULL,
	"entity" text NOT NULL,
	"revision" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_extras" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"detail" text NOT NULL,
	"price_cents" integer,
	"product_id" text,
	"compatible_products" jsonb NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "catalog_extra_price" CHECK ("catalog_extras"."price_cents" IS NULL OR ("catalog_extras"."price_cents" >= 0 AND "catalog_extras"."price_cents" <= 1000000))
);
--> statement-breakpoint
CREATE TABLE "catalog_images" (
	"digest" text PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_products" (
	"id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_state" (
	"id" integer PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_state_singleton" CHECK ("catalog_state"."id" = 1 AND "catalog_state"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "catalog_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" text NOT NULL,
	"option" text NOT NULL,
	"people" integer DEFAULT 0 NOT NULL,
	"price_cents" integer NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	CONSTRAINT "catalog_variant_values" CHECK ("catalog_variants"."price_cents" >= 0 AND "catalog_variants"."price_cents" <= 1000000 AND "catalog_variants"."people" >= 0 AND "catalog_variants"."people" <= 50)
);
--> statement-breakpoint
ALTER TABLE "catalog_extras" ADD CONSTRAINT "catalog_extras_product_id_catalog_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_variants" ADD CONSTRAINT "catalog_variants_product_id_catalog_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_variant_option_idx" ON "catalog_variants" USING btree ("product_id","option","people");