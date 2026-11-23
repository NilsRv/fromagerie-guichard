import { and, eq, sql } from "drizzle-orm";
import type { createDatabase } from "./client.ts";
import { voucherEntries, vouchers } from "./schema.ts";

type Database = ReturnType<typeof createDatabase>["db"];
export type VoucherTransaction = Parameters<
  Parameters<Database["transaction"]>[0]
>[0];
type Operation = {
  voucherId: string;
  orderId: string;
  operationKey: string;
  amountCents: number;
  kind: "reserved" | "released" | "consumed" | "restored";
};

// All balance changes and their ledger entry commit or roll back together.
// A caller must derive amounts and operation keys from trusted server state.
export async function applyVoucherOperation(
  db: Database,
  operation: Operation,
) {
  return db.transaction((tx) =>
    applyVoucherOperationInTransaction(tx, operation),
  );
}

export async function applyVoucherOperationInTransaction(
  tx: VoucherTransaction,
  operation: Operation,
) {
  if (
    !Number.isSafeInteger(operation.amountCents) ||
    operation.amountCents <= 0
  )
    throw new Error("Montant du mouvement invalide.");
  if (!operation.operationKey.trim())
    throw new Error("Clé du mouvement requise.");
  // Serialize identical keys even when callers accidentally target different vouchers.
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${operation.operationKey}, 0))`,
  );
  const [previous] = await tx
    .select()
    .from(voucherEntries)
    .where(eq(voucherEntries.operationKey, operation.operationKey));
  if (previous) {
    if (
      previous.voucherId !== operation.voucherId ||
      previous.orderId !== operation.orderId ||
      previous.kind !== operation.kind ||
      previous.amountCents !== operation.amountCents
    )
      throw new Error("Cette clé correspond à un autre mouvement.");
    return previous;
  }
  const [voucher] = await tx
    .select()
    .from(vouchers)
    .where(eq(vouchers.id, operation.voucherId))
    .for("update");
  if (!voucher) throw new Error("Bon introuvable.");

  // A release/consumption cannot spend another order's reservation.
  const entries = await tx
    .select()
    .from(voucherEntries)
    .where(
      and(
        eq(voucherEntries.voucherId, operation.voucherId),
        eq(voucherEntries.orderId, operation.orderId),
      ),
    );
  let reserved = 0;
  let consumed = 0;
  for (const entry of entries) {
    if (entry.kind === "reserved") reserved += entry.amountCents;
    if (entry.kind === "released" || entry.kind === "consumed")
      reserved -= entry.amountCents;
    if (entry.kind === "consumed") consumed += entry.amountCents;
    if (entry.kind === "restored") consumed -= entry.amountCents;
  }
  let availableCents = voucher.availableCents;
  let reservedCents = voucher.reservedCents;
  const amount = operation.amountCents;
  switch (operation.kind) {
    case "reserved": {
      const [{ expired }] = await tx
        .select({ expired: sql<boolean>`${vouchers.expiresAt} <= now()` })
        .from(vouchers)
        .where(eq(vouchers.id, voucher.id));
      if (voucher.state !== "active" || expired)
        throw new Error("Ce bon n’est pas disponible.");
      if (availableCents < amount) throw new Error("Solde du bon insuffisant.");
      availableCents -= amount;
      reservedCents += amount;
      break;
    }
    case "released":
    case "consumed":
      if (reserved < amount)
        throw new Error("Réservation insuffisante pour cette commande.");
      reservedCents -= amount;
      if (operation.kind === "released") availableCents += amount;
      break;
    case "restored":
      if (consumed < amount)
        throw new Error("Restitution supérieure au crédit consommé.");
      availableCents += amount;
      break;
  }
  await tx
    .update(vouchers)
    .set({ availableCents, reservedCents })
    .where(eq(vouchers.id, voucher.id));
  const [entry] = await tx.insert(voucherEntries).values(operation).returning();
  return entry;
}
