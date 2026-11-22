import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteDiscount } from "../server/discounts.js";
import { createVoucherStore } from "../server/voucher-store.js";
import { validateOrder } from "../server/validation.js";
import { demoCheckout } from "./fixtures/checkout.js";

const items = [{ id: "plateau", option: "4/5 personnes", quantity: 1 }];
const now = new Date("2026-11-24T16:00:00Z");
const order = (discountCode, quantity = 1) => ({
  ...demoCheckout,
  requestId: crypto.randomUUID(),
  name: "Client test",
  phone: "0612345678",
  email: "client@example.test",
  date: "2026-11-25",
  slot: "Après-midi",
  note: "",
  consent: true,
  discountCode,
  items: [{ ...items[0], quantity }],
});
test("discounts use catalog prices, normalize codes and reject malformed or unknown codes", () => {
  const quote = quoteDiscount(" guichard10 ", [{ ...items[0], price: 1 }]);
  assert.equal(quote.ok, true);
  assert.equal(quote.value.code, "GUICHARD10");
  assert.equal(quote.value.discount, 3.5);
  assert.equal(quote.value.total, 31.5);
  assert.equal(quoteDiscount("BIENVENUE5", items).value.total, 30);
  for (const value of [null, {}, [], 12, "inconnu", "a".repeat(41)])
    assert.equal(quoteDiscount(value, items).ok, false);
});
test("a voucher covers at most the subtotal and preserves its remaining credit", () => {
  const quote = quoteDiscount("BON50", items).value;
  assert.equal(quote.total, 0);
  assert.equal(quote.creditApplied, 35);
  assert.equal(quote.balanceAfter, 15);
  const exact = quoteDiscount("BON50", items, { BON50: 3500 }).value;
  assert.equal(exact.total, 0);
  assert.equal(exact.balanceAfter, 0);
  assert.equal(quoteDiscount("BON50", items, { BON50: 1500 }).value.total, 20);
  assert.equal(quoteDiscount("BON50", items, { BON50: 0 }).ok, false);
  const large = quoteDiscount("BON50", [{ ...items[0], quantity: 2 }]).value;
  assert.equal(large.creditApplied, 50);
  assert.equal(large.total, 20);
});
test("the server enforces zero-payment orders and ignores forged discounts and totals", () => {
  const body = order("BON50");
  body.payment = {
    method: "none",
    mode: "simulation",
    total: 999,
    discount: 999,
  };
  const checked = validateOrder(body, now);
  assert.equal(checked.ok, true);
  assert.equal(checked.value.payment.method, "none");
  assert.equal(checked.value.payment.amount, 0);
  assert.equal(checked.value.payment.balanceAfter, 15);
  assert.equal(
    validateOrder({ ...body, discountCode: "GUICHARD10" }, now).ok,
    false,
  );
  const partial = validateOrder(order("BON50", 2), now);
  assert.equal(partial.value.payment.method, "card");
  assert.equal(partial.value.payment.amount, 20);
  const afterBalance = validateOrder(body, now, { BON50: 1000 });
  assert.equal(afterBalance.ok, false);
});
test("voucher use is persistent, serialized and idempotent without storing customer details", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "guichard-discounts-"));
  try {
    const store = await createVoucherStore(dir);
    const bodies = [order("BON50"), order("BON50")];
    const results = await Promise.all(
      bodies.map((body) =>
        store.transaction(async () => {
          const checked = validateOrder(
            body,
            now,
            await store.balances(body.requestId),
          );
          assert.equal(checked.ok, true);
          await store.reserve(checked.value);
          return checked.value;
        }),
      ),
    );
    assert.deepEqual(
      results.map((value) => value.payment.creditApplied),
      [35, 15],
    );
    assert.deepEqual(
      results.map((value) => value.payment.amount),
      [0, 20],
    );
    assert.equal((await store.balances()).BON50, 0);
    await store.reserve(results[0]);
    assert.equal((await store.balances()).BON50, 0);
    await assert.rejects(() =>
      store.reserve({ ...results[0], note: "autre commande" }),
    );
    const restarted = await createVoucherStore(dir);
    assert.equal((await restarted.balances()).BON50, 0);
    assert.equal((await restarted.balances(bodies[0].requestId)).BON50, 3500);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
