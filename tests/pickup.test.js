import { demoCheckout } from "./fixtures/checkout.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pickupDays,
  pickupError,
  slotHours,
  dateOffset,
} from "../shared/domain/pickup.ts";
import { validateOrder } from "../server/validation.ts";

test("afternoon orders exclude the following morning, including the midday break", () => {
  for (const time of [
    "2026-11-24T12:00:00Z",
    "2026-11-24T13:30:00Z",
    "2026-11-24T16:00:00Z",
  ]) {
    const now = new Date(time);
    assert.deepEqual(pickupDays(now)[0], {
      date: "2026-11-25",
      slots: ["Après-midi"],
    });
    assert.ok(pickupError("2026-11-25", "Matin", now));
    assert.equal(pickupError("2026-11-25", "Après-midi", now), "");
  }
});
test("only complete opening periods count, including requests before opening", () => {
  assert.deepEqual(pickupDays(new Date("2026-11-24T07:30:00Z"))[0], {
    date: "2026-11-24",
    slots: ["Après-midi"],
  });
  assert.deepEqual(pickupDays(new Date("2026-11-24T08:00:00Z"))[0], {
    date: "2026-11-24",
    slots: ["Après-midi"],
  });
  assert.deepEqual(pickupDays(new Date("2026-11-24T08:00:01Z"))[0], {
    date: "2026-11-25",
    slots: ["Matin", "Après-midi"],
  });
});
test("closed half days, Sundays and Mondays cannot be preparation periods", () => {
  assert.deepEqual(pickupDays(new Date("2026-11-26T09:00:00Z"))[0], {
    date: "2026-11-27",
    slots: ["Après-midi"],
  });
  assert.deepEqual(pickupDays(new Date("2026-11-21T16:00:00Z"))[0], {
    date: "2026-11-24",
    slots: ["Matin", "Après-midi"],
  });
  assert.deepEqual(pickupDays(new Date("2026-11-22T10:00:00Z"))[0], {
    date: "2026-11-24",
    slots: ["Après-midi"],
  });
  assert.deepEqual(pickupDays(new Date("2026-11-23T10:00:00Z"))[0], {
    date: "2026-11-24",
    slots: ["Après-midi"],
  });
});
test("the 21-day window is inclusive and every offered slot passes validation", () => {
  const now = new Date("2026-11-24T15:00:00Z");
  assert.equal(pickupError("2026-12-15", "Matin", now), "");
  assert.ok(pickupError("2026-12-16", "Matin", now));
  for (const day of pickupDays(now))
    for (const slot of day.slots)
      assert.equal(pickupError(day.date, slot, now), "");
  for (const date of [
    "2026-11-23",
    "2026-02-31",
    "bad",
    "",
    null,
    {},
    "2026-11-30",
  ])
    assert.ok(pickupError(date, "Matin", now));
  assert.ok(pickupError("2026-11-26", "Après-midi", now));
  assert.ok(pickupError("2026-11-29", "Après-midi", now));
});
test("opening hours and dates use Paris time across daylight-saving transitions", () => {
  assert.equal(slotHours("2026-11-22", "Matin"), "09:30 - 13:00");
  assert.equal(slotHours("2026-11-24", "Après-midi"), "16:00 - 19:30");
  assert.equal(slotHours("2026-11-26", "Après-midi"), "");
  assert.equal(dateOffset(0, new Date("2026-11-24T23:30:00Z")), "2026-11-25");
  assert.deepEqual(pickupDays(new Date("2026-03-28T20:00:00Z"))[0], {
    date: "2026-03-31",
    slots: ["Matin", "Après-midi"],
  });
});
test("server requires and preserves a valid email and rechecks the current preparation delay", () => {
  const now = new Date("2026-11-24T14:00:00Z");
  const body = {
    ...demoCheckout,
    requestId: "12345678-abcd-abcd-abcd-123456789012",
    name: "Client test",
    phone: "0612345678",
    email: " client+retrait@example.test ",
    date: "2026-11-25",
    slot: "Après-midi",
    consent: true,
    note: "",
    items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
  };
  assert.equal(
    validateOrder(body, now).value.email,
    "client+retrait@example.test",
  );
  for (const email of [
    undefined,
    null,
    {},
    "",
    "client@",
    "a@b",
    "a b@example.test",
    "a\n@example.test",
    "a".repeat(245) + "@example.test",
  ])
    assert.equal(validateOrder({ ...body, email }, now).ok, false);
  assert.equal(validateOrder({ ...body, slot: "Matin" }, now).ok, false);
  assert.equal(validateOrder({ ...body, date: "2026-12-16" }, now).ok, false);
});
