import test from "node:test";
import assert from "node:assert/strict";
import { checkoutFieldError as error } from "../shared/domain/checkout-fields.ts";

test("checkout: required fields reject whitespace and consent requires agreement", () => {
  for (const id of [
    "customer-name",
    "customer-email",
    "customer-phone",
    "billing-country",
    "billing-address",
    "billing-postal-code",
    "billing-city",
  ])
    assert.ok(error(id, "   "));
  assert.ok(error("customer-consent", "", { checked: false }));
  assert.equal(error("customer-consent", "", { checked: true }), "");
  assert.equal(error("billing-line2", ""), "");
});
test("checkout: contact and postal errors disappear with valid values", () => {
  for (const [id, invalid, valid] of [
    ["customer-email", "nom@", "nom@exemple.com"],
    ["customer-phone", "06+12345678", "+33612345678"],
    ["billing-postal-code", "9423", "94230"],
  ]) {
    assert.ok(error(id, invalid));
    assert.equal(error(id, valid), "");
  }
  assert.equal(
    error("billing-postal-code", "SW1A 1AA", { country: "Royaume-Uni" }),
    "",
  );
});
test("checkout: incomplete card data is checked without requiring demo card data", () => {
  const now = new Date(2026, 10, 22);
  for (const id of ["card-number", "card-expiry", "card-cvc"])
    assert.equal(error(id, "", { now }), "");
  assert.ok(error("card-number", "4242"));
  assert.equal(error("card-number", "4242 4242 4242 4242"), "");
  assert.ok(error("card-expiry", "13 / 30", { now }));
  assert.ok(error("card-expiry", "10 / 26", { now }));
  assert.equal(error("card-expiry", "11 / 26", { now }), "");
  assert.ok(error("card-cvc", "12"));
  assert.equal(error("card-cvc", "123"), "");
});
