-- Codes are bearer secrets. Original voucher references are retained by the ledger.
-- Preserve only a non-redeemable suffix in existing payment snapshots.
UPDATE orders
SET payment = jsonb_set(payment, '{code}', to_jsonb('•••• ' || right(payment->>'code', 4)))
WHERE payment->>'kind' = 'voucher'
  AND payment->>'code' IS NOT NULL
  AND payment->>'code' NOT LIKE '•••• %';
