import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { createPostgresStore } from "../server/storage/postgres.ts";
import { createBenefitsService } from "../server/benefits/service.ts";
import {
  vouchers,
  promotions,
  promotionUses,
  benefitChanges,
  orders,
} from "../server/db/schema.ts";
import { pickupDays } from "../src/domain/pickup.ts";
import { demoCheckout } from "./fixtures/checkout.js";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";

test("Bons et promotions : soldes, concurrence, limites, idempotence et accès privé", async () => {
  assert.ok(process.env.TEST_DATABASE_URL, "Base jetable requise.");
  const secret = "benefits-test-secret-".repeat(3);
  process.env.PRIVATE_DATA_SECRET = secret;
  const connection = createDatabase(process.env.TEST_DATABASE_URL),
    { db } = connection;
  let server;
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    const store = await createPostgresStore(
        process.env.TEST_DATABASE_URL,
        connection,
      ),
      service = createBenefitsService(db);
    const now = new Date(),
      past = new Date(now.getTime() - 60000).toISOString(),
      future = new Date(now.getTime() + 86400000).toISOString();
    const day = pickupDays()[0];
    const body = (code) => ({
      ...demoCheckout,
      requestId: randomUUID(),
      name: "Client avantages",
      email: "client@example.test",
      phone: "0600000000",
      date: day.date,
      slot: day.slots[0],
      note: "",
      consent: true,
      discountCode: code,
      items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
    });
    assert.equal((await store.quote("GUICHARD10", body().items)).ok, false);
    const issue = {
      requestId: randomUUID(),
      label: "Bon cadeau",
      amount: 80,
      expiresAt: future,
    };
    const [first, replay] = await Promise.all([
      service.mutate("issue", issue, "staff"),
      service.mutate("issue", issue, "staff"),
    ]);
    assert.equal(first.id, replay.id);
    assert.equal(first.code, replay.code);
    assert.match(first.code, /^BG-[A-F0-9]{32}$/);
    await assert.rejects(
      service.mutate("issue", { ...issue, amount: 90 }, "staff"),
      (e) => e.status === 409,
    );
    let report = await service.list();
    assert.equal(report.vouchers.find((v) => v.id === first.id).balance, 80);
    assert.ok(!JSON.stringify(report).includes(first.code));
    assert.ok(!JSON.stringify(report).includes("sealedCode"));
    const paid = body(first.code);
    const submitted = await store.submit(paid, now, () => {});
    assert.equal(submitted.order.payment.creditApplied, 35);
    assert.equal(submitted.order.payment.amount, 0);
    assert.equal(submitted.order.payment.balanceAfter, 45);
    assert.ok(!JSON.stringify(submitted.order).includes(first.code));
    await store.submit(paid, now, () => {});
    assert.equal(
      (await service.list()).vouchers.find((v) => v.id === first.id).balance,
      45,
    );
    await Promise.all([
      store.submit(body(first.code), now, () => {}),
      store.submit(body(first.code), now, () => {}),
    ]);
    assert.equal(
      (await service.list()).vouchers.find((v) => v.id === first.id).balance,
      0,
    );
    assert.equal((await store.quote(first.code, body().items)).ok, false);
    assert.equal(
      (await service.history(first.id, "vouchers")).filter(
        (e) => e.kind === "consumed",
      ).length,
      3,
    );
    const blockable = await service.mutate(
      "issue",
      { ...issue, requestId: randomUUID(), amount: 20 },
      "staff",
    );
    const block = {
      requestId: randomUUID(),
      id: blockable.id,
      expectedState: "active",
      state: "blocked",
    };
    await service.mutate("voucher-state", block, "staff");
    await service.mutate("voucher-state", block, "staff");
    await assert.rejects(
      store.submit(body(blockable.code), now, () => {}),
      (e) => e.status === 400,
    );
    await assert.rejects(
      service.mutate(
        "voucher-state",
        { ...block, requestId: randomUUID() },
        "staff",
      ),
      (e) => e.status === 409,
    );
    await service.mutate(
      "voucher-state",
      {
        requestId: randomUUID(),
        id: blockable.id,
        expectedState: "blocked",
        state: "active",
      },
      "staff",
    );
    assert.equal((await store.quote(blockable.code, body().items)).ok, true);
    const promotion = {
      requestId: randomUUID(),
      code: `TEST-${randomUUID().slice(0, 8)}`.toUpperCase(),
      label: "Offre limitée",
      kind: "percent",
      value: 100,
      minimum: 0,
      startsAt: past,
      expiresAt: future,
      maxUses: 1,
      enabled: true,
    };
    const promo = await service.mutate("promotion", promotion, "staff");
    await service.mutate("promotion", promotion, "staff");
    const attempts = await Promise.allSettled([
      store.submit(body(promotion.code), now, () => {}),
      store.submit(body(promotion.code), now, () => {}),
    ]);
    assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
    assert.equal(
      (
        await db
          .select()
          .from(promotionUses)
          .where(eq(promotionUses.promotionId, promo.id))
      ).length,
      1,
    );
    await assert.rejects(
      store.quote(promotion.code, body().items),
      (e) => e.status === 400,
    );
    const fixed = {
      ...promotion,
      requestId: randomUUID(),
      code: `FIX-${randomUUID().slice(0, 8)}`,
      kind: "fixed",
      value: 5,
      maxUses: null,
    };
    const fixedId = (await service.mutate("promotion", fixed, "staff")).id;
    assert.equal((await store.quote(fixed.code, body().items)).value.total, 30);
    const expected = { ...body(fixed.code), expectedTotal: 30 };
    await service.mutate(
      "promotion",
      { ...fixed, id: fixedId, revision: 1, requestId: randomUUID(), value: 3 },
      "staff",
    );
    await assert.rejects(
      store.submit(expected, now, () => {}),
      (e) => e.status === 400,
    );
    assert.equal(
      (
        await db
          .select()
          .from(orders)
          .where(eq(orders.requestId, expected.requestId))
      ).length,
      0,
    );
    await assert.rejects(
      service.mutate(
        "promotion",
        { ...fixed, id: fixedId, revision: 1, requestId: randomUUID() },
        "staff",
      ),
      (e) => e.status === 409,
    );
    for (const change of [
      { minimum: 40 },
      { enabled: false },
      {
        startsAt: future,
        expiresAt: new Date(now.getTime() + 172800000).toISOString(),
      },
      {
        startsAt: new Date(now.getTime() - 172800000).toISOString(),
        expiresAt: past,
      },
    ]) {
      const current = (
        await db.select().from(promotions).where(eq(promotions.id, fixedId))
      )[0];
      await service.mutate(
        "promotion",
        {
          ...fixed,
          ...change,
          id: fixedId,
          revision: current.revision,
          requestId: randomUUID(),
        },
        "staff",
      );
      try {
        const quote = await store.quote(fixed.code, body().items);
        assert.equal(quote.ok, false);
      } catch (e) {
        assert.equal(e.status, 400);
      }
    }
    for (const invalid of [
      { value: 101 },
      { code: "BG-FAKE" },
      { code: "BON50" },
      { value: 4.123, kind: "fixed" },
      { maxUses: 0 },
    ]) {
      await assert.rejects(
        service.mutate(
          "promotion",
          {
            ...promotion,
            ...invalid,
            code: invalid.code ?? `INV-${randomUUID().slice(0, 8)}`,
            requestId: randomUUID(),
          },
          "staff",
        ),
        (e) => e.status === 400,
      );
    }
    assert.equal(
      (
        await db
          .select()
          .from(benefitChanges)
          .where(eq(benefitChanges.requestId, issue.requestId))
      ).length,
      1,
    );
    await assert.rejects(
      db
        .update(promotionUses)
        .set({ discountCents: 1 })
        .where(eq(promotionUses.promotionId, promo.id)),
    );
    await assert.rejects(
      db
        .delete(benefitChanges)
        .where(eq(benefitChanges.requestId, issue.requestId)),
    );
    await assert.rejects(
      db
        .update(promotions)
        .set({ code: "RENAMED" })
        .where(eq(promotions.id, promo.id)),
    );
    const rollbackPromo = {
      ...promotion,
      requestId: randomUUID(),
      code: `ROLL-${randomUUID().slice(0, 8)}`,
      maxUses: 1,
    };
    const rollbackId = (
      await service.mutate("promotion", rollbackPromo, "staff")
    ).id;
    await assert.rejects(
      store.submit(body(rollbackPromo.code), now, () => {
        throw new Error("Rollback volontaire");
      }),
    );
    assert.equal(
      (
        await db
          .select()
          .from(promotionUses)
          .where(eq(promotionUses.promotionId, rollbackId))
      ).length,
      0,
    );
    assert.equal(
      (await store.quote(rollbackPromo.code, body().items)).ok,
      true,
    );
    const raw = (
      await db.select().from(vouchers).where(eq(vouchers.id, first.id))
    )[0];
    assert.ok(!JSON.stringify(raw).includes(first.code));
    server = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
      authSecret: secret,
    });
    assert.equal(
      (await fetch(server.base + "/api/admin/benefits")).status,
      401,
    );
    assert.equal(
      (
        await fetch(server.base + "/api/admin/benefits/issue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(issue),
        })
      ).status,
      401,
    );
    const auth = await loginShop(server.base, db);
    const privateList = await fetch(server.base + "/api/admin/benefits", {
      headers: auth.headers(),
    });
    assert.equal(privateList.status, 200);
    assert.ok(!(await privateList.text()).includes(first.code));
    const apiIssue = await fetch(server.base + "/api/admin/benefits/issue", {
      method: "POST",
      headers: { ...auth.headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ ...issue, requestId: randomUUID() }),
    });
    assert.equal(apiIssue.status, 200);
    assert.ok((await apiIssue.json()).code);
  } finally {
    await server?.close();
    await connection.close();
  }
});
