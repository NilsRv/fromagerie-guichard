import assert from "node:assert/strict";
import test from "node:test";
import {
  isCatalogSnapshot,
  isDiscountQuote,
  isOrderConfirmation,
  isPickupAvailability,
  isStoredOrders,
} from "../src/api/contracts.ts";
import { seedProducts, seedExtras } from "../shared/catalog.ts";
import { validateOrder } from "../server/validation.ts";
import { pickupDays } from "../shared/domain/pickup.ts";

test("API: malformed catalog fields cannot hydrate the storefront", () => {
  const catalog = { revision: 1, products: seedProducts, extras: seedExtras };
  assert.equal(isCatalogSnapshot(catalog), true);
  for (const product of [
    null,
    {},
    { ...seedProducts[0], options: [null] },
    { ...seedProducts[0], prices: { "4/5 personnes": "35" } },
    { ...seedProducts[0], weightLabels: { "4/5 personnes": {} } },
  ]) {
    assert.equal(isCatalogSnapshot({ ...catalog, products: [product] }), false);
  }
  assert.equal(
    isCatalogSnapshot({
      ...catalog,
      extras: [{ ...seedExtras[0], compatibleProducts: null }],
    }),
    false,
  );
  assert.equal(isCatalogSnapshot({ ...catalog, revision: -1 }), false);
});

test("API: invalid amounts and malformed slots fail closed", () => {
  const quote = { subtotal: 35, discount: 0, creditApplied: 0, total: 35 };
  assert.equal(isDiscountQuote(quote), true);
  for (const total of ["35", null, -1, NaN, Infinity])
    assert.equal(isDiscountQuote({ ...quote, total }), false);
  assert.equal(isDiscountQuote({ ...quote, kind: "unknown" }), false);
  assert.equal(
    isPickupAvailability([{ date: "2026-11-24", slots: ["Matin"] }]),
    true,
  );
  for (const slots of [[{}], ["Nuit"], null])
    assert.equal(isPickupAvailability([{ date: "2026-11-24", slots }]), false);
});

test("API: a confirmation requires a valid server snapshot before clearing the cart", () => {
  const now = new Date("2026-11-23T10:00:00Z");
  const day = pickupDays(now)[0];
  const result = validateOrder(
    {
      requestId: "2219d793-6a44-4c70-9686-37978a1c34b9",
      name: "Client test",
      email: "test@example.com",
      phone: "0612345678",
      date: day.date,
      slot: day.slots[0],
      note: "",
      consent: true,
      billingAddress: {
        name: "Client test",
        address: "18 rue Guichard",
        line2: "",
        postalCode: "94230",
        city: "Cachan",
        country: "France",
      },
      payment: { method: "card", mode: "simulation" },
      items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
    },
    now,
  );
  assert.equal(result.ok, true);
  const order = {
    ...result.value,
    reference: "G-TEST",
    status: "Confirmée",
    createdAt: now.toISOString(),
  };
  assert.equal(isOrderConfirmation(order), true);
  assert.equal(isStoredOrders([order]), true);
  for (const items of [[], null, [{}], [{ ...order.items[0], quantity: "1" }]])
    assert.equal(isOrderConfirmation({ ...order, items }), false);
  assert.equal(isOrderConfirmation({ ...order, payment: null }), false);
  assert.equal(isStoredOrders([{ ...order, billingAddress: null }]), false);
});
