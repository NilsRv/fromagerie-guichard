import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allocate,
  missingAmount,
  refundSplit,
  voucherExpiration,
} from "../server/shortages/amounts.ts";
import { sealEmail, openEmail } from "../server/email/private-content.ts";
test("Manques : réduction répartie au centime et montants cumulés bornés", () => {
  assert.deepEqual(allocate(1, [1, 1, 1]), [1, 0, 0]);
  for (let total = 0; total <= 30; total++) {
    const shares = allocate(total, [11, 13, 17]);
    assert.equal(
      shares.reduce((a, b) => a + b, 0),
      total,
    );
    assert.ok(shares.every((n, i) => n <= [11, 13, 17][i]));
  }
  for (let net = 0; net < 100; net++) {
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += missingAmount(net, 7, i, 1);
    assert.equal(sum, net);
  }
  assert.throws(() => missingAmount(100, 2, 1, 2));
  assert.throws(() => allocate(100, [1]));
});
test("Remboursements mixtes : proportion et arrondis sans dépasser le financement", () => {
  let card = 0,
    voucher = 0;
  for (let previous = 0; previous < 101; previous++) {
    const result = refundSplit(101, 37, previous, 1);
    card += result.cardCents;
    voucher += result.restoredCents;
  }
  assert.equal(card, 64);
  assert.equal(voucher, 37);
  assert.deepEqual(refundSplit(3500, 1000, 0, 3500), {
    cardCents: 2500,
    restoredCents: 1000,
  });
});
test("Bons : douze mois calendaires et secrets chiffrés dans la file mail", () => {
  assert.equal(
    voucherExpiration(new Date("2024-02-29T10:00:00Z")).toISOString(),
    "2025-02-28T10:00:00.000Z",
  );
  const previous = process.env.PRIVATE_DATA_SECRET;
  process.env.PRIVATE_DATA_SECRET = "test-secret-".repeat(4);
  try {
    const value = { token: "secret-link", code: "secret-voucher" };
    const sealed = sealEmail(value);
    assert.ok(!sealed.includes(value.token));
    assert.deepEqual(openEmail(sealed), value);
    assert.notEqual(sealEmail(value), sealed);
    const tampered = Buffer.from(sealed, "base64url");
    tampered[30] ^= 1;
    assert.throws(() => openEmail(tampered.toString("base64url")));
  } finally {
    if (previous === undefined) delete process.env.PRIVATE_DATA_SECRET;
    else process.env.PRIVATE_DATA_SECRET = previous;
  }
});
