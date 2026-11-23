import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import {
  orders,
  orderItems,
  vouchers,
  voucherEntries,
} from "../server/db/schema.ts";
import { applyVoucherOperation } from "../server/db/vouchers.ts";

// Must point to a disposable database. No DROP/TRUNCATE or existing-data mutation.
const url = process.env.TEST_DATABASE_URL;
test(
  "PostgreSQL : migrations, contraintes et concurrence des bons",
  {},
  async () => {
    assert.ok(url, "TEST_DATABASE_URL doit désigner une base jetable.");
    const connection = createDatabase(url);
    const db = connection.db;
    try {
      const migrationsFolder = fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      );
      await migrate(db, { migrationsFolder });
      await migrate(db, { migrationsFolder });
      const createOrder = async () =>
        (
          await db
            .insert(orders)
            .values({
              requestId: randomUUID(),
              requestFingerprint: "test",
              reference: `TEST-${randomUUID()}`,
              customerName: "Test",
              email: "test@example.com",
              phone: "0600000000",
              pickupDate: "2026-12-01",
              pickupPeriod: "morning",
              pickupStartsAt: new Date("2026-12-01T08:00:00Z"),
              pickupEndsAt: new Date("2026-12-01T12:00:00Z"),
              subtotalCents: 3500,
              totalCents: 3500,
              termsVersion: "test",
              consent: true,
              billingAddress: {
                name: "Test",
                address: "Test",
                line2: "",
                postalCode: "94230",
                city: "Cachan",
                country: "France",
              },
              payment: {
                method: "card",
                mode: "simulation",
                status: "Simulé",
                amount: 35,
                currency: "EUR",
                subtotal: 35,
                discount: 0,
                creditApplied: 0,
                total: 35,
              },
            })
            .returning()
        )[0];
      const a = await createOrder();
      const b = await createOrder();
      await assert.rejects(
        db.insert(orders).values({
          ...a,
          id: randomUUID(),
          reference: `TEST-${randomUUID()}`,
        }),
      );
      await assert.rejects(
        db.update(orders).set({ totalCents: -1 }).where(eq(orders.id, a.id)),
      );
      await assert.rejects(
        db.insert(orderItems).values({
          orderId: a.id,
          position: 0,
          productId: "test",
          name: "test",
          option: "test",
          quantity: 0,
          unitPriceCents: 100,
        }),
      );
      const [voucher] = await db
        .insert(vouchers)
        .values({
          codeHash: randomUUID(),
          initialCents: 5000,
          availableCents: 5000,
          expiresAt: new Date(Date.now() + 86400000),
        })
        .returning();
      const operation = (order, amountCents, kind = "reserved") => ({
        voucherId: voucher.id,
        orderId: order.id,
        amountCents,
        kind,
        operationKey: randomUUID(),
      });
      const first = operation(a, 3500);
      const second = operation(b, 3500);
      const attempts = await Promise.allSettled([
        applyVoucherOperation(db, first),
        applyVoucherOperation(db, second),
      ]);
      assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
      const winner = attempts[0].status === "fulfilled" ? first : second;
      const loserOrder = winner === first ? b : a;
      const entry = await applyVoucherOperation(db, winner);
      assert.equal(entry.operationKey, winner.operationKey);
      await assert.rejects(
        db
          .update(voucherEntries)
          .set({ amountCents: 1 })
          .where(eq(voucherEntries.id, entry.id)),
      );
      await assert.rejects(
        db.delete(voucherEntries).where(eq(voucherEntries.id, entry.id)),
      );
      await assert.rejects(
        applyVoucherOperation(db, { ...winner, amountCents: 1 }),
      );
      await assert.rejects(
        applyVoucherOperation(db, operation(loserOrder, 100, "consumed")),
      );
      await applyVoucherOperation(db, {
        ...winner,
        kind: "consumed",
        operationKey: randomUUID(),
      });
      await applyVoucherOperation(db, {
        ...winner,
        kind: "restored",
        operationKey: randomUUID(),
      });
      await assert.rejects(
        applyVoucherOperation(db, {
          ...winner,
          kind: "restored",
          operationKey: randomUUID(),
        }),
      );
      const [balance] = await db
        .select()
        .from(vouchers)
        .where(eq(vouchers.id, voucher.id));
      assert.equal(balance.availableCents, 5000);
      assert.equal(balance.reservedCents, 0);
      await assert.rejects(
        db
          .update(vouchers)
          .set({ availableCents: -1 })
          .where(eq(vouchers.id, voucher.id)),
      );
      await assert.rejects(
        db.delete(orders).where(eq(orders.id, winner.orderId)),
      );
    } finally {
      await connection.close();
    }
  },
);
