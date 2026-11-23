CREATE TABLE "application_environment" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"environment" text NOT NULL,
	"bound_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_environment_singleton" CHECK ("application_environment"."id" = 1),
	CONSTRAINT "application_environment_mode" CHECK ("application_environment"."environment" IN ('development', 'demo', 'production', 'test'))
);

--> statement-breakpoint
-- Changing environment requires a new database, never relabeling live data.
CREATE FUNCTION prevent_application_environment_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Database environment cannot be changed';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER application_environment_immutable
BEFORE UPDATE OR DELETE ON application_environment
FOR EACH ROW EXECUTE FUNCTION prevent_application_environment_mutation();
