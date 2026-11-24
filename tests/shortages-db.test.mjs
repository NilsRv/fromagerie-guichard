import { voucherCodeHash } from "../server/benefits/codes.ts";
import { createBenefitsService } from "../server/benefits/service.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers/database.mjs";
import { eq, sql } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { createPostgresStore } from "../server/storage/postgres.ts";
import { createShortageService } from "../server/shortages/service.ts";
import { createEmailQueue } from "../server/email/queue.ts";
import {
  orders,
  orderItems,
  shortageCases,
  refunds,
  vouchers,
  voucherEntries,
  emailDeliveries,
  auditLog,
} from "../server/db/schema.ts";
import { pickupDays } from "../shared/domain/pickup.ts";
import { demoCheckout } from "./fixtures/checkout.js";

test("Manques PostgreSQL : concurrence, choix unique, crédit réutilisable, financement mixte et confidentialité", async () => {
  assert.ok(process.env.TEST_DATABASE_URL, "Base jetable dédiée requise.");
  process.env.PRIVATE_DATA_SECRET = "test-shortage-secret-".repeat(3);
  process.env.BETTER_AUTH_URL = "https://boutique.example";
  const connection = createDatabase(process.env.TEST_DATABASE_URL),
    { db } = connection;
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    const store = await createPostgresStore(
      process.env.TEST_DATABASE_URL,
      connection,
    );
    const service = createShortageService(db),
      day = pickupDays()[0];
    const body = () => ({
      ...demoCheckout,
      requestId: randomUUID(),
      name: "Client test",
      email: "client@example.test",
      phone: "0600000000",
      date: day.date,
      slot: day.slots[0],
      consent: true,
      note: "",
      items: [{ id: "plateau", option: "4/5 personnes", quantity: 2 }],
    });
    const create = async (input) => {
      await store.submit(input, new Date(), () => {});
      return (
        await db
          .select()
          .from(orders)
          .where(eq(orders.requestId, input.requestId))
      )[0];
    };
    await createBenefitsService(db).mutate(
      "promotion",
      {
        requestId: randomUUID(),
        code: "GUICHARD10",
        label: "Réduction de 10 %",
        kind: "percent",
        value: 10,
        minimum: 0,
        startsAt: new Date(Date.now() - 60000).toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        maxUses: null,
        enabled: true,
      },
      "test",
    );
    const input = body();
    const order = await create({ ...input, discountCode: "GUICHARD10" });
    const report = {
      requestId: randomUUID(),
      items: [{ position: 0, quantity: 1 }],
      reason: "Produit indisponible",
    };
    const [a, b] = await Promise.all([
      service.report(input.requestId, report, "staff"),
      service.report(input.requestId, report, "staff"),
    ]);
    assert.equal(a.id, b.id);
    assert.equal(a.url, b.url);
    assert.equal(a.amountCents, 3150);
    await assert.rejects(
      service.report(
        input.requestId,
        { ...report, reason: "modifié" },
        "staff",
      ),
      (e) => e.status === 409,
    );
    const token = new URL(a.url).hash.slice(1);
    const unauth = await service.access(token);
    assert.equal(unauth.reference, order.reference);
    assert.equal(unauth.email, undefined);
    await assert.rejects(
      service.access(token, { choice: "voucher", consent: false }),
      (e) => e.status === 400,
    );
    assert.equal((await service.access(token)).choice, null);
    const concurrent = await Promise.allSettled([
      service.access(token, { choice: "voucher", consent: true }),
      service.access(token, { choice: "refund", consent: true }),
    ]);
    assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
    const chosen = await service.access(token);
    assert.ok(chosen.choice);
    const repeated = await service.access(token, {
      choice: chosen.choice,
      consent: true,
    });
    assert.equal(repeated.choice, chosen.choice);
    // Ensure voucher path deterministically even if refund won the race.
    const second = await service.report(
      input.requestId,
      { ...report, requestId: randomUUID() },
      "staff",
    );
    const secondToken = new URL(second.url).hash.slice(1);
    const issued = await service.access(secondToken, {
      choice: "voucher",
      consent: true,
    });
    assert.equal(issued.voucher.amountCents, 3150);
    const quote = await store.quote(issued.voucher.code, [
      { id: "plateau", option: "4/5 personnes", quantity: 1 },
    ]);
    assert.equal(quote.ok, true);
    assert.equal(quote.value.creditApplied, 31.5);
    const used = body();
    used.items = [{ id: "plateau", option: "4/5 personnes", quantity: 1 }];
    used.discountCode = issued.voucher.code;
    await create(used);
    const storedUse = (
      await db.select().from(orders).where(eq(orders.requestId, used.requestId))
    )[0];
    assert.ok(!JSON.stringify(storedUse).includes(issued.voucher.code));
    assert.match(storedUse.payment.code, /^•••• /);
    const afterUse = await service.access(secondToken);
    assert.equal(afterUse.voucher.balanceCents, 0);
    await assert.rejects(
      service.report(
        input.requestId,
        { ...report, requestId: randomUUID() },
        "staff",
      ),
      (e) => e.status === 409,
    );
    assert.equal(
      (
        await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id))
      )[0].quantity,
      2,
    );
    // Mixed refund restores the original voucher and never claims a real card refund.
    const code = `TEST-${randomUUID().slice(0, 8)}`;
    const [original] = await db
      .insert(vouchers)
      .values({
        codeHash: voucherCodeHash(code),
        initialCents: 1000,
        availableCents: 1000,
        expiresAt: new Date(Date.now() + 86400000),
      })
      .returning();
    await db.insert(voucherEntries).values({
      voucherId: original.id,
      operationKey: `test/${original.id}`,
      kind: "issued",
      amountCents: 1000,
    });
    const mixed = body();
    mixed.items = [{ id: "plateau", option: "4/5 personnes", quantity: 1 }];
    mixed.discountCode = code;
    await create(mixed);
    const shortage = await service.report(
      mixed.requestId,
      { ...report, requestId: randomUUID() },
      "staff",
    );
    const mixedToken = new URL(shortage.url).hash.slice(1);
    const refund = await service.access(mixedToken, {
      choice: "refund",
      consent: true,
    });
    assert.equal(refund.cardCents, 2500);
    assert.equal(refund.restoredCents, 1000);
    assert.equal(refund.state, "resolved");
    assert.equal(refund.simulation, true);
    await service.access(mixedToken, { choice: "refund", consent: true });
    assert.equal(
      (await db.select().from(vouchers).where(eq(vouchers.id, original.id)))[0]
        .availableCents,
      1000,
    );
    assert.equal(
      (
        await db
          .select()
          .from(refunds)
          .where(eq(refunds.shortageId, shortage.id))
      ).length,
      1,
    );
    // Expired original credit is held for review; never silently restore unusable credit.
    const expiredOrder = body();
    expiredOrder.items = mixed.items;
    expiredOrder.discountCode = code;
    await create(expiredOrder);
    await db
      .update(vouchers)
      .set({
        issuedAt: new Date(Date.now() - 86400000 * 3),
        expiresAt: new Date(Date.now() - 86400000),
      })
      .where(eq(vouchers.id, original.id));
    const exp = await service.report(
      expiredOrder.requestId,
      { ...report, requestId: randomUUID() },
      "staff",
    );
    const held = await service.access(new URL(exp.url).hash.slice(1), {
      choice: "refund",
      consent: true,
    });
    assert.equal(held.state, "needs_review");
    assert.equal(
      (await db.select().from(vouchers).where(eq(vouchers.id, original.id)))[0]
        .availableCents,
      0,
    );
    // Renew invalidates previous personal link. Expiry never applies a choice automatically.
    const renewOrder = body();
    await create(renewOrder);
    const pending = await service.report(
      renewOrder.requestId,
      { ...report, requestId: randomUUID() },
      "staff",
    );
    const oldToken = new URL(pending.url).hash.slice(1);
    const renewed = await service.renew(
      renewOrder.requestId,
      pending.id,
      "staff",
    );
    await assert.rejects(service.access(oldToken), (e) => e.status === 404);
    const fresh = new URL(renewed.url).hash.slice(1);
    await db
      .update(shortageCases)
      .set({ expiresAt: new Date(0) })
      .where(eq(shortageCases.id, pending.id));
    await assert.rejects(service.access(fresh), (e) => e.status === 410);
    // Distinct simultaneous reports cannot reserve the same purchased unit twice.
    const raceOrder = body();
    raceOrder.items = mixed.items;
    await create(raceOrder);
    const races = await Promise.allSettled(
      [1, 2].map(() =>
        service.report(
          raceOrder.requestId,
          { ...report, requestId: randomUUID() },
          "staff",
        ),
      ),
    );
    assert.equal(
      races.filter((result) => result.status === "fulfilled").length,
      1,
    );
    // Outbox contains no plaintext action token or voucher code, even after claiming a send.
    const mails = await db.select().from(emailDeliveries);
    assert.ok(!JSON.stringify(mails).includes(token));
    assert.ok(!JSON.stringify(mails).includes(issued.voucher.code));
    const sent = [];
    const queue = createEmailQueue(
      db,
      {
        mode: "sandbox",
        apiKey: "fake",
        sender: "sender@example.test",
        shopRecipient: "shop@example.test",
        testRecipient: "test@example.test",
      },
      async (message) => {
        sent.push(message);
        return "id";
      },
    );
    while (await queue.runOnce()) {
      /* only injected fake transport */
    }
    assert.ok(
      sent.some((message) => message.textContent.includes(issued.voucher.code)),
    );
    const savedMails = await db.select().from(emailDeliveries);
    assert.ok(!JSON.stringify(savedMails).includes(issued.voucher.code));
    assert.ok(
      !JSON.stringify(await db.select().from(auditLog)).includes(token),
    );
    // Failed outbox write rolls back case creation too.
    const rollbackOrder = body();
    await create(rollbackOrder);
    const rollbackCase = await service.report(
      rollbackOrder.requestId,
      { ...report, requestId: randomUUID() },
      "staff",
    );
    const voucherCount = (await db.select().from(vouchers)).length;
    await db.execute(
      sql`CREATE FUNCTION shortage_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test outbox failure'; END $$`,
    );
    await db.execute(
      sql`CREATE TRIGGER shortage_test_fail BEFORE INSERT ON email_deliveries FOR EACH ROW EXECUTE FUNCTION shortage_test_fail()`,
    );
    const failedId = randomUUID();
    await assert.rejects(
      service.report(
        rollbackOrder.requestId,
        { ...report, requestId: failedId },
        "staff",
      ),
    );
    assert.equal(
      (
        await db
          .select()
          .from(shortageCases)
          .where(eq(shortageCases.requestId, failedId))
      ).length,
      0,
    );
    await assert.rejects(
      service.access(new URL(rollbackCase.url).hash.slice(1), {
        choice: "voucher",
        consent: true,
      }),
    );
    assert.equal((await db.select().from(vouchers)).length, voucherCount);
    assert.equal(
      (await service.access(new URL(rollbackCase.url).hash.slice(1))).choice,
      null,
    );
    await db.execute(sql`DROP TRIGGER shortage_test_fail ON email_deliveries`);
    await db.execute(sql`DROP FUNCTION shortage_test_fail()`);
  } finally {
    await connection.close();
  }
});
