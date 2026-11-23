import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { orders, emailDeliveries } from "../server/db/schema.ts";
import { createPostgresStore } from "../server/storage/postgres.ts";
import {
  createEmailQueue,
  SAFE_RETRY_WINDOW_MS,
} from "../server/email/queue.ts";
import { SendError } from "../server/email/brevo.ts";
import { pickupDays } from "../src/domain/pickup.ts";
import { demoCheckout } from "./fixtures/checkout.js";

// Dedicated disposable database: this suite exercises the entire queue.
test("File e-mail PostgreSQL : atomicité, concurrence, reprise et refus des doublons incertains", async () => {
  assert.ok(process.env.TEST_DATABASE_URL, "Base jetable dédiée requise.");
  const connection = createDatabase(process.env.TEST_DATABASE_URL);
  const { db } = connection;
  const config = {
    mode: "sandbox",
    apiKey: "fake",
    sender: "sender@example.test",
    shopRecipient: "shop@example.test",
    testRecipient: "test@example.test",
  };
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    assert.equal(
      (await db.select().from(emailDeliveries)).length,
      0,
      "Utiliser une base dédiée vide.",
    );
    const store = await createPostgresStore(
      process.env.TEST_DATABASE_URL,
      connection,
    );
    const day = pickupDays()[0];
    const payload = {
      ...demoCheckout,
      requestId: randomUUID(),
      name: "Client test",
      email: "client@example.test",
      phone: "0600000000",
      date: day.date,
      slot: day.slots[0],
      consent: true,
      note: "",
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
    };
    const saved = await store.submit(payload, new Date(), () => {});
    await store.submit(payload, new Date(), () => {});
    assert.equal((await db.select().from(emailDeliveries)).length, 2);
    assert.equal(await createEmailQueue(db).runOnce(), false);
    await store.update(payload.requestId, "Prête");
    await store.update(payload.requestId, "Prête");
    assert.equal((await db.select().from(emailDeliveries)).length, 3);
    const sent = [];
    const transport = async (message) => {
      sent.push(message);
      return "provider-id";
    };
    const queue = createEmailQueue(db, config, transport);
    await Promise.all([
      queue.runOnce(),
      createEmailQueue(db, config, transport).runOnce(),
    ]);
    while (await queue.runOnce()) {
      /* drain fixtures */
    }
    assert.equal(sent.length, 3);
    assert.equal(new Set(sent.map((m) => m.headers.IdempotencyKey)).size, 3);
    assert.ok(sent.every((m) => m.to[0].email === config.testRecipient));
    assert.match(sent.at(-1).subject, /Commande prête/);
    let [job] = await db
      .select()
      .from(emailDeliveries)
      .where(eq(emailDeliveries.event, "accepted_customer"));
    const set = (values) =>
      db
        .update(emailDeliveries)
        .set(values)
        .where(eq(emailDeliveries.id, job.id));
    const read = async () =>
      (
        await db
          .select()
          .from(emailDeliveries)
          .where(eq(emailDeliveries.id, job.id))
      )[0];
    // Process died after submission: exact request and key survive; duplicate acknowledgment is success.
    const frozen = job.request;
    await set({
      state: "processing",
      uncertain: true,
      leaseToken: randomUUID(),
      leaseUntil: new Date(0),
      firstAttemptAt: new Date(Date.now() - 60_000),
    });
    await createEmailQueue(db, config, async (message) => {
      assert.deepEqual(message, frozen);
      return null;
    }).runOnce();
    assert.equal((await read()).state, "submitted");
    // Expired ambiguity must never trigger a new send or manual resend.
    await set({
      state: "processing",
      uncertain: true,
      leaseToken: randomUUID(),
      leaseUntil: new Date(0),
      firstAttemptAt: new Date(Date.now() - SAFE_RETRY_WINDOW_MS - 1),
    });
    await createEmailQueue(db, config, async () => {
      assert.fail("Ne doit pas envoyer");
    }).runOnce();
    assert.equal((await read()).state, "unknown");
    assert.equal(await queue.retry(job.id), false);
    // A later permanent refusal cannot erase earlier network uncertainty.
    await set({
      state: "queued",
      uncertain: false,
      attempts: 0,
      leaseToken: null,
      leaseUntil: null,
      firstAttemptAt: null,
      availableAt: new Date(0),
    });
    await createEmailQueue(db, config, async () => {
      throw new SendError("connection", true, true);
    }).runOnce();
    await set({ availableAt: new Date(0) });
    await createEmailQueue(db, config, async () => {
      throw new SendError("rejected", false, false);
    }).runOnce();
    assert.equal((await read()).state, "unknown");
    assert.equal(await queue.retry(job.id), false);
    // Confirmed rejection is safely retryable with a new key.
    await set({
      state: "queued",
      uncertain: false,
      attempts: 0,
      firstAttemptAt: null,
      availableAt: new Date(0),
    });
    await createEmailQueue(db, config, async () => {
      throw new SendError("rejected", false, false);
    }).runOnce();
    assert.equal((await read()).state, "failed");
    const oldKey = (await read()).providerKey;
    assert.equal(await queue.retry(job.id), true);
    assert.notEqual((await read()).providerKey, oldKey);
    await queue.runOnce();
    // Crash after provider response but before committing submitted state.
    await set({
      state: "queued",
      uncertain: false,
      firstAttemptAt: null,
      availableAt: new Date(0),
    });
    await db.execute(
      sql`CREATE FUNCTION email_test_fail_finish() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.state = 'submitted' THEN RAISE EXCEPTION 'test finish failure'; END IF; RETURN NEW; END $$`,
    );
    await db.execute(
      sql`CREATE TRIGGER email_test_fail_finish BEFORE UPDATE ON email_deliveries FOR EACH ROW EXECUTE FUNCTION email_test_fail_finish()`,
    );
    await assert.rejects(queue.runOnce());
    job = await read();
    assert.equal(job.state, "processing");
    assert.equal(job.uncertain, true);
    await db.execute(
      sql`DROP TRIGGER email_test_fail_finish ON email_deliveries`,
    );
    await db.execute(sql`DROP FUNCTION email_test_fail_finish()`);
    await set({ leaseUntil: new Date(0) });
    await createEmailQueue(db, config, async (message) => {
      assert.deepEqual(message, job.request);
      return null;
    }).runOnce();
    assert.equal((await read()).state, "submitted");
    // Switching to sandbox cannot reuse an old frozen live recipient.
    await set({
      state: "queued",
      uncertain: true,
      availableAt: new Date(0),
      request: { ...job.request, to: [{ email: "real-client@example.test" }] },
    });
    await createEmailQueue(db, config, async () => {
      assert.fail("Destinataire réel interdit en sandbox");
    }).runOnce();
    assert.equal((await read()).state, "unknown");
    await set({ state: "submitted", uncertain: false, request: job.request });
    await store.update(payload.requestId, "Annulée");
    await createEmailQueue(db, { ...config, mode: "live" }, async () => {
      assert.fail("Démo interdite en live");
    }).runOnce();
    assert.equal(
      (
        await db
          .select()
          .from(emailDeliveries)
          .where(eq(emailDeliveries.event, "cancelled"))
      )[0].state,
      "skipped",
    );
    // A queue insert failure must roll back the order transaction itself.
    await db.execute(
      sql`CREATE FUNCTION email_test_fail_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test insert failure'; END $$`,
    );
    await db.execute(
      sql`CREATE TRIGGER email_test_fail_insert BEFORE INSERT ON email_deliveries FOR EACH ROW EXECUTE FUNCTION email_test_fail_insert()`,
    );
    const requestId = randomUUID();
    await assert.rejects(
      store.submit({ ...payload, requestId }, new Date(), () => {}),
    );
    assert.equal(
      (await db.select().from(orders).where(eq(orders.requestId, requestId)))
        .length,
      0,
    );
    await db.execute(
      sql`DROP TRIGGER email_test_fail_insert ON email_deliveries`,
    );
    await db.execute(sql`DROP FUNCTION email_test_fail_insert()`);
    assert.equal((await queue.list()).mode, "sandbox");
    assert.ok(saved.order.reference);
  } finally {
    await connection.close();
  }
});
