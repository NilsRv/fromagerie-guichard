import { appEnvironment, databaseURL } from "../config/environment.ts";
import { assertDatabaseEnvironment } from "./environment.ts";
import { randomUUID } from "node:crypto";
import { createDatabase } from "./client.ts";
import { vouchers, voucherEntries, promotions } from "./schema.ts";
import { voucherCodeHash } from "../storage/postgres.ts";

if (appEnvironment() !== "demo" && appEnvironment() !== "test")
  throw new Error(
    "L’initialisation des bons de démo nécessite APP_ENV=demo ou test.",
  );
const connection = createDatabase(databaseURL());
try {
  await assertDatabaseEnvironment(connection.db, appEnvironment());
  await connection.db.transaction(async (tx) => {
    for (const [code, kind, value] of [
      ["GUICHARD10", "percent", 10],
      ["BIENVENUE5", "fixed", 500],
    ] as const) {
      await tx
        .insert(promotions)
        .values({
          id: randomUUID(),
          code,
          codeHash: voucherCodeHash(code),
          label: kind === "percent" ? "Réduction de 10 %" : "Réduction de 5 €",
          kind,
          value,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 365 * 86400000),
        })
        .onConflictDoNothing({ target: promotions.codeHash });
    }
    for (const [code, cents] of [
      ["BON50", 5000],
      ["BON100", 10000],
    ] as const) {
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt);
      expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + 1);
      const [voucher] = await tx
        .insert(vouchers)
        .values({
          id: randomUUID(),
          codeHash: voucherCodeHash(code),
          initialCents: cents,
          availableCents: cents,
          issuedAt,
          expiresAt,
        })
        .onConflictDoNothing({ target: vouchers.codeHash })
        .returning();
      if (voucher)
        await tx.insert(voucherEntries).values({
          voucherId: voucher.id,
          kind: "issued",
          amountCents: cents,
          operationKey: `demo/${voucher.id}/issued`,
        });
    }
  });
  console.log(
    "Bons et promotions de démonstration initialisés ; les soldes existants sont conservés.",
  );
} finally {
  await connection.close();
}
