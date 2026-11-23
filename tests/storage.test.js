import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createFileStore } from "../server/storage/files.ts";
import { requestFingerprint } from "../server/storage/contracts.ts";
import { demoCheckout } from "./fixtures/checkout.js";

const payload = () => ({
  ...demoCheckout,
  requestId: randomUUID(),
  name: "Client test",
  email: "client@example.test",
  phone: "0612345678",
  date: "2026-10-13",
  slot: "Matin",
  note: "",
  consent: true,
  items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
  discountCode: "BON50",
});
test("une reprise retrouve la commande avant de revérifier un créneau devenu passé", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "guichard-storage-"));
  const store = await createFileStore(folder);
  try {
    const body = payload();
    let created = 0;
    const beforeCreate = () => created++;
    const first = await store.submit(
      body,
      new Date("2026-10-09T12:00:00Z"),
      beforeCreate,
    );
    const repeat = await store.submit(
      body,
      new Date("2027-01-01T12:00:00Z"),
      beforeCreate,
    );
    assert.equal(first.created, true);
    assert.equal(repeat.created, false);
    assert.equal(repeat.order.reference, first.order.reference);
    assert.equal(created, 1);
    await assert.rejects(
      store.submit({ ...body, note: "modification" }, new Date(), beforeCreate),
      (error) => error.status === 409,
    );
    assert.equal((await store.list()).length, 1);
    assert.equal(
      (await store.quote("BON50", body.items)).value.creditApplied,
      15,
    );
  } finally {
    await store.close();
    await rm(folder, { recursive: true, force: true });
  }
});
test("l’empreinte conserve l’intention, pas les prix ni les données carte du navigateur", () => {
  const body = payload();
  assert.equal(
    requestFingerprint(body),
    requestFingerprint({
      ...body,
      items: body.items.map((item) => ({
        ...item,
        price: 1,
        name: "faux nom",
      })),
      payment: { ...body.payment, number: "4242424242424242", amount: 1 },
    }),
  );
  assert.notEqual(
    requestFingerprint(body),
    requestFingerprint({ ...body, items: [{ ...body.items[0], quantity: 2 }] }),
  );
});
