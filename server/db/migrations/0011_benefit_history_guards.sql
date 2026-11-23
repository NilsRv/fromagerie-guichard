-- Usage counters and administrative audit trails cannot be rewritten.
CREATE FUNCTION prevent_benefit_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Benefit history is immutable';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER promotion_uses_immutable BEFORE UPDATE OR DELETE ON promotion_uses
FOR EACH ROW EXECUTE FUNCTION prevent_benefit_history_mutation();
--> statement-breakpoint
CREATE TRIGGER benefit_changes_immutable BEFORE UPDATE OR DELETE ON benefit_changes
FOR EACH ROW EXECUTE FUNCTION prevent_benefit_history_mutation();
--> statement-breakpoint
CREATE FUNCTION prevent_promotion_code_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code IS DISTINCT FROM OLD.code OR NEW.code_hash IS DISTINCT FROM OLD.code_hash THEN
    RAISE EXCEPTION 'Promotion codes are immutable';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER promotions_immutable_code BEFORE UPDATE ON promotions
FOR EACH ROW EXECUTE FUNCTION prevent_promotion_code_change();
