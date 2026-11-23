-- Correct a movement with a compensating entry, never by changing history.
CREATE FUNCTION prevent_voucher_entry_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Voucher ledger entries are immutable';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER voucher_entries_immutable
BEFORE UPDATE OR DELETE ON voucher_entries
FOR EACH ROW EXECUTE FUNCTION prevent_voucher_entry_mutation();
