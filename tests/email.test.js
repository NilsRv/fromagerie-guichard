import assert from "node:assert/strict";
import { test } from "node:test";
import { sendBrevo, SendError } from "../server/email/brevo.ts";
import { renderOrderEmail, renderNotice } from "../server/email/templates.ts";

const order = {
  reference: "TEST-42",
  name: "<script>client</script>",
  email: "client@example.test",
  phone: "0600000000",
  date: "2026-12-01",
  slot: "Matin",
  note: '<img src=x onerror="alert(1)">',
  items: [
    {
      id: "confiture-test",
      name: "Nom enregistré",
      option: "1 pot",
      quantity: 2,
      unitPrice: 5,
    },
  ],
  payment: {
    mode: "simulation",
    subtotal: 10,
    discount: 2,
    creditApplied: 8,
    total: 0,
    amount: 0,
  },
};
test("E-mails : instantané, échappement HTML, totaux et annulation honnête", () => {
  const result = renderOrderEmail("accepted_customer", order);
  assert.match(result.subject, /^\[DÉMO\]/);
  assert.match(result.text, /2 × Nom enregistré/);
  assert.match(result.html, /&lt;script&gt;/);
  assert.doesNotMatch(result.html, /<script>|<img /);
  assert.match(result.text, /Réglé par bon/);
  assert.match(
    renderOrderEmail("cancelled", order).text,
    /ne confirme aucun remboursement/,
  );
  assert.match(renderOrderEmail("ready", order).text, /créneau prévu/);
  assert.match(
    renderOrderEmail("accepted_shop", order, "https://boutique.example").text,
    /https:\/\/boutique.example\/gestion/,
  );
});
test("Brevo : requête figée et déduplication, sans envoi réseau", async () => {
  const message = { headers: { IdempotencyKey: "test-key" }, subject: "Test" };
  const id = await sendBrevo(message, "fake-key", async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(options.headers["api-key"], "fake-key");
    assert.deepEqual(JSON.parse(options.body), message);
    return Response.json({ messageId: "provider-id" }, { status: 201 });
  });
  assert.equal(id, "provider-id");
  assert.equal(
    await sendBrevo(message, "fake", async () =>
      Response.json(
        {
          code: "duplicate_parameter",
          message: "Idempotency key already used",
        },
        { status: 400 },
      ),
    ),
    null,
  );
});
test("Brevo : refus définitif, limitation et réponse incertaine restent distincts", async () => {
  for (const [status, body, retryable, uncertain] of [
    [400, {}, false, false],
    [429, {}, true, false],
    [503, {}, true, true],
    [201, {}, true, true],
  ]) {
    await assert.rejects(
      sendBrevo({}, "fake", async () => Response.json(body, { status })),
      (e) =>
        e instanceof SendError &&
        e.retryable === retryable &&
        e.uncertain === uncertain,
    );
  }
  await assert.rejects(
    sendBrevo({}, "fake", async () => {
      throw new Error("network");
    }),
    (e) => e instanceof SendError && e.uncertain,
  );
});

test("Notification de choix : lien explicite et texte alternatif, sans protocole exécutable", () => {
  const result = renderNotice(
    "Test",
    "Votre choix",
    ["https://example.test/votre-choix#token"],
    {
      label: "Choisir ma solution",
      url: "https://example.test/votre-choix#token",
    },
  );
  assert.match(
    result.html,
    /<a href="https:\/\/example.test\/votre-choix#token"/,
  );
  assert.match(result.text, /#token/);
  assert.throws(() =>
    renderNotice("Test", "Test", [], {
      label: "Test",
      url: "javascript:alert(1)",
    }),
  );
});
