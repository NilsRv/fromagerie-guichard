import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../server/db/client.ts";
import {
  orders,
  vouchers,
  voucherEntries,
  orderItems,
} from "../server/db/schema.ts";
import { voucherCodeHash } from "../server/storage/postgres.ts";
import { createPostgresStore } from "../server/storage/postgres.ts";
import { loginShop } from "./helpers/auth.mjs";
import { startTestServer } from "./helpers/server.mjs";
import { demoCheckout } from "./fixtures/checkout.js";

test("API PostgreSQL : concurrence multi-instance, reprise, rollback et créneaux", async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    "TEST_DATABASE_URL doit désigner une base jetable.",
  );
  const connection = createDatabase(process.env.TEST_DATABASE_URL);
  const { db } = connection;
  let first, second;
  const token = randomUUID();
  const headers = { "Content-Type": "application/json" };
  let auth;
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    first = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
      adminToken: token,
      authSecret: token,
    });
    second = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
      adminToken: token,
      authSecret: token,
    });
    auth = { ...headers, ...(await loginShop(first.base, db)).headers() };
    const availability = await (
      await fetch(first.base + "/api/pickup/availability")
    ).json();
    const day = availability[0];
    assert.ok(day?.slots.length);
    const payload = () => ({
      ...demoCheckout,
      requestId: randomUUID(),
      name: "Client Test",
      email: "client@example.test",
      phone: "0600000000",
      date: day.date,
      slot: day.slots[0],
      note: "",
      consent: true,
      items: [
        {
          id: "plateau",
          option: "4/5 personnes",
          quantity: 1,
          customization: {
            occasion: "fin-de-repas",
            extras: [],
            comment: "sans bleu",
          },
        },
      ],
    });
    const post = (server, body) =>
      fetch(server.base + "/api/orders", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
    // A new database never grants the known demo vouchers automatically.
    const quote = await fetch(first.base + "/api/discounts/quote", {
      method: "POST",
      headers,
      body: JSON.stringify({ code: "BON50", items: payload().items }),
    });
    assert.equal(quote.status, 400);
    const request = payload();
    const responses = await Promise.all([
      post(first, request),
      post(second, request),
    ]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201]);
    const results = await Promise.all(responses.map((r) => r.json()));
    assert.equal(results[0].reference, results[1].reference);
    assert.equal(results[0].status, "Confirmée");
    assert.equal(
      (await post(first, { ...request, note: "modifié" })).status,
      409,
    );
    // Client totals/card fields are discarded, including on a retry.
    assert.equal(
      (
        await post(second, {
          ...request,
          payment: {
            ...request.payment,
            number: "4242424242424242",
            amount: 1,
          },
        })
      ).status,
      200,
    );
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.requestId, request.requestId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].totalCents, 3500);
    assert.equal(JSON.stringify(rows[0]).includes("424242"), false);
    assert.equal(
      (
        await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, rows[0].id))
      ).length,
      1,
    );
    assert.equal((await readdir(first.dir)).includes("orders"), false);

    const code = `TEST-${randomUUID().slice(0, 24)}`.toUpperCase();
    const [voucher] = await db
      .insert(vouchers)
      .values({
        codeHash: voucherCodeHash(code),
        initialCents: 5000,
        availableCents: 5000,
        expiresAt: new Date(Date.now() + 86400000),
      })
      .returning();
    await db.insert(voucherEntries).values({
      voucherId: voucher.id,
      kind: "issued",
      amountCents: 5000,
      operationKey: randomUUID(),
    });
    const a = { ...payload(), discountCode: code };
    const b = { ...payload(), discountCode: code };
    const paid = await Promise.all([post(first, a), post(second, b)]);
    assert.deepEqual(
      paid.map((r) => r.status),
      [201, 201],
    );
    const payments = await Promise.all(paid.map((r) => r.json()));
    assert.deepEqual(
      payments.map((r) => r.payment.creditApplied).sort((a, b) => a - b),
      [15, 35],
    );
    assert.equal((await post(first, a)).status, 200);
    const [balance] = await db
      .select()
      .from(vouchers)
      .where(eq(vouchers.id, voucher.id));
    assert.equal(balance.availableCents, 0);
    assert.equal(balance.reservedCents, 0);
    assert.equal(
      (
        await db
          .select()
          .from(voucherEntries)
          .where(eq(voucherEntries.voucherId, voucher.id))
      ).length,
      5,
    );

    // Force a failure after the order insert: no orphan order or lines may survive.
    await db.execute(sql`CREATE FUNCTION qa_reject_order_item() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF EXISTS (SELECT 1 FROM orders WHERE id = NEW.order_id AND note = 'qa-rollback') THEN RAISE EXCEPTION 'QA rollback'; END IF;
      RETURN NEW; END; $$`);
    await db.execute(
      sql`CREATE TRIGGER qa_reject_item BEFORE INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION qa_reject_order_item()`,
    );
    const failed = { ...payload(), note: "qa-rollback" };
    try {
      assert.equal((await post(first, failed)).status, 500);
      assert.equal(
        (
          await db
            .select()
            .from(orders)
            .where(eq(orders.requestId, failed.requestId))
        ).length,
        0,
      );
    } finally {
      await db.execute(sql`DROP TRIGGER qa_reject_item ON order_items`);
      await db.execute(sql`DROP FUNCTION qa_reject_order_item()`);
    }
    assert.equal((await post(first, failed)).status, 201);

    // A failure during consumption also rolls back the reservation, balance and order.
    const rollbackCode = `TEST-${randomUUID().slice(0, 24)}`.toUpperCase();
    const [rollbackVoucher] = await db
      .insert(vouchers)
      .values({
        codeHash: voucherCodeHash(rollbackCode),
        initialCents: 5000,
        availableCents: 5000,
        expiresAt: new Date(Date.now() + 86400000),
      })
      .returning();
    await db.execute(sql`CREATE FUNCTION qa_reject_consumption() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.kind = 'consumed' AND EXISTS (SELECT 1 FROM orders WHERE id = NEW.order_id AND note = 'qa-voucher-rollback') THEN RAISE EXCEPTION 'QA voucher rollback'; END IF;
      RETURN NEW; END; $$`);
    await db.execute(
      sql`CREATE TRIGGER qa_reject_consumption BEFORE INSERT ON voucher_entries FOR EACH ROW EXECUTE FUNCTION qa_reject_consumption()`,
    );
    const failedVoucher = {
      ...payload(),
      note: "qa-voucher-rollback",
      discountCode: rollbackCode,
    };
    try {
      assert.equal((await post(second, failedVoucher)).status, 500);
      assert.equal(
        (
          await db
            .select()
            .from(orders)
            .where(eq(orders.requestId, failedVoucher.requestId))
        ).length,
        0,
      );
      const [unchanged] = await db
        .select()
        .from(vouchers)
        .where(eq(vouchers.id, rollbackVoucher.id));
      assert.equal(unchanged.availableCents, 5000);
      assert.equal(unchanged.reservedCents, 0);
      assert.equal(
        (
          await db
            .select()
            .from(voucherEntries)
            .where(eq(voucherEntries.voucherId, rollbackVoucher.id))
        ).length,
        0,
      );
    } finally {
      await db.execute(
        sql`DROP TRIGGER qa_reject_consumption ON voucher_entries`,
      );
      await db.execute(sql`DROP FUNCTION qa_reject_consumption()`);
    }
    assert.equal((await post(second, failedVoucher)).status, 201);

    const closure = {
      date: day.date,
      period: day.slots[0] === "Matin" ? "morning" : "afternoon",
      closed: true,
      reason: "Test",
    };
    assert.equal(
      (
        await fetch(first.base + "/api/admin/pickup/closures", {
          method: "PUT",
          headers,
          body: JSON.stringify(closure),
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(first.base + "/api/admin/pickup/closures", {
          method: "PUT",
          headers: auth,
          body: JSON.stringify(closure),
        })
      ).status,
      200,
    );
    const updated = await (
      await fetch(second.base + "/api/pickup/availability")
    ).json();
    assert.equal(
      updated.some(
        (d) => d.date === day.date && d.slots.includes(day.slots[0]),
      ),
      false,
    );
    assert.equal((await post(second, payload())).status, 409);
    assert.equal((await post(second, request)).status, 200);
    assert.equal(
      (
        await fetch(second.base + "/api/admin/pickup/closures", {
          method: "PUT",
          headers: auth,
          body: JSON.stringify({ ...closure, closed: false }),
        })
      ).status,
      200,
    );
    assert.equal((await post(second, payload())).status, 201);
    const patch = (status) =>
      fetch(first.base + `/api/admin/orders/${request.requestId}`, {
        method: "PATCH",
        headers: auth,
        body: JSON.stringify({ status }),
      });
    assert.equal((await patch("Prête")).status, 200);
    assert.equal((await patch("Retirée")).status, 200);
    assert.equal((await patch("Confirmée")).status, 409);
    await first.close();
    first = undefined;
    const reopened = await createPostgresStore(process.env.TEST_DATABASE_URL);
    try {
      const list = await reopened.list();
      assert.equal(
        list.find((o) => o.requestId === request.requestId)?.status,
        "Retirée",
      );
    } finally {
      await reopened.close();
    }
  } finally {
    await first?.close();
    await second?.close();
    await connection.close();
  }
});
